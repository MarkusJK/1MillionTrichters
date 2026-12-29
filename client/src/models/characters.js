// Crew: starres Skinning (1 Draw Call je Figur), acht Urlaubs-Outfits, prozedurale Animation, Namensschild, Sprechblase.
import * as THREE from 'three';
import { CREW, WATER_Y } from '../../../shared/defs.js';
import { Geo, PAL as C, solidMat, lerpAngle, clamp, smooth, each } from './kit.js';
import { canGeo } from './items.js';
import { TOOLS } from '../../../shared/defs.js';
import { hand, GLOVE } from './hands.js';
import { TOOLDEF } from './props.js';

const PI = Math.PI, sin = Math.sin, cos = Math.cos;
// Knochen: [Elternteil, x,y,z] in Bindepose (absolut)
const BONES = [[-1, 0, 0.76, 0], [0, 0, 0.8, 0], [1, 0, 1.3, 0], [1, 0.27, 1.2, 0], [3, 0.31, 0.95, 0], [1, -0.27, 1.2, 0], [5, -0.31, 0.95, 0], [0, 0.12, 0.74, 0], [7, 0.13, 0.42, 0], [0, -0.12, 0.74, 0], [9, -0.13, 0.42, 0], [1, 0, 1.7, 0.27], [1, 0, 0.98, 0.42],
  /* 13 Harpune, 14 zweiter Trichter, 15 Trichterhelm, 16 Hut */ [1, 0, 1.12, 0.4], [1, 0, 1.7, 0.27], [2, 0, 1.56, 0], [2, 0, 1.56, 0]];
const SKINS = ['#f0b88f', '#e8a878', '#f3c29c', '#dd9c6c', '#efb083', '#f2bd98', '#e3a274', '#f1b78e'];
const LOOK = { // w=Breite, b=Bauch, Haar/Kopf/Extra
  erik: { w: 0.92, b: 0.0, hair: '#6b4424', cut: 'tuft', top: 'tank', topC: '#fff6dc', hat: 'captain' },
  sebastian: { w: 1.24, b: 0.06, hair: '#4a3020', cut: 'short', top: 'vest', topC: '#ff8a1e', hat: 'none' },
  max: { w: 1.08, b: 0.16, hair: '#b9803c', cut: 'short', hat: 'straw', shades: 1 },
  markus: { w: 1.0, b: 0.03, hair: '#3a2a20', cut: 'short', top: 'shirt', topC: '#3a7d44', hat: 'bucket' },
  richard: { w: 1.12, b: 0.1, hair: '#8a5a30', cut: 'short', top: 'tank', topC: '#c1121f', hat: 'beer', shades: 1, stache: 1 },
  plinski: { w: 0.98, b: 0.04, hair: '#2d2430', cut: 'long', top: 'robe', topC: '#7b2d8b', hat: 'none', shades: 2 },
  franz: { w: 1.0, b: 0.08, hair: '#caa45a', cut: 'short', hat: 'chef', apron: 1 },
  paul: { w: 0.98, b: 0, hair: '#7a5230', cut: 'tuft', top: 'tank', topC: '#ff8fab', hat: 'band' },
};
function crewGeo(id) {
  const k = CREW.findIndex((c) => c.id === id), col = CREW[k].color, L = LOOK[id], sk = SKINS[k], g = new Geo(), W = L.w, S = { m: 'matte' };
  const dk = '#' + new THREE.Color(col).multiplyScalar(0.55).getHexString();
  // Rumpf
  g.setBone(1); g.lathe([[0, 0], [0.17, 0.01], [0.195, 0.1], [0.2 + L.b * 0.35, 0.22], [0.225, 0.36], [0.2, 0.47], [0.1, 0.54], [0.075, 0.6], [0, 0.6]], 0, 0.76, 0, sk, { s: [1.12 * W, 1, 0.8], seg: 14, ...S });
  if (L.b && !L.top) g.ball(0.2 + L.b * 0.35, 0, 0.99, L.b * 0.4, sk, { s: [1.08 * W, 0.98, 0.95], ...S }); if (!L.top) { for (const x of [-1, 1]) g.ico(0.016, x * 0.1, 1.17, 0.165, '#c9785a', { d: 0 }); g.ico(0.014, 0, 0.95, 0.24 + L.b * 0.55, '#c9785a', { d: 0 }); }
  const shirt = (c, y0, r0, open) => g.lathe([[r0, y0 - 0.76], [0.225, 0.2], [0.245, 0.36], [0.218, 0.475], [0.12, 0.55]], 0, 0.76, 0, c, { s: [1.13 * W, 1, 0.86], seg: 16, ...S });
  if (L.top === 'tank') { shirt(L.topC, 0.84, 0.215 + L.b * 0.3); if (L.b) g.ball(0.215 + L.b * 0.35, 0, 0.99, L.b * 0.4, L.topC, { s: [1.08 * W, 0.98, 0.95], ...S }); g.label('star', 0.17, 0.17, 0, 1.12, L.b ? 0.262 : 0.222, { r: [L.b ? -0.35 : -0.1, 0, 0] }); }
  if (L.top === 'vest') { g.box(0.23 * W, 0.42, 0.2, 0.135, 0.86, 0.12, L.topC, { b: 0.05 }); g.box(0.23 * W, 0.42, 0.2, -0.135, 0.86, 0.12, L.topC, { b: 0.05 }); g.box(0.5 * W, 0.42, 0.14, 0, 0.86, -0.14, L.topC, { b: 0.05 }); for (const y of [0.94, 1.12]) { g.box(0.52 * W, 0.045, 0.24, 0, y, 0.115, C.dark, { b: 0.01 }); g.box(0.09, 0.07, 0.04, 0, y - 0.012, 0.235, C.amber, { b: 0.01 }); } g.tor(0.13, 0.045, 0, 1.3, 0, L.topC); }
  if (L.top === 'shirt') { shirt(L.topC, 0.78, 0.235); g.box(0.12, 0.42, 0.03, 0, 0.87, 0.198, sk, { b: 0.005, ...S }); for (let i = 0; i < 22; i++) { const q = i * 2.4, y = 0.83 + (i * 0.137) % 0.4; if (Math.abs(sin(q)) < 0.4 && cos(q) > 0) continue; g.ico(0.034, sin(q) * 0.265 * W, y, cos(q) * 0.2, i % 2 ? '#ffd97a' : '#ff8fab', { d: 0, s: [1, 1, 0.8], ...S }); } for (const x of [-1, 1]) g.box(0.1, 0.05, 0.08, x * 0.07, 1.27, 0.12, L.topC, { r: [0.3, 0, x * 0.5] }); }
  if (L.top === 'robe') { shirt(L.topC, 0.62, 0.31); g.box(0.1, 0.5, 0.02, 0, 0.8, 0.205, sk, { b: 0.005, ...S }); for (const x of [-1, 1]) g.box(0.07, 0.56, 0.04, x * 0.075, 0.8, 0.2, '#f3dcf7', { r: [0, 0, x * -0.1], b: 0.012 }); g.tor(0.235, 0.03, 0, 0.93, 0, '#f3dcf7', { s: [1.13, 1, 1.15] }); g.box(0.04, 0.2, 0.03, 0.07, 0.72, 0.25, '#f3dcf7'); }
  // Kopf
  g.setBone(2); g.cyl(0.07, 0.08, 0.1, 0, 1.28, 0, sk, S); g.ball(0.19, 0, 1.52, 0, sk, { s: [0.95, 1.08, 0.95], seg: 14, segV: 10, ...S }); g.ball(0.13, 0, 1.42, 0.05, sk, { s: [1.1, 0.8, 1], ...S });
  for (const x of [-1, 1]) { g.ball(0.042, x * 0.18, 1.5, 0, sk, { s: [0.6, 1, 0.8], ...S }); if (!L.shades && !L.goggles) { g.ball(0.034, x * 0.07, 1.54, 0.158, '#fff', { s: [0.85, 1.15, 0.6] }); g.ball(0.019, x * 0.067, 1.54, 0.18, '#26180f', { s: [1, 1.2, 0.5] }); g.box(0.07, 0.016, 0.02, x * 0.072, 1.595, 0.17, L.hair, { r: [0, 0, x * -0.12], b: 0.004 }); } g.ball(0.03, x * 0.11, 1.455, 0.142, '#ff9d86', { s: [1.1, 0.8, 0.4], ...S }); }
  g.ball(0.034, 0, 1.485, 0.19, '#e89a78', { s: [1, 0.9, 1], ...S }); g.tor(0.055, 0.012, 0, 1.45, 0.168, '#8c2f2a', { r: [0.15, 0, PI], arc: PI, seg: 8, segT: 5 });
  if (L.stache) for (const x of [-1, 1]) g.ball(0.036, x * 0.042, 1.448, 0.178, L.hair, { s: [1.5, 0.7, 0.8], r: [0, 0, x * -0.25], ...S });
  if (L.shades) { for (const x of [-1, 1]) g.box(0.115, 0.075, 0.03, x * 0.07, 1.51, 0.172, C.dark, { b: 0.02, m: 'gloss' }); g.box(0.36, 0.018, 0.02, 0, 1.565, 0.16, C.dark, { b: 0.005 }); }
  if (L.goggles) { for (const x of [-1, 1]) { g.cyl(0.06, 0.06, 0.05, x * 0.072, 1.52, 0.165, col, { r: [PI / 2, 0, 0], seg: 12 }); g.cyl(0.046, 0.046, 0.02, x * 0.072, 1.535, 0.195, '#aef0ff', { r: [PI / 2, 0, 0], seg: 12, glow: 0.2 }); } g.tor(0.188, 0.014, 0, 1.545, 0, C.dark, { segT: 4 }); g.tube([[0.2, 1.42, 0.1], [0.225, 1.55, 0.03], [0.22, 1.85, -0.02]], 0.022, C.amber, { n: 8 }); g.cyl(0.03, 0.026, 0.06, 0.22, 1.82, -0.02, C.red); }
  if (L.cut !== 'none') g.add(new THREE.SphereGeometry(0.2, 14, 8, 0, PI * 2, 0, PI * 0.5), 0, 1.545, -0.02, L.hair, { s: [0.98, 1.02, 0.98], r: [-0.28, 0, 0], ...S }); if (L.cut === 'long') g.ball(0.17, 0, 1.42, -0.09, L.hair, { s: [1.1, 1.3, 0.7], ...S }); if (L.cut === 'tuft') for (let i = 0; i < 5; i++) g.ico(0.07, -0.1 + i * 0.05, 1.715 - Math.abs(i - 2) * 0.012, 0.07 - (i % 2) * 0.04, L.hair, { d: 0, ...S });
  if (L.shades === 2) { for (const x of [-1, 1]) g.box(0.12, 0.08, 0.03, x * 0.072, 1.655, 0.165, '#ff8a1e', { b: 0.02, m: 'gloss', r: [-0.45, 0, 0] }); g.box(0.37, 0.02, 0.02, 0, 1.705, 0.135, '#ffd447', { b: 0.005 }); for (const x of [-1, 1]) g.box(0.016, 0.018, 0.2, x * 0.188, 1.69, 0.05, '#ffd447', { b: 0.004 }); }
  if (L.apron) { g.setBone(1); g.box(0.36 * W, 0.34, 0.03, 0, 0.8, 0.215, '#ffffff', { b: 0.012, ...S }); g.box(0.24, 0.24, 0.03, 0, 1.08, 0.205, '#ffffff', { b: 0.012, r: [-0.1, 0, 0], ...S }); g.box(0.2, 0.09, 0.02, 0, 0.88, 0.235, col, { b: 0.006 }); g.tor(0.225, 0.014, 0, 0.98, 0, '#ffffff', { s: [1.13 * W, 1, 0.9], segT: 4 }); g.tor(0.12, 0.012, 0, 1.24, 0.03, '#ffffff', { segT: 4, s: [1, 1, 1.3] }); g.setBone(2); }
  const H = L.hat; g.setBone(16);
  if (H === 'chef') { g.cyl(0.19, 0.185, 0.13, 0, 1.63, -0.01, '#ffffff', { seg: 16, ...S }); g.ball(0.2, 0, 1.82, -0.01, '#ffffff', { s: [1.1, 0.62, 1.1], ...S }); for (let i = 0; i < 6; i++) g.ball(0.1, cos(i * 1.047) * 0.14, 1.83, sin(i * 1.047) * 0.14 - 0.01, '#fbfaf5', { s: [1, 0.85, 1], ...S }); }
  if (H === 'band') { g.tor(0.187, 0.024, 0, 1.6, -0.005, col, { segT: 5, r: [PI / 2 - 0.1, 0, 0], s: [1, 1, 1.4] }); for (const x of [-1, 1]) g.box(0.045, 0.2, 0.015, x * 0.03, 1.42, -0.215, col, { r: [0.25, 0, x * 0.25], b: 0.004 }); }
  if (H === 'captain') { g.cyl(0.24, 0.19, 0.1, 0, 1.69, -0.01, '#ffffff', { seg: 16 }); g.cyl(0.195, 0.195, 0.07, 0, 1.63, -0.01, C.night, { seg: 16 }); g.box(0.27, 0.025, 0.15, 0, 1.61, 0.21, C.night, { r: [0.25, 0, 0], b: 0.01 }); g.ico(0.035, 0, 1.68, 0.2, C.amber, { d: 0, glow: 0.3 }); }
  if (H === 'straw') { g.cyl(0.38, 0.4, 0.025, 0, 1.63, 0, '#e8c468', { seg: 18, ...S }); g.cyl(0.15, 0.2, 0.15, 0, 1.65, 0, '#e8c468', { seg: 14, ...S }); g.cyl(0.2, 0.205, 0.045, 0, 1.655, 0, col, { seg: 14 }); }
  if (H === 'bucket') { g.cyl(0.16, 0.2, 0.15, 0, 1.63, 0, col, { seg: 14, ...S }); g.cyl(0.2, 0.3, 0.09, 0, 1.565, 0, dk, { seg: 14, ...S }); }
  if (H === 'beer') { g.add(new THREE.SphereGeometry(0.215, 14, 7, 0, PI * 2, 0, PI * 0.5), 0, 1.57, 0, col, {}); g.cyl(0.235, 0.235, 0.025, 0, 1.56, 0, dk, { seg: 14 }); for (const x of [-1, 1]) { canGeo(g, 'canCold', x * 0.27, 1.56, 0, 0.75, 0.6); g.tor(0.09, 0.014, x * 0.27, 1.64, 0, C.dark, { segT: 4 }); g.tube([[x * 0.27, 1.8, 0], [x * 0.2, 1.87, 0.1], [x * 0.25, 1.6, 0.2], [x * 0.12, 1.4, 0.22], [x * 0.02, 1.44, 0.19]], 0.012, C.foam, { n: 14, seg: 5 }); } }
  if (H === 'towel') { g.ball(0.21, 0, 1.66, -0.02, '#f3dcf7', { s: [1, 0.55, 1], ...S }); g.ball(0.15, 0.02, 1.78, -0.03, '#f3dcf7', { s: [0.95, 0.9, 0.95], ...S }); g.tor(0.17, 0.05, 0, 1.66, -0.01, '#e6c3ee', { r: [PI / 2 - 0.2, 0.15, 0], ...S }); }
  if (H === 'swimcap') { g.add(new THREE.SphereGeometry(0.2, 14, 8, 0, PI * 2, 0, PI * 0.5), 0, 1.555, -0.01, col, { s: [0.98, 1.02, 0.98], r: [-0.2, 0, 0], m: 'gloss' }); g.box(0.03, 0.03, 0.36, 0, 1.745, -0.02, C.foam, { b: 0.01 }); }
  if (H === 'cap') { g.add(new THREE.SphereGeometry(0.205, 14, 8, 0, PI * 2, 0, PI * 0.5), 0, 1.56, -0.01, col, {}); g.box(0.2, 0.025, 0.2, 0, 1.57, -0.24, dk, { r: [-0.15, 0, 0], b: 0.01 }); g.ball(0.025, 0, 1.765, -0.01, dk); }
  // Arme
  for (const [q, x, u, f] of [[1, 0.27, 3, 4], [-1, -0.27, 5, 6]]) {
    const sl = L.top === 'shirt' || L.top === 'robe'; g.setBone(u); g.ball(0.078, x * W, 1.2, 0, sl ? L.topC : sk, S); g.cyl(0.062, 0.052, 0.26, x * W + q * 0.018, 0.945, 0, sk, { r: [0, 0, q * 0.12], ...S }); if (sl) g.cyl(0.075, 0.09, L.top === 'robe' ? 0.24 : 0.15, x * W + q * 0.014, L.top === 'robe' ? 0.97 : 1.05, 0, L.topC, { r: [0, 0, q * 0.12], ...S });
    g.setBone(f); const X = x * W + q * 0.035; g.ball(0.054, X, 0.945, 0, sk, S); g.cyl(0.05, 0.04, 0.22, X, 0.72, 0, sk, S); if (L.top === 'robe') g.cyl(0.088, 0.1, 0.12, X, 0.83, 0, L.topC, S); g.push(X, 0.635, 0, 0, q * -PI / 2, 0, 1.28); g.push(0, 0, 0, -PI / 2, 0, 0); hand(g, 'soft', -q, { low: true }); g.pop(); g.pop(); g.cyl(0.056, 0.05, 0.035, X, 0.738, 0, GLOVE, { seg: 12, ...S }); g.cyl(0.062, 0.062, 0.028, X, 0.772, 0, col, { seg: 12, ...S });
  }
  // Hose + Beine
  g.setBone(0); g.lathe([[0.0, 0], [0.13, 0], [0.205, 0.05], [0.212, 0.14], [0.195, 0.19]], 0, 0.66, 0, col, { s: [1.12 * W, 1, 0.88], seg: 14, ...S }); g.cyl(0.2, 0.2, 0.03, 0, 0.835, 0, C.foam, { s: [1.12 * W, 1, 0.88], ...S });
  for (const [q, u, f] of [[1, 7, 8], [-1, 9, 10]]) { const x = q * 0.115; g.setBone(u); g.cyl(0.1, 0.12, 0.27, x, 0.49, 0, col, { seg: 12, ...S }); g.cyl(0.122, 0.122, 0.03, x, 0.49, 0, C.foam, { seg: 12, ...S }); g.cyl(0.078, 0.062, 0.2, x + q * 0.005, 0.4, 0, sk, S);
    g.setBone(f); g.ball(0.063, x + q * 0.01, 0.42, 0, sk, S); g.cyl(0.06, 0.043, 0.34, x + q * 0.01, 0.08, 0, sk, S); if (L.fins) { g.box(0.12, 0.05, 0.2, x + q * 0.02, 0, 0.04, col); g.box(0.21, 0.025, 0.26, x + q * 0.04, 0.005, 0.25, col, { r: [0, q * 0.12, 0], b: 0.01 }); } else { g.box(0.11, 0.075, 0.23, x + q * 0.015, 0.025, 0.045, sk, { b: 0.03, ...S }); g.box(0.13, 0.03, 0.27, x + q * 0.015, 0, 0.045, dk, { b: 0.01 }); g.box(0.13, 0.03, 0.05, x + q * 0.015, 0.085, 0.07, col, { b: 0.012 }); } }
  if (L.flamingo) { g.setBone(1); g.tor(0.36, 0.115, 0, 0.92, 0.0, '#ff8fab', { segT: 9, seg: 20 }); g.tube([[0, 0.98, 0.42], [0, 1.16, 0.56], [0, 1.32, 0.52], [0, 1.36, 0.42], [0, 1.28, 0.38]].map(([x, y, z]) => [x, y, z + 0.05]), 0.045, '#ff8fab', { n: 14 }); g.cyl(0, 0.035, 0.1, 0, 1.24, 0.42, C.dark, { r: [PI, 0, 0] }); g.ball(0.06, 0, 1.36, 0.47, '#ff8fab'); for (const x of [-1, 1]) g.ico(0.013, x * 0.052, 1.38, 0.47, C.dark, { d: 0 }); g.ball(0.09, 0, 1.02, -0.46, '#ffb3c6', { s: [1, 1, 1.4] }); }
  // Trichter (Knochen 11, Ursprung Hals) und getragene Dosen (12)
  for (const fb of [11, 14]) { g.setBone(fb); g.push(0, 1.7, 0.27); g.lathe([[0.03, -0.1], [0.03, 0], [0.21, 0.24], [0.225, 0.25], [0.225, 0.28], [0.2, 0.26], [0.02, 0.0]], 0, 0, 0, C.red, { seg: 16 }); g.tor(0.222, 0.018, 0, 0.27, 0, C.foam, { seg: 18 }); g.cyl(0.168, 0.11, 0.08, 0, 0.13, 0, C.beer, { glow: 0.15 }); for (let i = 0; i < 6; i++) g.ico(0.065, cos(i) * 0.12, 0.215, sin(i) * 0.12, C.foam, { m: 'soft', d: 0 }); g.tube([[0, -0.08, 0], [0.01, -0.2, 0.05], [0.06, -0.34, 0.1], [0.04, -0.36, 0.02], [0, -0.27, -0.09]], 0.026, '#f7c44a', { n: 16, glow: 0.2 }); g.pop(); }
  g.setBone(12); for (let i = 0; i < 5; i++) canGeo(g, 'canCold', [-0.13, 0, 0.13, -0.065, 0.065][i], i < 3 ? 0.92 : 1.13, 0.42, 0.68, i);
  // Trichterhelm: vier Trichter, vier Schläuche zum Mund
  g.setBone(15); g.add(new THREE.SphereGeometry(0.225, 14, 7, 0, PI * 2, 0, PI * 0.5), 0, 1.56, -0.005, C.amber, { s: [1, 0.95, 1.02] }); g.cyl(0.255, 0.255, 0.025, 0, 1.55, 0, C.night, { seg: 16 }); g.box(0.05, 0.03, 0.44, 0, 1.765, 0, C.red, { b: 0.01 }); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, x = sin(a) * 0.2, z = cos(a) * 0.2, q = x > 0 ? 1 : -1; g.push(x, 1.76, z, cos(a) * 0.3, 0, -sin(a) * 0.3); g.lathe([[0.022, -0.09], [0.022, 0], [0.135, 0.16], [0.145, 0.17], [0.145, 0.19], [0.12, 0.165]], 0, 0, 0, C.red, { seg: 12 }); g.tor(0.142, 0.013, 0, 0.18, 0, C.foam, { seg: 14, segT: 5 }); g.cyl(0.115, 0.09, 0.03, 0, 0.12, 0, C.beer, { seg: 10, glow: 0.15 }); for (let j = 0; j < 4; j++) g.ico(0.045, cos(j * 1.6) * 0.06, 0.155, sin(j * 1.6) * 0.06, C.foam, { d: 0, m: 'soft' }); g.pop(); g.tube([[x, 1.72, z], [q * 0.28, 1.6, z * 0.9], [q * 0.27, 1.44, 0.08 + z * 0.4], [q * 0.13, 1.36, 0.23], [q * 0.02, 1.44, 0.2]], 0.016, '#f7c44a', { n: 14, seg: 5, glow: 0.2 }); }
  const out = g.build({ ao: 0, skin: true }); return out;
}
const toolGeos = {}; const toolGeo = (id) => { if (!toolGeos[id]) { const g = new Geo(), D = TOOLDEF[id]; D.build(g); if (D.beer) { g.push(...D.beerAt); D.beer(g); g.pop(); } if (id === 'sauger') for (let i = 0; i < 6; i++) g.cyl(0.02, 0.02, 0.06, cos(i * 2.4) * 0.03, 0.225 + (i / 3 | 0) * 0.06, 0.03 + sin(i * 2.4) * 0.03, i % 2 ? C.see : C.amber, { seg: 7 }); toolGeos[id] = g.build({ ao: 0 }); } return toolGeos[id]; };
// Haltung je Werkzeug: Oberarm, Ellbogen, Neigung des Geräts; two = beidhändig vor der Brust
const HOLD = { kescher: [-0.55, -1.0, 0.5], sauger: { two: 1, p: 0.05, y: 1.02, z: 0.42 }, megafon: [-0.5, -1.5, 0.05], pistole: [-0.95, -0.55, 0.0], harpune: { two: 1, p: 0.02, y: 1.13, z: 0.32 }, boje: [-0.4, -1.3, 0], drohne: { two: 1, p: -0.35, y: 1.04, z: 0.4 } }, UDUR = { kescher: 0.62, megafon: 1.5, pistole: 0.2, harpune: 0.6, boje: 0.55, drohne: 0.7, sauger: 0.4, hand: 0.4 };
const geos = {};
const geoOf = (id) => geos[id] ||= crewGeo(LOOK[id] ? id : 'erik');
export const crewIndex = (id) => Math.max(0, CREW.findIndex((c) => c.id === id));

function tag(text, col, big) {
  const cv = document.createElement('canvas'), c = cv.getContext('2d'); const f = big ? 40 : 34; c.font = `800 ${f}px "Trebuchet MS","DejaVu Sans",sans-serif`;
  const words = String(text).split(' '), lines = []; let l = ''; for (const w of words) { if (big && l && c.measureText(l + ' ' + w).width > 440) { lines.push(l); l = w; } else l = l ? l + ' ' + w : w; } lines.push(l);
  const w = Math.ceil(Math.max(...lines.map((s) => c.measureText(s).width))) + (big ? 56 : 36), h = lines.length * (f + 8) + (big ? 30 : 14); cv.width = w; cv.height = h + (big ? 26 : 0);
  c.font = `800 ${f}px "Trebuchet MS","DejaVu Sans",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (big) { c.fillStyle = C.foam; c.strokeStyle = C.night; c.lineWidth = 6; c.lineJoin = 'round'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 20); c.fill(); c.stroke(); c.beginPath(); c.moveTo(w / 2 - 16, h - 7); c.lineTo(w / 2 - 4, h + 20); c.lineTo(w / 2 + 16, h - 7); c.fill(); c.stroke(); c.fillRect(w / 2 - 14, h - 14, 28, 9); c.fillStyle = C.night; lines.forEach((s, i) => c.fillText(s, w / 2, 32 + i * (f + 8))); }
  else { c.fillStyle = 'rgba(20,33,61,.82)'; c.beginPath(); c.roundRect(0, 0, w, h, 12); c.fill(); c.fillStyle = col; c.fillRect(12, h - 9, w - 24, 4); c.fillStyle = C.foam; c.fillText(text, w / 2, h / 2 - 1); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); const k = big ? 0.0042 : 0.0036; s.scale.set(cv.width * k, cv.height * k, 1); s.center.set(0.5, 0); s.renderOrder = big ? 12 : 11; s.raycast = () => {}; return s;
}
const kill = (s) => { s.parent && s.parent.remove(s); s.material.map.dispose(); s.material.dispose(); };

class Actor {
  constructor(parent, id, crew, name) {
    this.id = id; this.crew = crew; const c = CREW[crewIndex(crew)]; this.parent = parent; this.root = new THREE.Group(); parent.add(this.root);
    this.bones = BONES.map(() => new THREE.Bone()); BONES.forEach(([p, x, y, z], i) => { const b = this.bones[i], q = p < 0 ? [0, 0, 0, 0] : BONES[p]; b.position.set(x - q[1], y - q[2], z - q[3]); b.userData.p = b.position.clone(); if (p >= 0) this.bones[p].add(b); });
    this.mesh = new THREE.SkinnedMesh(geoOf(crew), solidMat()); this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.root.add(this.mesh);
    this.tag = tag(name || c.name, c.color); this.tag.position.y = 2.05; this.root.add(this.tag); this.x = this.y = this.z = this.yaw = this.pitch = 0; this.a = 'idle'; this.ph = Math.random() * 6; this.w = { walk: 0, swim: 0, drink: 0, carry: 0 }; this.dt = 0.1; this.at = 0; this.has = false; this.sp = 0; this.dph = 0; this.dual = 1; this.tool = null; this.tw = 0; this.useT = -9; this.prop = new THREE.Mesh(undefined, solidMat()); this.prop.visible = false; this.prop.castShadow = true; this.prop.raycast = () => {}; this.prop.frustumCulled = false; this.helm = 0; this.seed = Math.random() * 10;
  }
  target(x, y, z, yaw, pitch, a, t) {
    if (!Number.isFinite(x)) return; if (!this.has) { this.has = true; this.x = this.fx = this.tx = x; this.y = this.fy = this.ty = y; this.z = this.fz = this.tz = z; this.yaw = this.fyaw = this.tyaw = yaw || 0; this.at = t; }
    else if (x !== this.tx || y !== this.ty || z !== this.tz || yaw !== this.tyaw) { const iv = t - this.at; if (iv > 0.02 && iv < 0.35) this.dt += (iv - this.dt) * 0.2; if (Math.hypot(x - this.x, z - this.z) > 6) { this.x = x; this.y = y; this.z = z; } this.fx = this.x; this.fy = this.y; this.fz = this.z; this.fyaw = this.yaw; this.tx = x; this.ty = y; this.tz = z; this.tyaw = yaw || 0; this.at = t; }
    this.pitch = pitch || 0; this.a = a || 'idle';
  }
  update(dt, t) {
    const k = clamp((t - this.at) / (this.dt * 1.1)), ox = this.x, oz = this.z; this.x = this.fx + (this.tx - this.fx) * k; this.y = this.fy + (this.ty - this.fy) * k; this.z = this.fz + (this.tz - this.fz) * k; this.yaw = lerpAngle(this.fyaw, this.tyaw, k);
    if (dt > 0) { const v = Math.hypot(this.x - ox, this.z - oz) / dt; this.sp += (Math.min(v, 8) - this.sp) * Math.min(1, dt * 8); }
    const w = this.w, f = Math.min(1, dt * 9), A = this.a; for (const n in w) w[n] += ((n === 'walk' ? (A === 'walk' || (A === 'carry' && this.sp > 0.4)) : n === A ? 1 : 0) - w[n]) * f;
    this.tw += ((this.tool && this.w.drink < 0.4 && this.w.swim < 0.5 ? 1 : 0) - this.tw) * Math.min(1, dt * 10); this.helm += ((this.dual >= 4 ? 1 : 0) - this.helm) * Math.min(1, dt * 7); this.dph = w.drink > 0.3 ? this.dph + dt : 0; this.ph += dt * (w.swim > 0.5 ? 5 : 3.4 + this.sp * 1.5); this.pose(t);
    if (this.bub && t > this.bubEnd) { kill(this.bub); this.bub = null; } if (this.bub) { const q = Math.min(1, (t - this.bubT) * 7); this.bub.scale.set(this.bub.userData.w * q, this.bub.userData.h * q, 1); }
  }
  pose(t) {
    const B = this.bones, w = this.w, p = this.ph, s = sin(p), c = cos(p), br = sin(t * 1.8 + this.seed), W = w.walk, S = w.swim, D = w.drink, K = Math.max(w.carry, 0), up = 1 - S;
    for (const b of B) b.rotation.set(0, 0, 0); const R = B[0].rotation;
    this.root.position.set(this.x, S > 0.02 ? this.y + (WATER_Y - 0.81 + 0.05 * sin(t * 2 + this.seed) - this.y) * S : this.y, this.z); this.root.rotation.y = this.yaw + PI;
    B[0].position.y = 0.76 + W * Math.abs(c) * 0.05 - 0.004 * br * (1 - W); R.x = S * 1.3 + W * 0.06; R.z = S * s * 0.12; R.y = W * s * 0.08;
    B[1].rotation.set(br * 0.015 - D * 0.22 - K * 0.08, -W * s * 0.16, 0); B[2].rotation.set(clamp(-this.pitch, -0.7, 0.7) * (1 - D) * up * 0.7 - S * 1.0 - D * (0.42 + 0.03 * sin(t * 14)), W * s * 0.08 + (1 - W) * up * (1 - D) * sin(t * 0.6 + this.seed) * 0.12, 0);
    const id = this.tool, TW = id ? this.tw : 0, H0 = HOLD[id] || HOLD.megafon, uq = clamp((t - this.useT) / (UDUR[id] || 0.5)), on = uq < 1, u0 = on ? smooth(0, 0.28, uq) * (1 - smooth(0.28, 0.45, uq)) : 0, u1 = on ? smooth(0.28, 0.45, uq) * (1 - smooth(0.65, 1, uq)) : 0, uh = on ? smooth(0, 0.14, uq) * (1 - smooth(0.85, 1, uq)) : 0; if (id === 'kescher') B[1].rotation.y += (0.5 * u0 - 0.7 * u1) * TW;
    const arm = (u, f, q, ph) => { const sw = sin(ph); let x = -sw * 0.75 * W, z = q * (0.12 + 0.02 * br), e = -0.25 - W * 0.6; x += (-0.62 - x) * K; e += (-1.0 - e) * K; z += (q * -0.12 - z) * K; if (S > 0.01) { x += (-(ph % (PI * 2)) - x) * S; e += (-0.35 - e) * S; z += (q * 0.25 - z) * S; } const lead = q < 0; x += ((lead ? -2.66 : -2.0) - x) * D; e += ((lead ? -0.35 : -1.45) - e) * D; z += (q * (lead ? -0.36 : -0.12) - z) * D;
      if (this.dual >= 2) { const h = this.dual >= 4; x += ((h ? -2.5 : -2.62) - x) * D; e += ((h ? -1.0 : -0.4) - e) * D; z += (q * (h ? 0.1 : -0.05) - z) * D; } if (TW > 0.01) { let tx, te, tz; if (H0.two) { tx = lead ? -0.62 : -0.98; te = lead ? -1.35 : -0.95; tz = q * -0.42; } else if (lead) { [tx, te] = H0; tz = q * 0.02; if (id === 'kescher') { tx += -1.3 * u0 + 0.7 * u1; te += 0.6 * u1; tz += q * (0.5 * u0 - 0.7 * u1); } else if (id === 'megafon') { tx += -0.75 * uh; te += -0.35 * uh; tz += q * -0.45 * uh; } else if (id === 'pistole') { tx += -0.2 * u0; } else if (id === 'boje') { tx += 0.5 * u0 - 1.2 * u1; te += 1.0 * u1; } } if (tx !== undefined) { x += (tx - x) * TW; e += (te - e) * TW; z += (tz - z) * TW; } if (lead) this.th = x + e; } B[u].rotation.set(x, 0, z); B[f].rotation.set(e, 0, D * q * (lead || this.dual >= 2 ? 0 : -0.55)); };
    arm(3, 4, 1, p + PI); arm(5, 6, -1, p);
    const leg = (u, f, q, ph) => { const sw = sin(ph); B[u].rotation.set(-sw * 0.72 * W * (1 - S) + S * sin(ph * 2) * 0.3 + D * -0.04, 0, q * (0.03 + 0.05 * D)); B[f].rotation.x = W * (1 - S) * Math.max(0, cos(ph)) * 1.05 + S * (0.15 + 0.2 * Math.max(0, sin(ph * 2))); }; leg(7, 8, 1, p); leg(9, 10, -1, p + PI);
    const F = B[11], fp = F.userData.p; const two = this.dual >= 2 && this.dual < 4, fs = this.dual >= 4 ? 0 : smooth(0.05, 0.6, D); F.scale.setScalar(Math.max(0.0001, fs)); F.position.set(fp.x, fp.y - 0.25 * (1 - D) - 0.035, fp.z + 0.02); F.rotation.x = 0.22 + 0.05 * sin(t * 9) * D; if (two) { F.position.x = -0.17; F.rotation.z = 0.42; } const F2 = B[14]; F2.scale.setScalar(two ? Math.max(0.0001, fs) : 0.0001); if (two) { F2.position.set(0.17, F.position.y, F.position.z); F2.rotation.set(F.rotation.x, 0, -0.42); }
    const PR = this.prop; PR.visible = !!id && this.tw > 0.05; if (PR.visible) { if (H0.two) { if (PR.parent !== B[1]) B[1].add(PR); const rec = id === 'harpune' ? u0 + u1 * 0.4 : 0; const sk = id === 'sauger' && t < (this.suckT || 0) ? 1 : 0; PR.position.set((id === 'drohne' ? 0 : -0.05) + sk * sin(t * 61) * 0.008, H0.y - 0.8 + sk * sin(t * 53) * 0.008, H0.z - rec * 0.14 - sk * 0.03); PR.rotation.set(-(H0.p + rec * 0.25), PI, 0); } else { if (PR.parent !== B[6]) B[6].add(PR); PR.position.set(-0.035, -0.315, id === 'boje' ? 0.05 : 0.02); PR.rotation.set(-H0[2] - this.th * TW - (id === 'kescher' ? -0.5 * u0 + 0.9 * u1 : 0), PI, 0); } PR.scale.setScalar(this.tw * 1.12 * (id === 'boje' && uq > 0.4 && on ? 0.001 : 1)); }
    const hs = this.helm; B[15].scale.setScalar(Math.max(0.0001, hs * (1 + 0.25 * sin(hs * PI)))); B[16].scale.setScalar(Math.max(0.0001, 1 - hs)); if (hs > 0.5) B[15].rotation.x = 0.04 * sin(t * 12) * D;
    B[12].scale.setScalar(Math.max(0.0001, K * (1 - D) * (1 - TW)));
    this.tag.position.y = S > 0.5 ? 1.35 : D > 0.5 || this.helm > 0.5 ? 2.25 : 2.05; if (this.bub) this.bub.position.y = this.tag.position.y + 0.2;
  }
  setTool(k) { const id = typeof k === 'number' ? TOOLS[k]?.id : k, n = id === 'hand' || !TOOLDEF[id] ? null : id; if (n === this.tool) return; this.tool = n; this.tw = 0; if (n) this.prop.geometry = toolGeo(n); }
  use(t) { this.useT = t; }
  say(text, t, dur = 3) { if (this.bub) kill(this.bub); this.bub = tag(text, '', true); this.bub.userData.w = this.bub.scale.x; this.bub.userData.h = this.bub.scale.y; this.bub.scale.set(0.001, 0.001, 1); this.bubT = t; this.bubEnd = t + dur; this.root.add(this.bub); }
  dispose() { this.parent.remove(this.root); kill(this.tag); if (this.bub) kill(this.bub); this.mesh.skeleton.dispose(); }
}
const num = (v, d = 0) => Number.isFinite(v) ? v : d;
export class Characters {
  constructor(parent) { this.parent = parent; this.pl = new Map(); this.np = new Map(); this.gen = 0; this.t = 0; this.me = null; this.meCrew = null; }
  sync(map, list, npc) {
    const g = ++this.gen; each(list, (o) => {
      if (!o || o.on === false) return; if (!npc && o.id === this.me) { this.meCrew = o.crew; return; }
      let a = map.get(o.id); if (a && a.crew !== o.crew) { a.dispose(); map.delete(o.id); a = null; } if (!a) { a = new Actor(this.parent, o.id, o.crew, npc ? null : o.name); a.root.visible = false; map.set(o.id, a); if (this.onNew) this.onNew(a); }
      const P = o.p || o.pos; let x, y, z; if (Array.isArray(P)) [x, y, z] = P; else if (P) ({ x, y, z } = P); else ({ x, y, z } = o); if (Number.isFinite(x)) { a.target(x, num(y), num(z), num(o.yaw), num(o.pitch), o.a || o.anim, this.t); a.root.visible = true; } if (o.dual != null) a.dual = o.dual; if (o.tool !== undefined && !npc) a.setTool(o.tool ?? 0); a.gen = g;
    });
    for (const a of map.values()) if (a.gen !== g) { a.dispose(); map.delete(a.id); }
  }
  players(list, me) { this.me = me; this.sync(this.pl, list, false); }
  npcs(list) { this.sync(this.np, list, true); }
  find(id) { return this.pl.get(id) || this.np.get(id); }
  update(dt, t) { this.t = t; for (const a of this.pl.values()) if (a.has) a.update(dt, t); for (const a of this.np.values()) if (a.has) a.update(dt, t); }
  dispose() { for (const m of [this.pl, this.np]) { for (const a of m.values()) a.dispose(); m.clear(); } }
}
/** Einzelne Figur, z. B. für Menüs/Dev-Seite */
export const makeActor = (parent, crew, name) => new Actor(parent, crew, crew, name);
