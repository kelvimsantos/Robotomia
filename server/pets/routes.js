// server/pets/routes.js
// 🐾 Tela e API do RoboPet. As regras ficam em rules.js; aqui só há validação,
// persistência e transporte HTTP.
import { Pet } from "./model.js";
import {
  ELEMENTS, createStarterPet, applyAction, battleNpc, publicPet
} from "./rules.js";

const ACTIONS = new Set(["feed", "play", "train", "sleep", "explore"]);

function cleanName(value) {
  return String(value || "").trim().slice(0, 24);
}

export function registerPetRoutes(router, deps) {
  const { requireAuth, requireVerified, requireDb, ensureWorkspace, safeMessage } = deps;

  router.get("/pets", requireAuth, requireVerified, async (req, res) => {
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const pet = await Pet.findOne({ ownerId: req.account.user._id }).lean();
      res.render("pets", {
        account: req.account.user,
        workspaceName: workspace?.name || "Luna",
        pet: publicPet(pet),
        elements: ELEMENTS
      });
    } catch (error) {
      res.status(500).render("pets", {
        account: req.account.user,
        workspaceName: "Luna",
        pet: null,
        elements: ELEMENTS,
        error: safeMessage(error)
      });
    }
  });

  router.get("/api/pets/me", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const pet = await Pet.findOne({ ownerId: req.account.user._id }).lean();
      res.json({ success: true, pet: publicPet(pet) });
    } catch (error) {
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets", requireAuth, requireVerified, requireDb, async (req, res) => {
    const name = cleanName(req.body?.name);
    const element = String(req.body?.element || "electric");
    if (name.length < 2) {
      return res.status(400).json({ success: false, error: "Escolha um nome com pelo menos 2 letras." });
    }
    if (!ELEMENTS.includes(element)) {
      return res.status(400).json({ success: false, error: "Elemento inválido." });
    }
    try {
      const workspace = await ensureWorkspace(req.account.user);
      const existing = await Pet.findOne({ ownerId: req.account.user._id }).select("_id").lean();
      if (existing) {
        return res.status(409).json({ success: false, error: "Esta conta já tem um pet." });
      }
      const starter = createStarterPet({ name, element });
      const pet = await Pet.create({
        ...starter,
        ownerId: req.account.user._id,
        workspaceId: workspace?._id || null
      });
      res.status(201).json({ success: true, pet: publicPet(pet) });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ success: false, error: "Esta conta já tem um pet." });
      }
      res.status(500).json({ success: false, error: safeMessage(error) });
    }
  });

  router.post("/api/pets/action", requireAuth, requireVerified, requireDb, async (req, res) => {
    const action = String(req.body?.action || "");
    if (!ACTIONS.has(action)) {
      return res.status(400).json({ success: false, error: "Ação inválida." });
    }
    try {
      const pet = await Pet.findOne({ ownerId: req.account.user._id });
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

  router.post("/api/pets/battle", requireAuth, requireVerified, requireDb, async (req, res) => {
    try {
      const pet = await Pet.findOne({ ownerId: req.account.user._id });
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
}
