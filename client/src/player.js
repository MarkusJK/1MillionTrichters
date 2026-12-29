// Eingabe + First-Person-Kamera. Physik in gameplay/physics.js.
import { buildWorld, newBody, stepBody, findFree, climb, EYE } from './gameplay/physics.js';
import { BUFFS, TOOLS, WATER_Y } from '../../shared/defs.js';
const TOOL_IDS = TOOLS.map((t) => t.id);
const RUN_MAX = 9.5;   // m/s mit Anlauf
const FWD = ['KeyW', 'ArrowUp'], BACK = ['KeyS', 'ArrowDown'], LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];

export function createPlayer({ store, camera, dom, wave = () => WATER_Y, onSplash = () => {}, onStep = () => {}, onLand = () => {}, onBomb = () => {}, onStand = () => {} }) {
  camera.rotation.order = 'YXZ';
  const body = newBody(), keys = new Set(), mouse = { l: false, r: false, m: false };
  const p = {
    body, keys, mouse, active: false, drinking: false, sucking: false, forced: null, eye: [0, EYE, 1.5], kick: 0,
    punch(v) { jolt = Math.min(5, jolt + v); },
    down: (...c) => c.some((k) => keys.has(k)),
    clear() { keys.clear(); mouse.l = mouse.r = mouse.m = false; },
    rebuild() { if (growT <= 0) { physAct = store.act; physPont = store.pontons; } world = buildWorld(physAct, store.buildings, physPont); },
    seat: null, climb(up, heck) { p.stand(); climb(body, up, heck); },
    sit(f) { p.seat = f; Object.assign(body, { x: f.x, y: f.y, z: f.z, vx: 0, vy: 0, vz: 0, mantle: null, mode: 'walk', ground: true, yaw: Math.PI + f.yaw, pitch: 0.05 }); },
    stand() { if (!p.seat) return; const f = p.seat; p.seat = null; Object.assign(body, { x: f.x, y: f.y, z: f.z + 0.95 }); if (body.z > -0.2) body.z = -0.2; onStand(); },
    /** Aktwechsel: Boden wächst erst, wenn auch das sichtbare Deck gewachsen ist. */
    growDeck(sec) { growT = sec; p.rebuild(); },
    settle() { growT = 0; p.rebuild(); },
    spawn(i = 0) { p.teleport(-2.5 + (i % 6), 0, 1.6); body.yaw = Math.PI; body.pitch = -0.05; },
    teleport(x, y, z) { p.seat = null; Object.assign(body, { x, y, z, vx: 0, vy: 0, vz: 0, mantle: null, mode: y < -0.4 ? 'swim' : 'walk', ground: y >= -0.4 }); if (y >= -0.4 && y < 0.5) { const f = findFree(world, x, z); if (f && Math.hypot(f.x - x, f.z - z) < 3) Object.assign(body, f); } snapCam = true; },
    look(yaw, pitch = 0) { body.yaw = yaw; body.pitch = clampPitch(pitch); },
    turn(dx, dy) {
      const s = store.settings, k = 0.0022 * (s.sens ?? 1) * (camera.fov / 75);
      // Einzelne Ausreißer mancher Browser bei Pointer Lock abfangen.
      if (air) air.spin += Math.abs(dx) * k;
      dx = Math.max(-300, Math.min(300, dx)); dy = Math.max(-300, Math.min(300, dy));
      body.yaw = wrap(body.yaw - dx * k); body.pitch = clampPitch(body.pitch - dy * k * (s.invertY ? -1 : 1));
    },
    pose() {
      const moving = Math.hypot(body.vx, body.vz) > 0.6, r = (v) => Math.round(v * 100) / 100;
      const a = p.drinking ? 'drink' : body.mode === 'swim' ? 'swim' : moving ? 'walk' : store.carried() ? 'carry' : 'idle';
      return { t: 'pos', p: [r(body.x), r(body.y), r(body.z)], yaw: r(body.yaw), pitch: r(body.pitch), a, tool: TOOL_IDS.indexOf(store.tool) };
    },
    update(dt) {
      if (growT > 0 && (growT -= dt) <= 0) p.settle();
      const on = p.active, inp = p.forced || {
        f: on ? p.down(...FWD) - p.down(...BACK) : 0, s: on ? p.down(...RIGHT) - p.down(...LEFT) : 0,
        jump: on && !p.drinking && keys.has('Space'), sprint: on && !p.drinking && p.down('ShiftLeft', 'ShiftRight'), dive: on && keys.has('KeyC'),
      };
      const before = body.stride, wasSwim = body.mode === 'swim';
      if (p.seat) { if (inp.f || inp.s || inp.jump) p.stand(); else { placeCamera(dt, inp); return; } }
      // Lange Decks: wer geradeaus durchrennt, wird ab Akt 2 nach und nach schneller.
      const free = store.act >= 2 && inp.sprint && inp.f > 0 && !inp.s && body.ground && body.mode === 'walk' && Math.hypot(body.vx, body.vz) > store.stats.moveSpeed;
      run = free ? Math.min(1, run + dt / 1.6) : body.ground || body.mode === 'swim' ? Math.max(0, run - dt * 3) : run;
      const boost = Math.max(0, Math.min(0.45, RUN_MAX / (store.stats.moveSpeed * 1.45) - 1));   // wer durch Upgrades schon schnell ist, braucht keinen Anlauf
      const fast = store.buffLeft?.('ruhe') > 0 ? { ...store.stats, moveSpeed: store.stats.moveSpeed * BUFFS.ruhe.value } : store.stats;
      // Arschbombe: vom Dach in den See. Drehung und C (Anhocken) geben Haltungsnoten.
      if (body.ground || body.mantle) air = body.y > 2 && !body.mantle ? { spin: 0, tuck: 0, t: 0 } : null; else if (air) { air.t += dt; if (inp.dive) air.tuck += dt; }
      stepBody(body, inp, dt, { world, stats: fast, wave, slow: p.drinking ? store.stats.drinkWalk : p.sucking ? 0.8 : 1 + run * boost, gravity: world.act >= 5 ? 7 : 15 });
      if (body.splash && air) { onBomb(Math.max(1, Math.min(10, 3 + air.spin / (Math.PI * 2) * 2.5 + Math.min(2, air.tuck * 4) + Math.random() * 1.5))); air = null; }
      if (body.splash) onSplash(body.splash); else if (wasSwim && body.mode !== 'swim') onSplash(0.4);
      if (body.landed > 2) { dip = Math.min(0.16, body.landed * 0.022); onLand(body.landed); }
      if (body.ground && Math.floor(before / 2.1) !== Math.floor(body.stride / 2.1)) onStep(body.wet > 0.3);
      placeCamera(dt, inp);
    },
  };
  let world = buildWorld(1, []), physAct = 1, physPont = [], growT = 0, dip = 0, bob = 0, roll = 0, eyeY = EYE, snapCam = true, air = null, run = 0, jolt = 0;
  function placeCamera(dt, inp) {
    const sp = Math.hypot(body.vx, body.vz), walk = body.ground && body.mode === 'walk', k = 1 - Math.exp(-dt * 10);
    bob += ((walk ? Math.min(1, sp / 6) : 0) - bob) * k; dip *= Math.exp(-dt * 9);
    const amt = bob * (store.settings.bob ?? 1), ph = (body.stride / 2.1) * Math.PI * 2;
    const y = body.y + (p.seat ? 0.95 : EYE) - dip; eyeY = snapCam || Math.abs(y - eyeY) > 1.5 ? y : eyeY + (y - eyeY) * (1 - Math.exp(-dt * 28)); snapCam = false;
    const side = Math.sin(ph / 2) * 0.035 * amt, up = Math.abs(Math.sin(ph / 2)) * 0.055 * amt;
    roll += ((-inp.s * 0.008 * amt) - roll) * k;
    p.eye[0] = body.x; p.eye[1] = eyeY; p.eye[2] = body.z;
    camera.position.set(body.x + Math.cos(body.yaw) * side, eyeY + up, body.z - Math.sin(body.yaw) * side);
    camera.rotation.set(body.pitch, body.yaw, roll);
    p.kick += (((inp.sprint && inp.f > 0 && sp > store.stats.moveSpeed * 1.1 ? 5 + run * 5 : 0) - (p.drinking ? 4 : 0)) - p.kick) * k;
    jolt *= Math.exp(-dt * 13); const fov = (store.settings.fov ?? 75) + (p.kick - jolt) * (store.settings.bob ?? 1);
    if (Math.abs(fov - camera.fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  return p;
}
const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a);
const clampPitch = (v) => Math.max(-1.54, Math.min(1.54, v));
