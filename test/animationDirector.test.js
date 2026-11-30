import test from "node:test";
import assert from "node:assert/strict";
import { chooseAnimation, normalizeAnimation, ANIMATIONS } from "../server/core/animationDirector.js";

test("animation follows explicit intent in the question", () => {
  assert.equal(chooseAnimation({ message: "vamos passear" }).name, "andando");
  assert.equal(chooseAnimation({ message: "vamos sair hoje" }).name, "andando");
  assert.equal(chooseAnimation({ message: "vamos brincar" }).name, "brincando");
  assert.equal(chooseAnimation({ message: "quero dançar" }).name, "brincando");
});

test("animation follows emotion in the question", () => {
  assert.equal(chooseAnimation({ message: "estou triste hoje" }).name, "triste");
  assert.equal(chooseAnimation({ message: "estou com dor" }).name, "triste");
  assert.equal(chooseAnimation({ message: "que notícia boa, amei" }).name, "feliz");
  assert.equal(chooseAnimation({ message: "adoro programar" }).name, "feliz");
  assert.equal(chooseAnimation({ message: "não estou bem" }).name, "triste");
  assert.equal(chooseAnimation({ message: "não gosto de barulho" }).name, "normal");
});

test("animation follows mood when the text is neutral", () => {
  assert.equal(chooseAnimation({ message: "oi", mood: { happiness: 40, stress: 80, energy: 50 } }).name, "triste");
  assert.equal(chooseAnimation({ message: "oi", mood: { happiness: 80, stress: 20, energy: 60 } }).name, "feliz");
  assert.equal(chooseAnimation({ message: "oi", mood: { happiness: 50, stress: 30, energy: 50 } }).name, "normal");
});

test("animation can come from the answer when the question is neutral", () => {
  const result = chooseAnimation({
    message: "e aí?",
    reply: "Que bom te ver!",
    mood: { happiness: 50, stress: 30, energy: 50 }
  });
  assert.equal(result.name, "feliz");
  assert.equal(result.source, "resposta");
});

test("AI-provided animation is validated against the catalog", () => {
  assert.equal(normalizeAnimation("FELIZ"), "feliz");
  assert.equal(normalizeAnimation("andando"), "andando");
  assert.equal(normalizeAnimation("correr"), null);
  assert.equal(normalizeAnimation(undefined), null);
});

test("animation catalog is the same used by the body", () => {
  assert.deepEqual(ANIMATIONS, ["normal", "feliz", "triste", "andando", "brincando"]);
});
