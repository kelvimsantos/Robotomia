import test from "node:test";
import assert from "node:assert/strict";
import { parsePullRequestUrl, createGitHubClient } from "../server/evolution/adapters/githubClient.js";
import { createMergeService } from "../server/evolution/services/mergeService.js";
import { isForbiddenPath } from "../server/evolution/domain/policy.js";

function makeRun(overrides = {}) {
  return {
    _id: "run1",
    type: "implement",
    status: "completed",
    prUrl: "https://github.com/kelvimsantos/Robotomia/pull/7",
    mergedAt: null,
    mergedBy: "",
    mergeCommitSha: "",
    mergeMethod: "",
    lastMessage: "",
    ...overrides
  };
}

function makeRepository(run) {
  return {
    async findById() { return run; },
    async save(doc) { doc.saved = true; return doc; }
  };
}

function makeGithub({ pull = {}, files = [{ filename: "server/x.js" }], merge = { merged: true, sha: "merge123" } } = {}) {
  const calls = [];
  return {
    calls,
    client: {
      async getPullRequest() {
        return {
          state: "open",
          draft: false,
          mergeable: true,
          mergeable_state: "clean",
          head: { sha: "head123" },
          base: { ref: "master" },
          title: "Teste",
          ...pull
        };
      },
      async listPullRequestFiles() { return files; },
      async mergePullRequest(input) {
        calls.push(input);
        return merge;
      }
    }
  };
}

test("evolution merge: protege os arquivos do próprio executor de merge", () => {
  assert.equal(isForbiddenPath("server/evolution/services/mergeService.js"), true);
  assert.equal(isForbiddenPath("server/evolution/adapters/githubClient.js"), true);
  assert.equal(isForbiddenPath("server/evolution/config.js"), true);
});

test("evolution merge: extrai owner, repo e número do PR", () => {
  assert.deepEqual(parsePullRequestUrl("https://github.com/kelvimsantos/Robotomia/pull/42"), {
    owner: "kelvimsantos",
    repo: "Robotomia",
    number: 42
  });
  assert.equal(parsePullRequestUrl("https://github.com/kelvimsantos/Robotomia/pull/42/files")?.number, 42);
  assert.equal(parsePullRequestUrl("https://example.com/kelvimsantos/Robotomia/pull/42"), null);
  assert.equal(parsePullRequestUrl(""), null);
});

test("evolution merge: cliente GitHub envia sha e método", async () => {
  let captured = null;
  const client = createGitHubClient({
    token: "token-teste",
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, status: 200, json: async () => ({ merged: true, sha: "abc" }) };
    }
  });
  const result = await client.mergePullRequest({
    owner: "kelvimsantos",
    repo: "Robotomia",
    number: 7,
    sha: "head123",
    method: "squash",
    title: "Título",
    message: "Mensagem"
  });
  assert.equal(result.merged, true);
  assert.equal(captured.url, "https://api.github.com/repos/kelvimsantos/Robotomia/pulls/7/merge");
  assert.equal(captured.options.method, "PUT");
  assert.equal(captured.options.headers.Authorization, "Bearer token-teste");
  assert.deepEqual(JSON.parse(captured.options.body), {
    sha: "head123",
    merge_method: "squash",
    commit_title: "Título",
    commit_message: "Mensagem"
  });
});

test("evolution merge: cliente GitHub converte 405 em conflito", async () => {
  const client = createGitHubClient({
    token: "token-teste",
    fetchImpl: async () => ({
      ok: false,
      status: 405,
      json: async () => ({ message: "Pull Request is not mergeable" })
    })
  });
  await assert.rejects(
    () => client.mergePullRequest({ owner: "a", repo: "b", number: 1, sha: "x" }),
    (error) => error.status === 409 && error.code === "github_error" && /not mergeable/.test(error.message)
  );
});

test("evolution merge: admin mergeia PR concluído e registra auditoria", async () => {
  const run = makeRun();
  const repository = makeRepository(run);
  const github = makeGithub();
  const service = createMergeService({
    runRepository: repository,
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master", github: { token: "x" } },
    githubFactory: () => github.client
  });

  const merged = await service.mergeRun("run1", {
    admin: true,
    actor: "gate",
    confirm: true,
    method: "squash"
  });

  assert.equal(merged.mergedBy, "gate");
  assert.equal(merged.mergeCommitSha, "merge123");
  assert.equal(merged.mergeMethod, "squash");
  assert.ok(merged.mergedAt instanceof Date);
  assert.equal(github.calls[0].sha, "head123");
  assert.equal(github.calls[0].method, "squash");
});

test("evolution merge: bloqueia não-admin, run incompleta, PR já mergeado e arquivo protegido", async () => {
  const config = { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master", github: { token: "x" } };
  const github = makeGithub();

  const nonAdmin = createMergeService({
    runRepository: makeRepository(makeRun()),
    config,
    githubFactory: () => github.client
  });
  await assert.rejects(
    () => nonAdmin.mergeRun("run1", { admin: false, confirm: true }),
    /Acesso restrito/
  );

  const incomplete = createMergeService({
    runRepository: makeRepository(makeRun({ status: "running" })),
    config,
    githubFactory: () => github.client
  });
  await assert.rejects(
    () => incomplete.mergeRun("run1", { admin: true, confirm: true }),
    /ainda não terminou/
  );

  const alreadyMerged = createMergeService({
    runRepository: makeRepository(makeRun({ mergedAt: new Date() })),
    config,
    githubFactory: () => github.client
  });
  await assert.rejects(
    () => alreadyMerged.mergeRun("run1", { admin: true, confirm: true }),
    /já foi mergeado/
  );

  const forbidden = createMergeService({
    runRepository: makeRepository(makeRun()),
    config,
    githubFactory: () => makeGithub({ files: [{ filename: ".env" }] }).client
  });
  await assert.rejects(
    () => forbidden.mergeRun("run1", { admin: true, confirm: true }),
    /arquivos protegidos/
  );
});

test("evolution merge: exige token e PR mergeável", async () => {
  const noToken = createMergeService({
    runRepository: makeRepository(makeRun()),
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master", github: { token: "" } }
  });
  await assert.rejects(
    () => noToken.mergeRun("run1", { admin: true, confirm: true }),
    (error) => error.status === 503 && error.code === "github_not_configured"
  );

  const blocked = createMergeService({
    runRepository: makeRepository(makeRun()),
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master", github: { token: "x" } },
    githubFactory: () => makeGithub({ pull: { mergeable_state: "blocked" } }).client
  });
  await assert.rejects(
    () => blocked.mergeRun("run1", { admin: true, confirm: true }),
    /estado "blocked"/
  );

  const wrongBase = createMergeService({
    runRepository: makeRepository(makeRun()),
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master", github: { token: "x" } },
    githubFactory: () => makeGithub({ pull: { base: { ref: "develop" } } }).client
  });
  await assert.rejects(
    () => wrongBase.mergeRun("run1", { admin: true, confirm: true }),
    /esperado "master"/
  );
});
