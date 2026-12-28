// Minimaler Ersatz für Welt/Modelle/UI/Ton: ?stub=1 oder wenn ein echtes Modul beim Start wirft.
import * as THREE from 'three';
import { ACTS, CABIN, BUILDINGS, FIXTURES, WATER_Y } from '../../../shared/defs.js';
const box = (w, h, d, c) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));

export function createEnvironment({ scene, renderer, camera }) {
  scene.background = new THREE.Color('#9fd3e6'); scene.add(new THREE.HemisphereLight('#fff6dc', '#1c6e8c', 2.5));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1c6e8c' })); water.position.y = WATER_Y; scene.add(water);
  const deckGroup = new THREE.Group(), boatGroup = new THREE.Group(); scene.add(boatGroup); boatGroup.add(deckGroup);
  const cab = box(CABIN.x1 - CABIN.x0, 2.6, CABIN.z1 - CABIN.z0, '#a8703f'); cab.position.set(0, 1.3, -4); boatGroup.add(cab);
  for (const f of FIXTURES) { const m = box(0.8, 1, 0.5, '#e4572e'); m.position.set(f.x, 0.5, f.z); boatGroup.add(m); }
  return {
    deckGroup, boatGroup, waveHeight: () => WATER_Y, update() {}, setQuality() {}, setKater() {}, setEvent() {},
    setAct(a) { deckGroup.clear(); const d = ACTS[a - 1].deck, m = box(d.x1 - d.x0, 0.4, d.z1 - d.z0, '#c79a63'); m.position.set((d.x0 + d.x1) / 2, -0.2, (d.z0 + d.z1) / 2); deckGroup.add(m); },
    render() { renderer.render(scene, camera); }, resize(w, h) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); },
  };
}
export function createModels({ scene }) {
  const g = { b: new THREE.Group(), p: new THREE.Group(), i: new THREE.Group() }; Object.values(g).forEach((v) => scene.add(v));
  const gh = box(1, 1, 1, '#f5b700'); gh.material.transparent = true; gh.material.opacity = 0.5; gh.visible = false; scene.add(gh);
  const noop = () => {}, sig = {};
  const sync = (k, list, make) => { const s = JSON.stringify(list); if (sig[k] === s) return; sig[k] = s; g[k].clear(); for (const v of list) g[k].add(make(v)); };
  return {
    syncBuildings(l) { sync('b', l, (b) => { const n = BUILDINGS[b.b].size, h = n > 1 ? 1.6 : 0.3, m = box(n * 0.94, h, n * 0.94, '#2f5d3a'); m.position.set(b.x + n / 2, h / 2, b.z + n / 2); return m; }); },
    syncItems(l) { sync('i', l, ([, k, , x, z]) => { const m = box(0.25, 0.3, 0.25, k === 5 ? '#b8c4cc' : '#f5b700'); m.position.set(x, 0.5, z); return m; }); },
    syncPickups(l) { sync('p', l.map((p) => ({ x: p.x, y: p.y, z: p.z })), (p) => { const m = box(0.14, 0.22, 0.14, '#f5b700'); m.position.set(p.x, p.y + 0.11, p.z); return m; }); },
    syncPlayers: noop, syncNpcs: noop, setRecords: noop, highlight: noop, fx: noop, bubble: noop, update: noop, pickRay: () => null, icon: () => '',
    ghost(b, x, z, r, ok) { gh.visible = !!b; if (!b) return; const n = BUILDINGS[b].size; gh.scale.set(n, 1.2, n); gh.position.set(x + n / 2, 0.6, z + n / 2); gh.material.color.set(ok ? '#f5b700' : '#e4572e'); },
    viewmodel: { setCarry: noop, setTool: noop, funnel: noop, swing: noop },
  };
}
export function createUI({ store, actions }) {
  const el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0;font:15px sans-serif;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none;white-space:pre'; document.getElementById('ui').appendChild(el);
  let p = '', f = '', open = false, bar = '';
  return {
    showMenu() { open = true; }, toast(m, k) { console.info(`[toast:${k}] ${m}`); }, openTree() { open = !open; }, closeAll() { open = false; }, isOpen: () => open,
    setPrompt(t) { p = t || ''; }, funnelHud(o) { f = o ? `Druck ${o.pressure.toFixed(2)} Zone ${o.zone.map((v) => v.toFixed(2))} ${(o.progress * 100) | 0}% ${o.time.toFixed(2)}s` : ''; }, buildBar(b) { bar = b || ''; },
    update() { el.textContent = ` ${Math.floor(store.total)} Trichter  ${Math.floor(store.points)} P  ${bar}\n ${p}\n ${f}`; }, actions,
  };
}
export const createAudio = () => ({ unlock() {}, play() {}, loop() {}, machines() {}, music() {}, shout() {}, setVolume() {}, listener() {} });
