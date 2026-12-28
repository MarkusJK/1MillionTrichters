// Bau-Regeln, gespiegelt vom Server. Rein und testbar.
import { BUILDINGS, BUILDING_IDS, HULL, PONTON, buildPrice, fmt, footprint, makeDeck, maxTier, pontonError, tierOpen } from '../../../shared/defs.js';
import { canBuild, pontonPrice, swapPrice } from '../ui/tiers.js';
const list = (s) => s.buildings;
export const countOf = (s, b) => list(s).reduce((a, v) => a + (v.b === b), 0);
export const price = (s, b, extra = 0) => buildPrice(b, countOf(s, b) + extra, s.stats.buildCost);
/** Pfand mit Nachkommastelle, solange es um Kleingeld geht. */
export const euro = (v) => (v < 10 && v % 1 ? (Math.ceil(v * 10 - 1e-6) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1 }) : fmt(Math.ceil(v - 1e-6))) + ' € Pfand';
export const unlocked = canBuild;
export const available = (s) => BUILDING_IDS.filter((b) => unlocked(s, b));
export function occupancy(s) {
  const m = new Map();
  for (const b of list(s)) for (const [x, z] of footprint(b.b, b.x, b.z)) m.set(x + ',' + z, b);
  return m;
}
export const buildingAt = (s, x, z) => list(s).find((b) => { const n = BUILDINGS[b.b]?.size || 1; return x >= b.x && x < b.x + n && z >= b.z && z < b.z + n; }) || null;
export const wallet = (s, b) => (BUILDINGS[b].currency === 'pfand' ? s.pfand : s.points);
/** Bau an (x,z) möglich? → {ok, reason} (deutsch) */
export function validate(s, b, x, z, occ = occupancy(s), extra = 0, spent = 0, lv = 1) {
  const D = s.deck || makeDeck(s.act, s.pontons), cells = footprint(b, x, z);
  if (!unlocked(s, b)) return { ok: false, reason: 'Noch nicht freigeschaltet' };
  if (!cells.every(([cx, cz]) => D.has(cx, cz))) return { ok: false, reason: 'Passt nicht aufs Deck' };
  if (cells.some(([cx, cz]) => cz === 0 && cx >= HULL.x0 && cx < HULL.x1)) return { ok: false, reason: 'Der Gang vor der Kajüte bleibt frei' };
  for (const [cx, cz] of footprint(b, x, z)) if (occ.has(cx + ',' + cz)) return { ok: false, reason: 'Da steht schon was' };
  if (wallet(s, b) - spent < price(s, b, extra) + (lv > 1 ? swapPrice(s, b, 1, lv) : 0)) return { ok: false, reason: 'Zu wenig Pfand', poor: true };
  return { ok: true, reason: null };
}
/** Steht dort dasselbe Bauteil in niedrigerer Stufe, wird getauscht: {o, cost} oder null */
export function swapAt(s, b, x, z, lv, occ = occupancy(s)) { const o = occ.get(x + ',' + z); return o && o.b === b && lv > (o.lv || 1) && lv <= maxTier(b) && tierOpen(s.shop || {}, b, lv) ? { o, cost: swapPrice(s, b, o.lv || 1, lv) } : null; }
/** Ponton zum Zielpunkt: im Viererraster, notfalls der nächste Platz, der andockt. → {x,z,reason,cost} */
export function pontonAt(s, hx, hz) {
  const G = PONTON.grid, h = PONTON.size / 2, bx = Math.round((hx - h) / G) * G, bz = Math.round((hz - h) / G) * G, cost = pontonPrice(s); let first = null, best = null, bd = 6.5;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = bx + i * G, z = bz + j * G, d = Math.hypot(x + h - hx, z + h - hz), e = pontonError(s.act, s.pontons, x, z); if (!i && !j) first = e; if (!e && d < bd) { bd = d; best = { x, z }; } }
  const t = best || { x: bx, z: bz }; return { ...t, cost, reason: best ? (s.pfand < cost ? 'Zu wenig Pfand' : null) : first };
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
/** Welche Zellen eines Wegs sind baubar/bezahlbar? Vorhandene Bänder werden gedreht und, wenn lv höher ist, aufgerüstet. */
export function planPath(s, path, b = 'belt', lv = 1) {
  const occ = occupancy(s), out = []; let extra = 0, spent = 0, ups = 0;
  const add = lv > 1 ? swapPrice(s, b, 1, lv) : 0;
  for (const c of path) {
    const have = occ.get(c.x + ',' + c.z);
    if (have && have.b === b) {
      const from = have.lv || 1, up = lv > from, cost = up ? swapPrice(s, b, from, lv) : 0, turn = have.r !== c.r;
      if (up && spent + cost > wallet(s, b) + 1e-9) { out.push({ ...c, ok: false, reason: 'Zu wenig Pfand' }); continue; }
      spent += cost; ups += up; out.push({ ...c, ok: true, keep: !turn && !up, turn, up, cost, lv: Math.max(lv, from) }); continue;
    }
    const v = validate(s, b, c.x, c.z, occ, extra, spent, lv);
    const cost = v.ok ? price(s, b, extra) + add : 0; if (v.ok) { spent += cost; extra++; }
    out.push({ ...c, ok: v.ok, reason: v.reason, cost, lv });
  }
  return { cells: out, cost: spent, count: extra, ups };
}
