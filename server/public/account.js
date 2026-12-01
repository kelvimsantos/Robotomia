// Conta do usuário: configuração da instância, testes e consentimento.
const PROVIDER_DEFAULTS = {
  groq: { model: "openai/gpt-oss-120b", baseUrl: "" },
  openai: { model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1" },
  "openai-compatible": { model: "", baseUrl: "" },
  ollama: { model: "llama3.1", baseUrl: "http://localhost:11434" }
};

const STATUS_LABELS = { ok: "Conectado", saved: "Salvo", error: "Erro", empty: "Não configurado" };

function value(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || "").trim() : "";
}

function rawValue(id) {
  const el = document.getElementById(id);
  return el ? String(el.value || "") : "";
}

function checked(id) {
  const el = document.getElementById(id);
  return Boolean(el && el.checked);
}

function setStatus(id, message, kind = "") {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = message;
  el.className = `inlineStatus ${kind}`.trim();
}

function updatePill(id, status) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = STATUS_LABELS[status] || status;
  el.className = `pill ${status === "ok" ? "ok" : status === "error" ? "error" : status === "saved" ? "saved" : "empty"}`;
}

function setBusy(formId, busy) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.querySelectorAll("button").forEach((button) => { button.disabled = busy; });
}

async function api(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {})
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

window.syncProviderDefaults = function syncProviderDefaults() {
  const provider = value("aiProvider");
  const defaults = PROVIDER_DEFAULTS[provider];
  if (!defaults) return;
  const model = document.getElementById("aiModel");
  const baseUrl = document.getElementById("aiBaseUrl");
  if (model) model.value = defaults.model;
  if (baseUrl) baseUrl.value = defaults.baseUrl;
};

window.saveAi = async function saveAi() {
  setBusy("aiForm", true);
  setStatus("aiStatus", "Salvando IA...");
  try {
    const data = await api("/api/account/ai", "PUT", {
      provider: value("aiProvider"),
      model: value("aiModel"),
      baseUrl: value("aiBaseUrl"),
      apiKey: value("aiApiKey")
    });
    updatePill("aiPill", data.workspace?.ai?.status || "saved");
    setStatus("aiStatus", "IA salva. A chave ficou criptografada.", "ok");
    setTimeout(() => window.location.reload(), 800);
  } catch (error) {
    setStatus("aiStatus", error.message, "error");
  } finally {
    setBusy("aiForm", false);
  }
};

window.testAi = async function testAi() {
  setBusy("aiForm", true);
  setStatus("aiStatus", "Testando IA...");
  try {
    const data = await api("/api/account/test-ai", "POST", {
      provider: value("aiProvider"),
      model: value("aiModel"),
      baseUrl: value("aiBaseUrl"),
      apiKey: value("aiApiKey")
    });
    updatePill("aiPill", "ok");
    const result = data.result || {};
    setStatus("aiStatus", `IA respondeu em ${result.latencyMs || "?"} ms: ${result.sample || "OK"}`, "ok");
  } catch (error) {
    updatePill("aiPill", "error");
    setStatus("aiStatus", error.message, "error");
  } finally {
    setBusy("aiForm", false);
  }
};

window.saveMongo = async function saveMongo() {
  setBusy("mongoForm", true);
  setStatus("mongoStatus", "Salvando Mongo...");
  try {
    const data = await api("/api/account/mongo", "PUT", { uri: value("mongoUri") });
    updatePill("mongoPill", data.workspace?.mongo?.status || "saved");
    setStatus("mongoStatus", "URI salva e criptografada.", "ok");
    setTimeout(() => window.location.reload(), 800);
  } catch (error) {
    setStatus("mongoStatus", error.message, "error");
  } finally {
    setBusy("mongoForm", false);
  }
};

window.testMongo = async function testMongo() {
  setBusy("mongoForm", true);
  setStatus("mongoStatus", "Testando conexão...");
  try {
    const data = await api("/api/account/test-mongo", "POST", { uri: value("mongoUri") });
    updatePill("mongoPill", "ok");
    const result = data.result || {};
    setStatus("mongoStatus", `Conectado ao banco ${result.database || "?"} em ${result.latencyMs || "?"} ms.`, "ok");
  } catch (error) {
    updatePill("mongoPill", "error");
    setStatus("mongoStatus", error.message, "error");
  } finally {
    setBusy("mongoForm", false);
  }
};

window.saveConsent = async function saveConsent() {
  setBusy("consentForm", true);
  setStatus("consentStatus", "Salvando privacidade...");
  try {
    await api("/api/account/consent", "PUT", {
      storeConversations: checked("consentStore"),
      useForMemory: checked("consentMemory"),
      useForTraining: checked("consentTraining"),
      retentionDays: Number(value("consentRetention"))
    });
    setStatus("consentStatus", "Preferências de privacidade salvas.", "ok");
  } catch (error) {
    setStatus("consentStatus", error.message, "error");
  } finally {
    setBusy("consentForm", false);
  }
};

window.changePassword = async function changePassword() {
  const currentPassword = rawValue("currentPassword");
  const newPassword = rawValue("newPassword");
  const confirmPassword = rawValue("confirmPassword");
  if (newPassword !== confirmPassword) {
    setStatus("passwordStatus", "As senhas não conferem.", "error");
    return;
  }
  setBusy("passwordForm", true);
  setStatus("passwordStatus", "Trocando senha...");
  try {
    await api("/api/account/password", "PUT", { currentPassword, newPassword });
    setStatus("passwordStatus", "Senha alterada. As outras sessões foram encerradas.", "ok");
    document.getElementById("currentPassword").value = "";
    document.getElementById("newPassword").value = "";
    document.getElementById("confirmPassword").value = "";
  } catch (error) {
    setStatus("passwordStatus", error.message, "error");
  } finally {
    setBusy("passwordForm", false);
  }
};
