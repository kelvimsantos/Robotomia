// server/memory/backfillRetention.js
// 🧹 Aplica o TTL em documentos antigos que não têm `expiresAt`.
// Importantes ficam de fora (nunca expiram). A expiração é calculada a partir
// do createdAt de cada documento, não de "agora".
import InteractionMemory from "./models/InteractionMemory.js";
import ContextMemory from "./models/ContextMemory.js";
import { interactionRetentionDays, contextRetentionDays } from "./retention.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export async function backfillRetention({ dryRun = false } = {}) {
  const interactionFilter = { important: { $ne: true }, expiresAt: { $exists: false }, createdAt: { $ne: null } };
  const contextFilter = { important: { $ne: true }, expiresAt: { $exists: false }, createdAt: { $ne: null } };

  if (dryRun) {
    const [interactions, contexts] = await Promise.all([
      InteractionMemory.countDocuments(interactionFilter),
      ContextMemory.countDocuments(contextFilter)
    ]);
    return { dryRun: true, interactions, contexts };
  }

  const interactionMs = interactionRetentionDays() * DAY_MS;
  const contextMs = contextRetentionDays() * DAY_MS;

  const [interactions, contexts] = await Promise.all([
    InteractionMemory.updateMany(interactionFilter, [
      { $set: { expiresAt: { $add: ["$createdAt", interactionMs] } } }
    ], { updatePipeline: true }),
    ContextMemory.updateMany(contextFilter, [
      { $set: { expiresAt: { $add: ["$createdAt", contextMs] } } }
    ], { updatePipeline: true })
  ]);

  return {
    dryRun: false,
    interactions: interactions.modifiedCount || 0,
    contexts: contexts.modifiedCount || 0
  };
}
