// server/pets/rules.js
// 🎮 Regras determinísticas do RoboPet. A IA conversa; estas funções decidem
// stats, XP, cooldowns e batalhas. O cliente nunca calcula resultado.

export const ELEMENTS = ["fire", "ice", "electric", "nature"];

export const ELEMENT_LABELS = {
  fire: "Fogo 🔥",
  ice: "Gelo ❄️",
  electric: "Elétrico ⚡",
  nature: "Natureza 🌿"
};

// Vantagem: fogo > natureza > elétrico > gelo > fogo.
const ADVANTAGE = {
  fire: "nature",
  nature: "electric",
  electric: "ice",
  ice: "fire"
};

const STARTER_SKILLS = {
  fire: [
    { id: "chama", name: "Chama", element: "fire", power: 12 },
    { id: "brasas", name: "Brasas", element: "fire", power: 8 }
  ],
  ice: [
    { id: "lanca-gelo", name: "Lança de Gelo", element: "ice", power: 11 },
    { id: "nevoa", name: "Névoa", element: "ice", power: 7 }
  ],
  electric: [
    { id: "faisca", name: "Faísca", element: "electric", power: 10 },
    { id: "choque", name: "Choque", element: "electric", power: 13 }
  ],
  nature: [
    { id: "cipo", name: "Cipó", element: "nature", power: 10 },
    { id: "seiva", name: "Seiva", element: "nature", power: 8 }
  ]
};

const ACTION_COOLDOWNS = {
  feed: 30 * 1000,
  play: 30 * 1000,
  train: 60 * 1000,
  sleep: 2 * 60 * 1000,
  explore: 45 * 1000
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

export function elementMultiplier(attacker, defender) {
  if (!attacker || !defender || attacker === defender) return 1;
  if (ADVANTAGE[attacker] === defender) return 1.25;
  if (ADVANTAGE[defender] === attacker) return 0.8;
  return 1;
}

export function levelThreshold(level = 1) {
  return 40 + Number(level) * 20;
}

export function createStarterPet({ name, element = "electric" } = {}) {
  const safeElement = ELEMENTS.includes(element) ? element : "electric";
  return {
    name: String(name || "Luna").trim().slice(0, 24) || "Luna",
    element: safeElement,
    level: 1,
    xp: 0,
    stats: {
      hp: 100,
      maxHp: 100,
      energy: 80,
      hunger: 70,
      happiness: 70,
      attack: 12,
      defense: 8,
      speed: 10
    },
    skills: STARTER_SKILLS[safeElement].map((skill) => ({ ...skill })),
    inventory: [],
    location: { map: "vila", x: 760, y: 500 },
    cooldowns: {},
    wins: 0,
    losses: 0
  };
}

function grantXp(pet, amount) {
  pet.xp = Number(pet.xp || 0) + Math.max(0, Number(amount) || 0);
  let leveled = false;
  while (pet.xp >= levelThreshold(pet.level)) {
    pet.xp -= levelThreshold(pet.level);
    pet.level += 1;
    pet.stats.maxHp += 8;
    pet.stats.hp = Math.min(pet.stats.maxHp, pet.stats.hp + 8);
    pet.stats.attack += 1;
    pet.stats.defense += 1;
    leveled = true;
  }
  return leveled;
}

function cooldownLeft(pet, action, now) {
  const last = Number(pet.cooldowns?.[action] || 0);
  if (!last) return 0;
  const wait = ACTION_COOLDOWNS[action] || 0;
  return Math.max(0, wait - (now - last));
}

const ACTIONS = {
  feed: {
    run(pet) {
      pet.stats.hunger = clamp(pet.stats.hunger + 30, 0, 100);
      pet.stats.energy = clamp(pet.stats.energy + 5, 0, 100);
      pet.stats.happiness = clamp(pet.stats.happiness + 3, 0, 100);
      grantXp(pet, 3);
      return "Comeu e recuperou fome.";
    }
  },
  play: {
    run(pet) {
      if (pet.stats.energy < 10) return { error: "Sem energia para brincar. Deixe dormir." };
      pet.stats.energy = clamp(pet.stats.energy - 10, 0, 100);
      pet.stats.happiness = clamp(pet.stats.happiness + 18, 0, 100);
      pet.stats.hunger = clamp(pet.stats.hunger + 5, 0, 100);
      grantXp(pet, 6);
      return "Brincou e ficou mais feliz.";
    }
  },
  train: {
    run(pet) {
      if (pet.stats.energy < 15) return { error: "Sem energia para treinar. Deixe dormir." };
      pet.stats.energy = clamp(pet.stats.energy - 15, 0, 100);
      pet.stats.happiness = clamp(pet.stats.happiness - 2, 0, 100);
      grantXp(pet, 20);
      return "Treinou e ganhou experiência.";
    }
  },
  sleep: {
    run(pet) {
      pet.stats.energy = clamp(pet.stats.energy + 45, 0, 100);
      pet.stats.hp = clamp(pet.stats.hp + 20, 0, pet.stats.maxHp);
      pet.stats.happiness = clamp(pet.stats.happiness + 5, 0, 100);
      grantXp(pet, 2);
      return "Dormiu e recuperou energia.";
    }
  },
  explore: {
    run(pet, { random = Math.random } = {}) {
      if (pet.stats.energy < 12) return { error: "Sem energia para explorar. Deixe dormir." };
      pet.stats.energy = clamp(pet.stats.energy - 12, 0, 100);
      pet.stats.hunger = clamp(pet.stats.hunger + 4, 0, 100);
      grantXp(pet, 10);
      const items = ["parafuso raro", "cristal de energia", "folha brilhante", "circuito antigo"];
      const item = items[Math.floor(random() * items.length)] || items[0];
      pet.inventory = [...(pet.inventory || []), { id: item, name: item, qty: 1 }].slice(-20);
      return `Explorou e encontrou: ${item}.`;
    }
  }
};

export function applyAction(inputPet, action, { now = Date.now(), random = Math.random } = {}) {
  if (!ACTIONS[action]) return { ok: false, reason: "invalid-action" };
  const pet = JSON.parse(JSON.stringify(inputPet));
  const wait = cooldownLeft(pet, action, now);
  if (wait > 0) {
    return { ok: false, reason: "cooldown", retryInMs: wait, pet };
  }
  const result = ACTIONS[action].run(pet, { random });
  if (result && result.error) return { ok: false, reason: result.error, pet };
  pet.cooldowns = { ...(pet.cooldowns || {}), [action]: now };
  pet.lastActionAt = new Date(now).toISOString();
  return { ok: true, action, pet, message: result };
}

function npcForLevel(level, random = Math.random) {
  const element = ELEMENTS[Math.floor(random() * ELEMENTS.length)] || "electric";
  const factor = 1 + (Number(level) - 1) * 0.12;
  return {
    id: `npc-${element}-${level}`,
    name: `Sentinela ${ELEMENT_LABELS[element].split(" ")[0]}`,
    element,
    level,
    stats: {
      hp: Math.round(85 * factor),
      maxHp: Math.round(85 * factor),
      attack: Math.round(11 * factor),
      defense: Math.round(7 * factor),
      speed: Math.round(9 * factor)
    },
    skill: STARTER_SKILLS[element][0]
  };
}

function hit(attacker, defender, skill, random) {
  const multiplier = elementMultiplier(skill.element, defender.element);
  const raw = (attacker.stats.attack + skill.power) * multiplier * (0.85 + random() * 0.3);
  return Math.max(1, Math.round(raw - defender.stats.defense * 0.4));
}

export function battleNpc(inputPet, { now = Date.now(), random = Math.random } = {}) {
  const pet = JSON.parse(JSON.stringify(inputPet));
  const lastBattle = Number(pet.cooldowns?.battle || 0);
  const wait = lastBattle ? Math.max(0, 30 * 1000 - (now - lastBattle)) : 0;
  if (wait > 0) return { ok: false, reason: "cooldown", retryInMs: wait, pet };
  if (pet.stats.energy < 10) return { ok: false, reason: "Sem energia para batalhar.", pet };

  const npc = npcForLevel(pet.level, random);
  const log = [];
  let turn = 0;
  while (pet.stats.hp > 0 && npc.stats.hp > 0 && turn < 20) {
    turn += 1;
    const playerFirst = pet.stats.speed >= npc.stats.speed;
    const order = playerFirst ? ["player", "npc"] : ["npc", "player"];
    for (const who of order) {
      if (pet.stats.hp <= 0 || npc.stats.hp <= 0) break;
      if (who === "player") {
        const skill = pet.skills[turn % pet.skills.length];
        const damage = hit(pet, npc, skill, random);
        npc.stats.hp = Math.max(0, npc.stats.hp - damage);
        log.push(`Turno ${turn}: ${pet.name} usou ${skill.name} (${damage} de dano).`);
      } else {
        const damage = hit(npc, pet, npc.skill, random);
        pet.stats.hp = Math.max(0, pet.stats.hp - damage);
        log.push(`Turno ${turn}: ${npc.name} usou ${npc.skill.name} (${damage} de dano).`);
      }
    }
  }

  const winner = npc.stats.hp <= 0 ? "pet" : pet.stats.hp <= 0 ? "npc" : "draw";
  const xpGained = winner === "pet" ? 25 + pet.level * 5 : winner === "draw" ? 10 : 6;
  if (winner === "pet") pet.wins = Number(pet.wins || 0) + 1;
  if (winner === "npc") pet.losses = Number(pet.losses || 0) + 1;
  pet.stats.energy = clamp(pet.stats.energy - 10, 0, 100);
  pet.stats.happiness = clamp(pet.stats.happiness + (winner === "pet" ? 10 : -5), 0, 100);
  pet.stats.hp = Math.max(1, pet.stats.hp);
  grantXp(pet, xpGained);
  pet.cooldowns = { ...(pet.cooldowns || {}), battle: now };
  pet.lastBattleAt = new Date(now).toISOString();

  return {
    ok: true,
    pet,
    result: {
      winner,
      xpGained,
      npc: { name: npc.name, element: npc.element, level: npc.level },
      log: log.slice(-12)
    }
  };
}

export function battlePets(inputChallenger, inputOpponent, { now = Date.now(), random = Math.random } = {}) {
  const challenger = JSON.parse(JSON.stringify(inputChallenger));
  const opponent = JSON.parse(JSON.stringify(inputOpponent));
  const cooldown = (pet) => {
    const last = Number(pet.cooldowns?.battle || 0);
    return last ? Math.max(0, 30 * 1000 - (now - last)) : 0;
  };
  const wait = Math.max(cooldown(challenger), cooldown(opponent));
  if (wait > 0) return { ok: false, reason: "cooldown", retryInMs: wait };
  if (challenger.stats.energy < 10 || opponent.stats.energy < 10) {
    return { ok: false, reason: "Um dos pets está sem energia para batalhar." };
  }

  const log = [];
  let turn = 0;
  while (challenger.stats.hp > 0 && opponent.stats.hp > 0 && turn < 30) {
    turn += 1;
    const challengerFirst = challenger.stats.speed >= opponent.stats.speed;
    const order = challengerFirst ? ["challenger", "opponent"] : ["opponent", "challenger"];
    for (const who of order) {
      if (challenger.stats.hp <= 0 || opponent.stats.hp <= 0) break;
      if (who === "challenger") {
        const skill = challenger.skills[turn % challenger.skills.length];
        const damage = hit(challenger, opponent, skill, random);
        opponent.stats.hp = Math.max(0, opponent.stats.hp - damage);
        log.push(`Turno ${turn}: ${challenger.name} usou ${skill.name} em ${opponent.name} (${damage} de dano).`);
      } else {
        const skill = opponent.skills[turn % opponent.skills.length];
        const damage = hit(opponent, challenger, skill, random);
        challenger.stats.hp = Math.max(0, challenger.stats.hp - damage);
        log.push(`Turno ${turn}: ${opponent.name} usou ${skill.name} em ${challenger.name} (${damage} de dano).`);
      }
    }
  }

  const winner = opponent.stats.hp <= 0
    ? "challenger"
    : challenger.stats.hp <= 0
      ? "opponent"
      : "draw";
  const base = 25;
  const xpChallenger = winner === "challenger" ? base + challenger.level * 5 : winner === "draw" ? 10 : 6;
  const xpOpponent = winner === "opponent" ? base + opponent.level * 5 : winner === "draw" ? 10 : 6;

  if (winner === "challenger") {
    challenger.wins = Number(challenger.wins || 0) + 1;
    opponent.losses = Number(opponent.losses || 0) + 1;
  } else if (winner === "opponent") {
    opponent.wins = Number(opponent.wins || 0) + 1;
    challenger.losses = Number(challenger.losses || 0) + 1;
  }
  for (const pet of [challenger, opponent]) {
    pet.stats.energy = clamp(pet.stats.energy - 10, 0, 100);
    pet.stats.hp = Math.max(1, pet.stats.hp);
    pet.cooldowns = { ...(pet.cooldowns || {}), battle: now };
    pet.lastBattleAt = new Date(now).toISOString();
  }
  challenger.stats.happiness = clamp(challenger.stats.happiness + (winner === "challenger" ? 10 : winner === "draw" ? 2 : -5), 0, 100);
  opponent.stats.happiness = clamp(opponent.stats.happiness + (winner === "opponent" ? 10 : winner === "draw" ? 2 : -5), 0, 100);
  grantXp(challenger, xpChallenger);
  grantXp(opponent, xpOpponent);

  return {
    ok: true,
    challenger,
    opponent,
    result: {
      winner,
      xpChallenger,
      xpOpponent,
      log: log.slice(-15)
    }
  };
}

export function publicPet(pet) {
  if (!pet) return null;
  const raw = typeof pet.toObject === "function" ? pet.toObject() : pet;
  return {
    id: String(raw._id || raw.id || ""),
    name: raw.name,
    element: raw.element,
    elementLabel: ELEMENT_LABELS[raw.element] || raw.element,
    level: raw.level,
    xp: raw.xp,
    xpNext: levelThreshold(raw.level),
    stats: { ...raw.stats },
    skills: (raw.skills || []).map((skill) => ({ ...skill })),
    inventory: (raw.inventory || []).map((item) => ({ ...item })),
    location: { ...(raw.location || {}) },
    wins: Number(raw.wins || 0),
    losses: Number(raw.losses || 0),
    cooldowns: { ...(raw.cooldowns || {}) },
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt
  };
}
