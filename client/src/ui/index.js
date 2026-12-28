// createUI({store,send,actions,getIcon?,models?,audio?}): alles, was flach ist.
import './style.css';
import { TREE } from '../../../shared/tree.js';
import { h, fmt } from './dom.js';
import { createHud, createWin } from './hud.js';
import { createFunnelHud } from './funnelhud.js';
import { createBuildBar } from './buildbar.js';
import { createTree } from './tree.js';
import { createMenu } from './menu.js';
import { createShop, createFilterPick } from './shop.js';
import { createMonitor, createLeitstand, rewardText } from './leitstand.js';

export function createUI({ store, send, actions = {}, getIcon, models, audio }) {
  const root = document.getElementById('ui') || document.body.appendChild(h('div', { id: 'ui' })); root.classList.add('ui-root');
  if (!store.tree?.length) store.tree = TREE;
  const act = new Proxy(actions, { get: (t, k) => t[k] || (() => {}) });
  const ctx = {
    store, send, actions: act, getIcon: getIcon || (models?.icon ? (b) => models.icon(b) : null), auto: /[?&](auto|noloop)=/.test(location.search),
    play: (n, vol = 1) => audio?.play?.(n, { vol }), close: () => leave(), openTree: () => ui.openTree(), openShop: () => ui.openShop(),
  };
  ctx.mon = createMonitor(store);
  const hud = createHud(root, ctx), funnel = createFunnelHud(root), build = createBuildBar(root, ctx), tree = createTree(root, ctx), menu = createMenu(root, ctx), win = createWin(root, ctx), leit = createLeitstand(root, ctx, ctx.mon), shop = createShop(root, ctx), filter = createFilterPick(root, ctx); ctx.shopFresh = () => shop.fresh; ctx.bought = (p, what) => hud.feed(p, what);
  const open = () => tree.open || menu.open || win.open || leit.open || shop.open || filter.open;
  function leave() { const was = open(); ui.closeAll(); if (was && store.me !== null) act.lock(); else if (was && store.me === null) menu.show(); }
  // Nur solange eine Tafel offen ist, landen Tasten hier; sonst sieht das Spiel alles.
  addEventListener('keydown', (e) => {
    if (!open()) return;
    if (e.code === 'F9' && store.admin && store.me !== null) { e.preventDefault(); if (menu.open) leave(); else ui.showMenu('admin'); } else if (tree.open) tree.key(e);
    else if ((leit.open && e.code === 'KeyL') || (shop.open && e.code === 'KeyK')) { e.preventDefault(); if (!e.repeat) leave(); }
    else if (filter.open && /^(Digit|Numpad)/.test(e.code)) filter.key(e);
    else if (shop.open && /^(Digit|Numpad)/.test(e.code)) shop.key(e);
    else if ((e.code === 'Escape' || e.code === 'Tab' && !menu.open) && store.me !== null) { e.preventDefault(); if (!e.repeat) leave(); } else if (e.code === 'Escape') e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', (e) => tree.keyup(e), true);
  for (const ev of ['mousedown', 'mouseup', 'wheel', 'click']) root.addEventListener(ev, (e) => { if (open()) e.stopPropagation(); });

  store.on('levels', (m) => { const n = store.tree.find((x) => x.id === m.node); if (!n) return; const p = store.players.find((x) => x.id === m.by) || (typeof m.by === 'string' ? { crew: m.by } : null); if (p && p.id !== store.me) hud.feed(p, n.name); });
  store.on('act', (m) => hud.actCard(m.act)); store.on('won', () => { act.unlock(); ui.closeAll(); win.show(); });
  store.on('fx', (m) => {
    if (m.k === 'thirst') ctx.play('thirst');
    if (m.k !== 'order') return; ctx.play(m.ok ? 'orderDone' : 'orderFail');
    const n = m.name || 'Auftrag', gain = rewardText(m.reward).map((t) => '+' + t).join(', ');
    if (store.event) hud.toast(m.ok ? `Auftrag erfüllt: ${n}. ${gain}` : `Auftrag verpasst: ${n}.`, m.ok ? 'success' : 'info');
    else hud.eventResult(m.ok ? `${n} ist versorgt.` : `${n} trinkt jetzt woanders. Kostet nichts.`, !!m.ok, gain && m.ok ? gain : '', m.ok ? 'Auftrag erfüllt' : 'Zeit ist um');
  });
  store.on('result', (r) => hud.result(r));
  store.on('event', ({ ev, result: r }) => {
    if (ev || !r) return; const gain = [r.funnels > 0 && `+${fmt(r.funnels)} Trichter`, r.points && `${r.points > 0 ? '+' : '−'}${fmt(Math.abs(r.points))} Punkte`, r.legends > 0 && `+${r.legends} ${r.legends === 1 ? 'Legende' : 'Legenden'}`].filter(Boolean).join(', ');
    hud.eventResult(String(r.text || (r.ok ? 'Belohnung ist an Bord.' : 'Nächstes Mal.')), !!r.ok, gain);
  });

  let humT = 0;
  const ui = {
    showMenu(tab) { ui.closeAll(); act.unlock(); menu.show(tab); },
    toast: (msg, kind) => hud.toast(msg, kind), openTree() { if (store.me === null) return; ui.closeAll(); act.unlock(); tree.show(); },
    openLeitstand() { if (store.me === null) return; if (store.act < 2) return hud.toast('Den Leitstand gibt es ab Akt 2. Vorher gibt es nichts zu leiten.', 'info'); ui.closeAll(); act.unlock(); leit.show(); },
    openKiosk: (tab) => ui.openShop(tab),
    openShop(tab) { if (store.me === null) return; ui.closeAll(); act.unlock(); shop.show(tab); }, openFilter(b) { if (store.me === null) return; ui.closeAll(); act.unlock(); filter.show(b); },
    closeAll() { leit.close(); shop.close(); filter.close(); tree.close(); menu.close(); win.close(); }, isOpen: open, setPrompt: (t) => hud.setPrompt(t), funnelHud: (o) => funnel.set(o), buildBar: (b, lv) => build.set(b, lv),
    update(dt) { hud.update(dt, open()); funnel.update(dt); build.update(dt); tree.update(dt); leit.update(dt); shop.update(dt); if ((humT -= dt) <= 0) { humT = 0.25; audio?.drones?.((store.things || []).filter((t) => t.tool === 'drohne' && t.x !== undefined)); } },
    result: (r) => hud.result(r), actCard: (n) => hud.actCard(n), showWin: () => win.show(), feed: hud.feed, _tree: tree,
  };
  return ui;
}
