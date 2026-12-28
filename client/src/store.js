// Zentraler Client-Zustand. Nur net.js (Server) und Gameplay schreiben, UI liest und hört zu.
//
// store.me        eigene pid | null (nicht beigetreten)
// store.myCrew    CREW-Eintrag des eigenen Spielers | null
// store.eco       letzte eco-Nachricht {total,points,pfand,legends,rate,pps,looF,powF,loo,pow,kater,counts,flow,mach}
// store.orders    {offers:[O], active:A|null, next, ends}   (ends = performance.now()-Zeit des Auftragsendes)
// store.harpReady performance.now()-Zeit, ab der die Harpune wieder wirft
// store.you       {carry:[{k,n}], combo}
// store.stats     computeStats + eigener Perk;  store.teamStats ohne Perk;  store.unlock = Set
// store.items     letzte tick.it-Liste [[itemId,kindIdx,tier,x,z]]
// store.machines  {[bid]: {progress,state,buf}}  state: 0 läuft 1 wartet 2 blockiert 3 Wespen
// store.event     {type,left,data,ends} | null   (ends = performance.now()-Zeit in ms)
// store.conn      'connecting' | 'open' | 'lost'
// store.settings  siehe gameplay/settings.js
// store.players   PL + x,y,z,yaw,pitch,a aus dem letzten Tick (ebenso store.npcs)
//
// Evts: jedes Protokoll-t nach dem Einpflegen (data = Nachricht), dazu
//   'players' (Mannschaft geändert), 'stats' (stats/unlock neu), 'conn' (Status), 'settings', 'result' (Trichterergebnis, s. main.js), 'ui:*'
import { STATS, computeStats, withPerk } from '../../shared/stats.js';
import { CREW, ACTS } from '../../shared/defs.js';

export function createStore(tree = []) {
  const handlers = new Map();
  const s = {
    act: 1, total: 0, points: 0, pfand: 0, legends: 0, levels: {},
    buildings: [], pickups: [], players: [], npcs: [], records: [],
    event: null, won: false, speed: 1, playtime: 0,
    me: null, myCrew: null, conn: 'connecting', settings: {},
    eco: { total: 0, points: 0, pfand: 0, legends: 0, rate: 0, pps: 0, looF: 1, powF: 1, loo: [0, 0], pow: [0, 0], kater: 0, counts: {}, flow: {}, mach: {} }, orders: { offers: [], active: null, next: 0, ends: 0 }, harpReady: 0,
    you: { carry: [], combo: 1, buffs: {} }, admin: false,
    buffLeft: (k, now = performance.now()) => Math.max(0, ((s.you.buffs?.[k] || 0) - now) / 1000),
    stats: { ...STATS }, teamStats: { ...STATS }, unlock: new Set(), items: [], machines: {}, tickAt: 0, tree,
    on(evt, fn) {
      if (!handlers.has(evt)) handlers.set(evt, new Set());
      handlers.get(evt).add(fn);
      return () => handlers.get(evt).delete(fn);
    },
    emit(evt, data) {
      const set = handlers.get(evt); if (!set) return;
      for (const fn of [...set]) { try { fn(data); } catch (e) { console.error(`[store] Handler für "${evt}"`, e); } }
    },
    setTree(t) { s.tree = t; recompute(); },
    apply(msg, now = performance.now()) { applyMessage(s, msg, now, recompute); },
    // Getragene Dinge (alles außer Leergut zählt gegen carryCap)
    carried: () => s.you.carry.reduce((a, c) => a + (c.k === 'empty' ? 0 : 1), 0),
    beers: () => s.you.carry.filter((c) => BEER.has(c.k)).length,
    empties: () => s.you.carry.reduce((a, c) => a + (c.k === 'empty' ? c.n : 0), 0),
    actDef: () => ACTS[Math.min(ACTS.length, Math.max(1, s.act)) - 1],
  };
  function recompute() {
    const r = computeStats(s.levels, s.tree);
    s.teamStats = r.stats; s.unlock = r.unlock;
    s.stats = s.myCrew ? withPerk(r.stats, s.myCrew.perk) : r.stats;
    s.emit('stats', s.stats);
  }
  return s;
}

export const BEER = new Set(['warm', 'cold', 'premium']);
const LISTS = { b: 'buildings', p: 'pickups', pl: 'players', n: 'npcs' };
const upsert = (list, o) => { const i = list.findIndex((v) => v.id === o.id); if (i < 0) list.push(o); else Object.assign(list[i], o); };

// Rohe Posen aus dem Tick, die Glättung machen die Modelle.
function setPose(list, id, pose) { const p = list.find((v) => v.id === id); if (p) Object.assign(p, pose); }
function setEvent(s, ev, now) { s.event = ev ? { ...ev, ends: now + (ev.left || 0) * 1000 } : null; }

function setOrders(s, m, now) { s.orders = { offers: m?.offers || [], active: m?.active || null, next: m?.next || 0, ends: now + (m?.active?.left || 0) * 1000 }; }

export function applyMessage(s, m, now, recompute) {
  switch (m.t) {
    case 'welcome': {
      const f = m.state || {};
      for (const k of ['act', 'total', 'points', 'pfand', 'legends', 'won', 'speed', 'playtime']) if (f[k] !== undefined) s[k] = f[k];
      for (const k of ['buildings', 'pickups', 'players', 'npcs', 'records']) s[k] = f[k] || [];
      s.levels = f.levels || {}; s.machines = {}; s.items = [];
      s.me = m.you;
      s.myCrew = CREW.find((c) => c.id === s.players.find((p) => p.id === m.you)?.crew) || null;
      setEvent(s, f.event, now); setOrders(s, f.orders, now);
      Object.assign(s.eco, { total: s.total, points: s.points, pfand: s.pfand, legends: s.legends });
      recompute(); break;
    }
    case 'tick': {
      s.tickAt = now;
      for (const [id, x, y, z, yaw, pitch, a] of m.pl || []) setPose(s.players, id, { x, y, z, yaw, pitch, a });
      for (const [id, x, y, z, yaw, a] of m.np || []) setPose(s.npcs, id, { x, y, z, yaw, pitch: 0, a });
      if (m.it) s.items = m.it;
      for (const [id, progress, state, buf] of m.m || []) s.machines[id] = { progress, state, buf };
      break;
    }
    case 'eco':
      s.eco = m; m.flow ||= {}; m.mach ||= {};
      for (const k of ['total', 'points', 'pfand', 'legends', 'speed', 'playtime']) if (m[k] !== undefined) s[k] = m[k];
      break;
    case 'you': s.you = { carry: m.carry || [], combo: m.combo ?? 1, buffs: Object.fromEntries(Object.entries(m.buffs || {}).map(([k, v]) => [k, now + v * 1000])) }; break;
    case 'rights': s.admin = !!m.admin; break;
    case 'ent':
      for (const [e, id] of m.del || []) {
        const k = LISTS[e]; if (!k) continue;
        s[k] = s[k].filter((v) => v.id !== id);
        if (e === 'b') delete s.machines[id];
      }
      for (const o of [...(m.add || []), ...(m.upd || [])]) { const k = LISTS[o.e || 'b']; if (k) upsert(s[k], o); }
      if ([...(m.add || []), ...(m.upd || [])].some((o) => o.e === 'pl') || (m.del || []).some((d) => d[0] === 'pl')) s.emit('players', s.players);
      break;
    case 'levels': s.levels = m.levels || {}; recompute(); break;
    case 'act': s.act = m.act; break;      // m.legends = Zuwachs, Kontostand kommt mit eco
    case 'event': setEvent(s, m.ev, now); break;
    case 'orders': setOrders(s, m, now); break;
    case 'records': s.records = m.records || []; break;
    case 'won': s.won = true; if (m.playtime) s.playtime = m.playtime; break;
  }
  s.emit(m.t, m);
}

export const store = createStore();
