// Bauplan eines ordentlichen Teams: Reihen mit Bändern dazwischen, Gänge zwischen den Blöcken, Treber und Sorten getrennt geführt.
// Ein Projekt = Liste von Bauschritten [gebäude,x,z,r], die zusammen etwas Lauffähiges ergeben.
// Kessel geben hinten Treber aus, deshalb kommt das Malz eine Zelle versetzt von der Seite.
import { BUILDINGS } from '../shared/defs.js';

const belts = (x, z, r, n) => Array.from({ length: n }, (_, i) => ['belt', x + [0, 1, 0, -1][r] * i, z + [1, 0, -1, 0][r] * i, r]);
/** Verschiebt nach (ox,oz); mirror spiegelt, ox ist dann die rechte Außenkante. */
function at(ox, oz, parts, mirror = false) {
  return parts.map(([b, x, z, r]) => {
    if (!mirror) return [b, ox + x, oz + z, r];
    const s = BUILDINGS[b].size, side = r === 1 || r === 3;
    return [b, ox - x - s + (side || s % 2 ? 0 : 1), oz + z, side ? 4 - r : r]; // Ausgang gerader Größen sitzt links, deshalb rückt er mit
  });
}

// ---- Akt 2: senkrechte Stränge
const strand = (x) => [['malt', x + 1, 2, 0], ...belts(x + 1, 4, 0, 1), ['kettle', x, 5, 0], ...belts(x, 7, 0, 4), ['funnelbot', x, 11, 0]];
const strandCold = (x) => [...strand(x).filter((p) => p[2] !== 8 && p[2] !== 9), ['cooler', x, 8, 0], ...strandPfand(x)];
const strandPfand = (x) => [...belts(x, 13, 0, 1), ['pfand', x, 14, 0]];
const treber = (x) => [...belts(x, 4, 3, 1), ...belts(x - 1, 4, 2, 3)];
const XS = [-1, 3, -5, -9], PAIRS = [[-1, 3], [-9, -5]];
// Kreislauf: ein Teil des Leerguts von Strang a wird gepresst und füllt das Fassbier von Strang b in Dosen, der Rest bleibt Pfand
const loop = (a, b) => ({ del: [[a, 13], [b, 11], [b, 13], [b, 14]], parts: [['splitter', a, 13, 0], ...belts(a + 1, 13, 1, 1), ['presse', a + 2, 13, 2], ...belts(a + 2, 12, 1, 2), ['filler', b, 11, 0], ...belts(b, 13, 0, 1), ['funnelbot', b, 14, 0], ['pfand', b, 16, 0]] });

// ---- Waagerechte Reihe: Spalte 0 Treberband, dann Silo, Kessel, Kühler. Treber fließt nach oben zur Wurstbude.
const head = (z) => [['malt', 1, z + 1, 1], ...belts(3, z + 1, 1, 1), ['kettle', 4, z, 1], ...belts(6, z, 1, 1), ...belts(3, z, 3, 3), ...belts(0, z, 2, 1)];
const row = (z) => [...head(z), ['cooler', 7, z, 1], ...belts(9, z, 1, 1)];
const bude = [...belts(0, -1, 2, 1), ['grill', 0, -3, 1]];
// ---- Akt 3: zwei Reihen -> Abfüller -> Veredler -> Automat. Ursprung (-16,19)
const L = [-16, 19];
const line1 = [...row(0), ...bude, ...belts(10, 0, 0, 2), ...belts(10, 2, 1, 1), ['packer', 11, 2, 1], ...belts(13, 2, 1, 1), ['hops', 14, 6, 2], ...belts(14, 5, 2, 2), ['refiner', 14, 2, 1], ...belts(16, 2, 1, 1),
  ['splitter', 17, 2, 1], ['funnelbot', 18, 2, 1], ...belts(20, 2, 1, 1), ['pfand', 21, 2, 1]];
const line1b = [...row(5), ...belts(0, 4, 2, 4), ...belts(10, 5, 2, 3)];
const pier1 = [...belts(17, 1, 2, 1), ...belts(17, 0, 1, 8), ['versand', 25, -1, 1]];
// ---- Akt 4: links Radler, rechts Bock, oben Edelhell aus den alten Strängen, alles in die Mitte
const trunk = (x) => [...belts(x, 4, 1, 17 - x), ['splitter', 17, 4, 1], ['storage', 18, 4, 1], ...belts(20, 4, 1, 2)];
const pier = [...belts(17, 3, 2, 1), ['versand', 16, 0, 2]];
const mixRow = (z) => [...row(z), ['limo', 10, z + 3, 2], ...belts(10, z + 2, 2, 1), ['mixer', 10, z, 1], ...belts(12, z, 1, 1)];
const radler = [...mixRow(0), ...bude, ...belts(13, 0, 0, 4), ...belts(13, 4, 1, 1), ['packer', 14, 4, 1], ...trunk(16), ...belts(22, 4, 1, 1)];
const radlerB = [...mixRow(5), ...belts(0, 4, 2, 4), ...belts(13, 5, 2, 1)];
const bock = [...head(0), ...bude, ['splitter', 7, 0, 1], ...belts(8, 0, 1, 1), ['malt', 13, 0, 3], ...belts(12, 0, 3, 1), ['bocktank', 9, 0, 1], ...belts(12, 1, 0, 3), ...trunk(12)];
const bockB = [...belts(7, 1, 0, 4), ...belts(7, 5, 1, 2), ['malt', 13, 7, 3], ...belts(12, 7, 3, 1), ['bocktank', 9, 5, 1], ...belts(12, 6, 2, 2)];
const mega = [['megafunnel', -1, 32, 0], ...belts(0, 35, 0, 2), ['pfand', 0, 37, 0]];
const rail = [...XS.flatMap((x) => belts(x, 11, 0, 5)), ...belts(-9, 16, 1, 17), ...belts(8, 16, 0, 2), ['tunnel', 8, 18, 0], ['tunnel', 8, 20, 0], ...belts(8, 21, 0, 1), ['packer', 8, 22, 0],
  ...belts(8, 24, 0, 1), ['hops', 11, 25, 3], ...belts(10, 25, 3, 1), ['refiner', 8, 25, 0], ...belts(8, 27, 0, 1), ...belts(8, 28, 3, 8), ...belts(0, 28, 0, 4)];
// ---- Akt 5: Gärdom ersetzt den Megatrichter, Großsudhäuser liefern Nachschub
const sud = (e) => [['malt', 3, 0, 0], ...belts(3, 2, 0, 1), ['malt', 5, 0, 0], ...belts(5, 2, 0, 1), ['malt', 3, 8, 2], ...belts(3, 7, 2, 1), ['malt', 5, 8, 2], ...belts(5, 7, 2, 1), ['sudhaus', 3, 3, 1], ...belts(2, 4, 3, 1), ['grill', 0, 4, 3],
  ...belts(7, 4, e, 1), ...belts(8, 4, 0, e), ['packer', 7 + e, 5, 0], ...belts(7 + e, 7, 0, 1), ['hops', 11 + e, 8, 3], ...belts(10 + e, 8, 3, 2 + e), ['refiner', 7 + e, 8, 0], ...belts(8, 10, 3, e), ...belts(7, 10, 0, 2 + e), ['tunnel', 7, 12 + e, 1], ['tunnel', 9, 12 + e, 1]]; // e: rechts sitzt der Ausgang gerader Größen eine Spalte weiter außen

const region = (x0, x1, z0, z1) => { const o = []; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) o.push([x, z]); return o; };
// ---- Korblinien: von Hand gefüllt, später Fangkorb und Treibnetz
const korbLane = [['korb', 6, 2, 0], ...belts(6, 4, 0, 1), ['funnelbot', 6, 5, 0]];
const fang = [['korb', 0, 0, 1], ...belts(2, 0, 1, 1), ['funnelbot', 3, 0, 1], ...belts(5, 0, 1, 1), ['pfand', 6, 0, 1]];
/** Reihenfolge = Bauabsicht. after = Projekte, gain = grober Nutzen gegenüber einer einfachen Reihe. Baupläne ergeben sich aus den Teilen. */
export const PROJECTS = [
  { id: 'A1', act: 1, gain: 3, parts: korbLane },
  { id: 'A2', act: 1, after: ['A1'], unless: ['S-5', 'S-9'], gain: 1, parts: [['korb', -7, 5, 0], ...belts(-7, 7, 0, 1), ['funnelbot', -7, 8, 0]] },
  { id: 'AP', act: 2, after: ['A1'], gain: 1, parts: [...belts(6, 7, 0, 1), ['pfand', 6, 8, 0]] },
  { id: 'F1', act: 4, after: ['AP'], gain: 2, pontons: [[8, -8]], parts: at(8, -7, fang) },
  { id: 'F2', act: 4, after: ['F1'], gain: 2, pontons: [[-16, -8]], parts: at(-8, -7, fang, true) },
  { id: 'F3', act: 4, after: ['F2'], gain: 1.5, pontons: [[8, -8], [8, -16], [0, -20]], parts: at(0, -15, fang) },
  { id: 'F4', act: 4, after: ['F3'], gain: 1.5, pontons: [[-16, -8], [-16, -16], [-8, -20]], parts: at(0, -18, fang, true) },
  ...XS.flatMap((x) => [
    { id: 'S' + x, act: 2, gain: 1, parts: strand(x) },
    { id: 'P' + x, act: 2, after: ['S' + x], unless: ['R'], gain: 0.8, parts: strandPfand(x) },
    { id: 'K' + x, act: 2, after: ['S' + x], gain: 0.7, del: [[x, 8], [x, 9]], parts: [['cooler', x, 8, 0]] },
  ]),
  ...PAIRS.map(([a, b]) => ({ id: 'E' + a, act: 2, after: ['P' + a, 'P' + b, 'K' + a, 'K' + b], unless: ['R'], gain: 3, ...loop(a, b), ...(a < -5 && { del: [...loop(a, b).del, ...region(-7, -6, 5, 9)] }) })),
  { id: 'G', act: 3, after: XS.map((x) => 'K' + x), gain: 3, del: region(-7, -6, 5, 9), parts: [...XS.flatMap(treber), ...belts(-10, 1, 1, 24), ['grill', 14, 1, 1]] },
  { id: 'L1', act: 3, save: 900, gain: 7, parts: at(...L, line1) },
  { id: 'L1b', act: 3, after: ['L1'], gain: 2.5, parts: at(...L, line1b) },
  { id: 'V1', act: 3, after: ['L1'], gain: 1.5, parts: at(...L, pier1) },
  { id: 'M', act: 4, save: 1200, gain: 10, parts: [...at(24, 29, bock, true), ...mega] },
  { id: 'W1', act: 4, after: ['M'], gain: 6, parts: at(-24, 29, radler) },
  { id: 'R', act: 4, after: ['M', 'G'], gain: 6, del: region(-10, 9, 11, 16).concat(region(-5, -4, 17, 17), region(3, 4, 17, 17)), parts: rail },
  { id: 'W1b', act: 4, after: ['W1'], gain: 3, parts: at(-24, 29, radlerB) },
  { id: 'M2', act: 4, after: ['M'], gain: 3, parts: at(24, 29, bockB, true) },
  { id: 'V2', act: 4, after: ['W1'], gain: 1, parts: at(-24, 29, pier) },
  { id: 'V3', act: 4, after: ['M'], gain: 1, parts: at(24, 29, pier, true) },
  { id: 'D', act: 5, save: 3600, after: ['W1', 'M', 'R'], gain: 30, del: [[-1, 32], [0, 35], [0, 36], [0, 37], [-2, 33], [-10, 33]], parts: [...belts(-10, 33, 1, 2), ['dom', -2, 32, 0], ...belts(-1, 36, 0, 7), ['moonfunnel', -2, 43, 0]] },
  { id: 'Q1', act: 5, save: 2400, after: ['R'], gain: 25, parts: [...at(-32, 16, sud(0)), ...belts(-22, 28, 1, 22)] },
  { id: 'Q2', act: 5, after: ['D'], gain: 20, parts: [...at(32, 15, sud(1), true), ...belts(21, 28, 3, 3), ['tunnel', 18, 28, 3], ['tunnel', 14, 28, 3], ...belts(13, 28, 3, 5)] },
];
// ---- Vergleichslauf: nur die Grundkette, dafür überall
const plain = (z) => [...row(z), ['funnelbot', 10, z, 1], ...belts(12, z, 1, 1), ['pfand', 13, z, 1]];
const plainB = (z) => [...plain(z), ...belts(0, z - 1, 2, 4)];
const pairs = (id, act, ox, oz, mirror) => [{ id, act, gain: 1.3, parts: at(ox, oz, [...plain(0), ...bude], mirror) }, { id: id + 'b', act, after: [id], gain: 1.1, parts: at(ox, oz, plainB(5), mirror) }];
export const BASE_ONLY = [
  ...PROJECTS.filter((P) => /^[SPKA]-?[\dP]|^G$/.test(P.id)),
  ...pairs('a', 3, -16, 19), ...pairs('b', 3, 16, 19, true), ...pairs('c', 4, -24, 29), ...pairs('d', 4, 24, 29, true), ...pairs('e', 4, -8, 30),
  { id: 'fl', act: 4, after: ['G'], gain: 1.2, parts: [-18, -22].flatMap((x) => [...strandCold(x), ...treber(x)]).concat(belts(-23, 1, 1, 13)) },
  { id: 'fr', act: 4, after: ['G'], gain: 1.2, parts: [17, 21].flatMap((x) => [...strandCold(x), ...treber(x)]).concat(belts(20, 1, 3, 5)) },
  ...pairs('g', 5, -32, 43), ...pairs('h', 5, 32, 43, true), ...pairs('i', 5, -8, 43),
];
/** Weichen vor den Stegen: Für einen Auftrag wird der Verteiler gegen ein Band zum Steg getauscht. */
export const SWITCHES = [
  { pier: 'V1', kind: 'premium', x: 1, z: 21, r: 2, back: 1, share: (d) => (d.has('R') ? 0.25 : 1) },
  { pier: 'V2', kind: 'radler', x: -7, z: 33, r: 2, back: 1, share: () => 1 },
  { pier: 'V3', kind: 'bock', x: 6, z: 33, r: 2, back: 3, share: () => 1 },
];
/** Lagerkisten vor der Mitte: Schieber zu, wenn die Sorte als Nächstes dran ist, auf, sobald der Durst wechselt. */
export const GATES = [{ kind: 'radler', x: -4, z: 33, r: 1, p: 'W1' }, { kind: 'bock', x: 3, z: 33, r: 3, p: 'M' }];
const grid = (xs, z0, z1, dz) => { const o = []; for (let z = z0; z <= z1; z += dz) for (const x of xs) o.push([x, z]); return o; };
/** Pontonring ums Boot, Reihenfolge = Anlegereihenfolge */
export const RING = [[8, -8], [-16, -8], [8, -16], [-16, -16], [0, -20], [-8, -20]];
/** Plätze für Versorgung, in Baureihenfolge: neben und hinter dem Boot, damit das Deck luftig bleibt. Den Ponton darunter kauft der Bot dazu. */
export const SUPPORT = {
  solar: { 3: [[9, -3], [-11, -3], [12, -3], [-14, -3], [9, -12], [-11, -12], [12, -12], [-14, -12], [9, -15], [-11, -15]], 4: [[12, -15], [-14, -15]], 5: [[17, 5], [20, 5], [17, 9], [20, 9]] },
  loo: { 3: [[15, -1], [-16, -1], [15, -3], [-16, -3], [15, -10], [-16, -10]], 4: [[15, -12], [-16, -12], [15, -14], [-16, -14]], 5: [[23, 5], [23, 7], [23, 9], [23, 11]] },
  dj: { 4: [[3, 36], [-5, 36], [4, 17]], 5: [] },
};
