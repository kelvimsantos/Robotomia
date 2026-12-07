import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createAccountRouter } from "../server/account/routes.js";
import { AccountUser, Workspace, AccountSession } from "../server/account/models.js";
import { Pet, BattleChallenge, Battle } from "../server/pets/model.js";
import { createGateToken } from "../server/gate.js";
import { decryptSecret } from "../server/account/crypto.js";
import { outbox } from "../server/account/mailer.js";
import { disposeAllTenantRuntimes } from "../server/tenant/runtime.js";
import { clearPresence } from "../server/pets/presence.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mongo;
let app;

before(async () => {
  process.env.APP_ENCRYPTION_KEY = "integration-test-key";
  process.env.NODE_ENV = "test";
  process.env.APP_URL = "http://localhost:3000";
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = express();
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "../client/views"));
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(createAccountRouter());
});

beforeEach(async () => {
  outbox.length = 0;
  clearPresence();
  await Promise.all([
    AccountUser.deleteMany({}),
    Workspace.deleteMany({}),
    AccountSession.deleteMany({}),
    Pet.deleteMany({}),
    BattleChallenge.deleteMany({}),
    Battle.deleteMany({})
  ]);
});

after(async () => {
  await disposeAllTenantRuntimes();
  await mongoose.disconnect();
  await mongo.stop();
});

async function registerVerified(agent, email, password = "senha-segura-123") {
  const register = await agent.post("/register").type("form").send({
    name: "Luna Teste",
    email,
    password
  });
  assert.equal(register.status, 302);
  const entry = outbox.at(-1);
  assert.equal(entry.to, email);
  const verify = await agent.post("/verify").type("form").send({
    email,
    code: entry.meta.code
  });
  assert.equal(verify.status, 302);
  assert.equal(verify.headers.location, "/app");
}

test("registers, requires e-mail confirmation and opens the instance", async () => {
  const agent = request.agent(app);
  const register = await agent.post("/register").type("form").send({
    name: "Luna Teste",
    email: "luna@example.com",
    password: "senha-segura-123"
  });
  assert.equal(register.status, 302);
  assert.match(register.headers.location, /^\/verify\?email=/);

  const blocked = await agent.get("/app");
  assert.equal(blocked.status, 302);
  assert.match(blocked.headers.location, /^\/verify/);

  const apiBlocked = await agent.get("/api/account");
  assert.equal(apiBlocked.status, 403);
  assert.equal(apiBlocked.body.needsVerification, true);

  const entry = outbox.at(-1);
  assert.equal(entry.to, "luna@example.com");
  assert.match(entry.subject, /Confirme sua conta/);
  assert.match(entry.meta.code, /^\d{6}$/);

  const verify = await agent.post("/verify").type("form").send({
    email: "luna@example.com",
    code: entry.meta.code
  });
  assert.equal(verify.status, 302);
  assert.equal(verify.headers.location, "/app");

  const page = await agent.get("/app");
  assert.equal(page.status, 200);
  assert.match(page.text, /Sua instância/);
  assert.match(page.text, /Cérebro de IA/);
  assert.match(page.text, /Banco Mongo/);
  assert.match(page.text, /Personalidade/);

  const me = await agent.get("/api/auth/me");
  assert.equal(me.status, 200);
  assert.equal(me.body.account.emailVerified, true);

  const logout = await agent.post("/logout");
  assert.equal(logout.status, 302);
  const afterLogout = await agent.get("/app");
  assert.equal(afterLogout.status, 302);
  assert.equal(afterLogout.headers.location, "/login");
});

test("stores AI and Mongo credentials encrypted and never returns the full values", async () => {
  const agent = request.agent(app);
  await registerVerified(agent, "secret@example.com");

  const ai = await agent.put("/api/account/ai").send({
    provider: "groq",
    model: "openai/gpt-oss-120b",
    apiKey: "gsk_super_secret_1234"
  });
  assert.equal(ai.status, 200);
  assert.equal(ai.body.workspace.ai.keyLast4, "••••1234");
  assert.equal(JSON.stringify(ai.body).includes("gsk_super_secret_1234"), false);

  const user = await AccountUser.findOne({ email: "secret@example.com" });
  let workspace = await Workspace.findOne({ ownerId: user._id });
  assert.notEqual(workspace.ai.keyEncrypted, "gsk_super_secret_1234");
  assert.equal(decryptSecret(workspace.ai.keyEncrypted), "gsk_super_secret_1234");

  const mongoUri = "mongodb://127.0.0.1:27017/luna_secret";
  const mongoRes = await agent.put("/api/account/mongo").send({ uri: mongoUri });
  assert.equal(mongoRes.status, 200);
  assert.equal(mongoRes.body.workspace.mongo.database, "luna_secret");
  assert.equal(JSON.stringify(mongoRes.body).includes(mongoUri), false);

  workspace = await Workspace.findOne({ ownerId: user._id });
  assert.notEqual(workspace.mongo.uriEncrypted, mongoUri);
  assert.equal(decryptSecret(workspace.mongo.uriEncrypted), mongoUri);

  const keep = await agent.put("/api/account/mongo").send({ uri: "" });
  assert.equal(keep.status, 200);
  workspace = await Workspace.findOne({ ownerId: user._id });
  assert.equal(decryptSecret(workspace.mongo.uriEncrypted), mongoUri);
});

test("saves privacy choices and rejects invalid credentials", async () => {
  const agent = request.agent(app);
  await registerVerified(agent, "privacy@example.com");

  const consent = await agent.put("/api/account/consent").send({
    storeConversations: true,
    useForMemory: false,
    useForTraining: false,
    retentionDays: 90
  });
  assert.equal(consent.status, 200);
  assert.equal(consent.body.workspace.consent.useForMemory, false);
  assert.equal(consent.body.workspace.consent.retentionDays, 90);

  const invalidAi = await agent.put("/api/account/ai").send({
    provider: "inexistente",
    model: "x",
    apiKey: "k"
  });
  assert.equal(invalidAi.status, 400);

  const invalidMongo = await agent.put("/api/account/mongo").send({ uri: "http://localhost/db" });
  assert.equal(invalidMongo.status, 400);
});

test("rejects duplicate accounts and protects the account API", async () => {
  const first = request.agent(app);
  const payload = { email: "dup@example.com", password: "senha-segura-123" };
  const created = await first.post("/register").type("form").send(payload);
  assert.equal(created.status, 302);

  const second = request.agent(app);
  const duplicate = await second.post("/register").type("form").send(payload);
  assert.ok([400, 409].includes(duplicate.status));
  assert.match(duplicate.text, /Já existe uma conta/);

  const anonymous = await request(app).get("/api/account");
  assert.equal(anonymous.status, 401);
});

test("tenant chat uses the account workspace and exposes its isolated state", async () => {
  const agent = request.agent(app);
  await registerVerified(agent, "tenant-chat@example.com");

  const ai = await agent.put("/api/account/ai").send({
    provider: "groq",
    model: "openai/gpt-oss-120b",
    apiKey: "gsk_tenant_chat"
  });
  assert.equal(ai.status, 200);

  const tenantDb = `${mongo.getUri().replace(/\/$/, "")}/tenant_route_chat`;
  const mongoRes = await agent.put("/api/account/mongo").send({ uri: tenantDb });
  assert.equal(mongoRes.status, 200);

  const page = await agent.get("/app/chat");
  assert.equal(page.status, 200);
  assert.match(page.text, /Conversa isolada/);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [{
        message: {
          content: JSON.stringify({
            reply: "oi, eu sou sua luna",
            emotion: "JOY",
            delta: { happiness: 3, stress: -1, energy: 1 },
            memoryNote: "primeira conversa",
            preference: { type: "like", value: "conversar" }
          })
        }
      }]
    })
  });
  try {
    const chat = await agent.post("/api/tenant/chat").send({ message: "oi" });
    assert.equal(chat.status, 200);
    assert.equal(chat.body.reply, "oi, eu sou sua luna");
    assert.equal(chat.body.persistent, true);
    assert.equal(chat.body.offline, false);

    const state = await agent.get("/api/tenant/state");
    assert.equal(state.status, 200);
    assert.equal(state.body.aiConfigured, true);
    assert.equal(state.body.mongoConfigured, true);
    assert.ok(state.body.state.personality.likes.includes("conversar"));
    assert.equal(state.body.state.memoryNotes.length, 1);

    const personality = await agent.put("/api/tenant/personality").send({
      likes: ["jazz", "cinema", "chuva"],
      dislikes: ["mentira", "barulho"],
      traits: { curious: 0.9 }
    });
    assert.equal(personality.status, 200);
    assert.ok(personality.body.state.personality.likes.includes("jazz"));
    assert.ok(personality.body.state.personality.likes.includes("cinema"));
    assert.ok(personality.body.state.personality.likes.includes("chuva"));
    assert.equal(personality.body.state.personality.traits.curious, 0.9);

    const updated = await agent.get("/api/tenant/state");
    assert.equal(updated.status, 200);
    assert.ok(updated.body.state.personality.dislikes.includes("mentira"));
    assert.ok(updated.body.state.personality.dislikes.includes("barulho"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("resets the password with an e-mail link and invalidates old sessions", async () => {
  const agent = request.agent(app);
  await registerVerified(agent, "reset@example.com", "senha-antiga-123");
  await agent.post("/logout");

  const forgot = await agent.post("/forgot-password").type("form").send({ email: "reset@example.com" });
  assert.equal(forgot.status, 200);
  const reset = outbox.at(-1);
  assert.equal(reset.meta.type, "reset");
  assert.match(reset.meta.token, /.+/);

  const page = await agent.get(`/reset-password?token=${reset.meta.token}`);
  assert.equal(page.status, 200);
  assert.match(page.text, /Criar nova senha/);

  const changed = await agent.post("/reset-password").type("form").send({
    token: reset.meta.token,
    password: "senha-nova-123",
    confirmPassword: "senha-nova-123"
  });
  assert.equal(changed.status, 302);
  assert.match(changed.headers.location, /^\/login\?notice=/);

  const oldAgain = await agent.post("/login").type("form").send({
    email: "reset@example.com",
    password: "senha-antiga-123"
  });
  assert.equal(oldAgain.status, 401);

  const newLogin = await agent.post("/login").type("form").send({
    email: "reset@example.com",
    password: "senha-nova-123"
  });
  assert.equal(newLogin.status, 302);
  assert.equal(newLogin.headers.location, "/app");
});

test("creates a RoboPet, runs actions and battles an NPC", async () => {
  const agent = request.agent(app);
  await registerVerified(agent, "pet@example.com");

  const page = await agent.get("/pets");
  assert.equal(page.status, 200);
  assert.match(page.text, /Crie seu RoboPet/);

  const created = await agent.post("/api/pets").send({ name: "Bolt", element: "electric" });
  assert.equal(created.status, 201);
  assert.equal(created.body.pet.name, "Bolt");
  assert.equal(created.body.pet.level, 1);

  const petPage = await agent.get("/pets");
  assert.equal(petPage.status, 200);
  assert.match(petPage.text, /Alimentar/);
  assert.match(petPage.text, /Batalhar contra NPC/);
  assert.match(petPage.text, /window.__PET__/);

  const fed = await agent.post("/api/pets/action").send({ action: "feed" });
  assert.equal(fed.status, 200);
  assert.ok(fed.body.pet.stats.hunger >= 70);

  const battle = await agent.post("/api/pets/battle").send({});
  assert.equal(battle.status, 200);
  assert.ok(["pet", "npc", "draw"].includes(battle.body.result.winner));
  assert.ok(battle.body.result.log.length > 0);

  const again = await agent.post("/api/pets/battle").send({});
  assert.equal(again.status, 429);
  assert.equal(again.body.success, false);

  const me = await agent.get("/api/pets/me");
  assert.equal(me.status, 200);
  assert.equal(me.body.pet.name, "Bolt");
});

test("two accounts create an online challenge and resolve a server-side battle", async () => {
  const agentA = request.agent(app);
  const agentB = request.agent(app);
  await registerVerified(agentA, "arena-a@example.com");
  await registerVerified(agentB, "arena-b@example.com");

  assert.equal((await agentA.post("/api/pets").send({ name: "Aria", element: "fire" })).status, 201);
  assert.equal((await agentB.post("/api/pets").send({ name: "Bore", element: "ice" })).status, 201);

  const presenceA = await agentA.post("/api/pets/presence").send({ map: "vila", x: 800, y: 500 });
  assert.equal(presenceA.status, 200);
  assert.equal(presenceA.body.others.length, 0);

  const presenceB = await agentB.post("/api/pets/presence").send({ map: "vila", x: 900, y: 500 });
  assert.equal(presenceB.status, 200);
  assert.equal(presenceB.body.others[0].name, "Aria");

  const presenceA2 = await agentA.post("/api/pets/presence").send({ map: "vila", x: 810, y: 500 });
  assert.equal(presenceA2.status, 200);
  assert.equal(presenceA2.body.others[0].name, "Bore");

  const presenceGet = await agentB.get("/api/pets/presence?map=vila");
  assert.equal(presenceGet.status, 200);
  assert.equal(presenceGet.body.others[0].name, "Aria");

  const presenceInvalid = await agentA.post("/api/pets/presence").send({ map: "marte", x: 1, y: 1 });
  assert.equal(presenceInvalid.status, 400);

  const created = await agentA.post("/api/pets/challenge").send({});
  assert.equal(created.status, 201);
  assert.match(created.body.challenge.code, /^[A-Z2-9]{6}$/);
  assert.match(created.body.challenge.qrDataUrl, /^data:image\/png;base64,/);

  const code = created.body.challenge.code;
  const lookup = await agentB.get(`/api/pets/challenge/${code}`);
  assert.equal(lookup.status, 200);
  assert.equal(lookup.body.challenge.challenger.name, "Aria");
  assert.equal(lookup.body.challenge.isOwn, false);

  const accepted = await agentB.post(`/api/pets/challenge/${code}/accept`).send({});
  assert.equal(accepted.status, 200);
  assert.ok(["challenger", "opponent", "draw"].includes(accepted.body.result.winner));
  assert.ok(accepted.body.result.log.length > 0);
  assert.equal(accepted.body.pet.name, "Bore");

  const again = await agentB.post(`/api/pets/challenge/${code}/accept`).send({});
  assert.equal(again.status, 409);

  const history = await agentA.get("/api/pets/battles");
  assert.equal(history.status, 200);
  assert.equal(history.body.battles.length, 1);
  assert.equal(history.body.battles[0].challenger, "Aria");

  const completed = await agentA.get(`/api/pets/challenge/${code}`);
  assert.equal(completed.status, 200);
  assert.equal(completed.body.challenge.status, "completed");
  assert.ok(completed.body.challenge.battle.log.length > 0);

  const own = await agentA.post("/api/pets/challenge").send({});
  assert.equal(own.status, 201);
  const ownAccept = await agentA.post(`/api/pets/challenge/${own.body.challenge.code}/accept`).send({});
  assert.equal(ownAccept.status, 400);
});

test("gate test user can create and use a pet without an account", async () => {
  const agent = request.agent(app);
  agent.set("Cookie", `luna_gate=${encodeURIComponent(createGateToken())}`);

  const page = await agent.get("/pets");
  assert.equal(page.status, 200);
  assert.match(page.text, /Crie seu RoboPet/);

  const created = await agent.post("/api/pets").send({ name: "Teste", element: "nature" });
  assert.equal(created.status, 201);
  assert.equal(created.body.pet.name, "Teste");

  const fed = await agent.post("/api/pets/action").send({ action: "feed" });
  assert.equal(fed.status, 200);

  const moved = await agent.post("/api/pets/location").send({ map: "floresta", x: 300, y: 400 });
  assert.equal(moved.status, 200);
  assert.deepEqual(moved.body.location, { map: "floresta", x: 300, y: 400 });

  const me = await agent.get("/api/pets/me");
  assert.equal(me.status, 200);
  assert.equal(me.body.pet.name, "Teste");
  assert.equal(me.body.pet.location.map, "floresta");

  const invalid = await agent.post("/api/pets/location").send({ map: "marte", x: 300, y: 400 });
  assert.equal(invalid.status, 400);
});
