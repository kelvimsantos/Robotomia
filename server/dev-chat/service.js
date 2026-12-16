// 🧩 Serviço do Dev Chat: inicia conversa, acompanha, envia ajustes e aprova commit.
import { firstItem } from "../evolution/adapters/openhandsClient.js";
import { resolveWorkContext } from "../evolution/domain/repositoryContext.js";
import { conflict, notFound } from "../evolution/domain/errors.js";
import { buildInitialPrompt, buildCommitApprovalPrompt, buildAdjustmentPrompt } from "./prompts.js";
import { extractChatMessages, lastAssistantMessage, isExecutionFinished } from "./messages.js";
import { extractPrUrl } from "../evolution/domain/completion.js";

function titleFor(message) {
  const line = String(message || "").trim().split(/\r?\n/)[0] || "Nova conversa";
  return line.slice(0, 80);
}

function cleanMessage(message) {
  const text = String(message || "").trim();
  if (!text) throw new Error("Escreva uma mensagem.");
  if (text.length > 4000) throw new Error("A mensagem é muito longa (máximo 4000 caracteres).");
  return text;
}

export function createDevChatService({ conversationRepository, clientFactory, config }) {
  async function sendWithResume(client, conversation, text) {
    try {
      return await client.sendMessage(conversation.conversationId, text, { run: true });
    } catch (error) {
      const paused = error.status === 409 || /not running|paused|starting|stopping/i.test(error.message || "");
      if (!conversation.sandboxId || !paused) throw error;
      await client.resumeSandbox(conversation.sandboxId);
      return client.sendMessage(conversation.conversationId, text, { run: true });
    }
  }

  async function start({ message, repository, branch, requestedBy = "" } = {}) {
    const text = cleanMessage(message);
    if (!config.repositories?.length) {
      throw conflict("Nenhum repositório permitido. Configure DEV_CHAT_REPOSITORIES.");
    }
    const context = resolveWorkContext(
      { repository, branch: branch || config.defaultBranch },
      {
        allowedRepositories: config.repositories || [],
        activeRepository: config.activeRepository || undefined
      }
    );
    const client = clientFactory();
    const startTask = await client.startConversation({
      repository: context.repository,
      branch: context.branch,
      prompt: buildInitialPrompt({ message: text, context }),
      title: titleFor(text)
    });
    const task = firstItem(startTask) || startTask || {};
    const conversationId = String(task.app_conversation_id || "");
    return conversationRepository.create({
      requestedBy,
      repository: context.repository,
      branch: context.branch,
      title: titleFor(text),
      status: conversationId ? "running" : "starting",
      startTaskId: String(task.id || ""),
      conversationId,
      sandboxId: String(task.sandbox_id || ""),
      messages: [{ role: "user", text, at: new Date() }]
    });
  }

  async function refresh(id) {
    const conversation = await conversationRepository.findById(id);
    if (!conversation) throw notFound("Conversa não encontrada.");

    try {
      const client = clientFactory();

      if (!conversation.conversationId && conversation.startTaskId) {
        const task = firstItem(await client.getStartTask(conversation.startTaskId)) || {};
        conversation.startTaskId = String(task.id || conversation.startTaskId || "");
        conversation.sandboxId = String(task.sandbox_id || conversation.sandboxId || "");
        if (task.app_conversation_id) {
          conversation.conversationId = String(task.app_conversation_id);
          conversation.status = "running";
        } else if (String(task.status || "").toUpperCase() === "ERROR") {
          conversation.status = "failed";
          conversation.error = String(task.error || "Falha ao iniciar a conversa.");
        }
      }

      if (conversation.conversationId) {
        const payload = firstItem(await client.getConversation(conversation.conversationId)) || {};
        conversation.conversationUiUrl = payload.conversation_ui_url || conversation.conversationUiUrl || "";
        conversation.sandboxId = String(payload.sandbox_id || payload.sandbox?.id || conversation.sandboxId || "");
        conversation.sandboxStatus = String(
          payload.sandbox_status || payload.sandbox?.status || conversation.sandboxStatus || ""
        );
        conversation.executionStatus = String(
          payload.execution_status || payload.status || conversation.executionStatus || ""
        ).toLowerCase();

        const eventsPayload = await client.getEvents(conversation.conversationId, 100);
        const events = Array.isArray(eventsPayload) ? eventsPayload : eventsPayload?.items || [];
        const extracted = extractChatMessages(events);
        const storedUsers = (conversation.messages || []).filter((message) => message.role === "user");
        const combined = [...storedUsers, ...extracted.filter((message) => message.role === "assistant")];
        conversation.messages = combined.every((message) => message.at)
          ? combined.sort((left, right) => new Date(left.at) - new Date(right.at))
          : combined;
        conversation.lastMessage = lastAssistantMessage(events) || conversation.lastMessage || "";
        conversation.prUrl = payload.pr_url || extractPrUrl(events) || conversation.prUrl || "";

        if (conversation.prUrl) conversation.status = "completed";
        else if (["error", "failed"].includes(conversation.executionStatus)) {
          conversation.status = "failed";
          conversation.error = conversation.error || `A execução terminou com status ${conversation.executionStatus}.`;
        } else if (isExecutionFinished(conversation.executionStatus)) {
          if (conversation.commitApproved) {
            if (/BLOQUEADO:/i.test(conversation.lastMessage)) {
              conversation.status = "failed";
              conversation.error = conversation.lastMessage;
            } else {
              conversation.status = "completed";
            }
          } else {
            conversation.status = "waiting_approval";
          }
        } else {
          conversation.status = conversation.commitApproved ? "committing" : "running";
        }
      }

      if (conversation.status !== "failed") conversation.error = "";
    } catch (error) {
      conversation.error = error.message || "Falha ao atualizar a conversa.";
    }

    await conversationRepository.save(conversation);
    return conversation;
  }

  async function sendMessage(id, message) {
    const text = cleanMessage(message);
    const conversation = await conversationRepository.findById(id);
    if (!conversation) throw notFound("Conversa não encontrada.");
    if (!conversation.conversationId) throw conflict("A conversa ainda não está pronta.");
    if (["starting", "running", "committing"].includes(conversation.status)) {
      throw conflict("Aguarde o OpenHands terminar antes de enviar outra mensagem.");
    }
    if (conversation.status === "completed") {
      throw conflict("Esta conversa já foi concluída. Abra o Pull Request para revisar.");
    }

    const client = clientFactory();
    await sendWithResume(client, conversation, buildAdjustmentPrompt({ message: text }));

    conversation.messages = conversation.messages || [];
    conversation.messages.push({ role: "user", text, at: new Date() });
    conversation.commitApproved = false;
    conversation.status = "running";
    conversation.error = "";
    conversation.lastMessage = "";
    await conversationRepository.save(conversation);
    return conversation;
  }

  async function approveCommit(id) {
    const conversation = await conversationRepository.findById(id);
    if (!conversation) throw notFound("Conversa não encontrada.");
    if (!conversation.conversationId) throw conflict("A conversa ainda não está pronta.");
    if (conversation.status !== "waiting_approval") {
      throw conflict("A conversa não está aguardando aprovação de commit.");
    }

    const client = clientFactory();
    await sendWithResume(client, conversation, buildCommitApprovalPrompt({
      context: { repository: conversation.repository, branch: conversation.branch }
    }));

    conversation.messages = conversation.messages || [];
    conversation.messages.push({
      role: "user",
      text: "✅ Aprovação: faça commit, push e abra o Pull Request.",
      at: new Date()
    });
    conversation.commitApproved = true;
    conversation.status = "committing";
    conversation.error = "";
    await conversationRepository.save(conversation);
    return conversation;
  }

  async function get(id) {
    const conversation = await conversationRepository.findByIdLean(id);
    if (!conversation) throw notFound("Conversa não encontrada.");
    return conversation;
  }

  async function list({ requestedBy = "", admin = false, limit = 20 } = {}) {
    return conversationRepository.list({ requestedBy, admin, limit });
  }

  return { start, refresh, sendMessage, approveCommit, get, list };
}
