import test from "node:test";
import assert from "node:assert/strict";

process.env.APP_GATE_USER = "adm123";
process.env.APP_GATE_PASSWORD = "adm123";
process.env.APP_GATE_SECRET = "gate-test-secret";

const gate = await import("../server/gate.js");

test("quick access accepts the configured credentials", () => {
  assert.equal(gate.checkGateCredentials("adm123", "adm123"), true);
  assert.equal(gate.checkGateCredentials("adm123", "errada"), false);
  assert.equal(gate.checkGateCredentials("outro", "adm123"), false);
  assert.equal(gate.checkGateCredentials("", ""), false);
});

test("gate token is signed, verifiable and expires", () => {
  const token = gate.createGateToken();
  assert.equal(gate.verifyGateToken(token), true);
  assert.equal(gate.verifyGateToken(`${token}x`), false);
  assert.equal(gate.verifyGateToken(gate.createGateToken({ ttlMs: -1000 })), false);
  assert.equal(gate.isGateOpen({ headers: { cookie: `luna_gate=${token}` } }), true);
  assert.equal(gate.isGateOpen({ headers: { cookie: "luna_gate=invalido" } }), false);
});

test("gate only accepts local redirect paths", () => {
  assert.equal(gate.safeNextPath("/pets?challenge=ABC123"), "/pets?challenge=ABC123");
  assert.equal(gate.safeNextPath("//evil.example/pets"), "/");
  assert.equal(gate.safeNextPath("https://evil.example/pets"), "/");
  assert.equal(gate.safeNextPath(""), "/");
});
