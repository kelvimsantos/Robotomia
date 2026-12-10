// server/evolution/adapters/aiProposalGenerator.js
// 🔌 Adaptador da IA: recebe uma função de chat e devolve propostas validadas.
import { buildGenerationPrompt, parseGeneratedProposals } from "../domain/generation.js";

export function createAiProposalGenerator({ ask } = {}) {
  return {
    async generate({ signals = [], questions = [], repository = "", branch = "", maxProposals = 5 } = {}) {
      if (typeof ask !== "function") {
        throw new Error("Gerador de IA não configurado.");
      }
      const prompt = buildGenerationPrompt({ signals, questions, repository, branch, maxProposals });
      const text = await ask(prompt);
      return parseGeneratedProposals(text, { maxProposals });
    }
  };
}
