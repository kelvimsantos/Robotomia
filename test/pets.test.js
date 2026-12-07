import test from "node:test";
import assert from "node:assert/strict";
import {
  ELEMENTS, createStarterPet, applyAction, battleNpc, battlePets, elementMultiplier,
  levelThreshold, publicPet
} from "../server/pets/rules.js";

test("pets: starter pet has element, stats and two skills", () => {
  for (const element of ELEMENTS) {
    const pet = createStarterPet({ name: "Faísca", element });
    assert.equal(pet.element, element);
    assert.equal(pet.level, 1);
    assert.equal(pet.stats.hp, pet.stats.maxHp);
    assert.equal(pet.skills.length, 2);
    assert.equal(pet.skills[0].element, element);
  }
});

test("pets: feed recovers hunger and respects cooldown", () => {
  const pet = createStarterPet({ name: "Bolt", element: "electric" });
  pet.stats.hunger = 20;
  const fed = applyAction(pet, "feed", { now: 1000 });
  assert.equal(fed.ok, true);
  assert.equal(fed.pet.stats.hunger, 50);
  const again = applyAction(fed.pet, "feed", { now: 2000 });
  assert.equal(again.ok, false);
  assert.equal(again.reason, "cooldown");
  assert.ok(again.retryInMs > 0);
});

test("pets: play needs energy and increases happiness", () => {
  const pet = createStarterPet({ name: "Bolt", element: "electric" });
  pet.stats.energy = 5;
  assert.equal(applyAction(pet, "play", { now: 1000 }).ok, false);
  pet.stats.energy = 50;
  const played = applyAction(pet, "play", { now: 1000 });
  assert.equal(played.ok, true);
  assert.ok(played.pet.stats.happiness > pet.stats.happiness);
});

test("pets: training grants XP and levels up", () => {
  const pet = createStarterPet({ name: "Bolt", element: "electric" });
  pet.stats.energy = 100;
  let current = pet;
  let now = 1000;
  for (let i = 0; i < 3; i += 1) {
    const result = applyAction(current, "train", { now });
    assert.equal(result.ok, true);
    current = result.pet;
    now += 61 * 1000;
  }
  assert.equal(current.level, 2);
  assert.equal(current.xp, 0);
  assert.equal(levelThreshold(1), 60);
});

test("pets: explore finds an item and adds to inventory", () => {
  const pet = createStarterPet({ name: "Bolt", element: "nature" });
  const result = applyAction(pet, "explore", { now: 1000, random: () => 0 });
  assert.equal(result.ok, true);
  assert.match(result.message, /parafuso raro/);
  assert.equal(result.pet.inventory.at(-1).name, "parafuso raro");
});

test("pets: elemental advantage is deterministic", () => {
  assert.equal(elementMultiplier("fire", "nature"), 1.25);
  assert.equal(elementMultiplier("nature", "fire"), 0.8);
  assert.equal(elementMultiplier("fire", "electric"), 1);
});

test("pets: NPC battle is server-side, logs turns and grants XP", () => {
  const pet = createStarterPet({ name: "Bolt", element: "electric" });
  pet.stats.attack = 40;
  pet.stats.speed = 30;
  const result = battleNpc(pet, { now: 1000, random: () => 0 });
  assert.equal(result.ok, true);
  assert.ok(["pet", "npc", "draw"].includes(result.result.winner));
  assert.ok(result.result.log.length > 0);
  assert.ok(result.result.xpGained > 0);
  assert.equal(result.pet.cooldowns.battle, 1000);
  const again = battleNpc(result.pet, { now: 2000, random: () => 0 });
  assert.equal(again.ok, false);
  assert.equal(again.reason, "cooldown");
});

test("pets: publicPet hides ownership and exposes progression", () => {
  const pet = createStarterPet({ name: "Bolt", element: "ice" });
  const pub = publicPet({ ...pet, _id: "abc", ownerId: "secret" });
  assert.equal(pub.id, "abc");
  assert.equal(pub.elementLabel, "Gelo ❄️");
  assert.equal(pub.xpNext, 60);
  assert.equal(pub.ownerId, undefined);
});

test("pets: online battle resolves both pets and applies cooldowns", () => {
  const challenger = createStarterPet({ name: "A", element: "fire" });
  const opponent = createStarterPet({ name: "B", element: "ice" });
  challenger.stats.attack = 30;
  challenger.stats.speed = 30;
  opponent.stats.hp = 20;
  const result = battlePets(challenger, opponent, { now: 1000, random: () => 0.5 });
  assert.equal(result.ok, true);
  assert.equal(result.result.winner, "challenger");
  assert.ok(result.result.log.length > 0);
  assert.ok(result.result.xpChallenger > 0);
  assert.equal(result.challenger.cooldowns.battle, 1000);
  assert.equal(result.opponent.cooldowns.battle, 1000);
  assert.equal(result.challenger.wins, 1);
  assert.equal(result.opponent.losses, 1);
});

test("pets: online battle rejects a pet that just fought", () => {
  const challenger = createStarterPet({ name: "A", element: "fire" });
  const opponent = createStarterPet({ name: "B", element: "ice" });
  challenger.cooldowns.battle = 1000;
  const result = battlePets(challenger, opponent, { now: 2000, random: () => 0.5 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "cooldown");
  assert.ok(result.retryInMs > 0);
});
