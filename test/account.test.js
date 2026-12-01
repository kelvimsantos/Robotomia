import test from "node:test";
import assert from "node:assert/strict";
import {
  encryptSecret, decryptSecret, last4, hashPassword, verifyPassword
} from "../server/account/crypto.js";
import {
  validateEmail, validatePassword, parseMongoUri, validateMongoUri,
  validateAiConfig
} from "../server/account/validation.js";
import { testAiConfig } from "../server/account/aiTest.js";

process.env.APP_ENCRYPTION_KEY = "test-encryption-key";

test("account secrets encrypt, decrypt and mask", () => {
  const secret = "mongodb+srv://user:pass@cluster.example.com/luna";
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);
  assert.equal(last4("sk-123456"), "••••3456");
  assert.throws(() => decryptSecret(encrypted.slice(0, -4)));
});

test("account password hashing verifies correctly", async () => {
  const hash = await hashPassword("senha-segura-123");
  assert.equal(await verifyPassword("senha-segura-123", hash), true);
  assert.equal(await verifyPassword("senha-errada", hash), false);
});

test("account validation accepts public Mongo and rejects private host", () => {
  const parsed = parseMongoUri("mongodb+srv://user:pass@cluster0.example.com/luna");
  assert.equal(parsed.database, "luna");
  assert.equal(parsed.srv, true);
  assert.doesNotThrow(() => validateMongoUri("mongodb+srv://user:pass@cluster0.example.com/luna", { allowPrivate: false }));
  assert.throws(() => validateMongoUri("mongodb://localhost:27017/luna", { allowPrivate: false }), /Host privado/);
});

test("account validation checks email, password and AI config", () => {
  assert.equal(validateEmail("  LUNA@Example.com "), "luna@example.com");
  assert.throws(() => validateEmail("invalido"), /e-mail/);
  assert.throws(() => validatePassword("123"), /8 caracteres/);
  const config = validateAiConfig(
    { provider: "groq", model: "openai/gpt-oss-120b", apiKey: "gsk_test" },
    { allowPrivate: false }
  );
  assert.equal(config.provider, "groq");
  assert.equal(config.model, "openai/gpt-oss-120b");
  assert.throws(() => validateAiConfig({ provider: "groq", model: "x" }, { allowPrivate: false }), /chave/);
  assert.throws(() => validateAiConfig({ provider: "desconhecido", model: "x", apiKey: "k" }), /Provedor/);
});

test("AI test builds an OpenAI-compatible request and parses the answer", async () => {
  const originalFetch = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: "OK" } }] })
    };
  };
  try {
    const result = await testAiConfig({
      provider: "groq",
      model: "openai/gpt-oss-120b",
      baseUrl: "",
      apiKey: "gsk_test"
    });
    assert.match(captured.url, /api\.groq\.com\/openai\/v1\/chat\/completions$/);
    assert.equal(captured.options.headers.Authorization, "Bearer gsk_test");
    assert.equal(result.ok, true);
    assert.equal(result.sample, "OK");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
