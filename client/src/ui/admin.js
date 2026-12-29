// Adminbereich: sichtbar nur, wenn der Server es erlaubt. Der Server prüft jeden Befehl selbst noch einmal.
import { ACTS, EVENTS, fmt } from '../../../shared/defs.js';
import { h } from './dom.js';

export function adminPanel({ store, send, play }) {
  const go = (m) => { play('click'); send({ t: 'admin', ...m }); };
  const b = (t, m, c = '') => h('button.btn' + c, { type: 'button', onclick: () => go(m) }, t);
  // Zweiter Klick bestätigt: diese beiden werfen den laufenden Stand weg.
  const sure = (t, m) => { let armed = 0; const e = h('button.btn.danger', { type: 'button', onclick: () => { if (performance.now() - armed < 3000) return go(m); armed = performance.now(); e.textContent = 'Sicher? Nochmal klicken'; setTimeout(() => { e.textContent = t; }, 3000); } }, t); return e; };
  const row = (name, ...kids) => h('fieldset.adm', null, h('legend', null, name), h('div.adm-row', null, ...kids));
  const later = ACTS.filter((a) => a.id >= store.act);
  return h('div.sheet.admin', null, h('h2', null, 'Admin'),
    h('p', null, 'Gilt sofort für alle an Bord. Vor dem ersten Schummeln wird der Spielstand gesichert.'),
    row('Akt normal beginnen, wie ein Team dort ankommt', ...later.filter((a) => a.id > 1).map((a) => b(`Akt ${a.id}: ${a.name}`, { do: 'start', act: a.id }, a.id === 5 ? '.main' : ''))),
    row('Endstand ansehen: alle Upgrades, fertige Fabrik', ...later.map((a) => b(`Akt ${a.id}: ${a.name}`, { do: 'preset', act: a.id }))),
    row('Punkte', ...[1e3, 1e5, 1e7].map((n) => b('+' + fmt(n), { do: 'give', cur: 'points', n }))),
    row('Pfand', ...[1e2, 1e4, 1e6].map((n) => b(`+${fmt(n)} €`, { do: 'give', cur: 'pfand', n }))),
    row('Legenden', ...[5, 50].map((n) => b('+' + n, { do: 'give', cur: 'legends', n }))),
    row('Skilltree', b('Alles bis zu diesem Akt', { do: 'tree', scope: 'act' }), b('Wirklich alles', { do: 'tree', scope: 'all' }), b('Leeren', { do: 'tree', scope: 'reset' })),
    row('Kiosk', b('Alles bis zu diesem Akt', { do: 'shop', scope: 'act' }), b('Den ganzen Laden', { do: 'shop', scope: 'all' })),
    row('Fortschritt', b(store.act < 5 ? 'Aktziel erreichen' : 'Auf 999.900 Trichter', { do: 'goal' }), ...later.filter((a) => a.id > store.act).map((a) => b(`Nur Akt ${a.id}`, { do: 'act', act: a.id })), b('Kater weg', { do: 'sober' })),
    row(`Regie: ${store.eco.regie === false ? 'aus' : `an, Punkte und Pfand ×${(store.eco.boost ?? 1).toLocaleString('de-DE')}`}, ${Math.abs(store.eco.lag || 0)} min ${(store.eco.lag || 0) > 0 ? 'hinter' : 'vor'} Plan`, b('An', { do: 'regie', on: true }), b('Aus', { do: 'regie', on: false })),
    row('Event auslösen', ...Object.entries(EVENTS).map(([type, e]) => b(e.name, { do: 'event', type }))),
    row('Spielstand', sure('Zurück vor das Schummeln', { do: 'restore' }), sure('Neues Spiel', { do: 'new' })));
}
