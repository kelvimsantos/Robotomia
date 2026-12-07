import test from "node:test";
import assert from "node:assert/strict";
import {
  isBadMood, chooseIdleTopic, buildIdleReply, buildIdleThought
} from "../server/core/idleMind.js";

const personality = {
  likes: ["jazz", "cinema"],
  dislikes: ["mentira", "barulho"]
};

test("idleMind: good mood chooses a liked topic and a related recent topic", () => {
  const choice = chooseIdleTopic({
    mood: { happiness: 80, stress: 15, emotion: "JOY" },
    personality,
    knownTopics: [{ topic: "jazz", likeness: 80, interactions: 3 }],
    recent: [{ topics: ["cinema"] }],
    lastTopics: []
  });
  assert.equal(choice.kind, "like");
  assert.equal(choice.topic, "jazz");
  assert.equal(choice.related, "cinema");
});

test("idleMind: bad mood chooses a dislike that appeared recently", () => {
  const choice = chooseIdleTopic({
    mood: { happiness: 20, stress: 80, emotion: "ANGER" },
    personality,
    knownTopics: [{ topic: "jazz", likeness: 80, interactions: 3 }],
    recent: [{ topics: ["mentira", "trabalho"] }],
    lastTopics: []
  });
  assert.equal(choice.kind, "dislike");
  assert.equal(choice.topic, "mentira");
});

test("idleMind: avoids topics already used by the last rounds", () => {
  const choice = chooseIdleTopic({
    mood: { happiness: 80, stress: 15, emotion: "JOY" },
    personality,
    knownTopics: [
      { topic: "jazz", likeness: 90, interactions: 3 },
      { topic: "cinema", likeness: 70, interactions: 2 }
    ],
    recent: [],
    lastTopics: ["jazz"]
  });
  assert.equal(choice.topic, "cinema");
});

test("idleMind: returns null when there is nothing to talk about", () => {
  assert.equal(chooseIdleTopic({
    mood: { happiness: 80, stress: 10 },
    personality: { likes: [], dislikes: [] },
    knownTopics: [],
    recent: []
  }), null);
});

test("idleMind: reply fills the chosen topic and never leaks placeholders", () => {
  const reply = buildIdleReply({ topic: "jazz", related: "cinema", kind: "like", random: () => 0 });
  assert.match(reply, /jazz/);
  assert.doesNotMatch(reply, /\{topic\}|\{related\}/);

  const thought = buildIdleThought({
    mood: { happiness: 80, stress: 10, emotion: "JOY" },
    personality,
    knownTopics: [{ topic: "jazz", likeness: 80, interactions: 2 }],
    recent: [],
    lastTopics: []
  });
  assert.equal(thought.topic, "jazz");
  assert.ok(thought.reply.length > 0);
  assert.equal(thought.animation, "curiosa");
});

test("idleMind: classifies low happiness, high stress and negative emotions as bad mood", () => {
  assert.equal(isBadMood({ happiness: 30, stress: 10, emotion: "NEUTRAL" }), true);
  assert.equal(isBadMood({ happiness: 70, stress: 70, emotion: "NEUTRAL" }), true);
  assert.equal(isBadMood({ happiness: 70, stress: 10, emotion: "SADNESS" }), true);
  assert.equal(isBadMood({ happiness: 70, stress: 10, emotion: "JOY" }), false);
});
