// server/memory/retention.js
// 🧹 Política de retenção para a estrutura gratuita (Mongo Atlas ~512 MB).
// O TTL é aplicado por CAMPO (`expiresAt`), então o valor pode mudar por env
// sem recriar índices. Documentos sem `expiresAt` (ou com null) nunca expiram:
// é assim que momentos importantes ficam imortais.
const DAY_MS = 24 * 60 * 60 * 1000;

function positiveNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

// Conversas cruas: 30 dias por padrão (ver MemoryType "conversation").
export function interactionRetentionDays() {
  return positiveNumber(process.env.MEMORY_RETENTION_DAYS, 30);
}

// Resumos de contexto por tag: 90 dias por padrão (ver MemoryType "context").
export function contextRetentionDays() {
  return positiveNumber(process.env.MEMORY_CONTEXT_RETENTION_DAYS, 90);
}

export function expiryFromNow(days) {
  return new Date(Date.now() + positiveNumber(days, 0) * DAY_MS);
}

// Importantes (permanent) retornam `undefined` para que o campo fique ausente
// e o índice TTL ignore o documento.
export function expiryForRetention(days, { permanent = false } = {}) {
  return permanent ? undefined : expiryFromNow(days);
}
