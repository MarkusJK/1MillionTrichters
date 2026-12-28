// Umgebung: Himmel, Licht, See, Ufer, Hausboot, Reise zwischen den Akten, Effekte.
import * as THREE from 'three';
import { WATER_Y, ACTS } from '../../../shared/defs.js';
import { makeUniforms, matte, SignAtlas, waveAt, onReflect, clamp, smooth, lerp, C, LAYER_REFLECT } from './common.js';
import { DISC } from '../gameplay/physics.js';
import { createSky } from './sky.js';
import { createWater, createReflection } from './water.js';
import { createBoat } from './boat.js';
import { createMaterials, buildScene } from './scenery.js';
import { createUnderwater } from './underwater.js';
import { createLife } from './life.js';
import { createEvents } from './events.js';
import { createPost } from './post.js';
export { BOARD } from './boat.js';

const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
const X = (h, k = 1) => C(h).multiplyScalar(k);
// Azimut 0 = +z (Blick vom Deck nach vorn), positiv = +x
const PAL = [
  { sun: dir(38, 27), zenith: X('#2f7fc4', 0.95), mid: X('#8fcdf0', 0.95), horizon: X('#ffe0ae', 0.95), glowc: X('#ffb45e'), sunc: X('#ffd9a0'), li: 4.2, sky: X('#a9d0ee'), gnd: X('#8a7a4e'), hi: 0.72, env: 0.36, cloud: 0.5, cc: X('#fff3df', 1.0), cs: X('#c3a9ad', 0.8), deep: X('#14607a', 0.95), shal: X('#6bb59c', 0.9), mist: X('#ffeccc', 0.95), fog: 0.0012, fall: 3.0, amp: 0.55, glow: 0.55, space: 0, disc: 1e5, exp: 0.98 },
  { sun: dir(-42, 32), zenith: X('#2a78c8', 0.95), mid: X('#93cff2', 0.95), horizon: X('#fbe6c4', 0.95), glowc: X('#ffc27a', 0.9), sunc: X('#ffe0b0'), li: 4.4, sky: X('#a9d4f4'), gnd: X('#8c8358'), hi: 0.72, env: 0.38, cloud: 0.68, cc: X('#fffaf0', 1.05), cs: X('#a9b3c8', 0.85), deep: X('#156f8e', 0.95), shal: X('#6cc4b0', 0.9), mist: X('#f4efe0', 0.95), fog: 0.0011, fall: 2.9, amp: 0.8, glow: 0.8, space: 0, disc: 1e5, exp: 0.96 },
  { sun: dir(52, 19), zenith: X('#3f7db4', 0.9), mid: X('#a9cbe2', 0.95), horizon: X('#ffcf8e', 0.98), glowc: X('#ff9f4d', 0.75), sunc: X('#ffc47e'), li: 3.7, sky: X('#b4c6dc'), gnd: X('#94744c'), hi: 0.72, env: 0.4, cloud: 0.6, cc: X('#ffe9cc', 1.05), cs: X('#a98a94', 0.8), deep: X('#1f6478', 0.95), shal: X('#7a9c7c', 0.8), mist: X('#ffe0b0', 0.95), fog: 0.0012, fall: 2.7, amp: 0.85, glow: 0.8, space: 0, disc: 1e5, exp: 0.98 },
  { sun: dir(-24, 7.5), zenith: X('#38508f', 0.75), mid: X('#c98fae', 0.95), horizon: X('#ff9f62', 0.95), glowc: X('#ff6f3c', 1.35), sunc: X('#ff9f5c'), li: 3.3, sky: X('#9a94c8'), gnd: X('#a0604a'), hi: 1.05, env: 0.55, cloud: 0.62, cc: X('#ffb184', 1.0), cs: X('#765a86', 0.7), deep: X('#1c3f63', 0.7), shal: X('#8a6f86', 0.7), mist: X('#ffbe90', 0.85), fog: 0.0015, fall: 3.3, amp: 1.25, glow: 1.5, space: 0, disc: 1e5, exp: 0.92 },
  { sun: dir(62, 33), zenith: X('#0b1030', 0.55), mid: X('#101c4a', 0.6), horizon: X('#1d3a66', 0.55), glowc: X('#ffb060', 0.35), sunc: X('#ffe6c0'), li: 3.0, sky: X('#7d93e0'), gnd: X('#2f8f9c'), hi: 1.15, env: 0.9, cloud: 0, cc: X('#ffffff'), cs: X('#8888aa'), deep: X('#0a4a70', 0.75), shal: X('#2fb3b3', 0.8), mist: X('#b8c8f0', 0.6), fog: 0.0008, fall: 2.2, amp: 0.7, glow: 1.6, space: 1, disc: DISC.r, exp: 1.0 },
];
const Q = {
  low: { pr: 0.75, shadow: 1024, half: 22, every: 2, refl: 0, veg: 0.45, post: false },
  mid: { pr: 1, shadow: 1536, half: 27, every: 1, refl: 0.35, veg: 0.75, post: false },
  high: { pr: 1.5, shadow: 2048, half: 31, every: 1, refl: 0.5, veg: 1, post: true },
};
const TRAVEL = 8, SLIDE = 42, SLIDE_OUT = [42, 42, 14, 0, 0]; // Rechlin: Bojen und Kai dürfen nicht durchs Deck ziehen
const SHADOW = [1, 1.05, 1.2, 1.4, 1.5]; // Schattenbereich wächst mit dem Deck

export function createEnvironment({ scene, renderer, camera }) {
  const U = makeUniforms(), atlas = new SignAtlas(), mats = createMaterials(U), signMat = matte(U, { map: atlas.tex, rough: 0.75 }); signMat.side = THREE.DoubleSide;
  const root = new THREE.Group(); root.name = 'world'; scene.add(root);
  let pontons = [], time = 0, frame = 0, q = Q.high, W = 1280, H = 720, act = 0, cur = null, next = null, trip = null, kater = 0, katerT = 0, post = null, camUnder = 0;
  const waveHeight = (x, z, t = time) => waveAt(x, z, t, U.uAmp.value, U.uTravel.value);
  const lakeWave = (x, z, t) => waveAt(x, z, t, U.uAmp.value, U.uTravel.value);

  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  camera.far = Math.max(camera.far, 1700); camera.updateProjectionMatrix();
  scene.fog = new THREE.Fog('#ffe2b0', 60, 1200);

  const sky = createSky(U); root.add(sky);
  const water = createWater(U); root.add(water);
  const lake = createWater({ ...U, uDisc: { value: 1e5 } }); lake.visible = false; root.add(lake);
  const boat = createBoat(U, atlas); root.add(boat.boatGroup);
  const signs = new THREE.Mesh(new THREE.BufferGeometry(), signMat); // Bootsschilder zusammengefasst
  signs.geometry = mergeQuads(boat.signs); signs.receiveShadow = true; boat.boatGroup.add(signs);

  const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 2.6; sun.shadow.camera.near = 1; sun.shadow.camera.far = 190; root.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#fff', '#888', 1); root.add(hemi);
  const events = createEvents(U, mats, atlas, signMat, lakeWave); root.add(events.grp);
  for (const l of [sun, hemi]) l.layers.enable(LAYER_REFLECT); events.grp.traverse((o) => o.layers.enable(LAYER_REFLECT));
  const refl = createReflection(U, LAYER_REFLECT);
  const under = createUnderwater(U, mats, lakeWave), life = createLife(U, mats, lakeWave); root.add(under.grp, life.grp);
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envSky = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), sky.material); envSky.frustumCulled = false; envScene.add(envSky); let envRT = null;

  // Palette: cur-Werte liegen in P, Ziel wird eingemischt
  const P = {}; for (const k in PAL[0]) P[k] = PAL[0][k].clone ? PAL[0][k].clone() : PAL[0][k];
  const mixPal = (a, b, k) => { for (const n in P) { if (n === 'disc') continue; const v = P[n]; if (v.isVector3) v.lerpVectors(a[n], b[n], k).normalize(); else if (v.isColor) v.lerpColors(a[n], b[n], k); else P[n] = lerp(a[n], b[n], k); } };
  const GOLD = C('#ffb01f'), WARM = C('#ffd08a'), COLD = C('#7f9fd8'), tmp = new THREE.Color(), tmp2 = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  function pushPal() {
    const e = events.k, ty = events.type;
    U.uSunDir.value.copy(P.sun); U.uZenith.value.copy(P.zenith); U.uMid.value.copy(P.mid); U.uHorizon.value.copy(P.horizon); U.uGlowCol.value.copy(P.glowc); U.uSunCol.value.copy(P.sunc); U.uMist.value.copy(P.mist);
    U.uCloudCol.value.copy(P.cc); U.uCloudShade.value.copy(P.cs); U.uDeep.value.copy(P.deep); U.uShallow.value.copy(P.shal); U.uCloud.value = P.cloud; U.uFogD.value = P.fog; U.uFall.value = P.fall; U.uAmp.value = P.amp; U.uGlow.value = P.glow; U.uSpace.value = P.space;
    U.uUnderCol.value.copy(P.deep).lerp(P.shal, 0.45).multiplyScalar(1.15);
    let li = P.li, hi = P.hi, ex = P.exp; sun.color.copy(P.sunc); hemi.color.copy(P.sky);
    if (ty === 'richard') { sun.color.lerp(GOLD, 0.6 * e); li *= 1 + 0.35 * e; hemi.color.lerp(GOLD, 0.35 * e); U.uHorizon.value.lerp(tmp.copy(GOLD).multiplyScalar(0.9), 0.4 * e); U.uGlowCol.value.multiplyScalar(1 + e * 0.7); }
    else if (ty === 'wespen') { sun.color.lerp(WARM, 0.5 * e); hemi.color.lerp(WARM, 0.4 * e); }
    else if (ty === 'sync') { li *= 1 - 0.55 * e; hi *= 1 - 0.35 * e; U.uGlow.value += e * 0.9; ex *= 1 - 0.08 * e; }
    else if (ty === 'wapo') { li *= 1 - 0.3 * e; hemi.color.lerp(COLD, 0.4 * e); }
    sun.intensity = li * (1 - U.uHaze.value * 0.45); hemi.intensity = hi; hemi.groundColor.copy(P.gnd); renderer.toneMappingExposure = ex; scene.environmentIntensity = P.env;
    if (camUnder) { scene.fog.color.copy(U.uUnderCol.value); scene.fog.near = 0; scene.fog.far = 24; } else { scene.fog.color.copy(U.uHorizon.value).lerp(U.uMist.value, U.uHaze.value); scene.fog.near = lerp(70, 8, U.uHaze.value); scene.fog.far = lerp(P.space > 0.5 ? 4000 : 1100, 90, U.uHaze.value); }
  }
  function makeEnv() { const h = U.uHaze.value, u = U.uUnder.value; U.uHaze.value = U.uUnder.value = 0; const old = envRT; envRT = pmrem.fromScene(envScene, 0.02, 0.1, 20); scene.environment = envRT.texture; old?.dispose(); U.uHaze.value = h; U.uUnder.value = u; }
  function load(n) {
    const s = buildScene(n, U, mats, atlas, lakeWave); if (s.signs.length) { const m = new THREE.Mesh(mergeQuads(s.signs), signMat); s.group.add(m); }
    applyVeg(s.group); onReflect(s.group); return s;
  }
  function applyVeg(g) { g.traverse((o) => { if (o.userData.full) o.count = Math.max(1, Math.round(o.userData.full * lerp(1, q.veg, o.userData.veg))); }); }
  function show(s) { under.setAct(s.act); life.setAct(s.act, s.spots); root.add(s.group); s.apply(); s.update(0, time); }
  function drop(s) { root.remove(s.group); s.dispose(); }

  function setAct(n, { animate = false } = {}) {
    n = clamp(n | 0, 1, ACTS.length); if (trip) finish(); if (n === act) return;
    if (!animate || !act) { if (cur) drop(cur); act = n; cur = load(n); show(cur); U.uDisc.value = PAL[n - 1].disc; mixPal(PAL[n - 1], PAL[n - 1], 0); pushPal(); boat.setDeck(n, false, pontons); fitShadow(); makeEnv(); U.uSceneZ.value = 0; return; }
    trip = { from: act, to: n, t: 0, swapped: false, lift: n === 5, grown: false }; act = n;
    if (trip.lift) { lake.visible = true; lake.position.y = WATER_Y - 0.03; U.uDisc.value = DISC.r; }
  }
  // Pontonliste [[x,z]]; während der Reise nur merken, das neue Deck übernimmt sie dann.
  function setPontons(l) { pontons = (l || []).map((p) => [p[0], p[1]]); if (act && !(trip && !trip.grown)) boat.setPontons(pontons); }
  function swap() {
    if (!next) next = load(trip.to); const old = cur; cur = next; next = null; show(cur); drop(old); trip.swapped = true;
    if (trip.lift) lake.visible = false; else U.uDisc.value = PAL[trip.to - 1].disc;
    mixPal(PAL[trip.to - 1], PAL[trip.to - 1], 0); pushPal(); makeEnv();
  }
  function finish() { if (!trip) return; if (!trip.swapped) swap(); if (!trip.grown) boat.setDeck(trip.to, false, pontons); fitShadow(); trip = null; cur.group.position.set(0, 0, 0); U.uSceneZ.value = 0; U.uHaze.value = 0; U.uSpeed.value = 0; lake.visible = false; const p = PAL[act - 1]; U.uDisc.value = p.disc; mixPal(p, p, 0); }
  function travel(dt) {
    trip.t += dt; const dur = trip.lift ? 10 : TRAVEL, p = trip.t / dur, a = PAL[trip.from - 1], b = PAL[trip.to - 1];
    if (!next && !trip.swapped && p > 0.12) next = load(trip.to); // Aufbau im Nebel verstecken
    if (trip.lift) {
      const y = -340 * Math.pow(clamp(p / 0.55, 0, 1.2), 2.6); if (!trip.swapped) { cur.group.position.y = y; lake.position.y = WATER_Y - 0.03 + y; }
      U.uHaze.value = smooth(0.24, 0.5, p) * (1 - smooth(0.58, 0.85, p)) * 0.96; if (!trip.swapped && p >= 0.53) swap(); if (trip.swapped) cur.group.position.y = -90 * Math.pow(1 - smooth(0.5, 1, p), 2);
    } else {
      const v = smooth(0, 0.22, p) * (1 - smooth(0.78, 1, p)); U.uSpeed.value = v; U.uTravel.value = (U.uTravel.value + dt * v * 11) % 100000; U.uHaze.value = smooth(0.1, 0.44, p) * (1 - smooth(0.56, 0.95, p));
      if (!trip.swapped && p >= 0.5) swap(); const z = trip.swapped ? SLIDE * Math.pow(1 - smooth(0.4, 1, p), 1.4) : -SLIDE_OUT[trip.from - 1] * Math.pow(smooth(0, 0.6, p), 1.4); cur.group.position.z = z; U.uSceneZ.value = z;
    }
    if (!trip.grown && p > 0.58) { trip.grown = true; boat.setDeck(trip.to, true, pontons); fitShadow(); }
    mixPal(a, b, smooth(0.3, 0.72, p)); if (p >= 1) finish();
  }

  function update(dt, t, camPos) {
    dt = Math.min(dt, 0.1); time = t; frame++; U.uTime.value = t; if (trip) travel(dt); boat.update(dt); events.update(dt, t, camPos || camera.position); pushPal(); cur?.update(dt, t); kater += (katerT - kater) * Math.min(1, dt * 1.5); if (kater < 0.003 && !katerT) kater = 0;
    const c = camPos || camera.position; camUnder = c.y < waveHeight(c.x, c.z) - 0.01 && Math.hypot(c.x, c.z - DISC.z) < U.uDisc.value ? 1 : 0; U.uUnder.value = camUnder; under.update(dt, t, c, camUnder, !!trip && U.uHaze.value > 0.2); life.update(dt, t, c, camUnder, U.uDeck.value, trip ? 1 - U.uHaze.value : 1);
    // Schattenkamera folgt dem Spieler, auf Texel gerastet
    const D = U.uDeck.value, h = half; camera.getWorldDirection(fwd); const fl = Math.hypot(fwd.x, fwd.z) || 1, ahead = Math.max(0, h * 0.42 * SHADOW[act - 1] - 8) / fl, tx = clamp(c.x + fwd.x * ahead, -Math.max(0, D.x - h * 0.55), Math.max(0, D.x - h * 0.55)), tz = clamp(c.z + fwd.z * ahead, D.z + h * 0.62, Math.max(D.z + h * 0.62, D.y - h * 0.45)), s = 2 * h / q.shadow;
    right.set(P.sun.z, 0, -P.sun.x).normalize(); up.crossVectors(P.sun, right); tmp2.set(tx, 0, tz); const a = tmp2.dot(right), b = tmp2.dot(up); tmp2.addScaledVector(right, Math.round(a / s) * s - a).addScaledVector(up, Math.round(b / s) * s - b); sun.target.position.copy(tmp2); sun.position.copy(tmp2).addScaledVector(P.sun, 95);
  }
  let half = 31; const fwd = new THREE.Vector3();
  function fitShadow() { half = q.half * SHADOW[Math.max(1, act) - 1]; const sc = sun.shadow.camera; sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
  const roll = new THREE.Quaternion(), rq = new THREE.Quaternion(), ax = new THREE.Vector3(0, 0, 1); let css = '';
  function render() {
    renderer.info.reset(); const wob = kater > 0; if (wob) { roll.copy(camera.quaternion); rq.setFromAxisAngle(ax, Math.sin(time * 0.8) * 0.035 * kater); camera.quaternion.multiply(rq); }
    camera.updateMatrixWorld(); if (q.every > 1) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = frame % q.every === 0; }
    if (q.refl) refl.render(renderer, scene, camera); else U.uReflOn.value = 0;
    if (post) { post.u.uK.value = kater; post.u.uT.value = time; post.u.uUnderP.value = camUnder; post.bloom.strength = lerp(0.24, 0.42, P.space) + (events.type === 'sync' ? 0.15 * events.k : 0); post.render(); } else renderer.render(scene, camera);
    const f = !post && kater > 0.02 ? `blur(${(kater * 1.6 * (0.6 + 0.4 * Math.sin(time * 1.3))).toFixed(1)}px) saturate(${(1 - kater * 0.35).toFixed(2)})` : ''; if (f !== css) { renderer.domElement.style.filter = f; css = f; }
    if (wob) { camera.quaternion.copy(roll); camera.updateMatrixWorld(); }
  }
  function resize(w, h) {
    W = Math.max(1, w); H = Math.max(1, h); const pr = Math.min(window.devicePixelRatio || 1, q.pr); renderer.setPixelRatio(pr); renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); if (q.refl) refl.size(W * pr, H * pr, q.refl); post?.size(W, H);
  }
  function setQuality(l) {
    q = Q[l] || Q.high; sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; fitShadow(); renderer.shadowMap.autoUpdate = true; if (cur) applyVeg(cur.group); under.setQuality(l); life.setQuality(l);
    if (!q.post && post) { post.dispose(); post = null; } resize(W, H); if (q.post && !post) post = createPost(renderer, scene, camera, W, H);
  }
  { const s = renderer.getSize(new THREE.Vector2()); W = s.x || 1280; H = s.y || 720; } setQuality('high');
  return { setAct, setPontons, setChest: under.setChest, midges: life.midges, pontonGhost: boat.pontonGhost, update, waveHeight, deckGroup: boat.deckGroup, boatGroup: boat.boatGroup, render, setQuality, resize, setKater(v) { katerT = clamp(+v || 0, 0, 1); }, setEvent(t) { events.set(t || null); }, get travelling() { return !!trip; }, get act() { return act; }, uniforms: U };
}

function mergeQuads(list) {
  const n = list.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = []; list.forEach((g, i) => { pos.set(g.attributes.position.array, i * 12); nor.set(g.attributes.normal.array, i * 12); uv.set(g.attributes.uv.array, i * 8); for (const k of [0, 2, 1, 2, 3, 1]) idx.push(i * 4 + k); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
