// server/public/pets-world.js
// 🗺️ Mundo top-down do RoboPet. Separado de pets.js para manter a UI simples.
(function () {
  const VIEW_W = 760;
  const VIEW_H = 440;

  const makeMap = (def) => {
    const solids = [];
    (def.buildings || []).forEach((b) => solids.push({ x: b.x, y: b.y, w: b.w, h: b.h }));
    (def.water || []).forEach((w) => solids.push(w));
    (def.trees || []).forEach(([x, y]) => solids.push({ x: x - 7, y: y + 7, w: 14, h: 18 }));
    (def.rocks || []).forEach(([x, y, w = 24, h = 18]) => solids.push({ x: x - w / 2, y: y - h / 2, w, h }));
    if (def.fountain) solids.push(def.fountain);
    return { ...def, solids };
  };

  const MAPS = {
    vila: makeMap({
      label: "Vila Central", width: 1600, height: 1200,
      ground: "#2f6b4f", groundAlt: "#327052", path: "#b8a77c",
      paths: [{ x: 0, y: 550, w: 1600, h: 100 }, { x: 750, y: 0, w: 100, h: 1200 }, { x: 700, y: 540, w: 200, h: 120 }],
      buildings: [
        { x: 180, y: 230, w: 240, h: 160, roof: "#b45309", body: "#e2c290", label: "Casa" },
        { x: 1040, y: 220, w: 260, h: 170, roof: "#7c3aed", body: "#ddd6fe", label: "Loja" },
        { x: 1180, y: 780, w: 250, h: 170, roof: "#0e7490", body: "#bae6fd", label: "Laboratório" },
        { x: 230, y: 820, w: 280, h: 180, roof: "#b91c1c", body: "#fecaca", label: "Estalagem" },
        { x: 1000, y: 830, w: 280, h: 190, roof: "#475569", body: "#cbd5e1", label: "Arena" }
      ],
      fountain: { x: 700, y: 560, w: 200, h: 80 },
      trees: [[90, 420], [120, 1000], [520, 180], [640, 210], [930, 140], [1400, 380], [1500, 760], [1380, 1040], [700, 1040], [520, 1080], [180, 620], [420, 700]],
      rocks: [[80, 760], [620, 1120], [1480, 300]],
      flowers: [[600, 620], [940, 540], [360, 520], [1120, 620], [860, 720]],
      npcs: [
        { x: 600, y: 520, name: "Mira", color: "#f472b6", lines: ["A praça fica mais bonita quando você passa.", "Dizem que o lago guarda peixes de cristal."] },
        { x: 980, y: 650, name: "Téo", color: "#fbbf24", lines: ["A arena fica a leste. Já treinou hoje?", "Cuidado com o robô de gelo. Ele congela a paciência."] },
        { x: 620, y: 1000, name: "Dora", color: "#34d399", lines: ["A floresta é boa para achar peças raras.", "Seu pet parece curioso hoje."] },
        { x: 1330, y: 570, name: "Guarda", color: "#60a5fa", lines: ["A saída leste leva à arena.", "Mantenha seu pet alimentado antes de batalhar."] }
      ],
      doors: [
        { x: 278, y: 378, w: 44, h: 36, to: "casa", spawn: { x: 400, y: 470 }, label: "Casa" },
        { x: 1148, y: 378, w: 44, h: 36, to: "loja", spawn: { x: 450, y: 470 }, label: "Loja" }
      ],
      exits: [
        { x: 0, y: 530, w: 50, h: 140, to: "floresta", spawn: { x: 1320, y: 500 }, label: "Floresta" },
        { x: 1550, y: 530, w: 50, h: 140, to: "arena", spawn: { x: 120, y: 450 }, label: "Arena" },
        { x: 730, y: 1150, w: 140, h: 50, to: "lago", spawn: { x: 700, y: 120 }, label: "Lago" },
        { x: 1220, y: 0, w: 140, h: 50, to: "laboratorio", spawn: { x: 600, y: 780 }, label: "Laboratório" }
      ]
    }),
    floresta: makeMap({
      label: "Floresta", width: 1400, height: 1000,
      ground: "#173f32", groundAlt: "#1a4537", path: "#8b7654",
      paths: [{ x: 0, y: 450, w: 1400, h: 90 }, { x: 580, y: 450, w: 90, h: 550 }],
      water: [{ x: 900, y: 620, w: 280, h: 180 }],
      buildings: [{ x: 220, y: 690, w: 210, h: 150, roof: "#365314", body: "#d9f99d", label: "Cabana" }],
      trees: [[90, 150], [200, 220], [360, 120], [500, 240], [760, 160], [980, 140], [1180, 220], [1320, 360], [1100, 460], [300, 360], [150, 560], [260, 880], [520, 760], [760, 880], [1040, 900], [1250, 780], [1360, 620]],
      rocks: [[680, 300], [880, 420], [430, 620]],
      flowers: [[600, 560], [800, 500], [300, 780], [1150, 700]],
      npcs: [{ x: 380, y: 520, name: "Eco", color: "#a3e635", lines: ["A floresta muda quando você anda devagar.", "Ouvi um barulho perto da cabana."] }],
      exits: [{ x: 1350, y: 430, w: 50, h: 130, to: "vila", spawn: { x: 90, y: 600 }, label: "Vila" }]
    }),
    lago: makeMap({
      label: "Lago", width: 1400, height: 1000,
      ground: "#1f5f56", groundAlt: "#22665c", path: "#c2b280",
      paths: [{ x: 0, y: 850, w: 1400, h: 80 }, { x: 650, y: 470, w: 100, h: 430 }],
      water: [{ x: 260, y: 220, w: 390, h: 560 }, { x: 750, y: 220, w: 390, h: 560 }],
      trees: [[110, 160], [150, 380], [120, 700], [300, 900], [1100, 160], [1280, 300], [1300, 720], [980, 900]],
      rocks: [[220, 520], [1220, 480], [800, 120]],
      flowers: [[560, 840], [900, 840], [400, 180]],
      npcs: [{ x: 700, y: 500, name: "Nina", color: "#38bdf8", lines: ["O lago reflete o humor do seu pet.", "Já tentou explorar a margem norte?"] }],
      exits: [{ x: 680, y: 0, w: 120, h: 50, to: "vila", spawn: { x: 800, y: 1080 }, label: "Vila" }]
    }),
    arena: makeMap({
      label: "Arena", width: 1200, height: 900,
      ground: "#4b5563", groundAlt: "#4e5967", path: "#9ca3af", terrain: "stone",
      paths: [{ x: 0, y: 400, w: 1200, h: 100 }, { x: 550, y: 0, w: 100, h: 900 }],
      rocks: [[200, 220, 60, 40], [980, 220, 60, 40], [200, 720, 60, 40], [980, 720, 60, 40]],
      npcs: [{ x: 600, y: 300, name: "Mestre", color: "#f59e0b", action: "battle", lines: ["A arena é onde os laços viram histórias.", "Treine antes de desafiar outra conta."] }],
      exits: [{ x: 0, y: 390, w: 50, h: 120, to: "vila", spawn: { x: 1480, y: 600 }, label: "Vila" }]
    }),
    laboratorio: makeMap({
      label: "Laboratório", width: 1200, height: 900,
      ground: "#1e293b", groundAlt: "#212d41", path: "#64748b", terrain: "stone",
      paths: [{ x: 0, y: 430, w: 1200, h: 90 }, { x: 560, y: 430, w: 80, h: 470 }],
      buildings: [
        { x: 180, y: 180, w: 220, h: 150, roof: "#0ea5e9", body: "#bae6fd", label: "Reator" },
        { x: 800, y: 180, w: 220, h: 150, roof: "#8b5cf6", body: "#ddd6fe", label: "Oficina" }
      ],
      rocks: [[420, 700, 40, 30], [760, 700, 40, 30]],
      npcs: [{ x: 600, y: 320, name: "Dra. Vex", color: "#c084fc", lines: ["Seu pet aprende com cada batalha.", "A ciência também precisa de carinho."] }],
      exits: [{ x: 560, y: 850, w: 80, h: 50, to: "vila", spawn: { x: 1290, y: 100 }, label: "Vila" }]
    }),
    casa: makeMap({
      label: "Casa", width: 800, height: 600,
      ground: "#7c5738", groundAlt: "#865f3d", path: "#c9a66b", terrain: "wood",
      walls: [
        { x: 0, y: 0, w: 800, h: 70, color: "#3f2a1a" },
        { x: 0, y: 0, w: 60, h: 600, color: "#3f2a1a" },
        { x: 740, y: 0, w: 60, h: 600, color: "#3f2a1a" },
        { x: 0, y: 540, w: 340, h: 60, color: "#3f2a1a" },
        { x: 460, y: 540, w: 340, h: 60, color: "#3f2a1a" }
      ],
      furniture: [
        { x: 110, y: 120, w: 180, h: 100, color: "#7c3aed", label: "Cama" },
        { x: 520, y: 130, w: 170, h: 80, color: "#b45309", label: "Mesa" },
        { x: 600, y: 300, w: 80, h: 80, color: "#0e7490", label: "Baú" },
        { x: 100, y: 330, w: 80, h: 120, color: "#475569", label: "Estante" }
      ],
      exits: [{ x: 340, y: 540, w: 120, h: 60, to: "vila", spawn: { x: 300, y: 430 }, label: "Sair" }]
    }),
    loja: makeMap({
      label: "Loja", width: 900, height: 650,
      ground: "#6b4f35", groundAlt: "#75573a", path: "#c9a66b", terrain: "wood",
      walls: [
        { x: 0, y: 0, w: 900, h: 70, color: "#2f3b4f" },
        { x: 0, y: 0, w: 60, h: 650, color: "#2f3b4f" },
        { x: 840, y: 0, w: 60, h: 650, color: "#2f3b4f" },
        { x: 0, y: 590, w: 410, h: 60, color: "#2f3b4f" },
        { x: 490, y: 590, w: 410, h: 60, color: "#2f3b4f" }
      ],
      furniture: [
        { x: 180, y: 180, w: 300, h: 70, color: "#0e7490", label: "Balcão" },
        { x: 620, y: 140, w: 90, h: 220, color: "#7c3aed", label: "Prateleira" },
        { x: 120, y: 380, w: 120, h: 60, color: "#b45309", label: "Caixa" }
      ],
      npcs: [{ x: 330, y: 320, name: "Lojista", color: "#fbbf24", lines: ["A loja ainda está arrumando as prateleiras.", "Volte depois que a cidade crescer mais."] }],
      exits: [{ x: 410, y: 590, w: 80, h: 60, to: "vila", spawn: { x: 1170, y: 430 }, label: "Sair" }]
    })
  };

  const WEATHERS = [
    { id: "clear", label: "☀️ Limpo" },
    { id: "rain", label: "🌧️ Chuva" },
    { id: "storm", label: "⛈️ Tempestade" },
    { id: "fog", label: "🌫️ Neblina" },
    { id: "snow", label: "❄️ Neve" }
  ];

  let state = null;
  let colors = {};
  const world = {
    map: "vila",
    player: { x: 140, y: 190, facing: "down", moving: false, step: 0 },
    camera: { x: 0, y: 0 },
    lastTime: 0,
    nearNpc: null,
    nearDoor: null,
    others: [],
    clock: 8 * 60,
    weather: WEATHERS[0],
    weatherUntil: 0,
    lightningAt: 0,
    dialogueTimer: null,
    saveTimer: null,
    presenceTimer: null,
    transitioning: false,
    controlMode: "buttons",
    minimal: false
  };

  const worldMap = () => MAPS[world.map] || MAPS.vila;
  const playerBox = (x, y) => ({ x: x - 11, y: y - 7, w: 22, h: 25 });

  function clockLabel() {
    const total = Math.floor(world.clock) % 1440;
    const hours = String(Math.floor(total / 60)).padStart(2, "0");
    const minutes = String(total % 60).padStart(2, "0");
    return `${hours}:${minutes}`;
  }

  function updateEnvironmentHud() {
    const label = clockLabel();
    const clock = document.getElementById("worldClock");
    if (clock && clock.textContent !== label) clock.textContent = label;
    const weather = document.getElementById("worldWeather");
    if (weather && weather.textContent !== world.weather.label) weather.textContent = world.weather.label;
  }

  function updateHud() {
    const title = document.getElementById("worldTitle");
    if (title) title.textContent = worldMap().label;
    const hint = document.getElementById("worldHint");
    if (hint) hint.textContent = "Setas/WASD · E para interagir · portais e portas levam a outras áreas";
    updateEnvironmentHud();
  }

  function chooseWeather(now) {
    const roll = Math.random();
    let next = WEATHERS[0];
    if (roll < 0.18) next = WEATHERS[2];
    else if (roll < 0.42) next = WEATHERS[1];
    else if (roll < 0.62) next = WEATHERS[3];
    else if (roll < 0.78) next = WEATHERS[4];
    world.weather = next;
    world.weatherUntil = now + 30_000 + Math.random() * 30_000;
    updateEnvironmentHud();
  }

  function updateEnvironment(dt) {
    world.clock = (world.clock + dt * 4) % 1440;
    const now = performance.now();
    if (!world.weatherUntil) world.weatherUntil = now + 20_000;
    if (now > world.weatherUntil) chooseWeather(now);
    if (world.weather.id === "storm" && Math.random() < dt * 0.35) {
      world.lightningAt = now;
    }
    updateEnvironmentHud();
  }

  function syncPresence() {
    if (!state?.pet) return;
    fetch("/api/pets/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        map: world.map,
        x: Math.round(world.player.x),
        y: Math.round(world.player.y)
      })
    })
      .then((response) => response.json())
      .then((data) => {
        if (data.success) {
          world.others = Array.isArray(data.others) ? data.others : [];
          const players = document.getElementById("worldPlayers");
          if (players) players.textContent = `👥 ${world.others.length}`;
        }
      })
      .catch(() => {
        world.others = [];
        const players = document.getElementById("worldPlayers");
        if (players) players.textContent = "👥 0";
      });
  }

  function startPresence() {
    syncPresence();
    if (world.presenceTimer) clearInterval(world.presenceTimer);
    world.presenceTimer = setInterval(syncPresence, 3000);
  }

  function applyMinimal(value) {
    world.minimal = Boolean(value);
    document.body.classList.toggle("petMinimal", world.minimal);
    const button = document.getElementById("minimalBtn");
    if (button) button.textContent = world.minimal ? "🎨 Normal" : "🎨 Minimalista";
    try { localStorage.setItem("lunaPetMinimal", world.minimal ? "1" : "0"); } catch {}
  }

  function setupMinimal() {
    let saved = "";
    try { saved = localStorage.getItem("lunaPetMinimal") || ""; } catch {}
    applyMinimal(saved === "1");
    document.getElementById("minimalBtn")?.addEventListener("click", (event) => {
      event.preventDefault();
      applyMinimal(!world.minimal);
    });
  }

  function dialogue(text) {
    const el = document.getElementById("worldDialogue");
    if (!el) return;
    el.textContent = text;
    el.classList.add("show");
    if (world.dialogueTimer) clearTimeout(world.dialogueTimer);
    world.dialogueTimer = setTimeout(() => el.classList.remove("show"), 4200);
  }

  function collidesAt(x, y) {
    const map = worldMap();
    if (x < 18 || y < 18 || x > map.width - 18 || y > map.height - 18) return true;
    const box = playerBox(x, y);
    return map.solids.some((solid) =>
      box.x < solid.x + solid.w && box.x + box.w > solid.x &&
      box.y < solid.y + solid.h && box.y + box.h > solid.y
    );
  }

  function saveLocation() {
    if (!state?.pet) return;
    const location = { map: world.map, x: Math.round(world.player.x), y: Math.round(world.player.y) };
    state.pet.location = location;
    fetch("/api/pets/location", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(location)
    }).catch(() => {});
  }

  function scheduleSave() {
    if (world.saveTimer) clearTimeout(world.saveTimer);
    world.saveTimer = setTimeout(saveLocation, 2500);
  }

  function setMap(name, spawn) {
    if (!MAPS[name] || world.transitioning) return;
    world.transitioning = true;
    world.map = name;
    const map = worldMap();
    world.player.x = Math.max(30, Math.min(map.width - 30, Number(spawn?.x) || map.width / 2));
    world.player.y = Math.max(30, Math.min(map.height - 30, Number(spawn?.y) || map.height / 2));
    world.player.moving = false;
    world.others = [];
    updateHud();
    dialogue(name === "arena"
      ? "Arena! Chegue perto do Mestre e aperte E para batalhar."
      : `Você chegou em ${map.label}.`);
    saveLocation();
    syncPresence();
    setTimeout(() => { world.transitioning = false; }, 350);
  }

  function init() {
    const location = state?.pet?.location || {};
    world.map = MAPS[location.map] ? location.map : "vila";
    const map = worldMap();
    world.player.x = Math.max(30, Math.min(map.width - 30, Number(location.x) || 760));
    world.player.y = Math.max(30, Math.min(map.height - 30, Number(location.y) || 500));
    if (world.map === "vila" && Number(location.x) === 140 && Number(location.y) === 190) {
      world.player.x = 760;
      world.player.y = 500;
    }
    if (collidesAt(world.player.x, world.player.y)) {
      world.player.x = 760;
      world.player.y = 500;
    }
    updateHud();
    updateEnvironmentHud();
  }

  function updateMovement(dt) {
    if (!state || state.busy || world.transitioning) {
      world.player.moving = false;
      return;
    }
    let dx = 0;
    let dy = 0;
    const stick = state.stick;
    if (stick?.active && Math.hypot(stick.x, stick.y) > 0.12) {
      dx = stick.x;
      dy = stick.y;
    } else {
      if (state.keys.has("arrowleft") || state.keys.has("a")) dx -= 1;
      if (state.keys.has("arrowright") || state.keys.has("d")) dx += 1;
      if (state.keys.has("arrowup") || state.keys.has("w")) dy -= 1;
      if (state.keys.has("arrowdown") || state.keys.has("s")) dy += 1;
    }
    if (!dx && !dy) {
      world.player.moving = false;
      return;
    }
    const length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    if (Math.abs(dx) > Math.abs(dy)) world.player.facing = dx > 0 ? "right" : "left";
    else world.player.facing = dy > 0 ? "down" : "up";
    const speed = 175;
    const nextX = world.player.x + dx * speed * dt;
    const nextY = world.player.y + dy * speed * dt;
    if (!collidesAt(nextX, world.player.y)) world.player.x = nextX;
    if (!collidesAt(world.player.x, nextY)) world.player.y = nextY;
    world.player.moving = true;
    world.player.step += dt * 10;

    const exit = worldMap().exits.find((item) =>
      world.player.x > item.x && world.player.x < item.x + item.w &&
      world.player.y > item.y && world.player.y < item.y + item.h
    );
    if (exit) setMap(exit.to, exit.spawn);
    else scheduleSave();
  }

  function updateNearby() {
    let npcNear = null;
    let npcBest = 64;
    for (const npc of worldMap().npcs || []) {
      const distance = Math.hypot(npc.x - world.player.x, npc.y - world.player.y);
      if (distance < npcBest) {
        npcBest = distance;
        npcNear = npc;
      }
    }
    world.nearNpc = npcNear;

    let doorNear = null;
    let doorBest = 62;
    for (const door of worldMap().doors || []) {
      const cx = door.x + door.w / 2;
      const cy = door.y + door.h / 2;
      const distance = Math.hypot(cx - world.player.x, cy - world.player.y);
      if (distance < doorBest) {
        doorBest = distance;
        doorNear = door;
      }
    }
    world.nearDoor = doorNear;
  }

  function interact() {
    if (world.nearDoor) {
      const door = world.nearDoor;
      setMap(door.to, door.spawn);
      return;
    }
    if (!world.nearNpc) return;
    const npc = world.nearNpc;
    if (npc.action === "battle") {
      const battle = document.getElementById("battleBtn");
      if (battle && !battle.disabled) {
        dialogue(`${npc.name}: Prepare-se. A arena vai começar!`);
        battle.click();
      } else {
        dialogue(`${npc.name}: A arena está ocupada agora. Tente em instantes.`);
      }
      return;
    }
    dialogue(`${npc.name}: ${npc.lines[Math.floor(Math.random() * npc.lines.length)]}`);
  }

  // ─────────────────────────────────────────────────────────────
  //  Arte procedural — visual top-down suave inspirado em Zelda
  //  (100% original: nenhuma imagem ou asset externo é usado)
  // ─────────────────────────────────────────────────────────────

  function rand(seed) {
    const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function toRgb(color) {
    if (typeof color !== "string") return [255, 255, 255];
    if (color[0] === "#") {
      let hex = color.slice(1);
      if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
      const num = parseInt(hex, 16);
      if (!Number.isNaN(num)) return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }
    const match = color.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (match) return [Number(match[1]), Number(match[2]), Number(match[3])];
    return [255, 255, 255];
  }

  function rgba(color, alpha) {
    const [r, g, b] = toRgb(color);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function shade(color, amount) {
    const [r, g, b] = toRgb(color);
    const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)));
    return `rgb(${clamp(r + amount)}, ${clamp(g + amount)}, ${clamp(b + amount)})`;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function pointInRects(x, y, rects) {
    return (rects || []).some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
  }

  function drawNameplate(ctx, text, x, y, color = "#eef6ff") {
    ctx.save();
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const width = ctx.measureText(text).width + 14;
    roundedRect(ctx, x - width / 2, y - 8, width, 16, 8);
    ctx.fillStyle = "rgba(9, 15, 30, .62)";
    ctx.fill();
    ctx.strokeStyle = "rgba(190, 225, 255, .22)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  function strokePath(ctx, path, extra = 0) {
    const thickness = Math.min(path.w, path.h);
    const half = thickness / 2;
    const horizontal = path.w >= path.h;
    ctx.lineWidth = thickness + extra;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (horizontal) {
      ctx.moveTo(path.x + half, path.y + path.h / 2);
      ctx.lineTo(path.x + path.w - half, path.y + path.h / 2);
    } else {
      ctx.moveTo(path.x + path.w / 2, path.y + half);
      ctx.lineTo(path.x + path.w / 2, path.y + path.h - half);
    }
    ctx.stroke();
  }

  function paintPath(ctx, map) {
    if (!map.paths?.length) return;

    // Borda orgânica de terra batida
    ctx.strokeStyle = "rgba(120, 104, 66, .55)";
    for (const path of map.paths) strokePath(ctx, path, 12);
    ctx.strokeStyle = map.path;
    for (const path of map.paths) strokePath(ctx, path, 0);
    ctx.strokeStyle = "rgba(255, 246, 214, .12)";
    for (const path of map.paths) strokePath(ctx, path, -Math.min(18, Math.min(path.w, path.h) * 0.4));

    // Textura: pedrinhas e manchas seguindo o eixo do caminho
    for (const path of map.paths) {
      const thickness = Math.min(path.w, path.h);
      const half = thickness / 2;
      const horizontal = path.w >= path.h;
      const span = (horizontal ? path.w : path.h) - thickness;
      if (span <= 0) continue;
      const count = Math.max(6, Math.floor((path.w * path.h) / 2200));
      for (let i = 0; i < count; i += 1) {
        const along = rand(path.x + path.y + i * 7 + 1);
        const across = (rand(path.x + path.y + i * 11 + 3) - 0.5) * Math.max(2, thickness - 14);
        const x = horizontal
          ? path.x + half + along * span
          : path.x + path.w / 2 + across;
        const y = horizontal
          ? path.y + path.h / 2 + across
          : path.y + half + along * span;
        const dark = i % 3 === 0;
        ctx.fillStyle = dark ? "rgba(78, 60, 30, .22)" : "rgba(255, 246, 214, .20)";
        ctx.beginPath();
        ctx.ellipse(x, y, 1.5 + rand(i * 13 + 5) * 2.4, 1 + rand(i * 13 + 9) * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function paintWater(ctx, water) {
    roundedRect(ctx, water.x - 12, water.y - 12, water.w + 24, water.h + 24, 26);
    ctx.fillStyle = "#cdb98a";
    ctx.fill();
    roundedRect(ctx, water.x - 6, water.y - 6, water.w + 12, water.h + 12, 20);
    ctx.fillStyle = "#9fc9b8";
    ctx.fill();

    const grad = ctx.createLinearGradient(water.x, water.y, water.x, water.y + water.h);
    grad.addColorStop(0, "#4fb4dd");
    grad.addColorStop(0.5, "#2e8cc4");
    grad.addColorStop(1, "#1d6094");
    roundedRect(ctx, water.x, water.y, water.w, water.h, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    roundedRect(ctx, water.x, water.y, water.w, water.h, 16);
    ctx.clip();
    ctx.strokeStyle = "rgba(210, 245, 255, .16)";
    ctx.lineWidth = 2;
    const ripples = Math.max(3, Math.floor((water.w * water.h) / 12000));
    for (let i = 0; i < ripples; i += 1) {
      const x = water.x + 24 + rand(i * 13 + 2) * (water.w - 48);
      const y = water.y + 18 + rand(i * 13 + 6) * (water.h - 36);
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + rand(i * 13 + 4) * 18, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    roundedRect(ctx, water.x, water.y, water.w, water.h, 16);
    ctx.strokeStyle = "rgba(224, 248, 255, .38)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function paintWall(ctx, wall) {
    ctx.fillStyle = wall.color || "#3f2a1a";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.fillStyle = "rgba(255, 255, 255, .07)";
    ctx.fillRect(wall.x + 3, wall.y + 3, Math.max(0, wall.w - 6), 5);
    ctx.strokeStyle = "rgba(0, 0, 0, .22)";
    ctx.lineWidth = 1;
    if (wall.w > wall.h) {
      for (let x = wall.x + 22; x < wall.x + wall.w; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, wall.y + 6);
        ctx.lineTo(x, wall.y + wall.h - 4);
        ctx.stroke();
      }
    } else {
      for (let y = wall.y + 22; y < wall.y + wall.h; y += 26) {
        ctx.beginPath();
        ctx.moveTo(wall.x + 6, y);
        ctx.lineTo(wall.x + wall.w - 4, y);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = "rgba(0, 0, 0, .3)";
    ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
  }

  function paintGround(ctx, map) {
    const width = map.width;
    const height = map.height;
    ctx.fillStyle = map.ground;
    ctx.fillRect(0, 0, width, height);

    const patches = Math.ceil((width * height) / 55000);
    for (let i = 0; i < patches; i += 1) {
      const x = rand(i * 3 + 1) * width;
      const y = rand(i * 3 + 2) * height;
      const radius = 70 + rand(i * 3 + 3) * 130;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, rgba(map.groundAlt, 0.5));
      grad.addColorStop(1, rgba(map.groundAlt, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const occupied = [
      ...(map.paths || []),
      ...(map.water || []),
      ...(map.buildings || []),
      ...(map.walls || [])
    ];

    const terrain = map.terrain || "grass";

    if (terrain === "grass") {
      const tufts = Math.floor((width * height) / 1700);
      for (let i = 0; i < tufts; i += 1) {
        const x = rand(i * 5 + 7) * width;
        const y = rand(i * 5 + 11) * height;
        if (pointInRects(x, y, occupied)) continue;
        const scale = 0.7 + rand(i * 5 + 13) * 1.1;
        ctx.strokeStyle = "rgba(8, 40, 26, .26)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2 * scale, y - 6 * scale);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 2.4 * scale, y - 5 * scale);
        ctx.stroke();
        ctx.strokeStyle = "rgba(175, 230, 150, .28)";
        ctx.beginPath();
        ctx.moveTo(x, y - 1);
        ctx.lineTo(x - 1.2 * scale, y - 7 * scale);
        ctx.moveTo(x, y - 1);
        ctx.lineTo(x + 1.6 * scale, y - 6 * scale);
        ctx.stroke();
      }
    } else if (terrain === "stone") {
      const cracks = Math.floor((width * height) / 24000);
      for (let i = 0; i < cracks; i += 1) {
        const x = rand(i * 19 + 3) * width;
        const y = rand(i * 19 + 11) * height;
        if (pointInRects(x, y, occupied)) continue;
        ctx.strokeStyle = "rgba(18, 24, 34, .20)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 5 + rand(i * 19 + 5) * 7, y + 3);
        ctx.lineTo(x + 9 + rand(i * 19 + 7) * 8, y + 9);
        ctx.stroke();
        ctx.strokeStyle = "rgba(220, 230, 240, .10)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y - 1.5);
        ctx.lineTo(x + 4 + rand(i * 19 + 5) * 6, y + 1.5);
        ctx.stroke();
      }
      const pebbles = Math.floor((width * height) / 16000);
      for (let i = 0; i < pebbles; i += 1) {
        const x = rand(i * 23 + 5) * width;
        const y = rand(i * 23 + 13) * height;
        if (pointInRects(x, y, occupied)) continue;
        ctx.fillStyle = i % 2 ? "rgba(30, 38, 50, .18)" : "rgba(220, 230, 240, .12)";
        ctx.beginPath();
        ctx.ellipse(x, y, 1.6 + rand(i * 23 + 7) * 2.4, 1.1 + rand(i * 23 + 9) * 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (terrain === "wood") {
      const plank = 88;
      for (let y = plank; y < height; y += plank) {
        ctx.strokeStyle = "rgba(38, 22, 10, .22)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255, 220, 160, .08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y + 2);
        ctx.lineTo(width, y + 2);
        ctx.stroke();
        const offset = (Math.floor(y / plank) % 2) * (plank * 1.5);
        for (let x = offset; x < width; x += plank * 3) {
          ctx.strokeStyle = "rgba(38, 22, 10, .16)";
          ctx.beginPath();
          ctx.moveTo(x, y - plank);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
      }
      const knots = Math.floor((width * height) / 60000);
      for (let i = 0; i < knots; i += 1) {
        const x = rand(i * 29 + 5) * width;
        const y = rand(i * 29 + 15) * height;
        if (pointInRects(x, y, occupied)) continue;
        ctx.strokeStyle = "rgba(50, 30, 14, .22)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, 3.5, 2.2, 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (map.label === "Arena") {
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.29;
      ctx.fillStyle = "rgba(190, 160, 96, .10)";
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(214, 184, 120, .34)";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(236, 210, 150, .18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 16, 0, Math.PI * 2);
      ctx.stroke();
    }

    paintPath(ctx, map);

    for (const water of map.water || []) paintWater(ctx, water);

    for (const wall of map.walls || []) paintWall(ctx, wall);

    if (terrain === "grass") {
      for (const [fx, fy] of map.flowers || []) {
        for (let i = 0; i < 6; i += 1) {
          const x = fx + (rand(fx + i * 7 + fy) - 0.5) * 30;
          const y = fy + (rand(fx + i * 13 + fy) - 0.5) * 20;
          if (pointInRects(x, y, occupied)) continue;
          ctx.strokeStyle = "rgba(35, 90, 45, .55)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y + 4);
          ctx.lineTo(x, y);
          ctx.stroke();
          const petal = i % 2 === 0 ? "#f9a8d4" : "#fde68a";
          ctx.fillStyle = petal;
          for (let p = 0; p < 4; p += 1) {
            const angle = (p / 4) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(x + Math.cos(angle) * 2.2, y + Math.sin(angle) * 2.2, 1.7, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = "#fef9c3";
          ctx.beginPath();
          ctx.arc(x, y, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Pequenas flores silvestres espalhadas pelo mapa
      const wildflowers = Math.floor((width * height) / 24000);
      for (let i = 0; i < wildflowers; i += 1) {
        const x = rand(i * 17 + 3) * width;
        const y = rand(i * 17 + 9) * height;
        if (pointInRects(x, y, occupied)) continue;
        ctx.fillStyle = "rgba(35, 90, 45, .5)";
        ctx.fillRect(x, y, 1, 4);
        ctx.fillStyle = i % 3 === 0 ? "#fef9c3" : i % 3 === 1 ? "#fbcfe8" : "#e0f2fe";
        ctx.beginPath();
        ctx.arc(x + 0.5, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  let groundCache = null;
  let groundCacheMap = null;

  function getGroundCache(map) {
    if (groundCache && groundCacheMap === map) return groundCache;
    const canvas = document.createElement("canvas");
    canvas.width = map.width;
    canvas.height = map.height;
    paintGround(canvas.getContext("2d"), map);
    groundCache = canvas;
    groundCacheMap = map;
    return groundCache;
  }

  function drawWaterAnim(ctx, map, time) {
    for (const water of map.water || []) {
      ctx.save();
      roundedRect(ctx, water.x, water.y, water.w, water.h, 16);
      ctx.clip();
      ctx.strokeStyle = "rgba(200, 240, 255, .30)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const span = Math.max(1, water.h - 40);
        const y = water.y + 24 + ((i * 47 + time * 16) % span);
        const x = water.x + water.w / 2 + Math.sin(time * 1.1 + i) * water.w * 0.16;
        ctx.beginPath();
        ctx.ellipse(x, y, water.w * 0.2, 3.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(235, 252, 255, .55)";
      for (let i = 0; i < 8; i += 1) {
        const x = water.x + 16 + ((i * 61 + time * 22) % Math.max(1, water.w - 32));
        const y = water.y + 14 + ((i * 37 + Math.sin(time + i) * 8 + water.h) % Math.max(1, water.h - 28));
        const alpha = 0.25 + Math.abs(Math.sin(time * 2 + i)) * 0.45;
        ctx.globalAlpha = alpha;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  function drawExit(ctx, exit, time) {
    const pulse = 0.55 + Math.sin(time * 2.2 + exit.x * 0.01) * 0.18;
    ctx.save();
    ctx.shadowColor = "rgba(125, 211, 252, .8)";
    ctx.shadowBlur = 16;
    roundedRect(ctx, exit.x + 2, exit.y + 2, exit.w - 4, exit.h - 4, 12);
    ctx.fillStyle = `rgba(14, 165, 233, ${0.18 + pulse * 0.18})`;
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "rgba(186, 230, 253, .85)";
    ctx.lineWidth = 2;
    roundedRect(ctx, exit.x + 3, exit.y + 3, exit.w - 6, exit.h - 6, 10);
    ctx.stroke();

    const cx = exit.x + exit.w / 2;
    const cy = exit.y + exit.h / 2;
    ctx.save();
    ctx.strokeStyle = "rgba(224, 242, 254, .8)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, 8 + i * 5, time * 1.4 + i * 1.7, time * 1.4 + i * 1.7 + Math.PI * 1.3);
      ctx.stroke();
    }
    ctx.fillStyle = "#e0f2fe";
    ctx.font = "700 12px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("↔", cx, cy);
    ctx.restore();

    ctx.save();
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = exit.label;
    const width = ctx.measureText(label).width + 12;
    const labelY = exit.y < 24 ? exit.y + exit.h + 12 : exit.y - 10;
    roundedRect(ctx, cx - width / 2, labelY - 8, width, 16, 8);
    ctx.fillStyle = "rgba(9, 15, 30, .7)";
    ctx.fill();
    ctx.fillStyle = "#bae6fd";
    ctx.fillText(label, cx, labelY + 0.5);
    ctx.restore();
  }

  function drawDoor(ctx, door, time) {
    const cx = door.x + door.w / 2;
    const cy = door.y + door.h / 2;
    const glow = 0.45 + Math.sin(time * 2.6) * 0.2;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
    grad.addColorStop(0, `rgba(251, 191, 36, ${0.22 + glow * 0.2})`);
    grad.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = "rgba(251, 191, 36, .7)";
    ctx.shadowBlur = 10;
    roundedRect(ctx, door.x, door.y, door.w, door.h, 8);
    ctx.fillStyle = "rgba(251, 191, 36, .18)";
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = "rgba(251, 191, 36, .9)";
    ctx.lineWidth = 2;
    roundedRect(ctx, door.x, door.y, door.w, door.h, 8);
    ctx.stroke();

    ctx.save();
    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("E", cx, door.y - 8);
    ctx.restore();
  }

  function drawBuilding(ctx, b, time) {
    const cx = b.x + b.w / 2;
    ctx.fillStyle = "rgba(6, 14, 10, .26)";
    ctx.beginPath();
    ctx.ellipse(cx, b.y + b.h - 2, b.w * 0.52, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corpo com profundidade
    ctx.fillStyle = shade(b.body, -34);
    roundedRect(ctx, b.x, b.y + 10, b.w, b.h - 10, 8);
    ctx.fill();
    ctx.fillStyle = b.body;
    roundedRect(ctx, b.x + 6, b.y + 4, b.w - 12, b.h - 14, 6);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, .10)";
    roundedRect(ctx, b.x + 10, b.y + 8, b.w - 20, 10, 5);
    ctx.fill();
    ctx.fillStyle = shade(b.body, -46);
    roundedRect(ctx, b.x + 4, b.y + b.h - 14, b.w - 8, 10, 4);
    ctx.fill();

    // Telhado
    const eave = 16;
    ctx.beginPath();
    ctx.moveTo(b.x - eave, b.y + 22);
    ctx.lineTo(cx, b.y - 54);
    ctx.lineTo(b.x + b.w + eave, b.y + 22);
    ctx.closePath();
    ctx.fillStyle = b.roof;
    ctx.fill();
    ctx.strokeStyle = "rgba(0, 0, 0, .22)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(b.x - eave, b.y + 22);
    ctx.lineTo(cx, b.y - 54);
    ctx.lineTo(b.x + b.w + eave, b.y + 22);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "rgba(0, 0, 0, .14)";
    ctx.beginPath();
    ctx.moveTo(cx, b.y - 54);
    ctx.lineTo(b.x + b.w + eave, b.y + 22);
    ctx.lineTo(cx, b.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, .12)";
    ctx.lineWidth = 1.4;
    for (let i = 1; i <= 4; i += 1) {
      const y = b.y + 22 - i * 14;
      ctx.beginPath();
      ctx.moveTo(b.x - eave + i * 10, y);
      ctx.lineTo(b.x + b.w + eave - i * 10, y);
      ctx.stroke();
    }
    ctx.restore();

    // Faixa do beiral
    ctx.fillStyle = shade(b.roof, -30);
    roundedRect(ctx, b.x - eave + 2, b.y + 16, b.w + eave * 2 - 4, 12, 5);
    ctx.fill();

    // Chaminé + fumaça
    const chimneyX = b.x + b.w * 0.24;
    ctx.fillStyle = shade(b.body, -60);
    ctx.fillRect(chimneyX - 9, b.y - 34, 18, 30);
    ctx.fillStyle = shade(b.body, -80);
    ctx.fillRect(chimneyX - 11, b.y - 38, 22, 7);
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 0.45 + i * 0.33) % 1;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.16 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(chimneyX + Math.sin(time + i) * 4, b.y - 44 - t * 26, 5 + t * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Porta
    const doorW = Math.min(42, b.w * 0.2);
    const doorH = Math.min(52, b.h * 0.42);
    const doorX = cx - doorW / 2;
    const doorY = b.y + b.h - doorH - 4;
    ctx.fillStyle = shade(b.body, -62);
    roundedRect(ctx, doorX - 4, doorY - 4, doorW + 8, doorH + 6, 10);
    ctx.fill();
    ctx.fillStyle = "#5a3a22";
    roundedRect(ctx, doorX, doorY, doorW, doorH, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 214, 140, .5)";
    ctx.beginPath();
    ctx.arc(doorX + doorW - 8, doorY + doorH * 0.55, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Janelas iluminadas
    const windowY = b.y + 34;
    const windowSize = 26;
    for (const wx of [b.x + 24, b.x + b.w - 24 - windowSize]) {
      ctx.save();
      ctx.shadowColor = "rgba(255, 200, 100, .55)";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#ffd98a";
      roundedRect(ctx, wx, windowY, windowSize, windowSize * 0.8, 4);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = shade(b.body, -50);
      ctx.lineWidth = 3;
      roundedRect(ctx, wx, windowY, windowSize, windowSize * 0.8, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx + windowSize / 2, windowY);
      ctx.lineTo(wx + windowSize / 2, windowY + windowSize * 0.8);
      ctx.moveTo(wx, windowY + windowSize * 0.4);
      ctx.lineTo(wx + windowSize, windowY + windowSize * 0.4);
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Placa com o nome
    ctx.save();
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const labelWidth = ctx.measureText(b.label).width + 18;
    const plateY = b.y - 70;
    ctx.strokeStyle = "rgba(92, 59, 33, .7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, b.y - 56);
    ctx.lineTo(cx, plateY + 7);
    ctx.stroke();
    roundedRect(ctx, cx - labelWidth / 2, plateY - 8, labelWidth, 16, 8);
    ctx.fillStyle = "rgba(20, 16, 10, .72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 224, 160, .35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#ffe9b8";
    ctx.fillText(b.label, cx, plateY + 0.5);
    ctx.restore();
  }

  function drawFurniture(ctx, item) {
    const { x, y, w, h } = item;
    const cx = x + w / 2;
    ctx.fillStyle = "rgba(0, 0, 0, .26)";
    ctx.beginPath();
    ctx.ellipse(cx, y + h + 2, w * 0.46, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (item.label === "Cama") {
      roundedRect(ctx, x, y, w, h, 10);
      ctx.fillStyle = shade(item.color, -42);
      ctx.fill();
      roundedRect(ctx, x + 5, y + 5, w - 10, h - 10, 8);
      ctx.fillStyle = "#f2ede2";
      ctx.fill();
      roundedRect(ctx, x + 6, y + h * 0.38, w - 12, h * 0.58, 8);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, .22)";
      ctx.lineWidth = 2;
      for (let i = 1; i <= 3; i += 1) {
        const ly = y + h * 0.38 + i * 14;
        ctx.beginPath();
        ctx.moveTo(x + 14, ly);
        ctx.lineTo(x + w - 14, ly);
        ctx.stroke();
      }
      roundedRect(ctx, x + 13, y + 13, w * 0.32, h * 0.24, 7);
      ctx.fillStyle = "#fffdf7";
      ctx.fill();
      ctx.strokeStyle = "rgba(120, 100, 70, .3)";
      ctx.lineWidth = 1;
      ctx.stroke();
      roundedRect(ctx, x, y, w, 10, 5);
      ctx.fillStyle = shade(item.color, -58);
      ctx.fill();
    } else if (item.label === "Mesa") {
      ctx.fillStyle = "#4a2f18";
      for (const [lx, ly] of [[x + 8, y + h - 8], [x + w - 20, y + h - 8], [x + 8, y + 8], [x + w - 20, y + 8]]) {
        roundedRect(ctx, lx, ly, 12, 12, 3);
        ctx.fill();
      }
      const top = ctx.createLinearGradient(x, y, x, y + h);
      top.addColorStop(0, "#a06a35");
      top.addColorStop(1, "#7a4a22");
      roundedRect(ctx, x, y, w, h - 4, 8);
      ctx.fillStyle = top;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 220, 160, .16)";
      ctx.lineWidth = 1.4;
      for (let i = 1; i <= 3; i += 1) {
        const ly = y + (h / 4) * i;
        ctx.beginPath();
        ctx.moveTo(x + 10, ly);
        ctx.lineTo(x + w - 10, ly + 2);
        ctx.stroke();
      }
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.ellipse(cx, y + h / 2, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.ellipse(cx, y + h / 2, 7, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.label === "Baú") {
      roundedRect(ctx, x, y, w, h, 7);
      ctx.fillStyle = "#8a5a2b";
      ctx.fill();
      roundedRect(ctx, x + 3, y + 3, w - 6, h * 0.44, 5);
      ctx.fillStyle = "#a06a35";
      ctx.fill();
      ctx.fillStyle = "#6b4226";
      ctx.fillRect(x, y + h * 0.46, w, 5);
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(x + w * 0.42, y + h * 0.4, w * 0.16, h * 0.22);
      ctx.fillStyle = "#7a5c12";
      ctx.beginPath();
      ctx.arc(cx, y + h * 0.52, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(40, 24, 10, .35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    } else if (item.label === "Estante" || item.label === "Prateleira") {
      roundedRect(ctx, x, y, w, h, 6);
      ctx.fillStyle = "#5c3b21";
      ctx.fill();
      roundedRect(ctx, x + 4, y + 4, w - 8, h - 8, 4);
      ctx.fillStyle = "#3a2515";
      ctx.fill();
      const shelves = Math.max(2, Math.round(h / 55));
      const bookColors = ["#f87171", "#60a5fa", "#fbbf24", "#34d399", "#c084fc", "#fb923c"];
      for (let s = 0; s < shelves; s += 1) {
        const sy = y + 10 + (s * (h - 18)) / shelves;
        ctx.fillStyle = "#6b4226";
        ctx.fillRect(x + 7, sy + (h - 18) / shelves - 4, w - 14, 4);
        let bx = x + 10;
        let b = 0;
        while (bx < x + w - 12) {
          const bw = 5 + ((s * 7 + b * 3) % 5);
          const bh = 12 + ((s * 5 + b * 7) % 14);
          ctx.fillStyle = bookColors[(s + b) % bookColors.length];
          ctx.fillRect(bx, sy + (h - 18) / shelves - 6 - bh, bw, bh);
          bx += bw + 3;
          b += 1;
        }
      }
    } else if (item.label === "Balcão") {
      roundedRect(ctx, x, y, w, h, 7);
      ctx.fillStyle = "#5c3b21";
      ctx.fill();
      const top = ctx.createLinearGradient(x, y, x, y + h * 0.45);
      top.addColorStop(0, "#b98a52");
      top.addColorStop(1, "#8a5a2b");
      roundedRect(ctx, x, y, w, h * 0.45, 7);
      ctx.fillStyle = top;
      ctx.fill();
      ctx.fillStyle = "rgba(255, 240, 200, .18)";
      ctx.fillRect(x + 8, y + 6, w - 16, 3);
      ctx.fillStyle = "rgba(0, 0, 0, .18)";
      for (let i = 1; i < 4; i += 1) {
        ctx.fillRect(x + (w / 4) * i, y + h * 0.5, 2, h * 0.44);
      }
    } else if (item.label === "Caixa") {
      roundedRect(ctx, x, y, w, h, 5);
      ctx.fillStyle = "#a06a35";
      ctx.fill();
      ctx.strokeStyle = "rgba(60, 36, 14, .55)";
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 5);
      ctx.lineTo(x + w - 5, y + h - 5);
      ctx.moveTo(x + w - 5, y + 5);
      ctx.lineTo(x + 5, y + h - 5);
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, shade(item.color, 22));
      grad.addColorStop(1, shade(item.color, -26));
      roundedRect(ctx, x, y, w, h, 7);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, .22)";
      ctx.lineWidth = 2;
      roundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 6);
      ctx.stroke();
    }

    ctx.save();
    ctx.font = "700 9px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 240, 210, .8)";
    ctx.shadowColor = "rgba(0, 0, 0, .6)";
    ctx.shadowBlur = 3;
    ctx.fillText(item.label, cx, y + h + 12);
    ctx.restore();
  }

  function drawRock(ctx, x, y, w = 24, h = 18) {
    ctx.fillStyle = "rgba(0, 0, 0, .22)";
    ctx.beginPath();
    ctx.ellipse(x, y + h / 2 + 2, w * 0.55, h * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2);
    grad.addColorStop(0, "#9aa4b2");
    grad.addColorStop(0.55, "#6b7686");
    grad.addColorStop(1, "#495363");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, .22)";
    ctx.beginPath();
    ctx.ellipse(x - w * 0.14, y - h * 0.18, w * 0.2, h * 0.14, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTree(ctx, x, y, time) {
    const sway = Math.sin(time * 1.4 + x * 0.02) * 2.5;
    ctx.fillStyle = "rgba(0, 0, 0, .24)";
    ctx.beginPath();
    ctx.ellipse(x, y + 24, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const trunk = ctx.createLinearGradient(x - 5, y - 8, x + 6, y + 24);
    trunk.addColorStop(0, "#9b6633");
    trunk.addColorStop(1, "#5a3418");
    ctx.fillStyle = trunk;
    roundedRect(ctx, x - 5, y - 8, 10, 34, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, .12)";
    ctx.fillRect(x - 3, y - 5, 2, 26);

    // Copa em camadas
    const blobs = [
      { dx: -16, dy: -8, r: 18, c: "#1f6f38" },
      { dx: 16, dy: -10, r: 19, c: "#1f6f38" },
      { dx: 0, dy: -18, r: 26, c: "#2b8a45" },
      { dx: -9, dy: -26, r: 17, c: "#3aa653" },
      { dx: 10, dy: -27, r: 16, c: "#43b95e" },
      { dx: 0, dy: -32, r: 14, c: "#55c96c" }
    ];
    for (const blob of blobs) {
      const bx = x + blob.dx + sway * (blob.dy < -20 ? 1.2 : 0.8);
      const by = y + blob.dy;
      const grad = ctx.createRadialGradient(bx - blob.r * 0.35, by - blob.r * 0.4, 1, bx, by, blob.r);
      grad.addColorStop(0, shade(blob.c, 26));
      grad.addColorStop(1, shade(blob.c, -18));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, blob.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255, 255, 255, .18)";
    ctx.beginPath();
    ctx.arc(x - 6 + sway, y - 34, 5, 0, Math.PI * 2);
    ctx.arc(x + 8 + sway, y - 30, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNpc(ctx, npc, time) {
    const bounce = Math.sin(time * 2 + npc.x * 0.01) * 1.6;
    const baseY = npc.y + bounce;
    ctx.fillStyle = "rgba(0, 0, 0, .26)";
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y + 20, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corpo/roupa
    ctx.fillStyle = shade(npc.color, -34);
    roundedRect(ctx, npc.x - 12, baseY - 2, 24, 23, 9);
    ctx.fill();
    const robe = ctx.createLinearGradient(npc.x - 10, baseY - 4, npc.x + 10, baseY + 18);
    robe.addColorStop(0, shade(npc.color, 24));
    robe.addColorStop(1, npc.color);
    ctx.fillStyle = robe;
    roundedRect(ctx, npc.x - 10, baseY - 4, 20, 20, 8);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, .18)";
    roundedRect(ctx, npc.x - 7, baseY - 2, 5, 14, 3);
    ctx.fill();

    // Cabeça
    ctx.fillStyle = "#f1c9a5";
    ctx.beginPath();
    ctx.arc(npc.x, baseY - 13, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(npc.color, -70);
    ctx.beginPath();
    ctx.arc(npc.x, baseY - 16, 9, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.fillStyle = "#1b2433";
    ctx.beginPath();
    ctx.arc(npc.x - 3.2, baseY - 12, 1.4, 0, Math.PI * 2);
    ctx.arc(npc.x + 3.2, baseY - 12, 1.4, 0, Math.PI * 2);
    ctx.fill();

    drawNameplate(ctx, npc.name, npc.x, npc.y + 36, "#dbeafe");

    if (world.nearNpc === npc) {
      ctx.save();
      ctx.fillStyle = "rgba(251, 191, 36, .2)";
      ctx.beginPath();
      ctx.arc(npc.x, npc.y - 30, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.font = "800 13px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("E", npc.x, npc.y - 29);
      ctx.restore();
    }
  }

  function drawPet(ctx, time) {
    const player = world.player;
    const color = colors[state.pet.element] || "#7dd3fc";
    const bounce = player.moving ? Math.abs(Math.sin(player.step)) * 3.2 : Math.sin(time * 2) * 1.5;
    const px = player.x;
    const py = player.y - bounce;
    const facing = player.facing;

    // Sombra
    ctx.fillStyle = "rgba(0, 0, 0, .30)";
    ctx.beginPath();
    ctx.ellipse(px, player.y + 22, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Aura elemental
    const aura = ctx.createRadialGradient(px, py + 2, 2, px, py + 2, 30);
    aura.addColorStop(0, rgba(color, 0.30));
    aura.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(px, py + 2, 30, 0, Math.PI * 2);
    ctx.fill();

    // Cauda
    const tailSide = facing === "left" ? 1 : facing === "right" ? -1 : 0;
    ctx.fillStyle = shade(color, -20);
    ctx.beginPath();
    ctx.ellipse(px + tailSide * 15, py + 2, 9, 5, tailSide * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(color, 30);
    ctx.beginPath();
    ctx.arc(px + tailSide * 21, py - 1, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Patinhas
    ctx.fillStyle = shade(color, -52);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(px + side * 8, py + 15, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Corpo
    const body = ctx.createRadialGradient(px - 6, py - 8, 2, px, py + 2, 22);
    body.addColorStop(0, shade(color, 55));
    body.addColorStop(0.55, color);
    body.addColorStop(1, shade(color, -38));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 18, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, .22)";
    ctx.beginPath();
    ctx.ellipse(px - 4, py - 3, 8, 6, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // Orelhas
    for (const side of [-1, 1]) {
      const earX = px + side * 10;
      const earY = py - 15;
      ctx.fillStyle = shade(color, -12);
      ctx.beginPath();
      ctx.moveTo(earX - 4.5, earY + 4);
      ctx.lineTo(earX + side * 3.5, earY - 11);
      ctx.lineTo(earX + 5.5, earY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rgba("#ffffff", 0.35);
      ctx.beginPath();
      ctx.moveTo(earX - 1.5, earY + 2);
      ctx.lineTo(earX + side * 1.8, earY - 6);
      ctx.lineTo(earX + 2.8, earY + 1.5);
      ctx.closePath();
      ctx.fill();
    }

    // Cabeça
    const headY = py - 11;
    const head = ctx.createRadialGradient(px - 4, headY - 5, 1, px, headY, 16);
    head.addColorStop(0, shade(color, 65));
    head.addColorStop(0.7, color);
    head.addColorStop(1, shade(color, -28));
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(px, headY, 14.5, 0, Math.PI * 2);
    ctx.fill();

    // Colete/gola
    ctx.fillStyle = "rgba(255, 255, 255, .5)";
    roundedRect(ctx, px - 8, headY + 11, 16, 4, 2);
    ctx.fill();

    // Rosto
    const eyeShiftX = facing === "left" ? -3 : facing === "right" ? 3 : 0;
    const eyeShiftY = facing === "up" ? -2 : 0;
    if (facing !== "up") {
      ctx.fillStyle = "#f8fbff";
      ctx.beginPath();
      ctx.arc(px - 4.6 + eyeShiftX, headY - 2 + eyeShiftY, 3.6, 0, Math.PI * 2);
      ctx.arc(px + 4.6 + eyeShiftX, headY - 2 + eyeShiftY, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#16202f";
      ctx.beginPath();
      ctx.arc(px - 4.6 + eyeShiftX * 1.3, headY - 1.6 + eyeShiftY, 2, 0, Math.PI * 2);
      ctx.arc(px + 4.6 + eyeShiftX * 1.3, headY - 1.6 + eyeShiftY, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, .9)";
      ctx.beginPath();
      ctx.arc(px - 5.4 + eyeShiftX * 1.3, headY - 2.6 + eyeShiftY, 0.8, 0, Math.PI * 2);
      ctx.arc(px + 3.8 + eyeShiftX * 1.3, headY - 2.6 + eyeShiftY, 0.8, 0, Math.PI * 2);
      ctx.fill();
      if (facing === "down") {
        ctx.strokeStyle = "rgba(40, 25, 30, .75)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, headY + 5, 3.2, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(255, 120, 140, .28)";
    ctx.beginPath();
    ctx.ellipse(px - 9 + eyeShiftX, headY + 4, 3, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(px + 9 + eyeShiftX, headY + 4, 3, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    drawNameplate(ctx, state.pet.name, px, player.y + 38, "#e8f4ff");
  }

  function drawOtherPet(ctx, other, time) {
    const color = colors[other.element] || "#94a3b8";
    const bounce = Math.sin(time * 2 + other.x * 0.01) * 1.6;
    const y = other.y - bounce;
    ctx.fillStyle = "rgba(0, 0, 0, .26)";
    ctx.beginPath();
    ctx.ellipse(other.x, other.y + 20, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createRadialGradient(other.x - 5, y - 7, 2, other.x, y, 17);
    grad.addColorStop(0, shade(color, 48));
    grad.addColorStop(1, shade(color, -30));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(other.x, y, 15, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = shade(color, -10);
      ctx.beginPath();
      ctx.moveTo(other.x + side * 8, y - 10);
      ctx.lineTo(other.x + side * 12, y - 22);
      ctx.lineTo(other.x + side * 15, y - 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#f8fbff";
    ctx.beginPath();
    ctx.arc(other.x - 4.5, y - 2, 3, 0, Math.PI * 2);
    ctx.arc(other.x + 4.5, y - 2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#16202f";
    ctx.beginPath();
    ctx.arc(other.x - 4.5, y - 1.6, 1.6, 0, Math.PI * 2);
    ctx.arc(other.x + 4.5, y - 1.6, 1.6, 0, Math.PI * 2);
    ctx.fill();
    drawNameplate(ctx, other.name, other.x, other.y + 34, "#dbeafe");
  }

  function drawFountain(ctx, fountain, time) {
    const cx = fountain.x + fountain.w / 2;
    const cy = fountain.y + fountain.h / 2;
    ctx.fillStyle = "rgba(0, 0, 0, .26)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, 74, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    const stone = ctx.createLinearGradient(cx - 70, cy - 20, cx + 70, cy + 26);
    stone.addColorStop(0, "#b6bfcb");
    stone.addColorStop(0.5, "#8b95a4");
    stone.addColorStop(1, "#616b7b");
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4, 72, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d5dce6";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7f8a99";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 60, 23, 0, 0, Math.PI * 2);
    ctx.fill();

    const water = ctx.createRadialGradient(cx - 8, cy - 6, 2, cx, cy, 56);
    water.addColorStop(0, "#9fe4ff");
    water.addColorStop(1, "#2c8fc4");
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 56, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(224, 248, 255, .55)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      const radius = 10 + ((time * 14 + i * 16) % 40);
      ctx.globalAlpha = 0.6 - radius / 70;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = "#8b95a4";
    ctx.beginPath();
    ctx.ellipse(cx, cy - 8, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#b9c2cd";
    ctx.fillRect(cx - 5, cy - 22, 10, 16);
    ctx.fillStyle = "#d8f3ff";
    ctx.beginPath();
    ctx.arc(cx, cy - 24, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(224, 248, 255, .75)";
    for (let i = 0; i < 6; i += 1) {
      const angle = time * 1.6 + i * 1.05;
      const x = cx + Math.cos(angle) * 24;
      const y = cy - 18 + Math.sin(angle) * 8;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDayNight(ctx, time) {
    const hour = world.clock / 60;
    let overlay = "";
    if (hour < 5 || hour >= 21) overlay = "rgba(8, 12, 34, .56)";
    else if (hour < 7) overlay = `rgba(255, 138, 70, ${(7 - hour) * 0.11})`;
    else if (hour >= 18 && hour < 20) overlay = `rgba(238, 96, 128, ${(20 - hour) * 0.1})`;
    else if (hour >= 20) overlay = "rgba(8, 12, 34, .32)";
    if (!overlay) return;
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    if (hour >= 20 || hour < 5) {
      for (let i = 0; i < 46; i += 1) {
        const x = (i * 97 + 31) % VIEW_W;
        const y = (i * 53 + 17) % Math.max(1, VIEW_H * 0.6);
        const twinkle = 0.35 + Math.abs(Math.sin(time * 1.5 + i)) * 0.5;
        ctx.fillStyle = `rgba(224, 242, 254, ${twinkle})`;
        ctx.fillRect(x, y, 1.6, 1.6);
      }
    }
  }

  function drawWeather(ctx, time) {
    const type = world.weather.id;
    if (type === "fog") {
      ctx.fillStyle = "rgba(203, 213, 225, .18)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      for (let i = 0; i < 5; i += 1) {
        const x = ((i * 190 + time * 12) % (VIEW_W + 200)) - 100;
        const y = 60 + i * 74;
        const grad = ctx.createRadialGradient(x, y, 10, x, y, 150);
        grad.addColorStop(0, "rgba(226, 236, 248, .20)");
        grad.addColorStop(1, "rgba(226, 236, 248, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 150, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (type === "snow") {
      ctx.fillStyle = "rgba(226, 240, 255, .14)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = "rgba(248, 252, 255, .92)";
      for (let i = 0; i < 70; i += 1) {
        const x = (i * 83 + Math.sin(time + i) * 20 + time * 6) % VIEW_W;
        const y = (i * 47 + time * 40) % VIEW_H;
        const radius = i % 4 === 0 ? 2.4 : 1.3;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (type === "rain" || type === "storm") {
      const storm = type === "storm";
      ctx.fillStyle = storm ? "rgba(30, 41, 59, .24)" : "rgba(30, 58, 95, .12)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.strokeStyle = storm ? "rgba(191, 219, 254, .78)" : "rgba(147, 197, 253, .58)";
      ctx.lineWidth = storm ? 1.7 : 1.1;
      const count = storm ? 120 : 72;
      for (let i = 0; i < count; i += 1) {
        const x = (i * 71 + time * 70) % VIEW_W;
        const y = (i * 43 + time * (storm ? 560 : 380)) % VIEW_H;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + (storm ? 18 : 12));
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(191, 219, 254, .35)";
      for (let i = 0; i < 18; i += 1) {
        const x = (i * 113 + time * 40) % VIEW_W;
        const y = (i * 61 + time * 120) % VIEW_H;
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (storm && performance.now() - world.lightningAt < 130) {
        ctx.fillStyle = "rgba(226, 242, 255, .3)";
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    }
  }

  function drawAmbience(ctx, time) {
    const hour = world.clock / 60;
    const night = hour >= 20 || hour < 5;
    if (night) {
      for (let i = 0; i < 14; i += 1) {
        const x = (i * 97 + Math.sin(time * 0.6 + i) * 26 + VIEW_W) % VIEW_W;
        const y = (i * 53 + Math.cos(time * 0.5 + i * 1.3) * 18 + VIEW_H) % VIEW_H;
        const glow = 0.35 + Math.abs(Math.sin(time * 1.8 + i)) * 0.55;
        const grad = ctx.createRadialGradient(x, y, 0, x, y, 7);
        grad.addColorStop(0, `rgba(190, 255, 170, ${glow * 0.8})`);
        grad.addColorStop(1, "rgba(190, 255, 170, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    for (let i = 0; i < 24; i += 1) {
      const x = (i * 89 + time * 9 + Math.sin(time + i) * 12) % VIEW_W;
      const y = (i * 61 + Math.sin(time * 0.7 + i * 2) * 16 + VIEW_H) % VIEW_H;
      ctx.fillStyle = `rgba(255, 252, 220, ${0.10 + (i % 4) * 0.04})`;
      ctx.beginPath();
      ctx.arc(x, y, 1 + (i % 3) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawVignette(ctx) {
    const grad = ctx.createRadialGradient(
      VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.28,
      VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72
    );
    grad.addColorStop(0, "rgba(4, 8, 18, 0)");
    grad.addColorStop(1, "rgba(4, 8, 18, .30)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function inView(x, y, margin = 80) {
    const left = world.camera.x - margin;
    const top = world.camera.y - margin;
    return x >= left && x <= left + VIEW_W + margin * 2 && y >= top && y <= top + VIEW_H + margin * 2;
  }

  function updateCamera() {
    const map = worldMap();
    const targetX = world.player.x - VIEW_W / 2;
    const targetY = world.player.y - VIEW_H / 2;
    world.camera.x = map.width <= VIEW_W ? 0 : Math.max(0, Math.min(map.width - VIEW_W, targetX));
    world.camera.y = map.height <= VIEW_H ? 0 : Math.max(0, Math.min(map.height - VIEW_H, targetY));
  }

  function draw(time) {
    const canvas = document.getElementById("petWorld");
    if (!canvas || !state?.pet) return;
    const ctx = canvas.getContext("2d");
    const dpr = canvas.__dpr || 1;
    const map = worldMap();
    const elapsed = (time - state.startedAt) / 1000;

    updateCamera();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-Math.round(world.camera.x), -Math.round(world.camera.y));

    ctx.drawImage(getGroundCache(map), 0, 0);
    drawWaterAnim(ctx, map, elapsed);
    for (const exit of map.exits || []) {
      if (inView(exit.x + exit.w / 2, exit.y + exit.h / 2, 70)) drawExit(ctx, exit, elapsed);
    }
    for (const door of map.doors || []) {
      if (inView(door.x + door.w / 2, door.y + door.h / 2, 60)) drawDoor(ctx, door, elapsed);
    }

    const drawables = [];
    (map.buildings || []).forEach((b) => {
      if (inView(b.x + b.w / 2, b.y + b.h / 2, 140)) {
        drawables.push({ baseY: b.y + b.h, draw: () => drawBuilding(ctx, b, elapsed) });
      }
    });
    (map.trees || []).forEach(([x, y]) => {
      if (inView(x, y, 110)) drawables.push({ baseY: y + 24, draw: () => drawTree(ctx, x, y, elapsed) });
    });
    (map.rocks || []).forEach(([x, y, w = 24, h = 18]) => {
      if (inView(x, y, 60)) drawables.push({ baseY: y + h / 2, draw: () => drawRock(ctx, x, y, w, h) });
    });
    (map.npcs || []).forEach((npc) => {
      if (inView(npc.x, npc.y, 90)) drawables.push({ baseY: npc.y + 20, draw: () => drawNpc(ctx, npc, elapsed) });
    });
    if (map.fountain && inView(map.fountain.x + map.fountain.w / 2, map.fountain.y + map.fountain.h / 2, 140)) {
      drawables.push({
        baseY: map.fountain.y + map.fountain.h,
        draw: () => drawFountain(ctx, map.fountain, elapsed)
      });
    }
    (map.furniture || []).forEach((item) => {
      if (inView(item.x + item.w / 2, item.y + item.h / 2, 100)) {
        drawables.push({ baseY: item.y + item.h, draw: () => drawFurniture(ctx, item) });
      }
    });
    (world.others || []).forEach((other) => {
      if (inView(other.x, other.y, 90)) drawables.push({ baseY: other.y + 22, draw: () => drawOtherPet(ctx, other, elapsed) });
    });
    drawables.push({ baseY: world.player.y + 22, draw: () => drawPet(ctx, elapsed) });
    drawables.sort((a, b) => a.baseY - b.baseY).forEach((item) => item.draw());
    ctx.restore();

    const indoors = ["casa", "loja"].includes(world.map);
    if (!indoors) {
      drawDayNight(ctx, elapsed);
      drawWeather(ctx, elapsed);
      drawAmbience(ctx, elapsed);
    }
    drawVignette(ctx);

    updateNearby();
    const npcHint = document.getElementById("worldNpcHint");
    if (npcHint) {
      const text = world.nearDoor
        ? `E para entrar em ${world.nearDoor.label}`
        : world.nearNpc
          ? `E para falar com ${world.nearNpc.name}`
          : "";
      npcHint.textContent = text;
      npcHint.classList.toggle("show", Boolean(text));
    }
  }

  function resetStick() {
    if (!state) return;
    state.stick = { x: 0, y: 0, active: false };
    const knob = document.getElementById("joystickKnob");
    if (knob) knob.style.transform = "translate(0, 0)";
  }

  function applyControlMode(mode) {
    world.controlMode = mode === "analog" ? "analog" : "buttons";
    const joystick = document.getElementById("worldJoystick");
    const buttons = document.querySelector(".worldControls");
    const toggle = document.getElementById("controlModeBtn");
    joystick?.classList.toggle("is-visible", world.controlMode === "analog");
    buttons?.classList.toggle("is-hidden", world.controlMode === "analog");
    if (toggle) {
      toggle.textContent = world.controlMode === "analog" ? "🔘 Botões" : "🕹️ Analógico";
      toggle.setAttribute("aria-pressed", world.controlMode === "analog" ? "true" : "false");
    }
    if (world.controlMode !== "analog") resetStick();
    try { localStorage.setItem("lunaPetControl", world.controlMode); } catch {}
  }

  function setupControlMode() {
    const touch = window.matchMedia?.("(pointer: coarse)")?.matches || navigator.maxTouchPoints > 0;
    let saved = "";
    try { saved = localStorage.getItem("lunaPetControl") || ""; } catch {}
    applyControlMode(saved || (touch ? "analog" : "buttons"));
    document.getElementById("controlModeBtn")?.addEventListener("click", (event) => {
      event.preventDefault();
      applyControlMode(world.controlMode === "analog" ? "buttons" : "analog");
    });
  }

  function setupJoystick() {
    const base = document.getElementById("joystickBase");
    const knob = document.getElementById("joystickKnob");
    if (!base || !knob || !state) return;
    const max = 34;
    let pointerId = null;

    const update = (event) => {
      const rect = base.getBoundingClientRect();
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy);
      if (length > max) {
        dx = (dx / length) * max;
        dy = (dy / length) * max;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      state.stick = { x: dx / max, y: dy / max, active: true };
    };

    base.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      pointerId = event.pointerId;
      try { base.setPointerCapture?.(pointerId); } catch {}
      update(event);
    });
    base.addEventListener("pointermove", (event) => {
      if (!state.stick?.active) return;
      event.preventDefault();
      update(event);
    });
    const end = (event) => {
      if (pointerId !== null && event.pointerId !== pointerId) return;
      pointerId = null;
      resetStick();
    };
    base.addEventListener("pointerup", end);
    base.addEventListener("pointercancel", end);
    base.addEventListener("lostpointercapture", end);
    base.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  function setupInput() {
    document.addEventListener("keydown", (event) => {
      const target = event.target;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const key = event.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"].includes(key)) {
        state.keys.add(key);
        event.preventDefault();
      }
      if (key === "e") {
        event.preventDefault();
        interact();
      }
    });
    document.addEventListener("keyup", (event) => state.keys.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => {
      state.keys.clear();
      resetStick();
    });
    document.querySelector('[data-action="interact"]')?.addEventListener("click", (event) => {
      event.preventDefault();
      interact();
    });
    document.querySelectorAll("[data-dir]").forEach((button) => {
      const key = button.dataset.dir;
      const down = (event) => { event.preventDefault(); state.keys.add(key); };
      const up = (event) => { event.preventDefault(); state.keys.delete(key); };
      button.addEventListener("pointerdown", down);
      button.addEventListener("pointerup", up);
      button.addEventListener("pointerleave", up);
      button.addEventListener("pointercancel", up);
    });
    setupJoystick();
    setupControlMode();
    setupMinimal();
  }

  function loop(time) {
    if (!state?.pet) return;
    const dt = Math.min(0.05, world.lastTime ? (time - world.lastTime) / 1000 : 0);
    world.lastTime = time;
    updateEnvironment(dt);
    updateMovement(dt);
    draw(time);
    requestAnimationFrame(loop);
  }

  window.getPetWorldState = () => ({
    map: world.map,
    x: Math.round(world.player.x),
    y: Math.round(world.player.y),
    nearNpc: world.nearNpc?.name || null,
    nearDoor: world.nearDoor?.label || null,
    controlMode: world.controlMode,
    minimal: world.minimal,
    weather: world.weather.id,
    clock: clockLabel(),
    others: (world.others || []).map((other) => ({ name: other.name, x: other.x, y: other.y }))
  });

  window.startPetWorld = (petState, elementColors) => {
    if (state || !petState?.pet) return;
    state = petState;
    colors = elementColors || {};
    const canvas = document.getElementById("petWorld");
    if (canvas) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(VIEW_W * dpr);
      canvas.height = Math.round(VIEW_H * dpr);
      canvas.__dpr = dpr;
    }
    init();
    setupInput();
    startPresence();
    requestAnimationFrame(loop);
  };
})();
