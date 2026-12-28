// Harpunen-Netzwerfer, geteilt von Ego-Ansicht und Figuren
import { PAL as C } from './kit.js';
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
/** Harpunen-Netzwerfer; Lauf nach +z (fwd=0) oder nach -z (fwd=1). Ursprung Griff */
export function gunGeo(g, x, y, z, s, fwd, net = true) {
  g.push(x, y, z, 0, fwd ? PI : 0, 0, s); g.box(0.05, 0.075, 0.42, 0, -0.02, -0.02, C.wood, { b: 0.018, m: 'matte' }); g.box(0.045, 0.13, 0.12, 0, -0.07, -0.27, C.wood, { b: 0.018, m: 'matte' }); g.cyl(0.032, 0.036, 0.4, 0, -0.125, 0.2, C.see, { r: [PI / 2, 0, 0], seg: 12 }); g.cyl(0.0385, 0.0385, 0.03, 0, 0.06, 0.06, C.brass, { r: [PI / 2, 0, 0], seg: 12 }); g.cyl(0.075, 0.034, 0.12, 0, 0.015, 0.45, C.amber, { r: [PI / 2, 0, 0], seg: 16 }); g.tor(0.075, 0.009, 0, 0.075, 0.51, C.red, { r: [0, 0, 0], seg: 18 });
  g.cyl(0.042, 0.042, 0.05, -0.06, -0.045, 0.06, C.foam, { r: [0, 0, PI / 2], seg: 14 }); for (const k of [-0.034, -0.086]) g.cyl(0.054, 0.054, 0.008, k, -0.024, 0.06, C.red, { r: [0, 0, PI / 2], seg: 14 }); g.box(0.012, 0.03, 0.03, 0, 0.1, 0.12, C.dark, { b: 0.004 });
  g.pop(); if (net) loadGeo(g, x, y, z, s, fwd); return g;
}
/** gefaltetes Netz mit Harpunenspitze in der Mündung */
export function loadGeo(g, x, y, z, s, fwd) { g.push(x, y, z, 0, fwd ? PI : 0, 0, s); g.ico(0.088, 0, 0.075, 0.55, C.foam, { d: 1, m: 'matte', s: [1, 1, 0.9] }); for (let i = 0; i < 3; i++) g.tor(0.09, 0.006, 0, 0.075, 0.55, '#c9b98a', { r: [i * 1.05, i * 0.5, 0], seg: 12, segT: 4, m: 'matte' }); g.cyl(0, 0.022, 0.09, 0, 0.03, 0.67, C.steel, { r: [PI / 2, 0, 0], seg: 6, m: 'metal' }); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; g.ball(0.014, cos(a) * 0.09, 0.075 + sin(a) * 0.09, 0.53, C.red, { seg: 6, segV: 4 }); } g.pop(); return g; }
