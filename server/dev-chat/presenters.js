// 🎨 Serialização do Dev Chat. Nunca expõe API key nem sandbox id.
function plain(value) {
  return value?.toObject ? value.toObject() : value;
}

export function publicConversation(conversation, { includeMessages = true } = {}) {
  const item = plain(conversation) || {};
  return {
    id: String(item._id || item.id || ""),
    repository: item.repository,
    branch: item.branch,
    title: item.title,
    status: item.status,
    startTaskId: item.startTaskId,
    conversationId: item.conversationId,
    conversationUiUrl: item.conversationUiUrl,
    sandboxStatus: item.sandboxStatus,
    executionStatus: item.executionStatus,
    lastMessage: item.lastMessage,
    prUrl: item.prUrl,
    commitApproved: Boolean(item.commitApproved),
    error: item.error,
    ...(includeMessages
      ? {
          messages: (item.messages || []).map((message) => ({
            role: message.role,
            text: message.text,
            at: message.at
          }))
        }
      : {}),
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
    openhandsConfigured: Boolean(config.openhands?.apiKey)
  };
}
