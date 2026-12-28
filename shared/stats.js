// Alle durch den Skilltree veränderbaren Werte. stat = (base + Summe add) * Produkt mult
export const STATS = {
  // Spieler
  moveSpeed: 5, swimSpeed: 2.6, jump: 5.2, reach: 3, carryCap: 3, pickRadius: 0.4,
  suckRange: 0,        // >0: Dosensauger freigeschaltet (rechte Maustaste, Kegel in m)
  suckRate: 5,         // Dosen je Sekunde
  harpRange: 0,        // >0: Harpunennetz freigeschaltet (Taste R, Reichweite in m, auch vom Deck in den See)
  harpRadius: 2.5, harpCd: 5,
  // Handtrichter
  dual: 1,             // Trichter gleichzeitig: 1 normal, 2 Doppeltrichter, 4 Trichterhelm. Vervielfacht gulpCans
  handSize: 1,         // Trichter je Dose
  gulpCans: 1,         // Dosen je Trichtervorgang
  handTime: 1,         // Faktor auf Trichterdauer
  handFoam: 1,         // Breite der grünen Zone
  handPoints: 1,
  handSeconds: 0,      // zusätzlich x Sekunden der automatischen Rate je perfektem Trichter
  comboStep: 0.05, comboMax: 1.5, // Serie sauberer Trichter
  // Fundstücke
  spawnRate: 0.5, spawnMax: 24, canSize: 1, floatValue: 1.5,
  // Wirtschaft
  pointMult: 1, pfandMult: 1, buildCost: 1, warmQ: 0.5, coldQ: 1, premiumQ: 3,
  // Fabrik
  beltSpeed: 2, machineSpeed: 1, maltBatch: 1, brewBatch: 1, brewSpeed: 1, coolSpeed: 1, hopsSpeed: 1, refineSpeed: 1,
  funnelSpeed: 1, funnelMult: 1, packSize: 5, storageCap: 1, djBonus: 0.15, looCap: 1, powerCap: 1, powerUse: 1,
  // Crew (nicht gespielte Freunde helfen als NPC)
  npcCount: 0, npcSpeed: 2.6, npcCarry: 2, npcSize: 1, npcDrinkTime: 6,
  // Events
  eventRate: 1, syncMult: 3, eventReward: 1, wapoFine: 0.05,
};
/** @param levels {nodeId: level} @param nodes TREE-Array */
export function computeStats(levels, nodes) {
  const add = {}, mult = {}, unlock = new Set();
  for (const n of nodes) {
    const l = levels[n.id] || 0; if (!l) continue;
    for (const e of n.effects) {
      if (e.unlock) unlock.add(e.unlock);
      else if (e.op === 'add') add[e.stat] = (add[e.stat] || 0) + e.value * l;
      else mult[e.stat] = (mult[e.stat] || 1) * e.value ** l;
    }
  }
  const s = {}; for (const k in STATS) s[k] = (STATS[k] + (add[k] || 0)) * (mult[k] || 1);
  return { stats: s, unlock };
}
export const withPerk = (stats, perk) => ({ ...stats, [perk.stat]: perk.op === 'add' ? stats[perk.stat] + perk.value : stats[perk.stat] * perk.value });
export const nodeCost = (n, level) => Math.ceil(n.cost * (n.growth || 1) ** level);
