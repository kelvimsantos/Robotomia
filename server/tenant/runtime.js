// server/tenant/runtime.js
// 🧬 Runtime isolado por conta: estado, memória, IA e conexão Mongo próprios.
import { decryptSecret } from "../account/crypto.js";
import { normalizeVoice } from "../core/voiceStyle.js";
import { buildTenantPrompt } from "./prompt.js";
import { askTenantAI, aiConfigured } from "./ai.js";
import { createTenantStore, createMemoryStore } from "./store.js";

const DEFAULT_TRAITS = { curious: 0.8, friendly: 0.7, stubborn: 0.3, playful: 0.6 };
const DEFAULT_LIKES = ["conversar", "aprender", "projetos"];
const DEFAULT_DISLIKES = ["ser ignorada", "silêncio longo"];
const EMOTIONS = new Set(["JOY", "CURIOSITY", "ANGER", "SADNESS", "SHAME", "NEUTRAL"]);
const EMOTION_DELTA = {
  JOY: { happiness: 4, stress: -1, energy: 1 },
  CURIOSITY: { happiness: 2, stress: 0, energy: 2 },
  ANGER: { happiness: -4, stress: 5, energy: 1 },
  SADNESS: { happiness: -4, stress: 2, energy: -2 },
  SHAME: { happiness: -2, stress: 4, energy: -1 },
  NEUTRAL: { happiness: 0, stress: 0, energy: 0 }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function defaultState(name = "Luna") {
  return {
    name: name || "Luna",
    mood: { happiness: 70, stress: 20, energy: 80, emotion: "NEUTRAL" },
    personality: {
      traits: { ...DEFAULT_TRAITS },
      likes: [...DEFAULT_LIKES],
      dislikes: [...DEFAULT_DISLIKES],
      aspirations: ["aprender", "conectar", "explorar"],
      voice: normalizeVoice({ style: "neutro", attitude: 1 })
    },
    experience: { totalHours: 0, interactionsToday: 0, day: todayKey() },
    memoryNotes: [],
    lastActivityAt: null,
    lastUpdated: new Date()
  };
}

function mergeState(saved, name) {
  const base = defaultState(name);
  if (!saved) return base;
  return {
    ...base,
    ...saved,
    name: saved.name || base.name,
    mood: { ...base.mood, ...(saved.mood || {}) },
    personality: {
      ...base.personality,
      ...(saved.personality || {}),
      traits: { ...base.personality.traits, ...(saved.personality?.traits || {}) },
      likes: Array.isArray(saved.personality?.likes) ? saved.personality.likes : base.personality.likes,
      dislikes: Array.isArray(saved.personality?.dislikes) ? saved.personality.dislikes : base.personality.dislikes,
      voice: normalizeVoice(saved.personality?.voice || base.personality.voice)
    },
    experience: { ...base.experience, ...(saved.experience || {}) },
    memoryNotes: Array.isArray(saved.memoryNotes) ? saved.memoryNotes.slice(-20) : []
  };
}

function regulateState(state, now = new Date()) {
  const last = state.lastActivityAt ? new Date(state.lastActivityAt).getTime() : null;
  if (!last) return;
  const hours = Math.min(24, Math.max(0, (now.getTime() - last) / 3600000));
  if (hours <= 0) return;
  state.mood.energy = clamp(Number(state.mood.energy || 0) + hours * 3, 0, 100);
  state.mood.stress = clamp(Number(state.mood.stress || 0) - hours * 2, 0, 100);
  if (state.mood.stress < 25 && state.mood.happiness < 60) {
    state.mood.happiness = clamp(Number(state.mood.happiness || 0) + hours, 0, 100);
  }
}

function parseTenantReply(raw) {
  const text = String(raw || "").trim();
  if (!text) return { reply: "", emotion: "NEUTRAL", delta: null };
  const candidate = text.replace(/```(?:json)?/gi, "").trim();
  const open = candidate.indexOf("{");
  const close = candidate.lastIndexOf("}");
  if (open !== -1 && close > open) {
    try {
      const data = JSON.parse(candidate.slice(open, close + 1));
      const reply = typeof data.reply === "string" ? data.reply.trim() : "";
      if (reply) {
        const delta = data.delta && typeof data.delta === "object"
          ? {
              happiness: clamp(Number(data.delta.happiness) || 0, -12, 12),
              stress: clamp(Number(data.delta.stress) || 0, -12, 12),
              energy: clamp(Number(data.delta.energy) || 0, -12, 12)
            }
          : null;
        const emotion = EMOTIONS.has(String(data.emotion || "").toUpperCase())
          ? String(data.emotion).toUpperCase()
          : "NEUTRAL";
        const memoryNote = typeof data.memoryNote === "string"
          ? data.memoryNote.trim().slice(0, 180)
          : "";
        const preference = data.preference && typeof data.preference.value === "string" && data.preference.value.trim()
          ? {
              type: String(data.preference.type || "").toLowerCase() === "dislike" ? "dislike" : "like",
              value: data.preference.value.trim().slice(0, 60)
            }
          : null;
        return { reply, emotion, delta, memoryNote, preference };
      }
    } catch {}
  }
  return { reply: text.slice(0, 2000), emotion: "NEUTRAL", delta: null };
}

function animationFor(emotion) {
  return {
    JOY: "feliz",
    CURIOSITY: "curiosa",
    ANGER: "brava",
    SADNESS: "triste",
    SHAME: "envergonhada",
    NEUTRAL: "normal"
  }[emotion] || "normal";
}

function rememberPreference(state, preference) {
  if (!preference?.value) return;
  const value = preference.value.trim();
  if (!value) return;
  const target = preference.type === "dislike" ? "dislikes" : "likes";
  const opposite = target === "likes" ? "dislikes" : "likes";
  state.personality[opposite] = state.personality[opposite]
    .filter((item) => String(item).toLowerCase() !== value.toLowerCase());
  if (!state.personality[target].some((item) => String(item).toLowerCase() === value.toLowerCase())) {
    state.personality[target] = [...state.personality[target], value].slice(-20);
  }
}

function cleanList(value, max = 20) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const text = String(item || "").trim().slice(0, 80);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

function mergeList(current, add, remove) {
  const removeSet = new Set(cleanList(remove).map((item) => item.toLowerCase()));
  const out = cleanList(current).filter((item) => !removeSet.has(item.toLowerCase()));
  for (const item of cleanList(add)) {
    if (!out.some((existing) => existing.toLowerCase() === item.toLowerCase())) out.push(item);
  }
  return out.slice(-20);
}

function cleanTraits(value) {
  const out = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [rawName, rawValue] of Object.entries(value)) {
    const name = String(rawName || "").trim().toLowerCase().replace(/\s+/g, "_").slice(0, 30);
    const number = Number(rawValue);
    if (!/^[a-z0-9_]{2,30}$/.test(name) || !Number.isFinite(number)) continue;
    out[name] = clamp(number, 0, 1);
  }
  return out;
}

function applyReply(state, parsed, now = new Date(), useForMemory = true) {
  const delta = parsed.delta || EMOTION_DELTA[parsed.emotion] || EMOTION_DELTA.NEUTRAL;
  state.mood.happiness = clamp(Number(state.mood.happiness || 0) + Number(delta.happiness || 0), 0, 100);
  state.mood.stress = clamp(Number(state.mood.stress || 0) + Number(delta.stress || 0), 0, 100);
  state.mood.energy = clamp(Number(state.mood.energy || 0) + Number(delta.energy || 0), 0, 100);
  state.mood.emotion = parsed.emotion;

  const day = todayKey(now);
  if (state.experience.day !== day) {
    state.experience.day = day;
    state.experience.interactionsToday = 0;
  }
  state.experience.interactionsToday = Number(state.experience.interactionsToday || 0) + 1;
  const last = state.lastActivityAt ? new Date(state.lastActivityAt).getTime() : null;
  if (last) {
    state.experience.totalHours = Math.round((Number(state.experience.totalHours || 0) + Math.min(24, Math.max(0, (now.getTime() - last) / 3600000))) * 10) / 10;
  }
  state.lastActivityAt = now;
  state.lastUpdated = now;

  if (useForMemory && parsed.memoryNote) {
    state.memoryNotes = [...state.memoryNotes, { text: parsed.memoryNote, createdAt: now }].slice(-20);
  }
  if (useForMemory) rememberPreference(state, parsed.preference);
}

class TenantRuntime {
  constructor({ userId, workspace, aiConfig, mongoUri }) {
    this.userId = String(userId);
    this.workspaceName = workspace?.name || "Luna";
    this.accountName = workspace?.accountName || "";
    this.aiConfig = aiConfig;
    this.mongoUri = mongoUri;
    this.retentionDays = clamp(Number(workspace?.consent?.retentionDays || 30), 1, 3650);
    this.storeConversations = workspace?.consent?.storeConversations !== false;
    this.useForMemory = workspace?.consent?.useForMemory !== false;
    this.store = null;
    this.state = null;
    this.memoryOnly = true;
    this.memoryReason = "";
    this.queue = Promise.resolve();
    this.disposed = false;
  }

  async init() {
    if (this.mongoUri) {
      try {
        this.store = await createTenantStore(this.mongoUri, this.userId);
        this.memoryOnly = false;
      } catch (error) {
        console.error(`⚠️ Mongo do tenant ${this.userId} indisponível: ${error.message}`);
        this.memoryReason = "Não foi possível conectar ao Mongo da conta. A memória fica só em RAM.";
      }
    } else {
      this.memoryReason = "Mongo da conta não configurado. A memória fica só em RAM.";
    }
    if (!this.store) this.store = createMemoryStore();
    const saved = await this.store.loadState().catch(() => null);
    this.state = mergeState(saved, this.workspaceName);
    regulateState(this.state);
    return this;
  }

  snapshot() {
    return {
      name: this.state.name,
      mood: { ...this.state.mood },
      personality: {
        traits: { ...this.state.personality.traits },
        likes: [...this.state.personality.likes],
        dislikes: [...this.state.personality.dislikes],
        voice: { ...this.state.personality.voice }
      },
      experience: { ...this.state.experience },
      memoryNotes: this.state.memoryNotes.map((note) => ({ ...note })),
      persistent: !this.memoryOnly,
      memoryReason: this.memoryReason,
      consent: {
        storeConversations: this.storeConversations,
        useForMemory: this.useForMemory,
        retentionDays: this.retentionDays
      },
      lastUpdated: this.state.lastUpdated
    };
  }

  async updatePersonality(payload = {}) {
    const run = () => this._updatePersonality(payload);
    this.queue = this.queue.then(run, run);
    return this.queue;
  }

  async _updatePersonality(payload = {}) {
    if (this.disposed) throw new Error("Runtime encerrado.");
    const personality = this.state.personality;
    personality.likes = mergeList(personality.likes, payload.likes, payload.removeLikes);
    personality.dislikes = mergeList(personality.dislikes, payload.dislikes, payload.removeDislikes);

    const traits = { ...personality.traits, ...cleanTraits(payload.traits) };
    for (const name of cleanList(payload.removeTraits)) {
      delete traits[name.toLowerCase().replace(/\s+/g, "_")];
    }
    personality.traits = Object.fromEntries(Object.entries(traits).slice(-12));

    if (Array.isArray(payload.aspirations)) {
      this.state.aspirations = cleanList(payload.aspirations, 10);
    }
    this.state.lastUpdated = new Date();
    await this.store.saveState(this.state).catch((error) => {
      console.error(`⚠️ Falha ao salvar personalidade do tenant ${this.userId}: ${error.message}`);
    });
    return this.snapshot();
  }

  async chat(message) {
    const run = () => this._chat(message);
    this.queue = this.queue.then(run, run);
    return this.queue;
  }

  async _chat(message) {
    if (this.disposed) throw new Error("Runtime encerrado.");
    const recent = this.storeConversations
      ? await this.store.recent(6).catch(() => [])
      : [];
    const { prompt, topics, persona } = buildTenantPrompt({
      state: this.state,
      recent,
      message,
      accountName: this.accountName
    });

    if (!aiConfigured(this.aiConfig)) {
      return {
        reply: "Tô sem cérebro de IA configurado ainda. Entra em /app, coloca tua chave e a gente conversa de verdade.",
        emotion: "NEUTRAL",
        mood: { ...this.state.mood },
        animation: "normal",
        topics,
        persona: { id: persona.id, label: persona.label },
        offline: true,
        needsAi: true,
        persistent: !this.memoryOnly,
        memoryReason: this.memoryReason
      };
    }

    let parsed;
    try {
      const raw = await askTenantAI(this.aiConfig, prompt);
      parsed = parseTenantReply(raw);
      if (!parsed.reply) throw new Error("Resposta vazia da IA.");
    } catch (error) {
      console.error(`⚠️ IA do tenant ${this.userId} falhou: ${error.message}`);
      return {
        reply: "Deu ruim no meu cérebro agora. Tenta de novo em alguns segundos.",
        emotion: "NEUTRAL",
        mood: { ...this.state.mood },
        animation: "normal",
        topics,
        persona: { id: persona.id, label: persona.label },
        offline: true,
        needsAi: false,
        persistent: !this.memoryOnly,
        memoryReason: this.memoryReason
      };
    }

    const now = new Date();
    applyReply(this.state, parsed, now, this.useForMemory);
    const interaction = {
      user: message,
      bot: parsed.reply,
      emotion: parsed.emotion,
      mood: { ...this.state.mood },
      topics,
      source: "tenant",
      expiresAt: new Date(now.getTime() + this.retentionDays * 24 * 60 * 60 * 1000)
    };
    if (this.storeConversations) {
      await this.store.addInteraction(interaction).catch((error) => {
        console.error(`⚠️ Falha ao salvar interação do tenant ${this.userId}: ${error.message}`);
      });
    }
    await this.store.saveState(this.state).catch((error) => {
      console.error(`⚠️ Falha ao salvar estado do tenant ${this.userId}: ${error.message}`);
    });

    return {
      reply: parsed.reply,
      emotion: parsed.emotion,
      mood: { ...this.state.mood },
      animation: animationFor(parsed.emotion),
      topics,
      persona: { id: persona.id, label: persona.label },
      memoryNote: parsed.memoryNote || "",
      preference: parsed.preference || null,
      offline: false,
      needsAi: false,
      stored: this.storeConversations,
      persistent: !this.memoryOnly,
      memoryReason: this.memoryReason
    };
  }

  async dispose() {
    this.disposed = true;
    if (this.store) await this.store.close();
    this.store = null;
  }
}

const runtimes = new Map();
const TTL_MS = Number(process.env.TENANT_RUNTIME_TTL_MINUTES || 30) * 60 * 1000;
const MAX_RUNTIMES = Number(process.env.TENANT_RUNTIME_MAX || 50);

function workspaceVersion(workspace) {
  return [
    workspace?.updatedAt?.getTime?.() || 0,
    workspace?.ai?.provider || "",
    workspace?.ai?.model || "",
    workspace?.ai?.keyEncrypted ? "key" : "",
    workspace?.mongo?.uriEncrypted ? "mongo" : "",
    workspace?.consent?.retentionDays || 30,
    workspace?.consent?.storeConversations === false ? "nostore" : "store",
    workspace?.consent?.useForMemory === false ? "nomem" : "mem"
  ].join(":");
}

function evictRuntimes(now = Date.now()) {
  for (const [id, entry] of runtimes.entries()) {
    if (now - entry.lastUsed > TTL_MS) {
      entry.runtime.dispose().catch(() => {});
      runtimes.delete(id);
    }
  }
  if (runtimes.size <= MAX_RUNTIMES) return;
  const ordered = [...runtimes.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed);
  for (const [id, entry] of ordered.slice(0, runtimes.size - MAX_RUNTIMES)) {
    entry.runtime.dispose().catch(() => {});
    runtimes.delete(id);
  }
}

export function tenantRuntimeStats() {
  return {
    active: runtimes.size,
    max: MAX_RUNTIMES,
    ttlMinutes: Math.round(TTL_MS / 60000)
  };
}

const cleanupTimer = setInterval(() => evictRuntimes(), 5 * 60 * 1000);
cleanupTimer.unref?.();

export async function getTenantRuntime({ user, workspace }) {
  const id = String(user?._id || user?.id || "");
  if (!id) throw new Error("Conta sem identificador.");
  const version = workspaceVersion(workspace);
  let entry = runtimes.get(id);
  if (entry && entry.version !== version) {
    await entry.runtime.dispose().catch(() => {});
    runtimes.delete(id);
    entry = null;
  }
  if (!entry) {
    let aiKey = "";
    let mongoUri = "";
    try {
      if (workspace?.ai?.keyEncrypted) aiKey = decryptSecret(workspace.ai.keyEncrypted);
    } catch {
      console.error(`⚠️ Chave de IA do tenant ${id} não pôde ser descriptografada.`);
    }
    try {
      if (workspace?.mongo?.uriEncrypted) mongoUri = decryptSecret(workspace.mongo.uriEncrypted);
    } catch {
      console.error(`⚠️ URI Mongo do tenant ${id} não pôde ser descriptografada.`);
    }
    const runtime = new TenantRuntime({
      userId: id,
      workspace: {
        name: workspace?.name,
        accountName: user?.name || user?.email || "",
        consent: workspace?.consent
      },
      aiConfig: {
        provider: workspace?.ai?.provider || "groq",
        model: workspace?.ai?.model || "",
        baseUrl: workspace?.ai?.baseUrl || "",
        apiKey: aiKey
      },
      mongoUri
    });
    await runtime.init();
    entry = { runtime, version, lastUsed: Date.now() };
    runtimes.set(id, entry);
  }
  entry.lastUsed = Date.now();
  evictRuntimes();
  return entry.runtime;
}

export async function invalidateTenantRuntime(userId) {
  const id = String(userId || "");
  const entry = runtimes.get(id);
  if (!entry) return;
  runtimes.delete(id);
  await entry.runtime.dispose().catch(() => {});
}

export async function disposeAllTenantRuntimes() {
  const entries = [...runtimes.values()];
  runtimes.clear();
  await Promise.all(entries.map((entry) => entry.runtime.dispose().catch(() => {})));
}

export function tenantRuntimeCount() {
  return runtimes.size;
}
