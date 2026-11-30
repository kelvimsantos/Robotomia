// server/core/preferences.js
// ❤️ Gostos e desgostos com EVIDÊNCIA e CONFIANÇA.
//
// Uma única emoção não vira preferência permanente. Cada sinal soma para um
// score assinado (+ gosta / − não gosta). Só promovemos para `likes`/`dislikes`
// quando o score cruza um limiar, e preferências explícitas do usuário pesam
// mais. O score assinado também resolve contradições naturalmente (se cruza o
// zero, muda de lado).
export const LIKE_THRESHOLD = 2;
export const DISLIKE_THRESHOLD = -2;
export const MAX_PROMOTED = 12;
const MAX_ABS_SCORE = 20;

export function normalizePreferenceValue(value) {
  return String(value || "").trim().toLowerCase().slice(0, 60);
}

function clampScore(value) {
  return Math.max(-MAX_ABS_SCORE, Math.min(MAX_ABS_SCORE, value));
}

// 🧱 Registra um sinal (+/-) e devolve a nova lista (função pura).
export function mergePreference(preferences = [], { value, delta = 0, explicit = false, now = new Date() } = {}) {
  const v = normalizePreferenceValue(value);
  const amount = Number(delta);
  if (!v || !Number.isFinite(amount) || amount === 0) return preferences;

  const list = (Array.isArray(preferences) ? preferences : []).map((p) => ({ ...p }));
  let entry = list.find((p) => p.value === v);
  if (!entry) {
    entry = { value: v, score: 0, evidence: 0, explicit: false, firstSeen: now, lastSeen: now };
    list.push(entry);
  }

  const boost = explicit ? amount * 2 : amount;
  entry.score = clampScore(Number(entry.score || 0) + boost);
  entry.evidence = Number(entry.evidence || 0) + 1;
  entry.explicit = Boolean(entry.explicit) || Boolean(explicit);
  entry.firstSeen = entry.firstSeen || now;
  entry.lastSeen = now;
  return list;
}

function capKeepExplicit(entries, max) {
  const sorted = [...entries].sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  const explicit = sorted.filter((e) => e.explicit);
  const rest = sorted.filter((e) => !e.explicit);
  return [...explicit, ...rest].slice(0, Math.max(max, explicit.length)).map((e) => e.value);
}

// 🧱 Deriva as listas promovidas (likes/dislikes) a partir dos scores.
export function selectPromoted(preferences = [], { max = MAX_PROMOTED } = {}) {
  const list = Array.isArray(preferences) ? preferences : [];
  return {
    likes: capKeepExplicit(list.filter((p) => Number(p.score) >= LIKE_THRESHOLD), max),
    dislikes: capKeepExplicit(list.filter((p) => Number(p.score) <= DISLIKE_THRESHOLD), max)
  };
}

// 🔁 Migração: bancos antigos só tinham `likes`/`dislikes` (strings).
// Semeia scores no limiar para que continuem promovidos.
export function seedPreferencesFromLists(likes = [], dislikes = [], now = new Date()) {
  const map = new Map();
  for (const value of likes || []) {
    const v = normalizePreferenceValue(value);
    if (v) map.set(v, { value: v, score: LIKE_THRESHOLD, evidence: 2, explicit: false, firstSeen: now, lastSeen: now });
  }
  for (const value of dislikes || []) {
    const v = normalizePreferenceValue(value);
    if (v) map.set(v, { value: v, score: DISLIKE_THRESHOLD, evidence: 2, explicit: false, firstSeen: now, lastSeen: now });
  }
  return [...map.values()];
}
