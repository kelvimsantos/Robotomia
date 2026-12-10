import express from "express";
import { isGateOpen } from "../gate.js";
import {
  diagnoseCloudflareAccess, generateImage, imageGenerationConfig, verifyCloudflareToken
} from "./cloudflare.js";
import {
  cleanupOldImages, deleteImage, imagePath, listImages, saveImage, TEMP_IMAGE_MAX_AGE_MS
} from "./tempStore.js";

function pageAccount(req) {
  return req.account?.user || { name: "Administrador", email: "acesso rápido" };
}

function requireAdminApi(req, res, next) {
  if (isGateOpen(req)) return next();
  return res.status(403).json({ success: false, error: "Acesso restrito ao administrador." });
}

function requireAdminPage(req, res, next) {
  if (isGateOpen(req)) return next();
  if (!req.account) {
    return res.redirect(`/gate?next=${encodeURIComponent(req.originalUrl)}`);
  }
  return res.status(403).render("images-forbidden", { account: pageAccount(req) });
}

function createLimiter({ limit = 10, windowMs = 60_000 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip || "unknown";
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((time) => now - time < windowMs);
    if (recent.length >= limit) {
      return res.status(429).json({
        success: false,
        error: "Muitas gerações em pouco tempo. Aguarde um minuto."
      });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createImageApiRouter({
  generator = generateImage,
  config = imageGenerationConfig,
  verifyToken = verifyCloudflareToken,
  diagnoseAccess = diagnoseCloudflareAccess,
  store = { saveImage, imagePath, listImages, deleteImage, cleanupOldImages }
} = {}) {
  const router = express.Router();
  const limiter = createLimiter();

  router.get("/config", requireAdminApi, (req, res) => {
    const settings = config();
    return res.json({
      success: true,
      configured: settings.configured,
      model: settings.model,
      tempMaxAgeMs: TEMP_IMAGE_MAX_AGE_MS
    });
  });

  router.get("/diagnose", requireAdminApi, async (req, res) => {
    try {
      const result = await verifyToken();
      return res.json({ success: true, ...result });
    } catch (error) {
      return res.status(502).json({
        success: false,
        error: error.message || "Falha ao verificar o token da Cloudflare."
      });
    }
  });

  router.get("/diagnose/access", requireAdminApi, async (req, res) => {
    try {
      const result = await diagnoseAccess();
      return res.json({ success: true, ...result });
    } catch (error) {
      return res.status(502).json({
        success: false,
        error: error.message || "Falha ao diagnosticar o acesso à Cloudflare."
      });
    }
  });

  router.post("/generate", requireAdminApi, limiter, async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || "").trim();
      const steps = Number(req.body?.steps || 4);
      if (!prompt) {
        return res.status(400).json({ success: false, error: "Descreva a imagem que você quer gerar." });
      }
      if (prompt.length > 2048) {
        return res.status(400).json({ success: false, error: "O prompt deve ter no máximo 2048 caracteres." });
      }

      await store.cleanupOldImages();
      const result = await generator({ prompt, steps });
      const createdAt = new Date().toISOString();
      const id = await store.saveImage(result.buffer, {
        prompt,
        steps: result.steps,
        model: result.model,
        mime: result.contentType || "image/jpeg",
        createdAt
      });
      return res.json({
        success: true,
        image: {
          id,
          url: `/api/images/${id}`,
          prompt,
          steps: result.steps,
          model: result.model,
          createdAt
        }
      });
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        error: error.message || "Falha ao gerar imagem.",
        code: error.code || "image_error",
        providerStatus: error.providerStatus || null,
        providerCode: error.providerCode || null
      });
    }
  });

  router.get("/", requireAdminApi, async (req, res) => {
    const images = await store.listImages();
    return res.json({ success: true, images });
  });

  router.delete("/:id", requireAdminApi, async (req, res) => {
    const deleted = await store.deleteImage(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Imagem não encontrada." });
    }
    return res.json({ success: true });
  });

  router.get("/:id", requireAdminApi, async (req, res) => {
    const file = await store.imagePath(req.params.id);
    if (!file) {
      return res.status(404).json({ success: false, error: "Imagem expirada ou não encontrada." });
    }
    return res.sendFile(file, {
      headers: { "Cache-Control": "private, max-age=3600" }
    });
  });

  return router;
}

export function createImagePageRouter({ config = imageGenerationConfig } = {}) {
  const router = express.Router();

  router.get("/", requireAdminPage, (req, res) => {
    const settings = config();
    res.render("images", {
      account: pageAccount(req),
      configured: settings.configured,
      model: settings.model,
      tempMaxAgeMinutes: Math.round(TEMP_IMAGE_MAX_AGE_MS / 60_000)
    });
  });

  return router;
}
