import { fmt } from '../../../shared/defs.js';
// Netztexte landen ausschließlich als Textknoten im DOM.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), e = document.createElement(name || 'div'); if (cls.length) e.className = cls.join(' ');
  if (props) for (const k in props) { const v = props[k]; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') for (const s in v) e.style.setProperty(s, v[s]); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat().filter((c) => c !== null && c !== undefined && c !== false)); return e;
}
export const setText = (e, t) => { t = String(t); if (e._t !== t) { e._t = t; e.textContent = t; } };
export const toggle = (e, c, on) => { const k = '_' + c; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(c, !!on); } };
export const css = (e, k, v) => { const c = '$' + k; if (e[c] !== v) { e[c] = v; e.style.setProperty(k, v); } };
export { fmt };
const de = (v, n) => v.toLocaleString('de-DE', { maximumFractionDigits: n, minimumFractionDigits: n });
export const fmtRate = (v) => (v < 10 ? de(v, 1) : v < 1e6 ? fmt(v) : fmt(v));
export const fmtTime = (s) => `${de(s, 2)} s`;
export const fmtDur = (s) => { s = Math.floor(s || 0); const H = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return H ? `${H} h ${m} min` : `${m} min ${s % 60} s`; };
export const CUR = { points: ['Punkte', 'star'], pfand: ['Pfand', 'coin'], legends: ['Legenden', 'trophy'] };
export const money = (v, cur) => (cur === 'pfand' ? `${v < 10 && v % 1 > 0.04 ? de(v, 1) : fmt(v)} €` : fmt(v));
// Zahl mit festen Ziffernzellen, damit beim Hochzählen nichts wackelt.
export function digits(cls = '') {
  const e = h('span.digits' + (cls && '.' + cls)); let last = '';
  return { el: e, set(t) { if (t === last) return; while (e.childNodes.length < t.length) e.append(h('i')); while (e.childNodes.length > t.length) e.lastChild.remove(); for (let i = 0; i < t.length; i++) { const c = t[t.length - 1 - i], n = e.childNodes[t.length - 1 - i]; if (n._t !== c) { setText(n, c); n.className = c >= '0' && c <= '9' ? '' : c === '.' || c === ',' || c === '\u00a0' || c === ' ' ? 'sep' : 'ltr'; } } last = t; } };
}
// Zähler, der dem Server ruhig hinterherläuft statt zu springen.
export function smooth() { let v = null; return (target, rate, dt) => { if (v === null || target < v * 0.98 || target - v > Math.max(50, Math.abs(rate) * 8) * 20) v = target; const gap = target - v; v += rate * dt * (gap > -rate ? 1 : 0) + (gap) * Math.min(1, dt * 3); return Math.max(0, Math.abs(target - v) < 0.5 && !rate ? target : v); }; }
