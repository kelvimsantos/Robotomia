import test from "node:test";
import assert from "node:assert/strict";
import { buildDailySummary, toHighlight } from "../server/memory/dailySummary.js";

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
