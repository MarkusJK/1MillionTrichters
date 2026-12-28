import test from 'node:test';
import assert from 'node:assert/strict';
import { findBottleneck, orderEta } from '../client/src/ui/bottleneck.js';
import { BUILDING_IDS } from '../shared/defs.js';

const mk = (mach, flow = {}, o = {}) => { const buildings = Object.entries(mach).flatMap(([b, a]) => Array.from({ length: a.reduce((x, y) => x + y, 0) }, (_, i) => ({ id: b + i, b, lv: 1 }))); return { act: 4, buildings, unlock: new Set([...BUILDING_IDS, ...(o.un || [])]), stats: {}, eco: { looF: 1, powF: 1, loo: [1, 40], pow: [1, 100], mach, flow, ...o.eco }, ...o.s }; };
const id = (s) => findBottleneck(s).id;

test('leere Fabrik und fehlende Senke', () => { assert.equal(id(mk({})), 'leer'); assert.equal(id(mk({ malt: [1, 0, 0, 0], kettle: [1, 0, 0, 0] })), 'senke'); });
test('Kette zurückverfolgen bis zum Malz, mit Anzahl und Mk 2', () => {
  const s = mk({ malt: [2, 0, 0, 0], kettle: [2, 2, 0, 0], funnelbot: [2, 2, 0, 0] }, { malt: [40, 40], warm: [40, 40] }, { un: ['mk2'] }), r = findBottleneck(s);
  assert.equal(r.id, 'zuwenig-malt'); assert.equal(r.b, 'malt'); assert.match(r.tip, /Noch 2 Malzsilos bauen oder 2 auf Mk 2/);
});
test('Kessel laufen durch, Automaten warten', () => { const r = findBottleneck(mk({ malt: [3, 0, 0, 0], kettle: [2, 0, 0, 0], funnelbot: [2, 2, 0, 0] }, { malt: [40, 40], warm: [40, 40] })); assert.equal(r.id, 'zuwenig-kettle'); assert.match(r.text, /Trichterautomaten warten auf warmes Bier/); });
test('Lieferant blockiert, Abnehmer wartet: Band', () => assert.equal(id(mk({ malt: [1, 0, 3, 0], kettle: [1, 3, 0, 0], funnelbot: [1, 3, 0, 0] })), 'weg-malt'));
test('hinten zu langsam', () => assert.equal(id(mk({ malt: [1, 0, 2, 0], kettle: [1, 0, 3, 0], funnelbot: [2, 0, 0, 0] })), 'voll-funnelbot'));
test('Veredler: die knappere Zutat zählt', () => assert.equal(id(mk({ malt: [4, 0, 0, 0], kettle: [4, 0, 0, 0], cooler: [4, 0, 0, 0], hops: [1, 0, 0, 0], refiner: [1, 3, 0, 0], megafunnel: [0, 1, 0, 0] }, { cold: [60, 15], hops: [15, 15], premium: [15, 15] })), 'zuwenig-hops'));
test('Strom schlägt Klo, wenn schlimmer; Zahl der Solardecks', () => { const r = findBottleneck(mk({ kettle: [1, 0, 0, 0], funnelbot: [1, 0, 0, 0] }, {}, { eco: { powF: 0.5, looF: 0.8, pow: [96, 48], loo: [20, 16] } })); assert.equal(r.id, 'strom'); assert.match(r.tip, /Noch 4 Solardecks/); });
test('vor Akt 3 zählen Klo und Strom nicht', () => assert.notEqual(id(mk({ kettle: [1, 0, 0, 0], funnelbot: [1, 0, 0, 0] }, {}, { eco: { looF: 0.2 }, s: { act: 2 } })), 'klo'));
test('Leergut, Wespen, rund', () => {
  assert.equal(id(mk({ kettle: [2, 0, 0, 0], funnelbot: [2, 0, 0, 0] }, { empty: [40, 5] })), 'pfand');
  assert.equal(id(mk({ kettle: [1, 0, 0, 1], funnelbot: [2, 0, 0, 0] })), 'wespen');
  assert.equal(id(mk({ malt: [2, 0, 0, 0], kettle: [2, 0, 0, 0], funnelbot: [2, 0, 0, 0], pfand: [1, 0, 0, 0] }, { empty: [40, 40] })), 'ok');
});
test('jede zufällige Lage gibt genau einen vollständigen Befund', () => {
  let x = 7; const R = () => ((x = (x * 16807) % 2147483647) / 2147483647), ks = ['malt', 'hops', 'warm', 'cold', 'premium', 'empty'];
  for (let i = 0; i < 4000; i++) {
    const mach = {}; for (const b of BUILDING_IDS) if (R() < 0.5) mach[b] = [R() * 5 | 0, R() * 5 | 0, R() * 4 | 0, R() < 0.03 ? 1 : 0];
    const s = mk(mach, Object.fromEntries(ks.map((k) => [k, [R() * 90 | 0, R() * 90 | 0]])), { s: { act: 2 + (R() * 4 | 0) }, un: R() < 0.5 ? ['mk2', 'mk3'] : [] }); for (const b of s.buildings) b.lv = 1 + (R() * 3 | 0);
    const r = findBottleneck(s); for (const k of ['id', 'title', 'text', 'tip']) assert.ok(r[k] && !/undefined|NaN|Infinity/.test(r[k]), JSON.stringify(r)); assert.ok(r.b === null || s.buildings.some((v) => v.b === r.b));
  }
});
test('Auftragsschätzung', () => { const o = { kind: 'cold', n: 100, sec: 300 }; assert.equal(orderEta(o, { cold: [60, 0] }).state, 'gut'); assert.equal(Math.round(orderEta(o, { cold: [60, 0] }).secs), 100); assert.equal(orderEta(o, { cold: [20, 0] }).state, 'knapp'); assert.equal(orderEta(o, { cold: [10, 0] }).state, 'nein'); assert.equal(orderEta(o, {}).state, 'nix'); });
