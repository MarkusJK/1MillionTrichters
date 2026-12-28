// Der Skilltree: eine Schlauchkarte. Bier fließt vom Ursprung in jeden gekauften Knoten.
import { TREE, BRANCHES } from '../../../shared/tree.js';
import { CREW, ACTS } from '../../../shared/defs.js';
import { nodeCost } from '../../../shared/stats.js';
import { h, setText, toggle, css, fmt, money, CUR } from './dom.js';
import { drawIcon, svgIcon } from './icons.js';
import { effectRows, quip } from './format.js';
import { reqMet } from './hud.js';

const U = 118, R = 31, RK = 41, FOAM = '#fff6dc', INK = '#14213d', AMBER = '#f5b700', DEEP = '#0b2a3b', BG = '#0e3547';
const FAM = '"Barlow Semi Condensed", system-ui, sans-serif', TITLE = '"Bowlby One", sans-serif';
const byId = {}, BR = {}; BRANCHES.forEach((b) => { BR[b.id] = b; });
const mix = (a, b, t) => { const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16); return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join(''); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NODES = TREE.map((n) => { const col = BR[n.branch]?.color || AMBER, o = { n, id: n.id, x: n.x * U, y: n.y * U, r: n.key ? RK : R, col, dim: mix(col, BG, 0.5), mid: mix(col, BG, 0.35), text: mix(col, '#ffffff', 0.35), state: '', lv: 0, pend: 0, flash: 0 }; byId[n.id] = o; return o; });
const EDGES = [];
for (const o of NODES) for (const r of o.n.req) { const a = byId[r]; if (!a) continue; // Bogen über Mittelwinkel, wirkt wie verlegter Schlauch
  const ra = Math.hypot(a.x, a.y), rb = Math.hypot(o.x, o.y), rm = (ra + rb) / 2; let mx = (a.x + o.x) / 2, my = (a.y + o.y) / 2; const m = Math.hypot(mx, my); if (ra > 1 && m > 1) { const k = 1 + (rm / m - 1) * 1.7; mx *= k; my *= k; }
  const p = new Path2D(); p.moveTo(a.x, a.y); p.quadraticCurveTo(mx, my, o.x, o.y); let len = 0, px = a.x, py = a.y; const pts = []; for (let i = 1; i <= 12; i++) { const t = i / 12, x = (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mx + t * t * o.x, y = (1 - t) ** 2 * a.y + 2 * (1 - t) * t * my + t * t * o.y; len += Math.hypot(x - px, y - py); px = x; py = y; pts.push(x, y); }
  EDGES.push({ a, b: o, p, len, fill: 0, x0: Math.min(a.x, o.x, mx), x1: Math.max(a.x, o.x, mx), y0: Math.min(a.y, o.y, my), y1: Math.max(a.y, o.y, my) }); }
const EXT = Math.max(...NODES.map((o) => Math.hypot(o.x, o.y))) + U * 0.8, LAB = EXT + U * 0.55;
const next = {}; for (const e of EDGES) (next[e.a.id] = next[e.a.id] || []).push(e.b);
const SECT = BRANCHES.map((b) => { let x = 0, y = 0; for (const o of NODES) if (o.n.branch === b.id && o.n.req.length) { const r = Math.hypot(o.x, o.y) || 1; x += o.x / r; y += o.y / r; } return { ...b, ang: Math.atan2(y, x), n: NODES.filter((o) => o.n.branch === b.id) }; });

export function createTree(root, ctx) {
  const { store, send } = ctx; let on = false, W = 0, H = 0, D = 1, t = 0, dirty = true, sel = null, hover = null, hits = null, onlyBuy = false, holdT = 0, holding = null, held = 0, press = null, panMode = 0, lastBy = {}, rings = [], cheap = 0, spent = {}, detailKey = '', mouse = { x: 0, y: 0 }, minZ = 0.2, K = 1; // K: Bildschirmskala, 1 bei 1280×720
  const cam = { x: 0, y: 0, z: 0.8 }, goal = { x: 0, y: 0, z: 0.8 }, keys = new Set();
  const cv = h('canvas.t-map', { tabIndex: 0, 'aria-label': 'Skilltree. Pfeiltasten bewegen, Enter kauft.' }), g = cv.getContext('2d', { alpha: false });
  const purse = {}, coins = h('div.t-purse'); for (const k of ['points', 'legends']) { purse[k] = h('b'); coins.append(h('span.' + k, null, svgIcon(CUR[k][1]), purse[k], h('small', null, CUR[k][0]))); }
  const search = h('input', { type: 'search', placeholder: 'Suchen', 'aria-label': 'Skilltree durchsuchen', oninput: find, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); jump(); } } }), hitN = h('span.t-hits');
  const bFilter = h('button.btn', { type: 'button', 'aria-pressed': 'false', onclick: () => { onlyBuy = !onlyBuy; bFilter.setAttribute('aria-pressed', String(onlyBuy)); toggle(bFilter, 'at', onlyBuy); ctx.play('click'); cv.focus(); } }, 'Nur bezahlbare');
  const top = h('div.t-top', null, coins, h('div.t-tools', null, h('label.t-search', null, search, hitN), h('button.btn', { type: 'button', onclick: cheapest }, 'Günstigstes zeigen'), bFilter, h('button.btn', { type: 'button', onclick: () => ctx.close() }, 'Zurück', h('kbd', null, 'Tab'))));
  const detail = h('aside.t-detail'), help = h('div.t-help', null, 'Ziehen verschiebt, Mausrad zoomt. Klick kauft, Halten oder Shift kauft mehr. 0 zeigt alles.'), done = h('div.t-done');
  const el = h('div.screen.treeview', null, cv, top, detail, help, done); root.append(el);

  const budget = (cur) => store[cur] - (spent[cur] || 0);
  const costOf = (o) => nodeCost(o.n, o.lv + o.pend);
  function recalc() {
    const lv = store.levels; for (const o of NODES) { o.lv = lv[o.id] || 0; o.dist = o.lv ? 0 : 9; } if (!lv.root && byId.root) byId.root.dist = Math.min(byId.root.dist, 1); for (const o of NODES) if (!o.n.req.length && !o.lv) o.dist = 1;
    for (let d = 0; d < 2; d++) for (const o of NODES) if (o.dist === d) for (const c of next[o.id] || []) c.dist = Math.min(c.dist, d + 1);
    for (const o of NODES) if (o.dist === 1) for (const c of next[o.id] || []) c.dist = Math.min(c.dist, 2);
    let got = 0, sum = 0; for (const o of NODES) { sum += o.n.max; got += o.lv; } setText(done, `${got} von ${sum} Stufen`); for (const s of SECT) { s.have = s.n.reduce((a, o) => a + (o.lv > 0), 0); } dirty = true;
  }
  function stateOf(o) { const l = o.lv + o.pend, n = o.n; if (l >= n.max) return 'max'; if (o.dist > 2) return 'shadow'; if (n.act > store.act) return l ? 'own' : 'act'; if (!reqMet(n, store.levels)) return 'lock'; const can = budget(n.cur) >= costOf(o); return l ? (can ? 'ownbuy' : 'own') : can ? 'buy' : 'free'; }
  const can = (o) => o && (o.state === 'buy' || o.state === 'ownbuy');
  function buy(o, quiet) { o.state = stateOf(o); if (!can(o)) { if (!quiet) { ctx.play('error', 0.5); o.shake = 0.35; } return false; } const c = costOf(o); spent[o.n.cur] = (spent[o.n.cur] || 0) + c; o.pend++; o.pendT = 2.5; o.flash = 1; send({ t: 'buy', node: o.id }); detailKey = ''; return true; }
  function buyMany(o) { let k = 0; while (k < 50 && buy(o, k > 0)) k++; }
  function bought(m) { // levels vom Server: hier ist die Wahrheit
    const old = {}; NODES.forEach((o) => { old[o.id] = o.seen || 0; }); const who = typeof m.by === 'string' && CREW.find((c) => c.id === m.by) || CREW.find((c) => c.id === store.players.find((p) => p.id === m.by)?.crew); recalc();
    for (const o of NODES) if (o.lv !== old[o.id]) { o.seen = o.lv; const k = Math.min(o.pend, o.lv - old[o.id]); if (o.pend) { o.pend = Math.max(0, o.pend - Math.max(0, k)); if (!o.pend) o.pendT = 0; } o.flash = 1; if (who) lastBy[o.id] = who; if (on) rings.push({ o, t: 0, c: who?.color || AMBER, name: who?.name || '' }); }
    if (NODES.every((o) => !o.pend)) spent = {}; else { spent = {}; for (const o of NODES) for (let i = 0; i < o.pend; i++) spent[o.n.cur] = (spent[o.n.cur] || 0) + nodeCost(o.n, o.lv + i); } detailKey = '';
  }
  function find() { const q = search.value.trim().toLowerCase(); hits = q ? new Set(NODES.filter((o) => o.dist <= 2 && o.n.act <= store.act && (o.n.name + ' ' + o.n.desc).toLowerCase().includes(q)).map((o) => o.id)) : null; setText(hitN, hits ? (hits.size ? hits.size : 'nix') : ''); if (hits?.size) { jump(true); } }
  let jumpI = 0; function jump(first) { if (!hits?.size) return; const a = [...hits]; jumpI = first ? 0 : (jumpI + 1) % a.length; focus(byId[a[jumpI]]); }
  function focus(o, z) { sel = o; goal.x = o.x; goal.y = o.y; goal.z = Math.max(goal.z, (z || 0.85) * K); detailKey = ''; }
  function cheapest() { const a = NODES.filter((o) => ['buy', 'ownbuy', 'free', 'own'].includes(o.state) && o.n.act <= store.act && o.state !== 'max').map((o) => [o, costOf(o) / Math.max(1, store[o.n.cur])]).sort((x, y) => x[1] - y[1]); if (!a.length) return; const top = a.slice(0, 5); cheap = sel && top.some(([o]) => o === sel) ? (cheap + 1) % top.length : 0; focus(top[cheap][0], 1); ctx.play('click'); cv.focus(); }
  // ---- Kamera
  const panelW = () => (detail.offsetWidth || 0), S = (z) => z * D;
  const topH = () => top.offsetHeight || 0, view = () => ({ cx: (W / D - panelW()) / 2, cy: (H / D + topH()) / 2 - 16 });
  const toWorld = (x, y, c = cam) => { const v = view(); return [(x - v.cx) / c.z + c.x, (y - v.cy) / c.z + c.y]; };
  const fitZ = () => Math.min((W / D - panelW()) / (LAB * 2 + 180), (H / D - topH() - 40) / (LAB * 2 + 180));
  function zoomAt(x, y, f, instant) { const [wx, wy] = toWorld(x, y, goal), v = view(); goal.z = clamp(goal.z * f, minZ, 1.9 * K); goal.x = wx - (x - v.cx) / goal.z; goal.y = wy - (y - v.cy) / goal.z; bound(); if (instant) Object.assign(cam, goal); }
  const bound = () => { const r = Math.hypot(goal.x, goal.y); if (r > EXT) { goal.x *= EXT / r; goal.y *= EXT / r; } };
  function overview() { goal.x = goal.y = 0; goal.z = fitZ(); }
  function resize() { const r = Math.min(devicePixelRatio || 1, 2560 / innerWidth, 2); D = Math.max(0.5, r); W = Math.round(innerWidth * D); H = Math.round(innerHeight * D); cv.width = W; cv.height = H; K = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16; minZ = fitZ() * 0.9; }
  const pickAt = (x, y) => { const [wx, wy] = toWorld(x, y); let best = null, bd = 1e9; for (const o of NODES) { const d = Math.hypot(o.x - wx, o.y - wy), lim = Math.max(o.r * 1.15, 13 * K / cam.z); if (d < lim && d < bd) { bd = d; best = o; } } return best; };
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const now = performance.now(); if (!e.ctrlKey && Math.abs(e.deltaX) > 0.5) panMode = now + 350; if (!e.ctrlKey && now < panMode && !e.shiftKey) { goal.x += e.deltaX / cam.z; goal.y += e.deltaY / cam.z; bound(); Object.assign(cam, goal); return; } const dy = e.deltaMode ? e.deltaY * 30 : e.deltaY; zoomAt(e.clientX, e.clientY, Math.exp(-clamp(dy, -160, 160) * (e.ctrlKey ? 0.012 : 0.0022)), e.ctrlKey); }, { passive: false });
  const touches = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size > 1) { press = holding = null; pinch = 0; return; } const o = e.button === 0 ? pickAt(e.clientX, e.clientY) : null; press = { x: e.clientX, y: e.clientY, gx: goal.x, gy: goal.y, o, moved: false, shift: e.shiftKey }; holding = o; holdT = 0; held = 0; if (o) { sel = o; detailKey = ''; } });
  cv.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch, true); pinch = d; return; }
    if (press) { const dx = e.clientX - press.x, dy = e.clientY - press.y; if (!press.moved && Math.hypot(dx, dy) > 6 && !held) { press.moved = true; holding = null; } if (press.moved) { goal.x = press.gx - dx / cam.z; goal.y = press.gy - dy / cam.z; bound(); cam.x = goal.x; cam.y = goal.y; cv.style.cursor = 'grabbing'; } return; }
    const o = pickAt(e.clientX, e.clientY); if (o !== hover) { hover = o; cv.style.cursor = o ? 'pointer' : 'grab'; if (o && o.state !== 'shadow') ctx.play('hover'); detailKey = ''; } });
  const up = (e) => { touches.delete(e.pointerId); const p = press; press = null; holding = null; cv.style.cursor = hover ? 'pointer' : 'grab'; if (!p || p.moved || held || e.type === 'pointercancel') return; if (p.o) { if (p.shift || e.shiftKey) buyMany(p.o); else if (p.o.state !== 'shadow' && p.o.state !== 'max') buy(p.o); else if (p.o.state === 'shadow') p.o.shake = 0.3; } else sel = null; detailKey = ''; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!press) { hover = null; detailKey = ''; } }); cv.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('resize', () => { if (on) resize(); });

  function key(e) { // true = verbraucht
    const typing = e.target === search; if (e.code === 'Escape' && typing && search.value) { search.value = ''; find(); return; }
    if (e.code === 'Tab' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) ctx.close(); return; } if (typing) return;
    if (/^(Arrow|Key[WASD]$)/.test(e.code)) { keys.add(e.code); e.preventDefault(); } else if (/^(Equal|NumpadAdd|BracketRight)$/.test(e.code) || e.key === '+') zoomAt(view().cx, view().cy, 1.25); else if (/^(Minus|NumpadSubtract|Slash)$/.test(e.code) && e.key !== '/' || e.key === '-') zoomAt(view().cx, view().cy, 0.8);
    else if (e.code === 'Digit0' || e.code === 'Numpad0') overview(); else if (e.code === 'KeyF' || e.key === '/') { e.preventDefault(); search.focus(); } else if (e.code === 'KeyG') cheapest(); else if ((e.code === 'Enter' || e.code === 'Space') && e.target === cv && sel) { e.preventDefault(); if (e.shiftKey) buyMany(sel); else buy(sel); }
  }

  // ---- Zeichnen
  function wrap(s) { if (s.length <= 15) return [s]; const w = s.split(/(?<=[ -])/), out = ['']; for (const x of w) { if (out[out.length - 1].length + x.length > 16 && out[out.length - 1]) out.push(x); else out[out.length - 1] += x; } if (out.length > 2) { const mid = Math.ceil(s.length / 2); let a = '', i = 0; while (i < w.length && (a + w[i]).length <= mid + 4) a += w[i++]; return [a || w[i++], w.slice(i).join('')]; } return out; }
  NODES.forEach((o) => { o.lines = wrap(o.n.name); });
  function draw(dt) {
    t += dt; const v = view(), z = cam.z; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = BG; g.fillRect(0, 0, W, H); g.setTransform(S(z), 0, 0, S(z), (v.cx - cam.x * z) * D, (v.cy - cam.y * z) * D);
    const [wx0, wy0] = toWorld(-60, -60, cam), [wx1, wy1] = toWorld(W / D + 60, H / D + 60, cam), seen = (x, y, r) => x + r > wx0 && x - r < wx1 && y + r > wy0 && y - r < wy1;
    // Seekarte: Tiefenlinien und Sektoren
    g.fillStyle = '#113e53'; g.beginPath(); g.arc(0, 0, EXT + U * 0.15, 0, 7); g.fill();
    for (const s of SECT) { const w = Math.PI / 8; g.fillStyle = s.color; g.globalAlpha = 0.075; g.beginPath(); g.moveTo(Math.cos(s.ang) * U, Math.sin(s.ang) * U); g.arc(0, 0, EXT + U * 0.15, s.ang - w + 0.025, s.ang + w - 0.025); g.fill(); g.globalAlpha = 1; g.strokeStyle = s.color; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, EXT + U * 0.15, s.ang - w + 0.02, s.ang + w - 0.02); g.stroke(); }
    g.strokeStyle = 'rgba(255,246,220,.07)'; g.lineWidth = 2; for (let r = 2.5; r < 10; r += 2.5) { g.beginPath(); g.arc(0, 0, r * U, 0, 7); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; const ls = clamp(17 * K / z, 46, 92); for (const s of SECT) sector(s, ls);
    // Schläuche
    g.lineCap = 'round'; const flow = -(t * 46) % 46; for (const e of EDGES) {
      const A = e.a, B = e.b; if (A.dist > 2 || B.dist > 2) { if (!seen((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, e.len)) continue; g.strokeStyle = '#205a73'; g.lineWidth = 5; g.stroke(e.p); continue; }
      const own = A.lv > 0 && B.lv + B.pend > 0; e.fill += ((own ? 1 : 0) - e.fill) * Math.min(1, dt * 3.5); if (own && e.fill > 0.995) e.fill = 1; if (!seen((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, e.len)) continue; const hot = A.lv > 0 && !own, fade = onlyBuy && !can(B) && !can(A) ? 0.25 : 1; g.globalAlpha = fade;
      g.strokeStyle = DEEP; g.lineWidth = own ? 15 : 12; g.stroke(e.p); g.strokeStyle = hot ? '#5b8297' : '#2c5a70'; g.lineWidth = own ? 10 : 7; g.stroke(e.p);
      if (hot && can(B)) { g.strokeStyle = AMBER; g.lineWidth = 5; g.setLineDash([e.len * 0.42, 9999]); g.stroke(e.p); g.setLineDash([]); }
      if (e.fill > 0.01) { g.strokeStyle = AMBER; g.lineWidth = 9; if (e.fill < 1) g.setLineDash([e.len * e.fill, 9999]); g.stroke(e.p); g.setLineDash([]); if (z > 0.4 * K) { g.strokeStyle = '#fff3bf'; g.lineWidth = 3.4; g.setLineDash([0.1, 23]); g.lineDashOffset = flow; if (e.fill === 1) g.stroke(e.p); g.setLineDash([]); g.lineDashOffset = 0; } } g.globalAlpha = 1;
    }
    for (const o of NODES) if (seen(o.x, o.y, 80)) node(o, z, dt);
    if (z > 0.5 * K) for (const o of NODES) if (o.dist <= 2 && o.state !== 'act' && seen(o.x, o.y, 90)) label(o, z);
    const act = hover || sel; if (z <= 0.5 * K && act && act.dist <= 2 && act.state !== 'act') label(act, z, true);
    for (const r of rings) { r.t += dt * 1.1; const k = 1 - (1 - r.t) ** 3; g.globalAlpha = clamp(1 - r.t, 0, 1); g.strokeStyle = r.c; g.lineWidth = 9 * (1 - r.t) + 2; g.beginPath(); g.arc(r.o.x, r.o.y, r.o.r + 8 + k * 62, 0, 7); g.stroke(); if (r.name) { const fs = clamp(17 * K / z, 17, 44), y = r.o.y - r.o.r - fs * 0.9 - k * 24; g.font = `700 ${fs}px ${FAM}`; const w = g.measureText(r.name).width + fs; g.globalAlpha = clamp(2.4 - r.t * 2.4, 0, 1); g.fillStyle = r.c; g.beginPath(); g.roundRect(r.o.x - w / 2, y - fs * 0.7, w, fs * 1.4, fs * 0.25); g.fill(); g.fillStyle = lum(r.c) > 0.45 ? INK : '#fff'; g.fillText(r.name, r.o.x, y + 1); } g.globalAlpha = 1; } rings = rings.filter((r) => r.t < 1);
  }
  const lum = (c) => (parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11) / 255;
  function sector(s, size) { const r = EXT + U * 0.15 + size * 0.95, low = Math.sin(s.ang) > 0.25, txt = s.name + '  ' + s.have + '/' + s.n.length; g.font = `400 ${size}px ${TITLE}`; g.fillStyle = mix(s.color, '#ffffff', 0.25); let w = 0; const cs = [...txt].map((c) => { const m = g.measureText(c).width; w += m; return [c, m]; }); let a = s.ang + (low ? 1 : -1) * (w / r / 2); for (const [c, m] of cs) { const q = m / r; a += (low ? -1 : 1) * q / 2; g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(a + (low ? -Math.PI / 2 : Math.PI / 2)); g.fillText(c, 0, 0); g.restore(); a += (low ? -1 : 1) * q / 2; } }
  function node(o, z, dt) {
    let { x, y, r } = o; const st = o.state, owned = st === 'own' || st === 'ownbuy' || st === 'max', buyable = can(o), focus = o === sel || o === hover, off = (hits && !hits.has(o.id)) || (onlyBuy && !buyable); if (o.shake > 0) { o.shake -= dt; x += Math.sin(o.shake * 60) * 5; } if (o.flash > 0) { o.flash = Math.max(0, o.flash - dt * 2.2); r *= 1 + 0.22 * Math.sin(o.flash * Math.PI); }
    if (off) { g.fillStyle = '#123f54'; g.beginPath(); g.arc(x, y, r + 3.5, 0, 7); g.fill(); } g.globalAlpha = off ? 0.2 : 1; const far = z < 0.34 * K;
    if (st === 'shadow') { g.fillStyle = '#1d536b'; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill(); g.globalAlpha = 1; return; }
    if (buyable && !off) { const p = (Math.sin(t * 4 + o.x * 0.01) + 1) / 2; g.fillStyle = `rgba(245,183,0,${0.16 + p * 0.2})`; g.beginPath(); g.arc(x, y, r + 10 + p * 7, 0, 7); g.fill(); }
    if (focus) { g.strokeStyle = FOAM; g.lineWidth = Math.max(4, 2 / z); g.beginPath(); g.arc(x, y, r + 8, 0, 7); g.stroke(); }
    g.fillStyle = DEEP; g.beginPath(); g.arc(x, y, r + 3.5, 0, 7); g.fill();
    if (st === 'act') { g.fillStyle = '#174459'; g.beginPath(); g.arc(x, y, r - 2, 0, 7); g.fill(); g.strokeStyle = o.dim; g.lineWidth = 3; g.setLineDash([7, 7]); g.beginPath(); g.arc(x, y, r - 3, 0, 7); g.stroke(); g.setLineDash([]); if (!far) { g.fillStyle = '#7fa6b8'; g.font = `400 ${r * 0.95}px ${TITLE}`; g.fillText('?', x, y + 2); } g.globalAlpha = 1; return; }
    const face = owned ? FOAM : buyable ? o.col : st === 'free' ? '#1d5169' : '#174459', ink = owned ? INK : buyable ? (lum(o.col) > 0.42 ? INK : '#fff') : st === 'free' ? FOAM : '#9fc0ce';
    g.fillStyle = owned ? (st === 'max' ? AMBER : o.col) : buyable ? FOAM : st === 'free' ? o.col : o.dim; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = face; g.beginPath(); g.arc(x, y, r - (owned ? 9 : 4), 0, 7); g.fill();
    if (owned && o.n.max > 1 && !far) { const m = o.n.max, l = o.lv + o.pend; g.lineCap = 'round'; for (let i = 0; i < m; i++) { const a = -Math.PI / 2 + ((i + 0.5) / m) * Math.PI * 2; g.strokeStyle = i < l ? INK : 'rgba(20,33,61,.22)'; g.lineWidth = m > 14 ? 2.4 : 4; g.beginPath(); g.moveTo(x + Math.cos(a) * (r - 7.2), y + Math.sin(a) * (r - 7.2)); g.lineTo(x + Math.cos(a) * (r - 2.2), y + Math.sin(a) * (r - 2.2)); g.stroke(); } }
    if (!far) drawIcon(g, o.n.icon, x, y, r * (owned ? 0.95 : 1.05), ink, face); g.globalAlpha = 1;
  }
  function label(o, z, force) {
    const fs = force ? 15 * K / z : clamp(15 * K / z, 13, 20), a = force ? 1 : clamp((z / K - 0.5) * 9, 0, 1), off = (hits && !hits.has(o.id)) || (onlyBuy && !can(o)); if (off && !force) return; g.globalAlpha = a; g.font = `600 ${fs}px ${FAM}`; g.lineJoin = 'round'; g.strokeStyle = '#0e3547'; g.lineWidth = fs * 0.45; let y = o.y + o.r + 9 + fs * 0.5; const L = [...o.lines]; const cost = ['buy', 'free', 'ownbuy', 'own'].includes(o.state);
    g.fillStyle = o.state === 'lock' ? '#a3bfcc' : FOAM; for (const l of L) { g.strokeText(l.trim(), o.x, y); g.fillText(l.trim(), o.x, y); y += fs * 1.04; }
    if (cost) { g.font = `700 ${fs}px ${FAM}`; g.fillStyle = can(o) ? AMBER : '#a3bfcc'; const s = money(costOf(o), o.n.cur) + (o.n.cur === 'legends' ? ' Leg.' : ''), w = g.measureText(s).width + fs * 0.8, c = g.fillStyle; g.fillStyle = DEEP; g.beginPath(); g.roundRect(o.x - w / 2, y - fs * 0.52, w, fs * 1.14, fs * 0.25); g.fill(); g.fillStyle = c; g.fillText(s, o.x, y + fs * 0.05); } g.globalAlpha = 1;
  }

  // ---- Detailblatt
  function renderDetail() {
    const o = hover || sel, l = o ? o.lv + o.pend : 0, k = o ? [o.id, o.state, l, lastBy[o.id]?.id].join() : 'x' + store.act + SECT.map((s) => s.have); if (k === detailKey) return; detailKey = k; detail.textContent = ''; css(detail, '--c', o?.col || AMBER);
    if (!o) { detail.append(h('h2', null, 'Der große Plan'), h('p', null, 'Hier werdet ihr besser: Werte, bezahlt mit Punkten. Dinge zum Anfassen gibt es am Kiosk, Taste K. Alles gilt für alle an Bord.'), h('ul.t-branches', null, SECT.map((s) => h('li', { style: { '--c': s.color } }, h('i'), h('b', null, s.name), h('span', null, `${s.have} von ${s.n.length}`))))); return; }
    const n = o.n, b = BR[n.branch];
    if (o.state === 'shadow') { detail.append(h('div.t-icon.dark', null, '?'), h('h2', null, 'Noch im Nebel'), h('p', null, 'Zwei Schläuche zu weit weg. Erst die Nachbarn freikaufen.')); return; }
    if (o.state === 'act') { const A = ACTS[n.act - 1]; detail.append(h('div.t-icon.dark', null, '?'), h('h2', null, `Ab Akt ${n.act}`), h('p', null, `Gibt es erst in ${A?.name}. Vorher weiß hier keiner, was das ist.`), h('div.t-branch', null, `Zweig ${b.name}`)); return; }
    const ico = h('div.t-icon', null, svgIcon(n.icon, 'var(--ibg)')); detail.append(ico, h('h2', null, n.name), h('div.t-branch', null, `${b.name}${n.max > 1 ? `, Stufe ${l} von ${n.max}` : l ? ', gekauft' : ''}`));
    detail.append(h('table', null, h('tbody', null, effectRows(n, { ...store.levels, ...store.shop, [n.id]: l }, TREE).map(([a, x, y]) => h('tr', null, h('th', null, a), h('td', null, x), h('td.arrow', null, y ? '▸' : ''), h('td.next', null, y || '')))))); const q = quip(n); if (q) detail.append(h('p.quip', null, q));
    if (o.state === 'lock') { const miss = n.req.filter((r) => !store.levels[r]).map((r) => (byId[r].dist <= 2 && byId[r].n.act <= store.act ? byId[r].n.name : 'etwas im Nebel')); detail.append(h('div.t-need', null, svgIcon('lock'), h('span', null, (n.any ? 'Braucht eins davon: ' : 'Braucht vorher: ') + miss.join(', ')))); }
    else if (o.state === 'max') detail.append(h('div.t-max', null, 'Voll ausgebaut')); else { const c = costOf(o), ok = can(o), lack = c - budget(n.cur); detail.append(h('button.btn.main.t-buy' + (ok ? '' : '.poor'), { type: 'button', onclick: (e) => { if (e.shiftKey) buyMany(o); else buy(o); } }, h('span', null, l ? 'Ausbauen' : 'Kaufen'), h('b', null, svgIcon(CUR[n.cur][1]), money(c, n.cur)))); if (!ok) { o.lackEl = h('div.t-lack'); detail.append(o.lackEl); lackText(o); } if (n.act > store.act) detail.append(h('div.t-lack', null, `Weiter ab Akt ${n.act}`)); }
    if (lastBy[o.id]) detail.append(h('div.t-by', { style: { '--c': lastBy[o.id].color } }, h('i'), `Zuletzt gekauft von ${lastBy[o.id].name}`));
  }
  function lackText(o) { if (!o.lackEl?.isConnected) return; const c = costOf(o), lack = Math.max(0, c - budget(o.n.cur)), rate = o.n.cur === 'points' ? store.eco.pps : 0, s = rate > 0 ? lack / rate : 0; setText(o.lackEl, `Es fehlen ${money(lack, o.n.cur)} ${CUR[o.n.cur][0]}` + (s > 1 && s < 7200 ? `, etwa ${s < 90 ? Math.ceil(s) + ' s' : Math.ceil(s / 60) + ' min'}` : '')); }
  let slow = 0;
  recalc(); store.on('stats', () => { recalc(); }); store.on('levels', bought); store.on('welcome', () => { recalc(); NODES.forEach((o) => { o.seen = o.lv; o.pend = 0; }); spent = {}; }); store.on('fx', (m) => { if (m.k === 'error') { spent = {}; NODES.forEach((o) => { o.pend = 0; }); detailKey = ''; } });
  return {
    el, key, get open() { return on; }, _nodes: NODES, _cam: cam, _goal: goal, _focus: focus, _overview: overview, _byId: byId, keyup: (e) => keys.delete(e.code),
    lastBuyer: lastBy,
    show() { on = true; toggle(el, 'on', true); recalc(); resize(); NODES.forEach((o) => { o.state = stateOf(o); o.pend = 0; }); spent = {}; hover = null; detailKey = ''; renderDetail(); minZ = fitZ() * 0.9;
      const own = NODES.filter((o) => o.lv), far = Math.max(1.6 * U, ...own.map((o) => Math.hypot(o.x, o.y) + U * 1.2)); if (!cam.used) { goal.x = goal.y = 0; goal.z = clamp((H / D - 120) / (far * 2), 0.74 * K, 1.05 * K); cam.used = true; cam.z = goal.z * 0.8; cam.x = cam.y = 0; } cv.focus({ preventScroll: true }); },
    close() { on = false; toggle(el, 'on', false); keys.clear(); press = holding = null; touches.clear(); if (search.value) { search.value = ''; hits = null; setText(hitN, ''); } search.blur(); cv.blur(); },
    update(dt) {
      if (!on) return; const sp = (760 / cam.z) * dt, K = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0); const kx = K('ArrowRight', 'KeyD') - K('ArrowLeft', 'KeyA'), ky = K('ArrowDown', 'KeyS') - K('ArrowUp', 'KeyW'); if (kx || ky) { goal.x += kx * sp; goal.y += ky * sp; bound(); }
      const k = 1 - Math.exp(-dt * 14); cam.x += (goal.x - cam.x) * k; cam.y += (goal.y - cam.y) * k; cam.z += (goal.z - cam.z) * k;
      for (const o of NODES) { if (o.pend && (o.pendT -= dt) <= 0) { o.pend = 0; spent = {}; detailKey = ''; } o.state = stateOf(o); }
      if (holding) { holdT += dt; if (holdT > 0.38) { holdT -= 0.11; held++; if (!buy(holding, true)) holding = null; } }
      draw(dt); renderDetail(); if ((slow -= dt) <= 0) { slow = 0.2; for (const c in purse) setText(purse[c], money(budget(c), c)); const o = hover || sel; if (o) lackText(o); }
    },
  };
}
