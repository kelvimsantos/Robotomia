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
    const providerCode = payload?.errors?.find((item) => item.code)?.code;
    const detail = payload?.errors?.map((item) => item.message).filter(Boolean).join("; ")
      || payload?.messages?.join("; ")
      || `Cloudflare retornou HTTP ${response.status}.`;
    let message = `Falha na Cloudflare (HTTP ${response.status}${providerCode ? `, código ${providerCode}` : ""}): ${detail}`;
    if (response.status === 401 || response.status === 403 || providerCode === 10000) {
      message += " Verifique se o token está ativo, se tem permissão Workers AI e se o Account ID pertence à mesma conta.";
    }
    const error = new Error(message);
    error.status = 502;
    error.code = "image_provider_error";
    error.providerStatus = response.status;
    error.providerCode = providerCode || null;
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


export async function verifyCloudflareToken({ env = process.env } = {}) {
  const config = imageGenerationConfig(env);
  if (!config.configured) {
    return {
      configured: false,
      success: false,
      error: "Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no ambiente."
    };
  }

  const response = await fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", {
    headers: { Authorization: `Bearer ${config.apiToken}` }
  });
  const payload = await response.json().catch(() => null);
  return {
    configured: true,
    status: response.status,
    success: Boolean(payload?.success),
    tokenStatus: payload?.result?.status || null,
    errors: payload?.errors || [],
    messages: payload?.messages || [],
    accountIdPresent: Boolean(config.accountId)
  };
}


export async function diagnoseCloudflareAccess({ env = process.env } = {}) {
  const config = imageGenerationConfig(env);
  if (!config.configured) {
    return {
      configured: false,
      error: "Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no ambiente."
    };
  }

  const headers = { Authorization: `Bearer ${config.apiToken}` };
  const accountBase = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.accountId)}`;

  async function read(response) {
    const payload = await response.json().catch(() => null);
    return {
      summary: {
        status: response.status,
        success: Boolean(payload?.success),
        code: payload?.errors?.[0]?.code || null,
        message: payload?.errors?.[0]?.message || null
      },
      payload
    };
  }

  const [
    tokenResult, accountResult, workersAiResult, accountsResult, zonesResult, membershipsResult
  ] = await Promise.all([
    fetch("https://api.cloudflare.com/client/v4/user/tokens/verify", { headers }).then(read),
    fetch(accountBase, { headers }).then(read),
    fetch(`${accountBase}/ai/models/search?per_page=1`, { headers }).then(read),
    fetch("https://api.cloudflare.com/client/v4/accounts?per_page=50", { headers }).then(read),
    fetch("https://api.cloudflare.com/client/v4/zones?per_page=50", { headers }).then(read),
    fetch("https://api.cloudflare.com/client/v4/memberships?per_page=50", { headers }).then(read)
  ]);

  const accountList = Array.isArray(accountsResult.payload?.result) ? accountsResult.payload.result : [];
  const zones = Array.isArray(zonesResult.payload?.result) ? zonesResult.payload.result : [];
  const memberships = Array.isArray(membershipsResult.payload?.result) ? membershipsResult.payload.result : [];

  return {
    configured: true,
    accountIdLength: config.accountId.length,
    token: tokenResult.summary,
    account: accountResult.summary,
    workersAi: workersAiResult.summary,
    accounts: {
      ...accountsResult.summary,
      count: accountList.length,
      configuredAccountFound: accountsResult.summary.success
        ? accountList.some((item) => item.id === config.accountId)
        : null
    },
    zones: {
      ...zonesResult.summary,
      count: zones.length,
      configuredIdIsZone: zonesResult.summary.success
        ? zones.some((item) => item.id === config.accountId)
        : null
    },
    memberships: {
      ...membershipsResult.summary,
      count: memberships.length,
      accounts: memberships
        .map((item) => ({ id: item.account?.id || null, name: item.account?.name || null }))
        .filter((item) => item.id)
    }
  };
}
