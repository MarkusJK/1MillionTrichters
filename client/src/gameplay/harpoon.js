// Harpunennetz: R halten = zielen (Ring auf Deck/Wasser), loslassen = werfen. Funktioniert vom Deck und vom Dach.
import * as THREE from 'three';
import { harpAim, lookDir } from './targeting.js';

export function createHarpoon({ store, send, player, scene, models, audio, interact, toast }) {
  let aiming = false, aim = null, ready = 0, shown = 0; const see = preview(scene);
  const range = () => store.stats.harpRange || 0, now = () => performance.now();
  const H = {
    get active() { return aiming; }, get aim() { return aim; }, left: () => Math.max(0, (ready - now()) / 1000),
    get inHand() { return aiming || now() < shown; },
    start() {
      if (!(range() > 0)) { toast('Harpunennetz fehlt noch. Gibt es im Skilltree.', 'info'); return; }
      if (player.seat || player.drinking) return; aiming = true; H.update();
    },
    stop() { if (!aiming) return; aiming = false; aim = null; see.hide(); interact.setPrompt(null); },
    fire() {
      if (!aiming) return false; H.update(); const a = aim; H.stop(); if (!a) return false;
      if (H.left() > 0) { audio.play('error', { vol: 0.4 }); return false; }
      if (!interact.free()) { toast('Hände voll. Erst trichtern.', 'info'); audio.play('error', { vol: 0.5 }); return false; }
      if (!send({ t: 'harpoon', x: a.x, z: a.z })) return false;
      ready = now() + store.stats.harpCd * 1000; store.harpReady = ready; shown = now() + 1500;
      const delay = 160 + a.dist * 18;                                     // so lange fliegt das Netz (models/fx.js)
      models.viewmodel.fire(store.stats.harpCd); audio.play('harpoon', { vol: 0.9 }); if (a.cans.length) setTimeout(() => audio.play('net', { vol: 0.7 }), delay);
      models.fx('harpoon', { pid: store.me, x: a.x, y: a.y, z: a.z, n: a.cans.length });
      interact.expect(a.cans, delay); return true;
    },
    update() {
      if (!aiming) return;
      if (!player.active || player.drinking || !player.keys.has('KeyR')) return H.stop();
      const S = store.stats; aim = harpAim(store.act, player.eye, lookDir(player.body.yaw, player.body.pitch), range());
      const r2 = S.harpRadius ** 2, all = store.pickups.filter((p) => !interact.pending.has(p.id)).map((p) => [(p.x - aim.x) ** 2 + (p.z - aim.z) ** 2, p]).filter((v) => v[0] <= r2).sort((a, b) => a[0] - b[0]);
      aim.seen = all.length; aim.cans = all.slice(0, interact.free()).map((v) => v[1]);
      const cd = H.left(), full = !interact.free(); see.show(player, aim, S.harpRadius, cd <= 0 && !full);
      interact.setPrompt(cd > 0 ? `Netz trocknet noch ${cd.toFixed(1).replace('.', ',')} s` : full ? 'Hände voll. [F] trichtern' : `Loslassen: Netz werfen · ${aim.cans.length ? aim.cans.length + (aim.cans.length > 1 ? ' Dosen' : ' Dose') + (aim.seen > aim.cans.length ? ` von ${aim.seen}` : '') : 'da ist nichts'}`);
    },
  };
  return H;
}
function preview(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: '#f5b700', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }), fill = mat.clone(); fill.opacity = 0.16;
  const g = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(0.955, 1, 56).rotateX(-Math.PI / 2), mat), disc = new THREE.Mesh(new THREE.CircleGeometry(0.955, 40).rotateX(-Math.PI / 2), fill);
  g.add(ring, disc); const N = 20, dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 4), mat, N); dots.frustumCulled = false; g.visible = dots.visible = false; g.renderOrder = 3; scene.add(g, dots);
  const o = new THREE.Object3D(), gold = new THREE.Color('#f5b700'), off = new THREE.Color('#d8d2c0');
  return {
    show(player, a, r, ready) {
      g.visible = dots.visible = true; g.position.set(a.x, a.y + 0.09, a.z); g.scale.set(r, 1, r); mat.color.copy(ready ? gold : off); fill.color.copy(mat.color);
      // Bogen startet rechts vorn an der Mündung, nicht im Gesicht
      const e = player.eye, h = 0.4 + a.dist * 0.09, near = Math.min(0.6, 1.8 / Math.max(0.1, a.dist)), rx = Math.cos(player.body.yaw) * 0.3, rz = -Math.sin(player.body.yaw) * 0.3;
      for (let i = 0; i < N; i++) { const k = near + (1 - near) * ((i + 0.5) / N), q = 1 - k; o.position.set(e[0] + (a.x - e[0]) * k + rx * q, e[1] - 0.35 + (a.y - e[1] + 0.35) * k + Math.sin(k * Math.PI) * h, e[2] + (a.z - e[2]) * k + rz * q); o.scale.setScalar(Math.min(1, 0.25 + a.dist * k * 0.07)); o.updateMatrix(); dots.setMatrixAt(i, o.matrix); }
      dots.instanceMatrix.needsUpdate = true;
    },
    hide() { g.visible = dots.visible = false; },
  };
}
