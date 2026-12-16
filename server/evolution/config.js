// server/evolution/config.js
// ⚙️ Configuração da Oficina de Evolução.
//
// 🔧 Valores de teste ficam aqui para facilitar o desenvolvimento local.
// Em produção, sobrescreva pelas variáveis de ambiente indicadas abaixo.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODULES_PATH = path.join(__dirname, "../config/modules.json");

export const TEST_CONFIG = {
  enabled: true,
  repositories: ["kelvimsantos/Robotomia"],
  activeRepository: "kelvimsantos/Robotomia",
  defaultBranch: "master",
  requirePr: true,
  maxProposalsPerCheckin: 10,
  maxRunsPerCheckin: 5,
  openhands: {
    baseUrl: "https://app.all-hands.dev",
    // Para teste local, cole a chave aqui ou use OPENHANDS_CLOUD_API_KEY.
    // Nunca comite uma chave real.
    apiKey: ""
  },
  github: {
    token: ""
  }
};

function parseList(value, fallback) {
  if (value === undefined) return [...fallback];
  const raw = String(value || "").trim();
  if (!raw) return [];
  return raw.split(",").map((item) => item.trim()).filter(Boolean);
}

function parseBoolean(value, fallback) {
  if (value === undefined) return fallback;
  return String(value).toLowerCase() === "true";
}

function parseNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

export function loadEvolutionConfig(env = process.env) {
  const productionGuard = env.NODE_ENV === "production" && env.EVOLUTION_ENABLED === undefined;
  return {
    enabled: parseBoolean(env.EVOLUTION_ENABLED, TEST_CONFIG.enabled) && !productionGuard,
    repositories: parseList(env.EVOLUTION_REPOSITORIES, TEST_CONFIG.repositories),
    activeRepository: env.EVOLUTION_ACTIVE_REPOSITORY || TEST_CONFIG.activeRepository,
    defaultBranch: env.EVOLUTION_DEFAULT_BRANCH || TEST_CONFIG.defaultBranch,
    requirePr: parseBoolean(env.EVOLUTION_REQUIRE_PR, TEST_CONFIG.requirePr),
    maxProposalsPerCheckin: parseNumber(env.EVOLUTION_MAX_PROPOSALS, TEST_CONFIG.maxProposalsPerCheckin),
    maxRunsPerCheckin: parseNumber(env.EVOLUTION_MAX_RUNS, TEST_CONFIG.maxRunsPerCheckin),
    openhands: {
      baseUrl: env.OPENHANDS_BASE_URL || TEST_CONFIG.openhands.baseUrl,
      apiKey: env.OPENHANDS_CLOUD_API_KEY || env.OPENHANDS_API_KEY || TEST_CONFIG.openhands.apiKey
    },
    github: {
      token: env.GITHUB_TOKEN || env.GITHUB_MERGE_TOKEN || TEST_CONFIG.github.token
    }
  };
}

export function isEvolutionEnabled(env = process.env) {
  if (!loadEvolutionConfig(env).enabled) return false;
  try {
    const modules = JSON.parse(fs.readFileSync(MODULES_PATH, "utf8"));
    if (modules?.modules?.evolution === false) return false;
  } catch {
    // Se o arquivo não existir, a configuração local ainda vale.
  }
  return true;
}
