// Spielerphysik ohne DOM/Three, damit sie testbar bleibt. Körper = Kreis (Radius R) mit Fußpunkt (x,y,z).
import { CABIN, BUILDINGS, DIRS, FIXTURES, ROOF, WATER_Y, makeDeck } from '../../../shared/defs.js';
export const R = 0.28, EYE = 1.62, SWIM_EYE = 0.32, SWIM_RANGE = 23;
// Wasserscheibe im Orbit (Akt 5): Mitte (0,z), sichtbarer Rand r, Schwimmgrenze swim. Die Welt zeichnet nach denselben Werten.
export const SPEED_MAX = 10;                                  // m/s zu Fuß, egal wie viele Upgrades
export const DISC = { z: 16, r: 92, swim: 86 };
const LOW = { belt: 0.3, splitter: 0.3, filter: 0.3, tunnel: 0.3 };       // begehbar, alles andere ist Wand
// Steuerrad und Pfandkiste: schmal genug, dass Reihe 0 ein Durchgang bleibt.
const PROPS = FIXTURES.filter((f) => f.id !== 'board').map((f) => ({ x0: f.x - 0.4, x1: f.x + 0.4, z0: 0, z1: 0.4 }));
// Dach: Geländer mit Lücke an der Leiter (x 0..1,73) und ein paar Möbel. y0/y1 = Höhenbereich, in dem es im Weg ist.
const RY = ROOF.y, rail = (x0, x1, z0, z1) => ({ x0, x1, z0, z1, y0: RY, y1: RY + 0.5 });
const ROOFTOP = [
  rail(-5.24, 0, 0.27, 0.33), rail(1.73, 5.24, 0.27, 0.33), rail(-5.24, -4.65, -8.33, -8.27), rail(-3.75, 5.24, -8.33, -8.27), rail(-5.24, -5.17, -8.3, 0.3), rail(5.17, 5.24, -8.3, 0.3),
  { x0: -0.42, x1: -0.18, z0: -3.32, z1: -3.08, y0: RY, y1: RY + 3 }, { x0: 0.55, x1: 1.25, z0: -3.2, z1: -2.8, y0: RY, y1: RY + 0.5 },
  { x0: -4.65, x1: -2.15, z0: -6.7, z1: -5.1, y0: RY, y1: RY + 0.6 }, { x0: 2.7, x1: 3.7, z0: -7.9, z1: -4.1, y0: RY, y1: RY + 0.6 }, { x0: -1.25, x1: -0.55, z0: -5.8, z1: -5.4, y0: RY, y1: RY + 0.5 },
  { x0: 4.05, x1: 4.55, z0: -3.35, z1: -2.85, y0: RY, y1: RY + 0.9 },
];
const RUMPF = { x0: -5.1, x1: 5.1, z0: -9, z1: 0, y1: -0.05 };   // Schiffsrumpf unter Deckhöhe, nur für Schwimmer
const TOP = 2.2; // so hoch sind Maschinen als Hindernis; darüber darf man fliegen
const inside = (s, y) => y >= (s.y0 ?? -99) - 0.3 && y < (s.y1 ?? TOP);
const overRoof = (x, z) => x > ROOF.x0 - 0.15 && x < ROOF.x1 + 0.15 && z > ROOF.z0 - 0.15 && z < ROOF.z1 + 0.15;
const FLOAT = EYE - SWIM_EYE;                                 // Füße so tief unter der Welle
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Kollisionswelt aus Akt, Gebäuden und Pontons. deck = makeDeck(): echte Fläche aus Zellen. */
export function buildWorld(act, buildings, pontons = []) {
  const deck = makeDeck(act, pontons), solids = [{ ...CABIN, y1: RY - 0.05 }, RUMPF, ...PROPS, ...ROOFTOP], low = new Map();
  for (const b of buildings) {
    const d = BUILDINGS[b.b]; if (!d) continue;
    if (LOW[b.b]) low.set(b.x + ',' + b.z, { h: LOW[b.b], dir: b.b === 'belt' ? DIRS[b.r] : null });
    else solids.push({ x0: b.x + 0.04, x1: b.x + d.size - 0.04, z0: b.z + 0.04, z1: b.z + d.size - 0.04 });
  }
  return { act, deck, solids, low };
}
/** Steht (x,z) auf dem Deck? inset > 0: mindestens so weit vom Rand weg. */
export const onDeck = (w, x, z, inset = 0) => { const h = w.deck.has; return h(x, z) && (!inset || (h(x - inset, z) && h(x + inset, z) && h(x, z - inset) && h(x, z + inset))); };
const inBox = (b, x, z, r) => { const dx = x - clamp(x, b.x0, b.x1), dz = z - clamp(z, b.z0, b.z1); return dx * dx + dz * dz < r * r - 1e-7; };
export const blocked = (w, x, z, r = R, y = 0) => w.solids.some((b) => inside(b, y) && inBox(b, x, z, r));
export function floorAt(w, x, z, y = 0) {
  if (y > RY - 0.6 && overRoof(x, z)) return RY;
  if (!onDeck(w, x, z)) return -Infinity;
  return w.low.get(Math.floor(x) + ',' + Math.floor(z))?.h || 0;
}
/** Nächster freier Punkt auf dem Deck (Ringsuche). */
export function findFree(w, x, z, max = 60) {
  if (onDeck(w, x, z, 0.35) && !blocked(w, x, z)) return { x, z };
  let best = null, bd = Infinity;
  for (let r = 0.25; r <= max; r += 0.25) {
    const n = Math.max(8, Math.ceil(r * 14));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!onDeck(w, px, pz, 0.35) || blocked(w, px, pz, R + 0.02)) continue;
      const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = { x: px, z: pz }; }
    }
    if (best) return best;
  }
  return null;
}
export const newBody = (x = 0, y = 0, z = 1.5) => ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw: Math.PI, pitch: 0, mode: 'walk', ground: true, mantle: null, stride: 0, splash: 0, landed: 0, wet: 0 });

/** input: {f:-1..1, s:-1..1, jump, sprint, dive}; env: {world, stats, wave(x,z), slow, gravity} */
export function stepBody(b, input, dt, env) {
  b.splash = 0; b.landed = 0;
  let left = Math.min(dt, 0.25);
  while (left > 1e-6) { const h = Math.min(left, 1 / 90); sub(b, input, h, env); left -= h; }
}
function sub(b, inp, dt, env) {
  const { world: w, stats: S } = env, g = env.gravity ?? 15;
  if (b.mantle) {
    const m = b.mantle; m.t = Math.min(1, m.t + dt / m.dur);
    const up = Math.min(1, m.t * 1.7), over = clamp((m.t - 0.35) / 0.65, 0, 1), e = (k) => k * k * (3 - 2 * k);
    const v = m.down ? over : up, q = m.down ? up : over;
    b.y = m.y0 + (m.y1 - m.y0) * e(v); b.x = m.x0 + (m.x1 - m.x0) * e(q); b.z = m.z0 + (m.z1 - m.z0) * e(q);
    if (m.t >= 1 && m.off) { b.mantle = null; b.ground = false; b.vx = b.vy = b.vz = 0; return; }
    if (m.t >= 1) { b.mantle = null; b.mode = 'walk'; b.ground = true; b.vx = b.vy = b.vz = 0; b.wet = 1; }
    return;
  }
  const swim = b.mode === 'swim', len = Math.hypot(inp.f, inp.s) || 1, nx = inp.s / Math.max(1, len), nf = inp.f / Math.max(1, len);
  const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
  const dx = -sin * nf + cos * nx, dz = -cos * nf - sin * nx;
  let sp = swim ? S.swimSpeed * (inp.sprint ? 1.35 : 1) : S.moveSpeed * (inp.sprint ? 1.45 : 1);
  sp *= env.slow ?? 1; if (!swim) sp = Math.min(sp, SPEED_MAX);
  const moving = Math.hypot(dx, dz) > 0.05, k = swim ? 4 : b.ground ? (moving ? 13 : 16) : 3.5, a = 1 - Math.exp(-k * dt);
  b.vx += (dx * sp - b.vx) * a; b.vz += (dz * sp - b.vz) * a;
  let mx = b.vx, mz = b.vz;
  if (b.ground && !swim) {
    const c = w.low.get(Math.floor(b.x) + ',' + Math.floor(b.z));
    if (c?.dir) { const v = Math.min(1.4, S.beltSpeed * 0.5); mx += c.dir[0] * v; mz += c.dir[1] * v; }
  }
  b.x += mx * dt; b.z += mz * dt;
  collide(b, w);

  if (swim) {
    const surf = env.wave(b.x, b.z), diving = inp.dive || (inp.f > 0 && b.pitch < -0.65);
    const want = surf - FLOAT - (diving ? (b.deep = Math.min(w.act >= 5 ? 1.6 : 3.2, (b.deep || 0.8) + dt * 2.2)) : (b.deep = 0)) + (inp.jump ? 0.12 : 0);
    b.vy += ((want - b.y) * 14 - b.vy * 5) * dt; b.vy = clamp(b.vy, -4, 4);
    b.y += b.vy * dt;
    const hit = hullBlock(b, w);
    if (hit && !diving && (inp.jump || (moving && dx * hit.nx + dz * hit.nz < -0.25))) startMantle(b, w);
  } else {
    const fl = floorAt(w, b.x, b.z, b.y);
    if (b.ground) {
      if (fl === -Infinity || fl < b.y - 0.45) b.ground = false;
      else { b.y += (fl - b.y) * Math.min(1, dt * 18); if (Math.abs(fl - b.y) < 0.004) b.y = fl; b.vy = 0; if (inp.jump) { b.vy = S.jump; b.ground = false; } }
    }
    if (!b.ground) {
      b.vy -= g * dt; b.y += b.vy * dt;
      if (b.vy <= 0 && fl !== -Infinity && b.y <= fl && b.y > fl - 0.6) { b.landed = Math.max(b.landed, -b.vy); b.y = fl; b.vy = 0; b.ground = true; }
      else if (b.y < -0.25) hullBlock(b, w);
      const surf = env.wave(b.x, b.z);
      if (fl === -Infinity && b.y < surf - 0.75) { b.splash = Math.max(b.splash, Math.max(0.5, -b.vy)); b.mode = 'swim'; b.vy *= 0.35; b.ground = false; }
    }
  }
  const D = w.deck.bounds, m = SWIM_RANGE;
  if (w.act >= 5) { const r = Math.hypot(b.x, b.z - DISC.z), M = DISC.swim; if (r > M) { b.x *= M / r; b.z = DISC.z + (b.z - DISC.z) * (M / r); } }
  b.x = clamp(b.x, D.x0 - m, D.x1 + m); b.z = clamp(b.z, Math.min(D.z0, CABIN.z0) - m, D.z1 + m);
  if (!Number.isFinite(b.x + b.y + b.z) || b.y < WATER_Y - 12) Object.assign(b, { x: 0, y: 0, z: 1.5, vx: 0, vy: 0, vz: 0, mode: 'walk', ground: true });
  b.wet = Math.max(0, swim ? 1 : b.wet - dt / 12);
  if (b.ground && !swim) b.stride += Math.hypot(b.vx, b.vz) * dt;
}
function collide(b, w) {
  for (let pass = 0; pass < 3; pass++) {
    let any = false;
    for (const s of w.solids) {
      if (!inside(s, b.y) || !inBox(s, b.x, b.z, R)) continue;
      any = true;
      if (b.x > s.x0 && b.x < s.x1 && b.z > s.z0 && b.z < s.z1) { eject(b, w, s); continue; }
      const qx = clamp(b.x, s.x0, s.x1), qz = clamp(b.z, s.z0, s.z1), dx = b.x - qx, dz = b.z - qz, d = Math.hypot(dx, dz) || 1e-6;
      const nx = dx / d, nz = dz / d; b.x = qx + nx * R; b.z = qz + nz * R;
      const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= vn * nx; b.vz -= vn * nz; }
    }
    if (!any) return;
  }
  // Zwischen Wänden eingeklemmt: raus auf den nächsten freien Fleck.
  if (blocked(w, b.x, b.z, R - 0.02, b.y)) { const p = findFree(w, b.x, b.z); if (p) { b.x = p.x; b.z = p.z; b.vx = b.vz = 0; if (b.y < 0) { b.y = 0; b.mode = 'walk'; b.ground = true; } } }
}
// Gebäude steht plötzlich auf dem Spieler: kürzester freier Weg nach draußen.
function eject(b, w, s) {
  const c = [[s.x0 - R - 0.01, b.z], [s.x1 + R + 0.01, b.z], [b.x, s.z0 - R - 0.01], [b.x, s.z1 + R + 0.01]]
    .filter(([x, z]) => !blocked(w, x, z, R, b.y) && (b.mode === 'swim' || b.y < -0.05 || onDeck(w, x, z)))
    .sort((p, q) => Math.hypot(p[0] - b.x, p[1] - b.z) - Math.hypot(q[0] - b.x, q[1] - b.z))[0];
  const f = c ? { x: c[0], z: c[1] } : findFree(w, b.x, b.z);
  if (f) { b.x = f.x; b.z = f.z; }
}
// Rumpf: unter Deckhöhe ist jede Deckzelle ein massiver Block. Drückt den Körper an die echte Außenkante.
function hullBlock(b, w) {
  if (b.y > -0.25) return null;
  const has = w.deck.has, r = R + 0.06; let nx = 0, nz = 0, hit = false;
  if (has(b.x, b.z)) {
    // Mitten drin (Neubau über dem Schwimmer, Sprung durch die Kante): kürzester Weg ins Wasser, nicht in die Kajüte
    let best = null;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 1; i < 72; i++) {
      const cx = Math.floor(b.x) + dx * i, cz = Math.floor(b.z) + dz * i; if (has(cx + 0.5, cz + 0.5)) continue;
      const d = dx ? (dx > 0 ? cx - b.x : b.x - cx - 1) : dz > 0 ? cz - b.z : b.z - cz - 1, x = b.x + dx * (d + r), z = b.z + dz * (d + r);
      if ((!best || d < best.d) && !blocked(w, x, z, R - 0.02, b.y)) best = { d, x, z, dx, dz }; break;
    }
    if (!best) return null; b.x = best.x; b.z = best.z; nx = best.dx; nz = best.dz; hit = true;
  } else for (let pass = 0; pass < 2; pass++) {
    let q = null; const ix = Math.floor(b.x), iz = Math.floor(b.z);
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
      if (!has(i + 0.5, j + 0.5)) continue;
      const px = clamp(b.x, i, i + 1), pz = clamp(b.z, j, j + 1), d = Math.hypot(b.x - px, b.z - pz); if (d < r + 0.001 && (!q || d < q.d)) q = { d, px, pz };
    }
    if (!q) break; const d = q.d || 1e-6, ux = (b.x - q.px) / d, uz = (b.z - q.pz) / d; b.x = q.px + ux * r; b.z = q.pz + uz * r; nx += ux; nz += uz; hit = true;
  }
  if (!hit) return null; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
  const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= vn * nx; b.vz -= vn * nz; }
  return { nx, nz };
}
/** Leiter hoch aufs Kajütendach bzw. wieder runter. */
export function climb(b, up, heck) {
  if (heck) { b.mode = 'walk'; b.ground = false; b.vx = b.vy = b.vz = 0; b.mantle = up ? { t: 0, dur: 1.5, x0: b.x, y0: b.y, z0: b.z, x1: -4.2, y1: RY, z1: -7.7 } : { t: 0, dur: 0.9, x0: -4.2, y0: RY, z0: -8.2, x1: -4.2, y1: 0.3, z1: -11.4, down: true, off: true }; return; }
  b.mode = 'walk'; b.ground = false; b.vx = b.vy = b.vz = 0;
  b.mantle = up ? { t: 0, dur: 1.1, x0: 1.28, y0: Math.max(0, b.y), z0: 0.85, x1: 1.28, y1: RY, z1: -0.35 } : { t: 0, dur: 0.9, x0: 1.28, y0: RY, z0: 0.1, x1: 1.28, y1: 0, z1: 0.95, down: true };
}
function startMantle(b, w) {
  const p = findFree(w, b.x, b.z); if (!p) return;
  const d = Math.hypot(p.x - b.x, p.z - b.z);
  b.mantle = { t: 0, dur: 0.38 + Math.min(0.8, Math.max(0, d - 1) * 0.12), x0: b.x, y0: b.y, z0: b.z, x1: p.x, y1: Math.max(0, floorAt(w, p.x, p.z)), z1: p.z };
}
