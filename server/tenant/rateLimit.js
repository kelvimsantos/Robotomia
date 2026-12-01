// server/tenant/rateLimit.js
// 🚦 Protege a cota de IA de cada conta sem depender de Redis.
const buckets = new Map();
const WINDOW_MS = Number(process.env.TENANT_CHAT_WINDOW_MINUTES || 5) * 60 * 1000;
const MAX = Number(process.env.TENANT_CHAT_MAX_PER_WINDOW || 30);

export function allowTenantChat(userId, { max = MAX, windowMs = WINDOW_MS } = {}) {
  const key = String(userId || "");
  if (!key) return false;
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now - entry.start >= windowMs) {
    buckets.set(key, { start: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

export function resetTenantChatLimit(userId) {
  buckets.delete(String(userId || ""));
}

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of buckets.entries()) {
    if (now - entry.start > WINDOW_MS * 2) buckets.delete(key);
  }
}, 5 * 60 * 1000);
cleanup.unref?.();
