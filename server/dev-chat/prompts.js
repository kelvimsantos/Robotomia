// 📝 Contratos de conversa do Dev Chat.
import { FORBIDDEN_PATHS } from "../evolution/domain/policy.js";

const FORBIDDEN = FORBIDDEN_PATHS.map((item) => `- ${item}`).join("\n");

export function buildInitialPrompt({ message, context }) {
  return [
    "# Dev Chat — implementação com aprovação antes do commit",
    "",
    "## Contexto de trabalho",
    `Repositório: ${context.repository}`,
    `Branch base: ${context.branch}`,
    "",
    "Trabalhe somente neste repositório. A branch base é a informada acima. Não acesse outros repositórios.",
    "",
    "## Pedido do usuário",
    String(message || "").trim(),
    "",
    "## Regras obrigatórias",
    `1. Crie uma branch de trabalho a partir de ${context.branch} (ex.: dev-chat/<resumo>). Trabalhe nela.`,
    "2. Analise o repositório e implemente apenas o que foi pedido.",
    "3. Rode os testes relevantes e corrija falhas.",
    "4. NÃO execute `git commit`, `git push` e NÃO abra Pull Request nesta fase.",
    "5. NÃO faça merge e NÃO faça push direto na branch base.",
    "6. Não altere arquivos protegidos:",
    FORBIDDEN,
    "",
    "## Mensagem final obrigatória",
    "Ao terminar a implementação, envie uma mensagem começando exatamente com:",
    "AGUARDANDO_APROVACAO: <resumo curto do que foi feito>",
    "Liste os arquivos alterados e os testes executados.",
    "Se precisar de informação, pergunte antes de alterar."
  ].filter(Boolean).join("\n");
}

export function buildCommitApprovalPrompt({ context }) {
  return [
    "# Aprovação de commit recebida",
    "",
    "O usuário aprovou a implementação.",
    "",
    "Agora faça, nesta ordem:",
    "1. Confirme que está na branch de trabalho criada para esta conversa, não na branch base.",
    "2. Faça commit das alterações com uma mensagem descritiva.",
    "3. Faça push da branch de trabalho (nunca direto na branch base).",
    `4. Abra um Pull Request para a branch base ${context.branch}.`,
    "5. Não faça merge.",
    "",
    "Ao terminar, envie uma mensagem final começando exatamente com:",
    "FINALIZADO: <resumo curto>",
    "Inclua o link do Pull Request.",
    "Se não conseguir concluir, envie BLOQUEADO: <motivo>."
  ].join("\n");
}

export function buildAdjustmentPrompt({ message }) {
  return [
    "# Ajuste solicitado pelo usuário",
    "",
    String(message || "").trim(),
    "",
    "Continue na mesma branch. NÃO faça commit, push ou Pull Request até nova aprovação.",
    "Ao terminar, responda começando com:",
    "AGUARDANDO_APROVACAO: <resumo curto>"
  ].join("\n");
}
