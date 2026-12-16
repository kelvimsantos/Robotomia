// src/brain/knowledgeIndex.js
// 📚 Índice de conhecimento multi-chave: um dicionário de assuntos em que cada
// assunto pode ser encontrado pela chave principal e por sinônimos/parentes.
// O índice vive em memória e é persistido num JSON simples (sem banco, sem API).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { topicKey } from "../../server/core/topicKey.js";

export const DEFAULT_INDEX_FILE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "knowledgeIndex.json"
);

const INDEX_VERSION = 1;

function emptyIndex() {
  return { version: INDEX_VERSION, topics: {}, keys: {} };
}

function toKeyList(values) {
  const list = Array.isArray(values) ? values : [values];
  const keys = [];
  for (const value of list) {
    const key = topicKey(value);
    if (key && !keys.includes(key)) keys.push(key);
  }
  return keys;
}

// 🔁 Reconstrói o mapa de busca: chave (principal ou relacionada) → assunto.
// A chave principal de um assunto sempre vence uma chave relacionada de outro.
function rebuildKeys(index) {
  const keys = {};
  for (const [canonical, entry] of Object.entries(index.topics)) {
    for (const related of entry.relatedKeys) {
      if (!(related in index.topics)) keys[related] = canonical;
    }
  }
  for (const canonical of Object.keys(index.topics)) keys[canonical] = canonical;
  index.keys = keys;
  return index;
}

// 🧼 Aceita o JSON gravado por versões anteriores e descarta entradas inválidas.
function normalizeIndex(raw) {
  const index = emptyIndex();
  const topics = raw && typeof raw === "object" && raw.topics ? raw.topics : {};
  for (const [key, entry] of Object.entries(topics)) {
    const canonical = topicKey(key);
    if (!canonical || !entry || typeof entry.answer !== "string") continue;
    index.topics[canonical] = {
      topic: typeof entry.topic === "string" && entry.topic.trim() ? entry.topic.trim() : canonical,
      answer: entry.answer,
      relatedKeys: toKeyList(entry.relatedKeys).filter((related) => related !== canonical),
      updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : new Date().toISOString()
    };
  }
  return rebuildKeys(index);
}

export function createKnowledgeIndex({ filePath = DEFAULT_INDEX_FILE } = {}) {
  let index = null;

  function load() {
    if (!fs.existsSync(filePath)) {
      index = emptyIndex();
      return index;
    }
    const raw = fs.readFileSync(filePath, "utf8");
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Índice de conhecimento corrompido em ${filePath}: ${error.message}`);
    }
    index = normalizeIndex(parsed);
    return index;
  }

  function current() {
    return index || load();
  }

  function save() {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpFile = `${filePath}.tmp`;
    fs.writeFileSync(tmpFile, `${JSON.stringify(index, null, 2)}\n`, "utf8");
    fs.renameSync(tmpFile, filePath);
  }

  function resolve(topic) {
    const key = topicKey(topic);
    if (!key) return null;
    const data = current();
    const canonical = data.keys[key];
    return canonical ? data.topics[canonical] || null : null;
  }

  function getEntry(topic) {
    const entry = resolve(topic);
    return entry ? { ...entry, relatedKeys: [...entry.relatedKeys] } : null;
  }

  // 🔎 Resposta do assunto, buscando pela chave principal ou por qualquer
  // chave relacionada. Retorna null quando o assunto ainda não foi aprendido.
  function getAnswer(topic) {
    const entry = resolve(topic);
    return entry ? entry.answer : null;
  }

  // ➕ Aprende/atualiza um assunto e persiste o índice em disco.
  function addTopic(topic, answer, relatedKeys = []) {
    const key = topicKey(topic);
    if (!key) throw new TypeError("addTopic: topic deve ser um texto não vazio");
    if (typeof answer !== "string" || !answer.trim()) {
      throw new TypeError("addTopic: answer deve ser um texto não vazio");
    }

    const data = current();
    const existing = data.topics[key];
    const merged = new Set(existing ? existing.relatedKeys : []);
    for (const related of toKeyList(relatedKeys)) {
      if (related !== key) merged.add(related);
    }

    const entry = {
      topic: String(topic).trim(),
      answer: answer.trim(),
      relatedKeys: [...merged],
      updatedAt: new Date().toISOString()
    };
    data.topics[key] = entry;
    rebuildKeys(data);
    save();
    return { ...entry, relatedKeys: [...entry.relatedKeys] };
  }

  // 🌱 Chaves relacionadas que ainda não têm resposta: a "curiosidade" do robô,
  // ou seja, o que ele pode buscar a seguir a partir do que já sabe.
  function pendingRelatedKeys(topic) {
    const entry = resolve(topic);
    if (!entry) return [];
    return entry.relatedKeys.filter((related) => !(related in current().topics));
  }

  function getTopics() {
    return Object.keys(current().topics);
  }

  function getIndex() {
    return structuredClone(current());
  }

  return { filePath, load, getAnswer, getEntry, addTopic, pendingRelatedKeys, getTopics, getIndex };
}

const defaultIndex = createKnowledgeIndex();

export function getAnswer(topic) {
  return defaultIndex.getAnswer(topic);
}

export function addTopic(topic, answer, relatedKeys) {
  return defaultIndex.addTopic(topic, answer, relatedKeys);
}

export function getEntry(topic) {
  return defaultIndex.getEntry(topic);
}

export function pendingRelatedKeys(topic) {
  return defaultIndex.pendingRelatedKeys(topic);
}

export function getTopics() {
  return defaultIndex.getTopics();
}

export function loadKnowledgeIndex() {
  return defaultIndex.load();
}

export function getKnowledgeIndex() {
  return defaultIndex.getIndex();
}
