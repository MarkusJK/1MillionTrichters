import test from 'node:test';
import assert from 'node:assert/strict';
import { createFunnel, timeBonus } from '../client/src/funnel.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
function play({ handTime = 1, handFoam = 1, seed = 1, delay = 0, aim = 0, policy, fps = 60 }) {
  const f = createFunnel({ handTime, handFoam, rng: seeded(seed * 7919) }), hist = [];
  for (let i = 0; i < 60 * fps && !f.done; i++) {
    hist.push(f.pressure < (f.zone[0] + f.zone[1]) / 2 + aim);
    f.update(1 / fps, { hold: policy ? policy(f, i) : hist[Math.max(0, i - Math.round(delay * fps))] });
  }
  return f;
}
const avg = (o) => { let s = 0, c = 0; for (let i = 1; i <= 40; i++) { const f = play({ ...o, seed: i }); assert.ok(f.done); s += f.time; c += f.clean; } return { t: s / 40, clean: c / 40 }; };

test('Trichter: perfekt ~3,3 s, geübt ~4 s', () => {
  const perfect = avg({}), decent = avg({ delay: 0.2 }), sloppy = avg({ delay: 0.3 });
  console.log({ perfect, decent, sloppy });
  assert.ok(perfect.t > 3.15 && perfect.t < 3.45); assert.equal(perfect.clean, 1);
  assert.ok(decent.t > perfect.t && decent.t < 4.3);
  assert.ok(sloppy.t > decent.t && sloppy.t < 6);
});
test('Trichter: Dauerdruck schäumt, Nichtstun dauert ewig', () => {
  const f = play({ policy: () => true }); assert.equal(f.clean, false); assert.ok(f.time > 5);
  const n = play({ policy: () => false }); assert.ok(n.time > 20);
});
test('Trichter: handTime 0,15 ist ein einziger Druck', () => {
  for (let i = 1; i < 30; i++) { const f = play({ handTime: 0.15, seed: i, policy: () => true }); assert.ok(f.clean && f.time < 0.6, `${f.time}`); assert.ok(timeBonus(f.time, 0.15) > 1.1); }
});
test('Trichter: Schaumtoleranz verbreitert Zone, Bildrate egal', () => {
  const w = (h) => { const z = createFunnel({ handFoam: h }).zone; return z[1] - z[0]; };
  assert.ok(Math.abs(w(1.2) / w(1) - 1.2) < 1e-6); assert.ok(w(9) < 0.7);
  assert.ok(Math.abs(avg({ fps: 30 }).t - avg({ fps: 144 }).t) < 0.2);
});

// ---------------------------------------------------------------- Physik
import { buildWorld, newBody, stepBody, blocked, onDeck, floorAt, SWIM_RANGE } from '../client/src/gameplay/physics.js';
import { STATS } from '../shared/stats.js';
import { WATER_Y, ACTS, BUILDINGS } from '../shared/defs.js';
const env = (world, o = {}) => ({ world, stats: STATS, wave: () => WATER_Y, ...o });
const run = (b, inp, sec, e, each) => { for (let i = 0; i < sec * 60; i++) { stepBody(b, { f: 0, s: 0, ...inp }, 1 / 60, e); each?.(b); } return b; };

test('Laufen: yaw 0 geht nach -z, Kajüte blockt', () => {
  const e = env(buildWorld(1, [])), b = newBody(0, 0, 4); b.yaw = 0;
  run(b, { f: 1 }, 3, e); assert.ok(b.z > 0.2 && b.z < 0.4); assert.equal(b.mode, 'walk');
});
test('Ins Wasser fallen, treiben, an jeder Kante wieder hoch', () => {
  for (const act of [1, 3, 5]) for (const [dx, dz, yaw] of [[1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, Math.PI]]) for (const how of [{ f: 1 }, { jump: true }]) {
    const w = buildWorld(act, []), e = env(w), D = w.deck.rect, b = newBody(0, 0, D.z1 / 2);
    b.x = dx > 0 ? D.x1 - 1 : dx < 0 ? D.x0 + 1 : 0; if (dz) b.z = D.z1 - 1;
    b.yaw = yaw; run(b, { f: 1 }, 2, e); assert.equal(b.mode, 'swim', `${act} ${dx} ${dz}`);
    run(b, {}, 2, e); assert.ok(Math.abs(b.y - (WATER_Y - 1.3)) < 0.1);
    b.yaw += Math.PI; for (let i = 0; i < (how.f ? 480 : 40) && b.mode !== 'walk'; i++) stepBody(b, { f: 1, s: 0 }, 1 / 60, e);
    if (how.jump && b.mode === 'swim') { b.x = dx ? (dx > 0 ? D.x1 : D.x0) + dx * 0.3 : b.x; if (dz) b.z = D.z1 + 0.3; for (let i = 0; i < 90 && b.mode !== 'walk'; i++) stepBody(b, { f: 0, s: 0, ...how }, 1 / 60, e); }
    assert.equal(b.mode, 'walk', JSON.stringify({ act, dx, dz, how, b })); assert.ok(onDeck(w, b.x, b.z)); assert.ok(b.y > -0.01);
  }
});
test('Schwimmzone ist begrenzt', () => {
  const w = buildWorld(1, []), b = newBody(7.9, 0, 4); b.yaw = -Math.PI / 2; run(b, { f: 1, sprint: true }, 40, env(w)); assert.ok(b.x <= w.deck.rect.x1 + SWIM_RANGE + 1e-6 && b.x > 30);
});
test('Neues Gebäude schiebt den Spieler frei, auch eng verbaut', () => {
  for (let k = 0; k < 40; k++) {
    const x = -6 + (k % 7), z = 2 + (k % 5), e = env(buildWorld(2, []));
    const b = run(newBody(x + 0.5 + (k % 3) * 0.4, 0, z + 0.7), {}, 0.1, e);
    const B = [{ b: 'kettle', x, z, r: 0 }, { b: 'malt', x: x + 2, z, r: 0 }, { b: 'malt', x, z: z + 2, r: 0 }, { b: 'malt', x: x + 2, z: z + 2, r: 0 }, { b: 'loo', x: x + 4, z, r: 0 }];
    e.world = buildWorld(2, B); run(b, {}, 0.1, e);
    assert.ok(!blocked(e.world, b.x, b.z, 0.26)); assert.ok(onDeck(e.world, b.x, b.z)); assert.equal(b.mode, 'walk');
  }
});
test('Zufallslauf: nie NaN, nie in Wänden, nie im Rumpf', () => {
  const rnd = seeded(42), B = []; for (let i = 0; i < 14; i++) B.push({ b: i % 3 ? 'kettle' : 'loo', x: -8 + (i % 7) * 2, z: 2 + 4 * Math.floor(i / 7), r: 0 });
  const w = buildWorld(2, B), e = env(w), b = newBody();
  for (let i = 0; i < 600; i++) { b.yaw = rnd() * 6.28; run(b, { f: rnd() > 0.2 ? 1 : 0, jump: rnd() > 0.6, sprint: rnd() > 0.5 }, 0.4, e, (q) => {
    assert.ok(Number.isFinite(q.x + q.y + q.z)); if (!q.mantle) { assert.ok(!blocked(w, q.x, q.z, 0.2)); if (q.y < -0.3) assert.ok(!onDeck(w, q.x, q.z, -0.05), `${q.x} ${q.y} ${q.z}`); }
  }); }
});
test('Band trägt sanft, ist begehbar', () => {
  const B = []; for (let x = -4; x < 4; x++) B.push({ b: 'belt', x, z: 5, r: 1 });
  const e = env(buildWorld(2, B)), b = newBody(-3.5, 0, 5.5); run(b, {}, 2, e); assert.ok(b.x > -2 && b.x < 0 && Math.abs(b.y - 0.3) < 0.01); assert.equal(floorAt(e.world, 0.5, 5.5), 0.3);
});

// ---------------------------------------------------------------- Zustand, Ziele, Bauen
import { createStore } from '../client/src/store.js';
import { rayBox, hitPickup, hitBuilding, lookDir, hitWorld, inCone } from '../client/src/gameplay/targeting.js';
import { validate, beltPath, planPath, snap, price, available } from '../client/src/gameplay/placement.js';
import { sanitize, loadSettings } from '../client/src/gameplay/settings.js';
import { backoff } from '../client/src/net.js';
const tree = [{ id: 'a', effects: [{ unlock: 'belt' }, { unlock: 'kettle' }] }, { id: 'c', effects: [{ stat: 'carryCap', op: 'add', value: 2 }] }];
const full = (o = {}) => ({ t: 'welcome', you: 7, state: { act: 2, total: 200, points: 500, pfand: 500, legends: 0, levels: { a: 1 }, buildings: [], pickups: [], players: [{ id: 7, crew: 'sebastian', name: 'Sebastian', on: true }], npcs: [], records: [], event: null, won: false, speed: 1, playtime: 0, ...o } });
const mk = (o) => { const s = createStore(tree); s.apply(full(o), 0); return s; };

test('Store: welcome, Perk, levels, ent, tick, event', () => {
  const s = mk(); let n = 0; s.on('levels', () => n++);
  assert.equal(s.stats.carryCap, 1.5); assert.equal(s.teamStats.carryCap, 1); assert.ok(s.unlock.has('kettle'));
  s.apply({ t: 'levels', levels: { a: 1, c: 2 }, by: 7, node: 'c' }, 0); assert.equal(s.stats.carryCap, 7.5); assert.equal(n, 1);
  s.apply({ t: 'ent', add: [{ e: 'b', id: 1, b: 'belt', x: 0, z: 2, r: 0 }, { e: 'p', id: 2, x: 1, y: 0, z: 2, n: 1, w: 0 }], del: [], upd: [] }, 0);
  s.apply({ t: 'ent', add: [], del: [['p', 2]], upd: [{ e: 'b', id: 1, b: 'belt', x: 0, z: 2, r: 3 }] }, 0);
  assert.equal(s.buildings[0].r, 3); assert.equal(s.pickups.length, 0);
  s.apply({ t: 'tick', pl: [[7, 0, 0, 0, 3.1, 0, 'walk']], np: [], it: [[1, 0, 0, 1, 1]], m: [[1, 0.5, 2, 3]] }, 1000);
  s.apply({ t: 'tick', pl: [[7, 1, 0, 0, -3.1, 0, 'walk']], np: [], it: [], m: [] }, 1100);
  assert.equal(s.players[0].x, 1); assert.equal(s.players[0].a, 'walk');
  assert.deepEqual(s.machines[1], { progress: 0.5, state: 2, buf: 3, buf2: 0 });
  s.apply({ t: 'event', ev: { type: 'wapo', left: 5, data: {} } }, 1000); assert.equal(s.event.ends, 6000);
});
test('Store: kaputter Handler reißt nichts mit', () => { const s = mk(), e = console.error; console.error = () => {}; let ok = 0; s.on('eco', () => { throw new Error('x'); }); s.on('eco', () => ok++); s.apply({ t: 'eco', total: 9 }, 0); console.error = e; assert.equal(ok, 1); assert.equal(s.total, 9); });
test('Zielen', () => {
  const d = lookDir(0, 0); assert.ok(d[2] < -0.99); assert.equal(rayBox([0, 1, 0], d, [-1, 0, -5], [1, 2, -3]), 3);
  const o = [0.5, 1.6, 0], dn = lookDir(Math.PI, -0.7), ps = [{ id: 1, x: 0.5, y: 0, z: 1.8 }, { id: 2, x: 0.9, y: 0, z: 2.6 }, { id: 3, x: 9, y: 0, z: 9 }];
  assert.equal(hitPickup(ps, o, dn, 3).p.id, 1); assert.equal(hitPickup(ps, o, lookDir(Math.PI + 0.15, -0.5), 3.5, new Set([1]))?.p.id, 2); assert.equal(hitPickup(ps, o, lookDir(0, 0), 3), null);
  assert.equal(hitBuilding([{ b: 'kettle', x: 0, z: 3 }], [1, 1.6, 0], lookDir(Math.PI, 0), 9).t, 3);
  assert.ok(Math.abs(hitWorld([], 1, [0, 1.6, 3], lookDir(Math.PI, -0.8))[1]) < 1e-9);
  assert.deepEqual(inCone(ps, o, dn, 5, 0.87).map((p) => p.id), [1, 2]);
});
test('Bauen: Regeln, Bandweg, Budget', () => {
  const C = price(mk(), 'belt'), s = mk({ pfand: 40 * C, buildings: [{ id: 1, b: 'belt', x: 0, z: 3, r: 1 }] });
  assert.ok(['korb', 'belt', 'kettle'].every((b) => available(s).includes(b)) && !available(s).includes('pfand'));
  s.pfand = 1e4; assert.ok(validate(s, 'kettle', 2, 3).ok); assert.ok(!validate(s, 'kettle', 0, 3).ok); assert.ok(!validate(s, 'kettle', 11, 3).ok); assert.ok(!validate(s, 'belt', 0, 0).ok); assert.ok(!validate(s, 'pfand', 2, 3).ok);
  assert.deepEqual(snap('kettle', 2.6, 3.4), [2, 2]); assert.equal(price(s, 'kettle'), price(mk(), 'kettle'));
  const p = beltPath(0, 3, 2, 5, true); assert.deepEqual(p.map((c) => [c.x, c.z, c.r]), [[0, 3, 1], [1, 3, 1], [2, 3, 0], [2, 4, 0], [2, 5, 0]]);
  assert.deepEqual(beltPath(1, 1, 1, 1, true, 3), [{ x: 1, z: 1, r: 3 }]);
  const plan = planPath(s, p); assert.equal(plan.count, 4); assert.equal(plan.cost, 4 * C); assert.ok(plan.cells[0].keep);
  s.pfand = 2.5 * C; const q = planPath(s, p); assert.equal(q.count, 2); assert.equal(q.cells[4].ok, false);
});
test('Einstellungen robust, Backoff gedeckelt', () => {
  assert.equal(sanitize('sens', 99), 3); assert.equal(sanitize('quality', 'ultra'), 'mid'); assert.equal(sanitize('quatsch', 1), undefined); assert.equal(loadSettings().fov, 75); assert.equal(backoff(20), 5000); assert.ok(backoff(0) < 500);
});

// ---------------------------------------------------------------- Nachtrag 2: Harpune, Bauplan, Ausbau
import { harpAim } from '../client/src/gameplay/targeting.js';
import { capture, turn, planBlueprint, createOutbox } from '../client/src/gameplay/blueprint.js';
import { gulp } from '../client/src/gameplay/drink.js';
import { outCell, ROOF, HULL, tierName } from '../shared/defs.js';
test('Harpune: Deck, Wasser, Dach, Reichweite', () => {
  let a = harpAim(3, [0, 1.62, 4], lookDir(Math.PI, -0.3), 20); assert.equal(a.y, 0); assert.ok(Math.abs(a.z - 4 - 1.62 / Math.tan(0.3)) < 0.02);
  a = harpAim(3, [0, 1.62, 4], lookDir(Math.PI, 0.4), 12); assert.ok(Math.abs(a.dist - 12) < 1e-9 && a.z === 16);
  a = harpAim(1, [4, 1.62, 4], lookDir(-Math.PI / 2, -0.2), 20); assert.equal(a.y, WATER_Y); assert.ok(a.x > 5 && a.x < 24.1);
  a = harpAim(3, [0, ROOF.y + 1.62, -1], lookDir(Math.PI, -0.3), 25); assert.ok(a.z > 10 && a.y === 0);
});
test('Doppeltrichter vervielfacht den Schluck', () => { assert.equal(gulp({ gulpCans: 2.5, dual: 2 }), 4); assert.equal(gulp({ gulpCans: 1 }), 1); });
test('Bauplan: Kopie, Drehen erhält Verbindungen, alles oder nichts', () => {
  const line = [{ id: 1, b: 'malt', x: 0, z: 4, r: 1, lv: 1 }, { id: 2, b: 'belt', x: 2, z: 4, r: 1 }, { id: 3, b: 'kettle', x: 3, z: 4, r: 1, lv: 1 }];
  const bp = capture(line, 0, 4, 3, 4); assert.equal(bp.items.length, 3); assert.deepEqual([bp.w, bp.h], [5, 2]); assert.equal(capture(line, 8, 8, 9, 9), null);
  for (let k = 0, q = bp; k < 4; k++, q = turn(q)) { const m = q.items.find((i) => i.b === 'malt'), b = q.items.find((i) => i.b === 'belt'), t = q.items.find((i) => i.b === 'kettle'); assert.deepEqual(outCell('malt', m.dx, m.dz, m.r), [b.dx, b.dz]); const [x, z] = outCell('belt', b.dx, b.dz, b.r); assert.ok(x >= t.dx && x < t.dx + 2 && z >= t.dz && z < t.dz + 2); }
  let q = capture([{ b: 'belt', x: 0, z: 1, r: 0 }, { b: 'belt', x: 0, z: 2, r: 0 }], 0, 1, 0, 2); q = turn(q); assert.deepEqual(q.items.map((i) => i.r), [1, 1]); assert.equal(q.w, 2);
  const T = [{ id: 'a', effects: ['belt', 'malt', 'kettle', 'filter'].map((unlock) => ({ unlock })) }], s = createStore(T); s.apply(full({ pfand: 1e6, buildings: line.map((o) => ({ ...o })) }), 0);
  const p = planBlueprint(s, bp, 0, 8), want = price(s, 'belt') + price(s, 'malt') + price(s, 'kettle'); assert.ok(p.ok); assert.equal(p.cost.pfand, want); assert.equal(p.count, 3);
  s.pfand = 1e6; assert.ok(!planBlueprint(s, bp, 1, 4).ok); assert.equal(planBlueprint(s, bp, 0, 4).count, 0); s.pfand = want - 1; assert.ok(planBlueprint(s, bp, 0, 8).poor); s.pfand = 1e6;
  s.apply({ t: 'levels', levels: { a: 1 }, shop: { u_kettle: 1 } }, 0); bp.items.find((i) => i.b === 'kettle').lv = 3; const u = planBlueprint(s, bp, 0, 8); assert.equal(u.ups, 1); assert.equal(u.low, 1); assert.equal(u.items.find((i) => i.b === 'kettle').lv, 2); assert.equal(u.cost.pfand, want + swapPrice(s, 'kettle', 1, 2));
  s.pfand = want; const v = planBlueprint(s, bp, 0, 8); assert.ok(v.ok && v.noUps); assert.ok(v.items.every((i) => i.lv === 1)); s.pfand = 1e6;
  const w = planBlueprint(s, bp, 0, 4); assert.equal(w.items.filter((i) => i.swap).length, 1); assert.equal(w.cost.pfand, swapPrice(s, 'kettle', 1, 2));
});
test('Bauauftragsschlange: gedrosselt, zählt voraus, lässt sich leeren', () => {
  const s = mk({ pfand: 1000 }), sent = [], o = createOutbox((m) => sent.push(m), { perSec: 40 });
  for (let i = 0; i < 30; i++) o.add({ b: 'belt', x: i % 10, z: 3 + Math.floor(i / 10), r: 0 }, 4);
  assert.equal(o.view(s).pfand, 880); assert.equal(o.view(s).buildings.length, 30); assert.equal(s.pfand, 1000);
  for (let i = 0; i < 15; i++) o.update(1 / 60, s, i * 16); assert.ok(sent.length >= 8 && sent.length <= 11, `${sent.length}`);
  s.buildings.push({ id: 1, b: 'belt', x: 0, z: 3, r: 0 }); o.update(1 / 60, s, 300); assert.equal(o.view(s).buildings.filter((b) => b.x === 0 && b.z === 3).length, 1);
  assert.ok(o.clear() > 10); assert.equal(o.size, 0);
});

// ---------------------------------------------------------------- Nachtrag 3: Werkzeuge
import { TOOL, createClick, createRate, createAim, createHoldKey, cycleTool, netTarget, gunTarget, blowTarget, accepts } from '../client/src/gameplay/tools/logic.js';
const ctx = (o = {}) => ({ l: false, r: false, lDown: false, lUp: false, rDown: false, S: STATS, act: 2, eye: [0, 1.62, 4], dir: lookDir(Math.PI, -0.5), now: 0, pickups: [], pending: new Map(), room: 3, tankRoom: 0, tank: [], buildings: [], players: [], npcs: [], me: 7, order: null, ammo: 0, cd: 0, machine: () => null, held: () => null, ...o });
test('Klick: Puffer und Wiederholung', () => {
  const c = createClick(); assert.ok(!c.step(0.016, { lDown: true, l: true }, false)); assert.ok(c.step(0.1, { l: false }, true)); assert.ok(!c.step(0.1, { l: false }, true));
  assert.ok(c.step(0.016, { l: true }, true)); const o = createClick({ repeat: false }); assert.ok(!o.step(0.016, { l: true }, true));
  c.step(0.016, { lDown: true, l: true }, false); assert.ok(!c.step(0.5, { l: false }, true));
});
test('Dauerfeuer trifft die Rate', () => { const r = createRate(); let n = 0; for (let i = 0; i < 600; i++) n += r.step(1 / 60, true, 3); assert.ok(n >= 30 && n <= 31, `${n}`); assert.equal(r.step(1, false, 3), 0); assert.equal(r.step(0.01, true, 3), 1); });
test('Zielen: loslassen feuert, Abbruch nicht', () => { const a = createAim(); assert.equal(a.step({ lDown: true, l: true }), 'aim'); assert.equal(a.step({ l: false, lUp: true }), 'fire'); a.step({ lDown: true, l: true }); a.cancel(); assert.equal(a.step({ l: false, lUp: true }), null); a.step({ lDown: true, l: true }); assert.equal(a.step({ l: false }), 'cancel'); });
test('E: kurz, gehalten, wiederholt', () => {
  const k = createHoldKey({ hold: 0.4, repeat: 0.2 }); k.press(); assert.equal(k.step(0.1, true), null); assert.ok(k.k > 0.2); assert.equal(k.step(0.01, false), 'tap'); assert.equal(k.step(0.1, false), null);
  k.press(); const ev = []; for (let i = 0; i < 90; i++) ev.push(k.step(0.01, true)); assert.equal(ev.filter((e) => e === 'hold').length, 1); assert.equal(ev.filter((e) => e === 'repeat').length, 2); assert.equal(k.step(0.01, false), null);
});
test('Leiste überspringt Fehlendes', () => { const has = (id) => ['hand', 'sauger', 'boje'].includes(id); assert.equal(cycleTool('hand', 1, has), 'sauger'); assert.equal(cycleTool('sauger', 1, has), 'boje'); assert.equal(cycleTool('boje', 1, has), 'hand'); assert.equal(cycleTool('hand', -1, has), 'boje'); assert.equal(cycleTool('hand', 1, (i) => i === 'hand'), 'hand'); });
test('Kescher: Kreis zieht zum Haufen, begrenzt Beute, wiederholt nach Abklingzeit', () => {
  const t0 = netTarget(ctx()), P = [0, 1, 2, 3, 4].map((i) => ({ id: i, x: t0.x + 1.2 + (i % 2) * 0.5, z: t0.z + 0.2 * i, y: 0 })), t = netTarget(ctx({ pickups: P }));
  assert.ok(t.seen >= 4 && t.cans.length === 3); assert.ok(Math.hypot(t.x - t0.x, t.z - t0.z) <= 0.71);
  const k = TOOL.kescher(), a = k.step(0.016, ctx({ pickups: P, l: true, lDown: true })); assert.equal(a[0].send.t, 'net'); assert.equal(a[0].cd, STATS.netCd);
  assert.equal(k.step(0.016, ctx({ l: true, cd: 0.5 })).length, 0); assert.equal(k.step(0.016, ctx({ l: true, cd: 0 })).length, 1); assert.equal(TOOL.kescher().step(0.016, ctx({ pickups: P, room: 0, l: true, lDown: true }))[0].say, 'full');
});
test('Sauger: Kanister, Rate, Pusten', () => {
  const P = Array.from({ length: 30 }, (_, i) => ({ id: i, x: 0, y: 0, z: 6 + i * 0.05 })), s = TOOL.sauger(); let got = 0; for (let i = 0; i < 60; i++) for (const a of s.step(1 / 60, ctx({ pickups: P.slice(got), l: true, tankRoom: 12 }))) got += a.cans.length;
  assert.ok(got >= 4 && got <= 6, `${got}`); assert.equal(TOOL.sauger().step(0.1, ctx({ pickups: P, l: true, lDown: true, tankRoom: 0 }))[0].say, 'tank');
  const B = [{ id: 5, b: 'kettle', x: -1, z: 6 }], c = { dir: lookDir(Math.PI, 0), r: true, rDown: true, buildings: B }; assert.equal(blowTarget(ctx({ ...c, tank: [{ k: 'cold', n: 1 }] })), null); assert.deepEqual(TOOL.sauger().step(0.1, ctx({ ...c, tank: [{ k: 'malt', n: 1 }] })).map((a) => a.send), [{ t: 'blow', id: 5 }]);
});
test('Pistole: Zielhilfe, klebt, nie auf sich selbst, nur Trichtermaschinen', () => {
  const o = { dir: lookDir(Math.PI, 0), ammo: 5, players: [{ id: 7, x: 0, y: 0, z: 5 }, { id: 8, x: 0.6, y: 0, z: 9, on: true }], buildings: [{ id: 3, b: 'kettle', x: 3, z: 8 }] };
  assert.equal(gunTarget(ctx(o)).id, 8); assert.equal(gunTarget(ctx({ ...o, dir: lookDir(0, 0) })), null); assert.equal(gunTarget(ctx({ ...o, players: [], npcs: [], buildings: [{ id: 4, b: 'funnelbot', x: -1, z: 8 }] })).e, 'b');
  assert.equal(TOOL.pistole().step(0.1, ctx({ ...o, l: true, lDown: true, ammo: 0 }))[0].say, 'ammo'); assert.deepEqual(TOOL.pistole().step(0.01, ctx({ ...o, l: true, lDown: true })).map((a) => a.send), [{ t: 'gun', e: 'pl', id: 8 }]);
});
test('Harpune, Boje, Drohne: werfen beim Loslassen, Abklingzeit, Rückruf', () => {
  for (const [id, msg] of [['harpune', 'harpoon'], ['boje', 'buoy'], ['drohne', 'drone']]) { const t = TOOL[id](); assert.deepEqual(t.step(0.016, ctx({ l: true, lDown: true })), []); assert.ok(t.view(ctx()).ring); const a = t.step(0.016, ctx({ lUp: true })); assert.equal(a[0].send.t, msg); assert.ok(Number.isFinite(a[0].send.x)); }
  const h = TOOL.harpune(); h.step(0.016, ctx({ l: true, lDown: true, cd: 2 })); assert.equal(h.step(0.016, ctx({ lUp: true, cd: 2 }))[0].say, 'cool');
  assert.deepEqual(TOOL.drohne().step(0.016, ctx({ r: true, rDown: true }))[0].send, { t: 'drone', back: true });
});
test('Annahmeregeln: Kiste sortenrein, Steg nach Auftrag', () => { assert.ok(accepts('storage', 'treber')); assert.ok(!accepts('storage', 'treber', null, 'malt')); assert.ok(accepts('versand', 'bock', { kind: 'bock', n: 5, done: 1 })); assert.ok(!accepts('versand', 'bock')); assert.ok(accepts('filler', 'dose') && !accepts('filler', 'warm')); });

// ---------------------------------------------------------------- Nachtrag 4: Pontons, Stufen, Korb
import { swapPrice, pontonPrice } from '../client/src/ui/tiers.js';
import { swapAt, pontonAt } from '../client/src/gameplay/placement.js';
import { findFree } from '../client/src/gameplay/physics.js';
import { makeDeck, pontonError } from '../shared/defs.js';
const SIDE = [[12, 0], [12, -8], [8, -16], [0, -20], [-8, -20]];
test('Fläche: Pontons begehbar, Lücken sind Wasser, überall wieder hoch', () => {
  const w = buildWorld(2, [], SIDE), e = env(w); assert.ok(w.deck.has(15, -5) && w.deck.has(-5, -15) && !w.deck.has(-15, -5));
  const b = newBody(15, 0, 2); b.yaw = 0; run(b, { f: 1 }, 2.5, e); assert.equal(b.mode, 'walk'); assert.ok(b.z < -6);
  const cells = []; for (let x = w.deck.bounds.x0; x < w.deck.bounds.x1; x++) for (let z = w.deck.bounds.z0; z < w.deck.bounds.z1; z++) if (w.deck.has(x, z)) cells.push([x, z]);
  let n = 0; for (const [x, z] of cells) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (w.deck.has(x + i + 0.5, z + j + 0.5)) continue; const px = x + 0.5 + i * 1.3, pz = z + 0.5 + j * 1.3; if (w.deck.has(px, pz) || blocked(w, px, pz)) continue;
    const q = newBody(px, WATER_Y - 1.3, pz); q.mode = 'swim'; q.ground = false; q.yaw = Math.atan2(i, j); for (let k = 0; k < 240 && q.mode !== 'walk'; k++) stepBody(q, { f: 1, s: 0 }, 1 / 60, e);
    assert.equal(q.mode, 'walk', `Kante ${x},${z} → ${i},${j}: ${q.x} ${q.z}`); assert.ok(onDeck(w, q.x, q.z)); assert.ok(Math.hypot(q.x - px, q.z - pz) < 3); n++;
  }
  assert.ok(n > 60);
});
test('Zufallslauf auf zerklüfteter Fläche: nie im Rumpf, nie in der Kajüte', () => {
  const rnd = seeded(7), w = buildWorld(2, [], SIDE), e = env(w), b = newBody(15, 0, 2);
  for (let i = 0; i < 500; i++) { b.yaw = rnd() * 6.28; run(b, { f: 1, jump: rnd() > 0.6, sprint: rnd() > 0.5 }, 0.5, e, (q) => { if (q.mantle) return; assert.ok(!blocked(w, q.x, q.z, 0.2, q.y)); if (q.y < -0.3) assert.ok(!(w.deck.has(q.x, q.z)), `${q.x} ${q.y} ${q.z}`); }); }
});
test('Neuer Ponton über dem Schwimmer schiebt ihn an den Rand', () => { const b = newBody(15, WATER_Y - 1.3, 4); b.mode = 'swim'; b.ground = false; const e = env(buildWorld(2, [])); run(b, {}, 0.5, e); e.world = buildWorld(2, [], [[12, 0]]); run(b, {}, 0.3, e); assert.ok(!e.world.deck.has(b.x, b.z)); assert.ok(findFree(e.world, 15, 4)); });
test('Stufen: Tausch, Bänder aufrüsten, Pontonpreis und Einrasten', () => {
  const s = mk({ pfand: 1e5, buildings: [{ id: 1, b: 'belt', x: 0, z: 3, r: 1, lv: 1 }, { id: 2, b: 'kettle', x: 4, z: 6, r: 0, lv: 1 }], shop: { u_belt: 1, u_kettle: 1 } });
  assert.equal(swapAt(s, 'kettle', 4, 6, 2).cost, swapPrice(s, 'kettle', 1, 2)); assert.equal(swapAt(s, 'kettle', 4, 6, 3), null); assert.equal(tierName('kettle', 2), 'Braukessel');
  const p = planPath(s, beltPath(0, 3, 2, 3, true), 'belt', 2); assert.equal(p.ups, 1); assert.equal(p.count, 2); assert.ok(p.cells[0].up && p.cells[0].lv === 2); assert.ok(p.cost > 3 * swapPrice(s, 'belt', 1, 2) - 1e-9);
  assert.ok(!validate(s, 'belt', HULL.x0, 0).ok); assert.ok(validate(s, 'belt', -8, 0).ok);
  const t = pontonAt(s, 16, 4); assert.equal(t.reason, null); assert.equal(pontonError(2, [], t.x, t.z), null); s.pontonFree = 1; assert.equal(pontonPrice(s), 0);
  s.apply({ t: 'deck', pontons: [[12, 0]], free: 0 }, 0); assert.ok(s.deck.has(15, 3)); assert.ok(validate(s, 'kettle', 14, 3).ok); s.apply({ t: 'act', act: 3 }, 0); assert.equal(s.deck.rect.x1, makeDeck(3).rect.x1);
});
test('Korb nimmt jedes Bier, sonst nichts', () => { assert.ok(accepts('korb', 'cold') && accepts('korb', 'bock')); assert.ok(!accepts('korb', 'malt') && !accepts('korb', 'empty')); });
