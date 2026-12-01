import test from "node:test";
import assert from "node:assert/strict";
import { robotState } from "../server/core/robotState.js";
import {
  learnFromInteraction, applyExplicitPreference, getPersonality,
  setTraits, removeTrait, removePreference
} from "../server/core/personality.js";

const BASE_TRAITS = { ...robotState.personality.traits };

function resetPersonality() {
  robotState.personality.preferences = [];
  robotState.personality.likes = [];
  robotState.personality.dislikes = [];
  robotState.personality.knownTopics = [];
  robotState.personality.traits = { ...BASE_TRAITS };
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

test("personality: manual traits merge into existing traits and can be removed", () => {
  resetPersonality();
  setTraits({ curious: 0.95, calm: 0.2, invalid_name: "x" });
  let p = getPersonality();
  assert.equal(p.traits.curious, 0.95);
  assert.equal(p.traits.calm, 0.2);
  assert.equal(p.traits.invalid_name, undefined);

  assert.equal(removeTrait("curious"), true);
  p = getPersonality();
  assert.equal(p.traits.curious, undefined);
  assert.equal(removeTrait("curious"), false);
});

test("personality: explicit preferences can be removed by value", () => {
  resetPersonality();
  applyExplicitPreference({ type: "like", value: "Jazz" });
  assert.ok(getPersonality().likes.includes("jazz"));

  assert.equal(removePreference("Jazz"), true);
  assert.equal(getPersonality().likes.includes("jazz"), false);

  applyExplicitPreference({ type: "dislike", value: "barulho" });
  assert.ok(getPersonality().dislikes.includes("barulho"));
  assert.equal(removePreference("barulho"), true);
  assert.equal(getPersonality().dislikes.includes("barulho"), false);
});
