// server/evolution/domain/generation.js
// 🧠 Prompt e parser da geração de propostas. A IA propõe; o humano aprova.
import { normalizeProposal } from "./proposal.js";

export function buildGenerationPrompt({
  signals = [],
  questions = [],
  repository = "",
  branch = "",
  maxProposals = 5
} = {}) {
  return [
    "Você é o engenheiro de evolução do RoboPet LunaTech.",
    "Sua tarefa é propor mudanças pequenas, testáveis e reversíveis com base nos sinais observados.",
    `Repositório: ${repository}`,
    `Branch: ${branch}`,
    "",
    "Sinais observados:",
    ...(signals.length ? signals.map((signal) => `- ${signal}`) : ["- Nenhum sinal informado."]),
    "",
    "Perguntas em aberto:",
    ...(questions.length ? questions.map((question) => `- ${question}`) : ["- Nenhuma pergunta."]),
    "",
    "Responda SOMENTE com JSON válido, sem markdown, no formato:",
    '{"proposals":[{"id":"P1","title":"...","summary":"...","files":["caminho/arquivo.js"],"tests":["test/arquivo.test.js"],"acceptance":"...","rollback":"...","risk":"low|medium|high","manualReview":false}]}',
    "",
    `Gere no máximo ${maxProposals} propostas.`,
    "Cada proposta deve alterar o menor número possível de arquivos.",
    "Para risk high, defina manualReview como true.",
    "Nunca proponha alterar .env, credenciais, server/evolution/domain/policy.js, rotas de evolução, workflows do GitHub ou render.yaml.",
    "Se não houver evidência suficiente, gere uma proposta de diagnóstico em vez de uma mudança arriscada.",
    "Use português do Brasil nos campos de texto."
  ].join("\n");
}

export function extractJson(text) {
  const raw = String(text || "").trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("A IA não retornou JSON válido.");
  }
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    throw new Error("A IA retornou um JSON inválido.");
  }
}

export function parseGeneratedProposals(text, { maxProposals = 5 } = {}) {
  const data = extractJson(text);
  const list = Array.isArray(data) ? data : data.proposals;
  if (!Array.isArray(list) || !list.length) {
    throw new Error("A IA não retornou nenhuma proposta.");
  }

  const proposals = [];
  const rejected = [];
  list.slice(0, maxProposals).forEach((raw, index) => {
    try {
      proposals.push(normalizeProposal(raw, index));
    } catch (error) {
      rejected.push({
        title: String(raw?.title || `Proposta ${index + 1}`),
        error: error.message
      });
    }
  });

  if (!proposals.length) {
    throw new Error(`Nenhuma proposta válida: ${rejected.map((item) => item.error).join("; ")}`);
  }
  return { proposals, rejected };
}
