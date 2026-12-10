// server/evolution/services/runService.js
// 🧩 Serviço de aplicação das runs: repositório, OpenHands e persistência.
import { normalizeRepository } from "../domain/repositoryContext.js";
import { forbidden, notFound } from "../domain/errors.js";
import {
  startEvolutionRun,
  startRollbackRun,
  refreshEvolutionRun
} from "./runOrchestrator.js";

export function createRunService({ runRepository, clientFactory, config }) {
  function assertAccess(run, { actor = "", admin = false } = {}) {
    if (!admin && run.requestedBy !== actor) throw forbidden("Acesso negado a esta run.");
  }

  async function activeRepository() {
    const latest = await runRepository.latest();
    if (latest?.repository) return latest.repository;
    if (config.activeRepository) return normalizeRepository(config.activeRepository);
    return "";
  }

  async function startProposalRun({ proposal, repository, branch, requestedBy = "", allowSwitch = false } = {}) {
    const active = await activeRepository();
    const run = await startEvolutionRun({
      client: clientFactory(),
      proposal,
      repository,
      branch,
      activeRepository: active,
      allowSwitch,
      allowedRepositories: config.repositories,
      requestedBy,
      repositoryUrl: `https://github.com/${repository}`
    });
    return runRepository.create(run);
  }

  async function startRollback({ repository, branch, commit = "", confirm = false, requestedBy = "", allowSwitch = false } = {}) {
    const active = await activeRepository();
    const run = await startRollbackRun({
      client: clientFactory(),
      repository,
      branch,
      commit,
      confirm,
      activeRepository: active,
      allowSwitch,
      allowedRepositories: config.repositories,
      requestedBy
    });
    return runRepository.create(run);
  }

  async function refreshRun(runOrId, { actor = "", admin = false } = {}) {
    const doc = typeof runOrId === "string"
      ? await runRepository.findById(runOrId)
      : runOrId;
    if (!doc) throw notFound("Run não encontrada.");
    if (typeof runOrId === "string") assertAccess(doc, { actor, admin });

    const refreshed = await refreshEvolutionRun({
      client: clientFactory(),
      run: doc.toObject ? doc.toObject() : doc,
      config
    });

    if (doc.set) {
      const { _id, createdAt, updatedAt, ...updates } = refreshed;
      doc.set(updates);
      await runRepository.save(doc);
      return doc;
    }
    return refreshed;
  }

  async function listRuns({ actor = "", admin = false, limit = 20 } = {}) {
    return runRepository.list({ requestedBy: actor, admin, limit });
  }

  async function getRun(id, { actor = "", admin = false } = {}) {
    const run = await runRepository.findByIdLean(id);
    if (!run) throw notFound("Run não encontrada.");
    assertAccess(run, { actor, admin });
    return run;
  }

  return {
    activeRepository,
    startProposalRun,
    startRollback,
    refreshRun,
    listRuns,
    getRun
  };
}
