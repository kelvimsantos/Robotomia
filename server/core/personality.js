// server/core/personality.js - VERSÃO COMPLETA (aprendizado real)
import { robotState, bumpKnownTopic, getKnownTopics } from "./robotState.js";
import { mergePreference, selectPromoted } from "./preferences.js";

// Função para obter personalidade atual (traços + gostos + aspirações + conhecimento)
export function getPersonality() {
  return {
    traits: { ...robotState.personality.traits },
    likes: [...robotState.personality.likes],
    dislikes: [...robotState.personality.dislikes],
    aspirations: [...robotState.personality.aspirations],
    knownTopics: getKnownTopics(),
    preferences: (robotState.personality.preferences || []).map((p) => ({ ...p })),
    voice: { ...robotState.personality.voice },
    lastUpdated: robotState.lastUpdated
  };
}

// ❤️ Recalcula likes/dislikes promovidos a partir das evidências (score).
function rebuildPromotedPreferences() {
  const { likes, dislikes } = selectPromoted(robotState.personality.preferences || []);
  robotState.personality.likes = likes;
  robotState.personality.dislikes = dislikes;
}

// 🧠 Aprende de verdade com a interação: tópico + emoção → afinidade + evidência.
// Uma emoção isolada NÃO vira preferência: precisa cruzar o limiar de confiança.
export function learnFromInteraction(topic, emotion, intensity = 1) {
  if (!topic || !emotion) return;
  const e = String(emotion).toUpperCase();
  const positive = e === "JOY" || e === "CURIOSITY";
  const negative = e === "ANGER" || e === "SADNESS" || e === "SHAME";

  console.log(`🧠 Aprendendo: ${topic} (${e}, força ${intensity})`);

  // afinidade determinística no tópico (base das relações)
  const likeDelta = positive ? 8 * intensity : negative ? -10 * intensity : 1 * intensity;
  bumpKnownTopic(topic, likeDelta);

  const preferenceDelta = positive ? 1 * intensity : negative ? -1 * intensity : 0;
  if (preferenceDelta !== 0) {
    robotState.personality.preferences = mergePreference(robotState.personality.preferences, {
      value: topic,
      delta: preferenceDelta
    });
    rebuildPromotedPreferences();
    console.log(`❤️ Evidência registrada: ${topic} (score ${preferenceDelta > 0 ? "+" : ""}${preferenceDelta})`);
  }

  robotState.lastUpdated = new Date();
}

// 🗑️ Remove uma preferência explícita ou inferida pelo valor.
export function removePreference(value) {
  const v = String(value || "").trim().toLowerCase();
  if (!v) return false;
  const before = (robotState.personality.preferences || []).length;
  robotState.personality.preferences = (robotState.personality.preferences || [])
    .filter((entry) => entry.value !== v);
  rebuildPromotedPreferences();
  robotState.lastUpdated = new Date();
  return robotState.personality.preferences.length !== before;
}

function cleanTraitMap(traits = {}) {
  const out = {};
  if (!traits || typeof traits !== "object" || Array.isArray(traits)) return out;
  for (const [rawName, rawValue] of Object.entries(traits)) {
    const name = String(rawName || "").trim().toLowerCase().replace(/\s+/g, "_").slice(0, 30);
    const number = Number(rawValue);
    if (!/^[a-z0-9_]{2,30}$/.test(name) || !Number.isFinite(number)) continue;
    out[name] = Math.max(0, Math.min(1, number));
  }
  return out;
}

export function setTraits(traits = {}) {
  const merged = { ...robotState.personality.traits, ...cleanTraitMap(traits) };
  robotState.personality.traits = Object.fromEntries(Object.entries(merged).slice(-12));
  robotState.lastUpdated = new Date();
  return getPersonality();
}

export function removeTrait(name) {
  const key = String(name || "").trim().toLowerCase().replace(/\s+/g, "_");
  if (!key || !(key in robotState.personality.traits)) return false;
  delete robotState.personality.traits[key];
  robotState.lastUpdated = new Date();
  return true;
}

// 💥 Preferência explícita devolvida pela IA (ex: usuário revela que ama algo)
// Pesa mais que inferência e é promovida na hora.
export function applyExplicitPreference({ type, value } = {}) {
  if (!value || typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (!v) return null;
  const isDislike = String(type || "").toLowerCase() === "dislike";

  robotState.personality.preferences = mergePreference(robotState.personality.preferences, {
    value: v,
    delta: isDislike ? -2 : 2,
    explicit: true
  });
  bumpKnownTopic(v, isDislike ? -8 : 8);
  rebuildPromotedPreferences();
  robotState.lastUpdated = new Date();

  console.log(`💥 Preferência explícita registrada (${isDislike ? "não gosta" : "gosta"}): ${v}`);
  return { type: isDislike ? "dislike" : "like", value: v };
}

// 🎯 Gera novas aspirações a partir do que mais gosta (tópico com afinidade alta =
// vontade de explorar mais sobre ele)
export function maybeGenerateAspiration() {
  const aspirations = robotState.personality.aspirations;
  const candidates = getKnownTopics().filter(t => t.likeness >= 60 && t.interactions >= 2);

  candidates.forEach(t => {
    const idea = `explorar mais sobre ${t.topic}`;
    if (!aspirations.includes(idea)) {
      aspirations.push(idea);
      console.log(`🎯 Nova aspiração gerada: ${idea}`);
    }
  });

  if (aspirations.length > 12) {
    robotState.personality.aspirations = aspirations.slice(-12);
  }
  robotState.lastUpdated = new Date();
}