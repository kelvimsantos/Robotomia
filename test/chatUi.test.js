import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import { parseHTML } from "linkedom";

function buildDom() {
  return parseHTML(`<!DOCTYPE html><html><body>
    <h1>Luna</h1>
    <span id="identityName">Luna</span>
    <div id="chatLog"></div>
    <input id="input" />
    <pre id="response" hidden></pre>
    <button id="speakBtn"></button>
    <input id="autoSpeak" type="checkbox" />
    <div id="eyes"></div>
    <div id="mouth"></div>
    <span id="happiness"></span><span id="energy"></span><span id="stress"></span>
    <span id="emotionLabel"></span><span id="personaLabel"></span>
    <div id="topics"></div><span id="likes"></span><span id="dislikes"></span>
    <input id="bodyAutoAnimation" type="checkbox" />
  </body></html>`);
}

function boot(fetchImpl) {
  const { window, document } = buildDom();
  const store = {};
  const sandbox = {
    window,
    document,
    console,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    fetch: fetchImpl,
    localStorage: {
      getItem: (key) => store[key] ?? null,
      setItem: (key, value) => { store[key] = String(value); }
    }
  };
  sandbox.window.Body3D = { setAnimation: () => {}, reload: () => {}, resize: () => {}, hasModel: () => true };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync("server/public/script.js", "utf8"), sandbox, { filename: "script.js" });
  return { window, document };
}

test("chat renders user bubble, typing indicator and bot bubble", async () => {
  let resolveFetch;
  const pending = new Promise((resolve) => { resolveFetch = resolve; });
  const { window, document } = boot(async () => pending);

  document.getElementById("input").value = "Oi, Luna";
  const sendPromise = window.send();

  const initial = document.querySelectorAll(".chatMessage");
  assert.equal(initial.length, 2);
  assert.equal(initial[0].classList.contains("user"), true);
  assert.equal(initial[1].classList.contains("typing"), true);
  assert.equal(initial[1].querySelectorAll(".dot").length, 3);

  resolveFetch({
    ok: true,
    status: 200,
    json: async () => ({
      reply: "Tô de boa, mano. E você?",
      mood: { happiness: 60, stress: 20, energy: 70, emotion: "JOY" },
      identity: { name: "Luna" },
      topics: ["conversa"],
      persona: { id: "geral", label: "curiosa" },
      personality: { likes: ["música"], dislikes: ["barulho"] },
      animation: "feliz"
    })
  });
  await sendPromise;

  const messages = document.querySelectorAll(".chatMessage");
  assert.equal(messages.length, 2);
  assert.equal(document.querySelector(".chatMessage.typing"), null);
  assert.match(document.getElementById("chatLog").textContent, /Tô de boa, mano/);
  assert.equal(document.getElementById("response").textContent, "Tô de boa, mano. E você?");
});

test("chat shows a natural fallback when the server fails", async () => {
  const { window, document } = boot(async () => ({ ok: false, status: 500, json: async () => ({}) }));

  document.getElementById("input").value = "Oi";
  await window.send();

  const messages = document.querySelectorAll(".chatMessage");
  assert.equal(messages.length, 2);
  assert.equal(document.querySelector(".chatMessage.typing"), null);
  assert.match(document.getElementById("chatLog").textContent, /Deu ruim aqui/);
});
