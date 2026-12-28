// "Was jetzt?": genau ein nächster Schritt für das ganze Team. Rein aus dem Zustand abgeleitet,
// damit auch später Einsteigende sofort wissen, was dran ist.
import { ACTS } from '../../../shared/defs.js';
import { h, fmt } from './dom.js';

export function nextGoal(s, done = {}) {
  const has = (b) => s.buildings.some((x) => x.b === b), un = (b) => s.unlock.has(b);
  const node = (b) => s.tree.find((n) => n.effects.some((e) => e.unlock === b))?.name || b;
  const step = (b, build) => (has(b) ? null : un(b) ? ['Bauen', build] : ['Freischalten', `[Tab] „${node(b)}“ im Skilltree kaufen.`]);
  const A = ACTS[Math.min(5, s.act) - 1];
  if (s.won) return null;
  if (!done.drink && s.total < 200) return s.beers() ? ['Trichtern', '[F] ansetzen, dann [LMB] halten und den Zeiger im Grünen lassen.'] : ['Dose holen', 'Fadenkreuz auf eine Dose, [LMB]. Im See schwimmen die besseren.'];
  if (!done.deposit && s.total < 200 && s.empties()) return ['Pfand abgeben', 'Pfandkiste rechts an der Kajüte, [E].'];
  if (Object.keys(s.levels).length < 2) return ['Erstes Upgrade', '[Tab] Skilltree. Gekauft wird aus der gemeinsamen Kasse.'];
  if (s.total >= A.goal) return ['Leinen los', 'Steuerrad links an der Kajüte, [E].'];
  if (s.act === 1) return ['Handarbeit', 'Upgrades kaufen, Serie halten. Pause? Leiter rechts neben der Bestzeitentafel, rauf aufs Dach.'];
  // Neues Werkzeug? Einmal ausprobieren lassen, dann nie wieder erwähnen.
  if (s.stats?.harpRange > 0 && !done.harpoon) return ['Harpunennetz', '[R] auf einen Dosenschwarm im See schießen. Geht direkt vom Deck.'];
  const big = has('megafunnel') || has('moonfunnel');
  const chain = step('malt', '[B] Malzsilo setzen. Der Pfeil zeigt, wo es rauskommt.') || step('kettle', '[B] Braukessel vor den Ausgang vom Malzsilo, gern mit Förderband.')
    || !big && step('funnelbot', '[B] Trichterautomat hinter den Kessel. Ab da läuft es von allein.') || step('cooler', '[B] Kühler zwischen Kessel und Automat. Kalt bringt doppelte Punkte.') || step('pfand', '[B] Pfandautomat an den Ausgang der Trichterautomaten.');
  if (chain) return chain;
  if (s.act >= 3 && s.eco.looF < 0.9) return ['Klo-Notstand', un('loo') ? '[B] Dixi-Klos aufstellen, egal wo.' : `[Tab] „${node('loo')}“ kaufen.`];
  if (s.act >= 3 && s.eco.powF < 0.9) return ['Strom reicht nicht', un('solar') ? '[B] Solardeck aufstellen, egal wo.' : `[Tab] „${node('solar')}“ kaufen.`];
  if (s.act >= 3) { const c = step('hops', '[B] Hopfengarten setzen.') || step('refiner', '[B] Veredler: kaltes Bier und Hopfen rein, Edelhell raus.'); if (c) return c; }
  if (s.act >= 3 && un('mk2') && !s.buildings.some((x) => x.lv > 1)) return ['Aufrüsten', 'Maschine anschauen, [U]. Mk 2 schafft 60 % mehr und braucht keinen Platz.'];
  if (s.act >= 3 && !done.order) { const o = s.orderState; if (o?.active) return ['Auftrag läuft', `${o.active.name}: Ware per Band oder mit [E] in den Versandsteg.`]; const c = step('versand', '[B] Versandsteg ans Ende einer Linie. Dann gibt es Aufträge.'); if (c) return c; if (o?.offers.length) return ['Auftrag annehmen', '[L] Leitstand, rechts. Lieferware zählt nicht als Trichter, bringt aber Belohnung.']; }
  if (s.act >= 4) { const c = step('megafunnel', '[B] Megatrichter ans Ende der Bierlinie.') || step('dj', '[B] DJ-Pult mitten in die Fabrik.'); if (c) return c; }
  if (s.act >= 5) { const c = step('pipeline', '[B] Bierpipeline: Malz und Hopfen rein.') || step('moonfunnel', '[B] Mondtrichter. Nimmt nur Edelhell.'); if (c) return c; }
  if (s.diag && s.diag.id !== 'leer') return [s.diag.title, `${s.diag.tip} [L] zeigt mehr.`];
  return ['Ausbauen', `Noch ${fmt(A.goal - s.total)} Trichter. Such den Engpass: gelbes Licht wartet, rotes staut.`];
}

export function createGoals(parent, { store }) {
  const title = h('b'), text = h('span'), el = h('div.goalbox', null, title, text); parent.append(el);
  const done = {}; let was = 0, t = 0, key = '';
  store.on('welcome', () => { was = store.empties(); if (store.total > 200) done.drink = done.deposit = true; });
  store.on('result', () => { done.drink = true; });
  store.on('orders', (o) => { store.orderState = { offers: o.offers || [], active: o.active || null }; }); store.on('welcome', (m) => { store.orderState = m.state?.orders || null; });
  store.on('fx', (m) => { if (m.k === 'harpoon' && m.pid === store.me) done.harpoon = true; if (m.k === 'order') done.order = true; });
  store.on('you', () => { const n = store.empties(); if (was > 0 && n === 0) done.deposit = true; was = n; });
  return { update(dt) {
    if ((t -= dt) > 0) return; t = 0.3;
    const g = store.me === null ? null : nextGoal(store, done), k = g ? g.join('|') : ''; if (k === key) return; key = k;
    el.classList.toggle('on', !!g); if (!g) return;
    title.textContent = g[0]; text.textContent = '';
    for (const p of g[1].split(/(\[[^\]]+\])/)) { const m = /^\[(.+)\]$/.exec(p); if (p) text.append(m ? h('kbd', null, m[1] === 'LMB' ? 'Linksklick' : m[1]) : p); }
  } };
}
