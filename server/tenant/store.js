// server/tenant/store.js
// 🗄️ Persistência isolada: cada conta usa a própria conexão Mongo.
import mongoose from "mongoose";
import { topicKeys } from "../core/topicKey.js";

const InteractionSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true, index: true },
    user: { type: String, default: "" },
    bot: { type: String, default: "" },
    emotion: { type: String, default: "NEUTRAL" },
    mood: { type: Object, default: {} },
    topics: { type: [String], default: [] },
    topicKeys: { type: [String], default: [] },
    source: { type: String, default: "tenant" },
    createdAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date, required: true }
  },
  { versionKey: false }
);
InteractionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
InteractionSchema.index({ tenantId: 1, createdAt: -1 });
InteractionSchema.index({ tenantId: 1, topicKeys: 1, createdAt: -1 });

const StateSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true, unique: true },
    name: { type: String, default: "Luna" },
    mood: { type: Object, default: {} },
    personality: { type: Object, default: {} },
    experience: { type: Object, default: {} },
    memoryNotes: { type: [Object], default: [] },
    lastActivityAt: { type: Date, default: null },
    lastUpdated: { type: Date, default: Date.now }
  },
  { versionKey: false, minimize: false }
);

function modelsFor(connection) {
  return {
    Interaction: connection.models.TenantInteraction ||
      connection.model("TenantInteraction", InteractionSchema),
    State: connection.models.TenantState ||
      connection.model("TenantState", StateSchema)
  };
}

export async function createTenantStore(uri, tenantId) {
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 6000,
    connectTimeoutMS: 6000,
    maxPoolSize: 2,
    bufferCommands: false,
    autoIndex: true
  });
  connection.on("error", () => {});
  await connection.asPromise();
  const { Interaction, State } = modelsFor(connection);

  return {
    persistent: true,
    connection,
    async loadState() {
      return State.findOne({ tenantId }).lean();
    },
    async saveState(state) {
      const { _id, tenantId: _ignored, __v, ...clean } = state || {};
      await State.updateOne(
        { tenantId },
        { $set: { ...clean, tenantId } },
        { upsert: true }
      );
    },
    async addInteraction(interaction) {
      await Interaction.create({
        ...interaction,
        topicKeys: topicKeys(interaction?.topics || []),
        tenantId
      });
    },
    async recent(limit = 6) {
      const docs = await Interaction.find({ tenantId })
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(20, limit)))
        .lean();
      return docs.reverse();
    },
    async count() {
      return Interaction.countDocuments({ tenantId });
    },
    async close() {
      await connection.close().catch(() => {});
    }
  };
}

export function createMemoryStore() {
  const interactions = [];
  return {
    persistent: false,
    connection: null,
    async loadState() {
      return null;
    },
    async saveState() {},
    async addInteraction(interaction) {
      interactions.push({ ...interaction, createdAt: new Date() });
      if (interactions.length > 200) interactions.shift();
    },
    async recent(limit = 6) {
      return interactions.slice(-Math.max(1, Math.min(20, limit)));
    },
    async count() {
      return interactions.length;
    },
    async close() {}
  };
}
