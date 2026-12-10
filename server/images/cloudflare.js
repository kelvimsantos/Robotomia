import { Buffer } from "node:buffer";

export const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const API_BASE = "https://api.cloudflare.com/client/v4/accounts";

export function imageGenerationConfig(env = process.env) {
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || env.CLOUDFLARE_AI_TOKEN || "").trim();
  return {
    accountId,
    apiToken,
    configured: Boolean(accountId && apiToken),
    model: IMAGE_MODEL
  };
}

export async function generateImage({ prompt, steps = 4, env = process.env } = {}) {
  const config = imageGenerationConfig(env);
  if (!config.configured) {
    const error = new Error("Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no ambiente.");
    error.status = 503;
    error.code = "image_not_configured";
    throw error;
  }

  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) {
    const error = new Error("Descreva a imagem que você quer gerar.");
    error.status = 400;
    error.code = "image_prompt_required";
    throw error;
  }
  if (cleanPrompt.length > 2048) {
    const error = new Error("O prompt deve ter no máximo 2048 caracteres.");
    error.status = 400;
    error.code = "image_prompt_too_long";
    throw error;
  }

  const cleanSteps = Math.min(8, Math.max(1, Number(steps) || 4));
  const response = await fetch(
    `${API_BASE}/${encodeURIComponent(config.accountId)}/ai/run/${IMAGE_MODEL}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt: cleanPrompt, steps: cleanSteps })
    }
  );

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    const detail = payload?.errors?.map((item) => item.message).filter(Boolean).join("; ")
      || payload?.messages?.join("; ")
      || `Cloudflare retornou HTTP ${response.status}.`;
    const error = new Error(`Falha na Cloudflare: ${detail}`);
    error.status = 502;
    error.code = "image_provider_error";
    throw error;
  }

  const base64 = payload?.result?.image;
  if (!base64) {
    const error = new Error("A Cloudflare não retornou a imagem.");
    error.status = 502;
    error.code = "image_provider_empty";
    throw error;
  }

  return {
    buffer: Buffer.from(base64, "base64"),
    contentType: "image/jpeg",
    model: IMAGE_MODEL,
    steps: cleanSteps
  };
}
