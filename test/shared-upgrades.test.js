// Ein gekauftes Upgrade gilt für alle: Wirkung, Freischaltung, Kasse, später Einsteigende und Reconnect.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/engine/game.js';
import { createStore } from '../client/src/store.js';
import { TREE } from '../shared/tree.js';

test('Upgrade eines Spielers wirkt bei allen, auch bei später Einsteigenden', () => {
  const g = createGame({ seed: 1 }), crews = ['erik', 'richard', 'markus', 'franz'], clients = new Map();
  const deliver = () => { for (const { to, msg } of g.drain()) for (const [pid, s] of clients) if (to === null || to === pid) s.apply(JSON.parse(JSON.stringify(msg))); };
  const enter = (crew) => { const pid = g.join(crew, 'tok-' + crew), s = createStore(TREE); clients.set(pid, s); deliver(); return pid; };
  const pids = crews.map(enter); g.state.points = 1e6;
  const stat = 'handTime', before = [...clients.values()].map((s) => s.teamStats[stat]);
  const root = TREE.find((n) => !n.req.length), node = TREE.find((n) => n.act === 1 && n.cur === 'points' && n.req.every((r) => r === root.id) && n.effects.some((e) => e.stat === stat));
  assert.ok(node, 'passender Startknoten vorhanden');
  if (!g.state.levels[root.id]) g.handle(pids[1], { t: 'buy', node: root.id });
  g.handle(pids[1], { t: 'buy', node: node.id }); deliver();
  const want = g.stats[stat];
  [...clients.values()].forEach((s, i) => { assert.equal(s.levels[node.id], 1); assert.notEqual(s.teamStats[stat], before[i]); assert.equal(s.teamStats[stat], want); });
  const late = clients.get(enter('paul')); assert.equal(late.levels[node.id], 1); assert.equal(late.teamStats[stat], want);
});
