// server/pets/presence.js
// 👥 Presença efêmera em memória. Não grava no Mongo: o mundo é visual e
// reinicia vazio quando o processo reinicia.
const PRESENCE_TTL_MS = 15_000;
const entries = new Map();

function cleanup(now = Date.now()) {
  for (const [key, entry] of entries) {
    if (now - entry.lastSeen > PRESENCE_TTL_MS) entries.delete(key);
  }
}

export function touchPresence(ownerKey, data) {
  if (!ownerKey) return null;
  const entry = {
    id: String(data.petId || ""),
    name: String(data.name || "Pet"),
    element: String(data.element || "electric"),
    map: String(data.map || "vila"),
    x: Number(data.x) || 0,
    y: Number(data.y) || 0,
    lastSeen: Date.now()
  };
  entries.set(ownerKey, entry);
  cleanup(entry.lastSeen);
  return { ...entry, lastSeen: undefined };
}

export function listPresence(map, excludeKey = "") {
  const now = Date.now();
  cleanup(now);
  return [...entries.entries()]
    .filter(([key, entry]) => key !== excludeKey && entry.map === map)
    .map(([, entry]) => ({
      id: entry.id,
      name: entry.name,
      element: entry.element,
      map: entry.map,
      x: entry.x,
      y: entry.y
    }));
}

export function clearPresence() {
  entries.clear();
}
