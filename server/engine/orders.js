// Lieferaufträge: Mengen aus dem gemessenen Durchsatz, Belohnung am Wert der Ware beim Trichtern.
import { BUILDINGS, DRINKS, ITEMS, ORDERS } from '../../shared/defs.js';

const PFAND = 0.25;
const MINUTES = [3, 6];        // so lange braucht die Linie, wenn sie alles abgibt
const SLACK = 2.2;             // Frist = Lieferdauer × SLACK + Umbauzeit
const SETUP = 60;
const BONUS = [1.6, 2.4];      // Belohnung gegenüber Selbertrichtern
const MIN_FLOW = 1;            // Einheiten je Minute, darunter gilt eine Sorte als nicht produziert
const NAMES = [
  'Campingplatz Süd', 'Feuerwehrfest Rechlin', 'Angelverein Mirow', 'Kanuverleih am Steg', 'Hochzeit in Priepert', 'Kegelklub Müritz', 'Hafenkneipe', 'Junggesellenabschied Boot 7',
  'Dorffest, dritter Tag', 'Schleusenwärter, privat', 'Kleingartenanlage Seeblick', 'Shantychor auf Tour', 'Tretbootflotte Nord', 'Vatertag, Nachzügler',
];
const ORBIT = ['Mondbasis, Kantine', 'Raumstation, Spätschicht', 'Satellitenmontage GmbH', 'Krater 12, Stammtisch'];

const round2 = (v) => { if (v < 10) return Math.max(1, Math.round(v)); const e = 10 ** (Math.floor(Math.log10(v)) - 1); return Math.round(v / e) * e; };

/**
 * @param o {act, flow:{kind:[proMin erzeugt, verbraucht]}, peak:{kind:jüngste Spitze proMin}, base Stats, unlock, rnd, id(), funnel: Trichter je Bier inkl. Multiplikator, value: Punkte je Bier im Schnitt}
 */
export function makeOffers({ act, flow, peak, base, unlock, rnd, id, funnel, value }) {
  // Spitze statt Momentwert: ohne Auftrag ist der Steg zu und eine reine Lieferlinie steht
  const made = (k) => peak[k], beer = Math.max(...DRINKS.map(made), 20 * 4 ** (act - ORDERS.act));
  const can = { cold: true, empty: true }; // Dosen und Leergut gibt es immer, den Rest nur mit Bauplan
  for (const b in BUILDINGS) if (unlock.has(b)) for (const k of [BUILDINGS[b].out, BUILDINGS[b].out2]) if (k) can[k] = true;
  // Schätzwerte für Sorten, die gerade keiner herstellt: ein ordentlicher Anfang, keine Großanlage
  const guess = { cold: beer * 0.5, export: beer * 0.3, premium: beer * 0.25, radler: beer * 0.3, bock: beer * 0.15, empty: beer * 0.5, treber: (beer * 0.4) / base.brewBatch, hops: 25 * base.hopsSpeed * base.machineSpeed };
  const perHop = flow.premium[0] > MIN_FLOW && flow.hops[1] > MIN_FLOW ? flow.premium[0] / flow.hops[1] : base.maltBatch * base.brewBatch;
  const q = { empty: 0, hops: perHop * Math.max(0.5, base.premiumQ - base.coldQ) };
  for (const k of ORDERS.kinds) if (ITEMS[k].stat) q[k] = base[ITEMS[k].stat];
  const now = ORDERS.kinds.filter((k) => can[k] && made(k) >= MIN_FLOW);
  const take = (a) => a[Math.floor(rnd() * a.length)], names = [...NAMES, ...(act >= 5 ? ORBIT : [])], kinds = [], out = [];
  for (let i = 0; i < ORDERS.offers; i++) {
    // Das erste Angebot geht immer mit dem, was schon läuft. Danach möglichst andere Sorten.
    const fresh = ORDERS.kinds.filter((k) => can[k] && !kinds.includes(k));
    const kind = i === 0 && now.length ? take(now) : take(fresh.length ? fresh : ORDERS.kinds.filter((k) => can[k])); kinds.push(kind);
    const real = made(kind) >= MIN_FLOW, min = MINUTES[0] + rnd() * (MINUTES[1] - MINUTES[0]);
    const n = Math.max(5, round2((real ? made(kind) : guess[kind]) * min));
    const bonus = BONUS[0] + (BONUS[1] - BONUS[0]) * Math.min(1, ((min - MINUTES[0]) / (MINUTES[1] - MINUTES[0])) * 0.6 + rnd() * 0.4);
    // Treber steht für die Wurst, die daraus geworden wäre: bis zu wurstMax mehr auf jedes damit gedeckte Bier
    const worth = kind === 'treber' ? base.wurstMax * base.brewBatch * value : q[kind] * base.pointMult * funnel;
    const points = round2(n * worth * bonus), pfand = kind === 'hops' || kind === 'treber' ? 0 : round2(n * PFAND * base.pfandMult * bonus);
    out.push({
      id: id(), name: names.splice(Math.floor(rnd() * names.length), 1)[0], kind, n, sec: Math.round((min * 60 * SLACK + SETUP) / 10) * 10,
      reward: { points: worth ? points : 0, pfand, legends: min > 4.5 ? 1 : 0 },
    });
  }
  return out;
}
