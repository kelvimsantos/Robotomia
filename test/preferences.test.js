import test from "node:test";
import assert from "node:assert/strict";
import {
  mergePreference,
  selectPromoted,
  seedPreferencesFromLists,
  LIKE_THRESHOLD
} from "../server/core/preferences.js";

test("one positive signal does NOT promote a preference", () => {
  const prefs = mergePreference([], { value: "Música", delta: 1 });
  const { likes, dislikes } = selectPromoted(prefs);
  assert.deepEqual(likes, []);
  assert.deepEqual(dislikes, []);
  assert.equal(prefs[0].value, "música");
  assert.equal(prefs[0].evidence, 1);
});

test("two positive signals promote a like (and normalize the value)", () => {
  let prefs = mergePreference([], { value: "música", delta: 1 });
  prefs = mergePreference(prefs, { value: " Música ", delta: 1 });
  const { likes, dislikes } = selectPromoted(prefs);
  assert.deepEqual(likes, ["música"]);
  assert.deepEqual(dislikes, []);
  assert.equal(prefs[0].evidence, 2);
});

test("explicit preference promotes immediately and weighs more", () => {
  const prefs = mergePreference([], { value: "jazz", delta: 2, explicit: true });
  const { likes } = selectPromoted(prefs);
  assert.deepEqual(likes, ["jazz"]);
  assert.equal(prefs[0].explicit, true);
  assert.ok(prefs[0].score >= LIKE_THRESHOLD);
});

test("contradiction flips side instead of coexisting", () => {
  let prefs = mergePreference([], { value: "x", delta: 2, explicit: true });
  assert.deepEqual(selectPromoted(prefs).likes, ["x"]);

  prefs = mergePreference(prefs, { value: "x", delta: -2, explicit: true });
  let promoted = selectPromoted(prefs);
  assert.deepEqual(promoted.likes, []);
  assert.deepEqual(promoted.dislikes, []);

  prefs = mergePreference(prefs, { value: "x", delta: -2, explicit: true });
  promoted = selectPromoted(prefs);
  assert.deepEqual(promoted.likes, []);
  assert.deepEqual(promoted.dislikes, ["x"]);
});

test("cap keeps explicit preferences even when others score higher", () => {
  let prefs = [];
  for (let i = 0; i < 15; i += 1) {
    for (let j = 0; j < 5; j += 1) {
      prefs = mergePreference(prefs, { value: `t${i}`, delta: 1 });
    }
  }
  prefs = mergePreference(prefs, { value: "explicito", delta: 2, explicit: true });
  const { likes } = selectPromoted(prefs, { max: 3 });
  assert.equal(likes.length, 3);
  assert.ok(likes.includes("explicito"));
});

test("migration seeds preferences from legacy likes/dislikes", () => {
  const prefs = seedPreferencesFromLists(["a"], ["b"]);
  const { likes, dislikes } = selectPromoted(prefs);
  assert.deepEqual(likes, ["a"]);
  assert.deepEqual(dislikes, ["b"]);
});
