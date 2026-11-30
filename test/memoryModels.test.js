import test from "node:test";
import assert from "node:assert/strict";
import InteractionMemory from "../server/memory/models/InteractionMemory.js";
import ContextMemory from "../server/memory/models/ContextMemory.js";
import DailyMemory from "../server/memory/models/DailyMemory.js";
import { summarizePendingDays } from "../server/memory/dailySummary.js";

function hasIndex(schema, field, predicate = () => true) {
  return schema.indexes().some(([keys, opts]) => keys[field] === 1 && predicate(opts || {}));
}

test("interaction model: has a TTL index that expires exactly at expiresAt", () => {
  assert.ok(hasIndex(InteractionMemory.schema, "expiresAt", (opts) => opts.expireAfterSeconds === 0));
});

test("context model: has a TTL index that expires exactly at expiresAt", () => {
  assert.ok(hasIndex(ContextMemory.schema, "expiresAt", (opts) => opts.expireAfterSeconds === 0));
});

test("daily model: date is unique to keep one summary per day", () => {
  assert.ok(hasIndex(DailyMemory.schema, "date", (opts) => opts.unique === true));
});

test("daily model: subjects are indexed with date for search", () => {
  assert.ok(DailyMemory.schema.indexes().some(([keys]) => keys.topics === 1 && keys.date === -1));
});

test("daily worker: does nothing (no DB calls) when Mongo is not connected", async () => {
  const result = await summarizePendingDays({ days: 7 });
  assert.equal(result.ran, false);
  assert.equal(result.reason, "no-db");
  assert.deepEqual(result.days, []);
});
