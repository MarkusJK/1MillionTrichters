// Hebt alte Spielstände an: v1/v2 -> v3 (Kiosk, alles kostet Pfand, neuer Skilltree) -> v4 (Bauteilstufen, Pontons, keine Rohrzange).
// Rührt aktuelle Stände nicht an.
import { ACTS, BUILDINGS, TIERS, buildPrice, maxTier } from '../../shared/defs.js';
import { nodeCost } from '../../shared/stats.js';
import { ALT, ALT3, KIOSK3 } from './altbaum.js';

export function upgradeSave(s, nodes, shop) {
  if (s.v < 3) toV3(s, nodes, shop);
  if (s.v < 4) toV4(s, nodes, shop);
  s.buildings = s.buildings.filter((m) => Object.hasOwn(BUILDINGS, m.b));
  return s;
}
const refund = (s, [cost, growth, cur], l) => { for (let i = 0; i < l; i++) s[cur] += nodeCost({ cost, growth }, i); };

function toV4(s, nodes, shop) {
  const items = new Map(shop.map((i) => [i.id, i])), know = new Set(nodes.map((n) => n.id));
  s.v = 4; s.shop = { ...s.shop }; s.levels = { ...s.levels };
  // Weggefallen oder jetzt umsonst: Geld zurück
  for (const id of Object.keys(s.shop)) if (!items.has(id)) { if (KIOSK3[id]) refund(s, KIOSK3[id], s.shop[id]); delete s.shop[id]; } else s.shop[id] = Math.min(s.shop[id], items.get(id).max);
  for (const id of Object.keys(s.levels)) if (!know.has(id)) { if (ALT3[id]) refund(s, ALT3[id], s.levels[id]); delete s.levels[id]; }
  for (const m of s.buildings) {
    m.lv = Math.min(m.lv || 1, maxTier(m.b)); delete m.boostEnd;
    if (m.lv > 1 && items.has('u_' + m.b)) s.shop['u_' + m.b] = Math.max(s.shop['u_' + m.b] || 0, m.lv - 1);
  }
  for (const p of s.players) { p.tool = 0; if (p.cd) delete p.cd.zange; } // die Leiste ist um einen Platz verrutscht
  for (const c of s.pickups) { c.g ??= 0; c.s ??= 0; }
}

function toV3(s, nodes, shop) {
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
    m.paid = p; for (let l = 1; l < Math.min(m.lv || 1, maxTier(m.b)); l++) m.paid += p * TIERS[m.b][l].up;
    return true;
  });
  for (const id of Object.keys(s.levels)) {
    const old = ALT[id], l = s.levels[id];
    if (old?.[3]) old[3].forEach(grant);
    const n = know.get(id);
    if (n) { s.levels[id] = Math.min(l, n.max || 1); continue; }
    if (old) refund(s, [old[0], old[1], old[2] === 'legends' ? 'legends' : 'points'], l);
    delete s.levels[id];
  }
  for (const p of s.pickups) { p.k ||= 'cold'; p.f ??= p.w ? 1 : 0; p.d ||= 0; }
  s.act = Math.min(s.act, ACTS.length);
}
