// server/memory/dailySummary.js
// 🗓️ WORKER de consolidação diária (catch-up, idempotente).
//
// Por que "catch-up" e não um cron à meia-noite: no plano gratuito do Render o
// serviço hiberna após alguns minutos sem tráfego, então um timer marcado para
// 00:00 simplesmente não dispara. Em vez disso, ao acordar e periodicamente,
// procuramos dias COMPLETOS (antes de hoje) que ainda não têm resumo e os
// consolidamos a partir do banco. Cada dia é gravado uma única vez.
//
// Isso permite aplicar TTL nas interações cruas (30 dias) sem perder história:
// o resumo diário é permanente.
import mongoose from "mongoose";
import InteractionMemory from "./models/InteractionMemory.js";
import DailyMemory from "./models/DailyMemory.js";
import { saveDailyMemoryIfAbsent } from "./persistence.js";
import { normalizePreferenceValue } from "../core/preferences.js";
import { topicKeys } from "../core/topicKey.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const HIGHLIGHT_LIMIT = 10;

function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// 🧱 Transforma uma interação em destaque do dia.
export function toHighlight(doc = {}) {
  return {
    type: doc.important ? "important" : "interaction",
    content: `${String(doc.user || "").slice(0, 60)} → ${String(doc.bot || "").slice(0, 60)}`,
    emotionalImpact: doc.emotion || "NEUTRAL",
    timestamp: doc.createdAt || null
  };
}

// 🏷️ Normaliza e deduplica os assuntos do dia (usados na busca por assunto).
export function normalizeTopics(topics = [], limit = 8) {
  const seen = new Set();
  const result = [];
  for (const raw of Array.isArray(topics) ? topics : []) {
    const value = normalizePreferenceValue(raw);
    if (!value || value.length < 2 || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
    if (result.length >= limit) break;
  }
  return result;
}

// 🎭 Rótulo humano do humor médio do dia.
export function describeMood(mood = {}) {
  const h = toNumber(mood.happiness);
  const s = toNumber(mood.stress);
  const e = toNumber(mood.energy);
  if (s >= 65) return "tensa";
  if (e <= 35) return "cansada";
  if (h >= 65) return "alegre";
  if (h <= 35) return "triste";
  return "tranquila";
}

// 📝 Frase natural da memória geral (determinística, sem depender de IA).
export function composeDailySummary({ topics = [], mood = {}, count = 0, importantCount = 0 } = {}) {
  const theme = topics.length
    ? `Conversamos sobre ${topics.slice(0, 3).join(", ")}.`
    : "Dia de conversas variadas.";
  const moodText = `Humor: ${describeMood(mood)}.`;
  const volume = `${count} momento(s)${importantCount > 0 ? `, ${importantCount} marcante(s)` : ""}.`;
  return `${theme} ${moodText} ${volume}`.trim();
}

// 🧱 Monta o documento de resumo a partir de estatísticas já agregadas.
// Função pura (sem banco) para ser testável.
export function buildDailySummary({ date, count = 0, mood = {}, firstInteraction = null, lastInteraction = null, highlights = [], topics = [], importantCount = 0, summary = "" } = {}) {
  const moodSummary = {
    happiness: Math.round(toNumber(mood.happiness)),
    stress: Math.round(toNumber(mood.stress)),
    energy: Math.round(toNumber(mood.energy))
  };
  const cleanTopics = normalizeTopics(topics);
  const important = importantCount || (Array.isArray(highlights) ? highlights.filter((h) => h.important).length : 0);

  return {
    date,
    moodSummary,
    highlights: (Array.isArray(highlights) ? highlights : []).map(toHighlight),
    personalityChanges: { likesAdded: [], dislikesAdded: [] },
    topics: cleanTopics,
    topicKeys: topicKeys(cleanTopics),
    summary: summary || composeDailySummary({ topics: cleanTopics, mood: moodSummary, count: toNumber(count), importantCount: important }),
    metadata: {
      interactionCount: toNumber(count),
      firstInteraction: firstInteraction || null,
      lastInteraction: lastInteraction || null
    }
  };
}

// 📅 Consolida um dia concreto (YYYY-MM-DD, UTC). No-op se já existir ou vazio.
export async function summarizeDay(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ""))) {
    return { date: dateStr, skipped: true, reason: "invalid-date" };
  }

  const existing = await DailyMemory.findOne({ date: dateStr }).select("_id").lean();
  if (existing) return { date: dateStr, skipped: true, reason: "already-summarized" };

  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);

  const [stats] = await InteractionMemory.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        happiness: { $avg: "$mood.happiness" },
        stress: { $avg: "$mood.stress" },
        energy: { $avg: "$mood.energy" },
        first: { $min: "$createdAt" },
        last: { $max: "$createdAt" },
        importantCount: { $sum: { $cond: ["$important", 1, 0] } }
      }
    }
  ]);

  if (!stats || stats.count === 0) {
    return { date: dateStr, skipped: true, reason: "empty" };
  }

  const highlightDocs = await InteractionMemory.find({ createdAt: { $gte: start, $lte: end } })
    .sort({ important: -1, createdAt: -1 })
    .limit(HIGHLIGHT_LIMIT)
    .lean();

  // 🏷️ Assuntos do dia por frequência (alimenta a busca por assunto/data).
  const topicRows = await InteractionMemory.aggregate([
    { $match: { createdAt: { $gte: start, $lte: end } } },
    { $unwind: "$topics" },
    { $group: { _id: "$topics", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 8 }
  ]);

  const summary = buildDailySummary({
    date: dateStr,
    count: stats.count,
    mood: { happiness: stats.happiness, stress: stats.stress, energy: stats.energy },
    firstInteraction: stats.first,
    lastInteraction: stats.last,
    highlights: highlightDocs,
    topics: topicRows.map((t) => t._id),
    importantCount: stats.importantCount || 0
  });

  const saved = await saveDailyMemoryIfAbsent(summary);
  return { date: dateStr, skipped: !saved, count: stats.count, reason: saved ? "saved" : "exists" };
}

// 🔎 Consolida todos os dias completos (antes de hoje) ainda pendentes.
export async function summarizePendingDays({ days = 7 } = {}) {
  if (mongoose.connection.readyState !== 1) {
    return { ran: false, reason: "no-db", days: [] };
  }

  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - (Number(days) + 1) * DAY_MS);

  const groups = await InteractionMemory.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  // Só dias encerrados: hoje ainda pode receber mais mensagens.
  const pending = groups.map((g) => g._id).filter((d) => d && d < today);

  const results = [];
  for (const day of pending) {
    try {
      results.push(await summarizeDay(day));
    } catch (error) {
      results.push({ date: day, skipped: true, reason: error.message });
    }
  }
  return { ran: true, days: results };
}

let timer = null;
let running = false;

// ⏱️ Liga o worker: roda já no boot e depois em intervalo. `unref` evita que o
// timer segure o processo vivo (importante para testes e shutdown).
export function startDailySummaryWorker({ intervalMs = 6 * 60 * 60 * 1000, days = 7 } = {}) {
  if (timer) return timer;

  const run = async () => {
    if (running) return;
    running = true;
    try {
      const result = await summarizePendingDays({ days });
      const done = (result.days || []).filter((d) => !d.skipped).length;
      if (done > 0) console.log(`🗓️ Resumo diário: ${done} dia(s) consolidado(s)`);
    } catch (error) {
      console.error("🗓️ Falha no resumo diário:", error.message);
    } finally {
      running = false;
    }
  };

  run();
  timer = setInterval(run, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  console.log("🗓️ Worker de resumo diário ativo");
  return timer;
}

export function stopDailySummaryWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
