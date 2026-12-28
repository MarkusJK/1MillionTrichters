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
  { id: 1, name: 'Mirow', title: 'Leinen los', sub: 'Ein Hausboot, acht Mann, eine Palette Dosen.', goal: 2_500, deck: { x0: -5, x1: 5, z0: 0, z1: 8 } },
  { id: 2, name: 'Priepert', title: 'Das Floß', sub: 'Jemand hat ein Malzsilo mitgebracht.', goal: 15_000, deck: { x0: -10, x1: 10, z0: 0, z1: 18 } },
  { id: 3, name: 'Rechlin', title: 'Schwimmende Brauerei', sub: 'Das Ordnungsamt hat Fragen.', goal: 48_000, deck: { x0: -16, x1: 16, z0: 0, z1: 28 } },
  { id: 4, name: 'Müritz', title: 'Seefest', sub: 'Aus dem Urlaub ist ein Industriestandort geworden.', goal: 150_000, deck: { x0: -24, x1: 24, z0: 0, z1: 40 } },
  { id: 5, name: 'Mond über der Müritz', title: 'Orbit', sub: 'Der See war zu klein.', goal: GOAL, deck: { x0: -32, x1: 32, z0: 0, z1: 52 } },
];

// Bordgeräte an der Kajütenwand, Interaktion mit E in Reichweite.
export const FIXTURES = [
  { id: 'helm', name: 'Steuerrad', x: -4, z: 0.4 },
  { id: 'board', name: 'Bestzeiten', x: 0, z: 0.1 },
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
  warm: { name: 'Warmes Bier', color: '#c96f1e', q: 0.5 },
  cold: { name: 'Kaltes Bier', color: '#f5b700', q: 1 },
  premium: { name: 'Seenplatte Edelhell', color: '#ffe08a', q: 3 },
  empty: { name: 'Leergut', color: '#b8c4cc' },
};
export const ITEM_KINDS = Object.keys(ITEMS);

// Richtung r: 0=+z, 1=+x, 2=-z, 3=-x (Vorderseite = Ausgang).
export const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

// (x,z) eines Gebäudes ist immer die Zelle mit kleinstem x und z.
// in: {kind: Stück je Vorgang}; anyOf: eine der Sorten; out: Sorte; time: Sekunden je Vorgang.
// cost in currency ('points'|'pfand'), Preis = cost * growth^gebaute * stat(buildCost). loo/power: Bedarf (-x = liefert).
export const BUILDINGS = {
  belt:      { name: 'Förderband', size: 1, cost: 4, growth: 1, currency: 'points', act: 2, desc: 'Schiebt alles in Pfeilrichtung.' },
  splitter:  { name: 'Verteiler', size: 1, cost: 40, growth: 1.05, currency: 'points', act: 2, desc: 'Verteilt reihum nach vorn, links und rechts.' },
  tunnel:    { name: 'Unterdeck-Tunnel', size: 1, cost: 60, growth: 1.05, currency: 'points', act: 2, desc: 'Paarweise setzen, gleiche Richtung, bis 5 Zellen Abstand.' },
  malt:      { name: 'Malzsilo', size: 2, out: 'malt', time: 2.4, cost: 40, growth: 1.32, currency: 'points', act: 2, power: 1, desc: 'Liefert Malz.' },
  kettle:    { name: 'Braukessel', size: 2, in: { malt: 1 }, out: 'warm', time: 3.2, cost: 75, growth: 1.36, currency: 'points', act: 2, power: 2, desc: 'Malz rein, warmes Bier raus.' },
  funnelbot: { name: 'Trichterautomat', size: 2, anyOf: ['warm', 'cold', 'premium'], out: 'empty', time: 2.6, cost: 120, growth: 1.42, currency: 'points', act: 2, loo: 2, power: 2, funnel: 1, desc: 'Trichtert selbstständig. Gibt Leergut aus.' },
  storage:   { name: 'Kühltruhe', size: 2, cost: 120, growth: 1.1, currency: 'points', act: 2, cap: 40, power: 1, desc: 'Puffer. Spieler können entnehmen und einlagern.' },
  pfand:     { name: 'Pfandautomat', size: 2, in: { empty: 1 }, time: 1.5, cost: 150, growth: 1.42, currency: 'points', act: 2, power: 1, desc: 'Leergut wird zu Pfand.' },
  cooler:    { name: 'Durchlaufkühler', size: 2, in: { warm: 1 }, out: 'cold', time: 2.5, cost: 40, growth: 1.32, currency: 'pfand', act: 2, power: 3, desc: 'Kaltes Bier bringt doppelte Punkte.' },
  loo:       { name: 'Dixi-Klo', size: 1, cost: 25, growth: 1.15, currency: 'pfand', act: 3, loo: -3, desc: 'Ohne Klo keine Leistung.' },
  hops:      { name: 'Hopfengarten', size: 2, out: 'hops', time: 7, cost: 1500, growth: 1.3, currency: 'points', act: 3, power: 1, desc: 'Liefert Hopfen für Edelhell.' },
  refiner:   { name: 'Veredler', size: 2, in: { cold: 1, hops: 1 }, out: 'premium', time: 5, cost: 400, growth: 1.5, currency: 'pfand', act: 3, power: 3, desc: 'Kaltes Bier und Hopfen werden Edelhell. Dreifache Punkte.' },
  packer:    { name: 'Fassabfüller', size: 2, anyOf: ['warm', 'cold', 'premium'], out: 'same', time: 1, cost: 150, growth: 1.15, currency: 'pfand', act: 3, power: 2, desc: 'Fasst mehrere Biere zu einem Gebinde zusammen. Entlastet die Bänder.' },
  solar:     { name: 'Solardeck', size: 2, cost: 150, growth: 1.2, currency: 'pfand', act: 3, power: -12, desc: 'Strom. Zu wenig Strom bremst alles.' },
  versand:   { name: 'Versandsteg', size: 3, act: 3, cost: 4000, growth: 1.6, currency: 'points', power: 2, time: 0.25, desc: 'Nimmt an, was der laufende Auftrag verlangt. Ohne Auftrag bleibt er zu.' },
  dj:        { name: 'DJ-Pult', size: 2, cost: 2500, growth: 1.8, currency: 'pfand', act: 4, power: 20, radius: 6, desc: 'Maschinen im Umkreis arbeiten schneller.' },
  megafunnel:{ name: 'Megatrichter', size: 3, anyOf: ['warm', 'cold', 'premium'], out: 'empty', time: 1, cost: 35000, growth: 1.4, currency: 'points', act: 4, loo: 24, power: 20, funnel: 2, desc: 'Schluckt ganze Gebinde und verdoppelt sie auf dem Zähler.' },
  pipeline:  { name: 'Bierpipeline', size: 3, in: { malt: 2, hops: 1 }, out: 'premium', time: 2, cost: 6000, growth: 1.3, currency: 'pfand', act: 5, power: 20, batch: 1.25, desc: 'Vom Halm bis zum Edelhell in einem Rohr.' },
  moonfunnel:{ name: 'Mondtrichter', size: 4, anyOf: ['premium'], time: 0.5, cost: 7e5, growth: 1.5, currency: 'points', act: 5, loo: 60, power: 40, funnel: 3, desc: 'Dreifache Zählung, aber kein Leergut zurück. Nur Edelhell.' },
};
// Ausbaustufen (Mk 1-3) für alle Maschinen mit time/Strom außer Bändern. Index = Stufe-1. Preis = aktueller Neupreis * up.
export const MK = { speed: [1, 1.6, 2.5], need: [1, 1.3, 1.7], up: [0, 1.5, 3], unlock: [null, 'mk2', 'mk3'] };
export const canUpgrade = (b) => !!BUILDINGS[b].time;
// Lieferaufträge ab Akt 3
export const ORDERS = { act: 3, offers: 3, refresh: 240, kinds: ['cold', 'premium', 'hops', 'empty'] };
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
export const fmt = (v) => { v = Math.floor(v || 0); if (v < 1e6) return v.toLocaleString('de-DE'); const u = [[1e12, ' Bio.'], [1e9, ' Mrd.'], [1e6, ' Mio.']].find(([k]) => v >= k); return (v / u[0]).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + u[1]; };
