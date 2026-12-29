// Seiten der Bauleiste. Rein, damit Baumodus (build.js) und Leiste garantiert dieselbe Reihenfolge benutzen.
// Tasten im Baumodus: 1-9 = Platz auf der aktuellen Seite, 0 = nächste Seite, Mausrad = quer durch alles.
// Stufe: T oder Shift+Mausrad = cycleTier(store, sel, lv, dir); Vorgabe bei neuer Auswahl defaultTier(store, sel).
// Danach ui.buildBar(sel, lv) aufrufen, damit Leiste und Geist dieselbe Stufe zeigen. 'ponton' ist kein Gebäude: pontonPrice(store).
import { canBuild } from './tiers.js';
export { cycleTier, defaultTier, openTier, pontonPrice, tierPrice, swapPrice, upgradePrompt } from './tiers.js';
export const PONTON_ID = 'ponton';
export const BUILD_PAGES = [
  { id: 'wege', name: 'Wege', items: ['korb', 'belt', 'splitter', 'filter', 'tunnel', 'storage', 'packer', 'versand'] },
  { id: 'stoff', name: 'Rohstoffe', items: ['malt', 'hops', 'limo', 'presse'] },
  { id: 'brau', name: 'Brauen', items: ['kettle', 'cooler', 'filler', 'refiner', 'mixer', 'bocktank', 'sudhaus', 'dom'] },
  { id: 'trichter', name: 'Trichtern', items: ['funnelbot', 'megafunnel', 'moonfunnel', 'pfand'] },
  { id: 'bord', name: 'Bordbedarf', items: ['loo', 'solar', 'grill', 'dj'] },
  { id: 'platz', name: 'Platz', items: [PONTON_ID] },
];
export const pageOf = (b) => BUILD_PAGES.find((p) => p.items.includes(b)) || BUILD_PAGES[0];
const open = (s, b) => (b === PONTON_ID ? s.act >= 2 : canBuild(s, b));
/** Nur Gekauftes, leere Seiten fallen weg: [{id,name,items:[b]}] */
export const buildPages = (s) => BUILD_PAGES.map((p) => ({ ...p, items: p.items.filter((b) => open(s, b)) })).filter((p) => p.items.length);
/** Alles Baubare in Leistenreihenfolge (fürs Mausrad). */
export const buildOrder = (s) => buildPages(s).flatMap((p) => p.items);
/** Platz n (1-9) auf der Seite von sel → Gebäude oder null */
export const buildAt = (s, sel, n) => (buildPages(s).find((p) => p.items.includes(sel)) || buildPages(s)[0])?.items[n - 1] || null;
/** Erstes (oder zuletzt benutztes) Gebäude der nächsten Seite. last: {seitenId: b} */
export function nextPage(s, sel, dir = 1, last = {}) { const P = buildPages(s); if (!P.length) return null; const i = P.findIndex((p) => p.items.includes(sel)), p = P[(i + dir + P.length) % P.length]; return p.items.includes(last[p.id]) ? last[p.id] : p.items[0]; }
