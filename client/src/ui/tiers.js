// Bauteilstufen in Zahlen und Worten. Rein (kein DOM): Baumodus, Kiosk, Leiste, Leitstand und Engpass rechnen damit gleich.
import { BUILDINGS, FREE, HULL, PONTON, TIERS, buildPrice, makeDeck, maxTier, tierName, tierOpen } from '../../../shared/defs.js';
import { shopAct, shopById, shopCost } from '../../../shared/shop.js';
const nf = (v, d = 1) => v.toLocaleString('de-DE', { maximumFractionDigits: v >= 100 ? 0 : d }), eur = (v) => `${nf(Math.ceil(v * 10 - 1e-6) / 10)} €`;
export const countOf = (s, b) => s.buildings.reduce((a, x) => a + (x.b === b), 0);
export const canBuild = (s, b) => (FREE.includes(b) || s.unlock.has(b)) && BUILDINGS[b].act <= s.act;
/** Umbau von Stufe from auf to, für ein Bauteil. */
export const swapPrice = (s, b, from, to) => { let u = 0; for (let l = from; l < to; l++) u += TIERS[b]?.[l]?.up || 0; return buildPrice(b, countOf(s, b), s.stats?.buildCost ?? 1) * u; };
/** Neubau direkt auf Stufe lv. */
export const tierPrice = (s, b, lv = 1) => buildPrice(b, countOf(s, b), s.stats?.buildCost ?? 1) + swapPrice(s, b, 1, lv);
export const openTier = (s, b) => { let l = 1; while (l < maxTier(b) && tierOpen(s.shop || {}, b, l + 1)) l++; return l; };
/** Vorgabe beim Bauen: höchste offene Stufe, die gerade bezahlbar ist. */
export const defaultTier = (s, b) => { for (let l = openTier(s, b); l > 1; l--) if (s.pfand >= tierPrice(s, b, l)) return l; return 1; };
export const cycleTier = (s, b, lv, dir = 1) => { const n = openTier(s, b); return ((lv - 1 + dir + n) % n) + 1; };
export const pontonPrice = (s) => (s.pontonFree > 0 ? 0 : Math.ceil(PONTON.cost * PONTON.growth ** (s.pontons?.length || 0) * (s.stats?.buildCost ?? 1)));

const SPEED = { kettle: 'brewSpeed', sudhaus: 'brewSpeed', cooler: 'coolSpeed', funnelbot: 'funnelSpeed', megafunnel: 'funnelSpeed', moonfunnel: 'funnelSpeed', hops: 'hopsSpeed', refiner: 'refineSpeed', presse: 'canSpeed', filler: 'canSpeed', limo: 'mixSpeed', mixer: 'mixSpeed', bocktank: 'bockSpeed', dom: 'domSpeed' };
/** Leistung einer Stufe: {v, text:'35/min', power, loo, note} */
export function tierFacts(b, lv = 1, stats = {}) {
  const D = BUILDINGS[b], T = TIERS[b]?.[lv - 1] || { speed: 1, need: 1 }, S = (k) => stats[k] ?? 1, sup = T.supply || 1, f = { v: 0, text: '', power: D.power > 0 ? D.power * T.need * S('powerUse') : 0, loo: D.loo > 0 ? D.loo * T.need : 0, note: '' };
  if (b === 'belt') { f.v = T.speed * (stats.beltSpeed ?? 2); f.text = `${nf(f.v)} Zellen/s`; } else if (b === 'korb') { f.v = Math.floor(T.cap * S('korbCap')); f.text = `${nf(f.v)} Dosen`; const r = T.catch && T.catch + (stats.korbCatch || 0); f.note = r ? `fängt ${nf(r)} m${T.water ? ', auch im See' : ' weit selbst'}, Dose zählt ×${T.chill}` : `von Hand füllen, Dose zählt ×${T.chill}`; }
  else if (D.power < 0) { f.v = -D.power * sup * S('powerCap'); f.text = `${nf(f.v)} Strom`; } else if (D.loo < 0) { f.v = -D.loo * sup * S('looCap'); f.text = `${nf(f.v)} Klo`; } else if (D.time) { f.v = (60 / D.time) * T.speed * S('machineSpeed') * S(SPEED[b]); f.text = `${nf(f.v)}/min`; if (T.pack) f.note = `×${T.pack} Gebinde`; }
  return f;
}
/** Eingabehilfe am Bauteil. o = {b,lv}. → {name, next, cost, ok, open, text} ; text für setPrompt */
export function upgradePrompt(s, o) {
  const lv = o.lv || 1, nm = tierName(o.b, lv), R = { name: nm, next: 0, cost: 0, ok: false, open: false, text: '' }; if (lv >= maxTier(o.b)) return R; const n = lv + 1, to = tierName(o.b, n), it = shopById['u_' + o.b];
  R.next = n; R.cost = swapPrice(s, o.b, lv, n); R.open = tierOpen(s.shop || {}, o.b, n); R.ok = R.open && s.pfand >= R.cost;
  if (R.open) R.text = R.ok ? `[U] ${to} draus machen, ${eur(R.cost)}` : `${to}: es fehlen ${eur(R.cost - s.pfand)}`; else if (shopAct(it, lv - 1) <= s.act) R.text = `${to} gibt es am Kiosk [K]`; return R;
}
/** Anteil der Baufläche, auf dem schon etwas steht (0..1). Reihe z=0 vor der Kajüte zählt nicht mit. */
export function deckUse(s) { const D = makeDeck(s.act, s.pontons || []), r = D.rect, area = (r.x1 - r.x0) * (r.z1 - r.z0) - (HULL.x1 - HULL.x0) + (s.pontons?.length || 0) * PONTON.size ** 2; return s.buildings.reduce((a, x) => a + BUILDINGS[x.b].size ** 2, 0) / area; }
export const FULL = 0.62; // ab hier wird es erfahrungsgemäß eng: Bänder brauchen Umwege, große Bauteile finden kein Loch
/** Nächste kaufbare Stufe im Kiosk: [{b, lv, cost}] nach Preis, nur was man schon benutzt. */
export function tierOffers(s) { return Object.keys(TIERS).filter((b) => countOf(s, b)).map((b) => { const it = shopById['u_' + b], l = s.shop?.[it.id] || 0; return l < it.max && shopAct(it, l) <= s.act ? { b, lv: l + 2, cost: shopCost(it, l) } : null; }).filter(Boolean).sort((a, b) => a.cost - b.cost); }

const IRR = [[/korb$/, 'körbe'], [/band$/, 'bänder'], [/topf$/, 'töpfe'], [/turm$/, 'türme'], [/garten$/, 'gärten'], [/haus$/, 'häuser'], [/rad$/, 'räder'], [/fass$/, 'fässer']];
export function plural(n) { for (const [r, p] of IRR) if (r.test(n)) return n.replace(r, p); if (/automat$/.test(n)) return n + 'en'; if (/(silo|deck|klo|grill|karussell|tank)$/i.test(n)) return n + 's'; if (/(orgel|e)$/.test(n)) return n + 'n'; if (/(netz|werk|steg|pult|dom)$/i.test(n)) return n + 'e'; return n; }
export const nameOf = (b, lv, n = 1) => { const x = tierName(b, lv); return n === 1 ? x : plural(x); };
/** Name für alles, was von b an Deck steht: die häufigste Stufe. */
export function typeName(s, b, n = 2) { const c = [0, 0, 0, 0]; for (const x of s.buildings) if (x.b === b) c[(x.lv || 1) - 1]++; return nameOf(b, c.indexOf(Math.max(...c)) + 1, n); }
