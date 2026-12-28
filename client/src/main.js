// Einstieg: verdrahtet Zustand, Netz, Spieler, Welt, Modelle, UI, Ton.
import * as THREE from 'three';
import { BUILDINGS, CREW, GIMMICKS, TRUHEN, WATER_Y } from '../../shared/defs.js';
import { TREE } from '../../shared/tree.js';
import { store } from './store.js';
import { createNet } from './net.js';
import { createPlayer } from './player.js';
import { createInteract } from './interact.js';
import { createBuild } from './build.js';
import { createToolbelt } from './gameplay/toolbelt.js';
import { createDrink, createCard } from './gameplay/drink.js';
import { loadSettings, saveSettings, sanitize } from './gameplay/settings.js';
import * as stubs from './dev-stubs/index.js';
import { createEnvironment } from './world/index.js';
import { createModels } from './models/index.js';
import { createUI } from './ui/index.js';
import { openTier } from './ui/tiers.js';
import { createAudio } from './audio/index.js';

const SHOTS = { harpoon: 'harpoon', net: 'net2', gun: 'gun' };
const Q = new URLSearchParams(location.search), STUB = Q.get('stub') === '1', AUTO = Q.get('auto'), NOLOOP = Q.get('noloop') === '1';
const $ = (id) => document.getElementById(id);

// ---- Fehlerfang: ein kaputtes Modul darf nie das Spiel anhalten
const failures = {};
function safe(name, fn, fallback) {
  try { return fn(); } catch (e) {
    const n = (failures[name] = (failures[name] || 0) + 1);
    if (n <= 3) console.error(`[${name}] Fehler ${n}`, e); else if (n === 4) console.error(`[${name}] weitere Fehler werden verschluckt`);
    return fallback;
  }
}
// Umhüllt ein Modul: fehlende Methode → no-op, Ausnahme → Log.
function guard(name, obj, over = {}) {
  const cache = new Map();
  return new Proxy(obj, {
    get(t, k) {
      if (k in over) return over[k];
      const v = t[k];
      if (typeof k === 'symbol') return v;
      if (v === undefined) { if (!cache.has(k)) { cache.set(k, () => undefined); console.warn(`[${name}] fehlt: ${String(k)}`); } return cache.get(k); }
      if (typeof v !== 'function') return v;
      if (!cache.has(k)) cache.set(k, (...a) => safe(`${name}.${String(k)}`, () => t[k](...a)));
      return cache.get(k);
    },
  });
}
function make(name, real, stub, args) {
  if (!STUB) { const m = safe(name, () => real(args)); if (m) return m; console.error(`[${name}] Start fehlgeschlagen, Ersatzmodul läuft`); }
  return stub(args);
}

function boot() {
  store.setTree(TREE); store.settings = loadSettings();
  if (['low', 'mid', 'high'].includes(Q.get('quality'))) store.settings.quality = Q.get('quality');
  const canvas = $('view');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: store.settings.quality !== 'low', powerPreference: 'high-performance' }); } catch (e) {
    console.error(e); $('boot-text').textContent = 'Dein Browser kann gerade kein WebGL. Hardwarebeschleunigung einschalten oder Chrome/Firefox nehmen.'; return;
  }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(store.settings.fov, innerWidth / innerHeight, 0.05, 1500);
  scene.add(camera);
  camera.position.set(0, 1.7, 5);

  const env = guard('world', make('world', createEnvironment, stubs.createEnvironment, { scene, renderer, camera }));
  const rawModels = make('models', createModels, stubs.createModels, { scene, camera });
  const vm = guard('viewmodel', rawModels.viewmodel || {}), M = guard('models', rawModels, { viewmodel: vm });
  const audio = guard('audio', make('audio', createAudio, stubs.createAudio));

  let clock = 0, joined = false, wantLock = false, fakeLock = !!AUTO, quietUnlock = false, rawUi = null;
  const wave = (x, z) => { const y = env.waveHeight(x, z, clock); return Number.isFinite(y) ? y : WATER_Y; };
  const uiCall = (k) => (...a) => { if (rawUi && typeof rawUi[k] === 'function') return safe('ui.' + k, () => rawUi[k](...a)); return undefined; };
  const ui = Object.fromEntries(['showMenu', 'toast', 'openTree', 'closeAll', 'isOpen', 'setPrompt', 'funnelHud', 'buildBar', 'update', 'openLeitstand', 'openKiosk', 'openShop', 'openFilter'].map((k) => [k, uiCall(k)]));
  const toast = (msg, kind = 'info') => ui.toast(msg, kind);

  const net = createNet({ store, tokenSuffix: AUTO ? '.' + AUTO : '', onStatus });
  const send = (m) => net.send(m);
  const player = createPlayer({
    store, camera, dom: canvas, wave,
    onSplash: (v) => { M.fx('splash', { x: player.body.x ?? player.eye[0], y: WATER_Y, z: player.body.z ?? player.eye[2] }); audio.play('splash', { vol: Math.min(1, 0.3 + v * 0.12) }); },
    onBomb: (note) => { send({ t: 'gimmick', id: 'bombe', note }); audio.play('splash', { vol: 1 }); }, onStand: () => send({ t: 'gimmick', id: 'liege0', off: true }),
    onStep: () => audio.play('step', { vol: 0.35 }), onLand: (v) => audio.play('step', { vol: Math.min(1, v * 0.12) }),
  });
  const shared = { store, send, player, models: M, ui, audio, toast };
  const interact = createInteract({ ...shared, openKiosk: () => openPanel('openKiosk'), openFilter: (b) => openPanel('openFilter', b) }), drink = createDrink({ ...shared, card: createCard(document.body, () => typeof rawUi?.result !== 'function') });
  const build = createBuild({ ...shared, scene, setPrompt: (t) => interact.setPrompt(t), upgrade: (b) => interact.upgrade(b), env });
  const belt = createToolbelt({ ...shared, scene, camera, interact });

  // ---- Aktionen für die UI
  const actions = {
    join(crew) {
      if (!CREW.some((c) => c.id === crew)) return;
      audio.unlock(); joined = true; net.join(crew); actions.lock();
    },
    selectBuild(b) { if (b) { build.select(b); actions.lock(); } else build.close(); },
    lock() {
      if (!joined) return; wantLock = true; audio.unlock(); player.clear();
      if (AUTO) { fakeLock = true; return; } if (document.pointerLockElement === canvas) return;
      // Chrome sperrt erneutes Einfangen kurz nach Esc: dann reicht der nächste Klick.
      try { const r = canvas.requestPointerLock({ unadjustedMovement: false }); r?.catch?.(() => {}); } catch { /* nächster Klick */ }
    },
    unlock() { wantLock = false; fakeLock = false; player.clear(); if (document.pointerLockElement) { quietUnlock = true; document.exitPointerLock(); } },
    setSetting(k, v) { v = sanitize(k, v); if (v === undefined) return; store.settings = { ...store.settings, [k]: v }; saveSettings(store.settings); applySetting(k); store.emit('settings', store.settings); },
  };
  function applySetting(k) {
    const s = store.settings;
    if (k === 'quality') { env.setQuality(s.quality); resize(); }
    if (['master', 'music', 'sfx', 'voice'].includes(k)) audio.setVolume(k, s[k]);
  }
  rawUi = make('ui', createUI, stubs.createUI, { store, send, actions, models: M, audio });
  store.on('ui:locate', (d) => M.locate(d?.b));
  const uiOpen = () => !!ui.isOpen();
  const locked = () => (AUTO ? fakeLock : document.pointerLockElement === canvas);

  // ---- Fenster, Zeiger, Tasten
  function resize() { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight); camera.aspect = w / h; camera.updateProjectionMatrix(); env.resize(w, h); }
  addEventListener('resize', resize);
  document.addEventListener('pointerlockchange', () => {
    if (locked()) { quietUnlock = false; if (uiOpen()) ui.closeAll(); return; }
    player.clear(); if (joined && !quietUnlock && !uiOpen()) { wantLock = false; if (!drink.cancel(true)) build.close(); ui.showMenu(); }
    quietUnlock = false;
  });
  addEventListener('blur', () => player.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.clear(); });
  document.addEventListener('mousemove', (e) => { if (locked() && !AUTO) player.turn(e.movementX, e.movementY); });
  canvas.addEventListener('mousedown', (e) => {
    if (joined && !locked() && !uiOpen()) { e.preventDefault(); return actions.lock(); }
  });
  document.addEventListener('mousedown', (e) => {
    if (!player.active) return; e.preventDefault();
    if (e.button === 0) player.mouse.l = true; if (e.button === 2) player.mouse.r = true;
    if (drink.active) return;
    if (build.mouse(e.button, true)) return;
    if (e.button === 0) interact.grab();
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) player.mouse.l = false; if (e.button === 2) player.mouse.r = false; if (player.active) build.mouse(e.button, false); });
  addEventListener('auxclick', (e) => { if (player.active) e.preventDefault(); });
  addEventListener('wheel', (e) => { if (!player.active || drink.active || Math.abs(e.deltaY || e.deltaX) <= 1) return; const d = (e.deltaY || e.deltaX) > 0 ? 1 : -1; if (!build.wheel(d, e.shiftKey) && performance.now() - wheelAt > 70) { wheelAt = performance.now(); belt.wheel(d); } }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!joined) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') && e.target.type !== 'range';
    if (typing) return;
    if (e.code === 'F9' && store.admin) { e.preventDefault(); if (!e.repeat && !uiOpen()) { drink.cancel(true); build.close(); wantLock = false; player.clear(); ui.showMenu('admin'); if (AUTO) fakeLock = false; } return; }
    if (e.code === 'Tab') { e.preventDefault(); if (e.repeat || e.defaultPreventedByUi) return; if (!uiOpen()) openPanel('openTree'); return; }
    if (!player.active) return;
    if (!e.metaKey && !e.altKey && !/^F\d+$/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    player.keys.add(e.code);
    if (e.code === 'Escape') { if (drink.cancel()) return; if (belt.cancel()) return; if (build.escape()) return; if (AUTO) { fakeLock = false; ui.showMenu(); } return; }
    if (drink.active) { if (e.code === 'KeyF') drink.press(); return; }
    if (build.key(e.code)) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (n) return belt.slot(+n[1]);
    switch (e.code) {
      case 'KeyB': build.toggle(); break;
      case 'KeyF': belt.cancel(); build.close(); drink.press(); break;
      case 'KeyT': interact.drop(); break;
      case 'KeyK': openPanel('openKiosk'); break;
      case 'KeyU': interact.upgrade(); break;
      case 'KeyL': openPanel('openLeitstand'); break;
      case 'KeyE': interact.use(); break;
      case 'KeyQ': interact.ping(); break;
      case 'KeyG': interact.emote(); break;
    }
  });
  addEventListener('keyup', (e) => { if (player.active) build.keyup(e.code); player.keys.delete(e.code); });
  function openPanel(name, arg) { if (typeof rawUi?.[name] !== 'function') return; ui[name](arg); if (!uiOpen()) return; drink.cancel(true); belt.cancel(); build.close(); wantLock = false; player.clear(); if (AUTO) fakeLock = false; else if (document.pointerLockElement) { quietUnlock = true; document.exitPointerLock(); } }

  // ---- Servernachrichten → Welt, Ton, Text
  let hiccup = false, first = true, evType = null, dual = 1;
  function onStatus(s) {
    if (s === 'lost' && !hiccup) { hiccup = true; toast('Verbindung weg. Wir rudern zurück …', 'error'); }
    if (s === 'open' && hiccup) { hiccup = false; toast('Wieder an Bord.', 'success'); }
  }
  const nameOf = (id) => store.players.find((p) => p.id === id)?.name || 'Jemand';
  store.on('welcome', () => {
    joined = true; env.setPontons(store.pontons); mk.clear(); for (const b of store.buildings) mk.set(b.id, b.lv || 1); rawModels.setAct?.(store.act); player.settle(); M.setRecords(store.records); env.setAct(store.act, { animate: false }); env.setEvent(store.event?.type || null); audio.music(store.act);
    if (first) { first = false; player.spawn(Math.max(0, store.players.findIndex((p) => p.id === store.me))); ui.closeAll(); }
  });
  const mk = new Map();                                                   // letzte bekannte Ausbaustufe je Gebäude
  store.on('ent', (m) => {
    player.rebuild();
    for (const o of m.upd || []) if ((o.e || 'b') === 'b' && o.lv > (mk.get(o.id) || 1)) { const s = BUILDINGS[o.b].size, x = o.x + s / 2, z = o.z + s / 2; M.fx('upgrade', { x, y: 1.4, z, lv: o.lv, s }); audio.play('upgrade', { vol: 0.8, pos: [x, 1, z] }); }
    for (const o of [...(m.add || []), ...(m.upd || [])]) if ((o.e || 'b') === 'b') mk.set(o.id, o.lv || 1);
  });
  store.on('deck', () => { env.setPontons(store.pontons); player.rebuild(); });
  store.on('act', () => { env.setAct(store.act, { animate: true }); audio.play('horn'); audio.music(store.act); rawModels.setAct?.(store.act); M.fx('act', { x: 0, y: 4, z: 6 }); player.growDeck(store.act >= 5 ? 8.5 : 7); build.close(); });
  store.on('event', (m) => { const was = evType; evType = m.ev?.type || null; env.setEvent(evType); if (evType && evType !== was) audio.play(m.ev.type === 'wapo' ? 'siren' : 'event'); });
  store.on('stats', (s) => { rawModels.setBeltSpeed?.(s.beltSpeed); rawModels.setBeltTier?.(openTier(store, 'belt')); rawModels.setStorageCap?.(Math.round(BUILDINGS.storage.cap * s.storageCap)); dual = Math.max(1, Math.floor(s.dual + 1e-6)); rawModels.setDual?.(dual); rawModels.setBuoyRadius?.(s.buoyRadius); });
  const syncOrder = () => rawModels.setOrder?.(store.orders.active); store.on('orders', syncOrder); store.on('welcome', syncOrder);
  store.on('records', () => M.setRecords(store.records));
  store.on('won', () => { audio.play('win'); M.fx('win', { x: 0, y: 5, z: 8 }); });
  store.on('fx', (m) => {
    if (m.k === 'error') {
      toast(m.msg, 'error'); audio.play('error', { vol: 0.6 });
      if (store.me === null) { joined = false; net.leave(); actions.unlock(); ui.showMenu(); }   // Beitritt abgelehnt
      return;
    }
    if (m.k === 'admin') { audio.play('buy'); return; }
    if (m.k === 'gimmick') return gimmick(m);
    if (['harpoon', 'net', 'gun', 'suck', 'mega'].includes(m.k)) {
      if (m.k === 'mega') store.cooldowns.megafon = { until: performance.now() + (m.cd || 60) * 1000, dur: m.cd || 60 };
      if (m.k === 'suck') { if (m.pid !== store.me) M.fx('suck', { pid: m.pid, items: store.pickups.filter((p) => m.ids?.includes(p.id)) }); return; }
      if (m.pid === store.me) { if (m.k === 'gun') belt.hit(m.n); return; }          // eigene Aktion läuft schon, nur die Beute fehlt
      if (m.k === 'mega') { const p = store.players.find((v) => v.id === m.pid); audio.shout(p?.crew || 'richard', 'Dosenbier saufn!'); M.bubble(m.pid, 'Dosenbier saufn!'); if (store.buffLeft('mega') > 0) toast('Megafon! Trichtern geht jetzt schneller.', 'success'); }
      const at = SHOTS[m.k]; if (at) audio.play(at, { vol: 0.6, pos: [m.x ?? player.eye[0], 1, m.z ?? player.eye[2]] });
    }
    M.fx(m.k, m);
    if (m.k === 'thirst') return;
    if (m.k === 'shout') { audio.shout(m.crew, m.text); const e = store.players.find((p) => p.crew === m.crew) || store.npcs.find((p) => p.crew === m.crew); if (e) M.bubble(e.id, m.text); }
    if (m.k === 'emote') { const p = store.players.find((v) => v.id === m.pid); audio.shout(p?.crew || 'richard', 'Dosenbier saufn!'); M.bubble(m.pid, 'Dosenbier saufn!'); }
    if (m.k === 'ping') { audio.play('ping', { pos: [m.x, m.y, m.z] }); if (m.pid !== store.me) toast(`${nameOf(m.pid)} zeigt auf etwas.`, 'ping'); }
    if (m.k === 'buy' && !m.shop) audio.play('buy');
    if (m.k === 'funnel' && m.pid !== store.me && (m.pid !== undefined || m.nid !== undefined)) audio.play('done', { vol: 0.5, pos: [m.x, m.y, m.z] });
  });

  function gimmick(m) {
    const g = GIMMICKS.find((x) => x.id === m.id), at = g ? [g.x, g.y + 0.8, g.z] : null;
    if (m.id === 'truhe') { audio.play('chest', { pos: [m.x, -4, m.z] }); M.fx('points', { x: m.x, y: 0.6, z: m.z, text: '+2 Legenden', size: 0.9, life: 2.6 }); }
    if (m.id === 'bombe') { M.fx('splash', { x: m.x, y: WATER_Y, z: m.z, count: 60 }); M.fx('points', { x: m.x, y: 1.2, z: m.z, text: m.note.toLocaleString('de-DE'), size: 0.9, life: 2.2 }); if (m.pid !== store.me) audio.play('splash', { pos: [m.x, 0, m.z] }); }
    if (m.id === 'horn') audio.play('nebelhorn', { pos: at });
    if (m.id === 'musik') audio.music(m.song);
    if (m.id === 'kuehlbox') audio.play('open', { pos: at });
    if (m.id === 'grill') { if (m.s === 'gut') { audio.play('record', { vol: 0.5 }); M.fx('points', { x: g.x, y: g.y + 1.5, z: g.z, text: 'Wurst!' }); } else if (m.s === 'auf') audio.play('foam', { pos: at, vol: 0.5 }); else audio.play('error', { vol: 0.4 }); }
    if (m.id === 'angel') { const mine = m.pid === undefined || m.pid === store.me; if (mine) interact.fishing = m.s === 'aus' || m.s === 'biss' ? m.s : null; if (m.s === 'biss' || m.s === 'aus') { M.fx('splash', { x: 1.4, y: WATER_Y, z: -11.5 }); audio.play('splash', { vol: m.s === 'biss' ? 0.9 : 0.3 }); } else if (m.fang) audio.play('done', { vol: 0.7 }); }
    if (m.id === 'liege' && m.f) { const f = GIMMICKS.find((x) => x.id === m.f); if (f) player.sit(f); return; }
    if (m.text) toast(m.text, m.s === 'gut' || m.fang || m.id === 'bombe' ? 'success' : 'info');
  }

  // ---- Schleife
  let wheelAt = 0; const ring = $('hold-ring');
  let last = performance.now(), slow = 0, lastItems = null, gulping = false, sucking = false;
  function frame(dt) {
    const now = performance.now(); clock += dt; slow -= dt;
    player.active = joined && store.me !== null && locked() && !uiOpen();
    player.update(dt);
    interact.enabled = !build.active; { const v = belt.update(dt, player.active && !build.active && !player.drinking && !player.seat); interact.toolText = v?.text || null; interact.toolBusy = belt.aiming; player.sucking = belt.sucking; }
    safe('interact', () => interact.update(dt)); safe('drink', () => drink.update(dt)); safe('build', () => build.update(dt));
    safe('sync', () => {
      M.syncBuildings(store.buildings, store.machines);
      if (store.items !== lastItems) { lastItems = store.items; M.syncItems(store.items); }
      M.syncPickups(interact.display(now), env.waveHeight, clock);
      M.syncPlayers(store.players.filter((p) => p.on !== false), store.me); M.syncNpcs(store.npcs);
      if (rawModels.viewmodel) rawModels.viewmodel.visible = store.me !== null;
      vm.setCarry(store.you.carry);
      vm.setTool(build.active ? 'build' : store.tool);
      rawModels.syncTools?.(store.things, clock); rawModels.viewmodel?.setCooldown?.(1 - Math.min(1, store.cdLeft(store.tool) / (store.cooldowns[store.tool]?.dur || 1)));
    });
    M.update(dt, clock);
    const k = store.eco.kater || 0; env.setKater(0.6 * Math.min(1, k / 25) * (store.settings.kater ?? 1));
    env.update(dt, clock, camera.position);
    ui.update(dt);
    const hr = store.holdRing; if (!!hr === ring.hidden) ring.hidden = !hr; if (hr) ring.style.setProperty('--k', hr.k.toFixed(3));
    const g = !!drink.state && drink.state.inZone, s = player.sucking;
    if (g !== gulping) { gulping = g; if (g) audio.loop(store.stats.dual >= 2 ? 'gulp2' : 'gulp', true, { vol: 0.8 }); else { audio.loop('gulp', false); audio.loop('gulp2', false); } } if (s !== sucking) audio.loop('suck', (sucking = s), { vol: 0.6 });
    if (slow <= 0) { slow = 0.25; audio.listener(player.eye, player.body.yaw); audio.machines(store.buildings, store.machines);
      env.setChest?.(!store.eco.truhe);
      let near = 99; for (const [x, z] of env.midges || []) near = Math.min(near, Math.hypot(player.eye[0] - x, player.eye[2] - z)); audio.midge?.(Math.max(0, 1 - near / 7)); }
    const under = camera.position.y < WATER_Y; if (under !== wasUnder) audio.underwater?.(wasUnder = under);
  }
  let wasUnder = false;
  const render = () => env.render();
  let raf = 0;
  function loop(t) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t;
    safe('frame', () => frame(dt)); render();
  }
  net.startPos(() => player.pose());

  env.setQuality(store.settings.quality); ['master', 'music', 'sfx', 'voice'].forEach(applySetting);
  env.setAct(store.act, { animate: false }); resize(); player.rebuild(); player.update(0);
  window.__game = {
    store, send, player, actions, interact, build, belt, drink, net, failures, three: { scene, camera, renderer },
    teleport: (x, y, z) => player.teleport(x, y, z), look: (a, b) => player.look(a, b),
    step: (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) frame(dt); },
    renderOnce: (dt = 1 / 60) => { frame(dt); render(); return renderer.info.render; },
    key: (code, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })),
  };
  net.connect();
  $('boot').hidden = true;
  if (AUTO) actions.join(AUTO); else ui.showMenu();
  if (!NOLOOP) raf = requestAnimationFrame((t) => { last = t; loop(t); });
  addEventListener('beforeunload', () => { cancelAnimationFrame(raf); });
}
boot();
