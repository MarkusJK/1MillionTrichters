import { computeStats, STATS } from '../../../shared/stats.js';
import { BUILDINGS } from '../../../shared/defs.js';
const n = (v, d = 2) => (Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio.' : v.toLocaleString('de-DE', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : d }));
const u = (unit) => (v) => n(v) + unit, pct = (v) => n(v * 100, 1) + ' %', x = (v) => '×' + n(v);
const T = {
  moveSpeed: ['Lauftempo', u(' m/s')], swimSpeed: ['Schwimmtempo', u(' m/s')], jump: ['Sprungkraft', u('')], reach: ['Reichweite', u(' m')], carryCap: ['Tragekapazität', u('')], pickRadius: ['Sammelradius', u(' m')],
  suckRange: ['Saugweite', u(' m')], suckRate: ['Saugleistung', u(' Dosen/s')], handSize: ['Trichter je Bier', u('')], gulpCans: ['Dosen je Ansetzen', u('')], handTime: ['Trichterdauer', pct], handFoam: ['Schaumtoleranz', pct],
  handPoints: ['Punkte von Hand', x], handSeconds: ['Automatenzeit je sauberem Trichter', u(' s')], comboStep: ['Bonus je Serientreffer', pct], comboMax: ['Serie höchstens', x], spawnRate: ['Dosennachschub', u(' /s')], spawnMax: ['Dosen unterwegs', u('')],
  canSize: ['Bier je Dose', u('')], floatValue: ['Wert von Treibgut', u('')], pointMult: ['Alle Punkte', x], pfandMult: ['Pfand', x], buildCost: ['Baukosten', pct], warmQ: ['Punkte je warmem Bier', u('')], coldQ: ['Punkte je kaltem Bier', u('')], premiumQ: ['Punkte je Edelhell', u('')],
  beltSpeed: ['Bandtempo', u(' Zellen/s')], machineSpeed: ['Maschinentempo', pct], maltBatch: ['Malz je Lieferung', u('')], brewBatch: ['Bier je Malz', u('')], brewSpeed: ['Brautempo', pct], coolSpeed: ['Kühltempo', pct], hopsSpeed: ['Hopfenwachstum', pct], refineSpeed: ['Veredlungstempo', pct],
  funnelSpeed: ['Tempo der Trichterautomaten', pct], funnelMult: ['Trichter je Automat', x], packSize: ['Biere je Gebinde', (v) => n(Math.round(v))], storageCap: ['Platz in Kühltruhen', pct], djBonus: ['DJ-Bonus', pct], looCap: ['Klokapazität', pct], powerCap: ['Stromerzeugung', pct], powerUse: ['Stromverbrauch', pct],
  npcCount: ['Helfer aus der Crew', u('')], npcSpeed: ['Tempo der Helfer', u(' m/s')], npcCarry: ['Dosen je Helfergang', u('')], npcSize: ['Trichter je Helferdose', u('')], npcDrinkTime: ['Trinkdauer der Helfer', u(' s')],
  eventRate: ['Eventhäufigkeit', pct], syncMult: ['Synchron-Faktor', x], eventReward: ['Eventbelohnung', pct], wapoFine: ['Bußgeld', pct],
};
// Zeilen fürs Detailblatt: [Bezeichnung, jetzt, danach|null]
export function effectRows(node, levels, tree) {
  const lv = levels[node.id] || 0, a = computeStats(levels, tree).stats, b = lv < node.max ? computeStats({ ...levels, [node.id]: lv + 1 }, tree).stats : null, seen = new Set(), rows = [];
  for (const e of node.effects) {
    if (e.unlock) { rows.push([`${BUILDINGS[e.unlock]?.name || e.unlock}`, lv ? 'freigeschaltet' : 'gesperrt', lv ? null : 'baubar']); continue; }
    if (seen.has(e.stat) || !(e.stat in STATS)) continue; seen.add(e.stat); const [label, f] = T[e.stat] || [e.stat, u('')];
    rows.push([label, f(a[e.stat]), b && f(b[e.stat])]);
  }
  return rows;
}
// Der Spruch hinter der generierten Wirkungszeile.
export const quip = (node) => { const i = node.desc.indexOf('. '); return i > 0 ? node.desc.slice(i + 2) : ''; };
