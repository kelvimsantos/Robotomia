import test from "node:test";
import assert from "node:assert/strict";
import {
  interactionRetentionDays,
  contextRetentionDays,
  expiryFromNow,
  expiryForRetention
} from "../server/memory/retention.js";

test("retention: defaults match the documented policy when env is unset", () => {
  const prevInteraction = process.env.MEMORY_RETENTION_DAYS;
  const prevContext = process.env.MEMORY_CONTEXT_RETENTION_DAYS;
  delete process.env.MEMORY_RETENTION_DAYS;
  delete process.env.MEMORY_CONTEXT_RETENTION_DAYS;
  try {
    assert.equal(interactionRetentionDays(), 30);
    assert.equal(contextRetentionDays(), 90);
  } finally {
    if (prevInteraction !== undefined) process.env.MEMORY_RETENTION_DAYS = prevInteraction;
    if (prevContext !== undefined) process.env.MEMORY_CONTEXT_RETENTION_DAYS = prevContext;
  }
});

test("retention: invalid env values fall back to the default", () => {
  process.env.MEMORY_RETENTION_DAYS = "not-a-number";
  try {
    assert.equal(interactionRetentionDays(), 30);
  } finally {
    delete process.env.MEMORY_RETENTION_DAYS;
  }
});

test("retention: permanent memories have no expiry (TTL ignores them)", () => {
  assert.equal(expiryForRetention(30, { permanent: true }), undefined);
});

test("retention: expirable memories get a future date", () => {
  const expiry = expiryForRetention(30);
  assert.ok(expiry instanceof Date);
  const daysAhead = (expiry.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
  assert.ok(daysAhead > 29 && daysAhead <= 30);
});

test("retention: expiryFromNow multiplies days by 24h", () => {
  const expiry = expiryFromNow(2);
  const hoursAhead = (expiry.getTime() - Date.now()) / (60 * 60 * 1000);
  assert.ok(hoursAhead > 47 && hoursAhead <= 48);
});
