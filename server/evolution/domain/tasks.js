// server/evolution/domain/tasks.js
// 📝 Contratos de tarefa enviados ao OpenHands. O repositório e a branch
// aparecem de forma explícita em todas as tarefas.

export const COMPLETION_INSTRUCTION = [
  "## Mensagem final obrigatória",
  "Ao terminar, envie uma mensagem final começando exatamente com:",
  "FINALIZADO: <resumo curto do que foi feito>",
  "Inclua no resumo o link do Pull Request, quando houver.",
  "Se não conseguir concluir, envie BLOQUEADO: <motivo>."
].join("\n");

export function buildEvolutionPrompt({ proposal, context, repositoryUrl = "" }) {
  const files = proposal.files.map((file) => `- ${file}`).join("\n");
  const tests = (proposal.tests || []).length
    ? proposal.tests.map((test) => `- ${test}`).join("\n")
    : "- Rodar a suíte de testes existente";

  return [
    "# Tarefa de Evolução",
    "",
    "## Contexto de trabalho",
    `Repositório: ${context.repository}`,
    `Branch base: ${context.branch}`,
    repositoryUrl ? `URL: ${repositoryUrl}` : "",
    "",
    "Trabalhe somente no repositório e na branch acima. Não acesse outros repositórios.",
    "",
    "## Objetivo",
    proposal.title,
    "",
    proposal.summary ? `## Detalhes\n${proposal.summary}` : "",
    "",
    "## Arquivos permitidos",
    files,
    "",
    "## Arquivos proibidos",
    "- .env e .env.*",
    "- server/account/crypto.js",
    "- server/evolution/domain/policy.js",
    "- server/evolution/http/routes.js",
    "- server/evolution/services/runOrchestrator.js",
    "- server/evolution/services/runService.js",
    "- server/evolution/services/mergeService.js",
    "- server/evolution/adapters/githubClient.js",
    "- server/evolution/config.js",
    "- server/evolution/index.js",
    "- render.yaml",
    "- .github/workflows/**",
    "",
    "## Testes e critérios de aceite",
    tests,
    proposal.acceptance ? `- ${proposal.acceptance}` : "",
    "",
    "## Entrega",
    `1. Crie uma branch nova a partir de ${context.branch}.`,
    "2. Implemente apenas o necessário para o objetivo.",
    "3. Rode os testes e corrija falhas.",
    "4. Faça commit das alterações com uma mensagem descritiva.",
    "5. Abra um Pull Request para a branch base.",
    "6. Não faça merge.",
    "",
    proposal.rollback ? `## Rollback\n${proposal.rollback}\n` : "",
    COMPLETION_INSTRUCTION
  ].filter(Boolean).join("\n");
}

export function buildRollbackPrompt({ context, commit = "" }) {
  return [
    "# Tarefa de Rollback",
    "",
    "## Contexto de trabalho",
    `Repositório: ${context.repository}`,
    `Branch base: ${context.branch}`,
    commit ? `Commit alvo: ${commit}` : "Commit alvo: o último commit da branch base",
    "",
    "Trabalhe somente no repositório e na branch acima. Não acesse outros repositórios.",
    "",
    "## Objetivo",
    "Reverter o último commit da branch base.",
    "",
    "## Procedimento obrigatório",
    "1. Verifique o último commit com `git log -1 --oneline`.",
    `2. Crie uma branch nova a partir de ${context.branch}.`,
    commit
      ? `3. Use \`git revert --no-edit ${commit}\`.`
      : "3. Use `git revert --no-edit <hash>` substituindo `<hash>` pelo hash obtido no passo 1.",
    "4. Nunca use `git reset --hard` nem reescreva o histórico da branch base.",
    "5. Rode os testes.",
    "6. Abra um Pull Request para a branch base.",
    "7. Não faça merge.",
    "",
    "## Critérios de aceite",
    "- O commit revertido não deve aparecer como alteração pendente.",
    "- Os testes devem passar.",
    "- O histórico da branch base deve permanecer intacto.",
    "",
    COMPLETION_INSTRUCTION
  ].filter(Boolean).join("\n");
}
