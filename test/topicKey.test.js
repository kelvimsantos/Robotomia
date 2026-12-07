import test from "node:test";
import assert from "node:assert/strict";
import { topicKey, topicKeys } from "../server/core/topicKey.js";

test("topicKey: folds case, accents and punctuation", () => {
  assert.equal(topicKey("  Música!  "), "musica");
  assert.equal(topicKey("Jazz & Blues"), "jazz blues");
  assert.equal(topicKey("AÇÃO"), "acao");
});

test("topicKeys: dedupes normalized values and respects the limit", () => {
  assert.deepEqual(topicKeys(["Música", "musica", "Jazz", "", "ação"]), ["musica", "jazz", "acao"]);
  assert.deepEqual(topicKeys(["a", "b", "c"], 2), ["a", "b"]);
});

test("topicKey: ignores empty or invalid input", () => {
  assert.equal(topicKey(null), "");
  assert.equal(topicKey("!!!"), "");
  assert.deepEqual(topicKeys(null), []);
});
