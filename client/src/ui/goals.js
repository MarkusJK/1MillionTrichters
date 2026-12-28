// "Was jetzt?": genau ein nächster Schritt für das ganze Team. Rein aus dem Zustand abgeleitet,
// damit auch später Einsteigende sofort wissen, was dran ist.
import { ACTS, BUILDINGS, DRINKS, ITEMS, TOOLS } from '../../../shared/defs.js';
import { SHOP, shopById } from '../../../shared/shop.js';
import { nodeCost } from '../../../shared/stats.js';
import { h, fmt } from './dom.js';

const TOOL_TIP = {
  kescher: '[LMB] fängt alles im Umkreis, an Deck und im Wasser.', sauger: '[LMB] saugt in den Kanister, [RMB] pustet in Maschinen und Kisten.', zange: '[LMB] auf eine Maschine: läuft eine Weile schneller. Auf den Engpass hauen.',
  megafon: '[LMB] und alle Helfer rennen. Mitspieler daneben trichtern schneller.', pistole: '[LMB] schießt getragenes Bier in Mitspieler, Helfer und Trichterautomaten.', harpune: '[LMB] halten, auf einen Schwarm im See zielen, loslassen.', boje: '[LMB] halten und werfen. Zieht Dosen an, danach mit der Harpune rein.', drohne: '[LMB] Gebiet markieren, [RMB] zurückrufen. Bringt Dosen zu dir.',
};
const eater = (k) => Object.values(BUILDINGS).find((d) => d.in?.[k])?.name;

export function nextGoal(s, done = {}) {
  const has = (b) => s.buildings.some((x) => x.b === b), un = (b) => s.unlock.has(b), shop = s.shop || {}, A = ACTS[Math.min(5, s.act) - 1];
  const buy = (id) => { const miss = shopById[id].req.find((r) => !shop[r]); if (miss) return buy(miss); const it = shopById[id], c = nodeCost(it, shop[id] || 0); return s.pfand >= c ? ['Einkaufen', `[K] Kiosk: „${it.name}“ für ${fmt(c)} €.`] : ['Sparen', `Für „${it.name}“ am Kiosk fehlen ${fmt(Math.ceil(c - s.pfand))} € Pfand.`]; };
  const step = (b, build) => (has(b) ? null : un(b) ? ['Bauen', `[B] ${build}`] : buy('b_' + b));
  const ware = s.you?.carry?.find((c) => c.k !== 'empty' && !DRINKS.includes(c.k));
  if (s.won) return null;
  if (ware && (done.drop || 0) < 2) return [`${ITEMS[ware.k].name} in der Hand`, `${eater(ware.k) ? `Kurz [E] am ${eater(ware.k)} legt es ein. ` : ''}[T] legt es ab, auf Band oder Deck. Verfällt nicht.`];
  if (!done.drink && s.total < 200) return s.beers() ? ['Trichtern', '[F] ansetzen, dann [LMB] halten und den Zeiger im Grünen lassen.'] : ['Dose holen', 'Fadenkreuz auf eine Dose, [LMB]. Im See schwimmen die besseren.'];
  if (!done.deposit && s.total < 200 && s.empties()) return ['Pfand abgeben', 'Pfandkiste rechts an der Kajüte, [E]. Davon wird am Kiosk eingekauft.'];
  const fresh = TOOLS.findIndex((t) => t.id !== 'hand' && un('tool:' + t.id) && !done['t_' + t.id] && s.act <= shopById['w_' + t.id].act + 1); if (fresh > 0) { const t = TOOLS[fresh]; return [`Neu: ${t.name}`, `${s.tool === t.id ? '' : `[${fresh + 1}] in die Hand. `}${TOOL_TIP[t.id]}`]; }
  if (!un('tool:kescher')) return buy('w_kescher');
  if (!Object.keys(s.levels).some((k) => k !== 'root')) return ['Besser werden', '[Tab] Skilltree. Punkte machen euch schneller, Pfand kauft Dinge.'];
  if (s.total >= A.goal) return ['Leinen los', 'Steuerrad links an der Kajüte, [E].'];
  if (s.act === 1) { const it = SHOP.filter((i) => i.act === 1 && (shop[i.id] || 0) < i.max).sort((a, b) => nodeCost(a, shop[a.id] || 0) - nodeCost(b, shop[b.id] || 0))[0]; if (it && s.pfand >= nodeCost(it, shop[it.id] || 0)) return buy(it.id); return ['Handarbeit', 'Serie halten, Pfand abgeben, einkaufen. Pause? Leiter rauf aufs Dach.']; }
  if (s.act >= 3 && s.eco.looF < 0.9) return has('loo') || un('loo') ? ['Klo-Notstand', '[B] Dixi-Klos aufstellen, egal wo.'] : buy('b_loo');
  if (s.act >= 3 && s.eco.powF < 0.9) return has('solar') || un('solar') ? ['Strom reicht nicht', '[B] Solardeck aufstellen, egal wo.'] : buy('b_solar');
  const big = has('megafunnel') || has('moonfunnel') || has('sudhaus');
  let c = (!un('belt') ? buy('b_belt') : null) || step('malt', 'Malzsilo setzen. Der Pfeil zeigt, wo es rauskommt.') || (big ? null : step('kettle', 'Braukessel vor den Ausgang vom Malzsilo, gern mit Förderband.') || step('funnelbot', 'Trichterautomat hinter den Kessel. Ab da läuft es von allein.')) || step('pfand', 'Pfandautomat an den Ausgang der Trichterautomaten. Das ist euer Einkommen.') || (big ? null : step('cooler', 'Kühler zwischen Kessel und Automat. Fassbier zählt doppelt.'));
  if (c) return c;
  if (s.act >= 3) { c = step('loo', 'Dixi-Klo, irgendwo. Jeder Automat braucht zwei Plätze.') || step('grill', 'Wurstbude hinten an die Braukessel. Frisst Treber, macht alle Trichter stärker.'); if (c) return c; }
  if (s.act === 2 || !has('refiner')) { c = step('presse', 'Dosenpresse an den Leergut-Ausgang. Macht neue Dosen.') || step('filler', 'Dosenfüller: Fassbier und neue Dosen rein, Export raus.'); if (c) return c; }
  if (s.act >= 3) {
    c = step('hops', 'Hopfengarten setzen.') || step('refiner', 'Veredler: Fassbier und Hopfen rein, Edelhell raus.'); if (c) return c;
    if (un('mk2') && !s.buildings.some((x) => x.lv > 1)) return ['Aufrüsten', 'Maschine anschauen, [U]. Mk 2 ist schneller und braucht keinen Platz.'];
    if (!done.order) { const o = s.orders?.offers ? s.orders : null; if (o?.active) return ['Auftrag läuft', `${o.active.name}: Ware per Band oder mit [E] in den Versandsteg.`]; c = step('versand', 'Versandsteg ans Ende einer Linie. Dann gibt es Aufträge.'); if (c) return c; if (o?.offers.length) return ['Auftrag annehmen', '[L] Leitstand, rechts. Lieferware zählt nicht als Trichter, bringt aber Belohnung.']; }
  }
  if (s.act >= 4) { c = step('limo', 'Zitronenpresse setzen, für Radler.') || step('mixer', 'Radlermischer: Fassbier und Limo rein, doppelte Menge raus.') || step('storage', 'Lagerkiste in eine Linie: Vorrat für den nächsten Durst.') || step('megafunnel', 'Megatrichter ans Ende der Bierlinie, gern mit Fassabfüller davor.') || step('bocktank', 'Lagertank: warmes Bier und Extramalz rein. Dauert, lohnt sich.'); if (c) return c; }
  if (s.act >= 5) { c = step('sudhaus', 'Großsudhaus: Malz rein, dreifacher Sud raus.') || step('dom', 'Gärdom: Edelhell, Radler und Seebock zusammenführen.') || step('moonfunnel', 'Mondtrichter direkt hinter den Gärdom.'); if (c) return c; }
  if (s.diag && s.diag.id !== 'leer') return [s.diag.title, `${s.diag.tip} [L] zeigt mehr.`];
  return ['Ausbauen', `Noch ${fmt(A.goal - s.total)} Trichter. Such den Engpass: gelbes Licht wartet, rotes staut.`];
}

export function createGoals(parent, { store }) {
  const title = h('b'), text = h('span'), el = h('div.goalbox', null, title, text); parent.append(el);
  const done = {}, held = {}; let was = 0, ware = false, t = 0, key = '';
  const stray = () => store.you.carry.some((c) => c.k !== 'empty' && !DRINKS.includes(c.k));
  store.on('welcome', () => { for (const k in done) delete done[k]; was = store.empties(); ware = stray(); if (store.total > 200) done.drink = done.deposit = true; for (const x of TOOLS) if (store.total > 200 && store.unlock.has('tool:' + x.id)) done['t_' + x.id] = true; });
  store.on('result', () => { done.drink = true; });
  store.on('you', () => { const n = store.empties(); if (was > 0 && n === 0) done.deposit = true; was = n; const w = stray(); if (ware && !w) done.drop = (done.drop || 0) + 1; ware = w; });
  store.on('fx', (m) => { if (m.k === 'order') done.order = true; });
  return { update(dt) {
    const T = store.tool; if (T && T !== 'hand') { held[T] = (held[T] || 0) + dt; if (held[T] > 9 || (held[T] > 0.5 && store.cooldowns?.[T]?.until > performance.now())) done['t_' + T] = true; }
    if ((t -= dt) > 0) return; t = 0.3;
    const g = store.me === null ? null : nextGoal(store, done), k = g ? g.join('|') : ''; if (k === key) return; key = k;
    el.classList.toggle('on', !!g); if (!g) return;
    title.textContent = g[0]; text.textContent = '';
    for (const p of g[1].split(/(\[[^\]]+\])/)) { const m = /^\[(.+)\]$/.exec(p); if (p) text.append(m ? h('kbd', null, { LMB: 'Linksklick', RMB: 'Rechtsklick' }[m[1]] || m[1]) : p); }
  } };
}
