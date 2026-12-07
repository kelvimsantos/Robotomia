// server/pets/model.js
// 🐾 Um pet por conta. A alma (IA/memória) fica no workspace; aqui ficam os
// stats e a progressão do RPG.
import mongoose from "mongoose";

const PetSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "AccountUser", unique: true, sparse: true, index: true },
    ownerKey: { type: String, unique: true, sparse: true, index: true },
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
      x: { type: Number, default: 760 },
      y: { type: Number, default: 500 }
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

const ChallengeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    challengerOwnerKey: { type: String, required: true, index: true },
    challengerPetId: { type: mongoose.Schema.Types.ObjectId, ref: "RoboPet", required: true },
    challengerName: { type: String, required: true },
    challengerElement: { type: String, required: true },
    challengerLevel: { type: Number, required: true },
    opponentOwnerKey: { type: String, default: "" },
    status: { type: String, enum: ["pending", "completed", "declined"], default: "pending", index: true },
    battleId: { type: mongoose.Schema.Types.ObjectId, ref: "RoboBattle", default: null },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);
ChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const BattleSchema = new mongoose.Schema(
  {
    challengerOwnerKey: { type: String, required: true, index: true },
    opponentOwnerKey: { type: String, required: true, index: true },
    challengerPetId: { type: mongoose.Schema.Types.ObjectId, ref: "RoboPet", required: true },
    opponentPetId: { type: mongoose.Schema.Types.ObjectId, ref: "RoboPet", required: true },
    challengerName: { type: String, required: true },
    opponentName: { type: String, required: true },
    winner: { type: String, enum: ["challenger", "opponent", "draw"], required: true },
    xpChallenger: { type: Number, default: 0 },
    xpOpponent: { type: Number, default: 0 },
    log: { type: [String], default: [] },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);
BattleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
BattleSchema.index({ challengerOwnerKey: 1, createdAt: -1 });
BattleSchema.index({ opponentOwnerKey: 1, createdAt: -1 });

export const BattleChallenge = mongoose.models.RoboChallenge || mongoose.model("RoboChallenge", ChallengeSchema);
export const Battle = mongoose.models.RoboBattle || mongoose.model("RoboBattle", BattleSchema);
