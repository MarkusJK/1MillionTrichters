// Modelle, Figuren, Effekte. API siehe docs/CONTRACT.md.
// Zusätze: BELT_Y (Oberkante Band), setBeltSpeed(v), setStorageCap(v) optional; ghost(b,x,z,r,valid): x,z = kleinste Zelle.
// fx(name,{x,y,z,...}): foam|funnel{n,text,big} · points{text,color,size} · coins{count,text} · dust{s} · confetti · record{text} · act · win · firework
//   · net{pid,x,z,n} · gun{pid,e,id,n} · mega{pid} · blow{pid,id,k,n} · drop{pid,x,y,z,k,n} · buoy{pid,x,z} · drone{pid,x,z} · thirst{kind}
//   · harpoon{pid,x,z,n,from?,y?} · upgrade{lv,s} · order{ok}
//   · splash · suck{pid,items:[{x,y,z,n,k}]|ids} · ping{crew|color} · wasps{s,h,dur} · buy
// syncX darf je Tick oder je Frame gerufen werden; update(dt,t) einmal je Frame.
import * as THREE from 'three';
import { Factory, Ghost, Highlight, icon } from './factory.js';
import { Items, Pickups, sharedItemGeo, packOf } from './items.js';
import { Characters } from './characters.js';
import { Viewmodel } from './viewmodel.js';
import { Board } from './board.js';
import { Fx } from './fx.js';
import { BELT_Y } from './buildings.js';
import { each, solidMat, loadLabel } from './kit.js';
import { Gadgets } from './gadgets.js';
import { kioskGeo } from './neu.js';
import { fmt, TIERS, ACTS, WATER_Y, FIXTURES } from '../../../shared/defs.js';
export { BELT_Y };

export function createModels({ scene, camera }) {
  const root = new THREE.Group(); root.name = 'models'; scene.add(root);
  const fx = new Fx(root), factory = new Factory(root, (n, d) => fx.play(n, d), camera), items = new Items(root, (x, z, o) => factory.shows(x, z, o), camera), pickups = new Pickups(root, camera), crew = new Characters(root), ghost = new Ghost(root), hl = new Highlight(root), board = new Board(root), vm = new Viewmodel(scene, camera);
  const dualOf = (p) => { if (p.dual != null && p.id === crew.me) vm.setDual(p.dual); };
  let time = 0, belt = 0, target = null, botNext = 0; const fwd = new THREE.Vector3(); const hit = new THREE.Vector3(), box = new THREE.Box3(), sph = new THREE.Sphere(), S = 0.5;
  const hm = new THREE.Matrix4();
  let deck = null, meDual = 1; const duals = new Map();
  // Harpune: Ziel an Deck (y 0) oder auf dem Wasser; Ursprung = Mündung bzw. Hände des Schützen
  fx.ground = (x, z) => { const d = deck; if (d ? x >= d.x0 - 0.3 && x <= d.x1 + 0.3 && z >= d.z0 - 0.3 && z <= d.z1 + 0.3 : factory.grid.has((Math.floor(x) + 512) * 1024 + Math.floor(z) + 512)) return 0; if (!d) { let b = 9, y = null; for (const o of pickups.list) { const q = (o.p.x - x) ** 2 + (o.p.z - z) ** 2; if (q < b) { b = q; y = o.p.w ? null : 0; } } if (y === 0) return 0; } const h = pickups.wave ? pickups.wave(x, z, time) : WATER_Y; return Number.isFinite(h) ? h : WATER_Y; };
  crew.onNew = (a) => { a.dual = duals.get(a.id) ?? duals.get('*') ?? 1; };
  const kf = FIXTURES.find((f) => f.id === 'kiosk'), kiosk = kf && new THREE.Mesh(kioskGeo().build(), solidMat()); if (kiosk) { kiosk.position.set(kf.x, 0, 0.02); kiosk.castShadow = kiosk.receiveShadow = true; kiosk.raycast = () => {}; root.add(kiosk); }
  const gad = new Gadgets(root, (x, z) => fx.ground(x, z)); fx.buoyG = gad.buoyG; loadLabel(); fx.view = (o, d) => { o.copy(camera.position); camera.getWorldDirection(d); d.y = 0; d.normalize(); };
  fx.onSuck = (pid) => { if (pid == null || pid === crew.me) vm.gulpIn(); };
  // Fangkorb: verschwindet eine Dose im Fangradius und steht niemand daneben, dann war es der Korb
  pickups.onGone = (o) => {
    const p = o.p; let best = null, bd = 99; for (const r of factory.recs.values()) if (r.b === 'korb' && r.lv > 1) { const d = Math.hypot(r.cx - p.x, r.cz - p.z); if (d < bd && d < TIERS.korb[r.lv - 1].catch + 1.2) { bd = d; best = r; } } if (!best) return;
    const near = (x, z) => (x - p.x) ** 2 + (z - p.z) ** 2 < 14; if (near(camera.position.x, camera.position.z)) return; for (const m of [crew.pl, crew.np]) for (const a of m.values()) if (near(a.x, a.z)) return;
    factory.catch(best.id, p.x, p.z); fx.toss(p.k || 'cold', p.x, o.y ?? p.y, p.z, best.cx, best.h * 0.35 + 0.5, best.cz, 0.35 + bd * 0.03, 0.9 + bd * 0.08);
  };
  fx.origin = (pid, out, dir) => { const a = pid == null ? null : crew.find(pid); if (a) { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); if (dir) dir.set(-s, 0.05, -c); out.set(a.x - s * 0.85, a.y + 1.2, a.z - c * 0.85); return true; } vm.muzzle(out); if (dir) camera.getWorldDirection(dir); return 'own'; };
  const USE = { harpoon: 1, net: 1, mega: 1, gun: 1, buoy: 1, drone: 1, blow: 1 };
  const showTarget = () => {
    pickups.hi = null; if (!target) { hl.hide(); return; }
    if (target.type === 'building') { const r = factory.recs.get(target.id); r ? hl.building(r) : hl.hide(); }
    else if (target.type === 'pickup') { const o = pickups.map.get(target.id); if (!o || !o.m) { hl.hide(); return; } pickups.hi = o.id; const k = packOf(o.p.n || 1); hl.w.value = 0.016; hl.show('p' + k, () => [[sharedItemGeo('cold', k)]], hm.copy(o.m)); }
    else hl.hide();
  };
  return {
    BELT_Y, root,
    syncBuildings(list, machines) { factory.sync(list, machines); },
    syncItems(arr) { items.sync(arr); },
    syncPickups(list, wave, t) { pickups.sync(list, wave, time || t); },
    syncPlayers(list, meId) { crew.players(list, meId); each(list, dualOf); if (crew.meCrew) vm.setCrew(crew.meCrew); },
    syncNpcs(list) { crew.npcs(list); },
    setRecords(r) { const b = board.set(r); if (b) fx.play('record', { x: 0, y: 1.7, z: 0.9, count: 70, text: 'BESTZEIT!' }); },
    setBeltSpeed(v) { belt = v || 0; }, setStorageCap(v) { factory.capFill = v || 40; },
    /** Bojen und Drohnen: [{id,tool:'boje'|'drohne',x,z,y?,left?,carry?}] */
    syncTools(list) { gad.sync(list); }, setBuoyRadius(r) { gad.radius = r || 8; },
    /** Eigenes Etikett neu laden (passiert beim Start von selbst) */
    loadLabel,
    /** Aktiver Auftrag {kind,n,done} oder null/false → Schranke und Schild der Versandstege */
    setOrder(a) { factory.setOrder(a || null); },
    /** Akt setzen, damit Harpunentreffer Deck und Wasser unterscheiden */
    setAct(a) { factory.setAct(a); deck = (ACTS[a - 1] || ACTS[ACTS.length - 1]).deck; },
    /** setDual(n) gilt für alle Figuren und die eigene Ansicht, setDual(pid,n) nur für eine Figur */
    setDual(a, n) { if (n === undefined) { duals.set('*', a); vm.setDual(a); } else { duals.set(a, n); if (a === crew.me) vm.setDual(n); } for (const m of [crew.pl, crew.np]) for (const c of m.values()) c.dual = duals.get(c.id) ?? duals.get('*') ?? 1; },
    /** Alle Gebäude eines Typs ~3 s sichtbar markieren, auch durch andere hindurch. Liefert die Anzahl */
    locate(b, dur) { return factory.locate(b, dur); },
    ghost(b, x, z, r, valid, lv) { ghost.set(b, x, z, r, valid, lv); },
    /** Stufe für Verteiler/Sortierer/Tunnel (sonst: höchste verbaute Bandstufe) */
    setBeltTier(n) { factory.setBeltTier(n); },
    highlight(t) { target = t || null; },
    viewmodel: { use: (p, d, o) => vm.use(p, d, o), setTank: (k) => vm.setTank(k), setCarry: (c) => vm.setCarry(c), setTool: (t) => vm.setTool(t), setCrew: (c) => vm.setCrew(c), funnel: (a, b, c) => a && typeof a === 'object' ? vm.funnel(a.phase, a.pressure, a.foam) : vm.funnel(a, b, c), swing: () => vm.swing(), fire: (cd) => vm.fire(cd), setCooldown: (k) => vm.setCooldown(k), setDual: (n) => vm.setDual(n), set visible(v) { vm.g.visible = v; vm.hidden = !v; } },
    /** Servermeldungen (funnel/ping/buy mit pid/nid/bid) werden hier um Text und Farbe ergänzt */
    fx(name, data = {}) {
      if (name === 'buy' && data.x == null) return;
      if (name === 'ping' && data.pid != null && !data.crew && !data.color) { const a = crew.find(data.pid); fx.play('ping', { ...data, crew: a ? a.crew : crew.meCrew }); return; }
      if (USE[name]) { const a = data.pid == null ? null : crew.find(data.pid); if (a) a.use(time); }
      if (name === 'suck') { const a = data.pid == null ? null : crew.find(data.pid); if (a) a.suckT = time + 0.6; if (!data.items && data.ids) data = { ...data, items: data.ids.map((id) => pickups.map.get(id)?.p).filter(Boolean) }; fx.play('suck', data); return; }
      if (name === 'upgrade') return; // zeigt die Factory selbst, sobald sich lv ändert
      if (name === 'catch') { factory.catch(data.id, data.x, data.z); return; }
      if ((name === 'gun' || name === 'blow') && !data.to) { let to = null; if (name === 'blow' || data.e === 'b' || !data.e) { const r = factory.recs.get(data.id); if (r) to = { x: r.cx, y: r.h * 0.72, z: r.cz }; } else { const a = crew.find(data.id); if (a) to = { x: a.x, y: a.y + 1.5, z: a.z }; else if (data.id === crew.me) to = { x: camera.position.x, y: camera.position.y - 0.25, z: camera.position.z }; } if (!to) return; fx.play(name, { ...data, to, text: name === 'gun' && data.n ? '+' + fmt(data.n) : undefined }); return; }
      if (name === 'order' && data.x == null) { const s = factory.types.versand; if (data.ok && s) for (const r of s.recs) { fx.play('confetti', { x: r.cx, y: 1.6, z: r.cz, count: 90 }); fx.play('coins', { x: r.cx, y: 1.4, z: r.cz, count: 18, text: 'GELIEFERT!' }); } return; }
      if (name === 'funnel' && data.n && !data.text) {
        const bot = data.bid != null, me = !bot && data.pid === crew.me; if (bot) { if (time < botNext) return; botNext = time + 0.12; }
        let { x = 0, y = 1.4, z = 0 } = data; if (me) { camera.getWorldDirection(fwd); x = camera.position.x + fwd.x * 2.2; z = camera.position.z + fwd.z * 2.2; y = camera.position.y - 0.15; } else if (bot) { const q = factory.recs.get(data.bid); if (q) { x = q.cx; z = q.cz; y = q.h * 0.8; } }
        const s = '+' + fmt(data.n) + (data.time && !bot ? '  ' + data.time.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' s' : ''); fx.play('funnel', { x, y, z, text: s, count: bot ? 4 : me ? 7 : 14, color: bot ? '#fff6dc' : data.clean ? '#ffd23a' : '#ffb27a', size: bot ? 0.3 : me ? 0.2 : 0.34 }); return;
      }
      fx.play(name, data);
    },
    bubble(id, text) { const a = crew.find(id); if (a) a.say(text, time); },
    icon,
    update(dt, t) {
      dt = Math.min(dt, 0.1); time = t; if (vm.shown === 'sauger' && vm.hold && !vm.st && !vm.hidden) fx.sucking(crew.me, 0.12, vm.cone); factory.update(dt, t, belt || items.beltSpeed); items.update(dt, t); pickups.update(dt, t); crew.update(dt, t); gad.update(dt, t); ghost.update(t); showTarget(); fx.update(dt, t); vm.update(dt, t); if (vm.hidden) vm.g.visible = false;
    },
    /** nächster Treffer: {type,id,distance,x,y,z} */
    pickRay(rc) {
      const ray = rc.ray; let best = rc.far ?? Infinity, type = null, id = null; const test = (p, ty, i) => { if (!p) return; const d = p.distanceTo(ray.origin); if (d < best) { best = d; type = ty; id = i; } };
      for (const r of factory.recs.values()) { box.min.set(r.x + 0.06, 0, r.z + 0.06); box.max.set(r.x + r.s - 0.06, r.h, r.z + r.s - 0.06); test(ray.intersectBox(box, hit), 'building', r.id); }
      for (const o of pickups.list) { sph.center.set(o.p.x, (o.y ?? o.p.y) + 0.17, o.p.z); sph.radius = 0.3 + packOf(o.p.n || 1) * 0.05; test(ray.intersectSphere(sph, hit), 'pickup', o.id); }
      for (const m of [crew.pl, crew.np]) for (const a of m.values()) { box.min.set(a.x - S * 0.7, a.y, a.z - S * 0.7); box.max.set(a.x + S * 0.7, a.y + 1.8, a.z + S * 0.7); test(ray.intersectBox(box, hit), 'player', a.id); }
      if (!type) return null; ray.at(best, hit); return { type, id, distance: best, x: hit.x, y: hit.y, z: hit.z };
    },
    dispose() { factory.dispose(); items.dispose(); pickups.dispose(); crew.dispose(); hl.dispose(); board.dispose(); gad.dispose(); if (kiosk) { root.remove(kiosk); kiosk.geometry.dispose(); } fx.dispose(); vm.dispose(); scene.remove(root); },
  };
}
