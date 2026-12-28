import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/engine/game.js';
import { ACTS, BASE_LOO, BASE_POWER, BUILDINGS, BUILDING_IDS, FIXTURES, GOAL, ITEM_KINDS, MK, ORDERS } from '../shared/defs.js';
import { STATS } from '../shared/stats.js';

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} ≉ ${b} (±${tol})`);
// Baum, der alles freischaltet, ohne Werte zu ändern. extra = zusätzliche Effekte
const TREE = (extra = []) => [
  { id: 'all', act: 1, max: 1, cost: 0, cur: 'points', req: [], effects: [...[...BUILDING_IDS, 'mk2', 'mk3'].map((unlock) => ({ unlock })), ...extra] },
  { id: 'two', act: 1, max: 2, cost: 10, growth: 2, cur: 'points', req: ['all'], effects: [{ stat: 'carryCap', op: 'add', value: 1 }] },
  { id: 'npc', act: 1, max: 7, cost: 0, cur: 'points', req: [], effects: [{ stat: 'npcCount', op: 'add', value: 1 }] },
];
function setup({ act = 2, extra } = {}) {
  const g = createGame({ nodes: TREE(extra) }), pid = g.join('max', 'tok');
  if (act > 1) g.admin(pid, { do: 'act', act }); g.state.total = 0; g.state.points = g.state.pfand = 1e9; g.state.nextEvent = Infinity;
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
  for (let i = 0; i < 300; i++) { a.out = [{ k: 'cold', n: 1 }, { k: 'cold', n: 1 }]; b.out = [{ k: 'warm', n: 1 }, { k: 'warm', n: 1 }]; g.step(0.1); if (i === 100) z.out = []; if (z.out.length >= 39) break; }
  const c = z.out.filter((i) => i.k === 'cold').length; near(c / z.out.length, 0.5, 0.06, 'Anteil');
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
  near(n, (120 - lead) / slow + 1, 2, 'Trichter'); near((g.state.pfand - p0) / 0.25, n, 3, 'Pfand je Leergut'); near(g.state.rate, 1 / slow, 0.2 / slow, 'Rate');
  near(g.state.points - 1e9 + g.state.buildings.reduce((a, b) => a + (b.def.currency === 'points' ? b.paid : 0), 0), n * STATS.coldQ, 1e-3, 'Punkte = Trichter × coldQ');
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
test('Edelhell und Pipeline', () => {
  const s = setup({ act: 5, extra: [{ stat: 'maltBatch', op: 'add', value: 2 }, { stat: 'brewBatch', op: 'add', value: 1 }] });
  const r = s.build('refiner', 0, 3, 1); r.inb.cold = [7]; r.inb.hops = [1]; const p = s.build('pipeline', 0, 6, 1); p.inb.malt = [3, 3]; p.inb.hops = [1];
  s.run(6); assert.deepEqual(r.out, [{ k: 'premium', n: 7 }]); assert.deepEqual(p.out, [{ k: 'premium', n: (3 + 3) * (STATS.brewBatch + 1) * BUILDINGS.pipeline.batch }]);
});
test('Abriss erstattet genau das für dieses Gebäude Gezahlte', () => {
  const { cost, growth } = BUILDINGS.malt, first = Math.ceil(cost), second = Math.ceil(cost * growth); assert.ok(second > first);
  const s = setup(), { g } = s, p0 = g.state.points; s.build('malt', 0, 3); s.build('malt', 3, 3); assert.equal(p0 - g.state.points, first + second);
  g.handle(s.pid, { t: 'remove', x: 1, z: 4 }); assert.equal(p0 - g.state.points, second); g.handle(s.pid, { t: 'remove', x: 3, z: 3 }); assert.equal(g.state.points, p0);
});
test('Bauregeln', () => {
  const s = setup(), { g, pid } = s; g.drain(); s.build('malt', 0, 3); g.drain();
  for (const [b, x, z] of [['malt', 1, 4], ['belt', 0, 0], ['belt', ACTS[1].deck.x1, 3], ['malt', ACTS[1].deck.x1 - 1, 3], ['belt', 0, ACTS[1].deck.z1], ['loo', 4, 4]]) { const n = g.state.buildings.length; g.handle(pid, { t: 'build', b, x, z, r: 0 }); assert.equal(g.state.buildings.length, n); assert.equal(s.errs().length, 1, `${b} ${x},${z}`); }
  g.state.points = BUILDINGS.belt.cost - 1; g.handle(pid, { t: 'build', b: 'belt', x: 5, z: 5, r: 0 }); assert.deepEqual(s.errs(), ['Zu wenig Punkte.']);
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
  near(g.state.total, n * STATS.handSize, 1e-9); near(g.state.records.max, 3.7, 0.01); near(me.combo, 1 + STATS.comboStep, 1e-9); near(g.state.points, n * STATS.handSize * STATS.coldQ * (4 * 0.92) / 3.7, 0.01);
  go(4, 2); g.handle(pid, { t: 'deposit' }); near(g.state.pfand, n * 0.25, 1e-9); assert.equal(me.carry.length, 0);
});
test('Tragegrenze', () => { const s = setup({ act: 1 }), { g, pid } = s; for (const p of g.state.pickups.values()) { g.handle(pid, { t: 'pos', p: [p.x, 0, p.z], yaw: 0, pitch: 0, a: 'x' }); g.handle(pid, { t: 'pick', ids: [p.id] }); } assert.equal(g.state.players.get(pid).carry.length, STATS.carryCap); });
test('Knotenkauf prüft Vorgänger, Stufe, Preis', () => {
  const g = createGame({ nodes: TREE() }), p = g.join('erik', 'x'), buy = (node) => g.handle(p, { t: 'buy', node });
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
  for (const t of ['pos', 'pick', 'drink', 'deposit', 'build', 'rotate', 'take', 'put', 'fix', 'upgrade', 'harpoon', 'order', 'buy', 'advance', 'emote', 'host', 'ping', 'remove', 'toString', '__proto__', 5, null])
    for (const v of vals) g.handle(pid, { t, p: v, yaw: v, pitch: v, a: v, ids: v, start: v, time: v, clean: v, b: v, x: v, z: v, y: v, r: v, id: v, node: v, speed: v, cancel: v });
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
  const s = setup({ act: 1, extra: add({ harpRange: 15, carryCap: 1 }) }), { g, pid } = s, me = g.state.players.get(pid); go(s, 0, 4); g.state.spawn = -1e9;
  const put = (x, z, w) => g.state.pickups.set(9e5 + g.state.pickups.size, { id: 9e5 + g.state.pickups.size, x, y: 0, z, n: 1, w, claim: 0 });
  g.state.pickups.clear(); put(10, 4, 1); put(11, 4, 1); put(10, 5, 0); put(10 + STATS.harpRadius + 0.5, 4, 1);
  const shot = (x, z) => { g.drain(); g.handle(pid, { t: 'harpoon', x, z }); return g.drain().find((e) => e.msg.k === 'harpoon')?.msg; };
  assert.equal(shot(40, 4), undefined); assert.equal(shot(NaN, 4), undefined);
  assert.equal(shot(10, 4).n, 3); assert.deepEqual(me.carry.map((c) => c.n), [STATS.floatValue, STATS.floatValue, 1].sort((a, b) => b - a)); assert.equal(g.state.pickups.size, 1);
  assert.equal(shot(10, 4), undefined, 'lädt noch'); s.run(STATS.harpCd); assert.equal(shot(12, 4).n, 1); s.run(STATS.harpCd); put(10, 4, 1); assert.equal(shot(10, 4), undefined, 'voll');
  const o = setup({ act: 1 }); o.g.handle(o.pid, { t: 'harpoon', x: 0, z: 3 }); assert.match(o.errs()[0], /Harpunennetz/);
});
test('Doppeltrichter vervielfacht die Dosen je Vorgang', () => {
  const s = setup({ act: 1, extra: add({ dual: 1, gulpCans: 1 }) }), { g, pid } = s, me = g.state.players.get(pid); me.carry = Array.from({ length: 5 }, () => ({ k: 'cold', n: 1 }));
  g.handle(pid, { t: 'drink', start: true }); s.run(1); g.handle(pid, { t: 'drink', time: 1, clean: true }); assert.equal(g.state.total, 4 * STATS.handSize); assert.equal(me.carry.filter((c) => c.k === 'cold').length, 1);
});
test('Ausbaustufen: Preis, Tempo, Bedarf, Erstattung, Speichern', () => {
  const s = setup({ act: 3 }), { g, pid } = s, p0 = g.state.points, m = s.build('malt', 0, 3), v = m.speed, pow = g.info.pow[0]; g.drain();
  for (const lv of [2, 3]) {
    const c = g.price('malt') * MK.up[lv - 1], b = g.state.points; assert.equal(g.upgradePrice(m.id), c); g.handle(pid, { t: 'upgrade', x: 1, z: 4 });
    assert.equal(m.lv, lv); assert.equal(b - g.state.points, c); near(m.speed / v, MK.speed[lv - 1], 1e-9); near(g.info.pow[0] / pow, MK.need[lv - 1], 1e-9);
  }
  assert.equal(g.drain().filter((e) => e.msg.t === 'ent').at(-1).msg.upd[0].lv, 3); assert.equal(g.upgradePrice(m.id), null); g.handle(pid, { t: 'upgrade', x: 0, z: 3 }); assert.match(s.errs()[0], /Mk 3/);
  const h = createGame({ nodes: TREE(), save: g.serialize() }); assert.equal(h.at(0, 3).lv, 3); assert.equal(h.at(0, 3).speed, m.speed);
  g.handle(pid, { t: 'remove', x: 0, z: 3 }); assert.equal(g.state.points, p0);
  s.build('belt', 0, 3); s.build('storage', 2, 3); g.drain(); g.handle(pid, { t: 'upgrade', x: 0, z: 3 }); g.handle(pid, { t: 'upgrade', x: 2, z: 3 }); assert.equal(s.errs().length, 2);
  const o = createGame({ nodes: TREE().map((n) => ({ ...n, effects: n.effects.filter((e) => e.unlock !== 'mk2') })) }), q = o.join('max', 'a'); o.state.act = 3; o.state.points = 1e6; o.handle(q, { t: 'buy', node: 'all' }); o.handle(q, { t: 'build', b: 'malt', x: 0, z: 3, r: 0 }); o.handle(q, { t: 'upgrade', x: 0, z: 3 }); assert.equal(o.at(0, 3).lv, 1);
});
test('Leitstand: Ströme je Minute und Maschinenzustände', () => {
  const s = setup(), { g } = s; s.build('malt', -8, 1, 1); belt(s, -6, 1, 1, 2); s.build('kettle', -4, 1, 1); belt(s, -2, 1, 1, 2); s.build('funnelbot', 0, 1, 1); s.build('malt', 0, 6); s.build('kettle', 5, 6);
  s.run(200); const e = g.ecoMsg(), slow = 60 / Math.max(BUILDINGS.malt.time, BUILDINGS.kettle.time, BUILDINGS.funnelbot.time);
  near(e.flow.malt[1], slow, slow * 0.15); near(e.flow.warm[0], slow, slow * 0.15); near(e.flow.warm[1], slow, slow * 0.15); near(e.flow.empty[0], slow, slow * 0.15); assert.equal(e.flow.hops[0], 0);
  assert.deepEqual(Object.keys(e.flow), ITEM_KINDS); assert.deepEqual(e.mach.malt[2], 1, 'ein Silo blockiert'); assert.equal(e.mach.kettle[1], 1); assert.equal(e.mach.funnelbot.reduce((a, b) => a + b), 1);
});
function brewery(o = {}) {
  const s = setup({ act: 3, ...o }); s.build('malt', -12, 1, 1); s.build('kettle', -10, 1, 1); s.build('cooler', -8, 1, 1); belt(s, -6, 1, 1, 3); s.pier = s.build('versand', -3, 1, 1);
  s.orders = () => s.g.full().orders; s.take = (kind) => { const o = s.g.state.orders; for (let i = 0; i < 400; i++) { const f = o.offers.find((x) => x.kind === kind && x.n < 200); if (f) { s.g.handle(s.pid, { t: 'order', id: f.id }); return f; } o.next = 0; s.run(0.1); } assert.fail('kein Angebot ' + kind); };
  s.run(90); return s;
}
test('Aufträge: Angebote passen zur laufenden Produktion', () => {
  const s = brewery(), { g } = s; g.state.orders.next = 0;
  for (let i = 0; i < 40; i++) {
    g.state.orders.next = 0; s.run(0.1); const O = s.orders(); assert.equal(O.offers.length, ORDERS.offers); assert.equal(new Set(O.offers.map((o) => o.kind)).size, 3); assert.equal(new Set(O.offers.map((o) => o.name)).size, 3);
    const cold = g.state.peak.cold; assert.ok(cold > 10);
    // Der Kühler ist die einzige Quelle: Angebot 1 ist kaltes Bier und in der Frist zu schaffen, aber keine Kleinigkeit
    const o = O.offers[0]; assert.equal(o.kind, 'cold'); const min = o.n / cold; assert.ok(min >= 2.8 && min <= 6.3, `${min} min`); assert.ok(o.sec / 60 > min * 1.4);
    const worth = o.reward.points / (o.n * STATS.coldQ * BUILDINGS.funnelbot.funnel); assert.ok(worth >= 1.5 && worth <= 2.5, `Wert ${worth}`); for (const f of O.offers) assert.ok(f.n > 0 && f.reward.points + f.reward.pfand > 0 && Object.values(f.reward).every(Number.isFinite));
  }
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
test('Alter Spielstand: ohne lv, Strom, Aufträge; Preise je Typ; Dosen unterm neuen Deck', () => {
  const s = setup({ act: 4 }), { g, pid } = s; s.build('malt', -3, 3); s.build('malt', 3, 3); const o = JSON.parse(JSON.stringify(g.serialize())); o.paid = { malt: [30, 41] }; for (const k of ['flow', 'peak', 'orders', 'raw']) delete o[k]; for (const b of o.buildings) { delete b.lv; delete b.paid; }
  o.pickups.push({ id: 8e5, x: 20, y: -0.7, z: 30, n: 1, w: 1, claim: 0 });
  const h = createGame({ nodes: TREE(), save: o }), p = h.join('max', 'tok'); assert.equal(p, pid); assert.equal(h.at(3, 3).lv, 1); assert.deepEqual([h.refund(h.at(-3, 3).id), h.refund(h.at(3, 3).id)], [30, 41]);
  const d = ACTS[3].deck; assert.ok(![...h.state.pickups.values()].some((c) => c.w && c.x > d.x0 && c.x < d.x1 && c.z > d.z0 && c.z < d.z1)); for (let i = 0; i < 100; i++) h.step(0.1); assert.equal(h.full().orders.offers.length, 3); JSON.stringify(h.ecoMsg());
});
test('Großes Deck: Dosen bleiben in Reichweite, NPCs bleiben billig', () => {
  const s = setup({ act: 5 }), { g, pid } = s; for (let i = 0; i < 6; i++) g.handle(pid, { t: 'buy', node: 'npc' }); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if ((i + j) % 3) s.build('storage', -30 + i * 5, 2 + j * 4);
  go(s, 25, 45); s.run(120); const who = [g.state.players.get(pid), ...g.state.npcs], c = [...g.state.pickups.values()].filter((p) => !p.w); assert.ok(c.length >= 3);
  assert.ok(c.filter((p) => who.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 24)).length >= c.length * 0.8); assert.ok(c.some((p) => Math.hypot(25 - p.x, 45 - p.z) < 14)); assert.ok(c.every((p) => !g.at(Math.floor(p.x), Math.floor(p.z))));
  const t = performance.now(), n = 20000; for (let i = 0; i < n; i++) { g.step(0.1); if (i % 50 === 0) g.drain(); } const us = (performance.now() - t) * 1000 / n; console.log(`# 7 Helfer auf 64x52: ${us.toFixed(1)} µs/Schritt`); assert.ok(us < 300);
});
test('Admin-Fabrik mit Ausbaustufen', () => {
  const g = createGame({ seed: 2 }), p = g.join('max', 'a'); assert.equal(g.admin(p, { do: 'preset', act: 3 }, { 3: [['malt', 0, 3, 0, 3], ['belt', 3, 3, 0, 2], ['kettle', 5, 3, 1], ['cooler', 8, 3, 1, 99]] }), null);
  assert.deepEqual(g.state.buildings.map((b) => b.lv), [3, 1, 1, 3]);
});
