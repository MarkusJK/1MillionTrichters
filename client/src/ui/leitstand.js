// Leitstand: was fließt, wer wartet, woran es hängt. Oben steht die Antwort, darunter die Begründung.
import { BUILDINGS, ITEMS, ORDERS, WURST } from '../../../shared/defs.js';
import { h, setText, toggle, css, fmt, money } from './dom.js';
import { BUILD_PAGES } from './buildpages.js';
import { svgIcon, BUILDING_ICON, ITEM_ICON } from './icons.js';
import { findBottleneck, orderEta, thirstTip } from './bottleneck.js';
import { deckUse, nameOf, typeName } from './tiers.js';

const GROUPS = [['Rohstoffe', ['malt', 'hops', 'limo']], ['Bier', ['warm', 'cold', 'export', 'radler', 'premium', 'bock', 'kosmos']], ['Kreislauf', ['empty', 'dose', 'treber']]], GOODS = GROUPS.flatMap((g) => g[1]), NS = 'http://www.w3.org/2000/svg', HIST = 60, STEP = 2000; // 2 Minuten Verlauf
const LABEL = Object.fromEntries(Object.keys(ITEMS).map((k) => [k, ITEMS[k].name])); Object.assign(LABEL, { export: 'Export', kosmos: 'Kosmisch', limo: 'Limo' });
const TYPE_ORDER = ['stoff', 'brau', 'trichter', 'bord', 'wege'].flatMap((p) => BUILD_PAGES.find((x) => x.id === p).items);
const per = (v) => (v < 10 && v > 0.05 ? v.toLocaleString('de-DE', { maximumFractionDigits: 1 }) : fmt(Math.round(v)));
export const clock = (s) => (s >= 3600 ? 'über 1 h' : Number.isFinite(s) ? `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}` : '–');
export const rewardText = (r = {}) => [r.points > 0 && `${fmt(r.points)}\u00a0Punkte`, r.pfand > 0 && `${money(r.pfand, 'pfand')} Pfand`.replace(/ /g, '\u00a0'), r.legends > 0 && `${r.legends}\u00a0${r.legends === 1 ? 'Legende' : 'Legenden'}`].filter(Boolean);

// Sammelt immer mit, auch bei geschlossener Tafel: Verlauf, geglättete Auslastung, Befund, Aufträge.
export function createMonitor(store) {
  const hist = Object.fromEntries(GOODS.map((k) => [k, []])), mach = {}; let sampleAt = 0, diagAt = 0, last = 0, cand = null, candAt = 0, prev = null;
  const M = { hist, mach, diag: null, orders: { offers: [], active: null, next: 0 }, at: 0, rate: null, // null = noch nichts gemessen
    left: () => (M.orders.active ? Math.max(0, M.orders.active.left - (performance.now() - M.at) / 1000 * (store.speed || 1)) : 0),
    next: () => Math.max(0, (M.orders.next || 0) - (performance.now() - M.at) / 1000 * (store.speed || 1)) };
  const reset = () => { for (const k in hist) hist[k].length = 0; for (const k in mach) delete mach[k]; M.diag = null; cand = null; last = 0; };
  function take(o) { const now = performance.now(), a = o.active; // Liefertempo aus dem Fortschritt, nicht aus der Produktion
    if (a && prev && prev.id === a.id && now - prev.t >= 3000) { const r = ((a.done - prev.done) / (now - prev.t)) * 60000 / (store.speed || 1); M.rate = M.rate === null ? r : M.rate * 0.75 + r * 0.25; prev = { id: a.id, done: a.done, t: now }; } else if (!a || prev?.id !== a.id) { M.rate = null; prev = a ? { id: a.id, done: a.done || 0, t: now } : null; }
    M.orders = { offers: o.offers || [], active: a || null, next: o.next || 0 }; M.at = now; }
  store.on('orders', take); store.on('welcome', (m) => { reset(); take(m.state?.orders || {}); });
  store.on('eco', (e) => {
    const now = performance.now(), dt = last ? Math.min(2, (now - last) / 1000) : 9, k = 1 - Math.exp(-dt / 5); last = now;
    for (const b in mach) if (!e.mach?.[b]) delete mach[b];
    for (const b in e.mach || {}) { const v = e.mach[b], sum = v[0] + v[1] + v[2] + (v[3] || 0); const m = mach[b]; mach[b] = m && Math.abs(m[0] + m[1] + m[2] + m[3] - sum) < 0.5 ? v.map((x, i) => (i === 3 ? x : m[i] + (x - m[i]) * k)) : v.slice(); }
    if (now - sampleAt >= STEP) { sampleAt = now; for (const g of GOODS) { hist[g].push(e.flow?.[g]?.[0] || 0); if (hist[g].length > HIST) hist[g].shift(); } }
    if (now - diagAt >= 1000 && store.act >= 2) { diagAt = now; const d = findBottleneck({ act: store.act, buildings: store.buildings, unlock: store.unlock, stats: store.teamStats, thirst: store.thirst, pontons: store.pontons, shop: store.shop, eco: { ...e, mach } }); if (!cand || cand.id !== d.id) candAt = now; cand = d; if (!M.diag || M.diag.id === d.id || now - candAt > 3500) M.diag = d; } // nicht im Sekundentakt die Meinung ändern
  });
  return M;
}

export function createLeitstand(root, ctx, mon) {
  const { store, send } = ctx; let on = false, slow = 0, mKey = '', oKey = '';
  const lamp = h('div.ls-lamp'), total = h('b'), dT = h('b'), dX = h('span'), dTip = h('strong'), dBtn = h('button.btn.main', { type: 'button', onclick: () => mon.diag?.b && locate(mon.diag.b) }, 'Zeig mir, wo');
  const diag = h('section.ls-diag', { 'aria-live': 'polite' }, lamp, h('div.ls-dtxt', null, dT, dX), dTip, dBtn);
  // ---- Warenfluss
  const flows = {}, flowBox = h('section.ls-flow', null, h('div.ls-h', null, h('h2', null, 'Warenfluss'), h('span', null, h('i.k-made'), 'entsteht'), h('span', null, h('i.k-used'), 'verbraucht'), h('small', null, 'je Minute')));
  for (const k of GOODS) { const made = h('b'), used = h('b'), net = h('strong'), a = h('i.k-made'), b = h('i.k-used'), sp = spark(k); flows[k] = { made, used, net, a, b, sp, el: h('div.ls-good', { style: { '--c': ITEMS[k].color } }, h('span.disc', null, svgIcon(ITEM_ICON[k], 'var(--c)')), h('div.ls-name', null, h('b', null, LABEL[k]), net), h('div.ls-bars', null, h('div', null, a, made), h('div', null, b, used)), sp.el) }; }
  const heads = GROUPS.map(([t, ks]) => { const e = h('div.ls-group', null, h('span', null, t)); for (const k of ks) e.append(flows[k].el); flowBox.append(e); return [e, ks]; });
  const thirstBox = h('div.ls-thirst'); flowBox.append(thirstBox);
  const util = { loo: meter('Klo', 'toilet'), pow: meter('Strom', 'bolt'), wurst: meter('Wurst', 'sausage'), deck: meter('Deck', 'box') }, utilBox = h('div.ls-utils', null, util.loo.el, util.pow.el, util.wurst.el, util.deck.el);
  // ---- Maschinen
  const grid = h('div.ls-grid'), machBox = h('section.ls-mach', null, h('div.ls-h', null, h('h2', null, 'Maschinen'), h('span', null, h('i.s-run'), 'läuft'), h('span', null, h('i.s-wait'), 'wartet'), h('span', null, h('i.s-block'), 'Ausgang voll')), grid); let cards = {};
  // ---- Aufträge
  const nextT = h('small'), oList = h('div.ls-olist'), oBox = h('section.ls-orders', null, h('div.ls-h', null, h('h2', null, 'Aufträge'), nextT), oList); let oLive = [];
  const el = h('div.screen.leit', { role: 'dialog', 'aria-label': 'Leitstand' }, h('header.ls-top', null, h('h1', null, 'Leitstand'), h('div.ls-total', null, total, h('span', null, 'Trichter/min')), utilBox, h('button.btn', { type: 'button', onclick: () => ctx.close() }, 'Zurück', h('kbd', null, 'L'))), diag, h('div.ls-cols', null, flowBox, machBox, oBox)); root.append(el);

  function locate(b) { ctx.play('click'); ctx.close(); store.emit('ui:locate', { b }); }
  function meter(label, icon) { const v = h('b'), bar = h('i'), note = h('span'), e = h('div.ls-util', null, svgIcon(icon), h('b.n', null, label), h('div.ls-meter', null, bar), v, note); return { el: e, pct(w, m) { css(bar, 'width', `${Math.round(w * 100)}%`); if (m === undefined) { setText(v, `${Math.round(w * 100)} %`); toggle(e, 'near', w > 0.62); return; } setText(v, `${Math.round(w * 100)} %`); setText(note, `+${Math.round(w * m * 100)} %`); }, set(need, has, f) { const u = has > 0 ? need / has : 0; css(bar, 'width', `${Math.min(100, u * 100).toFixed(0)}%`); setText(v, `${fmt(Math.ceil(need))} / ${fmt(has)}`); toggle(e, 'bad', f < 0.97); toggle(e, 'near', f >= 0.97 && u > 0.9); setText(note, f < 0.97 ? `nur ${Math.round(f * 100)} %` : u > 0.9 ? 'fast voll' : ''); } }; }
  function spark(k) {
    const W = 100, H = 30, svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'), c = document.createElementNS(NS, 'line'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); for (const a of [p, c]) { a.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(a); } p.setAttribute('class', 'sp'); c.setAttribute('class', 'sc');
    const tip = h('span.sp-tip'), e = h('div.ls-spark', null, svg, tip), X = (i, n) => W - (n - 1 - i) * (W / (HIST - 1));
    e.addEventListener('pointermove', (ev) => { const d = mon.hist[k], r = e.getBoundingClientRect(), i = Math.round(d.length - 1 - (1 - (ev.clientX - r.left) / r.width) * (HIST - 1)); if (!(i in d)) return e.classList.remove('hov'); e.classList.add('hov'); const x = X(i, d.length); c.setAttribute('x1', x); c.setAttribute('x2', x); c.setAttribute('y1', 0); c.setAttribute('y2', H); const ago = Math.round((d.length - 1 - i) * STEP / 1000); setText(tip, `${per(d[i])}/min ${ago ? `vor ${ago} s` : 'jetzt'}`); }); e.addEventListener('pointerleave', () => e.classList.remove('hov'));
    return { el: e, draw() { const d = mon.hist[k], m = Math.max(1, ...d); p.setAttribute('d', d.length > 1 ? 'M' + d.map((v, i) => `${X(i, d.length).toFixed(1)} ${(H - 2 - (v / m) * (H - 5)).toFixed(1)}`).join('L') : ''); } };
  }
  function drawMach() {
    const types = TYPE_ORDER.filter((b) => mon.mach[b] && BUILDINGS[b].time), key = types.join();
    toggle(grid, 'dense', types.length > 12); if (key !== mKey) { mKey = key; grid.textContent = ''; cards = {}; for (const b of types) { const n = h('b.ls-n'), nm = h('b'), say = h('span.ls-say'), mk = h('span.ls-mk'), seg = ['run', 'wait', 'block'].map((s) => h('i.s-' + s)), e = h('button.ls-card', { type: 'button', title: 'An Deck zeigen', onclick: () => locate(b) }, svgIcon(BUILDING_ICON[b] || 'box', 'var(--ibg)'), h('span.ls-cn', null, nm, n), h('div.ls-stack', null, seg), say, mk); cards[b] = { e, n, nm, say, mk, seg }; grid.append(e); } if (!types.length) grid.append(h('p.ls-empty', null, 'Noch keine Maschine an Bord. Mit B wird gebaut.')); }
    for (const b of types) { const c = cards[b], a = mon.mach[b], sum = a[0] + a[1] + a[2] + a[3] || 1, [r, w, k] = a.map((x) => Math.round(x)); [a[0], a[1], a[2] + a[3]].forEach((v, i) => { css(c.seg[i], 'flex-grow', (v / sum).toFixed(3)); toggle(c.seg[i], 'nil', v / sum < 0.02); });
      setText(c.n, '×' + Math.round(sum)); const wasp = a[3] > 0.5; setText(c.nm, typeName(store, b, Math.round(sum))); c.e.title = `An Deck zeigen. ${[1, 2, 3, 4].map((m) => { const n = store.buildings.filter((x) => x.b === b && (x.lv || 1) === m).length; return n && `${n}× ${nameOf(b, m, n)}`; }).filter(Boolean).join(', ')}`; setText(c.say, b === 'versand' && !mon.orders.active ? 'kein Auftrag' : wasp ? 'Wespen!' : w / sum >= 0.3 && w >= k ? (w >= Math.round(sum) ? Math.round(sum) === 1 ? 'wartet' : 'warten alle' : `${w} ${w === 1 ? 'wartet' : 'warten'}`) : k / sum >= 0.3 ? (k >= Math.round(sum) ? Math.round(sum) === 1 ? 'staut' : 'stauen alle' : `${k} ${k === 1 ? 'staut' : 'stauen'}`) : `${Math.round((a[0] / sum) * 100)} %${types.length > 12 ? '' : ' Betrieb'}`); toggle(c.e, 'hot', mon.diag?.b === b && mon.diag.level !== 'ok');
      const lv = [0, 0, 0, 0]; for (const x of store.buildings) if (x.b === b) lv[(x.lv || 1) - 1]++; const lo = lv.map((x, i) => [x, i + 1]).filter((x) => x[0]), old = lo.length > 1 ? lo[0] : null; setText(c.mk, old && !grid.classList.contains('dense') ? `${old[0]} noch ${nameOf(b, old[1], 1)}` : ''); }
  }
  const SAY = { gut: (t) => `Mit voller Linie etwa ${clock(t)}`, knapp: (t) => `Wird knapp: etwa ${clock(t)}`, nein: (t) => `Zu langsam: etwa ${clock(t)}`, nix: () => 'Stellst du gerade nicht her' };
  function drawOrders() {
    const O = mon.orders, a = O.active, dock = store.buildings.some((b) => b.b === 'versand'), key = [store.act < ORDERS.act, dock, a?.id, O.offers.map((o) => o.id)].join('|');
    if (key !== oKey) {
      oKey = key; oList.textContent = ''; oLive = [];
      if (store.act < ORDERS.act) oList.append(h('p.ls-empty', null, `Aufträge gibt es ab Akt ${ORDERS.act}. Bis dahin trinkt ihr alles selbst.`));
      else {
        if (!dock) oList.append(h('p.ls-empty.warn', null, 'Ohne Versandsteg geht nichts raus. ', store.unlock.has('versand') ? 'Bauen mit B.' : 'Freischalten im Skilltree.'));
        for (const o of a ? [a, ...O.offers.filter((x) => x.id !== a.id)] : O.offers) {
          const act = o.id === a?.id, eta = h('div.ls-eta'), bar = h('i'), prog = h('b'), T = h('b');
          const b = act ? h('button.btn', { type: 'button', onclick: () => { ctx.play('click'); send({ t: 'order', cancel: true }); } }, 'Abbrechen') : h('button.btn.main', { type: 'button', disabled: !!a || !dock, onclick: () => { ctx.play('click'); send({ t: 'order', id: o.id }); } }, a ? 'Erst den laufenden' : 'Annehmen');
          oList.append(h('article.ls-order' + (act ? '.act' : ''), { style: { '--c': ITEMS[o.kind]?.color } }, h('div.ls-ot', null, h('b', null, o.name), T), h('div.ls-what', null, h('span.disc', null, svgIcon(ITEM_ICON[o.kind] || 'box', 'var(--c)')), act ? prog : h('b', null, `${fmt(o.n)}× ${LABEL[o.kind] || o.kind}`)), act ? h('div.ls-meter', null, bar) : null, eta, h('div.ls-foot', null, h('span.ls-rew', null, rewardText(o.reward).map((t) => h('span', null, t))), b))); oLive.push({ o, act, eta, bar, prog, T });
        }
        if (!O.offers.length && !a) oList.append(h('p.ls-empty', null, 'Gerade fragt keiner an.'));
      }
    }
    setText(nextT, store.act >= ORDERS.act && O.next ? `neue in ${clock(mon.next())}` : '');
    for (const L of oLive) { const o = L.act ? mon.orders.active : L.o; if (!o) continue; const left = L.act ? mon.left() : o.sec, e = orderEta(o, store.eco.flow, left, L.act ? mon.rate : null); setText(L.T, L.act ? `noch ${clock(left)}` : `${clock(o.sec)} Zeit`); setText(L.eta, L.act && e.state === 'nix' ? 'Am Steg kommt nichts an' : SAY[e.state](e.secs)); L.eta.className = 'ls-eta ' + e.state; if (L.act) { setText(L.prog, `${fmt(o.done)} von ${fmt(o.n)} ${LABEL[o.kind] || o.kind}`); css(L.bar, 'width', `${Math.min(100, (o.done / o.n) * 100).toFixed(1)}%`); } }
  }
  function draw() {
    const e = store.eco, d = mon.diag; setText(total, per((e.rate || 0) * 60)); diag.className = 'ls-diag ' + (d?.level || 'ok'); if (lamp._b !== (d?.id || '')) { lamp._b = d?.id || ''; lamp.textContent = ''; lamp.append(svgIcon(/^strom/.test(lamp._b) ? 'bolt' : /^klo/.test(lamp._b) ? 'toilet' : !d || d.level === 'ok' ? 'heart' : d.id === 'wespen' ? 'bee' : BUILDING_ICON[d.b] || 'wrench', 'var(--schaum)')); } setText(dT, d?.title || 'Messe noch'); setText(dX, d?.text || 'Gleich steht hier, woran es hängt.'); setText(dTip, d?.tip || ''); toggle(dBtn, 'nil', !d?.b);
    const max = Math.max(1, ...GOODS.flatMap((k) => e.flow?.[k] || [0]));
    const makes = new Set(); for (const b in mon.mach) { const D = BUILDINGS[b]; if (D?.out && D.out !== 'same') makes.add(D.out); if (D?.out2 && store.act >= WURST.act) makes.add(D.out2); for (const i in D?.in || {}) makes.add(i); }
    const th = thirstTip({ act: store.act, eco: e, thirst: store.thirst }), tk = th ? th.kind + th.text : ''; if (thirstBox._k !== tk) { thirstBox._k = tk; thirstBox.textContent = ''; toggle(thirstBox, 'on', !!th); if (th) { css(thirstBox, '--c', ITEMS[th.kind].color); thirstBox.append(h('span.disc', null, svgIcon(ITEM_ICON[th.kind], 'var(--c)')), h('div', null, h('b', null, `Durst auf ${ITEMS[th.kind].name}`), h('span', null, th.text))); } }
    for (const [g, ks] of heads) { const n = ks.filter((k) => makes.has(k) || (e.flow?.[k]?.[0] || 0) + (e.flow?.[k]?.[1] || 0) >= 0.05).length; toggle(g, 'nil', !n); css(g, '--n', n); } for (const k of GOODS) { const f = flows[k], [a, b] = e.flow?.[k] || [0, 0], net = a - b, eps = Math.max(1, a * 0.08); setText(f.made, per(a)); setText(f.used, per(b)); css(f.a, 'width', `${(a / max) * 72}%`); css(f.b, 'width', `${(b / max) * 72}%`); const vis = a + b >= 0.05 || makes.has(k); toggle(f.el, 'nil', !vis); toggle(f.el, 'idle', a + b < 0.05); setText(f.net, a + b < 0.05 ? 'fließt nicht' : Math.abs(net) < eps ? 'ausgeglichen' : net > 0 ? `${per(net)} übrig` : `${per(-net)} zu wenig`); toggle(f.net, 'minus', net <= -eps); f.sp.draw(); }
    for (const k of ['loo', 'pow']) toggle(util[k].el, 'nil', store.act < 3); util.deck.pct(Math.min(1, deckUse(store))); toggle(util.wurst.el, 'nil', store.act < WURST.act || !mon.mach.grill); util.wurst.pct(store.wurst || 0, store.teamStats?.wurstMax ?? WURST.max); util.loo.set(e.loo?.[0] || 0, e.loo?.[1] || 0, e.looF ?? 1); util.pow.set(e.pow?.[0] || 0, e.pow?.[1] || 0, e.powF ?? 1); drawMach(); drawOrders();
  }
  return { el, get open() { return on; }, show() { on = true; slow = 0; oKey = mKey = ''; toggle(el, 'on', true); draw(); }, close() { on = false; toggle(el, 'on', false); if (el.contains(document.activeElement)) document.activeElement.blur(); }, update(dt) { if (on && (slow -= dt) <= 0) { slow = 0.25; draw(); } } };
}

/** Kleiner Lieferschein im HUD. */
export function createOrderTag(parent, mon) {
  const nm = h('b'), t = h('strong'), amt = h('span'), bar = h('i'), say = h('em'), ico = h('span.disc'), el = h('div.ordertag', null, h('div', null, nm, t), h('div', null, ico, amt, say), h('div.ls-meter', null, bar)); parent.append(el); let id = null;
  return { update(store) { const a = mon.orders.active; toggle(el, 'on', !!a); if (!a) { id = null; return; } if (id !== a.id) { id = a.id; ico.textContent = ''; ico.append(svgIcon(ITEM_ICON[a.kind] || 'box', 'var(--c)')); css(el, '--c', ITEMS[a.kind]?.color || '#ccc'); setText(nm, a.name); }
    const left = mon.left(), e = orderEta(a, store.eco.flow, left, mon.rate); setText(t, clock(left)); setText(amt, `${fmt(a.done)} / ${fmt(a.n)}`); css(bar, 'width', `${Math.min(100, (a.done / a.n) * 100).toFixed(1)}%`); setText(say, { gut: 'im Plan', knapp: 'wird knapp', nein: 'zu langsam', nix: 'nichts kommt an' }[e.state]); toggle(el, 'late', e.state === 'nein' || e.state === 'nix' || left < 30); } };
}
