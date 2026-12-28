// Zentraler Client-Zustand. Nur net.js (Server) und Gameplay schreiben, UI liest und hört zu.
//
// store.me        eigene pid | null (nicht beigetreten)
// store.myCrew    CREW-Eintrag des eigenen Spielers | null
// store.eco       letzte eco-Nachricht {total,points,pfand,legends,rate,pps,looF,powF,loo,pow,kater,counts,flow,mach}
// store.orders    {offers:[O], active:A|null, next, ends}   (ends = performance.now()-Zeit des Auftragsendes)
// store.shop      {shopId: Stufe};  store.unlock enthält auch Kioskdinge ('kettle', 'tool:kescher');  store.hasTool(id)
// store.pontons   [[x,z]];  store.pontonFree Gutschriften;  store.deck = makeDeck(act, pontons), immer aktuell
// store.tool      gewähltes Werkzeug (id aus TOOLS), lokal. Wechsel: Evt 'tool' {id, by:'key'|'buy'|'auto'}
// store.cooldowns {toolId: {until, dur}}   until = performance.now()-Zeit in ms, dur in s;  store.cdLeft(id) → s
// store.tank      Kanister [{k,n}];  Kapazität floor(stats.suckTank)
// store.things    Bojen und Drohnen [{id,tool:'boje'|'drohne',x,y,z,left?,pid?,load?}]
// store.thirst    {kind,ends,next,nextAt} | null   (Zeiten = performance.now()-Zeiten);  store.wurst 0..1
// store.holdRing  {k:0..1, what:'take'|'drop'} | null   Fortschritt beim Halten von E/T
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
import { CREW, ACTS, DRINKS, FREE, makeDeck } from '../../shared/defs.js';
import { SHOP } from '../../shared/shop.js';

export function createStore(tree = []) {
  const handlers = new Map();
  const s = {
    act: 1, total: 0, points: 0, pfand: 0, legends: 0, levels: {},
    buildings: [], pickups: [], players: [], npcs: [], records: [], shop: {}, things: [], pontons: [], pontonFree: 0, deck: makeDeck(1),
    event: null, won: false, speed: 1, playtime: 0,
    me: null, myCrew: null, conn: 'connecting', settings: {},
    eco: { total: 0, points: 0, pfand: 0, legends: 0, rate: 0, pps: 0, looF: 1, powF: 1, loo: [0, 0], pow: [0, 0], kater: 0, counts: {}, flow: {}, mach: {} }, orders: { offers: [], active: null, next: 0, ends: 0 }, tool: 'hand', cooldowns: {}, tank: [], thirst: null, wurst: 0, holdRing: null,
    hasTool: (id) => id === 'hand' || s.unlock.has('tool:' + id),
    cdLeft: (id, now = performance.now()) => Math.max(0, ((s.cooldowns[id]?.until || 0) - now) / 1000),
    you: { carry: [], combo: 1, buffs: {}, tank: [] }, admin: false,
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
    beers: () => s.you.carry.filter((c) => BEER.has(c.k)).length + s.tank.filter((c) => BEER.has(c.k)).length,
    empties: () => s.you.carry.reduce((a, c) => a + (c.k === 'empty' ? c.n : 0), 0),
    actDef: () => ACTS[Math.min(ACTS.length, Math.max(1, s.act)) - 1],
  };
  function recompute() {
    const r = computeStats({ ...s.levels, ...s.shop }, [...s.tree, ...SHOP]);
    s.teamStats = r.stats; s.unlock = r.unlock; for (const b of FREE) s.unlock.add(b);
    s.stats = s.myCrew ? withPerk(r.stats, s.myCrew.perk) : r.stats;
    s.emit('stats', s.stats);
  }
  return s;
}

export const BEER = new Set(DRINKS);
const LISTS = { b: 'buildings', p: 'pickups', pl: 'players', n: 'npcs', t: 'things' };
const upsert = (list, o) => { const i = list.findIndex((v) => v.id === o.id); if (i < 0) list.push(o); else Object.assign(list[i], o); };

// Rohe Posen aus dem Tick, die Glättung machen die Modelle.
function setPose(list, id, pose) { const p = list.find((v) => v.id === id); if (p) Object.assign(p, pose); }
function setEvent(s, ev, now) { s.event = ev ? { ...ev, ends: now + (ev.left || 0) * 1000 } : null; }

// Server hat das letzte Wort, kleine Abweichungen bleiben unberührt, damit die Anzeige nicht ruckelt.
function syncCd(s, id, left, now) { const c = s.cooldowns[id], until = now + left * 1000; if (!c || Math.abs(c.until - until) > 350) s.cooldowns[id] = { until, dur: c && c.dur >= left ? c.dur : left }; }
function setThirst(s, t, now) {
  if (!t || !t.kind && !t.next) { s.thirst = null; return; }
  const at = (sec, old) => { const v = now + (sec || 0) * 1000; return old && Math.abs(old - v) < 700 ? old : v; };   // Uhr nicht zappeln lassen
  s.thirst = { kind: t.kind || null, next: t.next || null, ends: at(t.left, s.thirst?.ends), nextAt: at(t.nextIn, s.thirst?.nextAt) };
}
function setOrders(s, m, now) { s.orders = { offers: m?.offers || [], active: m?.active || null, next: m?.next || 0, ends: now + (m?.active?.left || 0) * 1000 }; }

export function applyMessage(s, m, now, recompute) {
  switch (m.t) {
    case 'welcome': {
      const f = m.state || {};
      for (const k of ['act', 'total', 'points', 'pfand', 'legends', 'won', 'speed', 'playtime']) if (f[k] !== undefined) s[k] = f[k];
      for (const k of ['buildings', 'pickups', 'players', 'npcs', 'records', 'things']) s[k] = f[k] || [];
      for (const p of f.pickups || []) p.k ||= 'cold';
      if (f.tools && !f.things) s.things = f.tools;
      s.pontons = f.pontons || []; s.pontonFree = f.pontonFree || 0; s.deck = makeDeck(s.act, s.pontons);
      s.shop = f.shop || {}; s.cooldowns = {};
      s.levels = f.levels || {}; s.machines = {}; s.items = [];
      s.me = m.you;
      s.myCrew = CREW.find((c) => c.id === s.players.find((p) => p.id === m.you)?.crew) || null;
      setEvent(s, f.event, now); setOrders(s, f.orders, now);
      Object.assign(s.eco, { total: s.total, points: s.points, pfand: s.pfand, legends: s.legends });
      recompute(); break;
    }
    case 'tick': {
      s.tickAt = now;
      for (const [id, x, y, z, yaw, pitch, a, tool = 0] of m.pl || []) setPose(s.players, id, { x, y, z, yaw, pitch, a, tool });
      for (const [id, x, y, z, load] of m.dr || []) setPose(s.things, id, { x, y, z, load });
      for (const [id, x, y, z, yaw, a] of m.np || []) setPose(s.npcs, id, { x, y, z, yaw, pitch: 0, a });
      if (m.it) s.items = m.it;
      for (const [id, progress, state, buf, , buf2 = 0] of m.m || []) s.machines[id] = { progress, state, buf, buf2 };
      break;
    }
    case 'eco':
      s.eco = m; m.flow ||= {}; m.mach ||= {}; s.wurst = m.wurst || 0; setThirst(s, m.thirst, now); if (m.megaCd > 0) syncCd(s, 'megafon', m.megaCd, now);
      for (const k of ['total', 'points', 'pfand', 'legends', 'speed', 'playtime']) if (m[k] !== undefined) s[k] = m[k];
      break;
    case 'you': s.you = { carry: m.carry || [], combo: m.combo ?? 1, tank: m.tank || [], buffs: Object.fromEntries(Object.entries(m.buffs || {}).map(([k, v]) => [k, now + v * 1000])) }; s.tank = s.you.tank; for (const id in m.cd || {}) syncCd(s, id, m.cd[id], now); break;
    case 'rights': s.admin = !!m.admin; break;
    case 'ent':
      for (const [e, id] of m.del || []) {
        const k = LISTS[e]; if (!k) continue;
        s[k] = s[k].filter((v) => v.id !== id);
        if (e === 'b') delete s.machines[id];
      }
      for (const o of [...(m.add || []), ...(m.upd || [])]) { const k = LISTS[o.e || 'b']; if (k) { if (o.e === 'p') o.k ||= 'cold'; if (o.tool === 'drohne') o.y ??= 2; upsert(s[k], o); } }
      if ([...(m.add || []), ...(m.upd || [])].some((o) => o.e === 'pl') || (m.del || []).some((d) => d[0] === 'pl')) s.emit('players', s.players);
      break;
    case 'levels': s.levels = m.levels || {}; if (m.shop) s.shop = m.shop; recompute(); break;
    case 'deck': s.pontons = m.pontons || []; s.pontonFree = m.free || 0; s.deck = makeDeck(s.act, s.pontons); break;
    case 'act': s.act = m.act; s.deck = makeDeck(s.act, s.pontons); break;      // m.legends = Zuwachs, Kontostand kommt mit eco
    case 'event': setEvent(s, m.ev, now); break;
    case 'orders': setOrders(s, m, now); break;
    case 'records': s.records = m.records || []; break;
    case 'won': s.won = true; if (m.playtime) s.playtime = m.playtime; break;
  }
  s.emit(m.t, m);
}

export const store = createStore();
