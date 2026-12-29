import { computeStats, STATS } from '../../../shared/stats.js';
import { BUILDINGS, TOOLS } from '../../../shared/defs.js';
import { SHOP } from '../../../shared/shop.js';
const n = (v, d = 2) => (Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Mio.' : v.toLocaleString('de-DE', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? Math.min(d, 1) : d }));
const u = (unit) => (v) => n(v) + unit, pct = (v) => n(v * 100, 1) + ' %', x = (v) => '×' + n(v);
const T = {
  moveSpeed: ['Lauftempo', u(' m/s')], swimSpeed: ['Schwimmtempo', u(' m/s')], jump: ['Sprungkraft', u('')], reach: ['Reichweite', u(' m')], carryCap: ['Tragekapazität', u('')], pickRadius: ['Sammelradius', u(' m')],
  suckRange: ['Saugweite', u(' m')], suckRate: ['Saugleistung', u(' Dosen/s')], handSize: ['Trichter je Bier', u('')], gulpCans: ['Dosen je Ansetzen', u('')], handTime: ['Trichterdauer', pct], drinkWalk: ['Tempo beim Trichtern', pct], handLuck: ['Glückstrichter', pct], handFoam: ['Schaumtoleranz', pct],
  handPoints: ['Punkte von Hand', x], handSeconds: ['Automatenzeit je sauberem Trichter', u(' s')], comboStep: ['Bonus je Serientreffer', pct], comboMax: ['Serie höchstens', x], spawnRate: ['Dosennachschub', u(' /s')], spawnMax: ['Dosen unterwegs', u('')],
  canSize: ['Bier je Dose', u('')], floatValue: ['Wert von Treibgut', u('')], pointMult: ['Alle Punkte', x], pfandMult: ['Pfand', x], buildCost: ['Baukosten', pct], warmQ: ['Punkte je warmem Bier', u('')], coldQ: ['Punkte je Fassbier', u('')], premiumQ: ['Punkte je Edelhell', u('')],
  beltSpeed: ['Bandtempo', u(' Zellen/s')], machineSpeed: ['Maschinentempo', pct], maltBatch: ['Malz je Lieferung', u('')], brewBatch: ['Bier je Malz', u('')], brewSpeed: ['Brautempo', pct], coolSpeed: ['Kühltempo', pct], hopsSpeed: ['Hopfenwachstum', pct], refineSpeed: ['Veredlungstempo', pct],
  funnelSpeed: ['Tempo der Trichterautomaten', pct], funnelMult: ['Trichter je Automat', x], packSize: ['Biere je Gebinde', (v) => n(Math.round(v))], storageCap: ['Platz in Lagerkisten', pct], djBonus: ['DJ-Bonus', pct], looCap: ['Klokapazität', pct], powerCap: ['Stromerzeugung', pct], powerUse: ['Stromverbrauch', pct],
  korbCap: ['Platz im Dosenkorb', pct], korbCatch: ['Fangradius der Körbe', u(' m extra')], netRadius: ['Fangradius', u(' m')], netReach: ['Reichweite', u(' m')], netCd: ['Pause je Schwung', u(' s')], suckTank: ['Kanister', (v) => n(Math.floor(v)) + ' Plätze'],
  megaBoost: ['Helfertempo', x], megaDur: ['Wirkt', u(' s')], megaCd: ['Pause', u(' s')], megaHand: ['Trichterdauer daneben', pct], gunRate: ['Schüsse', u(' /s')], gunRange: ['Schussweite', u(' m')], gunMult: ['Trichter je Schuss', x], harpRange: ['Wurfweite', u(' m')], harpRadius: ['Fangradius', u(' m')], harpCd: ['Pause', u(' s')],
  buoyRange: ['Wurfweite', u(' m')], buoyRadius: ['Zieht im Umkreis', u(' m')], buoyDur: ['Bleibt', u(' s')], buoyCd: ['Pause', u(' s')], droneCount: ['Drohnen', u('')], droneRange: ['Einsatzweite', u(' m')], droneRadius: ['Sammelgebiet', u(' m')], droneCarry: ['Dosen je Flug', u('')], droneSpeed: ['Flugtempo', u(' m/s')],
  dual: ['Trichter gleichzeitig', u('')], exportQ: ['Punkte je Export', u('')], radlerQ: ['Punkte je Radler', u('')], bockQ: ['Punkte je Seebock', u('')], kosmosQ: ['Punkte je Kosmisch', u('')], wurstMax: ['Wurstbonus höchstens', pct], thirstMult: ['Durstbonus', x], canSpeed: ['Tempo Dosenlinie', pct], mixSpeed: ['Tempo Limo und Radler', pct], bockSpeed: ['Reifetempo Seebock', pct], domSpeed: ['Tempo Gärdom', pct],
  npcCount: ['Helfer aus der Crew', u('')], npcSpeed: ['Tempo der Helfer', u(' m/s')], npcCarry: ['Dosen je Helfergang', u('')], npcSize: ['Trichter je Helferdose', u('')], npcDrinkTime: ['Trinkdauer der Helfer', u(' s')],
  eventRate: ['Eventhäufigkeit', pct], syncMult: ['Synchron-Faktor', x], eventReward: ['Eventbelohnung', pct], wapoFine: ['Bußgeld', pct],
};
// Zeilen fürs Detailblatt: [Bezeichnung, jetzt, danach|null]
// Grundwerte eines Werkzeugs, damit Stufe 1 am Kiosk schon etwas verspricht
const TOOL_BASE = { kescher: ['netRadius', 'netReach'], sauger: ['suckRate', 'suckTank', 'suckRange'], megafon: ['megaBoost', 'megaDur', 'megaCd'], pistole: ['gunRate', 'gunMult', 'gunRange'], harpune: ['harpRadius', 'harpRange', 'harpCd'], boje: ['buoyRadius', 'buoyDur'], drohne: ['droneCount', 'droneCarry', 'droneRadius'] };
/** [Bezeichnung, jetzt, danach|null] für Kioskware mit Stufen. levels = {...levels, ...shop} */
export function shopRows(it, levels, tree) {
  if (it.cat === 'machine') return []; const nodes = [...tree, ...SHOP], l = levels[it.id] || 0, a = computeStats(levels, nodes).stats, b = l < it.max ? computeStats({ ...levels, [it.id]: l + 1 }, nodes).stats : null;
  const stats = it.tool ? [...new Set([...(TOOL_BASE[it.tool] || []), ...it.effects.filter((e) => e.stat).map((e) => e.stat)])] : [...new Set(it.effects.map((e) => e.stat))];
  return stats.map((s) => { const [label, f] = T[s] || [s, u('')], now = f(a[s]), nx = b && f(b[s]); return it.tool && !l ? [label, nx || now, null] : [label, now, nx !== now ? nx : null]; });
}
export const unlockName = (k) => (k.startsWith('tool:') ? TOOLS.find((t) => t.id === k.slice(5))?.name : BUILDINGS[k]?.name) || k;
export function effectRows(node, levels, tree) {
  const lv = levels[node.id] || 0, a = computeStats(levels, tree = [...tree, ...SHOP]).stats, b = lv < node.max ? computeStats({ ...levels, [node.id]: lv + 1 }, tree).stats : null, seen = new Set(), rows = [];
  for (const e of node.effects) {
    if (e.unlock) { rows.push([unlockName(e.unlock), lv ? 'freigeschaltet' : 'gesperrt', lv ? null : 'baubar']); continue; }
    if (seen.has(e.stat) || !(e.stat in STATS)) continue; seen.add(e.stat); const [label, f] = T[e.stat] || [e.stat, u('')];
    rows.push([label, f(a[e.stat]), b && f(b[e.stat])]);
  }
  return rows;
}
// Der Spruch hinter der generierten Wirkungszeile.
export const quip = (node) => { const i = node.desc.indexOf('. '); return i > 0 ? node.desc.slice(i + 2) : ''; };
