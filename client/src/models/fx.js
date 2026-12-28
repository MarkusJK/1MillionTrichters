// Effekte, alles gepoolt. Partikel: 4 InstancedMeshes (Kugel, Plättchen, Münze, Dose) + Ziffern-Billboards (1 Draw Call) + Wespen + Ringe.
import * as THREE from 'three';
import { CREW, WATER_Y } from '../../../shared/defs.js';
import { Geo, PAL as C, Inst, solidMat, clamp } from './kit.js';
import { sharedItemGeo } from './items.js';

const PI = Math.PI, R = Math.random, rr = (a, b) => a + R() * (b - a), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3(), COL = new THREE.Color();
class Pool {
  constructor(parent, geo, mat, cap) { this.i = new Inst(parent, geo, mat, { cap, color: true, cast: false, recv: false }); this.cap = cap; this.n = 0; const f = () => new Float32Array(cap); Object.assign(this, { x: f(), y: f(), z: f(), vx: f(), vy: f(), vz: f(), a: f(), l: f(), s: f(), g: f(), dr: f(), sp: f(), gr: f(), r: f(), gg: f(), b: f(), fl: f(), rx: f() }); this.cur = 0; }
  /** g Schwerkraft, dr Luftwiderstand, sp Drehung, gr Wachstum, fl Boden (y) */
  add(x, y, z, vx, vy, vz, life, size, col, { g = 0, dr = 0.5, sp = 4, gr = 0, fl = -99, delay = 0 } = {}) { let k; if (this.n < this.cap) k = this.n++; else { k = this.cur; this.cur = (this.cur + 1) % this.cap; } this.x[k] = x; this.y[k] = y; this.z[k] = z; this.vx[k] = vx; this.vy[k] = vy; this.vz[k] = vz; this.a[k] = -delay; this.l[k] = life; this.s[k] = size; this.g[k] = g; this.dr[k] = dr; this.sp[k] = sp; this.gr[k] = gr; this.fl[k] = fl; this.rx[k] = R() * 6; COL.set(col); this.r[k] = COL.r; this.gg[k] = COL.g; this.b[k] = COL.b; }
  mv(a, b) { for (const k of KEYS) this[k][a] = this[k][b]; }
  update(dt) {
    for (let k = this.n - 1; k >= 0; k--) { this.a[k] += dt; if (this.a[k] > this.l[k]) { this.n--; if (k !== this.n) this.mv(k, this.n); } }
    const I = this.i; I.setCount(this.n); if (!this.n) return;
    for (let k = 0; k < this.n; k++) { const a = this.a[k]; if (a >= 0) { this.vy[k] -= this.g[k] * dt; const d = Math.exp(-this.dr[k] * dt); this.vx[k] *= d; this.vy[k] *= d; this.vz[k] *= d; this.x[k] += this.vx[k] * dt; this.y[k] += this.vy[k] * dt; this.z[k] += this.vz[k] * dt; if (this.y[k] < this.fl[k]) { this.y[k] = this.fl[k]; this.vy[k] *= -0.35; this.vx[k] *= 0.6; this.vz[k] *= 0.6; } }
      const q = clamp(a / this.l[k]), s = a < 0 ? 0.0001 : this.s[k] * (1 + this.gr[k] * q) * Math.min(1, a * 14 + 0.2) * (q > 0.6 ? Math.max(0.001, 1 - (q - 0.6) / 0.4) : 1), w = this.rx[k] + a * this.sp[k]; V.set(this.x[k], this.y[k], this.z[k]); E.set(w, w * 0.7 + this.rx[k], w * 0.4); SC.setScalar(s); M.compose(V, Q.setFromEuler(E), SC); I.set(k, M); I.rgb(k, this.r[k], this.gg[k], this.b[k]); }
    I.flush();
  }
}
const KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'a', 'l', 's', 'g', 'dr', 'sp', 'gr', 'fl', 'rx', 'r', 'gg', 'b'];

/* ---------- Text in der Welt: ein instanziertes Glyphen-Mesh ---------- */
const CH = ' 0123456789+-.,€×!?%/:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÄÖÜäöüß♥★♪', CELL = 64, COLS = 12, MAXG = 640;
class Texts {
  constructor(parent) {
    const rows = Math.ceil(CH.length / COLS), cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = rows * CELL; const c = cv.getContext('2d'); c.font = '900 46px "Arial Black","DejaVu Sans",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; this.w = {}; this.ix = {};
    [...CH].forEach((s, i) => { const x = (i % COLS + 0.5) * CELL, y = ((i / COLS | 0) + 0.5) * CELL + 2; this.ix[s] = i; this.w[s] = Math.min(1, (c.measureText(s).width + 3) / CELL); c.lineWidth = 9; c.strokeStyle = '#000'; c.strokeText(s, x, y, CELL - 10); c.fillStyle = '#fff'; c.fillText(s, x, y, CELL - 10); });
    const t = new THREE.CanvasTexture(cv), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXG * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.p = at('aP', 3); this.o = at('aO', 4); this.c = at('aC', 4); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: true, toneMapped: false, uniforms: { map: { value: t }, g: { value: new THREE.Vector2(COLS, rows) } }, vertexShader: 'attribute vec3 aP; attribute vec4 aO, aC; uniform vec2 g; varying vec2 u; varying vec4 vc; void main(){ float col=mod(aO.z,g.x), row=floor(aO.z/g.x+.001); u=vec2((col+position.x+.5)/g.x, 1.-(row+.5-position.y)/g.y); vc=aC; vec4 m=viewMatrix*vec4(aP,1.); float d=max(1.,-m.z/9.); m.xy+=(aO.xy+position.xy)*aO.w*d; m.z+=.25; gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform sampler2D map; varying vec2 u; varying vec4 vc; void main(){ vec4 t=texture2D(map,u); if(t.a<.05) discard; gl_FragColor=vec4(mix(vec3(.05,.07,.14),vc.rgb,t.r),t.a*vc.a); #include <colorspace_fragment>\n }'.replace(' #include', '\n#include') });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 15; this.m.visible = false; this.m.raycast = () => {}; parent.add(this.m); this.L = Array.from({ length: 64 }, () => ({ on: false, s: '', x: 0, y: 0, z: 0, a: 0, l: 1, r: 1, g: 1, b: 1, k: 1, vy: 1 })); this.cur = 0; this.par = parent;
  }
  add(s, x, y, z, col = C.amber, size = 0.34, life = 1.3, vy = 1.1) { const e = this.L[this.cur]; this.cur = (this.cur + 1) % this.L.length; COL.set(col); Object.assign(e, { on: true, s: String(s), x, y, z, a: 0, l: life, r: COL.r, g: COL.g, b: COL.b, k: size, vy }); }
  update(dt) {
    let n = 0; for (const e of this.L) { if (!e.on) continue; e.a += dt; if (e.a > e.l) { e.on = false; continue; } const q = e.a / e.l, y = e.y + e.vy * (1 - (1 - q) * (1 - q)) * e.l * 0.6, pop = q < 0.12 ? 0.4 + q / 0.12 * 0.8 : q < 0.2 ? 1.2 - (q - 0.12) / 0.08 * 0.2 : 1, al = q > 0.7 ? 1 - (q - 0.7) / 0.3 : 1; let w = 0; for (const ch of e.s) w += (this.w[ch] ?? 0.5) * 0.82; let x = -w / 2; for (const ch of e.s) { const g = this.w[ch] ?? 0.5, i = this.ix[ch] ?? 0; if (n < MAXG && ch !== ' ') { this.p.setXYZ(n, e.x, y, e.z); this.o.setXYZW(n, x + g * 0.41, 0, i, e.k * pop); this.c.setXYZW(n, e.r, e.g, e.b, al); n++; } x += g * 0.82; } }
    this.m.geometry.instanceCount = n; this.m.visible = n > 0; if (n) this.p.needsUpdate = this.o.needsUpdate = this.c.needsUpdate = true;
  }
  dispose() { this.par.remove(this.m); this.m.geometry.dispose(); this.mat.uniforms.map.value.dispose(); this.mat.dispose(); }
}
const FEST = ['#e4572e', '#f5b700', '#2e86ab', '#ff8fab', '#35d06a', '#fff6dc'];
export class Fx {
  constructor(parent, find) {
    this.parent = parent; this.find = find; const mt = this.mat = new THREE.MeshStandardMaterial({ roughness: 0.75, emissive: '#ffffff', emissiveIntensity: 0.0 }), bm = this.bm = new THREE.MeshBasicMaterial({}), glow = this.gm = new THREE.MeshBasicMaterial({ toneMapped: false }), flat = this.fm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 });
    this.puff = new Pool(parent, new THREE.IcosahedronGeometry(1, 1), mt, 700); this.spark = new Pool(parent, new THREE.IcosahedronGeometry(1, 0), glow, 700); this.conf = new Pool(parent, new THREE.PlaneGeometry(1, 0.6), flat, 600); const cg = new THREE.CylinderGeometry(1, 1, 0.22, 12); this.coin = new Pool(parent, cg, new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.3, emissive: '#a06a00', emissiveIntensity: 0.35 }), 120); this.pools = [this.puff, this.spark, this.conf, this.coin];
    this.text = new Texts(parent); this.t = 0;
    // Wespen
    const w = new Geo(); w.ball(0.05, 0, 0, 0, '#ffc21a', { s: [0.8, 0.8, 1.25], seg: 8, segV: 6 }); for (const z of [-0.025, 0.012]) w.tor(0.037, 0.012, 0, 0, z, C.dark, { r: [0, 0, 0], seg: 10, segT: 4 }); w.ball(0.032, 0, 0, 0.066, C.dark, { seg: 7, segV: 5 }); w.cyl(0, 0.014, 0.05, 0, -0.025, -0.08, C.dark, { r: [-PI / 2, 0, 0], seg: 5 }); for (const x of [-1, 1]) w.ball(0.05, x * 0.05, 0.05, -0.005, '#e8f7ff', { s: [0.9, 0.12, 0.5], r: [0, x * -0.4, x * 0.5], seg: 7, segV: 4, glow: 0.4 }); this.wasp = new Inst(parent, w.build({ ao: 0 }), solidMat(), { cap: 128, cast: false }); this.sw = new Map(); this.waspFree = [];
    // Pingmarken und Ringe
    const pg = new Geo(); pg.cyl(0.2, 0, 0.42, 0, 0, 0, '#fff', { seg: 4, glow: 0.5 }); pg.ball(0.13, 0, 0.62, 0, '#fff', { glow: 0.5 }); this.pin = new Inst(parent, pg.build({ ao: 0 }), solidMat(), { cap: 8, color: true, cast: false, recv: false }); this.pings = Array.from({ length: 8 }, () => ({ on: false, x: 0, y: 0, z: 0, a: 0, c: new THREE.Color() })); this.pc = 0; this.ring = new Inst(parent, new THREE.RingGeometry(0.82, 1, 32).rotateX(-PI / 2), this.rm = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), { cap: 32, color: true, cast: false, recv: false }); this.rings = Array.from({ length: 24 }, () => ({ on: false, x: 0, y: 0, z: 0, a: 0, l: 1, s: 1, c: new THREE.Color() })); this.rc = 0;
    // Saugstrom: fliegende Dosen
    this.fly = new Inst(parent, sharedItemGeo('cold', 0), solidMat(), { cap: 24, cast: false }); this.flies = Array.from({ length: 24 }, () => ({ on: false, a: 0, l: 0.35, x: 0, y: 0, z: 0, to: new THREE.Vector3(), s: 0 })); this.fc = 0; this.rock = [];
  }
  addRing(x, y, z, s, l, col) { const r = this.rings[this.rc]; this.rc = (this.rc + 1) % this.rings.length; r.on = true; r.x = x; r.y = y; r.z = z; r.a = 0; r.s = s; r.l = l; r.c.set(col); }
  play(name, d = {}) {
    const x = d.x || 0, y = d.y ?? 1, z = d.z || 0, n = d.count || 0; const P = this.puff, K = this.spark, F = this.conf;
    switch (name) {
      case 'steam': P.add(d.x + rr(-0.05, 0.05), d.y, d.z + rr(-0.05, 0.05), rr(-0.05, 0.4), rr(0.35, 0.9), rr(-0.2, 0.2), rr(0.9, 1.9), rr(0.045, 0.11), '#ffffff', { dr: 0.4, gr: 1.8, sp: 1 }); break;
      case 'frost': P.add(d.x + rr(-0.4, 0.4), d.y, d.z + rr(-0.1, 0.1), rr(-0.15, 0.15), -0.25, rr(-0.1, 0.3), 1.2, rr(0.05, 0.08), '#dff6ff', { gr: 1, sp: 1, fl: 0.05 }); break;
      case 'stink': P.add(d.x, d.y, d.z, rr(-0.1, 0.1), 0.45, rr(-0.1, 0.1), 1.6, 0.07, '#a8c65a', { gr: 1.2, sp: 1 }); break;
      case 'note': this.text.add('♪', d.x + rr(-0.8, 0.8), d.y, d.z, FEST[R() * 5 | 0], 0.4, 1.5, 1.3); break;
      case 'funnel': case 'foam': { const c = n || (d.big ? 26 : 12); for (let i = 0; i < c; i++) { const a = R() * 6.28, v = rr(0.4, 1.8); P.add(x, y, z, Math.cos(a) * v, rr(0.8, 2.6), Math.sin(a) * v, rr(0.5, 1), rr(0.04, 0.1), i % 4 ? C.foam : '#ffd35a', { g: 5, dr: 1, gr: 0.4, fl: 0.04 }); } if (name === 'funnel' && d.text) this.text.add(d.text, x, y + 0.5, z, d.color || C.amber, d.size || 0.34); break; }
      case 'points': case 'popup': case 'text': this.text.add(d.text ?? '+' + (d.n || 1), x, y, z, d.color || C.amber, d.size || 0.34, d.life || 1.3); break;
      case 'coins': case 'coin': case 'pfand': { const c = n || 10; for (let i = 0; i < c; i++) { const a = R() * 6.28, v = rr(0.4, 1.3); this.coin.add(x, y, z, Math.cos(a) * v, rr(2.2, 4), Math.sin(a) * v, rr(0.8, 1.3), rr(0.06, 0.09), i % 3 ? '#ffd23a' : '#ffe9a0', { g: 9, sp: 14, dr: 0.2, fl: 0.05 }); } if (d.text) this.text.add(d.text, x, y + 0.6, z, '#ffd75a'); break; }
      case 'dust': case 'build': { const s = d.s || 1, c = 6 + s * 5; for (let i = 0; i < c; i++) { const a = i / c * 6.28 + R() * 0.3, q = s * 0.5; P.add(x + Math.cos(a) * q, (d.y || 0) + 0.08, z + Math.sin(a) * q, Math.cos(a) * 1.5, rr(0.2, 0.8), Math.sin(a) * 1.5, rr(0.35, 0.65), rr(0.08, 0.14), i % 2 ? '#e8d3ac' : '#d6b98a', { dr: 4, gr: 0.6, sp: 2 }); } break; }
      case 'confetti': case 'record': case 'act': case 'win': { const c = n || (name === 'confetti' ? 60 : name === 'record' ? 110 : 260), w = name === 'act' || name === 'win' ? 7 : 0.5; for (let i = 0; i < c; i++) { const a = R() * 6.28, v = rr(0.5, 3); F.add(x + rr(-w, w), y + (w > 1 ? rr(0, 3) : 0), z + rr(-w, w), Math.cos(a) * v, rr(3, 7.5), Math.sin(a) * v, rr(2, 3.6), rr(0.07, 0.13), FEST[i % 6], { g: 4.2, dr: 1.3, sp: 9, fl: 0.03 }); } if (name === 'act' || name === 'win') for (let i = 0; i < (name === 'win' ? 9 : 4); i++) this.rocket(x + rr(-9, 9), y, z + rr(-4, 9), i * 0.45); if (name === 'record') this.text.add(d.text || 'BESTZEIT!', x, y + 0.9, z, C.amber, 0.5, 2.4); break; }
      case 'firework': this.rocket(x, y, z, 0, d.color); break;
      case 'splash': { const c = n || 22, wy = d.y ?? WATER_Y; for (let i = 0; i < c; i++) { const a = R() * 6.28, v = rr(0.5, 1.9); P.add(x, wy, z, Math.cos(a) * v, rr(1.6, 4), Math.sin(a) * v, rr(0.5, 0.9), rr(0.04, 0.1), i % 3 ? '#d9f3fb' : '#8fd0e6', { g: 9, dr: 0.3 }); } this.addRing(x, wy + 0.04, z, 1.6, 0.9, '#e8f9ff'); this.addRing(x, wy + 0.05, z, 0.9, 0.7, '#ffffff'); break; }
      case 'suck': { // {x,y,z} Dose → {tx,ty,tz} Düse
        const f = this.flies[this.fc]; this.fc = (this.fc + 1) % 24; const T = d.to || d; f.on = true; f.a = 0; f.x = x; f.y = y; f.z = z; f.to.set(d.tx ?? T.x, d.ty ?? T.y, d.tz ?? T.z); f.l = 0.18 + V.set(x, y, z).distanceTo(f.to) * 0.05; for (let i = 0; i < 5; i++) { const q = i / 5; K.add(x + (f.to.x - x) * q + rr(-0.15, 0.15), y + (f.to.y - y) * q + rr(-0.15, 0.15), z + (f.to.z - z) * q + rr(-0.15, 0.15), (f.to.x - x) * 2, (f.to.y - y) * 2, (f.to.z - z) * 2, 0.3, 0.025, '#d9f3fb', { dr: 0 }); } break; }
      case 'ping': { const p = this.pings[this.pc]; this.pc = (this.pc + 1) % 8; const c = d.color || (CREW.find((k) => k.id === d.crew) || {}).color || C.amber; p.on = true; p.x = x; p.y = d.y ?? 0; p.z = z; p.a = 0; p.c.set(c); for (let i = 0; i < 3; i++) this.addRing(x, p.y + 0.05, z, 1.2, 0.8 + i * 0.45, c); break; }
      case 'swarm': { let s = this.sw.get(d.id); if (!s) { s = this.waspFree.pop() || {}; this.sw.set(d.id, s); } s.x = d.cx; s.z = d.cz; s.s = d.s; s.h = d.h; s.end = this.t + 0.7; break; }
      case 'wasps': { const s = this.waspFree.pop() || {}; this.sw.set('w' + x + z, s); s.x = x; s.z = z; s.s = d.s || 2; s.h = (d.h || 2); s.end = this.t + (d.dur || 4); break; }
      case 'buy': { for (let i = 0; i < 18; i++) K.add(x, y, z, rr(-2, 2), rr(1, 4), rr(-2, 2), rr(0.4, 0.9), rr(0.03, 0.06), i % 2 ? C.amber : C.foam, { g: 5 }); break; }
    }
  }
  rocket(x, y, z, delay, col) { this.rock.push({ x, y, z, d: delay, a: 0, c: col || FEST[R() * 4 | 0], h: rr(9, 14) }); }
  burst(x, y, z, col) { for (let i = 0; i < 80; i++) { const u = rr(-1, 1), a = R() * 6.28, q = Math.sqrt(1 - u * u), v = rr(6, 7.4); this.spark.add(x, y, z, Math.cos(a) * q * v, u * v, Math.sin(a) * q * v, rr(0.9, 1.6), rr(0.07, 0.13), i % 5 ? col : '#fff6dc', { g: 2.4, dr: 1.7 }); } }
  update(dt, t) {
    this.t = t; for (let i = this.rock.length - 1; i >= 0; i--) { const r = this.rock[i]; if ((r.d -= dt) > 0) continue; r.a += dt; const q = r.a / 0.85, yy = r.y + r.h * (1 - (1 - q) * (1 - q)); this.spark.add(r.x, yy, r.z, rr(-0.3, 0.3), -1, rr(-0.3, 0.3), 0.45, 0.07, '#ffdf9a', { g: 1 }); if (q >= 1) { this.burst(r.x, yy, r.z, r.c); this.rock.splice(i, 1); } }
    for (const p of this.pools) p.update(dt); this.text.update(dt); let k = 0;
    if (this.sw.size) { this.wasp.need(this.sw.size * 7); for (const [id, s] of this.sw) { if (t > s.end) { this.sw.delete(id); this.waspFree.push(s); continue; } for (let i = 0; i < 7; i++) { const w = 2.6 + i * 0.37, a = t * w + i * 2.1, r = s.s * 0.5 + 0.12 + 0.2 * Math.sin(t * 3.1 + i * 4), yy = s.h * (0.45 + 0.09 * i) + 0.18 * Math.sin(t * 5.3 + i * 1.7); V.set(s.x + Math.cos(a) * r, yy, s.z + Math.sin(a) * r); E.set(0.25 * Math.sin(t * 9 + i), -a, 0.2 * Math.sin(t * 37 + i)); SC.setScalar(1.7); M.compose(V, Q.setFromEuler(E), SC); this.wasp.set(k++, M); } } } this.wasp.setCount(k); if (k) this.wasp.flush();
    k = 0; for (const p of this.pings) { if (!p.on) continue; p.a += dt; if (p.a > 5) { p.on = false; continue; } SC.setScalar(Math.min(1, p.a * 5) * Math.min(1, (5 - p.a) * 3)); V.set(p.x, p.y + 0.25 + Math.abs(Math.sin(p.a * 3.4)) * 0.35, p.z); Q.setFromAxisAngle(SCY, t * 2); M.compose(V, Q, SC); this.pin.set(k, M); this.pin.rgb(k++, p.c.r, p.c.g, p.c.b); } this.pin.setCount(k); if (k) this.pin.flush();
    k = 0; for (const r of this.rings) { if (!r.on) continue; r.a += dt; if (r.a > r.l) { r.on = false; continue; } const q = r.a / r.l, s = r.s * (0.15 + 0.85 * (1 - (1 - q) ** 2)); V.set(r.x, r.y, r.z); SC.set(s, 1, s); M.compose(V, Q.identity(), SC); this.ring.set(k, M); const b = 1 - q * 0.7; this.ring.rgb(k++, r.c.r * b, r.c.g * b, r.c.b * b); } this.ring.setCount(k); if (k) this.ring.flush();
    k = 0; for (const f of this.flies) { if (!f.on) continue; f.a += dt; const q = f.a / f.l; if (q >= 1) { f.on = false; continue; } const e = q * q; V.set(f.x + (f.to.x - f.x) * e, f.y + (f.to.y - f.y) * e + Math.sin(q * PI) * 0.15, f.z + (f.to.z - f.z) * e); E.set(q * 9, q * 12, 0); SC.setScalar(1 - 0.75 * e); M.compose(V, Q.setFromEuler(E), SC); this.fly.set(k++, M); } this.fly.setCount(k); if (k) this.fly.flush();
  }
  dispose() { for (const p of this.pools) p.i.dispose(); this.coin.i.mat.dispose(); for (const m of [this.mat, this.bm, this.gm, this.fm, this.rm]) m.dispose(); this.text.dispose(); this.wasp.dispose(); this.pin.dispose(); this.ring.dispose(); this.parent.remove(this.fly.mesh); this.fly.mesh.dispose(); }
}
const SCY = new THREE.Vector3(0, 1, 0);
