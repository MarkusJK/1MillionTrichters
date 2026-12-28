// Alle Effekte synthetisiert. Rezept: (kit, t, out, o) => Dauer in Sekunden.
const R = Math.random;
export function makeKit(ctx) {
  const len = ctx.sampleRate * 2, noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate), d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = R() * 2 - 1;
  const env = (t, out, a, peak, dur) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01));
    g.connect(out); return g;
  };
  return {
    ctx, noiseBuf, env,
    tone(t, out, { f, f2, type = 'sine', v = 0.3, a = 0.004, d = 0.2, lp }) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
      let dest = env(t, out, a, v, d);
      if (lp) { const b = ctx.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lp; b.connect(dest); dest = b; }
      o.connect(dest); o.start(t); o.stop(t + d + 0.03); return o;
    },
    noise(t, out, { type = 'bandpass', f = 1000, f2, q = 1, v = 0.3, a = 0.003, d = 0.2 }) {
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const b = ctx.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t);
      if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d);
      s.connect(b); b.connect(env(t, out, a, v, d)); s.start(t, R() * 1.5); s.stop(t + d + 0.03); return s;
    },
  };
}
const glug = (k, t, out, v = 0.3, p = 1) => {
  k.tone(t, out, { f: 190 * p * (0.9 + R() * 0.25), f2: 430 * p, v, d: 0.085, a: 0.012 });
  k.noise(t + 0.03, out, { f: 700 * p, f2: 1500, q: 3, v: v * 0.25, d: 0.06 });
};
const jingle = (k, t, out, notes, o) => notes.forEach(([f, at, d]) => {
  k.tone(t + at, out, { f, type: 'triangle', v: 0.22, d, ...o });
  k.tone(t + at, out, { f: f * 2.003, v: 0.07, d: d * 0.7 });
});
const horn = (k, t, out, f, d, v) => {
  for (const [m, w] of [[1, 1], [1.26, 0.7], [1.5, 0.6]]) k.tone(t, out, { f: f * m, f2: f * m * 0.985, type: 'sawtooth', lp: 900, v: v * w, a: 0.09, d });
};
export const SFX = {
  pick: (k, t, o) => { const p = 0.92 + R() * 0.2; k.tone(t, o, { f: 1450 * p, f2: 900 * p, type: 'triangle', v: 0.16, d: 0.06 }); k.noise(t, o, { f: 3200, q: 4, v: 0.18, d: 0.05 }); return 0.1; },
  open: (k, t, o) => { k.noise(t, o, { f: 2400, q: 2, v: 0.5, d: 0.03 }); k.tone(t, o, { f: 900, f2: 300, type: 'square', v: 0.1, d: 0.03 }); k.noise(t + 0.03, o, { type: 'highpass', f: 6500, f2: 2600, v: 0.32, a: 0.01, d: 0.42 }); return 0.5; },
  nebelhorn: (k, t, o) => { horn(k, t, o, 98, 1.5, 0.3); return 1.6; },
  gulp: (k, t, o) => { glug(k, t, o); return 0.12; },
  foam: (k, t, o) => { k.noise(t, o, { f: 900, f2: 4200, q: 0.8, v: 0.38, a: 0.04, d: 0.5 }); for (let i = 0; i < 7; i++) k.tone(t + R() * 0.35, o, { f: 260 + R() * 500, f2: 900, v: 0.07, d: 0.05 }); k.tone(t, o, { f: 240, f2: 90, type: 'sawtooth', lp: 700, v: 0.14, d: 0.3 }); return 0.6; },
  done: (k, t, o) => { jingle(k, t, o, [[523, 0, 0.12], [784, 0.08, 0.28]]); k.tone(t + 0.02, o, { f: 150, f2: 85, type: 'sawtooth', lp: 480, v: 0.24, a: 0.03, d: 0.38 }); return 0.5; },
  record: (k, t, o) => { jingle(k, t, o, [[523, 0, 0.14], [659, 0.1, 0.14], [784, 0.2, 0.14], [1047, 0.3, 0.55], [784, 0.3, 0.5], [1319, 0.46, 0.6]], { v: 0.2 }); k.noise(t + 0.3, o, { type: 'highpass', f: 7000, v: 0.1, d: 0.5 }); return 1.1; },
  coins: (k, t, o) => { for (let i = 0; i < 4; i++) { const f = 2300 + R() * 1500; k.tone(t + i * 0.05, o, { f, v: 0.1, d: 0.16 }); k.tone(t + i * 0.05, o, { f: f * 1.51, v: 0.05, d: 0.1 }); } return 0.4; },
  buy: (k, t, o) => { k.noise(t, o, { f: 1800, q: 1, v: 0.35, d: 0.035 }); jingle(k, t + 0.04, o, [[659, 0, 0.1], [988, 0.07, 0.3]]); return 0.45; },
  build: (k, t, o) => { k.tone(t, o, { f: 170, f2: 70, v: 0.45, d: 0.13 }); k.noise(t, o, { f: 1300, q: 1.5, v: 0.3, d: 0.05 }); k.noise(t + 0.1, o, { f: 1900, q: 2, v: 0.2, d: 0.04 }); return 0.25; },
  remove: (k, t, o) => { k.noise(t, o, { f: 1800, f2: 350, q: 1.2, v: 0.35, d: 0.22 }); k.tone(t + 0.05, o, { f: 230, f2: 90, type: 'triangle', v: 0.25, d: 0.2 }); return 0.3; },
  rotate: (k, t, o) => { k.noise(t, o, { f: 2600, q: 5, v: 0.25, d: 0.03 }); return 0.05; },
  splash: (k, t, o) => { k.noise(t, o, { type: 'lowpass', f: 2600, f2: 300, v: 0.6, a: 0.01, d: 0.7 }); k.noise(t + 0.09, o, { f: 3500, f2: 1200, q: 0.6, v: 0.22, a: 0.05, d: 0.6 }); for (let i = 0; i < 6; i++) k.tone(t + 0.2 + R() * 0.5, o, { f: 400 + R() * 500, f2: 1100, v: 0.05, d: 0.05 }); return 1; },
  swim: (k, t, o) => { k.noise(t, o, { type: 'lowpass', f: 700, f2: 1500, v: 0.16, a: 0.12, d: 0.4 }); return 0.45; },
  step: (k, t, o) => { k.tone(t, o, { f: 115 + R() * 25, f2: 62, v: 0.2, d: 0.08 }); k.noise(t, o, { f: 520 + R() * 260, q: 1.4, v: 0.11, d: 0.05 }); return 0.1; },
  jump: (k, t, o) => { k.noise(t, o, { f: 500, f2: 1100, q: 1, v: 0.12, a: 0.02, d: 0.14 }); return 0.2; },
  swing: (k, t, o) => { k.noise(t, o, { f: 700, f2: 2100, q: 1.5, v: 0.13, a: 0.04, d: 0.14 }); return 0.2; },
  suck: (k, t, o) => { k.noise(t, o, { f: 500, f2: 1900, q: 3, v: 0.2, a: 0.03, d: 0.14 }); k.tone(t + 0.1, o, { f: 300, f2: 850, v: 0.15, d: 0.05 }); return 0.2; },
  error: (k, t, o) => { k.tone(t, o, { f: 185, type: 'square', lp: 900, v: 0.14, d: 0.09 }); k.tone(t + 0.11, o, { f: 139, type: 'square', lp: 900, v: 0.16, d: 0.17 }); return 0.3; },
  click: (k, t, o) => { k.noise(t, o, { f: 2100, q: 3, v: 0.22, d: 0.025 }); k.tone(t, o, { f: 420, f2: 260, type: 'triangle', v: 0.1, d: 0.04 }); return 0.05; },
  hover: (k, t, o) => { k.noise(t, o, { f: 3200, q: 5, v: 0.06, d: 0.018 }); return 0.03; },
  toast: (k, t, o) => { k.tone(t, o, { f: 880, type: 'triangle', v: 0.1, d: 0.12 }); return 0.15; },
  ping: (k, t, o) => { jingle(k, t, o, [[1175, 0, 0.18], [1568, 0.12, 0.3]], { v: 0.13 }); return 0.45; },
  horn: (k, t, o) => { horn(k, t, o, 131, 0.8, 0.2); horn(k, t + 0.95, o, 131, 1.9, 0.22); return 3; },
  siren: (k, t, o) => { for (let i = 0; i < 6; i++) k.tone(t + i * 0.55, o, { f: i % 2 ? 440 : 587, type: 'square', lp: 850, v: 0.075, a: 0.03, d: 0.54 }); return 3.4; },
  event: (k, t, o) => { k.tone(t, o, { f: 1480, type: 'triangle', v: 0.2, d: 0.9 }); k.tone(t, o, { f: 3960, v: 0.07, d: 0.5 }); k.tone(t + 0.28, o, { f: 1480, type: 'triangle', v: 0.2, d: 1.1 }); k.tone(t + 0.28, o, { f: 3960, v: 0.07, d: 0.6 }); return 1.5; },
  harpoon: (k, t, o) => { k.noise(t, o, { type: 'lowpass', f: 1800, f2: 260, v: 0.55, d: 0.13 }); k.tone(t, o, { f: 210, f2: 62, v: 0.4, d: 0.14 }); k.noise(t + 0.05, o, { f: 1500, f2: 4200, q: 2.2, v: 0.2, a: 0.05, d: 0.42 }); k.tone(t + 0.02, o, { f: 340, f2: 190, type: 'triangle', v: 0.13, d: 0.3 }); return 0.55; },
  net: (k, t, o) => { k.noise(t, o, { type: 'lowpass', f: 2200, f2: 400, v: 0.34, a: 0.02, d: 0.45 }); for (let i = 0; i < 6; i++) k.noise(t + 0.12 + i * 0.075, o, { f: 1700 + i * 130, q: 6, v: 0.24, d: 0.035 }); for (let i = 0; i < 5; i++) { const f = 1100 + R() * 800; k.tone(t + 0.3 + R() * 0.35, o, { f, f2: f * 0.7, type: 'triangle', v: 0.12, d: 0.07 }); } return 0.85; },
  upgrade: (k, t, o) => { for (let i = 0; i < 4; i++) k.noise(t + i * 0.065, o, { f: 2400 + i * 260, q: 5, v: 0.3, d: 0.03 }); k.tone(t + 0.3, o, { f: 130, f2: 66, v: 0.4, d: 0.15 }); jingle(k, t + 0.32, o, [[392, 0, 0.12], [587, 0.08, 0.12], [784, 0.16, 0.42]]); k.noise(t + 0.5, o, { type: 'highpass', f: 5200, f2: 2600, v: 0.12, a: 0.03, d: 0.35 }); return 0.95; },
  orderDone: (k, t, o) => { horn(k, t, o, 196, 0.16, 0.14); horn(k, t + 0.22, o, 262, 0.5, 0.16); jingle(k, t + 0.3, o, [[1047, 0, 0.16], [1319, 0.1, 0.16], [1568, 0.2, 0.5]], { v: 0.13 }); for (let i = 0; i < 5; i++) k.tone(t + 0.55 + i * 0.05, o, { f: 2300 + R() * 1500, v: 0.07, d: 0.15 }); return 1.1; },
  orderFail: (k, t, o) => { horn(k, t, o, 165, 0.32, 0.14); horn(k, t + 0.36, o, 123, 0.75, 0.15); return 1.15; },
  gulp2: (k, t, o) => { glug(k, t, o, 0.3, 0.82); glug(k, t + 0.045, o, 0.26, 1.24); return 0.17; },
  net2: (k, t, o) => { k.noise(t, o, { f: 480, f2: 1900, q: 1.1, v: 0.3, a: 0.05, d: 0.2 }); k.noise(t + 0.13, o, { f: 2600, q: 5, v: 0.13, d: 0.05 }); return 0.3; },
  mega: (k, t, o) => { k.noise(t, o, { f: 1500, q: 2, v: 0.15, d: 0.07 }); k.tone(t + 0.05, o, { f: 1900, f2: 2500, v: 0.05, a: 0.05, d: 0.22 }); return 0.3; },
  gun: (k, t, o) => { k.noise(t, o, { type: 'highpass', f: 3800, f2: 1300, v: 0.24, d: 0.1 }); k.tone(t, o, { f: 640 + R() * 80, f2: 190, v: 0.26, d: 0.09 }); return 0.13; },
  splat: (k, t, o) => { k.noise(t, o, { type: 'lowpass', f: 1900, f2: 420, v: 0.32, d: 0.11 }); glug(k, t + 0.05, o, 0.2, 1.3); return 0.2; },
  buoy: (k, t, o) => { k.noise(t, o, { f: 600, f2: 1500, q: 1.3, v: 0.16, a: 0.05, d: 0.25 }); k.tone(t + 0.28, o, { f: 118, f2: 172, type: 'triangle', v: 0.3, a: 0.04, d: 0.75 }); k.tone(t + 0.28, o, { f: 236, f2: 350, v: 0.12, a: 0.1, d: 0.7 }); return 1.1; },
  drone: (k, t, o) => { k.tone(t, o, { f: 130, f2: 390, type: 'sawtooth', lp: 1400, v: 0.13, a: 0.1, d: 0.5 }); jingle(k, t + 0.38, o, [[1319, 0, 0.09], [1760, 0.09, 0.16]], { v: 0.08 }); return 0.75; },
  drop: (k, t, o) => { k.tone(t, o, { f: 210, f2: 95, v: 0.3, d: 0.09 }); k.noise(t, o, { f: 900, q: 1.5, v: 0.18, d: 0.05 }); k.tone(t + 0.1, o, { f: 260, f2: 130, v: 0.12, d: 0.06 }); return 0.2; },
  tool: (k, t, o) => { k.noise(t, o, { f: 1700, q: 3, v: 0.15, d: 0.03 }); k.tone(t + 0.02, o, { f: 520, f2: 700, type: 'triangle', v: 0.07, d: 0.05 }); return 0.09; },
  kiosk: (k, t, o) => { for (const at of [0, 0.16]) { k.tone(t + at, o, { f: 2093, v: 0.15, d: 0.7 }); k.tone(t + at, o, { f: 5620, v: 0.05, d: 0.35 }); } k.noise(t + 0.02, o, { f: 380, q: 1, v: 0.12, d: 0.16 }); return 0.95; },
  purchase: (k, t, o) => { k.noise(t, o, { f: 1500, q: 1.5, v: 0.3, d: 0.035 }); k.tone(t + 0.05, o, { f: 2637, v: 0.17, d: 0.55 }); k.tone(t + 0.05, o, { f: 3951, v: 0.08, d: 0.4 }); k.noise(t + 0.12, o, { type: 'lowpass', f: 520, v: 0.32, a: 0.02, d: 0.13 }); for (let i = 0; i < 4; i++) k.tone(t + 0.22 + i * 0.045, o, { f: 2100 + R() * 1400, v: 0.06, d: 0.11 }); return 0.75; },
  thirst: (k, t, o) => { jingle(k, t, o, [[587, 0, 0.16], [784, 0.13, 0.16], [698, 0.26, 0.4]], { v: 0.17 }); glug(k, t + 0.5, o, 0.24, 0.9); glug(k, t + 0.63, o, 0.24, 1.05); glug(k, t + 0.76, o, 0.24, 1.2); return 1; },
  ponton: (k, t, o) => { k.tone(t, o, { f: 95, f2: 42, v: 0.5, d: 0.28 }); k.noise(t + 0.02, o, { type: 'lowpass', f: 3000, f2: 260, v: 0.55, a: 0.02, d: 0.95 }); k.noise(t + 0.2, o, { f: 3800, f2: 1300, q: 0.6, v: 0.18, a: 0.08, d: 0.7 }); for (const at of [0.55, 0.72]) { k.tone(t + at, o, { f: 165, f2: 80, v: 0.26, d: 0.1 }); k.noise(t + at, o, { f: 1100, q: 2, v: 0.16, d: 0.05 }); } for (let i = 0; i < 5; i++) k.tone(t + 0.4 + R() * 0.8, o, { f: 350 + R() * 400, f2: 1000, v: 0.05, d: 0.05 }); return 1.4; },
  basket: (k, t, o) => { for (let i = 0; i < 6; i++) { const at = i * 0.05 + R() * 0.02, f = 900 + R() * 900; k.tone(t + at, o, { f, f2: f * 0.8, type: 'triangle', v: 0.14, d: 0.07 }); k.tone(t + at, o, { f: f * 2.76, v: 0.05, d: 0.05 }); k.noise(t + at, o, { f: 2800, q: 4, v: 0.13, d: 0.03 }); } k.tone(t + 0.3, o, { f: 190, f2: 110, v: 0.2, d: 0.09 }); return 0.5; },
  tier: (k, t, o) => { k.noise(t, o, { f: 1700, f2: 500, q: 1.3, v: 0.26, d: 0.14 }); for (let i = 0; i < 3; i++) k.noise(t + 0.16 + i * 0.07, o, { f: 2600 + i * 350, q: 5, v: 0.26, d: 0.03 }); k.tone(t + 0.4, o, { f: 115, f2: 52, v: 0.48, d: 0.2 }); jingle(k, t + 0.42, o, [[523, 0, 0.12], [784, 0.08, 0.12], [1047, 0.16, 0.5]]); k.noise(t + 0.55, o, { type: 'highpass', f: 5600, f2: 2400, v: 0.13, a: 0.03, d: 0.4 }); return 1.1; },
  pop: (k, t, o) => { const f = 320 + R() * 160; k.tone(t, o, { f, f2: f * 2.6, v: 0.26, d: 0.06 }); return 0.08; },
  fishjump: (k, t, o) => { k.noise(t, o, { f: 900, f2: 2400, q: 0.8, v: 0.12, a: 0.03, d: 0.13 }); k.tone(t + 0.42, o, { f: 230, f2: 95, v: 0.22, d: 0.1 }); k.noise(t + 0.42, o, { type: 'lowpass', f: 2400, f2: 400, v: 0.32, a: 0.008, d: 0.32 }); for (let i = 0; i < 4; i++) bubble(k, t + 0.55 + R() * 0.3, o, 0.05); return 1; },
  chest: (k, t, o) => { for (let i = 0; i < 9; i++) k.tone(t + i * 0.055, o, { f: 190 + i * 14 + R() * 30, type: 'sawtooth', lp: 750, v: 0.07, a: 0.01, d: 0.05 }); k.tone(t + 0.55, o, { f: 120, f2: 62, v: 0.36, d: 0.15 }); jingle(k, t + 0.62, o, [[784, 0, 0.12], [988, 0.09, 0.12], [1175, 0.18, 0.12], [1568, 0.27, 0.6]], { v: 0.13 }); for (let i = 0; i < 6; i++) k.tone(t + 0.8 + R() * 0.5, o, { f: 2300 + R() * 1500, v: 0.05, d: 0.14 }); return 1.7; },
  bubbles: (k, t, o) => { for (let i = 0; i < 9; i++) bubble(k, t + i * 0.06 + R() * 0.05, o, 0.13); return 0.8; },
  gull: (k, t, o) => { gull(k, t, o); return 1.6; },
  ladder: (k, t, o) => { const f = 480 + R() * 120; k.tone(t, o, { f, v: 0.12, d: 0.16 }); k.tone(t, o, { f: f * 2.7, v: 0.05, d: 0.09 }); k.tone(t, o, { f: 140, f2: 80, v: 0.16, d: 0.07 }); return 0.2; },
  win: (k, t, o) => { jingle(k, t, o, [[523, 0, 0.2], [523, 0.18, 0.2], [523, 0.36, 0.2], [698, 0.54, 0.5], [659, 1.0, 0.2], [698, 1.18, 0.2], [784, 1.36, 0.9], [1047, 1.36, 1.4]], { v: 0.18 }); horn(k, t + 1.36, o, 131, 1.8, 0.12); return 3.3; },
};
// Gängige Zweitnamen, damit Aufrufer nicht raten müssen.
export const ALIAS = { kescher: 'net2', swish: 'net2', korb: 'basket', put: 'basket', tierUp: 'tier', deck: 'ponton', plop: 'pop', megafon: 'mega', megaphone: 'mega', pistole: 'gun', shoot: 'gun', boje: 'buoy', drohne: 'drone', shop: 'kiosk', shopBuy: 'purchase', ablegen: 'drop', select: 'tool', haul: 'net', harpune: 'harpoon', mk: 'upgrade', order: 'orderDone', orderOk: 'orderDone', doubleGulp: 'gulp2', can: 'open', zisch: 'open', openCan: 'open', coin: 'coins', deposit: 'coins', pfand: 'coins', foamfail: 'foam', funnel: 'done', funnelDone: 'done', finish: 'done', place: 'build', destroy: 'remove', act: 'horn', police: 'siren', wapo: 'siren', footstep: 'step', land: 'step', vacuum: 'suck', sync: 'event', bell: 'event', take: 'pick', ui: 'click', gluck: 'gulp' };

// Dauerklänge: liefern {gain, stop()}, Lautstärke regelt der Aufrufer.
export const LOOPS = {
  gulp(k, out) {
    const g = k.ctx.createGain(); g.connect(out); let next = k.ctx.currentTime, p = 1;
    const run = () => { while (next < k.ctx.currentTime + 0.2) { glug(k, Math.max(next, k.ctx.currentTime), g, 0.34, p); next += (0.135 + R() * 0.03) / p; } };
    run(); const id = setInterval(run, 60);
    return { gain: g.gain, pitch: (v) => { p = v; }, stop: () => { clearInterval(id); g.gain.setTargetAtTime(0, k.ctx.currentTime, 0.03); setTimeout(() => g.disconnect(), 300); } };
  },
  gulp2(k, out) { // Doppeltrichter: zwei Kehlen, leicht versetzt
    const a = LOOPS.gulp(k, out), b = LOOPS.gulp(k, out), set = (n, v, ...x) => { a.gain[n](v * 0.8, ...x); b.gain[n](v * 0.7, ...x); }; a.pitch(0.86); b.pitch(1.18);
    return { gain: { setTargetAtTime: (...x) => set('setTargetAtTime', ...x) }, pitch: (v) => { a.pitch(v * 0.86); b.pitch(v * 1.18); }, stop: () => { a.stop(); b.stop(); } };
  },
  drone: (k, out) => bed(k, out, [['bandpass', 1500, 2, 0.05]], [[182, 'sawtooth', 0.07, 900], [184.500, 'sawtooth', 0.06, 900], [366, 'triangle', 0.05, 1500]], 13, 9),
  blow: (k, out) => bed(k, out, [['bandpass', 750, 0.7, 0.5]], [[95, 'sawtooth', 0.09, 420]], 8),
  belt: (k, out) => bed(k, out, [['bandpass', 240, 2, 0.5]], [[55, 'sawtooth', 0.12, 220]], 7),
  machine: (k, out) => bed(k, out, [['bandpass', 420, 1.2, 0.35]], [[73, 'square', 0.07, 260], [110, 'triangle', 0.13, 500]], 3.2),
  wasps: (k, out) => bed(k, out, [], [[223, 'sawtooth', 0.09, 1500], [251, 'sawtooth', 0.08, 1700], [198, 'sawtooth', 0.06, 1300]], 9, 26),
  suck(k, out) { // Motor, Luftzug und Dosen, die durch den Schlauch ploppen
    const air = bed(k, out, [['bandpass', 1250, 0.8, 0.4], ['highpass', 4200, 0.5, 0.07]], [[118, 'sawtooth', 0.09, 520], [236.500, 'square', 0.03, 900]], 12, 14), g = k.ctx.createGain(); g.gain.value = 0; g.connect(out); let next = k.ctx.currentTime + 0.15, p = 1;
    const run = () => { const t = Math.max(next, k.ctx.currentTime); if (t > k.ctx.currentTime + 0.15) return; const f = (330 + R() * 160) * p; k.tone(t, g, { f, f2: f * 2.7, v: 0.3, d: 0.06, a: 0.006 }); k.noise(t + 0.045, g, { f: 2300 + R() * 900, q: 7, v: 0.2, d: 0.04 }); next = t + (0.13 + R() * 0.12) / p; }; const id = setInterval(run, 50);
    return { gain: { setTargetAtTime: (v, ...x) => { air.gain.setTargetAtTime(v, ...x); g.gain.setTargetAtTime(v * 0.8, ...x); } }, pitch: (v) => { p = v; }, stop: () => { clearInterval(id); air.stop(); k.tone(k.ctx.currentTime, g, { f: 420, f2: 90, type: 'sawtooth', lp: 700, v: 0.1, d: 0.25 }); setTimeout(() => g.disconnect(), 600); } };
  },
};
export function bed(k, out, noises, tones, rate, wobble = 3) {
  const { ctx } = k, g = ctx.createGain(), trem = ctx.createGain(), lfo = ctx.createOscillator(), dep = ctx.createGain(), dt = ctx.createGain(), nodes = [lfo];
  g.gain.value = 0; trem.gain.value = 0.7; dep.gain.value = 0.3; dt.gain.value = wobble; lfo.frequency.value = rate;
  lfo.connect(dep); dep.connect(trem.gain); lfo.connect(dt); trem.connect(g); g.connect(out); lfo.start();
  for (const [type, f, q, v] of noises) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = k.noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = v; s.connect(b); b.connect(a); a.connect(trem); s.start(0, R()); nodes.push(s); }
  for (const [f, type, v, lp] of tones) { const o = ctx.createOscillator(), b = ctx.createBiquadFilter(), a = ctx.createGain(); o.type = type; o.frequency.value = f; b.type = 'lowpass'; b.frequency.value = lp; a.gain.value = v; dt.connect(o.detune); o.connect(b); b.connect(a); a.connect(trem); o.start(); nodes.push(o); }
  return { gain: g.gain, stop: () => { g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch { /* lief nicht mehr */ } }); g.disconnect(); }, 500); } };
}
export const bubble = (k, t, out, v = 0.1) => { const f = 260 + R() * 520; k.tone(t, out, { f, f2: f * 2.1, v, a: 0.008, d: 0.055 + R() * 0.05 }); };
export const gull = (k, t, out, v = 0.12) => { const f = 1050 + R() * 250; for (let i = 0, n = 2 + (R() * 3 | 0); i < n; i++) { k.tone(t + i * 0.36, out, { f: f * 1.25, f2: f * 0.78, type: 'sawtooth', lp: 2300, v, a: 0.05, d: 0.28 }); k.tone(t + i * 0.36, out, { f: f * 2.5, f2: f * 1.56, v: v * 0.25, a: 0.05, d: 0.24 }); } };
export function bird(k, t, out) {
  const kind = R(), base = 2300 + R() * 1500;
  if (kind < 0.55) for (let i = 0, n = 3 + (R() * 5 | 0); i < n; i++) k.tone(t + i * 0.13, out, { f: base * (1 + 0.12 * (i % 2)), f2: base * 1.35, v: 0.05, a: 0.015, d: 0.09 });
  else if (kind < 0.85) for (let i = 0; i < 2; i++) k.tone(t + i * 0.42, out, { f: i ? 580 : 720, f2: i ? 560 : 700, v: 0.045, a: 0.05, d: 0.32 });
  else for (let i = 0; i < 3; i++) k.tone(t + i * 0.24, out, { f: 620, f2: 380, type: 'sawtooth', lp: 1300, v: 0.05, a: 0.02, d: 0.16 }); // Ente, unbeeindruckt
}
// Notfall-Richard: fünf Silben Formantsynthese, falls weder Aufnahme noch deutsche Stimme da ist.
const VOW = { o: [450, 800], e: [480, 1750], i: [300, 2200], a: [780, 1250], u: [340, 720] };
export function robotShout(k, t, out, pitch = 1) {
  const syl = [['o', 0, 0.22, 150], ['e', 0.24, 0.12, 165], ['i', 0.38, 0.24, 185], ['a', 0.68, 0.2, 230], ['u', 0.86, 0.16, 215], ['e', 1.04, 0.34, 160]];
  for (const [v, at, d, f] of syl) {
    const o = k.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * pitch, t + at); o.frequency.linearRampToValueAtTime(f * pitch * 0.92, t + at + d);
    const e = k.env(t + at, out, 0.03, 0.75, d + 0.06);
    for (const fr of VOW[v]) { const b = k.ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = 7; o.connect(b); b.connect(e); }
    o.start(t + at); o.stop(t + at + d + 0.1);
  }
  k.noise(t + 0.19, out, { type: 'highpass', f: 5000, v: 0.09, d: 0.07 }); k.noise(t + 0.62, out, { type: 'highpass', f: 5000, v: 0.12, d: 0.09 }); k.noise(t + 1.0, out, { type: 'highpass', f: 3500, v: 0.09, d: 0.07 });
  return 1.5;
}
