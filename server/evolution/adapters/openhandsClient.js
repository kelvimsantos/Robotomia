// server/evolution/adapters/openhandsClient.js
// 🤝 Cliente mínimo da OpenHands Cloud API. O cliente só executa o que foi
// aprovado; ele não decide nem aprova mudanças.

const DEFAULT_BASE_URL = "https://app.all-hands.dev";

export function firstItem(payload) {
  if (!payload) return null;
  if (Array.isArray(payload)) return payload[0] || null;
  if (Array.isArray(payload.items)) return payload.items[0] || null;
  if (Array.isArray(payload.data)) return payload.data[0] || null;
  return payload;
}

export function createOpenHandsClient({
  baseUrl = process.env.OPENHANDS_BASE_URL || DEFAULT_BASE_URL,
  apiKey = process.env.OPENHANDS_CLOUD_API_KEY || process.env.OPENHANDS_API_KEY,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!apiKey) throw new Error("OPENHANDS_API_KEY não configurada.");
  if (typeof fetchImpl !== "function") throw new Error("fetch indisponível para o cliente OpenHands.");

  const root = String(baseUrl).replace(/\/+$/, "");

  async function request(pathname, options = {}) {
    const response = await fetchImpl(`${root}${pathname}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(options.headers || {})
      }
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    if (!response.ok) {
      const detail = body?.error || body?.detail || body?.message || text || `HTTP ${response.status}`;
      const error = new Error(`OpenHands ${response.status}: ${String(detail).slice(0, 500)}`);
      error.status = response.status;
      error.code = "openhands_error";
      throw error;
    }
    return body;
  }

  return {
    baseUrl: root,

    startConversation({ repository, branch, prompt, title }) {
      return request("/api/v1/app-conversations", {
        method: "POST",
        body: JSON.stringify({
          initial_message: { content: [{ type: "text", text: prompt }] },
          selected_repository: repository,
          selected_branch: branch,
          ...(title ? { title } : {})
        })
      });
    },

    getStartTask(startTaskId) {
      return request(`/api/v1/app-conversations/start-tasks?ids=${encodeURIComponent(startTaskId)}`);
    },

    getConversation(appConversationId) {
      return request(`/api/v1/app-conversations?ids=${encodeURIComponent(appConversationId)}`);
    },

    getEvents(appConversationId, limit = 100) {
      return request(
        `/api/v1/conversation/${encodeURIComponent(appConversationId)}/events/search?limit=${encodeURIComponent(limit)}`
      );
    },

    sendMessage(appConversationId, text, { run = true } = {}) {
      return request(`/api/v1/app-conversations/${encodeURIComponent(appConversationId)}/send-message`, {
        method: "POST",
        body: JSON.stringify({
          role: "user",
          content: [{ type: "text", text: String(text || "") }],
          run
        })
      });
    },

    resumeSandbox(sandboxId) {
      return request(`/api/v1/sandboxes/${encodeURIComponent(sandboxId)}/resume`, {
        method: "POST"
      });
    }
  };
}

export async function waitForStartTask(client, startTaskId, {
  timeoutMs = 120_000,
  intervalMs = 2_000,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now()
} = {}) {
  const startedAt = now();
  let last = null;
  while (now() - startedAt < timeoutMs) {
    last = await client.getStartTask(startTaskId);
    const item = firstItem(last);
    if (item?.app_conversation_id) return item;
    if (String(item?.status || "").toLowerCase() === "failed") {
      throw new Error(`Falha ao iniciar conversa OpenHands: ${item?.error || "start task failed"}`);
    }
    await sleep(intervalMs);
  }
  throw new Error("Tempo esgotado aguardando a conversa OpenHands ficar pronta.");
}
