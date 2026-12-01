import test from "node:test";
import assert from "node:assert/strict";
import {
  deleteMemoriesByDate,
  resetMemoryTables,
  resetRobotStateInDb
} from "../server/memory/persistence.js";

test("memory admin: rejects invalid dates before touching the database", async () => {
  await assert.rejects(() => deleteMemoriesByDate("30/11/2026"), /Data inválida/);
  await assert.rejects(() => deleteMemoriesByDate("2026-02-30"), /Data inválida/);
  await assert.rejects(() => deleteMemoriesByDate(""), /Data inválida/);
});

test("memory admin: exposes date delete, memory reset and state reset", () => {
  assert.equal(typeof deleteMemoriesByDate, "function");
  assert.equal(typeof resetMemoryTables, "function");
  assert.equal(typeof resetRobotStateInDb, "function");
});
