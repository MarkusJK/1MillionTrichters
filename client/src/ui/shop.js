// Kiosk: ein Tresen auf dem Boot. Ware im Regal, Preisschild dran, Klick aufs Preisschild und es gehört allen.
import { SHOP, SHOP_CATS, shopAct, shopById, shopCost } from '../../../shared/shop.js';
import { BUILDINGS, ITEMS, ACTS, CREW, TIERS, TOOLS, buildPrice, maxTier, tierName } from '../../../shared/defs.js';
import { h, setText, toggle, css, fmt, money } from './dom.js';
import { svgIcon, ITEM_ICON, thingIcon, livePic } from './icons.js';
import { shopRows } from './format.js';
import { BUILD_PAGES } from './buildpages.js';
import { countOf, plural, swapPrice, tierFacts } from './tiers.js';

/** 'max' | 'act' | 'req' | 'poor' | 'ok' */
export function shopState(s, it, extra = 0, spent = 0) { const l = (s.shop?.[it.id] || 0) + extra; if (l >= it.max) return 'max'; if (shopAct(it, l) > s.act) return 'act'; if (it.req.some((r) => !s.shop?.[r])) return 'req'; return s.pfand - spent >= shopCost(it, l) ? 'ok' : 'poor'; }
export const shopAffordable = (s) => SHOP.filter((it) => shopState(s, it) === 'ok').length;

export function createShop(root, ctx) {
  const { store, send, getIcon } = ctx; let on = false, tab = 'tool', cur = null, key = '', cards = {}, pend = {}, pendT = {}, known = {}, stamps = {}, slow = 0;
  const seen = new Set(); let freshAct = 0;
  const purse = h('b'), tabs = {}, bar = h('nav.k-tabs', { role: 'tablist' }), shelf = h('div.k-shelf'), slip = h('aside.k-slip'), log = [];
  for (const c of SHOP_CATS) { const dot = h('i'); tabs[c.id] = { dot, e: h('button', { type: 'button', role: 'tab', onclick: () => go(c.id) }, c.name, dot) }; bar.append(tabs[c.id].e); }
  const el = h('div.screen.kiosk', { role: 'dialog', 'aria-label': 'Kiosk' }, h('header.k-awning', null, h('h1', null, 'Kiosk'), bar, h('div.k-purse', null, svgIcon('coin'), purse, h('span', null, 'Pfand')), h('button.btn', { type: 'button', onclick: () => ctx.close() }, 'Zurück', h('kbd', null, 'K'))), h('div.k-room', null, shelf, slip)); root.append(el);
  const spent = () => Object.entries(pend).reduce((a, [id, n]) => { const it = shopById[id]; for (let i = 0; i < n; i++) a += shopCost(it, (store.shop?.[id] || 0) + i); return a; }, 0);
  const st = (it) => shopState(store, it, pend[it.id] || 0, spent()), lvl = (it) => (store.shop?.[it.id] || 0) + (pend[it.id] || 0), cost = (it) => shopCost(it, lvl(it));
  const mark = (it) => (it.cat === 'tier' ? it.id + lvl(it) : it.id), isNew = (it) => (it.cat === 'tier' ? lvl(it) < it.max && shopAct(it, lvl(it)) <= store.act && it.req.every((r) => store.shop?.[r]) : it.act <= store.act && !store.shop?.[it.id]) && !seen.has(mark(it));
  const picture = (it) => livePic(getIcon, it.b || it.icon, thingIcon(it.icon));
  function buy(it) {
    if (st(it) !== 'ok') { const c = cards[it.id]; if (c) { c.e.classList.remove('no'); void c.e.offsetWidth; c.e.classList.add('no'); } ctx.play('error', 0.5); cur = it; slipKey = ''; return; }
    pend[it.id] = (pend[it.id] || 0) + 1; pendT[it.id] = 2.5; cur = it; slipKey = ''; send({ t: 'shop', id: it.id }); ctx.play('purchase'); live();
  }
  function go(t) { if (t !== tab) { leaveTab(); tab = t; ctx.play('click'); } cur = null; key = ''; slipKey = ''; draw(); shelf.scrollTop = 0; }
  const leaveTab = () => { for (const it of SHOP) if (it.cat === tab && it.act <= store.act) seen.add(mark(it)); };
  const chip = (k, n = 1) => h('span.k-chip', { style: { '--c': ITEMS[k].color }, title: ITEMS[k].name }, svgIcon(ITEM_ICON[k], 'var(--c)'), n > 1 ? h('b', null, n) : null);
  function recipe(b, words) {
    const D = BUILDINGS[b], ins = D.in ? Object.entries(D.in).map(([k, n]) => chip(k, n)) : D.anyOf ? (D.anyOf.length > 1 ? [h('span.k-word', null, 'jedes Bier')] : [chip(D.anyOf[0])]) : [], outs = D.funnel ? [h('span.k-chip.fun', null, svgIcon('funnel'), h('b', null, D.funnel > 1 ? '×' + D.funnel : ''))] : [];
    if (D.out && D.out !== 'same') outs.push(chip(D.out)); if (D.out2) outs.push(chip(D.out2)); if (D.out === 'same') outs.push(h('span.k-word', null, 'Gebinde')); if (b === 'pfand') outs.push(h('span.k-word', null, 'Pfand')); if (D.wurst) outs.push(h('span.k-word', null, 'Wurst')); if (D.power < 0) outs.push(h('span.k-word', null, `${-D.power} Strom`)); if (D.loo < 0) outs.push(h('span.k-word', null, `${-D.loo} Klo`));
    if (!ins.length && !outs.length) return words ? null : h('span.k-word.dim', null, D.size === 1 || b === 'storage' ? 'Logistik' : b === 'versand' ? 'für Aufträge' : 'Tempo'); return h('div.k-rec', null, ins, ins.length ? h('i.k-to') : null, outs);
  }
  function card(it) {
    const price = h('b'), tag = h('span.k-tag', null, svgIcon('coin'), price), pips = it.max > 1 ? h('span.k-pips', null, Array.from({ length: it.max }, () => h('i'))) : null, say = h('span.k-say'), nw = h('span.k-new', null, 'neu'), stamp = h('span.k-stamp');
    const e = h('button.k-card.' + it.cat, { type: 'button', onclick: () => buy(it), onpointerenter: () => { cur = it; }, onfocus: () => { cur = it; } }, h('span.k-pic', null, picture(it)), h('span.k-name', null, it.name), pips, it.cat === 'machine' ? recipe(it.b) : say, tag, nw, stamp); cards[it.id] = { e, price, tag, pips, say, nw, stamp, it }; return e;
  }
  const group = (title, note, items, cls = '') => items.length ? h('section.k-board' + cls, null, h('div.k-plank', null, h('b', null, title), note ? h('span', null, note) : null), h('div.k-goods', null, items.map(card))) : null;
  function draw() {
    if (tab === 'tier') { drawTiers(); return live(); }
    const list = SHOP.filter((i) => i.cat === tab), k = [tab, store.act, list.filter((i) => done(i)).map((i) => i.id)].join(); if (k !== key) {
      key = k; cards = {}; shelf.textContent = ''; const C = SHOP_CATS.find((c) => c.id === tab), open = list.filter((i) => i.act <= store.act && !done(i)), owned = list.filter(done), next = list.filter((i) => i.act === store.act + 1 && !done(i)), far = list.filter((i) => i.act > store.act + 1).length;
      const add = (...x) => shelf.append(...x.filter(Boolean)); add(group(open.length ? 'Im Regal' : '', C.desc, open)); if (!open.length) add(h('p.k-none', null, list.every(done) ? 'Alles weg. Ihr habt den Laden leergekauft.' : 'Hier habt ihr schon alles. Nachschub kommt im nächsten Hafen.'));
      if (next.length) add(group(`Ab ${ACTS[store.act].name}`, 'Der Händler wartet am nächsten Steg.', next, '.later')); if (owned.length) add(group('Schon an Bord', '', owned, '.owned')); if (far) add(h('p.k-none', null, `${far} ${far === 1 ? 'Ding liegt' : 'Dinge liegen'} noch unterm Tresen.`));
    } live();
  }
  // Ausbaustufen: je Aufgabe eine Leiter von links nach rechts. Gekauft wird immer die nächste Sprosse, nur die trägt ein Preisschild.
  const ORDER = BUILD_PAGES.flatMap((p) => p.items).filter((b) => TIERS[b]), rungs = {}, usable = (b) => BUILDINGS[b].act <= store.act && shopById['u_' + b].req.every((r) => store.shop?.[r]);
  const place = (b) => { const s = st(shopById['u_' + b]); return stamps['u_' + b] ? 0 : s === 'max' ? 2 : s === 'act' ? 1 : 0; };
  function drawTiers() {
    const list = ORDER.filter(usable), k = ['T', store.act, list.map((b) => b + place(b) + lvl(shopById['u_' + b]))].join(); if (k === key) return; key = k; cards = {}; shelf.textContent = ''; const top = shelf.scrollTop;
    const groups = [['Nächste Stufe', 'Dasselbe Loch im Deck, mehr Durst. Tauschen mit U, Bänder einfach überziehen.', 0], ['Weiter im nächsten Hafen', '', 1], ['Ausgereizt', '', 2]];
    for (const [t, note, g] of groups) { const L = list.filter((b) => place(b) === g); if (L.length) shelf.append(h('section.k-board.k-ladders', null, h('div.k-plank', null, h('b', null, t), note ? h('span', null, note) : null), L.map(ladder))); }
    const later = ORDER.length - list.length; if (later) shelf.append(h('p.k-none', null, `${later} weitere Leitern erscheinen, sobald ihr das Grundbauteil habt.`)); shelf.scrollTop = top;
  }
  function ladder(b) {
    const it = shopById['u_' + b], own = lvl(it) + 1, row = h('div.k-ladder', { onpointerenter: () => { cur = it; } });
    TIERS[b].forEach((T, i) => { const lv = i + 1, F = tierFacts(b, lv, store.stats), P = i && tierFacts(b, lv - 1, store.stats), nx = lv === own + 1, locked = T.act > store.act, gain = i && P.v ? F.v / P.v : 0;
      const price = nx ? h('b') : null, tag = nx ? h('span.k-tag', null, svgIcon('coin'), price) : null, stamp = nx || lv === own ? h('span.k-stamp') : null, nw = nx ? h('span.k-new', null, 'neu') : null;
      const e = h((nx ? 'button' : 'div') + '.k-rung' + (lv < own ? '.old' : lv === own ? '.own' : nx ? '.next' : '.far'), nx ? { type: 'button', onclick: () => buy(it), onfocus: () => { cur = it; } } : null, h('span.k-pic', null, livePic(getIcon, [`${b}@${lv}`, b], thingIcon('b:' + b))), h('span.k-rt', null, h('b', null, T.name), h('span', null, F.text, gain > 1.05 ? h('em', null, ` ×${gain.toLocaleString('de-DE', { maximumFractionDigits: 1 })}`) : null), F.note && b === 'korb' ? h('small', null, F.note) : store.act >= 3 && (F.power || F.loo) ? h('small', null, [F.power && `${Math.round(F.power)} Strom`, F.loo && `${Math.round(F.loo)} Klo`].filter(Boolean).join(', ')) : null, locked && lv > own ? h('small.k-act', null, `ab Akt ${T.act}`) : lv === own ? h('small.k-have', null, 'habt ihr') : null), tag, nw, stamp);
      row.append(e); if (nx) cards[it.id] = { e, price, tag, nw, stamp, it, rung: true }; else if (lv === own && !cards[it.id]) cards[it.id] = { e, stamp, it, rung: true }; }); return row;
  }
  // Frisch Gekauftes bleibt kurz mit Stempel stehen, bevor es ins untere Regal wandert.
  const done = (it) => (store.shop?.[it.id] || 0) >= it.max && !stamps[it.id];
  let slipKey = '';
  function live() {
    setText(purse, fmt(Math.max(0, store.pfand - spent())));
    for (const c of SHOP_CATS) { const L = SHOP.filter((i) => i.cat === c.id), n = L.filter((i) => st(i) === 'ok').length, nw = L.some(isNew); tabs[c.id].e.setAttribute('aria-selected', String(c.id === tab)); setText(tabs[c.id].dot, n || ''); toggle(tabs[c.id].dot, 'nil', !n); toggle(tabs[c.id].e, 'fresh', nw); }
    for (const id in cards) { const c = cards[id], it = c.it, s = st(it), l = lvl(it); if (c.rung) { liveRung(c, id, s); continue; } c.e.className = `k-card ${it.cat} s-${s}` + (c.e.classList.contains('no') ? ' no' : '') + (stamps[id] ? ' sold' : '') + (cur === it ? ' cur' : ''); setText(c.price, s === 'max' ? '' : money(cost(it), 'pfand')); toggle(c.tag, 'nil', s === 'max'); toggle(c.nw, 'on', isNew(it)); if (c.pips) [...c.pips.children].forEach((p, i) => toggle(p, 'on', i < l));
      if (it.cat !== 'machine') { const r = shopRows({ ...it }, lv(it), store.tree)[0]; const u = r && r[2] ? r[1].replace(/^[×\d.,]+/, '') : ''; setText(c.say, r ? `${r[0]} ${r[2] ? `${u && r[2].endsWith(u) ? r[1].slice(0, -u.length) : r[1]} ▸ ${r[2]}` : r[1]}` : ''); }
      const S = stamps[id]; if (S) { setText(c.stamp, S.name ? `Gekauft: ${S.name}` : 'Gekauft'); c.stamp.style.setProperty('--c', S.color); } }
    drawSlip();
  }
  function liveRung(c, id, s) { if (c.tag) { for (const k of ['ok', 'poor', 'act', 'req']) toggle(c.e, 's-' + k, s === k); setText(c.price, money(cost(c.it), 'pfand')); toggle(c.nw, 'on', isNew(c.it)); } const S = stamps[id], at = S && (c.tag ? null : c); toggle(c.e, 'sold', !!at); if (at) { setText(c.stamp, S.name ? `Gekauft: ${S.name}` : 'Gekauft'); css(c.stamp, '--c', S.color); } }
  const lv = (it) => ({ ...store.levels, ...store.shop, [it.id]: lvl(it) });
  function drawSlip() {
    const it = cur, k = it ? [it.id, st(it), lvl(it), log.length, store.act].join() : 'x' + log.length + store.act; const lack = slip.querySelector('.k-lack'); if (it && lack && k === slipKey) setText(lack, lackText(it)); if (k === slipKey) return; slipKey = k; slip.textContent = '';
    if (!it) { slip.append(h('h2', null, 'Was darf’s sein?'), h('p', null, 'Bezahlt wird mit Pfand aus der gemeinsamen Kasse. Gekauft ist gekauft, und zwar für alle.'), h('p', null, 'Bessere Werte kosten Punkte, die gibt es im Skilltree.')); tail(); return; }
    const s = st(it), D = it.b && BUILDINGS[it.b], T = it.tool && TOOLS.findIndex((t) => t.id === it.tool);
    if (it.cat === 'tier') return tierSlip(it, s);
    slip.append(h('h2', null, it.name), h('p', null, it.desc));
    if (it.tool) slip.append(h('p.k-keys', null, h('kbd', null, T + 1), 'in die Hand, ', h('kbd', null, 'Linksklick'), 'benutzen', TOOLS[T].alt ? [', ', h('kbd', null, 'Rechtsklick'), TOOLS[T].alt.toLowerCase()] : null));
    if (D) { const names = (o) => Object.entries(o).map(([k, n]) => (n > 1 ? n + '× ' : '') + ITEMS[k].name).join(' + '), rows = [D.in && ['Braucht', names(D.in)], D.anyOf && ['Trinkt', D.anyOf.length > 1 ? 'Bier aller Sorten' : ITEMS[D.anyOf[0]].name], D.out && D.out !== 'same' && ['Macht', ITEMS[D.out].name + (D.out2 && store.act >= 3 ? ' + ' + ITEMS[D.out2].name : '')], D.time && ['Dauer', `${D.time.toLocaleString('de-DE')} s`], ['Aufstellen ab', money(buildPrice(it.b, 0, store.stats.buildCost), 'pfand')], store.act >= 3 && D.power && ['Strom', D.power > 0 ? `braucht ${D.power}` : `liefert ${-D.power}`], store.act >= 3 && D.loo && ['Klo', D.loo > 0 ? `braucht ${D.loo}` : `reicht für ${-D.loo}`]].filter(Boolean); slip.append(table(rows.map(([a, b]) => [a, b, null]))); }
    else slip.append(table(shopRows(it, lv(it), store.tree)));
    if (s === 'act') slip.append(h('div.k-why', null, `Gibt es erst ab Akt ${it.act}, ${ACTS[it.act - 1].name}.`)); else if (s === 'req') slip.append(h('div.k-why', null, 'Erst dran: ' + it.req.filter((r) => !store.shop?.[r]).map((r) => shopById[r].name).join(', '))); else if (s === 'max') slip.append(h('div.k-why.good', null, it.cat === 'machine' ? 'Bauplan ist an Bord. Aufstellen mit B.' : 'Besser wird es nicht.'));
    else { slip.append(h('div.k-sum', null, h('span', null, lvl(it) ? `Stufe ${lvl(it) + 1} von ${it.max}` : 'Preis'), h('b', null, money(cost(it), 'pfand')))); if (s === 'poor') slip.append(h('div.k-lack', null, lackText(it))); } tail();
  }
  function tierSlip(it, s) {
    const b = it.b, own = lvl(it) + 1, to = Math.min(own + 1, maxTier(b)), A = tierFacts(b, own, store.stats), B = tierFacts(b, to, store.stats), n = store.buildings.filter((x) => x.b === b && (x.lv || 1) === own).length, up = to > own, R = (a, x, y) => (x === y && !x ? null : [a, x, up && x !== y ? y : null]);
    slip.append(h('h2', null, tierName(b, to)), h('p', null, up ? `Macht denselben Job wie ${tierName(b, own)}, nur mehr davon.` : 'Mehr geht nicht. Außer mehr davon.'), table([R('Leistung', A.text, B.text), R('Strom', store.act >= 3 && A.power ? String(Math.round(A.power)) : '', store.act >= 3 && B.power ? String(Math.round(B.power)) : ''), R('Klo', store.act >= 3 && A.loo ? String(Math.round(A.loo)) : '', store.act >= 3 && B.loo ? String(Math.round(B.loo)) : ''), up && ['Tausch je Stück', money(Math.ceil(swapPrice(store, b, own, to)), 'pfand'), null], n && ['An Deck', `${n}× ${n === 1 ? tierName(b, own) : plural(tierName(b, own))}`, null]].filter(Boolean)));
    if (B.note) slip.append(h('p', null, B.note[0].toUpperCase() + B.note.slice(1) + '.'));
    if (s === 'act') slip.append(h('div.k-why', null, `Gibt es ab Akt ${shopAct(it, lvl(it))}, ${ACTS[shopAct(it, lvl(it)) - 1].name}.`)); else if (up) { slip.append(h('div.k-sum', null, h('span', null, 'Freischalten'), h('b', null, money(cost(it), 'pfand')))); if (s === 'poor') slip.append(h('div.k-lack', null, lackText(it))); } tail();
  }
  const lackText = (it) => `Es fehlen ${money(Math.max(0, Math.ceil(cost(it) - store.pfand + spent())), 'pfand')} Pfand`;
  const table = (rows) => h('table', null, h('tbody', null, rows.map(([a, b, c]) => h('tr', null, h('th', null, a), h('td', null, c ? [b, h('i.k-to'), h('b', null, c)] : b)))));
  function tail() { if (log.length) slip.append(h('div.k-log', null, h('b', null, 'Zuletzt über den Tresen'), log.slice(-4).reverse().map((l) => h('div', { style: { '--c': l.color } }, h('i'), `${l.name}: ${l.what}`)))); }
  // 'levels' trägt shop mit: hier steht fest, was wirklich gekauft wurde und von wem.
  store.on('welcome', () => { known = { ...(store.shop || {}) }; pend = {}; seen.clear(); log.length = 0; freshAct = store.act; for (const it of SHOP) if (it.act < store.act || (it.act === store.act && store.total > 200 && store.act > 1)) seen.add(mark(it)); key = ''; });
  store.on('levels', (m) => {
    const p = store.players.find((x) => x.id === m.by), c = CREW.find((x) => x.id === (p?.crew || m.by)); let any = false;
    for (const it of SHOP) { const a = known[it.id] || 0, b = store.shop?.[it.id] || 0; if (a === b) continue; known[it.id] = b; if (pend[it.id]) { pend[it.id] = Math.max(0, pend[it.id] - Math.max(0, b - a)); if (!pend[it.id]) delete pend[it.id]; } if (b < a) continue; if (m.shop && m.by === undefined) continue; any = it; stamps[it.id] = { t: 1.3, name: c?.name || '', color: c?.color || '#b3260c' }; log.push({ name: c?.name || 'Jemand', color: c?.color || '#999', what: it.cat === 'tier' ? tierName(it.b, b + 1) : it.name + (it.max > 1 && b > 1 ? ` Stufe ${b}` : '') }); }
    if (any && p && p.id !== store.me) { ctx.bought(p, any.cat === 'tier' ? tierName(any.b, (store.shop[any.id] || 0) + 1) : any.name); if (on) ctx.play('purchase', 0.6); } if (on) { key = ''; slipKey = ''; draw(); }
  });
  store.on('fx', (m) => { if (m.k === 'error' && Object.keys(pend).length) { pend = {}; slipKey = ''; if (on) live(); } });
  return {
    el, get open() { return on; }, get fresh() { return SHOP.some(isNew); }, buy: (id) => buy(shopById[id]),
    show(t) { on = true; if (t) tab = t; else { const f = SHOP.find((i) => isNew(i) && st(i) === 'ok') || SHOP.find((i) => st(i) === 'ok') || SHOP.find(isNew); if (f) tab = f.cat; } cur = null; key = slipKey = ''; toggle(el, 'on', true); draw(); ctx.play('kiosk'); },
    close() { if (on) leaveTab(); on = false; toggle(el, 'on', false); if (el.contains(document.activeElement)) document.activeElement.blur(); },
    key(e) { const n = /^(Digit|Numpad)([1-4])$/.exec(e.code); if (n) go(SHOP_CATS[n[2] - 1].id); },
    update(dt) { let re = false; for (const id in stamps) if ((stamps[id].t -= dt) <= 0) { delete stamps[id]; re = true; } for (const id in pendT) if (pend[id] && (pendT[id] -= dt) <= 0) { delete pend[id]; delete pendT[id]; } if (!on) return; if (re) draw(); if ((slow -= dt) <= 0) { slow = 0.12; live(); } },
  };
}

/** Sortierer einstellen: kleine Tafel mit allen Waren, die es an Bord geben kann. */
export function createFilterPick(root, ctx) {
  const { store, send } = ctx; let on = false, b = null; const box = h('div.f-box'), el = h('div.screen.filterpick', { onclick: (e) => { if (e.target === el) ctx.close(); } }, box); root.append(el);
  const kinds = () => { const s = new Set(['malt', 'warm', 'cold', 'empty']); for (const k in BUILDINGS) if (store.unlock.has(k)) { const D = BUILDINGS[k]; if (D.out && D.out !== 'same') s.add(D.out); if (D.out2 && store.act >= 3) s.add(D.out2); } if (b?.k) s.add(b.k); return Object.keys(ITEMS).filter((k) => s.has(k)); };
  const pick = (k) => { ctx.play('click'); send({ t: 'filter', x: b.x, z: b.z, k }); ctx.close(); };
  return { el, get open() { return on; }, show(B) { b = store.buildings.find((x) => x.id === B?.id) || B; if (!b) return; on = true; box.textContent = ''; box.append(h('h2', null, 'Was fährt geradeaus?'), h('p', null, 'Alles andere biegt links und rechts ab.'), h('div.f-list', null, kinds().map((k, i) => h('button' + (k === b.k ? '.on' : ''), { type: 'button', style: { '--c': ITEMS[k].color }, onclick: () => pick(k) }, h('span.disc', null, svgIcon(ITEM_ICON[k], 'var(--c)')), ITEMS[k].name, i < 9 ? h('kbd', null, i + 1) : null)))); toggle(el, 'on', true); }, close() { on = false; toggle(el, 'on', false); }, key(e) { const n = /^(Digit|Numpad)([1-9])$/.exec(e.code), k = n && kinds()[n[2] - 1]; if (k) pick(k); } };
}
