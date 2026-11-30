import test from "node:test";
import assert from "node:assert/strict";
import { buildDailySummary, toHighlight, composeDailySummary, describeMood, normalizeTopics } from "../server/memory/dailySummary.js";

test("daily summary: builds mood, metadata and highlights from aggregated stats", () => {
  const summary = buildDailySummary({
    date: "2026-01-02",
    count: 3,
    mood: { happiness: 61.4, stress: 22.6, energy: 70.5 },
    firstInteraction: new Date("2026-01-02T09:00:00Z"),
    lastInteraction: new Date("2026-01-02T21:00:00Z"),
    highlights: [{ user: "oi", bot: "olá", emotion: "JOY", createdAt: new Date("2026-01-02T10:00:00Z") }]
  });

  assert.equal(summary.date, "2026-01-02");
  assert.deepEqual(summary.moodSummary, { happiness: 61, stress: 23, energy: 71 });
  assert.equal(summary.metadata.interactionCount, 3);
  assert.equal(summary.highlights.length, 1);
  assert.equal(summary.highlights[0].emotionalImpact, "JOY");
  assert.ok(summary.highlights[0].timestamp instanceof Date);
  assert.deepEqual(summary.personalityChanges, { likesAdded: [], dislikesAdded: [] });
});

test("daily summary: missing stats fall back to zero instead of NaN", () => {
  const summary = buildDailySummary({ date: "2026-01-03" });
  assert.deepEqual(summary.moodSummary, { happiness: 0, stress: 0, energy: 0 });
  assert.equal(summary.metadata.interactionCount, 0);
  assert.deepEqual(summary.highlights, []);
});

test("daily summary: highlight truncates text and marks important moments", () => {
  const highlight = toHighlight({
    important: true,
    emotion: "SADNESS",
    user: "a".repeat(100),
    bot: "b".repeat(100),
    createdAt: new Date("2026-01-02T10:00:00Z")
  });

  assert.equal(highlight.type, "important");
  assert.equal(highlight.emotionalImpact, "SADNESS");
  assert.equal(highlight.content.length, 60 + " → ".length + 60);
});

test("daily summary: stores subjects and a natural sentence", () => {
  const summary = buildDailySummary({
    date: "2026-01-02",
    count: 2,
    mood: { happiness: 70, stress: 20, energy: 60 },
    topics: ["Música", "música", "projetos", "a"],
    highlights: []
  });

  assert.deepEqual(summary.topics, ["música", "projetos"]);
  assert.match(summary.summary, /Conversamos sobre música, projetos/);
  assert.match(summary.summary, /alegre/);
  assert.match(summary.summary, /2 momento/);
});

test("daily summary: describeMood prioritizes stress and low energy", () => {
  assert.equal(describeMood({ happiness: 80, stress: 70, energy: 80 }), "tensa");
  assert.equal(describeMood({ happiness: 80, stress: 10, energy: 20 }), "cansada");
  assert.equal(describeMood({ happiness: 80, stress: 10, energy: 80 }), "alegre");
  assert.equal(describeMood({ happiness: 20, stress: 10, energy: 80 }), "triste");
  assert.equal(describeMood({ happiness: 50, stress: 30, energy: 60 }), "tranquila");
});

test("daily summary: composeDailySummary mentions important moments", () => {
  const text = composeDailySummary({ topics: ["música"], mood: { happiness: 70 }, count: 5, importantCount: 2 });
  assert.match(text, /música/);
  assert.match(text, /2 marcante/);
});

test("daily summary: normalizeTopics dedupes, trims and limits", () => {
  const topics = normalizeTopics(["Ab", "ab", "  ", "musica", "musica", "bc", "c", "d", "e", "f", "g", "h"], 3);
  assert.deepEqual(topics, ["ab", "musica", "bc"]);
});
