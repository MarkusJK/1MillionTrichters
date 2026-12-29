import { CREW } from '../../../shared/defs.js';
import { h, setText, toggle, fmtTime } from './dom.js';
import { svgIcon, CREW_ICON } from './icons.js';
import { adminPanel } from './admin.js';
const KEYS = [['W A S D', 'laufen'], ['Leertaste', 'springen, auftauchen'], ['Shift', 'rennen'], ['C', 'tauchen, ducken'], ['1–8', 'Werkzeug wählen, auch Mausrad'], ['Linksklick', 'Werkzeug benutzen'], ['Rechtsklick', 'Zweitfunktion'], ['F', 'trichtern: halten, loslassen'], ['E', 'einlegen, benutzen. Halten: rausnehmen'], ['T', 'ablegen. Halten: alles'], ['Tab', 'Skilltree: besser werden'], ['K', 'Kiosk: Dinge kaufen'], ['L', 'Leitstand und Aufträge'], ['B', 'bauen'], ['R / X', 'beim Bauen: drehen, abreißen'], ['0 / T', 'beim Bauen: Seite, Stufe'], ['U', 'gegen besseres Bauteil tauschen'], ['Q', 'draufzeigen'], ['G', '„Dosenbier saufn!“']];
const SET = [['Maus', [['sens', 'Empfindlichkeit', 0.2, 3, 0.05, (v) => v.toFixed(2).replace('.', ',')]]], ['Bild', [['fov', 'Sichtfeld', 60, 100, 1, (v) => v + '°'], ['quality', 'Qualität', { low: 'sparsam', mid: 'normal', high: 'schön' }], ['bob', 'Kopfwackeln', 0, 1, 0.05], ['kater', 'Kater-Wabern', 0, 1, 0.05]]], ['Ton', [['master', 'Gesamt', 0, 1, 0.02], ['music', 'Musik', 0, 1, 0.02], ['sfx', 'Geräusche', 0, 1, 0.02], ['voice', 'Rufe', 0, 1, 0.02]]]];
const pc = (v) => Math.round(v * 100) + ' %';

export function createMenu(root, ctx) {
  const { store, actions, send } = ctx; let on = false, tab = 'main', pick = null, waiting = 0;
  const side = h('div.m-side'), main = h('div.m-main'), el = h('div.screen.menu', null, side, main); root.append(el);
  try { pick = localStorage.getItem('1mt.crew'); } catch { /* dann ohne */ }
  const joined = () => store.me !== null && store.me !== undefined;
  const btn = (t, f, c = '') => h('button.btn' + c, { type: 'button', onclick: () => { ctx.play('click'); f(); } }, t);
  function address() {
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname), lan = store.lan || (!local && location.host);
    return h('div.lan', null, h('b', null, 'Die anderen einladen'), lan ? h('span', null, 'Gleiches WLAN, Browser auf: ', h('strong', null, 'http://' + String(lan).replace(/^https?:\/\//, ''))) : h('span', null, 'Im Server-Fenster steht eine Adresse mit deiner IP. Die im Browser eintippen.'));
  }
  function title() { return h('h1.logo', null, h('span.l1', null, h('span.one', null, '1'), ' Million'), h('span.l2', null, 'Trichter')); }
  function render() {
    const j = joined(); side.textContent = ''; main.textContent = ''; toggle(el, 'paused', j);
    side.append(title());
    if (j) side.append(h('nav', null, btn('Weiterspielen', () => ctx.close(), '.main'), btn('Skilltree', () => ctx.openTree()), btn('Kiosk', () => ctx.openShop()), btn('Tasten', () => go('main'), tab === 'main' ? '.at' : ''), btn('Einstellungen', () => go('set'), tab === 'set' ? '.at' : ''), store.admin ? btn('Admin (F9)', () => go('admin'), tab === 'admin' ? '.at' : '') : null));
    else side.append(h('p.intro', null, 'Ein Hausboot auf der Seenplatte. Ein Deckel. Eine Million Striche.'), h('nav', null, btn('Mannschaft', () => go('main'), tab === 'main' ? '.at' : ''), btn('Tasten', () => go('keys'), tab === 'keys' ? '.at' : ''), btn('Einstellungen', () => go('set'), tab === 'set' ? '.at' : '')));
    side.append(address());
    if (tab === 'admin' && j && store.admin) main.append(adminPanel(ctx)); else if (tab === 'set') main.append(settings()); else if (j || tab === 'keys') { main.append(keys()); if (j && store.records.length) main.append(records()); } else main.append(crew());
  }
  function go(t) { tab = t; render(); }
  function crew() {
    const grid = h('div.crew', { role: 'radiogroup', 'aria-label': 'Wer bist du?' }), bt = h('button.btn.main.board', { type: 'button', onclick: join });
    const taken = (c) => store.players.some((p) => p.crew === c.id && p.on !== false && p.id !== store.me) || (store.taken || []).includes(c.id);
    if (pick && (!CREW.some((c) => c.id === pick) || taken(CREW.find((c) => c.id === pick)))) pick = null;
    for (const c of CREW) { const t = taken(c); grid.append(h('button.mate-card' + (c.id === pick ? '.sel' : ''), { type: 'button', role: 'radio', 'aria-checked': String(c.id === pick), disabled: t, style: { '--c': c.color }, onclick: () => { pick = c.id; ctx.play('click'); [...grid.children].forEach((e, i) => { const s = CREW[i].id === pick; e.classList.toggle('sel', s); e.setAttribute('aria-checked', String(s)); }); label(); }, ondblclick: join }, h('span.disc', null, svgIcon(CREW_ICON[c.id] || 'crew', 'var(--c)')), h('b', null, c.name), !t && c.role && h('small.role', null, c.role), h('small', null, t ? 'schon an Bord' : c.perkText))); }
    function label() { const c = CREW.find((x) => x.id === pick); bt.disabled = !c || !!waiting; setText(bt, waiting ? 'Leiter wird rausgeklappt …' : c ? `Als ${c.name} an Bord` : 'Erst jemanden aussuchen'); }
    label(); return h('div.pick', null, h('h2', null, 'Wer bist du?'), grid, h('div.pick-foot', null, bt, h('span', null, 'Wer fehlt, hilft später als Matrose mit.')));
  }
  function join() { if (!pick || waiting) return; try { localStorage.setItem('1mt.crew', pick); } catch { /* egal */ } waiting = setTimeout(() => { waiting = 0; if (on && !joined()) render(); }, 4000); actions.join(pick); if (on && !joined()) render(); }
  const keys = () => h('div.sheet', null, h('h2', null, 'Tasten'), h('dl.keys', null, KEYS.map(([k, t]) => h('div', null, h('dt', null, k.split(k.includes('/') ? ' / ' : / (?=[A-Z]$|[A-Z] )/).map((x) => h('kbd', null, x))), h('dd', null, t)))));
  const records = () => h('div.sheet.recs', null, h('h2', null, 'Bestzeiten'), h('ol', null, [...store.records].sort((a, b) => a.time - b.time).slice(0, 8).map((r) => { const c = CREW.find((x) => x.id === r.crew); return h('li', { style: { '--c': c?.color || '#999' } }, h('i'), h('b', null, c?.name || '?'), h('span', null, fmtTime(r.time))); })));
  function slider(label, v, min, max, step, show, set) { const o = h('output', null, show(v)), i = h('input', { type: 'range', min, max, step, value: v, 'aria-label': label, oninput: () => { const x = +i.value; setText(o, show(x)); set(x); } }); return h('label.row', null, h('span', null, label), i, o); }
  function settings() {
    const s = store.settings || {}, w = h('div.sheet.set', null, h('h2', null, 'Einstellungen')), cols = h('div.cols'); w.append(cols);
    for (const [name, list] of SET) cols.append(h('fieldset', null, h('legend', null, name), list.map(([k, label, a, b, st, show]) => typeof a === 'object' ? h('div.row', null, h('span', null, label), h('div.seg', { role: 'group', 'aria-label': label }, Object.keys(a).map((q) => { const e = h('button' + (s[k] === q ? '.on' : ''), { type: 'button', onclick: () => { actions.setSetting(k, q); [...e.parentNode.children].forEach((x) => x.classList.toggle('on', x === e)); } }, a[q]); return e; }))) : slider(label, s[k] ?? 1, a, b, st, show || pc, (v) => actions.setSetting(k, v)))));
    if (joined()) cols.append(h('details.host', null, h('summary', null, 'Für den Gastgeber'), slider('Spieltempo', store.speed || 1, 0.5, 5, 0.5, (v) => '×' + v.toLocaleString('de-DE'), (v) => { store.speed = v; send({ t: 'host', speed: v }); }), h('p', null, 'Gilt für alle. Mehr als ×1, wenn um acht der Zug geht.')));
    return w;
  }
  store.on('act', () => { if (on && tab === 'admin') render(); });
  store.on('welcome', () => { if (on && tab === 'admin') render(); });
  store.on('players', () => on && !joined() && tab === 'main' && render()); store.on('lobby', (m) => { store.taken = m.taken || []; if (m.lan) store.lan = m.lan; if (on) render(); });
  store.on('fx', (m) => { if (m.k === 'error' && waiting) { clearTimeout(waiting); waiting = 0; if (on) render(); } });
  return { el, get open() { return on; }, show(t = 'main') { on = true; waiting = 0; tab = t; render(); toggle(el, 'on', true); }, close() { on = false; clearTimeout(waiting); waiting = 0; toggle(el, 'on', false); } };
}
