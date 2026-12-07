// server/pets/world.js
// 🗺️ Limites das áreas do mundo. O cliente desenha; o servidor só valida a
// posição para impedir teleporte/coordenadas inválidas no banco.
export const WORLD_MAPS = {
  vila: { width: 1600, height: 1200, label: "Vila Central" },
  floresta: { width: 1400, height: 1000, label: "Floresta" },
  lago: { width: 1400, height: 1000, label: "Lago" },
  arena: { width: 1200, height: 900, label: "Arena" },
  laboratorio: { width: 1200, height: 900, label: "Laboratório" },
  casa: { width: 800, height: 600, label: "Casa" },
  loja: { width: 900, height: 650, label: "Loja" }
};

export function sanitizeLocation(input = {}) {
  const map = String(input.map || "vila");
  const spec = WORLD_MAPS[map];
  if (!spec) throw new Error("Área inválida.");
  const x = Number(input.x);
  const y = Number(input.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Posição inválida.");
  if (x < 20 || y < 20 || x > spec.width - 20 || y > spec.height - 20) {
    throw new Error("Posição fora do mapa.");
  }
  return { map, x: Math.round(x), y: Math.round(y) };
}
