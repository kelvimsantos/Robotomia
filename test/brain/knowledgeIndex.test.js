import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createKnowledgeIndex, addTopic, getAnswer, DEFAULT_INDEX_FILE
} from "../../src/brain/knowledgeIndex.js";

function tempIndex(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "robotomia-brain-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const filePath = path.join(dir, "knowledgeIndex.json");
  return { filePath, index: createKnowledgeIndex({ filePath }) };
}

test("knowledgeIndex: getAnswer finds the answer by the main key", (t) => {
  const { index } = tempIndex(t);
  index.addTopic("Música", "Música é a arte dos sons.", ["jazz", "blues"]);

  assert.equal(index.getAnswer("musica"), "Música é a arte dos sons.");
  assert.equal(index.getAnswer("MÚSICA!"), "Música é a arte dos sons.");
  assert.equal(index.getAnswer("  Música  "), "Música é a arte dos sons.");
});

test("knowledgeIndex: getAnswer finds the answer by a related key (synonym)", (t) => {
  const { index } = tempIndex(t);
  index.addTopic("Música", "Música é a arte dos sons.", ["jazz", "blues"]);

  assert.equal(index.getAnswer("jazz"), "Música é a arte dos sons.");
  assert.equal(index.getAnswer("Blues"), "Música é a arte dos sons.");
  assert.equal(index.getAnswer("JAZZ"), "Música é a arte dos sons.");
});

test("knowledgeIndex: getAnswer returns null for an unknown or invalid topic", (t) => {
  const { index } = tempIndex(t);
  index.addTopic("Música", "Música é a arte dos sons.", ["jazz"]);

  assert.equal(index.getAnswer("culinária"), null);
  assert.equal(index.getAnswer(""), null);
  assert.equal(index.getAnswer(null), null);
});

test("knowledgeIndex: addTopic persists the index to a JSON file", (t) => {
  const { filePath, index } = tempIndex(t);
  index.addTopic("Música", "Música é a arte dos sons.", ["jazz", "Blues"]);

  assert.equal(fs.existsSync(filePath), true);
  const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
  assert.equal(saved.topics.musica.answer, "Música é a arte dos sons.");
  assert.equal(saved.topics.musica.topic, "Música");
  assert.deepEqual(saved.topics.musica.relatedKeys, ["jazz", "blues"]);
  assert.equal(saved.keys.musica, "musica");
  assert.equal(saved.keys.jazz, "musica");
  assert.equal(saved.keys.blues, "musica");
});

test("knowledgeIndex: addTopic updates the in-memory dictionary and merges related keys", (t) => {
  const { filePath, index } = tempIndex(t);
  index.addTopic("Música", "Primeira definição.", ["jazz"]);

  const updated = index.addTopic("musica", "Segunda definição.", ["blues", "jazz"]);

  assert.equal(index.getAnswer("musica"), "Segunda definição.");
  assert.equal(index.getAnswer("jazz"), "Segunda definição.");
  assert.equal(index.getAnswer("blues"), "Segunda definição.");
  assert.deepEqual(updated.relatedKeys, ["jazz", "blues"]);
  assert.deepEqual(index.getTopics(), ["musica"]);

  const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
  assert.equal(saved.topics.musica.answer, "Segunda definição.");
  assert.deepEqual(saved.topics.musica.relatedKeys, ["jazz", "blues"]);
});

test("knowledgeIndex: a new instance loads the persisted JSON", (t) => {
  const { filePath, index } = tempIndex(t);
  index.addTopic("Programação", "Programação é escrever instruções.", ["código", "software"]);

  const reloaded = createKnowledgeIndex({ filePath });
  assert.equal(reloaded.getAnswer("programacao"), "Programação é escrever instruções.");
  assert.equal(reloaded.getAnswer("codigo"), "Programação é escrever instruções.");
  assert.equal(reloaded.getAnswer("software"), "Programação é escrever instruções.");
});

test("knowledgeIndex: the main key wins over a related key of another topic", (t) => {
  const { index } = tempIndex(t);
  index.addTopic("Jazz", "Jazz é um gênero musical.", ["musica"]);
  index.addTopic("Música", "Música é a arte dos sons.", ["jazz"]);

  assert.equal(index.getAnswer("musica"), "Música é a arte dos sons.");
  assert.equal(index.getAnswer("jazz"), "Jazz é um gênero musical.");
});

test("knowledgeIndex: pendingRelatedKeys lists what the robot can learn next", (t) => {
  const { index } = tempIndex(t);
  index.addTopic("Música", "Música é a arte dos sons.", ["jazz", "blues"]);
  index.addTopic("Jazz", "Jazz é um gênero musical.", ["improviso"]);

  assert.deepEqual(index.pendingRelatedKeys("musica"), ["blues"]);
  assert.deepEqual(index.pendingRelatedKeys("desconhecido"), []);
});

test("knowledgeIndex: addTopic rejects empty topics and answers", (t) => {
  const { index } = tempIndex(t);

  assert.throws(() => index.addTopic("", "resposta"), TypeError);
  assert.throws(() => index.addTopic("tema", "   "), TypeError);
  assert.throws(() => index.addTopic("tema", null), TypeError);
  assert.equal(fs.existsSync(index.filePath), false);
});

test("knowledgeIndex: module-level helpers use the default index without writing on read", () => {
  assert.equal(getAnswer("assunto-que-nao-foi-aprendido-xyz"), null);
  assert.equal(path.basename(DEFAULT_INDEX_FILE), "knowledgeIndex.json");
  assert.equal(typeof addTopic, "function");
});
