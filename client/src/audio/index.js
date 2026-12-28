// createAudio() → {unlock, play, loop, music, shout, setVolume, listener, machines, drones, underwater(on), midge(0..1), duck}
import { makeKit, SFX, ALIAS, LOOPS, robotShout } from './sfx.js';
import { createAmbience } from './ambience.js';
import { createMusic } from './music.js';

const VOICE = { // Tonlage je Person für die Sprachausgabe
  richard: [0.72, 1.05], erik: [1, 1.15], sebastian: [0.85, 1], max: [1.1, 1.2], markus: [0.9, 1.05], plinski: [1.2, 1], franz: [0.8, 0.9], paul: [1.15, 1.1],
};
const RATE = { ladder: 130, bubbles: 200, gull: 600, fishjump: 150, chest: 300, basket: 120, tier: 90, ponton: 200, pop: 30, thirst: 900, purchase: 120, kiosk: 400, gun: 40, splat: 40, net2: 120, tool: 40, orderDone: 900, orderFail: 900, upgrade: 120, net: 120, step: 90, hover: 40, pick: 35, coins: 60, coin: 60, done: 60, gulp: 50, build: 40, splash: 150, suck: 60 };
const MIX = { master: 1, sfx: 0.85, music: 0.34, ambience: 0.5, voice: 1 };

export function createAudio(opts = {}) {
  let ctx = null, kit, buses, music, amb, world, under, L = { x: 0, y: 1.6, z: 0, yaw: 0 }, wantAct = 0, recs = null, speaking = false, stamp = 0;
  const vol = { master: 0.8, sfx: 1, music: 0.7, ambience: 0.8, voice: 1 }, active = new Map(), last = {}, cache = new Map();
  let prox = { belt: 0, machine: 0, wasps: 0, drone: 0 }, duckUntil = 0, ambSet = false, wet = false, mid = 0;

  function init() {
    if (ctx) return; const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    ctx = opts.ctx || (AC && new AC({ latencyHint: 'interactive' })); if (!ctx) return;
    kit = makeKit(ctx); buses = {};
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 8; comp.knee.value = 12; comp.attack.value = 0.002; comp.release.value = 0.18;
    const trim = ctx.createGain(); trim.gain.value = 0.72;
    const clip = ctx.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; cv[i] = Math.tanh(x * 1.15) * 0.98 / Math.tanh(1.15) * 0.98; } clip.curve = cv;
    for (const k in MIX) buses[k] = ctx.createGain();
    buses.master.connect(comp); world = ctx.createBiquadFilter(); world.type = 'lowpass'; world.Q.value = 0.4; world.frequency.value = 20000; world.connect(buses.master); under = ctx.createGain(); under.connect(buses.master); comp.connect(trim); trim.connect(clip); clip.connect(ctx.destination);
    buses.duck = ctx.createGain(); buses.music.connect(buses.duck); buses.duck.connect(world);
    for (const k of ['sfx', 'ambience', 'voice']) buses[k].connect(world);
    for (const k in MIX) buses[k].gain.value = MIX[k] * curve(vol[k]); under.gain.value = MIX.ambience * curve(vol.ambience);
    music = createMusic(kit, buses.music); if (wantAct) music.set(wantAct);
    amb = createAmbience(kit, buses.ambience, under); amb.set(wantAct); amb.place(L); if (wet) { wet = false; api.underwater(true); } amb.midge(mid);
    if (!opts.ctx) { setInterval(tick, 60); place(); }
  }
  const curve = (v) => v * v;
  const audible = (k) => vol[k] > 0.001 && vol.master > 0.001;
  function tick(until) {
    if (!ctx || (ctx.state !== 'running' && !opts.ctx)) return; const now = ctx.currentTime;
    const hidden = globalThis.document?.hidden; // im Hintergrund drosselt der Browser Timer auf 1 Hz
    if (audible('music')) music.schedule(until || now + (hidden ? 1.4 : 0.35));
    if (audible('ambience')) amb.tick(until || now + (hidden ? 1.4 : 0.35));
    for (const k in prox) { const a = active.get('~' + k); if (prox[k] > 0.002 && !a) active.set('~' + k, LOOPS[k](kit, buses.ambience)); const l = active.get('~' + k); if (l) { l.gain.setTargetAtTime(prox[k], now, 0.25); if (prox[k] <= 0.002) { l.stop(); active.delete('~' + k); } } }
    buses.duck.gain.setTargetAtTime((now < duckUntil ? 0.28 : 1) * (wet ? 0.6 : 1), now, now < duckUntil ? 0.05 : 0.35);
  }
  function panned(p, dst) { const n = ctx.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(dst); return n; }
  function duck(s) { if (ctx) duckUntil = Math.max(duckUntil, ctx.currentTime + s); }
  const xyz = (p) => Array.isArray(p) ? p : [p.x, p.y ?? 0, p.z];
  function place() {
    if (!ctx) return; const l = ctx.listener, fx = -Math.sin(L.yaw), fz = -Math.cos(L.yaw);
    if (l.positionX) { const t = ctx.currentTime; for (const [k, v] of [['positionX', L.x], ['positionY', L.y], ['positionZ', L.z], ['forwardX', fx], ['forwardZ', fz]]) l[k].setTargetAtTime(v, t, 0.03); } else { l.setPosition(L.x, L.y, L.z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }
  async function loadRecs() {
    try { const r = await fetch('/sounds.json'); const j = await r.json(); recs = (Array.isArray(j) ? j : j.files || []).filter((f) => /\.(mp3|ogg|opus|wav|m4a|webm|flac)$/i.test(f)).map((f) => { try { return decodeURIComponent(f); } catch { return f; } }); } catch { recs = []; }
  }
  async function recording(crew, text) {
    if (!recs) await loadRecs(); const call = /dosenbier/i, want = call.test(text), fits = (f) => call.test(f.split('/').pop()) === want;
    // „Dosenbier saufn!“ ist der Schlachtruf: eigene Aufnahme, sonst irgendeine mit dosenbier im Dateinamen.
    const own = recs.filter((f) => f.toLowerCase().includes(`sounds/${crew}/`)), hit = own.filter(fits), pool = hit.length ? hit : want ? recs.filter(fits) : recs.filter((f) => f.includes('sounds/alle/') && fits(f));
    if (!pool.length) return null; const f = pool[Math.random() * pool.length | 0];
    if (!cache.has(f)) cache.set(f, fetch('/' + f.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => null));
    return cache.get(f);
  }

  const api = {
    unlock() { init(); if (ctx?.state === 'suspended') ctx.resume().then(place).catch(() => {}); if (!recs) loadRecs(); globalThis.speechSynthesis?.getVoices(); },
    play(name, { vol: v = 1, pos } = {}) {
      name = ALIAS[name] || name; const fn = SFX[name]; if (!fn) return; init(); if (!ctx || (ctx.state !== 'running' && !opts.ctx) || !audible('sfx')) return;
      const now = opts.ctx ? (opts.at || 0) : ctx.currentTime, ms = performance.now(); if (!opts.ctx && ms - (last[name] || -1e9) < (RATE[name] || 25)) return; last[name] = ms;
      const g = ctx.createGain(); g.gain.value = v; let dst = buses.sfx, p = null;
      if (pos) { const [x, y, z] = xyz(pos); if (Math.hypot(x - L.x, z - L.z) > 45) return; p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 3; p.rolloffFactor = 1.3; p.positionX ? (p.positionX.value = x, p.positionY.value = y, p.positionZ.value = z) : p.setPosition(x, y, z); p.connect(dst); dst = p; }
      g.connect(dst); const d = fn(kit, now + 0.005, g) || 0.5;
      if (!opts.ctx) setTimeout(() => { g.disconnect(); p?.disconnect(); }, d * 1000 + 400);
      if (name === 'horn' || name === 'record' || name === 'win' || name === 'orderDone') duck(d);
    },
    // Dauerton an/aus: 'gulp' (Schlucken), 'suck' (Dosensauger). pitch optional 0.8–1.4.
    loop(name, on, { vol: v = 1, pitch } = {}) {
      if (!on) { active.get(name)?.stop(); active.delete(name); return; }
      init(); if (!ctx || !LOOPS[name]) return; let l = active.get(name); if (!l) active.set(name, l = LOOPS[name](kit, buses.sfx)); l.gain.setTargetAtTime(v, ctx.currentTime, 0.04); if (pitch) l.pitch?.(pitch);
    },
    music(act) { wantAct = act || 0; if (ctx) { music.set(wantAct); amb.set(wantAct); } },
    // Kopf unter Wasser: alles dumpf, dazu eigener Puls und Blasen. Beliebig oft aufrufbar.
    underwater(on) { on = !!on; if (on === wet) return; wet = on; if (!ctx) return; world.frequency.cancelScheduledValues(ctx.currentTime); world.frequency.setTargetAtTime(on ? 420 : 20000, ctx.currentTime, on ? 0.09 : 0.16); amb.under(on); },
    // Nähe zum Mückenschwarm 0..1
    midge(v) { mid = +v || 0; if (ctx) amb.midge(mid); },
    // Gebäudeliste + Zustände: Geräuschbett nach Entfernung. Alle ~250 ms aufrufen reicht.
    machines(list = [], states = {}) {
      const s = { belt: 0, machine: 0, wasps: 0 };
      for (const b of list) { const st = states[b.id], state = st ? (st.state ?? 0) : 0, d2 = (b.x + 0.5 - L.x) ** 2 + (b.z + 0.5 - L.z) ** 2; if (d2 > 400) continue; const k = 1 / (1 + d2 / 9); if (state === 3) s.wasps += k; else if (b.b === 'belt' || b.b === 'splitter' || b.b === 'tunnel') s.belt += k * 0.12; else if (state === 0) s.machine += k * 0.5; }
      prox = { drone: prox.drone, belt: 0.35 * (1 - Math.exp(-s.belt)), machine: 0.42 * (1 - Math.exp(-s.machine)), wasps: 0.8 * (1 - Math.exp(-s.wasps * 2)) };
    },
    // Fliegende Drohnen [{x,z}]: Surren nach Entfernung, alle ~250 ms aufrufen
    drones(list = []) { let s = 0; for (const d of list) s += 1 / (1 + ((d.x - L.x) ** 2 + ((d.y || 3) - L.y) ** 2 + (d.z - L.z) ** 2) / 14); prox.drone = 0.5 * (1 - Math.exp(-s)); },
    async shout(crew = 'richard', text = 'Dosenbier saufn!') {
      init(); if (!ctx || !audible('voice')) return; if (speaking && performance.now() - stamp < 5000) return; speaking = true; stamp = performance.now(); const free = () => { speaking = false; };
      const buf = await recording(crew, text);
      if (buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(buses.voice); s.onended = free; s.start(); duck(buf.duration + 0.2); return; }
      const syn = globalThis.speechSynthesis, voices = syn?.getVoices().filter((v) => /^de/i.test(v.lang)) || [];
      if (voices.length) {
        const [pitch, rate] = VOICE[crew] || [1, 1.05], u = new SpeechSynthesisUtterance(text);
        u.voice = voices.find((v) => /male|stefan|conrad|markus|yannick|hans/i.test(v.name) && !/female/i.test(v.name)) || voices[0]; u.lang = u.voice.lang; u.pitch = pitch; u.rate = rate; u.volume = Math.min(1, curve(vol.master) * curve(vol.voice) * 1.5);
        u.onend = u.onerror = free; duck(2.2); syn.speak(u); return;
      }
      const d = robotShout(kit, ctx.currentTime + 0.02, buses.voice, 0.85 + (VOICE[crew]?.[0] || 1) * 0.2); duck(d); setTimeout(free, d * 1000);
    },
    setVolume(kind, v) { v = Math.max(0, Math.min(1, +v || 0)); if (!(kind in vol)) return; vol[kind] = v; if (kind === 'ambience') ambSet = true; else if (kind === 'sfx' && !ambSet) vol.ambience = v * 0.9; if (ctx) for (const k of [kind, 'ambience']) buses[k].gain.setTargetAtTime(MIX[k] * curve(vol[k]), ctx.currentTime, 0.05); if (ctx) under.gain.setTargetAtTime(MIX.ambience * curve(vol.ambience), ctx.currentTime, 0.05); },
    listener(pos, yaw = 0) { [L.x, L.y, L.z] = xyz(pos); L.yaw = yaw; if (ctx) { place(); amb.place(L); } },
    duck, _test: { init, tick, robot: (t) => robotShout(kit, t, buses.voice), get ctx() { return ctx; }, vol },
  };
  return api;
}
export const SOUND_NAMES = Object.keys(SFX);
