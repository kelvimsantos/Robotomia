import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeLocation } from "../server/pets/world.js";

test("world: accepts a position inside a known map", () => {
  assert.deepEqual(sanitizeLocation({ map: "vila", x: 800.4, y: 600.6 }), { map: "vila", x: 800, y: 601 });
});

test("world: accepts interiors and rejects positions outside them", () => {
  assert.deepEqual(sanitizeLocation({ map: "casa", x: 400, y: 500 }), { map: "casa", x: 400, y: 500 });
  assert.deepEqual(sanitizeLocation({ map: "loja", x: 450, y: 520 }), { map: "loja", x: 450, y: 520 });
  assert.throws(() => sanitizeLocation({ map: "casa", x: 900, y: 500 }), /fora do mapa/);
});

test("world: rejects unknown maps and out-of-bounds positions", () => {
  assert.throws(() => sanitizeLocation({ map: "marte", x: 10, y: 10 }), /Área inválida/);
  assert.throws(() => sanitizeLocation({ map: "vila", x: 0, y: 10 }), /fora do mapa/);
  assert.throws(() => sanitizeLocation({ map: "vila", x: 10, y: 99999 }), /fora do mapa/);
  assert.throws(() => sanitizeLocation({ map: "vila", x: "x", y: 10 }), /Posição inválida/);
});
