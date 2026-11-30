import test from "node:test";
import assert from "node:assert/strict";
import { robotState } from "../server/core/robotState.js";
import { learnFromInteraction, applyExplicitPreference, getPersonality } from "../server/core/personality.js";

function resetPersonality() {
  robotState.personality.preferences = [];
  robotState.personality.likes = [];
  robotState.personality.dislikes = [];
  robotState.personality.knownTopics = [];
}

test("personality: a single emotional interaction does not create a permanent like", () => {
  resetPersonality();
  learnFromInteraction("musica", "JOY");
  assert.equal(getPersonality().likes.includes("musica"), false);
  assert.equal(getPersonality().preferences[0].evidence, 1);
});

test("personality: repeated positive interactions promote a like", () => {
  resetPersonality();
  learnFromInteraction("musica", "JOY");
  learnFromInteraction("musica", "JOY");
  assert.ok(getPersonality().likes.includes("musica"));
});

test("personality: explicit preference promotes immediately and never contradicts", () => {
  resetPersonality();
  applyExplicitPreference({ type: "like", value: "Jazz" });
  assert.ok(getPersonality().likes.includes("jazz"));

  applyExplicitPreference({ type: "dislike", value: "jazz" });
  let p = getPersonality();
  assert.equal(p.likes.includes("jazz"), false);
  assert.equal(p.dislikes.includes("jazz"), false);

  applyExplicitPreference({ type: "dislike", value: "jazz" });
  p = getPersonality();
  assert.equal(p.likes.includes("jazz"), false);
  assert.ok(p.dislikes.includes("jazz"));
});

test("personality: neutral interactions do not record preference evidence", () => {
  resetPersonality();
  learnFromInteraction("projetos", "NEUTRAL");
  assert.deepEqual(getPersonality().preferences, []);
});
