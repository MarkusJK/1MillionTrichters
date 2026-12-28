// Hausboot: Rumpf, Kajüte, Dachterrasse, Bordgeräte, wachsendes Deck.
import * as THREE from 'three';
import { ACTS } from '../../../shared/defs.js';
import { Builder, matte, clamp, rng, onReflect, C } from './common.js';

const WOOD = '#a8703f', DARK = '#6b4325', CREAM = '#f6ead0', BLUE = '#1c6e8c', RED = '#e4572e', AMBER = '#f5b700', FOAM = '#fff6dc', STEEL = '#aeb9bf', NIGHT = '#22344f';
const PEN = [RED, AMBER, FOAM, BLUE, '#3a7d44', '#ff8fab'];
const BULB = ['#ffc163', '#ffc163', '#ff8f5a', '#ffd98a', '#ffc163', '#8fd6c0'];
// Bestzeiten-Brett: Fläche für die Schrift (Models-Modul legt den Text bei z = BOARD.z darüber)
export const BOARD = { x: 0, y: 1.55, z: 0.1, w: 1.7, h: 1.2 };

function bulbs(b, a, c, sag, step, r = 0.055) { // Lichterkette mit Kabel
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.max(2, Math.round(L / step)); let pr = a; b.anchor = 'self';
  for (let i = 1; i <= n; i++) { const k = i / n, p = [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (c[2] - a[2]) * k]; b.rod(pr, p, 0.009, '#2b2420', { seg: 3 }); pr = p; if (i < n) { b.anchor = [p[0], p[2]]; if (step < 0.7) b.cyl(0.02, 0.05, p[0], p[1] - 0.025, p[2], '#2b2420', { seg: 5 }); b.ball(r, p[0], p[1] - (step < 0.7 ? 0.09 : 0.05), p[2], BULB[i % 6], { glow: 2.6, det: 0 }); b.anchor = 'self'; } }
  b.anchor = null;
}
function pennants(b, a, c, sag, step) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.round(L / step), dx = (c[0] - a[0]) / L, dz = (c[2] - a[2]) / L;
  const at = (k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (c[2] - a[2]) * k]; let pr = a;
  for (let i = 1; i <= n; i++) { const p = at(i / n); b.rod(pr, p, 0.007, '#efe6d2', { seg: 3 }); const m = at((i - 0.5) / n), w = 0.13; const q = [[m[0] - dx * w, m[1], m[2] - dz * w], [m[0] + dx * w, m[1], m[2] + dz * w], [m[0] + 0.03, m[1] - 0.32, m[2] + 0.03]]; b.tri(q[0], q[1], q[2], PEN[i % 6]); b.tri(q[1], q[0], q[2], PEN[i % 6]); pr = p; }
}
function ring(b, x, y, z, ry, r = 0.33) { // Rettungsring: vier rote, vier weiße Segmente
  b.push(x, y, z, ry); for (let i = 0; i < 8; i++) b.torus(r, 0.075, 0, 0, 0, i % 2 ? '#f4efe2' : RED, { rz: i * Math.PI / 4 + (i % 2 ? 0 : 0), seg: 5, tube: 8, arc: Math.PI / 4 }); b.pop();
}
function window_(b, w, h, x, y, z, ry, warm = '#ffcf87') {
  b.push(x, y, z, ry); b.box(w + 0.2, h + 0.2, 0.08, 0, 0, 0.02, BLUE); b.box(w, h, 0.04, 0, 0, 0.05, '#3a5a6b', { top: warm, glow: 0.55 }); b.box(0.045, h, 0.05, 0, 0, 0.065, FOAM); b.box(w, 0.045, 0.05, 0, h * 0.18, 0.065, FOAM); b.box(w + 0.34, 0.06, 0.2, 0, -h / 2 - 0.12, 0.1, WOOD);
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
  window_(b, 1.5, 0.95, -2.2, 1.62, 0.02, 0); window_(b, 0.7, 0.95, -4.05, 1.62, 0.02, 0);
  for (const sx of [-1, 1]) for (const z of [-1.7, -4, -6.3]) window_(b, 1.35, 0.95, sx * 4.99, 1.6, z, sx * Math.PI / 2);
  window_(b, 2.2, 0.95, -2.2, 1.6, -8, Math.PI); window_(b, 2.2, 0.95, 2.2, 1.6, -8, Math.PI);
  b.push(2.15, 0, 0.02).box(1.12, 2.16, 0.1, 0, 1.08, 0.01, FOAM).box(0.94, 2.04, 0.08, 0, 1.02, 0.05, '#c4552f', { top: '#dd6a3c' }); for (const y of [0.35, 0.68]) b.box(0.74, 0.24, 0.02, 0, y, 0.095, '#a84425');
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.box(0.1, 0.05, 0.03, Math.cos(a) * 0.25, 1.5 + Math.sin(a) * 0.25, 0.1, FOAM, { rz: a + Math.PI / 2 }); } b.cyl(0.23, 0.03, 0, 1.5, 0.09, '#ffcf87', { rx: Math.PI / 2, glow: 0.7, seg: 16 }).ball(0.045, -0.36, 1.02, 0.13, AMBER).box(1.2, 0.05, 0.5, 0, 0.03, 0.25, '#7b8f57').pop();
  // Dach mit Terrasse
  b.box(10.7, 0.16, 8.9, 0, 2.64, -4, FOAM).box(10.76, 0.07, 8.96, 0, 2.6, -4, AMBER); for (let i = 0; i < 26; i++) b.box(0.38, 0.03, 8.6, -5.1 + i * 0.408, 2.735, -4, C(WOOD).multiplyScalar(0.85 + R() * 0.35));
  const ry = 2.75, post = []; for (let i = 0; i <= 6; i++) for (const z of [0.3, -8.3]) post.push([-5.2 + i * 10.4 / 6, z]); for (let i = 1; i < 5; i++) for (const x of [-5.2, 5.2]) post.push([x, 0.3 - i * 8.6 / 5]);
  for (const [x, z] of post) b.cyl(0.03, 0.92, x, ry + 0.46, z, FOAM, { seg: 6 });
  for (const [y, r, c] of [[0.92, 0.035, WOOD], [0.62, 0.012, STEEL], [0.32, 0.012, STEEL]]) { b.rod([-5.2, ry + y, -8.3], [5.2, ry + y, -8.3], r, c, { seg: 5 }); b.rod([-5.2, ry + y, 0.3], [0, ry + y, 0.3], r, c, { seg: 5 }); b.rod([1.733, ry + y, 0.3], [5.2, ry + y, 0.3], r, c, { seg: 5 }); for (const x of [-5.2, 5.2]) b.rod([x, ry + y, 0.3], [x, ry + y, -8.3], r, c, { seg: 5 }); }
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
  // Grill
  b.push(-1.55, 0, 0.42); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.rod([Math.cos(a) * 0.12, 0.6, Math.sin(a) * 0.12], [Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26], 0.014, STEEL, { seg: 5 }); } b.ball(0.25, 0, 0.7, 0, '#1e2226', { sy: 0.7, det: 2 }).torus(0.25, 0.013, 0, 0.72, 0, STEEL, { rx: Math.PI / 2 }).cyl(0.235, 0.01, 0, 0.876, 0, '#2a2a2a', { seg: 16 }); for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(0.018, 0.13, 2, 6), 1, 1, 1, -0.1 + i * 0.065, 0.9, 0, '#a5482a', { rx: Math.PI / 2 }); b.pop();
  ring(b, 3.45, 1.55, 0.1, 0, 0.32); ring(b, -5.08, 1.05, -2.85, -Math.PI / 2); ring(b, 5.08, 1.05, -5.15, Math.PI / 2);
  // Geranienkästen
  for (const [x, z, a] of [[-2.2, 0.12, 0]]) { b.push(x, 0.98, z, a).box(1.5, 0.16, 0.18, 0, 0, 0, '#8a4b2f'); for (let i = 0; i < 30; i++) b.ball(0.045 + R() * 0.03, -0.7 + i * 0.048, 0.12 + R() * 0.06, (R() - 0.5) * 0.12, i % 3 ? '#4d8a3d' : RED, { det: 0 }); b.pop(); }
  const mesh = b.mesh(matte(U, { rough: 0.7 }), { cast: true });
  // Schilder
  const g = [atlas.quad('ring', 0.8, 0.8, 3.45, 1.55, 0.182), atlas.quad('ring', 0.82, 0.82, 5.165, 1.05, -5.15, Math.PI / 2), atlas.quad('ring', 0.82, 0.82, -5.165, 1.05, -2.85, -Math.PI / 2), atlas.quad('pfand', 0.62, 0.2, 4, 0.33, 0.795), atlas.quad('name', 3.4, 0.62, 0, 2.02, -8.13, Math.PI), atlas.quad('name', 2.6, 0.475, 5.1, 0.42, -2.6, Math.PI / 2), atlas.quad('name', 2.6, 0.475, -5.1, 0.42, -5.4, -Math.PI / 2)];
  return { mesh, signs: g };
}

function deckGeo(act) {
  const d = ACTS[act - 1].deck, hx = d.x1, z1 = d.z1, b = new Builder(true), R = rng(act * 77);
  b.anchor = 'self';
  // Oberfläche unterteilt, damit Vertexfarben/Fog sauber bleiben
  b.box(hx * 2, 0.14, z1, 0, -0.07, z1 / 2, '#8a5a32');
  const steps = Math.round(z1 / (act > 3 ? 4 : 3)); for (let i = 0; i <= steps; i++) b.box(hx * 2 - 0.1, 0.18, 0.16, 0, -0.23, 0.15 + i * (z1 - 0.3) / steps, DARK);
  for (const s of [-1, 1]) { b.box(0.14, 0.24, z1 + 0.14, s * (hx + 0.07), -0.05, z1 / 2 + 0.07, '#8d5b34'); b.box(0.04, 0.05, z1 + 0.14, s * (hx + 0.145), 0.0, z1 / 2 + 0.07, AMBER, { glow: act > 3 ? 0.4 : 0 }); if (hx > 5) b.box(hx - 5, 0.24, 0.14, s * (hx + 5) / 2, -0.05, -0.07, '#8d5b34'); }
  b.box(hx * 2 + 0.28, 0.24, 0.14, 0, -0.05, z1 + 0.07, '#8d5b34'); b.box(hx * 2 + 0.28, 0.05, 0.04, 0, 0, z1 + 0.145, AMBER, { glow: act > 3 ? 0.4 : 0 });
  // Fässer als Schwimmer
  const BC = ['#23708f', '#c0502c', '#23708f', '#d99a1c', '#2c5f72', '#8c3d26'];
  const barrel = (x, z, ry) => { const c = C(BC[(R() * 6) | 0]).multiplyScalar(0.8 + R() * 0.3); b.anchor = [x, z]; b.push(x, -0.56, z, ry).cyl(0.36, 1.12, 0, 0, 0, c, { rx: Math.PI / 2, seg: 11 }); for (const k of act > 2 ? [-0.3, 0.3] : [-0.5, 0.17, 0.5]) b.cyl(0.378, 0.05, 0, 0, k, C(c).multiplyScalar(0.75), { rx: Math.PI / 2, seg: 11 }); b.pop(); };
  // Ab Akt 3 wechseln sich lange Stahlschwimmer mit Fassgruppen ab
  const tube = (x, z, ry) => { b.anchor = [x, z]; b.push(x, -0.52, z, ry).cyl(0.4, 3.7, 0, 0, 0, '#8fa0a6', { rx: Math.PI / 2, seg: 12 }).cyl(0.412, 0.5, 0, 0, 0, R() < 0.5 ? BLUE : RED, { rx: Math.PI / 2, seg: 12 }); for (const k of [-1.7, 1.7]) b.cyl(0.42, 0.08, 0, 0, k, '#4d5a60', { rx: Math.PI / 2, seg: 12 }); b.pop(); };
  const row = (len, put) => { let u = 0.9, i = 0; while (u < len - 0.9) { if (i++ % 2 && u + 4 < len) { put(u + 1.85, tube); u += 4.05; } else for (let j = 0; j < 3 && u < len - 0.9; j++, u += 1.3) put(u + 0.35, barrel); } };
  if (act > 2) { for (const s of [-1, 1]) row(z1, (u, f) => f(s * (hx - 0.42), u, 0)); row(hx * 2 - 1, (u, f) => f(-hx + 0.5 + u, z1 - 0.42, Math.PI / 2)); for (const s of [-1, 1]) row(hx - 6, (u, f) => f(s * (5.8 + u), 0.4, Math.PI / 2)); }
  const nz = act > 2 ? 0 : Math.floor((z1 - 0.6) / 1.35), nx = act > 2 ? 0 : Math.floor((hx * 2 - 0.8) / 1.35);
  for (let i = 0; i < nz; i++) for (const s of [-1, 1]) barrel(s * (hx - 0.36), 0.9 + i * (z1 - 1.8) / Math.max(1, nz - 1), 0);
  for (let i = 0; i < nx; i++) { const x = -hx + 1.5 + i * (hx * 2 - 3) / Math.max(1, nx - 1); barrel(x, z1 - 0.38, Math.PI / 2); if (Math.abs(x) > 5.6) barrel(x, 0.38, Math.PI / 2); }
  // Leitern (außen, reichen ins Wasser)
  const ladder = (x, z, ry) => { b.anchor = [x, z]; b.push(x, 0, z, ry); for (const s of [-0.24, 0.24]) { b.rod([s, -1.55, 0.2], [s, 0.72, 0.2], 0.028, FOAM, { seg: 6 }); b.rod([s, 0.72, 0.2], [s, 0.72, -0.12], 0.028, FOAM, { seg: 6 }); b.rod([s, 0.72, -0.12], [s, 0.02, -0.12], 0.028, FOAM, { seg: 6 }); } for (let i = 0; i < 6; i++) b.rod([-0.24, -1.4 + i * 0.27, 0.2], [0.24, -1.4 + i * 0.27, 0.2], 0.024, RED, { seg: 6 }); b.pop(); };
  // immer mittig zwischen zwei Masten, in jedem zweiten Feld
  const kz = Math.max(1, Math.round(z1 / 8)), kx = [1, 3, 3, 5, 7][act - 1], lz = [], lx = kx === 1 ? [-hx * 0.45, hx * 0.45] : [];
  for (let i = 0; i < kz; i += 2) lz.push((i + 0.5) * z1 / kz); for (let i = 0; i < kx && kx > 1; i += 2) lx.push(-hx + (i + 0.5) * 2 * hx / kx);
  for (const z of lz) { ladder(hx + 0.15, z, Math.PI / 2); ladder(-hx - 0.15, z, -Math.PI / 2); } for (const x of lx) ladder(x, z1 + 0.15, 0);
  // Laternenmasten außerhalb des Rasters, Lichterketten dazwischen
  const H = 2.75, ox = hx + 0.12, oz = z1 + 0.12, bs = [0.62, 0.66, 0.75, 0.9, 1][act - 1], L = [], F = [];
  for (let i = 0; i <= kz; i++) L.push(i === 0 ? (hx > 5 ? 0.1 : null) : i === kz ? oz : i * z1 / kz);
  for (let i = 0; i <= kx; i++) F.push(-ox + i * 2 * ox / kx);
  const pole = (x, z, corner) => { b.anchor = [x, z]; b.cyl(0.055, H + 0.25, x, H / 2 - 0.05, z, DARK, { seg: 7, top: WOOD }); b.ball(0.075, x, H + 0.12, z, AMBER, { det: 1 }); if (corner) { b.cyl(0.085, 0.5, x, -0.1, z, FOAM, { seg: 8 }); b.box(0.2, 0.26, 0.2, x, 1.9, z, '#2a2f33').box(0.15, 0.18, 0.21, x, 1.9, z, '#ffd58a', { glow: 1.8 }).box(0.21, 0.18, 0.15, x, 1.9, z, '#ffd58a', { glow: 1.8 }).cone(0.18, 0.12, x, 2.09, z, '#2a2f33', { seg: 4, ry: Math.PI / 4 }); } };
  for (const s of [-1, 1]) { let p = null; for (const z of L) { if (z === null) { p = [s * 5.2, 4.1, 0.3]; continue; } pole(s * ox, z, z === oz); if (p) bulbs(b, p, [s * ox, H, z], 0.38, bs); else bulbs(b, [s * 5.2, 4.1, 0.3], [s * ox, H, z], 0.3, bs); p = [s * ox, H, z]; } }
  for (let i = 0; i <= kx; i++) { if (i > 0 && i < kx) pole(F[i], oz, false); if (i > 0) { bulbs(b, [F[i - 1], H, oz], [F[i], H, oz], 0.38, bs); if (act > 1 && i % 2 === 0) { b.anchor = 'self'; pennants(b, [F[i - 1], H - 0.3, oz], [F[i], H - 0.3, oz], 0.42, 0.55); b.anchor = null; } } }
  // Rettungsringe an jedem zweiten Mast, außen
  if (act > 1) for (const s of [-1, 1]) for (let i = 1; i < kz; i += 2) { b.anchor = [s * ox, i * z1 / kz]; ring(b, s * (ox + 0.1), 1.35, i * z1 / kz, s * Math.PI / 2, 0.3); }
  // Fender, Klampen, Taurollen
  const fs = act > 3 ? 3.7 : 2.6; for (let i = 0; i < z1 / fs; i++) for (const s of [-1, 1]) { const z = 1.3 + i * fs; if (z > z1 - 0.4 || lz.some((l) => Math.abs(l - z) < 0.7)) continue; b.anchor = [s * hx, z]; if (act >= 3 && i % 2) b.torus(0.27, 0.1, s * (hx + 0.25), -0.38, z, '#2a2c2e', { ry: Math.PI / 2, seg: 14 }); else b.add(new THREE.CapsuleGeometry(0.1, 0.36, 3, 8), 1, 1, 1, s * (hx + 0.25), -0.36, z, i % 2 ? FOAM : RED).rod([s * (hx + 0.2), -0.1, z], [s * (hx + 0.1), 0.06, z], 0.012, FOAM); }
  for (const s of [-1, 1]) for (const z of [0.9, z1 - 0.9]) { b.anchor = [s * hx, z]; b.box(0.07, 0.08, 0.3, s * (hx + 0.07), 0.13, z, STEEL).box(0.06, 0.07, 0.08, s * (hx + 0.07), 0.08, z, STEEL); }
  return b.build();
}

// Schablonenschrift für die Decksbereiche: 2 Spalten x 4 Zeilen
function stencils() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['SUDHAUS', 'KÜHLUNG', 'TRICHTEREI', 'LEERGUT', 'VERSAND', 'MALZLAGER', 'HOPFEN', 'FEIERABEND'].forEach((t, i) => { g.font = '900 84px Impact, "DejaVu Sans Condensed", sans-serif'; g.fillText(t, (i % 2) * 512 + 256, ((i / 2) | 0) * 128 + 68, 470); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function createBoat(U, atlas) {
  atlas.region('ring', 256, 256, (g, w) => { g.translate(w / 2, w / 2); g.fillStyle = '#14213d'; g.font = '900 38px Georgia, "DejaVu Serif", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const put = (t, a0, flip) => [...t].forEach((ch, i) => { const a = a0 + (i - (t.length - 1) / 2) * 0.34 * (flip ? -1 : 1); g.save(); g.rotate(a); g.translate(0, flip ? 102 : -102); g.fillText(ch, 0, 0); g.restore(); }); put('MIROW', 0, false); put('MIROW', 0, true); });
  atlas.region('pfand', 256, 80, (g, w, h) => { g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1c6e8c'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#14213d'; g.font = '900 44px Impact, "DejaVu Sans Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PFAND', w / 2, h / 2 + 3); });
  atlas.region('name', 700, 128, (g, w, h) => { g.fillStyle = '#14213d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f5b700'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.fillStyle = '#fff6dc'; g.font = 'italic 900 66px Georgia, "DejaVu Serif", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MS Dosenperle', w / 2, h / 2 + 3); });
  const boatGroup = new THREE.Group(), deckGroup = new THREE.Group(); boatGroup.name = 'boat'; deckGroup.name = 'deck'; boatGroup.add(deckGroup);
  const { mesh, signs } = cabin(U, atlas); boatGroup.add(mesh);
  U.uStencil.value = stencils();
  const deckMat = matte(U, { mode: 'deck', rough: 0.72 }); const deck = new THREE.Mesh(new THREE.BufferGeometry(), deckMat); deck.castShadow = deck.receiveShadow = true; deck.frustumCulled = false; deckGroup.add(deck);
  let from = null, to = ACTS[0].deck, k = 1;
  function setDeck(act, animate) {
    const cur = { hx: U.uDeck.value.x, z1: U.uDeck.value.y }; deck.geometry.dispose(); deck.geometry = deckGeo(act); to = ACTS[act - 1].deck; from = cur; k = animate ? 0 : 1; apply(); onReflect(boatGroup);
  }
  function apply() { const u = k - 1, e = k >= 1 ? 1 : 1 + 2.2 * u * u * u + 1.2 * u * u; const hx = from.hx + (to.x1 - from.hx) * e, z1 = from.z1 + (to.z1 - from.z1) * e; U.uDeck.value.set(hx, z1, 0, 0); U.uGrow.value.set(hx / to.x1, z1 / to.z1); }
  return { boatGroup, deckGroup, signs, setDeck, update(dt) { if (k < 1) { k = clamp(k + dt / 3, 0, 1); apply(); } } };
}
