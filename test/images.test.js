import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createGateToken } from "../server/gate.js";
import {
  createImageApiRouter, createImagePageRouter
} from "../server/images/routes.js";
import { deleteImage, imagePath } from "../server/images/tempStore.js";

function makeApp({ generator, config, verifyToken, diagnoseAccess } = {}) {
  const app = express();
  app.set("view engine", "ejs");
  app.set("views", "client/views");
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.headers["x-account"] === "1") {
      req.account = { user: { _id: "u1", emailVerified: true, name: "User", email: "u@example.com" } };
    }
    next();
  });
  app.use("/api/images", createImageApiRouter({ generator, config, verifyToken, diagnoseAccess }));
  app.use("/app/images", createImagePageRouter({ config }));
  return app;
}

const gateCookie = () => `luna_gate=${createGateToken()}`;
const fakeConfig = () => ({ configured: true, model: "test-image-model" });

test("images: API e página exigem o admin do gate", async () => {
  const app = makeApp({
    config: fakeConfig,
    verifyToken: async () => ({
      configured: true,
      status: 200,
      success: true,
      tokenStatus: "active",
      accountIdPresent: true
    }),
    diagnoseAccess: async () => ({
      configured: true,
      accountIdLength: 32,
      token: { status: 200, success: true, code: null, message: null },
      account: { status: 200, success: true, code: null, message: null },
      workersAi: { status: 200, success: true, code: null, message: null }
    })
  });

  const accountApi = await request(app).get("/api/images/config").set("x-account", "1");
  assert.equal(accountApi.status, 403);

  const gateApi = await request(app).get("/api/images/config").set("Cookie", gateCookie());
  assert.equal(gateApi.status, 200);
  assert.equal(gateApi.body.configured, true);

  const diagnostic = await request(app)
    .get("/api/images/diagnose")
    .set("Cookie", gateCookie());
  assert.equal(diagnostic.status, 200);
  assert.equal(diagnostic.body.success, true);

  const access = await request(app)
    .get("/api/images/diagnose/access")
    .set("Cookie", gateCookie());
  assert.equal(access.status, 200);
  assert.equal(access.body.success, true);

  const accountPage = await request(app).get("/app/images").set("x-account", "1");
  assert.equal(accountPage.status, 403);
  assert.match(accountPage.text, /Acesso restrito/);

  const gatePage = await request(app).get("/app/images").set("Cookie", gateCookie());
  assert.equal(gatePage.status, 200);
  assert.match(gatePage.text, /Estúdio de Imagens/);
});

test("images: gera uma imagem e serve o arquivo temporário", async () => {
  const buffer = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const generator = async ({ prompt, steps }) => ({
    buffer,
    contentType: "image/jpeg",
    model: "test-image-model",
    steps
  });
  const app = makeApp({ generator, config: fakeConfig });

  const generated = await request(app)
    .post("/api/images/generate")
    .set("Cookie", gateCookie())
    .send({ prompt: "um robô azul", steps: 4 });

  assert.equal(generated.status, 200);
  assert.equal(generated.body.success, true);
  assert.match(generated.body.image.url, /^\/api\/images\//);

  const id = generated.body.image.id;
  const file = await imagePath(id);
  assert.ok(file);

  const served = await request(app)
    .get(`/api/images/${id}`)
    .set("Cookie", gateCookie());

  assert.equal(served.status, 200);
  assert.match(served.headers["content-type"], /image\/jpeg/);
  assert.deepEqual(served.body, buffer);

  const listed = await request(app)
    .get("/api/images")
    .set("Cookie", gateCookie());
  assert.equal(listed.status, 200);
  assert.equal(listed.body.images.length, 1);
  assert.equal(listed.body.images[0].id, id);
  assert.equal(listed.body.images[0].prompt, "um robô azul");

  const removed = await request(app)
    .delete(`/api/images/${id}`)
    .set("Cookie", gateCookie());
  assert.equal(removed.status, 200);

  const afterDelete = await request(app)
    .get(`/api/images/${id}`)
    .set("Cookie", gateCookie());
  assert.equal(afterDelete.status, 404);

  const listedAfterDelete = await request(app)
    .get("/api/images")
    .set("Cookie", gateCookie());
  assert.equal(listedAfterDelete.body.images.length, 0);

  await deleteImage(id);
});

test("images: valida prompt vazio e erro de configuração", async () => {
  const app = makeApp({
    generator: async () => {
      const error = new Error("Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no ambiente.");
      error.status = 503;
      throw error;
    },
    config: fakeConfig
  });

  const empty = await request(app)
    .post("/api/images/generate")
    .set("Cookie", gateCookie())
    .send({ prompt: "" });
  assert.equal(empty.status, 400);

  const missing = await request(app)
    .post("/api/images/generate")
    .set("Cookie", gateCookie())
    .send({ prompt: "teste" });
  assert.equal(missing.status, 503);
  assert.match(missing.body.error, /CLOUDFLARE_ACCOUNT_ID/);
});
