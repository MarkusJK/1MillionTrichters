// Baupläne des Bots. Maschinen geben direkt in die nächste über, wie es Spieler nach kurzer Zeit auch machen.
import { ACTS } from '../shared/defs.js';
const col = (list, x = 0) => { let z = 0; return list.map((b) => { const p = [b, x, z, 0]; z += 2; return p; }); };
const opt = (u, ...l) => l.filter((b) => u.has(b));

// parts: [gebäude, dx, dz, r]
export const MODULES = {
  1: { w: 2, h: 8, parts: (u) => col(['malt', 'kettle', 'funnelbot', ...opt(u, 'pfand')]) },
  2: { w: 2, h: 10, parts: (u) => col(['malt', 'kettle', 'cooler', 'funnelbot', ...opt(u, 'pfand')]) },
  3: { w: 6, h: 14, parts: (u) => { const c = ['malt', 'kettle', 'cooler', 'refiner', 'funnelbot', ...opt(u, 'pfand')]; return [...col(c), ['hops', 2, 6, 3], ...col(c, 4).map(([b, x, z, r]) => [b, x, z + 2, r]), ['hops', 2, 8, 1]]; } },
  4: { w: 8, h: 13, parts: (u) => [...col(['malt', 'kettle', 'cooler', 'refiner'], 2), ['megafunnel', 2, 8, 0], ['hops', 0, 6, 1], ...(u.has('pfand') ? [['pfand', 3, 11, 0]] : []), ...col(['malt', 'kettle', 'cooler', 'refiner'], 4), ['hops', 6, 6, 3]] },
  5: { w: 7, h: 10, parts: () => pipe('megafunnel') },
  6: { w: 7, h: 10, parts: () => pipe('moonfunnel') },
};
const pipe = (last) => [['malt', 2, 0, 0], ['malt', 4, 0, 0], ['malt', 0, 2, 1], ['malt', 5, 2, 3], ['hops', 0, 4, 1], ['hops', 5, 4, 3], ['pipeline', 2, 2, 0], ['belt', 3, 5, 0], [last, 2, 6, 0]];
export function tierFor(g) {
  const u = g.unlock, S = g.state;
  if (S.act >= 5 && u.has('pipeline')) { if (u.has('moonfunnel')) return 6; if (u.has('megafunnel')) return 5; }
  if (S.act >= 4 && u.has('megafunnel') && u.has('refiner') && u.has('hops')) return 4;
  if (S.act >= 3 && u.has('refiner') && u.has('hops') && u.has('cooler')) return 3;
  if (u.has('cooler') && u.has('funnelbot')) return 2;
  return u.has('kettle') && u.has('funnelbot') ? 1 : 0;
}
const free = (g, x, z, w, h) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (g.at(x + i, z + j)) return false; return true; };
/** cost(m) = Aufwand, m wegzuräumen (0 = bleibt stehen). Ohne cost nur wirklich freie Flächen. */
export function freeSpot(g, w, h, cost = null) {
  const d = ACTS[g.state.act - 1].deck; let best = null, bc = Infinity;
  for (let z = 1; z + h <= d.z1; z++) for (let x = d.x0; x + w <= d.x1; x++) {
    if (!cost) { if (free(g, x, z, w, h)) return [x, z]; continue; }
    let c = 0;
    for (let i = 0; i < w && c < bc; i++) for (let j = 0; j < h; j++) { const m = g.at(x + i, z + j); if (m) c += cost(m) || Infinity; }
    if (c < bc) { bc = c; best = [x, z]; }
  }
  return best;
}
// Klo, Solar, DJ: vom hinteren rechten Rand her, damit vorn Platz für Module bleibt
export function supportSpot(g, s, mid = false) {
  const d = ACTS[g.state.act - 1].deck; let best = null, bd = 1e9;
  for (let z = 1; z + s <= d.z1; z++) for (let x = d.x0; x + s <= d.x1; x++) if (free(g, x, z, s, s)) {
    const v = mid ? Math.hypot(x, z - d.z1 / 2) : (d.z1 - z) + (d.x1 - x) * 0.05; if (v < bd) { bd = v; best = [x, z]; }
  }
  return best;
}
