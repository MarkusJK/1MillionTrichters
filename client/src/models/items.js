// Fördergüter (10-Hz-Ticks, interpoliert) und Fundstücke (Dosen an Deck / im Wasser). Alles instanziert.
import * as THREE from 'three';
import { ITEM_KINDS, WATER_Y } from '../../../shared/defs.js';
import { Geo, PAL as C, Inst, solidMat, lerpAngle, each, lodGeo } from './kit.js';
import { hopCone, kegGeo, BELT_Y } from './buildings.js';

const sin = Math.sin, cos = Math.cos;
const BEER = { warm: ['canWarm', '#c4602a', '#8a3d18'], cold: ['canCold', '#1f7fa6', C.amber], premium: ['canPrem', '#f3c437', '#fff3b8'], export: ['canExp', '#2f55b0', '#ffd23a'], radler: ['canRad', '#ffd23f', '#7fae2f'], bock: ['canBock', '#5a1f0c', '#e0a93a'], kosmos: ['canKos', '#5a35b8', '#ff9be8'] };
export function canGeo(g, reg, x, y, z, s = 1, tilt = 0, seg = 14, lid = '#cfd6da') {
  g.push(x, y, z, 0, tilt, 0, s);
  g.add(new THREE.CylinderGeometry(0.105, 0.105, 0.24, seg, 1, true), 0, 0.15, 0, '#fff', { uv: reg, m: 'metal' });
  g.cyl(0.105, 0.085, 0.03, 0, 0, 0, lid, { m: 'metal', seg }); g.cyl(0.085, 0.105, 0.035, 0, 0.27, 0, lid, { m: 'metal', seg }); if (seg > 10) g.cyl(0.07, 0.07, 0.004, 0, 0.305, 0, '#aeb8be', { m: 'metal' }); g.box(0.05, 0.01, 0.08, 0, 0.306, 0.012, '#eef2f4', { b: 0.004 });
  g.pop(); return g;
}
function crate(g, col, s = 1) { g.push(0, 0, 0, 0, 0, 0, s); g.box(0.5, 0.05, 0.38, 0, 0, 0, col); for (const z of [-1, 1]) { g.box(0.5, 0.11, 0.03, 0, 0.04, z * 0.18, col); g.box(0.5, 0.06, 0.035, 0, 0.23, z * 0.18, col); } for (const x of [-1, 1]) { g.box(0.03, 0.12, 0.38, x * 0.24, 0.04, 0, col); g.box(0.035, 0.05, 0.38, x * 0.24, 0.24, 0, col); for (const z of [-1, 1]) g.box(0.05, 0.28, 0.05, x * 0.23, 0.01, z * 0.17, col); } g.pop(); }
/** Geometrie je Sorte und Tier; Unterkante y=0 */
export function itemGeo(kind, tier) {
  const g = new Geo();
  if (kind === 'malt') { const s = [0.85, 0.95, 1.05, 1.15, 1.25][tier]; g.push(0, 0, 0, 0, 0, 0, s); g.lathe([[0, 0], [0.16, 0.01], [0.19, 0.08], [0.185, 0.22], [0.12, 0.31], [0.06, 0.34], [0.1, 0.4], [0.09, 0.4], [0, 0.36]], 0, 0, 0, '#c89a5c', { m: 'matte', s: [1.1, 1, 0.85], seg: 12 }); g.tor(0.07, 0.022, 0, 0.335, 0, C.red); g.label('malz', 0.24, 0.13, 0, 0.17, 0.165, { r: [-0.05, 0, 0] }); g.label('malz', 0.24, 0.13, 0, 0.17, -0.165, { r: [0.05, Math.PI, 0] }); if (tier > 1) for (const x of [-1, 1]) g.ball(0.09, x * 0.2, 0.08, 0.06, '#b5854a', { m: 'matte' }); g.pop(); return g.build({ ao: 0.25, aoH: 0.2 }); }
  if (kind === 'hops') { const s = [1.7, 1.85, 2, 2.15, 2.3][tier]; hopCone(g, 0, 0.0, 0, s); hopCone(g, 0.12, 0, 0.06, s * 0.7); g.ico(0.07, -0.07, 0.24 * s / 1.7, 0, C.leafD, { d: 0, s: [1.4, 0.4, 1] }); return g.build({ ao: 0.2, aoH: 0.2 }); }
  if (kind === 'empty') {
    if (!tier) { g.push(0, 0.075, 0, 0, 0.5, Math.PI / 2); g.cyl(0.1, 0.075, 0.09, 0, -0.12, 0, '#b8c4cc', { m: 'metal', seg: 9 }); g.cyl(0.07, 0.1, 0.1, 0.015, -0.03, 0, '#8fa3ae', { m: 'metal', seg: 9 }); g.cyl(0.1, 0.07, 0.05, 0, 0.07, 0, '#c9d3d9', { m: 'metal', seg: 9 }); g.pop(); }
    else { crate(g, '#7d8f9a', [0, 0.85, 1, 1.12, 1.25][tier]); const k = [0, 0.85, 1, 1.12, 1.25][tier]; for (let i = 0; i < 6 + tier * 2; i++) g.cyl(0.055, 0.045, 0.13, (-0.17 + (i * 0.127) % 0.36) * k, (0.12 + (i % 3) * 0.055) * k, (-0.1 + (i * 0.083) % 0.22) * k, ['#c9d3d9', '#a9b9c2', '#5c93ad'][i % 3], { seg: 7, r: [i * 1.3, i, i * 0.9], m: 'metal' }); }
    return g.build({ ao: 0.3, aoH: 0.15 });
  }
  const TS = [0.95, 0.85, 1, 1.12, 1.25][tier];
  if (kind === 'dose') { const one = (x, y, z, q) => { g.cyl(0.105 * q, 0.105 * q, 0.25 * q, x, y + 0.025 * q, z, '#eef3f5', { m: 'metal', seg: tier ? 9 : 14 }); g.cyl(0.105 * q, 0.085 * q, 0.03 * q, x, y, z, '#b9c5cb', { m: 'metal', seg: tier ? 9 : 14 }); g.cyl(0.092 * q, 0.092 * q, 0.004, x, y + 0.274 * q, z, '#6d7a82', { seg: tier ? 9 : 14 }); }; if (!tier) one(0, 0, 0, 1.12); else { g.push(0, 0, 0, 0, 0, 0, TS); g.box(0.5, 0.04, 0.36, 0, 0, 0, C.see); for (let l = 0; l < (tier > 1 ? 2 : 1); l++) for (let i = 0; i < 6; i++) one(-0.155 + (i % 3) * 0.155, 0.04 + l * 0.195, i < 3 ? -0.08 : 0.08, 0.7); g.pop(); } return g.build({ ao: 0.25, aoH: 0.15 }); }
  if (kind === 'treber') { g.push(0, 0, 0, 0, 0, 0, TS); g.lathe([[0, 0], [0.13, 0], [0.18, 0.24], [0.195, 0.25], [0.195, 0.27], [0.17, 0.26], [0.15, 0.2]], 0, 0, 0, '#7a4c2a', { seg: 14, m: 'matte' }); for (const y of [0.05, 0.18]) g.tor(0.145 + y * 0.17, 0.011, 0, y, 0, C.steel, { seg: 14, segT: 4 }); for (let i = 0; i < 9; i++) g.ico(0.062, cos(i * 2.4) * 0.1 * (i / 9 + 0.2), 0.245 + (i < 4 ? 0.035 : 0), sin(i * 2.4) * 0.1 * (i / 9 + 0.2), i % 3 ? '#b88d52' : '#d3ad6d', { d: 0, m: 'matte' }); g.pop(); return g.build({ ao: 0.25, aoH: 0.15 }); }
  if (kind === 'limo') { const lem = (x, y, z, q, a) => { g.push(x, y, z, 0, a, 0.35, q); g.ball(0.1, 0, 0, 0, '#ffe12e', { s: [1.25, 1, 1], seg: 10, segV: 7 }); g.ball(0.03, 0.125, 0, 0, '#ffd400', { seg: 6, segV: 4 }); g.ico(0.05, -0.12, 0.03, 0, C.leaf, { d: 0, s: [1.2, 0.35, 0.8] }); g.pop(); }; if (!tier) { lem(0, 0.12, 0, 1.25, 0.5); } else { crate(g, '#7fae2f', TS); for (let i = 0; i < 6; i++) lem((-0.14 + (i % 3) * 0.14) * TS, (0.2 + (i % 2) * 0.03) * TS, (i < 3 ? -0.075 : 0.075) * TS, 0.72 * TS, i * 1.3); } return g.build({ ao: 0.2, aoH: 0.15 }); }
  const [reg, col, acc] = BEER[kind], lid = kind === 'export' || kind === 'kosmos' || kind === 'premium' ? '#f0c64a' : '#cfd6da';
  if (tier === 0) canGeo(g, reg, 0, 0, 0, 1.12, 0.6, 14, lid);
  else if (tier === 1) { for (let i = 0; i < 6; i++) canGeo(g, reg, -0.15 + (i % 3) * 0.15, 0, i < 3 ? -0.077 : 0.077, 0.72, 0.6 + i, 9, lid); g.box(0.47, 0.035, 0.32, 0, 0.165, 0, acc, { b: 0.01 }); g.tor(0.06, 0.016, 0, 0.235, 0, acc, { r: [0, 0, 0], arc: Math.PI }); }
  else if (tier === 2) { crate(g, col); g.label('crate', 0.4, 0.17, 0, 0.145, 0.198); g.label('crate', 0.4, 0.17, 0, 0.145, -0.198, { r: [0, Math.PI, 0] }); for (let i = 0; i < 12; i++) { const x = -0.165 + (i % 4) * 0.11, z = -0.11 + (i / 4 | 0) * 0.11; g.cyl(0.018, 0.042, 0.1, x, 0.22, z, '#7a3d12', { seg: 6 }); g.cyl(0.022, 0.022, 0.02, x, 0.32, z, acc, { seg: 6 }); } }
  else if (tier === 3) kegGeo(g, 0, 0, 0, 1.12, '#c9d2d6', col);
  else { for (const z of [-1, 1]) g.box(0.44, 0.1, 0.06, 0, 0, z * 0.18, C.dark); g.cyl(0.24, 0.24, 0.5, 0, 0.06, 0, '#d5dde0', { r: [Math.PI / 2, 0, 0], seg: 16, m: 'metal' }); for (const z of [-1, 1]) { g.ball(0.24, 0, 0.31, z * 0.25, '#c2ccd0', { s: [1, 1, 0.35], m: 'metal' }); } g.cyl(0.25, 0.25, 0.2, 0, 0.21, 0, col, { r: [Math.PI / 2, 0, 0], seg: 16 }); g.cyl(0.06, 0.06, 0.08, 0, 0.53, 0, acc); }
  return g.build({ ao: 0.25, aoH: 0.15 });
}
/** Fundstücke: 6er-Träger ab 6, Kiste ab 18 */
export const packOf = (n) => n < 6 ? 0 : n < 18 ? 1 : Math.max(2, tierOf(n));
export const tierOf = (n) => n < 6 ? 0 : n < 24 ? 1 : n < 100 ? 2 : n < 1000 ? 3 : 4;
const _geos = new Map();
export const sharedItemGeo = (k, t) => { const id = k + t; if (!_geos.has(id)) _geos.set(id, itemGeo(k, t)); return _geos.get(id); };

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), W = new THREE.Vector3();

export class Items {
  /** visible(cx,cz) → false blendet Items unter Deck (Tunnel) aus */
  constructor(parent, visible, cam) { this.cam = cam; this.parent = parent; this.visible = visible; this.map = new Map(); this.list = []; this.free = []; this.gen = 0; this.sets = new Map(); this.dt = 0.1; this.last = 0; this.now = 0; this.beltSpeed = 2; this.fast = 0; this.gx = []; }
  far(kind, tier) { const id = 100 + kind * 5 + tier; let s = this.sets.get(id); if (!s) { s = new Inst(this.parent, lodGeo(sharedItemGeo(ITEM_KINDS[kind], tier), 0.085), solidMat(), { cap: 64, cast: false }); s.k = 0; this.sets.set(id, s); } return s; }
  set(kind, tier) { const id = kind * 5 + tier; let s = this.sets.get(id); if (!s) { s = new Inst(this.parent, sharedItemGeo(ITEM_KINDS[kind], tier), solidMat(), { cap: 64, cast: false }); s.k = s.fs = 0; this.sets.set(id, s); } return s; }
  sync(arr) {
    if (!arr || arr === this.arr) return; this.arr = arr; const g = ++this.gen, iv = this.now - this.last; this.last = this.now; if (iv > 0.03 && iv < 0.4) this.dt += (iv - this.dt) * 0.15; let vmax = 0;
    for (let i = 0; i < arr.length; i++) {
      const a = arr[i], id = a[0]; let o = this.map.get(id);
      if (!o) { o = this.free.pop() || {}; o.id = id; o.x = o.fx = o.tx = a[3]; o.z = o.fz = o.tz = a[4]; o.born = this.now; o.dead = 0; o.tun = null; o.yaw = o.tyaw = 0; o.first = true; o.y = 0; this.map.set(id, o); this.list.push(o); }
      else { const dx = a[3] - o.tx, dz = a[4] - o.tz, d = Math.hypot(dx, dz); if (Math.hypot(a[3] - o.x, a[4] - o.z) > 1.6) { o.x = a[3]; o.z = a[4]; o.born = this.now; } o.fx = o.x; o.fz = o.z; o.tx = a[3]; o.tz = a[4]; if (d > 0.02) { if (d < 1.2 && d > vmax) vmax = d; o.tyaw = Math.atan2(dx, dz); if (o.first) { o.yaw = o.tyaw; o.first = false; } } if (o.dead) { o.dead = 0; } }
      o.k = a[1]; o.tier = a[2]; o.gen = g; o.at = this.now;
    }
    if (vmax) { const v = vmax / this.dt; this.beltSpeed += (v - this.beltSpeed) * 0.08; }
    for (let i = 0; i < this.list.length; i++) { const o = this.list[i]; if (o.gen !== g && !o.dead) { o.dead = this.now + 0.12; o.vx = (o.tx - o.fx) / this.dt; o.vz = (o.tz - o.fz) / this.dt; } }
  }
  update(dt, t) {
    this.now = t; for (const s of this.sets.values()) { s.many = s.fs > (s.many ? 30 : 45); s.fs = 0; s.k = 0; }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i]; let sc = Math.min(1, 0.3 + (t - o.born) * 7);
      if (o.dead) { sc = Math.min(sc, (o.dead - t) / 0.12); if (sc <= 0) { this.map.delete(o.id); this.free.push(o); this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; } const l = Math.hypot(o.vx, o.vz), q = l > 3 ? 3 / l : 1; o.x += o.vx * q * dt; o.z += o.vz * q * dt; }
      else { const k = Math.min(1.15, (t - o.at) / this.dt); o.x = o.fx + (o.tx - o.fx) * k; o.z = o.fz + (o.tz - o.fz) * k; }
      o.yaw = lerpAngle(o.yaw, o.tyaw, Math.min(1, dt * 12));
      if (!this.visible(Math.floor(o.x), Math.floor(o.z), o)) continue;
      const c = this.cam.position, s = (o.x - c.x) ** 2 + (o.z - c.z) ** 2 > 260 && (o.tier || o.k === 0) && this.set(o.k, o.tier).fs++ >= 0 && this.set(o.k, o.tier).many ? this.far(o.k, o.tier) : this.set(o.k, o.tier); s.need(s.k + 1); V.set(o.x, BELT_Y + 0.005, o.z); Q.setFromAxisAngle(UP, o.yaw + (o.tier === 2 || o.k === 5 ? Math.PI / 2 : 0)); SC.setScalar(sc); M.compose(V, Q, SC); s.set(s.k++, M);
    }
    for (const s of this.sets.values()) { s.setCount(s.k); if (s.k) s.flush(); }
  }
  dispose() { for (const s of this.sets.values()) { this.parent.remove(s.mesh); s.mesh.dispose(); } }
}

export class Pickups {
  constructor(parent, cam) {
    this.cam = cam;
    this.parent = parent; this.map = new Map(); this.list = []; this.gen = 0; this.hi = null; this.t = 0; this.sets = new Map();
    // Leuchtring unter jeder Dose, damit man sie auf Deck und im Wasser findet
    const rg = new Geo(); rg.tor(0.2, 0.012, 0, 0, 0, C.amber, { glow: 0.8, segT: 4, seg: 20 }); this.ring = new Inst(parent, rg.build({ ao: 0 }), solidMat(), { cap: 32, cast: false, recv: false });
  }
  set(k, tier) { const id = k + tier; let s = this.sets.get(id); if (!s) { s = new Inst(this.parent, sharedItemGeo(ITEM_KINDS.includes(k) ? k : 'cold', tier), solidMat(), { cap: 32 }); s.k = 0; this.sets.set(id, s); } return s; }
  sync(list, wave, t) {
    const g = ++this.gen; this.wave = wave; if (t != null) this.t = t; const map = this.map;
    this._add ||= (p) => { let o = this.map.get(p.id); if (!o) { o = { id: p.id, born: this.t, seed: (p.id * 2.399) % 6.28 || Math.random() * 6, m: new THREE.Matrix4() }; this.map.set(p.id, o); this.list.push(o); } o.p = p; o.gen = this.gen; };
    each(list, this._add);
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].gen !== g) { if (this.onGone) this.onGone(this.list[i]); map.delete(this.list[i].id); this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
  }
  update(dt, t) {
    this.t = t; for (const s of this.sets.values()) s.k = 0; let r = 0;
    this.ring.need(this.list.length + 1);
    for (const o of this.list) {
      const p = o.p, tier = packOf(p.n || 1), s = this.set(p.k || 'cold', tier), a = Math.min(1, (t - o.born) * 4), hi = this.hi === o.id; s.need(s.k + 1); if (o.sx === undefined) { o.sx = p.x; o.sz = p.z; } const gl = Math.min(1, dt * 7); o.sx += (p.x - o.sx) * gl; o.sz += (p.z - o.sz) * gl;
      let y = p.y; if (p.w) { y = this.wave ? this.wave(o.sx, o.sz, t) : WATER_Y; if (!Number.isFinite(y)) y = WATER_Y; V.set(o.sx, y - 0.07, o.sz); E.set(0.9 + Math.sin(t * 1.7 + o.seed) * 0.25, o.seed + t * 0.15, Math.cos(t * 1.3 + o.seed) * 0.3); }
      else { V.set(o.sx, y + Math.max(0, 1 - (t - o.born) * 3.2) * 1.2 + (hi ? 0.06 + 0.03 * Math.sin(t * 8) : 0), o.sz); E.set(0, o.seed, 0); }
      const k = a * (hi ? 1.22 : 1.05); SC.setScalar(k); Q.setFromEuler(E); if (p.w) { W.set(0, tier ? 0.12 : 0.17, 0).multiplyScalar(k).applyQuaternion(Q); V.sub(W); V.y += tier ? 0.1 : 0.08; } M.compose(V, Q, SC); if (p.w) { V.x = o.sx; V.z = o.sz; } o.m.copy(M); o.y = V.y; s.set(s.k++, M);
      const q = (hi ? 1.45 + 0.12 * Math.sin(t * 8) : 0.8 + 0.08 * Math.sin(t * 2.4 + o.seed)) * (tier ? 1.7 : 1); SC.set(q, hi ? 2 : 1, q); V.y = p.w ? y + 0.03 : y + 0.02; if (hi || !this.cam || (V.x - this.cam.position.x) ** 2 + (V.z - this.cam.position.z) ** 2 < 500) { M.compose(V, Q.identity(), SC); this.ring.set(r++, M); }
    }
    for (const s of this.sets.values()) { s.setCount(s.k); if (s.k) s.flush(); } this.ring.setCount(r); if (r) this.ring.flush();
  }
  dispose() { for (const s of this.sets.values()) { this.parent.remove(s.mesh); s.mesh.dispose(); } this.ring.dispose(); }
}
