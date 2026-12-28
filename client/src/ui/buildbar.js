import { BUILDINGS, BUILDING_IDS, ITEMS, ACTS } from '../../../shared/defs.js';
import { h, setText, toggle, fmt, money } from './dom.js';
import { svgIcon, BUILDING_ICON, ITEM_ICON } from './icons.js';
export const isOpen = (s, b) => s.unlock.has(b) && BUILDINGS[b].act <= s.act;
export function createBuildBar(root, ctx) {
  const { store, actions, getIcon } = ctx, bar = h('div.bb-row'), tip = h('div.bb-tip'), el = h('div.buildbar', null, tip, bar); root.append(el); let sel = null, key = '', slow = 0, cells = {};
  const count = (b) => store.eco.counts?.[b] ?? store.buildings.reduce((a, x) => a + (x.b === b), 0);
  const placed = (b) => store.buildings.reduce((a, x) => a + (x.b === b), 0);
  const price = (b) => Math.ceil(BUILDINGS[b].cost * BUILDINGS[b].growth ** placed(b) * store.stats.buildCost);
  const picture = (b) => { let u = null; try { u = getIcon?.(b); } catch { /* Ersatzbild */ } return typeof u === 'string' && u.startsWith('data:') ? h('img', { src: u, alt: '' }) : svgIcon(BUILDING_ICON[b] || 'box'); };
  function render() {
    bar.textContent = ''; cells = {}; let i = 0, act = 0;
    const open = BUILDING_IDS.filter((b) => isOpen(store, b)), shut = BUILDING_IDS.filter((b) => !isOpen(store, b) && BUILDINGS[b].act <= store.act);
    // Reihenfolge wie im Baumodus: Taste n = n-te freie Maschine.
    for (const b of [...open, ...shut]) {
      const D = BUILDINGS[b], un = isOpen(store, b); if (un) i++;
      if (un && D.act !== act) { act = D.act; bar.append(h('div.bb-act', null, h('span', null, ACTS[act - 1].name.replace(' über der Müritz', '')))); } else if (!un && act !== -1) { act = -1; bar.append(h('div.bb-act', null, h('span', null, 'gesperrt'))); }
      const c = h('span.bb-cost'), n = h('span.bb-n'), e = h('button.bb-cell' + (un ? '' : '.shut'), { type: 'button', tabIndex: -1, 'aria-label': D.name, onclick: () => un && actions.selectBuild(b) }, un && i <= 9 ? h('kbd', null, i) : null, picture(b), un ? c : h('span.bb-lock', null, svgIcon('lock')), n); cells[b] = { e, c, n, un }; bar.append(e);
    }
  }
  function live() { for (const b in cells) { const c = cells[b], p = price(b), D = BUILDINGS[b]; if (c.un) { setText(c.c, money(p, D.currency)); toggle(c.e, 'poor', store[D.currency] < p); } const n = count(b); setText(c.n, n ? '×' + fmt(n) : ''); toggle(c.e, 'sel', b === sel); } }
  const item = (k, n) => h('span.bb-item', { style: { '--c': ITEMS[k]?.color || '#ccc' } }, svgIcon(ITEM_ICON[k] || 'box'), (n > 1 ? n + '× ' : '') + (ITEMS[k]?.name || 'dasselbe'));
  function tooltip() {
    tip.textContent = ''; const D = BUILDINGS[sel]; if (!D) return; const p = price(sel), ins = D.in ? Object.entries(D.in).map(([k, n]) => item(k, n)) : D.anyOf ? (D.anyOf.length > 1 ? [h('span.bb-item', null, svgIcon('can'), 'Bier, egal welches')] : D.anyOf.map((k) => item(k, 1))) : sel === 'versand' ? [ctx.mon?.orders.active ? item(ctx.mon.orders.active.kind, 1) : h('span.bb-item', null, svgIcon('box'), 'Auftragsware')] : [];
    const facts = [D.time && `${(D.time).toLocaleString('de-DE')} s je Vorgang`, D.power > 0 && store.act >= 3 && `${D.power} Strom`, D.power < 0 && `liefert ${-D.power} Strom`, D.loo > 0 && store.act >= 3 && `${D.loo} Klobedarf`, D.loo < 0 && `reicht für ${-D.loo} Klobedarf`, D.funnel && `${D.funnel}× Zählung`, D.radius && `Umkreis ${D.radius} m`, `${D.size}×${D.size} Zellen`].filter(Boolean);
    const outs = D.out === 'same' ? [h('span.bb-item', null, svgIcon('keg'), 'Gebinde')] : D.out ? [item(D.out, 1)] : sel === 'versand' ? [h('span.bb-item', null, svgIcon('star'), 'Belohnung')] :  sel === 'pfand' ? [h('span.bb-item', null, svgIcon('coin'), 'Pfand')] : [];
    tip.append(h('div.bb-head', null, h('b', null, D.name), h('span.bb-price' + (store[D.currency] < p ? '.poor' : ''), null, svgIcon(D.currency === 'pfand' ? 'coin' : 'star'), `${money(p, D.currency)} ${D.currency === 'pfand' ? 'Pfand' : 'Punkte'}`)), h('p', null, D.desc));
    if (ins.length || outs.length) tip.append(h('div.bb-flow', null, ins, h('i.bb-arrow'), outs, D.funnel ? h('span.bb-item.tr', null, svgIcon('funnel'), 'Trichter') : null)); tip.append(h('div.bb-facts', null, facts.map((f) => h('span', null, f))));
  }
  return {
    el, set(b) { const was = sel; sel = b; toggle(el, 'on', !!b); root.classList.toggle('building', !!b); if (b) { const k = store.act + [...store.unlock].join(); if (k !== key) { key = k; render(); } live(); if (was !== b) tooltip(); } },
    update(dt) { if (!sel || (slow -= dt) > 0) return; slow = 0.25; const k = store.act + [...store.unlock].join(); if (k !== key) { key = k; render(); } live(); tooltip(); },
  };
}
