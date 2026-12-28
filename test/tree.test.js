import test from 'node:test';
import assert from 'node:assert/strict';
import { TREE, BRANCHES, ICONS } from '../shared/tree.js';
import { BUILDINGS, BUILDING_IDS, MK } from '../shared/defs.js';
import { STATS, computeStats, nodeCost } from '../shared/stats.js';

const by = new Map(TREE.map((n) => [n.id, n]));
// Alles, was bis einschließlich Akt a kaufbar ist
const reach = (a) => {
  const s = new Set();
  for (let grew = true; grew;) {
    grew = false;
    for (const n of TREE) if (!s.has(n.id) && n.act <= a && (!n.req.length || (n.any ? n.req.some((r) => s.has(r)) : n.req.every((r) => s.has(r))))) { s.add(n.id); grew = true; }
  }
  return s;
};

test('Anzahl, eindeutige ids, Pflichtfelder', () => {
  assert.ok(TREE.length >= 160, `nur ${TREE.length} Knoten`);
  assert.equal(by.size, TREE.length);
  assert.equal(new Set(TREE.map((n) => n.name)).size, TREE.length, 'doppelte Namen');
  assert.ok(ICONS.length <= 40);
  for (const n of TREE) {
    assert.ok(BRANCHES.some((b) => b.id === n.branch), n.id);
    assert.ok(ICONS.includes(n.icon), `${n.id}: ${n.icon}`);
    assert.ok(n.max >= 1 && n.cost >= 1 && n.growth >= 1 && ['points', 'pfand', 'legends'].includes(n.cur), n.id);
    assert.ok(n.desc && !/undefined|NaN/.test(n.desc), n.desc);
    assert.ok(Number.isFinite(nodeCost(n, n.max - 1)));
  }
});

test('Wirkungen verweisen auf echte Stats und Gebäude', () => {
  for (const n of TREE) {
    assert.ok(n.effects.length, n.id);
    for (const e of n.effects) {
      if (e.unlock) assert.ok(BUILDINGS[e.unlock] || MK.unlock.includes(e.unlock), n.id);
      else assert.ok(e.stat in STATS && ['add', 'mult'].includes(e.op) && Number.isFinite(e.value), `${n.id} ${e.stat}`);
    }
  }
  const { stats } = computeStats(Object.fromEntries(TREE.map((n) => [n.id, n.max])), TREE);
  for (const k in stats) assert.ok(Number.isFinite(stats[k]) && stats[k] >= 0, k);
  assert.ok(stats.npcCount <= 7);
});

test('erreichbar, keine Zyklen, kein Knoten hängt an einem späteren Akt', () => {
  assert.equal(TREE.filter((n) => !n.req.length).length, 1);
  assert.equal(reach(5).size, TREE.length);
  const mark = {};
  const visit = (id) => { assert.notEqual(mark[id], 1, `Zyklus bei ${id}`); if (mark[id]) return; mark[id] = 1; by.get(id).req.forEach(visit); mark[id] = 2; };
  for (const n of TREE) {
    for (const r of n.req) { assert.ok(by.has(r), `${n.id} -> ${r}`); assert.ok(by.get(r).act <= n.act, `${n.id} (Akt ${n.act}) braucht ${r}`); }
    visit(n.id);
  }
});

test('Gebäude rechtzeitig freischaltbar', () => {
  for (const b of BUILDING_IDS) {
    const s = reach(BUILDINGS[b].act);
    assert.ok(TREE.some((n) => s.has(n.id) && n.effects.some((e) => e.unlock === b)), b);
  }
});

test('Werkzeuge und Ausbaustufen kommen im richtigen Akt', () => {
  const at = (a) => computeStats(Object.fromEntries([...reach(a)].map((id) => [id, by.get(id).max])), TREE);
  assert.equal(at(2).stats.harpRange, 0); assert.ok(at(3).stats.harpRange > 0);
  assert.deepEqual([2, 3, 4, 5].map((a) => at(a).stats.dual), [1, 2, 4, 4]);
  assert.deepEqual([2, 3, 4].map((a) => [at(a).unlock.has('mk2'), at(a).unlock.has('mk3')]), [[false, false], [true, false], [true, true]]);
});

test('Layout: Abstand mindestens 1, kaum Kreuzungen, Kanten laufen nicht durch fremde Knoten', () => {
  for (const a of TREE) for (const b of TREE) if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 1, `${a.id} / ${b.id}`);
  const E = TREE.flatMap((n) => n.req.map((r) => [by.get(r), n]));
  const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  let cross = 0;
  E.forEach(([a, b], i) => {
    for (const [c, d] of E.slice(i + 1)) if (new Set([a, b, c, d]).size === 4 && o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) cross++;
    for (const p of TREE) {
      if (p === a || p === b) continue;
      const L = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L;
      if (t > 0 && t < 1) assert.ok(Math.hypot(a.x + t * (b.x - a.x) - p.x, a.y + t * (b.y - a.y) - p.y) > 0.35, `${a.id}->${b.id} durch ${p.id}`);
    }
  });
  assert.ok(cross <= 6, `${cross} Kreuzungen`);
});
