// Ereignis-Inszenierung: Wasserschutzpolizei, Dosenregen, Bühnenlicht.
import * as THREE from 'three';
import { WATER_Y } from '../../../shared/defs.js';
import { Builder, clamp, lerp, smooth, rng, onReflect } from './common.js';

export function createEvents(U, mats, atlas, signMat, wave) {
  const grp = new THREE.Group(); grp.name = 'events';
  const light = new THREE.PointLight('#3f7dff', 0, 46, 1.4); light.position.set(0, 5, 10); grp.add(light);
  let type = null, k = 0, boat = null, blue = null, spot = null, cans = null, stage = null, approach = 0; const R = rng(9), cp = [];
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const beamGeo = (r, h) => new THREE.ConeGeometry(1, 1, 16, 5, true).rotateX(Math.PI).translate(0, 0.5, 0).scale(r, h, r).toNonIndexed();
  const fade = (g, h) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(2.4 * Math.pow(1 - clamp(p.getY(i) / h, 0, 1), 1.3), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  function makeBoat() {
    boat = new THREE.Group(); const b = new Builder(); const s = new THREE.Shape(); s.moveTo(-1.5, -4.2); s.quadraticCurveTo(-1.8, 1.4, 0, 5.2); s.quadraticCurveTo(1.8, 1.4, 1.5, -4.2); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false, curveSegments: 7 }); g.rotateX(Math.PI / 2);
    b.add(g, 1, 1, 1, 0, 1.05, 0, '#f4f6f5').add(g, 1.012, 0.3, 1.008, 0, 0.72, 0, '#1b4f9c').add(g, 1.02, 0.06, 1.01, 0, 1.08, 0, '#22344f');
    b.box(2.3, 1.5, 3, 0, 1.8, -0.4, '#f4f6f5').box(2.36, 0.62, 2.7, 0, 2.05, -0.38, '#22353f').box(2.0, 0.6, 0.1, 0, 2.05, 1.12, '#22353f').box(2.6, 0.12, 3.5, 0, 2.6, -0.3, '#1b4f9c').box(1.5, 0.1, 0.34, 0, 2.74, 0, '#30363c').cyl(0.03, 1.6, 0.6, 3.4, -1.2, '#ccc', { seg: 5 }).cyl(0.4, 0.16, -0.5, 2.8, -1.2, '#eee', { seg: 10 });
    for (const e of [-1, 1]) { b.rod([e * 1.2, 1.9, 1.6], [0, 1.9, 4.7], 0.03, '#cfd6da', { seg: 5 }); for (const z of [2, 3.2]) b.rod([e * (z > 3 ? 0.75 : 1.1), 1.05, z], [e * (z > 3 ? 0.62 : 1.05), 1.9, z], 0.025, '#cfd6da'); b.ball(0.13, e * 0.5, 1.3, 4, '#fff6d8', { glow: 6 }); }
    b.cyl(0.2, 0.75, -0.5, 1.5, -2.6, '#22344f', { seg: 7, taper: 0.8 }).ball(0.17, -0.5, 2.05, -2.6, '#f0c49c').cyl(0.2, 0.09, -0.5, 2.2, -2.6, '#fff', { seg: 10 }).cyl(0.2, 0.75, 0.6, 1.5, -2.8, '#22344f', { seg: 7, taper: 0.8 }).ball(0.17, 0.6, 2.05, -2.8, '#f0c49c').cyl(0.2, 0.09, 0.6, 2.2, -2.8, '#fff', { seg: 10 });
    boat.add(b.mesh(mats.solid, { cast: true }));
    atlas.region('polizei', 512, 80, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#1b4f9c'; c.font = '900 62px Arial, "DejaVu Sans", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLIZEI', w / 2, h / 2 + 4); });
    for (const e of [-1, 1]) { const m = new THREE.Mesh(atlas.quad('polizei', 1.9, 0.3, e * 1.19, 1.42, -0.4, e * Math.PI / 2), signMat); boat.add(m); }
    blue = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#4d8dff', fog: false })); blue.position.set(0, 2.92, 0); blue.scale.set(3, 1, 1); boat.add(blue);
    const bg = beamGeo(2.6, 26); const n = bg.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const f = 0.4 * Math.pow(1 - bg.attributes.position.getY(i) / 26, 1.6); c[i * 3] = f; c[i * 3 + 1] = f * 0.95; c[i * 3 + 2] = f * 0.8; } bg.setAttribute('color', new THREE.BufferAttribute(c, 3)); spot = new THREE.Mesh(bg, mats.beam); spot.position.set(0, 1.4, 4.1); spot.rotation.x = Math.PI / 2 + 0.05; boat.add(spot); onReflect(boat); grp.add(boat);
  }
  function makeCans() { const b = new Builder(); b.cyl(0.075, 0.24, 0, 0, 0, '#f5b700', { seg: 8, glow: 0.5 }).cyl(0.077, 0.08, 0, 0, 0, '#fff6dc', { seg: 8, glow: 0.4 }).cyl(0.06, 0.26, 0, 0, 0, '#dfe5e8', { seg: 8 }); cans = new THREE.InstancedMesh(b.build(), mats.solid, 110); cans.frustumCulled = false; for (let i = 0; i < 110; i++) cp.push([(R() - 0.5) * 2, R(), R(), R() * 9, 7 + R() * 5]); grp.add(cans); }
  function makeStage() { const b = new Builder(); const c = ['#ff5a4d', '#ffc83d', '#4fc3ff', '#ff7bd0', '#7dff9a', '#ffc83d']; for (let i = 0; i < 6; i++) b.push(-4.6 + i * 1.84, 3.9, 0.35, 0, 1, 1.5 + (i % 2) * 0.16, 0).add(fade(beamGeo(2.6, 30), 30), 1, 1, 1, 0, 0, 0, c[i]).pop(); stage = new THREE.Mesh(b.build(), mats.beam); stage.renderOrder = 4; stage.frustumCulled = false; grp.add(stage); }
  return {
    grp, get k() { return k; }, get type() { return type; },
    set(t) { if (t) { type = t; if (t === 'wapo' && !boat) makeBoat(); if (t === 'richard' && !cans) makeCans(); if (t === 'sync' && !stage) makeStage(); this.on = true; } else this.on = false; },
    on: false,
    update(dt, t, cam) {
      k += ((this.on ? 1 : 0) - k) * Math.min(1, dt * 2.2); if (k < 0.004 && !this.on) { k = 0; type = null; }
      const D = U.uDeck.value; light.distance = Math.max(46, D.x * 2.6); approach = lerp(approach, this.on && type === 'wapo' ? 1 : 0, Math.min(1, dt * 0.55));
      if (boat) { boat.visible = approach > 0.01; if (boat.visible) { const u = smooth(0, 1, approach), x = lerp(D.x + 52, D.x + 8.5, u), z = lerp(D.y + 62, D.y * 0.55, u); boat.position.set(x, wave(x, z, t) + 0.25, z); boat.rotation.set(Math.sin(t * 1.1) * 0.03 - (1 - u) * 0.07, Math.atan2(-(x - D.x * 0.2), D.y * 0.4 - z), Math.sin(t * 0.9) * 0.04, 'YXZ'); const f = Math.sin(t * 13) > 0 ? 1 : 0.12, sgn = Math.sin(t * 13) > 0 ? 1 : -1; blue.material.color.setRGB(0.35 * f * 4, 0.8 * f * 4, 4.5 * f); blue.position.x = sgn * 0.35; light.position.set(x, 4.5, z); light.color.set('#3f7dff'); } }
      if (stage) { stage.visible = type === 'sync';  stage.rotation.y = Math.sin(t * 1.4) * 0.12; stage.position.y = 0; }
      if (cans) { cans.visible = type === 'richard'; if (cans.visible) { for (let i = 0; i < cp.length; i++) { const c = cp[i]; const y = 22 - ((c[2] * 24 + t * c[4]) % 24); M.compose(P.set(c[0] * Math.min(D.x + 3, 19) + clamp(cam.x, -Math.max(0, D.x - 16), Math.max(0, D.x - 16)), y - 1.2, D.y < 30 ? -6 + c[1] * (D.y + 8) : clamp(cam.z, 11, D.y - 15) + (c[1] - 0.5) * 36), Q.setFromEuler(E.set(t * 3 + c[3], c[3], t * 2.2)), S.setScalar(Math.min(1, k * 1.2))); cans.setMatrixAt(i, M); } cans.instanceMatrix.needsUpdate = true; } }
      if (type === 'wapo') light.intensity = approach * (Math.sin(t * 13) > 0 ? 260 : 30);
      else if (type === 'sync') { light.position.set(Math.sin(t) * D.x * 0.5, 5.5, D.y * 0.45); col.setHSL((t * 0.22) % 1, 0.9, 0.55); light.color.copy(col); light.intensity = k * 150 * (0.7 + 0.3 * Math.sin(t * 9)); }
      else light.intensity = 0;
    },
  };
}
