// server/tenant/ai.js
// 🧠 Cliente de IA do tenant: usa a chave/modelo da própria conta.
import { providerInfo } from "../account/validation.js";

function joinUrl(base, path) {
  const clean = String(base || "").replace(/\/+$/, "");
  if (!clean) return path;
  if (clean.endsWith(path)) return clean;
  return `${clean}${path}`;
}

export function aiConfigured(config = {}) {
  const info = providerInfo(config.provider);
  if (!info) return false;
  if (!String(config.model || "").trim()) return false;
  if (info.requiresKey && !String(config.apiKey || "").trim()) return false;
  if (config.provider === "openai-compatible" && !String(config.baseUrl || "").trim()) return false;
  return true;
}

function buildRequest(config, prompt) {
  const info = providerInfo(config.provider);
  const base = String(config.baseUrl || info?.defaultBaseUrl || "").trim();
  const key = String(config.apiKey || "").trim();
  const messages = [{ role: "user", content: prompt }];

  if (config.provider === "ollama") {
    return {
      url: joinUrl(base || "http://localhost:11434", "/api/chat"),
      headers: { "Content-Type": "application/json" },
      body: {
        model: config.model,
        messages,
        stream: false,
        options: { temperature: 0.8, num_predict: 450 }
      }
    };
  }

  const url = joinUrl(base || "https://api.groq.com/openai/v1", "/chat/completions");
  return {
    url,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {})
    },
    body: {
      model: config.model,
      messages,
      max_tokens: 450,
      temperature: 0.8
    }
  };
}

export async function askTenantAI(config, prompt) {
  if (!aiConfigured(config)) {
    throw new Error("IA não configurada para esta conta.");
  }
  const { url, headers, body } = buildRequest(config, prompt);
  const timeout = Number(process.env.TENANT_AI_TIMEOUT_MS || 20000);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`A IA respondeu HTTP ${response.status}.`);
    }
    const data = await response.json();
    const content = config.provider === "ollama"
      ? data?.message?.content
      : data?.choices?.[0]?.message?.content;
    const text = String(content || "").trim();
    if (!text) throw new Error("A IA respondeu vazio.");
    return text;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("A IA demorou demais para responder.");
    }
    throw new Error(error.message || "Falha ao falar com a IA.");
  } finally {
    clearTimeout(timer);
  }
}
