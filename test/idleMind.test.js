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

test("idleMind: usa lembrança recente para perguntar sobre tópico aprendido", () => {
  const thought = buildIdleThought({
    mood: { happiness: 80, stress: 10, emotion: "JOY" },
    personality,
    knownTopics: [{ topic: "jazz", likeness: 80, interactions: 3, messages: 4 }],
    recent: [{
      topics: ["jazz"],
      user: "Eu comecei a ouvir jazz por causa do meu avô, que tinha discos antigos."
    }],
    lastTopics: [],
    lastIntents: ["observacao", "pergunta", "sugestao"],
    random: () => 0
  });
  assert.equal(thought.intent, "memoria");
  assert.match(thought.reply, /jazz/);
  assert.match(thought.reply, /meu avô/);
});

test("idleMind: evita repetir a mesma frase quando recebe as últimas falas", () => {
  const first = buildIdleReply({
    topic: "jazz",
    related: "cinema",
    intent: "observacao",
    random: () => 0
  });
  const second = buildIdleReply({
    topic: "jazz",
    related: "cinema",
    intent: "observacao",
    lastReplies: [first],
    random: () => 0
  });
  assert.notEqual(second, first);
  assert.match(second, /jazz/);
});

test("idleMind: alterna para pergunta quando outras intenções foram usadas", () => {
  const thought = buildIdleThought({
    mood: { happiness: 80, stress: 10, emotion: "JOY" },
    personality,
    knownTopics: [{ topic: "jazz", likeness: 80, interactions: 3 }],
    recent: [],
    lastTopics: [],
    lastIntents: ["observacao", "sugestao", "memoria"],
    random: () => 0
  });
  assert.equal(thought.intent, "pergunta");
  assert.match(thought.reply, /jazz/);
});

test("idleMind: usa tópico recente quando ainda não há tópicos aprendidos", () => {
  const choice = chooseIdleTopic({
    mood: { happiness: 80, stress: 10, emotion: "JOY" },
    personality: { likes: [], dislikes: [] },
    knownTopics: [],
    recent: [{ topics: ["jazz"], user: "Eu adoro jazz." }],
    lastTopics: []
  });
  assert.equal(choice.topic, "jazz");
});

test("idleMind: não usa saudação genérica como lembrança", () => {
  const thought = buildIdleThought({
    mood: { happiness: 80, stress: 10, emotion: "JOY" },
    personality,
    knownTopics: [{ topic: "jazz", likeness: 80, interactions: 3 }],
    recent: [{ topics: ["jazz"], user: "Oi, tudo bem?" }],
    lastTopics: [],
    lastIntents: ["observacao", "pergunta", "sugestao"],
    random: () => 0
  });
  assert.notEqual(thought.intent, "memoria");
  assert.doesNotMatch(thought.reply, /Oi, tudo bem/);
});
