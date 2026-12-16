(() => {
  const API = "/api/dev-chat";
  const WORKING_STATUSES = ["starting", "running", "committing"];
  const STATUS_LABELS = {
    starting: "Iniciando",
    running: "Trabalhando",
    waiting_approval: "Aguardando aprovação",
    committing: "Commitando",
    completed: "Concluído",
    failed: "Falhou"
  };

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.error || `Falha na requisição (HTTP ${response.status}).`);
    }
    return data;
  }

  function getJson(path) {
    return request(path);
  }

  function postJson(path, body = {}) {
    return request(path, { method: "POST", body: JSON.stringify(body) });
  }

  function showError(element, error) {
    if (!element) return;
    element.hidden = false;
    element.textContent = error?.message || String(error);
  }

  function hideError(element) {
    if (!element) return;
    element.hidden = true;
    element.textContent = "";
  }

  const startForm = document.getElementById("devChatForm");
  if (startForm) {
    const errorBox = document.getElementById("devChatError");
    startForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      hideError(errorBox);
      const data = new FormData(startForm);
      const button = startForm.querySelector('button[type="submit"]');
      if (button) {
        button.disabled = true;
        button.textContent = "Iniciando...";
      }
      try {
        const result = await postJson("/conversations", {
          repository: data.get("repository"),
          branch: data.get("branch"),
          message: data.get("message")
        });
        window.location.href = `/app/dev-chat/${encodeURIComponent(result.conversation.id)}`;
      } catch (error) {
        showError(errorBox, error);
        if (button) {
          button.disabled = false;
          button.textContent = "Iniciar conversa";
        }
      }
    });
  }

  const main = document.querySelector("[data-conversation-id]");
  if (!main) return;

  const conversationId = main.dataset.conversationId;
  const errorBox = document.getElementById("devChatConversationError");
  const messagesEl = document.getElementById("chatMessages");
  const statusBadge = document.getElementById("conversationStatusBadge");
  const workingBox = document.getElementById("devChatWorking");
  const approvalBox = document.getElementById("approvalBox");
  const approveButton = document.getElementById("approveCommitBtn");
  const rejectButton = document.getElementById("rejectCommitBtn");
  const prBox = document.getElementById("chatPr");
  const prLink = document.getElementById("chatPrLink");
  const messageForm = document.getElementById("devChatMessageForm");
  const messageInput = document.getElementById("devChatMessageInput");
  const sendButton = document.getElementById("devChatSendBtn");
  let current = null;
  let timer = null;

  function isWorking(status) {
    return WORKING_STATUSES.includes(status);
  }

  function renderMessages(messages) {
    if (!messagesEl) return;
    messagesEl.innerHTML = "";
    (messages || []).forEach((message) => {
      const article = document.createElement("article");
      article.className = `chatMessage chatMessage-${message.role}`;
      const role = document.createElement("span");
      role.className = "chatRole";
      role.textContent = message.role === "user" ? "Você" : "OpenHands";
      const text = document.createElement("div");
      text.className = "chatText";
      text.textContent = message.text;
      article.append(role, text);
      messagesEl.appendChild(article);
    });
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function render(conversation) {
    current = conversation;
    const status = conversation.status || "starting";
    main.dataset.status = status;

    if (statusBadge) {
      statusBadge.textContent = STATUS_LABELS[status] || status;
      statusBadge.className = `badge status-${status}`;
    }
    if (workingBox) workingBox.hidden = !isWorking(status);
    if (approvalBox) approvalBox.hidden = status !== "waiting_approval";
    if (sendButton) sendButton.disabled = isWorking(status) || status === "completed";
    if (prBox) prBox.hidden = !conversation.prUrl;
    if (prLink && conversation.prUrl) prLink.href = conversation.prUrl;
    if (conversation.error) showError(errorBox, new Error(conversation.error));
    else hideError(errorBox);
    renderMessages(conversation.messages);
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    const status = current?.status || "starting";
    if (status === "completed" || status === "failed") return;
    timer = setTimeout(refresh, isWorking(status) ? 5000 : 15000);
  }

  async function refresh() {
    try {
      const data = await getJson(`/conversations/${encodeURIComponent(conversationId)}`);
      render(data.conversation);
    } catch (error) {
      showError(errorBox, error);
    }
    schedule();
  }

  rejectButton?.addEventListener("click", () => {
    messageInput?.focus();
    messageInput?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  approveButton?.addEventListener("click", async () => {
    if (!window.confirm("Aprovar o commit, o push e a abertura do Pull Request?")) return;
    hideError(errorBox);
    approveButton.disabled = true;
    approveButton.textContent = "Enviando aprovação...";
    try {
      const data = await postJson(`/conversations/${encodeURIComponent(conversationId)}/approve-commit`, {});
      render(data.conversation);
      schedule();
    } catch (error) {
      showError(errorBox, error);
      approveButton.disabled = false;
      approveButton.textContent = "✅ Sim, commitar e enviar";
    }
  });

  messageForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = String(messageInput?.value || "").trim();
    if (!message) return;
    hideError(errorBox);
    if (sendButton) {
      sendButton.disabled = true;
      sendButton.textContent = "Enviando...";
    }
    try {
      const data = await postJson(`/conversations/${encodeURIComponent(conversationId)}/messages`, { message });
      if (messageInput) messageInput.value = "";
      render(data.conversation);
      schedule();
    } catch (error) {
      showError(errorBox, error);
      if (sendButton) sendButton.disabled = false;
    } finally {
      if (sendButton) sendButton.textContent = "Enviar mensagem";
    }
  });

  refresh();
})();
