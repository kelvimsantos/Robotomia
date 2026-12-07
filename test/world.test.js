import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeLocation } from "../server/pets/world.js";

test("world: accepts a position inside a known map", () => {
  assert.deepEqual(sanitizeLocation({ map: "vila", x: 800.4, y: 600.6 }), { map: "vila", x: 800, y: 601 });
});

test("world: rejects unknown maps and out-of-bounds positions", () => {
  assert.throws(() => sanitizeLocation({ map: "marte", x: 10, y: 10 }), /Área inválida/);
  assert.throws(() => sanitizeLocation({ map: "vila", x: 0, y: 10 }), /fora do mapa/);
  assert.throws(() => sanitizeLocation({ map: "vila", x: 10, y: 99999 }), /fora do mapa/);
  assert.throws(() => sanitizeLocation({ map: "vila", x: "x", y: 10 }), /Posição inválida/);
});
