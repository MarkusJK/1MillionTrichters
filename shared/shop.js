// Kiosk: alles, was man haben kann. Bezahlt wird mit Pfand. Gleiche Form wie Skilltree-Knoten, damit computeStats beides liest.
// {id,cat:'tool'|'gear'|'machine',name,icon,act,cost,growth,max,req:[shop-ids],effects:[{unlock}|{stat,op,value}],desc}
// Bei max>1 gelten effects je Stufe; unlock wirkt ab Stufe 1. perLevel: optionale Effekte erst ab Stufe 2 (in effects mit from:2).
import { BUILDINGS, FREE, TIERS, TOOLS } from './defs.js';
export const SHOP_CATS = [
  { id: 'tool', name: 'Werkzeug', desc: 'Gehört in die Hand.' },
  { id: 'gear', name: 'Ausrüstung', desc: 'Trägt man, wirkt immer.' },
  { id: 'machine', name: 'Maschinen', desc: 'Baupläne. Aufgestellt wird mit B.' },
  { id: 'tier', name: 'Ausbaustufen', desc: 'Bessere Bauteile für dieselbe Aufgabe. Getauscht wird mit U.' },
];
const T = (id, act, cost, max, growth, up) => { const t = TOOLS.find((x) => x.id === id); return { id: 'w_' + id, cat: 'tool', tool: id, name: t.name, icon: 'tool:' + id, act, cost, growth, max, req: [], effects: [{ unlock: 'tool:' + id }, ...up.map(([stat, op, value]) => ({ stat, op, value, from: 2 }))], desc: t.desc }; };
const G = (id, name, act, cost, max, growth, eff, desc, req = []) => ({ id: 'g_' + id, cat: 'gear', name, icon: 'gear:' + id, act, cost, growth, max, req, effects: eff.map(([stat, op, value]) => ({ stat, op, value })), desc });
const M = (b, cost, req = []) => ({ id: 'b_' + b, cat: 'machine', b, name: BUILDINGS[b].name, icon: 'b:' + b, act: BUILDINGS[b].act, cost, growth: 1, max: 1, req: req.map((x) => 'b_' + x), effects: [{ unlock: b }], desc: BUILDINGS[b].desc });
const UCOST = { 2: 270, 3: 3960, 4: 17100, 5: 32400 }; // Grundpreis je Akt der Stufe
const UF = { korb: 0.5, belt: 0.5, pfand: 0.6, hops: 0.5, refiner: 0.6, presse: 0.4, filler: 0.4, grill: 0.4, packer: 0.4, solar: 0.5, loo: 0.4, limo: 0.4, mixer: 0.5, bocktank: 0.4, megafunnel: 0.8 }; // Anteil davon für Nebenlinien
const U = (b, T) => ({ id: 'u_' + b, cat: 'tier', b, name: T[1].name, icon: 'b:' + b, act: T[1].act, acts: T.slice(1).map((x) => x.act), costs: T.slice(1).map((x) => UCOST[x.act] * (UF[b] || 1)), cost: UCOST[T[1].act] * (UF[b] || 1), growth: 1, max: T.length - 1, req: FREE.includes(b) ? [] : ['b_' + b], effects: [], desc: T.slice(1).map((x) => x.name).join(', ') });
export const SHOP = [
  T('kescher', 1, 14, 4, 3.2, [['netRadius', 'add', 0.6], ['netReach', 'add', 0.8]]),
  T('sauger', 2, 70, 4, 3, [['suckRate', 'mult', 1.6], ['suckTank', 'mult', 1.8], ['suckRange', 'add', 1.5]]),
  T('megafon', 2, 180, 3, 4, [['megaBoost', 'add', 0.5], ['megaCd', 'mult', 0.8]]),
  T('pistole', 3, 1200, 4, 3, [['gunRate', 'mult', 1.6], ['gunMult', 'add', 0.15]]),
  T('harpune', 3, 700, 4, 3, [['harpRadius', 'add', 1.2], ['harpRange', 'add', 5], ['harpCd', 'mult', 0.85]]),
  T('boje', 4, 1500, 3, 4, [['buoyRadius', 'add', 4], ['buoyDur', 'add', 10]]),
  T('drohne', 4, 4000, 4, 3, [['droneCount', 'add', 1], ['droneCarry', 'mult', 2]]),
  G('doppel', 'Doppeltrichter', 3, 2000, 1, 1, [['dual', 'add', 1]], 'Zwei Trichter, ein Gedanke.'),
  G('helm', 'Trichterhelm', 4, 5000, 1, 1, [['dual', 'add', 2]], 'Vier Trichter, kein Gedanke.', ['g_doppel']),
  G('wagen', 'Bollerwagen', 1, 45, 4, 2.6, [['carryCap', 'add', 3]], 'Gehört eigentlich an Land.'),
  G('flossen', 'Taucherflossen', 1, 24, 3, 3.2, [['swimSpeed', 'mult', 1.3]], 'An Deck albern, im See Gold wert.'),
  G('rollen', 'Rollschuhe', 3, 500, 2, 5, [['moveSpeed', 'mult', 1.25]], 'Bremsen ist Charaktersache.'),
  M('filter', 25), M('pfand', 40), M('storage', 30), M('presse', 20, ['pfand']), M('filler', 25, ['presse']),
  M('loo', 120), M('solar', 400), M('grill', 800), M('hops', 240), M('refiner', 500, ['hops']), M('packer', 300), M('versand', 1000),
  M('limo', 1600), M('mixer', 2400, ['limo']), M('bocktank', 2500), M('megafunnel', 3000), M('dj', 12000),
  M('sudhaus', 10000), M('dom', 11000, ['refiner', 'mixer', 'bocktank']), M('moonfunnel', 11000, ['dom']),
  // Ausbaustufen: Kioskstufe n gibt Bauteilstufe n+1 frei. acts[n-1] = ab welchem Akt. costs[n-1] = Preis.
  ...Object.entries(TIERS).map(([b, T]) => U(b, T)),
];
export const shopById = Object.fromEntries(SHOP.map((s) => [s.id, s]));
/** Preis und Akt der nächsten Stufe eines Artikels */
export const shopCost = (s, level) => (s.costs ? s.costs[Math.min(level, s.costs.length - 1)] : Math.ceil(s.cost * (s.growth || 1) ** level));
export const shopAct = (s, level) => (s.acts ? s.acts[Math.min(level, s.acts.length - 1)] : s.act);
