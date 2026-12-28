// "Was jetzt?": genau ein nächster Schritt für das ganze Team. Rein aus dem Zustand abgeleitet,
// damit auch später Einsteigende sofort wissen, was dran ist.
import { ACTS, BUILDINGS, DRINKS, ITEMS, PONTON, TOOLS, tierName } from '../../../shared/defs.js';
import { SHOP, shopById, shopCost } from '../../../shared/shop.js';
import { nodeCost } from '../../../shared/stats.js';
import { FULL, canBuild, deckUse, nameOf, openTier, pontonPrice, swapPrice, tierOffers, tierPrice } from './tiers.js';
import { h, fmt } from './dom.js';

const TOOL_TIP = {
  kescher: '[LMB] fängt alles im Umkreis, an Deck und im Wasser.', sauger: '[LMB] saugt in den Kanister, [RMB] pustet in Maschinen und Kisten.',
  megafon: '[LMB] und alle Helfer rennen. Mitspieler daneben trichtern schneller.', pistole: '[LMB] schießt getragenes Bier in Mitspieler, Helfer und Trichterautomaten.', harpune: '[LMB] halten, auf einen Schwarm im See zielen, loslassen.', boje: '[LMB] halten und werfen. Zieht Dosen an, danach mit der Harpune rein.', drohne: '[LMB] Gebiet markieren, [RMB] zurückrufen. Bringt Dosen zu dir.',
};
const eater = (k) => Object.values(BUILDINGS).find((d) => d.in?.[k])?.name;

const eur = (v) => `${v < 10 && v % 1 > 0.04 ? v.toLocaleString('de-DE', { maximumFractionDigits: 1 }) : fmt(Math.ceil(v))} €`;

export function nextGoal(s, done = {}) {
  const has = (b) => s.buildings.some((x) => x.b === b), un = (b) => (BUILDINGS[b] ? canBuild(s, b) : s.unlock.has(b)), shop = s.shop || {}, A = ACTS[Math.min(5, s.act) - 1];
  const buy = (id) => { const miss = shopById[id].req.find((r) => !shop[r]); if (miss) return buy(miss); const it = shopById[id], c = shopCost(it, shop[id] || 0); return s.pfand >= c ? ['Einkaufen', `[K] Kiosk: „${it.name}“ für ${eur(c)}.`] : ['Sparen', `Für „${it.name}“ am Kiosk fehlen ${eur(c - s.pfand)} Pfand.`]; };
  // build: Text mit § als Platzhalter für den Namen der besten offenen Stufe
  const step = (b, build) => { if (has(b)) return null; if (!un(b)) return buy('b_' + b); const c = tierPrice(s, b), n = tierName(b, openTier(s, b)); return s.pfand >= c ? ['Bauen', `[B] ${build.replace('§', n)}`] : ['Sparen', `${tierName(b, 1)} kostet ${eur(c)}, es fehlen ${eur(c - s.pfand)}. Leergut zur Pfandkiste.`]; };
  const ware = s.you?.carry?.find((c) => c.k !== 'empty' && !DRINKS.includes(c.k)), eat = ware && eater(ware.k);
  if (s.won) return null;
  if (ware && (done.drop || 0) < 2) return [`${ITEMS[ware.k].name} in der Hand`, `${eat ? `Kurz [E] am ${eat} legt es ein. ` : ''}[T] legt es ab, auf Band oder Deck. Verfällt nicht.`];
  if (!done.drink && s.total < 200) return s.beers() ? ['Trichtern', '[F] ansetzen, dann [LMB] halten und den Zeiger im Grünen lassen.'] : ['Dose holen', 'Fadenkreuz auf eine Dose, [LMB]. Im See treiben ganze Schwärme.'];
  if (!done.deposit && s.total < 200 && s.empties()) return ['Pfand abgeben', 'Pfandkiste rechts an der Kajüte, [E]. Davon wird gebaut und eingekauft.'];
  const fresh = TOOLS.findIndex((t) => t.id !== 'hand' && un('tool:' + t.id) && !done['t_' + t.id] && s.act <= shopById['w_' + t.id].act + 1); if (fresh > 0) { const t = TOOLS[fresh]; return [`Neu: ${t.name}`, `${s.tool === t.id ? '' : `[${fresh + 1}] in die Hand. `}${TOOL_TIP[t.id]}`]; }
  const noTree = !Object.keys(s.levels).some((k) => k !== 'root'), cheap = noTree && s.tree?.some((n) => !n.req.length || n.req.every((r) => s.levels[r]) ? n.cur === 'points' && n.act <= s.act && !s.levels[n.id] && s.points >= nodeCost(n, 0) : false);
  if (cheap) return ['Besser werden', '[Tab] Skilltree. Punkte machen euch schneller, Pfand kauft Dinge.'];
  if (!un('tool:kescher') && !has('korb')) return buy('w_kescher');
  if (s.total >= A.goal) return ['Leinen los', 'Steuerrad links an der Kajüte, [E].'];
  if (s.act === 1 || (!has('kettle') && !has('sudhaus') && !has('korb'))) {
    let m = step('korb', 'Dosenkorb setzen, vorn ist frei Platz. Der Pfeil zeigt, wo die Dosen rauslaufen.') || step('belt', 'Holzband vom Korbausgang weg, zwei, drei Felder. [LMB] ziehen.') || step('funnelbot', '§ ans Ende vom Band. Der trinkt ab jetzt mit.'); if (m) return m;
    if (!done.korb) return s.beers() ? ['Korb füllen', '[E] am Dosenkorb legt alle Dosen auf einmal ein.'] : ['Korb füllen', 'Hände voll Dosen holen, dann [E] am Dosenkorb.'];
    if (!done.leergut) return ['Leergut holen', '[E] halten am Trichterständer, dann ab zur Pfandkiste. Das ist euer Einkommen.'];
  }
  if (s.act === 1) { const it = SHOP.filter((i) => i.act === 1 && i.cat !== 'tier' && (shop[i.id] || 0) < i.max).sort((a, b) => shopCost(a, shop[a.id] || 0) - shopCost(b, shop[b.id] || 0))[0]; if (it && s.pfand >= shopCost(it, shop[it.id] || 0)) return buy(it.id); return ['Alles am Laufen halten', 'Dosen in den Korb, dort zählen sie doppelt. Dazu Pfand abgeben und einen zweiten Trichterständer bauen.']; }
  // Umbauen, was schon freigeschaltet ist; danach die nächste Stufe schmackhaft machen
  const old = s.buildings.find((x) => x.b !== 'belt' && (x.lv || 1) < openTier(s, x.b) && s.pfand >= swapPrice(s, x.b, x.lv || 1, (x.lv || 1) + 1)); if (old && (done.swap || 0) < 3) return ['Umbauen', `${nameOf(old.b, old.lv || 1)} anschauen, [U]: wird ${nameOf(old.b, (old.lv || 1) + 1)}, am selben Platz.`];
  const use = s.pontonFree > 0 || deckUse(s) > FULL, n = s.pontons?.length || 0; if (use && n < PONTON.max[s.act - 1] && s.pfand >= pontonPrice(s)) return ['Platz schaffen', `[B], Seite „Platz“: Ponton andocken, ${pontonPrice(s) ? `für ${eur(pontonPrice(s))}` : 'gerade gratis'}. Geht auch neben und hinter dem Boot.`];
  if (s.act >= 3 && s.eco.looF < 0.9) return un('loo') ? ['Klo-Notstand', `[B] ${nameOf('loo', openTier(s, 'loo'), 2)} aufstellen, egal wo.`] : buy('b_loo');
  if (s.act >= 3 && s.eco.powF < 0.9) return un('solar') ? ['Strom reicht nicht', `[B] ${nameOf('solar', openTier(s, 'solar'), 2)} aufstellen, egal wo.`] : buy('b_solar');
  const big = has('megafunnel') || has('moonfunnel') || has('sudhaus');
  let c = step('malt', '§ setzen. Der Pfeil zeigt, wo es rauskommt.') || (big ? null : step('kettle', '§ hinter den Malzausgang, gern mit Band dazwischen.') || step('funnelbot', '§ hinter den Einkochtopf. Ab da läuft es von allein.')) || (big ? null : step('cooler', '§ zwischen Topf und Trichter. Fassbier zählt doppelt.')) || step('pfand', '§ an den Ausgang der Trichter. Ab da kommt Pfand von allein.');
  if (c) return c;
  const offer = tierOffers(s)[0]; if (offer && s.pfand >= offer.cost && (done.tier || 0) < 4) return ['Bessere Bauteile', `[K] Ausbaustufen: „${nameOf(offer.b, offer.lv)}“ statt ${nameOf(offer.b, offer.lv - 1)}, ${eur(offer.cost)}.`];
  if (s.act >= 3) { c = step('loo', '§, irgendwo. Alles, was trichtert, muss mal.') || step('grill', '§ hinten an die Braukessel. Frisst Treber, macht alle Trichter stärker.'); if (c) return c; }
  if (s.act === 2 || !has('refiner')) { c = step('presse', '§ an den Leergut-Ausgang. Macht neue Dosen.') || step('filler', '§: Fassbier und neue Dosen rein, Export raus.'); if (c) return c; }
  if (s.act >= 3) {
    c = step('hops', '§ setzen.') || step('refiner', '§: Fassbier und Hopfen rein, Edelhell raus.'); if (c) return c;
    if (!done.order) { const o = s.orders?.offers ? s.orders : null; if (o?.active) return ['Auftrag läuft', `${o.active.name}: Ware per Band oder mit [E] in den Versandsteg.`]; c = step('versand', 'Versandsteg ans Ende einer Linie. Dann gibt es Aufträge.'); if (c) return c; if (o?.offers.length) return ['Auftrag annehmen', '[L] Leitstand, rechts. Lieferware zählt nicht als Trichter, bringt aber Belohnung.']; }
  }
  if (s.act >= 4) { c = step('limo', '§ setzen, für Radler.') || step('mixer', '§: Fassbier und Limo rein, doppelte Menge raus.') || step('storage', 'Lagerkiste in eine Linie: Vorrat für den nächsten Durst.') || step('megafunnel', '§ ans Ende der Bierlinie, gern mit Fassabfüller davor.') || step('bocktank', '§: warmes Bier und Extramalz rein. Dauert, lohnt sich.'); if (c) return c; }
  if (s.act >= 5) { c = step('sudhaus', 'Großsudhaus: Malz rein, dreifacher Sud raus.') || step('dom', 'Gärdom: Edelhell, Radler und Seebock zusammenführen.') || step('moonfunnel', 'Mondtrichter direkt hinter den Gärdom.'); if (c) return c; }
  if (s.diag && s.diag.id !== 'leer') return [s.diag.title, `${s.diag.tip} [L] zeigt mehr.`];
  return ['Ausbauen', `Noch ${fmt(A.goal - s.total)} Trichter. Such den Engpass: gelbes Licht wartet, rotes staut.`];
}

export function createGoals(parent, { store }) {
  const title = h('b'), text = h('span'), el = h('div.goalbox', null, title, text); parent.append(el);
  const done = {}, held = {}; let was = 0, ware = false, t = 0, key = '';
  const stray = () => store.you.carry.some((c) => c.k !== 'empty' && !DRINKS.includes(c.k));
  store.on('welcome', () => { for (const k in done) delete done[k]; was = store.empties(); ware = stray(); if (store.total > 200) done.drink = done.deposit = true; if (store.total > 900) done.korb = done.leergut = true; for (const x of TOOLS) if (store.total > 200 && store.unlock.has('tool:' + x.id)) done['t_' + x.id] = true; });
  store.on('result', () => { done.drink = true; });
  store.on('you', () => { const n = store.empties(); if (was > 0 && n === 0) { done.deposit = true; if (done.korb) done.leergut = true; } was = n; const w = stray(); if (ware && !w) done.drop = (done.drop || 0) + 1; ware = w; });
  store.on('fx', (m) => { if (m.k === 'order') done.order = true; });
  // Korb gefüllt = er hat etwas im Bauch; Leergut geholt = nach dem ersten Automatentrichter wurden leere Dosen abgegeben
  store.on('tick', () => { if (done.korb) return; for (const b of store.buildings) if (b.b === 'korb' && store.machines[b.id]?.buf > 0) done.korb = true; }); store.on('eco', (e) => { if (e.rate > 0.05 && store.buildings.some((b) => b.b === 'funnelbot')) done.korb = true; });
  store.on('ent', (m) => { for (const o of m.upd || []) if ((o.e || 'b') === 'b' && o.lv > 1) done.swap = (done.swap || 0) + 1; }); store.on('levels', (m) => { if (m.shop) done.tier = Object.keys(m.shop).filter((k) => k.startsWith('u_')).length; });
  return { update(dt) {
    const T = store.tool; if (T && T !== 'hand') { held[T] = (held[T] || 0) + dt; if (held[T] > 9 || (held[T] > 0.5 && store.cooldowns?.[T]?.until > performance.now())) done['t_' + T] = true; }
    if ((t -= dt) > 0) return; t = 0.3;
    const g = store.me === null ? null : nextGoal(store, done), k = g ? g.join('|') : ''; if (k === key) return; key = k;
    el.classList.toggle('on', !!g); if (!g) return;
    title.textContent = g[0]; text.textContent = '';
    for (const p of g[1].split(/(\[[^\]]+\])/)) { const m = /^\[(.+)\]$/.exec(p); if (p) text.append(m ? h('kbd', null, { LMB: 'Linksklick', RMB: 'Rechtsklick' }[m[1]] || m[1]) : p); }
  } };
}
