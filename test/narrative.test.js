import test from "node:test";
import assert from "node:assert/strict";
import { buildSelfNarrative } from "../server/core/narrative.js";

test("self narrative summarizes identity, topics, likes and recent days", () => {
  const text = buildSelfNarrative({
    identity: { name: "Luna" },
    personality: {
      likes: ["música", "projetos"],
      knownTopics: [
        { topic: "projetos", interactions: 5 },
        { topic: "música", interactions: 2 }
      ]
    },
    dailyMemories: [{ date: "2026-01-01", summary: "Conversamos sobre música" }],
    experience: { totalHours: 12 }
  });

  assert.match(text, /Luna/);
  assert.match(text, /12h/);
  assert.match(text, /projetos/);
  assert.match(text, /música/);
  assert.match(text, /2026-01-01/);
  assert.match(text, /Conversamos sobre música/);
});

test("self narrative works with almost no history", () => {
  assert.equal(buildSelfNarrative({ identity: { name: "Luna" } }), "Você é Luna.");
});
