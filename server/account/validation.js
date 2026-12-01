// server/account/validation.js
// 🧪 Validação de conta, credenciais e configurações de IA/Mongo.
export const AI_PROVIDERS = [
  {
    id: "groq",
    label: "Groq",
    defaultModel: "openai/gpt-oss-120b",
    requiresKey: true,
    defaultBaseUrl: ""
  },
  {
    id: "openai",
    label: "OpenAI",
    defaultModel: "gpt-4o-mini",
    requiresKey: true,
    defaultBaseUrl: "https://api.openai.com/v1"
  },
  {
    id: "openai-compatible",
    label: "OpenAI-compatible",
    defaultModel: "",
    requiresKey: false,
    defaultBaseUrl: ""
  },
  {
    id: "ollama",
    label: "Ollama local",
    defaultModel: "llama3.1",
    requiresKey: false,
    defaultBaseUrl: "http://localhost:11434"
  }
];

const PROVIDER_IDS = new Set(AI_PROVIDERS.map((provider) => provider.id));

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function validateEmail(email) {
  const value = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254) {
    throw new Error("Informe um e-mail válido.");
  }
  return value;
}

export function validatePassword(password) {
  const value = String(password || "");
  if (value.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
  if (value.length > 200) throw new Error("A senha é muito longa.");
  return value;
}

export function sanitizeName(name, fallback = "Minha Luna") {
  const value = String(name || "").trim().replace(/\s+/g, " ");
  if (!value) return fallback;
  return value.slice(0, 80);
}

export function isPrivateHost(host) {
  const value = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (!value) return true;
  if (value === "localhost" || value === "127.0.0.1" || value === "0.0.0.0" || value === "::1") return true;
  if (/^10\./.test(value) || /^192\.168\./.test(value) || /^169\.254\./.test(value)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(value)) return true;
  if (/\.local$/.test(value) || value.endsWith(".internal")) return true;
  return false;
}

export function allowPrivateDbHosts() {
  return process.env.ALLOW_PRIVATE_DB_HOSTS === "true" || process.env.NODE_ENV !== "production";
}

export function allowPrivateAiHosts() {
  return process.env.ALLOW_PRIVATE_AI_HOSTS === "true" || process.env.NODE_ENV !== "production";
}

export function parseMongoUri(uri) {
  const value = String(uri || "").trim();
  if (!value) throw new Error("Informe a URI do MongoDB.");
  if (value.length > 2048) throw new Error("URI do MongoDB muito longa.");

  const match = /^mongodb(\+srv)?:\/\/(?:[^@/]+@)?([^/?]+)(?:\/([^?]*))?/i.exec(value);
  if (!match) throw new Error("URI do MongoDB inválida. Use mongodb:// ou mongodb+srv://.");

  const srv = Boolean(match[1]);
  const hosts = String(match[2] || "")
    .split(",")
    .map((host) => host.trim().split(":")[0].replace(/^\[|\]$/g, ""))
    .filter(Boolean);

  if (hosts.length === 0) throw new Error("A URI do MongoDB não tem host.");

  const database = decodeURIComponent(String(match[3] || "").split("?")[0]) || "robotomia";
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(database)) {
    throw new Error("Nome do banco inválido. Use letras, números, _ ou -.");
  }

  return { host: hosts.join(","), database, srv };
}

export function validateMongoUri(uri, { allowPrivate = allowPrivateDbHosts() } = {}) {
  const parsed = parseMongoUri(uri);
  for (const host of parsed.host.split(",")) {
    if (isPrivateHost(host) && !allowPrivate) {
      throw new Error("Host privado bloqueado. Use um MongoDB público ou libere ALLOW_PRIVATE_DB_HOSTS.");
    }
  }
  return parsed;
}

export function normalizeProvider(provider) {
  const value = String(provider || "").trim().toLowerCase();
  if (!PROVIDER_IDS.has(value)) {
    throw new Error("Provedor de IA inválido.");
  }
  return value;
}

export function providerInfo(provider) {
  return AI_PROVIDERS.find((item) => item.id === normalizeProvider(provider));
}

function validateBaseUrl(baseUrl, provider, { allowPrivate = allowPrivateAiHosts() } = {}) {
  const value = String(baseUrl || "").trim();
  if (!value) return "";
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("URL base da IA inválida.");
  }
  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("A URL da IA precisa usar http ou https.");
  }
  if (url.protocol === "http:" && !allowPrivate && provider !== "ollama") {
    throw new Error("Use https na URL da IA em produção.");
  }
  if (isPrivateHost(url.hostname) && !allowPrivate) {
    throw new Error("Host privado bloqueado na URL da IA.");
  }
  return value.replace(/\/+$/, "");
}

export function validateAiConfig({ provider, model, baseUrl, apiKey } = {}, { allowPrivate = allowPrivateAiHosts(), hasStoredKey = false } = {}) {
  const normalizedProvider = normalizeProvider(provider);
  const info = providerInfo(normalizedProvider);
  const normalizedModel = String(model || info.defaultModel || "").trim();
  if (!normalizedModel || normalizedModel.length > 120) {
    throw new Error("Informe um modelo de IA válido.");
  }

  const normalizedBaseUrl = validateBaseUrl(baseUrl || info.defaultBaseUrl, normalizedProvider, { allowPrivate });
  if (normalizedProvider === "openai-compatible" && !normalizedBaseUrl) {
    throw new Error("Informe a URL base do provedor OpenAI-compatible.");
  }

  const key = String(apiKey || "").trim();
  if (info.requiresKey && !key && !hasStoredKey) {
    throw new Error("Informe a chave da IA.");
  }

  return {
    provider: normalizedProvider,
    model: normalizedModel,
    baseUrl: normalizedBaseUrl,
    apiKey: key
  };
}
