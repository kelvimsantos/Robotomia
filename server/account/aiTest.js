// server/account/aiTest.js
// 🧠 Testa a chave/modelo da IA do usuário sem salvar nada.
import { providerInfo } from "./validation.js";

function joinUrl(base, path) {
  const clean = String(base || "").replace(/\/+$/, "");
  if (!clean) return path;
  if (clean.endsWith(path)) return clean;
  return `${clean}${path}`;
}

function buildRequest({ provider, model, baseUrl, apiKey }) {
  const info = providerInfo(provider);
  const base = baseUrl || info.defaultBaseUrl;
  const key = String(apiKey || "").trim();
  const messages = [{ role: "user", content: "Responda apenas: OK" }];

  if (provider === "ollama") {
    const url = base.endsWith("/api/chat") ? base : joinUrl(base, "/api/chat");
    return {
      url,
      headers: { "Content-Type": "application/json" },
      body: { model, messages, stream: false, options: { num_predict: 8 } }
    };
  }

  const url = base.endsWith("/chat/completions")
    ? base
    : joinUrl(base || "https://api.groq.com/openai/v1", "/chat/completions");
  return {
    url,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {})
    },
    body: { model, messages, max_tokens: 8, temperature: 0 }
  };
}

export async function testAiConfig(config) {
  const { url, headers, body } = buildRequest(config);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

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
    const sample = config.provider === "ollama"
      ? data?.message?.content
      : data?.choices?.[0]?.message?.content;
    return {
      ok: true,
      provider: config.provider,
      model: config.model,
      latencyMs: Date.now() - started,
      sample: String(sample || "OK").slice(0, 80)
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("A IA demorou demais para responder.");
    }
    throw new Error(error.message || "Não foi possível testar a IA.");
  } finally {
    clearTimeout(timer);
  }
}
