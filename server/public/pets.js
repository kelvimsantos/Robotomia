// server/public/pets.js
// 🐾 Front do RoboPet: ações, status, canvas 2D e batalha contra NPC.
const state = {
  pet: window.__PET__ || null,
  busy: false,
  keys: new Set(),
  stick: { x: 0, y: 0, active: false },
  startedAt: performance.now(),
  challengePoll: null
};

const ELEMENT_COLORS = {
  fire: "#fb7185",
  ice: "#7dd3fc",
  electric: "#fbbf24",
  nature: "#34d399"
};

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}

function setMessage(text, tone = "") {
  const el = $("petMessage");
  if (!el) return;
  el.textContent = text || "";
  el.className = `petMessage ${tone}`.trim();
}

function setBusy(value) {
  state.busy = value;
  document.querySelectorAll(".petAction, #battleBtn").forEach((button) => {
    button.disabled = value;
  });
}

function barClass(value) {
  if (value <= 25) return "bad";
  if (value <= 50) return "warn";
  return "good";
}

function renderStats() {
  const el = $("petStats");
  if (!el || !state.pet) return;
  const stats = state.pet.stats || {};
  const rows = [
    ["hp", "Vida", stats.hp, stats.maxHp],
    ["energy", "Energia", stats.energy, 100],
    ["hunger", "Fome", stats.hunger, 100],
    ["happiness", "Felicidade", stats.happiness, 100]
  ];
  el.innerHTML = rows.map(([, label, value, max]) => {
    const number = Number(value) || 0;
    const ceiling = Number(max) || 100;
    const percent = Math.max(0, Math.min(100, (number / ceiling) * 100));
    return `<div class="statRow">
      <div class="statTop"><span>${label}</span><strong>${Math.round(number)}/${Math.round(ceiling)}</strong></div>
      <div class="statBar"><div class="statFill ${barClass(percent)}" style="width:${percent}%"></div></div>
    </div>`;
  }).join("");
}

function renderSkills() {
  const el = $("petSkills");
  if (!el || !state.pet) return;
  el.innerHTML = (state.pet.skills || []).map((skill) =>
    `<div class="skillChip"><span>${skill.name}</span><small>${skill.element} · ${skill.power}</small></div>`
  ).join("") || "<small class='muted'>Nenhuma habilidade.</small>";
}

function renderInventory() {
  const el = $("petInventory");
  if (!el || !state.pet) return;
  const items = state.pet.inventory || [];
  el.innerHTML = items.length
    ? items.slice().reverse().map((item) =>
        `<div class="inventoryChip"><span>${item.name}</span><small>x${item.qty || 1}</small></div>`
      ).join("")
    : "<small class='muted'>Mochila vazia. Explore para encontrar itens.</small>";
}

function renderPet() {
  if (!state.pet) return;
  const set = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  set("petLevel", state.pet.level);
  set("petXp", state.pet.xp);
  set("petXpNext", state.pet.xpNext);
  set("petWins", state.pet.wins);
  set("petLosses", state.pet.losses);
  renderStats();
  renderSkills();
  renderInventory();
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.success) {
    const error = new Error(data.error || "Não consegui fazer isso agora.");
    error.data = data;
    throw error;
  }
  return data;
}

async function runAction(action) {
  if (state.busy || !state.pet) return;
  setBusy(true);
  setMessage("...");
  try {
    const data = await request("/api/pets/action", {
      method: "POST",
      body: JSON.stringify({ action })
    });
    state.pet = data.pet;
    renderPet();
    setMessage(data.message || "Feito.", "ok");
  } catch (error) {
    if (error.data?.pet) {
      state.pet = error.data.pet;
      renderPet();
    }
    setMessage(error.message, "error");
  } finally {
    setBusy(false);
  }
}

async function runBattle() {
  if (state.busy || !state.pet) return;
  setBusy(true);
  setMessage("Entrando na arena...");
  try {
    const data = await request("/api/pets/battle", { method: "POST", body: "{}" });
    state.pet = data.pet;
    renderPet();
    const result = data.result;
    const winner = result.winner === "pet" ? "Vitória!" : result.winner === "npc" ? "Derrota." : "Empate.";
    setMessage(`${winner} +${result.xpGained} XP contra ${result.npc.name}.`, result.winner === "pet" ? "ok" : "error");
    const log = $("battleLog");
    if (log) {
      log.innerHTML = `<strong>${winner}</strong>` + result.log.map((line) => `<div>${line}</div>`).join("");
    }
  } catch (error) {
    if (error.data?.pet) {
      state.pet = error.data.pet;
      renderPet();
    }
    setMessage(error.message, "error");
  } finally {
    setBusy(false);
  }
}

function setupCreate() {
  const button = $("createPetBtn");
  if (!button) return;
  button.addEventListener("click", async () => {
    const name = String($("petName")?.value || "").trim();
    const element = document.querySelector('input[name="element"]:checked')?.value || "electric";
    const errorEl = $("createError");
    if (name.length < 2) {
      if (errorEl) errorEl.textContent = "Escolha um nome com pelo menos 2 letras.";
      return;
    }
    button.disabled = true;
    try {
      await request("/api/pets", { method: "POST", body: JSON.stringify({ name, element }) });
      window.location.reload();
    } catch (error) {
      if (errorEl) errorEl.textContent = error.message;
      button.disabled = false;
    }
  });
}

function setupActions() {
  document.querySelectorAll(".petAction").forEach((button) => {
    button.addEventListener("click", () => runAction(button.dataset.action));
  });
  $("battleBtn")?.addEventListener("click", runBattle);
}

function renderChallengePanel(html) {
  const panel = $("challengePanel");
  if (panel) panel.innerHTML = html;
}

async function createChallenge() {
  const button = $("createChallengeBtn");
  if (!button || state.busy) return;
  button.disabled = true;
  renderChallengePanel("<small class='muted'>Gerando convite...</small>");
  try {
    const data = await request("/api/pets/challenge", { method: "POST", body: "{}" });
    const challenge = data.challenge;
    const expires = new Date(challenge.expiresAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    renderChallengePanel(`<div class="challengeCard">
      <div>
        <div class="challengeCode">${escapeHtml(challenge.code)}</div>
        <div class="challengeMeta"><span>Válido até ${escapeHtml(expires)}</span><span>${escapeHtml(challenge.link)}</span></div>
      </div>
      ${challenge.qrDataUrl ? `<img src="${escapeHtml(challenge.qrDataUrl)}" width="132" height="132" alt="QR do convite" />` : ""}
      <div class="challengeActions">
        <button class="button" id="copyChallengeBtn" type="button">Copiar link</button>
      </div>
    </div>`);
    scheduleChallengePoll(challenge.code);
    $("copyChallengeBtn")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(challenge.link);
        setMessage("Link copiado.", "ok");
      } catch {
        setMessage(challenge.link, "ok");
      }
    });
  } catch (error) {
    renderChallengePanel(`<small class="petError">${error.message}</small>`);
  } finally {
    button.disabled = false;
  }
}

function clearChallengePoll() {
  if (state.challengePoll) clearTimeout(state.challengePoll);
  state.challengePoll = null;
}

function scheduleChallengePoll(code) {
  clearChallengePoll();
  state.challengePoll = setTimeout(() => lookupChallenge(code, { poll: true }), 3000);
}

async function refreshPet() {
  try {
    const data = await request("/api/pets/me");
    if (data.pet) {
      state.pet = data.pet;
      renderPet();
    }
  } catch {}
}

function renderChallengeResult(battle, isOwn) {
  const yourSide = isOwn ? "challenger" : "opponent";
  const youWon = battle.winner === yourSide;
  const title = youWon ? "Você venceu!" : battle.winner === "draw" ? "Empate." : "Você perdeu.";
  const xp = isOwn ? battle.xpChallenger : battle.xpOpponent;
  renderChallengePanel(`<div class="onlineResult">
    <strong class="${youWon ? "win" : "loss"}">${title}</strong>
    <span class="muted">${escapeHtml(battle.opponentName)} vs ${escapeHtml(battle.challengerName)} · +${escapeHtml(xp)} XP</span>
    ${(battle.log || []).map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
  </div>`);
  loadOnlineBattles();
}

async function lookupChallenge(rawCode, { poll = false } = {}) {
  const code = String(rawCode || "").trim().toUpperCase();
  if (!code) {
    setMessage("Digite o código do convite.", "error");
    return;
  }
  const input = $("challengeCode");
  if (input) input.value = code;
  if (!poll) renderChallengePanel("<small class='muted'>Buscando convite...</small>");
  try {
    const data = await request(`/api/pets/challenge/${encodeURIComponent(code)}`);
    const challenge = data.challenge;
    if (challenge.status === "completed" && challenge.battle) {
      clearChallengePoll();
      renderChallengeResult(challenge.battle, challenge.isOwn);
      refreshPet();
      return;
    }
    if (challenge.isOwn) {
      renderChallengePanel(`<div class="challengeCard"><div class="challengeMeta">Este convite é seu. Compartilhe o código <strong>${escapeHtml(challenge.code)}</strong> com outra pessoa.<br />Aguardando alguém aceitar...</div></div>`);
      scheduleChallengePoll(code);
      return;
    }
    clearChallengePoll();
    renderChallengePanel(`<div class="challengeCard">
      <div class="challengeMeta">
        <strong>${escapeHtml(challenge.challenger.name)}</strong> nível ${escapeHtml(challenge.challenger.level)} · ${escapeHtml(challenge.challenger.elementLabel)} desafiou você.
      </div>
      <div class="challengeActions">
        <button class="button primary" id="acceptChallengeBtn" type="button">⚔️ Aceitar batalha</button>
      </div>
    </div>`);
    $("acceptChallengeBtn")?.addEventListener("click", () => acceptChallenge(challenge.code));
  } catch (error) {
    clearChallengePoll();
    renderChallengePanel(`<small class="petError">${error.message}</small>`);
  }
}

async function acceptChallenge(code) {
  if (state.busy) return;
  clearChallengePoll();
  setBusy(true);
  renderChallengePanel("<small class='muted'>Batalha em andamento...</small>");
  try {
    const data = await request(`/api/pets/challenge/${encodeURIComponent(code)}/accept`, {
      method: "POST",
      body: "{}"
    });
    state.pet = data.pet;
    renderPet();
    const result = data.result;
    const title = result.youWon ? "Você venceu!" : result.winner === "draw" ? "Empate." : "Você perdeu.";
    renderChallengePanel(`<div class="onlineResult">
      <strong class="${result.youWon ? "win" : "loss"}">${title}</strong>
      <span class="muted">${escapeHtml(result.opponent.name)} vs ${escapeHtml(result.challenger.name)} · +${escapeHtml(result.xpGained)} XP</span>
      ${result.log.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
    </div>`);
    setMessage(`${title} +${result.xpGained} XP.`, result.youWon ? "ok" : "error");
    loadOnlineBattles();
  } catch (error) {
    renderChallengePanel(`<small class="petError">${error.message}</small>`);
  } finally {
    setBusy(false);
  }
}

async function loadOnlineBattles() {
  const el = $("onlineBattles");
  if (!el) return;
  try {
    const data = await request("/api/pets/battles");
    const battles = data.battles || [];
    el.innerHTML = battles.length
      ? battles.map((battle) => {
          const won = (battle.yourSide === "challenger" && battle.winner === "challenger") ||
            (battle.yourSide === "opponent" && battle.winner === "opponent");
          return `<div>${won ? "🏆" : battle.winner === "draw" ? "🤝" : "💀"} ${escapeHtml(battle.challenger)} vs ${escapeHtml(battle.opponent)}</div>`;
        }).join("")
      : "Nenhuma ainda.";
  } catch {
    el.textContent = "Não consegui carregar o histórico.";
  }
}

function setupOnline() {
  $("createChallengeBtn")?.addEventListener("click", createChallenge);
  $("lookupChallengeBtn")?.addEventListener("click", () => lookupChallenge($("challengeCode")?.value));
  $("challengeCode")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") lookupChallenge(event.target.value);
  });
  const code = new URLSearchParams(window.location.search).get("challenge");
  if (code) lookupChallenge(code);
  loadOnlineBattles();
}

if (state.pet) {
  renderPet();
  setupActions();
  setupOnline();
  window.startPetWorld?.(state, ELEMENT_COLORS);
} else {
  setupCreate();
}
