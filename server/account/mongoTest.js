// server/account/mongoTest.js
// 🗄️ Testa a URI do Mongo do usuário com uma conexão curta e isolada.
import mongoose from "mongoose";

export async function testMongoUri(uri) {
  const started = Date.now();
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 6000,
    connectTimeoutMS: 6000,
    maxPoolSize: 1,
    autoIndex: false
  });

  try {
    await connection.asPromise();
    await connection.db.admin().ping();
    return {
      ok: true,
      database: connection.db.databaseName,
      latencyMs: Date.now() - started
    };
  } catch {
    throw new Error("Não foi possível conectar ao Mongo. Verifique host, usuário, senha e IP allowlist.");
  } finally {
    await connection.close().catch(() => {});
  }
}
