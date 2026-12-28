// Baukasten: sammelt Teile zu einer Geometrie mit Vertexfarben + Materialattribut (Rauheit, Metall, Leuchten).
// Alle opaken Modelle teilen sich EIN Material und EINEN Atlas, daher 1 Draw Call je Teiltyp.
import * as THREE from 'three';
import { ITEM_KINDS, TIERS, tierName } from '../../../shared/defs.js';

export const PAL = {
  see: '#1c6e8c', amber: '#f5b700', foam: '#fff6dc', wood: '#a8703f', woodD: '#7a4c2a', pine: '#2f5d3a', red: '#e4572e', night: '#14213d',
  steel: '#b9c3c8', steelD: '#5b6770', dark: '#2a2f38', copper: '#d4793f', copperD: '#9c4f26', brass: '#e0a93a', white: '#f4efe2', cream: '#f0dfb8',
  leaf: '#5fa03c', leafD: '#3d7a34', brick: '#a8482f', ice: '#cfeefa', skin: '#eeb48c', rubber: '#22262c', beer: '#ee8f08',
};
const MATS = { matte: [0.9, 0, 0], paint: [0.42, 0.03, 0], metal: [0.32, 0.35, 0], copper: [0.28, 0.32, 0], gloss: [0.18, 0.0, 0], glow: [0.6, 0, 1], soft: [0.8, 0, 0.35], black: [1, 0, 0], glove: [0.72, 0, 0.1] };

/* ---------- Atlas ---------- */
const S = 2048, SW = 2048;
export const REG = {
  white: [4, 4, 24, 24], canCold: [0, 64, 512, 192], canWarm: [512, 64, 512, 192], canPrem: [0, 256, 512, 192], crate: [512, 256, 256, 192], arrow: [768, 256, 128, 128],
  star: [896, 256, 128, 128], malz: [0, 448, 256, 128], screen: [256, 448, 256, 128], klo: [512, 448, 128, 128], heart: [640, 448, 128, 128], solar: [768, 448, 256, 256],
  canExp: [1024, 0, 512, 192], canRad: [1536, 0, 512, 192], canBock: [1024, 192, 512, 192], canKos: [1536, 192, 512, 192],
  presse: [1024, 640, 256, 128], filler: [1280, 640, 256, 128], wurst: [1536, 640, 256, 128], zitrone: [1792, 640, 256, 128], radler: [1024, 768, 256, 128], seebock: [1280, 768, 256, 128], sudhaus: [1536, 768, 256, 128], dom: [1792, 768, 256, 128], kiosk: [1024, 896, 512, 128], radar: [1536, 896, 128, 84], preis: [1664, 896, 256, 128],
  hazard: [0, 576, 256, 64], edel: [256, 576, 256, 128], snow: [512, 576, 128, 128], gauge: [640, 576, 128, 128], fass: [0, 704, 256, 128], dj: [256, 704, 512, 128],
  sud: [768, 704, 256, 128], mega: [0, 832, 512, 96], moon: [512, 832, 256, 96], kalt: [768, 832, 256, 96], hops: [0, 928, 256, 96], pipe: [256, 928, 256, 96], besetzt: [512, 928, 192, 96], vinyl: [896, 928, 96, 96], parasol: [64, 0, 256, 60], mk2: [336, 0, 120, 58], mk3: [464, 0, 120, 58], jackpot: [592, 0, 256, 60], versand: [704, 928, 186, 96],
};
ITEM_KINDS.forEach((k, i) => { REG['i_' + k] = [1024 + (i % 8) * 128, 384 + (i >> 3) * 128, 128, 128]; });
export const ICON_CELL = [128 / SW, 128 / S];
/** UV-Ursprung (links unten) des Warensymbols */
export const iconUV = (k) => { const r = REG['i_' + k] || REG.star; return [r[0] / SW, 1 - (r[1] + 128) / S]; };
{ let i = 0; for (const b in TIERS) TIERS[b].forEach((_, k) => { REG['n_' + b + (k + 1)] = [(i % 8) * 256, 1024 + (i++ >> 3) * 64, 256, 64]; }); }
const FONT = '"Arial Black","Franklin Gothic Heavy",Impact,"DejaVu Sans",sans-serif';
function txt(c, s, x, y, px, col, w, stroke) {
  c.font = `900 ${px}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (stroke) { c.lineWidth = px * 0.2; c.strokeStyle = stroke; c.lineJoin = 'round'; c.strokeText(s, x, y, w); }
  c.fillStyle = col; c.fillText(s, x, y, w);
}
function drawCan(c, [x, y, w, h], bg, band, ink, l1, l2) {
  c.fillStyle = bg; c.fillRect(x, y, w, h);
  c.fillStyle = band; c.fillRect(x, y + h * 0.80, w, h * 0.09); c.fillRect(x, y + h * 0.08, w, h * 0.05);
  for (const k of [0.25, 0.75]) {
    const cx = x + w * k, cy = y + h * 0.46;
    c.fillStyle = PAL.foam; c.beginPath(); c.ellipse(cx, cy, w * 0.19, h * 0.27, 0, 0, 7); c.fill();
    c.lineWidth = 5; c.strokeStyle = band; c.stroke();
    // Boot auf Wellen
    c.fillStyle = PAL.red; c.fillRect(cx - 26, cy - 34, 52, 12); c.fillStyle = PAL.see; c.fillRect(cx - 42, cy - 22, 84, 11);
    txt(c, l1, cx, cy + 5, 29, ink, w * 0.35); txt(c, l2, cx, cy + 30, 18, PAL.red, w * 0.26);
  }
}
let _atlas, _cv;
function glyph(c, k, x, y) { // Warensymbol 128er Feld
  const T = PAL.foam, can = (a, b, m) => { c.fillStyle = a; c.beginPath(); c.roundRect(-27, -42, 54, 86, 9); c.fill(); c.fillStyle = '#d6dde1'; c.fillRect(-21, -50, 42, 9); c.fillRect(-21, 43, 42, 7); c.fillStyle = b; c.beginPath(); c.ellipse(0, 1, 21, 25, 0, 0, 7); c.fill(); if (m) m(); }, star = (r, col, q = 0.45) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? r * q : r; c.lineTo(Math.cos(a) * R, 1 + Math.sin(a) * R); } c.fill(); };
  const BG = { malt: '#8a5a1c', hops: '#2f5d3a', warm: '#6b2c12', cold: '#14405c', export: '#14213d', premium: '#7a4a00', radler: '#b8860b', bock: '#2c1208', kosmos: '#2b1a52', empty: '#3f4c55', dose: '#46616e', treber: '#4a3820', limo: '#5c7a1f' };
  c.save(); c.beginPath(); c.rect(x, y, 128, 128); c.clip(); c.fillStyle = BG[k]; c.fillRect(x, y, 128, 128); c.strokeStyle = T; c.lineWidth = 6; c.strokeRect(x + 6, y + 6, 116, 116); c.translate(x + 64, y + 64);
  if (k === 'malt') { c.strokeStyle = c.fillStyle = '#ffd36b'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 48); c.lineTo(0, -30); c.stroke(); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 14, -26 + i * 17, 8, 14, s * 0.6, 0, 7); c.fill(); } c.beginPath(); c.ellipse(0, -42, 7, 13, 0, 0, 7); c.fill(); }
  if (k === 'hops') { for (let r = 0; r < 5; r++) for (let i = 0; i < 2 + (r % 2); i++) { c.fillStyle = (r + i) % 2 ? '#b5e05a' : '#8cc63f'; c.beginPath(); c.ellipse((i - (1 + (r % 2)) / 2) * 24 * (1 - r * 0.1), -26 + r * 15, 16, 13, 0, 0, 7); c.fill(); } c.fillStyle = '#5fa03c'; c.fillRect(-3, -52, 6, 18); }
  if (k === 'warm') can('#c4602a', '#ffd9a0', () => { c.strokeStyle = PAL.red; c.lineWidth = 5; for (const s of [-9, 0, 9]) { c.beginPath(); c.moveTo(s, 16); c.quadraticCurveTo(s + 6, 6, s, 0); c.quadraticCurveTo(s - 6, -8, s, -15); c.stroke(); } });
  if (k === 'cold') can('#2a90bb', '#ffffff', () => { c.strokeStyle = '#1f7fa6'; c.lineWidth = 5; for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, -18); c.lineTo(0, 18); c.stroke(); } });
  if (k === 'export') can('#3f6fd0', '#ffffff', () => star(20, '#f5b700')); if (k === 'premium') can('#f3c437', '#fffbe8', () => star(19, '#b87400')); if (k === 'radler') can('#ffd23f', '#ffffff', () => { c.fillStyle = '#ffe94a'; c.beginPath(); c.arc(0, 1, 17, 0, 7); c.fill(); c.strokeStyle = '#b8a000'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(-Math.cos(a) * 16, 1 - Math.sin(a) * 16); c.lineTo(Math.cos(a) * 16, 1 + Math.sin(a) * 16); c.stroke(); } });
  if (k === 'bock') can('#7a2e12', '#f0d7a0', () => { c.strokeStyle = '#4a1808'; c.lineWidth = 6; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 10, -3, 8, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2.5 : -Math.PI * 1.5, s < 0); c.stroke(); } c.fillStyle = '#4a1808'; c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.lineTo(0, 19); c.fill(); });
  if (k === 'kosmos') can('#8a5fe0', '#1c1238', () => { star(13, '#ffe08a'); c.strokeStyle = '#ff9be8'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 1, 20, 7, -0.5, 0, 7); c.stroke(); });
  if (k === 'empty') { c.rotate(0.3); c.fillStyle = '#b8c4cc'; c.beginPath(); c.moveTo(-26, -42); c.lineTo(26, -42); c.lineTo(14, -10); c.lineTo(28, 8); c.lineTo(22, 42); c.lineTo(-24, 42); c.lineTo(-14, 12); c.lineTo(-28, -8); c.fill(); c.strokeStyle = '#6d7d87'; c.lineWidth = 5; c.beginPath(); c.moveTo(-14, -14); c.lineTo(12, -4); c.lineTo(-10, 12); c.stroke(); }
  if (k === 'dose') { c.fillStyle = '#e8eef1'; c.beginPath(); c.roundRect(-27, -42, 54, 86, 9); c.fill(); c.fillStyle = '#b4c0c7'; c.fillRect(-21, -50, 42, 9); c.fillRect(-21, 43, 42, 7); c.fillStyle = '#ffffff'; c.fillRect(-17, -34, 9, 68); c.fillStyle = '#c3ced4'; c.fillRect(12, -34, 8, 68); }
  if (k === 'treber') { c.fillStyle = '#8f5b2e'; c.beginPath(); c.moveTo(-40, -4); c.lineTo(40, -4); c.lineTo(30, 44); c.lineTo(-30, 44); c.fill(); c.fillStyle = '#caa468'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(-32 + i * 8, -8 - 16 * Math.sin((i + 0.5) / 9 * 3.14), 11, 8, i, 0, 7); c.fill(); } c.fillStyle = '#d8d2c0'; c.fillRect(-37, 10, 74, 6); }
  if (k === 'limo') { c.rotate(-0.4); c.fillStyle = '#ffe53b'; c.beginPath(); c.ellipse(0, 4, 40, 30, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(41, 4, 9, 9, 0, 0, 7); c.fill(); c.fillStyle = '#fff6a8'; c.beginPath(); c.ellipse(-12, -7, 13, 7, -0.4, 0, 7); c.fill(); c.fillStyle = '#8cc63f'; c.beginPath(); c.ellipse(-30, -28, 20, 9, 0.5, 0, 7); c.fill(); }
  c.restore();
}
function more(c, sign, fill) {
  const R = REG; { const st = [null, ['#c98f55', '#3a2210'], ['#eef5f8', '#1b5f86'], ['#14213d', '#ffc21a'], ['#3a1f78', '#ffe08a']]; for (const id in REG) if (id.startsWith('n_')) { const [bg, fg] = st[+id.slice(-1)]; sign(REG[id], bg, fg, tierName(id.slice(2, -1), +id.slice(-1)).toUpperCase(), 34); } }
   drawCan(c, R.canExp, '#2f55b0', '#ffd23a', PAL.night, 'SEENPLATTE', 'EXPORT'); drawCan(c, R.canRad, '#ffd23f', '#ffffff', '#5c7a1f', 'SEENPLATTE', 'RADLER'); drawCan(c, R.canBock, '#5a1f0c', '#e0a93a', '#4a1808', 'SEEBOCK', 'STARK'); drawCan(c, R.canKos, '#5a35b8', '#ff9be8', '#2b1a52', 'KOSMISCH', 'EXPORT');
  c.save(); c.beginPath(); c.rect(...R.canKos); c.clip(); for (let i = 0; i < 40; i++) { const x = 1536 + (i * 197) % 512, y = 192 + (i * 83) % 192, k = ((x - 1536) % 256 - 128) / 100, q = (y - 280) / 54; if (k * k + q * q < 1) continue; c.fillStyle = i % 3 ? '#fff6dc' : '#ffe08a'; c.beginPath(); c.arc(x, y, 1.5 + i % 3, 0, 7); c.fill(); } c.restore();
  for (const k of ITEM_KINDS) glyph(c, k, R['i_' + k][0], R['i_' + k][1]);
  sign(R.presse, PAL.red, PAL.foam, 'PRESSE', 58); sign(R.filler, '#2f55b0', '#fff6dc', 'FÜLLER', 58); sign(R.wurst, PAL.red, '#ffe08a', 'WURST!', 60); sign(R.zitrone, '#ffe53b', '#3d7a34', 'ZITRONE', 50); sign(R.radler, '#5c7a1f', '#ffe94a', 'RADLER', 58); sign(R.seebock, '#2c1208', '#e0a93a', 'SEEBOCK', 50); sign(R.sudhaus, '#7a2e12', PAL.foam, 'SUDHAUS', 48); sign(R.dom, '#2b1a52', '#ffe08a', 'GÄRDOM', 54); sign(R.kiosk, PAL.red, PAL.foam, 'KIOSK', 92, 4);
  { const [x, y, w, h] = R.radar; fill(R.radar, '#08291a'); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = '#3fe07a'; c.lineWidth = 2; for (const r of [14, 28, 42]) { c.beginPath(); c.arc(x + 64, y + 42, r, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(x + 64, y + 42); c.lineTo(x + 104, y + 14); c.stroke(); c.fillStyle = '#ffe08a'; for (const [a, b] of [[82, 30], [46, 54], [70, 62], [36, 26]]) { c.beginPath(); c.arc(x + a, y + b, 4, 0, 7); c.fill(); } c.restore(); }
  { const [x, y, w, h] = R.preis; fill(R.preis, '#23352f'); txt(c, 'ANGEBOT', x + w / 2, y + 22, 28, PAL.amber, w - 20); ['Kescher', 'Sauger', 'Megafon', 'Drohne'].forEach((s, i) => { c.font = '700 19px "Trebuchet MS","DejaVu Sans",sans-serif'; c.fillStyle = PAL.foam; c.textAlign = 'left'; c.fillText(s, x + 18, y + 50 + i * 20); c.textAlign = 'right'; c.fillText('Pfand', x + w - 18, y + 50 + i * 20); }); }
}
/** Eigenes Etikett (eigenes/etikett.*) auf Bierdosen legen. Fehlt es, bleibt „Seenplatte Export“. */
export async function loadLabel(base = '') {
  try {
    const r = await fetch(base + '/eigenes.json', { cache: 'no-store' }); if (!r.ok) return false; const j = await r.json(); const L = (Array.isArray(j) ? j : j.files || j.dateien || Object.values(j)).flat().filter((v) => typeof v === 'string' || v?.name).map((v) => typeof v === 'string' ? v : v.name); const f = L.map((v) => v.split('/').pop()).find((v) => /^etikett\.(png|jpe?g|webp)$/i.test(v)); if (!f) return false;
    const im = new Image(); im.decoding = 'async'; im.src = `${base}/eigenes/${encodeURIComponent(f)}`; await im.decode(); applyLabel(im); return true;
  } catch { return false; }
}
export function applyLabel(im) {
  atlas(); const c = _cv.getContext('2d'), iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; if (!iw || !ih) return;
  for (const r of [REG.canCold, REG.canExp]) { const [x, y, w, h] = r; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.clearRect(x, y, w, h); const dw = Math.min(w, h * iw / ih); // Seitenverhältnis bleibt, Rest füllt der gestreckte Bildrand
    if (dw < w - 1) { const p = (w - dw) / 2, e = Math.max(1, iw * 0.004); c.drawImage(im, 0, 0, e, ih, x, y, p + 1, h); c.drawImage(im, iw - e, 0, e, ih, x + w - p - 1, y, p + 1, h); c.drawImage(im, x * 0, 0, iw, ih, x + p, y, dw, h); } else c.drawImage(im, 0, 0, iw, ih, x, y, w, h); c.restore(); }
  _atlas.needsUpdate = true;
}
export function atlas() {
  if (_atlas) return _atlas;
  const cv = document.createElement('canvas'); cv.width = SW; cv.height = S; const c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, SW, S);
  const R = REG, fill = (r, col) => { c.fillStyle = col; c.fillRect(...r); }, sign = (r, bg, fg, s, px, y = 0) => { fill(r, bg); c.strokeStyle = fg; c.lineWidth = 6; c.strokeRect(r[0] + 8, r[1] + 8, r[2] - 16, r[3] - 16); txt(c, s, r[0] + r[2] / 2, r[1] + r[3] / 2 + y, px, fg, r[2] - 34); };
  drawCan(c, R.canCold, '#1f7fa6', PAL.amber, PAL.night, 'SEENPLATTE', 'EXPORT');
  drawCan(c, R.canWarm, '#c4602a', '#ffd9a0', '#5a2410', 'SEENPLATTE', 'LAUWARM');
  drawCan(c, R.canPrem, '#f3c437', '#fffbe8', '#7a4a00', 'SEENPLATTE', 'EDELHELL');
  fill(R.crate, PAL.foam); txt(c, 'SEENPLATTE', 640, 322, 38, PAL.night, 236); txt(c, 'EXPORT', 640, 374, 46, PAL.red, 220); c.fillStyle = PAL.see; c.fillRect(530, 404, 220, 10); c.fillRect(530, 280, 220, 10);
  { const [x, y] = R.arrow; fill(R.arrow, PAL.night); c.fillStyle = PAL.amber; c.beginPath(); c.moveTo(x + 64, y + 116); c.lineTo(x + 116, y + 60); c.lineTo(x + 86, y + 60); c.lineTo(x + 86, y + 12); c.lineTo(x + 42, y + 12); c.lineTo(x + 42, y + 60); c.lineTo(x + 12, y + 60); c.fill(); }
  { const [x, y] = R.star; fill(R.star, '#7a4a00'); c.fillStyle = '#ffe08a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 24 : 56; c.lineTo(x + 64 + Math.cos(a) * q, y + 64 + Math.sin(a) * q); } c.fill(); }
  sign(R.malz, PAL.foam, '#8a5a1c', 'MALZ', 74); sign(R.fass, PAL.night, PAL.amber, 'FASS!', 66); sign(R.edel, '#7a4a00', '#ffe08a', 'EDELHELL', 52);
  sign(R.sud, PAL.foam, PAL.brick, 'SUD 7', 62); sign(R.kalt, '#e8f7ff', PAL.see, 'KALT!', 54); sign(R.hops, PAL.foam, PAL.leafD, 'HOPFEN', 46);
  sign(R.pipe, PAL.night, '#ffe08a', 'PIPELINE', 44); sign(R.moon, PAL.night, '#ffe08a', 'ZIEL: MOND', 40);
  fill(R.screen, '#0d2b1a'); txt(c, 'PFAND', 384, 484, 46, '#7dff9a', 230); txt(c, '0,25 €', 384, 540, 48, PAL.amber, 230);
  fill(R.klo, PAL.white); txt(c, 'WC', 576, 500, 60, PAL.see, 110); txt(c, 'BITTE ZIELEN', 576, 548, 15, PAL.red, 116);
  fill(R.heart, '#143d4d'); txt(c, '♥', 704, 514, 104, '#ffd97a');
  sign(R.besetzt, PAL.red, '#fff', 'BESETZT', 32);
  { const [x, y, w] = R.solar; fill(R.solar, '#1b3a78'); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { c.fillStyle = (i + j) % 2 ? '#24509c' : '#2b5cae'; c.fillRect(x + i * w / 6 + 3, y + j * w / 6 + 3, w / 6 - 6, w / 6 - 6); c.fillStyle = 'rgba(190,220,255,.5)'; c.fillRect(x + i * w / 6 + 3, y + j * w / 6 + 18, w / 6 - 6, 2); } }
  { const [x, y, w, h] = R.hazard; fill(R.hazard, PAL.amber); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = PAL.night; for (let i = -2; i < 9; i++) { c.beginPath(); c.moveTo(x + i * 32, y + h); c.lineTo(x + i * 32 + 16, y + h); c.lineTo(x + i * 32 + 48 + 16, y); c.lineTo(x + i * 32 + 48, y); c.fill(); } c.restore(); }
  { fill(R.snow, '#2a86b4'); c.strokeStyle = '#fff'; c.lineWidth = 10; c.lineCap = 'round'; c.save(); c.translate(576, 640); for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -50); c.moveTo(0, -30); c.lineTo(-15, -44); c.moveTo(0, -30); c.lineTo(15, -44); c.stroke(); } c.restore(); }
  { fill(R.gauge, PAL.dark); c.fillStyle = PAL.white; c.beginPath(); c.arc(704, 640, 58, 0, 7); c.fill(); c.lineWidth = 12; c.strokeStyle = '#3a9d44'; c.beginPath(); c.arc(704, 640, 42, 2.4, 4.6); c.stroke(); c.strokeStyle = PAL.red; c.beginPath(); c.arc(704, 640, 42, 5.4, 7.0); c.stroke(); c.lineWidth = 8; c.strokeStyle = PAL.night; c.beginPath(); c.moveTo(704, 640); c.lineTo(734, 612); c.stroke(); }
  { const [x, y, w, h] = R.dj; fill(R.dj, PAL.night); txt(c, 'DJ DOSENÖFFNER', x + w / 2, y + 50, 52, PAL.amber, w - 40); for (let i = 0; i < 32; i++) { c.fillStyle = i % 3 ? PAL.red : '#ff8fab'; const q = 8 + 22 * Math.abs(Math.sin(i * 1.7)); c.fillRect(x + 12 + i * 15.4, y + h - 8 - q, 10, q); } }
  fill(R.mega, PAL.red); txt(c, 'MEGATRICHTER', 256, 882, 60, PAL.foam, 480);
  { fill(R.vinyl, '#15161a'); c.strokeStyle = '#3a3c44'; c.lineWidth = 2; for (let i = 18; i < 46; i += 6) { c.beginPath(); c.arc(944, 976, i, 0, 7); c.stroke(); } c.fillStyle = PAL.red; c.beginPath(); c.arc(944, 976, 15, 0, 7); c.fill(); c.fillStyle = PAL.foam; c.fillRect(940, 934, 8, 26); }
  for (const [r, bg, fg, s] of [[R.mk2, '#e6eef1', '#1f6f98', 'MK 2'], [R.mk3, '#ffcf4a', '#a3201a', 'MK 3']]) { fill(r, bg); c.fillStyle = fg; c.fillRect(r[0], r[1] + 46, r[2], 12); txt(c, s, r[0] + 60, 24, 40, fg, 108); }
  fill(R.jackpot, '#7a1420'); txt(c, 'JACKPOTT!', 720, 32, 42, '#ffe08a', 240); sign(R.versand, PAL.night, PAL.foam, 'VERSAND', 34);
  for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? PAL.foam : PAL.amber; c.fillRect(64 + i * 32, 0, 32, 60); }
  more(c, sign, fill); _cv = cv; _atlas = new THREE.CanvasTexture(cv); _atlas.colorSpace = THREE.SRGBColorSpace; _atlas.anisotropy = 8;
  return _atlas;
}
const uvOf = (r) => { const p = 1.5; return [(r[0] + p) / SW, 1 - (r[1] + r[3] - p) / S, (r[2] - 2 * p) / SW, (r[3] - 2 * p) / S]; };

/* ---------- Materialien ---------- */
export function patch(mat, key = '') {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMat;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vMat.z * 1.35;');
  };
  mat.customProgramCacheKey = () => 'kit' + key; return mat;
}
let _solid, _glass;
export const solidMat = () => _solid ||= patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas() }));
export const glassMat = () => _glass ||= patch(new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas(), transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }), 'g');

/* ---------- Grundformen ---------- */
export function chamferBox(w, h, d, b = 0.04) {
  b = Math.min(b, w * 0.45, h * 0.45, d * 0.45); const X = w / 2, Y = h / 2, Z = d / 2, pos = [], idx = [];
  const poly = (...v) => { const n = pos.length / 3; for (const p of v) pos.push(...p); for (let i = 2; i < v.length; i++) idx.push(n, n + i - 1, n + i); };
  const H = [X, Y, Z];
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const s of [1, -1]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const p = [0, 0, 0]; p[a] = s * H[a]; p[u] = i * (H[u] - b); p[v] = j * (H[v] - b); return p; }); poly(...(s > 0 ? q : q.reverse())); }
    for (const s of [1, -1]) for (const t of [1, -1]) { const P = (e, k) => { const p = [0, 0, 0]; p[a] = e * (H[a] - b); if (k) { p[u] = s * H[u]; p[v] = t * (H[v] - b); } else { p[u] = s * (H[u] - b); p[v] = t * H[v]; } return p; }; const q = [P(-1, 1), P(1, 1), P(1, 0), P(-1, 0)]; poly(...(s * t > 0 ? q.reverse() : q)); } }
  for (const i of [1, -1]) for (const j of [1, -1]) for (const k of [1, -1]) { const q = [[i * X, j * (Y - b), k * (Z - b)], [i * (X - b), j * Y, k * (Z - b)], [i * (X - b), j * (Y - b), k * Z]]; poly(...(i * j * k > 0 ? q : q.reverse())); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2).fill(0.5), 2)); return g;
}
export const curve = (pts, closed = false) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal');

const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _c = new THREE.Color();
export class Geo {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.idx = []; this.bone = []; this.b = 0; this.stack = []; this.base = new THREE.Matrix4(); }
  /** Alle folgenden Teile zusätzlich transformieren */
  push(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) { this.stack.push(this.base.clone()); _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(s, s, s)); this.base.multiply(_m); return this; }
  pop() { this.base = this.stack.pop(); return this; }
  setBone(i) { this.b = i; return this; }
  /** o: {r:[x,y,z], s:[..]|n, m:Materialname, uv:REG-Name, c2:Farbe unten (Verlauf)} */
  add(g, x, y, z, color, o = {}) {
    const r = o.r || [0, 0, 0], s = o.s == null ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(...s)); _m.premultiply(this.base); _n3.getNormalMatrix(_m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, VC = o.vc ? g.attributes.color : null, off = this.pos.length / 3, mt = MATS[o.m || 'paint'], glow = o.glow ?? mt[2], R = uvOf(REG[o.uv || 'white']);
    _c.set(color || '#fff'); const a = [_c.r, _c.g, _c.b]; let b = a; if (o.c2) { _c.set(o.c2); b = [_c.r, _c.g, _c.b]; }
    let y0 = 0, y1 = 1; if (o.c2) { g.computeBoundingBox(); y0 = g.boundingBox.min.y; y1 = g.boundingBox.max.y; }
    const flip = _m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      const k = o.c2 ? (P.getY(i) - y0) / (y1 - y0) : 1;
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); this.nor.push(_v.x, _v.y, _v.z);
      const u = o.uv ? U.getX(i) : 0.5, v = o.uv ? U.getY(i) : 0.5; this.uv.push(R[0] + u * R[2], R[1] + v * R[3]);
      if (VC) this.col.push(a[0] * VC.getX(i), a[1] * VC.getY(i), a[2] * VC.getZ(i)); else this.col.push(b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k, b[2] + (a[2] - b[2]) * k); this.mat.push(mt[0], mt[1], glow); this.bone.push(this.b);
    }
    const I = g.index, n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const p = I ? I.getX(i) : i, q = I ? I.getX(i + 1) : i + 1, t = I ? I.getX(i + 2) : i + 2; flip ? this.idx.push(off + p, off + t, off + q) : this.idx.push(off + p, off + q, off + t); }
    g.dispose(); return this;
  }
  // y ist jeweils die UNTERKANTE
  box(w, h, d, x, y, z, c, o = {}) { return this.add(chamferBox(w, h, d, o.b ?? 0.035), x, y + h / 2, z, c, o); }
  cyl(rt, rb, h, x, y, z, c, o = {}) { return this.add(new THREE.CylinderGeometry(rt, rb, h, o.seg || 14, 1, !!o.open, o.a0 || 0, o.a1 || Math.PI * 2), x, y + h / 2, z, c, o); }
  ball(r, x, y, z, c, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg || 12, o.segV || 8), x, y, z, c, o); }
  ico(r, x, y, z, c, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.d ?? 1), x, y, z, c, o); }
  tor(r, t, x, y, z, c, o = {}) { return this.add(new THREE.TorusGeometry(r, t, o.segT || 6, o.seg || 18, o.arc || Math.PI * 2), x, y, z, c, { ...o, r: o.r || [Math.PI / 2, 0, 0] }); }
  lathe(pts, x, y, z, c, o = {}) { return this.add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), o.seg || 18), x, y, z, c, o); }
  tube(pts, r, c, o = {}) { return this.add(new THREE.TubeGeometry(curve(pts, o.closed), o.n || pts.length * 4, r, o.seg || 7, !!o.closed), 0, 0, 0, c, o); }
  cap(r, len, x, y, z, c, o = {}) { return this.add(new THREE.CapsuleGeometry(r, len, o.k || 3, o.seg || 9), x, y, z, c, o); }
  /** Stab von a nach b */
  rod(a, b, r, c, o = {}) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q), mid = A.add(B).multiplyScalar(0.5); return this.add(o.square ? chamferBox(r * 2, L, r * 2, r * 0.3) : new THREE.CylinderGeometry(o.r2 ?? r, r, L, o.seg || 8), mid.x, mid.y, mid.z, c, { ...o, r: [e.x, e.y, e.z] }); }
  /** Schild; Mitte x,y,z, Vorderseite +z */
  label(reg, w, h, x, y, z, o = {}) { return this.add(new THREE.PlaneGeometry(w, h), x, y, z, o.c || '#fff', { m: 'paint', ...o, uv: reg }); }
  disc(reg, r, x, y, z, o = {}) { return this.add(new THREE.CircleGeometry(r, 20), x, y, z, o.c || '#fff', { m: 'paint', ...o, uv: reg }); }
  build({ ao = 0.45, aoH = 0.6, skin = false } = {}) {
    const n = this.pos.length / 3;
    if (ao) for (let i = 0; i < n; i++) { if (this.mat[i * 3 + 2] > 0.5) continue; const y = Math.min(1, Math.max(0, this.pos[i * 3 + 1] / aoH)), k = (1 - ao * (1 - y) * (1 - y)) * (this.nor[i * 3 + 1] < -0.6 ? 0.72 : 1); for (let j = 0; j < 3; j++) this.col[i * 3 + j] *= k; }
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(this.mat.map((v) => Math.round(Math.min(1, v) * 255))), 3, true));
    if (skin) { const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = this.bone[i]; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

/** Wachsendes InstancedMesh ohne Frustum-Culling */
export class Inst {
  constructor(parent, geo, mat, { cap = 16, color = false, cast = true, recv = true, order = 0 } = {}) { Object.assign(this, { parent, geo, mat, color, cast, recv, order }); this.mesh = null; this.make(cap); }
  make(cap) {
    const old = this.mesh, m = new THREE.InstancedMesh(this.geo, this.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = this.cast; m.receiveShadow = this.recv; m.renderOrder = this.order;
    if (this.color) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.count = 0; m.visible = false; m.matrixAutoUpdate = false; m.raycast = () => {};
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); if (this.color) m.instanceColor.array.set(old.instanceColor.array); m.count = old.count; m.visible = old.visible; this.parent.remove(old); old.dispose(); }
    this.cap = cap; this.mesh = m; this.parent.add(m); m.instanceMatrix.needsUpdate = true;
  }
  need(n) { if (n > this.cap) { let c = this.cap; while (c < n) c *= 2; this.make(c); } }
  setCount(n) { this.need(n); this.mesh.count = n; this.mesh.visible = n > 0; }
  set(i, m) { m.toArray(this.mesh.instanceMatrix.array, i * 16); }
  rgb(i, r, g, b) { const a = this.mesh.instanceColor.array; a[i * 3] = r; a[i * 3 + 1] = g; a[i * 3 + 2] = b; }
  flush() { this.mesh.instanceMatrix.needsUpdate = true; if (this.color) this.mesh.instanceColor.needsUpdate = true; }
  dispose() { this.parent.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); }
}
/** Hüllgeometrie mit geglätteten Normalen für Umrisse */
export function hull(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, map = new Map(), keys = [];
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`; keys.push(k); const e = map.get(k) || [0, 0, 0]; e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); map.set(k, e); }
  const a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const e = map.get(keys[i]), l = Math.hypot(...e) || 1; a.set([e[0] / l, e[1] / l, e[2] / l], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', p); g.setAttribute('normal', new THREE.BufferAttribute(a, 3)); g.setIndex(geo.index); return g;
}
/** Fernmodell: Vertices auf ein Raster zusammenziehen, entartete Dreiecke verwerfen. Harte Kanten, Farben und Schilder bleiben. */
export function decimate(geo, cell = 0.1) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color, M = geo.attributes.aMat, I = geo.index, cells = new Map(), verts = new Map(), vi = new Uint32Array(P.count), pc = [], out = { p: [], n: [], u: [], c: [], m: [] }, own = [];
  for (let i = 0; i < P.count; i++) {
    const ck = `${Math.round(P.getX(i) / cell)},${Math.round(P.getY(i) / cell)},${Math.round(P.getZ(i) / cell)}`; let c = cells.get(ck); if (c === undefined) { c = pc.length; cells.set(ck, c); pc.push([0, 0, 0, 0]); } const q = pc[c]; q[0] += P.getX(i); q[1] += P.getY(i); q[2] += P.getZ(i); q[3]++;
    const x = N.getX(i), y = N.getY(i), z = N.getZ(i), a = Math.abs(x), b = Math.abs(y), d = Math.abs(z), ax = a > b && a > d ? (x > 0 ? 0 : 1) : b > d ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5, tx = U.getX(i) > 0.016 || U.getY(i) < 0.985, k = `${c}|${ax}|${C.getX(i) * 5 | 0},${C.getY(i) * 5 | 0},${C.getZ(i) * 5 | 0}|${tx ? `${U.getX(i) * 60 | 0},${U.getY(i) * 60 | 0}` : ''}`;
    let v = verts.get(k); if (v === undefined) { v = own.length; verts.set(k, v); own.push(c); out.n.push(0, 0, 0); out.u.push(U.getX(i), U.getY(i)); out.c.push(C.getX(i), C.getY(i), C.getZ(i)); out.m.push(M.array[i * 3], M.array[i * 3 + 1], M.array[i * 3 + 2]); } vi[i] = v; out.n[v * 3] += x; out.n[v * 3 + 1] += y; out.n[v * 3 + 2] += z;
  }
  const idx = [], seen = new Set(); for (let i = 0; i < I.count; i += 3) { const a = vi[I.getX(i)], b = vi[I.getX(i + 1)], c = vi[I.getX(i + 2)], x = own[a], y = own[b], z = own[c]; if (x === y || y === z || x === z) continue; const m = Math.min(x, y, z), k = x === m ? `${x},${y},${z}` : y === m ? `${y},${z},${x}` : `${z},${x},${y}`; if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
  for (let v = 0; v < own.length; v++) { const q = pc[own[v]]; out.p.push(q[0] / q[3], q[1] / q[3], q[2] / q[3]); const l = Math.hypot(out.n[v * 3], out.n[v * 3 + 1], out.n[v * 3 + 2]) || 1; for (let j = 0; j < 3; j++) out.n[v * 3 + j] /= l; }
  const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(out.p, 3)); g.setAttribute('normal', f(out.n, 3)); g.setAttribute('uv', f(out.u, 2)); g.setAttribute('color', f(out.c, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(out.m), 3, true)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** [[geo,Matrix4|null],..] zu einer Geometrie verschmelzen */
export function mergeGeos(list) {
  let n = 0, ni = 0; for (const [g] of list) { n += g.attributes.position.count; ni += g.index.count; } const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), K = new Float32Array(n * 3), A = new Uint8Array(n * 3), I = new Uint32Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let o = 0, q = 0;
  for (const [g, m] of list) { const a = g.attributes, c = a.position.count; if (m) nm.getNormalMatrix(m); for (let i = 0; i < c; i++) { v.fromBufferAttribute(a.position, i); if (m) v.applyMatrix4(m); v.toArray(P, (o + i) * 3); v.fromBufferAttribute(a.normal, i); if (m) v.applyMatrix3(nm).normalize(); v.toArray(N, (o + i) * 3); } U.set(a.uv.array, o * 2); K.set(a.color.array, o * 3); A.set(a.aMat.array, o * 3); for (let i = 0; i < g.index.count; i++) I[q++] = g.index.getX(i) + o; o += c; }
  const r = new THREE.BufferGeometry(), f = (a, k, z) => new THREE.BufferAttribute(a, k, z); r.setAttribute('position', f(P, 3)); r.setAttribute('normal', f(N, 3)); r.setAttribute('uv', f(U, 2)); r.setAttribute('color', f(K, 3)); r.setAttribute('aMat', f(A, 3, true)); r.setIndex(f(I, 1)); return r;
}
const _lod = new WeakMap();
export const lodGeo = (geo, cell) => { let g = _lod.get(geo); if (!g) { g = decimate(geo, cell); _lod.set(geo, g); } return g; };
export function each(c, fn) { if (!c) return; if (Array.isArray(c)) { for (let i = 0; i < c.length; i++) fn(c[i]); } else if (typeof c.values === 'function') { for (const v of c.values()) fn(v); } else for (const k in c) fn(c[k]); }
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const lerpAngle = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
