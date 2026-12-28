// Bojen und Drohnen in der Welt (Entities e:'t'), instanziert und interpoliert
import * as THREE from 'three';
import { STATS } from '../../../shared/stats.js';
import { Geo, PAL as C, Inst, solidMat, lerpAngle, each } from './kit.js';
import { buoyGeo, droneGeo, rotorGeo, DRONE_ROTORS } from './props.js';
import { sharedItemGeo } from './items.js';
const M = new THREE.Matrix4(), B = new THREE.Matrix4(), L = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const num = (v, d) => Number.isFinite(v) ? v : d;
export class Gadgets {
  constructor(parent, ground) {
    this.parent = parent; this.ground = ground; this.map = new Map(); this.gen = 0; this.t = 0; this.radius = STATS.buoyRadius || 8;
    let g = new Geo(); buoyGeo(g, 1.9); this.buoyG = g.build({ ao: 0.2 }); this.buoy = new Inst(parent, this.buoyG, solidMat(), { cap: 8 }); g = new Geo(); droneGeo(g); this.drone = new Inst(parent, g.build({ ao: 0 }), solidMat(), { cap: 8 }); this.rotor = new Inst(parent, rotorGeo(), solidMat(), { cap: 32, cast: false }); this.can = new Inst(parent, sharedItemGeo('cold', 0), solidMat(), { cap: 16, cast: false });
    this.ring = new Inst(parent, new THREE.RingGeometry(0.97, 1, 56).rotateX(-Math.PI / 2), this.rm = new THREE.MeshBasicMaterial({ color: '#ff8a6a', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), { cap: 32, cast: false, recv: false });
  }
  sync(list) {
    const g = ++this.gen; each(list, (o) => { if (!o) return; let r = this.map.get(o.id); const y = num(o.y, 2.2); if (!r) { r = { id: o.id, born: this.t, x: o.x, y, z: o.z, fx: o.x, fy: y, fz: o.z, tx: o.x, ty: y, tz: o.z, at: this.t, dt: 0.1, yaw: 0, tilt: 0 }; this.map.set(o.id, r); }
      r.tool = o.tool; r.left = o.left; r.n = o.load ?? o.carry ?? o.tragend ?? o.n ?? 0; if (o.x !== r.tx || o.z !== r.tz || y !== r.ty) { const iv = this.t - r.at; if (iv > 0.02 && iv < 0.4) r.dt += (iv - r.dt) * 0.2; r.fx = r.x; r.fy = r.y; r.fz = r.z; r.tx = o.x; r.ty = y; r.tz = o.z; r.at = this.t; } r.gen = g; });
    for (const r of this.map.values()) if (r.gen !== g) this.map.delete(r.id);
  }
  update(dt, t) {
    this.t = t; let b = 0, d = 0, ro = 0, c = 0, rg = 0; const n = this.map.size; if (!n && !this.on) return; this.on = n; this.buoy.need(n); this.drone.need(n); this.rotor.need(n * 4); this.can.need(n * 3); this.ring.need(n * 3);
    for (const r of this.map.values()) {
      const k = Math.min(1.1, (t - r.at) / r.dt), ox = r.x, oz = r.z; r.x = r.fx + (r.tx - r.fx) * k; r.y = r.fy + (r.ty - r.fy) * k; r.z = r.fz + (r.tz - r.fz) * k; const a = t - r.born;
      if (r.tool === 'boje') { if (a < 0.55) continue; const gy = this.ground(r.x, r.z), s = Math.min(1, (a - 0.55) * 6); V.set(r.x, gy - (gy < -0.3 ? 0.12 : 0), r.z); E.set(Math.sin(t * 1.9) * 0.12, t * 0.7, Math.cos(t * 1.6) * 0.12); SC.setScalar(s); this.buoy.set(b++, M.compose(V, Q.setFromEuler(E), SC)); const act = r.left === undefined || r.left > 0; if (act) for (let i = 0; i < 3; i++) { const q = 1 - (t * 0.45 + i / 3) % 1, w = 0.5 + q * (this.radius - 0.5); V.set(r.x, gy + 0.09, r.z); SC.set(w, 1, w); this.ring.set(rg++, M.compose(V, Q.identity(), SC)); } }
      else { const vx = dt > 0 ? (r.x - ox) / dt : 0, vz = dt > 0 ? (r.z - oz) / dt : 0, sp = Math.hypot(vx, vz); if (sp > 0.3) r.yaw = lerpAngle(r.yaw, Math.atan2(vx, vz), Math.min(1, dt * 6)); r.tilt += (Math.min(0.4, sp * 0.06) - r.tilt) * Math.min(1, dt * 5); V.set(r.x, r.y + 0.05 * Math.sin(t * 3 + r.fx), r.z); E.set(r.tilt, r.yaw, 0.04 * Math.sin(t * 2.3), 'YXZ'); SC.setScalar(Math.min(1.25, 0.2 + a * 4)); B.compose(V, Q.setFromEuler(E), SC); E.order = 'XYZ'; this.drone.set(d++, B); for (let i = 0; i < 4; i++) { const p = DRONE_ROTORS[i]; L.makeRotationY((i % 2 ? 1 : -1) * t * 34).setPosition(p[0], p[1], p[2]); this.rotor.set(ro++, M.multiplyMatrices(B, L)); } const m = Math.min(3, r.n === true ? 1 : r.n | 0); for (let i = 0; i < m; i++) { V.set((i - (m - 1) / 2) * 0.17, -0.38, 0); Q.setFromAxisAngle(Y, i); SC.setScalar(0.72); L.compose(V, Q, SC); this.can.set(c++, M.multiplyMatrices(B, L)); } }
    }
    for (const [I, q] of [[this.buoy, b], [this.drone, d], [this.rotor, ro], [this.can, c], [this.ring, rg]]) { I.setCount(q); if (q) I.flush(); }
  }
  dispose() { for (const I of [this.buoy, this.drone, this.rotor, this.ring]) I.dispose(); this.parent.remove(this.can.mesh); this.can.mesh.dispose(); this.rm.dispose(); }
}
