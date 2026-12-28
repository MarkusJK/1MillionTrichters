import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP, SHOP_CATS, shopById } from '../shared/shop.js';
import { TREE } from '../shared/tree.js';
import { BUILDINGS, BUILDING_IDS, TOOLS, MK } from '../shared/defs.js';
import { STATS, computeStats, nodeCost } from '../shared/stats.js';

test('Kiosk: ids, Kategorien, Preise, Voraussetzungen', () => {
  assert.equal(new Set(SHOP.map((s) => s.id)).size, SHOP.length);
  for (const s of SHOP) {
    assert.ok(!TREE.some((n) => n.id === s.id || n.name === s.name), `${s.id} doppelt im Skilltree`);
    assert.ok(SHOP_CATS.some((c) => c.id === s.cat), s.id); assert.ok(s.name && s.desc && s.icon, s.id);
    assert.ok(s.act >= 1 && s.act <= 5 && s.max >= 1 && s.growth >= 1 && Number.isFinite(nodeCost(s, s.max - 1)) && s.cost > 0, s.id);
    for (const r of s.req) { assert.ok(shopById[r], `${s.id} -> ${r}`); assert.ok(shopById[r].act <= s.act, `${s.id} braucht ${r} aus späterem Akt`); }
  }
});
test('Kiosk: jedes Gebäude und jedes Werkzeug ist rechtzeitig zu haben', () => {
  const have = new Set();
  for (let act = 1; act <= 5; act++) {
    for (let grew = true; grew;) { grew = false; for (const s of SHOP) if (!have.has(s.id) && s.act <= act && s.req.every((r) => have.has(r))) { have.add(s.id); grew = true; } }
    const { unlock } = computeStats(Object.fromEntries([...have].map((id) => [id, 1])), SHOP);
    for (const b of BUILDING_IDS) if (BUILDINGS[b].act <= act) assert.ok(unlock.has(b), `${b} fehlt in Akt ${act}`);
  }
  assert.equal(have.size, SHOP.length);
  const { unlock } = computeStats(Object.fromEntries(SHOP.map((s) => [s.id, 1])), SHOP);
  for (const t of TOOLS) if (t.id !== 'hand') assert.ok(unlock.has('tool:' + t.id), t.id);
});
test('Kiosk: Wirkungen gültig, spätere Stufen bringen etwas', () => {
  for (const s of SHOP) {
    for (const e of s.effects) {
      if (e.unlock) assert.ok(BUILDINGS[e.unlock] || TOOLS.some((t) => 'tool:' + t.id === e.unlock), s.id);
      else assert.ok(e.stat in STATS && ['add', 'mult'].includes(e.op) && Number.isFinite(e.value), `${s.id} ${e.stat}`);
    }
    if (s.max > 1) assert.notDeepEqual(computeStats({ [s.id]: 1 }, SHOP).stats, computeStats({ [s.id]: 2 }, SHOP).stats, s.id);
  }
});
test('Trennung: Skilltree schaltet nur Mk 2 und Mk 3 frei und kostet nie Pfand', () => {
  assert.deepEqual(TREE.flatMap((n) => n.effects).filter((e) => e.unlock).map((e) => e.unlock).sort(), MK.unlock.filter(Boolean).sort());
  for (const n of TREE) assert.equal(n.cur, n.branch === 'legende' ? 'legends' : 'points', n.id);
});
