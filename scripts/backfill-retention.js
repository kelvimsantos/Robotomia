// scripts/backfill-retention.js
// Uso: npm run backfill:retention  (ou -- --dry-run)
import mongoose from "mongoose";
import dotenv from "dotenv";
import { backfillRetention } from "../server/memory/backfillRetention.js";

dotenv.config();

const dryRun = process.argv.includes("--dry-run");
const uri = process.env.MONGO_URI;

if (!uri) {
  console.error("❌ MONGO_URI não definido.");
  process.exit(1);
}

try {
  await mongoose.connect(uri);
  const result = await backfillRetention({ dryRun });
  console.log(dryRun ? "🔎 Dry-run:" : "✅ Backfill aplicado:", result);
  await mongoose.disconnect();
  process.exit(0);
} catch (error) {
  console.error("💥 Falha no backfill:", error.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
}
