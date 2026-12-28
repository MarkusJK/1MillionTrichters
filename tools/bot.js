// Simuliertes Team gegen die echte Engine. Aufruf:
//   node tools/bot.js [--seeds 1,2,3] [--players 4] [--builders 2] [--place 1.5] [--skill 0.75] [--hours 9] [--log] [--json]
// place = Sekunden je gesetztem Gebäude, skill = Anteil sauberer Trichter.
import { createGame } from '../server/engine/game.js';
import { ACTS, BUILDINGS, FIXTURES, MK, canUpgrade, fmt } from '../shared/defs.js';
import { nodeCost } from '../shared/stats.js';
import { TREE } from '../shared/tree.js';
import { PROJECTS, SUPPORT, SWITCHES } from './blueprints.js';

const CREWS = ['markus', 'richard', 'max', 'franz', 'erik', 'sebastian', 'plinski', 'paul'];
const WEIGHT = { npcCount: 4, handSize: 5, gulpCans: 4, maltBatch: 6, brewBatch: 6, funnelMult: 5, funnelSpeed: 3, machineSpeed: 4, pointMult: 3, coldQ: 2, premiumQ: 3, handSeconds: 3, handPoints: 2, carryCap: 1.6, handTime: 2, spawnRate: 2, canSize: 3, npcSize: 2, brewSpeed: 2, looCap: 2, powerCap: 2, buildCost: 2, pfandMult: 2 };
const weight = (n) => Math.max(...n.effects.map((e) => (e.unlock ? 9 : e.stat === 'harpRange' || e.stat === 'dual' ? 8 : WEIGHT[e.stat] || 1)));

// Anteil der Runden, in denen jemand noch von Hand trichtert. Annahme: je mehr Fabrik, desto weniger Lust.
const DUTY = [1, 0.95, 0.7, 0.5, 0.4];

export function simulate({ seed = 1, players = 4, builders = 2, place = 1.5, skill = 0.75, hours = 9, log = false } = {}) {
  const g = createGame({ seed }), S = g.state, dt = 0.1;
  let r = seed * 7919 + 13; const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
  const vary = (v, s = 0.25) => v * (1 + (rnd() * 2 - 1) * s);
  const T = () => S.rt;
  const R = { seed, acts: [], buys: [], gaps: [], hand: [0, 0, 0, 0, 0], auto: [0, 0, 0, 0, 0], sync: [0, 0, 0, 0, 0], mach: [0, 0, 0, 0, 0], loo: [], pow: [], unlocks: [], purse: [], errors: {}, events: {}, placed: 0, firstBuy: 0, handPts: 0, mk: [], orders: [0, 0, 0], limit: {}, busy: { hand: [0, 0, 0, 0, 0], all: [0, 0, 0, 0, 0] }, snap: {} };
  const spent = { tree: 0, build: 0 };
  const queue = [], most = {}, done = new Set(), util = new Map();
  let pending = 0, wish = null; // gewünschter Ausbau {m, c}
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
    const want = Math.min(cap(), Math.max(3, Math.floor(b.p.stats.gulpCans) * Math.floor(b.p.stats.dual) * 2));
    while (beers(b) < want && T() < end) {
      const H = b.p.stats;
      if (H.harpRange > 0 && T() - (b.harp || -99) > H.harpCd) {
        let hit = null, hn = 1; const ps = [...S.pickups.values()].filter((c) => Math.hypot(c.x - b.p.x, c.z - b.p.z) < H.harpRange);
        for (const c of ps) { const n = ps.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < H.harpRadius).length; if (n > hn) { hn = n; hit = c; } }
        if (hit) { yield vary(1.4); b.harp = T(); g.handle(b.pid, { t: 'harpoon', x: hit.x + rnd() - 0.5, z: hit.z + rnd() - 0.5 }); continue; }
      }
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
        for (const e of n.effects) if (e.unlock || e.stat === 'dual' || (e.stat === 'harpRange' && n.key)) R.unlocks.push([T(), e.unlock || n.name]);
        done = true; yield vary(1.8); break;
      }
      if (!done) return;
    }
  }
  /** Was fehlt gerade am meisten: Versorgung, nächstes Projekt oder Ausbau der Engpassmaschine? */
  function plan() {
    wish = null;
    if (queue.length || pending || S.act < 2) return;
    const i = g.info, spot = (k) => { for (let a = 3; a <= S.act; a++) for (const [x, z] of SUPPORT[k][a] || []) if (g.unlock.has(k) && !g.canPlace(k, x, z)) return [x, z]; return null; };
    if (S.act >= 3) for (const [k, need] of [['loo', i.loo], ['solar', i.pow]]) if (need[0] > need[1] * 0.97) {
      const p = spot(k); if (p) { queue.push({ b: k, x: p[0], z: p[1], r: 0 }); if (need[0] > need[1] * 1.1) return; }
    }
    if (queue.length) return;
    if (g.unlock.has('dj') && S.pfand > g.price('dj') * 1.5) { const p = spot('dj'); if (p) { queue.push({ b: 'dj', x: p[0], z: p[1], r: 0 }); return; } }
    // Ausbau: Maschine, die ohne Pause läuft, während die Nachbarn warten
    const ups = S.buildings.filter((m) => canUpgrade(m.b) && m.b !== 'versand' && m.lv < 3 && g.unlock.has(MK.unlock[m.lv]) && (util.get(m.id) || 0) > 0.85)
      .map((m) => ({ m, c: g.price(m.b) * MK.up[m.lv], cur: BUILDINGS[m.b].currency })).sort((p, q) => p.m.lv - q.m.lv || p.c / worth(p) - q.c / worth(q));
    const up = ups.find((e) => S[e.cur] >= e.c) || ups[0]; // liegt für die eine Währung nichts bereit, wird mit der anderen ausgebaut
    const next = PROJECTS.find((P) => !done.has(P.id) && P.act <= S.act && P.needs.every((u) => g.unlock.has(u)) && (P.after || []).every((d) => done.has(d)) && !(P.unless || []).some((d) => done.has(d)));
    let cost = 0, pf = 0; if (next) { const n = {}; for (const [b] of next.parts) { const c = g.price(b) * BUILDINGS[b].growth ** (n[b] || 0); n[b] = (n[b] || 0) + 1; if (BUILDINGS[b].currency === 'points') cost += c; else pf += c; } }
    const wait = 240 + 60 * S.act, okay = next && cost < S.points + wait * Math.max(0.5, S.pps) && pf < S.pfand * 1.5 + 40;
    // Vier Maschinen auszubauen bringt etwa so viel wie eine neue Reihe; das Team nimmt, was billiger ist
    if (up && (!okay || up.c * 4 * next.gain < worthCost(up, cost, pf))) { wish = up; if (rnd() < 0.05) say(`.. spart auf ${up.m.b} Mk ${up.m.lv + 1}: ${fmt(up.c)} ${up.cur}`); return; }
    if (!okay) return;
    done.add(next.id); say(`-> Projekt ${next.id}`);
    for (const [x, z] of next.del || []) queue.push({ del: true, x, z });
    for (const [b, x, z, r] of next.parts) queue.push({ b, x, z, r });
  }
  const worth = (e) => (e.m.b === 'malt' || e.m.b === 'kettle' ? 2 : 1);
  const worthCost = (e, cost, pf) => (e.cur === 'points' ? cost : pf + 1);
  function* buildSome(b) {
    plan();
    if (wish && S[wish.cur] >= wish.c && S.buildings.includes(wish.m)) {
      const { m, c, cur } = wish; wish = null;
      yield* walk(b, m.x, m.z - 1); yield vary(place); const lv = m.lv;
      g.handle(b.pid, { t: 'upgrade', x: m.x, z: m.z });
      if (m.lv > lv) { if (cur === 'points') spent.build += c; util.set(m.id, 0.5); R.mk.push(m.lv); bought(`${m.b} auf Mk ${m.lv} (${fmt(c)})`); }
      return;
    }
    for (let k = 0; k < 20 && queue.length; k++) {
      const j = queue[0];
      if (j.del) { queue.shift(); yield* walk(b, j.x, j.z - 1); yield vary(0.5); g.handle(b.pid, { t: 'remove', x: j.x, z: j.z }); continue; }
      const cur = BUILDINGS[j.b].currency;
      if (S[cur] < g.price(j.b)) return;
      queue.shift(); pending++;
      if (Math.hypot(b.p.x - j.x, b.p.z - j.z) > 6) yield* walk(b, j.x, Math.max(0.5, j.z - 2));
      yield vary(j.b === 'belt' ? place * 0.35 : place); // Bänder zieht man
      const no = g.canPlace(j.b, j.x, j.z), c = g.price(j.b); pending--; if (no) { R.errors[no] = (R.errors[no] || 0) + 1; say(`! ${j.b} ${j.x},${j.z} ${no}`); continue; }
      if (S[cur] < c) { queue.unshift(j); return; }
      if (cur === 'points') spent.build += c;
      g.handle(b.pid, { t: 'build', b: j.b, x: j.x, z: j.z, r: j.r }); R.placed++;
      const now = g.info.counts[j.b] || 0; if (now > (most[j.b] || 0)) { most[j.b] = now; if (j.b !== 'belt') bought(`baut ${j.b} Nr. ${now}`); } // Bänder und Umbau zählen nicht als Kauf
    }
    if (!queue.length) yield vary(6); // Nachdenken, Streiten, Bier holen
  }
  /** Aufträge: annehmen, was über die Stege zu schaffen ist, und dafür die Weichen umstellen. Danach zurück. */
  let turned = [];
  function* turn(b, w, toPier) {
    yield* walk(b, w.x, w.z - 1); yield vary(1.5);
    g.handle(b.pid, { t: 'remove', x: w.x, z: w.z }); g.handle(b.pid, { t: 'build', b: toPier ? 'belt' : 'splitter', x: w.x, z: w.z, r: toPier ? w.r : w.back });
  }
  function* orders(b) {
    const O = S.orders; if (S.act < 3) return;
    if (turned.length && (!O.active || O.active.got >= O.active.n)) { const l = turned; turned = []; for (const w of l) yield* turn(b, w, false); return; }
    if (O.active || turned.length || T() - (b.order || 0) < 1000 || S.total > ACTS[S.act - 1].goal * 0.85 || S.points > 400 * S.pps) return; // Trichter oder Punkte? Nur bei leerer Kasse
    const ws = SWITCHES.filter((w) => done.has(w.pier) && w.lines.some((l) => done.has(l)) && g.at(w.x, w.z)?.b === 'splitter'); if (!ws.length) return;
    const all = SWITCHES.flatMap((w) => w.lines).filter((l) => done.has(l)).length, mine = ws.flatMap((w) => w.lines).filter((l) => done.has(l)).length;
    const o = O.offers.filter((o) => o.kind === 'premium' && S.flow.premium[0] * mine / all * (o.sec - 45) / 60 > o.n * 1.1).sort((a, c) => c.reward.legends - a.reward.legends)[0];
    if (!o) return;
    yield vary(6); g.handle(b.pid, { t: 'order', id: o.id }); if (!O.active) return;
    b.order = T(); R.orders[0]++; say(`Auftrag ${o.name}: ${o.n} ${o.kind}, ${fmt(o.reward.points)} P, ${o.reward.legends} L`);
    turned = ws; for (const w of ws) yield* turn(b, w, true);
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
      if (S.act > 2 && b.i === players - 1) yield* orders(b);
      const t1 = T(), a1 = S.act - 1;
      if (rnd() < DUTY[a1]) { yield* gather(b); yield* drinkAll(b); yield* deposit(b); R.busy.hand[a1] += T() - t1; } else yield vary(14); // sonst: Leitstand, Planung, Rundgang
      R.busy.all[a1] += T() - t1;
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
    ticks++;
    if (ticks % 20 === 0) for (const m of S.buildings) if (m.machine) util.set(m.id, (util.get(m.id) ?? 0.5) * 0.95 + (m.cur && m.out.length < 3 ? 0.05 : 0));
    if (ticks % 600 === 0 && S.act >= 3) { // welcher Maschinentyp läuft am Anschlag und bremst damit?
      const by = {}; for (const m of S.buildings) if (m.machine && m.def.power !== undefined && util.has(m.id)) (by[m.b] ||= []).push(util.get(m.id));
      const top = g.info.powF < 0.97 ? 'Strom' : g.info.looF < 0.97 ? 'Klo' : Object.entries(by).filter(([k]) => k !== 'versand' && k !== 'pfand').map(([k, v]) => [k, v.reduce((a, c) => a + c, 0) / v.length]).sort((a, c) => c[1] - a[1])[0]?.[0];
      if (top) { const L = (R.limit[S.act] ||= {}); L[top] = (L[top] || 0) + 1; }
    }
    if (g.info.looF < 0.97) looLow++; if (g.info.powF < 0.97) powLow++;
    if (S.act !== lastAct || S.won) {
      R.acts.push(T()); say(`===== Akt ${lastAct} fertig, ${fmt(S.total)} Trichter, Rate ${S.rate.toFixed(2)}/s, ${S.pps.toFixed(1)} P/s, ${S.buildings.length} Gebäude`);
      R.loo.push(looLow / ticks); R.pow.push(powLow / ticks); looLow = powLow = ticks = 0;
      R.snap[lastAct] = S.buildings.map((m) => [m.b, m.x, m.z, m.r, m.lv]); R.purse.push([S.points, S.pfand, S.legends].map(Math.round)); lastAct = S.act;
    }
    if (T() > minute.next) {
      minute.next += 300;
      if (ticks % 1 === 0) say(`-- ${fmt(S.total)} T, ${fmt(S.points)} P, ${fmt(S.pfand)} €, ${S.legends} L, ${S.rate.toFixed(2)}/s, ${S.pps.toFixed(1)} P/s, Klo ${g.info.looF.toFixed(2)}, Strom ${g.info.powF.toFixed(2)}, ${JSON.stringify(g.info.counts)}`);
    }
    if (ticks % 50 === 0) for (const e of g.drain()) if (e.msg.k === 'order') R.orders[e.msg.ok ? 1 : 2]++; else if (e.msg.t === 'event' && e.msg.result) R.events[e.msg.result.type] = (R.events[e.msg.result.type] || 0) + (e.msg.result.ok ? 1 : 0);
  }
  R.won = S.won; R.time = T(); R.total = S.total;
  const lv = TREE.reduce((a, n) => a + (S.levels[n.id] || 0), 0); R.tree = lv / TREE.reduce((a, n) => a + n.max, 0); R.nodes = TREE.filter((n) => S.levels[n.id]).length;
  R.missing = TREE.filter((n) => (S.levels[n.id] || 0) < n.max).map((n) => `${n.id}(${S.levels[n.id] || 0}/${n.max})`);
  R.counts = g.info.counts; R.lv = [1, 2, 3].map((l) => S.buildings.filter((m) => canUpgrade(m.b) && m.lv === l).length); R.legends = S.legends;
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
    `  Zeit mit Handarbeit je Akt ${R.busy.hand.map((h, i) => pc(h / Math.max(1, R.busy.all[i]))).join(' ')} | Maschinen Mk1/2/3 ${R.lv.join('/')} | Aufträge ${R.orders[0]} angenommen, ${R.orders[1]} geschafft | Engpass (Minuten) ${JSON.stringify(R.limit)}`,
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
