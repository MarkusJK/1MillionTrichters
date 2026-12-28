// Bausteine der Werkzeuge: kleine Zustandsmaschinen und Zielsuche. Rein, ohne DOM/Three/Netz.
import { ACTS, BUILDINGS, DRINKS, ROOF, TOOLS, WATER_Y } from '../../../../shared/defs.js';
import { harpAim, hitBuilding, inCone } from '../targeting.js';
const DRINK = new Set(DRINKS);

// ---------------------------------------------------------------- Eingabe
/** Klick mit Puffer: zu früh geklickt zählt trotzdem, sobald es wieder geht. Halten wiederholt. */
export function createClick({ buffer = 0.22, repeat = true } = {}) {
  let want = 0;
  return { step(dt, { lDown, l }, ready) { if (lDown) want = buffer; else want -= dt; if (ready && (want > 0 || (repeat && l))) { want = 0; return true; } return false; }, reset() { want = 0; } };
}
/** Dauerfeuer: erster Schuss sofort, danach rate je Sekunde. Liefert die Anzahl in diesem Schritt. */
export function createRate() {
  let t = 0;
  return { step(dt, on, rate, max = 8) { t -= dt; if (!on) { t = Math.max(0, t); return 0; } let n = 0; while (t <= 1e-9 && n < max) { t += 1 / rate; n++; } return n; }, reset() { t = 0; } };
}
/** Halten = zielen, loslassen = auslösen, Abbruch jederzeit. */
export function createAim() {
  let on = false;
  return { get on() { return on; }, step({ lDown, l, lUp }, ok = true) { if (lDown && ok) on = true; if (!on) return null; if (lUp) { on = false; return 'fire'; } if (!l) { on = false; return 'cancel'; } return 'aim'; }, cancel() { const was = on; on = false; return was; } };
}
/** Taste mit Doppelbedeutung: kurz = 'tap', gehalten = 'hold', danach alle repeat s 'repeat'. */
export function createHoldKey({ hold = 0.4, repeat = 0.22 } = {}) {
  let t = -1, fired = false;
  return {
    get k() { return t < 0 || fired ? 0 : Math.min(1, t / hold); }, get down() { return t >= 0; },
    press() { t = 0; fired = false; },
    /** Taste wurde beim Drücken schon verbraucht: Loslassen soll nichts mehr tun. */
    eat() { t = -1; fired = false; },
    step(dt, down) {
      if (t < 0) return null;
      if (!down) { const tap = !fired; t = -1; fired = false; return tap ? 'tap' : null; }
      t += dt; if (t < hold) return null;
      if (!fired) { fired = true; t = hold; return 'hold'; }
      if (t >= hold + repeat) { t -= repeat; return 'repeat'; } return null;
    },
  };
}

// ---------------------------------------------------------------- Leiste
/** Nächstes besessenes Werkzeug in Richtung dir. */
export function cycleTool(cur, dir, has) {
  const n = TOOLS.length, i = Math.max(0, TOOLS.findIndex((t) => t.id === cur));
  for (let k = 1; k <= n; k++) { const t = TOOLS[(i + dir * k + n * k) % n]; if (has(t.id)) return t.id; }
  return 'hand';
}

// ---------------------------------------------------------------- Ziele
/** Kescherkreis: Fadenkreuzpunkt, der sich ein Stück zum lohnendsten Haufen ziehen lässt. */
export function netTarget(c, pull = 0.7) {
  const S = c.S, aim = harpAim(c.act, c.eye, c.dir, S.netReach), r = S.netRadius, d2 = (p, x, z) => (p.x - x) ** 2 + (p.z - z) ** 2;
  const near = c.pickups.filter((p) => !c.pending?.has(p.id) && d2(p, aim.x, aim.z) < (r + pull) ** 2);
  const at = (x, z) => near.filter((p) => d2(p, x, z) <= r * r);
  let best = at(aim.x, aim.z), bx = aim.x, bz = aim.z, bs = best.length;
  for (const p of near) {
    const l = Math.sqrt(d2(p, aim.x, aim.z)) || 1, m = Math.min(1, pull / l), x = aim.x + (p.x - aim.x) * m, z = aim.z + (p.z - aim.z) * m;
    if (Math.hypot(x - c.eye[0], z - c.eye[2]) > S.netReach + 0.6) continue;
    const hit = at(x, z), s = hit.length - 0.3 * l * m; if (s > bs + 1e-9) { bs = s; best = hit; bx = x; bz = z; }
  }
  const D = ACTS[c.act - 1].deck, y = aim.y === ROOF.y ? ROOF.y : bx >= D.x0 && bx <= D.x1 && bz >= D.z0 && bz <= D.z1 ? 0 : WATER_Y;
  best.sort((a, b) => d2(a, bx, bz) - d2(b, bx, bz));
  return { x: r2(bx), z: r2(bz), y, r, seen: best.length, cans: best.slice(0, Math.max(0, c.room)) };
}
/** Kreis auf Deck/Wasser für Harpune, Boje, Drohne. */
export function groundTarget(c, range, r) {
  const a = harpAim(c.act, c.eye, c.dir, range), hit = c.pickups.filter((p) => !c.pending?.has(p.id)).map((p) => [(p.x - a.x) ** 2 + (p.z - a.z) ** 2, p]).filter((v) => v[0] <= r * r).sort((p, q) => p[0] - q[0]);
  return { ...a, r, seen: hit.length, cans: hit.slice(0, Math.max(0, c.room)).map((v) => v[1]) };
}
/** Nimmt b die Ware k? order = laufender Auftrag, held = Sorte, die schon in der Kiste liegt. */
export function accepts(b, k, order = null, held = null) {
  const d = BUILDINGS[b.b ?? b];
  if (!d) return false; const id = b.b ?? b;
  if (id === 'versand') return !!order && order.kind === k && (order.done || 0) < order.n;
  if (id === 'storage') return !held || held === k;
  return !!(d.in?.[k] || d.anyOf?.includes(k));
}
export const isFunnel = (b) => !!BUILDINGS[b.b]?.funnel;
/** Zapfpistole: das Ziel, das dem Fadenkreuz am nächsten ist. Das letzte Ziel klebt etwas. */
export function gunTarget(c, last = null) {
  const R = c.S.gunRange, o = c.eye, d = c.dir, L = []; let best = null, bs = Infinity;
  const wall = hitBuilding(c.buildings.filter((b) => BUILDINGS[b.b].size > 1 && !isFunnel(b)), o, d, R)?.t ?? Infinity;
  for (const p of c.players) if (p.id !== c.me && p.on !== false && p.x !== undefined) L.push(['pl', p, p.x, (p.y || 0) + 1.35, p.z, 0.35]);
  for (const p of c.npcs) if (p.x !== undefined) L.push(['n', p, p.x, (p.y || 0) + 1.35, p.z, 0.35]);
  for (const b of c.buildings) if (isFunnel(b)) { const h = BUILDINGS[b.b].size / 2; L.push(['b', b, b.x + h, 1.3, b.z + h, h * 0.9]); }
  for (const [e, ref, x, y, z, rad] of L) {
    const v = [x - o[0], y - o[1], z - o[2]], l = Math.hypot(...v), near = l - (e === 'b' ? rad : 0); if (near > R || l < 0.2) continue;
    const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (t <= 0 || t > wall + 0.6) continue;
    const off = Math.max(0, Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) - rad), ang = Math.atan2(off, t), keep = last && last.e === e && last.id === ref.id;
    if (ang > (keep ? 0.34 : 0.24)) continue;
    const s = ang * 6 + near * 0.03 - (keep ? 0.25 : 0); if (s < bs) { bs = s; best = { e, id: ref.id, x, y, z, dist: l, ref, k: e === 'b' ? 1 : 0 }; }
  }
  return best;
}
/** Was der Puster gerade treffen würde. */
export function blowTarget(c) {
  const h = hitBuilding(c.buildings.filter((b) => c.tank.some((i) => accepts(b, i.k, c.order, c.held?.(b)))), c.eye, c.dir, c.S.suckRange + 1.5);
  return h?.b || null;
}
export const wrenchTarget = (c) => { const h = hitBuilding(c.buildings, c.eye, c.dir, c.S.reach + 1.1); return h && BUILDINGS[h.b.b].time ? h.b : null; };
const r2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- Werkzeuge
// step(dt, c) → Liste von Aktionen {send, cans?, into?, cd?, at?, target?, say?, back?}. c siehe toolbelt.js.
// view = was die Vorschau zeigen soll: {ring?, arc?, mark?, text}
const cansText = (t, what = 'Dose') => (t.cans.length ? `${t.cans.length} ${what}${t.cans.length > 1 ? 'n' : ''}${t.seen > t.cans.length ? ` von ${t.seen}` : ''}` : t.seen ? 'Hände voll' : 'nichts drin');
const secs = (s) => s.toFixed(s < 10 ? 1 : 0).replace('.', ',') + ' s';

export const TOOL = {
  hand: () => ({ step: () => [], view: () => null }),
  kescher() {
    const click = createClick(); let t = null;
    return {
      step(dt, c) {
        t = netTarget(c); if (!click.step(dt, c, c.cd <= 0)) return [];
        if (t.seen && !t.cans.length && c.lDown) return [{ say: 'full' }];
        return [{ send: { t: 'net', x: t.x, z: t.z }, cans: t.cans, at: t, cd: c.S.netCd }];
      },
      view: (c) => t && { ring: t, soft: !t.cans.length, text: t.cans.length ? `[LMB] Kescher: ${cansText(t)}` : t.seen ? 'Hände voll. [F] trichtern' : null },
      reset() { click.reset(); t = null; },
    };
  },
  sauger() {
    let acc = 0, blow = 0, told = false, b = null;
    return {
      sucking: false, blowing: false,
      step(dt, c) {
        const S = c.S, out = []; this.sucking = c.l && !c.r; this.blowing = false; b = c.tank.length ? blowTarget(c) : null;
        if (!c.l && !c.r) told = false;
        if (this.sucking) {
          if (c.tankRoom <= 0) { if (!told) { told = true; out.push({ say: 'tank' }); } acc = 0; return out; }
          acc = Math.min(acc + dt * S.suckRate, Math.max(1, S.suckRate * 0.25));
          if (acc >= 1) { const cans = inCone(c.pickups, c.eye, c.dir, S.suckRange, 0.85, c.pending).slice(0, Math.min(c.tankRoom, Math.floor(acc))); if (cans.length) { acc -= cans.length; out.push({ send: { t: 'pick', ids: cans.map((p) => p.id), suck: true }, cans, into: 'tank' }); } }
        } else acc = Math.min(acc, 0.9);
        blow -= dt;
        if (c.r) {
          if (!c.tank.length) { if (c.rDown && !told) { told = true; out.push({ say: 'empty' }); } } else if (!b) { if (c.rDown) out.push({ say: 'where' }); } else { this.blowing = true; if (blow <= 0) { blow = 0.1; out.push({ send: { t: 'blow', id: b.id }, target: b }); } }
        }
        return out;
      },
      view: (c) => ({ mark: null, build: b, text: b ? `[RMB] auspusten: ${BUILDINGS[b.b].name}` : c.tankRoom <= 0 ? 'Kanister voll. [F] trichtern oder [RMB] in eine Maschine' : null }),
      reset() { acc = blow = 0; b = null; this.sucking = this.blowing = false; },
    };
  },
  zange() {
    const click = createClick({ repeat: false }); let b = null;
    return {
      step(dt, c) { b = wrenchTarget(c); if (!click.step(dt, c, c.cd <= 0)) return []; return b ? [{ send: { t: 'wrench', id: b.id }, target: b, cd: c.S.wrenchCd }] : [{ say: 'machine', swing: true }]; },
      view(c) { if (!b) return null; const m = c.machine(b), left = m?.boostEnds ? (m.boostEnds - c.now) / 1000 : 0; return { build: b, text: m?.state === 3 ? '[LMB] Wespen wegschrauben' : `[LMB] ${BUILDINGS[b.b].name} anhauen: ×${c.S.wrenchBoost.toFixed(2).replace(/0$/, '').replace('.', ',')} für ${Math.round(c.S.wrenchDur)} s${left > 0.5 ? ` (läuft noch ${Math.ceil(left)} s)` : ''}` }; },
      reset() { click.reset(); b = null; },
    };
  },
  megafon() {
    const click = createClick({ repeat: false, buffer: 0.05 });
    return {
      step(dt, c) { if (c.lDown && c.cd > 0) return [{ say: 'cool' }]; return click.step(dt, c, c.cd <= 0) ? [{ send: { t: 'mega' }, cd: c.S.megaCd }] : []; },
      view: (c) => ({ text: c.cd > 0 ? `Megafon heiser, noch ${secs(c.cd)}` : '[LMB] „Dosenbier saufn!“' }),
      reset() { click.reset(); },
    };
  },
  pistole() {
    const rate = createRate(); let t = null, told = false;
    return {
      step(dt, c) {
        t = gunTarget(c, t); if (!c.l) told = false; const n = rate.step(dt, c.l && !!t && c.ammo > 0, c.S.gunRate), out = [];
        if (c.l && !told && (c.ammo <= 0 || (!t && c.lDown))) { told = true; out.push({ say: c.ammo <= 0 ? 'ammo' : 'aim' }); }
        for (let i = 0; i < Math.min(n, c.ammo); i++) out.push({ send: { t: 'gun', e: t.e, id: t.id }, target: t, shot: true });
        return out;
      },
      view: (c) => ({ mark: t, text: !c.ammo ? 'Magazin leer. Es fehlt Bier.' : t ? `[LMB] ${t.e === 'b' ? BUILDINGS[t.ref.b].name : t.ref.name || 'Helfer'} betanken` : null }),
      reset() { rate.reset(); t = null; },
    };
  },
  harpune: () => thrown({ msg: 'harpoon', range: (S) => S.harpRange, r: (S) => S.harpRadius, cd: (S) => S.harpCd, verb: 'Netz werfen', cans: true }),
  boje: () => thrown({ msg: 'buoy', range: (S) => S.buoyRange, r: (S) => S.buoyRadius, cd: (S) => S.buoyCd, verb: 'Boje werfen' }),
  drohne: () => thrown({ msg: 'drone', range: (S) => S.droneRange, r: (S) => S.droneRadius, cd: () => 0.6, verb: 'Drohne hinschicken', back: true }),
};
function thrown(o) {
  const aim = createAim(); let t = null;
  return {
    get aiming() { return aim.on; },
    step(dt, c) {
      if (o.back && c.rDown && !aim.on) return [{ send: { t: 'drone', back: true }, back: true }];
      if (aim.on && c.rDown) { aim.cancel(); t = null; return []; }
      const s = aim.step(c); if (!s || s === 'cancel') { t = null; return []; }
      t = groundTarget(c, o.range(c.S), o.r(c.S)); if (s !== 'fire') return [];
      const at = t; t = null;
      if (c.cd > 0) return [{ say: 'cool' }];
      if (o.cans && c.room <= 0) return [{ say: 'full' }];
      return [{ send: { t: o.msg, x: at.x, z: at.z }, at, cans: o.cans ? at.cans : null, cd: o.cd(c.S) }];
    },
    view(c) {
      if (!t) return { text: c.cd > 0 && !o.back ? `${o.verb}: noch ${secs(c.cd)}` : `[LMB] halten und zielen${o.back ? ' · [RMB] zurückrufen' : ''}` };
      const ok = c.cd <= 0 && !(o.cans && c.room <= 0);
      return { ring: t, arc: true, off: !ok, text: c.cd > 0 && !o.back ? `Noch ${secs(c.cd)}` : `Loslassen: ${o.verb} · ${o.cans ? cansText(t) : t.seen ? `${t.seen} Dose${t.seen > 1 ? 'n' : ''} im Kreis` : 'gerade nichts im Kreis'}` };
    },
    cancel() { t = null; return aim.cancel(); }, reset() { aim.cancel(); t = null; },
  };
}
export { DRINK };
