// Simuliertes Team gegen die echte Engine. Aufruf:
//   node tools/bot.js [--seeds 1,2,3] [--players 4] [--builders 2] [--place 1.5] [--skill 0.75] [--hours 9] [--log] [--json]
// place = Sekunden je gesetztem Gebäude, skill = Anteil sauberer Trichter.
import { createGame } from '../server/engine/game.js';
import { ACTS, BUILDINGS, FIXTURES, fmt } from '../shared/defs.js';
import { nodeCost } from '../shared/stats.js';
import { TREE } from '../shared/tree.js';
import { MODULES, freeSpot, tierFor, supportSpot } from './blueprints.js';

const CREWS = ['markus', 'richard', 'max', 'franz', 'erik', 'sebastian', 'plinski', 'paul'];
const WEIGHT = { npcCount: 4, handSize: 5, gulpCans: 4, maltBatch: 6, brewBatch: 6, funnelMult: 5, funnelSpeed: 3, machineSpeed: 4, pointMult: 3, coldQ: 2, premiumQ: 3, handSeconds: 3, handPoints: 2, carryCap: 1.6, handTime: 2, spawnRate: 2, canSize: 3, npcSize: 2, brewSpeed: 2, looCap: 2, powerCap: 2, buildCost: 2, pfandMult: 2 };
const weight = (n) => Math.max(...n.effects.map((e) => (e.unlock ? 9 : WEIGHT[e.stat] || 1)));

export function simulate({ seed = 1, players = 4, builders = 2, place = 1.5, skill = 0.75, hours = 9, log = false } = {}) {
  const g = createGame({ seed }), S = g.state, dt = 0.1;
  let r = seed * 7919 + 13; const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
  const vary = (v, s = 0.25) => v * (1 + (rnd() * 2 - 1) * s);
  const T = () => S.rt;
  const R = { seed, acts: [], buys: [], gaps: [], hand: [0, 0, 0, 0, 0], auto: [0, 0, 0, 0, 0], sync: [0, 0, 0, 0, 0], mach: [0, 0, 0, 0, 0], loo: [], pow: [], unlocks: [], purse: [], errors: {}, events: {}, placed: 0, firstBuy: 0, handPts: 0 };
  const spent = { tree: 0, build: 0 };
  const queue = [], placedModules = [], most = {};
  let advancer = null;

  const say = (s) => log && console.log(`${clock(T())}  ${s}`);
  const bought = (what) => { R.buys.push(T()); if (!R.firstBuy) R.firstBuy = T(); say(what); };
  const bots = CREWS.slice(0, players).map((crew, i) => {
    const pid = g.join(crew, 't' + i);
    return { pid, p: S.players.get(pid), i, builder: i < builders, wake: vary(2), look: vary(60), rest: vary(900), pizza: vary(4200), it: null };
  });
  const avail = () => TREE.filter((n) => (S.levels[n.id] || 0) < n.max && n.act <= S.act && (!n.req.length || (n.any ? n.req.some((q) => S.levels[q]) : n.req.every((q) => S.levels[q]))));

  // ---- Bausteine des Verhaltens (Generatoren, yield = Sekunden warten)
  function* walk(b, x, z, w) {
    for (;;) {
      const dx = x - b.p.x, dz = z - b.p.z, d = Math.hypot(dx, dz), near = 0.3;
      if (d < near) return;
      const v = (w ? b.p.stats.swimSpeed : b.p.stats.moveSpeed) / (S.act > 1 && !w ? 1.25 : 1.1), s = Math.min(d, v * 0.5); // Umwege um Gebäude
      yield s / v;
      g.handle(b.pid, { t: 'pos', p: [b.p.x + dx / d * s, w ? -0.7 : 0, b.p.z + dz / d * s], yaw: 0, pitch: 0, a: w ? 'swim' : 'walk' });
    }
  }
  const beers = (b) => b.p.carry.filter((c) => c.k !== 'empty' && c.k !== 'malt' && c.k !== 'hops').length;
  function* drinkAll(b) {
    while (beers(b)) {
      if (S.event?.type === 'wapo') { if (b.ev !== S.event) { b.ev = S.event; b.ok = rnd() < 0.88; } if (b.ok) { yield 2; continue; } }
      g.handle(b.pid, { t: 'drink', start: true });
      const st = b.p.stats, clean = rnd() < Math.min(0.95, skill + 0.08 * (st.handFoam - 1)), kater = S.katerEnd > T() ? 1.3 : 1;
      const time = vary(4 * st.handTime * kater / (1 + 0.2 * (st.handFoam - 1)), 0.18) * (clean ? 1 : 1.25) / (0.7 + skill * 0.4);
      yield time;
      const f0 = S.total, p0 = S.points, ev = S.event;
      g.handle(b.pid, { t: 'drink', time, clean });
      const f = S.total - f0;
      if (ev?.type === 'sync' && !S.event) { R.sync[S.act - 1] += f; } else R.hand[S.act - 1] += f;
      R.handPts += Math.max(0, S.points - p0);
      yield vary(0.8);
    }
  }
  function* gather(b, limit = 40) {
    const end = T() + limit;
    const cap = () => Math.floor(b.p.stats.carryCap);
    const want = Math.min(cap(), Math.max(3, Math.ceil(b.p.stats.gulpCans) * 3));
    while (beers(b) < want && T() < end) {
      if (S.event?.type === 'sync' && beers(b) && !S.event.got[b.pid]) return;
      let best = null, bd = 1e9;
      for (const c of S.pickups.values()) {
        if (bots.some((o) => o !== b && o.goal === c.id)) continue;
        const d = Math.hypot(c.x - b.p.x, c.z - b.p.z) / (c.w ? b.p.stats.swimSpeed : b.p.stats.moveSpeed) + (c.w && b.p.y >= 0 ? 2.5 : 0);
        if (d < bd) { bd = d; best = c; }
      }
      if (!best) { yield 1; continue; }
      const st = b.p.stats, d0 = Math.hypot(best.x - b.p.x, best.z - b.p.z), range = st.suckRange || st.reach * 0.8;
      b.goal = best.id;
      if (d0 > range) { const k = (d0 - range * 0.8) / d0; yield* walk(b, b.p.x + (best.x - b.p.x) * k, b.p.z + (best.z - b.p.z) * k, best.w); }
      b.goal = 0;
      if (st.suckRange > 0) {
        const ids = [...S.pickups.values()].filter((c) => Math.hypot(c.x - b.p.x, c.z - b.p.z) < st.suckRange).slice(0, Math.max(1, Math.round(st.suckRate / 2))).map((c) => c.id);
        yield 0.5; g.handle(b.pid, { t: 'pick', ids });
      } else { yield vary(0.7); g.handle(b.pid, { t: 'pick', ids: [best.id] }); }
    }
    if (b.p.y < 0) yield* walk(b, Math.max(ACTS[S.act - 1].deck.x0 + 1, Math.min(ACTS[S.act - 1].deck.x1 - 1, b.p.x)), Math.min(ACTS[S.act - 1].deck.z1 - 1, b.p.z), 1);
  }
  function* deposit(b) {
    const e = b.p.carry.find((c) => c.k === 'empty'); if (!e) return;
    if (e.n * 0.25 * g.stats.pfandMult < Math.max(2.5, S.pfand * 0.04)) return; // lohnt den Weg nicht
    const f = FIXTURES.find((f) => f.id === 'pfandbox'); yield* walk(b, f.x, f.z + 1); yield 0.5; g.handle(b.pid, { t: 'deposit' });
  }
  /** Blick in den Skilltree: billig im Verhältnis zum Nutzen zuerst, Schlüsselknoten werden angespart. */
  function* shop(b) {
    yield vary(3);
    for (let k = 0; k < 4; k++) {
      let done = false;
      const list = avail().map((n) => ({ n, c: nodeCost(n, S.levels[n.id] || 0) })).sort((a, c) => a.c / weight(a.n) - c.c / weight(c.n));
      const save = list.find((e) => e.n.key && e.n.cur === 'points' && e.c < S.points + 240 * Math.max(0.5, S.pps));
      const building = queue.length && spent.tree > spent.build * 1.2;
      for (const { n, c } of list) {
        const have = S[n.cur]; if (have < c) continue;
        if (n.cur === 'points' && save && save.n !== n && c > (have - save.c) && c > 0.25 * have) continue;
        if (n.cur === 'points' && building && c > 0.3 * have) continue;
        if (n.cur === 'pfand' && queue.length && BUILDINGS[queue[0].b]?.currency === 'pfand' && c > 0.5 * have) continue;
        g.handle(b.pid, { t: 'buy', node: n.id });
        if (n.cur === 'points') spent.tree += c;
        bought(`${n.name} ${S.levels[n.id]}/${n.max} (${fmt(c)} ${n.cur})`);
        for (const e of n.effects) if (e.unlock) R.unlocks.push([T(), e.unlock]);
        done = true; yield vary(1.8); break;
      }
      if (!done) return;
    }
  }
  const inside = (m, o) => { const q = MODULES[o.tier]; return m.x >= o.x && m.x < o.x + q.w && m.z >= o.z && m.z < o.z + q.h; };
  /** Was sollte als Nächstes gebaut werden? */
  function plan() {
    if (queue.length || S.act < 2) return;
    const i = g.info, need = (b) => g.unlock.has(b) && S[BUILDINGS[b].currency] >= g.price(b);
    if (S.act >= 3) {
      if (i.loo[0] > i.loo[1] * 0.98 && g.unlock.has('loo')) { if (need('loo')) { const s = supportSpot(g, 1); if (s) queue.push({ b: 'loo', x: s[0], z: s[1], r: 0 }); } if (i.looF < 0.85) return; }
      if (i.pow[0] > i.pow[1] * 0.98 && g.unlock.has('solar')) { if (need('solar')) { const s = supportSpot(g, 2); if (s) queue.push({ b: 'solar', x: s[0], z: s[1], r: 0 }); } if (i.powF < 0.85) return; }
    }
    if (queue.length) return;
    if (need('dj') && (i.counts.dj || 0) < 3) { const s = supportSpot(g, 2, true); if (s) { queue.push({ b: 'dj', x: s[0], z: s[1], r: 0 }); return; } }
    const top = tierFor(g);
    for (let tier = top; tier >= Math.min(top, 2) && tier > 0; tier--) {
      const M = MODULES[tier], parts = M.parts(g.unlock);
      const junk = new Set(), owner = (m) => placedModules.find((o) => inside(m, o));
      let spot = freeSpot(g, M.w, M.h);
      if (!spot && tier === top) { // Älteres und Beiwerk weichen lassen, möglichst wenig
        spot = freeSpot(g, M.w, M.h, (m) => { const o = owner(m); return o ? (o.tier < tier ? 1 + o.tier : 0) : 1; });
        if (spot) for (const m of S.buildings) {
          const s = BUILDINGS[m.b].size;
          if (m.x + s <= spot[0] || m.x >= spot[0] + M.w || m.z + s <= spot[1] || m.z >= spot[1] + M.h) continue;
          const o = owner(m); if (o) { for (const k of S.buildings) if (inside(k, o)) junk.add(k); } else junk.add(m);
        }
      }
      if (!spot) continue;
      const back = {}; for (const m of junk) back[m.b] = (back[m.b] || 0) + 1;
      const cost = { points: 0, pfand: 0 }; for (const [b] of parts) if (back[b]) back[b]--; else cost[BUILDINGS[b].currency] += g.price(b);
      const wait = 200 + 100 * S.act; // so viele Sekunden Einkommen spart ein Team höchstens für ein Modul
      if (cost.points > S.points + wait * Math.max(0.5, S.pps) || cost.pfand > S.pfand * 1.6 + 30) return;
      for (const m of junk) { const o = owner(m); if (o) placedModules.splice(placedModules.indexOf(o), 1); queue.push({ del: true, x: m.x, z: m.z }); }
      placedModules.push({ tier, x: spot[0], z: spot[1] });
      for (const [b, x, z, r] of parts) queue.push({ b, x: x + spot[0], z: z + spot[1], r });
      return;
    }
  }
  function* buildSome(b) {
    plan();
    for (let k = 0; k < 14 && queue.length; k++) {
      const j = queue[0];
      if (j.del) { queue.shift(); yield* walk(b, j.x, j.z - 1); yield vary(0.6); g.handle(b.pid, { t: 'remove', x: j.x, z: j.z }); continue; }
      const cur = BUILDINGS[j.b].currency, c = g.price(j.b);
      if (S[cur] < c) return;
      queue.shift();
      if (Math.hypot(b.p.x - j.x, b.p.z - j.z) > 6) yield* walk(b, j.x, Math.max(0.5, j.z - 2));
      yield vary(place);
      const no = g.canPlace(j.b, j.x, j.z); if (no) { R.errors[no] = (R.errors[no] || 0) + 1; say('! ' + j.b + ' ' + no); continue; }
      if (S[cur] < g.price(j.b)) { queue.unshift(j); return; }
      if (cur === 'points') spent.build += c;
      g.handle(b.pid, { t: 'build', b: j.b, x: j.x, z: j.z, r: j.r }); R.placed++;
      const now = g.info.counts[j.b] || 0; if (now > (most[j.b] || 0)) { most[j.b] = now; bought(`baut ${j.b} Nr. ${now}`); } // Umbau zählt nicht als Kauf
    }
    if (!queue.length) yield vary(6); // Nachdenken, Streiten, Bier holen
  }
  function* brain(b) {
    for (;;) {
      const goal = ACTS[S.act - 1].goal;
      if (S.act < 5 && S.total >= goal && !advancer) {
        advancer = b; yield vary(45, 0.6);
        const h = FIXTURES.find((f) => f.id === 'helm'); yield* walk(b, h.x, h.z + 1); yield 1;
        g.handle(b.pid, { t: 'advance' }); advancer = null; continue;
      }
      if (S.event?.type === 'wespen') { const m = S.buildings.find((m) => m.id === S.event.data.id); if (m && !bots.some((o) => o !== b && o.fix)) { b.fix = true; yield* walk(b, m.x, m.z - 1); yield 0.6; g.handle(b.pid, { t: 'fix', id: m.id }); b.fix = false; } }
      if (T() > b.pizza) { b.pizza = T() + vary(4200); yield vary(300); }
      if (T() > b.rest) { b.rest = T() + vary(900); yield vary(60, 0.6); }
      if (T() > b.look) { b.look = T() + vary(45, 0.4); yield* shop(b); }
      if (b.builder && S.act > 1) yield* buildSome(b);
      if (S.event?.type === 'sync' && beers(b)) yield* drinkAll(b);
      yield* gather(b); yield* drinkAll(b); yield* deposit(b);
      yield vary(0.8);
    }
  }
  for (const b of bots) b.it = brain(b);

  // ---- Lauf
  let lastAct = 1, t0 = 0, pA = 0, h0 = 0; const minute = { next: 60 };
  let looLow = 0, powLow = 0, ticks = 0;
  while (!S.won && T() < hours * 3600) {
    const before = S.total; g.step(dt); R.auto[S.act - 1] += S.total - before; R.mach[S.act - 1] += S.rate * dt;
    for (const b of bots) while (b.wake <= T()) b.wake = Math.max(b.wake, T() - dt) + b.it.next().value;
    ticks++; if (g.info.looF < 0.97) looLow++; if (g.info.powF < 0.97) powLow++;
    if (S.act !== lastAct || S.won) {
      R.acts.push(T()); say(`===== Akt ${lastAct} fertig, ${fmt(S.total)} Trichter, Rate ${S.rate.toFixed(2)}/s, ${S.pps.toFixed(1)} P/s, ${S.buildings.length} Gebäude`);
      R.loo.push(looLow / ticks); R.pow.push(powLow / ticks); looLow = powLow = ticks = 0;
      R.purse.push([S.points, S.pfand, S.legends].map(Math.round)); lastAct = S.act;
    }
    if (T() > minute.next) {
      minute.next += 300;
      if (ticks % 1 === 0) say(`-- ${fmt(S.total)} T, ${fmt(S.points)} P, ${fmt(S.pfand)} €, ${S.legends} L, ${S.rate.toFixed(2)}/s, ${S.pps.toFixed(1)} P/s, Klo ${g.info.looF.toFixed(2)}, Strom ${g.info.powF.toFixed(2)}, ${JSON.stringify(g.info.counts)}`);
    }
    if (ticks % 50 === 0) for (const e of g.drain()) if (e.msg.t === 'event' && e.msg.result) R.events[e.msg.result.type] = (R.events[e.msg.result.type] || 0) + (e.msg.result.ok ? 1 : 0);
  }
  R.won = S.won; R.time = T(); R.total = S.total;
  const lv = TREE.reduce((a, n) => a + (S.levels[n.id] || 0), 0); R.tree = lv / TREE.reduce((a, n) => a + n.max, 0); R.nodes = TREE.filter((n) => S.levels[n.id]).length;
  R.missing = TREE.filter((n) => (S.levels[n.id] || 0) < n.max).map((n) => `${n.id}(${S.levels[n.id] || 0}/${n.max})`);
  R.counts = g.info.counts; R.legends = S.legends;
  const all = [0, ...R.buys, T()]; for (let i = 1; i < all.length; i++) R.gaps.push([all[i] - all[i - 1], all[i - 1]]);
  R.gaps.sort((a, b) => b[0] - a[0]);
  return R;
}

export const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
export function report(R) {
  const pc = (v) => Math.round(v * 100) + '%';
  const per = Array.from({ length: Math.ceil(R.time / 600) }, (_, i) => R.buys.filter((t) => t >= i * 600 && t < (i + 1) * 600).length);
  return [
    `Seed ${R.seed}: ${R.won ? 'SIEG' : 'NICHT FERTIG'} nach ${clock(R.time)} | Aktenden ${R.acts.map(clock).join(' ')} | erster Kauf ${Math.round(R.firstBuy)} s | Skilltree ${pc(R.tree)}, ${R.nodes} Knoten | ${R.placed} Bauten`,
    `  Handanteil je Akt ${R.hand.map((h, i) => pc(h / Math.max(1, h + R.auto[i] + R.sync[i]))).join(' ')} (Maschinen ${R.mach.map((h, i) => pc(h / Math.max(1, R.hand[i] + R.auto[i] + R.sync[i]))).join(' ')}, Synchron ${R.sync.map((h, i) => pc(h / Math.max(1, h + R.auto[i] + R.hand[i]))).join(' ')})`,
    `  Käufe je 10 min ${per.join(' ')} | längste Lücken ${R.gaps.slice(0, 3).map(([d, t]) => `${Math.round(d)} s @${clock(t)}`).join(', ')}`,
    `  Zeitanteil mit Engpass: Klo ${R.loo.map(pc).join(' ')}, Strom ${R.pow.map(pc).join(' ')} | Kasse je Aktende [Punkte, Pfand, Legenden] ${JSON.stringify(R.purse)}`,
    `  Events ${JSON.stringify(R.events)} | Gebäude ${JSON.stringify(R.counts)} | Ablehnungen ${JSON.stringify(R.errors)}`,
    `  Freischaltungen ${R.unlocks.map(([t, b]) => `${b} ${clock(t)}`).join(', ')}`,
    `  offen: ${R.missing.join(' ') || 'nichts'}`,
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
  for (const seed of String(opt('seeds', '1')).split(',').map(Number)) {
    const R = simulate({ seed, players: +opt('players', 4), builders: +opt('builders', 2), place: +opt('place', 1.5), skill: +opt('skill', 0.75), hours: +opt('hours', 9), log: a.includes('--log') });
    console.log(a.includes('--json') ? JSON.stringify(R) : report(R));
  }
}
