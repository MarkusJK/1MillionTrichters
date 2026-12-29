import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/engine/game.js';
import { ACTS, BASE_LOO, BASE_POWER, BUILDINGS, BUILDING_IDS, FIXTURES, GIMMICKS, GOAL, ITEM_KINDS, ITEMS, FREE, HULL, ORDERS, PONTON, THIRST, TIERS, TOOLS, WURST, buildPrice, maxTier, outCell2, pontonError } from '../shared/defs.js';
import { STATS, nodeCost } from '../shared/stats.js';
import { SHOP, shopCost } from '../shared/shop.js';
import { TREE as ECHT } from '../shared/tree.js';

// Schnellster von 10 Abschnitten: misst den Code, nicht die übrige Last auf dem Rechner
const perStep = (g, n) => { let best = Infinity; for (let c = 0; c < 10; c++) { const t = performance.now(); for (let i = 0; i < n / 10; i++) { g.step(0.1); if (i % 50 === 0) g.drain(); } best = Math.min(best, (performance.now() - t) * 1e4 / n); } return best; };
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} ≉ ${b} (±${tol})`);
// Baum, der alles freischaltet, ohne Werte zu ändern. extra = zusätzliche Effekte
const TREE = (extra = []) => [
  { id: 'all', act: 1, max: 1, cost: 0, cur: 'points', req: [], effects: [...[...BUILDING_IDS, ...TOOLS.map((t) => 'tool:' + t.id)].map((unlock) => ({ unlock })), ...extra] },
  { id: 'two', act: 1, max: 2, cost: 10, growth: 2, cur: 'points', req: ['all'], effects: [{ stat: 'carryCap', op: 'add', value: 1 }] },
  { id: 'npc', act: 1, max: 7, cost: 0, cur: 'points', req: [], effects: [{ stat: 'npcCount', op: 'add', value: 1 }] },
];
function setup({ act = 2, extra } = {}) {
  const g = createGame({ nodes: TREE(extra) }), pid = g.join('erik', 'tok');
  if (act > 1) g.admin(pid, { do: 'act', act }); g.state.total = 0; g.state.points = g.state.pfand = 1e9; g.state.nextEvent = Infinity; g.state.regie = false; // feste Preise und Punkte, die Regie hat eigene Tests
  g.handle(pid, { t: 'buy', node: 'all' });
  const build = (b, x, z, r = 0) => { g.handle(pid, { t: 'build', b, x, z, r }); const o = g.at(x, z); assert.equal(o?.b, b, `${b} ${x},${z} gebaut`); return o; };
  const run = (s) => { for (let i = 0; i < Math.round(s * 10); i++) g.step(0.1); };
  const errs = () => g.drain().filter((e) => e.msg.k === 'error').map((e) => e.msg.msg);
  return { g, pid, build, run, errs };
}
const belt = (s, x, z, r, n) => { const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][r], o = []; for (let i = 0; i < n; i++) o.push(s.build('belt', x + d[0] * i, z + d[1] * i, r)); return o; };
const onBelts = (g) => g.state.buildings.flatMap((b) => b.items);
const fill = (g, st, n, k = 'cold') => { for (let i = 0; i < n; i++) st.out.push({ k, n: 1 }); };
/** Alle Biere (Σn) in der Fabrik, ohne Leergut */
const beer = (g) => g.state.buildings.reduce((a, b) => a + [...b.items, ...b.out].filter((i) => i.k !== 'empty').reduce((s, i) => s + i.n, 0)
  + Object.entries(b.inb).reduce((s, [k, q]) => s + (k === 'empty' ? 0 : q.reduce((x, y) => x + y, 0)), 0) + (b.cur && b.cur.k !== 'empty' ? b.cur.n : 0), 0);

for (const speed of [2, 3.7, 14]) test(`Band: Durchsatz und Abstand bei Tempo ${speed}`, () => {
  const s = setup({ extra: [{ stat: 'beltSpeed', op: 'add', value: speed - STATS.beltSpeed }] }), { g } = s;
  const a = s.build('storage', -8, 1, 1), bs = belt(s, -6, 1, 1, 10), z = s.build('storage', 4, 1, 1);
  a.out = []; let fed = 0;
  for (let i = 0; i < 400; i++) {
    z.out = []; fill(g, a, 5); g.step(0.1);
    for (const b of bs) { assert.ok(b.items.length <= 2, 'max 2 je Zelle'); for (let j = 1; j < b.items.length; j++) assert.ok(b.items[j - 1].p - b.items[j].p >= 0.5 - 1e-6); }
    if (i >= 100) fed += z.out.length;
  }
  // Ein Lager speist höchstens ein Item je Takt an Position 0
  const max = Math.min(speed * 2, 10), rate = fed / 30;
  assert.ok(rate <= max * 1.03 && rate >= max * 0.6, `Rate ${rate}, Maximum ${max}`);
});
test('Band: voll komprimiert exakt 2×Tempo Items/s, auch über Ecken', () => {
  const s = setup(), { g } = s;
  const bs = [...belt(s, -8, 1, 1, 6), ...belt(s, -2, 1, 0, 6), ...belt(s, -2, 7, 1, 5)], z = s.build('storage', 3, 7, 1);
  let id = 9e6; for (const b of bs) b.items = [0.999, 0.499].map((p) => ({ id: id++, k: 'cold', n: 1, p, f: b.r, o: -1 }));
  s.run(1); const c = z.out.length; s.run(5); near(z.out.length - c, Math.min(30, 5 * 2 * STATS.beltSpeed), 1, 'Durchsatz');
  s.run(20); assert.equal(z.out.length + onBelts(g).length, 34); assert.equal(onBelts(g).length, 0);
});
test('Band ohne Ziel staut, verliert nichts; Gegenverkehr wird abgelehnt', () => {
  const s = setup(), { g } = s, a = s.build('storage', -8, 1, 1); fill(g, a, 30); belt(s, -6, 1, 1, 4); s.build('belt', -2, 1, 3);
  s.run(30); assert.equal(onBelts(g).length, 8); assert.equal(a.out.length, 22);
});
test('Seitliches Einfädeln ist fair', () => {
  const s = setup(), { g } = s; const a = s.build('storage', -8, 1, 1), b = s.build('storage', -5, 4, 2);
  belt(s, -6, 1, 1, 6); const z = s.build('storage', 0, 1, 1); s.build('belt', -5, 3, 2); s.build('belt', -5, 2, 2);
  for (let i = 0; i < 300; i++) { a.out = [{ k: 'cold', n: 1 }, { k: 'cold', n: 1 }]; b.out = [{ k: 'cold', n: 2 }, { k: 'cold', n: 2 }]; g.step(0.1); if (i === 100) z.out = []; if (z.out.length >= 39) break; }
  const c = z.out.filter((i) => i.n === 1).length; near(c / z.out.length, 0.5, 0.06, 'Anteil');
});
test('Verteiler: reihum, und blockierte Ausgänge werden umgangen', () => {
  const s = setup(), { g } = s, a = s.build('storage', -8, 5, 1); belt(s, -6, 5, 1, 3); s.build('splitter', -3, 5, 1);
  belt(s, -2, 5, 1, 3); belt(s, -3, 6, 0, 3); belt(s, -3, 4, 2, 2);
  const zf = s.build('storage', 1, 5, 1), zl = s.build('storage', -3, 9, 0), zr = s.build('storage', -3, 1, 2);
  fill(g, a, 36); s.run(40); assert.deepEqual([zf, zl, zr].map((z) => z.out.length), [12, 12, 12]);
  g.handle(s.pid, { t: 'remove', x: 1, z: 5 }); zl.out = []; zr.out = []; fill(g, a, 36); s.run(40);
  assert.equal(zl.out.length + zr.out.length + onBelts(g).length, 36); near(zl.out.length, zr.out.length, 3, 'Rest fair');
});
test('Tunnel: Paar überbrückt 5 Zellen und Gebäude, nichts geht verloren', () => {
  const s = setup(), { g } = s, a = s.build('storage', -8, 1, 1); s.build('tunnel', -6, 1, 1); s.build('kettle', -4, 1, 0); s.build('tunnel', 0, 1, 1);
  const z = s.build('storage', 1, 1, 1); fill(g, a, 30); s.run(3); assert.ok(onBelts(g).length >= 5);
  assert.ok(g.tickMsg().it.length < onBelts(g).length, 'unter Deck unsichtbar'); s.run(20); assert.equal(z.out.length, 30);
});
test('Kette Malz → Kessel → Kühler → Trichterautomat → Pfandautomat', () => {
  const s = setup(), { g } = s;
  s.build('malt', -8, 1, 1); belt(s, -6, 1, 1, 2); s.build('kettle', -4, 1, 1); belt(s, -2, 1, 1, 2); s.build('cooler', 0, 1, 1); s.build('funnelbot', 2, 1, 1); belt(s, 4, 1, 1, 2); s.build('pfand', 6, 1, 1);
  const p0 = g.state.pfand; s.run(120); const n = g.state.total;
  // Engpass = langsamste Maschine, Vorlauf = alle Maschinen einmal plus 4 Bandzellen
  const ts = ['malt', 'kettle', 'cooler', 'funnelbot'].map((b) => BUILDINGS[b].time), slow = Math.max(...ts), lead = ts.reduce((a, b) => a + b, 0) + 4 / STATS.beltSpeed;
  near(n, (120 - lead) / slow + 1, 2, 'Trichter'); near((g.state.pfand - p0) / 0.25, n, 3, 'Pfand je Leergut'); { let sum = 0; const k = Math.round(slow * 20); for (let i = 0; i < k; i++) { g.step(0.1); sum += g.state.rate; } near(sum / k, 1 / slow, 0.12 / slow, 'Rate'); }
  near(g.state.points - 1e9, g.state.total * STATS.coldQ, 1e-3, 'Punkte = Trichter × coldQ');
});
test('Fassabfüller und Gesamterhaltung', () => {
  const s = setup({ act: 3 }), { g } = s, a = s.build('storage', -12, 1, 1); fill(g, a, 38); fill(g, a, 2, 'warm');
  belt(s, -10, 1, 1, 3); const p = s.build('packer', -7, 1, 1); belt(s, -5, 1, 1, 3); const z = s.build('storage', -2, 1, 1);
  for (let i = 0; i < 400; i++) { g.step(0.1); assert.equal(beer(g), 40); }
  assert.equal(z.out.length, 7); assert.ok(z.out.every((i) => i.n === 5 && i.k === 'cold')); assert.equal(p.inb.cold.length + p.inb.warm.length, 5);
});
test('Leergut verfällt ohne Abnehmer, Bier blockiert nach 3', () => {
  const s = setup(), { g } = s, f = s.build('funnelbot', 0, 5, 1); f.inb.cold = [1, 1, 1, 1]; s.run(4 * BUILDINGS.funnelbot.time + 1); assert.equal(g.state.total, 4 * BUILDINGS.funnelbot.funnel); assert.equal(f.out.length, 0);
  const m = s.build('malt', 3, 5, 1); s.run(5 * BUILDINGS.malt.time); assert.equal(m.out.length, 3); assert.equal(g.tickMsg().m.find((r) => r[0] === m.id)[2], 2);
});
test('Rezepte: Edelhell, Export, Radler, Seebock, Großsudhaus, Kosmisch', () => {
  const s = setup({ act: 5, extra: [{ stat: 'maltBatch', op: 'add', value: 2 }, { stat: 'brewBatch', op: 'add', value: 1 }] });
  const malt = STATS.maltBatch + 2, brew = STATS.brewBatch + 1, go = (b, x, z, inb) => { const m = s.build(b, x, z, 1); Object.assign(m.inb, inb); return m; };
  const R = [
    [go('refiner', 0, 3, { cold: [7], hops: [1] }), 'premium', 7], [go('filler', 0, 6, { cold: Array(BUILDINGS.filler.in.cold).fill(6), dose: Array(BUILDINGS.filler.in.dose).fill(4) }), 'export', 6 * BUILDINGS.filler.in.cold], [go('mixer', 0, 9, { cold: [5], limo: [6] }), 'radler', 11],
    [go('bocktank', 0, 12, { warm: [5, 6], malt: [3] }), 'bock', 14], [go('sudhaus', 0, 16, { malt: [3, 3, 3] }), 'cold', 9 * brew * BUILDINGS.sudhaus.batch], [go('dom', 0, 21, { premium: [4], radler: [5], bock: [6] }), 'kosmos', 15],
    [go('presse', 0, 26, { empty: [9] }), 'dose', 9],
  ], limo = s.build('limo', 0, 29, 1);
  s.run((BUILDINGS.bocktank.time + 1) / s.g.info.powF); for (const [m, k, n] of R) assert.deepEqual(m.out, [{ k, n }], m.b);
  assert.deepEqual(limo.out[0], { k: 'limo', n: malt * brew }); assert.deepEqual(R[4][0].out2, [{ k: 'treber', n: 9 }]);
});
test('Abriss erstattet genau das für dieses Gebäude Gezahlte', () => {
  const { cost, growth } = BUILDINGS.malt, first = Math.ceil(cost), second = Math.ceil(cost * growth); assert.ok(second > first); assert.equal(buildPrice('malt', 1), second); assert.equal(buildPrice('belt', 0), BUILDINGS.belt.cost);
  const s = setup(), { g } = s, p0 = g.state.pfand; s.build('malt', 0, 3); s.build('malt', 3, 3); assert.equal(p0 - g.state.pfand, first + second);
  g.handle(s.pid, { t: 'remove', x: 1, z: 4 }); assert.equal(p0 - g.state.pfand, second); g.handle(s.pid, { t: 'remove', x: 3, z: 3 }); assert.equal(g.state.pfand, p0);
});
test('Bauregeln', () => {
  const s = setup(), { g, pid } = s; g.drain(); s.build('malt', 0, 3); g.drain();
  for (const [b, x, z] of [['malt', 1, 4], ['belt', 0, 0], ['belt', ACTS[1].deck.x1, 3], ['malt', ACTS[1].deck.x1 - 1, 3], ['belt', 0, ACTS[1].deck.z1], ['loo', 4, 4]]) { const n = g.state.buildings.length; g.handle(pid, { t: 'build', b, x, z, r: 0 }); assert.equal(g.state.buildings.length, n); assert.equal(s.errs().length, 1, `${b} ${x},${z}`); }
  g.state.pfand = BUILDINGS.belt.cost - 0.1; g.handle(pid, { t: 'build', b: 'belt', x: 5, z: 5, r: 0 }); assert.deepEqual(s.errs(), ['Zu wenig Pfand.']);
  assert.ok(![...g.state.pickups.values()].some((p) => !p.w && p.x > 0 && p.x < 2 && p.z > 3 && p.z < 5));
});
test('Klo und Strom bremsen ab Akt 3, DJ beschleunigt', () => {
  for (const act of [2, 3]) {
    const s = setup({ act }), { g } = s; for (let i = 0; i < 8; i++) s.build('funnelbot', -8 + (i % 4) * 2, 2 + (i >> 2) * 2);
    const loo = 8 * BUILDINGS.funnelbot.loo, pow = 8 * (BUILDINGS.funnelbot.power + BUILDINGS.cooler.power); assert.ok(loo > BASE_LOO && pow > BASE_POWER, 'Aufbau überlastet');
    near(g.ecoMsg().looF, act === 3 ? Math.max(0.15, BASE_LOO / loo) : 1, 1e-9); for (let i = 0; i < 8; i++) s.build('cooler', -8 + (i % 4) * 2, 6 + (i >> 2) * 2);
    near(g.ecoMsg().powF, act === 3 ? Math.max(0.15, BASE_POWER / pow) : 1, 1e-9); if (act === 3) { const nl = Math.ceil((loo - BASE_LOO) / -BUILDINGS.loo.loo), ns = Math.ceil((pow - BASE_POWER) / -BUILDINGS.solar.power); for (let i = 0; i < nl; i++) s.build('loo', 2 + i, 5); for (let i = 0; i < ns; i++) s.build('solar', -12 + i * 2, 12); assert.equal(g.ecoMsg().looF, 1); assert.equal(g.ecoMsg().powF, 1); }
  }
  const s = setup({ act: 4 }); const m = s.build('malt', 0, 5), v = m.speed; s.build('dj', 3, 5); assert.equal(s.g.info.powF, 1); near(m.speed / v, 1 + STATS.djBonus, 1e-9);
});
test('Hand: sammeln, trichtern, Zeitgrenze, Pfand, Serie', () => {
  const s = setup({ act: 1 }), { g, pid } = s, pk = [...g.state.pickups.values()], d = pk.find((p) => !p.w), w = pk.find((p) => p.w);
  const go = (x, z) => g.handle(pid, { t: 'pos', p: [x, 0, z], yaw: 0, pitch: 0, a: 'walk' });
  g.state.points = g.state.pfand = 0; go(d.x + 20, d.z); g.handle(pid, { t: 'pick', ids: [d.id] }); const me = g.state.players.get(pid); assert.equal(me.carry.length, 0);
  go(w.x, w.z); g.handle(pid, { t: 'pick', ids: [w.id] }); const n = STATS.canSize * STATS.floatValue; assert.equal(me.carry[0].n, n); me.carry.length = 1;
  g.handle(pid, { t: 'drink', time: 0.01, clean: true }); assert.equal(g.state.total, 0, 'ohne Start zählt nichts');
  g.handle(pid, { t: 'drink', start: true }); s.run(4); g.handle(pid, { t: 'drink', time: 0.01, clean: true });
  near(g.state.total, n * STATS.handSize, 1e-9); near(g.state.records.erik, 3.7, 0.01); near(me.combo, 1 + STATS.comboStep, 1e-9); near(g.state.points, n * STATS.handSize * STATS.coldQ * (4 * 1) / 3.7, 0.01);
  go(4, 2); g.handle(pid, { t: 'deposit' }); near(g.state.pfand, n * 0.25, 1e-9); assert.equal(me.carry.length, 0);
});
test('Tragegrenze', () => { const s = setup({ act: 1 }), { g, pid } = s; for (const p of g.state.pickups.values()) { g.handle(pid, { t: 'pos', p: [p.x, 0, p.z], yaw: 0, pitch: 0, a: 'x' }); g.handle(pid, { t: 'pick', ids: [p.id] }); } assert.equal(g.state.players.get(pid).carry.length, STATS.carryCap); });
test('Knotenkauf prüft Vorgänger, Stufe, Preis', () => {
  const g = createGame({ nodes: TREE() }), p = g.join('franz', 'x'), buy = (node) => g.handle(p, { t: 'buy', node });
  g.state.points = 25; buy('two'); assert.equal(g.state.levels.two, undefined); buy('all'); buy('two'); assert.equal(g.state.points, 15); buy('two'); assert.equal(g.state.levels.two, 1);
  g.state.points = 99; buy('two'); buy('two'); assert.equal(g.state.levels.two, 2); assert.equal(g.state.points, 79); assert.equal(g.playerStats(p).carryCap, STATS.carryCap + 2);
});
test('Aktwechsel und Sieg', () => {
  const s = setup({ act: 1 }), { g, pid } = s; g.handle(pid, { t: 'advance' }); assert.equal(g.state.act, 1); g.state.total = ACTS[0].goal;
  g.handle(pid, { t: 'pos', p: [30, 0, 30], yaw: 0, pitch: 0, a: 'idle' }); g.handle(pid, { t: 'advance' }); assert.equal(g.state.act, 1);
  const h = FIXTURES.find((f) => f.id === 'helm'); g.handle(pid, { t: 'pos', p: [h.x, 0, 2], yaw: 0, pitch: 0, a: 'idle' }); g.handle(pid, { t: 'advance' });
  assert.equal(g.state.act, 2); assert.equal(g.state.legends, 9); assert.ok(g.ecoMsg().kater > 59); s.run(61); assert.equal(g.ecoMsg().kater, 0);
  g.state.act = 5; g.state.total = GOAL; g.drain(); s.run(1); assert.equal(g.drain().filter((e) => e.msg.t === 'won').length, 1); s.run(1); assert.ok(g.state.won);
});
test('Beitritt, Doppelbelegung, Wiederkommen, NPC-Tausch', () => {
  const g = createGame({ nodes: TREE() }), a = g.join('richard', 'A'); g.state.players.get(a).carry = [{ k: 'cold', n: 3 }];
  assert.equal(g.join('richard', 'B'), null); assert.match(g.joinError, /Bord/); assert.equal(g.join('horst', 'B'), null);
  for (let i = 0; i < 7; i++) g.handle(a, { t: 'buy', node: 'npc' }); assert.equal(g.state.npcs.length, 7); assert.ok(!g.state.npcs.some((n) => n.crew === 'richard'));
  const b = g.join('paul', 'B'); assert.equal(g.state.npcs.length, 6); assert.ok(!g.state.npcs.some((n) => n.crew === 'paul'));
  g.leave(a); assert.ok(g.state.npcs.some((n) => n.crew === 'richard')); assert.equal(g.join('richard', 'A'), a); assert.equal(g.state.players.get(a).carry[0].n, 3); assert.notEqual(a, b);
  const w = g.drain().filter((e) => e.msg.t === 'welcome'); assert.equal(w.length, 3); assert.equal(w.at(-1).to, a);
});
test('NPC sammeln und trichtern', () => { const s = setup({ act: 1 }), { g, pid } = s; g.handle(pid, { t: 'buy', node: 'npc' }); s.run(60); assert.ok(g.state.total >= 6, `${g.state.total}`); assert.equal(g.state.npcs[0].crew, 'richard'); });
test('Events: sync, wapo, wespen', () => {
  const s = setup(), { g, pid } = s, me = g.state.players.get(pid), m = s.build('malt', 0, 3);
  const drink = () => { me.carry = [{ k: 'cold', n: 1 }]; g.handle(pid, { t: 'drink', start: true }); s.run(1); g.handle(pid, { t: 'drink', time: 1, clean: true }); };
  g.startEvent('sync'); const l = g.state.legends, t = g.state.total; drink(); assert.equal(g.state.event, null); near(g.state.total - t, STATS.handSize * (1 + STATS.syncMult), 1e-9); assert.ok(g.state.legends > l);
  g.startEvent('wapo'); g.state.points = 1000; drink(); assert.ok(g.state.points < 1000 * (1 - STATS.wapoFine) + 5); s.run(20); assert.equal(g.drain().filter((e) => e.msg.result).at(-1).msg.result.ok, false);
  g.startEvent('wespen'); assert.ok(m.wasp); s.run(5); const n = m.prog; s.run(1); assert.equal(m.prog, n); g.handle(pid, { t: 'pos', p: [1, 0, 2], yaw: 0, pitch: 0, a: 'idle' }); g.handle(pid, { t: 'fix', id: m.id }); assert.ok(!m.wasp); assert.equal(g.state.event, null);
  g.state.nextEvent = 0; s.run(1); assert.ok(g.state.event);
});
test('Synchron-Belohnung: normale Dosen, höchstens 180 s Automatik, kleiner Sockel', () => {
  const reward = ({ n, rate, extra }) => {
    const s = setup({ extra }), { g, pid } = s; g.state.players.get(pid).carry = [{ k: 'cold', n }]; g.startEvent('sync'); g.handle(pid, { t: 'drink', start: true }); s.run(1);
    g.state.rate = rate; const p0 = g.state.points; g.drain(); g.handle(pid, { t: 'drink', time: 1, clean: false }); const r = g.drain().find((e) => e.msg.result).msg.result; assert.ok(r.ok);
    const own = n * STATS.handSize; near(g.state.total, own + r.funnels, 0.51); near((g.state.points - p0) / (own + r.funnels), 2 * STATS.coldQ, 0.02, 'Punkte im gleichen Verhältnis'); return r.funnels;
  };
  const m = STATS.syncMult, big = [{ stat: 'handSize', op: 'add', value: 999 }], can = STATS.canSize * Math.max(1, STATS.floatValue);
  assert.equal(reward({ n: 1, rate: 0 }), m, 'Akt 1 unverändert');
  assert.equal(reward({ n: 5000, rate: 1000 }), Math.round(can * STATS.handSize * m), 'Tank zählt nur wie Dose');
  const s = setup({ extra: big }), { g, pid } = s;
  for (const [rate, want] of [[2, 360], [0.01, 50], [0, 1000 * m], [1e6, 1000 * m]]) {
    g.state.players.get(pid).carry = [{ k: 'cold', n: 1 }]; g.startEvent('sync'); g.handle(pid, { t: 'drink', start: true }); s.run(1); g.state.rate = rate; g.drain(); g.handle(pid, { t: 'drink', time: 1, clean: false });
    assert.equal(g.drain().find((e) => e.msg.result).msg.result.funnels, want, `Rate ${rate}`);
  }
});
test('Lager: einlegen und entnehmen', () => {
  const s = setup(), { g, pid } = s, me = g.state.players.get(pid), z = s.build('storage', 0, 3); me.carry = [{ k: 'cold', n: 2 }, { k: 'empty', n: 5 }];
  g.handle(pid, { t: 'put', id: z.id }); assert.equal(z.out.length, 1); assert.equal(me.carry.length, 1); g.handle(pid, { t: 'take', id: z.id }); assert.equal(z.out.length, 0); assert.equal(me.carry.length, 2);
});
function big() {
  const s = setup({ act: 3 }); for (let i = 0; i < 4; i++) { const z = 1 + i * 4; s.build('malt', -12, z, 1); belt(s, -10, z, 1, 2); s.build('kettle', -8, z, 1); s.build('splitter', -6, z, 1); s.build('tunnel', -5, z, 1); s.build('tunnel', -2, z, 1); s.build('cooler', -1, z, 1); s.build('funnelbot', 1, z, 1); belt(s, 3, z, 1, 2); s.build('pfand', 5, z, 1); belt(s, -6, z + 1, 0, 2); }
  for (let i = 0; i < 5; i++) s.g.handle(s.pid, { t: 'buy', node: 'npc' }); return s;
}
test('Speichern mitten in der Produktion ergibt dieselbe Zukunft', () => {
  const s = big(), { g } = s; g.state.nextEvent = 60; s.run(47.3); g.leave(s.pid);
  const h = createGame({ nodes: TREE(), save: JSON.stringify(g.serialize()) }); assert.deepEqual(h.serialize(), g.serialize());
  for (let i = 0; i < 6000; i++) { g.step(0.1); h.step(0.1); } assert.ok(g.state.total > 100); assert.deepEqual(h.serialize(), g.serialize());
  assert.throws(() => createGame({ save: { v: 1 } }));
});
test('Host-Tempo beschleunigt die Fabrik, nicht die Stoppuhr', () => {
  const s = setup(), { g, pid } = s; s.build('malt', 0, 3); g.handle(pid, { t: 'host', speed: 99 }); assert.equal(g.state.speed, 5); const t = g.state.tick; g.step(0.1); assert.equal(g.state.tick, t + 5); near(g.state.rt, 0.1, 1e-9);
});
test('Unsinn vom Client wirft nie und ändert keine Zahlen', () => {
  const s = setup(), { g, pid } = s, m = s.build('malt', 0, 3); s.run(5); const p0 = g.state.points;
  const vals = [undefined, null, NaN, Infinity, -1, 1e308, 0.5, '', '__proto__', 'constructor', [], {}, [null], true, m.id, { length: 5 }];
  for (const t of ['pos', 'pick', 'drink', 'deposit', 'build', 'rotate', 'take', 'put', 'fix', 'upgrade', 'harpoon', 'net', 'blow', 'wrench', 'mega', 'gun', 'buoy', 'drone', 'drop', 'filter', 'ponton', 'shop', 'order', 'buy', 'advance', 'emote', 'host', 'ping', 'remove', 'toString', '__proto__', 5, null])
    for (const v of vals) g.handle(pid, { t, p: v, yaw: v, pitch: v, a: v, ids: v, start: v, time: v, clean: v, b: v, x: v, z: v, y: v, r: v, id: v, node: v, speed: v, cancel: v, k: v, e: v, all: v, back: v, suck: v, tool: v, lv: v, remove: v });
  for (const v of vals) { g.handle(pid, v); g.handle(v, { t: 'pick', ids: [1] }); assert.equal(g.join(v, v), null); }
  g.handle(pid, { t: 'pos', p: [NaN, 0, 0] }); g.handle(pid, { t: 'pick', ids: [{}, null, 1e9] }); g.handle(pid, { t: 'build', b: 'belt', x: 1e9, z: 2 });
  s.run(2); assert.ok(g.state.points <= p0 && Number.isFinite(g.state.points)); assert.ok(Number.isFinite(g.state.players.get(pid).x)); JSON.stringify(g.tickMsg());
});
test('Tempo: 200 Gebäude, 20.000 Schritte zügig', () => {
  const s = setup({ act: 5 }), { g } = s;
  for (let i = 0; i < 9; i++) { const z = 1 + i * 3; s.build('malt', -20, z, 1); belt(s, -18, z, 1, 6); s.build('kettle', -12, z, 1); belt(s, -10, z, 1, 6); s.build('cooler', -4, z, 1); belt(s, -2, z, 1, 6); s.build('storage', 4, z, 1); }
  const t = performance.now(); for (let i = 0; i < 20000; i++) { g.step(0.1); if (i % 50 === 0) g.drain(); }
  const ms = performance.now() - t; console.log(`# ${g.state.buildings.length} Gebäude, ${onBelts(g).length} Items: ${(ms / 20).toFixed(1)} µs/Schritt, 5 h ≈ ${(ms * 9 / 1000).toFixed(1)} s`); assert.ok(ms < 15000);
});

// ---- Nachtrag 2
const go = (s, x, z) => s.g.handle(s.pid, { t: 'pos', p: [x, 0, z], yaw: 0, pitch: 0, a: 'idle' });
const add = (o) => Object.entries(o).map(([stat, value]) => ({ stat, op: 'add', value }));
test('Harpunennetz: Reichweite, Radius, Abklingzeit, Hände voll', () => {
  const s = setup({ act: 1, extra: add({ harpRange: 15 - STATS.harpRange, carryCap: 3 }) }), { g, pid } = s, me = g.state.players.get(pid); go(s, 0, 4); g.state.spawn = -1e9;
  const put = (x, z, w) => g.state.pickups.set(9e5 + g.state.pickups.size, { id: 9e5 + g.state.pickups.size, x, y: 0, z, n: 1, w, f: w, d: 0, k: 'cold', claim: 0 });
  g.state.pickups.clear(); put(10, 4, 1); put(11, 4, 1); put(10, 5, 0); put(10 + STATS.harpRadius + 0.5, 4, 1);
  const shot = (x, z) => { g.drain(); g.handle(pid, { t: 'harpoon', x, z }); return g.drain().find((e) => e.msg.k === 'harpoon')?.msg; };
  assert.equal(shot(40, 4), undefined); assert.equal(shot(NaN, 4), undefined);
  assert.equal(shot(10, 4).n, 3); assert.deepEqual(me.carry.map((c) => c.n), [STATS.floatValue, STATS.floatValue, 1].sort((a, b) => b - a)); assert.equal(g.state.pickups.size, 1);
  assert.equal(shot(10, 4), undefined, 'lädt noch'); s.run(STATS.harpCd); assert.equal(shot(12, 4).n, 1); s.run(STATS.harpCd); put(10, 4, 1); assert.equal(shot(10, 4).n, 1); assert.equal(me.tank.length, 1, 'Kanister zählt als Platz'); me.tank = Array.from({ length: STATS.suckTank }, () => ({ k: 'cold', n: 1 })); s.run(STATS.harpCd); put(10, 4, 1); assert.equal(shot(10, 4), undefined, 'voll');
});
test('Doppeltrichter vervielfacht die Dosen je Vorgang', () => {
  const s = setup({ act: 1, extra: add({ dual: 1, gulpCans: 1 }) }), { g, pid } = s, me = g.state.players.get(pid); me.carry = Array.from({ length: 5 }, () => ({ k: 'cold', n: 1 }));
  g.handle(pid, { t: 'drink', start: true }); s.run(1); g.handle(pid, { t: 'drink', time: 1, clean: true }); assert.equal(g.state.total, 4 * STATS.handSize); assert.equal(me.carry.filter((c) => c.k === 'cold').length, 1);
});
test('Bauteilstufen: Preis, Tempo, Bedarf, Erstattung, Speichern', () => {
  const s = setup({ act: 5 }), { g, pid } = s, p0 = g.state.pfand, m = s.build('malt', 0, 3), v = m.speed, pow = g.info.pow[0]; g.drain();
  g.handle(pid, { t: 'upgrade', x: 0, z: 3 }); assert.equal(m.lv, 1); assert.match(s.errs()[0], /Kiosk/); g.state.shop.u_malt = 3; g.state.nextEvent = Infinity;
  for (let lv = 2; lv <= maxTier('malt'); lv++) {
    const c = g.price('malt') * TIERS.malt[lv - 1].up, b = g.state.pfand; near(g.upgradePrice(m.id), c, 1e-6); g.handle(pid, { t: 'upgrade', x: 1, z: 4 });
    assert.equal(m.lv, lv); near(b - g.state.pfand, c, 1e-6); near(m.speed / v / (g.info.powF), TIERS.malt[lv - 1].speed, 1e-9); near(g.info.pow[0] / pow, TIERS.malt[lv - 1].need, 1e-9);
  }
  assert.equal(g.drain().filter((e) => e.msg.t === 'ent').at(-1).msg.upd[0].lv, 4); assert.equal(g.upgradePrice(m.id), null); g.handle(pid, { t: 'upgrade', x: 0, z: 3 }); assert.match(s.errs()[0], /mehr geht nicht/);
  const h = createGame({ nodes: TREE(), save: g.serialize() }); assert.equal(h.at(0, 3).lv, 4); near(h.at(0, 3).speed, m.speed, 1e-9);
  g.handle(pid, { t: 'remove', x: 0, z: 3 }); near(g.state.pfand, p0, 1e-6); s.build('storage', 2, 3); g.drain(); g.handle(pid, { t: 'upgrade', x: 2, z: 3 }); assert.equal(s.errs().length, 1);
});
test('Direkt auf Stufe bauen, drüberbauen, Bänder durch Drüberziehen aufrüsten', () => {
  const s = setup({ act: 5 }), { g, pid } = s, B = (b, x, z, r, lv) => { g.handle(pid, { t: 'build', b, x, z, r, lv }); return g.at(x, z); }, p0 = g.state.pfand;
  for (const lv of [0, -1, 5, 1.5, '2', NaN, null, {}]) assert.equal(B('kettle', 0, 3, 1, lv), null, String(lv)); assert.equal(B('kettle', 0, 3, 1, 3), null, 'Stufe zu'); g.state.shop.u_kettle = 3; g.state.shop.u_belt = 1;
  const c = g.price('kettle') * (1 + TIERS.kettle[1].up + TIERS.kettle[2].up), k = B('kettle', 0, 3, 1, 3); assert.equal(k.lv, 3); near(p0 - g.state.pfand, c, 1e-6); near(g.refund(k.id), c, 1e-6); k.inb.malt = [7];
  assert.equal(B('kettle', 0, 3, 1, 2).lv, 3, 'nie abwärts'); assert.equal(B('kettle', 0, 3, 2, 4).lv, 3, 'andere Drehung ist kein Tausch'); assert.equal(B('kettle', 0, 3, 1, 4), k); assert.equal(k.lv, 4); assert.deepEqual(k.inb.malt, [7], 'Inhalt bleibt');
  const b = B('belt', 5, 5, 0, 1), sp = B('splitter', 5, 6, 0), v = b.v; near(sp.v, v * TIERS.belt[1].speed, 1e-9); B('belt', 5, 5, 1, 2); assert.deepEqual([b.lv, b.r], [2, 1]); near(b.v, v * 2, 1e-9); B('belt', 5, 5, 0, 1); assert.deepEqual([b.lv, b.r], [2, 0]); B('belt', 5, 5, 0, 3); assert.equal(b.lv, 2);
  g.state.pfand = 0; B('kettle', 8, 8, 0, 1); assert.equal(g.at(8, 8), null); g.state.pfand = 0; for (const [x, z] of [[0, 3], [5, 5], [5, 6]]) g.handle(pid, { t: 'remove', x, z });
});
test('Expressband: vierfacher Durchsatz, Erhaltung über gemischte Stufen', () => {
  const s = setup({ act: 5 }), { g, pid } = s; g.state.shop.u_belt = 2; const bs = []; for (let i = 0; i < 12; i++) { g.handle(pid, { t: 'build', b: 'belt', x: -8 + i, z: 5, r: 1, lv: i < 6 ? 1 : 3 }); bs.push(g.at(-8 + i, 5)); } const z = s.build('storage', 4, 5, 1);
  let id = 9e6; for (const b of bs) b.items = [0.999, 0.499].map((p) => ({ id: id++, k: 'cold', n: 1, p, f: b.r, o: -1 })); for (let i = 0; i < 100; i++) { g.step(0.1); assert.equal(z.out.length + onBelts(g).length, 24); for (const b of bs) assert.ok(b.items.length <= 2); } assert.equal(z.out.length, 24);
  for (const b of bs.slice(6)) b.items = [0.999, 0.499].map((p) => ({ id: id++, k: 'cold', n: 1, p, f: b.r, o: -1 })); g.step(0.1); g.step(0.1); g.step(0.1); g.step(0.1); near(z.out.length - 24, 0.4 * 2 * STATS.beltSpeed * TIERS.belt[2].speed, 2);
});
test('Klos und Solar liefern je Stufe mehr, Tankabfüller packt mehr', () => {
  const s = setup({ act: 5 }), { g, pid } = s; Object.assign(g.state.shop, { u_solar: 2, u_loo: 2, u_packer: 1 }); const [l0, p0] = [g.info.loo[1], g.info.pow[1]]; s.build('solar', 0, 3); s.build('loo', 3, 3);
  for (const lv of [2, 3]) { g.handle(pid, { t: 'upgrade', x: 0, z: 3 }); g.handle(pid, { t: 'upgrade', x: 3, z: 3 }); near(g.info.pow[1] - p0, 12 * TIERS.solar[lv - 1].supply, 1e-9); near(g.info.loo[1] - l0, 3 * TIERS.loo[lv - 1].supply, 1e-9); }
  const k = s.build('packer', 6, 3); assert.equal(k.need, STATS.packSize); g.handle(pid, { t: 'upgrade', x: 6, z: 3 }); assert.equal(k.need, STATS.packSize * TIERS.packer[1].pack);
});
test('Leitstand: Ströme je Minute und Maschinenzustände', () => {
  const s = setup(), { g } = s; s.build('malt', -8, 1, 1); belt(s, -6, 1, 1, 2); s.build('kettle', -4, 1, 1); belt(s, -2, 1, 1, 2); s.build('funnelbot', 0, 1, 1); s.build('malt', 0, 6); s.build('kettle', 5, 6);
  s.run(200); const e = g.ecoMsg(), cyc = Math.max(BUILDINGS.malt.time, BUILDINGS.kettle.time, BUILDINGS.funnelbot.time), avg = { malt: [0, 0], warm: [0, 0], empty: [0, 0] }, k = Math.round(cyc * 20); for (let i = 0; i < k; i++) { g.step(0.1); const f = g.ecoMsg().flow; for (const x in avg) for (const j of [0, 1]) avg[x][j] += f[x][j] / k; } const slow = 60 / Math.max(BUILDINGS.malt.time, BUILDINGS.kettle.time, BUILDINGS.funnelbot.time);
  near(avg.malt[1], slow * 1, slow * 0.15 + 0); near(avg.warm[0], slow, slow * 0.15); near(avg.warm[1], slow, slow * 0.15); near(avg.empty[0], slow, slow * 0.15); assert.equal(e.flow.hops[0], 0);
  assert.deepEqual(Object.keys(e.flow), ITEM_KINDS); assert.ok(e.mach.malt[2] >= 1, 'freies Silo blockiert'); assert.equal(e.mach.kettle[1], 1); assert.equal(e.mach.funnelbot.reduce((a, b) => a + b), 1);
});
function brewery(o = {}) {
  const s = setup({ act: 3, ...o }); s.build('malt', -12, 1, 1); s.build('kettle', -10, 1, 1); s.build('cooler', -8, 1, 1); belt(s, -6, 1, 1, 3); s.pier = s.build('versand', -3, 1, 1);
  s.orders = () => s.g.full().orders; s.take = (kind) => { const o = s.g.state.orders; for (let i = 0; i < 400; i++) { const f = o.offers.find((x) => x.kind === kind && x.n < 200); if (f) { s.g.handle(s.pid, { t: 'order', id: f.id }); return f; } o.next = 0; s.run(0.1); } assert.fail('kein Angebot ' + kind); };
  s.run(90); return s;
}
test('Aufträge: Angebote passen zur laufenden Produktion', () => {
  const s = brewery(), { g } = s; g.state.orders.next = 0; let seen = 0;
  for (let i = 0; i < 40; i++) {
    g.state.orders.next = 0; s.run(0.1); const O = s.orders(); assert.equal(O.offers.length, ORDERS.offers); assert.equal(new Set(O.offers.map((o) => o.kind)).size, 3); assert.equal(new Set(O.offers.map((o) => o.name)).size, 3);
    const cold = g.state.peak.cold; assert.ok(cold > 0.6 * 60 / BUILDINGS.kettle.time);
    // Der Kühler ist die einzige Quelle: Angebot 1 ist kaltes Bier und in der Frist zu schaffen, aber keine Kleinigkeit
    const o = O.offers[0]; assert.ok(['cold', 'treber'].includes(o.kind)); if (o.kind !== 'cold') continue; seen++; const min = o.n / cold; assert.ok(min >= 2.8 && min <= 6.3, `${min} min`); assert.ok(o.sec / 60 > min * 1.4);
    const worth = o.reward.points / (o.n * STATS.coldQ * BUILDINGS.funnelbot.funnel); assert.ok(worth >= 1.5 && worth <= 2.5, `Wert ${worth}`); for (const f of O.offers) assert.ok(f.n > 0 && f.reward.points + f.reward.pfand > 0 && Object.values(f.reward).every(Number.isFinite));
  }
  assert.ok(seen > 5);
});
test('Auftrag: Steg nimmt nur, was bestellt ist, bis die Menge voll ist', () => {
  const s = brewery(), { g, pid, pier } = s; assert.equal(pier.inb.cold.length, 0, 'ohne Auftrag zu'); const me = g.state.players.get(pid); go(s, -1, 5);
  me.carry = [{ k: 'cold', n: 3 }]; g.drain(); g.handle(pid, { t: 'put', id: pier.id }); assert.equal(me.carry.length, 1); assert.match(s.errs()[0], /Auftrag/);
  const o = s.take('cold'), leg = g.state.legends, tot = g.state.total; assert.equal(s.orders().active.n, o.n); g.handle(pid, { t: 'order', id: s.orders().offers[0].id }); assert.match(s.errs().at(-1), /läuft/);
  g.handle(pid, { t: 'put', id: pier.id }); assert.equal(me.carry.length, 0); me.carry = [{ k: 'warm', n: 3 }, { k: 'empty', n: 9 }]; g.handle(pid, { t: 'put', id: pier.id }); assert.equal(me.carry.length, 2);
  g.drain(); const p0 = g.state.points; let t = 0; while (g.state.orders.active && t++ < 9000) { g.step(0.1); const a = g.state.orders.active; if (a) assert.ok(a.got <= a.n + 1); }
  const m = g.drain().map((e) => e.msg), f = m.find((x) => x.k === 'order'); assert.equal(f.ok, true); assert.ok(t / 10 < o.sec); near(g.state.points - p0, o.reward.points, 1e-3); assert.equal(g.state.legends - leg, o.reward.legends); assert.equal(g.state.total, tot, 'zählt nicht als Trichter');
  near(m.filter((x) => x.t === 'orders').length, t / 10, 4, '1 Hz'); s.run(5); assert.equal(pier.inb.cold.length, 0);
});
test('Auftrag: Teilmenge von Hand, Fristablauf, Abbruch, Abriss', () => {
  const s = brewery(), { g, pid, pier } = s, me = g.state.players.get(pid); go(s, -1, 5); g.handle(pid, { t: 'remove', x: -6, z: 1 });
  let o = s.take('empty'); me.carry = [{ k: 'empty', n: o.n + 50 }]; g.handle(pid, { t: 'put', id: pier.id }); assert.deepEqual(me.carry, [{ k: 'empty', n: 50 }]); s.run(2); assert.equal(g.state.orders.active, null);
  s.run(20); g.drain(); o = s.take('cold'); const p0 = g.state.points; s.run(o.sec + 1); assert.equal(g.drain().map((e) => e.msg).find((x) => x.k === 'order').ok, false); assert.equal(g.state.points, p0);
  o = s.take('cold'); me.carry = [{ k: 'cold', n: 2 }]; g.handle(pid, { t: 'put', id: pier.id }); g.handle(pid, { t: 'remove', x: -3, z: 1 }); assert.equal(g.state.orders.active.got, 0); g.drain(); g.handle(pid, { t: 'order', cancel: true });
  assert.equal(g.state.orders.active, null); assert.ok(!g.state.orders.offers.some((x) => x.id === o.id)); assert.ok(!g.drain().some((e) => e.msg.k === 'order'));
  g.handle(pid, { t: 'order', id: g.state.orders.offers[0].id }); assert.match(s.errs()[0], /Versandsteg/);
});
test('Auftrag übersteht Speichern mit gleicher Zukunft', () => {
  const s = brewery(), { g } = s; s.take('cold'); g.state.nextEvent = 1e9; s.run(13.7); g.leave(s.pid); const h = createGame({ nodes: TREE(), save: JSON.stringify(g.serialize()) });
  for (let i = 0; i < 8000; i++) { g.step(0.1); h.step(0.1); } assert.deepEqual(h.serialize(), g.serialize()); assert.equal(g.state.orders.active, null);
});
test('Alter Spielstand v1: Kioskpläne, Pfandpreise, Pipeline und Knoten erstattet, Dosen unterm neuen Deck', () => {
  const s = setup({ act: 4 }), { g, pid } = s; s.build('malt', -3, 3); s.build('malt', 3, 3); s.build('cooler', 6, 6); const o = JSON.parse(JSON.stringify(g.serialize()));
  for (const k of ['flow', 'peak', 'orders', 'raw', 'shop', 'thirst', 'sat', 'wurst', 'buoys', 'drones', 'megaEnd', 'megaAt']) delete o[k]; for (const b of o.buildings) { delete b.lv; delete b.paid; delete b.out2; delete b.k; } for (const p of o.players) for (const k of ['tank', 'cd', 'tool']) delete p[k]; for (const p of o.pickups) for (const k of ['k', 'f', 'd']) delete p[k];
  o.v = 1; o.paid = { malt: [3000, 4100], pipeline: [777] }; o.buildings.push({ id: 7e5, b: 'pipeline', x: 10, z: 10, r: 0, inb: { malt: [1], hops: [] }, out: [], cur: null, prog: 0, wasp: false });
  o.pickups.push({ id: 8e5, x: 20, y: -0.7, z: 30, n: 1, w: 1, claim: 0 }); o.points = 0; o.pfand = 5; o.levels = { all: 1, npc: 99, m_latschen: 2, b_hopfen: 1, gibtsnicht: 3 };
  const h = createGame({ nodes: TREE(), save: o }), p = h.join('erik', 'tok'); assert.equal(p, pid); assert.equal(h.state.v, 4); assert.equal(h.at(10, 10), null); assert.equal(h.state.pfand, 5 + 777); assert.ok(h.state.points > 11 + 16, `${h.state.points}`);
  assert.deepEqual(h.state.levels, { all: 1, npc: 7 }); for (const id of ['b_hops']) assert.equal(h.state.shop[id], 1, id); assert.equal(h.state.shop.b_dom, undefined);
  assert.equal(h.refund(h.at(-3, 3).id), buildPrice('malt', 0)); assert.equal(h.refund(h.at(3, 3).id), buildPrice('malt', 1));
  const d = ACTS[3].deck; assert.ok([...h.state.pickups.values()].every((c) => c.k === 'cold')); assert.ok(![...h.state.pickups.values()].some((c) => c.w && c.x > d.x0 && c.x < d.x1 && c.z > d.z0 && c.z < d.z1)); for (let i = 0; i < 100; i++) h.step(0.1); assert.equal(h.full().orders.offers.length, 3); JSON.stringify(h.ecoMsg());
  // Zweimal laden ändert nichts mehr
  h.leave(p); assert.deepEqual(createGame({ nodes: TREE(), save: h.serialize() }).serialize(), h.serialize());
  // Echter Baum: jeder alte Knoten verkraftet das Laden
  const w = createGame({ save: { ...structuredClone(o), levels: Object.fromEntries(ECHT.map((n) => [n.id, 1])) } }); assert.ok(Number.isFinite(w.state.points));
});
test('Großes Deck: Dosen bleiben in Reichweite, NPCs bleiben billig', () => {
  const s = setup({ act: 5, extra: add({ spawnRate: 4 }) }), { g, pid } = s; for (let i = 0; i < 6; i++) g.handle(pid, { t: 'buy', node: 'npc' }); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if ((i + j) % 3) s.build('storage', -30 + i * 5, 2 + j * 4);
  go(s, 25, 45); s.run(120); const who = [g.state.players.get(pid), ...g.state.npcs], c = [...g.state.pickups.values()].filter((p) => !p.w); assert.ok(c.length >= 3);
  assert.ok(c.filter((p) => who.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 24)).length >= c.length * 0.8); assert.ok(c.some((p) => Math.hypot(25 - p.x, 45 - p.z) < 14)); assert.ok(c.every((p) => !g.at(Math.floor(p.x), Math.floor(p.z))));
  const us = perStep(g, 20000); console.log(`# 7 Helfer auf 64x52: ${us.toFixed(1)} µs/Schritt`); assert.ok(us < 300);
});
test('Admin-Fabrik mit Ausbaustufen', () => {
  const g = createGame({ seed: 2 }), p = g.join('max', 'a'); assert.equal(g.admin(p, { do: 'preset', act: 3 }, { 3: [['malt', 0, 3, 0, 3], ['belt', 3, 3, 0, 2], ['kettle', 5, 3, 1], ['cooler', 8, 3, 1, 99]] }), null);
  assert.deepEqual(g.state.buildings.map((b) => b.lv), [3, 2, 1, maxTier('cooler')]);
});

// ---- Nachtrag 3
const cans = (n, k = 'cold', m = 1) => Array.from({ length: n }, () => ({ k, n: m }));
const place = (g, id, x, z, w, o = {}) => { g.state.pickups.set(id, { id, x, y: w ? -0.7 : 0, z, n: 1, w, f: w, d: 0, k: 'cold', claim: 0, ...o }); return id; };
const clean = (g) => { g.state.pickups.clear(); g.state.spawn = -1e9; };
/** Alles, was im Spiel herumliegt oder getragen wird (Σn je Sorte) */
const world = (g, k) => { let n = 0; const a = (l) => { for (const i of l) if (i.k === k) n += i.n; }; for (const p of g.state.players.values()) { a(p.carry); a(p.tank); } for (const d of g.state.drones) a(d.load); a([...g.state.pickups.values()]); for (const b of g.state.buildings) { a(b.items); a(b.out); a(b.out2); for (const v of b.inb[k] || []) n += v; if (b.cur?.k === k) n += b.cur.n; } return n; };

test('Kiosk: Pfand, Vorgänger, Akt, Stufen, gemeinsame Werte; Ids kollidieren nicht mit dem Baum', () => {
  const ids = new Set(ECHT.map((n) => n.id)); for (const i of SHOP) { assert.ok(!ids.has(i.id), i.id); assert.ok(i.req.every((r) => SHOP.some((x) => x.id === r)), i.id); }
  const g = createGame({ nodes: TREE() }), p = g.join('sebastian', 'a'), q = g.join('paul', 'b'), buy = (id) => g.handle(p, { t: 'shop', id }), K = SHOP.find((i) => i.id === 'w_kescher');
  buy('w_kescher'); assert.deepEqual(g.state.shop, {}); g.state.pfand = K.cost - 0.01; buy('w_kescher'); assert.deepEqual(g.state.shop, {}); g.state.pfand = 1e9; g.drain(); buy('w_kescher');
  assert.equal(g.state.pfand, 1e9 - K.cost); assert.ok(g.unlock.has('tool:kescher')); assert.equal(g.stats.netRadius, STATS.netRadius, 'Stufe 1 schaltet nur frei'); const m = g.drain().map((e) => e.msg); assert.equal(m.find((x) => x.t === 'levels').shop.w_kescher, 1); assert.equal(m.find((x) => x.k === 'buy').shop, 'w_kescher');
  const b = g.state.pfand; buy('w_kescher'); assert.equal(b - g.state.pfand, nodeCost(K, 1)); assert.ok(g.stats.netRadius > STATS.netRadius); assert.equal(g.playerStats(q).netRadius, g.stats.netRadius);
  for (let i = 0; i < 9; i++) buy('w_kescher'); assert.equal(g.state.shop.w_kescher, K.max); buy('w_drohne'); assert.equal(g.state.shop.w_drohne, undefined, 'Akt'); g.state.act = 4; buy('g_helm'); assert.equal(g.state.shop.g_helm, undefined, 'Vorgänger'); buy('g_doppel'); buy('g_helm'); assert.equal(g.stats.dual, 4);
  g.handle(p, { t: 'build', b: 'pfand', x: 0, z: 3, r: 0 }); assert.equal(g.at(0, 3), null, 'ohne Plan kein Bau'); buy('b_pfand'); g.handle(p, { t: 'build', b: 'pfand', x: 0, z: 3, r: 0 }); assert.equal(g.at(0, 3).b, 'pfand');
  // Ausbaustufen: Preis und Akt je Stufe
  const U = SHOP.find((i) => i.id === 'u_malt'); g.state.act = 2; const w = g.state.pfand; buy('u_malt'); assert.equal(w - g.state.pfand, shopCost(U, 0)); buy('u_malt'); assert.equal(g.state.shop.u_malt, 1, 'Stufe 2 erst ab Akt 3'); g.state.act = 3; buy('u_malt'); assert.equal(w - g.state.pfand, shopCost(U, 0) + shopCost(U, 1)); g.state.act = 4; assert.deepEqual(g.full().shop, g.state.shop);
});
test('Werkzeuge ohne Besitz tun nichts', () => {
  const g = createGame({ seed: 1 }), p = g.join('max', 'a'), me = g.state.players.get(p); me.carry = cans(2); const n = g.state.pickups.size, id = [...g.state.pickups.keys()];
  for (const m of [{ t: 'net', x: 0, z: 3 }, { t: 'pick', ids: id, suck: true }, { t: 'blow', id: 1 }, { t: 'mega' }, { t: 'gun', e: 'pl', id: p }, { t: 'harpoon', x: 0, z: 3 }, { t: 'buoy', x: 0, z: 3 }, { t: 'drone', x: 0, z: 3 }]) g.handle(p, m);
  assert.equal(g.state.pickups.size, n); assert.equal(me.carry.length, 2); assert.equal(g.state.total, 0); assert.equal(g.state.buoys.length + g.state.drones.length, 0); assert.equal(g.state.megaEnd, -1); g.handle(p, { t: 'pos', p: [0, 0, 3], tool: 'drohne' }); assert.equal(me.tool, 0);
});
test('Kescher: Reichweite, Radius, Abklingzeit auch bei Dauerfeuer', () => {
  const s = setup({ act: 1, extra: add({ carryCap: 52 }) }), { g, pid } = s, me = g.state.players.get(pid); go(s, 0, 4); clean(g); for (let i = 0; i < 60; i++) place(g, 9e5 + i, 3, 4 + (i % 3) * 0.1, 0);
  g.handle(pid, { t: 'net', x: 30, z: 4 }); assert.equal(me.carry.length, 0); for (let i = 0; i < 50; i++) g.handle(pid, { t: 'net', x: 3 + STATS.netRadius + 0.2, z: 4 }); assert.equal(me.carry.length, 0, 'daneben'); s.run(1);
  g.handle(pid, { t: 'net', x: 3, z: 4 }); assert.equal(me.carry.length, 53); me.carry = []; for (let i = 0; i < 20; i++) place(g, 8e5 + i, 3, 4, 0); for (let i = 0; i < 9; i++) g.handle(pid, { t: 'net', x: 3, z: 4 }); assert.equal(me.carry.length, 0, 'lädt noch');
  g.handle(pid, { t: 'pos', p: [0, 0, 4], tool: 'kescher' }); assert.equal(g.tickMsg().pl[0][7], 1); g.handle(pid, { t: 'pos', p: [0, 0, 4], tool: 99 }); assert.equal(me.tool, 1);
});
test('Sauger: Kanister, Rate, Auspusten, Trichtern aus dem Kanister', () => {
  const s = setup(), { g, pid } = s, me = g.state.players.get(pid); go(s, 0, 4); clean(g); const ids = Array.from({ length: 60 }, (_, i) => place(g, 9e5 + i, 5, 4, 0)); s.run(5);
  for (let i = 0; i < 10; i++) { g.handle(pid, { t: 'pick', ids, suck: true }); g.step(0.1); } assert.equal(me.carry.length, 0); assert.ok(me.tank.length >= 5 && me.tank.length <= STATS.suckRate * 1.2 + STATS.suckRate * 0.5 + 3, `${me.tank.length}`);
  for (let i = 0; i < 100; i++) { g.handle(pid, { t: 'pick', ids, suck: true }); g.step(0.1); } assert.equal(me.tank.length, STATS.suckTank);
  const z = s.build('storage', 2, 3); s.run(3); for (let i = 0; i < 10; i++) { g.handle(pid, { t: 'blow', id: z.id }); g.step(0.1); } assert.ok(z.out.length >= 4 && z.out.length <= STATS.suckRate * 1.5 + 2, `${z.out.length}`); assert.equal(z.out.length + me.tank.length, STATS.suckTank);
  go(s, 30, 30); s.run(3); const n = me.tank.length; g.handle(pid, { t: 'blow', id: z.id }); assert.equal(me.tank.length, n, 'zu weit'); g.handle(pid, { t: 'drink', start: true }); s.run(3); const t = g.state.total; g.handle(pid, { t: 'drink', time: 3, clean: false }); assert.equal(g.state.total - t, 1); assert.equal(me.tank.length, n - 1);
});
test('Megafon: Team-Abklingzeit, Helfer und nahe Mitspieler schneller', () => {
  const s = setup({ act: 1 }), { g, pid } = s, q = g.join('sebastian', 'b'), far = g.join('paul', 'c'); go(s, 0, 4); g.handle(q, { t: 'pos', p: [3, 0, 4] }); g.handle(far, { t: 'pos', p: [30, 0, 4] }); g.drain(); g.handle(pid, { t: 'mega' }); const you = g.drain().filter((e) => e.msg.t === 'you'); assert.deepEqual(you.map((e) => e.to).sort(), [pid, q].sort()); assert.ok(you[0].msg.buffs.mega > 14);
  const end = g.state.megaEnd; s.run(5); g.handle(q, { t: 'mega' }); assert.equal(g.state.megaEnd, end, 'gilt fürs Team'); const E = g.state.players.get(q); E.carry = cans(1); g.handle(q, { t: 'drink', start: true }); const p0 = g.state.points; g.step(0.1); g.handle(q, { t: 'drink', time: 4 * STATS.megaHand, clean: false }); near(g.state.points - p0, 1, 1e-6, 'Zeitbonus auf den kürzeren Trichter bezogen'); s.run(STATS.megaCd); g.handle(q, { t: 'mega' }); assert.ok(g.state.megaEnd > end);
});
test('Zapfpistole: Rate, Ziel, Verbrauch, Faktor der Maschine', () => {
  const s = setup({ act: 5 }), { g, pid } = s, me = g.state.players.get(pid), q = g.join('sebastian', 'b'), f = s.build('megafunnel', 3, 3), m = s.build('moonfunnel', 7, 3), k = s.build('kettle', 0, 8); g.state.thirst = { kind: 'warm', left: 1e9, next: null }; go(s, 0, 4); g.handle(q, { t: 'pos', p: [3, 0, 2] });
  const shot = (e, id) => { s.run(2); const t = g.state.total, p = g.state.points; g.handle(pid, { t: 'gun', e, id }); return [g.state.total - t, g.state.points - p]; };
  me.carry = cans(3, 'premium', 2); const own = 2 * STATS.gunMult; const hit = (a, n) => { near(a[0], n, 1e-5); near(a[1], n * STATS.premiumQ, 1e-5); }; hit(shot('pl', q), own * STATS.handSize); hit(shot('b', f.id), own * STATS.handSize * BUILDINGS.megafunnel.funnel); assert.equal(me.carry.find((c) => c.k === 'empty').n, 4);
  for (const [e, id] of [['b', m.id], ['b', k.id], ['pl', pid], ['pl', 1e9], ['n', q], ['x', q], ['b', q]]) assert.deepEqual(shot(e, id), [0, 0], `${e} ${id}`); g.handle(q, { t: 'pos', p: [30, 0, 2] }); assert.deepEqual(shot('pl', q), [0, 0]); g.leave(q); assert.deepEqual(shot('pl', q), [0, 0]); assert.equal(me.carry.filter((c) => c.k === 'premium').length, 1);
  me.carry = []; me.tank = cans(60); s.run(5); for (let i = 0; i < 50; i++) { for (let j = 0; j < 5; j++) g.handle(pid, { t: 'gun', e: 'b', id: f.id }); g.step(0.1); } const used = 60 - me.tank.length; assert.ok(used >= 5 * STATS.gunRate * 0.9 && used <= 5 * STATS.gunRate * 1.05 + 3, `${used}`);
});
test('Ablegen: alle Waren, verfällt nicht, kein See-Bonus, aufs Band und in Maschinen', () => {
  const s = setup({ extra: add({ carryCap: 2 }) }), { g, pid } = s, me = g.state.players.get(pid); clean(g); go(s, 0, 4); me.carry = [{ k: 'malt', n: 3 }, { k: 'cold', n: 2 }]; g.handle(pid, { t: 'drop' }); assert.deepEqual(me.carry, [{ k: 'malt', n: 3 }]); g.handle(pid, { t: 'drop', all: true }); assert.equal(me.carry.length, 0);
  let l = [...g.state.pickups.values()]; assert.deepEqual(l.map((c) => [c.k, c.n, c.w]), [['cold', 2, 0], ['malt', 3, 0]]); assert.equal(g.full().pickups[1].k, 'malt'); s.run(600); assert.equal(g.state.pickups.size, 2); g.handle(pid, { t: 'pick', ids: l.map((c) => c.id) }); assert.equal(me.carry.length, 2);
  // Ins Wasser und zurück darf nichts vermehren
  me.carry = [{ k: 'cold', n: 2 }]; g.handle(pid, { t: 'pos', p: [25, -0.7, 5], yaw: 0, pitch: 0, a: 'swim' }); for (let i = 0; i < 5; i++) { g.handle(pid, { t: 'drop' }); s.run(1); const c = [...g.state.pickups.values()][0]; assert.equal(c.w, 1); g.handle(pid, { t: 'pick', ids: [c.id] }); } assert.deepEqual(me.carry, [{ k: 'cold', n: 2 }]);
  go(s, 0, 4); const b = s.build('belt', 1, 4, 0), k = s.build('kettle', 2, 4, 1); me.carry = [...cans(2, 'malt')]; g.handle(pid, { t: 'drop', x: 1, z: 4 }); assert.equal(b.items.length, 1); g.handle(pid, { t: 'drop', id: k.id }); assert.equal(k.inb.malt.length, 1); me.carry = cans(1); g.handle(pid, { t: 'drop', id: k.id }); assert.equal(me.carry.length, 1, 'Kessel will kein Bier');
  g.handle(pid, { t: 'remove', x: 2, z: 4 }); g.handle(pid, { t: 'drop' }); const c = [...g.state.pickups.values()].at(-1), x = Math.floor(c.x), z = Math.floor(c.z); s.build('malt', x, z); l = [...g.state.pickups.values()]; assert.equal(l.length, 1, 'Neubau schiebt beiseite'); assert.equal(l[0].k, 'cold'); assert.equal(g.at(Math.floor(l[0].x), Math.floor(l[0].z)), null);
  me.carry = cans(1); for (let i = 0; i < 900; i++) { if (!me.carry.length) me.carry = cans(1); g.handle(pid, { t: 'drop' }); } assert.ok(g.state.pickups.size <= 400);
});
test('Magnetboje: zieht über 3 s, Entity kommt und geht, vermehrt nichts', () => {
  const s = setup({ act: 1 }), { g, pid } = s; clean(g); go(s, 4, 4); const a = place(g, 9e5, 18, 4, 1), b = place(g, 9e5 + 1, 6, 4, 1), c = place(g, 9e5 + 2, 4, 4, 0), far = place(g, 9e5 + 3, 25, 4, 1); g.drain(); g.handle(pid, { t: 'buoy', x: 11, z: 4 }); g.handle(pid, { t: 'buoy', x: 11, z: 4 }); assert.equal(g.state.buoys.length, 1);
  const add = g.drain().find((e) => e.msg.t === 'ent').msg.add[0]; assert.equal(add.e, 't'); assert.equal(add.tool, 'boje'); assert.ok(add.left > 20); s.run(1); assert.ok(g.drain().some((e) => e.msg.upd?.some((u) => u.e === 'p' && u.id === a))); s.run(3); const P = (id) => g.state.pickups.get(id);
  for (const id of [a, b, c]) assert.ok(Math.hypot(P(id).x - 11, P(id).z - 4) < 1.3, `${id}`); assert.equal(P(far).x, 25); assert.equal(P(c).w, 1); assert.equal(P(c).f, 0, 'Deckdose bleibt Deckdose'); s.run(STATS.buoyDur); assert.equal(g.state.buoys.length, 0); assert.ok(g.drain().some((e) => e.msg.del?.some((d) => d[0] === 't'))); g.handle(pid, { t: 'buoy', x: 11, z: 4 }); assert.equal(g.state.buoys.length, 0); s.run(STATS.buoyCd - STATS.buoyDur); g.handle(pid, { t: 'buoy', x: 0, z: -4 }); assert.equal(g.state.buoys.length, 0, 'nicht in die Kajüte');
});
test('Trichterdrohne: sammelt, liefert, wartet bei vollen Händen, kommt zurück, verliert nichts', () => {
  const s = setup({ act: 1, extra: add({ droneCount: 1 }) }), { g, pid } = s, me = g.state.players.get(pid); clean(g); go(s, 0, 4); for (let i = 0; i < 30; i++) place(g, 9e5 + i, 15 + (i % 6), 3 + i / 6, 0);
  for (let i = 0; i < 5; i++) g.handle(pid, { t: 'drone', x: 17, z: 5 }); assert.equal(g.state.drones.length, 2); assert.equal(g.full().tools.length, 2); g.handle(pid, { t: 'drone', x: 99, z: 5 }); assert.equal(g.state.drones[0].tx, 17); const all = STATS.carryCap + STATS.suckTank;
  for (let i = 0; i < 900; i++) { g.step(0.1); assert.equal(world(g, 'cold'), 30); } assert.equal(me.carry.length + me.tank.length, all, 'Hände und Kanister voll'); assert.ok(g.tickMsg().dr.every((d) => d[4] > 0 && d[4] <= STATS.droneCarry)); assert.ok(g.state.drones.every((d) => Math.hypot(d.x, d.z - 4) < 2), 'warten beim Besitzer');
  me.carry = []; me.tank = []; const load = g.state.drones.reduce((a, d) => a + d.load.length, 0); g.handle(pid, { t: 'drone', back: true }); s.run(10); assert.equal(g.state.drones.length, 0); assert.equal(me.carry.length + me.tank.length, load); me.carry = []; me.tank = [];
  g.handle(pid, { t: 'drone', x: 17, z: 5 }); s.run(4); const n = world(g, 'cold'); g.leave(pid); assert.equal(g.state.drones.length, 0); assert.equal(world(g, 'cold'), n); assert.ok([...g.state.pickups.values()].every((p) => !p.claim));
});
test('Drohnen im Spielstand: Ladung landet an Deck', () => {
  const s = setup({ act: 1 }), { g, pid } = s; clean(g); go(s, 0, 4); for (let i = 0; i < 9; i++) place(g, 9e5 + i, 12, 3 + i / 6, 0); g.handle(pid, { t: 'drone', x: 12, z: 4 }); for (let i = 0; i < 200 && !g.state.drones[0].load.length; i++) g.step(0.1); const h = createGame({ nodes: TREE(), save: JSON.stringify(g.serialize()) }); assert.equal(h.state.drones.length, 0); assert.equal(world(h, 'cold'), 9);
});
test('Sortierer: Ware geradeaus, Rest abwechselnd zur Seite, umstellbar', () => {
  const s = setup(), { g } = s, a = s.build('storage', -8, 5, 1); belt(s, -6, 5, 1, 3); const f = s.build('filter', -3, 5, 1); belt(s, -2, 5, 1, 3); belt(s, -3, 6, 0, 3); belt(s, -3, 4, 2, 2); const zf = s.build('storage', 1, 5, 1), zl = s.build('storage', -3, 9, 0), zr = s.build('storage', -3, 1, 2);
  g.drain(); g.handle(s.pid, { t: 'filter', x: -3, z: 5, k: 'empty' }); assert.equal(g.drain()[0].msg.upd[0].k, 'empty'); g.handle(s.pid, { t: 'filter', x: -3, z: 5, k: '__proto__' }); g.handle(s.pid, { t: 'filter', x: -6, z: 5, k: 'cold' }); assert.equal(f.k, 'empty');
  a.out = Array.from({ length: 36 }, (_, i) => ({ k: i % 3 ? 'cold' : 'empty', n: 1 })); s.run(40); assert.deepEqual([zf, zl, zr].map((z) => [z.out.length, z.out[0].k]), [[12, 'empty'], [12, 'cold'], [12, 'cold']]);
  g.handle(s.pid, { t: 'remove', x: 1, z: 5 }); a.out = cans(20, 'empty'); s.run(20); assert.equal(zl.out.length + zr.out.length, 24, 'k weicht nie zur Seite aus'); assert.equal(createGame({ nodes: TREE(), save: g.serialize() }).at(-3, 5).k, 'empty');
});
test('Lagerkiste nimmt jede Ware, aber nur eine Sorte', () => {
  const s = setup(), { g, pid } = s, me = g.state.players.get(pid), z = s.build('storage', 0, 5); go(s, 0, 4); me.carry = [{ k: 'malt', n: 1 }, { k: 'treber', n: 1 }, { k: 'malt', n: 2 }]; g.handle(pid, { t: 'put', id: z.id }); assert.deepEqual(z.out.map((i) => i.k), ['malt', 'malt']); assert.deepEqual(me.carry, [{ k: 'treber', n: 1 }]); z.out = []; g.handle(pid, { t: 'put', id: z.id }); assert.equal(z.out[0].k, 'treber');
});
test('Lagerkiste meldet ihren Inhalt', () => {
  const s = setup(), { g } = s, z = s.build('storage', 0, 5), upd = () => g.drain().flatMap((e) => e.msg.upd || []).filter((u) => u.id === z.id).map((u) => u.k); g.drain(); assert.equal(g.full().buildings[0].k, null);
  z.out = cans(1, 'bock'); g.step(0.1); assert.deepEqual(upd(), ['bock']); g.step(0.1); assert.deepEqual(upd(), []); assert.equal(createGame({ nodes: TREE(), save: g.serialize() }).full().buildings[0].k, 'bock');
  z.out = []; g.step(0.1); assert.deepEqual(upd(), [], 'kein Flackern'); for (let i = 0; i < 12; i++) g.step(0.1); assert.deepEqual([...upd(), ...(g.step(1.1), upd())], [null]);
});
test('Treber: erst ab Akt 3, hinten raus, voller Puffer bremst, Wurst macht satt', () => {
  assert.deepEqual(outCell2('kettle', 0, 0, 1), [-1, 0]); assert.deepEqual(outCell2('sudhaus', 0, 0, 0), [1, -1]);
  const a = setup({ act: 2 }), k = a.build('kettle', 0, 3, 1); k.inb.malt = [1]; a.run(5); assert.equal(k.out2.length, 0);
  const s = setup({ act: 3 }), { g, pid } = s, m = s.build('kettle', 0, 5, 1), slow = BUILDINGS.kettle.time / 3.2, feed = (n) => { let o = 0; for (let i = 0; i < n * slow * 10; i++) { m.inb.malt = [2, 2]; o += m.out.length; m.out = []; g.step(0.1); } return o; }; const full = feed(50); assert.equal(m.out2.length, full); feed(50); assert.equal(m.out2.length, WURST.treberBuffer); near(feed(100), full, 2, 'halbes Tempo'); assert.equal(m.out2[0].n, 2);
  go(s, 0, 4); g.handle(pid, { t: 'take', id: m.id }); assert.equal(g.state.players.get(pid).carry[0].k, 'treber', 'von Hand'); belt(s, -1, 5, 3, 2); s.build('grill', -4, 5, 3); feed(60); assert.ok(m.out2.length < 3);
  const f = s.build('funnelbot', 5, 5, 1); for (let i = 0; i < 1500; i++) { m.inb.malt = [2, 2]; m.out = []; f.inb.cold = [1]; g.step(0.1); } near(g.ecoMsg().wurst, 1, 0.1); const t = g.state.total; f.inb.cold = [1]; f.prog = 0; f.cur = null; s.run(BUILDINGS.funnelbot.time + 0.2); near(g.state.total - t, 1 + STATS.wurstMax * g.ecoMsg().wurst, 0.05);
  g.handle(pid, { t: 'remove', x: -4, z: 5 }); for (let i = 0; i < 3000; i++) { f.inb.cold = [1]; g.step(0.1); } assert.equal(g.ecoMsg().wurst, 0);
});
test('Durst: Sorte aus eigener Produktion, Vorwarnung, Faktoren für Automat und Hand', () => {
  const s = setup({ act: 4 }), { g, pid } = s; g.state.peak.premium = g.state.peak.cold = 50; g.state.thirst = { kind: null, left: 0, next: null }; g.drain(); g.step(0.1); let e = g.ecoMsg().thirst; assert.ok(['cold', 'premium'].includes(e.kind)); assert.equal(e.next, null); assert.equal(g.drain().filter((x) => x.msg.k === 'thirst').length, 1);
  s.run(THIRST.dur - THIRST.warn + 1); e = g.ecoMsg().thirst; assert.notEqual(e.next, e.kind); assert.ok(e.nextIn <= THIRST.warn && e.nextIn > THIRST.warn - 3); const nx = e.next; s.run(THIRST.warn); assert.equal(g.ecoMsg().thirst.kind, nx);
  g.state.thirst = { kind: 'cold', left: 1e9, next: null }; const f = s.build('funnelbot', 0, 5, 1), me = g.state.players.get(pid);
  for (const [k, F, P] of [['cold', THIRST.funnel, THIRST.points * STATS.coldQ], ['export', 1, STATS.exportQ]]) { let t = g.state.total, p = g.state.points; f.inb[k] = [1]; s.run(4); near(g.state.total - t, F, 1e-6); near(g.state.points - p, P, 1e-6); t = g.state.total; p = g.state.points; me.carry = cans(1, k); me.combo = 1; g.handle(pid, { t: 'drink', start: true }); s.run(1); g.handle(pid, { t: 'drink', time: 4 * 1, clean: false }); near(g.state.total - t, F, 1e-6); near(g.state.points - p, P, 1e-6); }
  assert.equal(setup({ act: 3 }).g.ecoMsg().thirst, null);
});
test('Mondtrichter nimmt nur Kosmisch und gibt kein Leergut', () => { const s = setup({ act: 5 }), m = s.build('moonfunnel', 0, 5, 1); s.g.state.thirst = { kind: 'cold', left: 1e9, next: null }; assert.equal(m.takes.premium, false); m.inb.kosmos = [2]; const p = s.g.state.points; s.run(1 / m.speed + 1); assert.equal(s.g.state.total, 2 * BUILDINGS.moonfunnel.funnel); assert.equal(s.g.state.points - p, 2 * BUILDINGS.moonfunnel.funnel * STATS.kosmosQ); assert.equal(m.out.length, 0); });
test('Aufträge für neue Sorten nur mit passendem Plan', () => {
  const s = setup({ act: 4 }), kinds = new Set(); for (let i = 0; i < 80; i++) { s.g.state.orders.next = 0; s.run(0.1); for (const o of s.g.full().orders.offers) { kinds.add(o.kind); assert.ok(o.n > 0 && o.reward.points + o.reward.pfand > 0 && Object.values(o.reward).every(Number.isFinite), o.kind); } } assert.deepEqual([...kinds].sort(), [...ORDERS.kinds].sort());
  const g = createGame({ nodes: TREE() }); g.join('max', 'a'); g.state.act = 3; for (let i = 0; i < 30; i++) { g.state.orders.next = 0; g.step(0.1); for (const o of g.state.orders.offers) assert.ok(['cold', 'empty', 'treber'].includes(o.kind)); }
});
test('Admin: Kiosk füllen und leeren, Sortierer im Layout', () => {
  const g = createGame({ seed: 2 }), p = g.join('max', 'a'); g.admin(p, { do: 'shop' }); assert.ok(g.state.shop.w_kescher && !g.state.shop.w_sauger); g.admin(p, { do: 'shop', scope: 'all' }); assert.equal(Object.keys(g.state.shop).length, SHOP.length); g.admin(p, { do: 'shop', scope: 'reset' }); assert.deepEqual(g.state.shop, {});
  g.admin(p, { do: 'preset', act: 2 }, { 2: [['filter', 0, 3, 0, 1, 'dose'], ['gibtsnicht', 1, 1, 0]] }); assert.ok(g.state.shop.w_sauger); assert.equal(g.at(0, 3).k, 'dose'); assert.equal(g.state.buildings.length, 1);
});
test('Große Fabrik: 250 Maschinen und 600 Bänder bleiben billig', () => {
  const s = setup({ act: 5 }), { g } = s; g.state.pfand = 1e200; let m = 0, b = 0; for (let j = 0; j < 17; j++) { const z = 1 + j * 3; let x = -32; const M = (t) => { s.build(t, x, z, 1); x += 2; m++; }, B = (n) => { belt(s, x, z, 1, n); x += n; b += n; }; for (let i = 0; i < 3; i++) { M('malt'); B(4); M('kettle'); B(4); M('cooler'); B(2); M('funnelbot'); M('pfand'); } if (x + 1 <= 32) B(32 - x); for (let i = -32; i < 32 && b < 600; i++) if (!g.at(i, z + 2)) { s.build('belt', i, z + 2, 1); b++; } }
  s.run(60); const us = perStep(g, 10000); console.log(`# ${m} Maschinen, ${b} Bänder, ${onBelts(g).length} Items: ${us.toFixed(1)} µs/Schritt`); assert.ok(us < 250);
});

// ---- Nachtrag 4
test('Grundbauteile sind frei, die Minifabrik läuft in Akt 1', () => {
  const g = createGame({ seed: 1 }), p = g.join('max', 'a'), me = g.state.players.get(p), B = (b, x, z, r) => { g.handle(p, { t: 'build', b, x, z, r }); return g.at(x, z); }; g.state.pfand = 100; g.state.nextEvent = Infinity; for (const b of FREE) assert.ok(g.unlock.has(b), b);
  const k = B('korb', -4, 4, 1); for (let i = 0; i < 3; i++) B('belt', -2 + i, 4, 1); const f = B('funnelbot', 1, 4, 1); assert.equal(B('malt', 4, 8, 0), null, 'Malz erst ab Akt 2'); g.handle(p, { t: 'pos', p: [-3, 0, 3] });
  me.carry = [{ k: 'cold', n: 6 }, { k: 'premium', n: 1 }, { k: 'malt', n: 1 }, { k: 'empty', n: 4 }, { k: 'warm', n: 2 }]; g.handle(p, { t: 'put', id: k.id }); assert.deepEqual(me.carry.map((c) => c.k), ['malt', 'empty'], 'alle Biere auf einmal'); const t0 = g.state.total;
  for (let i = 0; i < 200; i++) g.step(0.1); near(g.state.total - t0, 9 * BUILDINGS.funnelbot.funnel, 1e-6, 'n bleibt'); assert.equal(f.out.length, 0, 'Leergut verfällt'); k.out = cans(60); me.carry = cans(1); g.handle(p, { t: 'put', id: k.id }); assert.equal(me.carry.length, 1, 'voll');
});
test('Fangkorb: Deck ab Stufe 2, Wasser ab Stufe 3, Radius, Tempo, Abgelegtes bleibt liegen', () => {
  const s = setup({ act: 4 }), { g, pid } = s; clean(g); g.state.shop.u_korb = 2; const k = s.build('korb', 0, 5, 1), up = () => g.handle(pid, { t: 'upgrade', x: 0, z: 5 }), T = TIERS.korb; g.handle(pid, { t: 'pos', p: [12, 0, 12] });
  for (let i = 0; i < 40; i++) place(g, 9e5 + i, 3, 6, 0); place(g, 8e5, 1 + T[1].catch + 1.5, 6, 0); place(g, 7e5, 3, 6, 0, { d: 1 }); s.run(3); assert.equal(k.out.length, 0, 'Stufe 1 fängt nichts'); up(); s.run(5); near(k.out.length, 5 * T[1].speed, 2); s.run(30); assert.equal(k.out.length, 40); assert.ok(g.state.pickups.has(8e5) && g.state.pickups.has(7e5));
  const w = s.build('korb', 20, 20, 1); w.lv = 3; up(); assert.equal(k.lv, 3); g.handle(pid, { t: 'rotate', x: 20, z: 20 }); place(g, 6e5, 24 + 5, 21, 1); s.run(3); assert.deepEqual(w.out, [{ k: 'cold', n: STATS.floatValue, f: 1 }]);
});
test('Helfer tragen Dosen zum Korb mit Abnehmer, sonst trinken sie selbst', () => {
  const s = setup({ act: 2 }), { g, pid } = s; clean(g); const k = s.build('korb', 4, 10, 1); g.handle(pid, { t: 'buy', node: 'npc' }); for (let i = 0; i < 8; i++) place(g, 9e5 + i, i - 4, 5, 0, { n: 3 }); s.run(25); assert.ok(g.state.total > 0, 'Korb ohne Band zählt nicht'); assert.equal(k.out.length, 0);
  const z = s.build('storage', 6, 10, 1), t = g.state.total; for (let i = 0; i < 6; i++) place(g, 8e5 + i, i - 4, 5, 0, { n: 3 }); s.run(8); const mid = g.state.total; s.run(40); assert.equal(g.state.total, mid); assert.ok(z.out.length >= 4 && z.out.every((c) => c.n === 3 * TIERS.korb[0].chill), `${z.out.length} ${t}`);
  // Korb verschwindet unterwegs: nichts geht verloren, der Helfer trinkt
  place(g, 7e5, -4, 5, 0); place(g, 7e5 + 1, -4, 5.5, 0); for (let i = 0; i < 300 && !g.state.npcs[0].korb; i++) g.step(0.1); assert.ok(g.state.npcs[0].korb); g.handle(pid, { t: 'remove', x: 4, z: 10 }); s.run(20); assert.equal(g.state.total, mid + 2);
});
test('Schwärme und Gebinde: viele Dosen, treiben im Wasser, Nachrichten bleiben klein', () => {
  const s = setup({ act: 1, extra: add({ spawnMax: 250 - STATS.spawnMax, spawnRate: 20 }) }), { g } = s; s.run(120); const all = [...g.state.pickups.values()], w = all.filter((c) => c.w); assert.ok(all.length >= 230 && all.length <= 250, `${all.length}`);
  const by = Map.groupBy(w, (c) => c.s), big = [...by.values()].filter((l) => l.length >= 4); assert.ok(big.length >= 5); for (const l of by.values()) { assert.ok(l.length <= 12); for (const c of l) assert.ok(Math.hypot(c.x - l[0].x, c.z - l[0].z) < 2.8); } assert.ok(all.some((c) => c.n === 6 && c.g === 1)); assert.ok(all.filter((c) => c.g).length < all.length * 0.2);
  const D = ACTS[0].deck, dry = (c) => c.x > D.x0 && c.x < D.x1 && c.z > D.z0 && c.z < D.z1 || (c.x > HULL.x0 && c.x < HULL.x1 && c.z > HULL.z0 && c.z < HULL.z1); const at0 = new Map(w.map((c) => [c.id, c.x + c.z])); g.drain(); let bytes = 0, moved = 0; for (let i = 0; i < 6000; i++) { g.step(0.1); for (const e of g.drain()) bytes += JSON.stringify(e.msg).length; if (i % 100 === 0) for (const c of g.state.pickups.values()) assert.equal(dry(c), !c.w); }
  for (const [id, v] of at0) if (g.state.pickups.has(id) && g.state.pickups.get(id).x + g.state.pickups.get(id).z !== v) moved++; assert.ok(moved > w.length * 0.7); assert.ok(bytes / 600 < 5000, `${bytes / 600} B/s`); assert.ok(g.state.swarms.length < 60); const us = perStep(g, 5000); assert.ok(us < 150, `${us}`);
});
test('Sauger meldet eingesaugte Dosen, bevor sie verschwinden', () => {
  const s = setup(), { g, pid } = s; go(s, 0, 4); clean(g); const ids = [0, 1, 2].map((i) => place(g, 9e5 + i, 5, 4, 0)); s.run(3); g.drain(); g.handle(pid, { t: 'pick', ids: ids.slice(0, 1), suck: true }); g.handle(pid, { t: 'pick', ids, suck: true }); const m = g.drain().map((e) => e.msg), i = m.findIndex((x) => x.k === 'suck'); assert.equal(m.filter((x) => x.k === 'suck').length, 1); assert.deepEqual(m[i].ids.sort(), ids); assert.ok(i < m.findIndex((x) => x.t === 'ent')); s.run(1); assert.ok(!g.drain().some((e) => e.msg.k === 'suck'));
});
test('Pontons: Preis, Regeln, Bauen neben und hinter dem Boot, Rückbau, Gutschrift', () => {
  const s = setup({ act: 2 }), { g, pid } = s, D = ACTS[1].deck, P = (x, z, o) => { g.drain(); g.handle(pid, { t: 'ponton', x, z, ...o }); return g.drain().map((e) => e.msg); }, B = (x, z) => { g.handle(pid, { t: 'build', b: 'korb', x, z, r: 0 }); return g.at(x, z); }, p0 = g.state.pfand;
  for (const [x, z] of [[9, 0], [D.x1 + 4, 0], [0, 4], [0, -8], [1e9, 0], [0.5, 0]]) { P(x, z); assert.equal(g.state.pontons.length, 0, `${x},${z}`); } assert.equal(B(D.x1, 2), null);
  let m = P(D.x1, 0); assert.deepEqual(m.find((x) => x.t === 'deck'), { t: 'deck', pontons: [[D.x1, 0]], free: 0 }); assert.equal(p0 - g.state.pfand, PONTON.cost); assert.ok(B(D.x1, 0), 'z=0 neben dem Boot ist normales Deck'); assert.equal(B(-6, 0), null); assert.equal(B(D.x1 - 1, 5).b, 'korb', 'über die Naht');
  P(D.x1, -8); P(D.x1, -16); assert.equal(g.state.pontons.length, 3); assert.ok(B(D.x1 + 2, -12)); near(p0 - g.state.pfand - g.state.buildings.reduce((a, b) => a + b.paid, 0), [0, 1, 2].reduce((a, i) => a + Math.ceil(PONTON.cost * PONTON.growth ** i), 0), 1e-6); P(D.x0 - 8, 0); m = P(D.x0 - 8, 8); P(D.x0 - 8, 0, { remove: true }); assert.match(m.find((x) => x.k === 'error').msg, /Schifffahrtsamt/);
  m = P(D.x1, -16, { remove: true }); assert.match(m[0].msg, /abräumen/); g.handle(pid, { t: 'remove', x: D.x1 + 2, z: -12 }); m = P(D.x1, -8, { remove: true }); assert.match(m[0].msg, /treibt/); const h = createGame({ nodes: TREE(), save: JSON.stringify(g.serialize()) }); assert.deepEqual(h.full().pontons, g.state.pontons); assert.equal(h.state.buildings.length, g.state.buildings.length); assert.ok(h.open(D.x1 + 3, -12));
  place(g, 9e5, D.x1 + 4, -12, 0); P(D.x1 + 5, -10, { remove: true }); assert.equal(g.state.pontons.length, 2); assert.equal(g.state.pickups.get(9e5).w, 1, 'Dose fällt ins Wasser'); assert.equal(g.state.pickups.get(9e5).f, 0); P(D.x1, -8, { remove: true }); assert.match(P(D.x1 + 40, 0, { remove: true })[0].msg, /kein Ponton/);
  g.state.total = 1e6; const h0 = FIXTURES.find((f) => f.id === 'helm'); go(s, h0.x, 2); const paid = g.state.pontonPaid[0]; const n = g.state.buildings.length; g.handle(pid, { t: 'advance' }); g.handle(pid, { t: 'advance' }); assert.equal(g.state.act, 4); assert.deepEqual(g.state.pontons, []); assert.equal(g.full().pontonFree, 1); assert.equal(g.state.buildings.length, n);
  const b = g.state.pfand; assert.equal(g.pontonPrice(), 0); P(ACTS[3].deck.x1, 4); assert.equal(g.state.pfand, b); assert.equal(g.full().pontonFree, 0); P(ACTS[3].deck.x1, 4, { remove: true }); near(g.state.pfand - b, paid, 1e-6);
});
test('Pontons: Kauf und Rückbau im Wechsel bringt kein Geld, zufälliges Bauen bleibt zusammenhängend', () => {
  const s = setup({ act: 4 }), { g, pid } = s; let r = 7; const rnd = (n) => (r = (r * 48271) % 2147483647) % n, p0 = g.state.pfand; for (let i = 0; i < 6000; i++) { const x = (rnd(26) - 13) * 4, z = (rnd(26) - 10) * 4; g.handle(pid, { t: 'ponton', x, z, remove: rnd(3) === 0 }); assert.ok(g.state.pontons.length <= PONTON.max[3]); assert.equal(g.state.pontons.length, g.state.pontonPaid.length); } assert.ok(g.state.pontons.length > 3);
  for (let i = 0; i < 9999 && g.state.pontons.length; i++) { const [x, z] = g.state.pontons[rnd(g.state.pontons.length)]; g.handle(pid, { t: 'ponton', x, z, remove: true }); } assert.equal(g.state.pontons.length, 0, 'lässt sich immer ganz abbauen'); near(g.state.pfand, p0, 1e-3);
});
test('Helfer und Dosen nutzen Pontons hinter dem Boot', () => {
  const s = setup({ act: 2 }), { g, pid } = s; for (const [x, z] of [0, -8, -16].map((z) => [ACTS[1].deck.x1, z])) g.handle(pid, { t: 'ponton', x, z }); assert.equal(g.state.pontons.length, 3); g.handle(pid, { t: 'buy', node: 'npc' }); clean(g); place(g, 9e5, ACTS[1].deck.x1 + 4, -12, 0); const n = g.state.npcs[0]; for (let i = 0; i < 400 && !n.load.length; i++) { g.step(0.1); assert.ok(g.open(n.x, n.z) || (n.z >= 0 && n.z <= 1.6), `${n.x},${n.z}`); } assert.deepEqual(n.load, [1]);
});
test('Spielstand v3: Zange und Grundpläne erstattet, Stufen freigeschaltet, Leiste zurückgesetzt', () => {
  const s = setup({ act: 4 }), { g } = s; s.build('kettle', 0, 3); s.build('grill', 4, 3); s.build('splitter', 8, 3); const o = JSON.parse(JSON.stringify(g.serialize())); o.v = 3; for (const k of ['pontons', 'pontonPaid', 'pontonCredit', 'swarms']) delete o[k]; for (const c of o.pickups) { delete c.g; delete c.s; } o.buildings.forEach((b, i) => { b.lv = 3; b.boostEnd = 5; b.paid = 10 + i; });
  o.npcs = [{ id: 5e5, crew: 'richard', x: 0, y: 0, z: 2, yaw: 0, a: 'carry', target: 0, path: [], n: 3, c: 1, t: 0 }]; o.players[0].tool = 8; o.shop = { w_zange: 2, b_belt: 1, b_kettle: 1, b_pfand: 1 }; o.pfand = 0; const h = createGame({ nodes: TREE(), save: o }), h0 = h.state.pfand;
  assert.equal(h0, 120 + 480 + 10 + 15); assert.deepEqual(h.state.shop, { b_pfand: 1, u_kettle: 2, u_grill: 1 }); assert.deepEqual(h.state.buildings.map((b) => [b.lv, b.paid]), [[3, 10], [2, 11], [1, 12]]); assert.equal(h.state.players.get(s.pid).tool, 0); assert.deepEqual(h.state.npcs[0].load, [3]); for (let i = 0; i < 200; i++) h.step(0.1); JSON.stringify(h.tickMsg());
  // Bauten ohne Boden: Erstattung statt Absturz
  const w = structuredClone(o); w.buildings[0].x = 60; w.buildings[0].z = 30; const v = createGame({ nodes: TREE(), save: w }); assert.equal(v.state.buildings.length, 2); assert.equal(v.state.pfand, h0 + 10);
});
test('Admin: Fabrik mit Pontons, Gutschriften', () => {
  const g = createGame({ seed: 2 }), p = g.join('max', 'a'), X = ACTS[1].deck.x1; assert.equal(g.admin(p, { do: 'preset', act: 2 }, { 2: { pontons: [[X, -8], [X, 0], [99, 99]], b: [['malt', X + 2, -4, 0, 2], ['belt', 60, 0, 0]] } }), null); assert.deepEqual(g.state.pontons, [[X, 0], [X, -8]]); assert.deepEqual(g.state.buildings.map((b) => [b.b, b.lv]), [['malt', 2]]); assert.equal(g.state.shop.u_malt, 1); assert.equal(g.state.shop.u_belt, undefined);
  assert.equal(g.admin(p, { do: 'pontons' }), null); assert.equal(g.full().pontonFree, 3); assert.ok(g.admin(p, { do: 'pontons', n: -1 })); g.admin(p, { do: 'pontons', n: 1e9 }); assert.ok(g.full().pontonFree <= 28);
});

test('Korb kühlt nur frisch Aufgelesenes vor, Kreislauf und Umpacken bringen nichts', () => {
  const s = setup({ act: 2 }), { g, pid } = s, me = g.state.players.get(pid); clean(g); const k = s.build('korb', 0, 5, 1), z = s.build('storage', 2, 5, 1), go2 = () => g.handle(pid, { t: 'pos', p: [0, 0, 4] });
  me.carry = []; place(g, 9e5, 0, 4, 0); go2(); g.handle(pid, { t: 'pick', ids: [9e5] }); assert.equal(me.carry.length, 1); g.handle(pid, { t: 'put', id: k.id }); s.run(3); assert.equal(z.out[0].n, TIERS.korb[0].chill);
  // aus der Kiste zurück in den Korb: kein zweites Mal
  g.handle(pid, { t: 'take', id: z.id }); assert.equal(me.carry[0].n, TIERS.korb[0].chill); g.handle(pid, { t: 'put', id: k.id }); s.run(3); assert.equal(z.out[0].n, TIERS.korb[0].chill);
  // ablegen und wieder aufheben auch nicht
  g.handle(pid, { t: 'take', id: z.id }); g.handle(pid, { t: 'pos', p: [-8, 0, 8] }); g.handle(pid, { t: 'drop' }); const d = [...g.state.pickups.values()].find((c) => c.d); assert.ok(d); g.handle(pid, { t: 'pick', ids: [d.id] }); g.handle(pid, { t: 'pos', p: [0, 0, 4] }); g.handle(pid, { t: 'put', id: k.id }); s.run(3); assert.equal(z.out[0].n, TIERS.korb[0].chill);
});
test('Regie: hilft bei Rückstand, bremst bei Vorsprung, bleibt in Grenzen, abschaltbar, überlebt Speichern', async () => {
  const { REGIE, planMinute } = await import('../shared/defs.js'); for (let a = 1; a <= 5; a++) assert.ok(Math.abs(planMinute(a, ACTS[a - 1].goal) - REGIE.ends[a - 1]) < 1e-6);
  const g = createGame({ seed: 4 }), p = g.join('max', 'a'), run = (n) => { for (let i = 0; i < n * 10; i++) g.step(0.1); }; run(120); assert.equal(g.state.boost, 1);
  g.state.rt = 3 * 3600; run(900); assert.equal(g.state.boost, REGIE.max); const h = createGame({ save: g.serialize() }); assert.equal(h.stats.pointMult, g.stats.pointMult);
  g.state.rt = 60; g.state.regieAt = 0; g.state.total = ACTS[0].goal; run(900); assert.ok(g.state.boost < 1 && g.state.boost >= REGIE.min); g.admin(p, { do: 'regie', on: false }); run(200); assert.equal(g.state.boost, 1);
});

test('Start mit einer Dose, Crew-Vorteile, Plinskis Glück, Franz grillt für alle, Pontons erst ab Akt 2', () => {
  assert.equal(STATS.carryCap, 1);
  const s = setup({ act: 1 }), { g, pid } = s; g.drain(); g.handle(pid, { t: 'ponton', x: ACTS[0].deck.x1, z: 0 }); assert.equal(g.state.pontons.length, 0);
  const pl = g.join('plinski', 'pl'), P = g.state.players.get(pl); let hit = 0; for (let i = 0; i < 400; i++) { P.carry = [{ k: 'cold', n: 1 }]; g.handle(pl, { t: 'drink', start: true }); s.run(0.1); const t0 = g.state.total; g.handle(pl, { t: 'drink', time: 4, clean: false }); if (g.state.total - t0 > 2.5) hit++; }
  assert.ok(hit > 25 && hit < 75, `${hit} von 400`);
  const f = g.join('franz', 'fr'), at = GIMMICKS.find((x) => x.id === 'grill'); g.handle(f, { t: 'pos', p: [at.x, at.y, at.z], yaw: 0, pitch: 0, a: 'idle' }); g.handle(f, { t: 'gimmick', id: 'grill' }); s.run(12); g.drain(); g.handle(f, { t: 'gimmick', id: 'grill' }); assert.ok(g.drain().some((e) => /Wurst für alle/.test(e.msg.text || '')));
  // Franz: doppelt so lang für alle, Max holt aus jeder Wurst das Dreifache
  const left = (id) => g.buffLeft(id, 'wurst'); const m = g.join('max', 'mx'); at && g.handle(m, { t: 'pos', p: [at.x, at.y, at.z], yaw: 0, pitch: 0, a: 'idle' }); assert.ok(left(f) > 230 && left(f) <= 240, String(left(f))); g.handle(m, { t: 'gimmick', id: 'grill' }); s.run(12); g.handle(m, { t: 'gimmick', id: 'grill' }); assert.ok(left(m) > 350, String(left(m)));
});
