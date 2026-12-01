import test from "node:test";
import assert from "node:assert/strict";
import {
  VOICE_STYLES,
  VOICE_ATTITUDES,
  normalizeVoice,
  effectiveAttitude,
  voiceSummary,
  voicePromptSection,
  voicePreviewSample
} from "../server/core/voiceStyle.js";

test("voice styles cover neutral and the four regional registers", () => {
  assert.deepEqual(
    VOICE_STYLES.map((style) => style.id),
    ["neutro", "interior", "periferia", "alta-classe", "litoral"]
  );
  assert.deepEqual(VOICE_ATTITUDES.map((item) => item.level), [0, 1, 2, 3]);
});

test("voice normalizes unknown styles and clamps attitude", () => {
  assert.deepEqual(normalizeVoice({ style: "INTERIOR", attitude: "2" }), { style: "interior", attitude: 2 });
  assert.deepEqual(normalizeVoice({ style: "alien", attitude: 9 }), { style: "neutro", attitude: 3 });
  assert.deepEqual(normalizeVoice({ style: "litoral", attitude: -3 }), { style: "litoral", attitude: 0 });
  assert.deepEqual(normalizeVoice(), { style: "neutro", attitude: 1 });
});

test("mood raises or lowers the effective attitude", () => {
  assert.equal(effectiveAttitude({ voice: { style: "neutro", attitude: 1 }, mood: { happiness: 50, stress: 20 } }), 1);
  assert.equal(effectiveAttitude({ voice: { style: "neutro", attitude: 1 }, mood: { happiness: 50, stress: 80 } }), 2);
  assert.equal(effectiveAttitude({ voice: { style: "neutro", attitude: 1 }, mood: { happiness: 20, stress: 20 } }), 2);
  assert.equal(effectiveAttitude({ voice: { style: "neutro", attitude: 3 }, mood: { happiness: 50, stress: 90 } }), 3);
  assert.equal(effectiveAttitude({ voice: { style: "neutro", attitude: 1 }, mood: { happiness: 85, stress: 20 } }), 0);
  assert.equal(effectiveAttitude({ voice: { style: "neutro", attitude: 1 }, mood: { emotion: "ANGER" } }), 2);
});

test("voice summary exposes the effective level and label", () => {
  const summary = voiceSummary({
    voice: { style: "periferia", attitude: 2 },
    mood: { happiness: 70, stress: 20 }
  });
  assert.equal(summary.style, "periferia");
  assert.equal(summary.label, "Periferia / urbano");
  assert.equal(summary.effective, 2);
  assert.equal(summary.effectiveLabel, "Rude");
});

test("prompt includes register, attitude and safety guardrail", () => {
  const section = voicePromptSection({
    voice: { style: "interior", attitude: 2 },
    mood: { happiness: 50, stress: 20 }
  });
  assert.match(section, /Interior \/ caipira/);
  assert.match(section, /ATITUDE ATUAL: Rude/);
  assert.match(section, /slurs/);
  assert.match(section, /ódio/);
});

test("local preview follows the register and effective attitude", () => {
  const interior = voicePreviewSample({
    voice: { style: "interior", attitude: 3 },
    mood: { happiness: 50, stress: 20 }
  });
  assert.match(interior, /Uai/);
  assert.match(interior, /prévia local/);

  const coastal = voicePreviewSample({
    voice: { style: "litoral", attitude: 0 },
    mood: { happiness: 80, stress: 20 }
  });
  assert.match(coastal, /Tranquilo/);
});
