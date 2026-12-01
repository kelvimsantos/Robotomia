// server/account/models.js
// 👤 Plano de controle: contas, instâncias e sessões.
import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    name: { type: String, default: "", trim: true },
    passwordHash: { type: String, required: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    verificationCodeHash: { type: String, default: "" },
    verificationExpiresAt: { type: Date, default: null },
    verificationAttempts: { type: Number, default: 0 },
    resetTokenHash: { type: String, default: "" },
    resetExpiresAt: { type: Date, default: null }
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } }
);

const WorkspaceSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "AccountUser", required: true, unique: true, index: true },
    name: { type: String, default: "Minha Luna", trim: true },
    ai: {
      provider: { type: String, default: "groq" },
      model: { type: String, default: "openai/gpt-oss-120b" },
      baseUrl: { type: String, default: "" },
      keyEncrypted: { type: String, default: "" },
      keyLast4: { type: String, default: "" },
      status: { type: String, default: "empty" },
      lastCheckedAt: { type: Date, default: null },
      lastError: { type: String, default: "" }
    },
    mongo: {
      uriEncrypted: { type: String, default: "" },
      host: { type: String, default: "" },
      database: { type: String, default: "" },
      status: { type: String, default: "empty" },
      lastCheckedAt: { type: Date, default: null },
      lastError: { type: String, default: "" }
    },
    consent: {
      storeConversations: { type: Boolean, default: true },
      useForMemory: { type: Boolean, default: true },
      useForTraining: { type: Boolean, default: false },
      retentionDays: { type: Number, default: 30 }
    }
  },
  { timestamps: { createdAt: "createdAt", updatedAt: "updatedAt" } }
);

const SessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "AccountUser", required: true, index: true },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: { createdAt: "createdAt", updatedAt: false } }
);
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AccountUser = mongoose.models.AccountUser || mongoose.model("AccountUser", UserSchema);
export const Workspace = mongoose.models.Workspace || mongoose.model("Workspace", WorkspaceSchema);
export const AccountSession = mongoose.models.AccountSession || mongoose.model("AccountSession", SessionSchema);
