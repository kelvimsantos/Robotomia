// server/public/pets-world.js
// 🗺️ Mundo top-down do RoboPet. Separado de pets.js para manter a UI simples.
(function () {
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
      ground: "#4b5563", groundAlt: "#4e5967", path: "#9ca3af",
      paths: [{ x: 0, y: 400, w: 1200, h: 100 }, { x: 550, y: 0, w: 100, h: 900 }],
      rocks: [[200, 220, 60, 40], [980, 220, 60, 40], [200, 720, 60, 40], [980, 720, 60, 40]],
      npcs: [{ x: 600, y: 300, name: "Mestre", color: "#f59e0b", action: "battle", lines: ["A arena é onde os laços viram histórias.", "Treine antes de desafiar outra conta."] }],
      exits: [{ x: 0, y: 390, w: 50, h: 120, to: "vila", spawn: { x: 1480, y: 600 }, label: "Vila" }]
    }),
    laboratorio: makeMap({
      label: "Laboratório", width: 1200, height: 900,
      ground: "#1e293b", groundAlt: "#212d41", path: "#64748b",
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
      ground: "#7c5738", groundAlt: "#865f3d", path: "#c9a66b",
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
      ground: "#6b4f35", groundAlt: "#75573a", path: "#c9a66b",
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

  function updateCamera(canvas) {
    const map = worldMap();
    const targetX = world.player.x - canvas.width / 2;
    const targetY = world.player.y - canvas.height / 2;
    world.camera.x = map.width <= canvas.width ? 0 : Math.max(0, Math.min(map.width - canvas.width, targetX));
    world.camera.y = map.height <= canvas.height ? 0 : Math.max(0, Math.min(map.height - canvas.height, targetY));
  }

  function drawGround(ctx, map, time) {
    ctx.fillStyle = map.ground;
    ctx.fillRect(0, 0, map.width, map.height);
    ctx.fillStyle = map.groundAlt;
    for (let x = 0; x < map.width; x += 64) {
      for (let y = 0; y < map.height; y += 64) {
        if ((x / 64 + y / 64) % 2 === 0) ctx.fillRect(x, y, 64, 64);
      }
    }
    for (const path of map.paths || []) {
      ctx.fillStyle = map.path;
      ctx.fillRect(path.x, path.y, path.w, path.h);
      ctx.fillStyle = "rgba(255,255,255,.08)";
      ctx.fillRect(path.x + 6, path.y + 6, Math.max(0, path.w - 12), 4);
    }
    for (const water of map.water || []) {
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(water.x, water.y, water.w, water.h);
      ctx.fillStyle = "rgba(125,211,252,.35)";
      for (let y = water.y + 14; y < water.y + water.h; y += 22) {
        const offset = Math.sin(time * 1.5 + y * 0.03) * 12;
        ctx.fillRect(water.x + 18 + offset, y, Math.max(0, water.w - 36), 3);
      }
    }
    for (const wall of map.walls || []) {
      ctx.fillStyle = wall.color || "#3f2a1a";
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
      ctx.strokeStyle = "rgba(255,255,255,.08)";
      ctx.lineWidth = 2;
      ctx.strokeRect(wall.x + 1, wall.y + 1, wall.w - 2, wall.h - 2);
    }
    for (const exit of map.exits || []) {
      ctx.fillStyle = "rgba(15,23,42,.55)";
      ctx.fillRect(exit.x, exit.y, exit.w, exit.h);
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.strokeRect(exit.x + 3, exit.y + 3, exit.w - 6, exit.h - 6);
      ctx.fillStyle = "#e0f2fe";
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("↔", exit.x + exit.w / 2, exit.y + exit.h / 2 + 4);
      ctx.fillStyle = "#bae6fd";
      ctx.font = "bold 10px system-ui";
      const labelY = exit.y < 20 ? exit.y + exit.h + 14 : exit.y - 8;
      ctx.fillText(exit.label, exit.x + exit.w / 2, labelY);
    }
    for (const [x, y] of map.flowers || []) {
      ctx.fillStyle = "#fde68a";
      ctx.fillRect(x, y, 3, 3);
      ctx.fillStyle = "#f9a8d4";
      ctx.fillRect(x + 4, y - 2, 3, 3);
    }
    for (const door of map.doors || []) {
      const cx = door.x + door.w / 2;
      const cy = door.y + door.h / 2;
      ctx.fillStyle = "rgba(251,191,36,.22)";
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(251,191,36,.8)";
      ctx.lineWidth = 2;
      ctx.strokeRect(door.x, door.y, door.w, door.h);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 12px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("E", cx, door.y - 7);
    }
  }

  function drawBuilding(ctx, b) {
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.fillRect(b.x + 8, b.y + b.h - 8, b.w, 14);
    ctx.fillStyle = b.body;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.roof;
    ctx.beginPath();
    ctx.moveTo(b.x - 12, b.y + 8);
    ctx.lineTo(b.x + b.w / 2, b.y - 48);
    ctx.lineTo(b.x + b.w + 12, b.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(b.x + b.w / 2 - 18, b.y + b.h - 48, 36, 48);
    ctx.fillStyle = "#fef3c7";
    ctx.fillRect(b.x + 24, b.y + 36, 30, 24);
    ctx.fillRect(b.x + b.w - 54, b.y + 36, 30, 24);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h - 10);
  }

  function drawFurniture(ctx, item) {
    ctx.fillStyle = "rgba(0,0,0,.22)";
    ctx.fillRect(item.x + 5, item.y + item.h - 3, item.w, 7);
    ctx.fillStyle = item.color;
    ctx.fillRect(item.x, item.y, item.w, item.h);
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.lineWidth = 2;
    ctx.strokeRect(item.x + 1, item.y + 1, item.w - 2, item.h - 2);
    ctx.fillStyle = "#e8eefc";
    ctx.font = "bold 10px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(item.label, item.x + item.w / 2, item.y + item.h / 2 + 4);
  }

  function drawTree(ctx, x, y, time) {
    const sway = Math.sin(time * 1.4 + x * 0.02) * 2;
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(x, y + 24, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6b4226";
    ctx.fillRect(x - 4, y + 2, 8, 22);
    ctx.fillStyle = "#166534";
    ctx.beginPath();
    ctx.arc(x + sway, y - 12, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#15803d";
    ctx.beginPath();
    ctx.arc(x - 12 + sway, y - 4, 16, 0, Math.PI * 2);
    ctx.arc(x + 12 + sway, y - 4, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawNpc(ctx, npc, time) {
    const bounce = Math.sin(time * 2 + npc.x * 0.01) * 2;
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y + 20, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = npc.color;
    ctx.beginPath();
    ctx.arc(npc.x, npc.y + bounce, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(npc.x - 6, npc.y - 4 + bounce, 3, 4);
    ctx.fillRect(npc.x + 3, npc.y - 4 + bounce, 3, 4);
    ctx.fillStyle = "#e8eefc";
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(npc.name, npc.x, npc.y + 38);
    if (world.nearNpc === npc) {
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 14px system-ui";
      ctx.fillText("E", npc.x, npc.y - 26);
    }
  }

  function drawPet(ctx, time) {
    const player = world.player;
    const bounce = player.moving ? Math.abs(Math.sin(player.step)) * 3 : Math.sin(time * 2) * 1.5;
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 22, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors[state.pet.element] || "#7dd3fc";
    ctx.beginPath();
    ctx.arc(player.x, player.y - bounce, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.beginPath();
    ctx.arc(player.x - 6, player.y - 5 - bounce, 4, 0, Math.PI * 2);
    ctx.arc(player.x + 6, player.y - 5 - bounce, 4, 0, Math.PI * 2);
    ctx.fill();
    const eyeX = player.facing === "left" ? -2 : player.facing === "right" ? 2 : 0;
    const eyeY = player.facing === "up" ? -1 : 0;
    ctx.fillStyle = "#0b1020";
    ctx.beginPath();
    ctx.arc(player.x - 5 + eyeX, player.y - 5 + eyeY - bounce, 1.8, 0, Math.PI * 2);
    ctx.arc(player.x + 7 + eyeX, player.y - 5 + eyeY - bounce, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8eefc";
    ctx.font = "bold 11px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(state.pet.name, player.x, player.y + 38);
  }

  function drawOtherPet(ctx, other, time) {
    const bounce = Math.sin(time * 2 + other.x * 0.01) * 1.6;
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.beginPath();
    ctx.ellipse(other.x, other.y + 20, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = colors[other.element] || "#94a3b8";
    ctx.beginPath();
    ctx.arc(other.x, other.y - bounce, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0b1020";
    ctx.beginPath();
    ctx.arc(other.x - 5, other.y - 5 - bounce, 1.8, 0, Math.PI * 2);
    ctx.arc(other.x + 5, other.y - 5 - bounce, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 10px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(other.name, other.x, other.y + 36);
  }

  function drawDayNight(ctx, canvas) {
    const hour = world.clock / 60;
    let overlay = "";
    if (hour < 5 || hour >= 21) overlay = "rgba(3,8,26,.55)";
    else if (hour < 7) overlay = `rgba(251,146,60,${(7 - hour) * 0.07})`;
    else if (hour >= 18 && hour < 20) overlay = `rgba(251,113,133,${(hour - 18) * 0.08})`;
    else if (hour >= 20) overlay = "rgba(3,8,26,.28)";
    if (!overlay) return;
    ctx.fillStyle = overlay;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (hour >= 20 || hour < 5) {
      ctx.fillStyle = "rgba(224,242,254,.75)";
      for (let i = 0; i < 34; i += 1) {
        const x = (i * 97 + 31) % canvas.width;
        const y = (i * 53 + 17) % Math.max(1, canvas.height * 0.55);
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }
  }

  function drawWeather(ctx, canvas, time) {
    const type = world.weather.id;
    if (type === "fog") {
      ctx.fillStyle = "rgba(203,213,225,.16)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (type === "snow") {
      ctx.fillStyle = "rgba(240,249,255,.85)";
      for (let i = 0; i < 54; i += 1) {
        const x = (i * 83 + Math.sin(time + i) * 16) % canvas.width;
        const y = (i * 47 + time * 34) % canvas.height;
        ctx.beginPath();
        ctx.arc(x, y, i % 3 === 0 ? 2.2 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (type === "rain" || type === "storm") {
      ctx.strokeStyle = type === "storm" ? "rgba(191,219,254,.72)" : "rgba(125,211,252,.52)";
      ctx.lineWidth = type === "storm" ? 1.6 : 1;
      const count = type === "storm" ? 100 : 64;
      for (let i = 0; i < count; i += 1) {
        const x = (i * 71 + time * 60) % canvas.width;
        const y = (i * 43 + time * (type === "storm" ? 520 : 360)) % canvas.height;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 5, y + (type === "storm" ? 16 : 11));
        ctx.stroke();
      }
      if (type === "storm" && performance.now() - world.lightningAt < 120) {
        ctx.fillStyle = "rgba(224,242,254,.24)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }

  function draw(time) {
    const canvas = document.getElementById("petWorld");
    if (!canvas || !state?.pet) return;
    const ctx = canvas.getContext("2d");
    const map = worldMap();
    const elapsed = (time - state.startedAt) / 1000;
    updateCamera(canvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(-Math.round(world.camera.x), -Math.round(world.camera.y));
    drawGround(ctx, map, elapsed);

    const drawables = [];
    (map.buildings || []).forEach((b) => drawables.push({ baseY: b.y + b.h, draw: () => drawBuilding(ctx, b) }));
    (map.trees || []).forEach(([x, y]) => drawables.push({ baseY: y + 24, draw: () => drawTree(ctx, x, y, elapsed) }));
    (map.rocks || []).forEach(([x, y, w = 24, h = 18]) => drawables.push({
      baseY: y + h / 2,
      draw: () => {
        ctx.fillStyle = "#475569";
        ctx.beginPath();
        ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }));
    (map.npcs || []).forEach((npc) => drawables.push({ baseY: npc.y + 20, draw: () => drawNpc(ctx, npc, elapsed) }));
    if (map.fountain) {
      drawables.push({
        baseY: map.fountain.y + map.fountain.h,
        draw: () => {
          ctx.fillStyle = "#64748b";
          ctx.beginPath();
          ctx.ellipse(map.fountain.x + map.fountain.w / 2, map.fountain.y + 40, 70, 34, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath();
          ctx.ellipse(map.fountain.x + map.fountain.w / 2, map.fountain.y + 36, 54, 22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(224,242,254,.8)";
          ctx.beginPath();
          ctx.arc(map.fountain.x + 100, map.fountain.y + 20 + Math.sin(elapsed * 3) * 4, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
    (map.furniture || []).forEach((item) => drawables.push({ baseY: item.y + item.h, draw: () => drawFurniture(ctx, item) }));
    (world.others || []).forEach((other) => drawables.push({
      baseY: other.y + 22,
      draw: () => drawOtherPet(ctx, other, elapsed)
    }));
    drawables.push({ baseY: world.player.y + 22, draw: () => drawPet(ctx, elapsed) });
    drawables.sort((a, b) => a.baseY - b.baseY).forEach((item) => item.draw());
    ctx.restore();

    drawDayNight(ctx, canvas);
    if (!["casa", "loja"].includes(world.map)) drawWeather(ctx, canvas, elapsed);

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
    init();
    setupInput();
    startPresence();
    requestAnimationFrame(loop);
  };
})();
