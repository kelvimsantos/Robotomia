// server/evolution/services/checkinService.js
// 🧩 Serviço de aplicação do check-in: criar, aprovar, executar e atualizar.
import { createCheckin } from "../domain/checkin.js";
import {
  decideProposal,
  canRunProposal,
  summarizeProposalStatus
} from "../domain/proposal.js";
import { forbidden, notFound, conflict } from "../domain/errors.js";
import { resolveWorkContext } from "../domain/repositoryContext.js";

function plain(value) {
  return value?.toObject ? value.toObject() : value;
}

export function createCheckinService({ checkinRepository, runService, proposalGenerator, config }) {
  function assertAccess(checkin, { actor = "", admin = false } = {}) {
    if (!admin && checkin.createdBy !== actor) throw forbidden("Acesso negado a este check-in.");
  }

  function statusOf(checkin) {
    return summarizeProposalStatus((checkin.proposals || []).map(plain));
  }

  async function create(input = {}, { actor = "" } = {}) {
    const doc = createCheckin({
      ...input,
      createdBy: actor,
      config
    });
    return checkinRepository.create(doc);
  }

  async function list({ actor = "", admin = false, limit = 20 } = {}) {
    return checkinRepository.list({ requestedBy: actor, admin, limit });
  }

  async function get(id, { actor = "", admin = false } = {}) {
    const checkin = await checkinRepository.findByIdLean(id);
    if (!checkin) throw notFound("Check-in não encontrado.");
    assertAccess(checkin, { actor, admin });
    return checkin;
  }

  async function generateProposals({ repository, branch, signals, questions, maxProposals } = {}) {
    if (!proposalGenerator) throw new Error("Gerador de IA não configurado.");
    const context = resolveWorkContext(
      { repository, branch: branch || config.defaultBranch },
      { allowedRepositories: config.repositories || [] }
    );
    const maxConfigured = Number(config.maxProposalsPerCheckin) || 10;
    const limit = Math.max(1, Math.min(Number(maxProposals) || maxConfigured, maxConfigured));
    const toList = (value) => Array.isArray(value)
      ? value.map((item) => String(item || "").trim()).filter(Boolean)
      : String(value || "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean);

    const result = await proposalGenerator.generate({
      repository: context.repository,
      branch: context.branch,
      signals: toList(signals),
      questions: toList(questions),
      maxProposals: limit
    });
    return { ...result, repository: context.repository, branch: context.branch };
  }

  async function decide(id, proposalId, { decision, comment = "", actor = "", admin = false } = {}) {
    const checkin = await checkinRepository.findById(id);
    if (!checkin) throw notFound("Check-in não encontrado.");
    assertAccess(checkin, { actor, admin });

    const proposal = checkin.proposals.find((item) => item.id === proposalId);
    if (!proposal) throw notFound("Proposta não encontrada.");

    const result = decideProposal(plain(proposal), { decision, comment, actor });
    if (proposal.set) proposal.set(result.proposal);
    else Object.assign(proposal, result.proposal);
    checkin.events.push(result.event);
    checkin.status = statusOf(checkin);

    if (checkin.status === "approved" || checkin.status === "partially_approved") {
      checkin.approvedBy = actor;
      checkin.approvedAt = new Date();
    }
    if (checkin.status === "rejected") checkin.closedAt = new Date();

    await checkinRepository.save(checkin);
    return checkin;
  }

  async function runProposal(id, proposalId, { actor = "", admin = false, allowSwitch = false } = {}) {
    const checkin = await checkinRepository.findById(id);
    if (!checkin) throw notFound("Check-in não encontrado.");
    assertAccess(checkin, { actor, admin });

    const proposal = checkin.proposals.find((item) => item.id === proposalId);
    if (!proposal) throw notFound("Proposta não encontrada.");
    if (!canRunProposal(plain(proposal))) {
      throw conflict("A proposta precisa estar aprovada e ainda não pode ter sido executada.");
    }
    const maxRuns = Number(config.maxRunsPerCheckin) || 5;
    const startedRuns = checkin.proposals.filter((item) => item.runId).length;
    if (startedRuns >= maxRuns) {
      throw conflict(`Limite de ${maxRuns} runs por check-in atingido.`);
    }

    const run = await runService.startProposalRun({
      proposal: plain(proposal),
      repository: checkin.repository,
      branch: checkin.branch,
      requestedBy: actor,
      allowSwitch
    });

    proposal.runId = String(run._id || run.id || "");
    proposal.status = "running";
    proposal.runStatus = run.status || "starting";
    checkin.events.push({
      type: "run_started",
      actor,
      message: `Proposta ${proposalId}: run ${proposal.runId} iniciada.`,
      at: new Date()
    });
    checkin.status = statusOf(checkin);
    await checkinRepository.save(checkin);
    return { checkin, run };
  }

  async function refresh(id, { actor = "", admin = false } = {}) {
    const checkin = await checkinRepository.findById(id);
    if (!checkin) throw notFound("Check-in não encontrado.");
    assertAccess(checkin, { actor, admin });

    for (const proposal of checkin.proposals) {
      if (!proposal.runId) continue;
      const previous = proposal.status;
      try {
        const run = await runService.refreshRun(proposal.runId, { actor, admin });
        proposal.runStatus = run.status || "";
        proposal.prUrl = run.prUrl || "";
        proposal.lastMessage = run.lastMessage || "";
        proposal.mergedAt = run.mergedAt || null;
        proposal.mergedBy = run.mergedBy || "";
        proposal.mergeCommitSha = run.mergeCommitSha || "";

        if (run.status === "completed") proposal.status = "completed";
        else if (run.status === "failed") proposal.status = "failed";
        else if (run.status === "needs_review") proposal.status = "needs_review";
        else proposal.status = "running";
      } catch (error) {
        proposal.status = "needs_review";
        proposal.runStatus = "refresh_error";
        proposal.lastMessage = `Falha ao atualizar: ${error.message || "erro desconhecido"}`;
      }

      if (previous !== proposal.status) {
        checkin.events.push({
          type: `proposal_${proposal.status}`,
          actor,
          message: `Proposta ${proposal.id}: ${proposal.status}.`,
          at: new Date()
        });
      }
    }

    checkin.status = statusOf(checkin);
    if (checkin.status === "completed") checkin.closedAt = checkin.closedAt || new Date();
    await checkinRepository.save(checkin);
    return checkin;
  }

  return { create, list, get, generateProposals, decide, runProposal, refresh };
}
