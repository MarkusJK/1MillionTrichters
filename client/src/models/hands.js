// Cartoon-Handschuhe: dicke Kapseln weich verschmolzen (Distanzfeld) und einmalig zu glatten Netzen vernetzt.
// Dadurch gibt es keine Einzelteile, die schweben oder sich schneiden. Rechte Hand; linke = gespiegelt (q=-1).
import * as THREE from 'three';
import { Geo, PAL as C } from './kit.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos;
export const GLOVE = '#fff4df', SEAM = '#8b7a6a';
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// Kapsel mit Radiusverlauf: [ax,ay,az,ra,bx,by,bz,rb]
const cap = (c, x, y, z) => { const dx = c[4] - c[0], dy = c[5] - c[1], dz = c[6] - c[2], px = x - c[0], py = y - c[1], pz = z - c[2]; let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - (c[3] + (c[7] - c[3]) * t); };
const chain = (p) => p.slice(1).map((b, i) => [...p[i], ...b]);

/** Pose → {palm:[Kapseln], fingers:[[Kapseln]..], thumb:[Kapseln], wrist:[x,y,z], back:[[Punkte]..]} */
function gripPose(R) {
  const F = R + 0.0165, fingers = [];
  for (let i = 0; i < 3; i++) { const y = 0.0315 - i * 0.0315, end = 3.75 - i * 0.12, p = []; for (let k = 0; k <= 7; k++) { const u = k / 7, a = -0.35 + (end + 0.35) * u, r = F + 0.008 * Math.exp(-((a - 0.45) ** 2) * 3); p.push([cos(a) * r, y - 0.002 * u, -sin(a) * r, k === 1 || k === 2 ? 0.0205 : 0.0188 - 0.0012 * u]); } fingers.push(chain(p)); }
  const x = F + 0.011; return {
    palm: [[x, 0.03, 0.002, 0.024, x, -0.03, 0.002, 0.024], [x + 0.001, 0.022, 0.024, 0.026, x + 0.003, -0.026, 0.026, 0.026], [x + 0.002, 0, 0.028, 0.032, x + 0.008, -0.006, 0.066, 0.029]], fingers,
    thumb: chain([[x - 0.004, 0.008, 0.036, 0.024], [R * 0.75 + 0.008, 0.03, R + 0.032, 0.0215], [R * 0.1, 0.041, R + 0.029, 0.0195], [-R * 0.55 - 0.012, 0.043, R + 0.019, 0.0185]]), wrist: [x + 0.009, -0.007, 0.07],
    back: [-1, 0, 1].map((i) => [[0.09, 0.0315 * -i * 0.8, -0.004], [0.09, 0.0315 * -i * 0.66, 0.026]]), dir: [-1, 0, 0] };
}
const flat = (curl) => { // Handfläche unten, Finger nach -z, Daumen links (-x)
  const fingers = [-1, 0, 1].map((i) => { const x = i * 0.032, l = i ? 0.94 : 1.06; const P = curl > 0.9 ? [[x, 0.002, -0.03, 0.021], [x, 0.004, -0.058, 0.0205], [x * 0.97, -0.02, -0.071, 0.019], [x * 0.95, -0.04, -0.056, 0.0185], [x * 0.95, -0.043, -0.034, 0.0175]] : [[x, 0.002, -0.028, 0.021], [x * 1.08, 0.003 - curl * 0.004, -0.028 - 0.036 * l, 0.0198], [x * 1.13, -0.006 - curl * 0.03, -0.028 - (0.066 - curl * 0.012) * l, 0.0188], [x * 1.14, -0.018 - curl * 0.055, -0.028 - (0.088 - curl * 0.034) * l, 0.0175]]; return chain(P); });
  return { palm: [[-0.026, 0, -0.024, 0.024, -0.02, 0, 0.034, 0.024], [0, 0.003, -0.024, 0.026, 0, 0.002, 0.036, 0.027], [0.026, 0, -0.024, 0.024, 0.02, 0, 0.034, 0.024], [0, 0, 0.03, 0.03, 0, 0, 0.074, 0.028]], fingers,
    thumb: curl > 0.9 ? chain([[-0.026, -0.006, 0.02, 0.023], [-0.052, -0.02, -0.004, 0.0205], [-0.045, -0.036, -0.036, 0.0195], [-0.012, -0.045, -0.058, 0.0185]]) : chain([[-0.026, -0.004, 0.02, 0.023], [-0.058, -0.012 - curl * 0.01, 0.0, 0.0205], [-0.072, -0.018 - curl * 0.024, -0.03, 0.0185]]),
    wrist: [0, 0, 0.078], back: [-1, 0, 1].map((i) => [[i * 0.024, 0.09, -0.012], [i * 0.019, 0.09, 0.02]]), dir: [0, -1, 0] };
};
const POSES = { open: () => flat(0.12), reach: () => flat(0.42), fist: () => flat(1), soft: () => flat(0.72) };

function field(P) {
  const k = 0.016; return (x, y, z) => { let dp = 9; for (const c of P.palm) dp = dp === 9 ? cap(c, x, y, z) : smin(dp, cap(c, x, y, z), 0.022); let df = 9; for (const f of P.fingers) { let d = 9; for (const c of f) { const e = cap(c, x, y, z); if (e < d) d = e; } df = df === 9 ? d : smin(df, d, 0.0045); } let dt = 9; for (const c of P.thumb) { const e = cap(c, x, y, z); if (e < dt) dt = e; } return Math.min(smin(dp, df, k), smin(dp, dt, 0.02)); };
}
/** Surface Nets: glattes, zusammenhängendes Netz mit Normalen und Faltenschatten */
function mesh(f, box, h) {
  const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1, nz = Math.ceil((z1 - z0) / h) + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[id(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  const V = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], col = [], idx = [], e = h * 0.4;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0, m = 0; for (let c = 0; c < 8; c++) if (D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))] < 0) m |= 1 << c; if (!m || m === 255) continue;
    for (let a = 0; a < 3; a++) for (let c = 0; c < 8; c++) { if (c >> a & 1) continue; const c2 = c | 1 << a; if ((m >> c & 1) === (m >> c2 & 1)) continue; const A = D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))], B = D[id(i + (c2 & 1), j + (c2 >> 1 & 1), k + (c2 >> 2))], t = A / (A - B); sx += (c & 1) + (a === 0 ? t : 0); sy += (c >> 1 & 1) + (a === 1 ? t : 0); sz += (c >> 2) + (a === 2 ? t : 0); n++; }
    let x = x0 + (i + sx / n) * h, y = y0 + (j + sy / n) * h, z = z0 + (k + sz / n) * h, gx, gy, gz; for (let r = 0; r < 2; r++) { gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; const d = f(x, y, z); x -= gx * d; y -= gy * d; z -= gz * d; }
    let ao = 0; for (const s of [0.005, 0.012, 0.022]) ao += Math.max(0, s - f(x + gx * s, y + gy * s, z + gz * s)) / s; ao = Math.max(0.42, 1 - ao * 0.36);
    V[id(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz); col.push(ao, ao * (0.9 + 0.1 * ao), ao * (0.8 + 0.2 * ao));
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[id(i, j, k)] < 0; if (s !== D[id(i + 1, j, k)] < 0) quad(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[id(i, j, k)], V[id(i, j - 1, k)], s); if (s !== D[id(i, j + 1, k)] < 0) quad(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[id(i, j, k)], V[id(i, j, k - 1)], s); if (s !== D[id(i, j, k + 1)] < 0) quad(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[id(i, j, k)], V[id(i - 1, j, k)], s); }
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('color', F(col, 3)); g.setAttribute('uv', F(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
const cache = new Map();
function pose(key) { let c = cache.get(key); if (c) return c; const P = typeof key === 'number' ? gripPose(key) : POSES[key](), f = field(P), b = [9, 9, 9, -9, -9, -9]; for (const c of [...P.palm, ...P.fingers.flat(), ...P.thumb]) for (const o of [0, 4]) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], c[o + a] - c[o + 3] - 0.008); b[a + 3] = Math.max(b[a + 3], c[o + a] + c[o + 3] + 0.008); }
  // Nähte auf dem Handrücken liegen exakt auf der Oberfläche
  const seams = P.back.map(([a, c]) => { const pts = []; for (let i = 0; i <= 4; i++) { const p = [0, 1, 2].map((j) => a[j] + (c[j] - a[j]) * i / 4); for (let s = 0; s < 40; s++) { const d = f(...p); if (d < 0.0004) break; for (let j = 0; j < 3; j++) p[j] += P.dir[j] * d * 0.8; } pts.push(p); } return pts; });
  c = { P, f, b, seams, hi: null, lo: null }; cache.set(key, c); return c; }
/** Hand in Geo einsetzen. key: Griffradius (Zahl, Zylinder entlang y) oder 'open'|'reach'|'fist'. q=-1 linke Hand. Liefert Handgelenk in Teilkoordinaten */
export function hand(g, key, q = 1, { low = false, color = GLOVE, seams = true } = {}) {
  const c = pose(key), k = low ? 'lo' : 'hi'; c[k] ||= mesh(c.f, c.b, low ? 0.0105 : 0.0046); g.stack.push(g.base.clone()); if (q < 0) g.base.multiply(FLIP);
  g.add(c[k].clone(), 0, 0, 0, color, { m: 'glove', vc: true }); if (seams && !low) for (const s of c.seams) { g.tube(s, 0.0021, SEAM, { n: 6, seg: 6, m: 'matte' }); for (const e of [s[0], s[4]]) g.ball(0.0021, ...e, SEAM, { seg: 6, segV: 4, m: 'matte' }); }
  g.base = g.stack.pop(); const w = c.P.wrist; return [w[0] * q, w[1], w[2]];
}
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
/** Unterarm: Ursprung = Handgelenk, Ellbogen Richtung -y. Stulpe und Band in Crewfarbe */
export function forearm(col, skin = C.skin) {
  const g = new Geo(), dk = '#' + new THREE.Color(col).multiplyScalar(0.62).getHexString();
  const L = (p, c, m, seg) => g.lathe(p.reverse(), 0, 0, 0, c, { seg, m });
  L([[0, 0.028], [0.018, 0.024], [0.028, 0.012], [0.031, -0.004], [0.0375, -0.024], [0.041, -0.032]], GLOVE, 'glove', 24);
  L([[0.036, -0.026], [0.0475, -0.029], [0.0525, -0.036], [0.0535, -0.05], [0.051, -0.062], [0.044, -0.067], [0.036, -0.064]], col, 'matte', 26); g.tor(0.0532, 0.0026, 0, -0.0465, 0, C.foam, { seg: 26, segT: 5, m: 'matte' });
  L([[0.036, -0.062], [0.041, -0.066], [0.0405, -0.074]], dk, 'matte', 22); L([[0.0385, -0.066], [0.0415, -0.09], [0.047, -0.13], [0.0545, -0.18], [0.061, -0.25], [0.074, -0.55]], skin, 'matte', 24);
  return g.build({ ao: 0 });
}
