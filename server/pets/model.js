// server/pets/model.js
// 🐾 Um pet por conta. A alma (IA/memória) fica no workspace; aqui ficam os
// stats e a progressão do RPG.
import mongoose from "mongoose";

const PetSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "AccountUser", required: true, unique: true, index: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },
    name: { type: String, required: true, trim: true, maxlength: 24 },
    element: { type: String, enum: ["fire", "ice", "electric", "nature"], default: "electric" },
    level: { type: Number, default: 1, min: 1 },
    xp: { type: Number, default: 0, min: 0 },
    stats: {
      hp: { type: Number, default: 100 },
      maxHp: { type: Number, default: 100 },
      energy: { type: Number, default: 80 },
      hunger: { type: Number, default: 70 },
      happiness: { type: Number, default: 70 },
      attack: { type: Number, default: 12 },
      defense: { type: Number, default: 8 },
      speed: { type: Number, default: 10 }
    },
    skills: [{ id: String, name: String, element: String, power: Number }],
    inventory: [{ id: String, name: String, qty: Number }],
    location: {
      map: { type: String, default: "vila" },
      x: { type: Number, default: 140 },
      y: { type: Number, default: 190 }
    },
    cooldowns: { type: Object, default: {} },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    lastActionAt: { type: Date, default: null },
    lastBattleAt: { type: Date, default: null }
  },
  { timestamps: true }
);

export const Pet = mongoose.models.RoboPet || mongoose.model("RoboPet", PetSchema);
