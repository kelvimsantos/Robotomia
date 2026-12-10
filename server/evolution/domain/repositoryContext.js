// server/evolution/domain/repositoryContext.js
// 🧭 Contexto explícito de trabalho. Toda run precisa dizer em qual
// repositório e branch está agindo; trocar de repositório exige confirmação.

export const DEFAULT_BRANCH = "main";

const REPO_PART = /^[A-Za-z0-9_.-]+$/;
const BRANCH_PART = /^[A-Za-z0-9._/-]+$/;

export function normalizeRepository(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(?:https?:\/\/github\.com\/)?([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  if (!match) throw new Error("Repositório inválido. Use o formato owner/repo.");
  const repository = `${match[1]}/${match[2]}`;
  const [owner, repo] = repository.split("/");
  if (!REPO_PART.test(owner) || !REPO_PART.test(repo)) {
    throw new Error("Repositório inválido. Use apenas letras, números, ponto, hífen e underline.");
  }
  return repository;
}

export function normalizeBranch(value) {
  const branch = String(value || DEFAULT_BRANCH).trim();
  if (!branch || branch.length > 120) throw new Error("Branch inválida.");
  if (!BRANCH_PART.test(branch)) throw new Error("Branch inválida.");
  if (branch.startsWith("-") || branch.includes("..") || branch.endsWith("/") || branch.endsWith(".lock")) {
    throw new Error("Branch inválida.");
  }
  return branch;
}

export function allowedRepositories(env = process.env) {
  const raw = String(env.EVOLUTION_REPOSITORIES || "").trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map(normalizeRepository);
}

export function resolveWorkContext(input = {}, options = {}) {
  const repository = normalizeRepository(input.repository);
  const branch = normalizeBranch(input.branch);
  const allowed = (options.allowedRepositories ?? allowedRepositories(options.env))
    .map(normalizeRepository);
  if (allowed.length && !allowed.includes(repository)) {
    throw new Error(`Repositório não permitido: ${repository}. Permitidos: ${allowed.join(", ")}.`);
  }

  const activeRepository = options.activeRepository
    ? normalizeRepository(options.activeRepository)
    : null;
  if (activeRepository && activeRepository !== repository && options.allowSwitch !== true) {
    throw new Error(
      `Troca de repositório bloqueada. Run ativa em ${activeRepository}; solicitado ${repository}. ` +
      "Envie switchRepository: true para confirmar a troca."
    );
  }

  return {
    repository,
    branch,
    label: `${repository}@${branch}`,
    switched: Boolean(activeRepository && activeRepository !== repository)
  };
}

export function describeWorkContext(context) {
  return `Repositório: ${context.repository} · Branch: ${context.branch}`;
}
