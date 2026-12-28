// Kiosk: alles, was man haben kann. Bezahlt wird mit Pfand. Gleiche Form wie Skilltree-Knoten, damit computeStats beides liest.
// {id,cat:'tool'|'gear'|'machine',name,icon,act,cost,growth,max,req:[shop-ids],effects:[{unlock}|{stat,op,value}],desc}
// Bei max>1 gelten effects je Stufe; unlock wirkt ab Stufe 1. perLevel: optionale Effekte erst ab Stufe 2 (in effects mit from:2).
import { BUILDINGS, TOOLS } from './defs.js';
export const SHOP_CATS = [
  { id: 'tool', name: 'Werkzeug', desc: 'Gehört in die Hand.' },
  { id: 'gear', name: 'Ausrüstung', desc: 'Trägt man, wirkt immer.' },
  { id: 'machine', name: 'Maschinen', desc: 'Baupläne. Aufgestellt wird mit B.' },
];
const T = (id, act, cost, max, growth, up) => { const t = TOOLS.find((x) => x.id === id); return { id: 'w_' + id, cat: 'tool', tool: id, name: t.name, icon: 'tool:' + id, act, cost, growth, max, req: [], effects: [{ unlock: 'tool:' + id }, ...up.map(([stat, op, value]) => ({ stat, op, value, from: 2 }))], desc: t.desc }; };
const G = (id, name, act, cost, max, growth, eff, desc, req = []) => ({ id: 'g_' + id, cat: 'gear', name, icon: 'gear:' + id, act, cost, growth, max, req, effects: eff.map(([stat, op, value]) => ({ stat, op, value })), desc });
const M = (b, cost, req = []) => ({ id: 'b_' + b, cat: 'machine', b, name: BUILDINGS[b].name, icon: 'b:' + b, act: BUILDINGS[b].act, cost, growth: 1, max: 1, req: req.map((x) => 'b_' + x), effects: [{ unlock: b }], desc: BUILDINGS[b].desc });
export const SHOP = [
  T('kescher', 1, 14, 4, 3.2, [['netRadius', 'add', 0.6], ['netReach', 'add', 0.8]]),
  T('sauger', 2, 70, 4, 3, [['suckRate', 'mult', 1.6], ['suckTank', 'mult', 1.8], ['suckRange', 'add', 1.5]]),
  T('zange', 2, 120, 3, 4, [['wrenchBoost', 'add', 0.35], ['wrenchDur', 'add', 10]]),
  T('megafon', 2, 180, 3, 4, [['megaBoost', 'add', 0.5], ['megaCd', 'mult', 0.8]]),
  T('pistole', 3, 400, 4, 3, [['gunRate', 'mult', 1.6], ['gunMult', 'add', 0.15]]),
  T('harpune', 3, 700, 4, 3, [['harpRadius', 'add', 1.2], ['harpRange', 'add', 5], ['harpCd', 'mult', 0.85]]),
  T('boje', 4, 1500, 3, 4, [['buoyRadius', 'add', 4], ['buoyDur', 'add', 10]]),
  T('drohne', 4, 4000, 4, 3, [['droneCount', 'add', 1], ['droneCarry', 'mult', 2]]),
  G('doppel', 'Doppeltrichter', 3, 600, 1, 1, [['dual', 'add', 1]], 'Zwei Trichter, ein Gedanke.'),
  G('helm', 'Trichterhelm', 4, 5000, 1, 1, [['dual', 'add', 2]], 'Vier Trichter, kein Gedanke.', ['g_doppel']),
  G('wagen', 'Bollerwagen', 1, 45, 4, 2.6, [['carryCap', 'add', 3]], 'Gehört eigentlich an Land.'),
  G('flossen', 'Taucherflossen', 1, 24, 3, 3.2, [['swimSpeed', 'mult', 1.3]], 'An Deck albern, im See Gold wert.'),
  G('rollen', 'Rollschuhe', 3, 500, 2, 5, [['moveSpeed', 'mult', 1.25]], 'Bremsen ist Charaktersache.'),
  M('belt', 10), M('malt', 10, ['belt']), M('kettle', 15, ['malt']), M('funnelbot', 25, ['kettle']), M('splitter', 15, ['belt']), M('tunnel', 40, ['belt']), M('filter', 40, ['splitter']),
  M('cooler', 60, ['kettle']), M('pfand', 60, ['funnelbot']), M('storage', 30, ['belt']), M('presse', 20, ['pfand']), M('filler', 25, ['presse', 'cooler']),
  M('loo', 60), M('solar', 200), M('grill', 400), M('hops', 120), M('refiner', 250, ['hops']), M('packer', 150), M('versand', 500),
  M('limo', 800), M('mixer', 1200, ['limo']), M('bocktank', 2500), M('megafunnel', 3200), M('dj', 6000),
  M('sudhaus', 15000), M('dom', 15000, ['refiner', 'mixer', 'bocktank']), M('moonfunnel', 15000, ['dom']),
];
export const shopById = Object.fromEntries(SHOP.map((s) => [s.id, s]));
