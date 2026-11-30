// server/memory/bodyModel.js
// 🧍 Corpo 3D: um único modelo ativo (STL/GLB/GLTF) guardado no Mongo.
// Limite baixo por causa do free tier (~512 MB) e do limite de 16 MB por documento.
import BodyModel from "./models/BodyModel.js";
import { ANIMATIONS } from "../core/animationDirector.js";

export const MAX_BODY_BYTES = 6 * 1024 * 1024;
export const BODY_ANIMATIONS = ANIMATIONS;

const MIME = {
  stl: "model/stl",
  glb: "model/gltf-binary",
  gltf: "model/gltf+json"
};

export function bodyMime(format) {
  return MIME[format] || "application/octet-stream";
}

export function parseBodyUpload({ name, format, dataBase64 } = {}) {
  const fmt = String(format || "").toLowerCase();
  if (!MIME[fmt]) throw new Error("Formato inválido. Use .stl, .glb ou .gltf.");

  const raw = String(dataBase64 || "");
  const comma = raw.indexOf(",");
  const base64 = (comma >= 0 ? raw.slice(comma + 1) : raw).replace(/\s+/g, "");
  if (!base64) throw new Error("Arquivo vazio.");
  if (!/^[A-Za-z0-9+/=]+$/.test(base64)) throw new Error("Base64 inválido.");

  const data = Buffer.from(base64, "base64");
  if (!data.length) throw new Error("Arquivo vazio.");
  if (data.length > MAX_BODY_BYTES) {
    throw new Error(`Arquivo maior que ${MAX_BODY_BYTES / 1024 / 1024} MB.`);
  }

  if (fmt === "glb" && data.subarray(0, 4).toString("utf8") !== "glTF") {
    throw new Error("GLB inválido (assinatura glTF ausente).");
  }
  if (fmt === "gltf") {
    try {
      const json = JSON.parse(data.toString("utf8"));
      if (!json || typeof json !== "object") throw new Error();
    } catch {
      throw new Error("GLTF inválido (JSON esperado).");
    }
  }

  const cleanName = String(name || "modelo").trim().slice(0, 80) || "modelo";
  return { name: cleanName, format: fmt, data, size: data.length };
}

function cleanAnimation(value) {
  return BODY_ANIMATIONS.includes(value) ? value : "normal";
}

export async function saveBodyModel({ name, format, data, size, animation, animations } = {}) {
  return BodyModel.findOneAndUpdate(
    { key: "active" },
    {
      $set: {
        key: "active",
        name,
        format,
        data,
        size,
        animation: cleanAnimation(animation),
        animations: Array.isArray(animations) ? animations.slice(0, 50) : [],
        updatedAt: new Date()
      }
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).select("-data").lean();
}

export async function getBodyMeta() {
  return BodyModel.findOne({ key: "active" }).select("-data").lean();
}

export async function getBodyFile() {
  const doc = await BodyModel.findOne({ key: "active" }).select("name format size data").lean();
  if (!doc) return null;
  const raw = doc.data;
  const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw?.buffer || raw?.value?.(true) || []);
  return { ...doc, data };
}

export async function setBodyAnimation(animation) {
  return BodyModel.findOneAndUpdate(
    { key: "active" },
    { $set: { animation: cleanAnimation(animation), updatedAt: new Date() } },
    { returnDocument: "after" }
  ).select("-data").lean();
}

export async function deleteBodyModel() {
  return BodyModel.deleteOne({ key: "active" });
}
