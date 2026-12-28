// Autoritative Spielsimulation. Ohne Timer und Netzwerk, deterministisch (eigener RNG).
// Zwei Uhren: `rt` = Echtzeit (Trichterzeit, Kater, Events, Spielzeit); Fabrik/Spawns/NPCs laufen mit `speed`.
import { ACTS, CREW, BUILDINGS, ITEMS, EVENTS, FIXTURES, GIMMICKS, GRILL, BUFFS, TICK_HZ, WATER_Y, CABIN, footprint } from '../../shared/defs.js';
import { computeStats, withPerk, nodeCost } from '../../shared/stats.js';
import { TREE } from './tree.js';
import { createFactory, makeBuilding, dumpBuilding } from './factory.js';

const BEER = new Set(['warm', 'cold', 'premium']);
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
const RICHARD = ['Dosenbier saufn!', 'Nu, rein mit dem Zeuch!', 'Das geht noch schneller, mei Gudster!'];

export function createGame({ seed = 1, save = null, nodes = TREE } = {}) {
  if (typeof save === 'string') save = JSON.parse(save);
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const state = {
    v: 1, rng: seed >>> 0, tick: 0, rt: 0, nextId: 1, act: 1, total: 0, points: 0, pfand: 0, legends: 0, levels: {},
    buildings: [], paid: {}, pickups: new Map(), players: new Map(), npcs: [], records: {}, miles: {},
    event: null, nextEvent: FIRST_EVENT, katerEnd: 0, won: false, speed: 1, spawn: 0, rate: 0, pps: 0,
  };
  let base = null, unlock = null, deckN = 0, waterN = 0, accF = 0, accP = 0;
  const gim = { cd: new Map(), buff: new Map(), seat: new Map(), fish: new Map(), grill: null, song: 0, post: -1e9 }; // Bordquatsch, wird nicht gespeichert
  let queue = [], lastM = new Map();
  let ent = { add: new Map(), del: new Map(), upd: new Map() };

  const fac = createFactory(state, {
    funnel(m, k, n) {
      const f = n * m.def.funnel * base.funnelMult;
      state.total += f; accF += f;
      const p = f * q(k) * base.pointMult; state.points += p; accP += p;
      m.fxN += f;
      if (state.rt - m.fxAt >= 0.5) { const h = m.def.size / 2; fx({ k: 'funnel', bid: m.id, x: m.x + h, y: 1.5, z: m.z + h, n: r2(m.fxN) }); m.fxAt = state.rt; m.fxN = 0; }
    },
    pfand(n) { state.pfand += n * PFAND * base.pfandMult; },
  });

  // ---- Helfer
  function rnd() { // mulberry32
    let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const q = (k) => (k === 'warm' ? base.warmQ : k === 'cold' ? base.coldQ : base.premiumQ);
  const deck = () => ACTS[state.act - 1].deck;
  const katerLeft = () => Math.max(0, state.katerEnd - state.rt);
  function send(to, msg) { if (queue.length > 20000) queue = queue.filter((e) => e.msg.t !== 'fx').slice(-10000); queue.push({ to, msg }); }
  const fx = (o, to = null) => send(to, { t: 'fx', ...o });
  const error = (pid, msg) => fx({ k: 'error', msg }, pid);
  const PUB = {
    b: (o) => pick(o, 'id', 'b', 'x', 'z', 'r'), p: (o) => pick(o, 'id', 'x', 'y', 'z', 'n', 'w'),
    pl: (o) => ({ id: o.id, crew: o.crew, name: crewById.get(o.crew).name, on: o.on }), n: (o) => pick(o, 'id', 'crew'),
  };
  const key = (e, id) => e + id;
  function entAdd(e, o) { ent.add.set(key(e, o.id), { e, ...PUB[e](o) }); }
  function entUpd(e, o) { const k = key(e, o.id); (ent.add.has(k) ? ent.add : ent.upd).set(k, { e, ...PUB[e](o) }); }
  function entDel(e, id) { const k = key(e, id); ent.upd.delete(k); if (!ent.add.delete(k)) ent.del.set(k, [e, id]); }
  function flushEnt() {
    if (!ent.add.size && !ent.del.size && !ent.upd.size) return;
    send(null, { t: 'ent', add: [...ent.add.values()], del: [...ent.del.values()], upd: [...ent.upd.values()] });
    ent = { add: new Map(), del: new Map(), upd: new Map() };
  }
  function sendYou(p) { send(p.id, { t: 'you', carry: p.carry.map((c) => ({ k: c.k, n: c.n })), combo: p.combo, buffs: Object.fromEntries(Object.keys(BUFFS).map((k) => [k, r2(buffLeft(p, k))]).filter((e) => e[1] > 0)) }); }
  const buffLeft = (p, k) => Math.max(0, (gim.buff.get(p.id + k) || 0) - state.rt);
  function giveBuff(p, k) { gim.buff.set(p.id + k, state.rt + BUFFS[k].dur); sendYou(p); }
  const online = () => [...state.players.values()].filter((p) => p.on);

  function restat() {
    ({ stats: base, unlock } = computeStats(state.levels, nodes));
    for (const p of state.players.values()) p.stats = withPerk(base, crewById.get(p.crew).perk);
    fac.refresh(base);
  }

  // ---- Fundstücke
  function addPickup(w) {
    const d = deck(); let x, z;
    for (let i = 0; ; i++) {
      if (i > 12) return false;
      if (w) {
        // nah am Boot häufiger, höchstens 20 m vom Deckrand
        const m = 1.5 + 18.5 * rnd() ** 1.6, side = Math.floor(rnd() * 3), a = rnd();
        if (side === 0) { x = d.x0 - m; z = d.z0 + a * (d.z1 - d.z0); } else if (side === 1) { x = d.x1 + m; z = d.z0 + a * (d.z1 - d.z0); } else { x = d.x0 - 6 + a * (d.x1 - d.x0 + 12); z = d.z1 + m; }
        break;
      }
      x = d.x0 + 0.4 + rnd() * (d.x1 - d.x0 - 0.8); z = 1 + rnd() * (d.z1 - 1.4);
      if (!fac.at(Math.floor(x), Math.floor(z))) break;
    }
    const p = { id: state.nextId++, x: r2(x), y: w ? WATER_Y : 0, z: r2(z), n: base.canSize, w, claim: 0 };
    state.pickups.set(p.id, p); if (w) waterN++; else deckN++;
    entAdd('p', p); return true;
  }
  function delPickup(p) { state.pickups.delete(p.id); if (p.w) waterN--; else deckN--; entDel('p', p.id); }
  function spawnStep(dt) {
    const rain = state.event?.type === 'richard';
    const half = Math.max(1, Math.floor((base.spawnMax * (rain ? 1.5 : 1)) / 2));
    if (deckN >= half && waterN >= half) { state.spawn = 0; return; }
    state.spawn += dt * base.spawnRate * (rain ? 6 : 1);
    while (state.spawn >= 1) {
      state.spawn--;
      let w = rnd() < (rain ? 0.2 : 0.5) ? 1 : 0;
      if (w ? waterN >= half : deckN >= half) w = 1 - w;
      if (w ? waterN >= half : deckN >= half) break;
      if (!addPickup(w) && waterN < half) addPickup(1);
    }
  }
  /** Dosen unter Neubauten bzw. unter dem gewachsenen Deck umsetzen. */
  function relocate(hit) { for (const p of [...state.pickups.values()]) if (hit(p)) { delPickup(p); addPickup(p.w) || addPickup(1); } }

  // ---- Spieler
  const slots = (p) => p.carry.reduce((a, c) => a + (c.k !== 'empty'), 0);
  const cap = (p) => Math.max(1, Math.floor(p.stats.carryCap + 1e-6));
  function give(p, k, n) {
    if (k === 'empty') { const e = p.carry.find((c) => c.k === 'empty'); if (e) e.n += n; else p.carry.push({ k, n }); return true; }
    if (slots(p) >= cap(p)) return false;
    p.carry.push({ k, n }); return true;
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
      p = { id: state.nextId++, crew: crewId, token, on: true, x: 0, y: 0, z: 2.5, yaw: 0, pitch: 0, a: 'idle', carry: [], combo: 1, drink: null, suck: 0, suckAt: 0, stats: null };
      state.players.set(p.id, p); entAdd('pl', p);
    } else { p.on = true; p.token = token; entUpd('pl', p); }
    if (old) { // gleiche Person, andere Figur: Gepäck mitnehmen
      p.carry.push(...old.carry); state.players.delete(old.id); entDel('pl', old.id);
    }
    p.drink = null; p.a = 'idle';
    p.stats = withPerk(base, c.perk);
    syncNpcs(); flushEnt(); lastM.clear();
    send(p.id, { t: 'welcome', you: p.id, state: full(p.id) });
    sendYou(p);
    return p.id;
  }
  function leave(pid) {
    const p = state.players.get(pid); if (!p || !p.on) return;
    p.on = false; p.drink = null; p.a = 'idle'; gim.seat.delete(p.id); gim.fish.delete(p.id); entUpd('pl', p); syncNpcs();
  }

  // Belohnungsbasis: eine Minute Automatik, anfangs ein Festbetrag je Akt
  const reward = () => Math.max(15 * 6 ** (state.act - 1), 60 * state.pps) * base.eventReward;
  const near = (p, x, z, r) => Math.hypot(p.x - x, p.z - z) <= r + TOL;
  function nearB(p, m) { const s = m.def.size; return Math.hypot(p.x - clamp(p.x, m.x, m.x + s), p.z - clamp(p.z, m.z, m.z + s)) <= p.stats.reach + TOL; }
  const nearFix = (p, id) => { const f = fixture(id); return near(p, f.x, f.z, p.stats.reach); };
  const byId = (id) => state.buildings.find((m) => m.id === id);
  const price = (b) => Math.ceil(BUILDINGS[b].cost * BUILDINGS[b].growth ** (fac.info.counts[b] || 0) * base.buildCost);
  /** null oder deutscher Ablehnungsgrund */
  function canPlace(b, x, z) {
    const def = BUILDINGS[b], d = deck(), s = def.size;
    if (!unlock.has(b)) return 'Noch nicht freigeschaltet.';
    if (def.act > state.act) return `Gibt es erst ab ${ACTS[def.act - 1].name}.`;
    if (x < d.x0 || x + s > d.x1 || z < d.z0 || z + s > d.z1) return 'Passt nicht aufs Deck.';
    if (z < 1) return 'Die Reihe vor der Kajüte bleibt frei.';
    for (const [cx, cz] of footprint(b, x, z)) if (fac.at(cx, cz)) return 'Da steht schon was.';
    return null;
  }
  function changed() { fac.rebuild(); }
  const cell = (m) => Number.isInteger(m.x) && Number.isInteger(m.z);

  const HANDLERS = {
    pos(p, m) {
      if (!Array.isArray(m.p) || m.p.length < 3 || ![m.p[0], m.p[1], m.p[2]].every(fin)) return;
      const d = deck();
      p.x = clamp(m.p[0], d.x0 - 40, d.x1 + 40); p.y = clamp(m.p[1], -15, 60); p.z = clamp(m.p[2], CABIN.z0 - 40, d.z1 + 40);
      if (fin(m.yaw)) p.yaw = m.yaw % (Math.PI * 2); if (fin(m.pitch)) p.pitch = clamp(m.pitch, -2, 2);
      if (ANIMS.has(m.a)) p.a = m.a;
    },
    pick(p, m) {
      if (!Array.isArray(m.ids)) return;
      const S = p.stats; let ch = false, full = false;
      p.suck = Math.min(S.suckRate * 1.5 + 3, p.suck + (state.rt - p.suckAt) * S.suckRate * 1.3); p.suckAt = state.rt;
      const take = (c) => {
        if (!give(p, 'cold', c.n * (c.w ? base.floatValue : 1))) { full = true; return false; }
        delPickup(c); return (ch = true);
      };
      for (const id of m.ids.slice(0, 64)) {
        const c = state.pickups.get(id); if (!c) continue;
        const dist = Math.hypot(c.x - p.x, c.z - p.z);
        if (dist > S.reach + S.pickRadius + TOL) {
          if (!(S.suckRange > 0) || dist > S.suckRange + TOL || p.suck < 1) continue;
          p.suck--;
        }
        if (!take(c)) break;
        if (S.pickRadius > 0) for (const o of [...state.pickups.values()]) if (o.w === c.w && Math.hypot(o.x - c.x, o.z - c.z) <= S.pickRadius && !take(o)) break;
        if (full) break;
      }
      if (ch) sendYou(p); else if (full) error(p.id, 'Hände voll. Erst trichtern.');
    },
    drink(p, m) {
      if (m.start === true) {
        if (!p.carry.some((c) => BEER.has(c.k))) return error(p.id, 'Ohne Bier kein Trichter.');
        p.drink = { at: state.rt }; return;
      }
      if (!p.drink || !fin(m.time)) return;
      const since = state.rt - p.drink.at, startAt = p.drink.at; p.drink = null;
      const S = p.stats, ht = S.handTime * (katerLeft() > 0 ? KATER_MULT : 1), clean = m.clean === true;
      const time = Math.max(m.time, since - 0.3, 0.15 * ht);
      let n = 0, val = 0, left = Math.max(1, Math.floor(S.gulpCans + 1e-6));
      p.carry = p.carry.filter((c) => { if (left > 0 && BEER.has(c.k)) { left--; n += c.n; val += c.n * q(c.k); return false; } return true; });
      if (!n) return error(p.id, 'Ohne Bier kein Trichter.');
      if (!clean) p.combo = 1;
      const f = n * S.handSize + (clean ? S.handSeconds * state.rate : 0);
      const pts = f * (val / n) * clamp((4 * ht) / time, 0.5, 2) * p.combo * S.handPoints * (buffLeft(p, 'wurst') > 0 ? BUFFS.wurst.value : 1) * S.pointMult * (state.event?.type === 'richard' ? 2 : 1);
      if (clean) p.combo = Math.min(Math.max(1, S.comboMax), p.combo + S.comboStep);
      give(p, 'empty', n);
      state.total += f; state.points += pts;
      fx({ k: 'funnel', pid: p.id, x: r2(p.x), y: r2(p.y + 1.5), z: r2(p.z), n: r2(f), time: r2(time), clean });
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
      if (m.b === 'belt' && have?.b === 'belt') { if (have.r !== r) { have.r = r; changed(); entUpd('b', have); } return; }
      const no = canPlace(m.b, m.x, m.z); if (no) return error(p.id, no);
      const cur = BUILDINGS[m.b].currency, c = price(m.b);
      if (state[cur] < c) return error(p.id, cur === 'pfand' ? 'Zu wenig Pfand.' : 'Zu wenig Punkte.');
      state[cur] -= c; (state.paid[m.b] ||= []).push(c);
      const o = makeBuilding({ id: state.nextId++, b: m.b, x: m.x, z: m.z, r });
      state.buildings.push(o); changed(); entAdd('b', o);
      const s = o.def.size; relocate((c) => !c.w && c.x > o.x - 0.1 && c.x < o.x + s + 0.1 && c.z > o.z - 0.1 && c.z < o.z + s + 0.1);
    },
    remove(p, m) {
      if (!cell(m)) return; const o = fac.at(m.x, m.z); if (!o) return;
      state.buildings.splice(state.buildings.indexOf(o), 1);
      state[o.def.currency] += state.paid[o.b]?.pop() || 0;
      if (o.wasp) endEvent({ ok: false, text: 'Maschine weg, Wespen weg.' });
      lastM.delete(o.id); changed(); entDel('b', o.id);
    },
    rotate(p, m) {
      if (!cell(m)) return; const o = fac.at(m.x, m.z); if (!o) return;
      o.r = (o.r + 1) % 4; changed(); entUpd('b', o);
    },
    take(p, m) {
      const o = byId(m.id); if (!o || !(o.store || o.machine)) return;
      if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
      if (!o.out.length) return error(p.id, 'Da ist nichts drin.');
      const i = o.out[0]; if (!give(p, i.k, i.n)) return error(p.id, 'Hände voll.');
      o.out.shift(); sendYou(p);
    },
    put(p, m) {
      const o = byId(m.id); if (!o || !(o.store || o.machine)) return;
      if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
      const fits = p.carry.some((c) => o.takes[c.k]), before = p.carry.length;
      p.carry = p.carry.filter((c) => !fac.accept(o, c.k, c.n));
      if (p.carry.length !== before) sendYou(p); else error(p.id, fits ? 'Voll.' : 'Das passt da nicht rein.');
    },
    fix(p, m) {
      const o = byId(m.id); if (!o || !o.wasp) return;
      if (!nearB(p, o)) return error(p.id, 'Zu weit weg.');
      const pts = reward(); state.points += pts;
      endEvent({ ok: true, by: p.id, points: Math.round(pts), text: 'Wespen überzeugt. Läuft wieder.' });
    },
    buy(p, m) {
      const n = typeof m.node === 'string' && nodeById.get(m.node); if (!n) return;
      const l = state.levels[n.id] || 0;
      if (l >= (n.max || 1)) return error(p.id, 'Schon voll ausgebaut.');
      if (state.act < (n.act || 1)) return error(p.id, `Gibt es erst ab ${ACTS[n.act - 1].name}.`);
      const has = (r) => state.levels[r] > 0, req = n.req || [];
      if (req.length && !(n.any ? req.some(has) : req.every(has))) return error(p.id, 'Da fehlt noch was davor.');
      const c = nodeCost(n, l);
      if (state[n.cur] < c) return error(p.id, { points: 'Zu wenig Punkte.', pfand: 'Zu wenig Pfand.', legends: 'Zu wenig Legenden.' }[n.cur]);
      state[n.cur] -= c; state.levels[n.id] = l + 1;
      restat(); syncNpcs();
      send(null, { t: 'levels', levels: { ...state.levels }, by: p.id, node: n.id }); fx({ k: 'buy', by: p.id, node: n.id });
    },
    advance(p) {
      if (state.act >= ACTS.length) return error(p.id, 'Weiter hoch geht es nicht.');
      if (state.total < ACTS[state.act - 1].goal) return error(p.id, 'Noch nicht genug getrichtert.');
      if (!nearFix(p, 'helm')) return error(p.id, 'Dafür musst du ans Steuerrad.');
      state.act++; const g = 5 + 2 * state.act; state.legends += g; state.katerEnd = state.rt + KATER;
      changed(); const d = deck();
      relocate((c) => c.w && c.x > d.x0 - 1 && c.x < d.x1 + 1 && c.z > d.z0 - 1 && c.z < d.z1 + 1);
      send(null, { t: 'act', act: state.act, legends: g });
    },
    gimmick(p, m) {
      if (m.id === 'bombe') return bombe(p, m);
      const f = GIMMICKS.find((x) => x.id === m.id); if (!f) return;
      if (!near(p, f.x, f.z, 2)) return error(p.id, 'Zu weit weg.');
      const id = f.id.startsWith('liege') ? 'liege' : f.id; if (Object.hasOwn(QUATSCH, id)) QUATSCH[id](p, m, f);
    },
    emote(p, m) { if (typeof m.id === 'string' || fin(m.id)) fx({ k: 'emote', pid: p.id, id: typeof m.id === 'string' ? m.id.slice(0, 24) : m.id }); },
    host(p, m) { if (fin(m.speed)) state.speed = clamp(m.speed, 0.5, 5); },
    ping(p, m) { if (fin(m.x) && fin(m.y) && fin(m.z)) fx({ k: 'ping', pid: p.id, x: r2(m.x), y: r2(m.y), z: r2(m.z) }); },
  };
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
    state.act = a; changed(); const d = deck();
    relocate((c) => c.w && c.x > d.x0 - 1 && c.x < d.x1 + 1 && c.z > d.z0 - 1 && c.z < d.z1 + 1);
    send(null, { t: 'act', act: a, legends: 0 });
  }
  function setLevels(p, levels) { state.levels = levels; restat(); syncNpcs(); send(null, { t: 'levels', levels: { ...levels }, by: p?.id ?? null, node: null }); }
  function setFactory(list) {
    if (state.event?.type === 'wespen') endEvent({ ok: false, text: 'Fabrik weg, Wespen weg.' });
    for (const o of state.buildings) { entDel('b', o.id); lastM.delete(o.id); }
    state.buildings = []; state.paid = {}; const d = deck(), used = new Set();
    for (const [b, x, z, r] of list) {
      if (!Object.hasOwn(BUILDINGS, b)) continue; const s = BUILDINGS[b].size, cells = footprint(b, x, z);
      if (x < d.x0 || x + s > d.x1 || z < 1 || z + s > d.z1 || cells.some((c) => used.has(c.join()))) continue;
      cells.forEach((c) => used.add(c.join()));
      const o = makeBuilding({ id: state.nextId++, b, x, z, r }); state.buildings.push(o); (state.paid[b] ||= []).push(0); entAdd('b', o);
    }
    changed(); relocate((c) => !c.w && !!fac.at(Math.floor(c.x), Math.floor(c.z)));
  }
  /** Gibt null oder einen deutschen Fehlertext zurück. layouts = {akt: [[b,x,z,r]]} */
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
        if (m.do === 'preset') { setLevels(p, treeTo(a)); if (layouts[a]) setFactory(layouts[a]); state.points += [0, 5e3, 5e4, 5e5, 5e6][a - 1]; state.pfand += [0, 200, 2e3, 1e4, 1e5][a - 1]; state.legends += 5 * a; }
        return null;
      }
      case 'tree': setLevels(p, m.scope === 'reset' ? {} : treeTo(m.scope === 'all' ? ACTS.length : state.act)); return null;
      case 'event': if (!Object.hasOwn(EVENTS, m.type)) return 'Unbekanntes Event.'; if (state.event) endEvent({ ok: false, text: 'Abgebrochen.' }); return startEvent(m.type) === false ? 'Dafür braucht es erst eine Maschine.' : null;
      case 'sober': state.katerEnd = 0; return null;
      default: return 'Unbekannter Befehl.';
    }
  }
  const treeTo = (a) => Object.fromEntries(nodes.filter((n) => (n.act || 1) <= a).map((n) => [n.id, n.max || 1]));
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
    const S = p.stats, cans = Math.max(1, Math.floor(S.gulpCans + 1e-6)) * S.canSize * Math.max(1, S.floatValue);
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
      const n = { id: state.nextId++, crew: c, x: r2(-3 + rnd() * 6), y: 0, z: 1, yaw: 0, a: 'idle', target: 0, path: [], n: 0, c: 0, t: 0 };
      state.npcs.push(n); entAdd('n', n);
    }
  }
  function unclaim(n) { const p = state.pickups.get(n.target); if (p && p.claim === n.id) p.claim = 0; n.target = 0; n.path = []; }
  const solid = (x, z) => { const m = fac.at(x, z); return m && !m.conv; };
  /** Breitensuche übers Deck; Bänder sind begehbar. Ohne Weg geht es Luftlinie. */
  function route(x0, z0, x1, z1) {
    const d = deck(), w = d.x1 - d.x0, h = d.z1, s = [clamp(Math.floor(x0), d.x0, d.x1 - 1), clamp(Math.floor(z0), 0, h - 1)];
    const goal = Math.floor(z1) * w + Math.floor(x1) - d.x0, first = s[1] * w + s[0] - d.x0;
    const from = new Int32Array(w * h).fill(-1), qu = [first]; from[first] = first;
    for (let i = 0; i < qu.length && from[goal] < 0; i++) {
      const c = qu[i], cx = c % w, cz = (c / w) | 0;
      for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
        if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
        const o = nz * w + nx; if (from[o] >= 0 || solid(nx + d.x0, nz)) continue;
        from[o] = c; qu.push(o);
      }
    }
    const path = [[x1, z1]];
    if (from[goal] >= 0) for (let c = from[goal]; c !== first && c !== from[c]; c = from[c]) path.push([(c % w) + d.x0 + 0.5, ((c / w) | 0) + 0.5]);
    return path.reverse();
  }
  function npcStep(n, dt) {
    if (n.a === 'drink') {
      if (state.event?.type === 'wapo') return; // sieht nichts, trinkt nichts
      if ((n.t -= dt) > 0) return;
      const f = n.n * base.npcSize, pts = f * base.coldQ * base.pointMult;
      state.total += f; state.points += pts; state.pfand += n.n * PFAND * 0.5 * base.pfandMult;
      fx({ k: 'funnel', nid: n.id, x: r2(n.x), y: 1.5, z: r2(n.z), n: r2(f) });
      if (n.crew === 'richard' && rnd() < 0.08) fx({ k: 'shout', crew: 'richard', text: RICHARD[Math.floor(rnd() * RICHARD.length)] });
      n.n = 0; n.c = 0; n.a = 'idle'; n.t = 0; return;
    }
    let p = n.target && state.pickups.get(n.target);
    if (!p) {
      n.target = 0;
      if (n.a !== 'idle') { n.a = 'idle'; n.t = 0; }
      if ((n.t -= dt) > 0) return;
      let best = n.c ? 12 : Infinity;
      for (const c of state.pickups.values()) if (!c.w && !c.claim) { const d = Math.hypot(c.x - n.x, c.z - n.z); if (d < best) { best = d; p = c; } }
      if (!p) { if (n.c) { n.a = 'drink'; n.t = base.npcDrinkTime; } else n.t = 0.5; return; }
      p.claim = n.id; n.target = p.id; n.path = route(n.x, n.z, p.x, p.z);
    }
    n.a = n.c ? 'carry' : 'walk';
    let left = base.npcSpeed * dt;
    while (left > 0 && n.path.length) {
      const [x, z] = n.path[0], dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz);
      if (d > 1e-6) n.yaw = Math.atan2(-dx, -dz) || 0; // -0 übersteht JSON nicht
      if (d <= left) { n.x = x; n.z = z; left -= d; n.path.shift(); } else { n.x += (dx / d) * left; n.z += (dz / d) * left; left = 0; }
    }
    if (!n.path.length) {
      n.n += p.n; n.c++; n.target = 0; delPickup(p);
      if (n.c >= Math.max(1, Math.floor(base.npcCarry + 1e-6))) { n.a = 'drink'; n.t = base.npcDrinkTime; } else { n.a = 'idle'; n.t = 0; }
    }
  }

  // ---- Takt
  function sim(dt) {
    state.tick++;
    accF = 0; accP = 0;
    fac.step(dt);
    const a = Math.min(1, dt / RATE_TAU);
    state.rate += (accF / dt - state.rate) * a; state.pps += (accP / dt - state.pps) * a;
    if (state.rate < 1e-6) state.rate = 0; if (state.pps < 1e-6) state.pps = 0;
    spawnStep(dt);
    for (const n of state.npcs) npcStep(n, dt);
  }
  /** dt = Echtzeit in Sekunden; das Host-Tempo wird intern in Teilschritten umgesetzt. */
  function step(dt = 1 / TICK_HZ) {
    state.rt += dt;
    const s = dt * state.speed, k = Math.max(1, Math.ceil(s / 0.1 - 1e-6));
    for (let i = 0; i < k; i++) sim(s / k);
    eventStep(); gimStep();
    if (!state.won && state.act === ACTS.length && state.total >= ACTS[ACTS.length - 1].goal) { state.won = true; send(null, { t: 'won', playtime: Math.round(state.rt) }); }
  }
  function drain() { flushEnt(); const o = queue; queue = []; return o; }

  // ---- Ansichten
  function tickMsg() {
    const m = [];
    for (const o of fac.machines()) {
      const r = fac.machineRow(o), l = lastM.get(o.id);
      if (!l || l[1] !== r[1] || l[2] !== r[2] || l[3] !== r[3]) { m.push(r); lastM.set(o.id, r); }
    }
    const pl = [];
    for (const p of state.players.values()) if (p.on) pl.push([p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), p.a]);
    return { t: 'tick', pl, np: state.npcs.map((n) => [n.id, r2(n.x), n.y, r2(n.z), r2(n.yaw), n.a]), it: fac.itemRows(), m };
  }
  function ecoMsg() {
    const i = fac.info;
    return {
      t: 'eco', total: r2(state.total), points: r2(state.points), pfand: r2(state.pfand), legends: state.legends, rate: r2(state.rate), pps: r2(state.pps),
      looF: i.looF, powF: i.powF, loo: i.loo.map(r2), pow: i.pow.map(r2), kater: r2(katerLeft()), counts: i.counts, grill: gim.grill === null ? -1 : r2(state.rt - gim.grill), speed: state.speed, playtime: Math.round(state.rt),
    };
  }
  function full() {
    return {
      act: state.act, total: state.total, points: state.points, pfand: state.pfand, legends: state.legends, levels: { ...state.levels },
      buildings: state.buildings.map(PUB.b), pickups: [...state.pickups.values()].map(PUB.p), players: [...state.players.values()].map(PUB.pl), npcs: state.npcs.map(PUB.n),
      records: recordList(), event: evPub(), won: state.won, speed: state.speed, playtime: Math.round(state.rt),
    };
  }
  function serialize() {
    const { buildings, pickups, players, ...rest } = state;
    return structuredClone({
      ...rest, buildings: buildings.map(dumpBuilding), pickups: [...pickups.values()],
      players: [...players.values()].map(({ stats, drink, ...p }) => p),
    });
  }
  function load(s) {
    if (s?.v !== 1 || !Array.isArray(s.buildings) || !Array.isArray(s.pickups) || !Array.isArray(s.players) || !fin(s.total) || !fin(s.points) || !ACTS[s.act - 1]) throw new Error('Spielstand unlesbar');
    s = structuredClone(s);
    for (const k of Object.keys(state)) if (s[k] !== undefined) state[k] = s[k];
    state.buildings = s.buildings.filter((b) => Object.hasOwn(BUILDINGS, b.b)).map(makeBuilding);
    state.pickups = new Map(s.pickups.map((p) => [p.id, p])); for (const p of s.pickups) if (p.w) waterN++; else deckN++;
    state.players = new Map(s.players.map((p) => [p.id, { ...p, on: false, drink: null }]));
  }

  if (save) load(save);
  base = computeStats(state.levels, nodes).stats;
  fac.rebuild(); restat();
  if (!save) { for (let i = 0; i < 14; i++) addPickup(i % 3 === 2 ? 1 : 0); }
  ent = { add: new Map(), del: new Map(), upd: new Map() };
  // Nach dem Laden ist niemand online: NPC-Besetzung erst beim nächsten Beitritt neu bestimmen.

  const game = {
    join, leave, handle, step, drain, tickMsg, ecoMsg, full, serialize, state, joinError: null,
    // Extras für Bot, Tests und Server
    admin, price, canPlace, resetTick: () => lastM.clear(), startEvent, refund: (b) => state.paid[b]?.at(-1) || 0,
    get stats() { return base; }, get unlock() { return unlock; }, playerStats: (pid) => state.players.get(pid)?.stats, info: fac.info, at: fac.at,
  };
  return game;
}
