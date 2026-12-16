import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createGateToken } from "../server/gate.js";
import { createDevChatApiRouter, createDevChatPageRouter } from "../server/dev-chat/routes.js";

const config = {
  enabled: true,
  repositories: ["kelvimsantos/Robotomia"],
  activeRepository: "kelvimsantos/Robotomia",
  defaultBranch: "master",
  maxConversations: 20,
  openhands: { apiKey: "x" }
};

function conversation(overrides = {}) {
  return {
    _id: "c1",
    repository: "kelvimsantos/Robotomia",
    branch: "master",
    title: "Adicionar botão",
    status: "waiting_approval",
    conversationId: "conv-1",
    conversationUiUrl: "https://app.all-hands.dev/conversations/conv-1",
    messages: [
      { role: "user", text: "Adicione um botão", at: new Date() },
      { role: "assistant", text: "AGUARDANDO_APROVACAO: feito", at: new Date() }
    ],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  };
}

function fakeService() {
  const calls = [];
  return {
    calls,
    async list() { return [conversation()]; },
    async start(input) { calls.push(["start", input]); return conversation({ status: "starting" }); },
    async refresh(id) { calls.push(["refresh", id]); return conversation(); },
    async sendMessage(id, message) { calls.push(["sendMessage", id, message]); return conversation({ status: "running" }); },
    async approveCommit(id) { calls.push(["approveCommit", id]); return conversation({ status: "committing", commitApproved: true }); }
  };
}

function makeApp(service) {
  const app = express();
  app.use(express.json());
  app.set("views", "client/views");
  app.set("view engine", "ejs");
  app.use("/api/dev-chat", createDevChatApiRouter({ service, config }));
  app.use("/app/dev-chat", createDevChatPageRouter({ service, config }));
  return app;
}

const auth = () => `luna_gate=${createGateToken()}`;

test("dev chat rotas: exige administrador", async () => {
  const app = makeApp(fakeService());
  const response = await request(app).get("/api/dev-chat/conversations");
  assert.equal(response.status, 403);
});

test("dev chat rotas: inicia conversa e aprova commit", async () => {
  const service = fakeService();
  const app = makeApp(service);

  const started = await request(app)
    .post("/api/dev-chat/conversations")
    .set("Cookie", auth())
    .send({ message: "Adicione um botão", repository: "kelvimsantos/Robotomia", branch: "master" });
  assert.equal(started.status, 201);
  assert.equal(started.body.conversation.status, "starting");
  assert.equal(service.calls[0][0], "start");

  const approved = await request(app)
    .post("/api/dev-chat/conversations/c1/approve-commit")
    .set("Cookie", auth())
    .send({});
  assert.equal(approved.status, 200);
  assert.equal(approved.body.conversation.commitApproved, true);
  assert.deepEqual(service.calls[1], ["approveCommit", "c1"]);
});

test("dev chat rotas: lista, abre e renderiza páginas", async () => {
  const service = fakeService();
  const app = makeApp(service);

  const list = await request(app).get("/app/dev-chat").set("Cookie", auth());
  assert.equal(list.status, 200);
  assert.match(list.text, /Dev Chat/);
  assert.match(list.text, /Adicionar botão/);

  const detail = await request(app).get("/app/dev-chat/c1").set("Cookie", auth());
  assert.equal(detail.status, 200);
  assert.match(detail.text, /Sim, commitar e enviar/);
  assert.match(detail.text, /AGUARDANDO_APROVACAO/);

  const api = await request(app).get("/api/dev-chat/conversations/c1").set("Cookie", auth());
  assert.equal(api.status, 200);
  assert.equal(api.body.conversation.messages.length, 2);
});
