// server/evolution/domain/policy.js
// 🛡️ Regras imutáveis do loop de evolução. O OpenHands nunca deve alterar
// este arquivo, a aprovação ou o executor sem revisão humana explícita.

export const FORBIDDEN_PATHS = [
  ".env",
  ".env.*",
  "server/account/crypto.js",
  "server/evolution/domain/policy.js",
  "server/evolution/http/routes.js",
  "server/evolution/services/runOrchestrator.js",
  "server/evolution/services/runService.js",
  "server/evolution/services/mergeService.js",
  "server/evolution/adapters/githubClient.js",
  "server/evolution/config.js",
  "server/evolution/index.js",
  "render.yaml",
  ".github/workflows/**"
];

export const RISK_LEVELS = ["low", "medium", "high"];

export function normalizeFilePath(value) {
  return String(value || "")
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .trim();
}

export function isForbiddenPath(file) {
  const normalized = normalizeFilePath(file);
  if (!normalized) return true;
  return FORBIDDEN_PATHS.some((pattern) => {
    if (pattern.endsWith("/**")) {
      return normalized === pattern.slice(0, -3) || normalized.startsWith(pattern.slice(0, -2));
    }
    if (pattern.includes("*")) {
      const regex = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
      return regex.test(normalized);
    }
    return normalized === pattern;
  });
}

export function validateProposal(proposal = {}) {
  const title = String(proposal.title || "").trim().slice(0, 120);
  if (!title) throw new Error("A proposta precisa de um título.");

  const files = Array.isArray(proposal.files)
    ? proposal.files.map(normalizeFilePath).filter(Boolean)
    : [];
  if (!files.length) throw new Error("A proposta precisa listar os arquivos que pretende alterar.");

  const forbidden = files.filter(isForbiddenPath);
  if (forbidden.length) {
    throw new Error(`Arquivos protegidos não podem ser alterados pelo loop: ${forbidden.join(", ")}.`);
  }

  const risk = RISK_LEVELS.includes(proposal.risk) ? proposal.risk : "high";
  if (risk === "high" && proposal.manualReview !== true) {
    throw new Error("Propostas de risco alto exigem manualReview: true.");
  }

  return {
    id: String(proposal.id || "").trim().slice(0, 40),
    title,
    summary: String(proposal.summary || "").trim().slice(0, 2000),
    files,
    tests: Array.isArray(proposal.tests) ? proposal.tests.map(String) : [],
    acceptance: String(proposal.acceptance || "").trim().slice(0, 2000),
    rollback: String(proposal.rollback || "").trim().slice(0, 1000),
    risk,
    manualReview: proposal.manualReview === true
  };
}
