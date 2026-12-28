import { BUILDINGS, ITEMS, buildPrice } from '../../../shared/defs.js';
import { h, setText, toggle, fmt, money } from './dom.js';
import { svgIcon, BUILDING_ICON, ITEM_ICON, livePic } from './icons.js';
import { buildPages, pageOf } from './buildpages.js';
export function createBuildBar(root, ctx) {
  const { store, actions, getIcon } = ctx, bar = h('div.bb-row'), pages = h('div.bb-pages'), tip = h('div.bb-tip'), el = h('div.buildbar', null, tip, h('div.bb-shelf', null, pages, bar)); root.append(el); let sel = null, key = '', slow = 0, cells = {};
  const count = (b) => store.eco.counts?.[b] ?? store.buildings.reduce((a, x) => a + (x.b === b), 0);
  const placed = (b) => store.buildings.reduce((a, x) => a + (x.b === b), 0);
  const price = (b) => buildPrice(b, placed(b), store.stats.buildCost);
  const picture = (b) => livePic(getIcon, b, BUILDING_ICON[b] || 'box');
  // Eine Seite zur Zeit; Tasten 1-9 gelten für die sichtbare Seite, 0 blättert.
  function render() {
    bar.textContent = ''; pages.textContent = ''; cells = {}; const P = buildPages(store), at = P.find((p) => p.items.includes(sel)) || P[0]; if (!at) return;
    P.forEach((p) => pages.append(h('button' + (p === at ? '.on' : ''), { type: 'button', tabIndex: -1, onclick: () => actions.selectBuild(p.items[0]) }, p.name, h('small', null, p.items.length)))); if (P.length > 1) pages.append(h('span.bb-turn', null, h('kbd', null, '0'), 'blättert'));
    at.items.forEach((b, i) => { const D = BUILDINGS[b], c = h('span.bb-cost'), n = h('span.bb-n'), e = h('button.bb-cell', { type: 'button', tabIndex: -1, onclick: () => actions.selectBuild(b) }, h('kbd', null, i + 1), picture(b), h('span.bb-name', null, D.name), c, n); cells[b] = { e, c, n, un: true }; bar.append(e); });
  }
  const sig = () => store.act + [...store.unlock].join() + pageOf(sel).id;
  function live() { for (const b in cells) { const c = cells[b], p = price(b), D = BUILDINGS[b]; if (c.un) { setText(c.c, money(p, D.currency)); toggle(c.e, 'poor', store[D.currency] < p); } const n = count(b); setText(c.n, n ? '×' + fmt(n) : ''); toggle(c.e, 'sel', b === sel); } }
  const item = (k, n) => h('span.bb-item', { style: { '--c': ITEMS[k]?.color || '#ccc' } }, svgIcon(ITEM_ICON[k] || 'box'), (n > 1 ? n + '× ' : '') + (ITEMS[k]?.name || 'dasselbe'));
  function tooltip() {
    tip.textContent = ''; const D = BUILDINGS[sel]; if (!D) return; const p = price(sel), ins = D.in ? Object.entries(D.in).map(([k, n]) => item(k, n)) : D.anyOf ? (D.anyOf.length > 1 ? [h('span.bb-item', null, svgIcon('can'), 'Bier, egal welches')] : D.anyOf.map((k) => item(k, 1))) : sel === 'versand' ? [ctx.mon?.orders.active ? item(ctx.mon.orders.active.kind, 1) : h('span.bb-item', null, svgIcon('box'), 'Auftragsware')] : [];
    const facts = [D.time && `${(D.time).toLocaleString('de-DE')} s je Vorgang`, D.power > 0 && store.act >= 3 && `${D.power} Strom`, D.power < 0 && `liefert ${-D.power} Strom`, D.loo > 0 && store.act >= 3 && `${D.loo} Klobedarf`, D.loo < 0 && `reicht für ${-D.loo} Klobedarf`, D.funnel && `${D.funnel}× Zählung`, D.radius && `Umkreis ${D.radius} m`, `${D.size}×${D.size} Zellen`].filter(Boolean);
    const outs = D.wurst ? [h('span.bb-item', null, svgIcon('sausage'), 'Wurst')] : D.out === 'same' ? [h('span.bb-item', null, svgIcon('keg'), 'Gebinde')] : D.out ? [item(D.out, 1), D.out2 && store.act >= 3 && item(D.out2, 1)].filter(Boolean) : sel === 'versand' ? [h('span.bb-item', null, svgIcon('star'), 'Belohnung')] :  sel === 'pfand' ? [h('span.bb-item', null, svgIcon('coin'), 'Pfand')] : [];
    tip.append(h('div.bb-head', null, h('b', null, D.name), h('span.bb-price' + (store[D.currency] < p ? '.poor' : ''), null, svgIcon(D.currency === 'pfand' ? 'coin' : 'star'), `${money(p, D.currency)} ${D.currency === 'pfand' ? 'Pfand' : 'Punkte'}`)), h('p', null, D.desc));
    if (ins.length || outs.length) tip.append(h('div.bb-flow', null, ins, h('i.bb-arrow'), outs, D.funnel ? h('span.bb-item.tr', null, svgIcon('funnel'), 'Trichter') : null)); tip.append(h('div.bb-facts', null, facts.map((f) => h('span', null, f))));
  }
  return {
    el, set(b) { const was = sel; sel = b; toggle(el, 'on', !!b); root.classList.toggle('building', !!b); if (b) { const k = sig(); if (k !== key) { key = k; render(); } live(); if (was !== b) tooltip(); } },
    update(dt) { if (!sel || (slow -= dt) > 0) return; slow = 0.25; const k = sig(); if (k !== key) { key = k; render(); } live(); tooltip(); },
  };
}
