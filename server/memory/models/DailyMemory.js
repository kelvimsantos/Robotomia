import mongoose from "mongoose";

const HighlightSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true
  },
  content: {
    type: String,
    required: true
  },
  emotionalImpact: {
    type: String,
    default: "neutral"
  },
  timestamp: {
    type: Date,
    default: null
  }
}, { _id: false });

const DailyMemorySchema = new mongoose.Schema({
  date: {
    type: String,
    required: true
  },

  moodSummary: {
    happiness: { type: Number, default: 0 },
    stress: { type: Number, default: 0 },
    energy: { type: Number, default: 0 },
  },

  highlights: [HighlightSchema],

  personalityChanges: {
    likesAdded: { type: [String], default: [] },
    dislikesAdded: { type: [String], default: [] },
  },

  // 🧠 Memória geral do dia: assuntos e uma frase natural para lembrar/buscar.
  topics: { type: [String], default: [] },
  topicKeys: { type: [String], default: [] },
  summary: { type: String, default: "" },

  metadata: {
    interactionCount: { type: Number, default: 0 },
    firstInteraction: { type: Date, default: null },
    lastInteraction: { type: Date, default: null }
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Um resumo por dia. Garante idempotência do worker de consolidação.
DailyMemorySchema.index({ date: 1 }, { unique: true });
// Busca da memória geral por assunto, mais recente primeiro.
DailyMemorySchema.index({ topics: 1, date: -1 });
DailyMemorySchema.index({ topicKeys: 1, date: -1 });

export default mongoose.model("DailyMemory", DailyMemorySchema);
