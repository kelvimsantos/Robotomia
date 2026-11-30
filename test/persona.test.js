import test from "node:test";
import assert from "node:assert/strict";
import { resolvePersona, personaPromptSection } from "../server/core/persona.js";

test("persona follows the dominant subject category", () => {
  assert.equal(resolvePersona({ text: "vamos falar de programação" }).id, "tecnologia");
  assert.equal(resolvePersona({ topics: ["música", "música", "projetos"] }).id, "música");
  assert.equal(resolvePersona({ text: "um assunto qualquer" }).id, "geral");
});

test("persona is accent-insensitive", () => {
  assert.equal(resolvePersona({ text: "quero ouvir musica" }).id, "música");
  assert.equal(resolvePersona({ text: "falamos de emocoes" }).id, "emoções");
});

test("persona prompt section carries the tone", () => {
  const section = personaPromptSection(resolvePersona({ text: "receita de bolo" }));
  assert.match(section, /MODO DE CONVERSA \(sensorial\)/);
});
