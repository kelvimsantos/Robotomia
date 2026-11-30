// server/core/animationDirector.js
// 🎬 A IA não "inventa" a animação: ela lê a pergunta, a resposta e o humor
// e escolhe um dos campos existentes (normal, feliz, triste, andando, brincando).
export const ANIMATIONS = ["normal", "feliz", "triste", "andando", "brincando"];

const NEGATIONS = new Set(["nao", "nunca", "jamais", "nem", "sem"]);

const WALK = new Set([
  "andar", "andando", "caminhar", "caminhando", "caminhada", "passear", "passeio",
  "passeando", "sair", "saindo", "voltar", "voltando", "correr", "correndo",
  "viajar", "viagem", "rua", "porta", "movimento", "mexer", "levantar", "explorar"
]);

const PLAY = new Set([
  "brincar", "brincando", "brincadeira", "jogar", "jogando", "jogo", "piada",
  "rir", "rindo", "dancar", "dancando", "pular", "pulando", "comemorar", "festa",
  "divertir", "diversao", "brincalhao", "brincalhona"
]);

const SAD = new Set([
  "triste", "tristeza", "chorar", "chorando", "choro", "sofrer", "sofrendo",
  "dor", "dores", "saudade", "saudades", "solidao", "sozinho", "sozinha",
  "cansado", "cansada", "cansaco", "desanimado", "desanimada", "preocupado",
  "preocupada", "ansioso", "ansiosa", "medo", "ruim", "mal", "perdido", "perdida"
]);

const HAPPY = new Set([
  "feliz", "alegria", "animado", "animada", "otimo", "otima", "bom", "boa",
  "adorei", "adoro", "amei", "amo", "gostei", "gosto", "legal", "parabens",
  "sucesso", "conquista", "vitoria", "venceu", "amor", "carinho", "obrigado",
  "obrigada", "bem", "delicia"
]);

function normalize(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function wordsOf(text) {
  return normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
}

function matches(words, vocabulary) {
  for (let i = 0; i < words.length; i += 1) {
    if (!vocabulary.has(words[i])) continue;
    const before = words.slice(Math.max(0, i - 3), i);
    if (before.some((word) => NEGATIONS.has(word))) continue;
    return true;
  }
  return false;
}

function result(name, source, reason) {
  return { name, source, reason };
}

export function normalizeAnimation(value) {
  const name = String(value || "").toLowerCase();
  return ANIMATIONS.includes(name) ? name : null;
}

export function chooseAnimation({ message = "", reply = "", mood = {} } = {}) {
  const messageWords = wordsOf(message);
  const replyWords = wordsOf(reply);

  if (matches(messageWords, WALK)) {
    return result("andando", "pergunta", "pedido de movimento");
  }
  if (matches(messageWords, PLAY)) {
    return result("brincando", "pergunta", "convite para brincar");
  }

  const negatedPositive = messageWords.includes("nao") &&
    ["bem", "feliz", "animado", "animada", "otimo", "otima"].some((word) => messageWords.includes(word));
  if (negatedPositive) {
    return result("triste", "pergunta", "negação de bem-estar");
  }

  const sadMessage = matches(messageWords, SAD);
  const happyMessage = matches(messageWords, HAPPY);
  if (sadMessage && !happyMessage) {
    return result("triste", "pergunta", "assunto sensível");
  }
  if (happyMessage && !sadMessage) {
    return result("feliz", "pergunta", "assunto positivo");
  }

  const happiness = Number(mood.happiness);
  const stress = Number(mood.stress);
  const energy = Number(mood.energy);
  const hasMood = [happiness, stress, energy].some(Number.isFinite);

  if (hasMood) {
    if ((Number.isFinite(stress) && stress >= 65) || (Number.isFinite(energy) && energy <= 20)) {
      return result("triste", "humor", "estado interno baixo");
    }
    if (Number.isFinite(happiness) && happiness >= 65 && !(stress >= 50)) {
      return result("feliz", "humor", "estado interno bom");
    }
  }

  const sadReply = matches(replyWords, SAD);
  const happyReply = matches(replyWords, HAPPY);
  if (sadReply && !happyReply) {
    return result("triste", "resposta", "resposta sensível");
  }
  if (happyReply && !sadReply) {
    return result("feliz", "resposta", "resposta positiva");
  }

  return result("normal", "padrão", "conversa neutra");
}
