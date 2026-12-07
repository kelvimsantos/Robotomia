// server/gate.js
// 🔐 Acesso rápido da tela inicial: libera o chat sem criar conta.
import crypto from "node:crypto";

const COOKIE = "luna_gate";
const MAX_ATTEMPTS = Number(process.env.GATE_MAX_ATTEMPTS || 10);
const WINDOW_MS = Number(process.env.GATE_WINDOW_MINUTES || 15) * 60 * 1000;
const TTL_MS = Number(process.env.GATE_TTL_HOURS || 8) * 60 * 60 * 1000;
const attempts = new Map();

function gateUser() {
  return String(process.env.APP_GATE_USER || "adm123");
}

function gatePassword() {
  return String(process.env.APP_GATE_PASSWORD || "adm123");
}

function secret() {
  return String(process.env.APP_GATE_SECRET || process.env.APP_ENCRYPTION_KEY || "lunatech-gate-dev");
}

function sign(payload) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function safeNextPath(value, fallback = "/") {
  const next = String(value || "").trim();
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  return next;
}

export function checkGateCredentials(username, password) {
  return safeEqual(username, gateUser()) && safeEqual(password, gatePassword());
}

export function createGateToken({ ttlMs = TTL_MS } = {}) {
  const payload = `v1.${Date.now() + ttlMs}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyGateToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const payload = `${parts[0]}.${parts[1]}`;
  if (!safeEqual(parts[2], sign(payload))) return false;
  return Number(parts[1]) > Date.now();
}

function readCookie(req, name) {
  const raw = String(req.headers?.cookie || "");
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return part.slice(index + 1).trim();
      }
    }
  }
  return "";
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: String(process.env.SESSION_COOKIE_SECURE || "").toLowerCase() === "true",
    path: "/",
    maxAge: TTL_MS
  };
}

export function isGateOpen(req) {
  return verifyGateToken(readCookie(req, COOKIE));
}

export function setGateCookie(res) {
  res.cookie(COOKIE, createGateToken(), cookieOptions());
}

export function clearGateCookie(res) {
  res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined });
}

export function gateHintVisible() {
  return process.env.NODE_ENV !== "production" &&
    gateUser() === "adm123" && gatePassword() === "adm123";
}

function tooManyAttempts(req) {
  const key = String(req.ip || req.headers?.["x-forwarded-for"] || "local");
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.start >= WINDOW_MS) {
    attempts.set(key, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

export function renderGate(req, res, { error = "", status = 200 } = {}) {
  res.status(status).render("gate", {
    error,
    showHint: gateHintVisible(),
    next: safeNextPath(req.query?.next)
  });
}

export function handleGateLogin(req, res) {
  if (tooManyAttempts(req)) {
    return renderGate(req, res, { status: 429, error: "Muitas tentativas. Aguarde alguns minutos." });
  }
  const body = req.body || {};
  if (!checkGateCredentials(body.username, body.password)) {
    return res.redirect("/login?gate=1");
  }
  setGateCookie(res);
  res.redirect(safeNextPath(body.next));
}

export function handleGateLogout(req, res) {
  clearGateCookie(res);
  res.redirect("/");
}

if (process.env.NODE_ENV === "production" && gateUser() === "adm123" && gatePassword() === "adm123") {
  console.warn("⚠️ Acesso rápido usando adm123/adm123 em produção. Troque APP_GATE_USER e APP_GATE_PASSWORD.");
}
