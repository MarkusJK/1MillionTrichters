// Manometer fürs Trichtern. Muss in 0,3 s lesbar sein: Zeiger, grüne Zone, Uhr, Füllstand. Sonst nichts.
import { h, setText, toggle } from './dom.js';
const A0 = Math.PI * 0.82, A1 = Math.PI * 2.18, ang = (p) => A0 + (A1 - A0) * Math.max(0, Math.min(1, p));
export function createFunnelHud(root) {
  const cv = h('canvas'), clock = h('div.fh-clock'), msg = h('div.fh-msg'), el = h('div.funnelhud', null, cv, clock, msg), g = cv.getContext('2d'); root.append(el); let W = 0, H = 0, foamT = 0, wob = 0;
  function draw(o) {
    const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(el.clientWidth * d), hh = Math.round(el.clientHeight * d); if (!r.width) return; if (W !== w || H !== hh) { cv.width = W = w; cv.height = H = hh; }
    const u = W / 360, cx = 196 * u, cy = 138 * u, R = 116 * u, foam = o.foam || 0, over = o.pressure > o.zone[1], good = !over && o.pressure >= o.zone[0]; g.clearRect(0, 0, W, H); wob += 0.35;
    // Zifferblatt
    g.fillStyle = '#0b2a3b'; g.beginPath(); g.arc(cx, cy, R + 14 * u, 0, 7); g.fill(); g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(cx, cy, R + 8 * u, 0, 7); g.fill();
    const band = (a, b, c, wd, rr = R - 16 * u) => { g.strokeStyle = c; g.lineWidth = wd * u; g.lineCap = 'butt'; g.beginPath(); g.arc(cx, cy, rr, ang(a), ang(b)); g.stroke(); };
    band(0, 1, '#d9cba4', 30); band(o.zone[1], 1, over ? '#e4572e' : '#e9977c', 30); band(o.zone[0], o.zone[1], good ? '#1f9d55' : '#58a877', 36);
    g.strokeStyle = '#14213d'; g.lineWidth = 3 * u; for (const z of o.zone) { const a = ang(z); g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 36 * u), cy + Math.sin(a) * (R - 36 * u)); g.lineTo(cx + Math.cos(a) * (R + 3 * u), cy + Math.sin(a) * (R + 3 * u)); g.stroke(); }
    // Zeiger
    const a = ang(o.pressure) + (over ? Math.sin(wob * 3) * 0.02 : 0); g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = over ? '#b3260c' : '#14213d'; g.beginPath(); g.moveTo(-18 * u, -8 * u); g.lineTo(R - 2 * u, -2.5 * u); g.lineTo(R - 2 * u, 2.5 * u); g.lineTo(-18 * u, 8 * u); g.fill(); g.restore(); g.fillStyle = '#14213d'; g.beginPath(); g.arc(cx, cy, 13 * u, 0, 7); g.fill();
    // Füllstand: ein Trichter, der leerer wird
    const x = 40 * u, top = 18 * u, bot = 252 * u, lvl = top + (bot - top) * o.progress, shape = () => { g.beginPath(); g.moveTo(x - 30 * u, top); g.lineTo(x + 30 * u, top); g.lineTo(x + 10 * u, 128 * u); g.lineTo(x + 10 * u, bot); g.lineTo(x - 10 * u, bot); g.lineTo(x - 10 * u, 128 * u); g.closePath(); };
    shape(); g.lineJoin = 'round'; g.lineWidth = 13 * u; g.strokeStyle = '#0b2a3b'; g.stroke(); g.fillStyle = '#26536a'; g.fill(); g.save(); shape(); g.clip(); g.fillStyle = '#f5b700'; g.fillRect(0, lvl, 90 * u, bot); const fh = (7 + 34 * foam) * u; g.fillStyle = '#ffffff'; g.fillRect(0, lvl - fh * 0.6, 90 * u, fh); g.restore(); shape(); g.lineWidth = 4 * u; g.strokeStyle = '#fff6dc'; g.stroke();
    if (foam >= 0.98) foamT = 0.4; toggle(el, 'foam', foamT > 0); toggle(el, 'good', good && foamT <= 0); setText(msg, foamT > 0 ? 'Schaum!' : over ? 'Loslassen!' : good ? 'Läuft' : 'Halten');
    setText(clock, o.time.toFixed(2).replace('.', ','));
  }
  return { el, set(o) { toggle(el, 'on', !!o); root.classList.toggle('funneling', !!o); if (o) draw(o); else foamT = 0; }, update(dt) { if (foamT > 0) foamT -= dt; } };
}
