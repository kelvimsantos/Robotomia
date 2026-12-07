// server/memory/models/InteractionMemory.js
// 🧠 Memória de INTERAÇÕES: cada conversa é um "momento" com data.
// Permite recuperar últimas memórias, buscar por data e marcar momentos importantes.
import mongoose from "mongoose";

const InteractionMemorySchema = new mongoose.Schema(
  {
    user: { type: String, required: true },
    bot: { type: String, required: true },
    emotion: { type: String, default: "NEUTRAL" },
    mood: {
      happiness: { type: Number, default: 50 },
      stress: { type: Number, default: 50 },
      energy: { type: Number, default: 50 }
    },
    topics: { type: [String], default: [] },
    topicKeys: { type: [String], default: [] },
    important: { type: Boolean, default: false },
    // 🧹 TTL: quando definido, o Mongo apaga o documento na data indicada.
    // Momentos importantes têm este campo removido e nunca expiram.
    expiresAt: { type: Date }
  },
  { timestamps: { createdAt: "createdAt", updatedAt: false } }
);

InteractionMemorySchema.index({ createdAt: -1 });
InteractionMemorySchema.index({ topicKeys: 1, createdAt: -1 });
// expireAfterSeconds: 0 => expira exatamente em `expiresAt`.
InteractionMemorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("InteractionMemory", InteractionMemorySchema);