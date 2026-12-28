// Bauplan eines ordentlichen Teams: Stränge mit Bändern dazwischen, Gänge von mindestens zwei Zellen zwischen den Blöcken,
// Sammelschienen über das Deck. Ein Projekt = Liste von Bauschritten, die zusammen etwas Lauffähiges ergeben.
import { BUILDINGS } from '../shared/defs.js';

const belts = (x, z, r, n) => Array.from({ length: n }, (_, i) => ['belt', x + [0, 1, 0, -1][r] * i, z + [1, 0, -1, 0][r] * i, r]);
/** Verschiebt nach (ox,oz); mirror spiegelt an der x-Achse, sodass ox die rechte Außenkante ist. */
function at(ox, oz, parts, mirror = false) {
  return parts.map(([b, x, z, r]) => {
    if (!mirror) return [b, ox + x, oz + z, r];
    const s = BUILDINGS[b].size, side = r === 1 || r === 3;
    return [b, side || s !== 2 ? ox - x - s : ox - x - 1, oz + z, side ? 4 - r : r]; // Ausgang gerader Größen sitzt links, deshalb rückt er mit
  });
}
const row = (z) => [['malt', 0, z, 1], ...belts(2, z, 1, 1), ['kettle', 3, z, 1], ...belts(5, z, 1, 1), ['cooler', 6, z, 1], ...belts(8, z, 1, 1)];

// ---- Akt 2: senkrechte Stränge
const strand = (x) => [['malt', x, 2, 0], ...belts(x, 4, 0, 1), ['kettle', x, 5, 0], ...belts(x, 7, 0, 4), ['funnelbot', x, 11, 0]];
const strandPfand = (x) => [...belts(x, 13, 0, 1), ['pfand', x, 14, 0]];
const XS = [-1, -5, 3, -9, 7], SIDE = [-13, 11];
// ---- Akt 3: zwei Reihen -> Sammelband -> Abfüller -> Veredler -> Automaten. Ursprung (-15,19)
const L1 = [-15, 19];
const line1 = [...row(0), ...belts(9, 0, 0, 2), ...belts(9, 2, 1, 1), ['packer', 10, 2, 1], ...belts(12, 2, 1, 1), ['refiner', 13, 2, 1], ['hops', 13, 6, 2], ...belts(13, 5, 2, 2), ...belts(15, 2, 1, 1),
  ['splitter', 16, 2, 1], ['funnelbot', 17, 2, 1], ...belts(19, 2, 1, 1), ['pfand', 20, 2, 1]];
const line1b = [...row(4), ...belts(9, 4, 2, 2)];
const line1c = [...belts(16, 3, 0, 2), ['funnelbot', 16, 5, 1], ...belts(18, 5, 1, 2), ...belts(20, 5, 2, 2)];
const pier1 = [...belts(16, 1, 2, 1), ...belts(16, 0, 1, 8), ['versand', 24, -1, 1]];
const line1mega = [['megafunnel', 17, 1, 1], ...belts(20, 2, 1, 1), ['pfand', 21, 2, 1]];
// ---- Akt 4: drei Reihen je Seite, Edelhell läuft von beiden Seiten in den Megatrichter in der Mitte
const wing = [...row(4), ...belts(9, 4, 1, 1), ['packer', 10, 4, 1], ...belts(12, 4, 1, 1), ['refiner', 13, 4, 1], ['hops', 13, 8, 2], ...belts(13, 7, 2, 2)];
const wingA = [...row(0), ...belts(9, 0, 0, 4)], wingC = [...row(8), ...belts(9, 8, 2, 4)];
const megaMid = [['megafunnel', -1, 32, 0], ...belts(0, 35, 0, 2), ['pfand', 0, 37, 0]];
const trunk = [...belts(15, 4, 1, 1), ['splitter', 16, 4, 1], ...belts(17, 4, 1, 5)];
const pier2 = [...belts(16, 3, 2, 1), ['versand', 15, 0, 2]];
// Sammelschiene für die alten Stränge aus Akt 2 und 3
const rail = [...belts(-13, 16, 1, 21), ...belts(8, 16, 0, 2), ['tunnel', 8, 18, 0], ['tunnel', 8, 20, 0], ...belts(8, 21, 0, 1), ['packer', 8, 22, 0], ...belts(8, 24, 0, 1), ['refiner', 8, 25, 0],
  ['hops', 11, 25, 3], ...belts(10, 25, 3, 1), ...belts(8, 27, 0, 1), ...belts(8, 28, 3, 8), ...belts(0, 28, 0, 2), ['splitter', 0, 30, 0], ...belts(0, 31, 0, 1), ...belts(11, 16, 3, 3)];
// ---- Akt 5: Pipelines außen, Mondtrichter in der Mitte
const pipe = [['pipeline', 4, 3, 1], ['malt', 0, 3, 1], ...belts(2, 3, 1, 2), ['malt', 0, 5, 1], ...belts(2, 5, 1, 2), ['malt', 3, 0, 0], ...belts(3, 2, 1, 1), ...belts(4, 2, 0, 1), ['hops', 5, 0, 0], ...belts(5, 2, 0, 1),
  ['malt', 3, 7, 2], ...belts(3, 6, 1, 1), ...belts(4, 6, 2, 1), ['hops', 5, 7, 2], ...belts(5, 6, 2, 1)];

/** Reihenfolge = Bauabsicht. needs = Freischaltungen, after = Projekte, gain = zusätzliche Braureihen (für die Abwägung gegen Ausbau). */
export const PROJECTS = [
  ...XS.flatMap((x) => [
    { id: 'S' + x, act: 2, needs: ['funnelbot'], gain: 1, parts: strand(x) },
    { id: 'P' + x, act: 2, needs: ['pfand'], after: ['S' + x], unless: ['T' + x], gain: 0.7, parts: strandPfand(x) },
    { id: 'K' + x, act: 2, needs: ['cooler'], after: ['S' + x], gain: 0.7, del: [[x, 8], [x, 9]], parts: [['cooler', x, 8, 0]] },
  ]),
  { id: 'L1', act: 3, needs: ['refiner', 'hops', 'packer', 'pfand', 'splitter'], gain: 2, parts: at(...L1, line1) },
  { id: 'L1b', act: 3, after: ['L1'], needs: [], gain: 2, parts: at(...L1, line1b) },
  { id: 'V1', act: 3, after: ['L1'], needs: ['versand'], gain: 1.5, parts: at(...L1, pier1) },
  ...SIDE.map((x) => ({ id: 'S' + x, act: 3, needs: ['funnelbot', 'cooler', 'pfand'], gain: 1.3, parts: [...strand(x).filter((p) => p[2] !== 8 && p[2] !== 9), ['cooler', x, 8, 0], ...strandPfand(x)] })),
  { id: 'L1c', act: 3, after: ['L1b'], unless: ['L1m'], needs: [], gain: 0.6, parts: at(...L1, line1c) },
  { id: 'W1', act: 4, needs: ['megafunnel', 'refiner', 'hops', 'packer', 'splitter'], gain: 2.5, parts: [...at(-23, 29, wing), ...at(-23, 29, trunk), ...megaMid] },
  { id: 'W1a', act: 4, after: ['W1'], needs: [], gain: 2.5, parts: at(-23, 29, wingA) },
  { id: 'R', act: 4, after: ['W1'], needs: ['tunnel'], gain: 1, parts: rail },
  ...[...XS, ...SIDE].map((x) => ({ id: 'T' + x, act: 4, after: ['R', 'S' + x], needs: [], gain: 1.5, del: [[x, 11], [x, 13], [x, 14]], parts: belts(x, 11, 0, 5) })),
  { id: 'L1m', act: 4, after: ['L1b', 'W1'], needs: [], gain: 2, del: [[2, 21], [4, 21], [5, 21], [1, 22], [1, 23], [1, 24], [3, 24], [4, 24], [5, 24], [5, 23]], parts: at(...L1, line1mega) },
  { id: 'W1c', act: 4, after: ['W1a'], needs: [], gain: 2.5, parts: at(-23, 29, wingC) },
  { id: 'W2', act: 4, after: ['W1a'], needs: [], gain: 2.5, parts: [...at(24, 29, wing, true), ...at(24, 29, trunk, true)] },
  { id: 'V2', act: 4, after: ['W1'], needs: ['versand'], gain: 1, parts: at(-23, 29, pier2) },
  { id: 'V3', act: 4, after: ['W2', 'V2'], needs: ['versand'], gain: 1, parts: at(24, 29, pier2, true) },
  { id: 'V4', act: 4, after: ['R', 'V2'], needs: ['versand'], gain: 1, parts: [...belts(1, 30, 1, 1), ['versand', 2, 29, 1]] },
  { id: 'W2a', act: 4, after: ['W2'], needs: [], gain: 2.5, parts: at(24, 29, wingA, true) },
  { id: 'W2c', act: 4, after: ['W2'], needs: [], gain: 2.5, parts: at(24, 29, wingC, true) },
  { id: 'Q1', act: 5, needs: ['pipeline', 'moonfunnel'], gain: 8, parts: [...at(-31, 42, pipe), ...belts(-24, 46, 1, 22), ['moonfunnel', -2, 45, 0]] },
  { id: 'Q2', act: 5, after: ['Q1'], needs: [], gain: 8, parts: [...at(32, 42, pipe, true), ...belts(24, 46, 3, 23)] },
  { id: 'Q3', act: 5, after: ['Q1'], needs: [], gain: 8, parts: [...at(-31, 30, pipe), ...belts(-24, 34, 0, 12)] },
  { id: 'X', act: 5, after: ['Q3', 'W1'], needs: [], gain: 6, del: [[-1, 32], [0, 35], [0, 36], [0, 37]], parts: [...belts(-1, 33, 1, 1), ...belts(1, 33, 3, 1), ...belts(0, 32, 0, 13)] },
  { id: 'Q4', act: 5, after: ['Q2'], needs: [], gain: 8, parts: [...at(32, 30, pipe, true), ...belts(24, 34, 0, 12)] },
];
/** Weichen vor den Stegen: Für einen Auftrag wird der Verteiler gegen ein Band zum Steg getauscht. lines = Projekte, deren Bier dort ankommt */
export const SWITCHES = [
  { pier: 'V1', x: 1, z: 21, r: 2, back: 1, lines: ['L1', 'L1b'] },
  { pier: 'V2', x: -7, z: 33, r: 2, back: 1, lines: ['W1', 'W1a', 'W1c'] },
  { pier: 'V3', x: 7, z: 33, r: 2, back: 3, lines: ['W2', 'W2a', 'W2c'] },
  { pier: 'V4', x: 0, z: 30, r: 1, back: 0, lines: [...XS, ...SIDE].map((x) => 'T' + x) },
];
const grid = (xs, z0, z1, dz) => { const o = []; for (let z = z0; z <= z1; z += dz) for (const x of xs) o.push([x, z]); return o; };
/** Plätze für Versorgung, in Baureihenfolge */
export const SUPPORT = {
  solar: { 3: grid([14, -16], 2, 14, 3), 4: grid([18, -20, 21, -23], 2, 23, 3), 5: grid([26, -28, 29, -31], 2, 23, 3) },
  loo: { 3: [...grid([15], 17, 27, 2), ...grid([-16], 17, 27, 2)], 4: [...grid([17, -17], 27, 27, 2), ...grid([16, -17], 1, 25, 2)], 5: grid([24, -25], 1, 27, 2) },
  dj: { 4: [[-12, 29], [11, 29], [4, 17]], 5: [] },
};
