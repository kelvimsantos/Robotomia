// server/core/sketchfab.js
// 🌐 Importa um modelo do Sketchfab SOMENTE quando o autor liberou o download.
// Usa a API v3 com token pessoal (SKETCHFAB_API_TOKEN) e mantém o limite de 6 MB.
import { parseBodyUpload, saveBodyModel, MAX_BODY_BYTES } from "../memory/bodyModel.js";

const API_BASE = "https://api.sketchfab.com/v3";
const UID_RE = /[a-f0-9]{32}/i;
const TIMEOUT_MS = 20000;

export function parseSketchfabRef(input) {
  const raw = String(input || "").trim();
  if (!raw) throw new Error("Informe o link ou UID do Sketchfab.");
  if (UID_RE.test(raw) && raw.length === 32) return raw.toLowerCase();

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Link do Sketchfab inválido.");
  }
  if (!/(^|\.)sketchfab\.com$/i.test(url.hostname)) {
    throw new Error("Use um link do sketchfab.com.");
  }

  const parts = url.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1] || "";
  const suffix = last.match(/([a-f0-9]{32})$/i);
  if (suffix) return suffix[1].toLowerCase();
  const whole = parts.find((part) => UID_RE.test(part) && part.length === 32);
  if (whole) return whole.toLowerCase();
  throw new Error("Não encontrei o UID no link do Sketchfab.");
}

export function pickDownloadAsset(download = {}) {
  for (const format of ["glb", "gltf"]) {
    const asset = download[format];
    if (asset && asset.url) {
      return { format, url: asset.url, size: Number(asset.size) || 0 };
    }
  }
  throw new Error("O modelo não oferece GLB/GLTF para download.");
}

function upstreamMessage(status) {
  if (status === 401 || status === 403) return "Token do Sketchfab inválido ou sem permissão de download.";
  if (status === 404) return "Modelo do Sketchfab não encontrado.";
  if (status === 429) return "Limite de requisições do Sketchfab atingido. Tente mais tarde.";
  return `Sketchfab respondeu HTTP ${status}.`;
}

async function downloadLimited(url, fetchImpl) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("URL de download do Sketchfab inválida.");

  const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Falha ao baixar o modelo (HTTP ${res.status}).`);

  const length = Number(res.headers?.get?.("content-length"));
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
    throw new Error(`Modelo maior que ${MAX_BODY_BYTES / 1024 / 1024} MB.`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_BODY_BYTES) {
    throw new Error(`Modelo maior que ${MAX_BODY_BYTES / 1024 / 1024} MB.`);
  }
  return buffer;
}

export async function importSketchfabModel({
  input,
  animation,
  token = process.env.SKETCHFAB_API_TOKEN,
  fetchImpl = fetch,
  saveModel = saveBodyModel
} = {}) {
  const uid = parseSketchfabRef(input);
  if (!token) {
    throw new Error("Configure SKETCHFAB_API_TOKEN no servidor para baixar do Sketchfab.");
  }

  const headers = { Authorization: `Token ${token}` };
  const metaRes = await fetchImpl(`${API_BASE}/models/${uid}`, {
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!metaRes.ok) throw new Error(upstreamMessage(metaRes.status));
  const meta = await metaRes.json();
  if (meta.isDownloadable === false) {
    throw new Error("O autor não liberou o download deste modelo.");
  }

  const dlRes = await fetchImpl(`${API_BASE}/models/${uid}/download`, {
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!dlRes.ok) throw new Error(upstreamMessage(dlRes.status));
  const asset = pickDownloadAsset(await dlRes.json());
  if (asset.size > MAX_BODY_BYTES) {
    throw new Error(`Modelo maior que ${MAX_BODY_BYTES / 1024 / 1024} MB.`);
  }

  const buffer = await downloadLimited(asset.url, fetchImpl);
  let parsed;
  try {
    parsed = parseBodyUpload({
      name: meta.name || `sketchfab-${uid.slice(0, 8)}`,
      format: asset.format,
      dataBase64: buffer.toString("base64")
    });
  } catch (error) {
    throw new Error(`Arquivo do Sketchfab inválido: ${error.message}`);
  }

  const model = await saveModel({ ...parsed, animation, animations: [] });
  return {
    model,
    source: {
      provider: "sketchfab",
      uid,
      name: meta.name || parsed.name,
      author: meta.user?.displayName || meta.user?.username || "",
      license: meta.license?.label || meta.license?.slug || "",
      viewerUrl: meta.viewerUrl || `https://sketchfab.com/3d-models/${uid}`
    }
  };
}
