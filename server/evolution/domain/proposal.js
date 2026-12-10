// server/evolution/domain/proposal.js
// 📌 Regras de proposta e aprovação. Nenhuma proposta executa sem aprovação.
import { validateProposal } from "./policy.js";

export const DECISIONS = new Set(["approve", "reject", "request_changes"]);

export function normalizeProposal(raw, index = 0) {
  const safe = validateProposal(raw);
  const safeId = String(safe.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return {
    ...safe,
    id: safeId || `P${index + 1}`,
    status: "pending",
    decision: "",
    decisionComment: "",
    decidedBy: "",
    decidedAt: null,
    runId: "",
    runStatus: "",
    prUrl: "",
    lastMessage: ""
  };
}

export function decideProposal(proposal, { decision, comment = "", actor = "", at = new Date() } = {}) {
  if (!DECISIONS.has(decision)) throw new Error("Decisão inválida. Use approve, reject ou request_changes.");
  if (["running", "completed", "failed"].includes(proposal.status)) {
    throw new Error("Esta proposta já foi executada e não pode ser alterada.");
  }

  const status = decision === "approve"
    ? "approved"
    : decision === "reject"
      ? "rejected"
      : "changes_requested";

  return {
    proposal: {
      ...proposal,
      status,
      decision,
      decisionComment: String(comment || "").slice(0, 2000),
      decidedBy: String(actor || ""),
      decidedAt: at
    },
    event: {
      type: `proposal_${status}`,
      actor: String(actor || ""),
      message: `Proposta ${proposal.id}: ${decision}${comment ? ` — ${comment}` : ""}`,
      at
    }
  };
}

export function canRunProposal(proposal) {
  return proposal.status === "approved" && !proposal.runId;
}

export function summarizeProposalStatus(proposals = []) {
  const list = Array.isArray(proposals) ? proposals : [];
  if (!list.length) return "draft";
  if (list.some((p) => p.status === "running")) return "running";
  if (list.some((p) => p.status === "needs_review")) return "needs_review";
  if (list.every((p) => p.status === "completed")) return "completed";
  if (list.every((p) => p.status === "rejected")) return "rejected";
  if (list.some((p) => p.status === "approved" || p.status === "completed")) {
    return list.every((p) => p.status === "approved" || p.status === "completed")
      ? "approved"
      : "partially_approved";
  }
  return "pending_approval";
}
