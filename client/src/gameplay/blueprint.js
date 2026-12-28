// Bauplan: Rechteck kopieren, drehen, prüfen, als Einzelaufträge einfügen. Rein und testbar.
import { BUILDINGS, TIERS } from '../../../shared/defs.js';
import { occupancy, price, validate } from './placement.js';
import { openTier, swapPrice } from '../ui/tiers.js';
export const BP_MAX = 400;       // Teile je Plan
const size = (b) => BUILDINGS[b].size;
export const lvOf = (o) => o.lv || 1;

/** Alle Gebäude, die das Zellrechteck berühren. null, wenn leer. */
export function capture(buildings, ax, az, bx, bz) {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
  const hit = buildings.filter((o) => BUILDINGS[o.b] && o.x <= x1 && o.x + size(o.b) > x0 && o.z <= z1 && o.z + size(o.b) > z0).slice(0, BP_MAX);
  if (!hit.length) return null;
  const mx = Math.min(...hit.map((o) => o.x)), mz = Math.min(...hit.map((o) => o.z));
  const items = hit.map((o) => ({ b: o.b, dx: o.x - mx, dz: o.z - mz, r: o.r, lv: lvOf(o), ...(o.k ? { k: o.k } : {}) })).sort((a, b) => a.dz - b.dz || a.dx - b.dx);
  return { items, w: Math.max(...items.map((i) => i.dx + size(i.b))), h: Math.max(...items.map((i) => i.dz + size(i.b))) };
}
// Gerade Maschinen haben den Ausgang nicht mittig. Echte Drehung würde ihn neben das Band schieben,
// Spiegeln an der Diagonale (x↔z) lässt jede Verbindung heil.
const lopsided = (i) => size(i.b) % 2 === 0 && !!(BUILDINGS[i.b].out || BUILDINGS[i.b].out2 || i.b === 'storage');
export function turn(bp) {
  if (bp.items.length === 1) return { ...bp, items: [{ ...bp.items[0], r: (bp.items[0].r + 1) % 4 }] };
  const mirror = bp.items.some(lopsided), M = [1, 0, 3, 2];
  const items = bp.items.map((i) => (mirror ? { ...i, dx: i.dz, dz: i.dx, r: M[i.r] } : { ...i, dx: i.dz, dz: bp.w - i.dx - size(i.b), r: (i.r + 1) % 4 }));
  return { items, w: bp.h, h: bp.w };
}
/** Prüft den ganzen Plan an (x,z). Es wird alles gebaut oder nichts; Gleiches, das schon steht, bleibt. */
export function planBlueprint(s, bp, x, z) {
  const occ = occupancy(s), n = {}, cost = { points: 0, pfand: 0 }, up = { points: 0, pfand: 0 }, rich = { ...s, points: Infinity, pfand: Infinity };
  const base = {}, unit = (b) => (base[b] ??= price(s, b));
  const p = (b, extra) => (BUILDINGS[b].growth === 1 ? unit(b) : price(s, b, extra));
  const items = [], tier = (b) => (base['t' + b] ??= openTier(s, b)), upSum = (b, a, z) => { let u = 0; for (let l = a; l < z; l++) u += TIERS[b]?.[l]?.up || 0; return u; }; let reason = null, ups = 0, low = 0;
  for (const i of bp.items) {
    const o = { b: i.b, x: x + i.dx, z: z + i.dz, r: i.r, lv: 1, want: i.lv, k: i.k, ok: true, keep: false }, have = occ.get(o.x + ',' + o.z);
    items.push(o);
    if (have && have.b === o.b && have.x === o.x && have.z === o.z && have.r === o.r) {
      const to = Math.min(i.lv, tier(o.b)), from = lvOf(have); if (to > from) { o.swap = true; o.base = from; o.lv = to; up.pfand += swapPrice(s, o.b, from, to); ups++; } else o.keep = true; continue;
    }
    const v = validate(rich, o.b, o.x, o.z, occ); if (!v.ok) { o.ok = false; reason = reason || v.reason; continue; }
    const cur = BUILDINGS[o.b].currency; cost[cur] += p(o.b, n[o.b] || 0); n[o.b] = (n[o.b] || 0) + 1;
    const to = Math.min(i.lv, tier(o.b)); if (to < i.lv) low++; if (to > 1) { up[cur] += p(o.b, n[o.b] - 1) * upSum(o.b, 1, to); o.lv = to; ups++; }
  }
  const lack = (c, u) => ({ points: Math.max(0, c.points + (u ? up.points : 0) - s.points), pfand: Math.max(0, c.pfand + (u ? up.pfand : 0) - s.pfand) });
  const full = lack(cost, true), bare = lack(cost, false), withUp = !full.points && !full.pfand;
  if (!withUp) for (const o of items) { if (o.swap) { o.swap = false; o.keep = true; } if (!o.keep) o.lv = 1; }
  if (withUp) { cost.points += up.points; cost.pfand += up.pfand; }
  const count = items.filter((o) => o.ok && !o.keep).length, poor = !!(bare.points || bare.pfand);
  return { items, cost, count, ups: withUp ? ups : 0, noUps: !withUp && ups > 0, low, lack: bare, poor, ok: !reason && !poor && count > 0, reason: reason || (count ? null : 'Steht schon genau so da') };
}

/** Warteschlange: verschickt Bauaufträge gedrosselt und merkt sich, was noch nicht bestätigt ist. */
export function createOutbox(send, { perSec = 40, ttl = 1500 } = {}) {
  let list = [], acc = 0; const done = (h, o) => h?.b === o.b && h.r === o.r && lvOf(h) >= (o.lv || 1);
  const O = {
    get size() { return list.length; }, get waiting() { return list.reduce((a, e) => a + !e.at, 0); },
    /** o.swap: tauscht das gleiche Bauteil an derselben Stelle gegen Stufe o.lv */
    add(o, cost = 0) { list.push({ o, cost, msg: { t: 'build', b: o.b, x: o.x, z: o.z, r: o.r, ...(o.lv > 1 ? { lv: o.lv } : {}), ...(o.k ? { k: o.k } : {}) } }); },
    clear() { const n = O.waiting; list = []; return n; },
    update(dt, s, now) {
      if (!list.length) { acc = 0; return; }
      acc = Math.min(acc + dt * perSec, 8);
      for (const e of list) { if (acc < 1) break; if (e.at) continue; if (!send(e.msg)) break; e.at = now; acc--; }
      if (list.some((e) => e.at)) { const occ = occupancy(s); list = list.filter((e) => !e.at || (now - e.at < ttl && !done(occ.get(e.o.x + ',' + e.o.z), e.o))); }
    },
    /** Zustand, als wäre alles Bestellte schon da. */
    view(s) {
      if (!list.length) return s; const v = { ...s, buildings: null }, at = new Map(list.map((e) => [e.o.x + ',' + e.o.z, e.o]));
      v.buildings = s.buildings.filter((b) => at.get(b.x + ',' + b.z)?.b !== b.b).concat([...at.values()]);
      for (const e of list) v[BUILDINGS[e.o.b].currency] -= e.cost; return v;
    },
  };
  return O;
}
