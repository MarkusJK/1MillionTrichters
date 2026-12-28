import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOP, SHOP_CATS, shopAct, shopById, shopCost } from '../shared/shop.js';
import { TREE } from '../shared/tree.js';
import { BUILDINGS, BUILDING_IDS, FREE, TIERS, TOOLS, tierOpen } from '../shared/defs.js';
import { STATS, computeStats } from '../shared/stats.js';

test('Kiosk: ids, Kategorien, Preise, Voraussetzungen', () => {
  assert.equal(new Set(SHOP.map((s) => s.id)).size, SHOP.length);
  for (const s of SHOP) {
    assert.ok(!TREE.some((n) => n.id === s.id || n.name === s.name), `${s.id} doppelt im Skilltree`);
    assert.ok(SHOP_CATS.some((c) => c.id === s.cat), s.id); assert.ok(s.name && s.desc && s.icon, s.id);
    assert.ok(s.act >= 1 && s.act <= 5 && s.max >= 1 && s.growth >= 1 && Number.isFinite(shopCost(s, s.max - 1)) && s.cost > 0, s.id);
    for (const r of s.req) { assert.ok(shopById[r], `${s.id} -> ${r}`); assert.ok(shopById[r].act <= s.act, `${s.id} braucht ${r} aus späterem Akt`); }
  }
});
test('Kiosk: jedes Gebäude und jedes Werkzeug ist rechtzeitig zu haben', () => {
  const have = new Set();
  for (let act = 1; act <= 5; act++) {
    for (let grew = true; grew;) { grew = false; for (const s of SHOP) if (!have.has(s.id) && s.act <= act && s.req.every((r) => have.has(r))) { have.add(s.id); grew = true; } }
    const { unlock } = computeStats(Object.fromEntries([...have].map((id) => [id, 1])), SHOP);
    for (const b of BUILDING_IDS) if (BUILDINGS[b].act <= act) assert.ok(FREE.includes(b) || unlock.has(b), `${b} fehlt in Akt ${act}`);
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
    if (s.max > 1 && s.cat !== 'tier') assert.notDeepEqual(computeStats({ [s.id]: 1 }, SHOP).stats, computeStats({ [s.id]: 2 }, SHOP).stats, s.id);
  }
});
test('Trennung: Skilltree schaltet nichts frei und kostet nie Pfand', () => {
  assert.equal(TREE.flatMap((n) => n.effects).filter((e) => e.unlock).length, 0);
  for (const n of TREE) assert.equal(n.cur, n.branch === 'legende' ? 'legends' : 'points', n.id);
});
test('Ausbaustufen: steigende Preise und Akte, je Pfand besser als das nächste gleiche Bauteil', () => {
  for (const [b, T] of Object.entries(TIERS)) {
    const s = shopById['u_' + b]; assert.equal(s.max, T.length - 1, b);
    for (let l = 1; l < T.length; l++) {
      if (l > 1) { assert.ok(shopCost(s, l - 1) > shopCost(s, l - 2), b); assert.ok(shopAct(s, l - 1) >= shopAct(s, l - 2), b); }
      assert.ok(!tierOpen({ ['u_' + b]: l - 1 }, b, l + 1) && tierOpen({ ['u_' + b]: l }, b, l + 1), b);
      if (b === 'belt' || b === 'korb') continue; // Bänder und Körbe ersetzt man nicht durch ein zweites
      const v = (t) => t.supply || t.speed * (t.pack || 1), paid = T.slice(0, l).reduce((a, t) => a + t.up, 1);
      assert.ok((v(T[l]) - v(T[l - 1])) / T[l].up > 1.1 * v(T[l - 1]) / paid, `${b} Stufe ${l + 1} lohnt sich nicht`);
    }
  }
});
