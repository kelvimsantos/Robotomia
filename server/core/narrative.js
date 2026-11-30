// server/core/narrative.js
// 📖 NARRATIVA DE SI: um resumo curto e estável de quem ela é e do que viveu.
// Determinístico (sem IA), para caber no prompt sem custo extra.
export function buildSelfNarrative({ identity, personality, dailyMemories = [], experience } = {}) {
  const name = identity?.name || "Luna";
  const likes = (personality?.likes || []).slice(0, 3);
  const topics = (personality?.knownTopics || [])
    .slice()
    .sort((a, b) => (b.interactions || 0) - (a.interactions || 0))
    .map((t) => t.topic)
    .filter(Boolean)
    .slice(0, 4);
  const days = (Array.isArray(dailyMemories) ? dailyMemories : [])
    .filter((d) => d && d.date)
    .slice(0, 3);

  const parts = [`Você é ${name}.`];
  const hours = Number(experience?.totalHours);
  if (Number.isFinite(hours) && hours >= 1) {
    parts.push(`Já viveu cerca de ${Math.round(hours)}h de conversas.`);
  }
  if (topics.length > 0) parts.push(`Os assuntos que mais voltam: ${topics.join(", ")}.`);
  if (likes.length > 0) parts.push(`Você gosta de ${likes.join(", ")}.`);
  if (days.length > 0) {
    parts.push(`Nos últimos dias: ${days.map((d) => `[${d.date}] ${d.summary || "dia de conversas"}`).join(" ")}`);
  }
  return parts.join(" ");
}
