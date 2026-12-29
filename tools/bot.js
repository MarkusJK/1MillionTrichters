// Simuliertes Team gegen die echte Engine. Aufruf:
//   node tools/bot.js [--seeds 1,2,3] [--players 4] [--builders 2] [--place 1.5] [--skill 0.75] [--hours 9] [--base] [--skip D,E] [--log] [--json]
// place = Sekunden je Bauteil, skill = Anteil sauberer Trichter, --base = Vergleich: baut nur die Grundkette (Malz bis Pfand), davon beliebig viele. --skip = einzelne Projekte weglassen.
import { createGame } from '../server/engine/game.js';
import { ACTS, BUILDINGS, FIXTURES, PONTON, TIERS, canUpgrade, fmt, maxTier, pontonError, tierName, tierOpen } from '../shared/defs.js';
import { nodeCost } from '../shared/stats.js';
import { TREE } from '../shared/tree.js';
import { SHOP, shopAct, shopById, shopCost } from '../shared/shop.js';
import { PROJECTS, BASE_ONLY, RING, SUPPORT, SWITCHES, GATES } from './blueprints.js';

const CREWS = ['markus', 'richard', 'max', 'franz', 'erik', 'sebastian', 'plinski', 'paul'];
// Was ein Team ungefähr für wichtig hält. Fabrikmenge vor Punkten vor Bequemlichkeit.
const WEIGHT = { npcCount: 4, handSize: 5, gulpCans: 4, maltBatch: 8, brewBatch: 8, funnelMult: 7, funnelSpeed: 3, machineSpeed: 5, pointMult: 4, coldQ: 2, exportQ: 2, premiumQ: 4, radlerQ: 2, bockQ: 4, kosmosQ: 6, wurstMax: 4, thirstMult: 2,
  handPoints: 2, carryCap: 1.6, handTime: 2, spawnRate: 2, canSize: 3, npcSize: 2, brewSpeed: 3, coolSpeed: 2, refineSpeed: 2, hopsSpeed: 2, mixSpeed: 2, bockSpeed: 3, domSpeed: 4, looCap: 2, powerCap: 2, buildCost: 3, pfandMult: 4, korbCap: 1.5 };
const weight = (n) => Math.max(...n.effects.map((e) => WEIGHT[e.stat] || 1));

export function simulate({ seed = 1, players = 4, builders = 2, place = 1.5, skill = 0.75, hours = 9, log = false, base = false, skip = [] } = {}) {
  const g = createGame({ seed }), S = g.state, dt = 0.1, PLAN = (base ? BASE_ONLY : PROJECTS).filter((P) => !skip.some((s) => P.id === s || P.id.replace(/-?\d+$/, '') === s));
  let r = seed * 7919 + 13; const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647; };
  const vary = (v, s = 0.25) => v * (1 + (rnd() * 2 - 1) * s);
  const T = () => S.rt, zero = () => [0, 0, 0, 0, 0];
  const R = { seed, acts: [], rates: [], buys: [], gaps: [], hand: zero(), gun: zero(), auto: zero(), sync: zero(), mach: zero(), loo: [], pow: [], kiosk: [], purse: [], errors: {}, events: {}, placed: 0, firstBuy: 0, mk: 0, pontons: [], orders: [0, 0, 0], limit: {}, busy: { hand: zero(), all: zero() }, snap: {}, made: {}, marks: [] };
  const queue = [], most = {}, done = new Set(), util = new Map();
  let pending = 0, wish = null, advancer = null, turned = [], closed = new Set(), earn = 0, lastPf = 0, spentPf = 0, tight = null;

  const say = (s) => log && console.log(`${clock(T())}  ${s}`);
  const bought = (what) => { R.buys.push(T()); if (!R.firstBuy) R.firstBuy = T(); say(what); };
  const has = (t) => g.unlock.has('tool:' + t);
  const kiosk = (s) => shopCost(s, S.shop[s.id] || 0);
  const openShop = () => SHOP.filter((s) => (S.shop[s.id] || 0) < s.max && shopAct(s, S.shop[s.id] || 0) <= S.act && s.req.every((q) => S.shop[q]));
  const bots = CREWS.slice(0, players).map((crew, i) => {
    const pid = g.join(crew, 't' + i);
    return { pid, p: S.players.get(pid), i, builder: i < builders, wake: vary(2), look: vary(60), rest: vary(900), pizza: vary(4200), it: null, cd: {} };
  });
  const open = (list, have) => list.filter((n) => (have[n.id] || 0) < n.max && n.act <= S.act && (!n.req.length || (n.any ? n.req.some((q) => have[q]) : n.req.every((q) => have[q]))));
  const act = (b, msg) => g.handle(b.pid, msg);
  const pay = (b, msg) => { const p0 = S.pfand; act(b, msg); spentPf += p0 - S.pfand; };

  // ---- Bausteine des Verhaltens (Generatoren, yield = Sekunden warten)
  function* walk(b, x, z, w) {
    for (;;) {
      const dx = x - b.p.x, dz = z - b.p.z, d = Math.hypot(dx, dz);
      if (d < 0.3) return;
      const v = (w ? b.p.stats.swimSpeed : b.p.stats.moveSpeed) / (S.act > 1 && !w ? 1.25 : 1.1), s = Math.min(d, v * 0.5); // Umwege um Gebäude
      yield s / v;
      act(b, { t: 'pos', p: [b.p.x + dx / d * s, w ? -0.7 : 0, b.p.z + dz / d * s], yaw: 0, pitch: 0, a: w ? 'swim' : 'walk' });
    }
  }
  const near = function* (b, x, z, range, w) { const d = Math.hypot(b.p.x - x, b.p.z - z); if (d > range) { const k = (d - range * 0.8) / d; yield* walk(b, b.p.x + (x - b.p.x) * k, b.p.z + (z - b.p.z) * k, w); } };
  const BEER = new Set(['warm', 'cold', 'export', 'radler', 'premium', 'bock', 'kosmos']);
  const count = (l) => l.reduce((a, c) => a + BEER.has(c.k), 0), beers = (b) => count(b.p.carry) + count(b.p.tank);
  const room = (b) => Math.floor(b.p.stats.carryCap) + (has('sauger') ? Math.floor(b.p.stats.suckTank) : 0);
  function* drinkAll(b) {
    while (beers(b)) {
      if (S.event?.type === 'wapo') { if (b.ev !== S.event) { b.ev = S.event; b.ok = rnd() < 0.88; } if (b.ok) { yield 2; continue; } }
      const st = b.p.stats, kater = S.katerEnd > T() ? 1.3 : 1, ht = st.handTime * kater, f0 = S.total, ev = S.event;
      const group = Math.floor(st.gulpCans) * Math.floor(st.dual);
      // Zapfpistole lohnt sich, wenn eine große Trichtermaschine in der Nähe steht und das Trichtern langsamer wäre
      let gun = null;
      if (has('pistole') && ev?.type !== 'sync') for (const m of S.buildings) if (m.def.funnel && m.takes.cold) { const d = Math.hypot(m.x + 1 - b.p.x, m.z + 1 - b.p.z), v = m.def.funnel - d * 0.05; if (!gun || v > gun.v) gun = { m, d, v }; }
      if (gun && gun.d < 25 && st.gunRate * st.gunMult * gun.m.def.funnel > Math.min(group, beers(b)) / (4 * ht + 0.8)) {
        const { m } = gun; yield* near(b, m.x + 1, m.z + 1, st.gunRange * 0.8);
        for (let i = 0; i < 30 && beers(b) && S.event?.type !== 'wapo'; i++) { yield 1 / st.gunRate; const t0 = S.total; act(b, { t: 'gun', e: 'b', id: m.id }); if (S.total === t0) break; R.gun[S.act - 1] += S.total - t0; R.hand[S.act - 1] += S.total - t0; }
        yield 0.5; continue;
      }
      act(b, { t: 'drink', start: true });
      const clean = rnd() < Math.min(0.95, skill + 0.08 * (st.handFoam - 1));
      const time = vary(4 * ht / (1 + 0.2 * (st.handFoam - 1)), 0.18) * (clean ? 1 : 1.25) / (0.7 + skill * 0.4);
      yield time;
      const f1 = S.total; act(b, { t: 'drink', time, clean });
      const f = S.total - f1; if (ev?.type === 'sync' && !S.event) R.sync[S.act - 1] += f; else R.hand[S.act - 1] += f;
      yield vary(0.8); if (S.total < f0) return;
    }
  }
  /** Dichteste Stelle im Umkreis */
  function cluster(b, range, rad) {
    let hit = null, n = 0; const ps = [...S.pickups.values()].filter((c) => !c.d && Math.hypot(c.x - b.p.x, c.z - b.p.z) < range);
    for (const c of ps) { const k = ps.reduce((a, o) => a + (Math.hypot(o.x - c.x, o.z - c.z) < rad), 0) - Math.hypot(c.x - b.p.x, c.z - b.p.z) * 0.02; if (k > n) { n = k; hit = c; } }
    return hit && { x: hit.x, z: hit.z, w: hit.w, n };
  }
  function* gather(b, limit = 40) {
    const end = T() + limit, st0 = b.p.stats, want = Math.min(room(b), Math.max(3, Math.floor(st0.gulpCans) * Math.floor(st0.dual) * 2));
    if (has('drohne') && T() - (b.cd.dr || -999) > 90) { b.cd.dr = T(); yield 1; act(b, { t: 'drone', x: b.p.x, z: b.p.z }); }
    while (beers(b) < want && T() < end) {
      if (S.event?.type === 'sync' && beers(b) && !S.event.got[b.pid]) return;
      const H = b.p.stats;
      if (has('harpune') && T() - (b.cd.ha || -99) > H.harpCd) {
        const c = cluster(b, H.harpRange, H.harpRadius);
        if (c && c.n > 1.5) {
          if (has('boje') && T() - (b.cd.bo || -99) > H.buoyCd) { b.cd.bo = T(); const u = cluster(b, H.buoyRange, H.buoyRadius); if (u) { yield vary(1.2); act(b, { t: 'buoy', x: u.x, z: u.z }); yield 3; yield vary(1); b.cd.ha = T(); act(b, { t: 'harpoon', x: u.x, z: u.z }); continue; } }
          yield vary(1.3); b.cd.ha = T(); act(b, { t: 'harpoon', x: c.x + rnd() - 0.5, z: c.z + rnd() - 0.5 }); continue;
        }
      }
      let best = null, bd = 1e9;
      for (const c of S.pickups.values()) {
        if (c.d || c.claim || bots.some((o) => o !== b && o.goal === c.id)) continue;
        const d = Math.hypot(c.x - b.p.x, c.z - b.p.z) / (c.w ? H.swimSpeed : H.moveSpeed) + (c.w && b.p.y >= 0 ? 2.5 : 0);
        if (d < bd) { bd = d; best = c; }
      }
      if (!best) { yield 1; continue; }
      const suck = has('sauger') && b.p.tank.length < Math.floor(H.suckTank), net = has('kescher');
      b.goal = best.id; yield* near(b, best.x, best.z, suck ? H.suckRange : net ? H.netReach : H.reach * 0.8, best.w); b.goal = 0;
      if (suck) {
        const ids = [...S.pickups.values()].filter((c) => !c.d && Math.hypot(c.x - b.p.x, c.z - b.p.z) < H.suckRange).slice(0, Math.max(1, Math.round(H.suckRate / 2))).map((c) => c.id);
        yield 0.5; act(b, { t: 'pick', ids, suck: true });
      } else if (net) { yield vary(Math.max(0.6, H.netCd)); act(b, { t: 'net', x: best.x, z: best.z }); } else { yield vary(0.7); act(b, { t: 'pick', ids: [best.id] }); }
    }
    const d = ACTS[S.act - 1].deck; if (b.p.y < 0) yield* walk(b, Math.max(d.x0 + 1, Math.min(d.x1 - 1, b.p.x)), Math.min(d.z1 - 1, b.p.z), 1);
  }
  /** Volle Dosen in den nächsten Korb, solange der nicht überquillt */
  function* fillKorb(b) {
    if (S.event?.type === 'sync' || !beers(b)) return;
    const l = S.buildings.filter((m) => m.b === 'korb' && m.nx && m.out.length < Math.min(m.cap * 0.6, 30)).map((m) => ({ m, d: Math.hypot(m.x + 1 - b.p.x, m.z + 1 - b.p.z) })).filter((e) => e.d < 25).sort((p, q) => p.d - q.d)[0];
    if (!l) return; yield* near(b, l.m.x + 1, l.m.z + 1, b.p.stats.reach); yield vary(0.6); act(b, { t: 'put', id: l.m.id }); if (b.p.tank.length) for (let i = 0; i < 6 && b.p.tank.length && l.m.out.length < l.m.cap; i++) { yield 0.5; act(b, { t: 'blow', id: l.m.id }); }
  }
  function* deposit(b) {
    const e = b.p.carry.find((c) => c.k === 'empty'); if (!e) return;
    if (e.n * 0.25 * g.stats.pfandMult < Math.max(1.5, earn * 12)) return; // lohnt den Weg nicht
    const f = FIXTURES.find((f) => f.id === 'pfandbox'); yield* walk(b, f.x, f.z + 1); yield 0.5; act(b, { t: 'deposit' });
  }
  /** Skilltree: billig im Verhältnis zum Nutzen zuerst, Schlüsselknoten werden angespart. Kiosk: Werkzeug und Ausrüstung aus dem Pfand, das nicht gerade verplant ist. */
  function* shop(b) {
    yield vary(3);
    for (let k = 0; k < 4; k++) {
      let ok = false;
      const list = open(TREE, S.levels).map((n) => ({ n, c: nodeCost(n, S.levels[n.id] || 0) })).sort((a, c) => a.c / weight(a.n) - c.c / weight(c.n));
      const save = list.find((e) => e.n.key && e.n.cur === 'points' && e.c < S.points + 240 * Math.max(0.5, S.pps));
      for (const { n, c } of list) {
        const have = S[n.cur]; if (have < c) continue;
        if (n.cur === 'points' && save && save.n !== n && c > (have - save.c) && c > 0.25 * have) continue;
        act(b, { t: 'buy', node: n.id }); bought(`${n.name} ${S.levels[n.id]}/${n.max} (${fmt(c)} ${n.cur})`);
        ok = true; yield vary(1.8); break;
      }
      if (!ok) break;
    }
    if (S.act === 1 && !done.has('A1') && S.shop.w_kescher) return; // erst die Minifabrik
    const gear = openShop().filter((s) => s.cat === 'tool' || s.cat === 'gear').map((s) => ({ s, c: kiosk(s) })).sort((a, c) => a.c - c.c);
    for (const { s, c } of gear) if (c <= S.pfand * (S.act === 1 ? (queue.length ? 0 : 1) : S.shop[s.id] ? 0.2 : 0.6)) { yield* buyShop(b, s.id); break; }
  }
  function* buyShop(b, id) {
    const s = shopById[id]; yield vary(1.5);
    const l = S.shop[id] || 0, c = kiosk(s); if (l >= s.max || S.pfand < c) return false;
    pay(b, { t: 'shop', id }); if ((S.shop[id] || 0) === l) return false;
    if (!l || s.cat === 'tier') R.kiosk.push([T(), s.cat === 'tier' ? tierName(s.b, l + 2) : s.name]); bought(`Kiosk: ${s.name}${s.max > 1 ? ` ${l + 1}/${s.max}` : ''} (${fmt(c)} €)`); return true;
  }
  /** Fehlende Baupläne samt Vorstufen */
  const plansFor = (parts) => { const out = []; const add = (id) => { if (!shopById[id] || S.shop[id] || out.includes(id)) return; shopById[id].req.forEach(add); out.push(id); }; for (const [b] of parts) add('b_' + b); return out; };
  /** Was fehlt gerade am meisten: Versorgung, nächstes Projekt oder Ausbau der Engpassmaschine? */
  const hub = (m) => (['megafunnel', 'moonfunnel', 'dom', 'sudhaus', 'packer', 'refiner', 'hops', 'bocktank'].includes(m.b) || (m.b === 'pfand' && m.z > 30) ? 0 : 1); // durch die muss alles durch
  const needPontons = (parts) => { const out = []; for (const [b, x, z] of parts) { const want = RING.find(([a, c]) => x >= a && x < a + 8 && z >= c && z < c + 8); if (want && !g.deck.has(x, z)) { const i = RING.indexOf(want); for (const j of [i % 2 && i !== 5 ? i - 2 : i === 5 ? 3 : i - 2, i]) if (j >= 0 && !g.deck.has(...RING[j]) && !out.includes(RING[j])) out.push(RING[j]); } } return out; };
  /** Nächster Ausbau eines Bauteils: Kioskstufe, falls noch zu, und die ausgelasteten Exemplare der niedrigsten Stufe */
  function upgradesOf(b) {
    const own = S.buildings.filter((m) => m.b === b); if (!own.length) return null;
    const passive = b === 'korb' || b === 'belt' || b === 'solar' || b === 'loo', hot = own.filter((m) => m.lv < maxTier(b) && (passive || (util.get(m.id) || 0) > 0.8)).sort((p, q) => p.lv - q.lv); if (!hot.length) return null;
    const lv = hot[0].lv, list = hot.filter((m) => m.lv === lv), s = shopById['u_' + b], closed = !tierOpen(S.shop, b, lv + 1); if (closed && shopAct(s, lv - 1) > S.act) return null;
    const t0 = TIERS[b][lv - 1], t1 = TIERS[b][lv], unit = g.tierPrice(b, lv, lv + 1), n = b === 'belt' ? list.length : Math.max(1, Math.min(list.length, closed ? 4 : 1)), c = (closed ? kiosk(s) : 0) + unit * n;
    const v = b === 'korb' ? [2, 6][lv - 1] * n : b === 'belt' ? (S.act >= 4 ? 12 : 2) * lv : (t1.speed - t0.speed) * (hub({ b, z: 99 }) ? 0.4 : 1) * (b === 'grill' ? 1.2 : 1) * n * t0.speed ** 0.3 * (b === tight ? 5 : 1); // Leitstand sagt: hier klemmt es
    return { b, lv, list: list.slice(0, n), closed, c, unit, v };
  }
  function plan() {
    wish = null;
    if (queue.length || pending) return;
    const i = g.info, spot = (k) => { for (let a = 3; a <= S.act; a++) for (const [x, z] of SUPPORT[k][a] || []) if (g.unlock.has(k) && (!g.canPlace(k, x, z) || (needPontons([[k, x, z]]).length && !g.at(x, z)))) return [x, z]; return null; };
    if (S.act >= 3) for (const [k, need] of [['loo', i.loo], ['solar', i.pow]]) if (need[0] > need[1] * 0.97) {
      if (!g.unlock.has(k)) { wish = { plans: ['b_' + k], c: kiosk(shopById['b_' + k]) }; return; }
      const old = upgradesOf(k), p = spot(k); if (old && (!p || !old.closed || old.c < S.pfand) && (!p || S.buildings.filter((m) => m.b === k).length >= 2)) { wish = old; return; }
      if (p) { const no = needPontons([[k, ...p]]); for (const q of no) queue.push({ ponton: q }); queue.push({ b: k, x: p[0], z: p[1], r: 0 }); if (need[0] > need[1] * 1.1) return; }
    }
    if (queue.length) return;
    if (S.act >= 4 && !S.shop.b_dj && S.pfand > shopById.b_dj.cost * 3) { wish = { plans: ['b_dj'], c: shopById.b_dj.cost }; return; }
    if (g.unlock.has('dj') && S.pfand > g.price('dj') * 2) { const p = spot('dj'); if (p) { queue.push({ b: 'dj', x: p[0], z: p[1], r: 0 }); return; } }
    const ups = Object.keys(TIERS).filter((b) => b !== 'solar' && b !== 'loo').map(upgradesOf).filter(Boolean);
    const cands = PLAN.filter((P) => !done.has(P.id) && P.act <= S.act && (P.after || []).every((d) => done.has(d)) && !(P.unless || []).some((d) => done.has(d))).map((P) => {
      const plans = plansFor(P.parts), n = {}; let c = plans.reduce((a, id) => a + kiosk(shopById[id]), 0);
      const pont = (P.pontons || []).filter(([x, z]) => !g.deck.has(x, z)); c += pont.reduce((a, _, j) => a + PONTON.cost * PONTON.growth ** (S.pontons.length + j) * g.stats.buildCost, 0);
      for (const [b] of P.parts) { const x = BUILDINGS[b]; c += x.cost * x.growth ** ((i.counts[b] || 0) + (n[b] || 0)) * g.stats.buildCost; n[b] = (n[b] || 0) + 1; }
      for (const m of new Set((P.del || []).map(([x, z]) => g.at(x, z)).filter(Boolean))) c -= m.paid; // Abriss erstattet alles
      return { P, plans, pont, c: Math.max(1, c) };
    }).sort((p, q) => p.c / p.P.gain - q.c / q.P.gain);
    const have = S.pfand, wait = 180 + 30 * S.act, all = [...cands.map((e) => ({ ...e, v: e.P.gain * [0, 1, 1, 2, 5, 12][S.act] })), ...ups].sort((p, q) => p.c / p.v - q.c / q.v);
    const next = all.find((e) => e.c < have + (e.P?.del && e.P.save ? 0 : wait) * Math.max(0.05, earn)); // die Mitte wird erst umgebaut, wenn alles bezahlt ist
    // Auf Meilensteine wird gespart, sobald sie in Sicht sind. Ausgebaut wird dann nur noch nebenbei.
    const big = all.find((e) => e.P?.save); if (big && big !== next && (!next || next.c / next.v > big.c / big.v) && big.c < have + big.P.save * earn) { wish = ups.find((u) => (u.b === tight ? u.c < have && u.c < big.c * 0.4 : u.c < have * 0.05)) || null; return; }
    if (!next) return;
    if (!next.P) { wish = next; return; }
    done.add(next.P.id); say(`-> Projekt ${next.P.id} (${fmt(next.c)} €)`); R.marks.push([T(), next.P.id]);
    for (const id of next.plans) queue.push({ shop: id });
    for (const q of next.pont) queue.push({ ponton: q });
    for (const [x, z] of next.P.del || []) if (g.at(x, z)) queue.push({ del: true, x, z });
    for (const [b, x, z, r] of next.P.parts) queue.push({ b, x, z, r });
  }
  function* buildSome(b) {
    plan();
    if (wish && S.pfand >= wish.c) {
      const { b: kind, lv, list, closed, plans } = wish; wish = null;
      if (plans) { yield* buyShop(b, plans[0]); return; }
      if (closed && !(yield* buyShop(b, 'u_' + kind))) return;
      let n = 0;
      for (const m of list) { if (!S.buildings.includes(m) || m.lv !== lv) continue; if (S.pfand < g.tierPrice(kind, lv, lv + 1)) break; if (kind !== 'belt') { yield* walk(b, m.x, m.z - 1); yield vary(place); } else yield 0.15; if (!S.buildings.includes(m)) continue; pay(b, { t: 'upgrade', x: m.x, z: m.z }); if (m.lv > lv) { n++; util.set(m.id, 0.5); } }
      if (n) { R.mk += n; bought(`${n}x ${tierName(kind, lv + 1)}`); }
      return;
    }
    for (let k = 0; k < 25 && queue.length; k++) {
      const j = queue[0]; if (j.b && !g.unlock.has(j.b)) { yield 0.5; continue; } // der Kollege steht noch am Kiosk
      if (j.shop) { if (S.pfand < kiosk(shopById[j.shop])) return; queue.shift(); if (!S.shop[j.shop]) { pending++; const paid = yield* buyShop(b, j.shop); pending--; if (!paid && !S.shop[j.shop]) { queue.unshift(j); return; } } continue; }
      if (j.del) { queue.shift(); if (!g.at(j.x, j.z)) continue; pending++; if (Math.hypot(b.p.x - j.x, b.p.z - j.z) > 6) yield* walk(b, j.x, j.z - 1); yield vary(0.35); pay(b, { t: 'remove', x: j.x, z: j.z }); pending--; continue; }
      if (j.ponton) {
        if (S.pfand < g.pontonPrice()) return; queue.shift(); if (g.deck.has(...j.ponton)) continue; pending++; yield vary(3); pending--; const no = pontonError(S.act, S.pontons, ...j.ponton), n = S.pontons.length;
        pay(b, { t: 'ponton', x: j.ponton[0], z: j.ponton[1] }); if (S.pontons.length > n) { R.pontons.push(T()); bought('Ponton ' + j.ponton); } else R.errors[no || 'Ponton'] = (R.errors[no || 'Ponton'] || 0) + 1; continue;
      }
      if (S.pfand < g.price(j.b)) return;
      queue.shift(); pending++;
      if (Math.hypot(b.p.x - j.x, b.p.z - j.z) > 6) yield* walk(b, j.x, Math.max(0.5, j.z - 2));
      yield vary(j.b === 'belt' ? place * 0.35 : place); // Bänder zieht man
      const no = g.canPlace(j.b, j.x, j.z), c = g.price(j.b); pending--; if (no) { R.errors[no] = (R.errors[no] || 0) + 1; say(`! ${j.b} ${j.x},${j.z} ${no} ${g.at(j.x, j.z)?.b}`); continue; }
      if (S.pfand < c) { queue.unshift(j); return; }
      pay(b, { t: 'build', b: j.b, x: j.x, z: j.z, r: j.r }); R.placed++;
      const now = g.info.counts[j.b] || 0; if (now > (most[j.b] || 0)) { most[j.b] = now; if (j.b === 'funnelbot' && now === 1) R.mini = T(); if (j.b !== 'belt') bought(`baut ${j.b} Nr. ${now}`); } // Bänder und Umbau zählen nicht als Kauf
    }
    if (!queue.length) yield vary(6); // Nachdenken, Streiten, Bier holen
  }
  /** Aufträge: annehmen, was über den Steg zu schaffen ist, und dafür die Weiche umstellen. Danach zurück. */
  function* turn(b, w, toPier) {
    yield* walk(b, w.x, w.z - 1); yield vary(1.5);
    pay(b, { t: 'remove', x: w.x, z: w.z }); pay(b, { t: 'build', b: toPier ? 'belt' : 'splitter', x: w.x, z: w.z, r: toPier ? w.r : w.back });
  }
  function* orders(b) {
    const O = S.orders; if (S.act < 3) return;
    if (turned.length && (!O.active || O.active.got >= O.active.n)) { const l = turned; turned = []; for (const w of l) yield* turn(b, w, false); return; }
    if (O.active || turned.length || T() - (b.order || 0) < 1000 || S.total > ACTS[S.act - 1].goal * 0.85 || S.points > 400 * S.pps || done.has('D')) return; // Trichter oder Punkte? Nur bei leerer Kasse
    for (const o of O.offers) {
      const w = SWITCHES.find((w) => w.kind === o.kind && done.has(w.pier) && g.at(w.x, w.z)?.b === 'splitter'); if (!w || S.peak[o.kind] * w.share(done) * (o.sec - 45) / 60 < o.n * 1.15) continue;
      yield vary(6); act(b, { t: 'order', id: o.id }); if (!O.active) return;
      b.order = T(); R.orders[0]++; say(`Auftrag ${o.name}: ${o.n} ${o.kind}, ${fmt(o.reward.points)} P, ${fmt(o.reward.pfand)} €`); turned = [w]; yield* turn(b, w, true); return;
    }
  }
  /** Durst: Sorte, die gleich dran ist, in der Lagerkiste stauen und zum Wechsel freigeben */
  function* gates(b) {
    if (S.act < 4 || !S.thirst.kind) return;
    for (const G of GATES) {
      if (!done.has(G.p)) continue;
      const hold = S.thirst.next === G.kind && S.thirst.kind !== G.kind && !done.has('D');
      if (hold && !closed.has(G) && g.at(G.x, G.z)?.b === 'belt') { closed.add(G); yield* walk(b, G.x, G.z - 1); yield 0.6; pay(b, { t: 'remove', x: G.x, z: G.z }); }
      else if (!hold && closed.has(G)) { closed.delete(G); yield* walk(b, G.x, G.z - 1); yield 0.6; pay(b, { t: 'build', b: 'belt', x: G.x, z: G.z, r: G.r }); R.gates = (R.gates || 0) + 1; }
    }
  }
  function* brain(b) {
    for (;;) {
      if (S.act < 5 && S.total >= ACTS[S.act - 1].goal && !advancer) {
        advancer = b; yield vary(45, 0.6);
        const h = FIXTURES.find((f) => f.id === 'helm'); yield* walk(b, h.x, h.z + 1); yield 1; act(b, { t: 'advance' }); advancer = null; continue;
      }
      if (S.event?.type === 'wespen') { const m = S.buildings.find((m) => m.id === S.event.data.id); if (m && !bots.some((o) => o !== b && o.fix)) { b.fix = true; yield* walk(b, m.x, m.z - 1); yield 0.6; act(b, { t: 'fix', id: m.id }); b.fix = false; } }
      if (T() > b.pizza) { b.pizza = T() + vary(4200); yield vary(300); }
      if (T() > b.rest) { b.rest = T() + vary(900); yield vary(60, 0.6); }
      if (T() > b.look) { b.look = T() + vary(45, 0.4); yield* shop(b); }
      if (has('megafon') && T() > S.megaAt) act(b, { t: 'mega' });
      if (b.builder) { yield* buildSome(b); }
      if (S.event?.type === 'sync' && beers(b)) yield* drinkAll(b);
      if (!base && b.i === players - 1) { yield* orders(b); yield* gates(b); }
      const t1 = T(); // Handarbeit macht jeder in jeder freien Minute, bis zum Schluss
      yield* gather(b); yield* fillKorb(b); yield* drinkAll(b); yield* deposit(b); R.busy.hand[S.act - 1] += T() - t1;
      yield vary(0.8);
    }
  }
  for (const b of bots) b.it = brain(b);

  // ---- Lauf
  let lastAct = 1, looLow = 0, powLow = 0, ticks = 0, n = 0, next = 60, t900 = 0;
  while (!S.won && T() < hours * 3600) {
    const before = S.total; g.step(dt); R.auto[S.act - 1] += S.total - before; R.mach[S.act - 1] += S.rate * dt; R.busy.all[S.act - 1] += dt * players;
    for (const b of bots) while (b.wake <= T()) b.wake = Math.max(b.wake, T() - dt) + b.it.next().value;
    ticks++; n++;
    if (!t900 && S.total >= 9e5) t900 = T();
    if (n % 100 === 0) { earn += ((S.pfand - lastPf + spentPf) / 10 - earn) * 0.15; lastPf = S.pfand; spentPf = 0; }
    if (n % 20 === 0) for (const m of S.buildings) if (m.machine) util.set(m.id, (util.get(m.id) ?? 0.5) * 0.95 + (m.cur && m.out.length < 3 ? 0.05 : 0));
    if (n % 600 === 0 && S.act >= 3) { // welcher Maschinentyp läuft am Anschlag und bremst damit?
      const by = {}; for (const m of S.buildings) if (m.machine && util.has(m.id)) (by[m.b] ||= []).push(util.get(m.id));
      const top = g.info.powF < 0.97 ? 'Strom' : g.info.looF < 0.97 ? 'Klo' : Object.entries(by).filter(([k]) => k !== 'versand' && k !== 'pfand' && k !== 'grill').map(([k, v]) => [k, v.reduce((a, c) => a + c, 0) / v.length]).sort((a, c) => c[1] - a[1])[0]?.[0];
      tight = top; if (top) { const L = (R.limit[S.act] ||= {}); L[top] = (L[top] || 0) + 1; }
    }
    if (g.info.looF < 0.97) looLow++; if (g.info.powF < 0.97) powLow++;
    if (S.act !== lastAct || S.won) {
      R.acts.push(T()); R.rates.push(S.rate + R.hand[lastAct - 1] / Math.max(1, T() - (R.acts.at(-2) || 0))); say(`===== Akt ${lastAct} fertig, ${fmt(S.total)} Trichter, Rate ${S.rate.toFixed(2)}/s, ${fmt(S.pps)} P/s, ${S.buildings.length} Gebäude`);
      R.loo.push(looLow / ticks); R.pow.push(powLow / ticks); looLow = powLow = ticks = 0;
      R.snap[lastAct] = { pontons: S.pontons.map((p) => [...p]), b: S.buildings.map((m) => [m.b, m.x, m.z, m.r, m.lv, ...(m.filter ? [m.k] : [])]), levels: { ...S.levels }, shop: { ...S.shop }, rt: Math.round(S.rt), geld: [S.points, S.pfand, S.legends].map(Math.round) }; R.purse.push([S.points, S.pfand, S.legends].map(Math.round)); lastAct = S.act;
    }
    if (T() > next) {
      next += 300; const f = S.flow;
      say(`-- ${fmt(S.total)} T, ${fmt(S.points)} P, ${fmt(S.pfand)} € (+${earn.toFixed(1)}/s), ${S.legends} L, ${S.rate.toFixed(1)}/s, ${fmt(S.pps)} P/s, satt ${S.sat.toFixed(2)}, Klo ${g.info.looF.toFixed(2)}, Strom ${g.info.powF.toFixed(2)}, ${[...BEER].map((k) => f[k][0] > 1 ? k + ' ' + Math.round(f[k][0]) : '').filter(Boolean).join(' ')}`);
    }
    if (n % 50 === 0) for (const e of g.drain()) if (e.msg.k === 'order') R.orders[e.msg.ok ? 1 : 2]++; else if (e.msg.t === 'event' && e.msg.result) R.events[e.msg.result.type] = (R.events[e.msg.result.type] || 0) + (e.msg.result.ok ? 1 : 0);
  }
  R.won = S.won; R.time = T(); R.total = S.total; R.last = t900 ? T() - t900 : null;
  const pct = (list, have) => list.reduce((a, x) => a + (have[x.id] || 0), 0) / list.reduce((a, x) => a + x.max, 0);
  R.tree = pct(TREE, S.levels); R.shop = pct(SHOP, S.shop);
  R.missing = [...TREE.map((x) => [x, S.levels]), ...SHOP.map((x) => [x, S.shop])].filter(([x, h]) => (h[x.id] || 0) < x.max).map(([x, h]) => `${x.id}(${h[x.id] || 0}/${x.max})`);
  R.counts = g.info.counts; R.lv = [1, 2, 3, 4].map((l) => S.buildings.filter((m) => canUpgrade(m.b) && m.lv === l).length);
  const all = [0, ...R.buys, T()]; for (let i = 1; i < all.length; i++) R.gaps.push([all[i] - all[i - 1], all[i - 1]]);
  R.gaps.sort((a, b) => b[0] - a[0]);
  return R;
}

export const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
export function report(R) {
  const pc = (v) => Math.round(v * 100) + '%', sum = (i) => Math.max(1, R.hand[i] + R.auto[i] + R.sync[i]);
  const per = Array.from({ length: Math.ceil(R.time / 600) }, (_, i) => R.buys.filter((t) => t >= i * 600 && t < (i + 1) * 600).length);
  return [
    `Seed ${R.seed}: ${R.won ? 'SIEG' : 'NICHT FERTIG'} nach ${clock(R.time)} | Aktenden ${R.acts.map(clock).join(' ')} | Rate am Aktende ${R.rates.map((v) => v.toFixed(1)).join(' / ')} | letzte 100.000 in ${R.last ? Math.round(R.last) + ' s' : '-'}`,
    `  Handanteil je Akt ${R.hand.map((h, i) => pc(h / sum(i))).join(' ')} (davon Pistole ${R.gun.map((h, i) => pc(h / sum(i))).join(' ')}; Maschinen ${R.mach.map((h, i) => pc(h / sum(i))).join(' ')}; Synchron ${R.sync.map((h, i) => pc(h / sum(i))).join(' ')}) | Zeit mit Handarbeit ${R.busy.hand.map((h, i) => pc(h / Math.max(1, R.busy.all[i]))).join(' ')}`,
    `  Käufe je 10 min ${per.join(' ')} | Minifabrik ${clock(R.mini || 0)} | längste Lücken ${R.gaps.slice(0, 3).map(([d, t]) => `${Math.round(d)} s @${clock(t)}`).join(', ')} | Skilltree ${pc(R.tree)}, Kiosk ${pc(R.shop)}`,
    `  Engpass (Minuten) ${JSON.stringify(R.limit)} | Zeitanteil Klo ${R.loo.map(pc).join(' ')}, Strom ${R.pow.map(pc).join(' ')}`,
    `  Kasse je Aktende [Punkte, Pfand, Legenden] ${JSON.stringify(R.purse)} | Stufe 1-4 ${R.lv.join('/')} | Pontons ${R.pontons.map(clock).join(' ')} | Aufträge ${R.orders.join('/')} | Durst-Schieber ${R.gates || 0} | Ablehnungen ${JSON.stringify(R.errors)}`,
    `  Projekte ${R.marks.map(([t, p]) => `${p} ${clock(t)}`).join(', ')}`,
    `  Kiosk ${R.kiosk.map(([t, b]) => `${b} ${clock(t)}`).join(', ')}`,
    `  offen: ${R.missing.join(' ') || 'nichts'}`,
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
  for (const seed of String(opt('seeds', '1')).split(',').map(Number)) {
    const R = simulate({ seed, players: +opt('players', 4), builders: +opt('builders', 2), place: +opt('place', 1.5), skill: +opt('skill', 0.75), hours: +opt('hours', 9), log: a.includes('--log'), base: a.includes('--base'), skip: String(opt('skip', '')).split(',').filter(Boolean) });
    console.log(a.includes('--json') ? JSON.stringify(R) : report(R));
  }
}
