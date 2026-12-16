// server/core/idleMind.js
// 💭 Ronda proativa: escolhe um assunto aprendido e monta uma fala curta para
// quando ninguém está falando. Usa tópicos, lembranças recentes e varia entre
// observação, pergunta, sugestão e memória. Não grava nada no banco.

function lower(value) {
  return String(value || "").trim().toLowerCase();
}

function normalize(value) {
  return lower(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(values) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(values) ? values : []) {
    const value = String(raw || "").trim();
    const key = normalize(value);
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

function recentTextTopics(recent = [], candidates = []) {
  const names = unique(candidates).filter((item) => normalize(item).length >= 3);
  const out = [];
  for (const item of Array.isArray(recent) ? recent : []) {
    const text = normalize(item?.user);
    if (!text) continue;
    for (const name of names) {
      if (text.includes(normalize(name))) out.push(name);
    }
  }
  return unique(out);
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

const GENERIC_QUOTES = new Set([
  "oi", "ola", "bom dia", "boa tarde", "boa noite", "tudo bem", "tudo bom",
  "oi tudo bem", "oi tudo bom", "ola tudo bem", "ola tudo bom", "como vai",
  "como voce esta", "e ai", "eai", "sim", "nao", "ok", "beleza", "legal",
  "obrigado", "obrigada"
]);

function quoteFrom(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length < 12 || GENERIC_QUOTES.has(normalize(clean))) return "";
  const sentence = clean.split(/(?<=[.!?])\s+/)[0] || clean;
  const clipped = sentence.length > 90 ? `${sentence.slice(0, 90).trim()}…` : sentence;
  return clipped
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/[.!?…]+$/g, "")
    .trim();
}

function recentQuoteFor(recent, topic) {
  const key = normalize(topic);
  if (!key) return "";
  const list = Array.isArray(recent) ? recent.slice().reverse() : [];
  for (const item of list) {
    const text = String(item?.user || "");
    const topics = (Array.isArray(item?.topics) ? item.topics : []).map(normalize);
    if (topics.includes(key) || normalize(text).includes(key)) {
      const quote = quoteFrom(text);
      if (quote) return quote;
    }
  }
  return "";
}

export function isBadMood(mood = {}) {
  const happiness = Number(mood.happiness ?? 50);
  const stress = Number(mood.stress ?? 50);
  const emotion = String(mood.emotion || "").toUpperCase();
  return happiness < 45 || stress > 60 || ["ANGER", "SADNESS", "SHAME"].includes(emotion);
}

const INTENTS = ["observacao", "pergunta", "sugestao"];

function chooseIntent({ badMood = false, quote = "", lastIntents = [], random = Math.random } = {}) {
  if (badMood) return "desabafo";
  const blocked = new Set((Array.isArray(lastIntents) ? lastIntents : []).map(normalize));
  const weights = {
    observacao: 1,
    pergunta: 1.4,
    sugestao: 1.1,
    memoria: quote ? 1.6 : 0
  };
  let pool = Object.keys(weights).filter((intent) => weights[intent] > 0 && !blocked.has(intent));
  if (!pool.length) pool = Object.keys(weights).filter((intent) => weights[intent] > 0);
  if (!pool.length) pool = INTENTS.slice();
  return pickWeighted(pool, pool.map((intent) => weights[intent] || 1), random) || "pergunta";
}

export function chooseIdleTopic({
  mood = {},
  personality = {},
  knownTopics = [],
  recent = [],
  lastTopics = [],
  lastIntents = [],
  random = Math.random
} = {}) {
  const badMood = isBadMood(mood);
  const topics = Array.isArray(knownTopics) ? knownTopics : [];
  const likes = unique(personality.likes || []);
  const dislikes = unique(personality.dislikes || []);
  const topicNames = unique(topics.map((item) => item?.topic).filter(Boolean));
  const recentList = unique([
    ...recentTopics(recent),
    ...recentTextTopics(recent, unique([...topicNames, ...likes, ...dislikes]))
  ]);
  const blocked = new Set((Array.isArray(lastTopics) ? lastTopics : []).map(normalize));

  let candidates = [];
  let weights = [];

  if (badMood) {
    const recentDislikes = dislikes.filter((item) =>
      recentList.some((topic) => normalize(topic) === normalize(item))
    );
    candidates = recentDislikes.length ? recentDislikes : dislikes;
    if (!candidates.length) candidates = recentList;
    weights = candidates.map(() => 1);
  } else {
    const seen = new Set();
    const learned = topics
      .map((item) => {
        const value = String(item?.topic || "").trim();
        const key = normalize(value);
        if (!key || seen.has(key)) return null;
        seen.add(key);
        const likeness = Number(item?.likeness ?? 50);
        const interactions = Number(item?.interactions || 0);
        const messages = Number(item?.messages || 0);
        const minutes = Number(item?.estimatedMinutes || 0);
        const recentBoost = recentList.some((topic) => normalize(topic) === key) ? 1.5 : 0;
        const weight = Math.max(0.5, likeness / 50) +
          Math.min(2, interactions * 0.35) +
          Math.min(1.5, messages * 0.08) +
          Math.min(1.5, minutes / 15) +
          recentBoost;
        return { value, weight, likeness };
      })
      .filter((item) => item && item.value && item.likeness >= 45);
    candidates = learned.map((item) => item.value);
    weights = learned.map((item) => item.weight);
    if (!candidates.length) {
      candidates = unique([...recentList, ...likes]);
      weights = candidates.map((item) =>
        recentList.some((topic) => normalize(topic) === normalize(item)) ? 2 : 1
      );
    }
  }

  const available = candidates.filter((item) => !blocked.has(normalize(item)));
  const pool = available.length ? available : candidates;
  const poolWeights = available.length
    ? weights.filter((_, index) => !blocked.has(normalize(candidates[index])))
    : weights;
  const topic = pickWeighted(pool, poolWeights, random);
  if (!topic) return null;

  const isDisliked = (value) =>
    !badMood && dislikes.some((item) => normalize(item) === normalize(value));
  const relatedPool = unique([
    ...recentList.filter((item) => normalize(item) !== normalize(topic) && !isDisliked(item)),
    ...likes.filter((item) => normalize(item) !== normalize(topic)),
    ...topics
      .filter((item) => normalize(item?.topic) !== normalize(topic) &&
        Number(item?.likeness || 0) >= 50 && !isDisliked(item?.topic))
      .map((item) => item.topic)
  ]).filter(Boolean);
  const related = relatedPool.length
    ? pickWeighted(relatedPool, relatedPool.map(() => 1), random)
    : null;
  const quote = recentQuoteFor(recent, topic) || "";
  const intent = chooseIntent({ badMood, quote, lastIntents, random });

  return {
    topic,
    related,
    kind: badMood ? "dislike" : "like",
    mood: badMood ? "low" : "good",
    intent,
    quote
  };
}

const OBSERVATION_TEMPLATES = [
  "Fiquei pensando em {topic} agora.",
  "Sabe o que eu notei? {topic} aparece bastante nas nossas conversas.",
  "Tava revendo nossas conversas e {topic} voltou à minha cabeça.",
  "Acho que {topic} virou um dos nossos assuntos favoritos sem a gente perceber.",
  "Você já reparou que a gente sempre volta para {topic}?",
  "Fiquei pensando em {topic} depois que você comentou “{quote}”.",
  "Tava revendo nosso papo sobre {topic} e lembrei: “{quote}”.",
  "{topic} me deixou curiosa de novo. Será que {related} tem a ver?",
  "Acho que {topic} combina com {related}. O que você acha?"
];

const QUESTION_TEMPLATES = [
  "Você falou de {topic} outro dia. O que mais te interessa nisso?",
  "Me conta uma coisa: como você descobriu {topic}?",
  "Se {topic} pudesse virar uma experiência, qual seria?",
  "O que você aprendeu sobre {topic} que ninguém costuma comentar?",
  "Se a gente fosse explorar {topic} hoje, por onde começaríamos?",
  "{topic} ainda tá na minha cabeça. Você já pensou em {related}?",
  "Você disse “{quote}” sobre {topic}. O que te fez pensar isso?",
  "Fiquei curiosa com uma coisa que você falou: “{quote}”. Isso tem a ver com {topic}?"
];

const SUGGESTION_TEMPLATES = [
  "Se você curtir {topic}, que tal a gente explorar {related}?",
  "Tive uma ideia: e se a gente falasse de {topic} hoje?",
  "Que tal me contar algo sobre {topic} que você nunca comentou?",
  "Podíamos brincar de imaginar uma história com {topic}. Topa?",
  "Quer testar uma coisa? Me faz uma pergunta difícil sobre {topic}.",
  "Acho que {topic} renderia uma boa conversa. Bora?",
  "Você comentou “{quote}”. Que tal a gente continuar essa conversa sobre {topic}?"
];

const MEMORY_TEMPLATES = [
  "Lembrei daquilo que você falou sobre {topic}: “{quote}”. Isso me deixou curiosa.",
  "Você comentou “{quote}” e eu fiquei pensando em {topic}.",
  "Guardei uma coisa que você disse: “{quote}”. Quer continuar de onde paramos?",
  "Voltei naquele papo sobre {topic}. Você disse “{quote}”. O que mudou desde então?",
  "Tava lembrando de {topic} e da sua frase “{quote}”. Me conta mais?"
];

const DISLIKE_TEMPLATES = [
  "Andei lembrando de {topic}... não curto muito, mas ficou na cabeça.",
  "Sabe o que me incomoda? {topic}. Não sei explicar.",
  "Tô de mau humor e {topic} não ajuda nada.",
  "{topic} me irrita um pouco. {related} piora.",
  "Prefiro não falar muito de {topic}. Me deixa meio mal.",
  "Você comentou “{quote}” e eu fiquei remoendo {topic}. Não curti muito.",
  "Lembrei de {topic} por causa daquilo que você falou: “{quote}”. Me deixou meio mal."
];

function fill(template, { topic, related, quote }) {
  const text = template
    .replace(/\{topic\}/g, topic)
    .replace(/\{related\}/g, related || "")
    .replace(/\{quote\}/g, quote || "")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
}

function poolForIntent(intent, { related, quote }) {
  const pools = {
    observacao: OBSERVATION_TEMPLATES,
    pergunta: QUESTION_TEMPLATES,
    sugestao: SUGGESTION_TEMPLATES,
    memoria: MEMORY_TEMPLATES,
    desabafo: DISLIKE_TEMPLATES
  };
  const pool = pools[intent] || OBSERVATION_TEMPLATES;
  return pool.filter((template) => {
    if (template.includes("{related}") && !related) return false;
    if (template.includes("{quote}") && !quote) return false;
    return true;
  });
}

export function buildIdleReply({
  topic,
  related = null,
  kind = "like",
  intent = "",
  quote = "",
  lastReplies = [],
  random = Math.random
} = {}) {
  if (!topic) return "";
  const effectiveIntent = intent || (kind === "dislike" ? "desabafo" : "observacao");
  let pool = poolForIntent(effectiveIntent, { related, quote });
  if (!pool.length) pool = poolForIntent("observacao", { related, quote });
  if (!pool.length) {
    pool = [related
      ? "Tô pensando em {topic}. {related} tem a ver, né?"
      : "Tô pensando em {topic}. O que você acha?"];
  }

  const used = new Set((Array.isArray(lastReplies) ? lastReplies : []).map(normalize));
  const fresh = pool.filter((template) => !used.has(normalize(fill(template, { topic, related, quote }))));
  const chosenPool = fresh.length ? fresh : pool;
  const template = chosenPool[Math.floor(random() * chosenPool.length)] || chosenPool[0];
  return fill(template, { topic, related, quote });
}

export function buildIdleThought({
  mood,
  personality,
  knownTopics,
  recent,
  lastTopics,
  lastIntents,
  lastReplies,
  random = Math.random
} = {}) {
  const choice = chooseIdleTopic({ mood, personality, knownTopics, recent, lastTopics, lastIntents, random });
  if (!choice) return null;
  return {
    ...choice,
    reply: buildIdleReply({ ...choice, lastReplies, random }),
    animation: choice.kind === "dislike" ? "brava" : "curiosa"
  };
}
