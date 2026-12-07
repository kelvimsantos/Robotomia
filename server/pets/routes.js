// server/pets/routes.js
// 🐾 Tela e API do RoboPet. As regras ficam em rules.js; aqui só há validação,
// persistência e transporte HTTP.
import crypto from "node:crypto";
import QRCode from "qrcode";
import { Pet, BattleChallenge, Battle } from "./model.js";
import {
  ELEMENTS, ELEMENT_LABELS, createStarterPet, applyAction, battleNpc, battlePets, publicPet
} from "./rules.js";
import { isGateOpen } from "../gate.js";
import { WORLD_MAPS, sanitizeLocation } from "./world.js";
import { touchPresence, listPresence } from "./presence.js";

const ACTIONS = new Set(["feed", "play", "train", "sleep", "explore"]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function cleanName(value) {
  return String(value || "").trim().slice(0, 24);
}

function appUrl() {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
}

function gateOwnerKey() {
  return `gate:${process.env.APP_GATE_USER || "adm123"}`;
}

function ownerKeyFor(req) {
  if (req.account) return `user:${req.account.user._id}`;
  if (isGateOpen(req)) return gateOwnerKey();
  return "";
}

function ownerFilter(req) {
  if (req.account) return { ownerId: req.account.user._id };
  return { ownerKey: gateOwnerKey() };
}

function requirePetAccess(req, res, next) {
  if (req.account || isGateOpen(req)) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(401).json({ success: false, error: "Entre na sua conta ou use o acesso de teste." });
  }
  return res.redirect(`/gate?next=${encodeURIComponent(req.originalUrl)}`);
}

function verifiedIfAccount(req, res, next) {
  if (!req.account || req.account.user.emailVerified) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(403).json({
      success: false,
      error: "Confirme seu e-mail para continuar.",
      needsVerification: true
    });
  }
  return res.redirect(`/verify?email=${encodeURIComponent(req.account.user.email)}`);
}

function newCode() {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

function challengePublic(challenge, currentOwnerKey) {
  return {
    code: challenge.code,
    status: challenge.status,
    expiresAt: challenge.expiresAt,
    isOwn: challenge.challengerOwnerKey === currentOwnerKey,
    challenger: {
      name: challenge.challengerName,
      element: challenge.challengerElement,
      elementLabel: ELEMENT_LABELS[challenge.challengerElement] || challenge.challengerElement,
      level: challenge.challengerLevel
    }
  };
}

export function registerPetRoutes(router, deps) {
  const { requireAuth, requireDb, ensureWorkspace, safeMessage } = deps;

  router.get("/pets", requirePetAccess, verifiedIfAccount, async (req, res) => {
    try {
      const workspace = req.account ? await ensureWorkspace(req.account.user) : null;
      const pet = await Pet.findOne(ownerFilter(req)).lean();
      res.render("pets", {
        account: req.account?.user || { name: "Visitante de teste", email: "acesso rápido" },
        workspaceName: workspace?.name || "Luna",
        pet: publicPet(pet),
        elements: ELEMENTS,
        gateMode: !req.account
      });
    } catch (error) {
      res.status(500).render("pets", {
        account: req.account?.user || { name: "Visitante de teste", email: "acesso rápido" },
        workspaceName: "Luna",
        pet: null,
        elements: ELEMENTS,
        gateMode: !req.account,
        error: safeMessage(error)
      });
    }
  });

  router.get("/api/pets/me", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const pet = await Pet.findOne(ownerFilter(req)).lean();
      res.json({ success: true, pet: publicPet(pet) });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/location", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const location = sanitizeLocation(req.body || {});
      const pet = await Pet.findOne(ownerFilter(req));
      if (!pet) return res.status(404).json({ success: false, error: "Crie seu pet primeiro." });
      pet.location = location;
      await pet.save();
      res.json({ success: true, location });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/presence", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const location = sanitizeLocation(req.body || {});
      const pet = await Pet.findOne(ownerFilter(req)).select("name element").lean();
      if (!pet) return res.status(404).json({ success: false, error: "Crie seu pet primeiro." });
      const key = ownerKeyFor(req);
      touchPresence(key, {
        petId: pet._id,
        name: pet.name,
        element: pet.element,
        ...location
      });
      res.json({ success: true, others: listPresence(location.map, key) });
    } catch (error) {
      res.status(400).json({ success: false, error: safeMessage(error) });
    }
  });

  router.get("/api/pets/presence", requirePetAccess, verifiedIfAccount, async (req, res) => {
    const map = String(req.query.map || "vila");
    if (!WORLD_MAPS[map]) return res.status(400).json({ success: false, error: "Área inválida." });
    res.json({ success: true, others: listPresence(map, ownerKeyFor(req)) });
  });

  router.post("/api/pets", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    const name = cleanName(req.body?.name);
    const element = String(req.body?.element || "electric");
    if (name.length < 2) {
      return res.status(400).json({ success: false, error: "Escolha um nome com pelo menos 2 letras." });
    }
    if (!ELEMENTS.includes(element)) {
      return res.status(400).json({ success: false, error: "Elemento inválido." });
    }
    try {
      const existing = await Pet.findOne(ownerFilter(req)).select("_id").lean();
      if (existing) {
        return res.status(409).json({ success: false, error: "Esta conta já tem um pet." });
      }
      const workspace = req.account ? await ensureWorkspace(req.account.user) : null;
      const starter = createStarterPet({ name, element });
      const data = {
        ...starter,
        ownerKey: ownerKeyFor(req),
        workspaceId: workspace?._id || null
      };
      if (req.account) data.ownerId = req.account.user._id;
      const pet = await Pet.create(data);
      res.status(201).json({ success: true, pet: publicPet(pet) });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ success: false, error: "Esta conta já tem um pet." });
      }
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/action", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    const action = String(req.body?.action || "");
    if (!ACTIONS.has(action)) {
      return res.status(400).json({ success: false, error: "Ação inválida." });
    }
    try {
      const pet = await Pet.findOne(ownerFilter(req));
      if (!pet) return res.status(404).json({ success: false, error: "Crie seu pet primeiro." });
      const result = applyAction(pet.toObject(), action);
      if (!result.ok) {
        const status = result.reason === "cooldown" ? 429 : 400;
        return res.status(status).json({
          success: false,
          error: result.reason === "cooldown"
            ? "Calma, espere um pouco antes de repetir."
            : result.reason,
          retryInMs: result.retryInMs || 0,
          pet: publicPet(result.pet)
        });
      }
      pet.set(result.pet);
      await pet.save();
      res.json({ success: true, message: result.message, pet: publicPet(pet) });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/battle", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const pet = await Pet.findOne(ownerFilter(req));
      if (!pet) return res.status(404).json({ success: false, error: "Crie seu pet primeiro." });
      const result = battleNpc(pet.toObject());
      if (!result.ok) {
        const status = result.reason === "cooldown" ? 429 : 400;
        return res.status(status).json({
          success: false,
          error: result.reason === "cooldown"
            ? "A arena precisa esfriar. Tenta de novo em instantes."
            : result.reason,
          retryInMs: result.retryInMs || 0,
          pet: publicPet(result.pet)
        });
      }
      pet.set(result.pet);
      await pet.save();
      res.json({ success: true, result: result.result, pet: publicPet(pet) });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/challenge", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const pet = await Pet.findOne(ownerFilter(req)).lean();
      if (!pet) return res.status(404).json({ success: false, error: "Crie seu pet primeiro." });
      const now = Date.now();
      let challenge = null;
      for (let attempt = 0; attempt < 5 && !challenge; attempt += 1) {
        try {
          challenge = await BattleChallenge.create({
            code: newCode(),
            challengerOwnerKey: ownerKeyFor(req),
            challengerPetId: pet._id,
            challengerName: pet.name,
            challengerElement: pet.element,
            challengerLevel: pet.level,
            expiresAt: new Date(now + 10 * 60 * 1000)
          });
        } catch (error) {
          if (error.code !== 11000) throw error;
        }
      }
      if (!challenge) throw new Error("Não consegui gerar um código agora.");
      const link = `${appUrl()}/pets?challenge=${challenge.code}`;
      let qrDataUrl = "";
      try {
        qrDataUrl = await QRCode.toDataURL(link, { margin: 1, width: 220 });
      } catch {
        qrDataUrl = "";
      }
      res.status(201).json({
        success: true,
        challenge: {
          code: challenge.code,
          expiresAt: challenge.expiresAt,
          link,
          qrDataUrl
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.get("/api/pets/challenge/:code", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const code = String(req.params.code || "").trim().toUpperCase();
      const challenge = await BattleChallenge.findOne({ code }).lean();
      if (!challenge) return res.status(404).json({ success: false, error: "Convite não encontrado." });
      if (challenge.expiresAt.getTime() <= Date.now()) {
        return res.status(410).json({ success: false, error: "Este convite expirou." });
      }
      const payload = challengePublic(challenge, ownerKeyFor(req));
      if (challenge.status === "completed" && challenge.battleId) {
        const battle = await Battle.findById(challenge.battleId).lean();
        if (battle) {
          payload.battle = {
            winner: battle.winner,
            challengerName: battle.challengerName,
            opponentName: battle.opponentName,
            xpChallenger: battle.xpChallenger,
            xpOpponent: battle.xpOpponent,
            log: battle.log
          };
        }
      }
      res.json({ success: true, challenge: payload });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/challenge/:code/accept", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const currentKey = ownerKeyFor(req);
    try {
      const opponent = await Pet.findOne(ownerFilter(req));
      if (!opponent) return res.status(404).json({ success: false, error: "Crie seu pet primeiro." });

      const challenge = await BattleChallenge.findOneAndUpdate(
        {
          code,
          status: "pending",
          expiresAt: { $gt: new Date() },
          challengerOwnerKey: { $ne: currentKey }
        },
        { $set: { status: "completed", opponentOwnerKey: currentKey } },
        { new: true }
      );
      if (!challenge) {
        const existing = await BattleChallenge.findOne({ code }).lean();
        if (!existing) return res.status(404).json({ success: false, error: "Convite não encontrado." });
        if (existing.challengerOwnerKey === currentKey) {
          return res.status(400).json({ success: false, error: "Você não pode aceitar o próprio convite." });
        }
        return res.status(409).json({ success: false, error: "Este convite não está mais disponível." });
      }

      const challenger = await Pet.findById(challenge.challengerPetId);
      if (!challenger) {
        await BattleChallenge.updateOne({ _id: challenge._id }, { $set: { status: "declined" } });
        return res.status(404).json({ success: false, error: "O pet desafiante não existe mais." });
      }

      const battle = battlePets(challenger.toObject(), opponent.toObject());
      if (!battle.ok) {
        await BattleChallenge.updateOne({ _id: challenge._id }, { $set: { status: "pending", opponentOwnerKey: "" } });
        const status = battle.reason === "cooldown" ? 429 : 400;
        return res.status(status).json({ success: false, error: battle.reason, retryInMs: battle.retryInMs || 0 });
      }

      challenger.set(battle.challenger);
      opponent.set(battle.opponent);
      await Promise.all([challenger.save(), opponent.save()]);

      const record = await Battle.create({
        challengerOwnerKey: challenge.challengerOwnerKey,
        opponentOwnerKey: currentKey,
        challengerPetId: challenger._id,
        opponentPetId: opponent._id,
        challengerName: challenger.name,
        opponentName: opponent.name,
        winner: battle.result.winner,
        xpChallenger: battle.result.xpChallenger,
        xpOpponent: battle.result.xpOpponent,
        log: battle.result.log,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      });
      challenge.battleId = record._id;
      await challenge.save();

      res.json({
        success: true,
        battleId: String(record._id),
        result: {
          winner: battle.result.winner,
          youWon: battle.result.winner === "opponent",
          xpGained: battle.result.xpOpponent,
          challenger: {
            name: challenger.name,
            element: challenger.element,
            elementLabel: ELEMENT_LABELS[challenger.element] || challenger.element,
            level: challenger.level
          },
          opponent: {
            name: opponent.name,
            element: opponent.element,
            elementLabel: ELEMENT_LABELS[opponent.element] || opponent.element,
            level: opponent.level
          },
          log: battle.result.log
        },
        pet: publicPet(opponent)
      });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.get("/api/pets/battles", requirePetAccess, verifiedIfAccount, requireDb, async (req, res) => {
    try {
      const key = ownerKeyFor(req);
      const battles = await Battle.find({
        $or: [{ challengerOwnerKey: key }, { opponentOwnerKey: key }]
      }).sort({ createdAt: -1 }).limit(10).lean();
      res.json({
        success: true,
        battles: battles.map((battle) => ({
          id: String(battle._id),
          challenger: battle.challengerName,
          opponent: battle.opponentName,
          winner: battle.winner,
          yourSide: battle.challengerOwnerKey === key ? "challenger" : "opponent",
          createdAt: battle.createdAt
        }))
      });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });
}
