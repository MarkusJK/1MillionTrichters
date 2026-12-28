// Gebäude-Instanzierung: je Teiltyp ein InstancedMesh. Bänder mit Kurven aus Nachbarschaft, Einlässe, Statuslampen, Umriss, Vorschau, Icons.
import * as THREE from 'three';
import { BUILDINGS, DIRS, outCell, fmt, WURST, ITEM_KINDS } from '../../../shared/defs.js';
import { NEU, chute2Geo, filterParts } from './neu.js';
import { sharedItemGeo } from './items.js';
import { TOOLDEF, GEAR, droneGeo, DRONE_ROTORS } from './props.js';
import { loadGeo } from './guns.js';
import { hand } from './hands.js';
import { Geo, PAL as C, Inst, solidMat, glassMat, hull, lodGeo, atlas, iconUV, ICON_CELL, clamp, each } from './kit.js';
import { MKDEF, mkGeo, turboGeo } from './mk.js';
import { MODELS, chuteGeo, inletGeo, beltFrame, cornerFrame, beltSurface, splitterParts, tunnelGeo } from './buildings.js';

const key = (x, z) => (x + 512) * 1024 + (z + 512);
const CONV = { belt: 1, splitter: 1, tunnel: 1, filter: 1 }, SPLIT = { splitter: 1, filter: 1 }, SRC = { malt: 1, hops: 1, limo: 1, loo: 1, solar: 1, dj: 1 };
const B = new THREE.Matrix4(), L = new THREE.Matrix4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), O = new THREE.Object3D();
const PIV = new THREE.Vector3(1, 1, 1), QB = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1);
export const hasChute = (b) => !CONV[b] && (!!BUILDINGS[b].out || b === 'storage');
/** Zelle hinter dem Nebenausgang (Spiegel von outCell) */
const outBack = (b, x, z, r) => { const s = BUILDINGS[b].size, m = Math.floor((s - 1) / 2); return [[x + m, z - 1], [x - 1, z + m], [x + m, z + s], [x + s, z + m]][r]; };
export const chuteX = (b, r) => BUILDINGS[b].size % 2 ? 0 : (r === 1 || r === 2 ? 0.5 : -0.5);

export function beltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#343a43'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#292e36'; for (let i = 0; i < 128; i += 16) g.fillRect(0, i, 128, 3);
  g.strokeStyle = '#f5b700'; g.lineWidth = 11; g.lineJoin = 'miter'; for (const y of [22, 86]) { g.beginPath(); g.moveTo(34, y + 26); g.lineTo(64, y); g.lineTo(94, y + 26); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
let defs = null;
/** Alle Modelldefinitionen mit fertigen Geometrien (einmal je Seite) */
export function modelDefs() {
  if (defs) return defs; defs = {}; Object.assign(MODELS, NEU);
  for (const b in MODELS) { const d = MODELS[b](); d.parts = d.parts.map((p, i) => ({ ...p, geo: p.g.build(i && p.anim ? { ao: 0 } : {}), g: null, n: p.n || 1 })); defs[b] = d; }
  const [sa, sb] = splitterParts();
  defs.splitter = { h: 1, light: null, parts: [{ geo: sa.build(), n: 1 }, { geo: sb.build({ ao: 0 }), n: 1, anim: (o, c) => { o.position.y = 0.84; o.rotation.y = Math.sin(c.t * 2.4) * 0.35; } }] };
  { const [fa, fb] = filterParts(); defs.filter = { h: 1.4, light: null, icons: [[0, 1.08, 0.156, 0, 0.52], [0, 1.08, -0.156, Math.PI, 0.52]], parts: [{ geo: fa.build(), n: 1 }, { geo: fb.build({ ao: 0 }), n: 3, cast: false, anim: (o, c, i) => { const q = (i - 1) * Math.PI / 2, k = i === 1 ? 1.35 : 0.8, d = i === 1 ? 0.3 + 0.03 * Math.sin(c.t * 5) : 0.33; o.position.set(Math.sin(q) * d, 0.8, Math.cos(q) * d); o.rotation.y = q; o.scale.setScalar(k); } }] }; }
  defs.chute2 = chute2Geo().build(); defs.storage.icons = [defs.storage.icon];
  defs.tunnel = { h: 0.8, variants: [tunnelGeo(false).build(), tunnelGeo(true).build()] };
  defs.belt = { h: 0.36, frames: [beltFrame().build(), cornerFrame(1).build(), cornerFrame(-1).build()], surf: [beltSurface(THREE, 0), beltSurface(THREE, 1), beltSurface(THREE, -1)] };
  defs.chute = chuteGeo().build(); defs.inlet = inletGeo().build(); defs.turbo = turboGeo();
  return defs;
}
const ctx = () => ({ t: 0, p: 0, run: 0, ph: 0, boost: 0, buf: 0, fill: 0, st: 1, seed: 0, ord: 0 });
function local(part, c, i) { O.position.set(0, 0, 0); O.rotation.order = 'XYZ'; O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); if (part.anim) part.anim(O, c, i); O.updateMatrix(); return O.matrix; }

const FR = new THREE.Frustum(), SP = new THREE.Sphere(), PM = new THREE.Matrix4(), FAR = 36 * 36, LOD = 23 * 23, NEAR = 15 * 15, MKSPEED = [1, 1.7, 2.7];
export class Factory {
  constructor(parent, fx, cam) {
    this.cam = cam; this.mk = {}; this.order = null; this.orderOn = 0; this.loc = null; this.turbos = [];
    this.parent = parent; this.fx = fx; this.recs = new Map(); this.grid = new Map(); this.types = {}; this.first = true; this.gen = 0; this.t = 0; this.capFill = 40; this.tunnels = 0; this.dirty = false; this.belts = []; this.tuns = []; this.splits = []; this.lamps = []; this.chs = []; this.ins = [];
    this.tex = beltTexture(); this.beltMat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.8 });
    const lg = new THREE.IcosahedronGeometry(0.075, 1); this.lamp = new Inst(parent, lg, new THREE.MeshBasicMaterial({ toneMapped: false }), { cap: 64, color: true, cast: false, recv: false });
    const mg = new Geo(); mg.cyl(0.03, 0.04, 0.12, 0, -0.17, 0, C.dark, { seg: 6 }); mg.cyl(0.1, 0.1, 0.05, 0, -0.09, 0, C.dark, { seg: 10 }); this.mast = new Inst(parent, mg.build({ ao: 0 }), solidMat(), { cap: 64, cast: false });
    const D = modelDefs(); this.chutes = new Inst(parent, D.chute, solidMat(), { cap: 64 }); this.inlets = new Inst(parent, D.inlet, solidMat(), { cap: 64 });
    this.bf = D.belt.frames.map((g) => new Inst(parent, g, solidMat(), { cap: 128 })); this.bfl = D.belt.frames.map((g) => new Inst(parent, lodGeo(g, 0.12), solidMat(), { cap: 128, cast: false })); this.bs = D.belt.surf.map((g) => new Inst(parent, g, this.beltMat, { cap: 128, cast: false })); this.chutes2 = new Inst(parent, D.chute2, solidMat(), { cap: 32 }); this.stores = []; this.content = new Map(); this.signs = []; this.acts = 9; { const g = new THREE.PlaneGeometry(1, 1), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * ICON_CELL[0], u.getY(i) * ICON_CELL[1]); const m = new THREE.MeshBasicMaterial({ map: atlas() }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOff;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv += aOff;'); }; m.customProgramCacheKey = () => 'icon'; this.iconI = new Inst(parent, g, m, { cap: 256, cast: false, recv: false }); g.setAttribute('aOff', this.off = new THREE.InstancedBufferAttribute(new Float32Array(512), 2)); this.off.setUsage(THREE.DynamicDrawUsage); }
    this.turbo = new Inst(parent, D.turbo, solidMat(), { cap: 32, cast: false }); this.tn = D.tunnel.variants.map((g) => new Inst(parent, g, solidMat(), { cap: 16 }));
  }
  type(b) { let y = this.types[b]; if (!y) { const d = modelDefs()[b]; y = this.types[b] = { b, d, recs: [], dirty: true, meshes: d.parts.map((p) => new Inst(this.parent, p.geo, p.glass ? glassMat() : solidMat(), { cap: 8 * p.n, cast: p.cast !== false && !p.glass, recv: !p.glass, order: p.glass ? 3 : 0 })) }; y.low = d.parts.map((p) => p.glass || p.geo.index.count < 2100 ? null : new Inst(this.parent, lodGeo(p.geo, 0.12), solidMat(), { cap: 8 * p.n, cast: !p.anim })); } return y; }
  sync(list, machines) {
    const g = ++this.gen; let changed = false;
    this._f ||= (p) => {
      let r = this.recs.get(p.id);
      if (!r) { const s = BUILDINGS[p.b].size; r = { id: p.id, b: p.b, x: p.x, z: p.z, r: p.r, lv: p.lv || 1, vis: true, far: false, lod: false, s, cx: p.x + s / 2, cz: p.z + s / 2, h: modelDefs()[p.b].h, born: this.first ? -9 : this.t, c: ctx(), tp: 0, m: new THREE.Matrix4(), corner: 0, exit: 0, pop: true, next: 0 }; r.c.seed = (p.x * 7.13 + p.z * 3.77) % 6.28; r.c.buf = 0; this.recs.set(p.id, r); this._ch = true; if (!this.first) this.fx && this.fx('dust', { x: r.cx, y: 0, z: r.cz, s }); }
      else if (r.lv !== (p.lv || 1)) { const up = (p.lv || 1) > r.lv; r.lv = p.lv || 1; r.born = this.t - 0.1; r.pop = true; this._ch = true; if (up && this.fx) this.fx('upgrade', { x: r.cx, y: r.h * 0.75, z: r.cz, s: r.s, lv: r.lv }); }
      if (r.gen && (r.r !== p.r || r.x !== p.x || r.z !== p.z)) { r.r = p.r; r.x = p.x; r.z = p.z; r.cx = p.x + r.s / 2; r.cz = p.z + r.s / 2; r.born = this.t - 0.15; r.pop = true; this._ch = true; }
      if (p.k !== undefined) r.k = p.k; r.gen = this.gen;
    };
    this._ch = false; each(list, this._f); changed = this._ch;
    if (this.recs.size) for (const r of this.recs.values()) if (r.gen !== g) { this.recs.delete(r.id); changed = true; this.fx && this.fx('dust', { x: r.cx, y: 0, z: r.cz, s: r.s }); }
    if (changed) this.rebuild();
    this.first = false; this.machines(machines);
  }
  machines(m) {
    if (!m) return; const ap = (id, a) => { const r = this.recs.get(id); if (!r || !a) return; if (Array.isArray(a)) { const o = a.length > 3 ? 1 : 0; r.tp = a[o]; r.c.st = a[o + 1]; r.c.buf = a[o + 2] || 0; r.c.boost = a[o + 3] || 0; } else { r.tp = a.progress ?? a.p ?? 0; r.c.st = a.state ?? a.st ?? a.s ?? 0; r.c.buf = a.buf ?? a.count ?? a.n ?? 0; r.c.boost = a.boost || 0; if (a.k) r.k = a.k; } r.known = true; };
    if (m instanceof Map) m.forEach((v, k) => ap(k, v)); else if (Array.isArray(m)) for (const v of m) ap(Array.isArray(v) ? v[0] : v.id, v); else for (const k in m) ap(this.recs.has(k) ? k : +k, m[k]);
  }
  rebuild() {
    this.grid.clear(); this.tunnels = 0; for (const k in this.types) { this.types[k].recs.length = 0; this.types[k].dirty = true; }
    this.belts = []; this.tuns = []; this.splits = []; this.lamps = []; this.chs = []; this.ins = []; for (const k in this.mk) this.mk[k].recs.length = 0; this.turbos = []; this.chs2 = []; this.stores = []; this.signs = [];
    for (const r of this.recs.values()) {
      for (let i = 0; i < r.s; i++) for (let j = 0; j < r.s; j++) this.grid.set(key(r.x + i, r.z + j), r);
      if (r.b === 'belt') this.belts.push(r); else if (r.b === 'tunnel') this.tuns.push(r); else { this.type(r.b).recs.push(r); if (r.b === 'filter' || r.b === 'storage') this.signs.push(r); if (r.b === 'storage') this.stores.push(r); if (SPLIT[r.b]) this.splits.push(r); else { this.lamps.push(r); if (r.lv > 1 && MKDEF[r.b]) { const k = r.b + r.lv; (this.mk[k] ||= { recs: [], inst: new Inst(this.parent, mkGeo(r.b, r.lv), solidMat(), { cap: 8, cast: false }), low: new Inst(this.parent, lodGeo(mkGeo(r.b, r.lv), 0.13), solidMat(), { cap: 8, cast: false }) }).recs.push(r); this.turbos.push(r); } if (hasChute(r.b)) this.chs.push(r); if (BUILDINGS[r.b].out2 && this.acts >= WURST.act) this.chs2.push(r); } }
    }
    this.tunnels = this.tuns.length;
    const at = (x, z) => this.grid.get(key(x, z));
    const feeds = (n, x, z) => { if (!n) return false; if (SPLIT[n.b]) { for (const d of [0, 1, 3]) { const q = DIRS[(n.r + d) % 4]; if (n.x + q[0] === x && n.z + q[1] === z) return true; } return false; } if (!CONV[n.b] && !hasChute(n.b)) return false; if (n.b === 'tunnel' && !n.exit) return false; if (BUILDINGS[n.b].out2) { const q = outBack(n.b, n.x, n.z, n.r); if (q[0] === x && q[1] === z) return true; } const o = outCell(n.b, n.x, n.z, n.r); return o[0] === x && o[1] === z; };
    // Tunnel paaren: entlang der Richtung sortiert, jeder freie wird Eingang, der nächste (<=5) Ausgang
    for (const r of this.tuns) { r.exit = 0; r.paired = false; r.mate = null; } const proj = (r) => r.x * DIRS[r.r][0] + r.z * DIRS[r.r][1]; this.tuns.sort((a, b) => proj(a) - proj(b));
    for (const r of this.tuns) if (!r.paired) for (let k = 1; k <= 6; k++) { const n = at(r.x + DIRS[r.r][0] * k, r.z + DIRS[r.r][1] * k); if (n && n.b === 'tunnel' && n.r === r.r && !n.paired) { r.paired = n.paired = true; n.exit = 1; r.mate = n; break; } }
    for (const r of this.belts) { const [dx, dz] = DIRS[r.r], [lx, lz] = DIRS[(r.r + 3) % 4], back = feeds(at(r.x - dx, r.z - dz), r.x, r.z), l = feeds(at(r.x + lx, r.z + lz), r.x, r.z), q = feeds(at(r.x - lx, r.z - lz), r.x, r.z); r.corner = back || l === q ? 0 : l ? 1 : 2; }
    // Einlässe: jede Zuführung in eine Maschine
    const inlet = (x, z, d) => { const n = at(x, z); if (n && !CONV[n.b] && !SRC[n.b]) this.ins.push({ x: x + 0.5 - d[0] * 0.5, z: z + 0.5 - d[1] * 0.5, r: Math.atan2(-d[0], -d[1]), rec: n }); };
    for (const r of this.recs.values()) { if (BUILDINGS[r.b].out2 && this.acts >= WURST.act) { const o = outBack(r.b, r.x, r.z, r.r); inlet(o[0], o[1], DIRS[(r.r + 2) % 4]); } if (SPLIT[r.b]) for (const d of [0, 1, 3]) { const q = DIRS[(r.r + d) % 4]; inlet(r.x + q[0], r.z + q[1], q); } else if (CONV[r.b] ? r.b !== 'tunnel' || r.exit : hasChute(r.b)) { const o = outCell(r.b, r.x, r.z, r.r); inlet(o[0], o[1], DIRS[r.r]); } }
    this.dirty = true;
  }
  /** Zelle zeigt Items? (unter Deck nicht) */
  shows(x, z, o) { const g = this.grid.get(key(x, z)); if (!this.tunnels) { o.tun = null; return !g || g.vis; } if (o.tun && this.recs.get(o.tun.id) !== o.tun) o.tun = null; if (g && g.mate) { o.tun = g; return g.vis; } if (o.tun) { if (g !== o.tun.mate) return false; o.tun = null; } return !!g && g.vis; }
  base(r, t) { const a = t - r.born; let sx = 1, sy = 1; if (a < 0.6) { const e = Math.exp(-a * 7); sy = 1 - e * Math.cos(a * 22) * 0.95; sx = 1 + e * Math.cos(a * 22) * 0.28; if (sy < 0.05) sy = 0.05; } else r.pop = false; V.set(r.cx, 0, r.cz); Q.setFromAxisAngle(UP, r.r * Math.PI / 2); if (r.c.boost > 0) { r.pop = r.shook = true; const k = 0.012 * Math.min(1, r.c.boost); V.x += Math.sin(t * 61 + r.c.seed) * k; V.z += Math.cos(t * 53 + r.c.seed) * k; sy *= 1 + 0.018 * Math.sin(t * 31); QB.setFromAxisAngle(ZA, Math.sin(t * 47) * 0.012 / r.s * 2); Q.multiply(QB); } else r.shook = false; SC.set(sx, sy, sx); r.m.compose(V, Q, SC); }
  update(dt, t, beltSpeed) {
    this.t = t; this.tex.offset.y = (this.tex.offset.y - dt * beltSpeed * 0.999) % 1; let pop = this.dirty; const cp = this.cam.position; this.cam.updateMatrixWorld(); FR.setFromProjectionMatrix(PM.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
    for (const r of this.recs.values()) { if (r.pop || r.c.boost > 0 || r.shook) { this.base(r, t); pop = true; } const dx = r.cx - cp.x, dz = r.cz - cp.z, d = dx * dx + dz * dz, far = d > FAR && r.s < 3, lod = d > LOD * (r.s > 2 ? 1.7 : 1); let v = d < NEAR; if (!v) { SP.center.set(r.cx, r.h * 0.5, r.cz); SP.radius = r.s * 0.75 + r.h * 0.6 + 1; v = FR.intersectsSphere(SP); } if (v !== r.vis || far !== r.far || lod !== r.lod) { r.vis = v; r.far = far; r.lod = lod; pop = true; } }
    if (pop) { // statische Dinge nur bei Änderung
      const n = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0]; for (let k = 0; k < 3; k++) { this.bf[k].need(this.belts.length); this.bfl[k].need(this.belts.length); this.bs[k].need(this.belts.length); } for (const r of this.belts) { if (!r.vis) continue; r.lod ? this.bfl[r.corner].set(b[r.corner]++, r.m) : this.bf[r.corner].set(a[r.corner]++, r.m); this.bs[r.corner].set(n[r.corner]++, r.m); } for (let k = 0; k < 3; k++) { this.bf[k].setCount(a[k]); this.bfl[k].setCount(b[k]); this.bfl[k].flush(); this.bs[k].setCount(n[k]); this.bf[k].flush(); this.bs[k].flush(); }
      let e = 0, x = 0; for (const s of this.tn) s.need(this.tuns.length); for (const r of this.tuns) if (r.vis) r.exit ? this.tn[1].set(x++, r.m) : this.tn[0].set(e++, r.m); this.tn[0].setCount(e); this.tn[1].setCount(x); this.tn[0].flush(); this.tn[1].flush();
      let q = 0; this.chutes.need(this.chs.length); for (const r of this.chs) { if (!r.vis) continue; L.makeTranslation(chuteX(r.b, r.r), 0, r.s / 2); this.chutes.set(q++, M.multiplyMatrices(r.m, L)); } this.chutes.setCount(q); this.chutes.flush(); q = 0; this.chutes2.need(this.chs2.length); for (const r of this.chs2) { if (!r.vis) continue; L.makeRotationY(Math.PI).setPosition(chuteX(r.b, r.r), 0, -r.s / 2); this.chutes2.set(q++, M.multiplyMatrices(r.m, L)); } this.chutes2.setCount(q); this.chutes2.flush();
      q = 0; this.inlets.need(this.ins.length); for (const r of this.ins) { if (!r.rec.vis || r.rec.far) continue; V.set(r.x, 0, r.z); Q.setFromAxisAngle(UP, r.r); this.inlets.set(q++, M.compose(V, Q, PIV)); } this.inlets.setCount(q); this.inlets.flush();
      q = 0; this.mast.need(this.lamps.length); for (const r of this.lamps) { if (!r.vis) continue; const l = modelDefs()[r.b].light; L.makeTranslation(l[0], l[1], l[2]); this.mast.set(q++, M.multiplyMatrices(r.m, L)); } this.mast.setCount(q); this.mast.flush();
      for (const k in this.mk) { const e = this.mk[k]; q = 0; let w = 0; e.inst.need(e.recs.length); e.low.need(e.recs.length); for (const r of e.recs) if (r.vis) r.lod ? e.low.set(w++, r.m) : e.inst.set(q++, r.m); e.inst.setCount(q); e.inst.flush(); e.low.setCount(w); e.low.flush(); }
    }
    for (const r of this.recs.values()) { if (CONV[r.b]) { r.c.t = t; continue; } const c = r.c; c.t = t; const passive = r.b === 'loo' || r.b === 'solar' || r.b === 'dj', on = passive ? 1 : r.known && c.st === 0 ? 1 : 0; c.run += (on - c.run) * Math.min(1, dt * 6); if (c.run < 0.01) c.run = on ? 0.01 : 0; c.ph += dt * c.run * MKSPEED[r.lv - 1] * (c.boost > 0 ? 1.7 : 1); if (c.boost > 0) c.boost = Math.max(0, c.boost - dt); if (r.b === 'versand') c.ord += (this.orderOn - c.ord) * Math.min(1, dt * 3); let d = (r.tp - c.p) % 1; if (d < -0.5) d += 1; if (d > 0) c.p = (c.p + d * Math.min(1, dt * 14)) % 1; else if (d < -0.02) c.p = Math.max(0, c.p + d * Math.min(1, dt * 4)); c.fill += (clamp(c.buf / this.capFill) - c.fill) * Math.min(1, dt * 5);
      const D = modelDefs()[r.b]; if (this.fx && t > r.next && r.vis && !r.far) this.emit(r, D, t); }
    for (const k in this.types) { const y = this.types[k], P = y.d.parts; for (let j = 0; j < P.length; j++) { const p = P[j], s = y.meshes[j]; if (!p.anim && !pop) continue; const lo = y.low[j]; s.need(y.recs.length * p.n); if (lo) lo.need(y.recs.length * p.n); let q = 0, w = 0; for (let i = 0; i < y.recs.length; i++) { const r = y.recs[i]; if (!r.vis || (r.far && p.anim && p.cast === false)) continue; for (let a = 0; a < p.n; a++) { const m = p.anim ? M.multiplyMatrices(r.m, local(p, r.c, a)) : r.m; if (lo && r.lod) lo.set(w++, m); else s.set(q++, m); } } s.setCount(q); if (q) s.flush(); if (lo) { lo.setCount(w); if (w) lo.flush(); } } }
    { let q = 0; this.turbo.need(this.turbos.length * 2); for (const r of this.turbos) { if (!r.vis || r.far) continue; const T = MKDEF[r.b].turbo; for (let j = 0; j < r.lv - 1; j++) { const [x, yy, z, ry, sc] = T[j]; if (sc < 0.01) continue; O.position.set(x, yy, z); O.rotation.order = 'YXZ'; O.rotation.set(0, ry, -r.c.ph * 6); O.scale.setScalar(sc); O.updateMatrix(); this.turbo.set(q++, M.multiplyMatrices(r.m, O.matrix)); } } this.turbo.setCount(q); if (q) this.turbo.flush(); }
    this.updateSign(); this.updateLocate(t); this.updateIcons();
    const s = this.lamp; let nl = 0; s.need(this.lamps.length); for (const r of this.lamps) { if (!r.vis) continue; const i = nl++, l = modelDefs()[r.b].light, st = r.known ? r.c.st : r.b === 'loo' || r.b === 'solar' || r.b === 'dj' ? 0 : 1, bl = st >= 2 ? 0.55 + 0.45 * Math.sign(Math.sin(t * 9)) : 1; SC.setScalar(st >= 2 ? 1.25 + 0.15 * bl : 1); V.set(l[0], l[1], l[2]); L.compose(V, Q.identity(), SC); s.set(i, M.multiplyMatrices(r.m, L)); st === 0 ? s.rgb(i, 0.1, 0.95, 0.25) : st === 1 ? s.rgb(i, 1, 0.68, 0.02) : s.rgb(i, 0.12 + 0.88 * bl, 0.03, 0.02); } s.setCount(nl); if (nl) s.flush();
    this.dirty = false;
  }
  setAct(a) { if (a === this.acts) return; const was = this.acts >= WURST.act; this.acts = a; if (was !== a >= WURST.act && this.recs.size) this.rebuild(); }
  /** Warensymbole auf Sortierern und Kisten, Kisteninhalt */
  updateIcons() {
    let q = 0; const D = modelDefs(), I = this.iconI; I.need(this.signs.length * 2); if (I.cap * 2 > this.off.array.length) { this.off = new THREE.InstancedBufferAttribute(new Float32Array(I.cap * 2), 2); this.off.setUsage(THREE.DynamicDrawUsage); I.geo.setAttribute('aOff', this.off); }
    for (const r of this.signs) { if (!r.vis || !r.k) continue; const u = iconUV(r.k); for (const [x, y, z, ry, s] of D[r.b].icons) { V.set(x, y, z); Q.setFromAxisAngle(UP, ry); SC.setScalar(s); L.compose(V, Q, SC); I.set(q, M.multiplyMatrices(r.m, L)); this.off.setXY(q++, u[0], u[1]); } } I.setCount(q); if (q) { I.flush(); this.off.needsUpdate = true; }
    if (!this.stores.length && !this.content.size) return; for (const s of this.content.values()) s.k = 0;
    for (const r of this.stores) { if (!r.vis || r.far || !r.k || !ITEM_KINDS.includes(r.k)) continue; let s = this.content.get(r.k); if (!s) { s = new Inst(this.parent, sharedItemGeo(r.k, 0), solidMat(), { cap: 48, cast: false }); s.k = 0; this.content.set(r.k, s); } const n = Math.min(24, Math.ceil(r.c.fill * 24 - 0.02)); s.need(s.k + n); for (let i = 0; i < n; i++) { const j = i % 12; V.set(-0.6 + (j % 4) * 0.4 + ((i * 7) % 5 - 2) * 0.012, 0.17 + (i / 12 | 0) * 0.31, -0.55 + (j / 4 | 0) * 0.45); Q.setFromAxisAngle(UP, i * 1.9 + r.c.seed); SC.setScalar(r.k === 'malt' || r.k === 'treber' ? 1.05 : 1.15); L.compose(V, Q, SC); s.set(s.k++, M.multiplyMatrices(r.m, L)); } }
    for (const s of this.content.values()) { s.setCount(s.k); if (s.k) s.flush(); }
  }
  /** Auftrag für die Versandstege: {kind,n,done} oder null */
  setOrder(o) { this.order = o || null; this.orderOn = o ? 1 : 0; this.signDirty = true; }
  updateSign() {
    const y = this.types.versand; if (!y || !y.recs.length) { if (this.sign) this.sign.setCount(0); return; }
    if (!this.sign) { const cv = this.signCv = document.createElement('canvas'); cv.width = 384; cv.height = 256; const tx = this.signTex = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; this.sign = new Inst(this.parent, new THREE.PlaneGeometry(1.12, 0.75), new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: 0.08, roughness: 0.9 }), { cap: 4, cast: false }); this.signDirty = true; }
    if (this.signDirty) { this.signDirty = false; drawSign(this.signCv, this.order); this.signTex.needsUpdate = true; }
    let q = 0; const p = modelDefs().versand.sign; this.sign.need(y.recs.length); for (const r of y.recs) { if (!r.vis) continue; L.makeTranslation(p[0], p[1], p[2]); this.sign.set(q++, M.multiplyMatrices(r.m, L)); } this.sign.setCount(q); if (q) this.sign.flush();
  }
  /** Alle Gebäude eines Typs dur Sekunden durch alles hindurch zeigen. Liefert deren Anzahl. */
  locate(b, dur = 3) {
    this.unlocate(); const L0 = this.loc = { b, end: this.t + dur, t0: this.t, m: [], recs: [...this.recs.values()].filter((r) => r.b === b) }; if (!L0.recs.length) { this.loc = null; return 0; }
    this.locMat ||= new THREE.MeshBasicMaterial({ color: '#ffc21a', transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, toneMapped: false, fog: false }); this.locArrow ||= (() => { const g = new Geo(); g.cyl(0.42, 0, 0.7, 0, 0, 0, '#fff', { seg: 4 }); g.box(0.26, 0.5, 0.26, 0, 0.66, 0, '#fff'); return g.build({ ao: 0 }); })(); this.arrowMat ||= new THREE.MeshBasicMaterial({ color: '#ffd23a', depthTest: false, transparent: true, toneMapped: false, fog: false });
    const Y = b === 'belt' || b === 'tunnel' ? null : this.type(b); const src = b === 'belt' ? [...this.bf, ...this.bfl] : b === 'tunnel' ? this.tn : [...Y.meshes, ...Y.low].filter((s, i) => { const p = Y.d.parts[i % Y.d.parts.length]; return s && !p.glass && p.n === 1 && p.cast !== false; }); for (const s of src) { const i = new Inst(this.parent, s.geo, this.locMat, { cap: Math.max(1, L0.recs.length), cast: false, recv: false, order: 30 }); i.src = s; L0.m.push(i); } L0.ar = new Inst(this.parent, this.locArrow, this.arrowMat, { cap: L0.recs.length, cast: false, recv: false, order: 31 }); return L0.recs.length;
  }
  unlocate() { if (!this.loc) return; for (const i of [...this.loc.m, this.loc.ar]) { this.parent.remove(i.mesh); i.mesh.dispose(); } this.loc = null; }
  updateLocate(t) {
    const l = this.loc; if (!l) return; if (t > l.end) { this.unlocate(); return; } const k = Math.min(1, (t - l.t0) * 6, (l.end - t) * 3); this.locMat.opacity = k * (0.34 + 0.2 * Math.sin((t - l.t0) * 9)); this.arrowMat.opacity = k;
    for (const i of l.m) { const n = i.src.mesh.count; i.need(n); i.mesh.instanceMatrix.array.set(i.src.mesh.instanceMatrix.array.subarray(0, n * 16)); i.setCount(n); i.flush(); }
    let q = 0; const cp = this.cam.position; for (const r of l.recs) { if (this.recs.get(r.id) !== r) continue; const s = clamp(Math.hypot(r.cx - cp.x, r.cz - cp.z) / 14, 0.55, 2.6); V.set(r.cx, r.h + 0.35 + s * 0.3 * Math.abs(Math.sin(t * 5)), r.cz); Q.setFromAxisAngle(UP, t * 2); SC.setScalar(s); l.ar.set(q++, M.compose(V, Q, SC)); } l.ar.setCount(q); l.ar.flush();
  }
  /** Punkt aus lokalen Modellkoordinaten in Welt */
  world(r, p, out) { return out.set(p[0], p[1], p[2]).applyMatrix4(r.m); }
  emit(r, D, t) {
    const c = r.c, w = this._w ||= new THREE.Vector3(); r.next = t + 0.16 + Math.random() * 0.14;
    if (c.st === 3 && r.known) { r.next = t + 0.4; this.fx('swarm', r); }
    if (c.run < 0.4) return;
    if (D.steam) { this.world(r, D.steam, w); this.fx('steam', w); if (D.steam2 && Math.random() < 0.4) { this.world(r, D.steam2, w); this.fx('steam', w); } }
    else if (D.frost && Math.random() < 0.6) { this.world(r, D.frost, w); this.fx('frost', w); }
    else if (D.stink && Math.random() < 0.12) { this.world(r, D.stink, w); this.fx('stink', w); }
    else if (D.notes && Math.random() < 0.35) { this.world(r, D.notes, w); this.fx('note', w); }
    else r.next = t + 0.5;
  }
  dispose() { this.unlocate(); for (const k in this.mk) { for (const i of [this.mk[k].inst, this.mk[k].low]) { this.parent.remove(i.mesh); i.mesh.dispose(); } } if (this.sign) { this.sign.dispose(); this.sign.mat.dispose(); this.signTex.dispose(); } this.locMat?.dispose(); this.arrowMat?.dispose(); this.locArrow?.dispose(); for (const k in this.types) for (const m of [...this.types[k].meshes, ...this.types[k].low]) { if (!m) continue; this.parent.remove(m.mesh); m.mesh.dispose(); } for (const m of [this.lamp, this.mast, this.chutes, this.chutes2, this.inlets, this.turbo, this.iconI, ...this.content.values(), ...this.bf, ...this.bfl, ...this.bs, ...this.tn]) { this.parent.remove(m.mesh); m.mesh.dispose(); } this.tex.dispose(); this.beltMat.dispose(); }
}

const KIND = { cold: ['#1f7fa6', 'FASSBIER'], warm: ['#c4602a', 'WARMES BIER'], premium: ['#c98a00', 'EDELHELL'], export: ['#2f55b0', 'EXPORT'], radler: ['#a88400', 'RADLER'], bock: ['#5a1f0c', 'SEEBOCK'], kosmos: ['#5a35b8', 'KOSMISCH'], treber: ['#6b4a2c', 'TREBER'], dose: ['#46616e', 'NEUE DOSEN'], limo: ['#5c7a1f', 'LIMO'], hops: ['#3d7a34', 'HOPFEN'], empty: ['#5b6770', 'LEERGUT'], malt: ['#a8703f', 'MALZ'] };
function drawSign(cv, o) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height, f = (s, x, y, px, col, w) => { c.font = `900 ${px}px "Arial Black","DejaVu Sans",sans-serif`; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y, w); };
  if (!o) { c.fillStyle = '#b3301a'; c.fillRect(0, 0, W, H); c.strokeStyle = '#fff6dc'; c.lineWidth = 10; c.strokeRect(12, 12, W - 24, H - 24); f('GESCHLOSSEN', W / 2, 98, 46, '#fff6dc', W - 50); f('Kein Auftrag', W / 2, 168, 34, '#ffd9a0', W - 60); return; }
  const [col, name] = KIND[o.kind] || [C.night, String(o.kind || 'AUFTRAG').toUpperCase()]; c.fillStyle = '#fff6dc'; c.fillRect(0, 0, W, H); c.fillStyle = col; c.fillRect(0, 0, W, 62); f('GESUCHT', W / 2, 33, 40, '#fff', W - 40);
  { const u = iconUV(o.kind), im = atlas().image; c.drawImage(im, Math.round(u[0] * im.width), Math.round((1 - u[1]) * im.height) - 128, 128, 128, 22, 82, 116, 116); }
  const n = o.n || 0, d = Math.min(n, o.done || 0), S = (v) => fmt(v); f(name, 260, 104, 38, col, 232); f(S(d), 260, 148, 40, '#14213d', 220); f('von ' + S(n), 260, 186, 26, '#5b6770', 220);
  c.fillStyle = '#d9cba4'; c.fillRect(20, 214, W - 40, 26); c.fillStyle = '#35a04a'; c.fillRect(20, 214, (W - 40) * (n ? d / n : 0), 26); c.strokeStyle = '#14213d'; c.lineWidth = 4; c.strokeRect(20, 214, W - 40, 26);
}
/** Statisches Gesamtmodell in Ruhepose (Vorschau, Icons) */
export function posed(b, r = 0, mat = null) {
  const D = modelDefs(), d = D[b], g = new THREE.Group(), c = ctx(); c.run = 0.9; c.p = 0.35; c.ph = 0.4; c.fill = 0.8; c.st = 0; c.ord = 0.35; c.t = 0.6;
  const put = (geo, m, mt) => { const x = new THREE.Mesh(geo, mat || mt || solidMat()); x.matrixAutoUpdate = false; if (m) x.matrix.copy(m); g.add(x); return x; };
  if (b === 'belt') { put(d.frames[0]); g.userData.surf = put(d.surf[0]); } else if (b === 'tunnel') put(d.variants[0]); else for (const p of d.parts) for (let i = 0; i < p.n; i++) put(p.geo, local(p, c, i), p.glass ? glassMat() : null);
  if (hasChute(b)) put(D.chute, L.makeTranslation(chuteX(b, r), 0, BUILDINGS[b].size / 2)); if (BUILDINGS[b].out2) put(D.chute2, L.makeRotationY(Math.PI).setPosition(chuteX(b, r), 0, -BUILDINGS[b].size / 2)); if (b === 'storage' && !mat) for (let i = 0; i < 12; i++) { L.makeScale(1.15, 1.15, 1.15).setPosition(-0.6 + (i % 4) * 0.4, 0.4, -0.55 + (i / 4 | 0) * 0.45); put(sharedItemGeo('export', 0), L); } return g;
}
export class Ghost {
  constructor(parent) {
    this.g = new THREE.Group(); parent.add(this.g); this.g.visible = false; this.b = null; this.r = -1; this.valid = null;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: false, transparent: true, opacity: 0.5, roughness: 0.6, emissiveIntensity: 0.45 }); this.flat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }); this.arrowMat = new THREE.MeshBasicMaterial({ color: C.amber, toneMapped: false, transparent: true, opacity: 0.95 });
    const s = new THREE.Shape(); s.moveTo(0, 0.45); s.lineTo(0.36, 0.05); s.lineTo(0.15, 0.05); s.lineTo(0.15, -0.4); s.lineTo(-0.15, -0.4); s.lineTo(-0.15, 0.05); s.lineTo(-0.36, 0.05); const ag = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }); ag.rotateX(Math.PI / 2); this.arrow = new THREE.Mesh(ag, this.arrowMat);
    this.plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.flat); this.ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64).rotateX(-Math.PI / 2), this.flat); this.fill = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.amber, transparent: true, opacity: 0.1, depthWrite: false }));
    this.g.add(this.arrow, this.plate, this.ring, this.fill); this.model = null;
  }
  set(b, x, z, r, valid) {
    if (!b) { this.g.visible = false; this.b = null; return; } const s = BUILDINGS[b].size;
    if (b !== this.b || r !== this.r) { if (this.model) this.g.remove(this.model); this.model = posed(b, r, this.mat); this.model.rotation.y = r * Math.PI / 2; this.g.add(this.model); this.b = b; this.r = r; const o = outCell(b, 0, 0, r); this.ax = o[0] + 0.5 - s / 2; this.az = o[1] + 0.5 - s / 2; this.arrow.rotation.y = r * Math.PI / 2; this.arrow.visible = hasChute(b) || !!CONV[b]; const rad = BUILDINGS[b].radius; this.ring.visible = this.fill.visible = !!rad; if (rad) { this.ring.scale.setScalar(rad); this.fill.scale.setScalar(rad); } }
    if (valid !== this.valid) { this.valid = valid; const c = valid ? '#35d06a' : '#ff3b2a'; this.mat.color.set(c); this.mat.emissive.set(c); this.flat.color.set(c); }
    this.plate.scale.set(s, 1, s); this.plate.position.y = 0.025; this.ring.position.y = this.fill.position.y = 0.03; this.g.position.set(x + s / 2, 0, z + s / 2); this.g.visible = true;
  }
  update(t) { if (!this.g.visible) return; const k = 0.06 * Math.sin(t * 6), d = DIRS[this.r]; this.arrow.position.set(this.ax + d[0] * k, 0.5, this.az + d[1] * k); }
}
export class Highlight {
  constructor(parent) {
    this.mat = new THREE.MeshBasicMaterial({ color: '#fff0a8', side: THREE.BackSide, toneMapped: false }); this.mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uW;').replace('#include <common>', '#include <common>\nuniform float uW;'); s.uniforms.uW = this.w; }; this.w = { value: 0.04 };
    this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.g.visible = false; parent.add(this.g); this.cache = new Map(); this.cur = null;
  }
  get(k, make) { let g = this.cache.get(k); if (!g) { g = new THREE.Group(); for (const [geo, m] of make()) { const x = new THREE.Mesh(hull(geo), this.mat); x.matrixAutoUpdate = false; if (m) x.matrix.copy(m); g.add(x); } this.cache.set(k, g); } return g; }
  show(k, make, m) { if (this.cur !== k) { this.g.clear(); this.g.add(this.get(k, make)); this.cur = k; } this.g.matrix.copy(m); this.g.matrixWorldNeedsUpdate = true; this.g.visible = true; }
  building(r) { this.w.value = 0.035; const k = r.b + 'L' + r.lv + (r.b === 'belt' ? r.corner : r.b === 'tunnel' ? r.exit : chuteX(r.b, r.r)); this.show(k, () => { const D = modelDefs(), d = D[r.b]; if (r.b === 'belt') return [[d.frames[r.corner]]]; if (r.b === 'tunnel') return [[d.variants[r.exit]]]; const o = d.parts.filter((p) => p.n === 1 && !p.glass && p.cast !== false).map((p) => [p.geo, local(p, r.c, 0).clone()]); if (r.lv > 1 && MKDEF[r.b]) o.push([mkGeo(r.b, r.lv)]); if (hasChute(r.b)) o.push([D.chute, new THREE.Matrix4().makeTranslation(chuteX(r.b, r.r), 0, r.s / 2)]); return o; }, r.m); }
  hide() { this.g.visible = false; }
  dispose() { for (const g of this.cache.values()) g.children.forEach((m) => m.geometry.dispose()); this.mat.dispose(); }
}

const icons = {}; let queued = false;
/** Kioskbilder: 'b:<gebäude>' oder nur '<gebäude>', 'tool:<id>', 'gear:<id>', 'item:<ware>'. Alles wird einmal gerendert und gecacht. */
export function icon(id) {
  const key = String(id).replace(/^b:/, ''); if (icons[key] !== undefined) return icons[key];
  if (key.startsWith('item:')) { const u = iconUV(key.slice(5)), im = atlas().image, c = document.createElement('canvas'); c.width = c.height = 96; c.getContext('2d').drawImage(im, Math.round(u[0] * im.width), Math.round((1 - u[1]) * im.height) - 128, 128, 128, 0, 0, 96, 96); return icons[key] = c.toDataURL('image/png'); }
  if (!queued) { queued = true; try { renderIcons(); } catch (e) { console.warn('icon', e); } } return icons[key] ??= '';
}
function renderIcons() {
  const cv = document.createElement('canvas'), R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(160, 160, false); R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.05, 80), sun = new THREE.DirectionalLight('#fff0d8', 3.4); sun.position.set(-3, 6, 5); S.add(sun, new THREE.HemisphereLight('#e6f2ff', '#b08a60', 2.4)); const tex = beltTexture(), bm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), box = new THREE.Box3(), v = new THREE.Vector3(), z = new THREE.Vector3(), tmp = [];
  const shot = (k, g, dir) => { S.add(g); g.updateMatrixWorld(true); box.setFromObject(g, true); box.getCenter(v); box.getSize(z); const d = Math.max(z.y * 1.05, Math.hypot(z.x, z.z) * 0.92) / (2 * Math.tan(12 * Math.PI / 180)) * 1.1 + Math.hypot(z.x, z.z) * 0.35; cam.position.set(v.x + d * dir[0], v.y + d * dir[1], v.z + d * dir[2]); cam.lookAt(v); R.render(S, cam); icons[k] = cv.toDataURL('image/png'); S.remove(g); };
  for (const k in BUILDINGS) { const g = posed(k); if (g.userData.surf) g.userData.surf.material = bm; shot(k, g, [0.52, 0.42, 0.74]); }
  const wrap = (f, rot) => { const k = new Geo(), G = new THREE.Group(); f(k); const geo = k.build({ ao: 0 }); tmp.push(geo); G.add(new THREE.Mesh(geo, solidMat())); G.rotation.set(...rot); return G; };
  const POSE = { kescher: [0, 0, -0.75], zange: [0, 0.9, -0.6], build: [0, 0.9, -0.6], drohne: [0, 0, 0] }; for (const k in TOOLDEF) { const D = TOOLDEF[k]; shot('tool:' + k, wrap((g) => { if (k === 'drohne') { droneGeo(g); for (const p of DRONE_ROTORS) g.box(0.27, 0.01, 0.03, p[0], p[1], p[2], C.dark, { b: 0.003 }); return; } D.build(g); if (D.beer) { g.push(...D.beerAt); D.beer(g); g.pop(); } if (k === 'harpune') loadGeo(g, 0, 0, 0, 1, 1); if (k === 'sauger') for (let i = 0; i < 8; i++) g.cyl(0.02, 0.02, 0.06, Math.cos(i * 2.4) * 0.03, 0.225 + (i / 4 | 0) * 0.06, 0.03 + Math.sin(i * 2.4) * 0.03, i % 2 ? C.see : C.amber, { seg: 8 }); }, POSE[k] || [0, 0, 0]), k === 'drohne' ? [0.45, 0.42, 0.8] : k === 'kescher' || k === 'boje' ? [0.35, 0.3, 0.88] : [-0.86, 0.32, -0.4]); }
  shot('tool:hand', wrap((g) => { hand(g, 'open'); g.cyl(0.044, 0.03, 0.05, 0, -0.02, 0.1, C.red, { r: [PI2, 0, 0], seg: 20, m: 'matte' }); }, [1.15, 0, 0.1]), [0.15, 0.35, 0.92]); for (const k in GEAR) shot('gear:' + k, wrap(GEAR[k], [0, 0, 0]), [0.45, 0.42, 0.78]);
  for (const g of tmp) g.dispose(); tex.dispose(); bm.dispose(); R.dispose(); R.forceContextLoss();
}
const PI2 = Math.PI / 2;
