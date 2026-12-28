// Bau-Regeln, gespiegelt vom Server. Rein und testbar.
import { ACTS, BUILDINGS, BUILDING_IDS, buildPrice, fmt, footprint } from '../../../shared/defs.js';
const list = (s) => s.buildings;
export const countOf = (s, b) => list(s).reduce((a, v) => a + (v.b === b), 0);
export const price = (s, b, extra = 0) => buildPrice(b, countOf(s, b) + extra, s.stats.buildCost);
/** Pfand mit Nachkommastelle, solange es um Kleingeld geht. */
export const euro = (v) => (v < 10 && v % 1 ? (Math.ceil(v * 10 - 1e-6) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1 }) : fmt(Math.ceil(v - 1e-6))) + ' € Pfand';
export const unlocked = (s, b) => s.unlock.has(b) && s.act >= BUILDINGS[b].act;
export const available = (s) => BUILDING_IDS.filter((b) => unlocked(s, b));
export function occupancy(s) {
  const m = new Map();
  for (const b of list(s)) for (const [x, z] of footprint(b.b, b.x, b.z)) m.set(x + ',' + z, b);
  return m;
}
export const buildingAt = (s, x, z) => list(s).find((b) => { const n = BUILDINGS[b.b]?.size || 1; return x >= b.x && x < b.x + n && z >= b.z && z < b.z + n; }) || null;
export const wallet = (s, b) => (BUILDINGS[b].currency === 'pfand' ? s.pfand : s.points);
/** Bau an (x,z) möglich? → {ok, reason} (deutsch) */
export function validate(s, b, x, z, occ = occupancy(s), extra = 0, spent = 0) {
  const d = ACTS[s.act - 1].deck, n = BUILDINGS[b].size;
  if (!unlocked(s, b)) return { ok: false, reason: 'Noch nicht freigeschaltet' };
  if (z < 1 && x >= d.x0 && x + n <= d.x1 && z >= d.z0) return { ok: false, reason: 'Reihe vor der Kajüte bleibt frei' };
  if (x < d.x0 || x + n > d.x1 || z < 1 || z + n > d.z1) return { ok: false, reason: 'Passt nicht aufs Deck' };
  for (const [cx, cz] of footprint(b, x, z)) if (occ.has(cx + ',' + cz)) return { ok: false, reason: 'Da steht schon was' };
  if (wallet(s, b) - spent < price(s, b, extra)) return { ok: false, reason: 'Zu wenig Pfand', poor: true };
  return { ok: true, reason: null };
}
/** Trefferpunkt → Zelle mit kleinstem x/z, Gebäude mittig unter dem Fadenkreuz. */
export const snap = (b, hx, hz) => { const o = (BUILDINGS[b].size - 1) / 2; return [Math.floor(hx - o), Math.floor(hz - o)]; };
/** L-förmiger Bandweg mit automatischer Richtung. r = Richtung bei Einzelzelle. */
export function beltPath(x0, z0, x1, z1, xFirst, r = 0) {
  const pts = [[x0, z0]]; let x = x0, z = z0;
  const goX = () => { while (x !== x1) { x += Math.sign(x1 - x); pts.push([x, z]); } }, goZ = () => { while (z !== z1) { z += Math.sign(z1 - z); pts.push([x, z]); } };
  if (xFirst) { goX(); goZ(); } else { goZ(); goX(); }
  const dir = (a, b) => (b[0] > a[0] ? 1 : b[0] < a[0] ? 3 : b[1] > a[1] ? 0 : 2);
  return pts.map((p, i) => ({ x: p[0], z: p[1], r: pts.length === 1 ? r : i < pts.length - 1 ? dir(p, pts[i + 1]) : dir(pts[i - 1], p) }));
}
/** Welche Zellen eines Wegs sind baubar/bezahlbar? Vorhandene Bänder gleicher Richtung werden übersprungen, andere gedreht. */
export function planPath(s, path, b = 'belt') {
  const occ = occupancy(s), out = []; let extra = 0, spent = 0;
  for (const c of path) {
    const have = occ.get(c.x + ',' + c.z);
    if (have && have.b === b) { out.push({ ...c, ok: true, keep: have.r === c.r, turn: have.r !== c.r }); continue; }
    const v = validate(s, b, c.x, c.z, occ, extra, spent);
    const cost = v.ok ? price(s, b, extra) : 0; if (v.ok) { spent += cost; extra++; }
    out.push({ ...c, ok: v.ok, reason: v.reason, cost });
  }
  return { cells: out, cost: spent, count: extra };
}
