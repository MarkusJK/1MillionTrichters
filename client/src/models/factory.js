// Gebäude-Instanzierung: je Teiltyp ein InstancedMesh. Bänder mit Kurven aus Nachbarschaft, Einlässe, Statuslampen, Umriss, Vorschau, Icons.
import * as THREE from 'three';
import { BUILDINGS, DIRS, outCell } from '../../../shared/defs.js';
import { Geo, PAL as C, Inst, solidMat, glassMat, hull, clamp, each } from './kit.js';
import { MODELS, chuteGeo, inletGeo, beltFrame, cornerFrame, beltSurface, splitterParts, tunnelGeo } from './buildings.js';

const key = (x, z) => (x + 512) * 1024 + (z + 512);
const CONV = { belt: 1, splitter: 1, tunnel: 1 };
const B = new THREE.Matrix4(), L = new THREE.Matrix4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), O = new THREE.Object3D();
const PIV = new THREE.Vector3(1, 1, 1);
export const hasChute = (b) => !CONV[b] && !['pfand', 'loo', 'solar', 'dj', 'moonfunnel'].includes(b);
export const chuteX = (b, r) => BUILDINGS[b].size % 2 ? 0 : (r === 1 || r === 2 ? 0.5 : -0.5);

export function beltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#343a43'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#292e36'; for (let i = 0; i < 128; i += 16) g.fillRect(0, i, 128, 3);
  g.strokeStyle = '#f5b700'; g.lineWidth = 11; g.lineJoin = 'miter'; for (const y of [22, 86]) { g.beginPath(); g.moveTo(34, y + 26); g.lineTo(64, y); g.lineTo(94, y + 26); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
let defs = null;
/** Alle Modelldefinitionen mit fertigen Geometrien (einmal je Seite) */
export function modelDefs() {
  if (defs) return defs; defs = {};
  for (const b in MODELS) { const d = MODELS[b](); d.parts = d.parts.map((p, i) => ({ ...p, geo: p.g.build(i && p.anim ? { ao: 0 } : {}), g: null, n: p.n || 1 })); defs[b] = d; }
  const [sa, sb] = splitterParts();
  defs.splitter = { h: 1, light: null, parts: [{ geo: sa.build(), n: 1 }, { geo: sb.build({ ao: 0 }), n: 1, anim: (o, c) => { o.position.y = 0.84; o.rotation.y = Math.sin(c.t * 2.4) * 0.35; } }] };
  defs.tunnel = { h: 0.8, variants: [tunnelGeo(false).build(), tunnelGeo(true).build()] };
  defs.belt = { h: 0.36, frames: [beltFrame().build(), cornerFrame(1).build(), cornerFrame(-1).build()], surf: [beltSurface(THREE, 0), beltSurface(THREE, 1), beltSurface(THREE, -1)] };
  defs.chute = chuteGeo().build(); defs.inlet = inletGeo().build();
  return defs;
}
const ctx = () => ({ t: 0, p: 0, run: 0, ph: 0, buf: 0, fill: 0, st: 1, seed: 0 });
function local(part, c, i) { O.position.set(0, 0, 0); O.rotation.order = 'XYZ'; O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); if (part.anim) part.anim(O, c, i); O.updateMatrix(); return O.matrix; }

export class Factory {
  constructor(parent, fx) {
    this.parent = parent; this.fx = fx; this.recs = new Map(); this.grid = new Map(); this.types = {}; this.first = true; this.gen = 0; this.t = 0; this.capFill = 40; this.tunnels = 0; this.dirty = false; this.belts = []; this.tuns = []; this.splits = []; this.lamps = []; this.chs = []; this.ins = [];
    this.tex = beltTexture(); this.beltMat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.8 });
    const lg = new THREE.IcosahedronGeometry(0.075, 1); this.lamp = new Inst(parent, lg, new THREE.MeshBasicMaterial({ toneMapped: false }), { cap: 64, color: true, cast: false, recv: false });
    const mg = new Geo(); mg.cyl(0.03, 0.04, 0.12, 0, -0.17, 0, C.dark, { seg: 6 }); mg.cyl(0.1, 0.1, 0.05, 0, -0.09, 0, C.dark, { seg: 10 }); this.mast = new Inst(parent, mg.build({ ao: 0 }), solidMat(), { cap: 64, cast: false });
    const D = modelDefs(); this.chutes = new Inst(parent, D.chute, solidMat(), { cap: 64 }); this.inlets = new Inst(parent, D.inlet, solidMat(), { cap: 64 });
    this.bf = D.belt.frames.map((g) => new Inst(parent, g, solidMat(), { cap: 128 })); this.bs = D.belt.surf.map((g) => new Inst(parent, g, this.beltMat, { cap: 128, cast: false })); this.tn = D.tunnel.variants.map((g) => new Inst(parent, g, solidMat(), { cap: 16 }));
  }
  type(b) { let y = this.types[b]; if (!y) { const d = modelDefs()[b]; y = this.types[b] = { b, d, recs: [], dirty: true, meshes: d.parts.map((p) => new Inst(this.parent, p.geo, p.glass ? glassMat() : solidMat(), { cap: 8 * p.n, cast: p.cast !== false && !p.glass, recv: !p.glass, order: p.glass ? 3 : 0 })) }; } return y; }
  sync(list, machines) {
    const g = ++this.gen; let changed = false;
    this._f ||= (p) => {
      let r = this.recs.get(p.id);
      if (!r) { const s = BUILDINGS[p.b].size; r = { id: p.id, b: p.b, x: p.x, z: p.z, r: p.r, s, cx: p.x + s / 2, cz: p.z + s / 2, h: modelDefs()[p.b].h, born: this.first ? -9 : this.t, c: ctx(), tp: 0, m: new THREE.Matrix4(), corner: 0, exit: 0, pop: true, next: 0 }; r.c.seed = (p.x * 7.13 + p.z * 3.77) % 6.28; r.c.buf = 0; this.recs.set(p.id, r); this._ch = true; if (!this.first) this.fx && this.fx('dust', { x: r.cx, y: 0, z: r.cz, s }); }
      else if (r.r !== p.r || r.x !== p.x || r.z !== p.z) { r.r = p.r; r.x = p.x; r.z = p.z; r.cx = p.x + r.s / 2; r.cz = p.z + r.s / 2; r.born = this.t - 0.15; r.pop = true; this._ch = true; }
      r.gen = this.gen;
    };
    this._ch = false; each(list, this._f); changed = this._ch;
    if (this.recs.size) for (const r of this.recs.values()) if (r.gen !== g) { this.recs.delete(r.id); changed = true; this.fx && this.fx('dust', { x: r.cx, y: 0, z: r.cz, s: r.s }); }
    if (changed) this.rebuild();
    this.first = false; this.machines(machines);
  }
  machines(m) {
    if (!m) return; const ap = (id, a) => { const r = this.recs.get(id); if (!r || !a) return; if (Array.isArray(a)) { const o = a.length > 3 ? 1 : 0; r.tp = a[o]; r.c.st = a[o + 1]; r.c.buf = a[o + 2] || 0; } else { r.tp = a.progress ?? a.p ?? 0; r.c.st = a.state ?? a.st ?? a.s ?? 0; r.c.buf = a.buf ?? a.count ?? a.n ?? 0; } r.known = true; };
    if (m instanceof Map) m.forEach((v, k) => ap(k, v)); else if (Array.isArray(m)) for (const v of m) ap(Array.isArray(v) ? v[0] : v.id, v); else for (const k in m) ap(this.recs.has(k) ? k : +k, m[k]);
  }
  rebuild() {
    this.grid.clear(); this.tunnels = 0; for (const k in this.types) { this.types[k].recs.length = 0; this.types[k].dirty = true; }
    this.belts = []; this.tuns = []; this.splits = []; this.lamps = []; this.chs = []; this.ins = [];
    for (const r of this.recs.values()) {
      for (let i = 0; i < r.s; i++) for (let j = 0; j < r.s; j++) this.grid.set(key(r.x + i, r.z + j), r);
      if (r.b === 'belt') this.belts.push(r); else if (r.b === 'tunnel') this.tuns.push(r); else { this.type(r.b).recs.push(r); if (r.b === 'splitter') this.splits.push(r); else { this.lamps.push(r); if (hasChute(r.b)) this.chs.push(r); } }
    }
    this.tunnels = this.tuns.length;
    const at = (x, z) => this.grid.get(key(x, z));
    const feeds = (n, x, z) => { if (!n) return false; if (n.b === 'splitter') { for (const d of [0, 1, 3]) { const q = DIRS[(n.r + d) % 4]; if (n.x + q[0] === x && n.z + q[1] === z) return true; } return false; } if (!CONV[n.b] && !hasChute(n.b)) return false; if (n.b === 'tunnel' && !n.exit) return false; const o = outCell(n.b, n.x, n.z, n.r); return o[0] === x && o[1] === z; };
    // Tunnel paaren: entlang der Richtung sortiert, jeder freie wird Eingang, der nächste (<=5) Ausgang
    for (const r of this.tuns) { r.exit = 0; r.paired = false; r.mate = null; } const proj = (r) => r.x * DIRS[r.r][0] + r.z * DIRS[r.r][1]; this.tuns.sort((a, b) => proj(a) - proj(b));
    for (const r of this.tuns) if (!r.paired) for (let k = 1; k <= 6; k++) { const n = at(r.x + DIRS[r.r][0] * k, r.z + DIRS[r.r][1] * k); if (n && n.b === 'tunnel' && n.r === r.r && !n.paired) { r.paired = n.paired = true; n.exit = 1; r.mate = n; break; } }
    for (const r of this.belts) { const [dx, dz] = DIRS[r.r], [lx, lz] = DIRS[(r.r + 3) % 4], back = feeds(at(r.x - dx, r.z - dz), r.x, r.z), l = feeds(at(r.x + lx, r.z + lz), r.x, r.z), q = feeds(at(r.x - lx, r.z - lz), r.x, r.z); r.corner = back || l === q ? 0 : l ? 1 : 2; }
    // Einlässe: jede Zuführung in eine Maschine
    const inlet = (x, z, d) => { const n = at(x, z); if (n && !CONV[n.b] && !['malt', 'hops', 'loo', 'solar', 'dj'].includes(n.b)) this.ins.push({ x: x + 0.5 - d[0] * 0.5, z: z + 0.5 - d[1] * 0.5, r: Math.atan2(-d[0], -d[1]), rec: n }); };
    for (const r of this.recs.values()) { if (r.b === 'splitter') for (const d of [0, 1, 3]) { const q = DIRS[(r.r + d) % 4]; inlet(r.x + q[0], r.z + q[1], q); } else if (CONV[r.b] ? r.b !== 'tunnel' || r.exit : hasChute(r.b)) { const o = outCell(r.b, r.x, r.z, r.r); inlet(o[0], o[1], DIRS[r.r]); } }
    this.dirty = true;
  }
  /** Zelle zeigt Items? (unter Deck nicht) */
  shows(x, z, o) { if (!this.tunnels) { o.tun = null; return true; } const g = this.grid.get(key(x, z)); if (o.tun && this.recs.get(o.tun.id) !== o.tun) o.tun = null; if (g && g.mate) { o.tun = g; return true; } if (o.tun) { if (g !== o.tun.mate) return false; o.tun = null; } return !!g; }
  base(r, t) { const a = t - r.born; let sx = 1, sy = 1; if (a < 0.6) { const e = Math.exp(-a * 7); sy = 1 - e * Math.cos(a * 22) * 0.95; sx = 1 + e * Math.cos(a * 22) * 0.28; if (sy < 0.05) sy = 0.05; } else r.pop = false; V.set(r.cx, 0, r.cz); Q.setFromAxisAngle(UP, r.r * Math.PI / 2); SC.set(sx, sy, sx); r.m.compose(V, Q, SC); }
  update(dt, t, beltSpeed) {
    this.t = t; this.tex.offset.y = (this.tex.offset.y - dt * beltSpeed * 0.999) % 1; let pop = this.dirty; for (const r of this.recs.values()) if (r.pop) { this.base(r, t); pop = true; }
    if (pop) { // statische Dinge nur bei Änderung
      const n = [0, 0, 0]; for (let k = 0; k < 3; k++) { this.bf[k].need(this.belts.length); this.bs[k].need(this.belts.length); } for (const r of this.belts) { this.bf[r.corner].set(n[r.corner], r.m); this.bs[r.corner].set(n[r.corner]++, r.m); } for (let k = 0; k < 3; k++) { this.bf[k].setCount(n[k]); this.bs[k].setCount(n[k]); this.bf[k].flush(); this.bs[k].flush(); }
      let e = 0, x = 0; for (const s of this.tn) s.need(this.tuns.length); for (const r of this.tuns) r.exit ? this.tn[1].set(x++, r.m) : this.tn[0].set(e++, r.m); this.tn[0].setCount(e); this.tn[1].setCount(x); this.tn[0].flush(); this.tn[1].flush();
      this.chutes.setCount(this.chs.length); for (let i = 0; i < this.chs.length; i++) { const r = this.chs[i]; L.makeTranslation(chuteX(r.b, r.r), 0, r.s / 2); this.chutes.set(i, M.multiplyMatrices(r.m, L)); } this.chutes.flush();
      this.inlets.setCount(this.ins.length); for (let i = 0; i < this.ins.length; i++) { const r = this.ins[i]; V.set(r.x, 0, r.z); Q.setFromAxisAngle(UP, r.r); this.inlets.set(i, M.compose(V, Q, PIV)); } this.inlets.flush();
      this.mast.setCount(this.lamps.length); for (let i = 0; i < this.lamps.length; i++) { const r = this.lamps[i], l = modelDefs()[r.b].light; L.makeTranslation(l[0], l[1], l[2]); this.mast.set(i, M.multiplyMatrices(r.m, L)); } this.mast.flush();
    }
    for (const r of this.recs.values()) { if (CONV[r.b]) { r.c.t = t; continue; } const c = r.c; c.t = t; const passive = r.b === 'loo' || r.b === 'solar' || r.b === 'dj', on = passive ? 1 : r.known && c.st === 0 ? 1 : 0; c.run += (on - c.run) * Math.min(1, dt * 6); if (c.run < 0.01) c.run = on ? 0.01 : 0; c.ph += dt * c.run; let d = (r.tp - c.p) % 1; if (d < -0.5) d += 1; if (d > 0) c.p = (c.p + d * Math.min(1, dt * 14)) % 1; else if (d < -0.02) c.p = Math.max(0, c.p + d * Math.min(1, dt * 4)); c.fill += (clamp(c.buf / this.capFill) - c.fill) * Math.min(1, dt * 5);
      const D = modelDefs()[r.b]; if (this.fx && t > r.next) this.emit(r, D, t); }
    for (const k in this.types) { const y = this.types[k], P = y.d.parts; for (let j = 0; j < P.length; j++) { const p = P[j], s = y.meshes[j]; if (!p.anim && !pop) continue; s.setCount(y.recs.length * p.n); let q = 0; for (let i = 0; i < y.recs.length; i++) { const r = y.recs[i]; for (let a = 0; a < p.n; a++) s.set(q++, p.anim ? M.multiplyMatrices(r.m, local(p, r.c, a)) : r.m); } if (q) s.flush(); } }
    const s = this.lamp; s.setCount(this.lamps.length); for (let i = 0; i < this.lamps.length; i++) { const r = this.lamps[i], l = modelDefs()[r.b].light, st = r.known ? r.c.st : r.b === 'loo' || r.b === 'solar' || r.b === 'dj' ? 0 : 1, bl = st >= 2 ? 0.55 + 0.45 * Math.sign(Math.sin(t * 9)) : 1; SC.setScalar(st >= 2 ? 1.25 + 0.15 * bl : 1); V.set(l[0], l[1], l[2]); L.compose(V, Q.identity(), SC); s.set(i, M.multiplyMatrices(r.m, L)); st === 0 ? s.rgb(i, 0.1, 0.95, 0.25) : st === 1 ? s.rgb(i, 1, 0.68, 0.02) : s.rgb(i, 0.12 + 0.88 * bl, 0.03, 0.02); } if (this.lamps.length) s.flush();
    this.dirty = false;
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
  dispose() { for (const k in this.types) for (const m of this.types[k].meshes) { this.parent.remove(m.mesh); m.mesh.dispose(); } for (const m of [this.lamp, this.mast, this.chutes, this.inlets, ...this.bf, ...this.bs, ...this.tn]) { this.parent.remove(m.mesh); m.mesh.dispose(); } this.tex.dispose(); this.beltMat.dispose(); }
}

/** Statisches Gesamtmodell in Ruhepose (Vorschau, Icons) */
export function posed(b, r = 0, mat = null) {
  const D = modelDefs(), d = D[b], g = new THREE.Group(), c = ctx(); c.run = 0.9; c.p = 0.35; c.ph = 0.4; c.fill = 0.8; c.st = 0; c.t = 0.6;
  const put = (geo, m, mt) => { const x = new THREE.Mesh(geo, mat || mt || solidMat()); x.matrixAutoUpdate = false; if (m) x.matrix.copy(m); g.add(x); return x; };
  if (b === 'belt') { put(d.frames[0]); g.userData.surf = put(d.surf[0]); } else if (b === 'tunnel') put(d.variants[0]); else for (const p of d.parts) for (let i = 0; i < p.n; i++) put(p.geo, local(p, c, i), p.glass ? glassMat() : null);
  if (hasChute(b)) put(D.chute, L.makeTranslation(chuteX(b, r), 0, BUILDINGS[b].size / 2)); return g;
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
  building(r) { this.w.value = 0.035; const k = r.b + (r.b === 'belt' ? r.corner : r.b === 'tunnel' ? r.exit : chuteX(r.b, r.r)); this.show(k, () => { const D = modelDefs(), d = D[r.b]; if (r.b === 'belt') return [[d.frames[r.corner]]]; if (r.b === 'tunnel') return [[d.variants[r.exit]]]; const o = d.parts.filter((p) => p.n === 1 && !p.glass && p.cast !== false).map((p) => [p.geo, local(p, r.c, 0).clone()]); if (hasChute(r.b)) o.push([D.chute, new THREE.Matrix4().makeTranslation(chuteX(r.b, r.r), 0, r.s / 2)]); return o; }, r.m); }
  hide() { this.g.visible = false; }
  dispose() { for (const g of this.cache.values()) g.children.forEach((m) => m.geometry.dispose()); this.mat.dispose(); }
}

const icons = {};
/** Kleine transparente Vorschaubilder, alle auf einmal gerendert und gecacht */
export function icon(b) {
  if (icons[b]) return icons[b]; if (!BUILDINGS[b]) return '';
  try {
    const cv = document.createElement('canvas'), R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(160, 160, false); R.setClearColor(0, 0); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
    const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60), sun = new THREE.DirectionalLight('#fff0d8', 3.4); sun.position.set(-3, 6, 5); S.add(sun, new THREE.HemisphereLight('#e6f2ff', '#b08a60', 2.4)); const tex = beltTexture(), bm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }), box = new THREE.Box3(), v = new THREE.Vector3(), z = new THREE.Vector3();
    for (const k in BUILDINGS) { const g = posed(k); if (g.userData.surf) g.userData.surf.material = bm; S.add(g); g.updateMatrixWorld(true); box.setFromObject(g); box.getCenter(v); box.getSize(z); const d = Math.max(z.y * 1.05, Math.hypot(z.x, z.z) * 0.92) / (2 * Math.tan(12 * Math.PI / 180)) * 1.17 + 0.5; cam.position.set(v.x + d * 0.52, v.y + d * 0.42, v.z + d * 0.74); cam.lookAt(v); R.render(S, cam); icons[k] = cv.toDataURL('image/png'); S.remove(g); }
    tex.dispose(); bm.dispose(); R.dispose(); R.forceContextLoss();
  } catch (e) { console.warn('icon', e); icons[b] = ''; }
  return icons[b];
}
