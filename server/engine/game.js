// Autoritative Spielsimulation. Ohne Timer und Netzwerk, deterministisch (eigener RNG).
// Zwei Uhren: `rt` = Echtzeit (Trichterzeit, Kater, Events, Spielzeit); Fabrik/Spawns/NPCs laufen mit `speed`.
import { ACTS, CREW, BUILDINGS, DRINKS, ITEMS, EVENTS, FIXTURES, GIMMICKS, TRUHEN, GRILL, REGIE, planMinute, BUFFS, TICK_HZ, WATER_Y, CABIN, FREE, HULL, ORDERS, PONTON, THIRST, TOOLS, WURST, ITEM_KINDS, TIERS, buildPrice, canUpgrade, footprint, makeDeck, maxTier, pontonError, tierName, tierOpen } from '../../shared/defs.js';
import { computeStats, withPerk, nodeCost } from '../../shared/stats.js';
import { SHOP, shopAct, shopCost } from '../../shared/shop.js';
import { TREE } from './tree.js';
import { upgradeSave } from './altstand.js';
import { makeOffers } from './orders.js';
import { createFactory, makeBuilding, dumpBuilding } from './factory.js';

const BEER = new Set(DRINKS);
const TOL = 2.5;                 // Nachsicht bei Reichweiten (Latenz)
const PFAND = 0.25;
const RATE_TAU = 10;             // Glättung der automatischen Rate in s
const MILESTONES = [3.5, 3, 2.5, 2, 1.5, 1, 0.75, 0.5];
const KATER = 60, KATER_MULT = 1.3, FIRST_EVENT = 360;
const ANIMS = new Set(['idle', 'walk', 'swim', 'drink', 'carry']);
const NPC_ORDER = ['richard', ...CREW.map((c) => c.id).filter((c) => c !== 'richard')];
const crewById = new Map(CREW.map((c) => [c.id, c]));
const fixture = (id) => FIXTURES.find((f) => f.id === id);
const fin = Number.isFinite;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;
const pick = (o, ...k) => Object.fromEntries(k.map((i) => [i, o[i]]));
const SYNC_SECONDS = 180, SYNC_FLOOR = 50; // Synchron-Deckel je Spieler: Sekunden Automatik, mindestens so viele Trichter
const TREBER_PER_BEER = 0.6;     // so viel Treber je (Bier / brewBatch) macht alle satt
const DROP_MAX = 400;            // so viel Abgelegtes darf herumliegen
const BUOY_PULL = 3;             // s bis der Schwarm an der Boje ist
const HAND_RATE = 8;             // Griffe je Sekunde
const NEAR = 12;                 // Streuradius der Dosen um Spieler und Helfer auf großen Decks
const SWARM = [4, 12], DRIFT = 0.15, DRIFT_EVERY = 3; // Dosen je Schwarm, m/s, s zwischen zwei Rucken (hält die Nachrichten klein)
const SIXPACK = 0.05, CRATE = 0.012; // Anteil Gebinde an den Funden, n × 6 bzw. × 20
const KORB_WALK = 25;            // so weit tragen Helfer Dosen zum Korb
const RICHARD = ['Dosenbier saufn!', 'Nu, rein mit dem Zeuch!', 'Das geht noch schneller, mei Gudster!'];

export function createGame({ seed = 1, save = null, nodes = TREE, shop = SHOP } = {}) {
  if (typeof save === 'string') save = JSON.parse(save);
  const all = [...nodes, ...shop], itemById = new Map(shop.map((n) => [n.id, n]));
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const state = {
    v: 4, rng: seed >>> 0, tick: 0, rt: 0, nextId: 1, act: 1, total: 0, points: 0, pfand: 0, legends: 0, levels: {}, shop: {},
    thirst: { kind: null, left: 0, next: null }, sat: 0, wurst: 0, buoys: [], drones: [], swarms: [], pontons: [], pontonPaid: [], pontonCredit: [], megaEnd: -1, megaAt: -1,
    buildings: [], flow: Object.fromEntries(ITEM_KINDS.map((k) => [k, [0, 0]])), peak: Object.fromEntries(ITEM_KINDS.map((k) => [k, 0])), orders: { offers: [], active: null, next: 0 }, pickups: new Map(), players: new Map(), npcs: [], records: {}, miles: {},
    event: null, nextEvent: FIRST_EVENT, katerEnd: 0, won: false, speed: 1, truhen: [], regie: true, boost: 1, regieAt: 0, spawn: 0, rate: 0, raw: 0, pps: 0,
  };
  let base = null, unlock = null, deckN = 0, waterN = 0, dropN = 0, accF = 0, accP = 0, accN = 0, accW = 0, orderAt = -1, shown = null; // shown = ruhige Rate für die Anzeige
  const gim = { cd: new Map(), buff: new Map(), seat: new Map(), fish: new Map(), grill: null, song: 0, post: -1e9 }; // Bordquatsch, wird nicht gespeichert
  let queue = [], lastM = new Map();
  let ent = { add: new Map(), del: new Map(), upd: new Map() };

  const fac = createFactory(state, {
    funnel(m, k, n) {
      const g = n * m.def.funnel * base.funnelMult * (1 + base.wurstMax * state.sat), f = g * thF(k);
      state.total += f; accF += f; accN += n;
      const p = g * q(k) * base.pointMult * thP(k); state.points += p; accP += p;
      m.fxN += f;
      if (state.rt - m.fxAt >= 0.5) { const h = m.def.size / 2; fx({ k: 'funnel', bid: m.id, x: m.x + h, y: 1.5, z: m.z + h, n: r2(m.fxN) }); m.fxAt = state.rt; m.fxN = 0; }
    },
    pfand(n) { state.pfand += n * PFAND * base.pfandMult; },
    wurst(n) { accW += n; },
    room() { const a = state.orders.active; return !!a && a.got < a.n; },
    booked(n) { state.orders.active.got += n; },
    ship(n) { const a = state.orders.active; if (a) a.done += n; },
  });

  // ---- Helfer
  function rnd() { // mulberry32
    let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const q = (k) => base[ITEMS[k].stat];
  const thirsty = (k) => state.act >= THIRST.act && state.thirst.kind === k;
  const thF = (k) => (thirsty(k) ? THIRST.funnel : 1), thP = (k) => (thirsty(k) ? THIRST.points * base.thirstMult : 1);
  // ---- Deckfläche: einmal berechnet, danach nur Nachschlagen im Raster
  const { GX, GZ, W: GW, H: GH } = fac, land = new Uint8Array(GW * GH);
  let D = null, openCells = [], edges = [];
  const hull = (x, z, m = 0) => x > HULL.x0 - m && x < HULL.x1 + m && z > HULL.z0 - m && z < HULL.z1 + m;
  const isLand = (x, z) => { x = Math.floor(x) + GX; z = Math.floor(z) + GZ; return x >= 0 && z >= 0 && x < GW && z < GH && land[z * GW + x] === 1; };
  const reserved = (x, z) => z >= 0 && z < 1 && x >= HULL.x0 && x < HULL.x1; // Gang vor der Kajüte
  const open = (x, z) => isLand(x, z) && !reserved(x, z);
  const nearLand = (x, z, m) => isLand(x, z) || isLand(x - m, z) || isLand(x + m, z) || isLand(x, z - m) || isLand(x, z + m);
  const wet = (x, z, m = 0.6) => !nearLand(x, z, m) && !hull(x, z, m);
  function newDeck() {
    D = makeDeck(state.act, state.pontons); land.fill(0); openCells = []; edges = [];
    const b = D.bounds;
    for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) if (D.has(x, z)) { land[(z + GZ) * GW + x + GX] = 1; if (!reserved(x, z)) openCells.push([x, z]); }
    for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) if (isLand(x, z)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!isLand(x + dx, z + dz) && !hull(x + dx + 0.5, z + dz + 0.5)) edges.push([x + 0.5 + dx / 2, z + 0.5 + dz / 2, dx, dz]);
  }
  const deckMsg = () => ({ t: 'deck', pontons: state.pontons.map((p) => [...p]), free: state.pontonCredit.length });
  /** Neue Fläche: überwachsene Pontons gutschreiben, Schwimmendes und Liegendes richtig einsortieren. */
  function reshape() {
    const r = ACTS[state.act - 1].deck, S = PONTON.size;
    for (let i = state.pontons.length - 1; i >= 0; i--) { const [x, z] = state.pontons[i]; if (x >= r.x0 && x + S <= r.x1 && z >= r.z0 && z + S <= r.z1) { state.pontons.splice(i, 1); state.pontonCredit.push(state.pontonPaid.splice(i, 1)[0]); } }
    newDeck(); relocate((c) => c.w && nearLand(c.x, c.z, 0.5));
    for (const c of state.pickups.values()) if (!c.w && !isLand(c.x, c.z)) { setWater(c, 1); entUpd('p', c); }
    for (const n of state.npcs) { unclaim(n); n.korb = 0; if (!isLand(n.x, n.z)) { n.x = 0; n.z = 1.5; } }
    send(null, deckMsg());
  }
  const katerLeft = () => Math.max(0, state.katerEnd - state.rt);
  function send(to, msg) { if (queue.length > 20000) queue = queue.filter((e) => e.msg.t !== 'fx').slice(-10000); queue.push({ to, msg }); }
  const fx = (o, to = null) => send(to, { t: 'fx', ...o });
  const error = (pid, msg) => fx({ k: 'error', msg }, pid);
  const PUB = {
    b: (o) => pick(o, 'id', 'b', 'x', 'z', 'r', 'lv', ...(o.k !== undefined ? ['k'] : [])), p: (o) => pick(o, 'id', 'x', 'y', 'z', 'n', 'w', 'k', 'g'),
    t: (o) => ({ id: o.id, tool: o.tool, x: r2(o.x), z: r2(o.z), ...(o.tool === 'boje' ? { left: r2(Math.max(0, o.end - state.rt)) } : { pid: o.pid }) }),
    pl: (o) => ({ id: o.id, crew: o.crew, name: crewById.get(o.crew).name, on: o.on }), n: (o) => pick(o, 'id', 'crew'),
  };
  const key = (e, id) => e + id;
  function entAdd(e, o) { ent.add.set(key(e, o.id), { e, ...PUB[e](o) }); }
  function entUpd(e, o) { const k = key(e, o.id); (ent.add.has(k) ? ent.add : ent.upd).set(k, { e, ...PUB[e](o) }); }
  function entDel(e, id) { const k = key(e, id); ent.upd.delete(k); if (!ent.add.delete(k)) ent.del.set(k, [e, id]); }
  /** Kisteninhalt für die Anzeige. Leer erst nach 1 s, sonst flackert eine Kiste im Durchlauf. */
  function showStores() {
    for (const o of fac.machines()) {
      if (!o.store || o.mixed) continue; const k = o.out.length ? o.out[0].k : null;
      if (k === o.k) o.emptyAt = undefined; else if (k || state.rt - (o.emptyAt ??= state.rt) >= 1) { o.k = k; o.emptyAt = undefined; entUpd('b', o); }
    }
  }
  function flushEnt() {
    showStores();
    for (const p of state.players.values()) if (p.sucked) { fx({ k: 'suck', pid: p.id, ids: p.sucked }); p.sucked = null; } // vor dem Löschen, damit der Client die Dosen noch kennt
    if (!ent.add.size && !ent.del.size && !ent.upd.size) return;
    send(null, { t: 'ent', add: [...ent.add.values()], del: [...ent.del.values()], upd: [...ent.upd.values()] });
    ent = { add: new Map(), del: new Map(), upd: new Map() };
  }
  function sendYou(p) { send(p.id, { t: 'you', carry: p.carry.map((c) => ({ k: c.k, n: c.n })), combo: p.combo, tank: (p.tank || []).map((c) => ({ k: c.k, n: c.n })), cd: Object.fromEntries(Object.entries(p.cd || {}).map(([k, t]) => [k, r2(t - state.rt)]).filter((e) => e[1] > 0)), buffs: Object.fromEntries([...Object.keys(BUFFS), 'mega'].map((k) => [k, r2(buffLeft(p, k))]).filter((e) => e[1] > 0)) }); }
  const buffLeft = (p, k) => Math.max(0, (gim.buff.get(p.id + k) || 0) - state.rt);
  function giveBuff(p, k, dur = BUFFS[k].dur) { if (k === 'wurst') dur *= crewById.get(p.crew).eats || 1; gim.buff.set(p.id + k, state.rt + dur); sendYou(p); }
  const online = () => [...state.players.values()].filter((p) => p.on);

  function restat() {
    ({ stats: base, unlock } = computeStats({ ...state.levels, ...state.shop }, all)); for (const b of FREE) unlock.add(b);
    base.pointMult *= state.boost; base.pfandMult *= state.boost;
    base.funnelMult *= 1 + Math.max(0, state.boost - 1.8) * 2; // Regie, Notnagel: weit abgeschlagen zählt auch jeder Automatentrichter mehr
    for (const p of state.players.values()) p.stats = withPerk(base, crewById.get(p.crew).perk);
    fac.refresh(base);
  }

  // ---- Fundstücke
  // Ab Akt 3 ist das Deck zu groß zum Absuchen: Dosen landen im Umkreis von Spielern und Helfern.
  const catchers = () => fac.machines().filter((o) => o.mixed && o.tier.catch); // Fangkörbe sollen auch ohne Spieler daneben etwas fangen
  function anchor() {
    if (state.act < 3) return null;
    const k = catchers(); if (k.length && rnd() < 0.4) { const o = k[Math.floor(rnd() * k.length)]; return { x: o.x + 1, z: o.z + 1 }; }
    const on = online(), n = on.length + state.npcs.length; if (!n) return null;
    const i = Math.floor(rnd() * n); return i < on.length ? on[i] : state.npcs[i - on.length];
  }
  function deckSpot() {
    const c = anchor(); let x, z;
    for (let i = 0; i < 25; i++) {
      if (c && i < 16) {
        const a = rnd() * Math.PI * 2, r = 1.5 + NEAR * Math.sqrt(rnd()); x = c.x + Math.cos(a) * r; z = c.z + Math.sin(a) * r;
      } else { const o = openCells[Math.floor(rnd() * openCells.length)]; x = o[0] + 0.1 + rnd() * 0.8; z = o[1] + 0.1 + rnd() * 0.8; }
      if (open(x, z) && !fac.at(Math.floor(x), Math.floor(z))) return [x, z];
    }
    return null;
  }
  /** Vor einer Bordkante, nah am Boot häufiger, höchstens 20 m draußen */
  function waterSpot() {
    const c = anchor(), any = () => edges[Math.floor(rnd() * edges.length)];
    for (let i = 0; i < 25; i++) {
      let e = any(); if (c && rnd() < 0.7) for (let j = 0; j < 8; j++) { const o = any(); if (Math.hypot(o[0] - c.x, o[1] - c.z) < Math.hypot(e[0] - c.x, e[1] - c.z)) e = o; }
      const m = 1.5 + 18.5 * rnd() ** 1.6, l = (rnd() - 0.5) * 6, x = e[0] + e[2] * m + e[3] * l, z = e[1] + e[3] * m + e[2] * l;
      if (wet(x, z)) return [x, z];
    }
    return null;
  }
  // f: aus dem See (floatValue), d: abgelegt, verfällt nicht, g: 0 Dose 1 Sixpack 2 Kiste, s: Schwarm
  function putCan([x, z], w, s = 0) {
    const o = rnd(), g = o < CRATE ? 2 : o < CRATE + SIXPACK ? 1 : 0;
    const p = { id: state.nextId++, x: r2(x), y: w ? WATER_Y : 0, z: r2(z), n: base.canSize * [1, 6, 20][g], w, claim: 0, k: 'cold', f: w, d: 0, g, s };
    state.pickups.set(p.id, p); if (w) waterN++; else deckN++; entAdd('p', p);
  }
  function addPickup(w) { const o = w ? waterSpot() : deckSpot(); if (o) putCan(o, w); return !!o; }
  /** Schwarm treibender Dosen, gibt die Anzahl zurück */
  function addSwarm(size) {
    const o = waterSpot(); if (!o) return 0;
    const a = rnd() * Math.PI * 2, S = { id: state.nextId++, vx: Math.cos(a) * DRIFT, vz: Math.sin(a) * DRIFT, x: 0, z: 0 }; let n = 0;
    for (let i = 0; i < size; i++) { const b = rnd() * Math.PI * 2, r = 1.3 * Math.sqrt(rnd()), p = [o[0] + Math.cos(b) * r, o[1] + Math.sin(b) * r]; if (wet(p[0], p[1], 0.4)) { putCan(p, 1, S.id); n++; } }
    if (n) state.swarms.push(S); return n;
  }
  /** Je Aufruf rückt ein Sechstel der Schwärme ein Stück weiter; nach 4 m oder am Rumpf wird gewendet. */
  function drift(turn) {
    const go = new Map(), size = new Map(); for (const S of state.swarms) { size.set(S.id, 0); if (S.id % 6 === turn) go.set(S.id, { S, list: [], ok: true }); }
    for (const c of state.pickups.values()) if (c.s) {
      if (!size.has(c.s)) { c.s = 0; continue; } size.set(c.s, 1);
      const o = go.get(c.s); if (o) { o.list.push(c); if (!wet(c.x + o.S.vx * DRIFT_EVERY, c.z + o.S.vz * DRIFT_EVERY, 0.4)) o.ok = false; }
    }
    state.swarms = state.swarms.filter((S) => size.get(S.id));
    for (const { S, list, ok } of go.values()) {
      const dx = S.vx * DRIFT_EVERY, dz = S.vz * DRIFT_EVERY;
      if (!ok || Math.hypot(S.x + dx, S.z + dz) > 4) { S.vx = -S.vx; S.vz = -S.vz; continue; }
      S.x += dx; S.z += dz; for (const c of list) { c.x = r2(c.x + dx); c.z = r2(c.z + dz); entUpd('p', c); }
    }
  }
  function delPickup(p) { state.pickups.delete(p.id); if (p.d) dropN--; else if (p.w) waterN--; else deckN--; entDel('p', p.id); }
  const worth = (c) => c.n * (c.f ? base.floatValue : 1);
  /** Nächster freier Fleck auf dem Deck */
  function freeSpot(x, z) {
    for (let r = 0; r < 90; r += 0.5) for (let i = 0, n = Math.max(1, Math.ceil(r * 8)); i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = r2(x + Math.cos(a) * r), pz = r2(z + Math.sin(a) * r);
      if (open(px, pz) && !fac.at(Math.floor(px), Math.floor(pz))) return [px, pz];
    }
    return [r2(clamp(x, CABIN.x0, CABIN.x1)), 0.8]; // alles zugebaut: der Gang vor der Kajüte bleibt immer frei
  }
  /** Ware ablegen: verfällt nicht, zählt nicht in die Obergrenze, bekommt keinen See-Bonus. */
  function drop(k, n, x, z) {
    const w = nearLand(x, z, 0.3) || hull(x, z) ? 0 : 1;
    if (!w) [x, z] = freeSpot(x, z);
    const p = { id: state.nextId++, x: r2(x), y: w ? WATER_Y : 0, z: r2(z), n, w, claim: 0, k, f: 0, d: 1, g: 0, s: 0 };
    state.pickups.set(p.id, p); dropN++; entAdd('p', p);
  }
  /** Liegengebliebenes weitab von allen räumt der Wind weg, sonst verstopft es die Obergrenze. */
  function sweep() {
    const who = [...online(), ...state.npcs, ...catchers()]; if (!who.length) return;
    for (const p of [...state.pickups.values()]) { const r = p.w ? 45 : NEAR + 8; if (!p.d && !p.claim && who.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > r)) delPickup(p); }
  }
  function spawnStep(dt) {
    if (state.act >= 3 && state.tick % 10 === 0) sweep();
    if (state.tick % 5 === 0) drift((state.tick / 5) % 6);
    const rain = state.event?.type === 'richard';
    const half = Math.max(1, Math.floor((base.spawnMax * (rain ? 1.5 : 1)) / 2));
    if (deckN >= half && waterN >= half) { state.spawn = 0; return; }
    state.spawn += dt * base.spawnRate * (rain ? 6 : 1);
    while (state.spawn >= 1) {
      let w = rnd() < (rain ? 0.2 : 0.5) ? 1 : 0;
      if (w ? waterN >= half : deckN >= half) w = 1 - w;
      if (w ? waterN >= half : deckN >= half) break;
      if (w) state.spawn -= Math.max(1, addSwarm(Math.min(half - waterN, SWARM[0] + Math.floor(rnd() * (SWARM[1] - SWARM[0] + 1)))));
      else { state.spawn--; addPickup(0); }
    }
  }
  /** Dosen unter Neubauten bzw. unter dem gewachsenen Deck umsetzen. */
  function relocate(hit) { for (const p of [...state.pickups.values()]) if (hit(p)) { delPickup(p); if (p.d) drop(p.k, p.n, p.x, p.z); else addPickup(p.w) || addPickup(1); } }

  // ---- Spieler
  const slots = (p) => p.carry.reduce((a, c) => a + (c.k !== 'empty'), 0);
  const cap = (p) => Math.max(1, Math.floor(p.stats.carryCap + 1e-6));
  function give(p, k, n, f) {
    if (k === 'empty') { const e = p.carry.find((c) => c.k === 'empty'); if (e) e.n += n; else p.carry.push({ k, n }); return true; }
    if (slots(p) >= cap(p)) return false;
    p.carry.push(f ? { k, n, f: 1 } : { k, n }); return true;
  }
  const owns = (id) => id === 'hand' || unlock.has('tool:' + id);
  const tankCap = (p) => (owns('sauger') ? Math.floor(p.stats.suckTank + 1e-6) : 0);
  function giveTank(p, k, n, f) { if (k === 'empty') return give(p, k, n); if (p.tank.length >= tankCap(p)) return false; p.tank.push(f ? { k, n, f: 1 } : { k, n }); return true; }
  const giveAny = (p, k, n, f) => give(p, k, n, f) || giveTank(p, k, n, f);
  const fresh = (c) => (c.d ? 0 : 1); // direkt aufgelesen: der Dosenkorb kühlt sie vor (TIERS.korb.chill). Abgelegtes und Fabrikware nicht, sonst ginge es im Kreis.
  const hasBeer = (p) => p.carry.some((c) => BEER.has(c.k)) || p.tank.some((c) => BEER.has(c.k));
  /** Nächstes Bier: erst Hände, dann Kanister */
  function sip(p) { for (const l of [p.carry, p.tank]) { const i = l.findIndex((c) => BEER.has(c.k)); if (i >= 0) return l.splice(i, 1)[0]; } return null; }
  /** Abklingzeit je Spieler in Echtzeit, 0,15 s Nachsicht für Netzlaufzeit. true = darf. */
  function cool(p, key, sec) { if (state.rt < (p.cd[key] || 0) - Math.min(0.15, sec * 0.15)) return false; p.cd[key] = state.rt + sec; return true; }
  /** Dauerfeuer als Eimer: rate je Sekunde, höchstens burst auf Vorrat. */
  function tokens(p, key, rate, burst) { const b = (p.bk[key] ||= [burst, state.rt]); b[0] = Math.min(burst, b[0] + (state.rt - b[1]) * rate); b[1] = state.rt; return b; }
  function soft(p, msg) { if ((p.softAt ?? -9) + 1.5 > state.rt) return; p.softAt = state.rt; error(p.id, msg); }
  /** Alle Fundstücke im Umkreis, nächste zuerst, bis nichts mehr passt */
  function grab(p, x, z, rad) {
    const hit = []; let n = 0; for (const c of state.pickups.values()) { const d = Math.hypot(c.x - x, c.z - z); if (d <= rad) hit.push([d, c]); }
    for (const [, c] of hit.sort((a, b) => a[0] - b[0])) if (giveAny(p, c.k, worth(c), fresh(c))) { delPickup(c); n++; }
    if (n) sendYou(p); return n;
  }
  /** Ware aus einer Liste in Maschine, Kiste oder Steg. Der Steg nimmt nur, was der Auftrag noch braucht. */
  function stow(o, list, max = Infinity) {
    let c = 0;
    for (let i = 0; i < list.length && c < max;) {
      const e = list[i], a = o.pier && state.orders.active, rest = a ? a.n - a.got : Infinity;
      if (rest > 0 && e.n > rest) { if (fac.accept(o, e.k, rest)) { e.n -= rest; c++; } i++; } else if (fac.accept(o, e.k, e.n, e.f)) { list.splice(i, 1); c++; } else i++;
    }
    return c;
  }
  function join(crewId, token) {
    game.joinError = null;
    const c = typeof crewId === 'string' && crewById.get(crewId);
    if (!c) { game.joinError = 'Den kennt hier keiner.'; return null; }
    token = typeof token === 'string' ? token.slice(0, 100) : '';
    let p = null, old = null;
    for (const o of state.players.values()) { if (o.crew === crewId) p = o; else if (token && o.token === token) old = o; }
    if (p && p.on && !(token && p.token === token)) { game.joinError = `${c.name} ist schon an Bord. Nimm wen anders.`; return null; }
    if (!p) {
      p = { id: state.nextId++, crew: crewId, token, on: true, x: 0, y: 0, z: 2.5, yaw: 0, pitch: 0, a: 'idle', carry: [], tank: [], cd: {}, bk: {}, tool: 0, combo: 1, drink: null, stats: null };
      state.players.set(p.id, p); entAdd('pl', p);
    } else { p.on = true; p.token = token; entUpd('pl', p); }
    if (old) { // gleiche Person, andere Figur: Gepäck mitnehmen
      for (const c of old.carry) if (c.k === 'empty') give(p, c.k, c.n); else p.carry.push(c);
      p.tank.push(...old.tank); homeDrones(old.id); state.players.delete(old.id); entDel('pl', old.id);
    }
    p.drink = null; p.a = 'idle';
    p.stats = withPerk(base, c.perk);
    syncNpcs(); flushEnt(); lastM.clear();
    send(p.id, { t: 'welcome', you: p.id, state: full(p.id) });
    sendYou(p); if (state.act >= ORDERS.act) sendOrders(p.id);
    return p.id;
  }
  function leave(pid) {
    const p = state.players.get(pid); if (!p || !p.on) return;
    homeDrones(p.id); p.on = false; p.drink = null; p.a = 'idle'; gim.seat.delete(p.id); gim.fish.delete(p.id); entUpd('pl', p); syncNpcs();
  }

  // Belohnungsbasis: eine Minute Automatik, anfangs ein Festbetrag je Akt
  const reward = () => Math.max(15 * 6 ** (state.act - 1), 60 * state.pps) * base.eventReward;
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) <= r + TOL;
  function distB(p, m) { const s = m.def.size; return Math.hypot(p.x - clamp(p.x, m.x, m.x + s), p.z - clamp(p.z, m.z, m.z + s)); }
  const nearB = (p, m) => distB(p, m) <= p.stats.reach + TOL;
  function sipFor(p, m) { for (const l of [p.carry, p.tank]) { const i = l.findIndex((c) => BEER.has(c.k) && m.takes[c.k]); if (i >= 0) return l.splice(i, 1)[0]; } return null; }
  /** Gemeinsame Regeln für Skilltree und Kiosk */
  function purchase(p, n, have, cur, act, cost) {
    const l = have[n.id] || 0, has = (r) => have[r] > 0, req = n.req || [], bad = (t) => { error(p.id, t); return false; };
    if (l >= (n.max || 1)) return bad('Schon voll ausgebaut.');
    if (state.act < act(n, l)) return bad(`Gibt es erst ab ${ACTS[act(n, l) - 1].name}.`);
    if (req.length && !(n.any ? req.some(has) : req.every(has))) return bad('Da fehlt noch was davor.');
    const c = cost(n, l); if (state[cur] < c) return bad({ points: 'Zu wenig Punkte.', pfand: 'Zu wenig Pfand.', legends: 'Zu wenig Legenden.' }[cur]);
    state[cur] -= c; have[n.id] = l + 1; return true;
  }
  const sendLevels = (by, node) => send(null, { t: 'levels', levels: { ...state.levels }, shop: { ...state.shop }, by, node });
  const nearFix = (p, id) => { const f = fixture(id); return near(p, f.x, f.z, p.stats.reach); };
  const byId = (id) => state.buildings.find((m) => m.id === id);
  const price = (b) => buildPrice(b, fac.info.counts[b] || 0, base.buildCost);
  /** null oder deutscher Ablehnungsgrund */
  function canPlace(b, x, z) {
    const def = BUILDINGS[b];
    if (!unlock.has(b)) return 'Den Bauplan gibt es im Kiosk.';
    if (def.act > state.act) return `Gibt es erst ab ${ACTS[def.act - 1].name}.`;
    const cells = footprint(b, x, z);
    if (!cells.every(([cx, cz]) => isLand(cx, cz))) return 'Passt nicht aufs Deck.';
    if (cells.some(([cx, cz]) => reserved(cx, cz))) return 'Der Gang vor der Kajüte bleibt frei.';
    return cells.some(([cx, cz]) => fac.at(cx, cz)) ? 'Da steht schon was.' : null;
  }
  function changed() { fac.rebuild(); }
  /** Aufpreis von Stufe `from` auf `to`, bezogen auf den aktuellen Neupreis */
  const tierPrice = (b, from, to) => { let u = 0; for (let l = from; l < to; l++) u += TIERS[b][l].up; return price(b) * u; };
  /** Preis der nächsten Ausbaustufe oder null */
  function upgradePrice(id) { const o = byId(id); return o && o.lv < maxTier(o.b) ? tierPrice(o.b, o.lv, o.lv + 1) : null; }
  /** Bezahlen und auf Stufe lv heben. Die Kasse entscheidet, sonst wurde alles geprüft. */
  function raise(p, o, lv) {
    if (!tierOpen(state.shop, o.b, lv)) { error(p.id, `${tierName(o.b, lv)} gibt es im Kiosk.`); return false; }
    const c = tierPrice(o.b, o.lv, lv); if (state.pfand < c) { error(p.id, 'Zu wenig Pfand.'); return false; }
    state.pfand -= c; o.paid += c; o.lv = lv; return true;
  }
  // ---- Pontons
  const pontonPrice = () => (state.pontonCredit.length ? 0 : Math.ceil(PONTON.cost * PONTON.growth ** state.pontons.length * base.buildCost));
  /** Hängt ohne Ponton `skip` noch alles am Deck? */
  function linked(skip) {
    const S = PONTON.size, r = ACTS[state.act - 1].deck, rest = state.pontons.filter((_, i) => i !== skip);
    const touch = (a, b) => { const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0); return (ox >= 0 && oz >= PONTON.grid) || (oz >= 0 && ox >= PONTON.grid); };
    const box = ([x, z]) => ({ x0: x, x1: x + S, z0: z, z1: z + S }), todo = rest.map(box); let front = [r];
    while (front.length) { const f = front.pop(); for (let i = todo.length - 1; i >= 0; i--) if (touch(f, todo[i])) front.push(todo.splice(i, 1)[0]); }
    return !todo.length;
  }
  const cell = (m) => Number.isInteger(m.x) && Number.isInteger(m.z);

  const HANDLERS = {
    ponton(p, m) {
      if (!cell(m)) return; const S = PONTON.size;
      if (m.remove === true) {
        const i = state.pontons.findIndex(([x, z]) => m.x >= x && m.x < x + S && m.z >= z && m.z < z + S); if (i < 0) return error(p.id, 'Hier liegt kein Ponton.');
        const [x, z] = state.pontons[i], r = ACTS[state.act - 1].deck, base = (a, b) => a >= r.x0 && a < r.x1 && b >= r.z0 && b < r.z1;
        for (let a = x; a < x + S; a++) for (let b = z; b < z + S; b++) if (!base(a, b) && fac.at(a, b)) return error(p.id, 'Erst abräumen, da steht noch was drauf.');
        if (!linked(i)) return error(p.id, 'Dann treibt der Rest davon.');
        state.pontons.splice(i, 1); state.pfand += state.pontonPaid.splice(i, 1)[0]; return reshape();
      }
      const no = pontonError(state.act, state.pontons, m.x, m.z); if (no) return error(p.id, no);
      const c = pontonPrice(); if (state.pfand < c) return error(p.id, 'Zu wenig Pfand.');
      state.pfand -= c; state.pontons.push([m.x, m.z]); state.pontonPaid.push(state.pontonCredit.length ? state.pontonCredit.pop() : c); reshape();
    },
    pos(p, m) {
      if (!Array.isArray(m.p) || m.p.length < 3 || ![m.p[0], m.p[1], m.p[2]].every(fin)) return;
      const d = D.bounds;
      p.x = clamp(m.p[0], d.x0 - 40, d.x1 + 40); p.y = clamp(m.p[1], -15, 60); p.z = clamp(m.p[2], Math.min(HULL.z0, d.z0) - 40, d.z1 + 40);
      if (fin(m.yaw)) p.yaw = m.yaw % (Math.PI * 2); if (fin(m.pitch)) p.pitch = clamp(m.pitch, -2, 2);
      if (ANIMS.has(m.a)) p.a = m.a;
      const i = typeof m.tool === 'string' ? TOOLS.findIndex((t) => t.id === m.tool) : m.tool; if (Number.isInteger(i) && TOOLS[i]) p.tool = owns(TOOLS[i].id) ? i : 0;
    },
    pick(p, m) {
      if (!Array.isArray(m.ids)) return;
      const S = p.stats, suck = m.suck === true; if (suck && !owns('sauger')) return error(p.id, 'Den Sauger gibt es im Kiosk.');
      const b = suck ? tokens(p, 'suck', S.suckRate * 1.2, S.suckRate * 0.5 + 2) : tokens(p, 'hand', HAND_RATE, 6), range = suck ? S.suckRange : S.reach + S.pickRadius;
      let n = 0, full = false;
      const take = (c) => { if (!(suck ? giveTank : give)(p, c.k, worth(c), fresh(c))) { full = true; return false; } if (suck) (p.sucked ||= []).push(c.id); delPickup(c); n++; return true; };
      for (const id of m.ids.slice(0, 64)) {
        if (b[0] < 1) break;
        const c = state.pickups.get(id); if (!c || Math.hypot(c.x - p.x, c.z - p.z) > range + TOL) continue;
        b[0]--; if (!take(c)) break;
        if (!suck && S.pickRadius > 0) for (const o of [...state.pickups.values()]) if (o.w === c.w && Math.hypot(o.x - c.x, o.z - c.z) <= S.pickRadius && !take(o)) break;
        if (full) break;
      }
      if (n) sendYou(p); if (full && !n) soft(p, suck ? 'Kanister voll.' : 'Hände voll. Erst trichtern.');
    },
    net(p, m) {
      const S = p.stats; if (!fin(m.x) || !fin(m.z)) return;
      if (!owns('kescher')) return error(p.id, 'Den Kescher gibt es im Kiosk.');
      if (Math.hypot(m.x - p.x, m.z - p.z) > S.netReach + TOL || !cool(p, 'kescher', S.netCd)) return;
      fx({ k: 'net', pid: p.id, x: r2(m.x), z: r2(m.z), n: grab(p, m.x, m.z, S.netRadius) });
    },
    harpoon(p, m) {
      const S = p.stats; if (!fin(m.x) || !fin(m.z)) return;
      if (!owns('harpune')) return error(p.id, 'Das Harpunennetz gibt es im Kiosk.');
      if (Math.hypot(m.x - p.x, m.z - p.z) > S.harpRange + TOL) return error(p.id, 'Zu weit für das Netz.');
      if (slots(p) >= cap(p) && p.tank.length >= tankCap(p)) return soft(p, 'Hände voll. Erst trichtern.');
      if (!cool(p, 'harpune', S.harpCd)) return;
      const n = grab(p, m.x, m.z, S.harpRadius); fx({ k: 'harpoon', pid: p.id, x: r2(m.x), z: r2(m.z), n }); if (!n) sendYou(p);
    },
    blow(p, m) {
      const o = byId(m.id); if (!o || !(o.store || o.machine) || !owns('sauger') || !p.tank.length) return;
      if (distB(p, o) > p.stats.suckRange + TOL) return soft(p, 'Zu weit weg.');
      const b = tokens(p, 'blow', p.stats.suckRate, Math.max(1, p.stats.suckRate * 0.5)), n = stow(o, p.tank, Math.floor(b[0]));
      b[0] -= n; if (n) sendYou(p); else if (b[0] >= 1) soft(p, p.tank.some((c) => o.takes[c.k]) ? 'Voll.' : 'Das passt da nicht rein.');
    },
    mega(p) {
      const S = p.stats; if (!owns('megafon')) return error(p.id, 'Das Megafon gibt es im Kiosk.');
      if (state.rt < state.megaAt - 0.15) return soft(p, `Heiser. Noch ${Math.ceil(state.megaAt - state.rt)} s.`);
      state.megaAt = state.rt + S.megaCd; state.megaEnd = state.rt + S.megaDur;
      for (const o of online()) if (Math.hypot(o.x - p.x, o.z - p.z) <= 12) giveBuff(o, 'mega', S.megaDur);
      fx({ k: 'mega', pid: p.id, x: r2(p.x), z: r2(p.z), dur: S.megaDur, cd: S.megaCd });
    },
    gun(p, m) {
      const S = p.stats; if (!owns('pistole')) return error(p.id, 'Die Zapfpistole gibt es im Kiosk.');
      let x, z, mult = 1, o = null;
      if (m.e === 'b') { o = byId(m.id); if (!o || !o.def.funnel) return; x = clamp(p.x, o.x, o.x + o.def.size); z = clamp(p.z, o.z, o.z + o.def.size); mult = o.def.funnel; }
      else { o = m.e === 'pl' ? state.players.get(m.id) : m.e === 'n' ? state.npcs.find((n) => n.id === m.id) : null; if (!o || o === p || (m.e === 'pl' && !o.on)) return; x = o.x; z = o.z; }
      if (Math.hypot(x - p.x, z - p.z) > S.gunRange + TOL) return;
      const b = tokens(p, 'gun', S.gunRate * 1.05, 2); if (b[0] < 1) return;
      const c = m.e === 'b' ? sipFor(p, o) : sip(p); if (!c) return soft(p, hasBeer(p) ? 'Das nimmt die Maschine nicht.' : 'Leer. Ohne Bier kein Schuss.');
      b[0]--; const f = c.n * S.handSize * S.gunMult * mult, pts = f * q(c.k) * S.pointMult * thP(c.k), all = f * thF(c.k);
      state.total += all; state.points += pts; give(p, 'empty', c.n); sendYou(p);
      fx({ k: 'gun', pid: p.id, e: m.e, id: m.id, n: r2(all) }); if (state.event?.type === 'wapo') eventDrink(p, state.rt, all, pts);
    },
    buoy(p, m) {
      const S = p.stats; if (!fin(m.x) || !fin(m.z)) return;
      if (!owns('boje')) return error(p.id, 'Die Magnetboje gibt es im Kiosk.');
      if (Math.hypot(m.x - p.x, m.z - p.z) > S.buoyRange + TOL) return error(p.id, 'So weit wirft keiner.');
      if (hull(m.x, m.z) || fac.at(Math.floor(m.x), Math.floor(m.z))) return error(p.id, 'Da steht schon was.');
      if (!cool(p, 'boje', S.buoyCd)) return;
      const o = { id: state.nextId++, tool: 'boje', x: r2(m.x), z: r2(m.z), end: state.rt + S.buoyDur, r: S.buoyRadius }; state.buoys.push(o); entAdd('t', o); sendYou(p);
    },
    drone(p, m) {
      if (!owns('drohne')) return error(p.id, 'Die Trichterdrohne gibt es im Kiosk.');
      const mine = state.drones.filter((d) => d.pid === p.id);
      if (m.back === true) { for (const d of mine) { d.back = true; unclaim(d); } return; }
      if (!fin(m.x) || !fin(m.z)) return;
      if (Math.hypot(m.x - p.x, m.z - p.z) > p.stats.droneRange + TOL) return error(p.id, 'So weit reicht der Funk nicht.');
      for (let i = mine.length; i < Math.floor(p.stats.droneCount + 1e-6); i++) {
        const d = { id: state.nextId++, tool: 'drohne', pid: p.id, x: r2(p.x), y: r2(Math.max(0, p.y) + 1.8), z: r2(p.z), i, target: 0, load: [], back: false, full: false }; state.drones.push(d); mine.push(d); entAdd('t', d);
      }
      for (const d of mine) { d.tx = m.x; d.tz = m.z; d.back = false; unclaim(d); }
    },
    drop(p, m) {
      const src = p.carry.length ? p.carry : p.tank; if (!src.length) return soft(p, 'Hände leer.');
      const o = m.id !== undefined ? byId(m.id) : cell(m) ? fac.at(m.x, m.z) : null, n = m.all === true ? src.length : 1; let done = 0;
      if (o) {
        if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
        if (!o.conv && !o.store && !o.machine) return error(p.id, 'Das passt da nicht rein.');
      } else if (dropN + n > DROP_MAX) return soft(p, 'Hier liegt schon genug herum.');
      for (let i = 0; i < n; i++) {
        const c = src.at(-1);
        if (!o) { const a = (i * 2.4) % 6.28, r = 0.35 * Math.sqrt(i); drop(c.k, c.n, p.x - Math.sin(p.yaw) * 1.1 + Math.cos(a) * r, p.z - Math.cos(p.yaw) * 1.1 + Math.sin(a) * r); src.pop(); }
        else if (o.conv) { if (!fac.lay(o, c.k, c.n)) break; src.pop(); } else { const one = [c]; if (!stow(o, one)) break; if (!one.length) src.pop(); else { done++; break; } }
        done++;
      }
      if (done) sendYou(p); else soft(p, o.conv ? 'Band voll.' : o.takes[src.at(-1).k] ? 'Voll.' : 'Das passt da nicht rein.');
    },
    filter(p, m) {
      if (!cell(m) || !ITEM_KINDS.includes(m.k)) return; const o = fac.at(m.x, m.z); if (!o || !o.filter || o.k === m.k) return;
      o.k = m.k; for (const it of o.items) it.o = -1; entUpd('b', o);
    },
    shop(p, m) {
      const n = typeof m.id === 'string' && itemById.get(m.id); if (!n) return;
      if (!purchase(p, n, state.shop, 'pfand', shopAct, shopCost)) return;
      restat(); syncNpcs(); sendLevels(p.id, null); fx({ k: 'buy', by: p.id, shop: n.id }); for (const o of online()) sendYou(o);
    },
    drink(p, m) {
      if (m.start === true) {
        if (!hasBeer(p)) return error(p.id, 'Ohne Bier kein Trichter.');
        p.drink = { at: state.rt }; return;
      }
      if (!p.drink || !fin(m.time)) return;
      const since = state.rt - p.drink.at, startAt = p.drink.at; p.drink = null;
      const S = p.stats, ht = S.handTime * (katerLeft() > 0 ? KATER_MULT : 1) * (buffLeft(p, 'mega') > 0 ? S.megaHand : 1), clean = m.clean === true;
      const time = Math.max(m.time, since - 0.3, 0.15 * ht);
      let n = 0, sum = 0, val = 0, left = Math.max(1, Math.floor(S.gulpCans + 1e-6)) * Math.max(1, Math.floor(S.dual + 1e-6));
      for (let c; left > 0 && (c = sip(p)); left--) { n += c.n; sum += c.n * thF(c.k); val += c.n * q(c.k) * thP(c.k); }
      if (!n) return error(p.id, 'Ohne Bier kein Trichter.');
      if (!clean) p.combo = 1;
      const sec = clean ? S.handSeconds * state.rate : 0, f = sum * S.handSize + sec;
      const pts = (n * S.handSize + sec) * (val / n) * clamp((4 * ht) / time, 0.5, 2) * p.combo * S.handPoints * (buffLeft(p, 'wurst') > 0 ? BUFFS.wurst.value : 1) * S.pointMult * (state.event?.type === 'richard' ? 2 : 1);
      const luck = S.handLuck > 0 && rnd() < S.handLuck ? 3 : 1;
      if (clean) p.combo = Math.min(Math.max(1, S.comboMax), p.combo + S.comboStep);
      give(p, 'empty', n);
      state.total += f * luck; state.points += pts * luck; if (luck > 1) say('glueck', 'Völlig durcheinander: Dieser Trichter zählt dreifach.', { pid: p.id, s: 'gut' }, p.id);
      fx({ k: 'funnel', pid: p.id, x: r2(p.x), y: r2(p.y + 1.5), z: r2(p.z), n: r2(f * luck), time: r2(time), clean });
      sendYou(p); record(p.crew, time); eventDrink(p, startAt, f, pts);
    },
    deposit(p) {
      if (!nearFix(p, 'pfandbox')) return error(p.id, 'Zu weit weg von der Pfandkiste.');
      const e = p.carry.find((c) => c.k === 'empty'); if (!e) return error(p.id, 'Kein Leergut dabei.');
      state.pfand += e.n * PFAND * base.pfandMult; p.carry = p.carry.filter((c) => c !== e); sendYou(p);
    },
    build(p, m) {
      if (typeof m.b !== 'string' || !Object.hasOwn(BUILDINGS, m.b) || !cell(m)) return;
      const r = Number.isInteger(m.r) ? ((m.r % 4) + 4) % 4 : 0, have = fac.at(m.x, m.z);
      const lv = m.lv === undefined ? 1 : m.lv; if (!Number.isInteger(lv) || lv < 1 || lv > maxTier(m.b)) return;
      if (have && have.b === m.b && have.x === m.x && have.z === m.z && (m.b === 'belt' ? have.r !== r || lv > have.lv : have.r === r && lv > have.lv)) { // tauschen bzw. Band drehen
        if (lv > have.lv && !raise(p, have, lv)) return; have.r = r; changed(); return entUpd('b', have);
      }
      if (m.b === 'belt' && have?.b === 'belt') return; // liegt schon
      const no = canPlace(m.b, m.x, m.z); if (no) return error(p.id, no);
      if (!tierOpen(state.shop, m.b, lv)) return error(p.id, `${tierName(m.b, lv)} gibt es im Kiosk.`);
      const c = price(m.b) + (lv > 1 ? tierPrice(m.b, 1, lv) : 0);
      if (state.pfand < c) return error(p.id, 'Zu wenig Pfand.');
      state.pfand -= c;
      const o = makeBuilding({ id: state.nextId++, b: m.b, x: m.x, z: m.z, r, lv, paid: c, k: m.k });
      state.buildings.push(o); changed(); entAdd('b', o);
      const s = o.def.size; relocate((c) => !c.w && c.x > o.x - 0.1 && c.x < o.x + s + 0.1 && c.z > o.z - 0.1 && c.z < o.z + s + 0.1);
    },
    remove(p, m) {
      if (!cell(m)) return; const o = fac.at(m.x, m.z); if (!o) return;
      state.buildings.splice(state.buildings.indexOf(o), 1);
      state[o.def.currency] += o.paid;
      if (o.pier && state.orders.active) { let n = o.cur?.n || 0; for (const k in o.inb) for (const v of o.inb[k]) n += v; state.orders.active.got -= n; }
      if (o.wasp) endEvent({ ok: false, text: 'Maschine weg, Wespen weg.' });
      lastM.delete(o.id); changed(); entDel('b', o.id);
    },
    upgrade(p, m) {
      if (!cell(m)) return; const o = fac.at(m.x, m.z); if (!o) return;
      if (!canUpgrade(o.b)) return error(p.id, 'Da gibt es nichts auszubauen.');
      if (o.lv >= maxTier(o.b)) return error(p.id, `${tierName(o.b, o.lv)}: mehr geht nicht.`);
      if (raise(p, o, o.lv + 1)) { fac.refresh(base); entUpd('b', o); }
    },
    order(p, m) {
      const O = state.orders;
      if (m.cancel === true) { if (O.active) endOrder(null); return; }
      const o = O.offers.find((x) => x.id === m.id); if (!o) return error(p.id, 'Das Angebot ist weg.');
      if (O.active) return error(p.id, 'Es läuft schon ein Auftrag.');
      if (!fac.info.counts.versand) return error(p.id, 'Erst einen Versandsteg bauen.');
      O.offers = O.offers.filter((x) => x !== o); O.active = { ...o, done: 0, left: o.sec, got: 0 };
      fac.setPier(o.kind, true); sendOrders();
    },
    rotate(p, m) {
      if (!cell(m)) return; const o = fac.at(m.x, m.z); if (!o) return;
      o.r = (o.r + 1) % 4; changed(); entUpd('b', o);
    },
    take(p, m) {
      const o = byId(m.id); if (!o || !(o.store || o.machine)) return;
      if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
      if (!o.out.length && !o.out2.length) return error(p.id, 'Da ist nichts drin.');
      const from = o.out.length ? o.out : o.out2, i = from[0]; if (!give(p, i.k, i.n)) return error(p.id, 'Hände voll.');
      from.shift(); sendYou(p);
    },
    put(p, m) {
      const o = byId(m.id); if (!o || !(o.store || o.machine)) return;
      if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
      const fits = p.carry.some((c) => o.takes[c.k]);
      if (stow(o, p.carry)) sendYou(p); else error(p.id, fits ? 'Voll.' : o.pier && !state.orders.active ? 'Ohne Auftrag bleibt der Steg zu.' : 'Das passt da nicht rein.');
    },
    fix(p, m) {
      const o = byId(m.id); if (!o || !o.wasp) return;
      if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
      const pts = reward(); state.points += pts;
      endEvent({ ok: true, by: p.id, points: Math.round(pts), text: 'Wespen überzeugt. Läuft wieder.' });
    },
    buy(p, m) {
      const n = typeof m.node === 'string' && nodeById.get(m.node); if (!n) return;
      if (!purchase(p, n, state.levels, n.cur, (o) => o.act || 1, nodeCost)) return;
      restat(); syncNpcs(); sendLevels(p.id, n.id); fx({ k: 'buy', by: p.id, node: n.id });
    },
    advance(p) {
      if (state.act >= ACTS.length) return error(p.id, 'Weiter hoch geht es nicht.');
      if (state.total < ACTS[state.act - 1].goal) return error(p.id, 'Noch nicht genug getrichtert.');
      if (!nearFix(p, 'helm')) return error(p.id, 'Dafür musst du ans Steuerrad.');
      state.act++; const g = 5 + 2 * state.act; state.legends += g; state.katerEnd = state.rt + KATER;
      changed(); send(null, { t: 'act', act: state.act, legends: g }); reshape();
    },
    gimmick(p, m) {
      if (m.id === 'bombe') return bombe(p, m);
      if (m.id === 'truhe') {
        const t = TRUHEN[state.act]; if (!t || state.truhen.includes(state.act)) return;
        if (!near(p, t[0], t[1], 3.5) || p.y > -3.8) return error(p.id, 'Tiefer tauchen. Taste C.');
        state.truhen.push(state.act); state.legends += 2; state.points += reward();
        return say('truhe', `${nameOf(p)} hebt eine versunkene Truhe. +2 Legenden und Punkte für alle.`, { pid: p.id, x: t[0], z: t[1] });
      }
      const f = GIMMICKS.find((x) => x.id === m.id); if (!f) return;
      if (!near(p, f.x, f.z, 2)) return error(p.id, 'Zu weit weg.');
      const id = f.id.startsWith('liege') ? 'liege' : f.id; if (Object.hasOwn(QUATSCH, id)) QUATSCH[id](p, m, f);
    },
    emote(p, m) { if (typeof m.id === 'string' || fin(m.id)) fx({ k: 'emote', pid: p.id, id: typeof m.id === 'string' ? m.id.slice(0, 24) : m.id }); },
    host(p, m) { if (fin(m.speed)) state.speed = clamp(m.speed, 0.5, 5); },
    ping(p, m) { if (fin(m.x) && fin(m.y) && fin(m.z)) fx({ k: 'ping', pid: p.id, x: r2(m.x), y: r2(m.y), z: r2(m.z) }); },
  };
  // ---- Aufträge. Zeiten laufen wie die Fabrik mit dem Host-Tempo.
  function ordersMsg() {
    const O = state.orders, a = O.active, pub = (o) => ({ ...pick(o, 'id', 'name', 'kind', 'n', 'sec'), reward: { ...o.reward } });
    return { t: 'orders', offers: O.offers.map(pub), active: a && { ...pub(a), done: r2(Math.min(a.n, a.done)), left: Math.max(0, Math.ceil(a.left)) }, next: Math.max(0, Math.ceil(O.next)) };
  }
  function sendOrders(to = null) { if (to === null) orderAt = state.rt; send(to, ordersMsg()); }
  function endOrder(ok) {
    const O = state.orders, a = O.active; O.active = null; fac.setPier(null, true);
    if (ok) for (const c of ['points', 'pfand', 'legends']) state[c] += a.reward[c];
    if (ok !== null) fx({ k: 'order', ok, name: a.name, kind: a.kind, n: a.n, done: r2(Math.min(a.n, a.done)), reward: { ...a.reward } });
    sendOrders();
  }
  function orderStep(dt) {
    if (state.act < ORDERS.act) return;
    const O = state.orders, a = O.active;
    if (a) { a.left -= dt; if (a.done >= a.n - 1e-6) endOrder(true); else if (a.left <= 0) endOrder(false); }
    if ((O.next -= dt) <= 0) {
      O.next = ORDERS.refresh;
      O.offers = makeOffers({ act: state.act, flow: state.flow, peak: state.peak, base, unlock, rnd, id: () => state.nextId++, funnel: state.raw > 0.01 ? state.rate / state.raw : base.funnelMult, value: state.raw > 0.01 ? state.pps / state.raw : base.coldQ * base.pointMult });
      sendOrders();
    }
  }
  // ---- Bordquatsch
  const say = (id, text, o = {}, to = null) => fx({ k: 'gimmick', id, text, ...o }, to);
  const nameOf = (p) => crewById.get(p.crew).name;
  function ready(key, sec) { if ((gim.cd.get(key) || -1e9) > state.rt) return false; gim.cd.set(key, state.rt + sec); return true; }
  const wait = (key) => Math.ceil((gim.cd.get(key) || 0) - state.rt);
  const canN = () => base.canSize * Math.max(1, base.floatValue);
  function bombe(p, m) {
    if (!fin(m.note) || !ready('bombe' + p.id, 45)) return;
    const note = clamp(Math.round(m.note * 2) / 2, 1, 10), pts = (reward() * note) / 200; state.points += pts;
    say('bombe', `${nameOf(p)}: Arschbombe, ${note.toLocaleString('de-DE')} von 10. ${note >= 9 ? 'Die Jury weint.' : note >= 6 ? 'Solide Verdrängung.' : 'Eher ein Reinfallen.'}`, { pid: p.id, note, x: r2(p.x), z: r2(p.z), pts: r2(pts) });
  }
  const QUATSCH = {
    grill(p) {
      const G = gim.grill;
      if (G === null) { gim.grill = state.rt; return say('grill', 'Wurst liegt auf.', { pid: p.id, s: 'auf' }, p.id); }
      const t = state.rt - G; if (t < GRILL.ready) return say('grill', 'Noch roh. Finger weg.', { s: 'roh' }, p.id);
      gim.grill = null;
      if (t > GRILL.burnt) return say('grill', `${nameOf(p)} hat die Wurst verkohlen lassen.`, { pid: p.id, s: 'kohle' });
      const koch = crewById.get(p.crew).grill;
      if (koch) { for (const o of online()) giveBuff(o, 'wurst', BUFFS.wurst.dur * koch); return say('grill', `${nameOf(p)} hat gegrillt. Wurst für alle: +15 % Handpunkte für 4 Minuten.`, { pid: p.id, s: 'gut' }); }
      giveBuff(p, 'wurst'); say('grill', 'Perfekte Wurst. +15 % Handpunkte für 2 Minuten.', { pid: p.id, s: 'gut' }, p.id);
    },
    horn(p) { if (ready('horn', 4)) say('horn', '', { pid: p.id }); },
    musik(p) { if (!ready('musik', 1)) return; gim.song = ((gim.song || state.act) % ACTS.length) + 1; say('musik', `${nameOf(p)} wechselt die Platte.`, { pid: p.id, song: gim.song }); },
    kuehlbox(p) {
      if (slots(p) >= cap(p)) return error(p.id, 'Hände voll.');
      if (!ready('box' + p.id, 60)) return error(p.id, `Die nächste ist in ${wait('box' + p.id)} s kalt.`);
      give(p, 'cold', canN()); sendYou(p); say('kuehlbox', 'Eiskalt. Bitte.', {}, p.id);
    },
    liege(p, m, f) {
      if (m.off) { gim.seat.delete(p.id); return; }
      for (const [pid, s] of gim.seat) if (pid !== p.id && s.id === f.id) return error(p.id, 'Besetzt. Handtuch liegt.');
      gim.seat.set(p.id, { id: f.id, x: f.x, z: f.z, at: state.rt }); say('liege', '', { f: f.id }, p.id);
    },
    angel(p) {
      const F = gim.fish.get(p.id);
      if (!F) { gim.fish.set(p.id, { bite: state.rt + 4 + rnd() * 7, told: false }); return say('angel', 'Ausgeworfen. Auf den Biss warten, dann E.', { s: 'aus' }, p.id); }
      gim.fish.delete(p.id);
      if (!F.told) return say('angel', 'Zu früh. Nur nasse Schnur.', { s: 'ende' }, p.id);
      const r = rnd(), end = (text, all) => say('angel', text, { s: 'ende', pid: p.id, fang: 1 }, all ? null : p.id);
      if (r < 0.28) return end(state.act >= 5 ? 'Ein Gummistiefel. Im Orbit.' : 'Ein Gummistiefel. Links.');
      if (r < 0.62) { const n = canN() * 2; if (give(p, 'cold', n)) { sendYou(p); return end('Dosenfang! Direkt vom Grund, eiskalt.'); } return end('Dosenfang, aber Hände voll. Wieder weg.'); }
      if (r < 0.84) { give(p, 'empty', 10 * base.canSize); sendYou(p); return end('Ein Sack Leergut. Ab zur Pfandkiste.'); }
      if (r > 0.96 && state.rt - gim.post > 600) { gim.post = state.rt; state.legends += 1; return end(`${nameOf(p)} angelt eine Flaschenpost. +1 Legende.`, true); }
      const pts = reward() * 0.1; state.points += pts; end(`${nameOf(p)} zieht einen Hecht raus. Punkte für alle.`, true);
    },
  };
  function gimStep() {
    if (gim.grill !== null && state.rt - gim.grill > GRILL.gone) gim.grill = null;
    for (const [pid, s] of gim.seat) {
      const p = state.players.get(pid); if (!p?.on || Math.hypot(p.x - s.x, p.z - s.z) > 1.5 && state.rt - s.at > 1) { gim.seat.delete(pid); continue; }
      if (!s.done && state.rt - s.at >= 8) { s.done = true; giveBuff(p, 'ruhe'); say('liege', 'Ausgeruht. +20 % Tempo für 3 Minuten.', { s: 'gut' }, pid); }
    }
    for (const [pid, F] of gim.fish) {
      const p = state.players.get(pid); if (!p?.on || !near(p, 1.4, -8, 2)) { gim.fish.delete(pid); if (p?.on) say('angel', 'Die Angel liegt wieder.', { s: 'ende' }, pid); continue; }
      if (!F.told && state.rt >= F.bite) { F.told = true; say('angel', 'Biss! E!', { s: 'biss' }, pid); }
      else if (F.told && state.rt > F.bite + 1.9) { gim.fish.delete(pid); say('angel', 'Weg ist er.', { s: 'ende' }, pid); }
    }
  }

  // ---- Admin: nur der Server entscheidet, wer hier hin darf (siehe server/index.js)
  function setAct(a) {
    state.act = a; state.orders.next = Math.min(state.orders.next, 1); changed(); send(null, { t: 'act', act: a, legends: 0 }); reshape(); if (a >= ORDERS.act) sendOrders();
  }
  function setLevels(p, levels) { state.levels = levels; restat(); syncNpcs(); sendLevels(p?.id ?? null, null); }
  function setShop(p, s) { state.shop = s; restat(); syncNpcs(); sendLevels(p.id, null); for (const o of online()) sendYou(o); }
  function setFactory(layout) {
    const list = Array.isArray(layout) ? layout : layout.b || [];
    if (state.event?.type === 'wespen') endEvent({ ok: false, text: 'Fabrik weg, Wespen weg.' });
    for (const o of state.buildings) { entDel('b', o.id); lastM.delete(o.id); }
    if (state.orders.active) endOrder(null);
    state.orders.next = 30; // Angebote erst, wenn die neue Fabrik läuft
    state.buildings = []; changed(); const used = new Set();
    if (!Array.isArray(layout)) {
      state.pontons = []; state.pontonPaid = []; // Reihenfolge im Plan egal: so lange probieren, wie noch einer andockt
      const todo = (layout.pontons || []).map(([x, z]) => [x, z]); for (let go = true; go;) { go = false; for (let i = 0; i < todo.length; i++) if (!pontonError(state.act, state.pontons, ...todo[i])) { state.pontons.push(todo.splice(i--, 1)[0]); state.pontonPaid.push(0); go = true; } }
      reshape();
    }
    for (const [b, x, z, r, lv = 1, k] of list) {
      if (!Object.hasOwn(BUILDINGS, b)) continue; const cells = footprint(b, x, z);
      if (cells.some((c) => !open(c[0], c[1]) || used.has(c.join()))) continue;
      cells.forEach((c) => used.add(c.join()));
      const o = makeBuilding({ id: state.nextId++, b, x, z, r, lv: clamp(Math.floor(lv) || 1, 1, maxTier(b)), k }); state.buildings.push(o); entAdd('b', o);
    }
    changed(); relocate((c) => !c.w && !!fac.at(Math.floor(c.x), Math.floor(c.z))); if (state.act >= ORDERS.act) sendOrders();
  }
  /** Gibt null oder einen deutschen Fehlertext zurück. layouts = {akt: [[b,x,z,r,lv,k]] oder {pontons:[[x,z]], b:[…]}} */
  function admin(pid, m, layouts = {}) {
    const p = state.players.get(pid);
    switch (m.do) {
      case 'give': if (!['points', 'pfand', 'legends'].includes(m.cur) || !fin(m.n) || m.n <= 0) return 'Unbekannte Währung.'; state[m.cur] += m.cur === 'legends' ? Math.floor(Math.min(m.n, 1e6)) : Math.min(m.n, 1e15); return null;
      case 'goal': state.total = Math.max(state.total, ACTS[state.act - 1].goal - (state.act === ACTS.length ? 100 : 0)); return null;
      case 'act': case 'preset': {
        const a = m.act; if (!Number.isInteger(a) || a < 1 || a > ACTS.length) return 'Diesen Akt gibt es nicht.';
        if (a < state.act) return 'Zurück geht nur über „Vor dem Schummeln“ oder ein neues Spiel.';
        if (a > 1) state.total = Math.max(state.total, ACTS[a - 2].goal);
        if (a !== state.act) setAct(a);
        if (m.do === 'preset') { setLevels(p, treeTo(a)); setShop(p, shopTo(a)); if (layouts[a]) setFactory(layouts[a]); state.points += [0, 5e3, 5e4, 5e5, 5e6][a - 1]; state.pfand += [50, 1e3, 2e4, 2e5, 5e6][a - 1]; state.legends += 5 * a; }
        return null;
      }
      case 'start': { // Akt so beginnen, wie ein normales Team dort ankommt
        const a = m.act, s = layouts.start?.[a]; if (!s) return 'Diesen Akt gibt es nicht.';
        if (a < state.act) return 'Zurück geht nur über „Vor dem Schummeln“ oder ein neues Spiel.';
        state.total = ACTS[a - 2].goal; state.won = false; state.nextEvent += Math.max(0, s.rt - state.rt); state.rt = Math.max(state.rt, s.rt); state.boost = 1; shown = null; state.rate = 0;
        if (a !== state.act) setAct(a);
        setLevels(p, { ...s.levels }); setShop(p, { ...s.shop }); setFactory({ pontons: s.pontons, b: s.b }); [state.points, state.pfand, state.legends] = s.geld;
        return null;
      }
      case 'tree': setLevels(p, m.scope === 'reset' ? {} : treeTo(m.scope === 'all' ? ACTS.length : state.act)); return null;
      case 'shop': setShop(p, m.scope === 'reset' ? {} : shopTo(m.scope === 'all' ? ACTS.length : state.act)); return null;
      case 'pontons': { const n = m.n === undefined ? 3 : m.n; if (!Number.isInteger(n) || n < 1) return 'Wie viele denn?'; for (let i = 0; i < n && state.pontonCredit.length < 28; i++) state.pontonCredit.push(0); send(null, deckMsg()); return null; }
      case 'event': if (!Object.hasOwn(EVENTS, m.type)) return 'Unbekanntes Event.'; if (state.event) endEvent({ ok: false, text: 'Abgebrochen.' }); return startEvent(m.type) === false ? 'Dafür braucht es erst eine Maschine.' : null;
      case 'regie': state.regie = !!m.on; return null;
      case 'sober': state.katerEnd = 0; return null;
      default: return 'Unbekannter Befehl.';
    }
  }
  const upTo = (list, a) => Object.fromEntries(list.filter((n) => (n.act || 1) <= a).map((n) => [n.id, n.max || 1]));
  const treeTo = (a) => upTo(nodes, a), shopTo = (a) => Object.fromEntries(shop.map((n) => { let l = 0; while (l < n.max && shopAct(n, l) <= a) l++; return [n.id, l]; }).filter((e) => e[1]));
  function handle(pid, msg) {
    const p = state.players.get(pid);
    if (!p || !p.on || !msg || typeof msg !== 'object' || typeof msg.t !== 'string' || !Object.hasOwn(HANDLERS, msg.t)) return;
    HANDLERS[msg.t](p, msg);
  }
  const recordList = () => Object.entries(state.records).map(([crew, time]) => ({ crew, time })).sort((a, b) => a.time - b.time);
  function record(crew, time) {
    if (time >= (state.records[crew] ?? Infinity)) return;
    state.records[crew] = Math.round(time * 1000) / 1000;
    const hit = MILESTONES.filter((t) => time < t).length, had = state.miles[crew] || 0;
    if (hit > had) { state.legends += hit - had; state.miles[crew] = hit; }
    send(null, { t: 'records', records: recordList() });
  }

  // ---- Events
  const evPub = () => state.event && { type: state.event.type, left: r2(Math.max(0, state.event.end - state.rt)), data: structuredClone(state.event.data) };
  function startEvent(type) {
    const data = { sync: { done: [] }, wapo: { caught: [] } }[type] || {};
    if (type === 'wespen') {
      const c = fac.machines().filter((m) => m.machine); if (!c.length) return false;
      const m = c[Math.floor(rnd() * c.length)]; m.wasp = true; data.id = m.id;
    }
    state.event = { type, start: state.rt, end: state.rt + EVENTS[type].dur, data, got: {} };
    send(null, { t: 'event', ev: evPub() });
    if (type === 'richard') fx({ k: 'shout', crew: 'richard', text: RICHARD[0] });
    return true;
  }
  function endEvent(result) {
    const e = state.event; if (!e) return;
    for (const m of fac.machines()) m.wasp = false;
    state.event = null; state.nextEvent = state.rt + (360 + rnd() * 180) / base.eventRate;
    send(null, { t: 'event', ev: null, result: { type: e.type, ...result } });
  }
  function eventDrink(p, startAt, f, pts) {
    const e = state.event; if (!e) return;
    if (e.type === 'sync') {
      const g = e.got[p.id]; e.got[p.id] = [Math.max(f, g?.[0] || 0), Math.max(pts, g?.[1] || 0)];
      if (!g) { e.data.done.push(p.id); send(null, { t: 'event', ev: evPub() }); }
      checkSync();
    } else if (e.type === 'wapo' && startAt >= e.start && !e.data.caught.includes(p.id)) { // wer schon dran war, darf austrinken
      const fine = state.points * clamp(base.wapoFine, 0, 1); state.points -= fine; e.data.fine = Math.round((e.data.fine || 0) + fine);
      e.data.caught.push(p.id); send(null, { t: 'event', ev: evPub() });
    }
  }
  /** Anteil des Fenster-Trichters, der als Synchron-Belohnung zählt: normale Dosen statt Tank, höchstens 180 s Automatik. */
  function syncFunnels(p, f) {
    const S = p.stats, cans = Math.max(1, Math.floor(S.gulpCans + 1e-6)) * Math.max(1, Math.floor(S.dual + 1e-6)) * S.canSize * Math.max(1, S.floatValue);
    const r = Math.min(f, cans * S.handSize + S.handSeconds * state.rate) * base.syncMult;
    return state.rate > 0 ? Math.min(r, Math.max(SYNC_FLOOR, SYNC_SECONDS * state.rate)) : r;
  }
  function checkSync() {
    const e = state.event, on = online(); if (!on.length || !on.every((p) => e.got[p.id])) return;
    let f = 0, pts = 0; for (const p of on) { const [gf, gp] = e.got[p.id], r = syncFunnels(p, gf); f += r; pts += gp * (r / gf); }
    state.total += f; state.points += pts; state.legends += 1;
    endEvent({ ok: true, funnels: Math.round(f), points: Math.round(pts), legends: 1, text: 'Alle zusammen. Schön war das.' });
  }
  function eventStep() {
    const e = state.event;
    if (!e) {
      if (state.rt < state.nextEvent) return;
      const c = ['sync', 'richard']; if (state.act >= 2) c.push('wapo'); if (fac.machines().some((m) => m.machine)) c.push('wespen');
      startEvent(c[Math.floor(rnd() * c.length)]); return;
    }
    if (e.type === 'sync' && e.data.done.length) { checkSync(); if (!state.event) return; }
    if (state.rt < e.end) return;
    if (e.type === 'wapo') {
      if (e.data.caught.length) endEvent({ ok: false, points: -(e.data.fine || 0), text: 'Das gibt ein Bußgeld.' });
      else { const pts = reward(); state.points += pts; endEvent({ ok: true, points: Math.round(pts), text: 'Vorbildliche Besatzung. Weiterfahren.' }); }
    } else if (e.type === 'sync') endEvent({ ok: false, text: 'Nicht synchron. Peinlich.' });
    else if (e.type === 'wespen') endEvent({ ok: false, text: 'Die Wespen sind von selbst satt.' });
    else endEvent({ ok: true, text: 'Richard ist heiser.' });
  }

  // ---- NPCs
  function syncNpcs() {
    const played = new Set(online().map((p) => p.crew));
    const want = NPC_ORDER.filter((c) => !played.has(c)).slice(0, Math.max(0, Math.floor(base.npcCount + 1e-6)));
    state.npcs = state.npcs.filter((n) => { if (want.includes(n.crew)) return true; unclaim(n); entDel('n', n.id); return false; });
    for (const c of want) if (!state.npcs.some((n) => n.crew === c)) {
      const n = { id: state.nextId++, crew: c, x: r2(-3 + rnd() * 6), y: 0, z: 1, yaw: 0, a: 'idle', target: 0, path: [], korb: 0, load: [], t: 0 };
      state.npcs.push(n); entAdd('n', n);
    }
  }
  function unclaim(n) { const p = state.pickups.get(n.target); if (p && p.claim === n.id) p.claim = 0; n.target = 0; n.path = []; }
  const bfsFrom = new Int32Array(GW * GH), bfsQueue = new Int32Array(GW * GH);
  /** Breitensuche über Deck und Pontons; Bänder sind begehbar. Ohne Weg geht es Luftlinie. */
  function route(x0, z0, x1, z1) {
    const { solid } = fac, ix = (x, z) => (clamp(Math.floor(z), -GZ, GH - GZ - 1) + GZ) * GW + clamp(Math.floor(x), -GX, GW - GX - 1) + GX;
    const goal = ix(x1, z1), first = ix(x0, z0), from = bfsFrom.fill(-1), qu = bfsQueue; let n = 1; qu[0] = first; from[first] = first;
    for (let i = 0; i < n && from[goal] < 0; i++) { // der Rand des Rasters ist nie Deck, Nachbarn bleiben also gültig
      const c = qu[i];
      for (let j = 0; j < 4; j++) { const o = c + (j === 0 ? 1 : j === 1 ? -1 : j === 2 ? GW : -GW); if (land[o] === 1 && from[o] < 0 && !solid[o]) { from[o] = c; qu[n++] = o; } }
    }
    const path = [[x1, z1]];
    if (from[goal] >= 0) for (let c = from[goal]; c !== first && c !== from[c]; c = from[c]) path.push([(c % GW) - GX + 0.5, ((c / GW) | 0) - GZ + 0.5]);
    return path.reverse();
  }
  /** Nächster Dosenkorb mit Platz und Abnehmer, dazu eine freie Zelle davor */
  function findKorb(n) {
    let best = null, bd = KORB_WALK;
    for (const o of fac.machines()) if (o.mixed && o.nx && fac.hasRoom(o, 'cold')) { const d = Math.hypot(o.x + 1 - n.x, o.z + 1 - n.z); if (d < bd) { bd = d; best = o; } }
    if (!best) return null;
    let spot = null, sd = Infinity; const S = best.def.size;
    for (let i = -1; i <= S; i++) for (let j = -1; j <= S; j++) { if (i >= 0 && j >= 0 && i < S && j < S) continue; const x = best.x + i, z = best.z + j, b = fac.at(x, z); if (!isLand(x, z) || (b && !b.conv)) continue; const d = Math.hypot(x + 0.5 - n.x, z + 0.5 - n.z); if (d < sd) { sd = d; spot = [x + 0.5, z + 0.5]; } }
    return spot && { id: best.id, spot };
  }
  /** Hände voll (oder nichts mehr zu holen): zum Korb, sonst selbst trinken */
  function npcFull(n) {
    const k = findKorb(n); if (!k) { n.a = 'drink'; n.t = base.npcDrinkTime; return; }
    n.korb = k.id; n.a = 'carry'; n.path = route(n.x, n.z, k.spot[0], k.spot[1]);
  }
  /** Läuft den Weg ab, true = angekommen */
  function npcWalk(n, dt) {
    let left = base.npcSpeed * dt;
    while (left > 0 && n.path.length) {
      const [x, z] = n.path[0], dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz);
      if (d > 1e-6) n.yaw = Math.atan2(-dx, -dz) || 0; // -0 übersteht JSON nicht
      if (d <= left) { n.x = x; n.z = z; left -= d; n.path.shift(); } else { n.x += (dx / d) * left; n.z += (dz / d) * left; left = 0; }
    }
    return !n.path.length;
  }
  function npcStep(n, dt) {
    if (n.a === 'drink') {
      if (state.event?.type === 'wapo') return; // sieht nichts, trinkt nichts
      if ((n.t -= dt) > 0) return;
      const sum = n.load.reduce((a, b) => a + b, 0), f = sum * base.npcSize, pts = f * base.coldQ * base.pointMult;
      state.total += f; state.points += pts; state.pfand += sum * PFAND * 0.5 * base.pfandMult;
      fx({ k: 'funnel', nid: n.id, x: r2(n.x), y: 1.5, z: r2(n.z), n: r2(f) });
      if (n.crew === 'richard' && rnd() < 0.08) fx({ k: 'shout', crew: 'richard', text: RICHARD[Math.floor(rnd() * RICHARD.length)] });
      n.load = []; n.a = 'idle'; n.t = 0; return;
    }
    if (n.korb) {
      if (!npcWalk(n, dt)) return;
      const o = byId(n.korb); n.korb = 0;
      if (o?.mixed) while (n.load.length && fac.accept(o, 'cold', n.load[0], 1)) n.load.shift();
      if (n.load.length) { n.a = 'drink'; n.t = base.npcDrinkTime; } else { n.a = 'idle'; n.t = 0; } return;
    }
    let p = n.target && state.pickups.get(n.target);
    if (!p) {
      n.target = 0;
      if (n.a !== 'idle') { n.a = 'idle'; n.t = 0; }
      if ((n.t -= dt) > 0) return;
      let best = n.load.length ? 12 : Infinity;
      for (const c of state.pickups.values()) if (!c.w && !c.d && !c.claim) { const d = Math.hypot(c.x - n.x, c.z - n.z); if (d < best) { best = d; p = c; } }
      if (!p) { if (n.load.length) npcFull(n); else n.t = 0.5; return; }
      p.claim = n.id; n.target = p.id; n.path = route(n.x, n.z, p.x, p.z);
    }
    n.a = n.load.length ? 'carry' : 'walk';
    if (!npcWalk(n, dt)) return;
    n.load.push(worth(p)); n.target = 0; delPickup(p);
    if (n.load.length >= Math.max(1, Math.floor(base.npcCarry + 1e-6))) npcFull(n); else { n.a = 'idle'; n.t = 0; }
  }

  // ---- Fangkörbe: speed = Dosen je Sekunde
  function catchStep(dt) {
    for (const o of fac.machines()) {
      const T = o.tier; if (!o.mixed || !T.catch) continue;
      o.prog = Math.min(1 + T.speed * dt, o.prog + T.speed * dt);
      while (o.prog >= 1 && fac.hasRoom(o, 'cold')) {
        let best = null, bd = T.catch + base.korbCatch + 1; const x = o.x + 1, z = o.z + 1;
        for (const c of state.pickups.values()) if (!c.d && !c.claim && (!c.w || T.water)) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } }
        if (!best) break; o.prog--; fac.accept(o, best.k, worth(best), fresh(best)); delPickup(best);
      }
    }
  }

  // ---- Boje und Drohnen (Echtzeit wie alle Werkzeuge)
  function setWater(c, w) { if (c.w === w) return; c.w = w; c.y = w ? WATER_Y : 0; if (c.d) return; if (w) { deckN--; waterN++; } else { deckN++; waterN--; } }
  function buoyStep(dt) {
    for (const b of [...state.buoys]) {
      if (state.rt >= b.end) { state.buoys.splice(state.buoys.indexOf(b), 1); entDel('t', b.id); continue; }
      const v = (b.r / BUOY_PULL) * dt;
      for (const c of state.pickups.values()) {
        if (c.claim) continue; const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), stop = 0.25 + (c.id % 7) * 0.12; if (d > b.r || d <= stop + 0.01) continue;
        const s = Math.min(v, d - stop), x = r2(c.x + (dx / d) * s), z = r2(c.z + (dz / d) * s); if ((x === c.x && z === c.z) || hull(x, z)) continue;
        c.x = x; c.z = z; c.s = 0; setWater(c, isLand(x, z) ? 0 : 1); entUpd('p', c);
      }
      // Unter einer Maschine darf am Ende nichts liegen bleiben
      if (state.rt + dt >= b.end) for (const c of [...state.pickups.values()]) if (!c.w && fac.at(Math.floor(c.x), Math.floor(c.z))) { [c.x, c.z] = freeSpot(c.x, c.z); entUpd('p', c); }
    }
  }
  /** Drohnen eines Spielers einpacken; ihre Ladung landet an Deck. */
  function homeDrones(pid) { for (const d of state.drones.filter((o) => o.pid === pid)) { unclaim(d); for (const c of d.load) drop(c.k, c.n, d.x, d.z); state.drones.splice(state.drones.indexOf(d), 1); entDel('t', d.id); } }
  function flyTo(d, x, y, z, v) {
    const dx = x - d.x, dy = y - d.y, dz = z - d.z, l = Math.hypot(dx, dy, dz); if (l <= v) { d.x = x; d.y = y; d.z = z; return true; }
    d.x += (dx / l) * v; d.y += (dy / l) * v; d.z += (dz / l) * v; return false;
  }
  function droneStep(dt) {
    for (const d of [...state.drones]) {
      const p = state.players.get(d.pid), S = p.stats, v = S.droneSpeed * dt, a = d.i * 2.1;
      if (d.back || d.full) {
        if (!flyTo(d, p.x + Math.cos(a) * 0.9, Math.max(0, p.y) + 2.1, p.z + Math.sin(a) * 0.9, v)) continue;
        let n = 0; while (d.load.length && giveAny(p, d.load[0].k, d.load[0].n)) { d.load.shift(); n++; } if (n) sendYou(p);
        if (d.load.length) continue; // Hände voll: warten
        d.full = false; if (d.back) { state.drones.splice(state.drones.indexOf(d), 1); entDel('t', d.id); } continue;
      }
      let c = d.target && state.pickups.get(d.target);
      if (!c) {
        d.target = 0; let best = 0; // nur Fundstücke, Abgelegtes gehört jemandem
        for (const o of state.pickups.values()) if (!o.d && !o.claim && Math.hypot(o.x - d.tx, o.z - d.tz) <= S.droneRadius) { const l = Math.hypot(o.x - d.x, o.z - d.z); if (!c || l < best) { best = l; c = o; } }
        if (!c) { if (d.load.length) d.full = true; else flyTo(d, d.tx + Math.cos(a) * 1.2, 3, d.tz + Math.sin(a) * 1.2, v); continue; }
        c.claim = d.id; d.target = c.id;
      }
      if (flyTo(d, c.x, c.y + 0.5, c.z, v)) { d.load.push({ k: c.k, n: worth(c), f: fresh(c) }); d.target = 0; delPickup(c); if (d.load.length >= Math.floor(S.droneCarry + 1e-6)) d.full = true; }
    }
  }
  // ---- Durst: läuft wie die Fabrik mit dem Host-Tempo
  function thirstPick(not) {
    const made = DRINKS.filter((k) => k !== 'warm' && state.peak[k] >= 1), c = made.filter((k) => k !== not), l = c.length ? c : made.length ? made : ['cold'];
    return l[Math.floor(rnd() * l.length)];
  }
  function thirstStep(dt) {
    if (state.act < THIRST.act) return; const t = state.thirst;
    t.left -= dt; if (!t.next && t.kind && t.left <= THIRST.warn) t.next = thirstPick(t.kind);
    if (t.left <= 0) { t.kind = t.next || thirstPick(null); t.next = null; t.left += THIRST.dur; if (t.left <= 0) t.left = THIRST.dur; fx({ k: 'thirst', kind: t.kind }); }
  }

  // ---- Takt
  function sim(dt) {
    state.tick++;
    accF = 0; accP = 0; accN = 0; accW = 0;
    fac.step(dt); orderStep(dt); thirstStep(dt);
    const a = Math.min(1, dt / RATE_TAU); state.raw += (accN / dt - state.raw) * a;
    state.wurst += ((accW * 60) / dt - state.wurst) * (dt / 20); // Treber je Minute, den die Buden schaffen
    const need = (TREBER_PER_BEER * state.raw * 60) / base.brewBatch, sat = state.act >= WURST.act && state.wurst > 0.01 ? Math.min(1, state.wurst / Math.max(need, 1)) : 0;
    state.sat += (sat - state.sat) * a; if (state.sat < 1e-4) state.sat = 0;
    state.rate += (accF / dt - state.rate) * a; state.pps += (accP / dt - state.pps) * a;
    // Ab Akt 4 zählen einzelne Gebinde Tausende: Anzeige über eine Minute mitteln, sonst springt sie um das Siebenfache
    shown = state.act < 4 || shown === null ? state.rate : shown + (accF / dt - shown) * Math.min(1, dt / 60);
    if (state.rate < 1e-6) state.rate = 0; if (state.pps < 1e-6) state.pps = 0;
    spawnStep(dt); if (state.tick % 2 === 0) catchStep(dt * 2);
    const nd = state.megaEnd > state.rt ? dt * base.megaBoost : dt;
    for (const n of state.npcs) npcStep(n, nd);
  }
  const lagMin = () => state.rt / 60 - planMinute(state.act, state.total);
  /** Alle 5 s nachsehen, in kleinen Schritten regeln */
  function regieStep() {
    if (state.rt < state.regieAt) return; state.regieAt = state.rt + 5;
    const want = state.regie && !state.won ? clamp(1 + (Math.abs(lagMin()) > REGIE.slack ? lagMin() - Math.sign(lagMin()) * REGIE.slack : 0) / REGIE.per, REGIE.min, REGIE.max) : 1, b = state.boost + clamp(want - state.boost, -0.02, 0.02);
    if (Math.abs(b - state.boost) > 1e-9) { state.boost = b; restat(); }
  }
  /** dt = Echtzeit in Sekunden; das Host-Tempo wird intern in Teilschritten umgesetzt. */
  function step(dt = 1 / TICK_HZ) {
    state.rt += dt;
    const s = dt * state.speed, k = Math.max(1, Math.ceil(s / 0.1 - 1e-6));
    for (let i = 0; i < k; i++) sim(s / k);
    if (state.buoys.length) buoyStep(dt); if (state.drones.length) droneStep(dt);
    regieStep(); eventStep(); gimStep();
    if (state.orders.active && state.rt - orderAt >= 0.95) sendOrders();
    if (!state.won && state.act === ACTS.length && state.total >= ACTS[ACTS.length - 1].goal) { state.won = true; send(null, { t: 'won', playtime: Math.round(state.rt) }); }
  }
  function drain() { flushEnt(); const o = queue; queue = []; return o; }

  // ---- Ansichten
  function tickMsg() {
    const m = [];
    for (const o of fac.machines()) {
      const r = fac.machineRow(o), l = lastM.get(o.id);
      if (!l || l[1] !== r[1] || l[2] !== r[2] || l[3] !== r[3] || l[4] !== r[4] || l[5] !== r[5]) { m.push(r); lastM.set(o.id, r); }
    }
    const pl = [];
    for (const p of state.players.values()) if (p.on) pl.push([p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), p.a, p.tool]);
    return { t: 'tick', pl, np: state.npcs.map((n) => [n.id, r2(n.x), n.y, r2(n.z), r2(n.yaw), n.a]), it: fac.itemRows(), m, dr: state.drones.map((d) => [d.id, r2(d.x), r2(d.y), r2(d.z), d.load.length]) };
  }
  function ecoMsg() {
    const i = fac.info;
    return {
      t: 'eco', total: r2(state.total), points: r2(state.points), pfand: r2(state.pfand), legends: state.legends, rate: r2(shown ?? state.rate), pps: r2(state.pps),
      looF: i.looF, powF: i.powF, loo: i.loo.map(r2), pow: i.pow.map(r2), kater: r2(katerLeft()), counts: i.counts, truhe: !!TRUHEN[state.act] && !state.truhen.includes(state.act), regie: state.regie, boost: r2(state.boost), lag: Math.round(lagMin()), flow: Object.fromEntries(ITEM_KINDS.map((k) => [k, state.flow[k].map((v) => Math.round(v * 10) / 10)])), mach: fac.mach(), wurst: r2(state.sat), thirst: state.act >= THIRST.act && state.thirst.kind ? { kind: state.thirst.kind, left: Math.ceil(state.thirst.left), next: state.thirst.next, nextIn: Math.ceil(state.thirst.left) } : null, megaCd: r2(Math.max(0, state.megaAt - state.rt)), grill: gim.grill === null ? -1 : r2(state.rt - gim.grill), speed: state.speed, playtime: Math.round(state.rt),
    };
  }
  function full() {
    return {
      act: state.act, total: state.total, points: state.points, pfand: state.pfand, legends: state.legends, levels: { ...state.levels }, shop: { ...state.shop }, pontons: state.pontons.map((p) => [...p]), pontonFree: state.pontonCredit.length, tools: [...state.buoys, ...state.drones].map(PUB.t),
      buildings: state.buildings.map(PUB.b), pickups: [...state.pickups.values()].map(PUB.p), players: [...state.players.values()].map(PUB.pl), npcs: state.npcs.map(PUB.n),
      records: recordList(), event: evPub(), orders: ordersMsg(), won: state.won, speed: state.speed, playtime: Math.round(state.rt),
    };
  }
  function serialize() {
    const { buildings, pickups, players, ...rest } = state;
    return structuredClone({
      ...rest, buildings: buildings.map(dumpBuilding), pickups: [...pickups.values()],
      players: [...players.values()].map(({ stats, drink, bk, softAt, sucked, ...p }) => p),
    });
  }
  function load(s) {
    if (![1, 2, 3, 4].includes(s?.v) || !Array.isArray(s.buildings) || !Array.isArray(s.pickups) || !Array.isArray(s.players) || !fin(s.total) || !fin(s.points) || !ACTS[s.act - 1]) throw new Error('Spielstand unlesbar');
    s = upgradeSave(structuredClone(s), nodes, shop);
    for (const k of Object.keys(state)) if (s[k] !== undefined) state[k] = s[k];
    state.buildings = s.buildings.filter((b) => Object.hasOwn(BUILDINGS, b.b)).map(makeBuilding);
    state.pickups = new Map(s.pickups.map((p) => [p.id, p])); for (const p of s.pickups) if (p.d) dropN++; else if (p.w) waterN++; else deckN++;
    state.players = new Map(s.players.map((p) => [p.id, { tank: [], cd: {}, tool: 0, ...p, bk: {}, on: false, drink: null }]));
    for (const n of state.npcs) { n.load ||= n.n ? [n.n] : []; n.korb ||= 0; delete n.n; delete n.c; }
  }

  /** Nach dem Laden ist keiner an Bord: Drohnen einpacken, Bauten ohne Boden erstatten, Dosen unterm inzwischen größeren Deck umsetzen. */
  function settle() {
    const ok = state.buildings.filter((o) => footprint(o.b, o.x, o.z).every(([x, z]) => open(x, z)));
    if (ok.length !== state.buildings.length) { for (const o of state.buildings) if (!ok.includes(o)) state.pfand += o.paid; state.buildings = ok; fac.rebuild(); }
    for (const d of [...state.drones]) homeDrones(d.pid);
    relocate((p) => p.w && isLand(p.x, p.z));
  }

  if (save) load(save);
  base = computeStats({ ...state.levels, ...state.shop }, all).stats;
  newDeck(); fac.rebuild(); restat(); fac.setPier(state.orders.active?.kind || null);
  if (save) settle();
  if (!save) { for (let i = 0; i < 28; i++) addPickup(0); for (let i = 0; i < 5; i++) addSwarm(SWARM[0] + Math.floor(rnd() * 5)); }
  ent = { add: new Map(), del: new Map(), upd: new Map() };
  // Nach dem Laden ist niemand online: NPC-Besetzung erst beim nächsten Beitritt neu bestimmen.

  const game = {
    join, leave, handle, step, drain, tickMsg, ecoMsg, full, serialize, state, joinError: null,
    // Extras für Bot, Tests und Server
    buffLeft: (id, k) => buffLeft(state.players.get(id), k), get shownRate() { return shown; }, admin, price, upgradePrice, pontonPrice, tierPrice, canPlace, open, resetTick: () => lastM.clear(), startEvent, refund: (id) => byId(id)?.paid || 0,
    get stats() { return base; }, get unlock() { return unlock; }, playerStats: (pid) => state.players.get(pid)?.stats, info: fac.info, at: fac.at, get deck() { return D; },
  };
  return game;
}
