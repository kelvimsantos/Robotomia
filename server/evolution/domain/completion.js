// server/evolution/domain/completion.js
// ✅ O run só é considerado concluído quando o OpenHands terminou a execução
// e emitiu uma mensagem final explícita de trabalho concluído.

const COMPLETION_PATTERN = /\b(finalizado|finalizada|conclu[ií]do|conclu[ií]da|trabalho (?:finalizado|conclu[ií]do)|pr (?:aberto|criado)|pull request (?:aberto|criado)|done|completed|finished|ready for review)\b/i;
const FAILURE_PATTERN = /\b(não (?:finalizei|concluí|consegui)|incompleto|falhou|bloqueado|abortado|erro fatal)\b/i;
const PR_PATTERN = /https?:\/\/github\.com\/[^\s)]+\/pull\/\d+/i;
const FINISHED_STATUSES = new Set(["finished", "idle", "completed", "done", "stopped"]);

function messageText(message) {
  if (!message) return "";
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.map(messageText).filter(Boolean).join(" ");
  if (typeof message.content === "string") return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => (typeof part === "string" ? part : part?.text || ""))
      .filter(Boolean)
      .join(" ");
  }
  if (typeof message.text === "string") return message.text;
  return "";
}

export function assistantMessages(events = []) {
  return (Array.isArray(events) ? events : [])
    .filter((event) => event && (event.kind === "MessageEvent" || event.kind === "message"))
    .filter((event) => event.source === "assistant" || event.source === "agent")
    .map((event) => messageText(event.message || event.llm_message || event.content))
    .filter(Boolean);
}

export function hasCompletionMessage(events = []) {
  const messages = assistantMessages(events);
  const last = messages[messages.length - 1] || "";
  return COMPLETION_PATTERN.test(last) && !FAILURE_PATTERN.test(last);
}

export function lastAssistantMessage(events = []) {
  const messages = assistantMessages(events);
  return messages[messages.length - 1] || "";
}

export function extractPrUrl(events = []) {
  for (const message of assistantMessages(events).reverse()) {
    const match = message.match(PR_PATTERN);
    if (match) return match[0];
  }
  return "";
}

export function verifyCompletion({ executionStatus = "", events = [], prUrl = "", requirePr = false } = {}) {
  const lastMessage = lastAssistantMessage(events);
  const completionMessage = COMPLETION_PATTERN.test(lastMessage) && !FAILURE_PATTERN.test(lastMessage);
  const executionFinished = FINISHED_STATUSES.has(String(executionStatus || "").toLowerCase());
  const hasPr = Boolean(prUrl);
  const prOk = !requirePr || hasPr;

  return {
    completed: completionMessage && executionFinished && prOk,
    hasCompletionMessage: completionMessage,
    executionFinished,
    hasPr,
    requirePr,
    lastMessage
  };
}
