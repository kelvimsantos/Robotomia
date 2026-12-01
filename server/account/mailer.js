// server/account/mailer.js
// 📧 Envio de e-mail: Resend (API), SMTP (Brevo/Gmail) ou outbox local.
import nodemailer from "nodemailer";

export const outbox = [];
let transporter = null;

function fromAddress() {
  return process.env.MAIL_FROM || "LunaTech <no-reply@lunatech.local>";
}

function getTransporter() {
  if (transporter || !process.env.SMTP_HOST) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined
  });
  return transporter;
}

export async function sendMail({ to, subject, text, html, meta = {} }) {
  const message = {
    from: fromAddress(),
    to,
    subject,
    text,
    html: html || undefined
  };

  if (process.env.RESEND_API_KEY) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`
      },
      body: JSON.stringify({ ...message, to: [to] })
    });
    if (!response.ok) {
      throw new Error(`Falha ao enviar e-mail (HTTP ${response.status}).`);
    }
    return { provider: "resend" };
  }

  const smtp = getTransporter();
  if (smtp) {
    await smtp.sendMail(message);
    return { provider: "smtp" };
  }

  if (process.env.NODE_ENV === "production" && process.env.MAIL_DRIVER !== "outbox") {
    throw new Error("Serviço de e-mail não configurado. Configure RESEND_API_KEY ou SMTP_*.");
  }

  outbox.push({ ...message, meta, at: new Date() });
  console.log(`📧 [dev outbox] ${to} — ${subject}${meta.code ? ` — código ${meta.code}` : ""}${meta.token ? ` — token ${meta.token}` : ""}`);
  return { provider: "outbox" };
}
