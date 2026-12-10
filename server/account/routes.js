// server/account/routes.js
// 👤 Cadastro, login e página da instância do usuário.
import express from "express";
import mongoose from "mongoose";
import { AccountUser, Workspace, AccountSession } from "./models.js";
import {
  hashPassword, verifyPassword, encryptSecret, decryptSecret, last4, hashToken, randomToken, randomCode
} from "./crypto.js";
import {
  AI_PROVIDERS, validateEmail, validatePassword, sanitizeName,
  validateMongoUri, validateAiConfig
} from "./validation.js";
import { testAiConfig } from "./aiTest.js";
import { testMongoUri } from "./mongoTest.js";
import { sendMail } from "./mailer.js";
import { getTenantRuntime, invalidateTenantRuntime } from "../tenant/runtime.js";
import { allowTenantChat } from "../tenant/rateLimit.js";
import { setGateCookie, clearGateCookie, safeNextPath } from "../gate.js";
import { registerPetRoutes } from "../pets/routes.js";

const SESSION_COOKIE = "luna_session";
const SESSION_DAYS = 30;
const loginAttempts = new Map();

function dbReady() {
  return mongoose.connection.readyState === 1;
}

function readCookie(req, name) {
  const header = String(req.headers.cookie || "");
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return "";
      }
    }
  }
  return "";
}

function cookieOptions() {
  const secure = process.env.SESSION_COOKIE_SECURE === "true" ||
    (process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false");
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000
  };
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

function clearSessionCookie(res) {
  const { secure } = cookieOptions();
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: "lax", secure, path: "/" });
}

async function createSession(userId) {
  const token = randomToken();
  await AccountSession.create({
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)
  });
  return token;
}

export async function loadAccount(req, res, next) {
  if (req.account) return next();
  try {
    const token = readCookie(req, SESSION_COOKIE);
    if (!token || !dbReady()) return next();
    const session = await AccountSession.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() }
    }).lean();
    if (!session) {
      clearSessionCookie(res);
      return next();
    }
    const user = await AccountUser.findById(session.userId).lean();
    if (!user) return next();
    req.account = { user, session };
    res.locals.account = req.account;
    next();
  } catch (error) {
    console.error("❌ Falha ao carregar conta:", error.message);
    next();
  }
}

function requireAuth(req, res, next) {
  if (req.account) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(401).json({ success: false, error: "Faça login para continuar." });
  }
  return res.redirect("/login");
}

function requireVerified(req, res, next) {
  if (!req.account) return requireAuth(req, res, next);
  if (req.account.user.emailVerified) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(403).json({
      success: false,
      error: "Confirme seu e-mail para continuar.",
      needsVerification: true
    });
  }
  return res.redirect(`/verify?email=${encodeURIComponent(req.account.user.email)}`);
}

function appUrl() {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
}

async function sendVerificationCode(user) {
  const code = randomCode();
  user.verificationCodeHash = hashToken(code);
  user.verificationExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  user.verificationAttempts = 0;
  await user.save();
  await sendMail({
    to: user.email,
    subject: "Confirme sua conta na LunaTech",
    text: `Seu código de confirmação é ${code}. Ele expira em 15 minutos.`,
    html: `<p>Seu código de confirmação é <strong>${code}</strong>.</p><p>Ele expira em 15 minutos.</p>`,
    meta: { type: "verification", code }
  });
  return code;
}

async function sendResetEmail(user) {
  const token = randomToken();
  user.resetTokenHash = hashToken(token);
  user.resetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  await sendMail({
    to: user.email,
    subject: "Redefinir sua senha da LunaTech",
    text: `Para criar uma nova senha, abra: ${link}\nO link expira em 30 minutos.`,
    html: `<p>Para criar uma nova senha, <a href="${link}">abra este link</a>.</p><p>O link expira em 30 minutos.</p>`,
    meta: { type: "reset", token }
  });
  return token;
}

function requireDb(req, res, next) {
  if (dbReady()) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(503).json({ success: false, error: "Banco da plataforma indisponível." });
  }
  return res.status(503).send("Banco da plataforma indisponível. Tente novamente em instantes.");
}

function tooManyAttempts(req, max = 20, windowMs = 15 * 60 * 1000, scope = "general") {
  const key = `${scope}:${String(req.ip || req.headers["x-forwarded-for"] || "local")}`;
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.startedAt > windowMs) {
    loginAttempts.set(key, { startedAt: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > max;
}

function safeMessage(error, fallback = "Não foi possível concluir a operação.") {
  return String(error?.message || fallback).slice(0, 180);
}

function isWorkspaceAiConfigured(workspace) {
  const ai = workspace?.ai || {};
  if (!ai.model) return false;
  if (ai.provider === "ollama") return true;
  if (ai.provider === "openai-compatible") return Boolean(ai.baseUrl);
  return Boolean(ai.keyEncrypted);
}

function publicWorkspace(workspace) {
  if (!workspace) return null;
  const ai = workspace.ai || {};
  const mongo = workspace.mongo || {};
  return {
    name: workspace.name || "Minha Luna",
    ai: {
      provider: ai.provider || "groq",
      model: ai.model || "",
      baseUrl: ai.baseUrl || "",
      keyLast4: ai.keyLast4 || "",
      configured: isWorkspaceAiConfigured(workspace),
      status: ai.status || "empty",
      lastCheckedAt: ai.lastCheckedAt || null,
      lastError: ai.lastError || ""
    },
    mongo: {
      host: mongo.host || "",
      database: mongo.database || "",
      configured: Boolean(mongo.uriEncrypted),
      status: mongo.status || "empty",
      lastCheckedAt: mongo.lastCheckedAt || null,
      lastError: mongo.lastError || ""
    },
    consent: workspace.consent || {}
  };
}

async function ensureWorkspace(user) {
  let workspace = await Workspace.findOne({ ownerId: user._id });
  if (!workspace) {
    workspace = await Workspace.create({ ownerId: user._id, name: user.name || "Minha Luna" });
  }
  return workspace;
}

export function createAccountRouter() {
  const router = express.Router();
  router.use(loadAccount);

  router.get("/register", (req, res) => {
    if (req.account) return res.redirect(req.account.user.emailVerified ? "/app" : "/verify");
    res.render("register", { error: "", values: {} });
  });

  router.post("/register", requireDb, async (req, res) => {
    if (tooManyAttempts(req, 10, undefined, "register")) {
      return res.status(429).render("register", { error: "Muitas tentativas. Aguarde alguns minutos.", values: req.body || {} });
    }
    const body = req.body || {};
    try {
      const email = validateEmail(body.email);
      const password = validatePassword(body.password);
      const name = sanitizeName(body.name, "Minha Luna");
      if (await AccountUser.findOne({ email }).lean()) {
        throw new Error("Já existe uma conta com este e-mail.");
      }
      const user = await AccountUser.create({
        email,
        name,
        passwordHash: await hashPassword(password)
      });
      await Workspace.create({ ownerId: user._id, name });
      const token = await createSession(user._id);
      setSessionCookie(res, token);
      let sent = 1;
      try {
        await sendVerificationCode(user);
      } catch (mailError) {
        sent = 0;
        console.error("❌ Falha ao enviar confirmação:", mailError.message);
      }
      res.redirect(`/verify?email=${encodeURIComponent(user.email)}&sent=${sent}`);
    } catch (error) {
      const status = error.code === 11000 ? 409 : 400;
      res.status(status).render("register", {
        error: error.code === 11000 ? "Já existe uma conta com este e-mail." : safeMessage(error),
        values: { name: body.name || "", email: body.email || "" }
      });
    }
  });

  router.get("/login", (req, res) => {
    if (req.account) return res.redirect(req.account.user.emailVerified ? "/app" : "/verify");
    const gateError = String(req.query.gate || "") === "1";
    res.render("login", {
      error: gateError ? "Acesso rápido inválido. Entre com sua conta ou crie uma." : "",
      notice: String(req.query.notice || ""),
      values: {},
      next: safeNextPath(req.query.next)
    });
  });

  router.post("/login", requireDb, async (req, res) => {
    if (tooManyAttempts(req, 20, undefined, "login")) {
      return res.status(429).render("login", { error: "Muitas tentativas. Aguarde alguns minutos.", notice: "", values: req.body || {}, next: safeNextPath(req.body?.next) });
    }
    const body = req.body || {};
    try {
      const email = validateEmail(body.email);
      const password = String(body.password || "");
      const user = await AccountUser.findOne({ email });
      const ok = user && await verifyPassword(password, user.passwordHash);
      if (!ok) throw new Error("E-mail ou senha incorretos.");
      const token = await createSession(user._id);
      setSessionCookie(res, token);
      setGateCookie(res);
      const target = safeNextPath(body.next, "/app");
      res.redirect(user.emailVerified ? target : `/verify?email=${encodeURIComponent(user.email)}`);
    } catch (error) {
      res.status(401).render("login", {
        error: safeMessage(error, "E-mail ou senha incorretos."),
        notice: "",
        values: { email: body.email || "" },
        next: safeNextPath(body.next)
      });
    }
  });

  router.post("/logout", async (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token && dbReady()) {
      await AccountSession.deleteOne({ tokenHash: hashToken(token) }).catch(() => {});
    }
    clearSessionCookie(res);
    clearGateCookie(res);
    res.redirect("/login");
  });

  router.get("/verify", (req, res) => {
    if (req.account?.user?.emailVerified) return res.redirect("/app");
    res.render("verify", {
      email: String(req.query.email || req.account?.user?.email || ""),
      sent: String(req.query.sent || ""),
      notice: "",
      error: ""
    });
  });

  router.post("/verify", requireDb, async (req, res) => {
    if (tooManyAttempts(req, 20, undefined, "verify")) {
      return res.status(429).render("verify", { email: req.body?.email || "", sent: "", notice: "", error: "Muitas tentativas. Aguarde alguns minutos." });
    }
    const body = req.body || {};
    try {
      const email = validateEmail(body.email);
      if (req.account && req.account.user.email !== email) {
        throw new Error("Use o e-mail da conta que está logada.");
      }
      const code = String(body.code || "").replace(/\D/g, "").slice(0, 6);
      if (!/^\d{6}$/.test(code)) throw new Error("Informe o código de 6 dígitos.");
      const user = await AccountUser.findOne({ email });
      if (!user) throw new Error("Código inválido ou expirado.");
      if (user.emailVerified) return res.redirect("/app");
      if (!user.verificationCodeHash || !user.verificationExpiresAt || user.verificationExpiresAt < new Date()) {
        throw new Error("Código expirado. Peça um novo código.");
      }
      if ((user.verificationAttempts || 0) >= 8) {
        throw new Error("Muitas tentativas. Peça um novo código.");
      }
      if (hashToken(code) !== user.verificationCodeHash) {
        user.verificationAttempts = (user.verificationAttempts || 0) + 1;
        await user.save();
        throw new Error("Código inválido.");
      }
      user.emailVerified = true;
      user.emailVerifiedAt = new Date();
      user.verificationCodeHash = "";
      user.verificationExpiresAt = null;
      user.verificationAttempts = 0;
      await user.save();
      if (!req.account) {
        const token = await createSession(user._id);
        setSessionCookie(res, token);
      }
      res.redirect("/app");
    } catch (error) {
      res.status(400).render("verify", {
        email: body.email || "",
        sent: "",
        notice: "",
        error: safeMessage(error)
      });
    }
  });

  router.post("/verify/resend", requireDb, async (req, res) => {
    const body = req.body || {};
    try {
      const email = validateEmail(body.email);
      const user = await AccountUser.findOne({ email });
      if (user && !user.emailVerified) await sendVerificationCode(user);
      res.render("verify", {
        email,
        sent: "1",
        notice: "Se a conta existir, enviamos um novo código.",
        error: ""
      });
    } catch (error) {
      res.status(400).render("verify", { email: body.email || "", sent: "", notice: "", error: safeMessage(error) });
    }
  });

  router.get("/forgot-password", (req, res) => {
    res.render("forgot-password", { error: "", notice: "" });
  });

  router.post("/forgot-password", requireDb, async (req, res) => {
    const body = req.body || {};
    try {
      const email = validateEmail(body.email);
      const user = await AccountUser.findOne({ email });
      if (user) {
        try {
          await sendResetEmail(user);
        } catch (mailError) {
          console.error("❌ Falha ao enviar reset:", mailError.message);
        }
      }
      res.render("forgot-password", {
        error: "",
        notice: "Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha."
      });
    } catch (error) {
      res.status(400).render("forgot-password", { error: safeMessage(error), notice: "" });
    }
  });

  router.get("/reset-password", (req, res) => {
    res.render("reset-password", { token: String(req.query.token || ""), error: "", notice: "" });
  });

  router.post("/reset-password", requireDb, async (req, res) => {
    const body = req.body || {};
    const token = String(body.token || "");
    try {
      const password = validatePassword(body.password);
      if (password !== String(body.confirmPassword || "")) {
        throw new Error("As senhas não conferem.");
      }
      const user = await AccountUser.findOne({
        resetTokenHash: hashToken(token),
        resetExpiresAt: { $gt: new Date() }
      });
      if (!user) throw new Error("Link inválido ou expirado. Peça um novo.");
      user.passwordHash = await hashPassword(password);
      user.resetTokenHash = "";
      user.resetExpiresAt = null;
      await user.save();
      await AccountSession.deleteMany({ userId: user._id });
      res.redirect("/login?notice=" + encodeURIComponent("Senha alterada. Entre com a nova senha."));
    } catch (error) {
      res.status(400).render("reset-password", { token, error: safeMessage(error), notice: "" });
    }
  });

  router.get("/app", requireAuth, requireVerified, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      res.render("account", {
        account: req.account.user,
        workspace: publicWorkspace(workspace),
        providers: AI_PROVIDERS,
        notice: String(req.query.notice || ""),
        error: String(req.query.error || "")
      });
    } catch (error) {
      res.status(500).render("account", {
        account: req.account.user,
        workspace: null,
        providers: AI_PROVIDERS,
        notice: "",
        error: safeMessage(error)
      });
    }
  });

  router.get("/app/chat", requireAuth, requireVerified, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      res.render("tenant-chat", {
        account: req.account.user,
        workspace: publicWorkspace(workspace)
      });
    } catch (error) {
      res.status(500).render("tenant-chat", {
        account: req.account.user,
        workspace: null,
        error: safeMessage(error)
      });
    }
  });

  registerPetRoutes(router, {
    requireAuth,
    requireVerified,
    requireDb,
    ensureWorkspace,
    safeMessage
  });

  router.post("/api/tenant/chat", requireAuth, requireVerified, requireDb, async (req, res) => {
    const message = String(req.body?.message || "").trim().slice(0, 2000);
    if (!message) {
      return res.status(400).json({ success: false, error: "Diga alguma coisa." });
    }
    if (!allowTenantChat(req.account.user._id)) {
      return res.status(429).json({
        success: false,
        error: "Muitas mensagens em pouco tempo. Respira e tenta de novo em alguns minutos.",
        reply: "Calma, tô sem fôlego. Tenta de novo daqui a pouco."
      });
    }
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const runtime = await getTenantRuntime({ user: req.account.user, workspace });
      const result = await runtime.chat(message);
      res.json({ success: true, ...result });
    } catch (error) {
      console.error("❌ Erro no chat do tenant:", error.message);
      res.status(500).json({
        success: false,
        error: "Não consegui responder agora. Tenta de novo.",
        reply: "Deu ruim aqui. Tenta de novo em alguns segundos."
      });
    }
  });

  router.get("/api/tenant/state", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const runtime = await getTenantRuntime({ user: req.account.user, workspace });
      res.json({
        success: true,
        state: runtime.snapshot(),
        aiConfigured: isWorkspaceAiConfigured(workspace),
        mongoConfigured: Boolean(workspace.mongo?.uriEncrypted)
      });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.put("/api/tenant/personality", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const runtime = await getTenantRuntime({ user: req.account.user, workspace });
      const state = await runtime.updatePersonality(req.body || {});
      res.json({ success: true, state });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({
      success: true,
      account: {
        id: req.account.user._id,
        email: req.account.user.email,
        name: req.account.user.name,
        emailVerified: Boolean(req.account.user.emailVerified)
      }
    });
  });

  router.get("/api/account", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      res.json({ success: true, workspace: publicWorkspace(workspace) });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.put("/api/account/ai", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const hasStoredKey = Boolean(workspace.ai?.keyEncrypted);
      const config = validateAiConfig(req.body || {}, { hasStoredKey });
      workspace.ai.provider = config.provider;
      workspace.ai.model = config.model;
      workspace.ai.baseUrl = config.baseUrl;
      if (config.apiKey) {
        workspace.ai.keyEncrypted = encryptSecret(config.apiKey);
        workspace.ai.keyLast4 = last4(config.apiKey);
      }
      workspace.ai.status = "saved";
      workspace.ai.lastError = "";
      await workspace.save();
      await invalidateTenantRuntime(req.account.user._id);
      res.json({ success: true, workspace: publicWorkspace(workspace) });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.put("/api/account/mongo", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const provided = String(req.body?.uri || "").trim();
      const uri = provided || (workspace.mongo?.uriEncrypted ? decryptSecret(workspace.mongo.uriEncrypted) : "");
      if (!uri) throw new Error("Informe a URI do MongoDB.");
      const parsed = validateMongoUri(uri);
      if (provided) workspace.mongo.uriEncrypted = encryptSecret(uri);
      workspace.mongo.host = parsed.host;
      workspace.mongo.database = parsed.database;
      workspace.mongo.status = "saved";
      workspace.mongo.lastError = "";
      await workspace.save();
      await invalidateTenantRuntime(req.account.user._id);
      res.json({ success: true, workspace: publicWorkspace(workspace) });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/account/test-ai", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const body = req.body || {};
      const storedKey = workspace.ai?.keyEncrypted ? decryptSecret(workspace.ai.keyEncrypted) : "";
      const config = validateAiConfig({
        provider: body.provider,
        model: body.model,
        baseUrl: body.baseUrl,
        apiKey: body.apiKey || storedKey
      }, { hasStoredKey: Boolean(storedKey) });
      const result = await testAiConfig(config);
      workspace.ai.provider = config.provider;
      workspace.ai.model = config.model;
      workspace.ai.baseUrl = config.baseUrl;
      if (config.apiKey && config.apiKey !== storedKey) {
        workspace.ai.keyEncrypted = encryptSecret(config.apiKey);
        workspace.ai.keyLast4 = last4(config.apiKey);
      }
      workspace.ai.status = "ok";
      workspace.ai.lastCheckedAt = new Date();
      workspace.ai.lastError = "";
      await workspace.save();
      await invalidateTenantRuntime(req.account.user._id);
      res.json({ success: true, result, workspace: publicWorkspace(workspace) });
    } catch (error) {
      await markAiError(req.account.user._id, error);
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/account/test-mongo", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const body = req.body || {};
      const uri = String(body.uri || "").trim() ||
        (workspace.mongo?.uriEncrypted ? decryptSecret(workspace.mongo.uriEncrypted) : "");
      const parsed = validateMongoUri(uri);
      const result = await testMongoUri(uri);
      workspace.mongo.host = parsed.host;
      workspace.mongo.database = parsed.database;
      workspace.mongo.status = "ok";
      workspace.mongo.lastCheckedAt = new Date();
      workspace.mongo.lastError = "";
      await workspace.save();
      await invalidateTenantRuntime(req.account.user._id);
      res.json({ success: true, result, workspace: publicWorkspace(workspace) });
    } catch (error) {
      await markMongoError(req.account.user._id, error);
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  async function markAiError(userId, error) {
    try {
      const workspace = await Workspace.findOne({ ownerId: userId });
      if (!workspace) return;
      workspace.ai.status = "error";
      workspace.ai.lastCheckedAt = new Date();
      workspace.ai.lastError = safeMessage(error);
      await workspace.save();
    } catch {}
  }

  async function markMongoError(userId, error) {
    try {
      const workspace = await Workspace.findOne({ ownerId: userId });
      if (!workspace) return;
      workspace.mongo.status = "error";
      workspace.mongo.lastCheckedAt = new Date();
      workspace.mongo.lastError = safeMessage(error);
      await workspace.save();
    } catch {}
  }

  router.put("/api/account/password", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const body = req.body || {};
      const user = await AccountUser.findById(req.account.user._id);
      const current = String(body.currentPassword || "");
      if (!user || !(await verifyPassword(current, user.passwordHash))) {
        throw new Error("Senha atual incorreta.");
      }
      const next = validatePassword(body.newPassword);
      user.passwordHash = await hashPassword(next);
      await user.save();
      const currentToken = readCookie(req, SESSION_COOKIE);
      await AccountSession.deleteMany({
        userId: user._id,
        ...(currentToken ? { tokenHash: { $ne: hashToken(currentToken) } } : {})
      });
      res.json({ success: true });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.put("/api/account/consent", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const body = req.body || {};
      const retention = Number(body.retentionDays);
      workspace.consent.storeConversations = Boolean(body.storeConversations);
      workspace.consent.useForMemory = Boolean(body.useForMemory);
      workspace.consent.useForTraining = Boolean(body.useForTraining);
      workspace.consent.retentionDays = [30, 90, 365].includes(retention) ? retention : 30;
      await workspace.save();
      await invalidateTenantRuntime(req.account.user._id);
      res.json({ success: true, workspace: publicWorkspace(workspace) });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  return router;
}
