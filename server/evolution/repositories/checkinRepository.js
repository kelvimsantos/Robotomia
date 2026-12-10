// server/evolution/repositories/checkinRepository.js
// 🗃️ Acesso a dados dos check-ins.
export function createCheckinRepository(Model) {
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
      const filter = admin ? {} : { createdBy: requestedBy };
      return Model.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    },

    save(doc) {
      return doc.save();
    }
  };
}
