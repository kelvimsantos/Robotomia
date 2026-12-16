// ✅ Merge de Pull Request aprovado pela Oficina de Evolução.
import { createGitHubClient, parsePullRequestUrl } from "../adapters/githubClient.js";
import { isForbiddenPath } from "../domain/policy.js";
import { normalizeRepository } from "../domain/repositoryContext.js";
import { conflict, forbidden, notFound } from "../domain/errors.js";

const MERGE_METHODS = ["merge", "squash", "rebase"];

export function createMergeService({
  runRepository,
  config,
  githubFactory = () => createGitHubClient({ token: config.github?.token })
}) {
  async function mergeRun(id, { actor = "", admin = false, method = "squash", confirm = false } = {}) {
    if (!admin) throw forbidden("Acesso restrito ao administrador.");
    if (confirm !== true) throw conflict("Confirme o merge antes de continuar.");
    if (!config.github?.token) {
      const error = new Error("GITHUB_TOKEN não configurado para merge.");
      error.status = 503;
      error.code = "github_not_configured";
      throw error;
    }
    if (!MERGE_METHODS.includes(method)) throw conflict("Método de merge inválido.");

    const run = await runRepository.findById(id);
    if (!run) throw notFound("Run não encontrada.");
    if (!run.prUrl) throw conflict("A run ainda não tem Pull Request.");
    if (run.status !== "completed") throw conflict("A run ainda não terminou com sucesso.");
    if (run.mergedAt) throw conflict("Este Pull Request já foi mergeado pelo app.");

    const parsed = parsePullRequestUrl(run.prUrl);
    if (!parsed) throw conflict("A URL do Pull Request é inválida.");

    const repository = `${parsed.owner}/${parsed.repo}`;
    const allowed = (config.repositories || []).map(normalizeRepository);
    if (allowed.length && !allowed.includes(normalizeRepository(repository))) {
      throw forbidden(`Repositório não permitido para merge: ${repository}.`);
    }

    const client = githubFactory();
    const pull = await client.getPullRequest(parsed);
    if (pull.state !== "open") throw conflict("O Pull Request não está aberto.");
    if (pull.draft) throw conflict("O Pull Request está como draft.");
    const baseBranch = String(pull.base?.ref || "");
    if (baseBranch !== config.defaultBranch) {
      throw conflict(`O PR aponta para "${baseBranch || "branch desconhecida"}"; esperado "${config.defaultBranch}".`);
    }
    if (pull.mergeable === false) throw conflict("O GitHub não considera este Pull Request mergeável.");
    if (pull.mergeable === null) throw conflict("O GitHub ainda está calculando se o PR é mergeável. Tente novamente em alguns segundos.");
    if (pull.mergeable_state && pull.mergeable_state !== "clean") {
      throw conflict(`O GitHub informa o estado "${pull.mergeable_state}". Resolva CI, revisão ou conflitos antes do merge.`);
    }

    const files = await client.listPullRequestFiles(parsed);
    if (Number(pull.changed_files) > files.length) {
      throw conflict("O PR tem arquivos demais para validar os caminhos protegidos.");
    }
    const forbiddenFiles = files
      .flatMap((file) => [file.filename, file.previous_filename])
      .filter(Boolean)
      .filter(isForbiddenPath);
    if (forbiddenFiles.length) {
      throw forbidden(`O PR altera arquivos protegidos: ${forbiddenFiles.join(", ")}.`);
    }

    const result = await client.mergePullRequest({
      ...parsed,
      sha: pull.head?.sha,
      method,
      title: `${pull.title} (#${parsed.number})`,
      message: `Merge aprovado pela Oficina de Evolução por ${actor || "admin"}.`
    });
    if (result?.merged === false) {
      throw conflict(result?.message || "O GitHub recusou o merge.");
    }

    run.mergedAt = new Date();
    run.mergedBy = actor || "admin";
    run.mergeCommitSha = String(result?.sha || "");
    run.mergeMethod = method;
    run.lastMessage = `Pull Request mergeado por ${actor || "admin"} usando ${method}.`;
    await runRepository.save(run);
    return run;
  }

  return { mergeRun };
}
