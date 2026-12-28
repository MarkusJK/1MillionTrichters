// Geometrien und Animationen aller Gebäude. Vorderseite +z, Ursprung Mitte Footprint auf Deckhöhe.
// Teil: {g:Geo, anim?(o,c,i), n?:Kopien, glass?, cast?}. c = {t,p Fortschritt,run 0..1,ph Laufphase,buf,fill,st,seed}
import { Geo, PAL as C, clamp, smooth } from './kit.js';
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
export const BELT_Y = 0.3;

const skid = (g, w, d = w, col = C.woodD, z = 0) => { g.box(w, 0.12, d, 0, 0.06, z, col, { m: 'matte' }); for (const x of [-1, 1]) g.box(0.16, 0.08, d * 0.96, x * (w / 2 - 0.2), 0, z, C.dark, { m: 'matte' }); return g; };
const bolts = (g, r, y, n, s = 0.03) => { for (let i = 0; i < n; i++) g.ico(s, cos(i / n * PI * 2) * r, y, sin(i / n * PI * 2) * r, C.brass, { d: 0, m: 'metal' }); };

/** Ausgabe-Schacht: Mündung bei z=0, reicht 0,5 nach hinten */
export function chuteGeo() {
  const g = new Geo();
  for (const x of [-1, 1]) g.box(0.1, 0.66, 0.5, x * 0.33, 0.02, -0.26, C.amber);
  g.box(0.6, 0.24, 0.5, 0, 0.02, -0.26, C.steelD); g.box(0.6, 0.44, 0.06, 0, 0.24, -0.46, '#0c0e12', { m: 'black' });
  g.add(boxG(0.76, 0.07, 0.56), 0, 0.72, -0.25, C.amber, { r: [0.38, 0, 0] });
  g.label('arrow', 0.5, 0.46, 0, 0.765, -0.235, { r: [-PI / 2 + 0.38, 0, 0], glow: 0.55 });
  g.box(0.56, 0.04, 0.3, 0, 0.255, -0.12, C.steel, { m: 'metal' });
  for (let i = 0; i < 3; i++) g.cyl(0.03, 0.03, 0.54, 0, 0.02, -0.06 - i * 0.12, C.steel, { r: [0, 0, PI / 2], m: 'metal' });
  return g;
}
import { chamferBox } from './kit.js';
const boxG = (w, h, d) => chamferBox(w, h, d, 0.025);
/** Einlass: blauer Rahmen mit Gummilamellen */
export function inletGeo() {
  const g = new Geo();
  for (const x of [-1, 1]) g.box(0.09, 0.66, 0.4, x * 0.33, 0.02, -0.21, '#2a86b4');
  g.box(0.75, 0.09, 0.42, 0, 0.64, -0.21, '#2a86b4'); g.box(0.6, 0.24, 0.4, 0, 0.02, -0.21, C.steelD); g.box(0.6, 0.42, 0.05, 0, 0.24, -0.37, '#0c0e12', { m: 'black' });
  for (let i = 0; i < 5; i++) g.box(0.1, 0.2, 0.012, -0.22 + i * 0.11, 0.44, -0.05, '#3b4048', { r: [-0.12 - (i % 2) * 0.12, 0, 0], b: 0.004, m: 'matte' });
  return g;
}

/* ---------- Bänder ---------- */
export function beltFrame() { const g = new Geo();
  for (const x of [-1, 1]) { g.box(0.09, 0.17, 1.0, x * 0.445, 0.18, 0, C.amber, { b: 0.02 }); for (const z of [-0.3, 0.3]) g.box(0.07, 0.2, 0.09, x * 0.43, 0, z, C.dark, { b: 0.01, m: 'matte' }); }
  g.box(0.8, 0.1, 0.98, 0, 0.17, 0, C.dark, { b: 0.01, m: 'matte' }); return g; }
// Kurve: Drehpunkt (-.5,.5), Zufluss von -x, Abfluss nach +z. sg=-1 spiegelt.
function arc(r0, r1, y, sg, vdir, N = 8) { const P = [], U = [], I = []; for (let i = 0; i <= N; i++) { const a = i / N * PI / 2; for (const r of [r0, r1]) { P.push(sg * (-0.5 + sin(a) * r), y, 0.5 - cos(a) * r); U.push((r - r0) / (r1 - r0), vdir * i / N); } } for (let i = 0; i < N; i++) { const a = i * 2; sg > 0 ? I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } return [P, U, I]; }
export function cornerFrame(sg) { const g = new Geo(), N = 8;
  for (const [r, h] of [[0.055, 1], [0.945, 1]]) for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * PI / 2, L = r * PI / 2 / N * 1.12 + 0.02; g.box(L, 0.17 * h, 0.09, sg * (-0.5 + sin(a) * r), 0.18, 0.5 - cos(a) * r, C.amber, { r: [0, sg * -a, 0], b: 0.015 }); }
  for (const a of [0.35, 1.2]) g.box(0.08, 0.2, 0.08, sg * (-0.5 + sin(a) * 0.93), 0, 0.5 - cos(a) * 0.93, C.dark, { m: 'matte' });
  g.box(0.5, 0.08, 0.5, sg * -0.12, 0.17, 0.12, C.dark, { m: 'matte' }); return g; }
export function beltSurface(THREE, kind) { let P, U, I; if (!kind) { P = [-0.4, BELT_Y, -0.5, 0.4, BELT_Y, -0.5, -0.4, BELT_Y, 0.5, 0.4, BELT_Y, 0.5]; U = [0, 0, 1, 0, 0, 1, 1, 1]; I = [0, 2, 1, 1, 2, 3]; } else [P, U, I] = arc(0.1, 0.9, BELT_Y, kind, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
export function splitterParts() { const a = new Geo(), b = new Geo();
  for (const x of [-1, 1]) for (const z of [-1, 1]) a.box(0.14, 0.68, 0.14, x * 0.42, 0, z * 0.42, C.see);
  a.box(0.98, 0.16, 0.98, 0, 0.64, 0, C.see); a.box(0.9, 0.24, 0.9, 0, 0.03, 0, C.dark, { m: 'matte' }); a.cyl(0.4, 0.42, 0.04, 0, 0.8, 0, C.night);
  b.cyl(0.13, 0.15, 0.14, 0, 0, 0, C.red); for (let i = 0; i < 3; i++) { const q = (i - 1) * PI / 2; b.push(0, 0.05, 0, 0, q, 0); b.box(0.1, 0.05, 0.2, 0, 0, 0.2, C.amber, { glow: 0.3 }); b.cyl(0.0, 0.13, 0.12, 0, -0.035, 0.34, C.amber, { seg: 3, r: [PI / 2, 0, 0], s: [1, 1, 0.4], glow: 0.3 }); b.pop(); }
  return [a, b]; }
export function tunnelGeo(exit) { const g = new Geo(), s = exit ? 1 : -1, N = 7; // Mündung bei z = s*.5
  for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * PI; g.box(0.23, 0.09, 0.62, cos(a) * 0.43, 0.32 + sin(a) * 0.4, s * 0.16, i % 2 ? C.amber : C.night, { r: [0, 0, a - PI / 2], b: 0.02 }); }
  for (const x of [-1, 1]) g.box(0.09, 0.36, 0.62, x * 0.44, 0, s * 0.16, C.steelD);
  g.add(boxG(0.86, 0.06, 0.62), 0, 0.42, -s * 0.24, C.steelD, { r: [s * 0.95, 0, 0] });
  g.box(0.84, 0.72, 0.03, 0, 0.02, s * -0.02, '#07080a', { m: 'black' }); g.box(0.8, 0.05, 0.5, 0, 0.24, s * 0.25, C.rubber, { m: 'matte' });
  g.label('arrow', 0.34, 0.34, 0, 0.79, s * 0.17, { r: [-PI / 2, 0, 0], glow: 0.5 }); return g; }

/* ---------- Maschinen ---------- */
const wobble = (o, c, a = 0.006) => { o.position.x += sin(c.ph * 41) * a * c.run; o.position.z += cos(c.ph * 37) * a * c.run; };
export const MODELS = {
  malt() {
    const a = skid(new Geo(), 1.86), b = new Geo(), f = new Geo(), s = new Geo();
    for (const x of [-1, 1]) for (const z of [-1, 1]) { a.rod([x * 0.66, 0.15, z * 0.56 - 0.1], [x * 0.52, 1.2, z * 0.46 - 0.1], 0.05, C.red, { square: 1 }); }
    a.rod([-0.62, 0.4, -0.62], [0.6, 0.9, -0.62], 0.03, C.red); a.rod([0.62, 0.4, -0.62], [-0.6, 0.9, -0.62], 0.03, C.red);
    a.box(0.7, 0.36, 0.66, 0, 0.16, -0.12, C.wood, { m: 'matte' }); a.box(0.56, 0.02, 0.52, 0, 0.51, -0.12, '#e3b45a', { m: 'matte' });
    b.push(0, 0, -0.1);
    b.cyl(0.74, 0.74, 1.12, 0, 1.2, 0, C.cream, { seg: 18 }); for (const y of [1.2, 1.55, 1.92, 2.26]) b.tor(0.745, 0.03, 0, y + 0.02, 0, C.red, { seg: 20 });
    b.cyl(0.72, 0.17, 0.46, 0, 0.76, 0, C.steel, { seg: 18, m: 'metal' }); b.cyl(0.08, 0.8, 0.4, 0, 2.32, 0, C.red, { seg: 18 }); b.cyl(0.14, 0.14, 0.1, 0, 2.7, 0, C.brass); b.ball(0.08, 0, 2.86, 0, C.brass);
    b.box(0.94, 0.5, 0.05, 0, 1.63, 0.755, C.wood); b.label('malz', 0.86, 0.43, 0, 1.88, 0.785); b.box(0.16, 0.5, 0.04, 0.0, 1.27, 0.735, C.dark); b.box(0.11, 0.38, 0.03, 0, 1.3, 0.75, '#e8b04a', { glow: 0.35 });
    for (const x of [0.5, 0.74]) b.rod([x + 0.12, 0.2, 0.42 - (x - 0.5)], [x + 0.12, 2.3, 0.42 - (x - 0.5)], 0.02, C.steelD); for (let i = 0; i < 7; i++) b.rod([0.62, 0.45 + i * 0.27, 0.42], [0.86, 0.45 + i * 0.27, 0.18], 0.016, C.steelD); b.pop();
    // Ährenschmuck
    for (const q of [-1, 1]) for (let i = 0; i < 4; i++) f.ball(0.07, q * 0.11, 0.1 + i * 0.12, 0, '#e8b04a', { s: [0.8, 1.4, 0.7], r: [0, 0, -q * 0.6] }); f.rod([0, -0.2, 0], [0, 0.52, 0], 0.025, '#c98f2d'); f.ball(0.07, 0, 0.58, 0, '#e8b04a', { s: [0.8, 1.5, 0.7] });
    s.cyl(0.05, 0.13, 0.34, 0, 0, 0, '#e8b04a', { m: 'matte', glow: 0.1 });
    return { h: 2.9, light: [-0.6, 1.3, 0.42], parts: [{ g: a }, { g: b, anim: (o, c) => wobble(o, c, 0.009) }, { g: f, anim: (o, c) => { o.position.set(0, 2.85, -0.1); o.rotation.z = sin(c.t * 1.3 + c.seed) * 0.1; o.rotation.y = c.ph * 1.2; } }, { g: s, cast: false, anim: (o, c) => { o.position.set(0, 0.48, -0.1); const w = c.run * (0.75 + 0.25 * sin(c.ph * 30)); o.scale.set(w, c.run, w); } }] };
  },
  kettle() {
    const a = skid(new Geo(), 1.86, 1.86, C.steelD), lid = new Geo(), foam = new Geo(), fire = new Geo();
    a.push(0, 0, -0.12); a.cyl(0.76, 0.82, 0.46, 0, 0.16, 0, C.brick, { seg: 16, m: 'matte' });
    for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) { const q = (i + j * 0.5) / 14 * PI * 2; a.box(0.3, 0.12, 0.06, sin(q) * 0.79, 0.18 + j * 0.15, cos(q) * 0.79, (i * 7 + j * 3) % 4 ? '#b9543a' : '#8f3b27', { r: [0, q, 0], b: 0.015, m: 'matte' }); }
    a.lathe([[0.4, 0], [0.74, 0.1], [0.86, 0.38], [0.86, 0.72], [0.74, 1.0], [0.52, 1.14], [0.44, 1.16], [0.44, 1.24], [0.38, 1.24], [0.38, 1.0], [0, 1.0]], 0, 0.6, 0, C.copper, { m: 'copper', seg: 22 });
    a.tor(0.865, 0.035, 0, 1.15, 0, C.copperD, { m: 'copper', seg: 24 }); for (let i = 0; i < 16; i++) a.ico(0.03, cos(i / 8 * PI) * 0.88, 1.15, sin(i / 8 * PI) * 0.88, C.brass, { d: 0 });
    a.tube([[-0.5, 1.45, -0.35], [-0.72, 1.7, -0.5], [-0.74, 2.1, -0.52], [-0.74, 2.45, -0.52]], 0.11, C.copperD, { m: 'copper', seg: 9 }); a.cyl(0.2, 0.12, 0.12, -0.74, 2.42, -0.52, C.copper, { m: 'copper' });
    a.box(0.5, 0.3, 0.1, 0, 0.2, 0.78, C.dark); a.label('sud', 0.56, 0.28, 0, 0.92, 0.895, { r: [0.06, 0, 0] });
    a.push(0.62, 1.3, 0.62, 0, 0.75, 0); a.cyl(0.19, 0.19, 0.08, 0, -0.04, 0, C.brass, { r: [PI / 2, 0, 0] }); a.disc('gauge', 0.155, 0, 0, 0.045); a.pop(); a.pop();
    fire.box(0.38, 0.2, 0.05, 0, 0, 0, '#ff8a1e', { glow: 1 }); for (let i = 0; i < 3; i++) fire.cyl(0, 0.07, 0.2, -0.12 + i * 0.12, 0.0, 0.03, '#ffd04a', { seg: 5, glow: 1 });
    lid.cyl(0.12, 0.47, 0.16, 0, 0, 0, C.copper, { m: 'copper', seg: 18 }); lid.tor(0.45, 0.035, 0, 0.02, 0, C.copperD, { m: 'copper' }); lid.cyl(0.05, 0.05, 0.1, 0, 0.14, 0, C.dark); lid.ball(0.09, 0, 0.28, 0, C.red);
    for (let i = 0; i < 9; i++) { const q = i / 9 * PI * 2; foam.ico(0.12 + (i % 3) * 0.03, cos(q) * 0.36, 0, sin(q) * 0.36, C.foam, { m: 'soft' }); }
    return { h: 2.6, light: [0.5, 1.84, -0.5], steam: [-0.74, 2.6, -0.64], steam2: [0, 1.95, -0.12], parts: [{ g: a }, { g: fire, cast: false, anim: (o, c) => { o.position.set(0, 0.24, 0.72); o.scale.y = 0.25 + c.run * (0.8 + 0.25 * sin(c.t * 17 + c.seed)); } },
      { g: lid, anim: (o, c) => { const b = Math.abs(sin(c.ph * 9)); o.position.set(0, 1.83 + c.run * b * 0.09, -0.12); o.rotation.set(sin(c.ph * 7) * 0.12 * c.run, 0, cos(c.ph * 8.3) * 0.12 * c.run); } },
      { g: foam, cast: false, anim: (o, c) => { o.position.set(0, 1.76 + 0.03 * sin(c.ph * 6), -0.12); o.rotation.y = c.ph * 0.6; const k = 0.5 + c.run * (0.5 + 0.08 * sin(c.ph * 11)); o.scale.set(k, k, k); } }] };
  },
  funnelbot() {
    const base = skid(new Geo(), 1.86, 1.86, C.steelD), belly = new Geo(), head = new Geo(), arms = new Geo(), beer = new Geo(), beerS = new Geo();
    // Füße + Tonnenkörper
    for (const x of [-1, 1]) { base.box(0.36, 0.2, 0.5, x * 0.3, 0.18, -0.08, C.dark); base.cyl(0.11, 0.13, 0.32, x * 0.28, 0.34, -0.14, C.steelD); }
    base.box(1.0, 0.2, 0.7, 0, 0.6, -0.16, C.steelD); base.cyl(0.1, 0.1, 0.5, 0, 1.42, -0.2, C.steelD); // Hals
    base.box(0.5, 0.36, 0.26, 0, 0.9, -0.72, C.amber); base.label('hazard', 0.44, 0.12, 0, 1.0, -0.855, { r: [0, PI, 0] });
    belly.lathe([[0, 0], [0.44, 0.02], [0.6, 0.22], [0.62, 0.46], [0.5, 0.72], [0.28, 0.84], [0, 0.86]], 0, 0, 0, C.red, { seg: 18 });
    belly.tor(0.615, 0.035, 0, 0.36, 0, C.foam, { seg: 20 }); belly.ball(0.05, 0, 0.2, 0.585, '#b03a1c'); belly.label('crate', 0.44, 0.24, 0, 0.55, 0.605, { r: [-0.12, 0, 0] });
    // Kopf: Kinn hoch, offener Mund
    head.box(0.62, 0.44, 0.52, 0, 0, 0, C.cream, { b: 0.09 }); head.box(0.66, 0.1, 0.4, 0, 0.36, -0.06, C.red, { b: 0.04 });
    for (const x of [-1, 1]) { head.cyl(0.11, 0.11, 0.08, x * 0.16, 0.24, 0.27, C.night, { r: [PI / 2, 0, 0] }); head.cyl(0.075, 0.075, 0.03, x * 0.16, 0.265, 0.32, '#8df0ff', { r: [PI / 2, 0, 0], glow: 0.9 }); head.cyl(0.1, 0.1, 0.1, x * 0.35, 0.16, 0, C.steelD, { r: [0, 0, PI / 2] }); }
    head.tor(0.1, 0.035, 0, 0.09, 0.275, C.red, { r: [0, 0, 0] }); head.cyl(0.1, 0.1, 0.02, 0, 0.08, 0.262, '#1a0d0d', { r: [PI / 2, 0, 0], m: 'black' });
    // Arme + Trichter: Ursprung = Schulterachse
    for (const x of [-1, 1]) { arms.ball(0.15, x * 0.6, 0, 0, C.steelD); arms.rod([x * 0.6, 0, 0], [x * 0.62, 0.52, 0.2], 0.075, C.amber); arms.ball(0.1, x * 0.62, 0.52, 0.2, C.steelD); arms.rod([x * 0.62, 0.52, 0.2], [x * 0.24, 0.92, 0.32], 0.06, C.amber); arms.box(0.12, 0.22, 0.2, x * 0.2, 0.84, 0.32, C.dark); }
    arms.push(0, 1.0, 0.32); arms.lathe([[0.075, -0.32], [0.075, 0], [0.5, 0.5], [0.56, 0.52], [0.56, 0.57], [0.5, 0.56], [0.055, 0.02], [0.055, -0.32]], 0, 0, 0, C.red, { seg: 20 }); arms.tor(0.55, 0.04, 0, 0.55, 0, C.foam, { seg: 22 }); arms.pop();
    arms.tube([[0, 0.72, 0.32], [0.02, 0.56, 0.38], [0.02, 0.42, 0.42], [0, 0.32, 0.36], [0, 0.29, 0.2]], 0.065, '#f7c44a', { n: 12, glow: 0.15 });
    beer.cyl(0.46, 0.3, 0.12, 0, -0.12, 0, C.beer, { seg: 18, glow: 0.1 }); for (let i = 0; i < 8; i++) beer.ico(0.12, cos(i / 4 * PI) * 0.33, 0, sin(i / 4 * PI) * 0.33, C.foam, { m: 'soft' }); beer.ico(0.2, 0, 0, 0, C.foam, { m: 'soft', s: [1.4, 0.5, 1.4] });
    beerS.ico(0.085, 0, 0, 0, '#ffc23a', { glow: 0.3 });
    const tilt = (c) => c.run * (0.1 - 0.16 * smooth(0, 0.25, c.p) + 0.16 * smooth(0.8, 1, c.p));
    return { h: 2.75, light: [0.68, 1.45, -0.62], steam: null, parts: [{ g: base },
      { g: belly, anim: (o, c) => { const k = 1 + c.run * (0.1 * c.p + 0.03 * sin(c.p * PI * 10)); o.position.set(0, 0.76, -0.16); o.scale.set(k, 1 + c.run * 0.03 * sin(c.p * PI * 10), k); } },
      { g: head, anim: (o, c) => { o.position.set(0, 1.58 + 0.02 * sin(c.p * PI * 10) * c.run, -0.1); o.rotation.x = -0.18 - c.run * 0.14 * sin(c.p * PI); if (!c.run) o.rotation.x = 0.12; } },
      { g: arms, anim: (o, c) => { o.position.set(0, 1.4 - (1 - c.run) * 0.12, -0.2); o.rotation.x = tilt(c); } },
      { g: beer, cast: false, anim: (o, c) => { const lv = c.run > 0.02 ? 1 - smooth(0.12, 0.85, c.p) : c.buf ? 1 : 0.15, k = (0.2 + 0.75 * lv) * 0.93, a = tilt(c), y = 1.07 + 0.4 * lv; o.rotation.x = a; o.position.set(0, 1.4 - (1 - c.run) * 0.12 + y * cos(a) - 0.32 * sin(a), -0.2 + 0.32 * cos(a) + y * sin(a)); o.scale.set(k, 0.6 + 0.4 * lv, k); } },
      { g: beerS, cast: false, n: 2, anim: (o, c, i) => { const q = (c.p * 4 + i * 0.5) % 1, on = c.run * (c.p > 0.1 && c.p < 0.88 ? 1 : 0.001); o.position.set(0.02 * sin(q * 3), 2.1 - q * 0.4, 0.13 + sin(q * PI) * 0.09); o.scale.setScalar(Math.max(0.001, on)); } }] };
  },
  storage() {
    const a = new Geo(), fill = new Geo(), bar = new Geo(), gl = new Geo();
    a.box(1.8, 0.1, 1.5, 0, 0, -0.1, C.dark); a.box(1.8, 0.14, 1.5, 0, 0.1, -0.1, C.white); // Wanne aus Wänden
    a.box(1.8, 0.8, 0.12, 0, 0.2, 0.59, C.white); a.box(1.8, 0.8, 0.12, 0, 0.2, -0.79, C.white); for (const x of [-1, 1]) a.box(0.12, 0.8, 1.5, x * 0.84, 0.2, -0.1, C.white);
    a.box(1.86, 0.07, 0.16, 0, 0.98, 0.59, C.see); a.box(1.86, 0.07, 0.16, 0, 0.98, -0.79, C.see); for (const x of [-1, 1]) a.box(0.16, 0.07, 1.5, x * 0.85, 0.98, -0.1, C.see);
    a.box(1.82, 0.12, 0.03, 0, 0.3, 0.655, C.see); a.box(1.7, 0.7, 0.04, 0, 0.26, -0.1, C.ice);
    // Deckel aufgeklappt
    a.push(0, 1.04, -0.84, -0.3, 0, 0); a.box(1.8, 1.0, 0.12, 0, 0, 0, C.white); a.label('kalt', 1.3, 0.5, 0, 0.52, 0.065); a.box(0.5, 0.06, 0.08, 0, 0.94, 0.06, C.steelD); a.pop();
    for (const x of [-1, 1]) a.rod([x * 0.8, 1.0, -0.4], [x * 0.8, 1.5, -0.92], 0.022, C.steelD);
    for (let i = 0; i < 9; i++) a.cyl(0.035, 0, 0.1 + (i * 7 % 5) * 0.03, -0.72 + i * 0.18, 0.88 - (i * 7 % 5) * 0.03, 0.66, C.ice, { seg: 5, glow: 0.1 });
    a.label('hazard', 0.02, 0.02, 0, 0.4, 0.6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const x = -0.64 + i * 0.255 + (j % 2) * 0.04, z = -0.62 + j * 0.32; fill.cyl(0.1, 0.11, 0.26, x, -0.16 + ((i * 5 + j * 3) % 4) * 0.02, z, (i + j) % 3 ? '#2a90bb' : C.amber, { seg: 9, r: [((i * 3 + j) % 3 - 1) * 0.2, 0, ((i + j * 2) % 3 - 1) * 0.2], m: 'metal' }); fill.cyl(0.085, 0.085, 0.015, x, 0.1 + ((i * 5 + j * 3) % 4) * 0.02, z, '#dfe7ea', { seg: 9, r: [((i * 3 + j) % 3 - 1) * 0.2, 0, ((i + j * 2) % 3 - 1) * 0.2] }); }
    for (let i = 0; i < 26; i++) fill.box(0.12, 0.12, 0.12, -0.7 + (i * 0.377) % 1.4, -0.12 + (i % 4) * 0.02, -0.7 + (i * 0.531) % 1.2, C.ice, { r: [i, i * 2, 0], b: 0.02, glow: 0.12 }); fill.box(1.55, 0.1, 1.26, 0, -0.22, -0.1, '#8cc8dd');
    bar.box(0.08, 0.5, 0.03, 0, 0, 0, C.amber, { glow: 0.9 }); gl.box(0.0, 0.0, 0.0, 0, 0, 0, C.ice);
    a.box(0.14, 0.58, 0.02, 0.0, 0.34, 0.655, C.night);
    return { h: 1.5, light: [0.8, 1.1, 0.55], frost: [0, 1.0, -0.1], parts: [{ g: a }, { g: fill, cast: false, anim: (o, c) => { o.position.y = 0.42 + 0.44 * c.fill; } }, { g: bar, cast: false, anim: (o, c) => { o.position.set(0, 0.38, 0.662); o.scale.y = Math.max(0.02, c.fill); } }] };
  },
  pfand() {
    const a = skid(new Geo(), 1.8, 1.7, C.steelD), lamp = new Geo(), coin = new Geo(), can = new Geo();
    a.box(1.5, 1.86, 1.14, 0, 0.16, -0.18, '#2f8a57', { b: 0.09 }); a.box(1.56, 0.14, 1.2, 0, 1.96, -0.18, C.foam, { b: 0.05 }); a.box(1.3, 0.62, 0.05, 0, 1.28, 0.39, C.night); a.label('screen', 1.16, 0.52, 0, 1.6, 0.42, { glow: 0.6 });
    a.cyl(0.3, 0.3, 0.12, -0.34, 0.8, 0.41, C.foam, { r: [PI / 2, 0, 0], seg: 18 }); a.cyl(0.22, 0.22, 0.02, -0.34, 0.85, 0.475, '#08090b', { r: [PI / 2, 0, 0], m: 'black', seg: 18 }); a.tor(0.25, 0.03, -0.34, 0.86, 0.48, '#7dff9a', { r: [0, 0, 0], glow: 0.7 });
    a.box(0.5, 0.36, 0.2, 0.4, 0.42, 0.46, C.steelD); a.box(0.4, 0.26, 0.1, 0.4, 0.5, 0.52, '#101216', { m: 'black' }); for (let i = 0; i < 9; i++) a.cyl(0.06, 0.06, 0.022, 0.26 + (i % 5) * 0.07, 0.5 + (i > 4 ? 0.035 : 0), 0.55 + (i % 2) * 0.03, i % 3 ? C.brass : '#ffe08a', { seg: 10, r: [0.3, 0, i], m: 'metal' });
    a.box(0.18, 0.05, 0.05, 0.4, 0.95, 0.4, C.amber); a.box(0.12, 0.02, 0.03, 0.4, 1.02, 0.42, C.dark);
    // Sack mit zerdrückten Dosen seitlich
    a.ball(0.36, 0.72, 0.46, -0.5, '#3f7fb0', { s: [0.8, 1.05, 1], m: 'matte' }); a.cyl(0.1, 0.17, 0.12, 0.72, 0.78, -0.5, '#3f7fb0', { m: 'matte' });
    lamp.cyl(0.19, 0.19, 0.06, 0, 0, 0, C.dark); lamp.lathe([[0.15, 0], [0.15, 0.14], [0.1, 0.24], [0, 0.27]], 0, 0.06, 0, C.amber, { glow: 0.55 }); lamp.box(0.33, 0.1, 0.06, 0, 0.1, 0, '#fff3c0', { glow: 1 });
    coin.cyl(0.14, 0.14, 0.035, 0, -0.017, 0, '#ffd75a', { seg: 16, r: [PI / 2, 0, 0], glow: 0.35, m: 'metal' }); coin.tor(0.13, 0.02, 0, 0, 0, C.brass, { r: [0, 0, 0] });
    can.cyl(0.1, 0.1, 0.2, 0, -0.1, 0, C.see, { seg: 9, m: 'metal' });
    return { h: 2.4, light: [0.62, 2.2, 0.2], parts: [{ g: a }, { g: lamp, anim: (o, c) => { o.position.set(-0.4, 2.1, -0.18); o.rotation.y = c.ph * 7; } },
      { g: coin, cast: false, anim: (o, c) => { const q = c.run > 0.05 ? c.p : 0; o.position.set(0.4, 1.05 + sin(q * PI) * 0.55, 0.52); o.rotation.y = q * 14; o.scale.setScalar(Math.max(0.001, c.run * smooth(0, 0.12, q) * (1 - smooth(0.88, 1, q)))); } },
      { g: can, cast: false, anim: (o, c) => { const q = c.p; o.position.set(-0.34, 0.86, 0.75 - q * 0.4); o.rotation.set(PI / 2, q * 9, 0); o.scale.setScalar(Math.max(0.001, c.run * (1 - smooth(0.6, 0.9, q)) * smooth(0, 0.1, q))); } }] };
  },
  cooler() {
    const a = skid(new Geo(), 1.86, 1.86, C.steelD), fan = new Geo(), coil = new Geo();
    a.box(1.56, 1.36, 1.2, 0, 0.18, -0.2, '#dff1f7', { b: 0.1 }); a.box(1.6, 0.12, 1.24, 0, 0.5, -0.2, '#2a86b4', { b: 0.04 }); a.box(1.6, 0.12, 1.24, 0, 1.46, -0.2, '#2a86b4', { b: 0.04 });
    // Lüfter vorn
    a.cyl(0.46, 0.46, 0.16, 0, 0.96, 0.42, '#2a86b4', { r: [PI / 2, 0, 0], seg: 22 }); a.cyl(0.39, 0.39, 0.02, 0, 1.03, 0.505, '#0f2d3d', { r: [PI / 2, 0, 0], seg: 22, m: 'black' });
       for (const x of [-1, 1]) { a.disc('snow', 0.17, x * 0.795, 1.0, -0.2, { r: [0, x * PI / 2, 0], s: 1.6 }); }
    // Rohrschlange oben
    for (let i = 0; i < 5; i++) { a.rod([-0.55, 1.68, -0.62 + i * 0.2], [0.55, 1.68, -0.62 + i * 0.2], 0.05, C.copper, { m: 'copper' }); if (i < 4) a.tor(0.1, 0.05, i % 2 ? -0.55 : 0.55, 1.68, -0.52 + i * 0.2, C.copper, { m: 'copper', arc: PI, r: [PI / 2, 0, i % 2 ? PI / 2 : -PI / 2], seg: 8 }); }
    for (let i = 0; i < 12; i++) { const h = 0.1 + (i * 5 % 7) * 0.03; a.cyl(0.04, 0, h, -0.72 + i * 0.13, 1.47 - h, 0.42, '#eafaff', { seg: 5, glow: 0.15 }); }
    for (const [x, z, s] of [[-0.62, -0.7, 1], [-0.3, 0.2, 0.8], [0.7, -0.1, 0.7], [0.45, -0.72, 0.9]]) a.ball(0.2 * s, x, 1.58, z, '#ffffff', { s: [1.4, 0.5, 1.1], m: 'soft' });
    // Schneemann mit Trichterhut
    a.push(0.52, 1.58, 0.1); a.ball(0.17, 0, 0.13, 0, '#fff', { m: 'soft' }); a.ball(0.125, 0, 0.36, 0, '#fff', { m: 'soft' }); a.cyl(0, 0.03, 0.14, 0, 0.29, 0.17, '#ff8a1e', { r: [PI / 2, 0, 0], seg: 6 }); for (const x of [-1, 1]) a.ico(0.02, x * 0.045, 0.4, 0.115, C.dark, { d: 0 }); a.cyl(0.025, 0.13, 0.17, 0, 0.45, 0, C.red); a.tor(0.13, 0.03, 0, 0.255, 0, C.see); a.pop();
    for (let i = 0; i < 5; i++) { fan.push(0, 0, 0, 0, 0, i / 5 * PI * 2); fan.box(0.16, 0.27, 0.025, 0, 0.08, 0, '#e8f7ff', { r: [0, 0.6, 0.15] }); fan.pop(); } fan.ball(0.09, 0, 0, 0.02, C.red);
    for (let i = 0; i < 3; i++) coil.tor(0.13 + i * 0.12, 0.012, 0, 0, 0, C.steel, { r: [0, 0, 0], seg: 20, segT: 4 }); for (let i = 0; i < 2; i++) coil.box(0.8, 0.02, 0.02, 0, -0.01, 0, C.steel, { r: [0, 0, i * PI / 2 + 0.4], b: 0.004 });
    return { h: 2.3, light: [-0.55, 1.78, 0.25], frost: [0, 0.66, 0.6], parts: [{ g: a }, { g: fan, cast: false, anim: (o, c) => { o.position.set(0, 1.04, 0.53); o.rotation.z = -c.ph * 14; } }, { g: coil, cast: false, anim: (o) => { o.position.set(0, 1.04, 0.585); } }] };
  },
  loo() {
    const a = new Geo(), door = new Geo(), T = '#1f8f9c', D = '#176c78';
    a.box(0.94, 0.1, 0.94, 0, 0, 0, C.dark); a.box(0.9, 2.0, 0.06, 0, 0.1, -0.42, T); for (const x of [-1, 1]) { a.box(0.06, 2.0, 0.86, x * 0.42, 0.1, 0, T); for (let i = 0; i < 3; i++) a.box(0.03, 1.5, 0.1, x * 0.455, 0.3, -0.24 + i * 0.24, D, { b: 0.01 }); a.box(0.1, 2.0, 0.1, x * 0.4, 0.1, 0.4, D); }
    a.box(0.9, 0.16, 0.08, 0, 1.96, 0.41, D); a.box(1.0, 0.1, 1.0, 0, 2.1, 0, C.foam); a.box(0.8, 0.12, 0.8, 0, 2.18, 0, C.foam, { b: 0.06 }); a.cyl(0.06, 0.06, 0.5, 0.3, 2.2, -0.3, C.steelD); a.cyl(0.1, 0.1, 0.05, 0.3, 2.7, -0.3, C.steelD);
    a.label('klo', 0.3, 0.3, 0, 2.03, 0.47, { s: 0.55 }); a.box(0.72, 1.8, 0.04, 0, 0.14, 0.28, '#0a1d22', { m: 'black' });
    for (const x of [-1, 1]) { a.box(0.13, 0.1, 0.24, x * 0.13, 0.1, 0.42, x > 0 ? C.red : C.amber, { b: 0.03 }); } // Füße schauen raus
    door.box(0.72, 1.66, 0.06, 0.36, 0.16, 0, '#35b0bd'); door.box(0.54, 0.5, 0.03, 0.36, 0.34, 0.035, T); door.label('heart', 0.3, 0.3, 0.36, 1.48, 0.045, { glow: 0.45 }); door.label('besetzt', 0.42, 0.18, 0.36, 1.14, 0.045); door.box(0.05, 0.16, 0.07, 0.64, 0.94, 0.05, C.brass);
    return { h: 2.7, light: [-0.36, 2.32, 0.36], stink: [0.3, 2.8, -0.3], parts: [{ g: a }, { g: door, anim: (o, c) => { const k = c.t * 0.5 + c.seed, w = Math.max(0, sin(k * 2.1)) ** 8; o.position.set(-0.36, 0, 0.43); o.rotation.y = -0.03 - w * (0.06 + 0.05 * sin(c.t * 43)); } }] };
  },
  hops() {
    const a = new Geo(), vine = new Geo(), gn = new Geo();
    a.box(1.8, 0.42, 1.36, 0, 0.02, -0.2, C.wood, { m: 'matte' }); for (let i = 0; i < 2; i++) a.box(1.84, 0.03, 1.4, 0, 0.14 + i * 0.15, -0.2, C.woodD, { m: 'matte', b: 0.01 }); a.box(1.66, 0.08, 1.22, 0, 0.4, -0.2, '#4a3222', { m: 'matte' });
    for (const x of [-1, 1]) { a.rod([x * 0.76, 0.3, -0.2], [x * 0.76, 2.6, -0.2], 0.05, C.wood, { square: 1, m: 'matte' }); a.rod([x * 0.76, 2.1, -0.2], [x * 0.4, 2.52, -0.2], 0.035, C.woodD, { m: 'matte' }); }
    a.box(1.8, 0.1, 0.12, 0, 2.55, -0.2, C.wood, { m: 'matte' }); for (const z of [-0.55, 0.15]) a.box(1.5, 0.06, 0.06, 0, 2.63, z, C.woodD, { m: 'matte' }); for (const x of [-0.7, 0, 0.7]) a.box(0.06, 0.06, 0.9, x, 2.67, -0.2, C.woodD, { m: 'matte' });
    a.label('hops', 0.8, 0.3, 0, 2.6, -0.13, { s: 0.9 });
    const L = [[-0.5, -0.5], [0, -0.5], [0.5, -0.5], [-0.42, 0.12], [0.42, 0.12]];
    L.forEach(([x, z], k) => { vine.rod([x, 0.45, z], [x, 2.62, z], 0.012, '#d8c08a', { seg: 4 }); const N = 11; for (let i = 0; i < N; i++) { const y = 0.55 + i * 0.185, q = i * 1.9 + k; vine.ico(0.15 - i * 0.003, x + cos(q) * 0.1, y, z + sin(q) * 0.1, i % 3 ? C.leaf : C.leafD, { d: 0, s: [1.15, 0.62, 1.15], r: [0.4, q, 0.3], m: 'matte' }); if (i % 2 && i > 1) hopCone(vine, x - cos(q) * 0.19, y - 0.08, z - sin(q) * 0.19 + 0.02, 0.8); } });
    // Gartenzwerg mit Bier
    gn.cyl(0.09, 0.15, 0.24, 0, 0, 0, C.see); gn.ball(0.1, 0, 0.31, 0, C.skin); gn.ball(0.1, 0, 0.26, 0.04, '#fff', { s: [1, 1.1, 0.8], m: 'matte' }); gn.cyl(0.0, 0.125, 0.3, 0, 0.36, 0, C.red); gn.ball(0.025, 0, 0.32, 0.12, '#e58a6a'); gn.cyl(0.045, 0.045, 0.1, 0.17, 0.16, 0.08, C.amber, { glow: 0.2 }); gn.ico(0.05, 0.17, 0.27, 0.08, C.foam, { m: 'soft' }); gn.rod([0.1, 0.18, 0], [0.17, 0.2, 0.07], 0.03, C.see);
    return { h: 2.75, light: [-0.76, 2.72, -0.05], parts: [{ g: a }, { g: vine, anim: (o, c) => { o.rotation.x = sin(c.t * 0.9 + c.seed) * 0.008; o.rotation.z = sin(c.t * 1.2 + c.seed) * 0.014; o.scale.y = 1 + 0.008 * sin(c.ph * 3); } }, { g: gn, anim: (o, c) => { o.position.set(0.02, 0.46, 0.2); o.rotation.set(0, sin(c.t * 0.7 + c.seed) * 0.3, sin(c.ph * 6) * 0.12); o.position.y += Math.abs(sin(c.ph * 6)) * 0.05 * c.run; } }] };
  },
  refiner() {
    const a = skid(new Geo(), 1.86, 1.86, C.wood), star = new Geo(), bub = new Geo(), gl = new Geo();
    a.push(-0.36, 0.18, -0.24); a.cyl(0.44, 0.48, 0.26, 0, 0, 0, C.brick, { m: 'matte' }); a.lathe([[0.2, 0], [0.48, 0.12], [0.54, 0.4], [0.42, 0.68], [0.2, 0.86], [0.15, 1.15], [0.26, 1.35], [0.24, 1.52], [0.1, 1.66], [0, 1.68]], 0, 0.24, 0, C.copper, { m: 'copper', seg: 20 }); a.tor(0.54, 0.03, 0, 0.62, 0, C.brass, { m: 'metal' }); a.tor(0.18, 0.035, 0, 1.2, 0, C.brass, { m: 'metal' }); a.pop();
    a.tube([[-0.36, 2.02, -0.24], [-0.2, 2.3, -0.24], [0.2, 2.28, -0.26], [0.46, 2.0, -0.3], [0.5, 1.8, -0.3]], 0.075, C.copper, { m: 'copper', n: 18, seg: 9 });
    a.cyl(0.36, 0.38, 0.4, 0.5, 0.18, -0.3, C.copperD, { m: 'copper', seg: 18 }); a.cyl(0.38, 0.36, 0.12, 0.5, 1.72, -0.3, C.copper, { m: 'copper', seg: 18 });
    const H = []; for (let i = 0; i <= 36; i++) { const q = i / 36 * PI * 10; H.push([0.5 + cos(q) * 0.2, 0.62 + i / 36 * 1.1, -0.3 + sin(q) * 0.2]); } a.tube(H, 0.03, C.copper, { n: 110, seg: 5, m: 'copper' });
    gl.cyl(0.33, 0.33, 1.14, 0.5, 0.58, -0.3, '#e8f4f0', { seg: 18, open: true, m: 'gloss' }); bub.cyl(0.3, 0.3, 0.7, 0, 0, 0, '#f2a20e', { seg: 16, glow: 0.12 }); bub.cyl(0.3, 0.3, 0.09, 0, 0.7, 0, C.foam, { seg: 16, m: 'soft' });
    a.label('edel', 0.86, 0.43, -0.36, 0.74, 0.32, { s: 0.85 }); a.box(0.78, 0.4, 0.03, -0.36, 0.54, 0.295, '#5a3600');
    star.label('star', 0.0, 0.0, 0, 0, 0); for (let i = 0; i < 5; i++) { star.cyl(0, 0.075, 0.2, sin(i / 5 * PI * 2) * 0.13, cos(i / 5 * PI * 2) * 0.13 - 0.1, 0, '#ffd75a', { seg: 4, r: [0, 0, -i / 5 * PI * 2], glow: 0.55 }); } star.ball(0.1, 0, 0, 0, '#ffe89a', { glow: 0.55, s: [1, 1, 0.6] });
    return { h: 2.75, light: [0.5, 1.98, 0.1], steam: [-0.36, 2.2, -0.24], parts: [{ g: a }, { g: gl, glass: true, cast: false }, { g: bub, cast: false, anim: (o, c) => { o.position.set(0.5, 0.58, -0.3); o.scale.y = 0.7 + 0.3 * c.p * c.run + 0.03 * sin(c.ph * 9); } }, { g: star, anim: (o, c) => { o.position.set(0.02, 2.58 + 0.05 * sin(c.t * 2 + c.seed), -0.26); o.rotation.y = c.t * 0.5 + c.ph * 2; } }] };
  },
  packer() {
    const a = skid(new Geo(), 1.86, 1.86, C.dark), ram = new Geo(), keg = new Geo();
    for (const x of [-1, 1]) { a.box(0.24, 1.96, 0.5, x * 0.68, 0.18, -0.2, C.see); a.box(0.3, 0.12, 0.56, x * 0.68, 0.18, -0.2, C.steelD); a.cyl(0.05, 0.05, 1.4, x * 0.46, 0.5, -0.2, C.steel, { m: 'metal' }); }
    a.box(1.7, 0.42, 0.62, 0, 1.9, -0.2, C.see); a.label('fass', 0.8, 0.4, 0, 2.11, 0.115, { s: 0.92 }); for (const x of [-1, 1]) a.label('hazard', 0.4, 0.1, x * 0.62, 1.96, 0.116); a.cyl(0.2, 0.2, 0.3, 0, 2.3, -0.2, C.steelD); a.cyl(0.24, 0.24, 0.08, 0, 2.56, -0.2, C.amber);
    a.cyl(0.5, 0.54, 0.14, 0, 0.18, -0.2, C.steelD, { seg: 20 }); a.tube([[0.2, 2.45, -0.2], [0.6, 2.62, -0.3], [0.86, 2.2, -0.45], [0.84, 1.2, -0.5], [0.76, 0.5, -0.5]], 0.045, C.dark, { n: 18 });
    ram.cyl(0.09, 0.09, 0.9, 0, 0.1, 0, C.steel, { m: 'metal' }); ram.box(1.06, 0.12, 0.3, 0, 0.12, 0, C.red); ram.cyl(0.34, 0.38, 0.14, 0, 0, 0, C.red, { seg: 18 });
    kegGeo(keg, 0, 0, 0, 1.75, '#c9d2d6', C.amber);
    return { h: 2.7, light: [-0.68, 2.42, -0.2], parts: [{ g: a }, { g: ram, anim: (o, c) => { const d = smooth(0.45, 0.6, c.p) * (1 - smooth(0.72, 0.95, c.p)); o.position.set(0, 1.42 - d * 0.36 * c.run, -0.2); } }, { g: keg, anim: (o, c) => { const q = c.run > 0.02 ? smooth(0, 0.3, c.p) * (1 - smooth(0.94, 1, c.p)) : 1, d = smooth(0.5, 0.6, c.p) * (1 - smooth(0.72, 0.85, c.p)) * c.run; o.position.set(0, 0.32, -0.2); o.rotation.y = c.ph * 1.5; o.scale.set(q * (1 + 0.1 * d) + 0.001, q * (1 - 0.12 * d) + 0.001, q * (1 + 0.1 * d) + 0.001); } }] };
  },
  solar() {
    const a = skid(new Geo(), 1.86, 1.86, C.wood), par = new Geo();
    a.push(-0.22, 1.02, -0.2, 0.62, 0, 0); a.box(1.36, 0.07, 1.56, 0, 0, 0, C.steel, { m: 'metal' }); a.label('solar', 1.24, 1.44, 0, 0.075, 0, { r: [-PI / 2, 0, 0], m: 'gloss' }); a.pop();
    for (const x of [-0.75, 0.3]) { a.rod([x, 0.18, -0.65], [x, 1.45, -0.72], 0.04, C.steelD); a.rod([x, 0.18, 0.4], [x, 0.55, 0.42], 0.04, C.steelD); }
    a.box(0.4, 0.34, 0.3, -0.62, 0.18, 0.62, C.amber); a.label('hazard', 0.36, 0.09, -0.62, 0.26, 0.772); a.box(0.2, 0.06, 0.02, -0.62, 0.38, 0.77, '#7dff9a', { glow: 0.9 }); a.tube([[-0.42, 0.3, 0.62], [-0.1, 0.24, 0.7], [0.1, 0.24, 0.3], [0, 0.5, 0]], 0.025, C.dark);
    // Gummiente mit Sonnenbrille
    a.push(0.55, 0.18, 0.6); a.ball(0.17, 0, 0.13, 0, '#ffd23a', { s: [1, 0.85, 1.25] }); a.ball(0.115, 0, 0.34, 0.1, '#ffd23a'); a.box(0.1, 0.04, 0.1, 0, 0.3, 0.22, '#ff8a1e', { b: 0.015 }); a.box(0.2, 0.05, 0.04, 0, 0.35, 0.195, C.dark, { b: 0.015 }); a.cyl(0, 0.07, 0.12, 0, 0.17, -0.22, '#ffd23a', { r: [-1, 0, 0] }); a.pop();
    a.cyl(0.03, 0.03, 2.3, 0.62, 0.16, -0.3, C.foam); a.cyl(0.17, 0.2, 0.12, 0.62, 0.16, -0.3, C.steelD);
    par.cyl(0.03, 0.86, 0.34, 0, 0, 0, '#fff', { seg: 16, uv: 'parasol', open: true }); par.cyl(0.84, 0.0, 0.02, 0, -0.005, 0, '#e9d9a8', { seg: 16, m: 'matte' }); par.ball(0.06, 0, 0.37, 0, C.red); for (let i = 0; i < 16; i++) par.add(new_cone(), cos(i / 8 * PI) * 0.84, -0.03, sin(i / 8 * PI) * 0.84, i % 2 ? C.foam : C.amber, { r: [PI, 0, 0] });
    return { h: 2.6, light: [-0.62, 0.62, 0.62], parts: [{ g: a }, { g: par, anim: (o, c) => { o.position.set(0.62, 2.36, -0.3); o.rotation.set(0.16 + 0.03 * sin(c.t + c.seed), 0, -0.1 + 0.03 * cos(c.t * 1.3 + c.seed)); } }] };
  },
  dj() {
    const a = skid(new Geo(), 1.92, 1.92, C.night), disc = new Geo(), cone = new Geo(), ball = new Geo(), eq = new Geo();
    a.box(1.24, 0.86, 0.56, 0, 0.18, 0.42, C.night); a.label('dj', 1.16, 0.6, 0, 0.6, 0.705, { glow: 0.35 }); a.box(1.36, 0.08, 0.72, 0, 1.02, 0.4, C.wood); a.box(0.3, 0.05, 0.4, 0, 1.1, 0.4, C.steelD); for (let i = 0; i < 6; i++) a.cyl(0.025, 0.025, 0.04, -0.09 + (i % 3) * 0.09, 1.15, 0.3 + (i > 2 ? 0.16 : 0), [C.red, C.amber, '#7dff9a'][i % 3], { glow: 0.7, seg: 6 }); for (const x of [-1, 1]) { a.box(0.46, 0.05, 0.46, x * 0.4, 1.1, 0.4, C.dark); a.rod([x * 0.58, 1.18, 0.24], [x * 0.46, 1.17, 0.46], 0.012, C.steel); }
    for (const x of [-1, 1]) { a.box(0.62, 0.86, 0.56, x * 0.62, 0.18, -0.52, '#2b2230'); a.box(0.62, 0.78, 0.56, x * 0.62, 1.05, -0.52, '#2b2230'); for (const y of [0.6, 1.44]) a.tor(0.25, 0.035, x * 0.62, y, -0.24, C.amber, { r: [0, 0, 0] }); a.cyl(0.06, 0.06, 0.03, x * 0.44, 1.7, -0.25, C.steel, { r: [PI / 2, 0, 0] }); a.rod([x * 0.9, 1.8, -0.66], [x * 0.9, 2.6, -0.66], 0.035, C.steelD); }
    a.rod([-0.92, 2.6, -0.66], [0.92, 2.6, -0.66], 0.04, C.steelD); a.rod([0, 2.6, -0.66], [0, 2.4, -0.66], 0.012, C.steelD); [C.red, C.amber, '#4fd1ff', '#ff8fab'].forEach((c, i) => { const x = -0.7 + i * 0.466 + (i > 1 ? 0.0 : 0); a.cyl(0.09, 0.06, 0.18, x, 2.4, -0.6, C.dark, { r: [2.5, 0, 0] }); a.cyl(0.075, 0.075, 0.02, x, 2.4, -0.53, c, { r: [2.5, 0, 0], glow: 1 }); });
    a.box(0.62, 0.8, 0.08, 0, 1.08, -0.5, '#0d1424'); a.box(0.62, 0.9, 0.3, 0, 0.18, -0.56, '#2b2230'); disc.cyl(0.2, 0.2, 0.025, 0, 0, 0, '#15161a', { seg: 20 }); disc.disc('vinyl', 0.195, 0, 0.027, 0, { r: [-PI / 2, 0, 0] });
    cone.cyl(0.1, 0.23, 0.1, 0, -0.05, -0.02, '#4a4350', { r: [-PI / 2, 0, 0], seg: 16 }); cone.ball(0.09, 0, 0, 0.0, C.red);
    ball.ico(0.24, 0, 0, 0, '#dfe9f2', { d: 2, m: 'metal', glow: 0.25 }); for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), q = i * 2.4; ball.box(0.055, 0.055, 0.02, cos(q) * r * 0.24, y * 0.24 - 0.027, sin(q) * r * 0.24, ['#fff', '#ffd97a', '#ff8fab', '#7fd6ff'][i % 4], { r: [-Math.asin(y), PI / 2 - q, 0], glow: 0.6, b: 0.004 }); }
    eq.box(0.12, 1, 0.03, 0, 0, 0, C.amber, { glow: 0.8, c2: C.red });
    const bt = (c) => Math.max(0, 1 - ((c.ph * 2.1) % 1) * 2.2) * c.run;
    return { h: 2.7, light: [0, 1.2, 0.68], noChute: true, notes: [0, 2.2, 0.2], parts: [{ g: a }, { g: disc, n: 2, cast: false, anim: (o, c, i) => { o.position.set(i ? 0.4 : -0.4, 1.15, 0.4); o.rotation.y = -c.ph * 3.5; } },
      { g: cone, n: 4, cast: false, anim: (o, c, i) => { const k = bt(c); o.position.set(i & 1 ? 0.62 : -0.62, i & 2 ? 1.44 : 0.6, -0.24 + 0.07 * k); o.scale.setScalar(1 + 0.12 * k); } }, { g: ball, cast: false, anim: (o, c) => { o.position.set(0, 2.2, -0.66); o.rotation.y = c.t * 0.4 + c.ph * 1.2; } },
      { g: eq, n: 5, cast: false, anim: (o, c, i) => { o.position.set(-0.22 + i * 0.11, 1.16, -0.42); o.scale.set(0.7, 0.06 + c.run * 0.5, 1); o.scale.y = 0.06 + c.run * 0.55 * Math.abs(sin(c.ph * (5 + i * 1.3) + i * 2)); } }] };
  },
  megafunnel() {
    const a = new Geo(), swirl = new Geo(), belly = new Geo(), blob = new Geo();
    a.box(2.84, 0.16, 2.84, 0, 0, 0, C.dark, { m: 'matte' }); a.box(2.6, 0.08, 2.6, 0, 0.16, 0, C.woodD, { m: 'matte' }); for (const s of [-1, 1]) for (const k of [-1, 1]) { a.rod([s * 1.14, 0.2, k * 1.14], [s * 0.98, 2.5, k * 0.98], 0.09, C.see, { square: 1 }); a.box(0.34, 0.14, 0.34, s * 1.14, 0.2, k * 1.14, C.amber); }
    for (const k of [-1, 1]) { a.rod([-1.1, 0.7, k * 1.1], [1.02, 2.0, k * 1.02], 0.035, C.steelD); a.rod([1.1, 0.7, k * 1.1], [-1.02, 2.0, k * 1.02], 0.035, C.steelD); }
    a.tor(1.06, 0.07, 0, 2.52, 0, C.see, { seg: 28 }); a.push(0, 2.0, 0); a.lathe([[0.17, -0.5], [0.17, 0], [1.24, 1.12], [1.34, 1.16], [1.34, 1.3], [1.24, 1.3], [1.18, 1.16], [0.13, 0.05], [0.13, -0.5]], 0, 0, 0, C.red, { seg: 30 }); a.tor(1.31, 0.075, 0, 1.3, 0, C.foam, { seg: 32 }); a.lathe([[0.86, 0.7], [0.99, 0.83]], 0, 0, 0, C.foam, { seg: 30, s: [1.012, 1, 1.012] }); a.pop();
    // Schild + Leiter
    a.label('mega', 1.9, 0.36, 0, 2.42, 1.17, { r: [0, 0, 0] }); a.box(1.98, 0.44, 0.06, 0, 2.2, 1.13, C.night); for (const x of [-0.14, 0.14]) a.rod([1.28, 0.2, x - 0.5], [1.4, 3.25, x - 0.5], 0.025, C.amber); for (let i = 0; i < 10; i++) a.rod([1.29 + i * 0.011, 0.45 + i * 0.28, -0.64], [1.29 + i * 0.011, 0.45 + i * 0.28, -0.36], 0.018, C.amber);
    a.tube([[0, 1.55, 0], [0.05, 1.35, 0.1], [0.2, 1.25, 0.25], [0.1, 1.15, 0.2], [0, 1.0, 0]], 0.16, '#f7c44a', { n: 14, seg: 10, glow: 0.2 });
    // Bauch mit Gesicht
    belly.lathe([[0, 0], [0.55, 0], [0.82, 0.22], [0.86, 0.5], [0.68, 0.8], [0.3, 0.94], [0, 0.95]], 0, 0, 0, C.amber, { seg: 22 }); belly.tor(0.86, 0.04, 0, 0.45, 0, C.red, { seg: 24 }); for (const x of [-1, 1]) { belly.ball(0.14, x * 0.24, 0.68, 0.66, '#fff'); belly.ball(0.065, x * 0.22, 0.7, 0.78, C.dark); belly.box(0.24, 0.05, 0.05, x * 0.25, 0.82, 0.7, C.dark, { r: [0, 0, -x * 0.35] }); } belly.tor(0.17, 0.045, 0, 0.5, 0.79, C.red, { r: [0, 0, PI], arc: PI });
    swirl.cyl(1.06, 0.95, 0.12, 0, -0.12, 0, C.beer, { seg: 28, glow: 0.1 }); for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const q = j * PI * 2 / 3 + i * 0.36, r = 0.14 + i * 0.105; swirl.ico(0.06 + i * 0.012, cos(q) * r, 0.0, sin(q) * r, C.foam, { m: 'soft', d: 0, s: [1.3, 0.5, 1.3] }); } for (let i = 0; i < 18; i++) swirl.ico(0.13 + (i % 3) * 0.025, cos(i / 9 * PI) * 0.93, 0.01, sin(i / 9 * PI) * 0.93, C.foam, { m: 'soft', s: [1, 0.8, 1] });
    blob.ico(0.2, 0, 0, 0, '#ffc23a', { glow: 0.25 });
    return { h: 3.45, light: [-0.98, 2.69, 0.98], parts: [{ g: a }, { g: swirl, cast: false, anim: (o, c) => { o.position.y = 3.12 + 0.025 * sin(c.ph * 5); o.rotation.y = -c.ph * 2.2; } }, { g: belly, anim: (o, c) => { const k = 1 + c.run * 0.05 * sin(c.ph * 9); o.position.set(0, 0.22, 0); o.scale.set(k, 2 - k, k); } }, { g: blob, n: 2, cast: false, anim: (o, c, i) => { const q = (c.ph * 1.6 + i * 0.5) % 1; o.position.set(0.1 * sin(q * PI), 1.55 - q * 0.45, 0.17 * sin(q * PI)); o.scale.setScalar(0.001 + c.run * sin(q * PI)); } }] };
  },
  pipeline() {
    const a = new Geo(), wheel = new Geo(), gl = new Geo(), pulse = new Geo(), pist = new Geo();
    a.box(2.86, 0.16, 2.86, 0, 0, 0, C.dark, { m: 'matte' }); a.box(2.7, 0.06, 2.7, 0, 0.16, 0, C.steelD);
    // Malztrichter hinten links, Hopfentank hinten rechts, Kupferblase Mitte
    a.push(-0.86, 0.2, -0.8); a.cyl(0.46, 0.46, 1.5, 0, 0.5, 0, C.cream, { seg: 16 }); a.cyl(0.44, 0.12, 0.4, 0, 0.12, 0, C.steel, { m: 'metal' }); a.cyl(0.06, 0.52, 0.3, 0, 2.0, 0, C.red, { seg: 16 }); a.label('malz', 0.6, 0.3, 0, 1.4, 0.468); for (const x of [-1, 1]) for (const z of [-1, 1]) a.rod([x * 0.36, 0, z * 0.36], [x * 0.33, 0.7, z * 0.33], 0.04, C.red); a.pop();
    a.push(0.86, 0.2, -0.8); a.cyl(0.42, 0.42, 1.2, 0, 0, 0, C.leafD, { seg: 16 }); a.ball(0.42, 0, 1.2, 0, C.leaf, { s: [1, 0.6, 1], seg: 16 }); a.label('hops', 0.56, 0.22, 0, 0.8, 0.43); hopCone(a, 0, 1.62, 0, 2.2); a.pop();
    a.push(0, 0.2, 0.05); a.lathe([[0.3, 0], [0.56, 0.12], [0.62, 0.5], [0.46, 0.86], [0.16, 1.05], [0.12, 1.3]], 0, 0, 0, C.copper, { m: 'copper', seg: 20 }); a.tor(0.62, 0.035, 0, 0.5, 0, C.brass, { m: 'metal', seg: 22 }); a.pop();
    const pipe = (pts, r, c, m = 'paint') => { a.tube(pts, r, c, { m, n: pts.length * 6, seg: 9 }); };
    pipe([[-0.86, 0.36, -0.8], [-0.86, 0.36, 0.1], [-0.4, 0.45, 0.1]], 0.09, C.red); pipe([[0.86, 0.5, -0.4], [0.86, 0.5, 0.1], [0.4, 0.55, 0.1]], 0.09, C.leaf);
    // Glasrohr mit Bier: Looping
    const L = [[0, 1.45, 0.05], [0, 2.1, 0.05], [0.35, 2.5, 0.1], [0.95, 2.45, 0.25], [1.1, 1.9, 0.6], [0.75, 1.45, 0.85], [0.1, 1.35, 0.95], [-0.6, 1.4, 0.9], [-0.98, 1.0, 0.85], [-0.7, 0.66, 0.9], [-0.2, 0.62, 0.95], [0, 0.55, 1.02]];
    gl.tube(L, 0.135, '#e8f4f0', { n: 60, seg: 10, m: 'gloss' }); a.tube(L, 0.085, C.beer, { n: 60, seg: 8, glow: 0.12 }); for (const [x, y, z, r] of [[0, 1.45, 0.05, [PI / 2, 0, 0]], [1.12, 1.9, 0.6, [1.2, 0.3, 0]], [-0.3, 1.36, 0.94, [0, PI / 2, 0]], [-0.98, 1.0, 0.85, [PI / 2, 0, 0]]]) a.tor(0.15, 0.04, x, y, z, C.brass, { r, m: 'metal', seg: 12 });
    a.rod([1.12, 0.2, 0.6], [1.12, 1.8, 0.6], 0.045, C.steelD); a.rod([-1.0, 0.2, 0.85], [-1.0, 0.95, 0.85], 0.045, C.steelD); a.box(1.2, 0.46, 0.06, 0, 1.72, 0.86, C.night); a.label('pipe', 1.1, 0.4, 0, 1.95, 0.895, { glow: 0.3 }); for (const x of [-0.5, 0.5]) a.rod([x, 0.2, 0.84], [x, 1.8, 0.84], 0.035, C.steelD);
    a.push(0.85, 0.95, 0.95, 0, 0, 0); a.cyl(0.24, 0.24, 0.08, 0, -0.04, 0, C.brass, { r: [PI / 2, 0, 0], seg: 18 }); a.disc('gauge', 0.2, 0, 0, 0.045); a.pop(); a.rod([0.85, 0.2, 0.93], [0.85, 0.8, 0.93], 0.04, C.steelD);
    wheel.tor(0.46, 0.06, 0, 0, 0, C.red, { r: [0, 0, 0], seg: 24 }); for (let i = 0; i < 6; i++) wheel.box(0.07, 0.86, 0.05, 0, -0.43, 0, C.amber, { r: [0, 0, i * PI / 6 * 2] }); wheel.cyl(0.1, 0.1, 0.16, 0, -0.08, 0, C.brass, { r: [PI / 2, 0, 0] });
    pulse.ico(0.13, 0, 0, 0, '#fff0b0', { glow: 0.7 }); pist.cyl(0.05, 0.05, 0.5, 0, 0, 0, C.steel, { m: 'metal' }); pist.cyl(0.13, 0.13, 0.1, 0, 0.46, 0, C.red);
    const at = (o, q) => { const f = q * (L.length - 1), i = Math.min(L.length - 2, f | 0), k = f - i; o.position.set(L[i][0] + (L[i + 1][0] - L[i][0]) * k, L[i][1] + (L[i + 1][1] - L[i][1]) * k, L[i][2] + (L[i + 1][2] - L[i][2]) * k); };
    return { h: 2.75, light: [-0.86, 2.62, -0.8], steam: [0.86, 2.0, -0.8], parts: [{ g: a }, { g: gl, glass: true, cast: false }, { g: wheel, anim: (o, c) => { o.position.set(1.28, 0.75, -0.02); o.rotation.set(0, PI / 2, c.ph * 4); } }, { g: pulse, n: 6, cast: false, anim: (o, c, i) => { at(o, (c.ph * 0.35 + i / 6) % 1); o.scale.setScalar(0.001 + c.run * (0.8 + 0.25 * sin(c.ph * 13 + i))); } }, { g: pist, n: 3, anim: (o, c, i) => { o.position.set(-0.4 + i * 0.4, 0.75 + 0.18 * sin(c.ph * 9 + i * 2.1), -1.05); } }] };
  },
  moonfunnel() {
    const a = new Geo(), tur = new Geo(), ring = new Geo(), beam = new Geo();
    a.box(3.9, 0.18, 3.9, 0, 0, 0, C.night); a.box(3.6, 0.1, 3.6, 0, 0.18, 0, C.steelD); for (let i = 0; i < 4; i++) { const q = i * PI / 2; a.push(0, 0, 0, 0, q, 0); a.label('hazard', 3.3, 0.14, 0, 0.1, 1.956); a.rod([1.6, 0.25, 1.6], [0.75, 1.5, 0.75], 0.13, C.foam, { square: 1 }); a.box(0.5, 0.16, 0.5, 1.6, 0.26, 1.6, C.red); a.pop(); }
    a.cyl(1.05, 1.35, 0.6, 0, 0.28, 0, C.see, { seg: 24 }); a.cyl(0.85, 1.0, 0.7, 0, 0.88, 0, C.foam, { seg: 24 }); a.tor(1.02, 0.06, 0, 0.92, 0, C.amber, { seg: 28, glow: 0.6 }); a.label('moon', 1.1, 0.4, 0, 0.62, 1.33, { r: [-0.45, 0, 0], glow: 0.2 }); a.cyl(1.02, 1.02, 0.12, 0, 1.52, 0, C.steelD, { seg: 24 });
    a.box(0.7, 0.8, 0.4, -1.35, 0.28, 1.35, C.red); a.disc('gauge', 0.17, -1.35, 0.8, 1.56); a.cyl(0.05, 0.05, 0.06, -1.5, 1.08, 1.4, C.amber, { glow: 0.8 }); a.cyl(0.05, 0.05, 0.06, -1.3, 1.08, 1.4, '#7dff9a', { glow: 0.8 }); // Kontrollpult
    // Turm: Gabel + Trichterkanone (Ursprung y=1.64)
    for (const x of [-1, 1]) { tur.box(0.24, 1.5, 0.6, x * 0.8, 0, 0, C.see); tur.cyl(0.24, 0.24, 0.3, x * 0.84, 1.1, 0, C.amber, { r: [0, 0, PI / 2] }); }
    tur.push(0, 1.25, 0, 0.72, 0, 0); // Achse, Lauf nach oben-vorn
    tur.lathe([[0.0, -1.05], [0.34, -1.0], [0.46, -0.7], [0.4, -0.35], [0.24, 0.0], [0.24, 0.7], [1.5, 2.3], [1.62, 2.34], [1.62, 2.48], [1.48, 2.46], [0.16, 0.76], [0, 0.74]], 0, 0, 0, C.red, { seg: 32 }); tur.tor(1.58, 0.085, 0, 2.47, 0, C.foam, { seg: 36 }); tur.lathe([[0.72, 1.31], [0.97, 1.63]], 0, 0, 0, C.foam, { seg: 32, s: [1.012, 1, 1.012] }); tur.tor(0.3, 0.06, 0, 0.3, 0, C.brass); tur.tor(0.47, 0.05, 0, -0.68, 0, C.brass); tur.cyl(0.5, 0.42, 0.3, 0, -1.3, 0, C.steelD); tur.cyl(1.05, 0.98, 0.06, 0, 1.86, 0, C.beer, { seg: 28, glow: 0.2 });
    tur.cyl(0.05, 0.05, 1.1, 0, 0.75, 0, C.brass); tur.ball(0.16, 0, 1.95, 0, '#ffe08a', { glow: 0.8 }); tur.pop();
    ring.tor(1, 0.06, 0, 0, 0, '#ffd75a', { r: [PI / 2, 0, 0], seg: 28, glow: 1 }); beam.ico(0.16, 0, 0, 0, '#fff0b0', { glow: 0.9 });
    const yaw = (c) => sin(c.t * 0.12 + c.seed) * 0.35;
    const along = (o, c, d, off = 0) => { const y = yaw(c), s = sin(0.72), k = cos(0.72), z = d * s; o.position.set(sin(y) * z + cos(y) * off, 1.64 + 1.25 + d * k, cos(y) * z - sin(y) * off); o.rotation.order = 'YXZ'; o.rotation.set(0.72, y, 0); };
    return { h: 4.8, light: [1.6, 0.75, 1.6], parts: [{ g: a }, { g: tur, anim: (o, c) => { o.position.y = 1.64; o.rotation.y = yaw(c); } }, { g: ring, n: 3, cast: false, anim: (o, c, i) => { const q = (c.ph * 0.6 + i / 3) % 1; along(o, c, 2.4 + q * 2.6); const k = (0.9 - q * 0.7) * c.run + 0.001; o.scale.set(k, k, k); } }, { g: beam, n: 6, cast: false, anim: (o, c, i) => { const q = (c.ph * 0.9 + i / 6) % 1; along(o, c, 2.0 + q * 4, sin(i * 9) * 0.2); o.scale.setScalar(0.001 + c.run * (1 - q)); } }] };
  },
};
import * as THREE from 'three';
const new_cone = () => new THREE.ConeGeometry(0.16, 0.13, 3);
/** Versandsteg: Rutsche mit Lieferboot, Kran, Schranke. c.ord = 1 Auftrag läuft */
MODELS.versand = () => {
  const a = new Geo(), jib = new Geo(), load = new Geo(), bar = new Geo(), boat = new Geo();
  a.box(2.9, 0.1, 2.9, 0, 0, 0, C.woodD, { m: 'matte' }); for (let i = 0; i < 9; i++) a.box(0.29, 0.06, 2.86, -1.26 + i * 0.315, 0.1, 0, i % 2 ? C.wood : '#b67c48', { m: 'matte', b: 0.015 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) { a.cyl(0.1, 0.11, 0.62, x * 1.33, 0, z * 1.33, C.woodD, { m: 'matte', seg: 9 }); a.cyl(0.115, 0.115, 0.09, x * 1.33, 0.56, z * 1.33, C.foam, { seg: 9 }); }
  // Kranturm hinten links
  a.box(0.62, 0.3, 0.62, -0.92, 0.16, -0.95, C.dark); a.cyl(0.15, 0.2, 1.9, -0.92, 0.4, -0.95, C.amber, { seg: 10 }); a.cyl(0.24, 0.24, 0.1, -0.92, 2.28, -0.95, C.dark, { seg: 12 });
  // Slipwagen für das Boot
  for (const z of [-0.35, 0.75]) { a.box(1.5, 0.1, 0.12, 0.42, 0.2, z, C.steelD); for (const x of [-0.2, 1.04]) a.cyl(0.1, 0.1, 0.08, x, 0.14, z, C.rubber, { r: [0, 0, PI / 2] }); }
  // Schild
  a.rod([-1.28, 0.1, 0.38], [-1.28, 2.0, 0.38], 0.05, C.wood, { square: 1, m: 'matte' }); a.rod([-0.36, 0.1, 0.38], [-0.36, 2.0, 0.38], 0.05, C.wood, { square: 1, m: 'matte' }); a.box(1.24, 0.86, 0.07, -0.82, 1.3, 0.45, C.wood, { m: 'matte' }); a.label('versand', 0.8, 0.26, -0.82, 2.32, 0.46); a.box(0.88, 0.32, 0.05, -0.82, 2.16, 0.42, C.wood, { m: 'matte' }); a.label('versand', 0.7, 0.28, -0.82, 1.73, 0.405, { r: [0, PI, 0] });
  // Schrankenbock
  a.box(0.24, 0.72, 0.24, 1.26, 0.16, 1.18, C.red); a.box(0.16, 0.5, 0.16, -1.2, 0.16, 1.18, C.steelD); a.label('hazard', 0.2, 0.08, 1.26, 0.6, 1.302);
  // Boot: Ursprung Mitte Kiel
  const H = [[-0.98, 0.0], [-0.9, 0.36], [-0.3, 0.44], [0.4, 0.42], [0.85, 0.24], [1.08, 0.03]]; for (let i = 0; i < H.length - 1; i++) { const [z0, w0] = H[i], [z1, w1] = H[i + 1], L = Math.hypot(z1 - z0, w1 - w0) + 0.05; for (const s of [-1, 1]) { boat.add(boxG(0.07, 0.36, L), s * (w0 + w1) / 2, 0.24, (z0 + z1) / 2, C.see, { r: [0, s * Math.atan2(w1 - w0, z1 - z0), s * -0.16] }); boat.add(boxG(0.1, 0.06, L), s * ((w0 + w1) / 2 + 0.03), 0.43, (z0 + z1) / 2, C.foam, { r: [0, s * Math.atan2(w1 - w0, z1 - z0), 0] }); } }
  boat.box(0.66, 0.08, 1.5, 0, 0.06, -0.12, C.woodD, { m: 'matte' }); boat.box(0.24, 0.42, 0.18, 0, 0.12, -1.04, C.dark); boat.box(0.28, 0.14, 0.22, 0, 0.48, -1.04, C.red); boat.cyl(0.02, 0.02, 0.5, 0, 0.4, 0.86, C.steel); boat.box(0.02, 0.16, 0.26, 0, 0.72, 0.98, C.red, { b: 0.004 });
  for (const [x, z, y, c] of [[-0.17, -0.55, 0.14, '#1f7fa6'], [0.17, -0.55, 0.14, C.wood], [-0.17, -0.18, 0.14, C.wood], [0.17, -0.18, 0.14, '#1f7fa6'], [0, -0.4, 0.42, C.wood]]) { boat.box(0.32, 0.27, 0.33, x, y, z, c, { m: 'matte' }); boat.label('crate', 0.24, 0.13, x, y + 0.14, z + 0.17); } kegGeo(boat, 0.02, 0.12, 0.28, 0.9, '#c9d2d6', C.amber);
  jib.box(0.36, 0.34, 0.4, 0, 0, 0, C.amber); jib.box(0.3, 0.2, 0.02, 0, 0.09, 0.2, '#8fdcf5', { glow: 0.2 }); jib.rod([0, 0.3, 0.1], [0, 0.55, 1.62], 0.05, C.amber, { square: 1 }); jib.rod([0, 0.34, -0.16], [0, 0.72, 0.1], 0.03, C.steelD); jib.rod([0, 0.72, 0.1], [0, 0.6, 1.58], 0.015, C.dark); jib.box(0.3, 0.22, 0.26, 0, 0.02, -0.32, C.dark); jib.cyl(0.08, 0.08, 0.1, 0, 0.48, 1.6, C.red, { r: [0, 0, PI / 2] });
  load.box(0.42, 0.34, 0.42, 0, -0.34, 0, C.wood, { m: 'matte' }); for (const y of [-0.3, -0.1]) load.box(0.45, 0.05, 0.45, 0, y, 0, C.woodD, { m: 'matte', b: 0.01 }); load.label('crate', 0.3, 0.16, 0, -0.17, 0.228); for (const x of [-1, 1]) for (const z of [-1, 1]) load.rod([x * 0.18, 0, z * 0.18], [0, 0.22, 0], 0.012, C.dark, { seg: 4 }); load.rod([0, 0.2, 0], [0, 1.2, 0], 0.012, C.dark, { seg: 4 });
  for (let i = 0; i < 10; i++) bar.box(0.246, 0.11, 0.07, -0.12 - i * 0.24, -0.055, 0, i % 2 ? C.foam : C.red, { b: 0.012 }); bar.box(0.2, 0.18, 0.12, 0.12, -0.09, 0, C.dark); bar.cyl(0.13, 0.13, 0.02, -1.2, -0.01, 0.04, C.red, { r: [PI / 2, 0, 0], seg: 14 }); bar.box(0.17, 0.045, 0.02, -1.2, -0.022, 0.058, C.foam, { b: 0.004 });
  const sw = (c) => c.ord * (0.5 + 0.5 * sin(c.ph * 1.6)), Y = (c) => 0.72 + 0.62 * sw(c);
  return { h: 2.7, light: [-1.28, 2.28, 0.45], sign: [-0.82, 1.73, 0.493], parts: [{ g: a }, { g: boat, anim: (o, c) => { o.position.set(0.42, 0.24 + 0.012 * sin(c.t * 1.7 + c.seed), 0.2); o.rotation.z = 0.012 * sin(c.t * 1.1 + c.seed); } },
    { g: jib, anim: (o, c) => { o.position.set(-0.92, 2.38, -0.95); o.rotation.y = Y(c); } }, { g: load, cast: false, anim: (o, c) => { const y = Y(c), d = 1.6, k = 0.5 + 0.5 * sin(c.ph * 3.2 + 1.2); o.position.set(-0.92 + sin(y) * d, 1.72 - 0.34 * k * c.ord, -0.95 + cos(y) * d); o.rotation.y = y; o.rotation.z = 0.05 * sin(c.t * 1.8); } },
    { g: bar, anim: (o, c) => { o.position.set(1.26, 0.8, 1.18); o.rotation.z = -1.32 * smooth(0, 1, c.ord); } }] };
};
/** Hopfendolde, Unterkante y */
export function hopCone(g, x, y, z, s = 1) { for (let i = 0; i < 4; i++) g.cyl(0.018 * s + i * 0.004 * s, [0.03, 0.055, 0.065, 0.05][i] * s, 0.05 * s, x, y + i * 0.034 * s, z, i % 2 ? '#a5d64f' : '#8cc63f', { seg: 6, r: [0, i * 0.5, 0], m: 'matte' }); }
export function kegGeo(g, x, y, z, s, col, band) { g.push(x, y, z, 0, 0, 0, s); g.lathe([[0.13, 0], [0.165, 0.02], [0.165, 0.07], [0.15, 0.08], [0.185, 0.13], [0.185, 0.32], [0.15, 0.37], [0.165, 0.38], [0.165, 0.44], [0.13, 0.44], [0.13, 0.4], [0, 0.4]], 0, 0, 0, col, { seg: 16, m: 'metal' }); g.lathe([[0.19, 0.17], [0.19, 0.28]], 0, 0, 0, band, { seg: 16 }); g.cyl(0.035, 0.035, 0.05, 0, 0.39, 0, C.brass); g.pop(); return g; }
