// server/public/pets.js
// 🐾 Front do RoboPet: ações, status, canvas 2D e batalha contra NPC.
const state = {
  pet: window.__PET__ || null,
  busy: false,
  keys: new Set(),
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

function drawWorld() {
  const canvas = $("petWorld");
  if (!canvas || !state.pet) return;
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  const time = (performance.now() - state.startedAt) / 1000;
  const pet = state.pet.location || { x: 140, y: 190 };

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#101b38");
  sky.addColorStop(0.55, "#1a2d55");
  sky.addColorStop(1, "#17233d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Lua e estrelas.
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.arc(width - 76, 62, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(248,250,252,.7)";
  for (let i = 0; i < 24; i += 1) {
    const x = (i * 97) % width;
    const y = 18 + ((i * 53) % 130);
    ctx.fillRect(x, y, 2, 2);
  }

  // Chão e caminho.
  ctx.fillStyle = "#173d33";
  ctx.fillRect(0, height - 120, width, 120);
  ctx.fillStyle = "#2c5b49";
  ctx.fillRect(0, height - 120, width, 8);
  ctx.fillStyle = "#2b344d";
  ctx.fillRect(0, height - 68, width, 34);

  // Casa.
  ctx.fillStyle = "#1f2b4a";
  ctx.fillRect(54, 178, 108, 92);
  ctx.fillStyle = "#b45309";
  ctx.beginPath();
  ctx.moveTo(42, 180);
  ctx.lineTo(108, 132);
  ctx.lineTo(174, 180);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(90, 214, 24, 30);

  // Árvores.
  for (const [x, y, size] of [[230, 210, 26], [284, 228, 20], [520, 206, 30], [570, 232, 22]]) {
    ctx.fillStyle = "#5b3a29";
    ctx.fillRect(x - 3, y, 6, 26);
    ctx.fillStyle = "#15803d";
    ctx.beginPath();
    ctx.arc(x, y - 8, size, 0, Math.PI * 2);
    ctx.fill();
  }

  // NPC.
  const npcX = 500;
  const npcY = 210 + Math.sin(time * 1.8) * 4;
  ctx.fillStyle = "#a78bfa";
  ctx.beginPath();
  ctx.arc(npcX, npcY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0b1020";
  ctx.fillRect(npcX - 8, npcY - 4, 4, 4);
  ctx.fillRect(npcX + 4, npcY - 4, 4, 4);
  ctx.fillStyle = "#c4b5fd";
  ctx.font = "12px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("NPC", npcX, npcY + 38);

  // Pet.
  const petX = Number(pet.x) || 140;
  const petY = (Number(pet.y) || 190) + Math.sin(time * 3) * 3;
  const color = ELEMENT_COLORS[state.pet.element] || "#7dd3fc";
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(petX, petY, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.beginPath();
  ctx.arc(petX - 7, petY - 4, 5, 0, Math.PI * 2);
  ctx.arc(petX + 7, petY - 4, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0b1020";
  ctx.beginPath();
  ctx.arc(petX - 6, petY - 4, 2.2, 0, Math.PI * 2);
  ctx.arc(petX + 8, petY - 4, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e8eefc";
  ctx.font = "bold 12px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(state.pet.name, petX, petY + 40);

  requestAnimationFrame(drawWorld);
}

function setupMovement() {
  const canvas = $("petWorld");
  if (!canvas || !state.pet) return;
  let moving = false;
  const move = () => {
    if (state.busy || !state.pet || state.keys.size === 0) {
      moving = false;
      return;
    }
    const location = state.pet.location || { x: 140, y: 190 };
    let { x, y } = location;
    if (state.keys.has("arrowleft") || state.keys.has("a")) x -= 5;
    if (state.keys.has("arrowright") || state.keys.has("d")) x += 5;
    if (state.keys.has("arrowup") || state.keys.has("w")) y -= 5;
    if (state.keys.has("arrowdown") || state.keys.has("s")) y += 5;
    state.pet.location = {
      ...location,
      x: Math.max(28, Math.min(canvas.width - 28, x)),
      y: Math.max(142, Math.min(canvas.height - 28, y))
    };
    requestAnimationFrame(move);
  };
  document.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"].includes(key)) {
      state.keys.add(key);
      event.preventDefault();
      if (!moving) {
        moving = true;
        requestAnimationFrame(move);
      }
    }
  });
  document.addEventListener("keyup", (event) => state.keys.delete(event.key.toLowerCase()));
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
  setupMovement();
  setupOnline();
  requestAnimationFrame(drawWorld);
} else {
  setupCreate();
}
