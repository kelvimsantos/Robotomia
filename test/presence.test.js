import test from "node:test";
import assert from "node:assert/strict";
import { presencePromptSection, responseRhythm } from "../server/core/presence.js";
import { voiceExampleSection } from "../server/core/voiceStyle.js";

test("presence rhythm changes with energy, stress and happiness", () => {
  assert.match(responseRhythm({ energy: 20 }), /Energia baixa/);
  assert.match(responseRhythm({ stress: 80 }), /Estresse alto/);
  assert.match(responseRhythm({ happiness: 85, stress: 20 }), /Bom humor/);
  assert.match(responseRhythm({ happiness: 50, stress: 40, energy: 60 }), /Ritmo normal/);
});

test("presence prompt forbids assistant voice and allows controlled rudeness", () => {
  const section = presencePromptSection({ mood: { stress: 80, energy: 40 }, identityName: "Luna" });
  assert.match(section, /não como assistente/);
  assert.match(section, /Pode xingar/);
  assert.match(section, /apelidos/);
  assert.match(section, /slurs/);
  assert.match(section, /sofrimento real/);
  assert.match(section, /Estresse alto/);
});

test("voice example uses the selected register and effective attitude", () => {
  const example = voiceExampleSection({
    voice: { style: "periferia", attitude: 2 },
    mood: { happiness: 50, stress: 20 },
    name: "Luna"
  });
  assert.match(example, /EXEMPLO DE TOM/);
  assert.match(example, /mano/);
  assert.match(example, /Luna:/);
});
