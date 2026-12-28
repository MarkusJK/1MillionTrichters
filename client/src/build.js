// Baumodus: Geist, Bandziehen (L-Weg), Drehen, Ausbau, Abriss mit Erstattung, Pipette, Bauplan (C kopieren, V einfügen).
import * as THREE from 'three';
import { BUILDINGS, DIRS, PONTON, tierName } from '../../shared/defs.js';
import { lookDir, hitBuilding } from './gameplay/targeting.js';
import { validate, snap, beltPath, planPath, available, buildingAt, price, euro, swapAt, pontonAt } from './gameplay/placement.js';
import { capture, turn, planBlueprint, createOutbox, lvOf } from './gameplay/blueprint.js';
import { PONTON_ID, buildAt, buildOrder, cycleTier, defaultTier, nextPage, openTier, pageOf, tierPrice, upgradePrompt } from './ui/buildpages.js';

const NEAR = 16, ROOF_RANGE = 40, DRAG_RANGE = 46;      // Bauweite in m: Boden, vom Dach, beim Ziehen
const both = (c) => (c.pfand ? euro(c.pfand) : 'gratis');

export function createBuild({ store, send, player, scene, models, ui, audio, toast, setPrompt, upgrade = () => false, env = null }) {
  let sel = null, last = null, rot = 0, drag = null, cell = null, aimed = null, delHold = 0, open = false, placedAt = 0, shown = false;
  let pickBox = null, bp = null, paste = null, view = store, planKey = '', planAt = 0, copyK, lv = 1, pont = null, ghosted = false; const lastByPage = {};
  const trail = arrowTrail(scene), boxes = boxTrail(scene), out = createOutbox(send);
  const B = {
    get active() { return open; }, get selected() { return sel; }, get rot() { return rot; }, get tier() { return lv; }, get ponton() { return pont; }, get blueprint() { return bp; }, get pasting() { return paste; }, outbox: out,
    toggle() { if (open) B.close(); else B.open(); },
    open(b) {
      const av = available(store);
      if (!av.length) { toast('Noch nichts zu bauen. Baupläne gibt es im Kiosk (K).', 'info'); return false; }
      open = true; pick(b && may(b) ? b : last && may(last) ? last : av[0]); models.viewmodel.setTool('build'); return true;
    },
    close() { if (!open) return; open = false; sel = drag = cell = aimed = pickBox = paste = pont = null; ui.buildBar(null); hideAll(); models.highlight(null); setPrompt(null); },
    select(b) { if (b === null) return B.close(); if (!may(b)) return deny('Noch nicht freigeschaltet'); if (!open) B.open(b); else pick(b); },
    /** Esc: erst den laufenden Vorgang abbrechen, dann den Modus. */
    escape() { if (!open) return false; if (drag || pickBox || paste) { drag = pickBox = paste = null; hideAll(); } else B.close(); return true; },
    /** Baumodus-Tasten. true = verbraucht. */
    key(code) {
      if (!open) return false;
      const n = /^(?:Digit|Numpad)([0-9])$/.exec(code);
      if (n) { const b = n[1] === '0' ? nextPage(store, sel, 1, lastByPage) : buildAt(store, sel, +n[1]); if (b && may(b)) pick(b); return true; }
      switch (code) {
        case 'KeyR': rotate(); return true;
        case 'KeyX': case 'Delete': demolish(); delHold = 0.35; return true;
        case 'KeyU': upgrade(aimed || aimedBuilding()); return true;
        case 'KeyT': tier(player.down('ShiftLeft', 'ShiftRight') ? -1 : 1); return true;
        case 'KeyC': if (cell) { const c = ground(); drag = paste = null; if (c) pickBox = { x: c[0], z: c[1], x1: c[0], z1: c[1] }; } return true;
        case 'KeyV':
          if (paste) { paste = null; hideAll(); return true; }
          if (!bp) { deny('Nichts kopiert. C halten und Rechteck aufziehen.'); return true; }
          drag = null; paste = { x: 0, z: 0, plan: null }; planKey = ''; return true;
      }
      return false;
    },
    keyup(code) { if (open && code === 'KeyC' && pickBox) copy(); },
    wheel(dir, shift) { if (!open) return false; if (paste) { rotate(); return true; } if (shift) { tier(dir); return true; } const av = buildOrder(store), i = av.indexOf(sel); if (av.length) pick(av[(i + dir + av.length) % av.length]); return true; },
    mouse(button, isDown) {
      if (!open) return false;
      if (button === 0) {
        if (!isDown) { if (drag) commit(); return true; }
        if (paste) placePlan(); else if (sel === PONTON_ID) placePonton(); else if (!pickBox && sel && cell) { if (sel === 'belt') drag = { x: cell[0], z: cell[1], xFirst: null }; else place(); }
        return true;
      }
      if (button === 1 && isDown) { const b = aimedBuilding(); if (b && may(b.b)) { pick(b.b); rot = b.r; copyK = b.k; lv = Math.min(lvOf(b), openTier(store, b.b)); ui.buildBar(sel, lv); audio.play('click', { vol: 0.6 }); } return true; }
      if (button === 2 && isDown) { B.escape(); return true; }
      return true;
    },
    update(dt) {
      out.update(dt, store, performance.now()); view = out.view(store);
      if (!open) return;
      if (!player.active) { hideAll(); if (pickBox && !player.keys.has('KeyC')) pickBox = null; return; }
      const [hx, hz] = aimPoint();
      aimed = aimedBuilding();
      if (sel === PONTON_ID && !pickBox && !paste) { cell = null; return showPonton(hx, hz); }
      hidePonton(); cell = sel === PONTON_ID ? [Math.floor(hx), Math.floor(hz)] : snap(sel, hx, hz);
      if (player.keys.has('KeyX')) { delHold -= dt; if (delHold <= 0) { delHold = 0.12; if (aimed && BUILDINGS[aimed.b].size === 1) demolish(); } }
      if (pickBox) return showPick(hx, hz);
      if (paste) return showPaste(hx, hz);
      boxes.show([]);
      const cost = tierPrice(view, sel, lv), tiers = openTier(store, sel) > 1, base = `${tierName(sel, lv)} · ${euro(cost)}${tiers ? ' · [T] Stufe' : ''}`;
      if (drag) return showDrag(cost);
      trail.show([]);
      const over = aimed && (aimed.b === sel || !fits(cell)) ? aimed : null, swap = aimed && aimed.b === sel ? swapAt(store, sel, aimed.x, aimed.z, lv) : null, v = validate(view, sel, cell[0], cell[1], undefined, 0, 0, lv);
      if (swap) { models.ghost(sel, aimed.x, aimed.z, aimed.r, store.pfand >= swap.cost, lv); shown = true; models.highlight({ type: 'building', id: aimed.id }); return setPrompt(`[LMB] ${tierName(sel, lvOf(aimed))} gegen ${tierName(sel, lv)} tauschen · ${euro(swap.cost)}`); }
      if (over) hideGhost(); else { models.ghost(sel, cell[0], cell[1], rot, v.ok, lv); shown = true; }        // Geist nie über das Gebaute legen
      models.highlight(over ? { type: 'building', id: over.id } : null);
      if (over) {
        const u = upgradePrompt(store, over); setPrompt(`${tierName(over.b, lvOf(over))}: ${u.text ? u.text + ' · ' : ''}[R] drehen · [X] abreißen, Geld zurück · [C] Bauplan`);
      } else setPrompt(v.ok ? `[LMB] ${base} · [R] drehen` : `${v.reason} · ${base}`);
    },
  };
  const max = () => (drag || pickBox || paste || sel === PONTON_ID ? DRAG_RANGE : player.eye[1] > 3.2 ? ROOF_RANGE : NEAR);
  // Deckpunkt unterm Fadenkreuz; zu weit oder in den Himmel → am Rand der Reichweite.
  function aimPoint() {
    const o = player.eye, d = lookDir(player.body.yaw, player.body.pitch), t = d[1] < -0.01 ? -o[1] / d[1] : Infinity, h = Math.hypot(d[0], d[2]) || 1e-6, far = Math.min(max(), t * h);
    return [o[0] + (d[0] / h) * far, o[2] + (d[2] / h) * far];
  }
  const ground = () => aimPoint().map(Math.floor);
  function fits(c) { return validate(store, sel, c[0], c[1]).reason !== 'Da steht schon was'; }
  function hideGhost() { if (shown) { models.ghost(null); shown = false; } }
  function hidePonton() { if (ghosted) { env?.pontonGhost(null); ghosted = false; } }
  function hideAll() { hidePonton(); hideGhost(); trail.show([]); boxes.show([]); }
  const may = (b) => b === PONTON_ID || available(store).includes(b);
  function tier(dir) { if (sel === PONTON_ID || openTier(store, sel) < 2) return deny('Bessere Stufen gibt es am Kiosk (K).'); lv = cycleTier(store, sel, lv, dir); audio.play('tier', { vol: 0.5 }); ui.buildBar(sel, lv); if (drag) drag.key = ''; }
  function pick(b) { if (sel !== b) drag = null; if (paste || pickBox) { paste = pickBox = null; hideAll(); } sel = last = b; lastByPage[pageOf(b).id] = b; lv = b === PONTON_ID ? 1 : defaultTier(store, b); ui.buildBar(b, lv); }
  function aimedBuilding() {
    const o = player.eye, d = lookDir(player.body.yaw, player.body.pitch), m = max(), h = hitBuilding(store.buildings, o, d, m);
    if (h) return h.b; if (d[1] > -0.02) return null; const t = -o[1] / d[1]; return t * Math.hypot(d[0], d[2]) > m ? null : buildingAt(store, Math.floor(o[0] + d[0] * t), Math.floor(o[2] + d[2] * t));
  }
  function rotate() {
    audio.play('click', { vol: 0.5 });
    if (paste) { bp = turn(bp); planKey = ''; return; }
    if (aimed && !drag && !fits(cell)) { send({ t: 'rotate', x: aimed.x, z: aimed.z }); rot = (aimed.r + 1) % 4; } else rot = (rot + (player.down('ShiftLeft') ? 3 : 1)) % 4;
  }
  // ---- Pontons
  const pontonOn = (hx, hz) => store.pontons.find(([x, z]) => hx >= x && hx < x + PONTON.size && hz >= z && hz < z + PONTON.size) || null;
  function showPonton(hx, hz) {
    hideGhost(); trail.show([]); boxes.show([]); models.highlight(null);
    const on = pontonOn(hx, hz); pont = pontonAt(store, hx, hz); pont.on = on; ghosted = true;
    const left = PONTON.max[store.act - 1] - store.pontons.length, price = pont.cost ? euro(pont.cost) : 'gratis aus der Gutschrift';
    env?.pontonGhost(pont.x, pont.z, !pont.reason);
    setPrompt(`${pont.reason || `[LMB] Ponton andocken · ${price}`}${pont.reason === 'Zu wenig Pfand' ? ` · ${price}` : ''} · noch ${left} erlaubt${on ? ' · [X] diesen abbauen' : ''}`);
  }
  function placePonton() { if (!pont) return; if (pont.reason) return deny(pont.reason); const now = performance.now(); if (now - placedAt < 300) return; placedAt = now; send({ t: 'ponton', x: pont.x, z: pont.z }); audio.play('ponton', { vol: 0.9 }); }
  function demolish() {
    if (sel === PONTON_ID && !paste && !pickBox) { const [hx, hz] = aimPoint(), on = pontonOn(hx, hz); if (!on) return deny('Hier liegt kein Ponton.'); send({ t: 'ponton', x: on[0], z: on[1], remove: true }); audio.play('remove', { vol: 0.7 }); return; }
    const b = aimed || aimedBuilding(); if (!b) return; send({ t: 'remove', x: b.x, z: b.z }); }
  function deny(m) { toast(m, 'info'); audio.play('error', { vol: 0.5 }); }
  function place() {
    const now = performance.now(); if (now - placedAt < 90) return; placedAt = now;
    const swap = aimed && aimed.b === sel ? swapAt(view, sel, aimed.x, aimed.z, lv) : null;
    if (swap) { if (store.pfand < swap.cost) return deny('Zu wenig Pfand'); out.add({ b: sel, x: aimed.x, z: aimed.z, r: aimed.r, lv, swap: true }, swap.cost); audio.play('build', { vol: 0.7 }); return; }
    const v = validate(view, sel, cell[0], cell[1], undefined, 0, 0, lv); if (!v.ok) return deny(v.reason);
    out.add({ b: sel, x: cell[0], z: cell[1], r: rot, lv, k: BUILDINGS[sel].filter ? copyK : undefined }, tierPrice(view, sel, lv)); audio.play('build', { vol: 0.7 });
  }

  // ---- Bänder ziehen
  function showDrag(cost) {
    if (drag.xFirst === null && (cell[0] !== drag.x || cell[1] !== drag.z)) drag.xFirst = Math.abs(cell[0] - drag.x) >= Math.abs(cell[1] - drag.z);
    if (cell[0] === drag.x && cell[1] === drag.z) drag.xFirst = null;        // zurück am Start: Ecke neu wählen
    const key = [cell, drag.xFirst, rot, store.buildings.length, Math.floor(store.pfand / cost), out.size].join();
    if (key !== drag.key) { drag.key = key; drag.path = beltPath(drag.x, drag.z, cell[0], cell[1], drag.xFirst ?? true, rot); drag.plan = planPath(view, drag.path, 'belt', lv); }
    const P = drag.plan, bad = P.cells.filter((c) => !c.ok), flip = P.cells.filter((c) => c.turn).length;
    hideGhost(); trail.show(P.cells); models.highlight(null);
    setPrompt([P.count || !P.ups ? `${P.count}× ${tierName('belt', lv)}` : `${P.ups}× ${tierName('belt', lv)} statt ${tierName('belt', 1)}`, `${euro(P.cost)} von ${euro(store.pfand)}`, P.count && P.ups && `rüstet ${P.ups} auf`, flip && `dreht ${flip} vorhandene`, bad.length && `${bad.length}× ${bad[0].reason}`].filter(Boolean).join(' · '));
  }
  function commit() {
    const d = drag; drag = null; trail.show([]);
    const plan = planPath(view, d.path || beltPath(d.x, d.z, d.x, d.z, true, rot), 'belt', lv);
    let n = 0, bad = null;
    for (const c of plan.cells) {
      if (!c.ok) { bad = bad || c.reason; continue; }
      if (c.keep) continue;
      out.add({ b: 'belt', x: c.x, z: c.z, r: c.r, lv: c.lv }, c.cost); n++;
    }
    if (plan.cells.length > 1) rot = plan.cells.at(-1).r;
    if (n) audio.play('build', { vol: 0.7 }); else if (bad) deny(bad);
  }

  // ---- Bauplan
  function showPick(hx, hz) {
    const D = store.deck.bounds; hideGhost(); trail.show([]);
    pickBox.x1 = Math.min(D.x1 - 1, Math.max(D.x0, Math.floor(hx))); pickBox.z1 = Math.min(D.z1 - 1, Math.max(D.z0, Math.floor(hz)));
    const x = Math.min(pickBox.x, pickBox.x1), z = Math.min(pickBox.z, pickBox.z1), w = Math.abs(pickBox.x - pickBox.x1) + 1, h = Math.abs(pickBox.z - pickBox.z1) + 1, c = capture(store.buildings, pickBox.x, pickBox.z, pickBox.x1, pickBox.z1);
    boxes.show([{ x, z, w, h, y: 0.05, c: 0 }, ...(c ? store.buildings.filter((o) => { const s = BUILDINGS[o.b].size; return o.x < x + w && o.x + s > x && o.z < z + h && o.z + s > z; }).map((o) => ({ x: o.x, z: o.z, w: BUILDINGS[o.b].size, h: BUILDINGS[o.b].size, y: BUILDINGS[o.b].size > 1 ? 1.9 : 0.4, c: 1 })) : [])]);
    models.highlight(null); setPrompt(`Bauplan ${w}×${h} · ${c ? c.items.length : 0} Teile · [C] loslassen zum Kopieren`);
  }
  function copy() {
    const q = pickBox; pickBox = null; boxes.show([]); const c = capture(store.buildings, q.x, q.z, q.x1, q.z1);
    if (!c) return deny('Da steht nichts zum Kopieren'); bp = c; audio.play('click', { vol: 0.8 }); toast(`${c.items.length} Teile im Bauplan. V zum Einfügen.`, 'success');
  }
  function showPaste(hx, hz) {
    paste.x = Math.round(hx - bp.w / 2); paste.z = Math.round(hz - bp.h / 2); const now = performance.now(), key = [paste.x, paste.z, bp.w].join();
    if (key !== planKey || now - planAt > 200) { planKey = key; planAt = now; paste.plan = planBlueprint(view, bp, paste.x, paste.z); }
    const P = paste.plan, tint = (o) => (!o.ok ? 2 : o.keep ? 0 : P.poor ? 3 : 1);
    hideGhost(); models.highlight(null); boxes.show(P.items.map((o) => { const s = BUILDINGS[o.b].size; return { x: o.x, z: o.z, w: s, h: s, y: s > 1 ? 1.5 : 0.3, c: tint(o) }; }));
    trail.show(P.items.map((o) => { const s = BUILDINGS[o.b].size; return { x: o.x, z: o.z, r: o.r, s, y: s > 1 ? 1.55 : 0.36, ok: o.ok && !P.poor, keep: o.keep }; }));
    const tail = P.noUps ? ' · nur Grundstufe, für mehr reicht es nicht' : P.low ? ` · ${P.low}× in kleinerer Stufe, Rest am Kiosk` : P.ups ? ` · inkl. ${P.ups}× bessere Stufe` : '';
    setPrompt(P.reason ? `${P.reason} · ${P.count} Teile · [R] drehen · [V] Schluss` : P.poor ? `${P.count} Teile · ${both(P.cost)} · es fehlen ${both(P.lack)}` : `[LMB] ${P.count} Teile · ${both(P.cost)}${tail} · [R] drehen`);
  }
  function placePlan() {
    const P = planBlueprint(view, bp, paste.x, paste.z); if (P.reason) return deny(P.reason); if (P.poor) return deny('Es fehlen ' + both(P.lack));
    let extra = {}; for (const o of P.items) { if (o.keep) continue; const n = extra[o.b] || 0; if (!o.swap) extra[o.b] = n + 1; out.add({ b: o.b, x: o.x, z: o.z, r: o.r, lv: o.lv, k: o.k }, o.swap ? 0 : price(view, o.b, n)); }
    planKey = ''; view = out.view(store); audio.play('build', { vol: 0.9 });
  }
  store.on('fx', (m) => { if (m.k === 'error' && out.waiting) { const n = out.clear(); if (n) toast(`Bau abgebrochen, ${n} Aufträge verworfen.`, 'info'); } });
  store.on('welcome', () => out.clear());
  store.on('stats', () => { if (!open || !sel) return; if (!may(sel)) return B.close(); if (sel !== PONTON_ID && defaultTier(store, sel) > lv) { lv = defaultTier(store, sel); ui.buildBar(sel, lv); } });
  return B;
}

// Richtungspfeile: y und Größe je Zelle optional.
function arrowTrail(scene, MAX = 512) {
  const s = new THREE.Shape(); s.moveTo(-0.42, -0.42); s.lineTo(0.42, -0.42); s.lineTo(0.42, 0.1); s.lineTo(0, 0.46); s.lineTo(-0.42, 0.1); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI);   // Spitze nach +z
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }), MAX);
  mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.renderOrder = 4; scene.add(mesh);
  const o = new THREE.Object3D(), good = new THREE.Color('#f5b700'), bad = new THREE.Color('#e4572e'), keep = new THREE.Color('#fff6dc'), flip = new THREE.Color('#3fb6ff');
  return {
    mesh,
    show(cells) {
      const n = Math.min(MAX, cells.length); mesh.visible = n > 0; mesh.count = n; if (!n) return;
      for (let i = 0; i < n; i++) { const c = cells[i], z = c.s || 1; o.position.set(c.x + z / 2, c.y || 0.42, c.z + z / 2); o.scale.setScalar(z > 1 ? z * 0.6 : 1); o.rotation.y = Math.atan2(DIRS[c.r][0], DIRS[c.r][1]); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, !c.ok ? bad : c.keep ? keep : c.turn ? flip : good); }
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
// Durchscheinende Kisten für Rechteckauswahl und Bauplan. c: 0 hell, 1 gelb, 2 rot, 3 grau
function boxTrail(scene, MAX = 512) {
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0.5, 0.5, 0.5);
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false }), MAX); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.renderOrder = 3; scene.add(mesh);
  const m = new THREE.Matrix4(), C = ['#fff6dc', '#f5b700', '#e4572e', '#8d99ae'].map((c) => new THREE.Color(c));
  return {
    mesh,
    show(list) {
      const n = Math.min(MAX, list.length); mesh.visible = n > 0; mesh.count = n; if (!n) return;
      for (let i = 0; i < n; i++) { const b = list[i]; m.makeScale(b.w - 0.06, b.y, b.h - 0.06); m.setPosition(b.x + 0.03, 0.03, b.z + 0.03); mesh.setMatrixAt(i, m); mesh.setColorAt(i, C[b.c]); }
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
