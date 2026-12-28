// Klangkulisse je Akt: leise Dauerbetten plus seltene Einzelgeräusche mit langen, unregelmäßigen Pausen.
// Soll fünf Stunden nicht nerven: nichts Rhythmisches, nichts Lautes, nichts, was man zählen kann.
import { ACTS } from '../../../shared/defs.js';
import { bed, bird, bubble, gull } from './sfx.js';
const R = Math.random, rnd = (a, b) => a + R() * (b - a);

const EV = {
  bird: (k, t, o) => bird(k, t, o),
  frog(k, t, o) { const f = rnd(150, 230); for (let i = 0, n = 2 + (R() * 3 | 0); i < n; i++) for (let j = 0; j < 5; j++) k.tone(t + i * 0.42 + j * 0.032, o, { f: f * (1 + j * 0.05), type: 'sawtooth', lp: 900, v: 0.028, a: 0.006, d: 0.03 }); },
  gull: (k, t, o) => gull(k, t, o, 0.03),
  halyard(k, t, o) { for (let i = 0, at = 0, n = 3 + (R() * 5 | 0), f = rnd(1500, 2300); i < n; i++, at += rnd(0.16, 0.5)) { const v = rnd(0.008, 0.022); k.tone(t + at, o, { f, v, d: 0.3 }); k.tone(t + at, o, { f: f * 2.71, v: v * 0.5, d: 0.14 }); } },
  church(k, t, o) { for (let i = 0, n = 2 + (R() * 3 | 0); i < n; i++) for (const [m, v, d] of [[0.5, 0.022, 3.6], [1, 0.03, 2.8], [1.19, 0.014, 2.2], [2, 0.01, 1.4]]) k.tone(t + i * 2.3, o, { f: 262 * m, v, a: 0.02, d }); },
  plane(k, t, o) { const f = rnd(82, 98); for (const m of [1, 1.013, 2]) k.tone(t, o, { f: f * 1.06 * m, f2: f * 0.92 * m, type: 'sawtooth', lp: 330, v: 0.035 / m, a: 7, d: 17 }); },
  clank(k, t, o) { const f = rnd(210, 390); for (const [m, v] of [[1, 0.03], [2.32, 0.02], [4.1, 0.01]]) k.tone(t, o, { f: f * m, v, a: 0.006, d: 1.3 }); if (R() < 0.4) k.tone(t + rnd(0.3, 0.7), o, { f: f * 1.5, v: 0.014, d: 0.9 }); },
  crane(k, t, o) { for (let i = 0, n = 2 + (R() * 2 | 0); i < n; i++) for (let j = 0; j < 7; j++) k.tone(t + i * 0.75 + j * 0.05, o, { f: 640 + 90 * Math.sin(j / 2), f2: 720, type: 'sawtooth', lp: 1500, v: 0.018, a: 0.012, d: 0.055 }); },
  cricket(k, t, o) { const f = rnd(3900, 4600); for (let i = 0, n = 2 + (R() * 4 | 0); i < n; i++) for (let j = 0; j < 3; j++) k.tone(t + i * 0.5 + j * 0.045, o, { f, v: 0.009, a: 0.008, d: 0.034 }); },
  cheer(k, t, o) { k.noise(t, o, { f: 700, f2: 1100, q: 0.9, v: 0.035, a: 1.4, d: 4.5 }); },
  firework(k, t, o) { k.tone(t, o, { f: 500, f2: 1100, v: 0.006, a: 0.3, d: 0.9 }); k.noise(t + 1.3, o, { type: 'lowpass', f: 260, f2: 70, v: 0.13, a: 0.012, d: 1.2 }); for (let i = 0; i < 9; i++) k.noise(t + 1.7 + R() * 1.1, o, { f: rnd(1800, 3200), q: 3, v: 0.008, d: 0.03 }); },
  chime(k, t, o) { const S = [587, 659, 880, 988, 1175, 1319]; for (let i = 0, at = 0, n = 1 + (R() * 3 | 0); i < n; i++, at += rnd(0.5, 1.4)) { const f = S[R() * 6 | 0]; k.tone(t + at, o, { f, v: 0.022, a: 0.03, d: 3.2 }); k.tone(t + at, o, { f: f * 2.005, v: 0.007, a: 0.03, d: 2 }); } },
};
// beds: [Rauschen, Töne, LFO-Tempo, Schwebung in Cent, Pegel];  ev: Name → [kürzeste, längste Pause in s]
const REEDS = [[['bandpass', 2300, 0.5, 0.3]], [], 0.13, 3, 0.05];
const ACT = {
  1: { beds: [REEDS], ev: { bird: [4, 15], frog: [18, 55] } },
  2: { beds: [[[['bandpass', 1500, 0.5, 0.3]], [], 0.17, 3, 0.04]], ev: { gull: [16, 60], halyard: [9, 32], bird: [14, 45], church: [170, 420] } },
  3: { beds: [[[['lowpass', 300, 0.5, 0.4]], [], 0.09, 3, 0.07]], ev: { plane: [110, 280], clank: [22, 75], crane: [35, 110], gull: [40, 120], bird: [18, 60] } },
  4: { beds: [[[['bandpass', 520, 0.7, 0.4]], [], 0.19, 3, 0.06], [[], [[49, 'sine', 0.5, 160]], 0.6, 2, 0.045]], ev: { cricket: [2.5, 9], cheer: [45, 130], firework: [60, 200], frog: [40, 120] } },
  5: { beds: [[[['bandpass', 260, 1, 0.15]], [[55, 'sine', 0.5, 300], [82.5, 'sine', 0.3, 400], [110.4, 'triangle', 0.1, 420]], 0.06, 7, 0.085]], ev: { chime: [12, 45] } },
};

export function createAmbience(kit, out, dry) {
  const { ctx } = kit, now = () => ctx.currentTime, G = (v, dst) => { const g = ctx.createGain(); g.gain.value = v; g.connect(dst); return g; };
  const lake = bed(kit, out, [['lowpass', 420, 0.4, 0.5], ['bandpass', 900, 0.7, 0.1]], [], 0.21), edge = bed(kit, out, [['bandpass', 640, 0.9, 0.5], ['bandpass', 1500, 1.4, 0.16]], [], 0.37, 0); lake.gain.value = 0.2;
  let act = 0, beds = [], next = {}, near = 0, lap = 1, under = null, beat = 0, bub = 0, wet = false, midge = null, mk = 0;
  const pan = () => { const n = ctx.createStereoPanner(); n.pan.value = rnd(-0.85, 0.85); n.connect(out); return n; };
  return {
    set(a) {
      if (a === act) return; act = a; beds.forEach((b) => b.stop()); const A = ACT[a]; next = {}; beds = !A ? [] : A.beds.map(([n, t, r, w, v]) => { const b = bed(kit, out, n, t, r, w); b.gain.setTargetAtTime(v, now(), 2.5); return b; });
      if (A) for (const e in A.ev) next[e] = now() + rnd(0.15, 0.8) * A.ev[e][1];
    },
    /** Näher am Rand plätschert es mehr. Pontons kennt der Ton nicht, das Grunddeck reicht fürs Ohr. */
    place(L) { const d = ACTS[Math.max(1, act) - 1]?.deck; if (!d) return; const inside = Math.min(L.x - d.x0, d.x1 - L.x, d.z1 - L.z), dist = inside > 0 ? inside : 0, high = Math.max(0, L.y - 2.5); near = 1 / (1 + (dist / 2.6) ** 2) / (1 + high * 0.4); },
    under(on) { if (on === wet) return; wet = on; if (on && !under) { under = G(0, dry); under.bed = bed(kit, under, [['lowpass', 190, 0.6, 0.6]], [[62, 'sine', 0.12, 200]], 0.16, 9); under.bed.gain.value = 0.55; } under?.gain.setTargetAtTime(on ? 1 : 0, now(), on ? 0.2 : 0.12); beat = now() + 0.5; bub = now() + 0.3; },
    midge(v) { mk = Math.max(0, Math.min(1, +v || 0)); if (mk > 0.01 && !midge) midge = bed(kit, out, [], [[612, 'sawtooth', 0.05, 2600], [655, 'sawtooth', 0.04, 2800], [571, 'triangle', 0.05, 2400]], 6.3, 38); midge?.gain.setTargetAtTime(mk * mk * 0.3, now(), 0.18); if (midge && mk <= 0.01) { midge.stop(); midge = null; } },
    tick(until) {
      const t0 = now(); lake.gain.setTargetAtTime(act === 5 ? 0.12 : 0.2, t0, 1); edge.gain.setTargetAtTime(near * 0.26, t0, 0.5);
      const A = ACT[act]; if (A) for (const e in next) { if (next[e] < t0 - 2) next[e] = t0 + rnd(...A.ev[e]); while (next[e] < until) { if (!wet) EV[e](kit, Math.max(t0, next[e]) + 0.02, pan()); next[e] += rnd(...A.ev[e]); } }
      if (lap < t0 - 1) lap = t0; while (lap < until) { if (near > 0.15 && !wet) { const p = pan(); kit.noise(lap + 0.02, p, { type: 'lowpass', f: rnd(500, 900), f2: 260, v: 0.09 * near, a: 0.12, d: rnd(0.35, 0.7) }); if (R() < 0.4) bubble(kit, lap + rnd(0.1, 0.4), p, 0.03 * near); } lap += rnd(0.9, 3.2); }
      if (wet) { while (beat < until) { for (const [d, v] of [[0, 0.19], [0.24, 0.12]]) kit.tone(beat + d, under, { f: 58, f2: 38, v, a: 0.02, d: 0.17 }); beat += rnd(1.25, 1.4); } while (bub < until) { for (let i = 0, n = 1 + (R() * 4 | 0); i < n; i++) bubble(kit, bub + i * rnd(0.05, 0.11), under, 0.06); bub += rnd(0.7, 2.8); } }
    },
  };
}
