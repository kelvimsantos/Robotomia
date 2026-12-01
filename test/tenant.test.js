import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import { encryptSecret } from "../server/account/crypto.js";
import {
  getTenantRuntime, disposeAllTenantRuntimes
} from "../server/tenant/runtime.js";
import { allowTenantChat, resetTenantChatLimit } from "../server/tenant/rateLimit.js";
import { buildTenantPrompt } from "../server/tenant/prompt.js";

process.env.APP_ENCRYPTION_KEY = "tenant-test-key";

let mongo;
let originalFetch;

before(async () => {
  originalFetch = globalThis.fetch;
  mongo = await MongoMemoryServer.create();
});

beforeEach(async () => {
  await disposeAllTenantRuntimes();
});

after(async () => {
  globalThis.fetch = originalFetch;
  await disposeAllTenantRuntimes();
  await mongo.stop();
});

function tenantUri(name) {
  return `${mongo.getUri().replace(/\/$/, "")}/${name}`;
}

function workspaceFor({ name, uri, key, updatedAt = new Date() }) {
  return {
    name,
    updatedAt,
    ai: {
      provider: "groq",
      model: "openai/gpt-oss-120b",
      baseUrl: "",
      keyEncrypted: key ? encryptSecret(key) : ""
    },
    mongo: { uriEncrypted: uri ? encryptSecret(uri) : "" },
    consent: { retentionDays: 30 }
  };
}

function fakeAiReply() {
  globalThis.fetch = async (_url, options) => {
    const prompt = JSON.parse(options.body).messages[0].content;
    const jazz = prompt.includes("jazz");
    return {
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              reply: jazz ? "jazz é bom demais" : "rock também tem seu valor",
              emotion: "JOY",
              delta: { happiness: 4, stress: -1, energy: 1 },
              memoryNote: jazz ? "gosta de jazz" : "gosta de rock",
              preference: { type: "like", value: jazz ? "jazz" : "rock" }
            })
          }
        }]
      })
    };
  };
}

test("two tenants keep separate state and databases", async () => {
  fakeAiReply();
  const workspaceA = workspaceFor({ name: "Luna A", uri: tenantUri("tenant_a"), key: "key-a" });
  const workspaceB = workspaceFor({ name: "Luna B", uri: tenantUri("tenant_b"), key: "key-b" });
  const a = await getTenantRuntime({
    user: { _id: "user-a", name: "Ana", email: "ana@example.com" },
    workspace: workspaceA
  });
  const b = await getTenantRuntime({
    user: { _id: "user-b", name: "Bia", email: "bia@example.com" },
    workspace: workspaceB
  });

  const replyA = await a.chat("eu gosto de jazz");
  const replyB = await b.chat("eu gosto de rock");

  assert.match(replyA.reply, /jazz/);
  assert.match(replyB.reply, /rock/);
  assert.equal(a.snapshot().persistent, true);
  assert.equal(b.snapshot().persistent, true);
  assert.ok(a.snapshot().personality.likes.includes("jazz"));
  assert.ok(!a.snapshot().personality.likes.includes("rock"));
  assert.ok(b.snapshot().personality.likes.includes("rock"));
  assert.ok(!b.snapshot().personality.likes.includes("jazz"));
  assert.equal(await a.store.count(), 1);
  assert.equal(await b.store.count(), 1);
  assert.equal(a.store.connection.db.databaseName, "tenant_a");
  assert.equal(b.store.connection.db.databaseName, "tenant_b");
});

test("tenant state and memory survive a runtime restart", async () => {
  fakeAiReply();
  const workspace = workspaceFor({ name: "Luna Persistente", uri: tenantUri("tenant_restart"), key: "key" });
  const user = { _id: "user-restart", name: "Carla", email: "carla@example.com" };

  const first = await getTenantRuntime({ user, workspace });
  await first.chat("eu gosto de jazz");
  assert.equal(await first.store.count(), 1);
  await disposeAllTenantRuntimes();

  const second = await getTenantRuntime({ user, workspace });
  assert.ok(second.snapshot().personality.likes.includes("jazz"));
  assert.equal(second.snapshot().memoryNotes.length, 1);
  assert.equal(await second.store.count(), 1);
});

test("personality can be edited manually and reaches the prompt", async () => {
  const runtime = await getTenantRuntime({
    user: { _id: "user-personality", name: "Bia" },
    workspace: workspaceFor({ name: "Luna", uri: tenantUri("tenant_personality") })
  });
  let state = await runtime.updatePersonality({
    likes: ["jazz", "cinema", "chuva", "Jazz"],
    dislikes: ["mentira", "barulho"],
    traits: { curious: 0.9 }
  });
  assert.ok(state.personality.likes.includes("jazz"));
  assert.ok(state.personality.likes.includes("cinema"));
  assert.ok(state.personality.likes.includes("chuva"));
  assert.equal(state.personality.likes.filter((item) => item.toLowerCase() === "jazz").length, 1);
  assert.ok(state.personality.dislikes.includes("mentira"));
  assert.ok(state.personality.dislikes.includes("barulho"));
  assert.equal(state.personality.traits.curious, 0.9);

  const { prompt } = buildTenantPrompt({
    state: runtime.state,
    recent: [],
    message: "oi",
    accountName: "Bia"
  });
  assert.match(prompt, /jazz/);
  assert.match(prompt, /curious=90%/);

  state = await runtime.updatePersonality({ removeLikes: ["jazz"], removeTraits: ["curious"] });
  assert.equal(state.personality.likes.includes("jazz"), false);
  assert.equal(state.personality.traits.curious, undefined);
});

test("consent off does not persist conversations or learn preferences", async () => {
  fakeAiReply();
  const workspace = workspaceFor({ name: "Luna Privada", uri: tenantUri("tenant_consent"), key: "key" });
  workspace.consent = { storeConversations: false, useForMemory: false, retentionDays: 30 };
  const runtime = await getTenantRuntime({
    user: { _id: "user-consent", name: "Fabi" },
    workspace
  });
  const result = await runtime.chat("eu gosto de jazz");
  assert.equal(result.stored, false);
  assert.equal(await runtime.store.count(), 0);
  assert.equal(runtime.snapshot().memoryNotes.length, 0);
  assert.ok(!runtime.snapshot().personality.likes.includes("jazz"));
  assert.equal(runtime.snapshot().consent.storeConversations, false);
});

test("rate limit is isolated per account", () => {
  resetTenantChatLimit("limit-a");
  resetTenantChatLimit("limit-b");
  assert.equal(allowTenantChat("limit-a", { max: 2, windowMs: 60000 }), true);
  assert.equal(allowTenantChat("limit-a", { max: 2, windowMs: 60000 }), true);
  assert.equal(allowTenantChat("limit-a", { max: 2, windowMs: 60000 }), false);
  assert.equal(allowTenantChat("limit-b", { max: 2, windowMs: 60000 }), true);
  resetTenantChatLimit("limit-a");
  resetTenantChatLimit("limit-b");
});

test("runtime without AI returns a natural offline reply", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("não deveria chamar");
  };
  const runtime = await getTenantRuntime({
    user: { _id: "user-offline", name: "Duda" },
    workspace: workspaceFor({ name: "Luna Offline", uri: tenantUri("tenant_offline"), key: "" })
  });
  const result = await runtime.chat("oi");
  assert.equal(result.needsAi, true);
  assert.equal(result.offline, true);
  assert.equal(called, false);
  assert.match(result.reply, /\/app/);
});

test("runtime falls back when the tenant AI fails", async () => {
  globalThis.fetch = async () => {
    throw new Error("provider down");
  };
  const runtime = await getTenantRuntime({
    user: { _id: "user-error", name: "Eva" },
    workspace: workspaceFor({ name: "Luna Erro", uri: tenantUri("tenant_error"), key: "key" })
  });
  const result = await runtime.chat("oi");
  assert.equal(result.offline, true);
  assert.equal(result.needsAi, false);
  assert.match(result.reply, /Deu ruim/);
  assert.equal(await runtime.store.count(), 0);
});
