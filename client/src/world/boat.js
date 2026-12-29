// Hausboot: Rumpf, Kajüte, Dachterrasse, Bordgeräte, wachsendes Deck.
import * as THREE from 'three';
import { ACTS } from '../../../shared/defs.js';
import { Builder, matte, rng, onReflect, C } from './common.js';
import { createDeck } from './deck.js';

const WOOD = '#a8703f', DARK = '#6b4325', CREAM = '#f6ead0', BLUE = '#1c6e8c', RED = '#e4572e', AMBER = '#f5b700', FOAM = '#fff6dc', STEEL = '#aeb9bf', NIGHT = '#22344f';
const PEN = [RED, AMBER, FOAM, BLUE, '#3a7d44', '#ff8fab'];
const BULB = ['#ffc163', '#ffc163', '#ff8f5a', '#ffd98a', '#ffc163', '#8fd6c0'];
// Bestzeiten-Brett: Fläche für die Schrift (Models-Modul legt den Text bei z = BOARD.z darüber)
export const BOARD = { x: 0, y: 1.55, z: 0.1, w: 1.7, h: 1.2 };

export function bulbs(b, a, c, sag, step, r = 0.055) { // Lichterkette mit Kabel
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(2, Math.round(L / step)); let pr = a; b.anchor = 'self';
  for (let i = 1; i <= n; i++) { const k = i / n, p = [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (c[2] - a[2]) * k]; b.rod(pr, p, 0.009, '#2b2420', { seg: 3 }); pr = p; if (i < n) { b.anchor = [p[0], p[2]]; if (step < 0.7) b.cyl(0.02, 0.05, p[0], p[1] - 0.025, p[2], '#2b2420', { seg: 5 }); b.ball(r, p[0], p[1] - (step < 0.7 ? 0.09 : 0.05), p[2], BULB[i % 6], { glow: 2.6, det: 0 }); b.anchor = 'self'; } }
  b.anchor = null;
}
export function pennants(b, a, c, sag, step) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.round(L / step), dx = (c[0] - a[0]) / L, dz = (c[2] - a[2]) / L;
  const at = (k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (c[2] - a[2]) * k]; let pr = a;
  for (let i = 1; i <= n; i++) { const p = at(i / n); b.rod(pr, p, 0.007, '#efe6d2', { seg: 3 }); const m = at((i - 0.5) / n), w = 0.13; const q = [[m[0] - dx * w, m[1], m[2] - dz * w], [m[0] + dx * w, m[1], m[2] + dz * w], [m[0] + 0.03, m[1] - 0.32, m[2] + 0.03]]; b.tri(q[0], q[1], q[2], PEN[i % 6]); b.tri(q[1], q[0], q[2], PEN[i % 6]); pr = p; }
}
export function ring(b, x, y, z, ry, r = 0.33) { // Rettungsring: vier rote, vier weiße Segmente
  b.push(x, y, z, ry); for (let i = 0; i < 8; i++) b.torus(r, 0.075, 0, 0, 0, i % 2 ? '#f4efe2' : RED, { rz: i * Math.PI / 4 + (i % 2 ? 0 : 0), seg: 5, tube: 8, arc: Math.PI / 4 }); b.pop();
}
function window_(b, w, h, x, y, z, ry, warm = '#ffcf87') {
  b.push(x, y, z, ry); b.box(w + 0.2, h + 0.2, 0.08, 0, 0, 0.02, BLUE); b.box(w, h, 0.04, 0, 0, 0.05, '#3a5a6b', { top: warm, glow: 0.8 }); b.box(0.045, h, 0.05, 0, 0, 0.065, FOAM); b.box(w, 0.045, 0.05, 0, h * 0.18, 0.065, FOAM); b.box(w + 0.34, 0.06, 0.2, 0, -h / 2 - 0.12, 0.1, WOOD);
  b.box(w * 0.2, h, 0.03, -w * 0.4, 0, 0.064, '#e8b9a0'); b.box(w * 0.2, h, 0.03, w * 0.4, 0, 0.064, '#e8b9a0'); b.pop();
}
function deckchair(b, x, y, z, ry, col) {
  b.push(x, y, z, ry); for (const s of [-0.3, 0.3]) { b.rod([s, 0, 0.55], [s, 0.95, -0.5], 0.022, WOOD); b.rod([s, 0, -0.45], [s, 0.42, 0.62], 0.022, WOOD); }
  b.rod([-0.3, 0.95, -0.5], [0.3, 0.95, -0.5], 0.022, WOOD); b.rod([-0.3, 0.42, 0.62], [0.3, 0.42, 0.62], 0.022, WOOD);
  const pts = [[0.93, -0.5], [0.52, -0.25], [0.3, 0.05], [0.28, 0.35], [0.41, 0.62]]; for (let i = 0; i < 4; i++) { const [y0, z0] = pts[i], [y1, z1] = pts[i + 1], L = Math.hypot(y1 - y0, z1 - z0); for (let k = 0; k < 5; k++) b.box(0.112, 0.012, L + 0.01, -0.224 + k * 0.112, (y0 + y1) / 2, (z0 + z1) / 2, k % 2 ? FOAM : col, { rx: Math.atan2(y0 - y1, z1 - z0) }); }
  b.pop();
}

function cabin(U, atlas) {
  const b = new Builder(), R = rng(4);
  // Rumpf: gerundetes Heck
  const s = new THREE.Shape(); s.moveTo(-5.15, 0); s.lineTo(5.15, 0); s.lineTo(5.15, 8.4); s.quadraticCurveTo(5.1, 9.7, 3.6, 9.8); s.lineTo(-3.6, 9.8); s.quadraticCurveTo(-5.1, 9.7, -5.15, 8.4); s.closePath();
  const ex = (y0, y1, c, k) => { const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-Math.PI / 2); b.add(g, k, 1, k, 0, y0, 0, c); };
  ex(-1.5, -0.62, '#8f2f22', 0.985); ex(-0.62, -0.34, NIGHT, 0.995); ex(-0.34, -0.26, AMBER, 1.004); ex(-0.26, -0.02, FOAM, 1); ex(-0.02, 0.02, WOOD, 1.01);
  b.box(0.5, 0.16, 0.7, 0, -0.12, -10, '#444c52').box(0.42, 0.62, 0.6, 0, 0.3, -10.1, NIGHT, { top: '#37517a' }).box(0.44, 0.08, 0.62, 0, 0.44, -10.1, RED).cyl(0.07, 1.2, 0, -0.6, -10.1, '#555e63'); // Außenborder
  // Wände: Stülpschalung
  const H = 2.56, n = 11;
  b.box(9.86, H, 7.86, 0, H / 2, -4, '#cdbf9f');
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * H / n, h = H / n + 0.01, col = i < 3 ? C(BLUE).multiplyScalar(0.85 + R() * 0.22) : C(CREAM).multiplyScalar(0.82 + R() * 0.2); b.box(9.98, h, 0.05, 0, y, -0.04, col, { rx: 0.03 }).box(9.98, h, 0.05, 0, y, -7.96, col, { rx: -0.03 }).box(0.05, h, 7.9, -4.96, y, -4, col, { rz: 0.09 }).box(0.05, h, 7.9, 4.96, y, -4, col, { rz: -0.09 }); }
  for (const x of [-4.95, 4.95]) for (const z of [-0.05, -7.95]) b.box(0.16, H, 0.16, x, H / 2, z, FOAM);
  b.box(10.06, 0.07, 8.06, 0, H * 3 / n + 0.02, -4, FOAM);
  // Fenster und Tür
  window_(b, 0.7, 0.95, -4.05, 1.62, 0.02, 0);
  for (const sx of [-1, 1]) for (const z of [-1.7, -4, -6.3]) window_(b, 1.35, 0.95, sx * 4.99, 1.6, z, sx * Math.PI / 2);
  window_(b, 2.2, 0.95, -2.2, 1.6, -8, Math.PI); window_(b, 2.2, 0.95, 2.2, 1.6, -8, Math.PI);
  b.push(2.15, 0, 0.02).box(1.12, 2.16, 0.1, 0, 1.08, 0.01, FOAM).box(0.94, 2.04, 0.08, 0, 1.02, 0.05, '#c4552f', { top: '#dd6a3c' }); for (const y of [0.35, 0.68]) b.box(0.74, 0.24, 0.02, 0, y, 0.095, '#a84425');
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.box(0.1, 0.05, 0.03, Math.cos(a) * 0.25, 1.5 + Math.sin(a) * 0.25, 0.1, FOAM, { rz: a + Math.PI / 2 }); } b.cyl(0.23, 0.03, 0, 1.5, 0.09, '#ffcf87', { rx: Math.PI / 2, glow: 0.7, seg: 16 }).ball(0.045, -0.36, 1.02, 0.13, AMBER).box(1.2, 0.05, 0.5, 0, 0.03, 0.25, '#7b8f57').pop();
  // Dach mit Terrasse
  b.box(10.7, 0.16, 8.9, 0, 2.64, -4, FOAM).box(10.76, 0.07, 8.96, 0, 2.6, -4, AMBER); for (let i = 0; i < 26; i++) b.box(0.38, 0.03, 8.6, -5.1 + i * 0.408, 2.735, -4, C(WOOD).multiplyScalar(0.85 + R() * 0.35));
  const ry = 2.75, post = []; for (let i = 0; i <= 6; i++) for (const z of [0.3, -8.3]) post.push([-5.2 + i * 10.4 / 6, z]); for (let i = 1; i < 5; i++) for (const x of [-5.2, 5.2]) post.push([x, 0.3 - i * 8.6 / 5]);
  for (const [x, z] of post) b.cyl(0.03, 0.92, x, ry + 0.46, z, FOAM, { seg: 6 });
  for (const [y, r, c] of [[0.92, 0.035, WOOD], [0.62, 0.012, STEEL], [0.32, 0.012, STEEL]]) { b.rod([-5.2, ry + y, -8.3], [-4.65, ry + y, -8.3], r, c, { seg: 5 }); b.rod([-3.75, ry + y, -8.3], [5.2, ry + y, -8.3], r, c, { seg: 5 }); b.rod([-5.2, ry + y, 0.3], [0, ry + y, 0.3], r, c, { seg: 5 }); b.rod([1.733, ry + y, 0.3], [5.2, ry + y, 0.3], r, c, { seg: 5 }); for (const x of [-5.2, 5.2]) b.rod([x, ry + y, 0.3], [x, ry + y, -8.3], r, c, { seg: 5 }); }
  deckchair(b, -3.4, ry, -1.4, 0.15, RED); deckchair(b, -2.2, ry, -1.6, -0.1, BLUE); deckchair(b, 3.2, ry, -1.5, -0.35, AMBER); deckchair(b, 1.9, ry, -1.7, 0.1, '#3a7d44');
  b.push(-0.3, ry, -3.2); b.cyl(0.35, 0.08, 0, 0.04, 0, '#7c8790', { seg: 12 }).cyl(0.03, 2.5, 0, 1.25, 0, FOAM, { seg: 6 }); // Sonnenschirm
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = (i + 1) / 12 * Math.PI * 2, r = 1.75, t = [0, 2.6, 0], p = [Math.sin(a) * r, 2.08, Math.cos(a) * r], q = [Math.sin(c) * r, 2.08, Math.cos(c) * r], k = i % 2 ? FOAM : AMBER; b.tri(t, p, q, k); b.tri(t, q, p, k); const p2 = [p[0], 1.93, p[2]], q2 = [q[0], 1.93, q[2]]; b.tri(p, p2, q, k); b.tri(q, p2, q2, k); b.tri(p, q, p2, k); b.tri(q, q2, p2, k); } b.pop();
  b.box(0.75, 0.42, 0.45, 0.9, ry + 0.21, -3, BLUE).box(0.79, 0.1, 0.49, 0.9, ry + 0.46, -3, FOAM); // Kühlbox
  for (let i = 0; i < 5; i++) b.cyl(0.045, 0.16, 0.7 + i * 0.1, ry + 0.59, -3.05 + (i % 2) * 0.12, i % 2 ? AMBER : STEEL, { seg: 7 });
  b.push(-3.4, ry, -5.9).box(2.6, 0.06, 1.7, 0, 0.35, 0, NIGHT, { rx: 0.3 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.box(0.58, 0.03, 0.72, -0.93 + i * 0.62, 0.395 - (j - 0.5) * 0.235, (j - 0.5) * 0.77, '#2b5f9e', { rx: 0.3 }); b.box(2.4, 0.3, 0.06, 0, 0.3, -0.7, STEEL).pop();
  b.push(3.2, ry, -6, 0.3).add(new THREE.CapsuleGeometry(0.42, 3, 3, 10), 1, 0.55, 1, 0, 0.36, 0, '#3a9a8f', { rx: Math.PI / 2 }).pop(); // umgedrehtes Kanu-Bündel / SUP
  // Leiter aufs Dach, Nebelhorn, Musikbox, Angel
  for (const s of [-0.24, 0.24]) b.rod([1.28 + s, 0, 0.78], [1.28 + s, 3.62, 0.5], 0.03, FOAM, { seg: 6 }); for (let i = 0; i < 10; i++) { const k = (i + 0.7) / 11.6; b.rod([1.04, k * 3.62, 0.78 - k * 0.28], [1.52, k * 3.62, 0.78 - k * 0.28], 0.024, RED, { seg: 6 }); }
  b.push(-4.5, ry, -0.2).cyl(0.05, 0.75, 0, 0.375, 0, DARK, { seg: 7 }).cyl(0.1, 0.22, 0, 0.8, -0.16, RED, { seg: 10, rx: Math.PI / 2 }).cone(0.24, 0.6, 0, 0.8, 0.12, AMBER, { seg: 14, rx: -Math.PI / 2 }).cyl(0.2, 0.012, 0, 0.8, 0.425, NIGHT, { seg: 14, rx: Math.PI / 2 }).pop();
  b.push(-0.9, ry, -5.6).box(0.7, 0.4, 0.26, 0, 0.2, 0, NIGHT).box(0.72, 0.05, 0.28, 0, 0.42, 0, RED).rod([-0.25, 0.44, 0], [-0.2, 0.58, 0], 0.018, STEEL).rod([0.25, 0.44, 0], [0.2, 0.58, 0], 0.018, STEEL).rod([-0.2, 0.58, 0], [0.2, 0.58, 0], 0.022, STEEL).rod([0.3, 0.42, -0.05], [0.42, 0.95, -0.12], 0.009, STEEL);
  for (const s of [-0.2, 0.2]) b.cyl(0.135, 0.02, s, 0.19, 0.135, AMBER, { rx: Math.PI / 2, seg: 14 }).cyl(0.105, 0.025, s, 0.19, 0.138, '#2a2c2e', { rx: Math.PI / 2, seg: 14 }).ball(0.035, s, 0.19, 0.15, STEEL); b.box(0.13, 0.07, 0.02, 0, 0.33, 0.135, '#ffcf87', { glow: 1.2 }).pop();
  b.rod([1.4, ry + 0.35, -7.95], [1.4, ry + 1.5, -9.9], 0.02, WOOD, { seg: 6 }).cyl(0.07, 0.06, 1.4, ry + 0.52, -8.16, STEEL, { rz: Math.PI / 2, seg: 10 }).rod([1.4, ry + 1.5, -9.9], [1.4, -0.75, -11.5], 0.004, FOAM, { seg: 3 }).ball(0.07, 1.4, -0.66, -11.5, RED); b.cyl(0.13, 0.28, 1.75, ry + 0.14, -7.95, BLUE, { seg: 10 });
  const mx = 0, mz = -7.6; b.cyl(0.055, 4.2, mx, ry + 2.1, mz, FOAM, { seg: 7, taper: 0.6 }).ball(0.12, mx, ry + 4.25, mz, '#ffe2a0', { glow: 2.5 }).rod([mx - 0.7, ry + 3.6, mz], [mx + 0.7, ry + 3.6, mz], 0.025, FOAM).box(0.5, 0.14, 0.14, mx, ry + 3, mz + 0.1, STEEL);
  for (const [x, z] of [[-5.2, 0.3], [5.2, 0.3], [-5.2, -8.3], [5.2, -8.3]]) { b.cyl(0.035, 1.4, x, ry + 0.7, z, FOAM, { seg: 6 }); pennants(b, [mx, ry + 4, mz], [x, ry + 1.4, z], 0.35, 0.42); }
  bulbs(b, [-5.2, ry + 1.35, 0.3], [0, ry + 1.35, 0.3], 0.3, 0.6); bulbs(b, [0, ry + 1.35, 0.3], [5.2, ry + 1.35, 0.3], 0.3, 0.6); b.cyl(0.03, 1.4, 0, ry + 0.7, 0.3, FOAM, { seg: 6 });
  // Bordgeräte: Steuerrad
  b.push(-4, 0, 0.42).box(0.5, 0.92, 0.32, 0, 0.46, -0.1, DARK, { top: WOOD }).box(0.62, 0.06, 0.44, 0, 0.95, -0.08, AMBER).cyl(0.05, 0.3, 0, 1.12, 0.06, AMBER, { rx: Math.PI / 2 }).torus(0.36, 0.034, 0, 1.12, 0.22, WOOD, { seg: 28, tube: 7 }).torus(0.12, 0.03, 0, 1.12, 0.22, AMBER, { seg: 16 });
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, c = Math.cos(a), d = Math.sin(a); b.rod([c * 0.05, 1.12 + d * 0.05, 0.22], [c * 0.52, 1.12 + d * 0.52, 0.22], 0.02, i ? WOOD : RED, { seg: 6 }); b.ball(0.032, c * 0.52, 1.12 + d * 0.52, 0.22, i ? DARK : RED, { sx: 1, det: 1 }); } b.pop();
  // Bestzeiten-Brett
  const { w, h } = BOARD; b.push(BOARD.x, BOARD.y, 0); for (let i = 0; i < 5; i++) b.box(w, h / 5 - 0.012, 0.05, 0, -h / 2 + (i + 0.5) * h / 5, 0.045, C('#4a2f1c').multiplyScalar(0.85 + R() * 0.3)); for (const s of [-1, 1]) b.box(w + 0.24, 0.12, 0.1, 0, s * (h / 2 + 0.05), 0.06, WOOD).box(0.12, h + 0.02, 0.1, s * (w / 2 + 0.05), 0, 0.06, WOOD); for (const x of [-1, 1]) for (const y of [-1, 1]) b.cyl(0.03, 0.02, x * (w / 2 + 0.05), y * (h / 2 + 0.05), 0.118, AMBER, { rx: Math.PI / 2 }); b.box(0.9, 0.05, 0.16, 0, h / 2 + 0.18, 0.09, '#333').ball(0.06, -0.3, h / 2 + 0.13, 0.13, '#ffe0a0', { glow: 2 }).ball(0.06, 0.3, h / 2 + 0.13, 0.13, '#ffe0a0', { glow: 2 }).pop();
  // Pfandkiste
  b.push(4, 0, 0.48); for (let i = 0; i < 3; i++) { const y = 0.12 + i * 0.2; b.box(1.1, 0.16, 0.04, 0, y, 0.29, C(WOOD).multiplyScalar(0.9 + i * 0.1)).box(1.1, 0.16, 0.04, 0, y, -0.29, WOOD).box(0.04, 0.16, 0.6, -0.55, y, 0, WOOD).box(0.04, 0.16, 0.6, 0.55, y, 0, WOOD); } for (const x of [-0.52, 0.52]) for (const z of [-0.27, 0.27]) b.box(0.08, 0.64, 0.08, x, 0.32, z, DARK); b.box(1.04, 0.05, 0.54, 0, 0.06, 0, DARK);
  for (let i = 0; i < 24; i++) { const c = [STEEL, '#3c7a4a', '#8a4b1f', AMBER, '#cfd8dc'][i % 5]; b.cyl(0.055, 0.17, -0.44 + (i % 8) * 0.125, 0.5 + R() * 0.08, -0.18 + ((i / 8) | 0) * 0.18, c, { rx: (R() - 0.5) * 1.6, rz: (R() - 0.5) * 1.6, seg: 7 }); } b.pop();
  // Grill (GIMMICKS 'grill'), Kollision x 4.05..4.55, z -3.35..-2.85
  b.push(4.3, ry, -3.1); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.rod([Math.cos(a) * 0.12, 0.6, Math.sin(a) * 0.12], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.014, STEEL, { seg: 5 }); } b.ball(0.25, 0, 0.7, 0, '#1e2226', { sy: 0.7, det: 2 }).torus(0.25, 0.013, 0, 0.72, 0, STEEL, { rx: Math.PI / 2 }).cyl(0.235, 0.01, 0, 0.876, 0, '#2a2a2a', { seg: 16 }); for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(0.018, 0.13, 2, 6), 1, 1, 1, -0.1 + i * 0.065, 0.9, 0, '#a5482a', { rx: Math.PI / 2 }); b.pop();
  ring(b, 3.45, 1.55, 0.1, 0, 0.32); ring(b, -5.08, 1.05, -2.85, -Math.PI / 2); ring(b, 5.08, 1.05, -5.15, Math.PI / 2);
  // Heckleiter: vom Wasser aufs Dach, Geländerlücke x -4,65..-3,75
  for (const x of [-4.65, -3.75]) b.cyl(0.03, 0.92, x, ry + 0.46, -8.3, FOAM, { seg: 6 });
  // zwei Teile: Badeleiter frei vor dem Rumpf mit Griffbögen auf das Achterdeck, darüber die Dachleiter vom Achterdeck aus
  { const zw = -10.08, z0 = -9.05, z1 = -8.42, y1 = 3.7, zAt = (y) => z0 + (z1 - z0) * y / y1;
    for (const x of [-4.45, -3.95]) {
      const pts = [[x, -1.6, zw], [x, 0.62, zw], [x, 0.8, zw + 0.14], [x, 0.8, -9.62], [x, 0.66, -9.5], [x, 0.02, -9.5]]; for (let i = 1; i < pts.length; i++) b.rod(pts[i - 1], pts[i], 0.032, FOAM, { seg: 6 });
      b.rod([x, -0.14, zw], [x, -0.14, -9.55], 0.022, STEEL, { seg: 5 }).rod([x, -0.95, zw], [x, -0.95, -9.4], 0.022, STEEL, { seg: 5 }).box(0.12, 0.03, 0.12, x, 0.035, -9.5, STEEL);
      b.rod([x, 0.02, z0], [x, y1, z1], 0.032, FOAM, { seg: 6 }).rod([x, y1, z1], [x, y1 - 0.1, -8.05], 0.032, FOAM, { seg: 6 }).rod([x, y1 - 0.1, -8.05], [x, ry, -8.05], 0.026, FOAM, { seg: 6 });
      b.box(0.12, 0.03, 0.16, x, 0.035, z0, STEEL).rod([x, 2.62, -8.4], [x, 2.62, zAt(2.62)], 0.025, STEEL, { seg: 5 });
    }
    for (let i = 0; i < 6; i++) b.rod([-4.45, -1.5 + i * 0.29, zw], [-3.95, -1.5 + i * 0.29, zw], 0.026, RED, { seg: 6 });
    for (let i = 0; i < 9; i++) { const y = 0.32 + i * 0.3; b.rod([-4.45, y, zAt(y)], [-3.95, y, zAt(y)], 0.026, RED, { seg: 6 }); } }
  // Wäsche auf dem Geländer
  const towel = (x, z, len, c1, c2) => { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(0.018, 0.62 - (s > 0 ? 0.12 : 0), len / 5, x + s * 0.05, ry + 0.64 + (s > 0 ? 0.06 : 0), z + (i - 2) * len / 5, i % 2 ? c1 : c2, { rz: s * 0.05 }); b.box(0.12, 0.02, len, x, ry + 0.965, z, c1); };
  towel(5.2, -2.1, 0.8, FOAM, RED); towel(5.2, -5.2, 0.85, BLUE, '#8fc7d6'); towel(-5.2, -3.4, 0.8, AMBER, FOAM);
  const trunks = (x, z, c, d) => { b.box(0.06, 0.2, 0.46, x, ry + 0.86, z, c).box(0.075, 0.05, 0.47, x, ry + 0.95, z, FOAM); for (const s of [-1, 1]) { b.box(0.055, 0.26, 0.21, x, ry + 0.65, z + s * 0.125, c, { rx: -s * 0.12 }).box(0.06, 0.05, 0.2, x, ry + 0.56, z + s * 0.137, d, { rx: -s * 0.12 }); b.ball(0.03, x + 0.035, ry + 0.75, z + s * 0.13, d, { det: 0 }).ball(0.03, x - 0.035, ry + 0.82, z + s * 0.09, d, { det: 0 }); } };
  trunks(-5.2, -4.6, '#2f9c95', AMBER); trunks(-5.2, -2.4, '#e06a8a', FOAM); trunks(5.2, -6.6, NIGHT, RED);
  const flip = (x, y, z, a, c) => { for (const s of [-0.09, 0.09]) { b.push(x + s, y, z + s * 0.5, a + s).box(0.095, 0.025, 0.27, 0, 0.013, 0, c).rod([-0.035, 0.03, 0.0], [0, 0.06, 0.05], 0.009, FOAM).rod([0.035, 0.03, 0.0], [0, 0.06, 0.05], 0.009, FOAM).rod([0, 0.06, 0.05], [0, 0.02, 0.09], 0.009, FOAM).pop(); } };
  flip(-2.75, ry, -0.65, 0.3, AMBER); flip(2.5, ry, -0.7, -0.4, RED); flip(3.05, 0.02, -8.7, 1.1, BLUE); flip(-4.6, ry, -7.6, 2.6, '#3a7d44');
  // Heck: Taurollen, Fender, Bojen
  for (const [x, z, r] of [[2.2, -9.1, 0.26], [-2.5, -9.15, 0.24]]) { for (let i = 0; i < 4; i++) b.torus(r - (i % 2) * 0.04, 0.035, x, 0.05 + i * 0.055, z, i % 2 ? '#c9b27a' : '#e0cc98', { rx: Math.PI / 2, seg: 16, tube: 5 }); b.torus(r * 0.4, 0.035, x, 0.05, z, '#c9b27a', { rx: Math.PI / 2, seg: 10, tube: 5 }); }
  for (const x of [-1.7, 1.7, 3.1]) b.add(new THREE.CapsuleGeometry(0.13, 0.42, 3, 9), 1, 1, 1, x, -0.36, -9.98, x > 3 ? FOAM : RED).rod([x, -0.02, -9.98], [x, 0.04, -9.75], 0.014, FOAM); b.ball(0.24, 4.75, -0.25, -9.5, '#ff7a2f', { det: 2 }).rod([4.75, -0.02, -9.5], [4.4, 0.05, -9.1], 0.014, FOAM);
  // Ofenrohr außen an der Bordwand (Rauch: life.js)
  b.cyl(0.085, 4.1, -5.5, 2.75, -7.3, '#4a5157', { seg: 9 }).cyl(0.105, 0.05, -5.5, 3.2, -7.3, STEEL, { seg: 9 }).cone(0.19, 0.16, -5.5, 4.98, -7.3, '#3a4045', { seg: 9 }).cyl(0.075, 0.12, -5.5, 4.85, -7.3, '#2a2e32', { seg: 7 }).cyl(0.085, 0.55, -5.25, 0.75, -7.3, '#4a5157', { rz: Math.PI / 2, seg: 9 });
  // Blumenkästen und gestreifte Markisen an den Seitenfenstern, Blumen auch am Heck
  const blumen = (x, y, z, a, len, seed) => { const q = rng(seed); b.push(x, y, z, a); b.box(len, 0.19, 0.2, 0, 0, 0.12, '#9a5a34', { top: '#b9703f' }).box(len + 0.05, 0.035, 0.24, 0, 0.1, 0.12, FOAM).box(len - 0.08, 0.02, 0.15, 0, 0.115, 0.12, '#3b2a1e');
    const n = Math.round(len * 9); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, px = u * (len - 0.12), pz = 0.12 + (q() - 0.4) * 0.14, h = 0.09 + q() * 0.13, c = ['#e4572e', '#ff8fab', '#fff6dc', '#c1121f', '#ffd447'][(q() * 5) | 0];
      b.ball(0.07, px, 0.13 + h * 0.3, pz, '#3f7d3a', { sy: 0.8, det: 0, top: '#74a84a' }).ball(0.045, px + (q() - 0.5) * 0.05, 0.13 + h, pz + 0.02, c, { sy: 0.75, det: 1 }); if (i % 3 === 0) b.ball(0.055, px, -0.02 - q() * 0.12, 0.235, '#4d8a40', { sy: 1.5, det: 0 }).ball(0.035, px + 0.03, -0.05 - q() * 0.1, 0.265, c, { det: 1 }); } b.pop(); };
  const markise = (x, y, z, a, len, c) => { b.push(x, y, z, a); const n = Math.round(len / 0.17), s = len / n, D = 0.46, H = 0.24; for (let i = 0; i < n; i++) { const u = -len / 2 + (i + 0.5) * s, k = i % 2 ? c : FOAM; b.box(s, 0.02, Math.hypot(D, H), u, -H / 2, 0.04 + D / 2, k, { rx: Math.atan2(H, D) }).box(s, 0.09, 0.015, u, -H - 0.045, 0.04 + D, k).cyl(s / 2, 0.015, u, -H - 0.09, 0.04 + D, k, { rx: Math.PI / 2, seg: 10 }); }
    for (const e of [-1, 1]) b.rod([e * (len / 2 - 0.03), -0.42, 0.03], [e * (len / 2 - 0.03), -H, 0.04 + D], 0.01, STEEL, { seg: 4 }); b.pop(); };
  let nr = 40; for (const sx of [-1, 1]) for (const z of [-1.7, -4, -6.3]) { blumen(sx * 5.04, 0.99, z, sx * Math.PI / 2, 1.3, nr++); markise(sx * 5.02, 2.5, z, sx * Math.PI / 2, 1.65, z === -4 ? '#1c6e8c' : '#dd6a3c'); }
  for (const x of [-2.2, 2.2]) blumen(x, 0.99, -8.05, Math.PI, 2, nr++);
  // Vorderseite: Zierleisten, Wandlaternen, Blumenampeln unter der Dachkante
  b.box(9.7, 0.05, 0.03, 0, 0.66, 0.045, AMBER).box(9.9, 0.07, 0.05, 0, 2.5, 0.04, FOAM);
  for (const x of [-2.72, 2.9]) b.box(0.1, 0.2, 0.04, x, 2.06, 0.06, DARK).rod([x, 2.12, 0.07], [x, 2.16, 0.2], 0.012, DARK, { seg: 5 }).cyl(0.06, 0.15, x, 2.02, 0.2, '#ffe2a0', { seg: 8, glow: 2.2 }).cone(0.1, 0.08, x, 2.135, 0.2, DARK, { seg: 8 }).cyl(0.07, 0.02, x, 1.94, 0.2, DARK, { seg: 8 });
  for (const x of [-4.75, 4.75]) { const q = rng(x * 10 + 90 | 0); b.cone(0.17, 0.2, x, 2.08, 0.27, '#9a5a34', { seg: 9, rx: Math.PI }); for (let i = 0; i < 3; i++) { const a = i * 2.09; b.rod([x, 2.55, 0.27], [x + Math.cos(a) * 0.15, 2.17, 0.27 + Math.sin(a) * 0.15], 0.006, DARK, { seg: 3 }); } for (let i = 0; i < 16; i++) { const a = q() * 6.28, r = 0.06 + q() * 0.14, y = 2.2 - r * r * 5 + q() * 0.06; b.ball(0.075, x + Math.cos(a) * r, y, 0.27 + Math.sin(a) * r, '#3f7d3a', { det: 0, top: '#7fb04f' }).ball(0.04, x + Math.cos(a) * r * 1.25, y + 0.04, 0.27 + Math.sin(a) * r * 1.25, i % 3 ? '#e4572e' : '#ffd447', { det: 1 }); } }
  // Dachterrasse: Kübelpflanzen, Teppich, Tischchen
  const kuebel = (x, z, s) => { const q = rng(s); b.cyl(0.2, 0.34, x, ry + 0.17, z, '#b8683c', { seg: 12, taper: 1.25, top: '#d08350' }).torus(0.235, 0.025, x, ry + 0.33, z, '#d99461', { rx: Math.PI / 2, seg: 14, tube: 5 }); for (let i = 0; i < 9; i++) { const a = i * 0.7 + q(), h = 0.55 + q() * 0.4, r = 0.32 + q() * 0.2, m = [x + Math.cos(a) * r * 0.5, ry + 0.35 + h, z + Math.sin(a) * r * 0.5], e = [x + Math.cos(a) * r * 1.35, ry + 0.3 + h * 0.72, z + Math.sin(a) * r * 1.35], o = [x, ry + 0.34, z], w = 0.07, sx = -Math.sin(a) * w, sz = Math.cos(a) * w, L = [m[0] + sx, m[1], m[2] + sz], K = [m[0] - sx, m[1], m[2] - sz], c = i % 2 ? '#4d8f45' : '#6dab4c'; for (const [p, r2, t] of [[o, L, K], [L, e, K]]) { b.tri(p, r2, t, c); b.tri(p, t, r2, c); } } };
  kuebel(-4.75, -4.3, 3); kuebel(4.75, -7.6, 5); kuebel(-4.75, 0.02 - 0.9, 8);
  for (let i = 0; i < 9; i++) b.box(0.24, 0.012, 1.5, -2.8 + (i - 4) * 0.24, ry + 0.012, -1.55, ['#c4552f', '#fff6dc', '#1c6e8c'][i % 3]);
  // Silhouetten in den Fenstern
  const sil = (x, y, z, ry_, o) => { b.push(x, y, z, ry_); const c = '#6b3d1c', q = { rx: Math.PI / 2, seg: 14, glow: 0.12 }; b.cyl(0.125, 0.008, 0, 0.02, 0.073, c, q).box(0.4, 0.3, 0.008, 0, -0.32, 0.073, c, { glow: 0.12 }).cyl(0.2, 0.008, 0, -0.2, 0.0725, c, q); if (o === 1) b.box(0.07, 0.36, 0.008, 0.22, -0.02, 0.073, c, { glow: 0.12, rz: -0.35 }).cone(0.09, 0.2, 0.17, 0.24, 0.073, c, { seg: 3, rx: Math.PI, glow: 0.12 }); else if (o === 2) b.box(0.32, 0.03, 0.008, 0, 0.11, 0.0735, c, { glow: 0.12 }).box(0.2, 0.09, 0.008, 0, 0.16, 0.0735, c, { glow: 0.12 }); b.pop(); };
  sil(4.99, 1.57, -4.12, Math.PI / 2, 1); sil(4.99, 1.57, -1.55, Math.PI / 2, 2); sil(-4.99, 1.57, -6.2, -Math.PI / 2, 2); sil(-4.99, 1.57, -1.85, -Math.PI / 2, 1); sil(2.55, 1.55, -8, Math.PI, 1); sil(1.9, 1.55, -8, Math.PI, 0); sil(-2.4, 1.55, -8, Math.PI, 2);
  const mesh = b.mesh(matte(U, { rough: 0.7 }), { cast: true });
  // Schilder
  const g = [atlas.quad('ring', 0.8, 0.8, 3.45, 1.55, 0.182), atlas.quad('ring', 0.82, 0.82, 5.165, 1.05, -5.15, Math.PI / 2), atlas.quad('ring', 0.82, 0.82, -5.165, 1.05, -2.85, -Math.PI / 2), atlas.quad('pfand', 0.62, 0.2, 4, 0.33, 0.795), atlas.quad('name', 3.4, 0.62, 0, 2.02, -8.13, Math.PI), atlas.quad('name', 2.6, 0.475, 5.1, 0.42, -2.6, Math.PI / 2), atlas.quad('name', 2.6, 0.475, -5.1, 0.42, -5.4, -Math.PI / 2)];
  g.push(atlas.quad('ordnung', 0.66, 0.53, 5.075, 1.6, -2.85, Math.PI / 2), atlas.quad('anlegen', 0.66, 0.53, -5.075, 1.6, -5.15, -Math.PI / 2), atlas.quad('motor', 0.86, 0.33, 0, 1.45, -8.07, Math.PI));
  return { mesh, signs: g };
}

// Schablonenschrift für die Decksbereiche: 2 Spalten x 8 Zeilen, erst Decksbereiche, dann Pontons
function stencils() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['SUDHAUS', 'KÜHLUNG', 'TRICHTEREI', 'LEERGUT', 'VERSAND', 'MALZLAGER', 'HOPFEN', 'FEIERABEND',
    'HÄLT SCHON', 'TÜV BIS 1987', 'BADEINSEL', 'ANBAU OHNE AMT', 'PROVISORIUM', 'LEIHGABE', 'MAX. 8 MANN', 'VORSICHT DURST'].forEach((t, i) => { g.font = '900 84px Impact, "DejaVu Sans Condensed", sans-serif'; g.fillText(t, (i % 2) * 512 + 256, ((i / 2) | 0) * 128 + 68, 470); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function createBoat(U, atlas) {
  atlas.region('ring', 256, 256, (g, w) => { g.translate(w / 2, w / 2); g.fillStyle = '#14213d'; g.font = '900 38px Georgia, "DejaVu Serif", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const put = (t, a0, flip) => [...t].forEach((ch, i) => { const a = a0 + (i - (t.length - 1) / 2) * 0.34 * (flip ? -1 : 1); g.save(); g.rotate(a); g.translate(0, flip ? 102 : -102); g.fillText(ch, 0, 0); g.restore(); }); put('MIROW', 0, false); put('MIROW', 0, true); });
  atlas.region('pfand', 256, 80, (g, w, h) => { g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1c6e8c'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#14213d'; g.font = '900 44px Impact, "DejaVu Sans Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PFAND', w / 2, h / 2 + 3); });
  const schild = (id, w, h, bg, fg, lines) => atlas.region(id, w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach(([t, s], i) => { g.font = `900 ${s}px Arial, "DejaVu Sans", sans-serif`; g.fillText(t, w / 2, h * (i + 0.62) / (lines.length + 0.2), w - 28); }); });
  schild('ordnung', 256, 204, '#fff6dc', '#14213d', [['BORDORDNUNG', 28], ['1. Käpt’n hat recht.', 21], ['2. Käpt’n hat Durst.', 21], ['3. Siehe 2.', 21]]); schild('anlegen', 256, 204, '#f5b700', '#14213d', [['ANLEGEN NUR', 28], ['MIT GRUND', 28], ['(Bier ist ein Grund)', 20]]);
  atlas.region('name', 700, 128, (g, w, h) => { g.fillStyle = '#14213d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f5b700'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#fff6dc'; g.font = 'italic 900 66px Georgia, "DejaVu Serif", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MS Dosenperle', w / 2, h / 2 + 3); });
  schild('motor', 312, 120, '#e4572e', '#fff6dc', [['MOTOR: NUR DEKO', 27], ['Treiben lassen.', 23]]);
  const boatGroup = new THREE.Group(), deckGroup = new THREE.Group(); boatGroup.name = 'boat'; deckGroup.name = 'deck'; boatGroup.add(deckGroup);
  const { mesh, signs } = cabin(U, atlas); boatGroup.add(mesh);
  U.uStencil.value = stencils();
  const deck = createDeck(U, deckGroup);
  return { boatGroup, deckGroup, signs, setDeck: deck.setDeck, setPontons: deck.setPontons, pontonGhost: deck.ghost, update: deck.update };
}
