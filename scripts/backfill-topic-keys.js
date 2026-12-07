// Preenche topicKeys/tagKey em documentos antigos para a busca por assunto.
import mongoose from "mongoose";
import dotenv from "dotenv";
import InteractionMemory from "../server/memory/models/InteractionMemory.js";
import ContextMemory from "../server/memory/models/ContextMemory.js";
import ImportantMemory from "../server/memory/models/ImportantMemory.js";
import DailyMemory from "../server/memory/models/DailyMemory.js";
import { topicKey, topicKeys } from "../server/core/topicKey.js";

dotenv.config();

async function backfillModel(Model, buildUpdate, label) {
  const cursor = Model.find({
    $or: [{ topicKeys: { $exists: false } }, { topicKeys: { $size: 0 } }]
  }).cursor();
  let batch = [];
  let total = 0;
  for await (const doc of cursor) {
    batch.push({ updateOne: { filter: { _id: doc._id }, update: buildUpdate(doc) } });
    if (batch.length >= 500) {
      await Model.bulkWrite(batch, { ordered: false });
      total += batch.length;
      batch = [];
    }
  }
  if (batch.length) {
    await Model.bulkWrite(batch, { ordered: false });
    total += batch.length;
  }
  console.log(`${label}: ${total} documento(s) atualizado(s)`);
}

async function main() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI não configurada.");
  await mongoose.connect(process.env.MONGO_URI);
  await backfillModel(
    InteractionMemory,
    (doc) => ({ $set: { topicKeys: topicKeys(doc.topics || []) } }),
    "Interações"
  );
  await backfillModel(
    ImportantMemory,
    (doc) => ({ $set: { topicKeys: topicKeys(doc.topics || []) } }),
    "Importantes"
  );
  await backfillModel(
    DailyMemory,
    (doc) => ({ $set: { topicKeys: topicKeys(doc.topics || []) } }),
    "Resumos diários"
  );
  const contexts = await ContextMemory.find({
    $or: [{ tagKey: { $exists: false } }, { tagKey: "" }]
  }).cursor();
  let total = 0;
  for await (const doc of contexts) {
    await ContextMemory.updateOne({ _id: doc._id }, { $set: { tagKey: topicKey(doc.tag) } });
    total += 1;
  }
  console.log(`Contextos: ${total} documento(s) atualizado(s)`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error("❌ Backfill de assuntos falhou:", error.message);
  process.exitCode = 1;
});
