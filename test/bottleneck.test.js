import test from 'node:test';
import assert from 'node:assert/strict';
import { findBottleneck, orderEta, thirstTip } from '../client/src/ui/bottleneck.js';
import { defaultTier, plural, pontonPrice, tierPrice, upgradePrompt } from '../client/src/ui/tiers.js';
import { BUILDINGS, BUILDING_IDS, ITEM_KINDS, TIERS, maxTier, tierName } from '../shared/defs.js';

const mk = (mach, flow = {}, o = {}) => { const buildings = Object.entries(mach).flatMap(([b, a]) => Array.from({ length: a.reduce((x, y) => x + y, 0) }, (_, i) => ({ id: b + i, b, lv: 1 }))); return { act: 2, buildings, unlock: new Set(BUILDING_IDS), shop: {}, pontons: [], stats: {}, eco: { looF: 1, powF: 1, loo: [1, 40], pow: [1, 100], mach, flow, ...o.eco }, ...o.s }; };
const id = (s) => findBottleneck(s).id;

test('leere Fabrik und fehlende Senke', () => { assert.equal(id(mk({})), 'leer'); assert.equal(id(mk({ malt: [1, 0, 0, 0], kettle: [1, 0, 0, 0] })), 'senke'); });
test('Kette zurückverfolgen bis zum Malz, mit Anzahl und Mk 2', () => {
  const s = mk({ malt: [2, 0, 0, 0], kettle: [2, 2, 0, 0], funnelbot: [2, 2, 0, 0] }, { malt: [40, 40], warm: [40, 40] }, { s: { shop: { u_malt: 1 } } }), r = findBottleneck(s);
  assert.equal(r.id, 'zuwenig-malt'); assert.equal(r.b, 'malt'); assert.match(r.tip, /^2 Malzsack-Rutschen auf Malzsilo tauschen \(U\) oder noch 1 Malzsilo bauen/);
});
test('Kessel laufen durch, Automaten warten', () => { const r = findBottleneck(mk({ malt: [3, 0, 0, 0], kettle: [2, 0, 0, 0], funnelbot: [2, 2, 0, 0] }, { malt: [40, 40], warm: [40, 40] })); assert.equal(r.id, 'zuwenig-kettle'); assert.match(r.text, /Trichterständer warten auf warmes Bier/); });
test('Lieferant blockiert, Abnehmer wartet: Band', () => assert.equal(id(mk({ malt: [1, 0, 3, 0], kettle: [1, 3, 0, 0], funnelbot: [1, 3, 0, 0] })), 'weg-malt'));
test('hinten zu langsam', () => assert.equal(id(mk({ malt: [1, 0, 2, 0], kettle: [1, 0, 3, 0], funnelbot: [2, 0, 0, 0] })), 'voll-funnelbot'));
test('Veredler: die knappere Zutat zählt', () => assert.equal(id(mk({ malt: [4, 0, 0, 0], kettle: [4, 0, 0, 0], cooler: [4, 0, 0, 0], hops: [1, 0, 0, 0], refiner: [1, 3, 0, 0], megafunnel: [0, 1, 0, 0] }, { cold: [60, 15], hops: [15, 15], premium: [15, 15] }, { s: { act: 4 } })), 'zuwenig-hops'));
test('Strom schlägt Klo, wenn schlimmer; Zahl der Solardecks', () => { const r = findBottleneck(mk({ kettle: [1, 0, 0, 0], funnelbot: [1, 0, 0, 0] }, {}, { eco: { powF: 0.5, looF: 0.8, pow: [96, 48], loo: [20, 16] }, s: { act: 3 } })); assert.equal(r.id, 'strom'); assert.match(r.tip, /Noch 4 Solardecks/); });
test('vor Akt 3 zählen Klo und Strom nicht', () => assert.notEqual(id(mk({ kettle: [1, 0, 0, 0], funnelbot: [1, 0, 0, 0] }, {}, { eco: { looF: 0.2 }, s: { act: 2 } })), 'klo'));
test('Leergut, Wespen, rund', () => {
  assert.equal(id(mk({ kettle: [2, 0, 0, 0], funnelbot: [2, 0, 0, 0] }, { empty: [40, 5] })), 'pfand');
  assert.equal(id(mk({ kettle: [1, 0, 0, 1], funnelbot: [2, 0, 0, 0] })), 'wespen');
  assert.equal(id(mk({ malt: [2, 0, 0, 0], kettle: [2, 0, 0, 0], funnelbot: [2, 0, 0, 0], pfand: [1, 0, 0, 0] }, { empty: [40, 40] })), 'ok');
});
test('jede zufällige Lage gibt genau einen vollständigen Befund', () => {
  let x = 7; const R = () => ((x = (x * 16807) % 2147483647) / 2147483647), ks = ITEM_KINDS;
  for (let i = 0; i < 4000; i++) {
    const mach = {}; for (const b of BUILDING_IDS) if (R() < 0.5) mach[b] = [R() * 5 | 0, R() * 5 | 0, R() * 4 | 0, R() < 0.03 ? 1 : 0];
    const s = mk(mach, Object.fromEntries(ks.map((k) => [k, [R() * 90 | 0, R() * 90 | 0]])), { s: { act: 2 + (R() * 4 | 0), thirst: R() < 0.5 ? { kind: 'radler', next: 'bock' } : null, unlock: new Set(BUILDING_IDS.filter(() => R() < 0.6)) } }); for (const b of s.buildings) b.lv = 1 + (R() * maxTier(b.b) | 0); s.shop = Object.fromEntries(Object.keys(TIERS).map((b) => ['u_' + b, R() * maxTier(b) | 0]));
    const r = findBottleneck(s); for (const k of ['id', 'title', 'text', 'tip']) assert.ok(r[k] && !/undefined|NaN|Infinity/.test(r[k]), JSON.stringify(r)); assert.ok(r.b === null || s.buildings.some((v) => v.b === r.b));
  }
});
test('Treber staut: vor mehr Kesseln kommt die Wurstbude', () => {
  const m = { malt: [4, 0, 0, 0], kettle: [4, 0, 0, 0], funnelbot: [2, 2, 0, 0] }, f = { malt: [80, 80], warm: [80, 80], treber: [20, 0] };
  assert.equal(id(mk(m, f)), 'zuwenig-kettle'); const r = findBottleneck(mk(m, f, { s: { act: 3 } })); assert.equal(r.id, 'treber'); assert.match(r.tip, /Campinggrill/);
  assert.notEqual(id(mk({ ...m, grill: [2, 0, 0, 0] }, { ...f, treber: [80, 80] }, { s: { act: 3 } })), 'treber');
});
test('Kosmisch: vom Gärdom zurück zur knappsten Sorte', () => assert.equal(id(mk({ malt: [9, 0, 0, 0], sudhaus: [3, 0, 0, 0], limo: [3, 0, 0, 0], mixer: [3, 0, 0, 0], hops: [3, 0, 0, 0], refiner: [3, 0, 0, 0], kettle: [3, 0, 0, 0], bocktank: [1, 0, 0, 0], grill: [9, 0, 0, 0], dom: [1, 2, 0, 0], moonfunnel: [1, 1, 0, 0] }, { malt: [300, 300], treber: [300, 300], premium: [50, 20], radler: [80, 20], bock: [20, 20], kosmos: [60, 60] }, { s: { act: 5 } })), 'zuwenig-bocktank'));
test('Durst: Vorschlag ab Akt 4, Vorwarnung nennt die nächste Sorte', () => {
  const s = mk({ kettle: [2, 0, 0, 0], cooler: [2, 0, 0, 0], mixer: [1, 0, 0, 0], funnelbot: [4, 0, 0, 0], pfand: [1, 0, 0, 0] }, { cold: [90, 80], radler: [20, 2], empty: [80, 80] }, { s: { act: 4, thirst: { kind: 'radler', next: 'bock' } } });
  assert.match(thirstTip(s).text, /Sortierer.*Seebock/); assert.equal(findBottleneck(s).id, 'durst'); assert.equal(thirstTip({ ...s, act: 3 }), null);
});
test('Kioskstufe zu, aber schon im Regal: freischalten vorschlagen', () => assert.match(findBottleneck(mk({ malt: [3, 0, 0, 0], kettle: [2, 0, 0, 0], funnelbot: [2, 2, 0, 0] }, { malt: [40, 40], warm: [40, 40] })).tip, /Braukessel am Kiosk freischalten und tauschen, oder noch 2 Einkochtöpfe bauen/));
test('Akt 1: leerer Korb, volles Deck', () => {
  assert.equal(id(mk({ funnelbot: [0, 1, 0, 0], korb: [0, 1, 0, 0] }, {}, { s: { act: 1 } })), 'korb');
  const s = mk({ malt: [3, 0, 0, 0], kettle: [2, 0, 0, 0], funnelbot: [2, 2, 0, 0] }, { malt: [40, 40], warm: [40, 40], treber: [40, 40] }, { s: { act: 5, shop: { u_kettle: 3 } } }); for (const b of s.buildings) b.lv = b.b === 'kettle' ? 4 : 1; for (let i = 0; i < 2200; i++) s.buildings.push({ id: 'x' + i, b: 'belt', lv: 1 }); assert.match(findBottleneck(s).tip, /Ponton/);
});
test('Mehrzahl aller Stufennamen ist gepflegt', () => { for (const b in TIERS) for (let l = 1; l <= maxTier(b); l++) assert.ok(plural(tierName(b, l)).length >= tierName(b, l).length); assert.equal(plural('Kühlturm'), 'Kühltürme'); assert.equal(plural('Trichterorgel'), 'Trichterorgeln'); assert.equal(plural('Trichterautomat'), 'Trichterautomaten'); assert.equal(plural('Windrad'), 'Windräder'); });
test('Stufenpreise wie der Server, Vorgabe ist die beste bezahlbare', () => {
  const s = { act: 3, buildings: [], pfand: 100, shop: { u_kettle: 2 }, unlock: new Set(), stats: { buildCost: 1 } }; const K = BUILDINGS.kettle.cost; s.pfand = K * (1 + TIERS.kettle[1].up) + 1; assert.equal(tierPrice(s, 'kettle', 1), K); assert.equal(tierPrice(s, 'kettle', 2), K + Math.ceil(K * TIERS.kettle[1].up)); assert.equal(defaultTier(s, 'kettle'), 2); assert.equal(defaultTier({ ...s, pfand: 1e6 }, 'kettle'), 3); assert.ok(pontonPrice({ pontons: [[0, 0]], pontonFree: 0 }) >= pontonPrice({ pontons: [], pontonFree: 0 })); assert.equal(pontonPrice({ pontons: [], pontonFree: 1 }), 0); assert.match(upgradePrompt(s, { b: 'kettle', lv: 1 }).text, /\[U\] Braukessel/);
});
test('Auftragsschätzung', () => { const o = { kind: 'cold', n: 100, sec: 300 }; assert.equal(orderEta(o, { cold: [60, 0] }).state, 'gut'); assert.equal(Math.round(orderEta(o, { cold: [60, 0] }).secs), 100); assert.equal(orderEta(o, { cold: [20, 0] }).state, 'knapp'); assert.equal(orderEta(o, { cold: [10, 0] }).state, 'nein'); assert.equal(orderEta(o, {}).state, 'nix'); });
