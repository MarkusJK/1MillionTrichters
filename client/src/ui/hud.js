import { BUFFS, ACTS, CREW, ITEMS, GOAL, EVENTS, THIRST, WURST } from '../../../shared/defs.js';
import { nodeCost } from '../../../shared/stats.js';
import { h, setText, toggle, css, fmt, fmtRate, fmtTime, fmtDur, digits, smooth, CUR, money } from './dom.js';
import { svgIcon, ITEM_ICON } from './icons.js';
import { createOrderTag, clock } from './leitstand.js';
import { createHotbar, cooldownOf } from './hotbar.js';
import { shopAffordable } from './shop.js';
import { createGoals } from './goals.js';

const BUFF = { ...BUFFS, mega: { name: 'Angebrüllt', text: 'Trichtern geht schneller' } }, de1 = (v) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const crewOf = (id) => CREW.find((c) => c.id === id);
const TICKS = 50; // ein Strich = 2 % vom Aktziel
const NS = 'http://www.w3.org/2000/svg';
// Bierdeckel mit Strichliste am Rand: der Fortschritt wird abgestrichen, jeder fünfte Strich liegt quer.
export function tallyCoaster(cls = '') {
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-50 -50 100 100'); svg.setAttribute('class', 'tally ' + cls); const marks = [];
  const mk = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
  mk('circle', { r: 49, class: 'tc-edge' }); mk('circle', { r: 46.5, class: 'tc-face' }); mk('circle', { r: 28, class: 'tc-ring' });
  for (let i = 0; i < TICKS; i++) {
    const g = Math.floor(i / 5), j = i % 5, base = (g / 10) * 360, tilt = Math.sin(i * 7.3) * 3;
    const a = j < 4 ? base + 5 + j * 6.6 : base + 15, at = `rotate(${a + (j < 4 ? 0 : 0)})`;
    marks.push(j < 4 ? mk('path', { d: 'M0 -43.500L0 -32', transform: `${at} rotate(${tilt} 0 -38)`, class: 'tc-mark' }) : mk('path', { d: 'M-12.500 -34.500L12.500 -41', transform: at, class: 'tc-mark' }));
  }
  let n = -1; return { el: svg, set(f) { const k = Math.floor(Math.max(0, Math.min(1, f)) * TICKS + 1e-6); if (k === n) return; n = k; marks.forEach((m, i) => m.classList.toggle('on', i < k)); } };
}

export function createHud(root, ctx) {
  const { store } = ctx, hud = h('div.hud'); root.append(hud);
  // ---- Zähler
  const num = digits('big'), rate = h('b'), pct = h('b'), actNo = h('span'), goal = h('span.goal'), tally = tallyCoaster();
  const plate = h('div.total.schild', null, h('div.total-num', null, num.el), h('div.total-sub', null, goal, h('span.rate', null, rate)));
  const counter = h('div.counter', null, h('div.coaster', null, tally.el, h('div.coaster-in', null, pct, actNo)), plate);
  // ---- Kasse
  const cur = {}; const purse = h('div.purse');
  for (const k in CUR) { const d = digits(), r = h('small'); cur[k] = { d, r, s: smooth(), row: h('div.coin.schild.' + k, { title: CUR[k][0] }, svgIcon(CUR[k][1]), d.el, h('span.cur-name', null, CUR[k][0]), r) }; purse.append(cur[k].row); }
  const treeHint = h('div.treehint'); purse.append(treeHint); const shopHint = h('div.shophint', null, h('kbd', null, 'K'), h('span'), h('em', null, 'neu')); purse.append(shopHint); const leitHint = h('div.leithint', null, h('kbd', null, 'L'), h('span')); purse.append(leitHint); const goals = createGoals(purse, ctx);
  // ---- Mannschaft
  const team = h('div.team'), feed = h('div.feed', { role: 'log' }), right = h('div.rightcol', null, team), order = createOrderTag(right, ctx.mon);
  // ---- Mitte
  const harp = crossRing(), cross = h('div.cross', null, harp.el), prompt = h('div.prompt'), relock = h('div.relock.schild', null, 'Klick ins Bild, dann geht’s weiter');
  const combo = h('div.combo', null, h('b'), h('span')), carry = h('div.carry'), hotbar = createHotbar(carry, ctx); hotbar.goods.prepend(combo);
  const thA = h('div.th-now'), thB = h('div.th-next'), thirst = h('div.thirst', { role: 'status' }, thA, thB);
  // ---- Anzeigen
  const gauges = h('div.gauges'), loo = gauge('Klo', 'toilet', 'Zu wenig!'), pow = gauge('Strom', 'bolt', 'Zu wenig!'); const wurstV = h('b'), wurstB = h('i'), wurstT = h('span'), wurst = h('div.wurst.schild', null, svgIcon('sausage'), h('div.ls-meter', null, wurstB), wurstV, wurstT); gauges.append(wurst, loo.el, pow.el);
  const buffs = h('div.buffs'), buffEl = {}; for (const k in BUFF) { buffEl[k] = h('div.buff', null, h('b', null, BUFF[k].name), h('span')); }
  const kater = h('div.kater.schild', null, h('b', null, 'Kater'), h('span'));
  // ---- Ereignis
  const evT = h('b'), evX = h('span'), evN = h('div.ev-num'), evBar = h('div.ev-bar', null, h('i')), ev = h('div.event', { role: 'alert' }, evN, h('div.ev-txt', null, evT, evX), evBar);
  const card = h('div.actcard'), result = h('div.result'), toasts = h('div.toasts', { role: 'status' });
  hud.append(counter, thirst, purse, right, h('div.leftlow', null, buffs, kater, feed), ev, cross, result, h('div.bottom', null, prompt, carry), gauges, relock, card);
  root.append(toasts);

  const sTotal = smooth(); let slow = 0, resT = 0, cardT = 0, evType = null, affordable = 0, lastCarry = null, evResT = 0, lastKater = 0;
  function gauge(name, icon, warn) {
    const val = h('b'), msg = h('span.g-warn', null, warn), svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-50 -50 100 62');
    const mk = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
    const arc = (a, b, r) => { const p = (t) => { const w = Math.PI * (1 - t); return `${(Math.cos(w) * r).toFixed(2)} ${(-Math.sin(w) * r).toFixed(2)}`; }; return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
    mk('path', { d: arc(0, 0.62, 39), class: 'g-ok' }); mk('path', { d: arc(0.62, 0.8, 39), class: 'g-mid' }); mk('path', { d: arc(0.8, 1, 39), class: 'g-bad' });
    const needle = mk('path', { d: 'M-2.500 4L0 -36L2.500 4Z', class: 'g-needle' }); mk('circle', { r: 5, class: 'g-hub' });
    const el = h('div.gauge.schild', null, svg, h('div.g-lab', null, svgIcon(icon), name), val, msg);
    return { el, set(need, have, f) { const u = have > 0 ? need / have : need > 0 ? 2 : 0; css(needle, 'transform', `rotate(${(-90 + 180 * Math.min(1, u * 0.8)).toFixed(1)}deg)`); setText(val, `${fmt(Math.ceil(need))} / ${fmt(have)}`); toggle(el, 'warn', f < 0.995); toggle(el, 'near', f >= 0.995 && u > 0.9); if (f < 0.995) setText(msg, `${warn} Leistung ${Math.round(f * 100)} %`); } };
  }
  function push(box, el, ms, max) { box.append(el); while (box.children.length > max) box.firstChild.remove(); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms); }

  const H = {
    el: hud,
    toast(msg, kind = 'info') {
      if (kind === 'act') return; // dafür gibt es die große Tafel
      msg = String(msg ?? ''); const same = [...toasts.children].find((t) => t._m === msg && !t.classList.contains('out')); if (same) { same.classList.remove('again'); void same.offsetWidth; same.classList.add('again'); return; }
      const t = h('div.toast.' + (/^[a-z]+$/.test(kind) ? kind : 'info'), null, msg); t._m = msg; push(toasts, t, 3200 + msg.length * 25, 3);
    },
    feed(who, what) { const c = who && crewOf(who.crew); push(feed, h('div.feedline', { style: { '--c': c?.color || '#fff6dc' } }, h('b', null, who?.name || c?.name || 'Jemand'), ' hat ', h('em', null, what), ' gekauft'), 7000, 4); },
    setPrompt(t) { if (!t) { toggle(prompt, 'on', false); prompt._p = null; return; } if (prompt._p === t) return; prompt._p = t; prompt.textContent = ''; for (const part of String(t).split(/(\[[^\]]{1,12}\])/)) { if (!part) continue; const m = /^\[(.+)\]$/.exec(part), K = { LMB: 'Linksklick', RMB: 'Rechtsklick', MMB: 'Mittelklick' }; prompt.append(m ? h('kbd', null, K[m[1]] || m[1]) : part); } toggle(prompt, 'on', true); },
    actCard(n) { const a = ACTS[n - 1]; if (!a) return; card.textContent = ''; card.append(h('div.ac-board', null, h('div.ac-no', null, `Akt ${n}`), h('div.ac-title', null, a.title), h('div.ac-place', null, a.name), h('div.ac-sub', null, a.sub))); toggle(card, 'on', true); cardT = 5.2; },
    result(r) { result.textContent = ''; const rec = r.record || r.first; result.append(h('div.r-time', null, fmtTime(r.time)), h('div.r-line', null, r.record ? 'Bestzeit' : r.first ? 'Erste Zeit steht' : r.clean ? 'Sauber' : 'Geschäumt, Serie weg'), h('div.r-small', null, r.bonus ? `Zeitbonus ×${r.bonus.toLocaleString('de-DE', { maximumFractionDigits: 2 })}` : '', r.best && !rec ? `, Bestzeit ${fmtTime(r.best)}` : '')); toggle(result, 'rec', !!r.record); toggle(result, 'foul', !r.clean && !r.record); toggle(result, 'on', false); void result.offsetWidth; toggle(result, 'on', true); resT = 1.9; },
    eventResult(text, good, gain, head) { toggle(ev, 'on', true); ev.className = 'event on done ' + (good ? 'good' : 'bad'); setText(evT, head || (good ? 'Geschafft' : 'Daneben')); setText(evX, gain ? `${text} ${gain}` : text); setText(evN, good ? '✓' : '×'); css(evBar.firstChild, 'transform', 'scaleX(0)'); evResT = 3.5; evType = null; },
    get affordable() { return affordable; },
    update(dt, open) {
      const s = store, e = s.eco, A = ACTS[Math.min(5, s.act) - 1], prev = s.act > 1 ? ACTS[s.act - 2].goal : 0;
      toggle(hud, 'dim', open); goals.update(dt); harp.update(dt, s); hotbar.update(dt); s.diag = ctx.mon.diag;
      const T = Math.min(sTotal(s.total, e.rate || 0, dt), s.total + (e.rate || 0) * 0.6); num.set(Math.floor(T).toLocaleString('de-DE'));
      toggle(plate, 'long', T >= 1e7);
      for (const k in cur) { const v = cur[k].s(s[k], k === 'points' ? e.pps || 0 : 0, dt); cur[k].d.set(money(v, k)); }
      const f = Math.max(0, (T - prev) / (A.goal - prev)), full = s.total >= A.goal; tally.set(f); toggle(counter, 'full', full && !s.won);
      if (resT > 0 && (resT -= dt) <= 0) toggle(result, 'on', false); if (cardT > 0 && (cardT -= dt) <= 0) toggle(card, 'on', false);
      updateEvent(dt);
      if ((slow -= dt) > 0) return; slow = 0.2;
      setText(pct, `${Math.min(100, Math.floor(f * 100))} %`); setText(actNo, `Akt ${s.act}`); setText(rate, e.rate > 0 ? `+${fmtRate(e.rate)} pro Sekunde` : 'Noch alles Handarbeit');
      setText(goal, s.won ? 'Ziel erreicht. Und trotzdem noch hier.' : full ? 'Voll! Am Steuerrad E drücken' : s.act >= 5 ? `noch ${fmt(GOAL - T)}` : `noch ${fmt(A.goal - T)} bis ${ACTS[s.act].name}`);
      setText(cur.points.r, e.pps > 0 ? `+${fmtRate(e.pps)}/s` : ''); toggle(cur.pfand.row, 'off', !s.pfand && s.act < 2 && !Object.keys(s.levels).length); toggle(cur.legends.row, 'off', !s.legends && s.act < 2);
      affordable = 0; for (const n of s.tree) { const l = s.levels[n.id] || 0; if (l >= n.max || n.act > s.act || !reqMet(n, s.levels)) continue; if (s[n.cur] >= nodeCost(n, l)) affordable++; }
      if (treeHint._n !== affordable) { treeHint._n = affordable; treeHint.textContent = ''; if (affordable) treeHint.append(h('kbd', null, 'Tab'), h('span', null, affordable === 1 ? '1 Upgrade im Skilltree' : `${affordable} Upgrades im Skilltree`)); } toggle(treeHint, 'on', affordable > 0);
      renderTeam(); renderCombo(); renderThirst(); order.update(s);
      const sa = shopAffordable(s), fresh = ctx.shopFresh?.(); toggle(shopHint, 'on', sa > 0 || !!fresh); setText(shopHint.children[1], sa ? `${sa} ${sa === 1 ? 'Ding' : 'Dinge'} am Kiosk bezahlbar` : 'Neue Ware am Kiosk'); toggle(shopHint, 'fresh', !!fresh && sa > 0);
      toggle(wurst, 'on', s.act >= WURST.act && (s.wurst > 0 || s.buildings.some((b) => b.b === 'grill'))); css(wurstB, 'width', `${Math.round((s.wurst || 0) * 100)}%`); setText(wurstV, `${Math.round((s.wurst || 0) * 100)} % satt`); setText(wurstT, `+${Math.round((s.wurst || 0) * (s.teamStats?.wurstMax ?? WURST.max) * 100)} % Trichter`);
      const D = ctx.mon.diag, bad = D && D.level === 'bad'; toggle(leitHint, 'on', s.act >= 2); toggle(leitHint, 'bad', !!bad); setText(leitHint.lastChild, bad ? D.title : 'Leitstand');
      toggle(gauges, 'on', s.act >= 3); if (s.act >= 3) { loo.set(e.loo?.[0] || 0, e.loo?.[1] || 0, e.looF ?? 1); pow.set(e.pow?.[0] || 0, e.pow?.[1] || 0, e.powF ?? 1); }
      for (const b in buffEl) { const l = s.buffLeft?.(b) || 0, el = buffEl[b]; if (l > 0) { setText(el.lastChild, `: ${BUFF[b].text}, ${Math.ceil(l)} s`); if (!el.isConnected) buffs.append(el); } else if (el.isConnected) el.remove(); }
      const k = e.kater || 0; toggle(kater, 'on', k > 0); if (k > 0) { setText(kater.lastChild, k > 1 ? ` noch ${Math.ceil(k)} s. Trichtern dauert länger.` : ' Trichtern dauert länger.'); } lastKater = k;
      toggle(relock, 'on', !open && s.me !== null && !ctx.auto && !document.pointerLockElement);
    },
  };
  function updateEvent(dt) {
    if (evResT > 0) { if ((evResT -= dt) <= 0) toggle(ev, 'on', false); if (!store.event) return; }
    const E = store.event; if (!E) { if (evType) { evType = null; toggle(ev, 'on', false); ev.classList.remove('on'); ev._on = false; } return; }
    const D = EVENTS[E.type] || { name: E.type, text: '', dur: 30 }, left = Math.max(0, E.ends !== undefined ? (E.ends - performance.now()) / 1000 : E.left);
    if (evType !== E.type) { evType = E.type; evResT = 0; ev.className = 'event t-' + E.type; ev._on = false; void ev.offsetWidth; toggle(ev, 'on', true); setText(evT, D.name); setText(evX, D.text); }
    if (E.type === 'sync') { const on = store.players.filter((p) => p.on !== false).length, dn = E.data?.done || []; setText(evX, dn.length ? `${dn.length} von ${on} haben angesetzt${dn.includes(store.me) ? '' : '. Du nicht!'}` : D.text); } setText(evN, Math.ceil(left)); css(evBar.firstChild, 'transform', `scaleX(${Math.min(1, left / D.dur).toFixed(3)})`); toggle(ev, 'late', left < 6);
  }
  let teamKey = '';
  function renderTeam() {
    const on = store.players.filter((p) => p.on !== false), key = on.map((p) => p.id + p.crew + (p.a || '') + (p.id === store.me)).join() + '|' + store.npcs.map((n) => n.crew).join(); if (key === teamKey) return; teamKey = key; team.textContent = '';
    const doing = { drink: 'trichtert', swim: 'schwimmt', carry: 'schleppt' };
    for (const p of on) { const c = crewOf(p.crew); team.append(h('div.mate' + (p.id === store.me ? '.me' : ''), { style: { '--c': c?.color || '#999' } }, h('i'), h('b', null, c?.name || p.name || '?'), doing[p.a] ? h('span', null, doing[p.a]) : null)); }
    if (store.npcs.length) team.append(h('div.mate.npcs', null, h('span', null, `helfen mit: ${store.npcs.map((n) => crewOf(n.crew)?.name || '?').join(', ')}`)));
  }
  function renderCombo() { const c = store.you.combo || 1; toggle(combo, 'on', c > 1.001); if (c > 1.001) { setText(combo.firstChild, '×' + c.toLocaleString('de-DE', { maximumFractionDigits: 2 })); setText(combo.lastChild, c >= (store.stats.comboMax || 9) - 0.001 ? 'Serie voll' : 'Serie'); } }
  // Durst: was gerade mehr zählt, und was danach kommt, solange man noch umstellen kann.
  let thKind = null;
  function renderThirst() {
    const t = store.thirst, now = performance.now(), on = store.act >= THIRST.act && !!(t?.kind || t?.next); toggle(thirst, 'on', on); toggle(ev, 'low', on); if (!on) { thKind = null; return; }
    if (t.kind !== thKind) { if (thKind !== null && t.kind) { thirst.classList.remove('new'); void thirst.offsetWidth; thirst.classList.add('new'); } thKind = t.kind; thA.textContent = ''; if (t.kind) { css(thA, '--c', ITEMS[t.kind].color); thA.append(h('span.disc', null, svgIcon(ITEM_ICON[t.kind], 'var(--c)')), h('b', null, `Durst auf ${ITEMS[t.kind].name}`), h('span', null, `×${de1(THIRST.funnel)} Trichter, ×${de1(THIRST.points * (store.teamStats?.thirstMult || 1))} Punkte`)); } else thA.append(h('b', null, 'Gleich kommt Durst auf')); }
    const left = Math.max(0, ((t.next ? t.nextAt : t.ends) - now) / 1000), key = t.next || ''; if (thB._k !== key) { thB._k = key; thB.textContent = ''; if (t.next) { css(thB, '--c', ITEMS[t.next].color); thB.append(h('em'), h('span.disc', null, svgIcon(ITEM_ICON[t.next], 'var(--c)')), h('b', null, ITEMS[t.next].name)); } else thB.append(h('em')); }
    setText(thB.firstChild, t.next ? `in ${clock(left)}` : `noch ${clock(left)}`); toggle(thB, 'soon', !!t.next && left <= THIRST.warn);
  }
  return H;
}
// Ring ums Fadenkreuz: Abklingzeit des Werkzeugs in der Hand. Den Ring für gehaltene Tasten zeichnet das Gameplay.
function crossRing() {
  const svg = document.createElementNS(NS, 'svg'), el = h('div.harp', null, svg); svg.setAttribute('viewBox', '-20 -20 40 40'); let pop = 0, was = 0;
  const arc = ['hb', 'hf'].map((c) => { const e = document.createElementNS(NS, 'circle'); e.setAttribute('r', 16); e.setAttribute('class', c); e.setAttribute('transform', 'rotate(-90)'); svg.append(e); return e; })[1], L = 2 * Math.PI * 16; arc.setAttribute('stroke-dasharray', L);
  return { el, update(dt, s) { const hold = s.holdRing?.k > 0, f = hold ? 0 : cooldownOf(s, s.tool), left = f ? (s.cooldowns[s.tool].until - performance.now()) / 1000 : 0; const show = f && (left > 0.9 || was); if (f) css(arc, 'stroke-dashoffset', (f * L).toFixed(1)); if (was && !f && !hold) { pop = 0.4; css(arc, 'stroke-dashoffset', '0'); } was = f && show ? 1 : 0; if (pop > 0) pop -= dt; toggle(el, 'on', !hold && (!!show || pop > 0)); toggle(el, 'ready', !show && pop > 0); } };
}
export const reqMet = (n, levels) => !n.req.length || (n.any ? n.req.some((r) => levels[r]) : n.req.every((r) => levels[r]));

// ---- Siegtafel
export function createWin(root, ctx) {
  const { store } = ctx, el = h('div.screen.win'); root.append(el); let on = false;
  return {
    el, get open() { return on; }, close() { on = false; toggle(el, 'on', false); },
    show() {
      on = true; el.textContent = ''; const t = tallyCoaster('huge'); t.set(1); const best = [...store.records].sort((a, b) => a.time - b.time).slice(0, 5), lv = Object.values(store.levels).reduce((a, b) => a + b, 0), stat = (k, v) => h('div.stat', null, h('dt', null, k), h('dd', null, v));
      el.append(h('div.win-sheet', null, h('div.win-l', null, h('div.win-coaster', null, t.el, h('div', null, h('b', null, '1.000.000'), h('span', null, 'Trichter')))),
        h('div.win-r', null, h('h1', null, 'Der Deckel ist voll'), h('p', null, 'Eine Million Trichter. Der See ist leer, der Mond klebt, die Kaution ist weg.'),
          h('dl', null, stat('Spielzeit', fmtDur(store.playtime)), stat('Upgrades', fmt(lv)), stat('Maschinen an Bord', fmt(store.buildings.length)), stat('Pfand in der Kasse', money(store.pfand, 'pfand')), stat('Legenden', fmt(store.legends))),
          best.length ? h('div.win-rec', null, h('h2', null, 'Bestzeiten'), h('ol', null, best.map((r) => { const c = crewOf(r.crew); return h('li', { style: { '--c': c?.color || '#999' } }, h('i'), h('b', null, c?.name || '?'), h('span', null, fmtTime(r.time))); }))) : null,
          h('button.btn.main', { onclick: () => ctx.close() }, 'Weitertrichtern'))));
      toggle(el, 'on', true);
    },
  };
}
