import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSketchfabRef,
  pickDownloadAsset,
  importSketchfabModel
} from "../server/core/sketchfab.js";
import { MAX_BODY_BYTES } from "../server/memory/bodyModel.js";

const UID = "0123456789abcdef0123456789abcdef";

function response({ ok = true, status = 200, json = null, buffer = null, headers = {} } = {}) {
  return {
    ok,
    status,
    headers: { get: (key) => headers[String(key).toLowerCase()] ?? null },
    json: async () => json,
    arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
  };
}

test("Sketchfab reference accepts URL, slug URL and raw UID", () => {
  assert.equal(parseSketchfabRef(UID), UID);
  assert.equal(parseSketchfabRef(`https://sketchfab.com/models/${UID}`), UID);
  assert.equal(parseSketchfabRef(`https://sketchfab.com/3d-models/luna-${UID}`), UID);
  assert.equal(parseSketchfabRef(`https://sketchfab.com/3d-models/luna-${UID}?utm=1`), UID);
});

test("Sketchfab reference rejects other domains and links without UID", () => {
  assert.throws(() => parseSketchfabRef("https://example.com/models/abc"), /sketchfab\.com/);
  assert.throws(() => parseSketchfabRef("https://sketchfab.com/3d-models/luna"), /UID/);
  assert.throws(() => parseSketchfabRef(""), /Informe/);
});

test("Sketchfab download prefers GLB and falls back to GLTF", () => {
  assert.deepEqual(
    pickDownloadAsset({ glb: { url: "https://x/a.glb", size: 10 }, gltf: { url: "https://x/a.gltf" } }),
    { format: "glb", url: "https://x/a.glb", size: 10 }
  );
  assert.equal(pickDownloadAsset({ gltf: { url: "https://x/a.gltf" } }).format, "gltf");
  assert.throws(() => pickDownloadAsset({ source: { url: "https://x/a.zip" } }), /GLB\/GLTF/);
});

test("Sketchfab import downloads GLB and saves the active model", async () => {
  const glb = Buffer.concat([Buffer.from("glTF"), Buffer.from([2, 0, 0, 0])]);
  let saved = null;
  const fetchImpl = async (url) => {
    if (url.endsWith(`/models/${UID}`)) {
      return response({ json: {
        name: "Luna",
        isDownloadable: true,
        user: { displayName: "Dev" },
        license: { label: "CC BY" },
        viewerUrl: "https://sketchfab.com/3d-models/luna"
      } });
    }
    if (url.endsWith(`/models/${UID}/download`)) {
      return response({ json: { glb: { url: "https://media.sketchfab.com/luna.glb", size: glb.length } } });
    }
    return response({ buffer: glb, headers: { "content-length": String(glb.length) } });
  };

  const result = await importSketchfabModel({
    input: `https://sketchfab.com/3d-models/luna-${UID}`,
    animation: "feliz",
    token: "token",
    fetchImpl,
    saveModel: async (args) => {
      saved = args;
      return { name: args.name, format: args.format, size: args.size, animation: args.animation };
    }
  });

  assert.equal(saved.format, "glb");
  assert.equal(saved.animation, "feliz");
  assert.deepEqual(Buffer.from(saved.data), glb);
  assert.equal(result.model.name, "Luna");
  assert.equal(result.source.author, "Dev");
  assert.equal(result.source.license, "CC BY");
});

test("Sketchfab import blocks non-downloadable models, missing token and oversized files", async () => {
  await assert.rejects(
    importSketchfabModel({ input: UID, token: "token", fetchImpl: async () => response({ json: { isDownloadable: false } }) }),
    /não liberou o download/
  );

  await assert.rejects(
    importSketchfabModel({ input: UID, token: "", fetchImpl: async () => response({}) }),
    /SKETCHFAB_API_TOKEN/
  );

  await assert.rejects(
    importSketchfabModel({
      input: UID,
      token: "token",
      fetchImpl: async (url) => {
        if (url.endsWith(`/models/${UID}`)) return response({ json: { isDownloadable: true, name: "Luna" } });
        return response({ json: { glb: { url: "https://media.sketchfab.com/big.glb", size: MAX_BODY_BYTES + 1 } } });
      }
    }),
    /maior que/
  );
});
