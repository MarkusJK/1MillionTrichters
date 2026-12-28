import { BUILDINGS, ITEMS, PONTON, maxTier, tierName } from '../../../shared/defs.js';
import { h, setText, toggle, css, fmt, money } from './dom.js';
import { svgIcon, BUILDING_ICON, ITEM_ICON, livePic } from './icons.js';
import { PONTON_ID, buildPages, pageOf } from './buildpages.js';
import { defaultTier, openTier, pontonPrice, tierFacts, tierPrice } from './tiers.js';
export function createBuildBar(root, ctx) {
  const { store, actions, getIcon } = ctx, bar = h('div.bb-row'), pages = h('div.bb-pages'), tip = h('div.bb-tip'), el = h('div.buildbar', null, tip, h('div.bb-shelf', null, pages, bar)); root.append(el); let sel = null, want = 0, key = '', slow = 0, cells = {};
  const count = (b) => store.eco.counts?.[b] ?? store.buildings.reduce((a, x) => a + (x.b === b), 0);
  const placed = (b) => store.buildings.reduce((a, x) => a + (x.b === b), 0);
  const tier = (b) => (b === sel && want ? Math.min(want, openTier(store, b)) : defaultTier(store, b)), price = (b) => (b === PONTON_ID ? pontonPrice(store) : tierPrice(store, b, tier(b))), label = (b) => (b === PONTON_ID ? 'Ponton' : tierName(b, tier(b)));
  const picture = (b, lv) => livePic(getIcon, lv > 1 ? [`${b}@${lv}`, b] : b, BUILDING_ICON[b] || 'box');
  // Eine Seite zur Zeit; Tasten 1-9 gelten für die sichtbare Seite, 0 blättert.
  function render() {
    bar.textContent = ''; pages.textContent = ''; cells = {}; const P = buildPages(store), at = P.find((p) => p.items.includes(sel)) || P[0]; if (!at) return;
    P.forEach((p) => pages.append(h('button' + (p === at ? '.on' : ''), { type: 'button', tabIndex: -1, onclick: () => actions.selectBuild(p.items[0]) }, p.name, h('small', null, p.items.length)))); if (P.length > 1) pages.append(h('span.bb-turn', null, h('kbd', null, '0'), 'blättert'));
    at.items.forEach((b, i) => { const lv = b === PONTON_ID ? 1 : tier(b), c = h('span.bb-cost'), n = h('span.bb-n'), e = h('button.bb-cell', { type: 'button', tabIndex: -1, onclick: () => actions.selectBuild(b) }, h('kbd', null, i + 1), picture(b, lv), h('span.bb-name', null, label(b)), h('span.bb-lv', null, Array.from({ length: b === PONTON_ID || maxTier(b) < 2 || lv < 2 ? 0 : lv }, () => h('i'))), c, n); cells[b] = { e, c, n }; bar.append(e); });
  }
  const sig = () => { const p = pageOf(sel); return [store.act, store.unlock.size, p.id, p.items.map((b) => (b === PONTON_ID ? 0 : tier(b)))].join(); };
  function live() { for (const b in cells) { const c = cells[b], p = price(b), n = b === PONTON_ID ? store.pontons?.length || 0 : count(b); setText(c.c, p ? money(p, 'pfand') : 'gratis'); toggle(c.e, 'poor', store.pfand < p); setText(c.n, n ? '×' + fmt(n) : ''); toggle(c.e, 'sel', b === sel); } }
  const item = (k, n) => h('span.bb-item', { style: { '--c': ITEMS[k]?.color || '#ccc' } }, svgIcon(ITEM_ICON[k] || 'box'), (n > 1 ? n + '× ' : '') + (ITEMS[k]?.name || 'dasselbe'));
  function tooltip() {
    if (sel === PONTON_ID) return pontonTip(); const D = BUILDINGS[sel]; if (!D) { tip.textContent = ''; return; } const p = price(sel), lv = tier(sel), key2 = [sel, lv, p, store.pfand < p, openTier(store, sel), ctx.mon?.orders.active?.id].join(); if (key2 === tipKey) return; tipKey = key2; tip.textContent = ''; const F = tierFacts(sel, lv, store.stats), ins = D.in ? Object.entries(D.in).map(([k, n]) => item(k, n)) : D.anyOf ? (D.anyOf.length > 1 ? [h('span.bb-item', null, svgIcon('can'), 'Bier, egal welches')] : D.anyOf.map((k) => item(k, 1))) : sel === 'versand' ? [ctx.mon?.orders.active ? item(ctx.mon.orders.active.kind, 1) : h('span.bb-item', null, svgIcon('box'), 'Auftragsware')] : [];
    const facts = [F.text && (D.power < 0 ? `liefert ${F.text}` : D.loo < 0 ? `reicht für ${F.text}bedarf` : F.text), F.note, F.power > 0 && store.act >= 3 && `braucht ${Math.round(F.power)} Strom`, F.loo > 0 && store.act >= 3 && `braucht ${Math.round(F.loo)} Klo`, D.funnel && `${D.funnel}× Zählung`, D.radius && `Umkreis ${D.radius} m`, `${D.size}×${D.size} Zellen`].filter(Boolean);
    const outs = D.wurst ? [h('span.bb-item', null, svgIcon('sausage'), 'Wurst')] : D.out === 'same' ? [h('span.bb-item', null, svgIcon('keg'), 'Gebinde')] : D.out ? [item(D.out, 1), D.out2 && store.act >= 3 && item(D.out2, 1)].filter(Boolean) : sel === 'versand' ? [h('span.bb-item', null, svgIcon('star'), 'Belohnung')] :  sel === 'pfand' ? [h('span.bb-item', null, svgIcon('coin'), 'Pfand')] : [];
    tip.append(h('div.bb-head', null, h('b', null, label(sel)), h('span.bb-price' + (store.pfand < p ? '.poor' : ''), null, svgIcon('coin'), money(p, 'pfand'))), h('p', null, D.desc.split(/(?<=\.) /)[0]));
    if (ins.length || outs.length) tip.append(h('div.bb-flow', null, ins, h('i.bb-arrow'), outs, D.funnel ? h('span.bb-item.tr', null, svgIcon('funnel'), 'Trichter') : null)); (tip.querySelector('.bb-flow') || tip).append(h('div.bb-facts', null, facts.map((f) => h('span', null, f))));
    if (openTier(store, sel) > 1) tip.append(h('div.bb-tiers', null, h('kbd', null, 'T'), Array.from({ length: openTier(store, sel) }, (_, i) => h('span' + (i + 1 === lv ? '.on' : ''), null, tierName(sel, i + 1)))));
  }
  const lift = () => css(root, '--bb', el.offsetHeight + 'px'); // Eingabehilfe sitzt immer über der Tafel
  let tipKey = '';
  function pontonTip() {
    const n = store.pontons?.length || 0, max = PONTON.max[store.act - 1], p = pontonPrice(store), k = ['p', n, max, p, store.pontonFree, store.pfand < p].join(); if (k === tipKey) return; tipKey = k; tip.textContent = '';
    tip.append(h('div.bb-head', null, h('b', null, 'Ponton'), h('span.bb-price' + (store.pfand < p ? '.poor' : ''), null, svgIcon('coin'), p ? money(p, 'pfand') : 'gratis')), h('p', null, 'Mehr Deck, wo ihr es braucht: vorn, daneben oder hinterm Boot. Muss irgendwo andocken.'),
      h('div.bb-facts', null, h('span', null, `${PONTON.size}×${PONTON.size} Zellen`), h('span', null, n >= max ? `${n} von ${max}, mehr erst im nächsten Hafen` : `${n} von ${max} verlegt`), store.pontonFree > 0 ? h('span.free', null, `${store.pontonFree} gratis: das Deck ist drübergewachsen`) : null));
  }
  return {
    el, set(b, lv) { const was = sel; if (b !== was || lv !== undefined) want = lv || 0; sel = b; toggle(el, 'on', !!b); root.classList.toggle('building', !!b); if (b) { const k = sig(); if (k !== key) { key = k; render(); } live(); if (was !== b) tipKey = ''; tooltip(); lift(); } },
    update(dt) { if (!sel || (slow -= dt) > 0) return; slow = 0.25; const k = sig(); if (k !== key) { key = k; render(); } live(); tooltip(); lift(); },
  };
}
