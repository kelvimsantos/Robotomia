// server/account/crypto.js
// 🔐 Segredos de conta: hash de senha, criptografia de credenciais e sessão.
import crypto from "crypto";
import bcrypt from "bcryptjs";

let warnedAboutKey = false;

function masterKey() {
  const raw = process.env.APP_ENCRYPTION_KEY;
  if (!raw && !warnedAboutKey) {
    warnedAboutKey = true;
    console.warn("⚠️ APP_ENCRYPTION_KEY ausente: usando chave de desenvolvimento. Configure em produção.");
  }
  // Aceita qualquer string; o SHA-256 normaliza para 32 bytes.
  return crypto.createHash("sha256").update(raw || "luna-dev-only-change-me").digest();
}

export function encryptSecret(plainText) {
  const value = String(plainText || "");
  if (!value) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload) {
  const value = String(payload || "");
  if (!value) return "";
  const [version, iv, tag, data] = value.split(".");
  if (version !== "v1" || !iv || !tag || !data) {
    throw new Error("Credencial criptografada inválida.");
  }
  const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64url")),
    decipher.final()
  ]).toString("utf8");
}

export function last4(secret) {
  const value = String(secret || "");
  return value.length <= 4 ? "••••" : `••••${value.slice(-4)}`;
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

export function randomToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export async function hashPassword(password) {
  return bcrypt.hash(String(password || ""), 12);
}

export async function verifyPassword(password, stored) {
  const hash = String(stored || "");
  if (!hash.startsWith("$2")) return false;
  return bcrypt.compare(String(password || ""), hash);
}

export function randomCode() {
  return String(crypto.randomInt(100000, 1000000));
}
