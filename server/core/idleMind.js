// server/core/idleMind.js
// 💭 Ronda proativa: escolhe um assunto e monta uma frase curta para quando
// ninguém está falando. Não grava nada no banco; é só um pensamento em voz alta.

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function unique(values) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(values) ? values : []) {
    const value = String(raw || "").trim();
    const key = lower(value);
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

function recentTopics(recent = []) {
  return unique(
    (Array.isArray(recent) ? recent : [])
      .flatMap((item) => (Array.isArray(item?.topics) ? item.topics : []))
  );
}

function pickWeighted(items, weights, random = Math.random) {
  if (!items.length) return null;
  const total = weights.reduce((sum, value) => sum + Math.max(0.01, Number(value) || 0.01), 0);
  let cursor = random() * total;
  for (let i = 0; i < items.length; i += 1) {
    cursor -= Math.max(0.01, Number(weights[i]) || 0.01);
    if (cursor <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function isBadMood(mood = {}) {
  const happiness = Number(mood.happiness ?? 50);
  const stress = Number(mood.stress ?? 50);
  const emotion = String(mood.emotion || "").toUpperCase();
  return happiness < 45 || stress > 60 || ["ANGER", "SADNESS", "SHAME"].includes(emotion);
}

export function chooseIdleTopic({ mood = {}, personality = {}, knownTopics = [], recent = [], lastTopics = [] } = {}) {
  const badMood = isBadMood(mood);
  const recentList = recentTopics(recent);
  const blocked = new Set((Array.isArray(lastTopics) ? lastTopics : []).map(lower));
  const likes = unique(personality.likes || []);
  const dislikes = unique(personality.dislikes || []);
  const topics = Array.isArray(knownTopics) ? knownTopics : [];

  let candidates = [];
  let weights = [];

  if (badMood) {
    const recentDislikes = dislikes.filter((item) => recentList.some((topic) => lower(topic) === lower(item)));
    candidates = recentDislikes.length ? recentDislikes : dislikes;
    if (!candidates.length) candidates = recentList;
    weights = candidates.map(() => 1);
  } else {
    const likedTopics = topics
      .filter((item) => Number(item?.likeness || 0) >= 55)
      .map((item) => ({
        value: String(item.topic || "").trim(),
        weight: Math.max(1, Number(item.likeness || 55) / 20)
      }))
      .filter((item) => item.value);
    candidates = likedTopics.map((item) => item.value);
    weights = likedTopics.map((item) => item.weight);
    if (!candidates.length) {
      candidates = likes;
      weights = candidates.map(() => 1);
    }
  }

  const available = candidates.filter((item) => !blocked.has(lower(item)));
  const pool = available.length ? available : candidates;
  const poolWeights = available.length
    ? weights.filter((_, index) => !blocked.has(lower(candidates[index])))
    : weights;
  const topic = pickWeighted(pool, poolWeights);
  if (!topic) return null;

  const relatedPool = unique([
    ...recentList.filter((item) => lower(item) !== lower(topic)),
    ...likes.filter((item) => lower(item) !== lower(topic)),
    ...topics
      .filter((item) => lower(item.topic) !== lower(topic) && Number(item.likeness || 0) >= 55)
      .map((item) => item.topic)
  ]);
  const related = relatedPool.length
    ? pickWeighted(relatedPool, relatedPool.map(() => 1))
    : null;

  return {
    topic,
    related,
    kind: badMood ? "dislike" : "like",
    mood: badMood ? "low" : "good"
  };
}

const LIKE_TEMPLATES = [
  "Tô aqui pensando em {topic}... {related} também combina com isso, né?",
  "Sabia que eu fico viajando em {topic} quando o silêncio bate?",
  "Tô aqui pensando em {topic}. O que você acha?",
  "{topic} me deixou curiosa agora. {related} tem a ver com isso?",
  "Tava lembrando de {topic}. Você já parou pra pensar nisso?"
];

const LIKE_TEMPLATES_NO_RELATED = [
  "Tô aqui pensando em {topic}... você curte?",
  "Sabia que eu fico viajando em {topic} quando o silêncio bate?",
  "Tô aqui pensando em {topic}. O que você acha?",
  "{topic} me deixou curiosa agora. Por quê será?",
  "Tava lembrando de {topic}. Você já parou pra pensar nisso?"
];

const DISLIKE_TEMPLATES = [
  "Andei lembrando de {topic}... não curto muito, mas ficou na cabeça.",
  "Sabe o que me incomoda? {topic}. Não sei explicar.",
  "Tô de mau humor e {topic} não ajuda nada.",
  "{topic} me irrita um pouco. {related} piora.",
  "Prefiro não falar muito de {topic}. Me deixa meio mal."
];

const DISLIKE_TEMPLATES_NO_RELATED = [
  "Andei lembrando de {topic}... não curto muito, mas ficou na cabeça.",
  "Sabe o que me incomoda? {topic}. Não sei explicar.",
  "Tô de mau humor e {topic} não ajuda nada.",
  "{topic} me irrita um pouco. Prefiro não falar muito.",
  "Prefiro não falar muito de {topic}. Me deixa meio mal."
];

function fill(template, topic, related) {
  return template
    .replace(/\{topic\}/g, topic)
    .replace(/\{related\}/g, related || "")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildIdleReply({ topic, related = null, kind = "like", random = Math.random } = {}) {
  if (!topic) return "";
  const bad = kind === "dislike";
  const pool = bad
    ? (related ? DISLIKE_TEMPLATES : DISLIKE_TEMPLATES_NO_RELATED)
    : (related ? LIKE_TEMPLATES : LIKE_TEMPLATES_NO_RELATED);
  const template = pool[Math.floor(random() * pool.length)] || pool[0];
  return fill(template, topic, related);
}

export function buildIdleThought({ mood, personality, knownTopics, recent, lastTopics } = {}) {
  const choice = chooseIdleTopic({ mood, personality, knownTopics, recent, lastTopics });
  if (!choice) return null;
  return {
    ...choice,
    reply: buildIdleReply(choice),
    animation: choice.kind === "dislike" ? "brava" : "curiosa"
  };
}
