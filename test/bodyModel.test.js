import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBodyUpload,
  bodyMime,
  BODY_ANIMATIONS,
  MAX_BODY_BYTES
} from "../server/memory/bodyModel.js";

const base64 = (buffer) => buffer.toString("base64");

test("body upload accepts STL and strips data URL prefix", () => {
  const stl = Buffer.from("solid luna\nendsolid luna");
  const parsed = parseBodyUpload({
    name: "  Luna  ",
    format: "stl",
    dataBase64: `data:model/stl;base64,${base64(stl)}`
  });
  assert.equal(parsed.name, "Luna");
  assert.equal(parsed.format, "stl");
  assert.equal(parsed.size, stl.length);
});

test("body upload validates GLB signature and GLTF JSON", () => {
  const glb = Buffer.concat([Buffer.from("glTF"), Buffer.from([2, 0, 0, 0])]);
  assert.equal(parseBodyUpload({ format: "glb", dataBase64: base64(glb) }).format, "glb");

  const gltf = Buffer.from(JSON.stringify({ asset: { version: "2.0" } }));
  assert.equal(parseBodyUpload({ format: "gltf", dataBase64: base64(gltf) }).format, "gltf");

  assert.throws(() => parseBodyUpload({ format: "glb", dataBase64: base64(Buffer.from("nope")) }), /GLB inválido/);
  assert.throws(() => parseBodyUpload({ format: "gltf", dataBase64: base64(Buffer.from("nope")) }), /GLTF inválido/);
});

test("body upload rejects invalid format, empty and oversized files", () => {
  assert.throws(() => parseBodyUpload({ format: "obj", dataBase64: "abc" }), /Formato inválido/);
  assert.throws(() => parseBodyUpload({ format: "stl", dataBase64: "" }), /Arquivo vazio/);
  assert.throws(() => parseBodyUpload({ format: "stl", dataBase64: base64(Buffer.alloc(MAX_BODY_BYTES + 1)) }), /maior que/);
});

test("body metadata helpers expose mime and animation catalog", () => {
  assert.equal(bodyMime("stl"), "model/stl");
  assert.equal(bodyMime("glb"), "model/gltf-binary");
  assert.deepEqual(BODY_ANIMATIONS, ["normal", "feliz", "triste", "andando", "brincando"]);
});
