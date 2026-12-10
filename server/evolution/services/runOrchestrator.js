// server/evolution/services/runOrchestrator.js
// 🚀 Orquestração pura de uma proposta aprovada até o OpenHands.
import { resolveWorkContext, describeWorkContext } from "../domain/repositoryContext.js";
import { validateProposal } from "../domain/policy.js";
import { buildEvolutionPrompt, buildRollbackPrompt } from "../domain/tasks.js";
import { extractPrUrl, verifyCompletion } from "../domain/completion.js";
import { firstItem } from "../adapters/openhandsClient.js";

function baseRun({ type, context, prompt, startTask, requestedBy, proposalId = "" }) {
  const task = firstItem(startTask) || {};
  return {
    type,
    requestedBy: String(requestedBy || ""),
    proposalId,
    repository: context.repository,
    branch: context.branch,
    contextLabel: describeWorkContext(context),
    prompt,
    status: "starting",
    startTaskId: String(task.id || startTask?.id || ""),
    conversationId: String(task.app_conversation_id || startTask?.app_conversation_id || ""),
    conversationUiUrl: "",
    prUrl: "",
    executionStatus: "",
    lastMessage: "",
    verification: {},
    error: ""
  };
}

export async function startEvolutionRun({
  client,
  proposal,
  repository,
  branch,
  activeRepository = "",
  allowSwitch = false,
  allowedRepositories = [],
  requestedBy = "",
  repositoryUrl = ""
} = {}) {
  if (!client) throw new Error("Cliente OpenHands não configurado.");
  const context = resolveWorkContext(
    { repository, branch },
    { activeRepository, allowSwitch, allowedRepositories }
  );
  const safeProposal = validateProposal(proposal);
  const prompt = buildEvolutionPrompt({
    proposal: safeProposal,
    context,
    repositoryUrl: repositoryUrl || `https://github.com/${context.repository}`
  });
  const startTask = await client.startConversation({
    repository: context.repository,
    branch: context.branch,
    prompt,
    title: `Evolução: ${safeProposal.title}`
  });
  return {
    ...baseRun({
      type: "implement",
      context,
      prompt,
      startTask,
      requestedBy,
      proposalId: safeProposal.id
    }),
    title: safeProposal.title,
    risk: safeProposal.risk
  };
}

export async function startRollbackRun({
  client,
  repository,
  branch,
  commit = "",
  confirm = false,
  activeRepository = "",
  allowSwitch = false,
  allowedRepositories = [],
  requestedBy = ""
} = {}) {
  if (!client) throw new Error("Cliente OpenHands não configurado.");
  if (confirm !== true) {
    throw new Error("Rollback exige confirmação explícita (confirm: true).");
  }
  const context = resolveWorkContext(
    { repository, branch },
    { activeRepository, allowSwitch, allowedRepositories }
  );
  const prompt = buildRollbackPrompt({ context, commit });
  const startTask = await client.startConversation({
    repository: context.repository,
    branch: context.branch,
    prompt,
    title: `Rollback: ${context.repository}@${context.branch}`
  });
  return {
    ...baseRun({
      type: "rollback",
      context,
      prompt,
      startTask,
      requestedBy
    }),
    title: `Rollback de ${commit || "último commit"}`,
    commit: String(commit || "")
  };
}

function requirePrFor(run, config = {}) {
  if (run.type !== "implement") return false;
  return config.requirePr !== false;
}

export async function refreshEvolutionRun({ client, run, config = {} } = {}) {
  if (!client) throw new Error("Cliente OpenHands não configurado.");
  if (!run) throw new Error("Run não informada.");

  const next = { ...run, verification: { ...(run.verification || {}) } };

  if (!next.conversationId && next.startTaskId) {
    const task = await client.getStartTask(next.startTaskId);
    const record = firstItem(task);
    next.conversationId = String(record?.app_conversation_id || task?.app_conversation_id || "");
    next.status = next.conversationId ? "running" : "starting";
  }
  if (!next.conversationId) return next;

  const conversationPayload = await client.getConversation(next.conversationId);
  const conversation = firstItem(conversationPayload) || {};
  next.conversationUiUrl = conversation.conversation_ui_url || next.conversationUiUrl || "";
  next.executionStatus = String(
    conversation.execution_status || conversation.status || next.executionStatus || ""
  ).toLowerCase();
  next.prUrl = conversation.pr_url || next.prUrl || "";

  const eventsPayload = await client.getEvents(next.conversationId, 100);
  const events = Array.isArray(eventsPayload) ? eventsPayload : eventsPayload?.items || [];
  next.prUrl = next.prUrl || extractPrUrl(events);

  const verification = verifyCompletion({
    executionStatus: next.executionStatus,
    events,
    prUrl: next.prUrl,
    requirePr: requirePrFor(next, config)
  });
  next.verification = verification;
  next.lastMessage = verification.lastMessage;

  const rawStatus = next.executionStatus;
  if (verification.completed) next.status = "completed";
  else if (rawStatus === "error" || rawStatus === "failed") next.status = "failed";
  else if (verification.executionFinished) next.status = "needs_review";
  else next.status = "running";

  return next;
}
