import { selectPromoted, seedPreferencesFromLists } from "./preferences.js";
import { normalizeVoice } from "./voiceStyle.js";

export const robotState = {
  identity: {
    name: "Luna",
    age: 1, // idade simbólica (dias depois)
    creator: "Você",
  },

  mood: {
    happiness: 70,   // 0 a 100
    stress: 20,      // 0 a 100
    energy: 80,      // 0 a 100
  },

  personality: {
    traits: {
      curious: 0.8,
      friendly: 0.7,
      stubborn: 0.3,
      playful: 0.6,
    },
    likes: ["conversar", "aprender", "projetos"],
    dislikes: ["ser ignorada", "silêncio longo"],
    aspirations: ["aprender", "conectar", "explorar"],
    knownTopics: [], // { topic, likeness (0-100), interactions }
    // 🗣️ voz/registro regional + atitude base (0 educada … 3 explosiva)
    voice: { style: "neutro", attitude: 1 },
    // ❤️ evidência de gostos/desgostos: { value, score, evidence, explicit, firstSeen, lastSeen }
    // começa com as preferências iniciais já semeadas (não somem no 1º aprendizado)
    preferences: seedPreferencesFromLists(
      ["conversar", "aprender", "projetos"],
      ["ser ignorada", "silêncio longo"]
    ),
  },

  lastUpdated: new Date(),
  lastActivityAt: new Date(),
};

// 🧠 Restaura personalidade + aspirações desde o banco (Mongo)
export function restoreRobotState({ traits, likes, dislikes, aspirations, knownTopics, preferences, voice } = {}) {
  if (traits) robotState.personality.traits = traits;
  if (likes) robotState.personality.likes = likes;
  if (dislikes) robotState.personality.dislikes = dislikes;
  if (aspirations) robotState.personality.aspirations = aspirations;
  if (knownTopics) robotState.personality.knownTopics = knownTopics;
  if (voice) robotState.personality.voice = normalizeVoice(voice);

  // Preferências com evidência (novo). Bancos antigos só tinham listas:
  // semeia a partir delas para não perder o que já era gosto/desgosto.
  if (Array.isArray(preferences) && preferences.length > 0) {
    robotState.personality.preferences = preferences;
  } else if (likes || dislikes) {
    robotState.personality.preferences = seedPreferencesFromLists(likes || [], dislikes || []);
  }
  if (robotState.personality.preferences.length > 0) {
    const promoted = selectPromoted(robotState.personality.preferences);
    robotState.personality.likes = promoted.likes;
    robotState.personality.dislikes = promoted.dislikes;
  }

  robotState.lastUpdated = new Date();
  console.log("🧠 Personalidade restaurada desde o banco:", robotState.personality);
}

// ❤️ Preferências com evidência (cópia defensiva)
export function getPreferences() {
  return (robotState.personality.preferences || []).map((p) => ({ ...p }));
}

// 🗣️ Voz/atitude atual
export function getVoice() {
  return { ...robotState.personality.voice };
}

// 🗣️ Define voz/atitude (valida estilo e limita a atitude entre 0 e 3)
export function setVoice({ style, attitude } = {}) {
  robotState.personality.voice = normalizeVoice({
    style: style ?? robotState.personality.voice.style,
    attitude: attitude ?? robotState.personality.voice.attitude
  });
  robotState.lastUpdated = new Date();
  console.log("🗣️ Voz atualizada:", robotState.personality.voice);
  return getVoice();
}

// 🆔 Identidade (nome/persona) — o criador pode escolher quando quiser
export function getIdentity() {
  return { ...robotState.identity, lastUpdated: robotState.lastUpdated };
}

// 🆔 Define um novo nome (e opcionalmente novo criador) para o robô
export function setRobotName(name, creator) {
  const clean = String(name || "").trim();
  if (clean) {
    robotState.identity.name = clean;
    if (creator && String(creator).trim()) robotState.identity.creator = String(creator).trim();
    robotState.lastUpdated = new Date();
    console.log(`🆔 Novo nome definido: ${robotState.identity.name}`);
  }
  return { ...robotState.identity };
}

// 🎯 Devuelve aspiraciones actuales
export function getAspirations() {
  return [...robotState.personality.aspirations];
}

// 📚 Tópicos conhecidos (afinidade + nº de interações)
export function getKnownTopics() {
  return (robotState.personality.knownTopics || []).map(t => ({ ...t }));
}

// 📈 Soma uma interação/comoção a um tópico (base das relações e vontades)
export function bumpKnownTopic(topic, likenessDelta = 0) {
  if (!topic) return null;
  const list = robotState.personality.knownTopics || (robotState.personality.knownTopics = []);
  let found = list.find(t => t.topic === topic);
  if (found) {
    found.likeness = Math.max(0, Math.min(100, Number(found.likeness || 50) + likenessDelta));
    found.interactions = Number(found.interactions || 0) + 1;
  } else {
    found = {
      topic,
      likeness: Math.max(0, Math.min(100, 50 + likenessDelta)),
      interactions: 1,
      messages: 0,
      estimatedMinutes: 0,
      lastSeen: null
    };
    list.push(found);
  }
  robotState.lastUpdated = new Date();
  return { ...found };
}

const TOPIC_SESSION_GAP_MIN = 5;

// ⏱️ Engajamento por assunto: conta mensagens e estima minutos dentro da MESMA sessão.
// Gap curto (<5 min) conta como conversa contínua; gap longo NÃO vira "horas".
export function trackTopicEngagement(topic, now = new Date()) {
  const value = String(topic || "").trim().toLowerCase();
  if (!value) return null;

  const list = robotState.personality.knownTopics || (robotState.personality.knownTopics = []);
  let found = list.find(t => t.topic === value);
  if (!found) {
    found = { topic: value, likeness: 50, interactions: 0, messages: 0, estimatedMinutes: 0, lastSeen: null };
    list.push(found);
  }

  const nowMs = new Date(now).getTime();
  const lastMs = found.lastSeen ? new Date(found.lastSeen).getTime() : null;
  const gapMin = lastMs ? (nowMs - lastMs) / 60000 : 0;
  if (gapMin > 0 && gapMin <= TOPIC_SESSION_GAP_MIN) {
    found.estimatedMinutes = Math.round((Number(found.estimatedMinutes || 0) + gapMin) * 10) / 10;
  }
  found.messages = Number(found.messages || 0) + 1;
  found.lastSeen = new Date(now);

  robotState.lastUpdated = new Date();
  return { ...found };
}

// ⏱️ Experiência: horas acumuladas + interações de hoje ("horas vividas e pensadas")
const experience = { totalHours: 0, interactionsToday: 0, _day: "" };

export function registerActivity() {
  const now = Date.now();
  const last = robotState.lastActivityAt ? new Date(robotState.lastActivityAt).getTime() : now;
  const elapsedHours = Math.max(0, (now - last) / 3600000);
  experience.totalHours += elapsedHours;

  const today = new Date().toISOString().slice(0, 10);
  if (experience._day !== today) {
    experience._day = today;
    experience.interactionsToday = 0;
  }
  experience.interactionsToday += 1;
  robotState.lastActivityAt = new Date();
  robotState.lastUpdated = new Date();
  return getExperience();
}

export function getExperience() {
  return { totalHours: Math.round(experience.totalHours * 10) / 10, interactionsToday: experience.interactionsToday };
}

export function restoreExperience(saved = {}) {
  if (!saved) return;
  experience.totalHours = Number(saved.totalHours || 0);
  experience.interactionsToday = Number(saved.interactionsToday || 0);
  console.log(`⏱️ Experiência restaurada: ${experience.totalHours}h, ${experience.interactionsToday} hoje`);
}