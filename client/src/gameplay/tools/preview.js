// Zielhilfen im Raum: Ring (Kescher, Harpune, Boje, Drohne), Wurfbogen, Zielmarke der Zapfpistole.
import * as THREE from 'three';
const GOLD = new THREE.Color('#f5b700'), OFF = new THREE.Color('#d8d2c0'), GOOD = new THREE.Color('#fff6dc');
export function createPreview(scene, camera) {
  const mat = new THREE.MeshBasicMaterial({ color: '#f5b700', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), fill = mat.clone(), mark = mat.clone(); mark.depthTest = false;
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.0001, 64).rotateX(-Math.PI / 2), mat), disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), fill); g.add(ring, disc);
  const N = 20, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), mat, N); dots.frustumCulled = false;
  const tgt = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 32, 1, 0.3, Math.PI * 2 - 0.6), mark); tgt.renderOrder = 9;
  for (const o of [g, dots, tgt]) { o.visible = false; scene.add(o); } g.renderOrder = 3;
  const o = new THREE.Object3D(); let rad = 0, pop = 0;
  const setRad = (r) => { if (Math.abs(r - rad) < 0.01) return; rad = r; ring.geometry.dispose(); ring.geometry = new THREE.RingGeometry(Math.max(0.1, r - 0.05), r, 64).rotateX(-Math.PI / 2); disc.scale.set(r - 0.05, 1, r - 0.05); };
  return {
    pop() { pop = 1; },
    show(v, player, dt, t) {
      pop = Math.max(0, pop - dt * 6); const a = v?.ring; g.visible = !!a; dots.visible = !!(a && v.arc);
      if (a) {
        setRad(a.r); const wet = a.y < -0.3; g.position.set(a.x, a.y + (wet ? 0.3 : 0.07), a.z); mat.depthTest = fill.depthTest = !wet;      // Wellen sollen den Ring nicht zerschneiden const k = 1 - pop * 0.25; g.scale.set(k, 1, k);
        mat.color.copy(v.off ? OFF : v.soft ? GOOD : GOLD); fill.color.copy(mat.color); mat.opacity = v.soft ? 0.4 : 0.9; fill.opacity = v.soft ? 0.05 : 0.17 + pop * 0.3;
        if (v.arc) {
          const e = player.eye, dist = a.dist, h = 0.4 + dist * 0.09, near = Math.min(0.6, 1.8 / Math.max(0.1, dist)), rx = Math.cos(player.body.yaw) * 0.3, rz = -Math.sin(player.body.yaw) * 0.3;
          for (let i = 0; i < N; i++) { const q = near + (1 - near) * ((i + 0.5) / N), w = 1 - q; o.position.set(e[0] + (a.x - e[0]) * q + rx * w, e[1] - 0.35 + (a.y - e[1] + 0.35) * q + Math.sin(q * Math.PI) * h, e[2] + (a.z - e[2]) * q + rz * w); o.scale.setScalar(Math.min(1, 0.25 + dist * q * 0.07)); o.updateMatrix(); dots.setMatrixAt(i, o.matrix); }
          dots.instanceMatrix.needsUpdate = true;
        }
      }
      const m = v?.mark; tgt.visible = !!m;
      if (m) { tgt.position.set(m.x, m.y, m.z); tgt.quaternion.copy(camera.quaternion); tgt.rotateZ(t * 1.5); tgt.scale.setScalar((m.e === 'b' ? 2.2 : 1.15) * (1 + pop * 0.2)); }
    },
  };
}
