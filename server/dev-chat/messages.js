// 💬 Extração das mensagens visíveis de uma conversa OpenHands.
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

export function extractChatMessages(events = []) {
  return (Array.isArray(events) ? events : [])
    .filter((event) => event && (event.kind === "MessageEvent" || event.kind === "message"))
    .filter((event) => event.source === "user" || event.source === "assistant" || event.source === "agent")
    .map((event) => ({
      role: event.source === "user" ? "user" : "assistant",
      text: messageText(event.message || event.llm_message || event.content),
      at: event.timestamp || event.created_at || null
    }))
    .filter((message) => message.text);
}

export function lastAssistantMessage(events = []) {
  const messages = extractChatMessages(events);
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === "assistant") return messages[index].text;
  }
  return "";
}

export function isExecutionFinished(status) {
  return FINISHED_STATUSES.has(String(status || "").toLowerCase());
}
