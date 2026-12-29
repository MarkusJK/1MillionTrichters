// Alle durch den Skilltree veränderbaren Werte. stat = (base + Summe add) * Produkt mult
export const STATS = {
  // Spieler
  moveSpeed: 4.4, swimSpeed: 2.6, jump: 5.2, reach: 3, carryCap: 1, pickRadius: 0.4,
  // Werkzeuge (Besitz: unlock 'tool:<id>'; Werte hier, damit Kiosk-Stufen und Skilltree beide daran drehen)
  netRadius: 1.4, netReach: 4.5, netCd: 0.7,
  suckRange: 6, suckRate: 5, suckTank: 12,        // Kanister zählt zusätzlich zur Tragekapazität
  megaBoost: 2, megaDur: 15, megaCd: 60, megaHand: 0.7, // Helfertempo; Faktor auf Trichterdauer naher Mitspieler
  gunRate: 1, gunRange: 9, gunMult: 1,          // Schüsse/s (je 1 getragenes Bier), Faktor auf Trichter und Punkte
  harpRange: 14, harpRadius: 2.5, harpCd: 5,
  buoyRange: 14, buoyRadius: 8, buoyDur: 25, buoyCd: 45,
  droneCount: 1, droneRange: 40, droneRadius: 9, droneCarry: 4, droneSpeed: 6,
  // Handtrichter
  dual: 1,             // Trichter gleichzeitig: 1 normal, 2 Doppeltrichter, 4 Trichterhelm. Vervielfacht gulpCans
  handSize: 1,         // Trichter je Dose
  gulpCans: 1,         // Dosen je Trichtervorgang
  handTime: 1,         // Faktor auf Trichterdauer
  handFoam: 1,         // Breite der grünen Zone
  handPoints: 1,
  drinkWalk: 0.45,     // Lauftempo beim Trichtern
  handLuck: 0,         // Chance, dass ein Handtrichter dreifach zählt
  handSeconds: 0,      // zusätzlich x Sekunden der automatischen Rate je perfektem Trichter
  comboStep: 0.05, comboMax: 1.5, // Serie sauberer Trichter
  // Fundstücke
  spawnRate: 1.6, spawnMax: 90, canSize: 1, floatValue: 1,
  // Dosenkorb: korbCap = Faktor auf cap, korbCatch = zusätzlicher Fangradius (nur Stufen mit catch)
  korbCap: 1, korbCatch: 0,
  // Wirtschaft
  pointMult: 1, pfandMult: 1, buildCost: 1, warmQ: 0.5, coldQ: 1, exportQ: 9, radlerQ: 9.5, premiumQ: 11, bockQ: 20, kosmosQ: 60,
  wurstMax: 0.5, thirstMult: 1,
  // Fabrik
  beltSpeed: 2, machineSpeed: 1, maltBatch: 1, brewBatch: 1, brewSpeed: 1, coolSpeed: 1, hopsSpeed: 1, refineSpeed: 1, canSpeed: 1, mixSpeed: 1, bockSpeed: 1, domSpeed: 1,
  funnelSpeed: 1, funnelMult: 1, packSize: 5, storageCap: 1, djBonus: 0.15, looCap: 1, powerCap: 1, powerUse: 1,
  // Crew (nicht gespielte Freunde helfen als NPC)
  npcCount: 0, npcSpeed: 2.6, npcCarry: 2, npcSize: 1, npcDrinkTime: 6,
  // Events
  eventRate: 1, syncMult: 3, eventReward: 1, wapoFine: 0.05,
};
/** @param levels {id: Stufe} aus Skilltree UND Kiosk @param nodes [...TREE, ...SHOP] */
export function computeStats(levels, nodes) {
  const add = {}, mult = {}, unlock = new Set();
  for (const n of nodes) {
    const l = levels[n.id] || 0; if (!l) continue;
    for (const e of n.effects) {
      if (e.unlock) { unlock.add(e.unlock); continue; }
      const k = l - (e.from || 1) + 1; if (k <= 0) continue; // from: 2 = zählt erst ab Stufe 2
      if (e.op === 'add') add[e.stat] = (add[e.stat] || 0) + e.value * k;
      else mult[e.stat] = (mult[e.stat] || 1) * e.value ** k;
    }
  }
  const s = {}; for (const k in STATS) s[k] = (STATS[k] + (add[k] || 0)) * (mult[k] || 1);
  return { stats: s, unlock };
}
/** Crew-Vorteile obendrauf: perks = Liste (oder ein einzelner) */
export function withPerk(stats, perks) { const s = { ...stats }; for (const p of [].concat(perks)) s[p.stat] = p.op === 'add' ? s[p.stat] + p.value : s[p.stat] * p.value; return s; }
export const nodeCost = (n, level) => Math.ceil(n.cost * (n.growth || 1) ** level);
