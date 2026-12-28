import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGame } from '../server/engine/game.js';
import { ACTS, GIMMICKS, ROOF } from '../shared/defs.js';
import { STATS } from '../shared/stats.js';
import { TREE } from '../shared/tree.js';
import { buildWorld, newBody, stepBody, climb } from '../client/src/gameplay/physics.js';
const LAY = JSON.parse(fs.readFileSync(new URL('../server/demo-fabriken.json', import.meta.url)));
const run = (g, s) => { for (let i = 0; i < s * 10; i++) g.step(0.1); };
const at = (g, pid, id) => { const f = GIMMICKS.find((x) => x.id === id); g.handle(pid, { t: 'pos', p: [f.x, f.y, f.z], yaw: 0, pitch: 0, a: 'idle' }); };
const texts = (g) => g.drain().filter((e) => e.msg.k === 'gimmick' || e.msg.k === 'error').map((e) => e.msg.text ?? e.msg.msg);

test('Admin: jede Fabrik lässt sich laden, läuft, übersteht Speichern', () => {
  for (const a of [2, 3, 4, 5]) {
    const g = createGame({ seed: 3 }), p = g.join('max', 'a');
    assert.equal(g.admin(p, { do: 'preset', act: a }, LAY), null);
    assert.equal(g.state.act, a); assert.equal(g.state.buildings.length, LAY[a].length); assert.ok(g.state.total >= ACTS[a - 2].goal);
    run(g, 120); assert.ok(g.state.rate > 1, `Akt ${a} Rate ${g.state.rate}`);
    const h = createGame({ save: g.serialize() }); assert.equal(h.state.buildings.length, LAY[a].length);
  }
});
test('Admin: Endgame bis zum Sieg, Unsinn wird abgelehnt', () => {
  const g = createGame({ seed: 3 }), p = g.join('max', 'a');
  g.admin(p, { do: 'preset', act: 5 }, LAY); assert.equal(TREE.every((n) => g.state.levels[n.id] === n.max), true);
  assert.ok(g.admin(p, { do: 'act', act: 2 })); assert.ok(g.admin(p, { do: 'give', cur: 'rt', n: 5 })); assert.ok(g.admin(p, { do: 'give', cur: 'points', n: NaN })); assert.ok(g.admin(p, { do: 'x' }));
  g.admin(p, { do: 'goal' }); run(g, 60); assert.equal(g.state.won, true);
  assert.equal(g.admin(p, { do: 'event', type: 'wespen' }), null); assert.equal(g.admin(p, { do: 'event', type: 'sync' }), null); assert.equal(g.state.event.type, 'sync');
});
test('Admin geht nicht über die normale Spielschnittstelle', () => {
  const g = createGame({ seed: 1 }), p = g.join('max', 'a'); g.handle(p, { t: 'admin', do: 'give', cur: 'points', n: 1e6 }); assert.equal(g.state.points, 0);
});
test('Grill: roh, perfekt, verkohlt', () => {
  const g = createGame({ seed: 1 }), p = g.join('erik', 'a'); at(g, p, 'grill'); const E = () => { g.drain(); g.handle(p, { t: 'gimmick', id: 'grill' }); return texts(g)[0]; };
  assert.match(E(), /liegt auf/); run(g, 3); assert.match(E(), /roh/); run(g, 9); assert.match(E(), /Perfekte/);
  assert.ok(g.drain && g.state); E(); run(g, 25); assert.match(E(), /verkohlen/);
});
test('Liege, Angel, Kühlbox, Arschbombe', () => {
  const g = createGame({ seed: 5 }), p = g.join('erik', 'a');
  at(g, p, 'liege1'); g.handle(p, { t: 'gimmick', id: 'liege1' }); run(g, 9); assert.ok(texts(g).some((t) => /Ausgeruht/.test(t)));
  at(g, p, 'angel'); g.handle(p, { t: 'gimmick', id: 'angel' }); let bit = false; for (let i = 0; i < 130 && !bit; i++) { g.step(0.1); bit = texts(g).some((t) => /Biss/.test(t)); } assert.ok(bit); g.handle(p, { t: 'gimmick', id: 'angel' }); assert.equal(texts(g).length, 1);
  at(g, p, 'kuehlbox'); const n = g.state.players.get(p).carry.filter((c) => c.k === 'cold').length; g.handle(p, { t: 'gimmick', id: 'kuehlbox' }); g.handle(p, { t: 'gimmick', id: 'kuehlbox' }); assert.equal(g.state.players.get(p).carry.filter((c) => c.k === 'cold').length, n + 1);
  g.drain(); g.handle(p, { t: 'gimmick', id: 'bombe', note: 99 }); g.handle(p, { t: 'gimmick', id: 'bombe', note: 5 }); assert.deepEqual(texts(g).length, 1);
  for (const id of ['__proto__', 'constructor', null, 7]) g.handle(p, { t: 'gimmick', id });
});
test('Dach: hochklettern, Geländer hält, Sprung landet im See, runterklettern', () => {
  const w = buildWorld(1, []), env = { world: w, stats: STATS, wave: () => -0.7 }, b = newBody(1.28, 0, 1.2), go = (inp, s) => { for (let i = 0; i < s * 60; i++) stepBody(b, { f: 0, s: 0, ...inp }, 1 / 60, env); };
  climb(b, true); go({}, 1.5); assert.equal(b.y, ROOF.y); assert.ok(b.ground);
  b.x = 4; b.z = -3.5; b.yaw = -Math.PI / 2; go({ f: 1 }, 2); assert.equal(b.y, ROOF.y, 'Geländer hält'); assert.ok(b.x < 5.2);
  go({ f: 1, jump: true }, 3); assert.equal(b.mode, 'swim'); assert.ok(b.x > 5.2);
  const c = newBody(1.28, ROOF.y, -0.3); climb(c, false); for (let i = 0; i < 90; i++) stepBody(c, { f: 0, s: 0 }, 1 / 60, env); assert.equal(c.y, 0); assert.ok(c.z > 0.5 && c.ground);
  // Unter dem Dach läuft man weiter gegen die Kajüte
  const d = newBody(1.28, 0, 1.5); d.yaw = 0; for (let i = 0; i < 120; i++) stepBody(d, { f: 1, s: 0, jump: true }, 1 / 60, env); assert.ok(d.z > 0.2 && d.y < 1.2);
});
