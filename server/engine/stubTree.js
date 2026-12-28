// Notnagel, falls shared/tree.js fehlt: ein Knoten je Gebäude, dazu ein paar Werte.
import { BUILDINGS } from '../../shared/defs.js';
const node = (id, i, act, effects, max = 1) => ({ id, branch: 'brauen', x: i, y: 1, name: id, desc: '', icon: '?', max, cost: 5, growth: 1.5, cur: 'points', act, req: [], effects });
export const TREE = [
  ...Object.entries(BUILDINGS).map(([b, d], i) => node('u_' + b, i, d.act, [{ unlock: b }])),
  node('npc', 0, 1, [{ stat: 'npcCount', op: 'add', value: 1 }], 7),
  node('carry', 1, 1, [{ stat: 'carryCap', op: 'add', value: 1 }], 10),
  node('speed', 2, 2, [{ stat: 'machineSpeed', op: 'mult', value: 1.2 }], 10),
];
