// Baumodus: Geist, Bandziehen (L-Weg), Drehen, Abriss mit Erstattung, Pipette.
import * as THREE from 'three';
import { BUILDINGS, DIRS, fmt } from '../../shared/defs.js';
import { lookDir, hitBuilding } from './gameplay/targeting.js';
import { validate, snap, beltPath, planPath, available, buildingAt, price, refund } from './gameplay/placement.js';

const MAX = 11;               // Bauweite in m
const money = (b, v) => (BUILDINGS[b].currency === 'pfand' ? fmt(v) + ' Pfand' : fmt(v) + ' Punkte');

export function createBuild({ store, send, player, scene, models, ui, audio, toast, setPrompt }) {
  let sel = null, last = null, rot = 0, drag = null, cell = null, aimed = null, delHold = 0, open = false, placedAt = 0, shown = false;
  const trail = arrowTrail(scene);
  const B = {
    get active() { return open; }, get selected() { return sel; }, get rot() { return rot; },
    toggle() { if (open) B.close(); else B.open(); },
    open(b) {
      const av = available(store);
      if (!av.length) { toast('Noch nichts zu bauen. Erst im Skilltree (Tab) freischalten.', 'info'); return false; }
      open = true; pick(b && av.includes(b) ? b : last && av.includes(last) ? last : av[0]); models.viewmodel.setTool('build'); return true;
    },
    close() { if (!open) return; open = false; sel = null; drag = null; cell = null; aimed = null; ui.buildBar(null); hideGhost(); trail.show([]); models.highlight(null); setPrompt(null); },
    select(b) { if (b === null) return B.close(); if (!available(store).includes(b)) return deny('Noch nicht freigeschaltet'); if (!open) B.open(b); else pick(b); },
    /** Baumodus-Tasten. true = verbraucht. */
    key(code) {
      if (!open) return false;
      const av = available(store), n = /^(Digit|Numpad)([1-9])$/.exec(code);
      if (n) { const b = av[n[2] - 1]; if (b) pick(b); return true; }
      if (code === 'KeyR') { rotate(); return true; }
      if (code === 'KeyX' || code === 'Delete') { demolish(); delHold = 0.35; return true; }
      return false;
    },
    wheel(dir) { if (!open) return false; const av = available(store), i = av.indexOf(sel); pick(av[(i + dir + av.length) % av.length]); return true; },
    mouse(button, isDown) {
      if (!open) return false;
      if (button === 0) {
        if (isDown) { if (sel && cell) { if (sel === 'belt') drag = { x: cell[0], z: cell[1], xFirst: null }; else place(); } } else if (drag) commit();
        return true;
      }
      if (button === 1 && isDown) { const b = aimedBuilding(); if (b && available(store).includes(b.b)) { pick(b.b); rot = b.r; audio.play('click', { vol: 0.6 }); } return true; }
      if (button === 2 && isDown) { if (drag) drag = null; else B.close(); return true; }
      return true;
    },
    update(dt) {
      if (!open) return;
      if (!player.active) { hideGhost(); trail.show([]); return; }
      const o = player.eye, d = lookDir(player.body.yaw, player.body.pitch);
      aimed = aimedBuilding();
      // Deckpunkt unterm Fadenkreuz; zu weit oder in den Himmel → am Rand der Reichweite.
      let hx, hz; const t = d[1] < -0.02 ? -o[1] / d[1] : Infinity, h = Math.hypot(d[0], d[2]) || 1e-6;
      const far = Math.min(MAX, t * h); hx = o[0] + (d[0] / h) * far; hz = o[2] + (d[2] / h) * far;
      cell = snap(sel, hx, hz);
      if (player.keys.has('KeyX')) { delHold -= dt; if (delHold <= 0) { delHold = 0.12; if (aimed && BUILDINGS[aimed.b].size === 1) demolish(); } }
      const cost = price(store, sel), base = `${BUILDINGS[sel].name} · ${money(sel, cost)}`;
      if (drag) {
        if (drag.xFirst === null && (cell[0] !== drag.x || cell[1] !== drag.z)) drag.xFirst = Math.abs(cell[0] - drag.x) >= Math.abs(cell[1] - drag.z);
        drag.path = beltPath(drag.x, drag.z, cell[0], cell[1], drag.xFirst ?? true, rot); drag.plan = planPath(store, drag.path);
        hideGhost(); trail.show(drag.plan.cells);
        const bad = drag.plan.cells.find((c) => !c.ok);
        return setPrompt(`${drag.plan.count}× Förderband · ${money('belt', drag.plan.cost)}${bad ? ' · ' + bad.reason : ''}`);
      }
      trail.show([]);
      const over = aimed && (aimed.b === sel || !fits(cell)) ? aimed : null, v = validate(store, sel, cell[0], cell[1]);
      models.ghost(sel, cell[0], cell[1], rot, v.ok); shown = true;
      models.highlight(over ? { type: 'building', id: over.id } : null);
      if (over) setPrompt(`${BUILDINGS[over.b].name}: [R] drehen · [X] abreißen (+${money(over.b, refund(store, over.b))}) · [MMB] kopieren`);
      else setPrompt(v.ok ? `[LMB] ${base} · [R] drehen` : `${v.reason} · ${base}`);
    },
  };
  function fits(c) { return validate(store, sel, c[0], c[1]).reason !== 'Da steht schon was'; }
  function hideGhost() { if (shown) { models.ghost(null); shown = false; } }
  function pick(b) { if (sel !== b) drag = null; sel = last = b; ui.buildBar(b); }
  function aimedBuilding() {
    const o = player.eye, d = lookDir(player.body.yaw, player.body.pitch), h = hitBuilding(store.buildings, o, d, MAX);
    if (h) return h.b; if (d[1] > -0.02) return null; const t = -o[1] / d[1]; return t * Math.hypot(d[0], d[2]) > MAX ? null : buildingAt(store, Math.floor(o[0] + d[0] * t), Math.floor(o[2] + d[2] * t));
  }
  function rotate() {
    if (aimed && !drag && !fits(cell)) { send({ t: 'rotate', x: aimed.x, z: aimed.z }); rot = (aimed.r + 1) % 4; } else rot = (rot + (player.down('ShiftLeft') ? 3 : 1)) % 4;
    audio.play('click', { vol: 0.5 });
  }
  function demolish() { const b = aimed || aimedBuilding(); if (!b) return; send({ t: 'remove', x: b.x, z: b.z }); }
  function deny(m) { toast(m, 'info'); audio.play('error', { vol: 0.5 }); }
  function place() {
    const now = performance.now(); if (now - placedAt < 90) return; placedAt = now;
    const v = validate(store, sel, cell[0], cell[1]); if (!v.ok) return deny(v.reason);
    send({ t: 'build', b: sel, x: cell[0], z: cell[1], r: rot }); audio.play('build', { vol: 0.7 });
  }
  function commit() {
    const d = drag; drag = null; trail.show([]);
    const plan = d.plan || planPath(store, beltPath(d.x, d.z, d.x, d.z, true, rot));
    let n = 0, bad = null;
    for (const c of plan.cells) {
      if (!c.ok) { bad = bad || c.reason; continue; }
      if (c.keep) continue;
      send({ t: 'build', b: 'belt', x: c.x, z: c.z, r: c.r });
      n++;
    }
    if (plan.cells.length > 1) rot = plan.cells.at(-1).r;
    if (n) audio.play('build', { vol: 0.7 }); else if (bad) deny(bad);
  }
  store.on('stats', () => { if (open && sel && !available(store).includes(sel)) B.close(); });
  return B;
}

function arrowTrail(scene) {
  const s = new THREE.Shape(); s.moveTo(-0.42, -0.42); s.lineTo(0.42, -0.42); s.lineTo(0.42, 0.1); s.lineTo(0, 0.46); s.lineTo(-0.42, 0.1); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);   // Spitze nach +z
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }), 128);
  mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; scene.add(mesh);
  const o = new THREE.Object3D(), good = new THREE.Color('#f5b700'), bad = new THREE.Color('#e4572e'), keep = new THREE.Color('#fff6dc');
  return {
    mesh,
    show(cells) {
      const n = Math.min(128, cells.length); mesh.visible = n > 0; mesh.count = n; if (!n) return;
      for (let i = 0; i < n; i++) { const c = cells[i]; o.position.set(c.x + 0.5, 0.42, c.z + 0.5); o.rotation.y = Math.atan2(DIRS[c.r][0], DIRS[c.r][1]); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, !c.ok ? bad : c.keep ? keep : good); }
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
