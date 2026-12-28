// Zielauswahl fürs Fadenkreuz: Strahl gegen Kisten/Punkte. Rein, ohne Three.
import { BUILDINGS, FIXTURES, GIMMICKS, ROOF, WATER_Y, makeDeck } from '../../../shared/defs.js';
const TALL = { belt: 0.35, splitter: 0.5, filter: 0.6, tunnel: 0.6, storage: 1.3, solar: 1.2, korb: 1.2 };
/** Akt-Nummer oder fertige Fläche (store.deck) */
const shape = (a) => (a?.has ? a : makeDeck(a));
export const heightOf = (b) => TALL[b] ?? 1.9;
export const lookDir = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export function rayBox(o, d, lo, hi) {
  let a = 0, b = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return null; continue; }
    let t0 = (lo[i] - o[i]) / d[i], t1 = (hi[i] - o[i]) / d[i]; if (t0 > t1) [t0, t1] = [t1, t0];
    a = Math.max(a, t0); b = Math.min(b, t1); if (a > b) return null;
  }
  return a;
}
/** Abstand Punkt–Strahl: {t entlang, off quer} */
export function rayPoint(o, d, p) {
  const v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  return { t, off: Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t), dist: Math.hypot(...v) };
}
export function hitBuilding(buildings, o, d, max) {
  let best = null, bt = max;
  for (const b of buildings) {
    const n = BUILDINGS[b.b]?.size; if (!n) continue;
    const t = rayBox(o, d, [b.x, 0, b.z], [b.x + n, heightOf(b.b), b.z + n]);
    if (t !== null && t < bt) { bt = t; best = b; }
  }
  return best && { b: best, t: bt };
}
/** Dose unterm Fadenkreuz: großzügig, aber das Naheliegendste gewinnt. */
export function hitPickup(pickups, o, d, reach, skip, wall = Infinity) {
  let best = null, bs = Infinity;
  for (const p of pickups) {
    if (skip?.has(p.id)) continue;
    const r = rayPoint(o, d, [p.x, p.y + 0.12, p.z]);
    if (r.t < 0 || r.dist > reach || r.t > wall + 0.4) continue;
    const tol = 0.3 + r.t * 0.1; if (r.off > tol) continue;
    const s = r.off * 3 + r.t * 0.3; if (s < bs) { bs = s; best = { p, t: r.t, off: r.off }; }
  }
  return best;
}
export function hitFixture(o, d, reach) {
  let best = null;
  for (const f of o[1] > 3.2 ? [] : FIXTURES) {
    const t = rayBox(o, d, [f.x - 0.75, 0, f.z - 0.75], [f.x + 0.75, 2.1, f.z + 0.6]); if (t === null || t > reach) continue;
    const x = Math.abs(o[0] + d[0] * (t + 0.4) - f.x); if (!best || x < best.x) best = { f, t, x };           // Geräte stehen dicht: das mittigere gewinnt
  }
  if (best) best.t += best.x > 0.4 ? 0.3 : 0;
  // Bordquatsch: nur auf der eigenen Etage
  const roof = o[1] - 1.62 > 1.5 || o[1] > 3.2;
  for (const f of GIMMICKS) {
    if ((f.y > 1) !== roof || (f.id === 'heck' && o[2] > -8.4)) continue;
    const t = f.id === 'runter' && o[1] > 4 && d[1] > -0.35 ? null : rayBox(o, d, [f.x - f.r, f.y - 0.2, f.z - f.r], [f.x + f.r, f.y + (f.id === 'leiter' ? 2.8 : f.id === 'heck' ? 3.2 : f.id === 'runter' ? 0.6 : f.id === 'horn' ? 1.5 : 1.1), f.z + f.r]);
    if (t !== null && t < reach && (!best || t < best.t)) best = { f, t, gimmick: true };
  }
  return best;
}
/** Dosen im Saugkegel, nächste zuerst. */
export function inCone(pickups, o, d, range, cos, skip) {
  const out = [];
  for (const p of pickups) {
    if (skip?.has(p.id)) continue;
    const v = [p.x - o[0], p.y - o[1], p.z - o[2]], l = Math.hypot(...v);
    if (l > range) continue;
    if (l < 1.6 || (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l > cos) out.push([l, p]);
  }
  return out.sort((a, b) => a[0] - b[0]).map((e) => e[1]);
}
/** Weltpunkt für Ping: Gebäude, Deck oder Wasser. */
export function hitWorld(buildings, act, o, d, max = 60) {
  const h = hitBuilding(buildings, o, d, max); let t = h ? h.t : max;
  if (d[1] < -1e-4) {
    const td = -o[1] / d[1], x = o[0] + d[0] * td, z = o[2] + d[2] * td;
    if (td > 0 && td < t && shape(act).has(x, z)) t = td;
    else { const tw = (WATER_Y - o[1]) / d[1]; if (tw > 0 && tw < t) t = tw; }
  }
  return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
}
/** Harpunenziel: Fadenkreuzstrahl auf Deck/Wasser, waagerecht auf die Reichweite begrenzt. */
export function harpAim(act, o, d, range) {
  const on = shape(act).has, h = Math.hypot(d[0], d[2]) || 1e-6;
  const flat = (y) => (d[1] < -1e-4 ? ((y - o[1]) / d[1]) * h : Infinity);
  let dist = Math.min(flat(0), range), x = o[0] + (d[0] / h) * dist, z = o[2] + (d[2] / h) * dist;
  if (!on(x, z)) { dist = Math.min(flat(WATER_Y), range); x = o[0] + (d[0] / h) * dist; z = o[2] + (d[2] / h) * dist; }
  const roof = o[1] > ROOF.y && x > ROOF.x0 && x < ROOF.x1 && z > ROOF.z0 && z < ROOF.z1;
  return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, y: roof ? ROOF.y : on(x, z) ? 0 : WATER_Y, dist };
}
