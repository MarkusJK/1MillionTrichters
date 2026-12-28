// Werkzeugleiste, darüber was man trägt. Gewählt ist, was seinen Namen zeigt.
import { TOOLS, ITEMS } from '../../../shared/defs.js';
import { h, setText, toggle, css, fmt } from './dom.js';
import { svgIcon, ITEM_ICON, TOOL_ICON, livePic } from './icons.js';
const frac = (c, now) => { if (!c || c.until <= now) return 0; const d = c.dur > 400 ? c.dur : c.dur * 1000; return Math.min(1, (c.until - now) / Math.max(1, d)); };
export const cooldownOf = (store, id, now = performance.now()) => frac(store.cooldowns?.[id], now);
export function createHotbar(root, ctx) {
  const { store, getIcon } = ctx, bar = h('div.hotbar'), goods = h('div.goods'), S = {}; root.append(goods, bar); let key = '', slow = 0;
  const pic = (id) => (id === 'hand' ? svgIcon('hand') : livePic(getIcon, 'tool:' + id, TOOL_ICON[id]));
  TOOLS.forEach((t, i) => { const p = h('span.hb-pic'), cd = h('i.hb-cd'), sec = h('b.hb-sec'), fill = h('i'), tank = h('span.hb-tank', null, fill), nm = h('span.hb-name', null, t.name), e = h('div.hb-slot', null, h('kbd', null, i + 1), p, nm, cd, sec, t.id === 'sauger' ? tank : null); S[t.id] = { e, p, cd, sec, fill, own: null }; bar.append(e); });
  const chip = (k, count, n, cls = '') => h('span.gd' + cls, { style: { '--c': ITEMS[k]?.color || '#ccc' }, title: ITEMS[k]?.name || k }, h('span.disc', null, svgIcon(ITEM_ICON[k] || 'box', 'var(--c)')), h('b', null, count > 1 ? '×' + count : ''), n > count ? h('small', null, `(${fmt(n)})`) : null);
  const group = (list) => { const by = {}; for (const c of list) { (by[c.k] ||= [0, 0])[0]++; by[c.k][1] += c.n; } return by; };
  function drawGoods() {
    const cap = Math.max(1, Math.floor(store.stats.carryCap)), carry = store.you.carry, full = carry.filter((c) => c.k !== 'empty'), em = carry.filter((c) => c.k === 'empty').reduce((a, c) => a + c.n, 0), tank = store.you.tank || [], tcap = Math.floor(store.stats.suckTank || 0), sg = store.unlock.has('tool:sauger'), k = JSON.stringify([cap, full, em, sg && tank, tcap]);
    if (sg) css(S.sauger.fill, 'height', `${Math.min(100, (tank.length / Math.max(1, tcap)) * 100).toFixed(0)}%`); if (k === key) return; key = k; goods.textContent = '';
    const box = h('div.gd-box', { title: 'In den Händen' }), H = group(full); for (const x in H) box.append(chip(x, H[x][0], H[x][1])); if (!full.length) box.append(h('span.gd-none', null, 'Hände frei')); box.append(h('span.gd-cap' + (full.length >= cap ? '.max' : ''), null, `${full.length}/${cap}`)); goods.append(box);
    if (tank.length) { const G = group(tank), b = h('div.gd-box', { title: 'Im Kanister' }, svgIcon('vacuum')); for (const x in G) b.append(chip(x, G[x][0], G[x][1])); b.append(h('span.gd-cap' + (tank.length >= tcap ? '.max' : ''), null, `${tank.length}/${tcap}`)); goods.append(b); }
    if (em) goods.append(h('div.gd-box.em', null, chip('empty', 0, 0), h('b', null, `${fmt(em)} leer`)));
  }
  return { goods, bar, update(dt) {
    const now = performance.now(), sel = store.tool || 'hand';
    for (const t of TOOLS) { const c = S[t.id], own = t.id === 'hand' || store.unlock.has('tool:' + t.id); if (c.own !== own) { c.own = own; toggle(c.e, 'own', own); c.p.textContent = ''; if (own) c.p.append(pic(t.id)); } toggle(c.e, 'sel', own && t.id === sel); const f = own ? frac(store.cooldowns?.[t.id], now) : 0; css(c.cd, '--f', f.toFixed(3)); const left = f ? (store.cooldowns[t.id].until - now) / 1000 : 0; setText(c.sec, left > 1.5 ? Math.ceil(left) : ''); if (c.was && !f && c.was > 0) { c.e.classList.remove('back'); void c.e.offsetWidth; c.e.classList.add('back'); } c.was = f; }
    if ((slow -= dt) <= 0) { slow = 0.1; drawGoods(); }
  } };
}
