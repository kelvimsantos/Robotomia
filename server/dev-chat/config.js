// ⚙️ Configuração do Dev Chat com OpenHands.
const TEST_CONFIG = {
  enabled: true,
  repositories: ["kelvimsantos/Robotomia"],
  activeRepository: "kelvimsantos/Robotomia",
  defaultBranch: "master",
  maxConversations: 20,
  openhands: {
    baseUrl: "https://app.all-hands.dev",
    apiKey: ""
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

export function loadDevChatConfig(env = process.env) {
  const productionGuard = env.NODE_ENV === "production" && env.DEV_CHAT_ENABLED === undefined;
  return {
    enabled: parseBoolean(env.DEV_CHAT_ENABLED, TEST_CONFIG.enabled) && !productionGuard,
    repositories: parseList(
      env.DEV_CHAT_REPOSITORIES ?? env.EVOLUTION_REPOSITORIES,
      TEST_CONFIG.repositories
    ),
    activeRepository: env.DEV_CHAT_ACTIVE_REPOSITORY
      || env.EVOLUTION_ACTIVE_REPOSITORY
      || TEST_CONFIG.activeRepository,
    defaultBranch: env.DEV_CHAT_DEFAULT_BRANCH
      || env.EVOLUTION_DEFAULT_BRANCH
      || TEST_CONFIG.defaultBranch,
    maxConversations: parseNumber(env.DEV_CHAT_MAX_CONVERSATIONS, TEST_CONFIG.maxConversations),
    openhands: {
      baseUrl: env.OPENHANDS_BASE_URL || TEST_CONFIG.openhands.baseUrl,
      apiKey: env.OPENHANDS_CLOUD_API_KEY || env.OPENHANDS_API_KEY || TEST_CONFIG.openhands.apiKey
    }
  };
}

export function isDevChatEnabled(env = process.env) {
  return loadDevChatConfig(env).enabled;
}

export { TEST_CONFIG };
