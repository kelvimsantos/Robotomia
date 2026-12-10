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

export async function saveImage(buffer) {
  await ensureDir();
  const id = crypto.randomUUID();
  await fs.writeFile(path.join(TEMP_DIR, `${id}.jpg`), buffer);
  return id;
}

export async function imagePath(id) {
  const value = String(id || "");
  if (!ID_PATTERN.test(value)) return null;
  const file = path.join(TEMP_DIR, `${value}.jpg`);
  try {
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs > TEMP_IMAGE_MAX_AGE_MS) {
      await fs.unlink(file).catch(() => {});
      return null;
    }
    return file;
  } catch {
    return null;
  }
}

export async function cleanupOldImages() {
  try {
    await ensureDir();
    const names = await fs.readdir(TEMP_DIR);
    await Promise.all(names.map(async (name) => {
      const file = path.join(TEMP_DIR, name);
      const stat = await fs.stat(file).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > TEMP_IMAGE_MAX_AGE_MS) {
        await fs.unlink(file).catch(() => {});
      }
    }));
  } catch {
    // A limpeza é best-effort; a geração não deve falhar por causa dela.
  }
}
