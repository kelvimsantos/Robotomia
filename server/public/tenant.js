const log = document.getElementById("tenantChatLog");
const form = document.getElementById("tenantChatForm");
const input = document.getElementById("tenantMessage");
const send = document.getElementById("tenantSend");
const status = document.getElementById("tenantStatus");
const aiConfigured = document.body.dataset.aiConfigured === "1";
const mongoConfigured = document.body.dataset.mongoConfigured === "1";

function setStatus(text, kind = "") {
  status.textContent = text;
  status.className = `inlineStatus ${kind}`.trim();
}

function addBubble(text, role) {
  const bubble = document.createElement("div");
  bubble.className = `bubble ${role}`;
  const body = document.createElement("div");
  body.textContent = text;
  bubble.appendChild(body);
  const meta = document.createElement("small");
  meta.textContent = role === "user" ? "você" : "Luna";
  bubble.appendChild(meta);
  log.appendChild(bubble);
  log.scrollTop = log.scrollHeight;
  return bubble;
}

function addTyping() {
  const bubble = document.createElement("div");
  bubble.className = "bubble luna typing";
  bubble.id = "tenantTyping";
  bubble.textContent = "digitando...";
  log.appendChild(bubble);
  log.scrollTop = log.scrollHeight;
}

function removeTyping() {
  document.getElementById("tenantTyping")?.remove();
}

if (!aiConfigured) {
  addBubble("Ainda tô sem cérebro de IA configurado. Abre /app e coloca tua chave que a gente conversa de verdade.", "luna");
} else if (!mongoConfigured) {
  addBubble("Tô online, mas sem Mongo configurado. A memória desta conversa fica só em RAM.", "luna");
} else {
  addBubble("Pronto. Fala comigo.", "luna");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  addBubble(message, "user");
  input.value = "";
  input.disabled = true;
  send.disabled = true;
  addTyping();
  setStatus("pensando...");
  try {
    const response = await fetch("/api/tenant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
    removeTyping();
    addBubble(data.reply || "…", "luna");
    if (data.needsAi) {
      setStatus("Configure sua IA em /app para conversar de verdade.", "error");
    } else if (data.offline) {
      setStatus("A IA falhou agora. Tenta de novo.", "error");
    } else if (data.memoryReason) {
      setStatus(data.memoryReason, "");
    } else {
      setStatus("");
    }
  } catch (error) {
    removeTyping();
    addBubble(error.message || "Deu ruim aqui. Tenta de novo.", "luna");
    setStatus("Não consegui responder.", "error");
  } finally {
    input.disabled = false;
    send.disabled = false;
    input.focus();
  }
});
