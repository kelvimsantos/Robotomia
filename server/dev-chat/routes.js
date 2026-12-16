// 🌐 Rotas HTTP do Dev Chat. Tudo restrito ao administrador do gate.
import express from "express";
import { isGateOpen } from "../gate.js";
import { publicConfig, publicConversation } from "./presenters.js";

function actorFor(req) {
  if (req.account?.user?._id) return `user:${req.account.user._id}`;
  if (isGateOpen(req)) return "gate";
  return "";
}

function isAdmin(req) {
  return isGateOpen(req);
}

function requireApiAccess(req, res, next) {
  if (isAdmin(req)) return next();
  return res.status(403).json({ success: false, error: "Acesso restrito ao administrador." });
}

function requirePageAccess(req, res, next) {
  if (isAdmin(req)) return next();
  if (req.account && !req.account.user.emailVerified) {
    return res.redirect(`/verify?email=${encodeURIComponent(req.account.user.email)}`);
  }
  if (!actorFor(req)) {
    return res.redirect(`/gate?next=${encodeURIComponent(req.originalUrl)}`);
  }
  return res.status(403).render("dev-chat-forbidden", {
    account: pageAccount(req)
  });
}

function apiHandler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      return res.status(error.status || 400).json({
        success: false,
        error: error.message || "Erro inesperado.",
        code: error.code || "dev_chat_error"
      });
    }
  };
}

function pageAccount(req) {
  return req.account?.user || { name: "Acesso de teste", email: "gate" };
}

export function createDevChatApiRouter({ service, config }) {
  const router = express.Router();
  router.use(requireApiAccess);

  router.get("/context", apiHandler(async (req, res) => {
    return res.json({
      success: true,
      config: publicConfig(config),
      activeRepository: config.activeRepository || ""
    });
  }));

  router.get("/conversations", apiHandler(async (req, res) => {
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || config.maxConversations || 20));
    const conversations = await service.list({
      actor: actorFor(req),
      admin: isAdmin(req),
      limit
    });
    return res.json({
      success: true,
      conversations: conversations.map((conversation) => publicConversation(conversation, { includeMessages: false }))
    });
  }));

  router.post("/conversations", apiHandler(async (req, res) => {
    const body = req.body || {};
    const conversation = await service.start({
      message: body.message,
      repository: body.repository,
      branch: body.branch,
      requestedBy: actorFor(req)
    });
    return res.status(201).json({
      success: true,
      conversation: publicConversation(conversation)
    });
  }));

  router.get("/conversations/:id", apiHandler(async (req, res) => {
    const conversation = await service.refresh(req.params.id);
    return res.json({ success: true, conversation: publicConversation(conversation) });
  }));

  router.post("/conversations/:id/messages", apiHandler(async (req, res) => {
    const body = req.body || {};
    const conversation = await service.sendMessage(req.params.id, body.message);
    return res.json({ success: true, conversation: publicConversation(conversation) });
  }));

  router.post("/conversations/:id/approve-commit", apiHandler(async (req, res) => {
    const conversation = await service.approveCommit(req.params.id);
    return res.json({ success: true, conversation: publicConversation(conversation) });
  }));

  router.post("/conversations/:id/refresh", apiHandler(async (req, res) => {
    const conversation = await service.refresh(req.params.id);
    return res.json({ success: true, conversation: publicConversation(conversation) });
  }));

  return router;
}

export function createDevChatPageRouter({ service, config }) {
  const router = express.Router();
  router.use(requirePageAccess);

  router.get("/", async (req, res) => {
    try {
      const conversations = await service.list({
        actor: actorFor(req),
        admin: isAdmin(req),
        limit: config.maxConversations || 20
      });
      return res.render("dev-chat", {
        account: pageAccount(req),
        conversations: conversations.map((conversation) => publicConversation(conversation, { includeMessages: false })),
        config: publicConfig(config),
        activeRepository: config.activeRepository || "",
        error: String(req.query.error || "")
      });
    } catch (error) {
      return res.status(500).render("dev-chat", {
        account: pageAccount(req),
        conversations: [],
        config: publicConfig(config),
        activeRepository: "",
        error: error.message
      });
    }
  });

  router.get("/:id", async (req, res) => {
    try {
      const conversation = await service.refresh(req.params.id);
      return res.render("dev-chat-conversation", {
        account: pageAccount(req),
        conversation: publicConversation(conversation),
        config: publicConfig(config)
      });
    } catch (error) {
      return res.redirect(`/app/dev-chat?error=${encodeURIComponent(error.message)}`);
    }
  });

  return router;
}
