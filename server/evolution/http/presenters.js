// server/evolution/http/presenters.js
// 🎨 Serialização para a API e para as páginas. Nunca expõe a API key.
function plain(value) {
  return value?.toObject ? value.toObject() : value;
}

export function publicRun(run) {
  const item = plain(run) || {};
  return {
    id: String(item._id || item.id || ""),
    type: item.type,
    title: item.title,
    risk: item.risk,
    proposalId: item.proposalId,
    commit: item.commit,
    repository: item.repository,
    branch: item.branch,
    contextLabel: item.contextLabel,
    status: item.status,
    startTaskId: item.startTaskId,
    conversationId: item.conversationId,
    conversationUiUrl: item.conversationUiUrl,
    prUrl: item.prUrl,
    executionStatus: item.executionStatus,
    lastMessage: item.lastMessage,
    verification: item.verification || {},
    error: item.error,
    mergedAt: item.mergedAt,
    mergedBy: item.mergedBy,
    mergeCommitSha: item.mergeCommitSha,
    mergeMethod: item.mergeMethod,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

export function publicProposal(proposal) {
  const item = plain(proposal) || {};
  return {
    id: item.id,
    title: item.title,
    summary: item.summary,
    files: item.files || [],
    tests: item.tests || [],
    acceptance: item.acceptance,
    rollback: item.rollback,
    risk: item.risk,
    manualReview: Boolean(item.manualReview),
    status: item.status,
    decision: item.decision,
    decisionComment: item.decisionComment,
    decidedBy: item.decidedBy,
    decidedAt: item.decidedAt,
    runId: item.runId,
    runStatus: item.runStatus,
    prUrl: item.prUrl,
    lastMessage: item.lastMessage,
    mergedAt: item.mergedAt,
    mergedBy: item.mergedBy,
    mergeCommitSha: item.mergeCommitSha
  };
}

export function publicCheckin(checkin, { includeMarkdown = true } = {}) {
  const item = plain(checkin) || {};
  return {
    id: String(item._id || item.id || ""),
    cycle: item.cycle,
    title: item.title,
    repository: item.repository,
    branch: item.branch,
    status: item.status,
    signals: item.signals || [],
    questions: item.questions || [],
    ...(includeMarkdown ? { markdown: item.markdown || "" } : {}),
    proposals: (item.proposals || []).map(publicProposal),
    createdBy: item.createdBy,
    approvedBy: item.approvedBy,
    approvedAt: item.approvedAt,
    closedAt: item.closedAt,
    events: item.events || [],
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

export function publicConfig(config) {
  return {
    enabled: config.enabled,
    repositories: config.repositories,
    activeRepository: config.activeRepository,
    defaultBranch: config.defaultBranch,
    requirePr: config.requirePr,
    maxProposalsPerCheckin: config.maxProposalsPerCheckin,
    maxRunsPerCheckin: config.maxRunsPerCheckin,
    openhandsConfigured: Boolean(config.openhands?.apiKey),
    githubConfigured: Boolean(config.github?.token)
  };
}
