import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeRepository,
  normalizeBranch,
  allowedRepositories,
  resolveWorkContext
} from "../server/evolution/domain/repositoryContext.js";
import {
  isForbiddenPath,
  validateProposal
} from "../server/evolution/domain/policy.js";
import {
  assistantMessages,
  hasCompletionMessage,
  extractPrUrl,
  verifyCompletion
} from "../server/evolution/domain/completion.js";
import {
  buildEvolutionPrompt,
  buildRollbackPrompt
} from "../server/evolution/domain/tasks.js";
import {
  startEvolutionRun,
  startRollbackRun,
  refreshEvolutionRun
} from "../server/evolution/services/runOrchestrator.js";

const finalEvent = (text) => ({
  kind: "MessageEvent",
  source: "assistant",
  llm_message: { content: [{ type: "text", text }] }
});

test("evolution: normaliza repositório e branch", () => {
  assert.equal(normalizeRepository("https://github.com/kelvimsantos/Robotomia.git"), "kelvimsantos/Robotomia");
  assert.equal(normalizeRepository("kelvimsantos/Robotomia"), "kelvimsantos/Robotomia");
  assert.throws(() => normalizeRepository("sem-barra"), /Repositório inválido/);
  assert.equal(normalizeBranch("main"), "main");
  assert.equal(normalizeBranch("feature/evolution"), "feature/evolution");
  assert.throws(() => normalizeBranch("-x"), /Branch inválida/);
  assert.throws(() => normalizeBranch("a..b"), /Branch inválida/);
});

test("evolution: exige contexto explícito e bloqueia troca de repositório", () => {
  assert.throws(() => resolveWorkContext({ branch: "main" }), /Repositório inválido/);

  const context = resolveWorkContext(
    { repository: "kelvimsantos/Robotomia", branch: "main" },
    { allowedRepositories: ["kelvimsantos/Robotomia"] }
  );
  assert.equal(context.repository, "kelvimsantos/Robotomia");
  assert.equal(context.branch, "main");

  assert.throws(
    () => resolveWorkContext(
      { repository: "outro/projeto", branch: "main" },
      { activeRepository: "kelvimsantos/Robotomia" }
    ),
    /Troca de repositório bloqueada/
  );

  const switched = resolveWorkContext(
    { repository: "outro/projeto", branch: "main" },
    { activeRepository: "kelvimsantos/Robotomia", allowSwitch: true }
  );
  assert.equal(switched.switched, true);

  assert.deepEqual(
    allowedRepositories({ EVOLUTION_REPOSITORIES: "a/b, c/d" }),
    ["a/b", "c/d"]
  );
});

test("evolution: política protege arquivos sensíveis", () => {
  assert.equal(isForbiddenPath(".env"), true);
  assert.equal(isForbiddenPath(".env.local"), true);
  assert.equal(isForbiddenPath("server/account/crypto.js"), true);
  assert.equal(isForbiddenPath("server/evolution/domain/policy.js"), true);
  assert.equal(isForbiddenPath("server/evolution/http/routes.js"), true);
  assert.equal(isForbiddenPath(".github/workflows/ci.yml"), true);
  assert.equal(isForbiddenPath("server/public/pets-world.js"), false);

  assert.throws(() => validateProposal({ files: ["src/a.js"] }), /título/);
  assert.throws(
    () => validateProposal({ title: "x", files: [".env"] }),
    /protegidos/
  );
  assert.throws(
    () => validateProposal({ title: "x", files: ["src/a.js"], risk: "high" }),
    /manualReview/
  );

  const proposal = validateProposal({
    title: "Ajuste",
    files: ["./src/a.js"],
    risk: "low"
  });
  assert.equal(proposal.files[0], "src/a.js");
});

test("evolution: detecta mensagem final e PR", () => {
  const events = [
    { kind: "MessageEvent", source: "assistant", message: { content: "Vou começar." } },
    finalEvent("FINALIZADO: ajuste concluído. https://github.com/kelvimsantos/Robotomia/pull/12")
  ];
  assert.equal(assistantMessages(events).length, 2);
  assert.equal(hasCompletionMessage(events), true);
  assert.equal(extractPrUrl(events), "https://github.com/kelvimsantos/Robotomia/pull/12");

  const blocked = [finalEvent("BLOQUEADO: não consegui rodar os testes.")];
  assert.equal(hasCompletionMessage(blocked), false);
});

test("evolution: conclusão exige execução terminada e mensagem final", () => {
  const events = [finalEvent("FINALIZADO: tudo pronto. https://github.com/o/r/pull/1")];

  const completed = verifyCompletion({
    executionStatus: "finished",
    events,
    prUrl: "https://github.com/o/r/pull/1",
    requirePr: true
  });
  assert.equal(completed.completed, true);
  assert.equal(completed.hasCompletionMessage, true);
  assert.equal(completed.hasPr, true);

  const noMessage = verifyCompletion({
    executionStatus: "finished",
    events: [],
    prUrl: "https://github.com/o/r/pull/1",
    requirePr: true
  });
  assert.equal(noMessage.completed, false);

  const noPr = verifyCompletion({
    executionStatus: "finished",
    events,
    prUrl: "",
    requirePr: true
  });
  assert.equal(noPr.completed, false);

  const rollback = verifyCompletion({
    executionStatus: "finished",
    events: [finalEvent("FINALIZADO: rollback aplicado.")],
    prUrl: "",
    requirePr: false
  });
  assert.equal(rollback.completed, true);
});

test("evolution: prompts descrevem repositório, branch e conclusão", () => {
  const context = { repository: "kelvimsantos/Robotomia", branch: "main" };
  const prompt = buildEvolutionPrompt({
    proposal: {
      title: "Timeout no fallback",
      summary: "Adicionar limite.",
      files: ["server/ai/groq.js"],
      tests: ["test/groq.test.js"],
      acceptance: "Testes passam",
      risk: "low"
    },
    context
  });
  assert.match(prompt, /kelvimsantos\/Robotomia/);
  assert.match(prompt, /Branch base: main/);
  assert.match(prompt, /server\/ai\/groq\.js/);
  assert.match(prompt, /FINALIZADO:/);
  assert.match(prompt, /Não acesse outros repositórios/);

  const rollback = buildRollbackPrompt({ context, commit: "abc123" });
  assert.match(rollback, /git revert --no-edit abc123/);
  assert.match(rollback, /git reset --hard/);
  assert.match(rollback, /kelvimsantos\/Robotomia/);
});

function fakeClient({ conversation = {}, events = [], startTask = {} } = {}) {
  const calls = { start: [], startTask: [], conversation: [], events: [] };
  return {
    calls,
    async startConversation(input) {
      calls.start.push(input);
      return { id: "start-1", ...startTask };
    },
    async getStartTask(id) {
      calls.startTask.push(id);
      return { items: [{ app_conversation_id: "conv-1" }] };
    },
    async getConversation(id) {
      calls.conversation.push(id);
      return { items: [{ app_conversation_id: id, execution_status: "finished", ...conversation }] };
    },
    async getEvents(id) {
      calls.events.push(id);
      return { items: events };
    }
  };
}

const proposal = {
  id: "P1",
  title: "Timeout no fallback",
  files: ["server/ai/groq.js"],
  tests: ["test/groq.test.js"],
  risk: "low"
};

test("evolution: runner inicia run com repositório explícito", async () => {
  const client = fakeClient();
  const run = await startEvolutionRun({
    client,
    proposal,
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    activeRepository: "kelvimsantos/Robotomia",
    requestedBy: "user:1"
  });

  assert.equal(run.repository, "kelvimsantos/Robotomia");
  assert.equal(run.branch, "main");
  assert.equal(run.type, "implement");
  assert.equal(run.status, "starting");
  assert.equal(run.startTaskId, "start-1");
  assert.equal(client.calls.start.length, 1);
  assert.equal(client.calls.start[0].repository, "kelvimsantos/Robotomia");
  assert.match(client.calls.start[0].prompt, /kelvimsantos\/Robotomia/);

  await assert.rejects(
    () => startEvolutionRun({
      client,
      proposal,
      repository: "outro/projeto",
      branch: "main",
      activeRepository: "kelvimsantos/Robotomia"
    }),
    /Troca de repositório bloqueada/
  );
});

test("evolution: rollback exige confirmação e usa git revert", async () => {
  const client = fakeClient();
  await assert.rejects(
    () => startRollbackRun({
      client,
      repository: "kelvimsantos/Robotomia",
      branch: "main"
    }),
    /confirmação explícita/
  );

  const run = await startRollbackRun({
    client,
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    commit: "abc123",
    confirm: true
  });
  assert.equal(run.type, "rollback");
  assert.match(run.prompt, /git revert --no-edit abc123/);
  assert.equal(client.calls.start[0].repository, "kelvimsantos/Robotomia");
});

test("evolution: refresh conclui somente com mensagem final", async () => {
  const run = {
    type: "implement",
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    startTaskId: "start-1",
    status: "starting"
  };

  const completed = await refreshEvolutionRun({
    client: fakeClient({
      conversation: { execution_status: "finished", conversation_ui_url: "https://app.all-hands.dev/canvas/conversations/conv-1" },
      events: [finalEvent("FINALIZADO: pronto. https://github.com/kelvimsantos/Robotomia/pull/9")]
    }),
    run
  });
  assert.equal(completed.conversationId, "conv-1");
  assert.equal(completed.status, "completed");
  assert.equal(completed.verification.hasCompletionMessage, true);
  assert.equal(completed.prUrl, "https://github.com/kelvimsantos/Robotomia/pull/9");

  const needsReview = await refreshEvolutionRun({
    client: fakeClient({ events: [finalEvent("Ainda estou ajustando os testes.")] }),
    run
  });
  assert.equal(needsReview.status, "needs_review");
  assert.equal(needsReview.verification.hasCompletionMessage, false);

  const running = await refreshEvolutionRun({
    client: fakeClient({ conversation: { execution_status: "running" }, events: [] }),
    run
  });
  assert.equal(running.status, "running");
});

test("evolution: check-in gera documento e valida contexto", async () => {
  const { createCheckin } = await import("../server/evolution/domain/checkin.js");
  const config = {
    repositories: ["kelvimsantos/Robotomia"],
    defaultBranch: "main",
    maxProposalsPerCheckin: 3
  };
  const checkin = createCheckin({
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    signals: ["3 timeouts no chat"],
    questions: ["Priorizar estabilidade?"],
    proposals: [{
      id: "P1",
      title: "Timeout no fallback",
      files: ["server/ai/groq.js"],
      risk: "low"
    }],
    config
  });

  assert.equal(checkin.status, "pending_approval");
  assert.equal(checkin.proposals[0].id, "P1");
  assert.match(checkin.markdown, /kelvimsantos\/Robotomia/);
  assert.match(checkin.markdown, /3 timeouts no chat/);
  assert.match(checkin.markdown, /Timeout no fallback/);

  assert.throws(
    () => createCheckin({ repository: "outro/projeto", branch: "main", proposals: [{ title: "x", files: ["a.js"] }], config }),
    /não permitido/
  );
  assert.throws(
    () => createCheckin({ repository: "kelvimsantos/Robotomia", branch: "main", proposals: [], config }),
    /pelo menos uma proposta/
  );
});

test("evolution: decisões e resumo de status", async () => {
  const { decideProposal, summarizeProposalStatus } = await import("../server/evolution/domain/proposal.js");
  const proposal = { id: "P1", title: "x", files: ["a.js"], status: "pending" };

  const approved = decideProposal(proposal, { decision: "approve", actor: "user:1" });
  assert.equal(approved.proposal.status, "approved");
  assert.equal(approved.proposal.decidedBy, "user:1");
  assert.equal(summarizeProposalStatus([approved.proposal]), "approved");

  const rejected = decideProposal({ ...proposal, status: "approved" }, { decision: "reject" });
  assert.equal(rejected.proposal.status, "rejected");
  assert.equal(summarizeProposalStatus([rejected.proposal]), "rejected");

  assert.throws(() => decideProposal({ ...proposal, status: "running" }, { decision: "approve" }), /já foi executada/);
  assert.throws(() => decideProposal(proposal, { decision: "talvez" }), /Decisão inválida/);
});

test("evolution: serviço de check-in aprova, executa e verifica", async () => {
  const { createCheckinService } = await import("../server/evolution/services/checkinService.js");

  const store = new Map();
  const checkinRepository = {
    async create(data) {
      const doc = { ...data, _id: "checkin-1" };
      store.set(doc._id, doc);
      return doc;
    },
    async findById(id) {
      return store.get(id) || null;
    },
    async findByIdLean(id) {
      return store.get(id) || null;
    },
    async list() {
      return [...store.values()];
    },
    async save(doc) {
      store.set(doc._id, doc);
      return doc;
    }
  };

  const started = [];
  const runService = {
    async startProposalRun({ proposal, repository, branch, requestedBy }) {
      const run = { _id: `run-${started.length + 1}`, status: "starting", repository, branch, requestedBy };
      started.push({ proposal, repository, branch, requestedBy, run });
      return run;
    },
    async refreshRun() {
      return {
        status: "completed",
        prUrl: "https://github.com/kelvimsantos/Robotomia/pull/1",
        lastMessage: "FINALIZADO: pronto."
      };
    },
    async activeRepository() {
      return "kelvimsantos/Robotomia";
    }
  };

  const config = {
    repositories: ["kelvimsantos/Robotomia"],
    defaultBranch: "main",
    maxProposalsPerCheckin: 5,
    requirePr: true
  };
  const service = createCheckinService({ checkinRepository, runService, config });

  const created = await service.create({
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    signals: "timeout no chat",
    proposals: [{ id: "P1", title: "Timeout", files: ["server/ai/groq.js"], risk: "low" }]
  }, { actor: "user:1" });

  const approved = await service.decide(created._id, "P1", {
    decision: "approve",
    actor: "user:1"
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.proposals[0].status, "approved");

  const executed = await service.runProposal(created._id, "P1", { actor: "user:1" });
  assert.equal(executed.checkin.proposals[0].status, "running");
  assert.equal(executed.checkin.proposals[0].runId, "run-1");
  assert.equal(started[0].repository, "kelvimsantos/Robotomia");

  const refreshed = await service.refresh(created._id, { actor: "user:1" });
  assert.equal(refreshed.proposals[0].status, "completed");
  assert.equal(refreshed.proposals[0].prUrl, "https://github.com/kelvimsantos/Robotomia/pull/1");
  assert.equal(refreshed.status, "completed");
});

test("evolution: config prioriza ambiente sobre valores de teste", async () => {
  const { loadEvolutionConfig } = await import("../server/evolution/config.js");

  const defaults = loadEvolutionConfig({ NODE_ENV: "test" });
  assert.equal(defaults.enabled, true);
  assert.deepEqual(defaults.repositories, ["kelvimsantos/Robotomia"]);
  assert.equal(defaults.requirePr, true);

  const production = loadEvolutionConfig({ NODE_ENV: "production" });
  assert.equal(production.enabled, false);

  const env = loadEvolutionConfig({
    EVOLUTION_ENABLED: "true",
    EVOLUTION_REPOSITORIES: "a/b, c/d",
    EVOLUTION_ACTIVE_REPOSITORY: "a/b",
    EVOLUTION_REQUIRE_PR: "false",
    OPENHANDS_BASE_URL: "http://localhost:9999",
    OPENHANDS_API_KEY: "test-key"
  });
  assert.equal(env.enabled, true);
  assert.deepEqual(env.repositories, ["a/b", "c/d"]);
  assert.equal(env.activeRepository, "a/b");
  assert.equal(env.requirePr, false);
  assert.equal(env.openhands.baseUrl, "http://localhost:9999");
  assert.equal(env.openhands.apiKey, "test-key");
});

test("evolution: geração de propostas valida JSON e arquivos", async () => {
  const { buildGenerationPrompt, parseGeneratedProposals } = await import("../server/evolution/domain/generation.js");

  const prompt = buildGenerationPrompt({
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    signals: ["timeout no chat"],
    questions: ["priorizar estabilidade?"],
    maxProposals: 2
  });
  assert.match(prompt, /kelvimsantos\/Robotomia/);
  assert.match(prompt, /timeout no chat/);
  assert.match(prompt, /no máximo 2 propostas/);

  const parsed = parseGeneratedProposals("```json\n{\"proposals\":[{\"title\":\"Timeout\",\"files\":[\"server/ai/groq.js\"],\"risk\":\"low\"},{\"title\":\"Perigosa\",\"files\":[\".env\"],\"risk\":\"low\"}]}\n```", { maxProposals: 2 });
  assert.equal(parsed.proposals.length, 1);
  assert.equal(parsed.proposals[0].title, "Timeout");
  assert.equal(parsed.rejected.length, 1);
  assert.match(parsed.rejected[0].error, /protegidos/);

  assert.throws(() => parseGeneratedProposals("não é json"), /JSON válido/);
  assert.throws(() => parseGeneratedProposals('{"proposals":[]}'), /nenhuma proposta/);
});

test("evolution: serviço gera propostas com contexto explícito", async () => {
  const { createCheckinService } = await import("../server/evolution/services/checkinService.js");
  const calls = [];
  const proposalGenerator = {
    async generate(input) {
      calls.push(input);
      return {
        proposals: [{ id: "P1", title: "Timeout", files: ["server/ai/groq.js"], risk: "low" }],
        rejected: []
      };
    }
  };
  const config = {
    repositories: ["kelvimsantos/Robotomia"],
    defaultBranch: "main",
    maxProposalsPerCheckin: 3
  };
  const service = createCheckinService({
    checkinRepository: {},
    runService: {},
    proposalGenerator,
    config
  });

  const result = await service.generateProposals({
    repository: "kelvimsantos/Robotomia",
    branch: "main",
    signals: "timeout\nmemória ok",
    questions: "priorizar?",
    maxProposals: 99
  });
  assert.equal(result.repository, "kelvimsantos/Robotomia");
  assert.equal(result.proposals.length, 1);
  assert.equal(calls[0].maxProposals, 3);
  assert.deepEqual(calls[0].signals, ["timeout", "memória ok"]);

  await assert.rejects(
    () => service.generateProposals({ repository: "outro/projeto", branch: "main", signals: "x" }),
    /não permitido/
  );
});

test("evolution: runner respeita allowlist de repositórios", async () => {
  await assert.rejects(
    () => startEvolutionRun({
      client: fakeClient(),
      proposal,
      repository: "outro/projeto",
      branch: "main",
      allowedRepositories: ["kelvimsantos/Robotomia"]
    }),
    /não permitido/
  );

  await assert.rejects(
    () => startRollbackRun({
      client: fakeClient(),
      repository: "outro/projeto",
      branch: "main",
      confirm: true,
      allowedRepositories: ["kelvimsantos/Robotomia"]
    }),
    /não permitido/
  );
});
