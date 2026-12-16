// 🗂️ Persistência das conversas do Dev Chat.
import mongoose from "mongoose";

const ChatMessageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, default: "" },
    at: { type: Date, default: Date.now }
  },
  { _id: false }
);

const DevChatConversationSchema = new mongoose.Schema(
  {
    requestedBy: { type: String, default: "", index: true },
    repository: { type: String, required: true, index: true },
    branch: { type: String, required: true },
    title: { type: String, default: "" },
    status: {
      type: String,
      enum: ["starting", "running", "waiting_approval", "committing", "completed", "failed"],
      default: "starting",
      index: true
    },
    startTaskId: { type: String, default: "" },
    conversationId: { type: String, default: "", index: true },
    conversationUiUrl: { type: String, default: "" },
    sandboxId: { type: String, default: "" },
    sandboxStatus: { type: String, default: "" },
    executionStatus: { type: String, default: "" },
    lastMessage: { type: String, default: "" },
    prUrl: { type: String, default: "" },
    commitApproved: { type: Boolean, default: false },
    error: { type: String, default: "" },
    messages: { type: [ChatMessageSchema], default: [] }
  },
  { timestamps: true }
);

DevChatConversationSchema.index({ createdAt: -1 });

export const DevChatConversation =
  mongoose.models.DevChatConversation
  || mongoose.model("DevChatConversation", DevChatConversationSchema);
