import test from "node:test";
import assert from "node:assert/strict";
import { createOpenHandsClient } from "../server/evolution/adapters/openhandsClient.js";
import { buildInitialPrompt, buildCommitApprovalPrompt, buildAdjustmentPrompt } from "../server/dev-chat/prompts.js";
import { extractChatMessages, lastAssistantMessage } from "../server/dev-chat/messages.js";
import { createDevChatService } from "../server/dev-chat/service.js";
import { loadDevChatConfig, isDevChatEnabled } from "../server/dev-chat/config.js";

const context = { repository: "kelvimsantos/Robotomia", branch: "master" };

function makeRepository() {
  let doc = null;
  return {
    get current() { return doc; },
    async create(data) {
      doc = {
        _id: "conversation-1",
        commitApproved: false,
        error: "",
        messages: [],
        ...data,
        async save() { return this; }
      };
      return doc;
    },
    async findById() { return doc; },
    async findByIdLean() { return doc; },
    async list() { return doc ? [doc] : []; },
    async save(value) { doc = value; return value; }
  };
}

function makeClient(overrides = {}) {
  const sent = [];
  const client = {
    sent,
    async startConversation(input) {
      client.startInput = input;
      return { id: "task-1", status: "WORKING" };
    },
    async getStartTask() {
      return { id: "task-1", status: "READY", app_conversation_id: "conv-1", sandbox_id: "sandbox-1" };
    },
    async getConversation() {
      return {
        conversation_ui_url: "https://app.all-hands.dev/conversations/conv-1",
        sandbox_status: "running",
        execution_status: "finished"
      };
    },
    async getEvents() {
      return {
        items: [
          {
            kind: "MessageEvent",
            source: "user",
            message: { content: [{ type: "text", text: "Adicione o botão" }] }
          },
          {
            kind: "MessageEvent",
            source: "assistant",
            message: { content: [{ type: "text", text: "AGUARDANDO_APROVACAO: botão adicionado e testado" }] }
          },
          {
            kind: "ActionEvent",
            source: "agent",
            tool_name: "terminal",
            action: { command: "npm test" }
          }
        ]
      };
    },
    async sendMessage(conversationId, text) {
      sent.push({ conversationId, text });
      return { success: true, sandbox_status: "running" };
    },
    async resumeSandbox(sandboxId) {
      client.resumed = sandboxId;
      return { success: true };
    },
    ...overrides
  };
  return client;
}

test("dev chat: prompt inicial bloqueia commit e pede aprovação", () => {
  const prompt = buildInitialPrompt({ message: "Adicione um botão", context });
  assert.match(prompt, /NÃO execute `git commit`/);
  assert.match(prompt, /Crie uma branch de trabalho/);
  assert.match(prompt, /NÃO abra Pull Request/);
  assert.match(prompt, /AGUARDANDO_APROVACAO/);
  assert.match(prompt, /server\/evolution\/domain\/policy\.js/);
});

test("dev chat: aprovação manda commit, push e PR", () => {
  const prompt = buildCommitApprovalPrompt({ context });
  assert.match(prompt, /Faça commit/);
  assert.match(prompt, /Faça push/);
  assert.match(prompt, /Abra um Pull Request para a branch base master/);
  assert.match(prompt, /Não faça merge/);
  assert.match(prompt, /nunca direto na branch base/);
  assert.match(buildAdjustmentPrompt({ message: "Troque o texto" }), /NÃO faça commit/);
});

test("dev chat: extrai apenas mensagens de usuário e assistente", () => {
  const events = [
    { kind: "MessageEvent", source: "user", message: { content: [{ type: "text", text: "Oi" }] } },
    { kind: "MessageEvent", source: "assistant", llm_message: { content: [{ type: "text", text: "Olá" }] } },
    { kind: "ActionEvent", source: "agent", tool_name: "terminal" },
    { kind: "ObservationEvent", source: "environment", observation: { stdout: "ok" } }
  ];
  assert.deepEqual(extractChatMessages(events).map((message) => [message.role, message.text]), [
    ["user", "Oi"],
    ["assistant", "Olá"]
  ]);
  assert.equal(lastAssistantMessage(events), "Olá");
});

test("dev chat: inicia, acompanha, aprova commit e envia ajuste", async () => {
  const repository = makeRepository();
  const client = makeClient();
  const service = createDevChatService({
    conversationRepository: repository,
    clientFactory: () => client,
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master" }
  });

  const started = await service.start({
    message: "Adicione um botão de exportar",
    repository: "kelvimsantos/Robotomia",
    branch: "master",
    requestedBy: "gate"
  });
  assert.equal(started.status, "starting");
  assert.equal(started.startTaskId, "task-1");
  assert.equal(started.messages[0].role, "user");
  assert.match(client.startInput.prompt, /NÃO execute `git commit`/);
  assert.equal(client.startInput.repository, "kelvimsantos/Robotomia");

  const refreshed = await service.refresh("conversation-1");
  assert.equal(refreshed.conversationId, "conv-1");
  assert.equal(refreshed.status, "waiting_approval");
  assert.equal(refreshed.messages.length, 2);
  assert.equal(refreshed.messages[0].text, "Adicione um botão de exportar");
  assert.match(refreshed.lastMessage, /AGUARDANDO_APROVACAO/);
  assert.equal(refreshed.conversationUiUrl, "https://app.all-hands.dev/conversations/conv-1");

  const approved = await service.approveCommit("conversation-1");
  assert.equal(approved.commitApproved, true);
  assert.equal(approved.status, "committing");
  assert.match(client.sent[0].text, /Faça commit/);
  assert.match(client.sent[0].text, /Abra um Pull Request/);

  const adjustRepository = makeRepository();
  const adjustClient = makeClient();
  const adjustService = createDevChatService({
    conversationRepository: adjustRepository,
    clientFactory: () => adjustClient,
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master" }
  });
  await adjustService.start({
    message: "Adicione um botão",
    repository: "kelvimsantos/Robotomia",
    branch: "master"
  });
  await adjustService.refresh("conversation-1");
  const adjusted = await adjustService.sendMessage("conversation-1", "Troque o texto do botão");
  assert.equal(adjusted.status, "running");
  assert.equal(adjusted.commitApproved, false);
  assert.match(adjustClient.sent[0].text, /Ajuste solicitado/);
  assert.match(adjustClient.sent[0].text, /NÃO faça commit/);
});

test("dev chat: retoma sandbox pausada antes de reenviar", async () => {
  let attempts = 0;
  const client = makeClient({
    async sendMessage(conversationId, text) {
      attempts += 1;
      if (attempts === 1) {
        const error = new Error("OpenHands 409: sandbox is paused");
        error.status = 409;
        throw error;
      }
      client.sent.push({ conversationId, text });
      return { success: true };
    }
  });
  const repository = makeRepository();
  const service = createDevChatService({
    conversationRepository: repository,
    clientFactory: () => client,
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master" }
  });
  await service.start({ message: "Adicione algo", repository: "kelvimsantos/Robotomia", branch: "master" });
  await service.refresh("conversation-1");
  await service.approveCommit("conversation-1");
  assert.equal(client.resumed, "sandbox-1");
  assert.equal(attempts, 2);
});

test("dev chat: cliente OpenHands envia mensagem de acompanhamento", async () => {
  let captured = null;
  const client = createOpenHandsClient({
    apiKey: "token-teste",
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, sandbox_status: "running" }) };
    }
  });
  const result = await client.sendMessage("conv-1", "Oi", { run: true });
  assert.equal(result.success, true);
  assert.equal(captured.url, "https://app.all-hands.dev/api/v1/app-conversations/conv-1/send-message");
  assert.equal(captured.options.method, "POST");
  assert.deepEqual(JSON.parse(captured.options.body), {
    role: "user",
    content: [{ type: "text", text: "Oi" }],
    run: true
  });
});

test("dev chat: detecta PR e conclusão depois do commit aprovado", async () => {
  const repository = makeRepository();
  const client = makeClient({
    async getConversation() {
      return { conversation_ui_url: "https://app.all-hands.dev/conversations/conv-1", sandbox_status: "running", execution_status: "finished" };
    },
    async getEvents() {
      if (!client.sent.length) {
        return {
          items: [
            { kind: "MessageEvent", source: "user", message: { content: [{ type: "text", text: "Adicione algo" }] } },
            { kind: "MessageEvent", source: "assistant", message: { content: [{ type: "text", text: "AGUARDANDO_APROVACAO: feito" }] } }
          ]
        };
      }
      return {
        items: [
          { kind: "MessageEvent", source: "user", message: { content: [{ type: "text", text: "Pode commitar" }] } },
          {
            kind: "MessageEvent",
            source: "assistant",
            message: {
              content: [{
                type: "text",
                text: "FINALIZADO: commit feito e PR aberto em https://github.com/kelvimsantos/Robotomia/pull/42"
              }]
            }
          }
        ]
      };
    }
  });
  const service = createDevChatService({
    conversationRepository: repository,
    clientFactory: () => client,
    config: { repositories: ["kelvimsantos/Robotomia"], defaultBranch: "master" }
  });
  await service.start({ message: "Adicione algo", repository: "kelvimsantos/Robotomia", branch: "master" });
  await service.refresh("conversation-1");
  await service.approveCommit("conversation-1");
  const finished = await service.refresh("conversation-1");
  assert.equal(finished.status, "completed");
  assert.equal(finished.prUrl, "https://github.com/kelvimsantos/Robotomia/pull/42");
  assert.match(finished.lastMessage, /FINALIZADO/);
});

test("dev chat: configuração ativa quando a chave OpenHands existe", () => {
  const config = loadDevChatConfig({
    DEV_CHAT_ENABLED: "true",
    DEV_CHAT_REPOSITORIES: "kelvimsantos/Robotomia",
    DEV_CHAT_DEFAULT_BRANCH: "master",
    OPENHANDS_CLOUD_API_KEY: "x"
  });
  assert.equal(config.enabled, true);
  assert.deepEqual(config.repositories, ["kelvimsantos/Robotomia"]);
  assert.equal(config.openhands.apiKey, "x");

  assert.equal(isDevChatEnabled({ NODE_ENV: "production" }), false);
  assert.equal(isDevChatEnabled({ NODE_ENV: "production", OPENHANDS_CLOUD_API_KEY: "x" }), true);
  assert.equal(isDevChatEnabled({ NODE_ENV: "production", OPENHANDS_CLOUD_API_KEY: "x", DEV_CHAT_ENABLED: "false" }), false);
});

test("dev chat: bloqueia repositório fora do ativo e lista vazia", async () => {
  const client = makeClient();
  const service = createDevChatService({
    conversationRepository: makeRepository(),
    clientFactory: () => client,
    config: {
      repositories: ["kelvimsantos/Robotomia", "outro/projeto"],
      activeRepository: "kelvimsantos/Robotomia",
      defaultBranch: "master"
    }
  });
  await assert.rejects(
    () => service.start({ message: "Teste", repository: "outro/projeto", branch: "master" }),
    /Troca de repositório bloqueada/
  );

  const empty = createDevChatService({
    conversationRepository: makeRepository(),
    clientFactory: () => client,
    config: { repositories: [], defaultBranch: "master" }
  });
  await assert.rejects(
    () => empty.start({ message: "Teste", repository: "kelvimsantos/Robotomia", branch: "master" }),
    /Nenhum repositório permitido/
  );
});
