// server/evolution/repositories/runRepository.js
// 🗃️ Acesso a dados das runs. Serviços não conhecem o Mongoose diretamente.
export function createRunRepository(Model) {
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

    latest() {
      return Model.findOne({}).sort({ createdAt: -1 }).lean();
    },

    latestForRepository(repository) {
      return Model.findOne({ repository }).sort({ createdAt: -1 }).lean();
    },

    save(doc) {
      return doc.save();
    }
  };
}
