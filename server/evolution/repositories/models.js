// server/evolution/repositories/models.js
// 🗂️ Persistência da Oficina de Evolução.
import mongoose from "mongoose";

const EvolutionRunSchema = new mongoose.Schema(
  {
    requestedBy: { type: String, default: "", index: true },
    type: { type: String, enum: ["implement", "rollback", "review"], default: "implement", index: true },
    title: { type: String, default: "" },
    risk: { type: String, default: "" },
    proposalId: { type: String, default: "" },
    commit: { type: String, default: "" },
    repository: { type: String, required: true, index: true },
    branch: { type: String, required: true },
    contextLabel: { type: String, default: "" },
    prompt: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "starting", "running", "needs_review", "completed", "failed", "cancelled"],
      default: "pending",
      index: true
    },
    startTaskId: { type: String, default: "" },
    conversationId: { type: String, default: "", index: true },
    conversationUiUrl: { type: String, default: "" },
    prUrl: { type: String, default: "" },
    executionStatus: { type: String, default: "" },
    lastMessage: { type: String, default: "" },
    verification: { type: Object, default: {} },
    error: { type: String, default: "" },
    mergedAt: { type: Date, default: null },
    mergedBy: { type: String, default: "" },
    mergeCommitSha: { type: String, default: "" },
    mergeMethod: { type: String, default: "" }
  },
  { timestamps: true }
);

EvolutionRunSchema.index({ createdAt: -1 });

export const EvolutionRun =
  mongoose.models.EvolutionRun || mongoose.model("EvolutionRun", EvolutionRunSchema);

const ProposalSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    summary: { type: String, default: "" },
    files: { type: [String], default: [] },
    tests: { type: [String], default: [] },
    acceptance: { type: String, default: "" },
    rollback: { type: String, default: "" },
    risk: { type: String, enum: ["low", "medium", "high"], default: "high" },
    manualReview: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "changes_requested", "running", "needs_review", "completed", "failed"],
      default: "pending"
    },
    decision: { type: String, default: "" },
    decisionComment: { type: String, default: "" },
    decidedBy: { type: String, default: "" },
    decidedAt: { type: Date, default: null },
    runId: { type: String, default: "" },
    runStatus: { type: String, default: "" },
    prUrl: { type: String, default: "" },
    lastMessage: { type: String, default: "" },
    mergedAt: { type: Date, default: null },
    mergedBy: { type: String, default: "" },
    mergeCommitSha: { type: String, default: "" }
  },
  { _id: false }
);

const EvolutionEventSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    actor: { type: String, default: "" },
    message: { type: String, default: "" },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const EvolutionCheckinSchema = new mongoose.Schema(
  {
    cycle: { type: String, required: true, index: true },
    title: { type: String, default: "" },
    repository: { type: String, required: true, index: true },
    branch: { type: String, required: true },
    status: {
      type: String,
      enum: [
        "draft",
        "pending_approval",
        "partially_approved",
        "approved",
        "needs_review",
        "running",
        "completed",
        "rejected"
      ],
      default: "pending_approval",
      index: true
    },
    signals: { type: [String], default: [] },
    questions: { type: [String], default: [] },
    markdown: { type: String, default: "" },
    proposals: { type: [ProposalSchema], default: [] },
    createdBy: { type: String, default: "" },
    approvedBy: { type: String, default: "" },
    approvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    events: { type: [EvolutionEventSchema], default: [] }
  },
  { timestamps: true }
);

EvolutionCheckinSchema.index({ createdAt: -1 });

export const EvolutionCheckin =
  mongoose.models.EvolutionCheckin || mongoose.model("EvolutionCheckin", EvolutionCheckinSchema);
