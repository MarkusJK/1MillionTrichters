// Trichter-Minispiel als reine Zustandsmaschine (kein DOM, kein Three).
// Halten → Druck steigt, loslassen → sinkt. In der Zone läuft es, darüber schäumt es.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const FLOW = 3.0;        // Sekunden bei vollem Durchfluss und handTime 1 (plus Anlauf ≈ 3,3 s)
const RISE = 0.74, FALL = 0.64, SMOOTH = 0.05;
const HALF = 0.135;       // halbe Zonenbreite bei handFoam 1
const FOAM_FILL = 0.4;    // s über der Zone bis es überschäumt
const STALL = 0.45;       // s Stillstand nach dem Schäumen (× handTime)

export function createFunnel({ handTime = 1, handFoam = 1, rng = Math.random } = {}) {
  const ht = Math.max(0.03, handTime);
  // Je schneller der Trichter, desto mehr hilft er: Druck startet hoch und rastet beim Halten in der Zone ein.
  const assist = clamp((0.65 - ht) / 0.45, 0, 1);
  const half = clamp(HALF * handFoam, 0.06, 0.34);
  const hi = 0.93 - half, lo = Math.min(hi, 0.36 + half);
  let center = clamp(0.62, lo, hi), target = center, drift = 0, nextTurn = 0.7 + rng() * 0.6, vel = 0;
  const f = {
    pressure: 0, zone: [0, 0], progress: 0, time: 0, foam: 0, stall: 0, foamed: 0, clean: true, done: false, inZone: false,
    update(dt, { hold = false } = {}) {
      // Feste Teilschritte: gleiches Ergebnis bei 30 und 144 fps.
      let left = Math.min(dt, 0.25);
      while (left > 1e-9 && !f.done) { const h = Math.min(left, 1 / 120); step(h, hold); left -= h; }
      return f;
    },
  };
  f.pressure = assist * (center - half * 0.6);
  setZone();
  function setZone() { f.zone[0] = center - half; f.zone[1] = center + half; }
  function step(dt, hold) {
    f.time += dt;
    nextTurn -= dt;
    if (nextTurn <= 0) { nextTurn = 0.7 + rng() * 0.9; target = lo + rng() * (hi - lo); }
    drift += ((target - center) * 1.6 - drift) * Math.min(1, dt * 5);
    center = clamp(center + clamp(drift, -0.22, 0.22) * (1 - assist) * dt, lo, hi);
    setZone();
    const [a, b] = f.zone;
    let want = hold ? RISE : -FALL;
    if (hold && f.pressure < a) want *= 2;                      // flott in die Zone
    vel += (want - vel) * Math.min(1, dt / SMOOTH);
    if (f.stall > 0) { f.stall -= dt; vel = Math.min(vel, -0.5); }
    f.pressure += vel * dt;
    if (assist > 0 && hold && f.pressure > center) { f.pressure += (center - f.pressure) * assist * Math.min(1, dt * 40); if (assist >= 1) vel = Math.min(vel, 0); }
    if (f.pressure <= 0) { f.pressure = 0; vel = Math.max(0, vel); }
    if (f.pressure >= 1) { f.pressure = 1; vel = Math.min(0, vel); }
    const p = f.pressure;
    f.inZone = p >= a && p <= b;
    if (f.stall > 0) { f.foam = clamp(f.stall / (STALL * ht), 0, 1); return; }
    if (p > b) {
      f.foam += dt / FOAM_FILL;
      if (f.foam >= 1) { f.foam = 1; f.stall = STALL * ht; f.foamed++; f.clean = false; return; }
    } else f.foam = Math.max(0, f.foam - dt / 0.5);
    const flow = p > b ? 0.35 : p >= a ? 1 : 0.1 + 0.6 * (p / a) ** 2;
    f.progress = Math.min(1, f.progress + (flow * dt) / (FLOW * ht));
    if (f.progress >= 1) f.done = true;
  }
  return f;
}
export const timeBonus = (time, handTime) => clamp((4 * handTime) / Math.max(time, 0.001), 0.5, 2);
