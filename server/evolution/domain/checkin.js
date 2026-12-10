// server/evolution/domain/checkin.js
// 📄 Documento de check-in: observações, perguntas e propostas revisáveis.
import crypto from "node:crypto";
import { resolveWorkContext, describeWorkContext } from "./repositoryContext.js";
import { normalizeProposal, summarizeProposalStatus } from "./proposal.js";

function cleanList(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 50);
  }
  return String(value || "")
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 50);
}

function uniqueProposals(proposals) {
  const seen = new Set();
  return proposals.map((proposal, index) => {
    let id = proposal.id || `P${index + 1}`;
    let suffix = 1;
    while (seen.has(id)) {
      id = `${proposal.id || `P${index + 1}`}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    return { ...proposal, id };
  });
}

export function buildCheckinMarkdown({ cycle, context, signals, questions, proposals, createdAt }) {
  const table = proposals
    .map((p) => `| ${p.id} | ${p.title.replace(/\|/g, "\\|")} | ${p.risk} | ${p.files.join("<br>")} |`)
    .join("\n");

  const details = proposals
    .map((p) => [
      `### ${p.id} — ${p.title}`,
      "",
      p.summary ? `${p.summary}` : "",
      "",
      `- **Risco:** ${p.risk}`,
      `- **Arquivos:** ${p.files.map((file) => `\`${file}\``).join(", ")}`,
      p.tests.length ? `- **Testes:** ${p.tests.join(", ")}` : "",
      p.acceptance ? `- **Critérios de aceite:** ${p.acceptance}` : "",
      p.rollback ? `- **Rollback:** ${p.rollback}` : "",
      p.manualReview ? "- **Revisão manual obrigatória:** sim" : ""
    ].filter(Boolean).join("\n"))
    .join("\n\n");

  return [
    "---",
    `cycle: ${cycle}`,
    `repository: ${context.repository}`,
    `branch: ${context.branch}`,
    "status: pending_approval",
    `created_at: ${createdAt.toISOString()}`,
    "---",
    "",
    "# Check-in de Evolução",
    "",
    `**Contexto:** ${describeWorkContext(context)}`,
    "",
    "## O que observei",
    ...(signals.length ? signals.map((signal) => `- ${signal}`) : ["- Nenhum sinal informado."]),
    "",
    "## Perguntas para o usuário",
    ...(questions.length ? questions.map((question) => `- ${question}`) : ["- Nenhuma pergunta no momento."]),
    "",
    "## Propostas",
    "",
    "| ID | Título | Risco | Arquivos |",
    "|----|--------|-------|----------|",
    table || "| — | Nenhuma proposta | — | — |",
    "",
    details
  ].filter((line) => line !== undefined).join("\n");
}

export function createCheckin({
  repository,
  branch,
  signals = [],
  questions = [],
  proposals = [],
  createdBy = "",
  config = {},
  now = new Date()
} = {}) {
  const context = resolveWorkContext(
    { repository, branch: branch || config.defaultBranch },
    { allowedRepositories: config.repositories || [] }
  );
  if (!Array.isArray(proposals) || !proposals.length) {
    throw new Error("O check-in precisa de pelo menos uma proposta.");
  }
  const max = Number(config.maxProposalsPerCheckin) || 10;
  if (proposals.length > max) {
    throw new Error(`O check-in aceita no máximo ${max} propostas.`);
  }

  const normalized = uniqueProposals(proposals.map((proposal, index) => normalizeProposal(proposal, index)));
  const cycle = `${now.toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 6)}`;
  const safeSignals = cleanList(signals);
  const safeQuestions = cleanList(questions);
  const markdown = buildCheckinMarkdown({
    cycle,
    context,
    signals: safeSignals,
    questions: safeQuestions,
    proposals: normalized,
    createdAt: now
  });

  return {
    cycle,
    title: `Check-in de Evolução · ${cycle}`,
    repository: context.repository,
    branch: context.branch,
    status: summarizeProposalStatus(normalized),
    signals: safeSignals,
    questions: safeQuestions,
    markdown,
    proposals: normalized,
    createdBy: String(createdBy || ""),
    approvedBy: "",
    approvedAt: null,
    closedAt: null,
    events: [{
      type: "created",
      actor: String(createdBy || ""),
      message: `Check-in criado com ${normalized.length} proposta(s).`,
      at: now
    }]
  };
}
