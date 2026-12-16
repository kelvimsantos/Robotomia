// server/index.js - VERSÃO SIMPLIFICADA E FUNCIONAL
import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import {
  loadRecentInteractionsFromDb, loadInteractionsByDate, markAsImportant,
  loadImportantMemoriesFromDb, loadContextMemoriesByTags, listMemoryTypes,
  seedMemoryTypes, saveRobotStateToDb, loadRobotStateFromDb,
  searchDailyMemories, searchMemory,
  deleteMemoriesByDate, resetMemoryTables, resetRobotStateInDb
} from "./memory/persistence.js";
import { startDailySummaryWorker, summarizePendingDays } from "./memory/dailySummary.js";
import { getEmotionState, regulateByElapsedTime, restoreEmotion } from "./core/emotion.js";
import {
  getPersonality, applyExplicitPreference, removePreference, setTraits, removeTrait
} from "./core/personality.js";
import { resolvePersona } from "./core/persona.js";
import { chooseAnimation } from "./core/animationDirector.js";
import { buildIdleThought } from "./core/idleMind.js";
import {
  voiceSummary, voicePromptSection, normalizeVoice, voicePreviewSample
} from "./core/voiceStyle.js";
import { askGroq } from "./ai/groq.js";
import { importSketchfabModel } from "./core/sketchfab.js";
import {
  getAspirations, getKnownTopics, getExperience, getIdentity, setRobotName,
  restoreRobotState, restoreExperience, setVoice
} from "./core/robotState.js";
import { getRecentInteractions, clearWorkingMemory } from "./memory/unifiedMemory.js";
import { transcribeAudio } from "./ai/transcription.js";
import {
  isGateOpen, safeNextPath, renderGate, handleGateLogin, handleGateLogout
} from "./gate.js";
import { tenantRuntimeStats } from "./tenant/runtime.js";
import {
  parseBodyUpload, saveBodyModel, getBodyMeta, getBodyFile,
  deleteBodyModel, setBodyAnimation, bodyMime, BODY_ANIMATIONS
} from "./memory/bodyModel.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set("trust proxy", 1);
// Limite maior para receber áudio gravado no navegador (base64) na rota de transcrição
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../client/views"));

// Configura rotas dinamicamente
const setupApp = async () => {
  try {
    // 1. Importa episodicMemory (agora existe)
    const { episodicMemory } = await import("./core/episodicMemory.js");
    console.log('✅ episodicMemory carregada');
    
    // 2. Importa chatController
    const chatController = await import("./controllers/chatController.js");
    console.log('✅ chatController carregado');
    
    // 2.1 Módulo ALEXA (skill) — ativo/inativo según config, nunca rompe el resto
    const alexaRoutes = await import("./routes/alexa.routes.js");
    app.use("/api/alexa", alexaRoutes.default);
    console.log('✅ Ruta /api/alexa configurada (módulo Alexa)');
    
    // 3. Acesso rápido: a entrada principal pede a senha antes de abrir o chat
    app.get("/gate", (req, res) => {
      if (isGateOpen(req)) return res.redirect(safeNextPath(req.query.next));
      renderGate(req, res);
    });
    app.post("/gate", handleGateLogin);
    app.get("/gate/logout", handleGateLogout);
    app.get("/", (req, res) => {
      if (!isGateOpen(req)) return renderGate(req, res);
      res.render("index", {
        robotName: getIdentity().name,
        robotStatus: "Sistema de memória ativo"
      });
    });
    
    // Rota principal
    if (chatController.chat) {
      app.post("/chat", chatController.chat);
      console.log('✅ Rota /chat configurada');
    }

    // 👤 Contas, login e configuração da instância do usuário
    const accountRoutes = await import("./account/routes.js");
    app.use(accountRoutes.loadAccount);
    app.use(accountRoutes.createAccountRouter());
    console.log('✅ Contas e instâncias configuradas');

    // 🎨 Estúdio de Imagens — Cloudflare Workers AI, restrito ao admin
    const imageRoutes = await import("./images/routes.js");
    const { imageGenerationConfig } = await import("./images/cloudflare.js");
    app.use("/api/images", imageRoutes.createImageApiRouter());
    app.use("/app/images", imageRoutes.createImagePageRouter());
    if (!imageGenerationConfig().configured) {
      console.warn('⚠️ Estúdio de Imagens sem CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN; a página abrirá em modo configuração.');
    }
    console.log('🎨 Estúdio de Imagens configurado em /app/images');

    // 🧪 Oficina de Evolução — módulo separado, desligado por padrão
    const { isEvolutionEnabled, createEvolutionModule } = await import("./evolution/index.js");
    if (isEvolutionEnabled()) {
      const evolution = createEvolutionModule();
      app.use("/api/evolution", evolution.apiRouter);
      app.use("/app/evolution", evolution.pageRouter);
      if (!evolution.config.openhands.apiKey) {
        console.warn('⚠️ Oficina de Evolução ativa sem OPENHANDS_CLOUD_API_KEY; execuções ficarão bloqueadas.');
      }
      console.log('✅ Oficina de Evolução configurada em /app/evolution');
    } else {
      app.get("/app/evolution", (req, res) => {
        res.render("evolution-disabled", {
          account: req.account?.user || { name: "Acesso de teste", email: "gate" }
        });
      });
      console.log('ℹ️ Oficina de Evolução desativada; configure EVOLUTION_ENABLED=true para ligar.');
    }
    // 💬 Dev Chat — conversa com OpenHands e aprovação antes do commit
    const { isDevChatEnabled, createDevChatModule } = await import("./dev-chat/index.js");
    if (isDevChatEnabled()) {
      const devChat = createDevChatModule();
      app.use("/api/dev-chat", devChat.apiRouter);
      app.use("/app/dev-chat", devChat.pageRouter);
      if (!devChat.config.openhands.apiKey) {
        console.warn('⚠️ Dev Chat ativo sem OPENHANDS_CLOUD_API_KEY; conversas ficarão bloqueadas.');
      }
      console.log('💬 Dev Chat configurado em /app/dev-chat');
    } else {
      const renderDevChatDisabled = (req, res) => {
        res.render("dev-chat-disabled", {
          account: req.account?.user || { name: "Acesso de teste", email: "gate" }
        });
      };
      app.get("/app/dev-chat", renderDevChatDisabled);
      app.get("/app/dev-chat/:id", renderDevChatDisabled);
      console.log('ℹ️ Dev Chat desativado; configure DEV_CHAT_ENABLED=true para ligar.');
    }

    console.log('🔐 Acesso rápido: GET /gate · POST /gate');

    // 🎤 Transcrição de áudio gravado (Speech-to-Text via Groq Whisper)
    app.post("/api/transcribe", async (req, res) => {
      try {
        const rawAudio = String(req.body?.audio || "");
        const mimeType = String(req.body?.mimeType || "audio/webm");
        if (!rawAudio) {
          return res.status(400).json({ success: false, error: "Áudio não enviado." });
        }

        const base64 = rawAudio.replace(/^data:[^;]+;base64,/, "");
        const buffer = Buffer.from(base64, "base64");
        if (!buffer.length) {
          return res.status(400).json({ success: false, error: "Áudio inválido." });
        }

        const result = await transcribeAudio(buffer, mimeType);
        if (!result.text) {
          return res.status(422).json({ success: false, error: "Não entendi o áudio. Tente falar mais perto do microfone." });
        }

        console.log(`🎤 Áudio transcrito (${buffer.length} bytes): "${result.text.substring(0, 80)}"`);
        res.json({ success: true, text: result.text, language: result.language, duration: result.duration });
      } catch (err) {
        console.error("🎤 Erro na transcrição:", err.message);
        res.status(502).json({ success: false, error: err.message });
      }
    });
    console.log('✅ Rota /api/transcribe configurada');
    
    // Rotas extras se existirem
    if (chatController.saveToDatabase) {
      app.post("/api/save-memory", chatController.saveToDatabase);
      console.log('✅ Rota /api/save-memory configurada');
    }
    
    if (chatController.getRecentMemories) {
      app.get("/api/recent-memories", chatController.getRecentMemories);
      console.log('✅ Rota /api/recent-memories configurada');
    }
    
    // Rota para estado atual (emoções + personalidade REALES, contexto para o front)
    app.get("/api/current-state", (req, res) => {
      const mood = regulateByElapsedTime(); // aplica el paso del tiempo al leer
      const pers = getPersonality();
      const persona = resolvePersona({
        topics: getKnownTopics().slice(0, 3).map((t) => t.topic)
      });
      const animation = chooseAnimation({ mood });
      const voice = voiceSummary({ voice: getPersonality().voice, mood });
      res.json({
        success: true,
        identity: getIdentity(),
        mood, // happiness, stress, energy, emotion
        persona: { id: persona.id, label: persona.label },
        animation: animation.name,
        animationInfo: animation,
        voice,
        personality: {
          ...pers,
          aspirations: getAspirations(),
          knownTopics: getKnownTopics(),
          experience: getExperience()
        },
        memoryCount: getRecentInteractions(20).length,
        timestamp: new Date().toISOString()
      });
    });

    // 💾 Memórias: últimas e por data (momentos com data)
    app.get("/api/memories", async (req, res) => {
      const limit = Math.min(Number(req.query.limit) || 20, 100);
      const date = req.query.data || req.query.date;
      const memories = date
        ? await loadInteractionsByDate(date, limit)
        : await loadRecentInteractionsFromDb(limit);
      res.json({ success: true, count: memories.length, memories });
    });

    // ⭐ Marca um momento como importante (copiando para a TABELA DEDICADA)
    app.post("/api/memories/:id/importante", async (req, res) => {
      const updated = await markAsImportant(req.params.id);
      if (updated) {
        res.json({ success: true, memory: updated });
      } else {
        res.status(404).json({ success: false, error: "Moment not found" });
      }
    });

    // ⭐ MomentoS IMPORTANTES da tabela dedicada (resgatável por data/contexto)
    app.get("/api/memories/importantes", async (req, res) => {
      const limit = Math.min(Number(req.query.limit) || 10, 100);
      const memories = await loadImportantMemoriesFromDb({
        limit,
        date: req.query.data || req.query.date
      });
      res.json({ success: true, count: memories.length, memories });
    });

    // 🆔 Perfil: identidade (nome) + humor + personalidade + experiência
    app.get("/api/profile", (req, res) => {
      const pers = getPersonality();
      const mood = regulateByElapsedTime();
      res.json({
        success: true,
        identity: getIdentity(),
        mood,
        voice: voiceSummary({ voice: pers.voice, mood }),
        personality: {
          ...pers,
          aspirations: getAspirations(),
          knownTopics: getKnownTopics(),
          experience: getExperience()
        }
      });
    });

    // 🆔 Escolher o nome do robô (persistido no banco)
    app.put("/api/profile/name", async (req, res) => {
      const name = String(req.body.name || "").trim();
      if (!name) return res.status(400).json({ success: false, error: "Informe um nome" });
      const identity = setRobotName(name, req.body.creator);
      const mood = getEmotionState();
      const pers = getPersonality();
      await saveRobotStateToDb({
        emotionState: mood,
        personality: {
          traits: pers.traits,
          likes: pers.likes,
          dislikes: pers.dislikes,
          aspirations: pers.aspirations,
          knownTopics: pers.knownTopics,
          preferences: pers.preferences,
          voice: pers.voice
        },
        experience: getExperience(),
        identity
      });
      res.json({ success: true, identity });
    });

    // 🗣️ Escolher voz/registro e atitude base (persistido no banco)
    app.put("/api/profile/voice", async (req, res) => {
      const voice = setVoice({ style: req.body?.style, attitude: req.body?.attitude });
      const mood = getEmotionState();
      const pers = getPersonality();
      await saveRobotStateToDb({
        emotionState: mood,
        personality: {
          traits: pers.traits,
          likes: pers.likes,
          dislikes: pers.dislikes,
          aspirations: pers.aspirations,
          knownTopics: pers.knownTopics,
          preferences: pers.preferences,
          voice: pers.voice
        },
        experience: getExperience(),
        identity: getIdentity()
      });
      res.json({ success: true, voice: voiceSummary({ voice, mood }) });
    });

    // 💭 Ronda proativa: pensamento curto quando o usuário fica em silêncio
    const idleCooldowns = new Map();
    app.post("/api/idle-thought", async (req, res) => {
      if (!isGateOpen(req)) {
        return res.status(403).json({ success: false, error: "Acesso restrito." });
      }
      if (process.env.IDLE_THOUGHT_ENABLED === "false") {
        return res.json({ success: false, reason: "disabled" });
      }
      const key = req.ip || req.socket?.remoteAddress || "local";
      const now = Date.now();
      const cooldown = Number(process.env.IDLE_THOUGHT_COOLDOWN_MS || 15000);
      if (now - (idleCooldowns.get(key) || 0) < cooldown) {
        return res.status(429).json({ success: false, reason: "cooldown" });
      }
      try {
        let recent = getRecentInteractions(10);
        if (!recent.length) {
          const fromDb = await loadRecentInteractionsFromDb(10);
          recent = (fromDb || []).map((item) => ({
            topics: item.topics || [],
            user: item.user,
            bot: item.bot,
            timestamp: item.createdAt
          }));
        }
        const lastReplies = Array.isArray(req.body?.lastReplies)
          ? req.body.lastReplies.map((item) => String(item || "").slice(0, 300)).filter(Boolean).slice(-8)
          : [];
        const lastIntents = Array.isArray(req.body?.lastIntents)
          ? req.body.lastIntents.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean).slice(-6)
          : [];
        const thought = buildIdleThought({
          mood: getEmotionState(),
          personality: getPersonality(),
          knownTopics: getKnownTopics(),
          recent,
          lastTopics: Array.isArray(req.body?.lastTopics) ? req.body.lastTopics : [],
          lastReplies,
          lastIntents
        });
        if (!thought) return res.json({ success: false, reason: "no-topic" });
        idleCooldowns.set(key, now);
        if (idleCooldowns.size > 200) {
          const cutoff = now - 10 * 60 * 1000;
          for (const [id, at] of idleCooldowns.entries()) {
            if (at < cutoff) idleCooldowns.delete(id);
          }
        }
        res.json({ success: true, ...thought });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    });

    // 🎭 Adiciona/remove gostos, desgostos e traços na tela do robô
    app.put("/api/profile/personality", async (req, res) => {
      const list = (value) => (Array.isArray(value) ? value : String(value || "").split(","))
        .map((item) => String(item || "").trim())
        .filter(Boolean)
        .slice(0, 20);
      try {
        const body = req.body || {};
        for (const value of list(body.likes)) applyExplicitPreference({ type: "like", value });
        for (const value of list(body.dislikes)) applyExplicitPreference({ type: "dislike", value });
        for (const value of list(body.removeLikes || body.removeDislikes)) removePreference(value);
        if (body.traits) setTraits(body.traits);
        for (const name of list(body.removeTraits)) removeTrait(name);

        const pers = getPersonality();
        await saveRobotStateToDb({
          emotionState: getEmotionState(),
          personality: {
            traits: pers.traits,
            likes: pers.likes,
            dislikes: pers.dislikes,
            aspirations: pers.aspirations,
            knownTopics: pers.knownTopics,
            preferences: pers.preferences,
            voice: pers.voice
          },
          experience: getExperience(),
          identity: getIdentity()
        });
        res.json({ success: true, personality: pers });
      } catch (error) {
        res.status(400).json({ success: false, error: error.message });
      }
    });

    // 🧪 Testa a voz sem salvar conversa, humor ou memória
    app.post("/api/voice/preview", async (req, res) => {
      try {
        const voice = normalizeVoice({ style: req.body?.style, attitude: req.body?.attitude });
        const mood = getEmotionState();
        const name = getIdentity().name;
        const message = String(req.body?.message || "Oi! Tudo bem? Me conta como você está.")
          .trim()
          .slice(0, 300);
        const prompt = `Você é ${name}, um robô com personalidade própria.
${voicePromptSection({ voice, mood })}

USUÁRIO DISSE:
"${message}"

Responda em texto puro (sem JSON), em 1 a 3 frases, mantendo a voz e a atitude.`;
        const preview = process.env.GROQ_API_KEY
          ? await askGroq(prompt, {
              system: `Você é ${name}. Responda em texto puro, sem JSON, em português, mantendo a voz e a atitude pedidas.`,
              temperature: 0.9,
              maxTokens: 180
            })
          : voicePreviewSample({ voice, mood });
        res.json({ success: true, preview, voice: voiceSummary({ voice, mood }) });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    });

    // 🗂️ Tipos de memória (catálogo da tabela de memórias com datas)
    app.get("/api/memory-types", async (req, res) => {
      const types = await listMemoryTypes();
      res.json({ success: true, count: types.length, types });
    });

    // 🧩 Memórias de contexto (resumo completo por tag, com data)
    app.get("/api/context-memories", async (req, res) => {
      const tag = req.query.tag;
      const limit = Math.min(Number(req.query.limit) || 10, 50);
      const memories = tag
        ? await loadContextMemoriesByTags(String(tag).split(",").map(t => t.trim()).filter(Boolean), limit)
        : [];
      res.json({ success: true, count: memories.length, tag: tag || null, memories });
    });

    // 🗓️ Memória geral: resumos diários com assuntos e datas (filtráveis)
    app.get("/api/daily-memories", async (req, res) => {
      const limit = Math.min(Number(req.query.limit) || 7, 90);
      const memories = await searchDailyMemories({
        topic: req.query.topic || req.query.assunto,
        q: req.query.q,
        date: req.query.date || req.query.data,
        from: req.query.from,
        to: req.query.to,
        limit
      });
      res.json({ success: true, count: memories.length, memories });
    });

    // 🔎 Busca unificada por assunto, texto e/ou data
    app.get("/api/memory/search", async (req, res) => {
      const limit = Math.min(Number(req.query.limit) || 10, 50);
      const query = {
        q: req.query.q,
        topic: req.query.topic || req.query.assunto,
        date: req.query.date || req.query.data,
        from: req.query.from,
        to: req.query.to
      };
      const result = await searchMemory({ ...query, limit });
      res.json({
        success: true,
        query,
        counts: {
          interactions: result.interactions.length,
          contexts: result.contexts.length,
          important: result.important.length,
          daily: result.daily.length
        },
        ...result
      });
    });

    // 🗑️ Apaga tudo que pertence a um dia específico (interações, contextos, importantes e resumo)
    app.delete("/api/memories/date/:date", async (req, res) => {
      try {
        const result = await deleteMemoriesByDate(req.params.date);
        if (req.params.date === new Date().toISOString().slice(0, 10)) {
          clearWorkingMemory();
        }
        res.json({ success: true, ...result });
      } catch (error) {
        res.status(400).json({ success: false, error: error.message });
      }
    });

    // 🧨 Reset das tabelas de memória (opcionalmente inclui estado do robô)
    app.post("/api/memories/reset", async (req, res) => {
      if (req.body?.confirm !== "RESETAR") {
        return res.status(400).json({ success: false, error: "Digite RESETAR para confirmar." });
      }
      try {
        const includeState = req.body?.includeState === true;
        const memories = await resetMemoryTables();
        let state = null;

        if (includeState) {
          state = await resetRobotStateInDb();
          restoreRobotState({
            traits: { curious: 0.8, friendly: 0.7, stubborn: 0.3, playful: 0.6 },
            likes: ["conversar", "aprender", "projetos"],
            dislikes: ["ser ignorada", "silêncio longo"],
            aspirations: ["aprender", "conectar", "explorar"],
            knownTopics: [],
            preferences: [],
            voice: { style: "neutro", attitude: 1 }
          });
          restoreEmotion({
            happiness: 70,
            stress: 20,
            energy: 80,
            emotion: "NEUTRAL",
            lastUpdated: Date.now()
          });
          restoreExperience({});
          setRobotName("Luna", "Você");
        }

        clearWorkingMemory();
        res.json({ success: true, includeState, deleted: memories.deleted, state });
      } catch (error) {
        res.status(500).json({ success: false, error: error.message });
      }
    });

    // 🧍 Corpo 3D: metadados do modelo ativo + animações disponíveis
    app.get("/api/body", async (req, res) => {
      try {
        const model = await getBodyMeta();
        res.json({ success: true, model, animations: BODY_ANIMATIONS });
      } catch (error) {
        res.json({ success: false, model: null, animations: BODY_ANIMATIONS, error: error.message });
      }
    });

    // 🧍 Arquivo binário do modelo (STL/GLB/GLTF)
    app.get("/api/body/file", async (req, res) => {
      try {
        const file = await getBodyFile();
        if (!file) return res.status(404).json({ success: false, error: "Nenhum modelo salvo" });
        res.set("Content-Type", bodyMime(file.format));
        res.set("Cache-Control", "no-store");
        res.send(file.data);
      } catch (error) {
        res.status(503).json({ success: false, error: error.message });
      }
    });

    // 🧍 Salva/substitui o modelo ativo (JSON com base64; limite 6 MB)
    app.post("/api/body", async (req, res) => {
      try {
        const parsed = parseBodyUpload(req.body || {});
        const model = await saveBodyModel({
          ...parsed,
          animation: req.body?.animation,
          animations: req.body?.animations
        });
        res.json({ success: true, model, animations: BODY_ANIMATIONS });
      } catch (error) {
        res.status(400).json({ success: false, error: error.message });
      }
    });

    // 🌐 Importa um modelo do Sketchfab (somente download liberado pelo autor)
    app.post("/api/body/sketchfab", async (req, res) => {
      try {
        const result = await importSketchfabModel({
          input: req.body?.url || req.body?.uid,
          animation: req.body?.animation
        });
        res.json({ success: true, ...result });
      } catch (error) {
        res.status(400).json({ success: false, error: error.message });
      }
    });

    // 🧍 Troca só a animação preferida (sem reenviar o arquivo)
    app.put("/api/body/animation", async (req, res) => {
      try {
        const model = await setBodyAnimation(req.body?.animation);
        if (!model) return res.status(404).json({ success: false, error: "Nenhum modelo salvo" });
        res.json({ success: true, model, animations: BODY_ANIMATIONS });
      } catch (error) {
        res.status(400).json({ success: false, error: error.message });
      }
    });

    // 🧍 Remove o modelo ativo
    app.delete("/api/body", async (req, res) => {
      try {
        await deleteBodyModel();
        res.json({ success: true });
      } catch (error) {
        res.status(503).json({ success: false, error: error.message });
      }
    });

    // 🗓️ Consolidação manual (força o worker a rodar agora)
    app.post("/api/memory/consolidate", async (req, res) => {
      const days = Math.min(Number(req.body?.days) || 7, 60);
      const result = await summarizePendingDays({ days });
      res.json({ success: true, ...result });
    });

    // Rota de saúde
    app.get("/health", (req, res) => {
      const memory = process.memoryUsage();
      res.json({
        status: "healthy",
        memoryCount: episodicMemory.temporaryMemories?.length || 0,
        memory: {
          rssMb: Math.round(memory.rss / 1048576),
          heapUsedMb: Math.round(memory.heapUsed / 1048576),
          heapTotalMb: Math.round(memory.heapTotal / 1048576)
        },
        tenantRuntimes: tenantRuntimeStats(),
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString()
      });
    });
    
    console.log('🚀 Todas as rotas configuradas');
    
  } catch (error) {
    console.error("❌ Erro na configuração:", error.message);
    
    // Fallback mínimo
    app.post("/chat", (req, res) => {
      res.json({ 
        reply: "Sistema iniciando...",
        mood: { happiness: 50, stress: 50, energy: 50 }
      });
    });
    
    app.get("/health", (req, res) => {
      res.json({ status: "starting", error: error.message });
    });
  }
};

// Inicia servidor
const startServer = async () => {
  try {
    const MONGO_URI = process.env.MONGO_URI;
    
    if (!MONGO_URI) {
      console.warn("⚠️  MONGO_URI não configurada, usando memória apenas");
      // 🧠 MODO OFFLINE (spec §20): sem banco, as operações de memória falham
      // rápido em vez de ficarem aguardando uma conexão que não existe.
      mongoose.set("bufferCommands", false);
    } else {
      await mongoose.connect(MONGO_URI);
      console.log("🗄️  MongoDB conectado");
      await seedMemoryTypes(); // garante a tabela de TIPOS DE MEMÓRIA
      // 🗓️ consolida dias pendentes no boot e segue em intervalo (catch-up)
      startDailySummaryWorker();
    }
    
    await setupApp();
    
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`🤖 ${getIdentity().name} online em http://localhost:${PORT}`);
      console.log(`💬 Chat: POST /chat`);
      console.log(`📊 Estado: GET /api/current-state`);
      console.log(`👤 Conta: GET /register · GET /login · GET /app`);
      console.log(`❤️  Saúde: GET /health`);
    });
    
  } catch (error) {
    console.error("💥 Falha ao iniciar:", error.message);
    process.exit(1);
  }
};

startServer();