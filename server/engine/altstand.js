// Hebt Spielstände v1/v2 auf v3 (Kiosk, alles kostet Pfand, neuer Skilltree). Rührt aktuelle Stände nicht an.
import { ACTS, BUILDINGS, MK, buildPrice } from '../../shared/defs.js';
import { nodeCost } from '../../shared/stats.js';
import { ALT } from './altbaum.js';

export function upgradeSave(s, nodes, shop) {
  if (s.v >= 3) { drop(s); return s; }
  const items = new Map(shop.map((i) => [i.id, i])), know = new Map(nodes.map((n) => [n.id, n]));
  s.v = 3; s.shop = { ...s.shop }; s.levels = { ...s.levels };
  const grant = (id) => { const i = items.get(id); if (!i || s.shop[id]) return; s.shop[id] = 1; i.req.forEach(grant); };

  // Preise lagen in v1 je Typ auf einem Stapel
  if (s.paid) for (const b in s.paid) s.buildings.filter((m) => m.b === b).forEach((m, i) => { m.paid ||= s.paid[b]?.[i] || 0; });
  delete s.paid;
  const count = {};
  s.buildings = s.buildings.filter((m) => {
    if (!Object.hasOwn(BUILDINGS, m.b)) { s.pfand += Number(m.paid) || 0; return false; } // abgeschafft: war die Pipeline, bezahlt in Pfand
    grant('b_' + m.b);
    // Früher kostete vieles Punkte. Erstattet wird künftig der neue Pfandpreis.
    const p = buildPrice(m.b, count[m.b] || 0); count[m.b] = (count[m.b] || 0) + 1;
    m.paid = p; for (let l = 1; l < (m.lv || 1); l++) m.paid += p * MK.up[l];
    return true;
  });
  for (const id of Object.keys(s.levels)) {
    const old = ALT[id], l = s.levels[id];
    if (old?.[3]) old[3].forEach(grant);
    const n = know.get(id);
    if (n) { s.levels[id] = Math.min(l, n.max || 1); continue; }
    if (old) for (let i = 0; i < l; i++) s[old[2] === 'legends' ? 'legends' : 'points'] += nodeCost({ cost: old[0], growth: old[1] }, i);
    delete s.levels[id];
  }
  for (const p of s.pickups) { p.k ||= 'cold'; p.f ??= p.w ? 1 : 0; p.d ||= 0; }
  s.act = Math.min(s.act, ACTS.length);
  return s;
}
// Stufen, die es nach einem Umbau des Baums nicht mehr gibt, stören nicht; unbekannte Gebäude schon.
function drop(s) { s.buildings = s.buildings.filter((m) => Object.hasOwn(BUILDINGS, m.b)); }
