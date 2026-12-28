// Deck nach echter Fläche: Grunddeck plus Pontons. Oberfläche malt der Deck-Shader (common.js, DECK_FRAG),
// alles am Rand folgt der Außenkontur aus makeDeck(). Kontur auch als Abstandstextur für Wasser und Gummikante.
import * as THREE from 'three';
import { ACTS, HULL, PONTON, makeDeck } from '../../../shared/defs.js';
import { Builder, matte, clamp, rng, onReflect, C, SDF } from './common.js';
import { bulbs, pennants, ring } from './boat.js';

const S = PONTON.size, WOOD = '#a8703f', DARK = '#6b4325', BLUE = '#1c6e8c', RED = '#e4572e', AMBER = '#f5b700', FOAM = '#fff6dc', STEEL = '#aeb9bf';
const FRAME = ['#34718a', '#d99a1c', '#e8ddc0', '#b04a2c'];           // Rahmenfarbe je Bauart, passend zum Shader
const BC = ['#23708f', '#c0502c', '#23708f', '#d99a1c', '#2c5f72', '#8c3d26'];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const kindOf = (x, z) => (((x / 4) * 5 + (z / 4) * 3) % 4 + 4) % 4 | 0;
const key = (p) => p[0] + ',' + p[1];
const boat = (x, z) => x > -5 && x < 5 && z > -9 && z < 0;             // Rumpf zählt für Kante und Wasser als Land
const nearHull = (x, z) => x > HULL.x0 - 2 && x < HULL.x1 + 2 && z > HULL.z0 - 1 && z < 0;

/** Außenkontur als Züge aus geraden Stücken. Stück: {a,b,n,len,parts:[{u0,u1,own}],hs}; hs = Seite zum Boot. */
function outline(act, pontons) {
  const D = makeDeck(act, pontons), B = D.bounds, r = D.rect, E = new Map();
  const owner = (x, z) => (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 ? -1 : pontons.findIndex((p) => x > p[0] && x < p[0] + S && z > p[1] && z < p[1] + S));
  for (let x = B.x0; x < B.x1; x++) for (let z = B.z0; z < B.z1; z++) {
    if (!D.has(x + 0.5, z + 0.5)) continue;
    for (const n of SIDES) { const ox = x + 0.5 + n[0], oz = z + 0.5 + n[1]; if (D.has(ox, oz) || boat(ox, oz)) continue;
      // Laufrichtung so, dass außen immer rechts liegt
      const t = [-n[1], n[0]], a = [x + 0.5 + n[0] / 2 - t[0] / 2, z + 0.5 + n[1] / 2 - t[1] / 2]; const e = { a, b: [a[0] + t[0], a[1] + t[1]], n, t, own: owner(x + 0.5, z + 0.5), hs: nearHull(ox, oz) }; const k = key(a); (E.get(k) || E.set(k, []).get(k)).push(e); }
  }
  const all = [...E.values()].flat(), into = new Map(); for (const e of all) into.set(key(e.b), (into.get(key(e.b)) || 0) + 1);
  const used = new Set(), loops = [];
  const next = (e) => (E.get(key(e.b)) || []).filter((q) => !used.has(q)).sort((p, q) => (q.t[0] * e.n[0] + q.t[1] * e.n[1]) - (p.t[0] * e.n[0] + p.t[1] * e.n[1])).at(-1);
  const walk = (e) => { const L = []; while (e && !used.has(e)) { used.add(e); L.push(e); e = next(e); } if (L.length) loops.push(L); };
  for (const e of all) if (!into.get(key(e.a))) walk(e);               // offene Züge beginnen am Boot
  for (const e of all) if (!used.has(e)) walk(e);
  return { D, loops: loops.map((L) => {
    const closed = key(L[0].a) === key(L.at(-1).b); if (closed) { const i = L.findIndex((e, j) => { const p = L[(j + L.length - 1) % L.length]; return p.t !== e.t && key(p.t) !== key(e.t); }); L = [...L.slice(i), ...L.slice(0, i)]; }
    const runs = []; let area = 0;
    for (const e of L) { area += e.a[0] * e.b[1] - e.b[0] * e.a[1]; let q = runs.at(-1); if (!q || key(q.t) !== key(e.t) || q.hs !== e.hs) runs.push(q = { a: e.a, t: e.t, n: e.n, len: 0, parts: [], hs: e.hs }); const l = q.parts.at(-1); if (l && l.own === e.own) l.u1++; else q.parts.push({ u0: q.len, u1: q.len + 1, own: e.own }); q.len++; q.b = e.b; }
    return { runs, closed, hole: closed && area < 0 };
  }) };
}
const turn = (p, q) => Math.sign(p.n[0] * q.t[0] + p.n[1] * q.t[1]);    // -1 = Außenecke, +1 = Innenecke

function sdfFill(data, ch, O) {
  const seg = []; for (const L of O.loops) for (const r of L.runs) seg.push(r.a[0], r.a[1], r.b[0], r.b[1]);
  // Rumpfkante zum Wasser mitnehmen, damit das Boot geschlossen ist
  seg.push(-5, -9, 5, -9, -5, -9, -5, 0, 5, -9, 5, 0);
  const n = SDF.res, st = SDF.size / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = SDF.x0 + (i + 0.5) * st, z = SDF.z0 + (j + 0.5) * st, land = O.D.has(x, z) || boat(x, z); let d = 256;
    for (let k = 0; k < seg.length; k += 4) { const x0 = Math.min(seg[k], seg[k + 2]), x1 = Math.max(seg[k], seg[k + 2]), z0 = Math.min(seg[k + 1], seg[k + 3]), z1 = Math.max(seg[k + 1], seg[k + 3]); const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0, q = dx * dx + dz * dz; if (q < d) d = q; }
    data[(j * n + i) * 4 + ch] = THREE.DataUtils.toHalfFloat(land ? -Math.sqrt(d) : Math.sqrt(d));
  }
}

function topGeo(act, pontons, base = true, air = false) {
  const pos = [], kind = [], idx = [], r = ACTS[act - 1].deck;
  const quad = (x0, z0, x1, z1, k) => { const i = pos.length / 3; pos.push(x0, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1); for (let q = 0; q < 4; q++) kind.push(...k); idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); };
  if (base) quad(r.x0, r.z0, r.x1, r.z1, [0, 0, 0]);
  for (const [x, z] of pontons) for (const i of [0, 4]) for (const j of [0, 4]) { const X = x + i, Z = z + j; if (!air && X >= r.x0 && X < r.x1 && Z >= r.z0 && Z < r.z1) continue; quad(X, Z, X + 4, Z + 4, [x + 4, z + 4, 1 + kindOf(x, z) + (air ? 10 : 0)]); }
  const g = new THREE.BufferGeometry(), n = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  const nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) nor[i * 3 + 1] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const barrel = (b, R, x, z, ry, rings = 2) => { const c = C(BC[(R() * 6) | 0]).multiplyScalar(0.8 + R() * 0.3); b.push(x, -0.56, z, ry).cyl(0.36, 1.12, 0, 0, 0, c, { rx: Math.PI / 2, seg: 10 }); for (let k = 0; k < rings; k++) b.cyl(0.378, 0.05, 0, 0, rings === 2 ? k * 0.6 - 0.3 : 0, C(c).multiplyScalar(0.75), { rx: Math.PI / 2, seg: 10 }); b.pop(); };

function edgeGeo(act, pontons, O) {
  const b = new Builder(), R = rng(act * 77), r = ACTS[act - 1].deck, glow = act > 3 ? 0.4 : 0;
  let per = 0; for (const L of O.loops) for (const q of L.runs) per += q.len; const f = Math.max(1, per / (act > 2 ? 185 : 100));
  const steps = Math.round(r.z1 / (act > 3 ? 4 : 3)); for (let i = 0; i <= steps; i++) b.box(r.x1 * 2 - 0.1, 0.18, 0.16, 0, -0.23, 0.15 + i * (r.z1 - 0.3) / steps, DARK);
  for (const L of O.loops) {
    const n = L.runs.length, poles = []; // Mastpunkte in Laufrichtung, null = Kette unterbrochen
    L.runs.forEach((q, qi) => {
      const prev = L.closed || qi ? L.runs[(qi + n - 1) % n] : null, nxt = L.closed || qi < n - 1 ? L.runs[(qi + 1) % n] : null, cv0 = prev && turn(prev, q) < 0, cv1 = nxt && turn(q, nxt) < 0;
      const at = (u, o = 0) => [q.a[0] + q.t[0] * u + q.n[0] * o, q.a[1] + q.t[1] * u + q.n[1] * o], ry = Math.atan2(q.n[0], q.n[1]), along = Math.atan2(q.t[0], q.t[1]);
      const strip = (u0, u1, o, w, h, y, c, g) => { const [x, z] = at((u0 + u1) / 2, o); b.push(x, y, z, along).box(w, h, u1 - u0, 0, 0, 0, c, { glow: g }).pop(); };
      for (const p of q.parts) { const k = p.own < 0 ? -1 : kindOf(...pontons[p.own]), e0 = p.u0 === 0 && cv0 ? 0.14 : 0, e1 = p.u1 === q.len && cv1 ? 0.14 : 0, g0 = p.u0 ? 0.03 : 0;
        strip(p.u0 - e0 + g0, p.u1 + e1, 0.07, 0.14, 0.24, -0.05 - (k < 0 ? 0 : 0.012), k < 0 ? '#8d5b34' : C(FRAME[k]).multiplyScalar(0.8)); strip(p.u0 - e0 + g0, p.u1 + e1, 0.145, 0.04, 0.05, 0, k < 0 ? AMBER : FRAME[k], glow); }
      // Schwimmer
      let u = 0.75, i = 0; const gap = 1.3 * Math.min(1.6, f), end = q.len - 0.75;
      while (u < end - 0.4) { const lng = act > 2 && i % 2 && u + 4 < end; if (lng) { const [x, z] = at(u + 1.85, -0.44); b.push(x, -0.52, z, along).cyl(0.4, 3.7, 0, 0, 0, '#8fa0a6', { rx: Math.PI / 2, seg: 11 }).cyl(0.412, 0.5, 0, 0, 0, R() < 0.5 ? BLUE : RED, { rx: Math.PI / 2, seg: 11 }).pop(); u += 4.05; } else for (let j = 0; j < 3 && u < end - 0.4; j++, u += gap) barrel(b, R, ...at(u + 0.35, -0.42), along, f > 1.5 ? 0 : act > 2 || f > 1.2 ? 1 : 2); i++; }
      if (q.hs) { // Bootsseite: Fender und Distanzstangen unter Deckhöhe, kein Steg vortäuschen
        for (let u = 1; u < q.len; u += 2.4) { const [x, z] = at(u, 0.24); b.add(new THREE.CapsuleGeometry(0.1, 0.36, 3, 8), 1, 1, 1, x, -0.36, z, FOAM).rod([x, -0.1, z], [...at(u, 0.1).slice(0, 1), 0.06, at(u, 0.1)[1]], 0.012, FOAM); }
        for (const u of q.len > 4 ? [1.8, q.len - 1.8] : [q.len / 2]) { const p = at(u, 0.05), side = Math.abs(q.n[0]) > 0.5, h = side ? [5.12 * Math.sign(p[0]), clamp(p[1], -8.6, -0.6)] : [clamp(p[0], -3.4, 3.4), -9.7]; if (side && Math.abs(p[1] - h[1]) > 1 || !side && (q.n[1] < 0 || Math.abs(p[0] - h[0]) > 1)) continue; b.rod([p[0], -0.26, p[1]], [h[0], -0.26, h[1]], 0.06, STEEL, { seg: 7 }).ball(0.12, p[0], -0.26, p[1], RED).ball(0.12, h[0], -0.26, h[1], RED); b.rod([p[0] - q.n[0] * 0.05, 0.06, p[1] + (side ? 0.7 : 0)], [h[0], 0.02, h[1] - (side ? 0.5 : 0)], 0.022, '#d9c79a', { seg: 5 }); }
        poles.push(null); return;
      }
      if (L.hole) return;
      // Masten: Außenecken und Zwischenpunkte, nie auf einem Stoß
      const joints = q.parts.slice(1).map((p) => p.u0), clear = (u) => { while (joints.some((j) => Math.abs(j - u) < 0.7)) u += 1; return u; };
      const sp = 9 * Math.min(1.5, f), m = Math.max(1, Math.round(q.len / sp)), us = []; if (cv0) us.push(0);
      for (let i = 1; i < m; i++) us.push(clear(Math.round(i * q.len / m * 2) / 2));
      if (!nxt || (nxt.hs && !cv1 && q.len > 3)) us.push(q.len - 0.3);
      if (!prev && q.len > 1.5) us.unshift(0.3); else if (prev?.hs && !cv0 && q.len > 3) us.unshift(0.3);
      for (const u of us) { const c = u === 0 && cv0, p = at(c ? 0 : u, 0.12); if (c) { p[0] += prev.n[0] * 0.12; p[1] += prev.n[1] * 0.12; } poles.push({ p, corner: c, n: q.n, ry }); }
      // Leitern zwischen den Masten, Fender, Klampen
      const mk = us.filter((u) => u < q.len).concat(q.len), lad = []; if (q.len >= 5) { let last = 0; mk.forEach((u, i) => { const v = clear((last + u) / 2); if (u - last > 3 && i % 2 === (us[0] === 0 ? 1 : 0) && v < q.len - 0.8) lad.push(v); last = u; }); if (!lad.length && q.len >= 8) lad.push(clear(q.len / 2 + (us.includes(q.len / 2) ? 1.5 : 0))); if (act === 1 && q.len > 14) { lad.length = 0; lad.push(q.len * 0.22, q.len * 0.78); } }
      for (const v of lad) { const [x, z] = at(v, 0.15); b.push(x, 0, z, ry); for (const s of [-0.24, 0.24]) b.rod([s, -1.55, 0.2], [s, 0.72, 0.2], 0.028, FOAM, { seg: 5 }).rod([s, 0.72, 0.2], [s, 0.72, -0.12], 0.028, FOAM, { seg: 5 }).rod([s, 0.72, -0.12], [s, 0.02, -0.12], 0.028, FOAM, { seg: 5 }); for (let i = 0; i < 6; i++) b.rod([-0.24, -1.4 + i * 0.27, 0.2], [0.24, -1.4 + i * 0.27, 0.2], 0.024, RED, { seg: 5 }); b.pop(); }
      const fs = (act > 3 ? 3.7 : 2.6) * f; for (let u = 1.4, i = 0; u < q.len - 0.9; u += fs, i++) { if (lad.some((v) => Math.abs(v - u) < 0.7)) continue; const [x, z] = at(u, 0.25), y = at(u, 0.1); if (act >= 3 && i % 2) b.torus(0.27, 0.1, x, -0.38, z, '#2a2c2e', { ry, seg: 12 }); else b.add(new THREE.CapsuleGeometry(0.1, 0.36, 2, 7), 1, 1, 1, x, -0.36, z, i % 2 ? FOAM : RED).rod([at(u, 0.2)[0], -0.1, at(u, 0.2)[1]], [y[0], 0.06, y[1]], 0.012, FOAM); }
      if (q.len > 5) for (const u of [0.9, q.len - 0.9]) { const [x, z] = at(u, 0.07); b.push(x, 0, z, along).box(0.07, 0.08, 0.3, 0, 0.13, 0, STEEL).box(0.06, 0.07, 0.08, 0, 0.08, 0, STEEL).pop(); }
    });
    if (L.hole) continue;
    const H = 2.75, bs = [0.62, 0.66, 0.75, 0.9, 1][act - 1] * Math.min(1.8, f); let last = null, cnt = 0;
    const real = poles.filter(Boolean); real.forEach((q, i) => { const [x, z] = q.p; b.cyl(0.055, H + 0.25, x, H / 2 - 0.05, z, DARK, { seg: 6, top: WOOD }).ball(0.075, x, H + 0.12, z, AMBER, { det: 0 }); if (q.corner) b.cyl(0.085, 0.5, x, -0.1, z, FOAM, { seg: 7 }).box(0.2, 0.26, 0.2, x, 1.9, z, '#2a2f33').box(0.15, 0.18, 0.21, x, 1.9, z, '#ffd58a', { glow: 1.8 }).box(0.21, 0.18, 0.15, x, 1.9, z, '#ffd58a', { glow: 1.8 }).cone(0.18, 0.12, x, 2.09, z, '#2a2f33', { seg: 4, ry: Math.PI / 4 }); else if (i % 3 === 1) ring(b, x + q.n[0] * 0.1, 1.35, z + q.n[1] * 0.1, q.ry, 0.3); });
    const chain = L.closed && !poles.includes(null) ? [...poles, poles[0]] : poles;
    for (const q of chain) { if (!q) { last = null; continue; } if (last) { const A = [last.p[0], H, last.p[1]], B = [q.p[0], H, q.p[1]], d = Math.hypot(A[0] - B[0], A[2] - B[2]); if (d < (Math.min(Math.abs(A[0] - B[0]), Math.abs(A[2] - B[2])) > 0.5 ? 7 : 22)) { bulbs(b, A, B, 0.04 * d, bs); if (cnt++ % 4 === 1 && last.n[1] > 0.5 && q.n[1] > -0.5 && act > 1) pennants(b, [A[0], H - 0.3, A[2]], [B[0], H - 0.3, B[2]], 0.045 * d, 0.55 * f); } } last = q; }
    // Anschluss ans Kajütendach
    for (const s of [-1, 1]) { const c = [s * 5.2, 4.1, 0.3]; let best = null, bd = 11; for (const q of real) { const d = Math.hypot(q.p[0] - c[0], q.p[1] - c[2]); if (q.p[0] * s > 5 && d < bd) { bd = d; best = q; } } if (best) bulbs(b, c, [best.p[0], H, best.p[1]], 0.3, bs); }
  }
  return b.build();
}

export function createDeck(U, group) {
  const topMat = matte(U, { mode: 'deck', rough: 0.72 }), edgeMat = matte(U, { mode: 'grow', rough: 0.72 }), solid = matte(U, { rough: 0.75 });
  const top = new THREE.Mesh(new THREE.BufferGeometry(), topMat), edge = new THREE.Mesh(new THREE.BufferGeometry(), edgeMat); top.receiveShadow = edge.receiveShadow = edge.castShadow = true; top.frustumCulled = edge.frustumCulled = false; group.add(top, edge);
  const data = new Uint16Array(SDF.res * SDF.res * 4), tex = new THREE.DataTexture(data, SDF.res, SDF.res, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; U.uSdf.value = tex;
  let act = 1, want = [], fly = [], k = 1;                              // fly: {p,g,t,sink}
  const shape = () => want.filter((p) => !fly.some((f) => !f.sink && key(f.p) === key(p)));
  function rebuild(morph) {
    const list = shape(), O = outline(act, list);
    if (morph) for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1];
    sdfFill(data, 1, O); if (!morph) for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1]; tex.needsUpdate = true;
    top.geometry.dispose(); edge.geometry.dispose(); top.geometry = topGeo(act, list); edge.geometry = edgeGeo(act, list, O);
    const B = O.D.bounds; U.uDeck.value.set(Math.max(-B.x0, B.x1), B.z1, Math.min(-8, B.z0), 0); onReflect(group);
  }
  function spawn(p, sink) {
    const g = new THREE.Group(), t = new THREE.Mesh(topGeo(act, [p], false, true), topMat), b = new Builder(), R = rng(p[0] * 31 + p[1] * 7 + 999), c = FRAME[kindOf(...p)], x = p[0] + 4, z = p[1] + 4;
    for (const s of [-1, 1]) { b.box(0.14, 0.24, 8.2, x + s * 4.03, -0.06, z, c).box(8.2, 0.24, 0.14, x, -0.06, z + s * 4.03, c); for (let i = 0; i < 5; i++) barrel(b, R, x + s * 3.5, z - 2.9 + i * 1.45, 0); }
    const m = b.mesh(solid, { cast: true }); for (const o of [t, m]) { o.geometry.translate(-x, 0, -z); o.frustumCulled = false; }
    // vLP soll Weltkoordinaten sehen: Oberseite bleibt absolut, Gruppe bewegt sich nur in y
    t.geometry.translate(x, 0, z); m.position.set(x, 0, z); g.add(t, m); group.add(g); onReflect(g); fly.push({ p, g, t: 0, sink, hit: false });
  }
  const kill = (f) => { group.remove(f.g); f.g.children.forEach((o) => o.geometry.dispose()); };
  const clearFly = () => { fly.forEach(kill); fly = []; };
  function setDeck(a, animate, list) { clearFly(); act = a; if (list) want = list.map((p) => [...p]); k = animate ? 0 : 1; rebuild(animate); apply(); }
  function setPontons(list) {
    const old = new Set(want.map(key)), neu = new Set(list.map(key)), add = list.filter((p) => !old.has(key(p))), del = want.filter((p) => !neu.has(key(p))); if (!add.length && !del.length) return;
    want = list.map((p) => [...p]); for (const f of fly.filter((f) => !f.sink && !neu.has(key(f.p)))) { kill(f); fly.splice(fly.indexOf(f), 1); }
    if (add.length <= 3 && del.length <= 3) { for (const p of add) spawn(p, false); for (const p of del) spawn(p, true); }
    if (del.length || add.length > 3) rebuild(false);
  }
  function apply() { const u = 1 - k; U.uMorph.value = 1 - u * u * u; U.uGrow.value = k >= 1 ? 0 : 3.2 * Math.pow(1 - clamp((k - 0.25) / 0.75, 0, 1), 2); }
  const splash = (p, s) => U.uSplash.value.set(p[0] + 4, p[1] + 4, 0, s);
  // Vorschau beim Setzen
  const gg = new THREE.Group(), gm = new THREE.MeshBasicMaterial({ color: '#7dd87a', transparent: true, opacity: 0.38, depthWrite: false }), lm = new THREE.LineBasicMaterial({ color: '#ffffff' });
  { const bx = new THREE.BoxGeometry(S - 0.06, 0.3, S - 0.06), pl = new THREE.Mesh(bx, gm), ln = new THREE.LineSegments(new THREE.EdgesGeometry(bx), lm); pl.renderOrder = 5; gg.add(pl, ln); gg.visible = false; group.add(gg); }
  return {
    setDeck, setPontons,
    ghost(x, z, valid = null) { gg.visible = valid !== null && valid !== undefined && x !== null; if (!gg.visible) return; gg.position.set(x + 4, 0.02, z + 4); gm.color.set(valid ? '#7dd87a' : RED); lm.color.set(valid ? '#d9ffd0' : '#ffd0c4'); },
    update(dt) {
      if (k < 1) { k = clamp(k + dt / 3, 0, 1); apply(); } if (U.uSplash.value.z < 3) U.uSplash.value.z += dt; if (!fly.length) return;
      let land = false;
      for (let i = fly.length - 1; i >= 0; i--) { const f = fly[i]; f.t += dt; const t = f.t;
        if (f.sink) { if (!f.hit) { f.hit = true; splash(f.p, 0.7); } f.g.position.y = -0.35 * Math.sin(Math.min(1, t / 0.4) * Math.PI) * 0.4 - 1.6 * t * t; if (t > 1.7) { kill(f); fly.splice(i, 1); } continue; }
        const T = 0.55; f.g.position.y = t < T ? 3.4 * (1 - (t / T) ** 2) : -0.42 * Math.sin((t - T) * 9) * Math.exp(-(t - T) * 4.5); if (t >= T && !f.hit) { f.hit = true; splash(f.p, 1); } if (t > T + 0.85) { kill(f); fly.splice(i, 1); land = true; } }
      if (land) rebuild(false);
    },
  };
}
