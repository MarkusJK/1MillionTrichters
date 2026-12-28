// Gemeinsame Spieldaten für Server und Client. Einheit: 1 Rasterzelle = 1 m.
export const GOAL = 1_000_000;
export const TICK_HZ = 10;
export const MAX_PLAYERS = 8;
export const DECK_Y = 0;        // Oberkante Deck
export const WATER_Y = -0.7;    // Wasserspiegel

// Deck pro Akt: bebaubare Zellen x0<=x<x1, z0<=z<z1. Zeile z=0 ist reserviert (Bordgeräte).
// Die Kajüte steht auf z -8..0, x -5..5 und ist nicht begehbar.
export const CABIN = { x0: -5, x1: 5, z0: -8, z1: 0 };
export const ACTS = [
  { id: 1, name: 'Mirow', title: 'Leinen los', sub: 'Ein Hausboot, acht Mann, eine Palette Dosen.', goal: 2_200, deck: { x0: -5, x1: 5, z0: 0, z1: 8 } },
  { id: 2, name: 'Priepert', title: 'Das Floß', sub: 'Jemand hat ein Malzsilo mitgebracht.', goal: 12_500, deck: { x0: -10, x1: 10, z0: 0, z1: 18 } },
  { id: 3, name: 'Rechlin', title: 'Schwimmende Brauerei', sub: 'Das Ordnungsamt hat Fragen.', goal: 42_000, deck: { x0: -16, x1: 16, z0: 0, z1: 28 } },
  { id: 4, name: 'Müritz', title: 'Seefest', sub: 'Aus dem Urlaub ist ein Industriestandort geworden.', goal: 130_000, deck: { x0: -24, x1: 24, z0: 0, z1: 40 } },
  { id: 5, name: 'Mond über der Müritz', title: 'Orbit', sub: 'Der See war zu klein.', goal: GOAL, deck: { x0: -32, x1: 32, z0: 0, z1: 52 } },
];

// Bordgeräte an der Kajütenwand, Interaktion mit E in Reichweite.
export const FIXTURES = [
  { id: 'helm', name: 'Steuerrad', x: -4, z: 0.4 },
  { id: 'board', name: 'Bestzeiten', x: 0, z: 0.1 },
  { id: 'kiosk', name: 'Kiosk', x: -2.55, z: 0.3 },
  { id: 'pfandbox', name: 'Pfandkiste', x: 4, z: 0.5 },
];

// Dachterrasse der Kajüte und alles, was an Bord sonst noch Quatsch macht. y = Standhöhe, r = Trefferradius.
export const ROOF = { x0: -5.2, x1: 5.2, z0: -8.3, z1: 0.3, y: 2.75 };
export const GIMMICKS = [
  { id: 'leiter', name: 'Leiter', x: 1.28, y: 0, z: 0.5, r: 0.3 },
  { id: 'runter', name: 'Leiter', x: 1.28, y: ROOF.y, z: 0.3, r: 0.35 },
  { id: 'grill', name: 'Grill', x: -1.55, y: 0, z: 0.42, r: 0.4 },
  { id: 'horn', name: 'Nebelhorn', x: -4.5, y: ROOF.y, z: -0.2, r: 0.35 },
  { id: 'kuehlbox', name: 'Kühlbox', x: 0.9, y: ROOF.y, z: -3, r: 0.5 },
  { id: 'musik', name: 'Musikbox', x: -0.9, y: ROOF.y, z: -5.6, r: 0.45 },
  { id: 'angel', name: 'Angel', x: 1.4, y: ROOF.y, z: -8, r: 0.45 },
  { id: 'liege0', name: 'Liegestuhl', x: -3.4, y: ROOF.y, z: -1.4, r: 0.5, yaw: 0.15 },
  { id: 'liege1', name: 'Liegestuhl', x: -2.2, y: ROOF.y, z: -1.6, r: 0.5, yaw: -0.1 },
  { id: 'liege2', name: 'Liegestuhl', x: 3.2, y: ROOF.y, z: -1.5, r: 0.5, yaw: -0.35 },
  { id: 'liege3', name: 'Liegestuhl', x: 1.9, y: ROOF.y, z: -1.7, r: 0.5, yaw: 0.1 },
];
export const GRILL = { ready: 10, burnt: 20, gone: 45 };           // Sekunden auf dem Rost
export const BUFFS = { wurst: { name: 'Gute Grundlage', dur: 120, stat: 'handPoints', value: 1.15, text: '+15 % Handpunkte' }, ruhe: { name: 'Ausgeruht', dur: 180, stat: 'moveSpeed', value: 1.2, text: '+20 % Tempo' } };

export const CREW = [
  { id: 'erik', name: 'Erik', color: '#e4572e', perk: { stat: 'moveSpeed', op: 'mult', value: 1.1 }, perkText: '+10 % Lauftempo' },
  { id: 'sebastian', name: 'Sebastian', color: '#2e86ab', perk: { stat: 'carryCap', op: 'add', value: 1 }, perkText: '+1 Tragekapazität' },
  { id: 'max', name: 'Max', color: '#f6ae2d', perk: { stat: 'handTime', op: 'mult', value: 0.92 }, perkText: '8 % schneller trichtern' },
  { id: 'markus', name: 'Markus', color: '#3a7d44', perk: { stat: 'reach', op: 'mult', value: 1.25 }, perkText: '+25 % Reichweite' },
  { id: 'richard', name: 'Richard', color: '#c1121f', perk: { stat: 'handPoints', op: 'mult', value: 1.1 }, perkText: '+10 % Punkte pro Handtrichter' },
  { id: 'plinski', name: 'Plinski', color: '#7b2d8b', perk: { stat: 'handFoam', op: 'mult', value: 1.2 }, perkText: '+20 % Schaumtoleranz' },
  { id: 'franz', name: 'Franz', color: '#00a6a6', perk: { stat: 'swimSpeed', op: 'mult', value: 1.4 }, perkText: '+40 % Schwimmtempo' },
  { id: 'paul', name: 'Paul', color: '#ff8fab', perk: { stat: 'pickRadius', op: 'add', value: 0.6 }, perkText: 'Sammelt im Umkreis mit' },
];

// Fördergüter. Jedes Item trägt n (Anzahl Bier, bzw. Dosen bei empty) und optional q (Punktefaktor).
export const ITEMS = {
  malt: { name: 'Malz', color: '#d9a441' },
  hops: { name: 'Hopfen', color: '#6fae3a' },
  warm: { name: 'Warmes Bier', color: '#c96f1e', stat: 'warmQ' },
  cold: { name: 'Fassbier', color: '#f5b700', stat: 'coldQ' },
  export: { name: 'Export aus der Dose', color: '#3f7fbf', stat: 'exportQ' },
  premium: { name: 'Edelhell', color: '#ffe08a', stat: 'premiumQ' },
  radler: { name: 'Radler', color: '#ffd23f', stat: 'radlerQ' },
  bock: { name: 'Seebock', color: '#7a2e12', stat: 'bockQ' },
  kosmos: { name: 'Kosmisch Export', color: '#b388eb', stat: 'kosmosQ' },
  empty: { name: 'Leergut', color: '#b8c4cc' },
  dose: { name: 'Neue Dosen', color: '#dfe7ea' },
  treber: { name: 'Treber', color: '#8a6b3d' },
  limo: { name: 'Zitronenlimo', color: '#f7f06d' },
};
// Alles Trinkbare, aufsteigend nach Wert. Reihenfolge gilt auch für Menüs.
export const DRINKS = ['warm', 'cold', 'export', 'radler', 'premium', 'bock', 'kosmos'];
export const ITEM_KINDS = Object.keys(ITEMS);

// Richtung r: 0=+z, 1=+x, 2=-z, 3=-x (Vorderseite = Ausgang).
export const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// (x,z) eines Gebäudes ist immer die Zelle mit kleinstem x und z.
// in: {kind: Stück je Vorgang}; anyOf: eine der Sorten; out: Sorte; out2: Nebenprodukt; time: Sekunden je Vorgang.
// Alle Gebäude kosten Pfand: cost * growth^gebaute * stat(buildCost). loo/power: Bedarf (-x = liefert).
// Freischaltung im Kiosk (shared/shop.js), zusätzlich gilt act.
const BEER = ['warm', 'cold', 'export', 'radler', 'premium', 'bock'];
export const BUILDINGS = {
  belt:      { name: 'Förderband', size: 1, cost: 0.5, growth: 1, act: 2, desc: 'Schiebt alles in Pfeilrichtung.' },
  splitter:  { name: 'Verteiler', size: 1, cost: 5, growth: 1.03, act: 2, desc: 'Verteilt reihum nach vorn, links und rechts.' },
  filter:    { name: 'Sortierer', size: 1, cost: 8, growth: 1.03, act: 2, filter: true, desc: 'Eingestellte Ware geht geradeaus, alles andere zur Seite. E wechselt die Ware.' },
  tunnel:    { name: 'Unterdeck-Tunnel', size: 1, cost: 8, growth: 1.03, act: 2, desc: 'Paarweise setzen, gleiche Richtung, bis 5 Zellen Abstand.' },
  malt:      { name: 'Malzsilo', size: 2, out: 'malt', time: 3.8, cost: 12, growth: 1.33, act: 2, power: 1, desc: 'Liefert Malz.' },
  kettle:    { name: 'Braukessel', size: 2, in: { malt: 1 }, out: 'warm', out2: 'treber', time: 6, cost: 20, growth: 1.5, act: 2, power: 2, desc: 'Malz rein, warmes Bier raus. Ab Akt 3 fällt Treber an, hinten raus. Bleibt er liegen, braut der Kessel nur halb so schnell.' },
  cooler:    { name: 'Durchlaufkühler', size: 2, in: { warm: 1 }, out: 'cold', time: 2.9, cost: 30, growth: 1.5, act: 2, power: 3, desc: 'Aus warm wird Fassbier. Doppelte Punkte.' },
  funnelbot: { name: 'Trichterautomat', size: 2, anyOf: BEER, out: 'empty', time: 2.6, cost: 28, growth: 1.7, act: 2, loo: 2, power: 2, funnel: 1, desc: 'Trichtert selbstständig. Gibt Leergut aus.' },
  pfand:     { name: 'Pfandautomat', size: 2, in: { empty: 1 }, time: 1.5, cost: 30, growth: 1.65, act: 2, power: 1, desc: 'Leergut wird zu Pfand.' },
  storage:   { name: 'Lagerkiste', size: 2, cost: 20, growth: 1.08, act: 2, cap: 40, power: 0, desc: 'Lagert jede Ware, eine Sorte zur Zeit. Vorrat für den nächsten Durst.' },
  presse:    { name: 'Dosenpresse', size: 2, in: { empty: 1 }, out: 'dose', time: 1.5, cost: 12, growth: 1.25, act: 2, power: 2, desc: 'Leergut wird zu neuen Dosen. Pfand gibt es dafür keins.' },
  filler:    { name: 'Dosenfüller', size: 2, in: { cold: 3, dose: 1 }, out: 'export', time: 3, cost: 15, growth: 1.25, act: 2, power: 3, desc: 'Fassbier und neue Dosen werden Export. Eine Dose reicht für drei Bier.' },
  loo:       { name: 'Dixi-Klo', size: 1, cost: 25, growth: 1.12, act: 3, loo: -3, desc: 'Ohne Klo keine Leistung.' },
  solar:     { name: 'Solardeck', size: 2, cost: 120, growth: 1.15, act: 3, power: -12, desc: 'Strom. Zu wenig Strom bremst alles.' },
  grill:     { name: 'Wurstbude', size: 2, in: { treber: 2 }, time: 2, cost: 150, growth: 1.35, act: 3, power: 2, wurst: 1, desc: 'Verwertet Treber zu Wurst. Je satter die Mannschaft, desto mehr Trichter bringt jede Maschine, bis +50 %.' },
  hops:      { name: 'Hopfengarten', size: 2, out: 'hops', time: 7, cost: 100, growth: 1.25, act: 3, power: 1, desc: 'Liefert Hopfen.' },
  refiner:   { name: 'Veredler', size: 2, in: { cold: 1, hops: 1 }, out: 'premium', time: 5, cost: 200, growth: 1.3, act: 3, power: 3, desc: 'Fassbier und Hopfen werden Edelhell.' },
  packer:    { name: 'Fassabfüller', size: 2, anyOf: [...BEER, 'kosmos'], out: 'same', time: 1, cost: 80, growth: 1.15, act: 3, power: 2, desc: 'Fasst mehrere Biere einer Sorte zu einem Gebinde zusammen. Entlastet die Bänder.' },
  versand:   { name: 'Versandsteg', size: 3, act: 3, cost: 500, growth: 1.5, power: 2, time: 0.25, desc: 'Nimmt an, was der laufende Auftrag verlangt. Ohne Auftrag bleibt er zu.' },
  limo:      { name: 'Zitronenpresse', size: 2, out: 'limo', time: 3, cost: 250, growth: 1.25, act: 4, power: 2, desc: 'Liefert Zitronenlimo.' },
  mixer:     { name: 'Radlermischer', size: 2, in: { cold: 1, limo: 1 }, out: 'radler', time: 2.5, cost: 500, growth: 1.3, act: 4, power: 4, sum: true, desc: 'Fassbier plus Limo. Die Menge verdoppelt sich, der Ruf leidet.' },
  bocktank:  { name: 'Lagertank', size: 3, in: { warm: 2, malt: 1 }, out: 'bock', time: 12, cost: 1600, growth: 1.3, act: 4, power: 4, sum: true, desc: 'Warmes Bier und Extramalz reifen zu Seebock. Dauert, lohnt sich.' },
  megafunnel:{ name: 'Megatrichter', size: 3, anyOf: BEER, out: 'empty', time: 1, cost: 2800, growth: 1.4, act: 4, loo: 24, power: 20, funnel: 2, desc: 'Schluckt ganze Gebinde und verdoppelt sie auf dem Zähler.' },
  dj:        { name: 'DJ-Pult', size: 2, cost: 3000, growth: 1.8, act: 4, power: 20, radius: 6, desc: 'Maschinen im Umkreis arbeiten schneller.' },
  sudhaus:   { name: 'Großsudhaus', size: 4, in: { malt: 3 }, out: 'cold', out2: 'treber', time: 3.6, cost: 11000, growth: 1.35, act: 5, power: 25, batch: 3, desc: 'Braut und kühlt in einem Zug, dreifacher Sud.' },
  dom:       { name: 'Gärdom', size: 4, in: { premium: 1, radler: 1, bock: 1 }, out: 'kosmos', time: 4, cost: 11000, growth: 1.6, act: 5, power: 40, sum: true, desc: 'Edelhell, Radler und Seebock verschmelzen zu Kosmisch Export.' },
  moonfunnel:{ name: 'Mondtrichter', size: 4, anyOf: ['kosmos'], time: 0.5, cost: 11000, growth: 1.6, act: 5, loo: 60, power: 40, funnel: 4, desc: 'Vierfache Zählung. Nur Kosmisch Export, kein Leergut zurück.' },
};
for (const k in BUILDINGS) BUILDINGS[k].currency = 'pfand';
// Wechselnder Durst ab Akt 4: eine Sorte zählt mehr. next wird angekündigt, damit man Lager und Weichen vorbereiten kann.
export const THIRST = { act: 4, dur: 300, warn: 90, funnel: 1.3, points: 2.5 };
// Wurst: Sättigung 0..1 aus Treberverbrauch der Buden je Trichtermaschine
export const WURST = { act: 3, max: 0.5, treberBuffer: 20, slow: 0.5 };
// Ausbaustufen (Mk 1-3) für alle Maschinen mit time/Strom außer Bändern. Index = Stufe-1. Preis = aktueller Neupreis * up.
export const MK = { speed: [1, 1.5, 2.2], need: [1, 1.3, 1.7], up: [0, 3, 8], unlock: [null, 'mk2', 'mk3'] };
export const canUpgrade = (b) => !!BUILDINGS[b].time;
// Lieferaufträge ab Akt 3
export const ORDERS = { act: 3, offers: 3, refresh: 240, kinds: ['cold', 'export', 'premium', 'radler', 'bock', 'hops', 'treber', 'empty'] };
export const BUILDING_IDS = Object.keys(BUILDINGS);
export const BASE_LOO = 4;      // der See
export const BASE_POWER = 24;   // Bordgenerator

export const EVENTS = {
  sync:   { name: 'Synchrontrichtern', dur: 25, text: 'Alle gleichzeitig ansetzen!' },
  richard:{ name: 'Dosenbier saufn!', dur: 30, text: 'Dosenregen und doppelte Handpunkte.' },
  wapo:   { name: 'Wasserschutzpolizei', dur: 18, text: 'Nicht trichtern, unauffällig bleiben!' },
  wespen: { name: 'Wespenalarm', dur: 40, text: 'Eine Maschine ist blockiert. Hingehen und E drücken.' },
};
export const footprint = (b, x, z) => { const s = BUILDINGS[b].size, o = []; for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) o.push([x + i, z + j]); return o; };
// Zelle direkt vor dem Ausgang. Ausgang sitzt bei size s auf Index floor((s-1)/2) der Vorderkante.
export function outCell(b, x, z, r) {
  const s = BUILDINGS[b].size, m = Math.floor((s - 1) / 2);
  return [[x + m, z + s], [x + s, z + m], [x + m, z - 1], [x - 1, z + m]][r];
}
// Zweiter Ausgang (out2): gleiche Spalte an der Rückseite.
export const outCell2 = (b, x, z, r) => outCell(b, x, z, (r + 2) % 4);
// Neupreis bei `count` vorhandenen Gebäuden. Unter 10 auf Zehntel, sonst aufgerundet. Gilt für Server und Client.
export const buildPrice = (b, count, mult = 1) => { const v = BUILDINGS[b].cost * BUILDINGS[b].growth ** count * mult; return v < 10 ? Math.ceil(v * 10 - 1e-6) / 10 : Math.ceil(v - 1e-6); };
export const fmt = (v) => { v = Math.floor(v || 0); if (v < 1e6) return v.toLocaleString('de-DE'); const u = [[1e12, ' Bio.'], [1e9, ' Mrd.'], [1e6, ' Mio.']].find(([k]) => v >= k); return (v / u[0]).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + u[1]; };

// Werkzeuge in Leistenreihenfolge (Tasten 1-9). Freischaltung über den Kiosk: unlock 'tool:<id>'. hand hat jeder.
// use: 'click' | 'hold' | 'aim' (halten, zielen, loslassen)
export const TOOLS = [
  { id: 'hand', name: 'Hand', use: 'hold', alt: null, desc: 'Eine Dose pro Griff.' },
  { id: 'kescher', name: 'Kescher', use: 'click', alt: null, desc: 'Ein Schwung holt alles im Umkreis, auch im Wasser.' },
  { id: 'sauger', name: 'Dosensauger', use: 'hold', alt: 'Auspusten', desc: 'Saugt Dosen in den Kanister. Rechtsklick pustet sie in Maschinen und Kisten.' },
  { id: 'zange', name: 'Rohrzange', use: 'click', alt: null, desc: 'Maschine anhauen: läuft kurz schneller. Hilft auch gegen Wespen.' },
  { id: 'megafon', name: 'Megafon', use: 'click', alt: null, desc: 'Dosenbier saufn! Alle Helfer arbeiten schneller, Mitspieler in der Nähe trichtern schneller.' },
  { id: 'pistole', name: 'Zapfpistole', use: 'hold', alt: null, desc: 'Schießt getragenes Bier auf Distanz in Mitspieler, Helfer und Trichtermaschinen.' },
  { id: 'harpune', name: 'Harpunennetz', use: 'aim', alt: null, desc: 'Holt einen ganzen Schwarm aus dem See.' },
  { id: 'boje', name: 'Magnetboje', use: 'aim', alt: null, desc: 'Zieht alle Dosen im Umkreis an einen Punkt. Danach: Harpune.' },
  { id: 'drohne', name: 'Trichterdrohne', use: 'aim', alt: 'Zurückrufen', desc: 'Sammelt selbstständig im markierten Gebiet und bringt Dosen zu dir.' },
];
