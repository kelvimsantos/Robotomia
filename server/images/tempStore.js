import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const TEMP_IMAGE_MAX_AGE_MS = 60 * 60 * 1000;
const TEMP_DIR = path.join(os.tmpdir(), "robotomia-images");
const ID_PATTERN = /^[0-9a-f-]{36}$/;

async function ensureDir() {
  await fs.mkdir(TEMP_DIR, { recursive: true });
}

function imageFile(id) {
  return path.join(TEMP_DIR, `${id}.jpg`);
}

function metadataFile(id) {
  return path.join(TEMP_DIR, `${id}.json`);
}

async function removeFiles(id) {
  await Promise.all([
    fs.unlink(imageFile(id)).catch(() => {}),
    fs.unlink(metadataFile(id)).catch(() => {})
  ]);
}

export async function saveImage(buffer, metadata = {}) {
  await ensureDir();
  const id = crypto.randomUUID();
  const createdAt = metadata.createdAt || new Date().toISOString();
  await fs.writeFile(imageFile(id), buffer);
  await fs.writeFile(metadataFile(id), JSON.stringify({
    id,
    prompt: String(metadata.prompt || ""),
    steps: Number(metadata.steps) || 4,
    model: String(metadata.model || ""),
    mime: String(metadata.mime || "image/jpeg"),
    createdAt
  }, null, 2));
  return id;
}

export async function imagePath(id) {
  const value = String(id || "");
  if (!ID_PATTERN.test(value)) return null;
  const file = imageFile(value);
  try {
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs > TEMP_IMAGE_MAX_AGE_MS) {
      await removeFiles(value);
      return null;
    }
    return file;
  } catch {
    return null;
  }
}

export async function listImages() {
  await cleanupOldImages();
  try {
    const names = await fs.readdir(TEMP_DIR);
    const images = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      if (!ID_PATTERN.test(id)) continue;
      try {
        const raw = await fs.readFile(metadataFile(id), "utf8");
        const metadata = JSON.parse(raw);
        const stat = await fs.stat(imageFile(id));
        if (Date.now() - stat.mtimeMs > TEMP_IMAGE_MAX_AGE_MS) {
          await removeFiles(id);
          continue;
        }
        images.push({
          ...metadata,
          id,
          url: `/api/images/${id}`,
          sizeBytes: stat.size
        });
      } catch {
        await removeFiles(id);
      }
    }
    return images.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  } catch {
    return [];
  }
}

export async function deleteImage(id) {
  const value = String(id || "");
  if (!ID_PATTERN.test(value)) return false;
  try {
    await fs.stat(imageFile(value));
  } catch {
    return false;
  }
  await removeFiles(value);
  return true;
}

export async function cleanupOldImages() {
  try {
    await ensureDir();
    const names = await fs.readdir(TEMP_DIR);
    await Promise.all(names.map(async (name) => {
      const file = path.join(TEMP_DIR, name);
      const stat = await fs.stat(file).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > TEMP_IMAGE_MAX_AGE_MS) {
        const id = name.replace(/\.(jpg|json)$/, "");
        await removeFiles(id);
      }
    }));
  } catch {
    // A limpeza é best-effort; a geração não deve falhar por causa dela.
  }
}
