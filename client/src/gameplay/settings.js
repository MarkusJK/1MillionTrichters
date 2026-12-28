// Einstellungen, überleben im localStorage (falls erlaubt).
const KEY = '1mt.settings';
export const DEFAULTS = {
  sens: 1,          // Mausempfindlichkeit 0.2..3
  fov: 75,          // 60..100
  quality: 'mid',   // low | mid | high
  master: 0.8, music: 0.5, sfx: 0.8, voice: 0.9,
  bob: 1,           // Kopfwackeln 0..1
  kater: 1,         // Kater-Wabern 0..1
  invertY: false,
};
const LIMITS = { sens: [0.2, 3], fov: [60, 100], master: [0, 1], music: [0, 1], sfx: [0, 1], voice: [0, 1], bob: [0, 1], kater: [0, 1] };
export function sanitize(k, v) {
  if (!(k in DEFAULTS)) return undefined;
  if (k === 'quality') return ['low', 'mid', 'high'].includes(v) ? v : DEFAULTS.quality;
  if (k === 'invertY') return !!v;
  v = Number(v); if (!Number.isFinite(v)) return DEFAULTS[k];
  return Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], v));
}
export const readLocal = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const writeLocal = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privat oder voll */ } };
export function loadSettings() {
  const out = { ...DEFAULTS };
  try { const o = JSON.parse(readLocal(KEY) || '{}'); for (const k in o) { const v = sanitize(k, o[k]); if (v !== undefined) out[k] = v; } } catch { /* kaputt → Standard */ }
  return out;
}
export const saveSettings = (s) => writeLocal(KEY, JSON.stringify(s));
