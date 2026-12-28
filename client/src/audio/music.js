// Prozedurale Musik, eigene Motive. Ein 16tel-Raster, pro Akt ein Arrangement.
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const MAJ = [0, 2, 4, 5, 7, 9, 11], deg = (root, d) => root + MAJ[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
// ch: Akkordstufen je Takt. mel: 32 Schritte (2 Takte) in Stufen, null = Pause. A A' B A Form.
const _ = null;
const SONGS = {
  1: { bpm: 94, root: 60, swing: 0.17, ch: [0, 3, 0, 4, 5, 3, 4, 0],
    A: [4, _, _, 2, _, _, 4, _, 5, _, _, 4, _, _, _, _, 2, _, _, 0, _, _, 2, _, 4, _, _, _, _, _, _, _], B: [7, _, _, _, 5, _, 4, _, 5, _, _, _, _, _, 2, _, 4, _, _, _, 2, _, 1, _, 0, _, _, _, _, _, _, _] },
  2: { bpm: 108, root: 55, swing: 0.12, ch: [0, 0, 4, 4, 3, 3, 4, 0],
    A: [2, _, 4, _, 7, _, _, _, 6, _, 4, _, 2, _, _, _, 4, _, 5, _, 4, _, 1, _, _, _, _, _, _, _, _, _], B: [5, _, _, 7, _, _, 9, _, 7, _, _, _, 5, _, _, _, 4, _, _, 6, _, _, 8, _, 7, _, _, _, _, _, _, _] },
  3: { bpm: 116, root: 57, swing: 0.06, ch: [0, 5, 3, 4, 0, 5, 1, 4],
    A: [0, _, 2, 4, _, 4, _, 2, 5, _, 4, _, 2, _, _, _, 0, _, 2, 4, _, 7, _, 6, 4, _, _, _, _, _, _, _], B: [9, _, 7, _, 5, _, 7, _, 4, _, _, 5, _, 4, _, _, 8, _, 6, _, 4, _, 6, _, 7, _, _, _, _, _, _, _] },
  4: { bpm: 126, root: 53, swing: 0, ch: [0, 0, 5, 5, 3, 3, 4, 4],
    A: [7, _, _, 7, _, _, 9, _, 7, _, 4, _, _, _, 2, _, 4, _, _, 4, _, _, 5, _, 4, _, _, _, _, _, _, _], B: [11, _, _, 9, _, _, 7, _, 9, _, _, 7, _, _, 4, _, 7, _, _, _, 8, _, _, _, 9, _, _, _, _, _, _, _] },
  5: { bpm: 78, root: 62, swing: 0, ch: [0, 0, 5, 5, 3, 3, 1, 4],
    A: [4, _, _, _, _, _, 7, _, _, _, _, _, 8, _, _, _, 7, _, _, _, _, _, 4, _, _, _, _, _, _, _, _, _], B: [9, _, _, _, _, _, 8, _, _, _, _, _, 4, _, _, _, 5, _, _, _, _, _, _, _, 4, _, _, _, _, _, _, _] },
};
export function createMusic(kit, out) {
  const { ctx } = kit, plucks = new Map();
  let song = null, step = 0, next = 0, act = 0, bus = null;
  const delay = ctx.createDelay(1.5), fb = ctx.createGain(), wet = ctx.createGain();
  fb.gain.value = 0.38; wet.gain.value = 0.32; delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(out);
  // Karplus-Strong: klingt nach Nylonsaite statt nach Handy.
  function pluckBuf(m) {
    if (plucks.has(m)) return plucks.get(m);
    const sr = ctx.sampleRate, N = Math.round(sr / mtof(m)), len = Math.floor(sr * 0.9), b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < N; i++) { last = last * 0.45 + (Math.random() * 2 - 1) * 0.55; d[i] = last; }
    for (let i = N; i < len; i++) d[i] = 0.4972 * (d[i - N] + d[i - N + 1]);
    for (let i = 0; i < 2000; i++) d[len - 1 - i] *= i / 2000;
    plucks.set(m, b); return b;
  }
  const pluck = (t, m, v, dst = bus) => { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = pluckBuf(m); g.gain.value = v; s.connect(g); g.connect(dst); s.start(t); };
  const reed = (t, m, d, v) => { // Schifferklavier: zwei leicht verstimmte Zungen
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1900; f.connect(g); g.connect(bus);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.035); g.gain.setValueAtTime(v, t + Math.max(0.04, d - 0.06)); g.gain.linearRampToValueAtTime(0, t + d);
    for (const c of [-7, 8]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = c; o.connect(f); o.start(t); o.stop(t + d + 0.02); }
  };
  const whistle = (t, m, d, v) => { const o = kit.tone(t, bus, { f: mtof(m), v, a: 0.04, d }); const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = 5.4; g.gain.value = 14; l.connect(g); g.connect(o.detune); l.start(t); l.stop(t + d + 0.05); };
  const pad = (t, m, d, v) => { const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1300, t + d / 2); f.frequency.linearRampToValueAtTime(400, t + d); f.connect(g); g.connect(bus); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(0, t + d * 1.1); for (const c of [-9, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = c; o.frequency.value = mtof(m); o.connect(f); o.start(t); o.stop(t + d * 1.1 + 0.02); } };
  const bass = (t, m, d, v, type = 'triangle', lp = 700) => kit.tone(t, bus, { f: mtof(m), type, v, a: 0.008, d, lp });
  const kick = (t, v) => kit.tone(t, bus, { f: 130, f2: 44, v, d: 0.17 });
  const hat = (t, v, d = 0.04) => kit.noise(t, bus, { type: 'highpass', f: 7500, v, d });
  const snare = (t, v) => { kit.noise(t, bus, { f: 1900, q: 0.7, v, d: 0.12 }); kit.tone(t, bus, { f: 210, f2: 150, v: v * 0.5, d: 0.07 }); };
  const chord = (d) => [d, d + 2, d + 4];

  function playStep(s, t, sp) {
    const S = song, bar = Math.floor(s / 16), i = s % 16, c = S.ch[bar % 8], sec = Math.floor(bar / 4) % 4, round = Math.floor(bar / 16), r = S.root;
    const mel = (sec === 2 ? S.B : S.A)[s % 32], rest = round % 3 === 2 && sec < 2; // ab und zu Luft lassen
    let ml = 1; if (mel !== null) { const src = sec === 2 ? S.B : S.A; while (ml < 8 && s % 32 + ml < 32 && src[s % 32 + ml] === null) ml++; }
    const varied = mel !== null && sec === 1 && s % 32 >= 24 ? mel + 1 : mel, md = ml * sp * 0.92;
    const uke = (v, up) => { const n = [...chord(c), c + 7]; if (up) n.reverse(); n.forEach((d, j) => pluck(t + j * 0.013, deg(r, d) + (r < 58 ? 12 : 0), v * (0.8 + Math.random() * 0.3))); };
    if (act === 1) {
      if (i === 0 || i === 6 || i === 8 || i === 12) uke(i % 8 ? 0.2 : 0.3, i === 6); if (i === 3 || i === 14) uke(0.13, true);
      if (i === 0) bass(t, deg(r - 24, c), sp * 5, 0.3); if (i === 8) bass(t, deg(r - 24, c + 4), sp * 4, 0.24);
      if (i % 4 === 2) hat(t, 0.05); if (i % 8 === 4) kit.noise(t, bus, { f: 1500, q: 3, v: 0.09, d: 0.05 });
      if (mel !== null && !rest && bar >= 2) whistle(t, deg(r + 12, varied), Math.max(0.18, md), 0.1);
    } else if (act === 2) {
      if (i % 8 === 0) bass(t, deg(r - 12, i ? c - 3 : c), sp * 3.5, 0.34); if (i % 8 === 4) { uke(0.22); hat(t, 0.07, 0.06); } if (i % 8 === 6) uke(0.11, true);
      if (i % 8 === 0) kick(t, 0.2); if (mel !== null && !rest) reed(t, deg(r + 12, varied), md, 0.055); if (i === 0 && sec > 1) chord(c).forEach((d) => reed(t, deg(r, d), sp * 14, 0.018));
    } else if (act === 3) {
      if (i % 4 === 0) kick(t, i % 8 ? 0.2 : 0.32); if (i % 8 === 4) snare(t, 0.13); if (i % 2 === 0) hat(t, i % 4 ? 0.07 : 0.03);
      if (i % 16 === 10 || i === 14) kit.tone(t, bus, { f: 1250, type: 'square', lp: 2600, v: 0.03, d: 0.07 }); // Werkstattklang
      if ([0, 3, 6, 8, 11, 14].includes(i)) bass(t, deg(r - 12, i === 6 || i === 14 ? c + 4 : c), sp * 1.8, 0.3); if (i % 4 === 2) uke(0.15);
      if (mel !== null && !rest) reed(t, deg(r + 12, varied), md, 0.05);
    } else if (act === 4) {
      if (i % 4 === 0) kick(t, 0.48); if (i % 4 === 2) { hat(t, 0.13, 0.07); bass(t, deg(r - 12, c), sp * 1.6, 0.24, 'sawtooth', 650); } if (i % 8 === 4) snare(t, 0.2); if (i % 4 === 3) bass(t, deg(r - 12, c + (i > 8 ? 4 : 0)), sp, 0.15, 'sawtooth', 650);
      if ([0, 3, 6, 10, 13].includes(i)) chord(c).forEach((d) => kit.tone(t, bus, { f: mtof(deg(r + 12, d)), type: 'sawtooth', lp: 1700, v: 0.045, d: 0.13 }));
      if (mel !== null && !rest) { reed(t, deg(r + 12, varied), Math.min(md, 0.45), 0.055); kit.tone(t, delay, { f: mtof(deg(r + 24, varied)), type: 'square', lp: 2200, v: 0.035, d: 0.2 }); }
      if (bar % 8 === 7 && i >= 12) snare(t, 0.08 + (i - 12) * 0.03);
    } else {
      if (i === 0 && bar % 2 === 0) { chord(c).forEach((d) => pad(t, deg(r - 12, d), sp * 32, 0.035)); bass(t, deg(r - 24, c), sp * 26, 0.28, 'sine'); }
      if (i % 2 === 0) { const a = [0, 4, 7, 9, 11, 9, 7, 4][(i / 2 + bar * 3) % 8]; pluck(t, deg(r, c + a), 0.1 + 0.05 * Math.sin(s / 21), i % 4 ? bus : delay); }
      if (mel !== null && !rest) { whistle(t, deg(r + 12, varied), md * 1.2, 0.07); kit.tone(t, delay, { f: mtof(deg(r + 12, varied)), v: 0.06, a: 0.05, d: md }); }
      if (i === 0 || i === 10) kick(t, 0.16); if (i === 8) hat(t, 0.05, 0.2);
    }
  }
  return {
    set(a) {
      if (a === act) return; const now = ctx.currentTime;
      if (bus) { const old = bus; old.gain.setTargetAtTime(0, now, 0.4); setTimeout(() => old.disconnect(), 3500); }
      act = SONGS[a] ? a : 0; song = SONGS[act] || null; if (!song) { bus = null; return; }
      bus = ctx.createGain(); bus.gain.setValueAtTime(0.0001, now); bus.gain.linearRampToValueAtTime(1, now + 1.2); bus.connect(out);
      delay.delayTime.value = Math.min(1.4, 60 / song.bpm * 0.75); step = 0; next = now + 0.1;
    },
    schedule(until) {
      if (!song) return; const sp = 60 / song.bpm / 4;
      if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.05; // Tab war im Hintergrund
      while (next < until) { playStep(step, next + (step % 2 ? song.swing * sp : 0), sp); step++; next += sp; }
    },
  };
}
