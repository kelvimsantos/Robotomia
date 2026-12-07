// server/memory/persistence.js
// 🗄️ Persistência em MongoDB: guarda e restaura memória e estado do robô.
import InteractionMemory from "./models/InteractionMemory.js";
import RobotState from "./models/RobotStateModel.js";
import ImportantMemory from "./models/ImportantMemory.js";
import ContextMemory from "./models/ContextMemory.js";
import MemoryType from "./models/MemoryType.js";
import DailyMemory from "./models/DailyMemory.js";
import {
  interactionRetentionDays,
  contextRetentionDays,
  expiryForRetention
} from "./retention.js";
import { normalizePreferenceValue } from "../core/preferences.js";
import { topicKey, topicKeys } from "../core/topicKey.js";

// ---------- INTERAÇÕES (momentos) ----------

// 💾 Guarda uma interação = "momento" com data
export async function saveInteractionToDb({ user, bot, emotion, mood, topics = [] }) {
  try {
    const doc = await InteractionMemory.create({
      user,
      bot,
      emotion: emotion || "NEUTRAL",
      mood: mood || { happiness: 50, stress: 50, energy: 50 },
      topics,
      topicKeys: topicKeys(topics),
      important: false,
      expiresAt: expiryForRetention(interactionRetentionDays())
    });
    console.log(`🗄️ Momento guardado no Mongo (#${doc._id})`);
    return doc;
  } catch (error) {
    console.error("❌ Erro ao guardar interação no Mongo:", error.message);
    return null;
  }
}

// 📤 Últimas memórias (as más recentes primeiro)
export async function loadRecentInteractionsFromDb(limit = 20) {
  try {
    return await InteractionMemory.find()
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao carregar memórias do Mongo:", error.message);
    return [];
  }
}

// 📅 Memórias de um dia concreto: ?date=YYYY-MM-DD
export async function loadInteractionsByDate(dateStr, limit = 50) {
  try {
    const start = new Date(`${dateStr}T00:00:00Z`);
    const end = new Date(`${dateStr}T23:59:59Z`);
    return await InteractionMemory.find({ createdAt: { $gte: start, $lte: end } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao buscar memórias por data:", error.message);
    return [];
  }
}

// ⭐ Marca um momento como importante
export async function markInteractionImportant(id) {
  try {
    return await InteractionMemory.findByIdAndUpdate(
      id,
      { $set: { important: true }, $unset: { expiresAt: "" } },
      { new: true }
    );
  } catch (error) {
    console.error("❌ Erro ao marcar momento importante:", error.message);
    return null;
  }
}

// ---------- ESTADO DO ROBÔ (singleton "main") ----------

// 💾 Guarda emoções + personalidade + experiência (+ identidade) atuais
export async function saveRobotStateToDb({ emotionState, personality, experience, identity }) {
  try {
    const $set = { emotionState, personality };
    if (experience) $set.experience = experience;
    if (identity) $set.identity = identity;
    await RobotState.findOneAndUpdate(
      { key: "main" },
      { $set },
      { upsert: true, new: true }
    );
    console.log("🗄️ Estado emocional/personalidade/experiência/identidade guardados no Mongo");
    return true;
  } catch (error) {
    console.error("❌ Erro ao guardar estado no Mongo:", error.message);
    return false;
  }
}

// 📤 Carga o último estado guardado
export async function loadRobotStateFromDb() {
  try {
    return await RobotState.findOne({ key: "main" }).lean();
  } catch (error) {
    console.error("❌ Erro ao carregar estado do Mongo:", error.message);
    return null;
  }
}
// ⭐ Marca um momento como importante E COPIA para a tabela dedicada
// (ImportantMemory) com a data original e o contexto completo.
export async function markAsImportant(id, reason = "manual") {
  try {
    const source = await InteractionMemory.findByIdAndUpdate(
      id,
      { $set: { important: true }, $unset: { expiresAt: "" } },
      { new: true }
    ).lean();
    if (!source) return null;

    const exists = await ImportantMemory.findOne({ sourceId: id });
    if (!exists) {
      await ImportantMemory.create({
        user: source.user,
        bot: source.bot,
        emotion: source.emotion,
        mood: source.mood,
        topics: source.topics || [],
        topicKeys: source.topicKeys || topicKeys(source.topics || []),
        sourceId: source._id,
        reason,
        createdAt: source.createdAt // preserva a DATA original do momento
      });
      console.log(`⭐ Momento importante (#${id}) copiado para a tabela dedicada`);
    }
    return source;
  } catch (error) {
    console.error("❌ Erro ao marcar momento importante:", error.message);
    return null;
  }
}

// 📤 Lê da TABELA DE MOMENTOS IMPORTANTES (resgatável por data): { limit, date }
export async function loadImportantMemoriesFromDb({ limit = 10, date } = {}) {
  try {
    const filter = {};
    if (date) {
      const start = new Date(`${date}T00:00:00Z`);
      const end = new Date(`${date}T23:59:59Z`);
      filter.createdAt = { $gte: start, $lte: end };
    }
    return await ImportantMemory.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao cargar momentos importantes:", error.message);
    return [];
  }
}

// 📅 MomentoS DESDE una fecha (contexto temporal del banco)
export async function loadInteractionsSince(dateFrom, limit = 10) {
  try {
    return await InteractionMemory.find({ createdAt: { $gte: new Date(dateFrom) } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao cargar momentos desde fecha:", error.message);
    return [];
  }
}

// 🔎 Búsqueda de texto en las memorias (¿te acuerdas de cuando hablamos de X?)
export async function searchInteractions(query, limit = 3) {
  try {
    const rx = new RegExp(String(query).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    return await InteractionMemory.find({ $or: [{ user: rx }, { bot: rx }] })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro na búsqueda de memoria:", error.message);
    return [];
  }
}

// ---------- TIPOS DE MEMÓRIA (catálogo) ----------

// 🗂️ Garante que a tabela de TIPOS DE MEMÓRIA exista com os tipos padrão.
// Cada tipo tem nome, descrição, retenção e a data em que foi cadastrado.
export async function seedMemoryTypes() {
  const defaults = [
    { key: "conversation", label: "Conversa", description: "Interações comuns com o usuário", retentionDays: 30, important: false },
    { key: "important", label: "Momento importante", description: "Momentos marcantes com contexto completo e data original", retentionDays: null, important: true },
    { key: "context", label: "Contexto", description: "Resumo do contexto completo por assunto/tag, com data e hora", retentionDays: 90, important: false },
    { key: "summary", label: "Resumo diário", description: "Resumo automático do dia (reflexões)", retentionDays: null, important: false },
    { key: "preference", label: "Preferência", description: "Gostos e aversões aprendidos com o tempo", retentionDays: null, important: false },
    { key: "event", label: "Acontecimento", description: "Eventos e fatos relevantes do ambiente", retentionDays: 180, important: false }
  ];
  try {
    for (const t of defaults) {
      await MemoryType.findOneAndUpdate({ key: t.key }, { $set: t }, { upsert: true, new: true });
    }
    console.log("🗂️ Tipos de memória garantidos no banco");
    return true;
  } catch (error) {
    console.error("❌ Erro ao garantir tipos de memória:", error.message);
    return false;
  }
}

export async function listMemoryTypes() {
  try {
    return await MemoryType.find().sort({ important: -1, createdAt: -1 }).lean();
  } catch (error) {
    console.error("❌ Erro ao listar tipos de memória:", error.message);
    return [];
  }
}

// ---------- MEMÓRIA DE CONTEXTO (resumo completo por tag, com data) ----------

// 🧩 Salva o resumo do CONTEXTO completo de um assunto/tag com a data real.
// `fullContext` só é guardado quando o contexto é importante: nos demais casos
// ele duplicaria o texto da interação e inflaria o banco do plano gratuito.
export async function saveContextMemory({ tag, summary, fullContext = {}, mood = null, date = new Date(), sourceIds = [], important = false }) {
  try {
    if (!tag || !summary) return null;
    const doc = await ContextMemory.create(buildContextDoc({ tag, summary, fullContext, mood, date, sourceIds, important }));
    console.log(`🧩 Contexto salvo [${tag}] · ${String(summary).substring(0, 50)}...`);
    return doc;
  } catch (error) {
    console.error("❌ Erro ao salvar contexto:", error.message);
    return null;
  }
}

// 🧱 Normaliza um resumo de contexto (usado no save único e no lote).
function buildContextDoc({ tag, summary, fullContext = {}, mood = null, date = new Date(), sourceIds = [], important = false }) {
  return {
    tag: String(tag).toLowerCase().trim().slice(0, 60),
    tagKey: topicKey(tag),
    summary: String(summary).slice(0, 500),
    fullContext: important ? (fullContext || {}) : {},
    mood: mood || { happiness: 50, stress: 50, energy: 50, emotion: "NEUTRAL" },
    date: date || new Date(),
    sourceIds: sourceIds || [],
    important: !!important,
    expiresAt: expiryForRetention(contextRetentionDays(), { permanent: !!important })
  };
}

// 🧩 Salva vários resumos de contexto em UMA escrita (menos latência/round-trips).
export async function saveContextMemoriesBatch(items = []) {
  const docs = (Array.isArray(items) ? items : [])
    .filter((i) => i && i.tag && i.summary)
    .map(buildContextDoc);
  if (docs.length === 0) return [];
  try {
    return await ContextMemory.insertMany(docs, { ordered: false });
  } catch (error) {
    console.error("❌ Erro ao salvar contextos em lote:", error.message);
    return [];
  }
}

// 📤 Lê os resumos de contexto por tags (mais recentes primeiro)
export async function loadContextMemoriesByTags(tags, limit = 4) {
  try {
    if (!Array.isArray(tags) || tags.length === 0) return [];
    const keys = topicKeys(tags);
    const exact = tags.map((t) => String(t).toLowerCase().trim()).filter(Boolean);
    if (!keys.length) return [];
    return await ContextMemory.find({
      $or: [{ tagKey: { $in: keys } }, { tag: { $in: exact } }]
    })
      .sort({ date: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao carregar contextos por tag:", error.message);
    return [];
  }
}

// 📤 Lê o resumo de contexto mais recente de uma tag específica
export async function loadContextMemoryByTag(tag, limit = 3) {
  try {
    if (!tag) return [];
    const exact = String(tag).toLowerCase().trim();
    return await ContextMemory.find({
      $or: [{ tagKey: topicKey(tag) }, { tag: exact }]
    })
      .sort({ date: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao carregar contexto por tag:", error.message);
    return [];
  }
}

// ⭐ Busca nas MEMÓRIAS IMPORTANTES por TAG (para descobrir a data real do momento)
export async function loadImportantMemoriesByTags(tags, limit = 4) {
  try {
    if (!Array.isArray(tags) || tags.length === 0) return [];
    const keys = topicKeys(tags);
    const exact = tags.map((t) => String(t).toLowerCase().trim()).filter(Boolean);
    if (!keys.length) return [];
    return await ImportantMemory.find({
      $or: [{ topicKeys: { $in: keys } }, { topics: { $in: exact } }]
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao buscar importantes por tag:", error.message);
    return [];
  }
}
// ---------- RESUMO DIÁRIO (consolidação) ----------

// 🗓️ Grava o resumo de um dia de forma IDEMPOTENTE (um doc por data).
// Retorna true apenas quando o dia ainda não existia (evita duplicar).
export async function saveDailyMemoryIfAbsent(summary) {
  try {
    if (!summary || !summary.date) return false;
    const res = await DailyMemory.updateOne(
      { date: summary.date },
      { $setOnInsert: summary },
      { upsert: true }
    );
    return (res.upsertedCount || 0) > 0;
  } catch (error) {
    if (error.code === 11000) return false; // corrida: já existe
    console.error("❌ Erro ao salvar resumo diário:", error.message);
    return false;
  }
}

// 📤 Resumos diários mais recentes (para dashboard/consulta).
export async function loadDailyMemories(limit = 7) {
  try {
    return await DailyMemory.find().sort({ date: -1 }).limit(limit).lean();
  } catch (error) {
    console.error("❌ Erro ao carregar resumos diários:", error.message);
    return [];
  }
}

// ---------- BUSCA (assuntos, datas e memórias) ----------

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Converte date/from/to (YYYY-MM-DD) em intervalo de Date (UTC).
function dateRange({ date, from, to } = {}) {
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    return {
      $gte: new Date(`${date}T00:00:00.000Z`),
      $lte: new Date(`${date}T23:59:59.999Z`)
    };
  }
  const range = {};
  if (from) range.$gte = new Date(`${from}T00:00:00.000Z`);
  if (to) range.$lte = new Date(`${to}T23:59:59.999Z`);
  return Object.keys(range).length > 0 ? range : null;
}

// 🧠 Memória GERAL relevante ao assunto atual (para lembrar sem ser pedido).
export async function loadRelevantDailyMemories(tags = [], limit = 2) {
  try {
    const clean = [...new Set((Array.isArray(tags) ? tags : []).map(normalizePreferenceValue).filter(Boolean))];
    if (clean.length === 0) return [];
    const keys = topicKeys(clean);
    return await DailyMemory.find({
      $or: [{ topicKeys: { $in: keys } }, { topics: { $in: clean } }]
    })
      .sort({ date: -1 })
      .limit(limit)
      .lean();
  } catch (error) {
    console.error("❌ Erro ao buscar memória geral por assunto:", error.message);
    return [];
  }
}

// 🔎 Busca resumos diários por assunto, texto e/ou intervalo de datas.
export async function searchDailyMemories({ topic, q, date, from, to, limit = 10 } = {}) {
  try {
    const filter = {};
    const clauses = [];
    if (topic) {
      const exact = normalizePreferenceValue(topic);
      clauses.push({ $or: [{ topicKeys: topicKey(topic) }, { topics: exact }] });
    }
    if (q) clauses.push({ summary: new RegExp(escapeRegex(q), "i") });
    if (date) filter.date = date;
    else if (from || to) {
      filter.date = {};
      if (from) filter.date.$gte = from;
      if (to) filter.date.$lte = to;
    }
    if (clauses.length) filter.$and = clauses;
    return await DailyMemory.find(filter).sort({ date: -1 }).limit(limit).lean();
  } catch (error) {
    console.error("❌ Erro ao buscar resumos diários:", error.message);
    return [];
  }
}

// 🗑️ Apaga tudo que pertence a um dia específico (YYYY-MM-DD).
export async function deleteMemoriesByDate(dateStr) {
  const date = String(dateStr || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Data inválida. Use AAAA-MM-DD.");
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("Data inválida. Use AAAA-MM-DD.");
  }
  const range = dateRange({ date });
  if (!range) throw new Error("Data inválida. Use AAAA-MM-DD.");

  const [interactions, contexts, important, daily] = await Promise.all([
    InteractionMemory.deleteMany({ createdAt: range }),
    ContextMemory.deleteMany({ date: range }),
    ImportantMemory.deleteMany({ createdAt: range }),
    DailyMemory.deleteMany({ date })
  ]);

  return {
    date,
    deleted: {
      interactions: interactions.deletedCount || 0,
      contexts: contexts.deletedCount || 0,
      important: important.deletedCount || 0,
      daily: daily.deletedCount || 0
    }
  };
}

// 🧨 Limpa as tabelas de memória (não toca no corpo 3D nem no catálogo de tipos).
export async function resetMemoryTables() {
  const [interactions, contexts, important, daily] = await Promise.all([
    InteractionMemory.deleteMany({}),
    ContextMemory.deleteMany({}),
    ImportantMemory.deleteMany({}),
    DailyMemory.deleteMany({})
  ]);

  return {
    deleted: {
      interactions: interactions.deletedCount || 0,
      contexts: contexts.deletedCount || 0,
      important: important.deletedCount || 0,
      daily: daily.deletedCount || 0
    }
  };
}

// 🧨 Remove o estado persistente (humor, personalidade, gostos, nome, experiência).
export async function resetRobotStateInDb() {
  const result = await RobotState.deleteMany({});
  return { deleted: result.deletedCount || 0 };
}

// 🔎 Busca unificada: interações, contextos, importantes e memória geral.
export async function searchMemory({ q, topic, date, from, to, limit = 10 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
  const topicValue = topic ? normalizePreferenceValue(topic) : null;
  const rx = q ? new RegExp(escapeRegex(q), "i") : null;
  const range = dateRange({ date, from, to });

  const keyValue = topicValue ? topicKey(topicValue) : null;
  const interactionFilter = {};
  const interactionClauses = [];
  if (topicValue) interactionClauses.push({ $or: [{ topics: topicValue }, { topicKeys: keyValue }] });
  if (rx) interactionClauses.push({ $or: [{ user: rx }, { bot: rx }] });
  if (interactionClauses.length) interactionFilter.$and = interactionClauses;
  if (range) interactionFilter.createdAt = range;

  const contextFilter = {};
  const contextClauses = [];
  if (topicValue) contextClauses.push({ $or: [{ tag: topicValue }, { tagKey: keyValue }] });
  if (rx) contextClauses.push({ summary: rx });
  if (contextClauses.length) contextFilter.$and = contextClauses;
  if (range) contextFilter.date = range;

  const importantFilter = {};
  const importantClauses = [];
  if (topicValue) importantClauses.push({ $or: [{ topics: topicValue }, { topicKeys: keyValue }] });
  if (rx) importantClauses.push({ $or: [{ user: rx }, { bot: rx }] });
  if (importantClauses.length) importantFilter.$and = importantClauses;
  if (range) importantFilter.createdAt = range;

  const [interactions, contexts, important, daily] = await Promise.all([
    InteractionMemory.find(interactionFilter).sort({ createdAt: -1 }).limit(safeLimit).lean().catch(() => []),
    ContextMemory.find(contextFilter).sort({ date: -1 }).limit(safeLimit).lean().catch(() => []),
    ImportantMemory.find(importantFilter).sort({ createdAt: -1 }).limit(safeLimit).lean().catch(() => []),
    searchDailyMemories({ topic: topicValue, q, date, from, to, limit: safeLimit })
  ]);

  return { interactions, contexts, important, daily };
}
