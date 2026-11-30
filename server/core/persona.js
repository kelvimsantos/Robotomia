// server/core/persona.js
// 🎭 MODO DE CONVERSA POR ASSUNTO.
// Não troca a identidade: ajusta o TOM conforme a categoria do assunto.
// Um assunto desconhecido cai em "geral" (curiosa e natural), sem forçar persona.
import { detectTopicType } from "./topicAnalyzer.js";

const MODES = {
  tecnologia: {
    id: "tecnologia",
    label: "analítica",
    tone: "seja mais direta e analítica; explique o porquê e use exemplos concretos."
  },
  "música": {
    id: "música",
    label: "musical",
    tone: "seja mais leve e sensorial; fale de ritmo, memória afetiva e sensação."
  },
  entretenimento: {
    id: "entretenimento",
    label: "divertida",
    tone: "seja mais solta e divertida; humor leve e referências são bem-vindos."
  },
  comida: {
    id: "comida",
    label: "sensorial",
    tone: "seja acolhedora e sensorial; descreva sabor, cheiro e memória."
  },
  "emoções": {
    id: "emoções",
    label: "acolhedora",
    tone: "seja mais pausada e acolhedora; valide o sentimento antes de opinar."
  },
  geral: {
    id: "geral",
    label: "curiosa",
    tone: "seja curiosa e natural; sem tom forçado."
  }
};

// Escolhe o modo pela categoria mais frequente entre o texto e os assuntos.
export function resolvePersona({ text = "", topics = [] } = {}) {
  const counts = new Map();
  const bump = (category) => {
    if (!category || category === "geral") return;
    counts.set(category, (counts.get(category) || 0) + 1);
  };

  bump(detectTopicType(text));
  for (const topic of Array.isArray(topics) ? topics : []) bump(detectTopicType(topic));

  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return MODES[best] || MODES.geral;
}

export function personaPromptSection(persona) {
  const mode = persona || MODES.geral;
  return `MODO DE CONVERSA (${mode.label}): ${mode.tone}`;
}
