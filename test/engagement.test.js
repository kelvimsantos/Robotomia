import test from "node:test";
import assert from "node:assert/strict";
import { trackTopicEngagement, getKnownTopics } from "../server/core/robotState.js";

test("topic engagement counts messages and estimates time only inside a session", () => {
  const topic = `teste-engajamento-${Date.now()}`;
  const base = new Date("2026-01-01T10:00:00Z");

  const first = trackTopicEngagement(topic, base);
  assert.equal(first.messages, 1);
  assert.equal(first.estimatedMinutes, 0);

  const second = trackTopicEngagement(topic, new Date("2026-01-01T10:02:00Z"));
  assert.equal(second.messages, 2);
  assert.equal(second.estimatedMinutes, 2);

  const longGap = trackTopicEngagement(topic, new Date("2026-01-01T12:02:00Z"));
  assert.equal(longGap.messages, 3);
  assert.equal(longGap.estimatedMinutes, 2, "gap longo não vira tempo de conversa");

  const stored = getKnownTopics().find((t) => t.topic === topic);
  assert.equal(stored.messages, 3);
  assert.equal(stored.estimatedMinutes, 2);
});

test("topic engagement ignores empty topics", () => {
  assert.equal(trackTopicEngagement(""), null);
  assert.equal(trackTopicEngagement(null), null);
});
