// 🗃️ Acesso a dados das conversas do Dev Chat.
export function createConversationRepository(Model) {
  return {
    create(data) {
      return Model.create(data);
    },
    findById(id) {
      return Model.findById(id);
    },
    findByIdLean(id) {
      return Model.findById(id).lean();
    },
    list({ requestedBy = "", admin = false, limit = 20 } = {}) {
      const filter = admin ? {} : { requestedBy };
      return Model.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    },
    save(doc) {
      return doc.save();
    }
  };
}
