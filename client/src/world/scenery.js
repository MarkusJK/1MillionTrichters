// Fünf Umgebungen. Jede liefert {group, update(dt,t), dispose()} und setzt Uferdaten in den Uniforms (apply()).
import * as THREE from 'three';
import { WATER_Y } from '../../../shared/defs.js';
import { DISC } from '../gameplay/physics.js';
import { Builder, matte, rng, noise, fbm, lerp, smooth, C, disposeTree, GLSL_SKY } from './common.js';

const DEEP = C('#1d5f6c'), D2R = Math.PI / 180, W = WATER_Y;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), COL = new THREE.Color();
const setM = (m, i, x, y, z, ry = 0, s = 1, sy = s, rx = 0, rz = 0) => m.setMatrixAt(i, M4.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(s, sy, s)));

export function createMaterials(U) {
  return {
    solid: matte(U), ground: matte(U, { rough: 1 }), sway: matte(U, { mode: 'sway', rough: 0.95 }), leaf: matte(U, { mode: 'leaf', side: THREE.DoubleSide, rough: 0.95 }), reed: matte(U, { mode: 'reed', side: THREE.DoubleSide, rough: 1 }), float: matte(U, { mode: 'float', side: THREE.DoubleSide, rough: 0.7 }),
    fabric: matte(U, { side: THREE.DoubleSide, rough: 0.9 }), gloss: matte(U, { mode: 'gloss', rough: 0.08 }),
    beam: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, vertexColors: true }),
  };
}

// ---- Vegetation ----
const bump = (g, k, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i); const f = 1 + (noise(P.x * 2.3 + s, P.y * 2.3 + P.z * 3.1 + s) - 0.5) * k; p.setXYZ(i, P.x * f, P.y * f, P.z * f); } return g; };
const G = new Map(); const geo = (k, f) => { if (!G.has(k)) G.set(k, f()); return G.get(k); };
const blob = (b, r, x, y, z, c, top, o = {}) => b.add(geo('blob' + (o.det ?? 1), () => { const g = bump(new THREE.IcosahedronGeometry(1, o.det ?? 1), 0.35, 3); const p = g.attributes.position, n = g.attributes.normal; g.computeVertexNormals(); for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i).normalize(); S.fromBufferAttribute(n, i); P.multiplyScalar(0.75).add(S.multiplyScalar(0.35)).normalize(); n.setXYZ(i, P.x, P.y, P.z); } return g; }), r, r * (o.sy ?? 0.72), r, x, y, z, c, { top, ry: x * 3 + y });
// Laub aus vielen kleinen Blattrauten um einen dunklen Kern; Normalen folgen der Krone, dadurch weiches Licht statt Klötze
function leaves(b, R, [cx, cy, cz, r, sy = 0.8], n, size, y0, y1, dark, light, o = {}) {
  const c0 = C(dark), c1 = C(light), c = new THREE.Color(), d = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), nn = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const h = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + R() * 0.7, k = Math.sqrt(1 - h * h); d.set(Math.cos(a) * k, h, Math.sin(a) * k); if (h < -0.94) continue;
    const rr = r * (0.8 + R() * 0.3); q.set(cx + d.x * rr, cy + d.y * rr * sy, cz + d.z * rr);
    t.set(R() - 0.5, R() - 0.5 - (o.droop || 0), R() - 0.5).normalize().addScaledVector(d, 0.35).normalize(); u.copy(d).addScaledVector(t, R() * 0.5).cross(t).normalize();
    const L = size * (0.75 + R() * 0.5), w = L * (o.w || 0.42); nn.set(q.x * 0.6, (q.y - (y0 + y1) / 2) * 0.8, q.z * 0.6).normalize().add(d).normalize(); nn.y += 0.55; nn.normalize();
    const g = Math.min(1, Math.max(0, (q.y - y0) / (y1 - y0))) * 0.75 + (d.y * 0.5 + 0.5) * 0.25; c.copy(c0).lerp(c1, g).multiplyScalar(0.86 + R() * 0.28);
    const A = [q.x - t.x * L / 2, q.y - t.y * L / 2, q.z - t.z * L / 2], Z = [q.x + t.x * L / 2, q.y + t.y * L / 2, q.z + t.z * L / 2], B = [q.x + u.x * w, q.y + u.y * w, q.z + u.z * w], D = [q.x - u.x * w, q.y - u.y * w, q.z - u.z * w];
    for (const v of [A, B, Z, A, Z, D]) { b.p.push(...v); b.n.push(nn.x, nn.y, nn.z); const e = v === Z ? 1.1 : v === A ? 0.82 : 1; b.c.push(c.r * e, c.g * e, c.b * e); b.g.push(0); }
  }
}
function crown(b, R, L, far, n, size, dark, light, o = {}) {
  let y0 = 99, y1 = -99; for (const [, y, , r, sy = 0.8] of L) { y0 = Math.min(y0, y - r * sy); y1 = Math.max(y1, y + r * sy); }
  const core = C(dark).lerp(C(light), 0.12), top = C(dark).lerp(C(light), 0.6);
  for (const l of L) { blob(b, l[3] * (far ? 0.92 : 0.78), l[0], l[1], l[2], core, top, { sy: l[4] ?? 0.8, det: far ? 0 : 1 }); leaves(b, R, l, Math.round(n * l[3] * l[3]), size, y0, y1, dark, light, o); }
}
function pineGeo(far) { // Kiefer: hoher rötlicher Stamm, flache Nadelschirme
  const b = new Builder(), R = rng(far ? 3 : 5); b.cyl(0.24, 7.8, 0, 3.9, 0, '#5b3d2c', { top: '#c27a46', seg: far ? 4 : 7, taper: 0.45 });
  const L = far ? [[0.5, 6.7, 0.3, 1.7, 0.5], [-0.4, 8.3, -0.2, 1.6, 0.6]] : [[1.3, 5.9, 0.4, 1.15, 0.45], [-1.2, 6.6, 0.7, 1.25, 0.45], [0.3, 7.1, -1.2, 1.25, 0.48], [0.8, 7.9, 0.7, 1.2, 0.5], [-0.4, 8.7, -0.1, 1.3, 0.55]];
  if (!far) for (const [x, y, z] of L) b.rod([0, y - 1.1, 0], [x * 0.8, y - 0.2, z * 0.8], 0.06, '#a5653c', { seg: 4 });
  crown(b, R, L, far, far ? 18 : 62, far ? 0.95 : 0.62, '#2f6243', '#93b85f', { w: 0.26 }); return b.build();
}
function spruceGeo(far) { // Fichte: hängende Zweigkränze
  const b = new Builder(), R = rng(21), n = far ? 6 : 11, H = 10.6; b.cyl(0.2, 2.4, 0, 1.2, 0, '#5b4030', { seg: far ? 4 : 6, taper: 0.7 }); b.cone(1.25, H - 1.9, 0, 1.5 + (H - 1.9) / 2, 0, '#14352a', { top: '#2f5f40', seg: far ? 5 : 8 });
  const c0 = C('#1a4433'), c1 = C('#6f9c58'), c = new THREE.Color();
  for (let i = 0; i < n; i++) { const k = i / n, r = 2.35 * (1 - k) ** 0.85 + 0.22, y = 1.5 + k * (H - 2.1), m = Math.max(5, Math.round((far ? 8 : 15) * (1 - k * 0.55)));
    for (let j = 0; j < m; j++) { const a = j / m * 6.283 + i * 0.9 + (R() - 0.5) * 0.25, l = r * (0.84 + R() * 0.3), ca = Math.cos(a), sa = Math.sin(a), w = l * (far ? 0.42 : 0.27), dy = l * (0.34 + R() * 0.14), up = (H / n) * 1.25;
      const A = [ca * 0.1, y + up, sa * 0.1], Z = [ca * l, y + up * 0.55 - dy, sa * l], mx = ca * l * 0.6, mz = sa * l * 0.6, my = y + up * 0.62 - dy * 0.4, B = [mx - sa * w, my - 0.12, mz + ca * w], D = [mx + sa * w, my - 0.12, mz - ca * w], N = P.set(ca, 0.75, sa).normalize(), nx = N.x, ny = N.y, nz = N.z; c.copy(c0).lerp(c1, k * 0.6 + R() * 0.25);
      for (const v of [A, B, Z, A, Z, D]) { const e = v === Z ? 1.35 : v === A ? 0.6 : 0.95; b.p.push(...v); b.n.push(nx, ny, nz); b.c.push(c.r * e, c.g * e, c.b * e); b.g.push(0); } } }
  b.cone(0.09, 0.9, 0, H - 0.1, 0, '#5f8f50', { seg: 4 }); return b.build();
}
function leafGeo(far) { // Laubbaum: Astgabel und lockere Wolkenkrone
  const b = new Builder(), R = rng(8); b.cyl(0.27, 3.2, 0, 1.6, 0, '#5d4a39', { top: '#7a644c', seg: far ? 4 : 7, taper: 0.7 });
  const L = far ? [[0.2, 4.6, 0.1, 2.1, 0.82], [-0.3, 6, -0.1, 1.6, 0.85]] : [[1.35, 4.2, 0.4, 1.5], [-1.3, 4.4, 0.8, 1.5], [-0.3, 4.1, -1.4, 1.45], [0.5, 5.4, 0.5, 1.7], [-0.5, 5.9, -0.4, 1.5], [0.2, 6.9, 0.1, 1.1]];
  if (!far) for (const [x, y, z] of L.slice(0, 4)) b.rod([0, 2.6, 0], [x * 0.8, y - 0.3, z * 0.8], 0.09, '#6a5440', { seg: 5 });
  crown(b, R, L, far, far ? 17 : 46, far ? 1.05 : 0.62, '#3c7235', '#b2cd62'); return b.build();
}
function birchGeo(far) { // Birke: heller Stamm, hängendes feines Laub
  const b = new Builder(), R = rng(14); b.cyl(0.15, 7, 0, 3.5, 0, '#e9e4d6', { seg: 6, taper: 0.35 }); for (let i = 0; i < 7; i++) b.box(0.2 - i * 0.008, 0.05 + (i % 3) * 0.03, 0.2 - i * 0.008, (i % 2 - 0.5) * 0.06, 0.5 + i * 0.62, 0.02, '#3a3733', { ry: i * 1.3 });
  const L = [[0.7, 4.3, 0.3, 0.95, 1.25], [-0.65, 4.9, -0.35, 1, 1.2], [0.15, 5.7, 0.55, 1.05, 1.1], [0, 6.9, -0.1, 0.95, 1.2]]; for (const [x, y, z] of L) b.rod([0, y - 0.9, 0], [x * 0.8, y, z * 0.8], 0.035, '#d8d2c2', { seg: 4 });
  crown(b, R, L, far, far ? 24 : 58, far ? 0.7 : 0.42, '#5b8c3a', '#d3e07c', { droop: 0.7, w: 0.36 }); return b.build();
}
function woodLeaf() { const b = new Builder(), R = rng(31), L = [[0, 3.4, 0, 3, 1.05], [0.5, 7, 0.2, 2.3, 0.95]]; b.cyl(0.2, 1.6, 0, 0.4, 0, '#4b3c30', { seg: 3 }); for (const l of L) blob(b, l[3] * 0.95, l[0], l[1], l[2], '#2a5232', '#6f9c4c', { sy: l[4], det: 0 }); for (const l of L) leaves(b, R, l, 20, 1.7, 0, 9.2, '#2d5a34', '#98b957', { w: 0.45 }); return b.build(); }
function woodSpruce() { const b = new Builder(); for (let i = 0; i < 5; i++) { const k = i / 5; b.cone(2.3 * (1 - k * 0.78), 3.6, 0, 2.2 + k * 9.4, 0, '#1c4632', { top: '#5b8b52', seg: 6, ry: i * 0.8, rx: i % 2 ? 0.05 : -0.05 }); } return b.build(); }
function reedGeo() { const b = new Builder(), R = rng(11); for (let i = 0; i < 16; i++) { const x = (R() - 0.5) * 1.8, z = (R() - 0.5) * 1.3, h = 1.5 + R() * 1.1, a = R() * 6.28, w = 0.05 + R() * 0.03, lx = (R() - 0.5) * 0.7, lz = (R() - 0.5) * 0.6; const c = C('#5f7d35').lerp(C('#b3a552'), R() * 0.85); b.tri([x - Math.cos(a) * w, -0.9, z - Math.sin(a) * w], [x + Math.cos(a) * w, -0.9, z + Math.sin(a) * w], [x + lx, h, z + lz], c); if (i % 6 === 0) { b.cyl(0.05, 0.3, x + lx * 0.45, h * 0.85, z + lz * 0.45, '#5a3520', { seg: 3 }); } } return b.build(); }
function lilyGeo() { const b = new Builder(), R = rng(2); for (let i = 0; i < 6; i++) { const a = i * 2.39, r = Math.sqrt(i) * 0.62, s = 0.3 + R() * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r, c = C('#3f7a3a').lerp(C('#86a545'), R()); for (let k = 0; k < 6; k++) { const u = a + 0.3 + k * 0.98, v = u + 0.98; b.tri([x, 0.05, z], [x + Math.cos(v) * s, 0.06, z + Math.sin(v) * s], [x + Math.cos(u) * s, 0.06, z + Math.sin(u) * s], c); } if (i % 3 === 0) for (let k = 0; k < 6; k++) { const u = k * 1.047; b.tri([x, 0.08, z], [x + Math.cos(u) * 0.17, 0.2, z + Math.sin(u) * 0.17], [x + Math.cos(u + 0.9) * 0.13, 0.24, z + Math.sin(u + 0.9) * 0.13], i ? '#fff3ea' : '#ffc4d6'); if (i % 3 === 0) b.ball(0.05, x, 0.14, z, '#f5b700', { det: 0 }); } } return b.build(); }
function bushGeo() { const b = new Builder(); crown(b, rng(6), [[0, 0.55, 0, 1, 0.75], [0.9, 0.35, 0.2, 0.7, 0.75]], false, 72, 0.34, '#3a6e33', '#a8c45c'); return b.build(); }
export function duckGeo(head = '#1f6b4a') { const b = new Builder(); b.ball(0.2, 0, 0.06, 0, '#8a7a68', { sz: 1.6, sy: 0.75 }).ball(0.1, 0, 0.27, 0.27, head).box(0.07, 0.03, 0.12, 0, 0.25, 0.4, '#f0a52e').cyl(0.06, 0.05, 0, 0.17, 0.25, '#f4efe2', { seg: 6 }).ball(0.1, 0, 0.13, -0.3, '#e9e2d2', { sz: 1.4, sy: 0.5, det: 0 }); return b.build(); }
function swanGeo() { const b = new Builder(); const w = '#fbf7ee'; b.ball(0.42, 0, 0.14, 0, w, { sz: 1.65, sy: 0.75, det: 2 }).ball(0.3, 0, 0.36, -0.28, w, { sz: 1.6, sy: 0.7, rx: 0.35 }); const n = [[0, 0.3, 0.5], [0, 0.62, 0.72], [0, 0.95, 0.66], [0, 1.16, 0.58], [0, 1.2, 0.72]]; for (let i = 0; i < 4; i++) b.rod(n[i], n[i + 1], 0.075 - i * 0.008, w, { seg: 7 }); b.ball(0.1, 0, 1.2, 0.76, w, { sz: 1.25 }).cone(0.045, 0.2, 0, 1.17, 0.94, RED_, { rx: Math.PI / 2, seg: 6 }).box(0.06, 0.05, 0.07, 0, 1.23, 0.86, '#222'); return b.build(); }
const RED_ = '#e4672e';

// Baum-Streuer; near/far-LOD statisch nach Abstand vom Ursprung
function forest(grp, mats, height, spots, near) {
  const kinds = { pine: [() => pineGeo(false), () => pineGeo(true)], spruce: [() => spruceGeo(false), () => spruceGeo(true)], leaf: [() => leafGeo(false), () => leafGeo(true)], birch: [() => birchGeo(false), () => birchGeo(true)] };
  const lists = {}; for (const s of spots) { const f = Math.hypot(s.x, s.z - 10) > near * 0.8 ? 1 : 0; (lists[s.k + f] ||= []).push(s); }
  for (const key in lists) { const l = lists[key], f = +key.at(-1), k = key.slice(0, -1), m = new THREE.InstancedMesh(geo(key, kinds[k][f]), mats.leaf, l.length); m.geometry.userData.shared = true; m.userData.shared = true;
    l.forEach((s, i) => { setM(m, i, s.x, height(s.x, s.z) - 0.15, s.z, s.r, s.s, s.s * (0.9 + (s.r % 0.3))); const v = 0.82 + (s.r * 7.3 % 1) * 0.36; m.setColorAt(i, COL.setRGB(v * (0.95 + (s.r * 3.1 % 1) * 0.18), v, v * 0.92)); }); m.userData.full = l.length; m.userData.veg = f ? 1 : 0.5; m.frustumCulled = false; m.receiveShadow = false; grp.add(m); }
}
function scatter(grp, mat, key, g, list, height, veg = 1) { if (!list.length) return null; const m = new THREE.InstancedMesh(geo(key, g), mat, list.length); m.userData.shared = true; list.forEach((s, i) => { setM(m, i, s.x, s.y ?? height(s.x, s.z), s.z, s.r, s.s, s.sy ?? s.s); const v = 0.85 + (s.r * 5.7 % 1) * 0.3; m.setColorAt(i, COL.setRGB(v, v, v)); }); m.userData.full = list.length; m.userData.noRefl = key === 'lily' || key === 'bush' || key === 'reed'; m.userData.veg = veg; m.frustumCulled = false; grp.add(m); return m; }

// ---- Ufer: Radius über Winkel (0 = +z, positiv = +x) aus Stützstellen ----
function shoreline(pts, seed, wob = 5) {
  const p = pts.map(([a, r]) => [((a % 360) + 360) % 360, r]).sort((a, b) => a[0] - b[0]);
  return (deg) => { deg = ((deg % 360) + 360) % 360; let i = p.findIndex((q) => q[0] > deg); const b = i < 0 ? p[0] : p[i], a = i < 0 ? p.at(-1) : p[(i + p.length - 1) % p.length]; let span = b[0] - a[0]; if (span <= 0) span += 360; let d = deg - a[0]; if (d < 0) d += 360; const k = smooth(0, 1, d / span), r = lerp(a[1], b[1], k); const n = Math.sin(deg * D2R * 5 + seed) * 0.4 + Math.sin(deg * D2R * 11 + seed * 2) * 0.35 + Math.sin(deg * D2R * 23 + seed * 3) * 0.25; return r + n * wob; };
}
function land(U, mats, { pts, cz, seed, isles = [], hills = 1, meadow = () => 0, wob = 5, depth = 300 }) {
  const rad = shoreline(pts, seed, wob), grp = new THREE.Group();
  const height = (x, z) => {
    for (const i of isles) { const d = Math.hypot(x - i.x, z - i.z); if (d < i.r + 8) return W + Math.min(i.h, (i.r - d) * 0.42) + (noise(x * 0.2, z * 0.2) - 0.5) * 0.3 * smooth(0, 4, i.r - d); }
    const dz = z - cz, r = Math.hypot(x, dz), d = r - rad(Math.atan2(x, dz) / D2R);
    if (d < 0) return W + Math.max(-4.5, d * 0.24);
    return W + d * 0.22 * Math.exp(-d * 0.12) + 1.5 * smooth(0, 14, d) + (hills * 12 * fbm(x * 0.012 + seed, z * 0.012) - hills * 3) * smooth(15, 140, d) + (noise(x * 0.12, z * 0.12) - 0.4) * 1.1 * smooth(4, 20, d);
  };
  const SEG = 176, R = [-23, -14, -7, -2.5, 0, 0.9, 2, 4, 7, 11, 17, 26, 38, 55, 80, 115, 165, 230, depth], pos = [], col = [], idx = [], glow = [];
  const sand = C('#e3cf98'), grass = C('#8fae48'), dry = C('#c0b45c'), wood = C('#3f5a2c'), wet = C('#7d7a55'), c = new THREE.Color();
  for (let j = 0; j < SEG; j++) { const deg = j / SEG * 360, r0 = rad(deg), sx = Math.sin(deg * D2R), sz = Math.cos(deg * D2R); for (const d of R) { const x = sx * (r0 + d), z = cz + sz * (r0 + d); pos.push(x, height(x, z), z); const n = noise(x * 0.09, z * 0.09), mk = meadow(x, z); c.copy(DEEP).lerp(wet, smooth(-17, -5, d)).lerp(sand, smooth(-3, 0.8, d)); c.lerp(COL.copy(grass).lerp(dry, n * 0.8), smooth(1.5, 5, d + n * 2)); c.lerp(wood, smooth(9, 26, d + n * 10) * (1 - mk) * 0.85); col.push(c.r, c.g, c.b); glow.push(0); } }
  const n = R.length; for (let j = 0; j < SEG; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = ((j + 1) % SEG) * n + i; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  for (const is of isles) { const base = pos.length / 3, K = [1.18, 1.04, 0.97, 0.88, 0.72, 0.45, 0]; for (const k of K) for (let j = 0; j < 40; j++) { const a = j / 40 * Math.PI * 2, x = is.x + Math.sin(a) * is.r * k, z = is.z + Math.cos(a) * is.r * k; pos.push(x, height(x, z), z); const d = is.r * (1 - k); c.copy(wet).lerp(sand, smooth(-3, 0.5, d)).lerp(COL.copy(grass).lerp(dry, noise(x * 0.2, z * 0.2) * 0.6), smooth(1, 3, d)); col.push(c.r, c.g, c.b); glow.push(0); } for (let i = 0; i < K.length - 1; i++) for (let j = 0; j < 40; j++) { const a = base + i * 40 + j, b = base + i * 40 + (j + 1) % 40; idx.push(a, b, a + 40, b, b + 40, a + 40); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mats.ground); m.receiveShadow = false; m.frustumCulled = false; grp.add(m);
  const tex = new THREE.DataTexture(new Uint16Array(512), 512, 1, THREE.RedFormat, THREE.HalfFloatType); for (let i = 0; i < 512; i++) tex.image.data[i] = THREE.DataUtils.toHalfFloat(rad(((i + 0.5) / 512 - 0.5) * 360)); tex.wrapS = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const at = (deg, d) => { const r = rad(deg) + d; return [Math.sin(deg * D2R) * r, cz + Math.cos(deg * D2R) * r]; };
  return { grp, height, rad, at, tex, apply() { U.uShore.value = tex; U.uShoreC.value = cz; for (let i = 0; i < 4; i++) { const s = isles[i]; U.uIsles.value[i].set(s ? s.x : 0, s ? s.z : 0, s ? s.r : -1, 0); } } };
}
function plant(L, mats, R, { trees, near = 70, mix, clear = () => false, reeds, reedMask = () => true, lilies = 0, bushes = 60, maxD = 110 }) {
  const kind = (x, z) => { const n = noise(x * 0.03 + 9, z * 0.03), r = R(); return r < mix[0] * (0.5 + n) ? 'pine' : r < mix[0] + mix[1] ? 'spruce' : r < mix[0] + mix[1] + mix[2] ? 'birch' : 'leaf'; };
  const T = []; let g = 0; while (T.length < trees && g++ < trees * 12) { const a = R() * 360, d = 6 + Math.pow(R(), 1.7) * maxD, [x, z] = L.at(a, d); if (clear(x, z, a, d) || noise(x * 0.045, z * 0.045 + 5) < 0.3) continue; T.push({ x, z, k: kind(x, z), r: R() * 6.28, s: (0.85 + R() * 0.6) * (d < 12 ? 0.85 : 1.1) }); }
  forest(L.grp, mats, L.height, T, near);
  const Li0 = [], Re = []; g = 0; while (Re.length < reeds && g++ < reeds * 8) { const a = R() * 360; if (noise(a * 0.09, 3) < 0.36 || !reedMask(a)) continue; const [x, z] = L.at(a, -4.4 + R() * 5); Re.push({ x, z, y: W, r: R() * 6.28, s: 0.85 + R() * 0.5 }); }
  L.spots = { reeds: Re, lilies: Li0 };
  scatter(L.grp, mats.reed, 'reed', reedGeo, Re, L.height);
  const Li = []; g = 0; while (Li.length < lilies && g++ < lilies * 9) { const a = R() * 360; if (noise(a * 0.07, 13) < 0.5 || !reedMask(a)) continue; const [x, z] = L.at(a, -5.5 - R() * 4); Li.push({ x, z, y: W, r: R() * 6.28, s: 0.8 + R() * 0.6 }); }
  Li0.push(...Li); scatter(L.grp, mats.float, 'lily', lilyGeo, Li, L.height);
  const Bu = []; while (Bu.length < bushes && g++ < 9999) { const a = R() * 360, d = 3 + R() * 12, [x, z] = L.at(a, d); if (!clear(x, z, a, d)) Bu.push({ x, z, r: R() * 6.28, s: 0.7 + R() * 1.1 }); } scatter(L.grp, mats.leaf, 'bush', bushGeo, Bu, L.height);
}
// Geschlossene Waldkulisse: gezackte Bänder hinter den Einzelbäumen
function backdrop(L, mats, R, open, rows = [[34, 9], [62, 13], [100, 17]]) {
  const pos = [], col = [], nor = [], gl = [], lo = C('#1f3f2c'), hi = C('#2f5a38'), c = new THREE.Color();
  rows.forEach(([d, h], ri) => { const N = Math.round(420 + ri * 90); let p = null; for (let i = 0; i <= N; i++) { const a = (i % N) / N * 360, o = open(a, d), [x, z] = L.at(a, d + noise(i * 0.13, ri) * 8), y = L.height(x, z) - 1; const spike = i % N % 2 ? 1 - R() * 0.16 : 0.74 + R() * 0.12, hh = h * (0.72 + noise(a * 0.11 + ri * 9, 2) * 0.4) * spike * 0.55 * (1 - o); const q = [x, y, z, hh, 0.85 + R() * 0.3]; if (p && hh > 0.5 && p[3] > 0.5) { const nx = -x, nz = -z, l = Math.hypot(nx, nz), v = [[p, 0], [p, 1], [q, 0], [q, 0], [p, 1], [q, 1]]; for (const [w, k] of v) { pos.push(w[0], w[1] + w[3] * k, w[2]); nor.push(nx / l * 0.7, 0.7, nz / l * 0.7); c.copy(lo).lerp(hi, k * 0.9).multiplyScalar(w[4]); col.push(c.r, c.g, c.b); gl.push(0); } } p = q; } });
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['aGlow', gl, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); const m = new THREE.Mesh(g, mats.fabric); m.frustumCulled = false; L.grp.add(m);
  // Davor dichter Waldrand aus einfachen Bäumen, damit die Kulisse nicht wie eine Wand wirkt
  const A = [], B = []; rows.forEach(([d, h], ri) => { const N = Math.round(190 + ri * 35); for (let i = 0; i < N; i++) { const a = (i + R() * 0.8) / N * 360, dd = d - 2.5 + R() * 5; if (open(a, dd) > 0.4) continue; const [x, z] = L.at(a, dd), k = noise(a * 0.09 + ri * 5, 7); (k + R() * 0.3 > 0.68 ? B : A).push({ x, z, r: R() * 6.28, s: h / 10 * (0.82 + R() * 0.42) }); } });
  for (const [key, g2, l] of [['woodA', woodLeaf, A], ['woodB', woodSpruce, B]]) { const w = scatter(L.grp, mats.leaf, key, g2, l, (x, z) => L.height(x, z) - 0.6); if (w) { w.userData.veg = 0.4; l.forEach((t, i) => { const v = 0.8 + (t.r * 5.7 % 1) * 0.4, u = t.r * 3.3 % 1; w.setColorAt(i, COL.setRGB(v * (0.85 + u * 0.35), v, v * (0.95 - u * 0.15))); }); } }
}
// Enten und Schwäne ziehen kleine Kreise
function birds(grp, mats, wave, ducks, swans) {
  const mk = (n, key, g) => { const m = new THREE.InstancedMesh(geo(key, g), mats.solid, n); m.userData.shared = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grp.add(m); return m; };
  const a = mk(ducks.length, 'duck', duckGeo), b = mk(swans.length, 'swan', swanGeo);
  const sets = [[a, ducks], [b, swans]];
  return (t) => { for (let q = 0; q < 2; q++) { const m = sets[q][0], l = sets[q][1]; for (let i = 0; i < l.length; i++) { const d = l[i], u = t * d[3] + i, x = d[0] + Math.cos(u) * d[2], z = d[1] + Math.sin(u) * d[2]; setM(m, i, x, wave(x, z, t), z, d[3] > 0 ? -u : Math.PI - u, d[4] || 1, d[4] || 1, 0, Math.sin(t * 2 + i) * 0.04); } m.instanceMatrix.needsUpdate = true; } };
}
function sailGeo() { const b = new Builder(); const s = new THREE.Shape(); s.moveTo(-0.9, -2.6); s.quadraticCurveTo(-1.25, 0.6, 0, 3.4); s.quadraticCurveTo(1.25, 0.6, 0.9, -2.6); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.75, bevelEnabled: false, curveSegments: 5 }); g.rotateX(Math.PI / 2); b.add(g, 1, 1, 1, 0, 0.6, 0, '#fbf6ea').add(g, 1.02, 0.18, 1.01, 0, 0.42, 0, '#1c6e8c'); b.box(1, 0.4, 1.6, 0, 0.75, -0.3, '#a8703f').cyl(0.05, 8, 0, 4.4, 0.5, '#d8dde0', { seg: 5 }).rod([0, 1.3, 0.5], [0, 1.25, -2.5], 0.04, '#d8dde0'); const a = [0, 8.2, 0.42], c = [0, 1.4, 0.42], d = [0.5, 1.35, -2.4], j = [0, 7.2, 0.6], k = [0.35, 1.3, 0.8], l = [0, 0.9, 3.2]; const m = [0.55, 4.4, -1.15]; b.tri(a, c, m, '#fff8ea'); b.tri(c, d, m, '#fff4e0'); b.tri(a, m, c, '#fff8ea'); b.tri(c, m, d, '#fff4e0'); b.tri(j, k, l, '#ffe9c4'); b.tri(j, l, k, '#ffe9c4'); return b.build(); }
function sailboats(grp, mats, wave, list) { const m = new THREE.InstancedMesh(geo('sail', sailGeo), mats.fabric, list.length); m.userData.shared = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const T = ['#ffffff', '#ffd9c0', '#ffe9a8', '#d5ecf5', '#ffffff', '#ffc9b0']; list.forEach((_, i) => m.setColorAt(i, COL.set(T[i % 6]))); grp.add(m);
  return (t) => { for (let i = 0; i < list.length; i++) { const [x, z, dx, dz, L, s = 1] = list[i]; const u = ((t * 1.1 / L + i * 0.37) % 1 + 1) % 1, k = Math.sin(u * Math.PI * 2) * 0.5, dir = Math.cos(u * Math.PI * 2) >= 0 ? 0 : Math.PI, px = x + dx * L * k, pz = z + dz * L * k; setM(m, i, px, W - 0.05 + Math.sin(t * 0.8 + i) * 0.06, pz, Math.atan2(dx, dz) + dir, s, s, 0, 0.09 + Math.sin(t * 0.7 + i * 2) * 0.03); } m.instanceMatrix.needsUpdate = true; }; }

// ---- Gebäude-Bausteine ----
function house(b, x, y, z, ry, { w = 7, d = 9, h = 3, rh = 3.4, wall = '#f3e4c4', roof = '#b5482c', timber = false } = {}) {
  b.push(x, y, z, ry); b.box(w, h + 1, d, 0, h / 2 - 0.5, 0, wall).prism(w, rh - 0.25, d, 0, h, 0, wall); const L = Math.hypot(w / 2 + 0.5, rh), a = Math.atan2(rh, w / 2);
  for (const s of [-1, 1]) b.box(L + 0.25, 0.22, d + 0.9, s * (w / 4 + 0.1), h + rh / 2 - 0.02, 0, C(roof).multiplyScalar(s > 0 ? 1.05 : 0.92), { rz: -s * a });
  for (const e of [-1, 1]) { for (const s of [-1, 1]) b.box(1.1, 1.3, 0.1, s * w * 0.27, h * 0.52, e * (d / 2 + 0.03), '#40576a', { top: '#ffd08a', glow: 0.7 }).box(1.35, 0.12, 0.16, s * w * 0.27, h * 0.52 - 0.72, e * (d / 2 + 0.05), '#fff6dc'); b.box(0.9, 1, 0.1, 0, h + rh * 0.3, e * (d / 2 + 0.03), '#40576a', { top: '#ffd08a', glow: 0.7 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.1, 1.2, 1, s * (w / 2 + 0.03), h * 0.55, (i - 1) * d * 0.3, '#40576a', { top: '#ffd08a', glow: 0.6 });
  if (timber) for (const e of [-1, 1]) { for (const s of [-1, -0.33, 0.33, 1]) b.box(0.2, h, 0.08, s * (w / 2 - 0.1), h / 2, e * (d / 2 + 0.04), '#5b3a24'); b.box(w, 0.2, 0.08, 0, h, e * (d / 2 + 0.05), '#5b3a24').box(w, 0.18, 0.08, 0, h * 0.12, e * (d / 2 + 0.05), '#5b3a24'); }
  b.box(0.8, 1.9, 0.8, w * 0.2, h + rh * 0.85, d * 0.2, '#a4553a').pop();
}
function boathouse(b, x, z, ry, col, roof, L = 9) { // Tor zeigt nach lokal +z (zum Wasser)
  b.push(x, W, z, ry); b.box(4.6, 2.9, L, 0, 1.75, 0, col, { top: C(col).multiplyScalar(1.15) }).prism(4.6, 1.7, L, 0, 3.2, 0, col); for (const s of [-1, 1]) b.box(3.15, 0.2, L + 1, s * 1.28, 4.02, 0, C(roof).multiplyScalar(s > 0 ? 1.1 : 0.9), { rz: -s * 0.62 });
  b.box(3.1, 2.4, 0.12, 0, 1.3, L / 2 + 0.01, '#241a14').box(0.14, 2.7, 0.2, -1.62, 1.4, L / 2 + 0.08, '#fff6dc').box(0.14, 2.7, 0.2, 1.62, 1.4, L / 2 + 0.08, '#fff6dc').box(3.4, 0.16, 0.2, 0, 2.6, L / 2 + 0.08, '#fff6dc'); b.box(0.8, 0.7, 0.1, 0, 3.6, L / 2 + 0.04, '#40576a', { glow: 0.8, top: '#ffd08a' });
  for (let i = 0; i < 6; i++) b.box(0.05, 2.9, 0.04, -2.3 + i * 0.92, 1.75, L / 2 + 0.03, C(col).multiplyScalar(0.7)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.cyl(0.13, 2.4, s * 2.2, -0.4, (i - 1) * L * 0.42, '#5b4433', { seg: 5 }); b.box(1.2, 0.14, L + 2.4, 2.95, 0.45, 1.1, '#9c7448').pop();
}
function jetty(b, x, z, ry, L, w = 1.6, piles = true) { b.push(x, W, z, ry); b.box(w, 0.14, L, 0, 0.62, L / 2, '#a57b4f'); for (let i = 0; i <= L / 1.2; i++) b.box(w + 0.1, 0.05, 0.9, 0, 0.71, i * 1.2, i % 2 ? '#b48858' : '#9a7045'); if (piles) for (let i = 0; i <= L / 4; i++) for (const s of [-1, 1]) b.cyl(0.14, 2.6, s * (w / 2 + 0.05), 0, i * 4, '#5b4433', { seg: 6 }).cyl(0.15, 0.12, s * (w / 2 + 0.05), 1.33, i * 4, '#fff6dc', { seg: 6 }); b.pop(); }
function yacht(b, x, z, ry, s, col, mast) { b.push(x, W, z, ry, s); const g = geo('hull', () => { const h = new THREE.Shape(); h.moveTo(-1.05, -3); h.quadraticCurveTo(-1.3, 0.8, 0, 3.9); h.quadraticCurveTo(1.3, 0.8, 1.05, -3); h.closePath(); const e = new THREE.ExtrudeGeometry(h, { depth: 1, bevelEnabled: false, curveSegments: 5 }); e.rotateX(Math.PI / 2); return e; }); b.add(g, 1, 0.9, 1, 0, 0.8, 0, '#fbf7ee').add(g, 1.015, 0.2, 1.01, 0, 0.55, 0, col); b.box(1.5, 0.6, 2.9, 0, 1.08, -0.1, '#fffaf0').box(1.54, 0.26, 2.2, 0, 1.12, -0.05, '#2b4252').box(1.7, 0.08, 1.7, 0, 0.85, -2, '#a8703f'); if (mast) { b.cyl(0.05, 8.5, 0, 5, 0.6, '#dfe4e6', { seg: 5 }).rod([0, 1.9, 0.6], [0, 1.85, -2.5], 0.12, col, { seg: 6 }).rod([0, 9.2, 0.6], [0, 0.9, 3.8], 0.015, '#ccc', { seg: 3 }).rod([0, 9.2, 0.6], [0, 0.9, -3], 0.015, '#ccc', { seg: 3 }); } else b.box(1.6, 0.08, 2.2, 0, 2.2, -0.6, col).rod([-0.7, 1.3, 0.4], [-0.7, 2.2, 0.3], 0.04, '#ddd').rod([0.7, 1.3, 0.4], [0.7, 2.2, 0.3], 0.04, '#ddd').rod([-0.7, 1.3, -1.6], [-0.7, 2.2, -1.6], 0.04, '#ddd').rod([0.7, 1.3, -1.6], [0.7, 2.2, -1.6], 0.04, '#ddd'); b.pop(); }
function sign(L, atlas, mats, id, x, z, ry, w = 5, h = 1.4, y0 = 2.2) { const y = L.height(x, z); const b = new Builder(); b.push(x, y, z, ry); for (const s of [-1, 1]) b.box(0.16, y0 + h, 0.16, s * w * 0.42, (y0 + h) / 2, -0.12, '#6b4325'); b.box(w + 0.2, h + 0.2, 0.1, 0, y0 + h / 2, -0.02, '#a8703f').pop(); L.grp.add(b.mesh(mats.solid)); const g = atlas.quad(id, w, h, 0, y0 + h / 2, 0.05); g.rotateY(ry); g.translate(x, y, z); return g; }
const board = (atlas, id, text, bg = '#14213d', fg = '#fff6dc') => atlas.region(id, 512, 144, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = fg; g.font = `900 ${text.length > 13 ? 50 : 68}px Georgia, "DejaVu Serif", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w - 50); });

// ---- Akt 1: Mirow ----
function mirow(U, mats, atlas, wave) {
  const isle = { x: -46, z: 104, r: 24, h: 2 }, R = rng(101);
  const L = land(U, mats, { cz: 4, seed: 1.7, isles: [isle], hills: 0.7, pts: [[0, 190], [18, 150], [45, 66], [75, 52], [105, 53], [140, 74], [180, 84], [215, 74], [250, 52], [285, 53], [312, 78], [335, 165]], wob: 3.5 });
  const bh = []; for (let i = 0; i < 7; i++) bh.push([52 + i * 8.2, i]); const bhA = (a) => a > 42 && a < 100;
  plant(L, mats, R, { trees: 620, mix: [0.62, 0.12, 0.12], reeds: 560, lilies: 90, bushes: 90, reedMask: (a) => !bhA(a), clear: (x, z, a, d) => (bhA(a) && d < 13) });
  backdrop(L, mats, R, () => 0);
  const b = new Builder(), cols = [['#9c3f2b', '#5d5148'], ['#3e6b52', '#7a5a3c'], ['#a8703f', '#4b4a48'], ['#2c5f7a', '#6b4a35'], ['#8f3226', '#84705a'], ['#d9a441', '#54504c'], ['#4d6a3a', '#6f4b36']];
  for (const [a, i] of bh) { const [x, z] = L.at(a, -1.5); boathouse(b, x, z, Math.atan2(-x, 4 - z), ...cols[i], 9); }
  { const [x, z] = L.at(258, 1); jetty(b, x, z, Math.atan2(-x, 4 - z), 9); yacht(b, x + 7, z + 3.4, 1.2, 0.75, '#e4572e', false); }
  { const [x, z] = L.at(292, 14); house(b, x, L.height(x, z), z, 1.9, { timber: true, roof: '#a5442b' }); const [x2, z2] = L.at(280, 17); house(b, x2, L.height(x2, z2), z2, 1.6, { wall: '#efd9b0', roof: '#7e3d2b' }); }
  // Schlossinsel: Schloss (barock, gelb) und Johanniterkirche mit Turm
  const y = W + 1.8; b.push(isle.x + 6, y, isle.z - 4, Math.PI - 0.38);
  b.box(24, 7.5, 9, 0, 3.5, 0, '#f0cf86', { top: '#f8e0a4' }).box(24.5, 0.4, 9.5, 0, 7.3, 0, '#fff6dc').box(24.4, 0.3, 9.4, 0, 3.8, 0, '#fff6dc'); b.push(0, 7.5, 0, Math.PI / 2).prism(10, 3.8, 25, 0, 0, 0, '#a5442b').pop(); b.box(7, 8.6, 10, 0, 4.2, 0, '#f7dea0').prism(7.8, 2.6, 10.6, 0, 8.5, 0, '#fff6dc').prism(6.6, 2, 10.75, 0, 8.7, 0, '#f0cf86');
  for (let i = 0; i < 9; i++) for (const q of [1.9, 5.5]) for (const e of [-1, 1]) { const x = -10.8 + i * 2.7, d = Math.abs(x) < 3.6 ? 5.05 : 4.55; b.box(1.25, 2, 0.12, x, q, e * d, '#fff6dc').box(0.95, 1.7, 0.16, x, q, e * d, '#3f5a70', { top: '#ffd08a', glow: 0.8 }); } b.pop();
  b.push(isle.x - 13, y, isle.z + 3, Math.PI - 0.3).box(8, 8, 15, 0, 3.8, 0, '#b0583c', { top: '#c4694a' }).prism(8.8, 6.5, 15.6, 0, 7.8, 0, '#7d3826').box(5.4, 17, 5.4, 0, 8.5, 9.6, '#b0583c', { top: '#cf7650' }).box(5.8, 0.4, 5.8, 0, 12, 9.6, '#fff6dc').box(5.8, 0.5, 5.8, 0, 17, 9.6, '#fff6dc').ball(3.1, 0, 18.1, 9.6, '#4f8f7f', { sy: 0.9, det: 2 }).cyl(1.2, 2, 0, 21.4, 9.6, '#e9e0c8', { seg: 8 }).cone(1.5, 5, 0, 24.8, 9.6, '#4f8f7f', { seg: 8 }).ball(0.3, 0, 27.5, 9.6, '#f5b700'); for (const e of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.14, 4, 1.3, e * 4.02, 4.2, -5.4 + i * 3.6, '#40576a', { top: '#ffd08a', glow: 0.8 }); b.box(1.1, 2.4, 0.2, e * 1.1, 14.5, 12.3, '#2c2622').box(0.2, 2.4, 1.1, e * 2.7, 14.5, 9.6, '#2c2622'); } b.cyl(0.9, 0.2, 0, 10.4, 12.3, '#fff6dc', { rx: Math.PI / 2, seg: 14 }).pop();
  const T = []; for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = 13 + R() * 9; const x = isle.x + Math.sin(a) * r, z = isle.z + Math.cos(a) * r; if (Math.abs(a - Math.PI) < 1.1 && r < 24) continue; T.push({ x, z, k: i % 3 ? 'leaf' : 'pine', r: R() * 6, s: 0.9 + R() * 0.4 }); } forest(L.grp, mats, L.height, T, 0);
  L.grp.add(b.mesh(mats.solid)); board(atlas, 'mirow', 'MIROW'); const [sx, sz] = L.at(36, 4); const signs = [sign(L, atlas, mats, 'mirow', sx, sz, Math.PI + 0.7)];
  const bu = birds(L.grp, mats, wave, [[24, 45, 3, 0.12], [25.5, 46, 3, 0.12], [27, 44.6, 3, 0.12], [-39, 12, 2, -0.15], [-39.6, 14, 2.4, -0.15], [40, -14, 2, 0.1]], [[-26, 48, 5, 0.06], [-24, 50, 5, 0.06], [30, 52, 6, -0.05]]), sb = sailboats(L.grp, mats, wave, [[18, 120, 1, 0.25, 60], [-10, 150, 1, 0, 80], [40, 100, 0.5, 1, 40]]);
  return { L, signs, update(dt, t) { bu(t); sb(t); } };
}
// ---- Akt 2: Priepert ----
function priepert(U, mats, atlas, wave) {
  const R = rng(202); const L = land(U, mats, { cz: 8, seed: 3.1, hills: 1, pts: [[0, 230], [25, 190], [50, 88], [90, 74], [130, 82], [180, 92], [230, 74], [270, 67], [300, 68], [326, 78], [345, 170]], wob: 4, meadow: (x, z) => smooth(60, 30, Math.hypot(x + 70, z - 62)) });
  const vil = (a) => a > 288 && a < 336, mar = (a) => a > 42 && a < 112;
  plant(L, mats, R, { trees: 600, near: 85, mix: [0.35, 0.08, 0.2], reeds: 520, lilies: 70, bushes: 90, reedMask: (a) => !mar(a), clear: (x, z, a, d) => (vil(a) && d < 56 && R() < 0.96) || (mar(a) && d < 26) });
  backdrop(L, mats, R, (a, d) => (a > 290 && a < 334 && d < 80 ? 1 : 0));
  const b = new Builder(); // Dorf mit Kirche
  const hs = [[300, 13, '#f3e4c4', '#b5482c', 1], [305, 26, '#e9c98f', '#9c3f2b'], [310, 11, '#fff1d8', '#b5482c', 1], [315, 28, '#d98d62', '#7d3826'], [320, 12, '#f6e7c0', '#c25a35'], [326, 24, '#e8d3a6', '#a5442b', 1], [331, 11, '#d7e0d0', '#8d3f2c'], [296, 30, '#f0dcae', '#b5482c']];
  hs.forEach(([a, d, wall, roof, timber], i) => { const [x, z] = L.at(a, d); house(b, x, L.height(x, z), z, Math.atan2(-x, 8 - z) + (i % 2 ? 0.4 : -0.35) + (i % 3 === 0 ? Math.PI / 2 : 0), { wall, roof, timber: !!timber, w: 7 + (i % 3), d: 9 + (i % 2) * 2 }); });
  { const [x, z] = L.at(313, 44), y = L.height(x, z) + 1.5; b.push(x, y, z, Math.atan2(-x, 8 - z) + 0.5, 1.25).box(8, 8, 15, 0, 3, -2, '#c98a63', { top: '#dba27a' }).prism(8.9, 6.4, 15.8, 0, 7, -2, '#a5442b').box(5.6, 17, 5.6, 0, 7.5, 7.5, '#d29a72', { top: '#e6b88d' }).cone(4.2, 11.5, 0, 21.7, 7.5, '#4c7468', { seg: 4, ry: Math.PI / 4, top: '#77a393' }).ball(0.35, 0, 27.8, 7.5, '#f5b700').cyl(1.1, 0.2, 0, 13.4, 10.35, '#fff6dc', { rx: Math.PI / 2, seg: 16 }).box(0.1, 0.8, 0.1, 0, 13.7, 10.5, '#222').box(0.55, 0.1, 0.1, 0.2, 13.4, 10.5, '#222'); for (const e of [-1, 1]) { for (let i = 0; i < 4; i++) b.box(0.14, 3.6, 1.2, e * 4.02, 3.6, -7.5 + i * 3.4, '#40576a', { top: '#ffd08a', glow: 0.8 }); b.box(0.9, 1.9, 0.16, e * 1.2, 10, 10.33, '#3a2c24'); } b.pop(); }
  // Marina
  const masts = ['#1c6e8c', '#e4572e', '#3a7d44', '#22344f', '#f5b700', '#c1121f'];
  for (let j = 0; j < 4; j++) { const a = 52 + j * 13, [x, z] = L.at(a, 1.5), ry = Math.atan2(-x, 8 - z), LJ = 22 - (j % 2) * 4; jetty(b, x, z, ry, LJ, 1.8); const s = Math.sin(ry), c = Math.cos(ry); for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { if (R() < 0.12) continue; const u = 5.5 + i * 5.4, v = e * 4.6; yacht(b, x + s * u + c * v, z + c * u - s * v, ry + e * Math.PI / 2 + (R() - 0.5) * 0.08 + Math.PI, 0.82 + R() * 0.3, masts[(i * 2 + j + (e > 0 ? 1 : 0)) % 6], R() < 0.68); } b.cyl(0.07, 3.2, x + s * LJ, W + 2.2, z + c * LJ, '#6b4325').ball(0.2, x + s * LJ, W + 3.9, z + c * LJ, '#ffd890', { glow: 2 }); }
  { const [x, z] = L.at(75, 14), y = L.height(x, z), ry = Math.atan2(-x, 8 - z); b.push(x, y, z, ry).box(16, 4, 8, 0, 1.6, 0, '#f7f0de').box(16.1, 1, 8.1, 0, 0.3, 0, '#1c6e8c').box(17.4, 0.35, 9.6, 0, 3.8, 0.4, '#e4572e').box(8, 2.8, 6, -2, 5.3, 0, '#f7f0de').box(9.2, 0.35, 7.2, -2, 6.8, 0, '#e4572e'); for (let i = 0; i < 6; i++) b.box(2, 1.7, 0.12, -6.3 + i * 2.5, 2, 4.06, '#40576a', { top: '#ffd890', glow: 1 }); b.box(6.8, 1.4, 0.12, -2, 5.4, 3.06, '#40576a', { top: '#ffd890', glow: 1 }).cyl(0.08, 9, 7, 6, 3, '#fff6dc', { seg: 5 }).pop(); for (let i = 0; i < 5; i++) { const [px, pz] = L.at(64 + i * 5.5, 5.5), py = L.height(px, pz), c = i % 2 ? '#e4572e' : '#f5b700'; b.cyl(0.05, 2.4, px, py + 1.2, pz, '#fff6dc', { seg: 5 }).cone(1.5, 0.7, px, py + 2.6, pz, c, { seg: 8 }).cyl(0.55, 0.08, px, py + 0.8, pz, '#a8703f', { seg: 8 }); } }
  L.grp.add(b.mesh(mats.solid)); board(atlas, 'priepert', 'PRIEPERT', '#1c6e8c'); const [sx, sz] = L.at(44, 4); const signs = [sign(L, atlas, mats, 'priepert', sx, sz, Math.atan2(-sx, 8 - sz), 6, 1.7)];
  const bu = birds(L.grp, mats, wave, [[-46, 30, 3, 0.1], [-47.5, 31, 3, 0.1], [-46, 33, 3, 0.1], [30, 52, 3, 0.1], [31, 53, 3, 0.1]], [[-34, 54, 6, 0.05], [-31, 56, 6, 0.05], [47, 6, 4, -0.06]]), sb = sailboats(L.grp, mats, wave, [[10, 130, 1, 0.2, 90], [-20, 165, 1, -0.1, 100], [40, 190, 1, 0, 90], [-5, 96, 0.8, 0.5, 40]]);
  return { L, signs, update(dt, t) { bu(t); sb(t); } };
}
// ---- Akt 3: Rechlin ----
function plane(b, x, y, z, ry, col, trim) {
  b.push(x, y, z, ry).cyl(0.75, 5.2, 0, 1.75, -0.7, col, { rx: Math.PI / 2, seg: 10, taper: 0.9 }).cone(0.68, 3.4, 0, 1.75, -5, col, { rx: -Math.PI / 2, seg: 10 }).cyl(0.78, 0.9, 0, 1.75, 2.2, trim, { rx: Math.PI / 2, seg: 10 }).cone(0.3, 0.6, 0, 1.75, 2.95, '#f5b700', { rx: Math.PI / 2 }).box(0.16, 2.7, 0.06, 0, 1.75, 2.9, '#3a2c22', { rz: 0.5 });
  b.box(11, 0.16, 1.55, 0, 1.45, 0.6, col).box(1.7, 0.18, 1.57, -4.6, 1.45, 0.6, trim).box(1.7, 0.18, 1.57, 4.6, 1.45, 0.6, trim).box(8.6, 0.14, 1.4, 0, 3.35, 0.8, col); for (const s of [-1, 1]) b.rod([s * 3.2, 1.45, 0.9], [s * 3.2, 3.35, 1.1], 0.05, '#444').rod([s * 3.2, 1.45, 0.2], [s * 3.2, 3.35, 0.4], 0.05, '#444').rod([s * 0.6, 2.2, 0.8], [s * 0.7, 3.35, 0.9], 0.05, '#444').cyl(0.42, 0.18, s * 0.95, 0.42, 1.3, '#222', { rz: Math.PI / 2, seg: 10 }).rod([s * 0.5, 1.4, 1], [s * 0.95, 0.42, 1.3], 0.06, '#666');
  b.box(3.6, 0.1, 0.95, 0, 1.95, -6, trim).box(0.1, 1.6, 1.05, 0, 2.6, -6.1, trim).ball(0.45, 0, 2.55, -0.6, '#9fd0dd', { sz: 1.5 }).pop();
}
function rechlin(U, mats, atlas, wave) {
  const R = rng(303); const field = (a) => a > 300 || a < 62; const L = land(U, mats, { cz: 12, seed: 5.2, hills: 0.35, pts: [[0, 78], [22, 76], [45, 80], [70, 98], [110, 90], [150, 100], [180, 110], [220, 92], [260, 84], [285, 110], [303, 230], [318, 210], [336, 92]], wob: 2.5, meadow: (x, z) => (z > 40 && x > -70 ? 1 : 0) });
  plant(L, mats, R, { trees: 560, near: 95, mix: [0.5, 0.15, 0.12], reeds: 460, lilies: 50, bushes: 60, reedMask: (a) => a > 70 && a < 325, clear: (x, z, a, d) => (a > 332 || a < 62) && d < 82 });
  backdrop(L, mats, R, (a, d) => ((a > 326 || a < 66) && d < 90 ? 1 : 0));
  const b = new Builder(), hang = [[356, 34, '#7f9c98'], [13, 36, '#a7a07c'], [30, 32, '#7e95ab']];
  for (const [a, d, col] of hang) { const [x, z] = L.at(a, d), y = L.height(x, z); b.push(x, y - 0.3, z, Math.PI + Math.atan2(x, z - 12)); b.box(23, 3.4, 19, 0, 1.6, 0, '#c9b793').vault(24, 8.4, 19.6, 0, 3, 0, col); for (let i = 0; i < 6; i++) b.vault(24.5, 8.7, 0.35, 0, 3, -9.6 + i * 3.84, C(col).multiplyScalar(0.8)); b.box(16, 7.2, 0.3, 0, 3.4, 9.75, '#5b4636').box(15.4, 6.8, 0.3, 0, 3.3, 9.8, '#ffb765', { glow: 0.55, top: '#7a4a28' }); for (const s of [-1, 1]) b.box(3.8, 7, 0.4, s * 9.6, 3.5, 9.95, '#b0643c').box(3.8, 0.4, 0.45, s * 9.6, 3.5, 10, '#fff6dc'); b.box(9, 1.6, 0.2, 0, 8.4, 9.95, '#14213d').pop(); }
  for (const [a, d, r, c, t] of [[4.5, 11, 0.9, '#f1ead8', '#e4572e'], [354, 13, 0.5, '#5f8a63', '#fff6dc'], [21.5, 11, -0.6, '#f5b700', '#1c6e8c'], [39, 14, -0.3, '#cfe0e2', '#c1121f']]) { const [x, z] = L.at(a, d); plane(b, x, L.height(x, z) + 0.1, z, Math.atan2(-x, 12 - z) + r, c, t); }
  { const [x, z] = L.at(46, 20), y = L.height(x, z); b.push(x, y, z, Math.atan2(-x, 12 - z)).box(5, 13, 5, 0, 6, 0, '#efe3c8').box(5.1, 1, 5.1, 0, 4, 0, '#e4572e').box(5.1, 1, 5.1, 0, 8, 0, '#e4572e').cyl(4.2, 0.5, 0, 12.6, 0, '#5d666b', { seg: 8 }).cyl(3.7, 2.4, 0, 14, 0, '#6fa6b5', { seg: 8, glow: 0.35, taper: 1.12 }).cyl(4.6, 0.5, 0, 15.4, 0, '#e4572e', { seg: 8 }).cyl(0.06, 4, 0, 17.6, 0, '#ddd', { seg: 4 }).ball(0.25, 0, 19.7, 0, '#ff5533', { glow: 3 }).pop(); }
  // Kaimauer, Kran, Kutter, Bojen, Windsack
  for (let i = 0; i < 9; i++) { const a = 345 + i * 9.2, [x, z] = L.at(a, -0.5); b.push(x, W, z, Math.atan2(-x, 12 - z)); b.box(14, 2.4, 2.4, 0, 0.35, 0, '#b9ad97', { top: '#d5c9b0' }).box(14, 0.22, 2.6, 0, 1.62, 0, '#8d6a48'); for (const s of [-1, 0, 1]) b.cyl(0.22, 0.6, s * 4.6, 1.95, 0.7, '#2c3338', { seg: 8 }).torus(0.4, 0.16, s * 4.6, 0.75, 1.3, '#26282a', { seg: 12 }); b.pop(); }
  { const [x, z] = L.at(341, 4), y = L.height(x, z); b.push(x, y, z, 2.6).box(3.4, 3, 3.4, 0, 1.2, 0, '#55606a').box(3, 2.4, 3.6, 0, 4, -0.4, '#f5b700').box(1.6, 1.1, 0.1, 0.5, 4.2, 1.45, '#40576a').rod([0, 4.5, 1], [0, 13.5, 9], 0.28, '#f5b700').rod([0, 5.4, -1.6], [0, 13.5, 9], 0.06, '#333').rod([0, 13.5, 9], [0, 6, 9], 0.04, '#333', { seg: 3 }).cyl(0.6, 1.1, 0, 5.4, 9, '#a8703f').pop(); }
  for (const [a, d, s, c] of [[356, -6, 1.7, '#e4572e'], [20, -6, 1.5, '#1c6e8c'], [38, -6, 1.6, '#3a7d44'], [9, -5.5, 1.1, '#f5b700']]) { const [x, z] = L.at(a, d); yacht(b, x, z, Math.atan2(-x, 12 - z) + Math.PI / 2, s, c, c === '#1c6e8c'); }
  for (let i = 0; i < 8; i++) { const a = 320 + i * 13, x = Math.sin(a * D2R) * 62, z = 12 + Math.cos(a * D2R) * 65; b.cyl(0.4, 0.9, x, W + 0.3, z, i % 2 ? '#e4572e' : '#3a7d44', { seg: 8, taper: 0.5 }).ball(0.12, x, W + 0.95, z, '#ffd890', { glow: 2 }); }
  { const [x, z] = L.at(53, 9), y = L.height(x, z); b.cyl(0.08, 7, x, y + 3.5, z, '#fff6dc', { seg: 5 }); for (let i = 0; i < 5; i++) b.cyl(0.5 - i * 0.06, 0.7, x - 0.6 - i * 0.68, y + 6.8 - i * 0.12, z, i % 2 ? '#fff6dc' : '#e4572e', { rz: Math.PI / 2 - 0.18, seg: 8 }); }
  L.grp.add(b.mesh(mats.solid)); board(atlas, 'rechlin', 'RECHLIN', '#e4572e'); const signs = []; { const [x, z] = L.at(13, 36); const f = Math.PI + Math.atan2(x, z - 12), g = atlas.quad('rechlin', 8.6, 1.5, 0, 8.1, 10.08); g.rotateY(f); g.translate(x, L.height(x, z), z); signs.push(g); }
  const bu = birds(L.grp, mats, wave, [[-48, 40, 3, 0.1], [-49, 42, 3, 0.1], [50, 22, 3, -0.1]], [[-52, 28, 5, 0.05], [53, 44, 6, 0.05]]), sb = sailboats(L.grp, mats, wave, [[-95, 110, 1, 0.4, 70], [-120, 150, 1, 0, 90], [-80, 80, 0.4, 1, 40]]);
  return { L, signs, update(dt, t) { bu(t); sb(t); } };
}
// ---- Akt 4: Müritz, Seefest ----
function mueritz(U, mats, atlas, wave) {
  const R = rng(404); const L = land(U, mats, { cz: 16, seed: 2.4, hills: 0.8, pts: [[0, 250], [12, 128], [28, 106], [45, 104], [62, 134], [80, 300], [120, 440], [180, 380], [240, 420], [290, 500], [330, 480], [350, 420]], wob: 4, meadow: (x, z) => (x > 0 && z > 60 && z < 190 ? 1 : 0), depth: 340 });
  const fest = (a) => a > 8 && a < 66;
  plant(L, mats, R, { trees: 580, near: 105, mix: [0.5, 0.15, 0.1], reeds: 260, lilies: 0, bushes: 40, maxD: 90, reedMask: (a) => a > 60 && a < 110, clear: (x, z, a, d) => fest(a) && d < 52 });
  backdrop(L, mats, R, (a, d) => (a > 6 && a < 70 && d < 60 ? 1 : 0));
  const b = new Builder(), pl = (a, d) => { const [x, z] = L.at(a, d); return [x, L.height(x, z), z, Math.atan2(-x, 16 - z)]; };
  // Bühne
  const [sx, sy, sz, sr] = pl(43, 20); b.push(sx, sy, sz, sr).box(20, 1.6, 10, 0, 0.6, 0, '#3a2f3d').box(20, 9, 0.5, 0, 5.5, -4.6, '#2a2140', { top: '#7b2d5b', glow: 0.5 }).box(22, 0.8, 11, 0, 10.4, 0, '#22344f').box(22.2, 0.35, 11.2, 0, 10, 0, '#f5b700', { glow: 0.5 }); for (const s of [-1, 1]) { for (const z of [-4.6, 4.8]) b.box(0.7, 10, 0.7, s * 10.2, 5.2, z, '#8c98a0'); b.box(2.6, 6, 2, s * 12.3, 3.5, 3.6, '#17191d'); for (let i = 0; i < 3; i++) b.cyl(0.75, 0.1, s * 12.3, 1.7 + i * 1.8, 4.65, '#50565c', { rx: Math.PI / 2, seg: 12 }); } for (let i = 0; i < 9; i++) b.ball(0.38, -8.8 + i * 2.2, 9.5, 4.9, ['#ff6a3d', '#ffd24a', '#49c6e5', '#ff7bac'][i % 4], { glow: 4 }); b.torus(2.6, 0.3, 0, 5.4, -4.2, '#ffb52e', { glow: 3, seg: 28 }).box(1.9, 2.4, 0.2, 0, 5.2, -4.2, '#ffcf5a', { glow: 3 }).box(2.1, 0.6, 0.24, 0, 6.6, -4.2, '#fff6dc', { glow: 3 }).pop();
  // Zelte und Buden
  const TC = ['#e4572e', '#f5b700', '#1c6e8c', '#3a7d44', '#ff8fab'];
  for (let i = 0; i < 11; i++) { const [x, y, z, r] = pl(13 + i * 2.35 + (i > 8 ? 26 : 0), 9 + (i % 3) * 5), c = TC[i % 5]; b.push(x, y, z, r).box(4.4, 2.6, 3.6, 0, 1.2, 0, '#fff1d6', { glow: 0.12 }).box(3.6, 1.1, 0.1, 0, 1.7, 1.83, '#ffc261', { glow: 2 }).box(4.8, 0.14, 1.1, 0, 1.05, 2.2, '#a8703f').add(geo('tent', () => new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).toNonIndexed()), 3.9, 2.4, 3.3, 0, 3.7, 0, c, { top: '#fff6dc' }).cyl(0.04, 1, 0, 5.2, 0, '#fff', { seg: 4 }).pop(); }
  { const [x, y, z, r] = pl(56, 24); b.push(x, y, z, r); b.box(18, 3.4, 26, 0, 1.6, 0, '#fff1d6', { glow: 0.2 }).prism(20, 5.4, 27, 0, 3.3, 0, '#f2e4c2'); for (let i = 0; i < 7; i += 2) b.prism(20.15, 5.5, 2, 0, 3.3, -12 + i * 4, '#1c6e8c'); b.box(9, 2.9, 0.2, 0, 1.5, 13.05, '#ffc261', { glow: 1.6 }).pop(); }
  // Riesenrad: Gestell statisch
  const [fx, fy, fz, fr] = pl(25, 24), FR = 15, FY = 18; b.push(fx, fy, fz, fr); for (const s of [-1, 1]) for (const e of [-1, 1]) b.rod([e * 8, 0, s * 2.6], [0, FY, s * 1.7], 0.38, '#fff6dc', { seg: 6 }); b.cyl(0.9, 4.4, 0, FY, 0, '#e4572e', { rx: Math.PI / 2 }).box(18, 0.8, 8, 0, 0.2, 0, '#a8703f').box(3, 2.6, 2.4, 6.6, 1.6, 4, '#e4572e').box(2, 1, 0.1, 6.6, 1.9, 5.23, '#ffd890', { glow: 2 }).pop();
  const wh = new Builder(); for (const s of [-1.2, 1.2]) { wh.torus(FR, 0.16, 0, 0, s, '#e4572e', { seg: 48, tube: 4 }).torus(FR * 0.62, 0.1, 0, 0, s, '#fff6dc', { seg: 36, tube: 4 }); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832; wh.rod([0, 0, s], [Math.cos(a) * FR, Math.sin(a) * FR, s], 0.08, '#fff6dc', { seg: 4 }); wh.rod([Math.cos(a) * FR, Math.sin(a) * FR, -1.2], [Math.cos(a) * FR, Math.sin(a) * FR, 1.2], 0.07, '#fff6dc', { seg: 3 }); } } for (let i = 0; i < 56; i++) { const a = i / 56 * 6.2832; wh.ball(0.24, Math.cos(a) * FR, Math.sin(a) * FR, 1.4, i % 2 ? '#ffd24a' : '#ff8a5a', { glow: 3.6, det: 0 }).ball(0.24, Math.cos(a) * FR, Math.sin(a) * FR, -1.4, i % 2 ? '#ffd24a' : '#ff8a5a', { glow: 3.6, det: 0 }); if (i % 2) wh.ball(0.17, Math.cos(a) * FR * 0.62, Math.sin(a) * FR * 0.62, 1.35, '#fff0b8', { glow: 3.2, det: 0 }); }
  const wheel = wh.mesh(mats.solid); wheel.position.set(fx, fy + FY, fz); wheel.rotation.order = 'YXZ'; wheel.rotation.y = fr; L.grp.add(wheel);
  const gb = new Builder(); gb.cyl(1.05, 0.9, 0, -1.7, 0, '#ffffff', { seg: 8, taper: 1.15 }).cone(1.45, 0.8, 0, 0.15, 0, '#ffffff', { seg: 8 }).cyl(0.06, 1.6, 0, -0.7, 0, '#dddddd', { seg: 4 }).ball(0.2, 0, -0.5, 0, '#ffe2a0', { glow: 3 }); const gon = new THREE.InstancedMesh(gb.build(), mats.solid, 14); gon.frustumCulled = false; for (let i = 0; i < 14; i++) gon.setColorAt(i, COL.set(TC[i % 5])); L.grp.add(gon);
  // Lichterketten, Laternenmasten, Steg
  for (let i = 0; i < 15; i++) { const p = pl(10 + i * 3.7, 3.5), q = pl(10 + (i + 1) * 3.7, 3.5); b.cyl(0.1, 5, p[0], p[1] + 2.5, p[2], '#6b4325', { seg: 5 }); for (let k = 0; k < 7; k++) { const u = k / 7; b.ball(0.2, lerp(p[0], q[0], u), lerp(p[1], q[1], u) + 5 - 3.4 * u * (1 - u), lerp(p[2], q[2], u), ['#ffcf6b', '#ff8a5a', '#ffe9b8'][(i + k) % 3], { glow: 3.2, det: 0 }); } }
  { const [x, z] = L.at(33, 2), r = Math.atan2(-x, 16 - z); jetty(b, x, z, r, 26, 3); for (let i = 0; i < 4; i++) for (const e of [-1, 1]) yacht(b, x + Math.sin(r) * (6 + i * 6) + Math.cos(r) * e * 5, z + Math.cos(r) * (6 + i * 6) - Math.sin(r) * e * 5, r + e * Math.PI / 2 + Math.PI, 0.9, TC[(i + (e > 0 ? 2 : 0)) % 5], i % 2 === 0); }
  L.grp.add(b.mesh(mats.solid));
  // Publikum
  const pb = new Builder(); pb.cyl(0.3, 1.1, 0, 0.75, 0, '#ffffff', { seg: 6, taper: 0.75 }).ball(0.23, 0, 1.55, 0, '#ffd9b8', { det: 0 }).rod([0.25, 1.1, 0], [0.42, 1.8, 0.1], 0.08, '#ffd9b8', { seg: 3 }).cyl(0.07, 0.2, 0.42, 1.92, 0.1, '#f5b700', { seg: 5 }); const pg = pb.build(); const N = 170, crowd = new THREE.InstancedMesh(pg, mats.solid, N), cp = []; for (let i = 0; i < N; i++) { const [x, y, z, r] = i < 120 ? pl(43 + (R() - 0.5) * 12, 5 + R() * 9) : pl(12 + R() * 26, 4 + R() * 4); cp.push([x, y, z, r + Math.PI + (R() - 0.5)]); crowd.setColorAt(i, COL.set(TC[(R() * 5) | 0]).lerp(C('#ffffff'), R() * 0.4)); } crowd.userData.noRefl = true; crowd.frustumCulled = false; crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage); L.grp.add(crowd);
  // Schwimmlaternen
  const lb = new Builder(); lb.cyl(0.32, 0.08, 0, 0.08, 0, '#a8703f', { seg: 6 }).cyl(0.24, 0.5, 0, 0.36, 0, '#ff9b45', { seg: 6, taper: 1.15, glow: 1.7, top: '#ffe2a0' }); const lan = []; for (let i = 0; i < 130; i++) { const a = -75 + R() * 150, r = 58 + Math.pow(R(), 1.6) * 90; const x = Math.sin(a * D2R) * r, z = 16 + Math.cos(a * D2R) * r; if (r < L.rad(a) - 6 && (Math.abs(x) > 53 || z > 70)) lan.push({ x, z, y: W, r: R() * 6, s: 1.1 + R() * 0.5 }); } G.delete('lantern'); scatter(L.grp, mats.float, 'lantern', () => lb.build(), lan, L.height);
  // Scheinwerfer
  const bb = new Builder(); const bc = ['#ff7a3d', '#ffd24a', '#49c6e5', '#ff7bac']; for (let i = 0; i < 4; i++) { bb.push(-7.5 + i * 5, 10.6, 3, 0, 1, -0.35 + (i % 2) * 0.3, (i - 1.5) * 0.22).add(geo('beam', () => { const g = new THREE.ConeGeometry(1, 1, 14, 6, true).rotateX(Math.PI).translate(0, 0.5, 0).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(Math.pow(1 - p.getY(i), 1.4) * 1.6, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }), 5, 60, 5, 0, 0, 0, bc[i]).pop(); } const beams = new THREE.Mesh(bb.build(), mats.beam); beams.position.set(sx, sy, sz); beams.rotation.y = sr; beams.renderOrder = 3; beams.frustumCulled = false; L.grp.add(beams);
  board(atlas, 'seefest', 'SEEFEST', '#7b2d3b', '#ffd98a'); const signs = []; { const g = atlas.quad('seefest', 9, 1.9, 0, 11.7, 5.4); g.rotateY(sr); g.translate(sx, sy, sz); signs.push(g); }
  const bu = birds(L.grp, mats, wave, [[-56, 40, 3, 0.1], [57, 20, 3, 0.1]], [[-46, 76, 6, 0.05], [-43, 78, 6, 0.05]]), sb = sailboats(L.grp, mats, wave, [[-60, 120, 1, 0.1, 80, 1.3], [-130, 170, 1, 0.2, 90, 1.3], [-30, 180, 1, 0, 90, 1.3], [-170, 90, 0.4, 1, 90, 1.3], [110, 20, 0.3, 1, 60, 1.2], [-90, -40, 0.4, 1, 80, 1.2]]);
  return { L, signs, update(dt, t) {
    bu(t); sb(t); const a0 = t * 0.12; wheel.rotation.z = a0; const c = Math.cos(fr), s = Math.sin(fr); for (let i = 0; i < 14; i++) { const a = a0 + i / 14 * 6.2832, u = Math.cos(a) * FR; setM(gon, i, fx + c * u, fy + FY + Math.sin(a) * FR, fz - s * u, fr); } gon.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < N; i++) { const p = cp[i]; setM(crowd, i, p[0], p[1] + Math.abs(Math.sin(t * 5.2 + i * 1.7)) * 0.22, p[2], p[3]); } crowd.instanceMatrix.needsUpdate = true; beams.rotation.z = Math.sin(t * 0.5) * 0.14; beams.rotation.x = Math.sin(t * 0.37) * 0.1;
  } };
}
// ---- Akt 5: Mond über der Müritz. Eine Scheibe See ist mitgekommen. ----
function moon(U, mats, atlas) {
  const grp = new THREE.Group(), R = rng(505);
  // Wasserlinse unter der Scheibe
  const pts = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * (DISC.r - 0.5), W - 0.15 - Math.cos(a) * 17)); }
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: 'varying vec3 vN,vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vN,vW; uniform float uTime; uniform sampler2D uNoise; uniform vec3 uDeep,uShallow,uSunCol; ${GLSL_SKY} void main(){ vec3 V=normalize(cameraPosition-vW); vec3 n=normalize(vN); if(dot(n,V)<0.) n=-n; float f=pow(1.-max(dot(n,V),0.),2.2); vec2 u=vW.xz*.021; float c1=texture2D(uNoise,u+vec2(0.,uTime*.01)).r,c2=texture2D(uNoise,u*1.7-vec2(uTime*.006,0.)).r; float ca=smoothstep(.09,.0,abs(c1-c2)); vec3 c=mix(uDeep*1.15,uShallow*1.2,clamp((vW.y+17.)/17.,0.,1.)*.75); c+=vec3(.25,.75,.8)*ca*.5+uShallow*f*1.3+vec3(1.,.72,.35)*f*f*.45*max(dot(n,uSunDir)+.4,0.); if(uUnder>.5) c=uUnderCol*(.7+ca*.8); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); bowl.position.z = DISC.z; bowl.frustumCulled = false; grp.add(bowl);
  // Erde: Seenplatte bei Nacht, Atmosphärenrand
  const er = 700, ec = new THREE.Vector3(120, -560, 830);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(er, 96, 64), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vN,vW; void main(){ vN=normalize(normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vN,vW; uniform sampler2D uNoise; uniform float uTime; ${GLSL_SKY} void main(){ vec3 n=normalize(vN),V=normalize(cameraPosition-vW); vec2 u=n.xz*3.4+n.y*vec2(.4,.2); float h=texture2D(uNoise,u*.55).r*.6+texture2D(uNoise,u*1.7+.3).r*.28+texture2D(uNoise,u*5.).a*.12; float lake=smoothstep(.485,.455,h); vec3 land=mix(vec3(.030,.085,.050),vec3(.10,.15,.065),texture2D(uNoise,u*3.1).r); vec3 wat=mix(vec3(.02,.20,.30),vec3(.10,.55,.62),smoothstep(.47,.36,h)); vec3 c=mix(land,wat*1.15,lake); float shore=smoothstep(.02,.0,abs(h-.475)); c+=vec3(1.,.62,.22)*shore*.30;
      float ct=texture2D(uNoise,u*2.3+.17).r; vec2 g=u*46.; vec2 id=floor(g); float hs=fract(sin(dot(id,vec2(12.9,78.2)))*43758.5); float dt=smoothstep(.30,.0,length(fract(g)-.5)); c+=vec3(1.,.66,.28)*dt*step(.62,hs)*smoothstep(.52,.66,ct)*(1.-lake)*2.6;
      float cl=smoothstep(.55,.75,texture2D(uNoise,u*.8+vec2(uTime*.0012,.4)).r*.7+texture2D(uNoise,u*2.9+.6).a*.3); c=mix(c,vec3(.34,.42,.55),cl*.6); float day=smoothstep(-.1,.9,dot(n,uSunDir)); c*=.65+day*1.5; float rim=pow(max(1.-max(dot(n,V),0.),0.),3.); c+=vec3(.20,.62,1.)*rim*1.25+vec3(1.,.6,.3)*pow(rim,3.)*.6; gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); earth.position.copy(ec); grp.add(earth);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(er * 1.045, 96, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'varying vec3 vN,vW; void main(){ vN=normalize(normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `varying vec3 vN,vW; uniform float uUnder; void main(){ float f=max(-dot(normalize(vN),normalize(cameraPosition-vW)),0.); f=clamp(f/.30,0.,1.); gl_FragColor=vec4(vec3(.16,.52,1.)*pow(f,2.4)*1.1*(1.-uUnder),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); halo.position.copy(ec); halo.renderOrder = -5; grp.add(halo);
  // Riesiger Mond mit echten Kratern
  const craters = (list, x, y, z) => { let h = 0; for (const c of list) { const d = Math.acos(Math.min(1, x * c[0] + y * c[1] + z * c[2])) / c[3]; if (d < 1.5) h += c[3] * (d < 1 ? (Math.max(d * d, 0.35) - 1) * 0.22 : 0) + c[3] * 0.055 * Math.exp(-Math.pow((d - 1.02) * 5, 2)); } return h; };
  const mk = (n, a, b) => { const l = []; for (let i = 0; i < n; i++) { const u = R() * 2 - 1, p = R() * 6.2832, s = Math.sqrt(1 - u * u); l.push([Math.cos(p) * s, u, Math.sin(p) * s, a + Math.pow(R(), 3) * b]); } return l; };
  const lump = (g, list, amp, c0, c1, c2, seed) => { const p = g.attributes.position, col = [], gl = [], a = C(c0), b = C(c1), d = C(c2), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i).normalize(); const h = craters(list, P.x, P.y, P.z), n = fbm(P.x * 1.1 + seed + P.z * 0.6, P.y * 1.1 + P.z * 1.3 + seed), m = fbm(P.x * 5 + seed, P.y * 5 + P.z * 6); const f = 1 + h + (n - 0.5) * amp + (m - 0.5) * amp * 0.15; c.copy(b).lerp(a, smooth(0.42, 0.6, n)).multiplyScalar(0.86 + m * 0.3).lerp(d, smooth(0.0, 0.03, h) * 0.8).multiplyScalar(h < -0.004 ? 0.74 : 1); col.push(c.r, c.g, c.b); gl.push(0.1); p.setXYZ(i, P.x * f, P.y * f, P.z * f); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(gl, 1)); g.computeVertexNormals(); return g; };
  const sph = (w, h) => { const g = new THREE.SphereGeometry(1, w, h); return g; };
  const mn = new THREE.Mesh(lump(sph(150, 90), mk(130, 0.055, 0.2), 0.012, '#fbeecb', '#a3957f', '#fffaf0', 4), matte(U, { rough: 1 })); mn.scale.setScalar(250); mn.position.set(-560, 250, 330); mn.rotation.set(0.3, 0.6, 0.2); grp.add(mn);
  // Schwebende Kraterbrocken; einige tragen ein Stück Mecklenburg
  const rk = lump(sph(28, 20), mk(11, 0.3, 0.35), 0.45, '#d9c9ab', '#8f8074', '#fff4e0', 9), RL = [[-66, 7, 62, 11], [74, 12, 40, 13], [58, -7, 92, 9], [-86, 24, 8, 15], [-50, 27, 104, 7], [30, 33, 128, 9], [96, 32, -10, 12], [-72, -12, -36, 13], [40, 22, -84, 10], [-26, 30, -96, 8], [0, -10, 112, 6], [-96, -4, 60, 7]];
  const SC = 1.46, oz = (z) => DISC.z + (z - 14) * SC; // Brocken und Inseln stehen außerhalb der Scheibe
  const rocks = new THREE.InstancedMesh(rk, matte(U, { rough: 1 }), RL.length); rocks.frustumCulled = false; rocks.castShadow = false; grp.add(rocks);
  const ib = new Builder(); const isl = (x, y, z, r, f) => { ib.push(x * SC, y, oz(z)).ball(r, 0, 0, 0, '#5f8238', { sy: 0.16, det: 2 }); for (let i = 0; i < 16; i++) { const a = i * 2.4, q = r * Math.sqrt(i / 16) * 0.92; blob(ib, r * (0.07 + (i % 4) * 0.02), Math.cos(a) * q, r * 0.16 * Math.sqrt(1 - (q / r) ** 2) + 0.05, Math.sin(a) * q, '#3c6228', '#8aa945', { det: 0, sy: 0.7 }); } for (let i = 0; i < 9; i++) { const a = i * 2.4, q = i ? r * (0.3 + (i % 3) * 0.17) : 0, k = i ? 0.42 - (i % 3) * 0.07 : 0.72; ib.cone(r * k, r * (i ? 0.75 - (i % 3) * 0.16 : 1.5), Math.cos(a) * q, -r * (i ? 0.4 - (i % 3) * 0.08 : 0.74), Math.sin(a) * q, '#8a6a4c', { rx: Math.PI, ry: i, seg: 6, top: i % 2 ? '#5b4334' : '#6b5040' }); } ib.ball(r * 0.97, 0, -0.35, 0, '#7b5a3e', { sy: 0.2, det: 2 }); f(r); ib.pop(); }; const T = [];
  isl(56, 9, 70, 8, () => { boathouseLand(ib, 0, 1.2, 0, 2.6); }); isl(-52, 13, 78, 7, () => { house(ib, 0, 1.1, 0, 2.2, { w: 5, d: 6, h: 2.4, rh: 2.6 }); }); isl(-74, 5, 30, 6, () => {}); isl(70, 20, 6, 5.5, () => {}); isl(22, 17, 108, 6, () => {}); isl(-60, 12, -52, 7, () => {}); isl(52, 10, -56, 7, () => {});
  for (const [x, y, z, r] of [[56, 9, 70, 8], [-52, 13, 78, 7], [-74, 5, 30, 6], [70, 20, 6, 5.5], [22, 17, 108, 6], [-60, 12, -52, 7], [52, 10, -56, 7]]) for (let i = 0; i < 5; i++) { const a = R() * 6.28, q = r * (0.45 + R() * 0.35); T.push({ x: x * SC + Math.cos(a) * q, z: oz(z) + Math.sin(a) * q, y: y + 0.6, k: ['pine', 'spruce', 'birch'][i % 3], r: R() * 6, s: 0.55 + R() * 0.35 }); }
  const im = ib.mesh(mats.solid); grp.add(im); const hmap = new Map(T.map((t) => [t.x + ',' + t.z, t.y])); forest(grp, mats, (x, z) => hmap.get(x + ',' + z) ?? 0, T, 200);
  // Wassertropfen
  const DN = 110, dg = new THREE.IcosahedronGeometry(1, 2); { const n = dg.attributes.position.count; dg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); dg.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(n).fill(0.35), 1)); }
  const drops = new THREE.InstancedMesh(dg, mats.gloss, DN), dp = []; drops.frustumCulled = false; for (let i = 0; i < DN; i++) { const a = R() * 6.28, r = 48 + R() * 72; dp.push([Math.sin(a) * r, (r < 98 ? 8 : -5) + R() * R() * 32, DISC.z + Math.cos(a) * r, 0.14 + Math.pow(R(), 4) * 1.7, R() * 9]); drops.setColorAt(i, COL.set('#4fb7c9').lerp(C('#bff2ee'), R() * 0.7)); } drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grp.add(drops);
  const tex = new THREE.DataTexture(new Uint16Array(4).fill(THREE.DataUtils.toHalfFloat(9000)), 4, 1, THREE.RedFormat, THREE.HalfFloatType); tex.needsUpdate = true;
  const L = { grp, height: () => 0, tex, apply() { U.uShore.value = tex; U.uShoreC.value = DISC.z; for (const v of U.uIsles.value) v.set(0, 0, -1, 0); } };
  return { L, signs: [], update(dt, t) {
    for (let i = 0; i < DN; i++) { const d = dp[i], k = d[3] * (1 + Math.sin(t * 1.9 + d[4]) * 0.09); setM(drops, i, d[0] + Math.sin(t * 0.13 + d[4]) * 1.4, d[1] + Math.sin(t * 0.21 + d[4] * 2) * 1.6, d[2], t * 0.2 + d[4], k, d[3] * (1 - Math.sin(t * 1.9 + d[4]) * 0.13)); } drops.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < RL.length; i++) { const r = RL[i]; setM(rocks, i, r[0] * SC, r[1] + Math.sin(t * 0.15 + i) * 1.2, oz(r[2]), i * 1.7 + t * 0.02, r[3] * 1.2, r[3], i * 0.8); } rocks.instanceMatrix.needsUpdate = true; mn.rotation.y = 0.6 + t * 0.002;
  } };
}
function boathouseLand(b, x, y, z, ry) { b.push(x, y - W, z, ry, 0.9); boathouse(b, 0, 0, 0, '#9c3f2b', '#5d5148', 7); b.pop(); }

const BUILD = [mirow, priepert, rechlin, mueritz, moon];
export function buildScene(act, U, mats, atlas, wave) { const s = BUILD[act - 1](U, mats, atlas, wave); return { act, spots: s.L.spots || { reeds: [], lilies: [] }, group: s.L.grp, signs: s.signs, apply: s.L.apply, update: s.update, dispose() { disposeInst(s.L.grp); s.L.tex.dispose(); } }; }
function disposeInst(g) { g.traverse((c) => { if (c.isInstancedMesh) { c.dispose(); } if (c.geometry && !c.userData.shared) c.geometry.dispose(); }); }
export { disposeTree };
