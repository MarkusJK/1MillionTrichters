// Fabriksimulation: Bänder, Maschinen, Faktoren. Kennt weder Spieler noch Netzwerk.
import { ACTS, BUILDINGS, ITEM_KINDS, DIRS, BASE_LOO, BASE_POWER, DRINKS, HULL, ORDERS, PONTON, TIERS, WURST, maxTier, outCell, outCell2 } from '../../shared/defs.js';

// Raster über alles, was Deck oder Ponton werden kann, plus eine Zelle Rand (dann kann eine Wegsuche nicht umbrechen)
const far = (f) => Math.max(...ACTS.map((a, i) => f(a.deck, PONTON.margin[i])));
const GX = far((d, m) => m - d.x0) + 1, W = GX + far((d, m) => d.x1 + m) + 1, GZ = far((d, m) => 9 + m - HULL.z0) + 1, H = GZ + far((d, m) => d.z1 + m) + 1;
const EPS = 0.001, GAP = 0.5;
export const TUNNEL_MAX = 6; // Positionsdifferenz, also bis 5 Zellen dazwischen
export const OUT_MAX = 3, IN_OPS = 4;
const PEAK_TAU = 600; // so langsam vergisst der Leitstand, was eine Linie konnte (Steg zu = Linie steht)
const FLOW_TAU = 20; // Glättung der Warenströme in s
const BEST = [...DRINKS].reverse(); // Maschinen greifen zuerst zum Besten
const AUX = new Set(['hops', 'dose']);  // Zutaten, die nicht zur Menge zählen (außer bei sum)
const ONE = { speed: 1, need: 1 };
const TAKES = {};
for (const [b, d] of Object.entries(BUILDINGS)) {
  const t = {};
  for (const k of ITEM_KINDS) t[k] = b === 'storage' ? true : b === 'korb' ? DRINKS.includes(k) : !!(d.in?.[k] || d.anyOf?.includes(k));
  TAKES[b] = t;
}
const isConv = (b) => b === 'belt' || b === 'splitter' || b === 'filter' || b === 'tunnel';
const SPEED = { kettle: 'brewSpeed', sudhaus: 'brewSpeed', presse: 'canSpeed', filler: 'canSpeed', limo: 'mixSpeed', mixer: 'mixSpeed', bocktank: 'bockSpeed', dom: 'domSpeed', cooler: 'coolSpeed', hops: 'hopsSpeed', refiner: 'refineSpeed', funnelbot: 'funnelSpeed', megafunnel: 'funnelSpeed', moonfunnel: 'funnelSpeed' };

/** Laufzeitobjekt aus Speicherdaten bzw. frischem {id,b,x,z,r}. */
export function makeBuilding(o) {
  const d = BUILDINGS[o.b], c = isConv(o.b);
  const m = {
    id: o.id, b: o.b, x: o.x, z: o.z, r: o.r, lv: o.lv || 1, paid: o.paid || 0,
    items: (o.items || []).map((i) => ({ ...i })), rr: o.rr || 0, lastF: o.lastF ?? -1, want: o.want ? [...o.want] : [-9, -9, -9, -9, -9],
    stuck: !!o.stuck, inb: {}, out: (o.out || []).map((i) => ({ ...i })), cur: o.cur ? { ...o.cur } : null, prog: o.prog || 0, wasp: !!o.wasp,
    out2: (o.out2 || []).map((i) => ({ ...i })), k: d.filter ? (ITEM_KINDS.includes(o.k) ? o.k : 'cold') : o.b === 'storage' ? o.out?.[0]?.k ?? null : undefined, // Kiste: angezeigter Inhalt
    // abgeleitet
    def: d, conv: c, split: o.b === 'splitter' || !!d.filter, filter: !!d.filter, nx2: null, nxf2: 0, machine: !!d.time, store: o.b === 'storage' || o.b === 'korb', mixed: o.b === 'korb', cap: 40, tier: null, v: 0, sub: 1, takes: TAKES[o.b], pier: o.b === 'versand',
    len: 1, nx: null, nxf: 0, outs: null, outD: null, feeds: 0, exitOf: null, entry: false, speed: 0, need: 1, caps: {}, dj: 0, fxAt: -9, fxN: 0, util: 0,
  };
  if (m.machine) for (const k of ITEM_KINDS) if (m.takes[k] || (m.pier && ORDERS.kinds.includes(k))) m.inb[k] = [...(o.inb?.[k] || [])];
  m.kinds = m.pier ? ORDERS.kinds : d.anyOf ? BEST.filter((k) => d.anyOf.includes(k)) : null;
  m.ins = d.in ? Object.entries(d.in) : null;
  return m;
}
export function dumpBuilding(m) {
  const o = { id: m.id, b: m.b, x: m.x, z: m.z, r: m.r, lv: m.lv, paid: m.paid };
  if (m.filter) o.k = m.k;
  if (m.conv) Object.assign(o, { items: m.items.map((i) => ({ ...i })), rr: m.rr, lastF: m.lastF, want: [...m.want], stuck: m.stuck });
  else if (m.machine || m.store) Object.assign(o, { inb: structuredClone(m.inb), out: m.out.map((i) => ({ ...i })), cur: m.cur && { ...m.cur }, prog: m.prog, wasp: m.wasp, out2: m.out2.map((i) => ({ ...i })) });
  return o;
}

/**
 * @param state gemeinsamer Spielzustand (buildings, act, nextId, tick)
 * @param hooks {funnel(m,k,n), pfand(n), ship(n), room() Auftrag nimmt noch an, booked(n) Ware am Steg angenommen, wurst(n) Treber verbraten}
 */
export function createFactory(state, hooks) {
  const grid = new Array(W * H).fill(null);
  const solid = new Uint8Array(W * H); // nicht begehbar (alles außer Bändern)
  const made = {}, used = {}; for (const k of ITEM_KINDS) made[k] = used[k] = 0;
  let pierTakes = TAKES.versand;
  let order = [], machines = [], stats = null;
  const info = { looF: 1, powF: 1, loo: [0, BASE_LOO], pow: [0, BASE_POWER], counts: {} };
  const at = (x, z) => (x < -GX || x >= W - GX || z < -GZ || z >= H - GZ ? null : grid[(z + GZ) * W + x + GX]);

  const entryOk = (t, f, from) => !t.conv || (t.exitOf ? t.exitOf === from : f !== (t.r + 2) % 4);
  function target(from, d) {
    const t = at(from.x + DIRS[d][0], from.z + DIRS[d][1]);
    return t && entryOk(t, d, from) ? t : null;
  }

  /** Nur nach Bauen/Abreißen/Drehen: Nachbarschaften und Reihenfolge (flussabwärts zuerst). */
  function rebuild() {
    grid.fill(null); solid.fill(0);
    const bs = state.buildings, conv = [];
    machines = []; info.counts = {};
    for (const m of bs) {
      const s = m.def.size;
      for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) { const c = (m.z + GZ + j) * W + m.x + i + GX; grid[c] = m; if (!m.conv) solid[c] = 1; }
      info.counts[m.b] = (info.counts[m.b] || 0) + 1;
      m.nx = null; m.outs = null; m.feeds = 0; m.exitOf = null; m.entry = false; m.len = 1;
      if (m.conv) conv.push(m); else if (m.machine || m.store) { machines.push(m); if (m.pier) m.takes = pierTakes; }
    }
    // Tunnel in Fahrtrichtung gierig paaren, unabhängig von der Baureihenfolge
    const tun = conv.filter((m) => m.b === 'tunnel').sort((a, b) => (a.x * DIRS[a.r][0] + a.z * DIRS[a.r][1]) - (b.x * DIRS[b.r][0] + b.z * DIRS[b.r][1]) || a.id - b.id);
    for (const a of tun) {
      if (a.exitOf) continue;
      for (let i = 1; i <= TUNNEL_MAX; i++) {
        const t = at(a.x + DIRS[a.r][0] * i, a.z + DIRS[a.r][1] * i);
        if (t && t.b === 'tunnel' && t.r === a.r && !t.exitOf && !t.entry) { a.entry = true; a.len = i; t.exitOf = a; break; }
      }
    }
    for (const m of conv) if (m.exitOf) { m.exitOf.nx = m; m.exitOf.nxf = 4; m.feeds++; }
    for (const m of conv) {
      if (m.entry) { /* schon verbunden */ }
      else if (m.split) {
        m.outD = [m.r, (m.r + 1) % 4, (m.r + 3) % 4]; m.outs = m.outD.map((d) => target(m, d));
        for (const t of m.outs) if (t) t.feeds++;
      } else { m.nx = target(m, m.r); m.nxf = m.r; if (m.nx) m.nx.feeds++; }
      for (const it of m.items) { if (it.p > m.len) it.p = m.len - EPS; if (m.split && it.o >= 0 && !m.outs[it.o]) it.o = -1; }
    }
    for (const m of machines) {
      const [x, z] = outCell(m.b, m.x, m.z, m.r), t = at(x, z);
      m.nx = t && entryOk(t, m.r, m) ? t : null; m.nxf = m.r; if (m.nx) m.nx.feeds++;
      if (m.def.out2) {
        const [x2, z2] = outCell2(m.b, m.x, m.z, m.r), t2 = at(x2, z2), f = (m.r + 2) % 4;
        m.nx2 = t2 && entryOk(t2, f, m) ? t2 : null; m.nxf2 = f; if (m.nx2) m.nx2.feeds++;
      }
    }
    order = []; const seen = new Set();
    for (const s of conv) {
      const st = [[s, false]];
      while (st.length) {
        const [m, done] = st.pop();
        if (done) { order.push(m); continue; }
        if (seen.has(m)) continue;
        seen.add(m); st.push([m, true]);
        for (const t of m.outs || [m.nx]) if (t?.conv && !seen.has(t)) st.push([t, false]);
      }
    }
    const djs = bs.filter((m) => m.b === 'dj');
    for (const m of machines) {
      m.dj = 0; const h = m.def.size / 2;
      for (const d of djs) if (Math.hypot(m.x + h - d.x - 1, m.z + h - d.z - 1) <= d.def.radius) m.dj++;
    }
    if (stats) refresh(stats);
  }

  /** Nach Stufen-, Akt- oder Bauänderung: alle Faktoren cachen. */
  function refresh(s) {
    stats = s;
    let lb = 0, ls = BASE_LOO, pb = 0, ps = BASE_POWER;
    for (const m of state.buildings) {
      const T = (m.tier = TIERS[m.b]?.[m.lv - 1] || ONE), l = (m.def.loo || 0) * (m.def.loo > 0 ? T.need : T.supply || 1), p = (m.def.power || 0) * (m.def.power > 0 ? T.need : T.supply || 1);
      if (l > 0) lb += l; else ls -= l;
      if (p > 0) pb += p; else ps -= p;
    }
    ls *= s.looCap; ps *= s.powerCap; pb *= s.powerUse;
    const on = state.act >= 3;
    info.loo = [lb, ls]; info.pow = [pb, ps];
    info.looF = on && lb ? Math.max(0.15, Math.min(1, ls / lb)) : 1;
    info.powF = on && pb ? Math.max(0.15, Math.min(1, ps / pb)) : 1;
    // Verteiler, Sortierer und Tunnel laufen mit dem besten freigeschalteten Band
    const best = TIERS.belt[Math.min(maxTier('belt'), 1 + (state.shop.u_belt || 0)) - 1].speed;
    for (const m of order) m.v = s.beltSpeed * (m.b === 'belt' ? m.tier.speed : best);
    for (const m of machines) {
      if (m.store) { m.cap = Math.round(m.mixed ? m.tier.cap * s.korbCap : m.def.cap * s.storageCap); continue; }
      m.need = m.b === 'packer' ? Math.max(1, Math.round(s.packSize) * (m.tier.pack || 1)) : 1;
      for (const k in m.inb) m.caps[k] = IN_OPS * (m.def.in ? m.def.in[k] : m.need);
      m.speed = m.tier.speed * s.machineSpeed * (SPEED[m.b] ? s[SPEED[m.b]] : 1) * (1 + s.djBonus * m.dj * info.powF)
        * (m.def.power > 0 ? info.powF : 1) * (m.def.funnel ? info.looF : 1) / m.def.time;
    }
  }

  function hasRoom(t, k) {
    if (!t.takes[k]) return false;
    if (t.pier && !hooks.room()) return false;
    return t.store ? t.out.length < t.cap && (t.mixed || !t.out.length || t.out[0].k === k) : t.inb[k].length < t.caps[k];
  }
  function accept(t, k, n, f) {
    if (!hasRoom(t, k)) return false;
    if (t.store) t.out.push(f && t.mixed ? { k, n, f: 1 } : { k, n }); else t.inb[k].push(n);
    if (t.pier) hooks.booked(n);
    return true;
  }
  // Reißverschluss: wer zuletzt durfte, wartet, solange ein anderer Zulauf ansteht
  function mustYield(t, f) {
    if (t.feeds < 2 || t.lastF !== f) return false;
    for (let i = 0; i < 5; i++) if (i !== f && t.want[i] >= state.tick - 1) return true;
    return false;
  }
  function push(t, it, f, p) { it.p = p; it.f = f === 4 ? t.r : f; it.o = -1; t.items.push(it); t.lastF = f; t.want[f] = -9; }

  function pickOut(b, it, except) {
    for (let i = 0; i < 3; i++) {
      const o = (b.rr + i) % 3, t = b.outs[o];
      if (!t || o === except || (b.filter && (o === 0) !== (it.k === b.k))) continue; // Sortierer: eigene Ware geradeaus, Rest zur Seite
      const n = t.items.length;
      if (t.conv ? (!n || t.items[n - 1].p >= GAP || (!t.stuck && except < 0)) : hasRoom(t, it.k)) { it.o = o; if (!b.filter || o) b.rr = (o + 1) % 3; return true; }
    }
    return false;
  }

  function stepConv(b, adv) {
    const its = b.items;
    if (!its.length) { b.stuck = false; return; }
    const it = its[0], len = b.len;
    let np = it.p + adv, moved = false;
    if (np > len - GAP) {
      let t = b.nx, f = b.nxf, hold = len - EPS;
      if (b.split) {
        if (it.o < 0) pickOut(b, it, -1);
        if (it.o < 0) { t = null; hold = 0.5; } else { t = b.outs[it.o]; f = b.outD[it.o]; }
      }
      if (!t) { if (np > hold) np = hold; }
      else if (t.conv) {
        const ti = t.items, room = ti.length ? ti[ti.length - 1].p - GAP : 1 - EPS;
        if (np >= len && room >= 0 && !mustYield(t, f)) {
          its.shift(); const q = Math.min(np - len, room); push(t, it, f, q); np = len + q; moved = true;
        } else {
          if (np >= len) { t.want[f] = state.tick; if (b.split) pickOut(b, it, it.o); }
          const lim = Math.min(len - EPS, len + room); if (np > lim) np = lim;
        }
      } else if (np >= len) {
        if (accept(t, it.k, it.n)) { its.shift(); moved = true; } else { np = len - EPS; if (b.split) pickOut(b, it, it.o); }
      }
    }
    let prev = np, delta = adv, i = 0;
    if (!moved) { if (np < it.p) prev = np = it.p; delta = np - it.p; it.p = np; i = 1; }
    for (; i < its.length; i++) {
      const a = its[i]; let q = a.p + adv; if (q > prev - GAP) q = prev - GAP; if (q < a.p) q = a.p;
      delta = q - a.p; a.p = q; prev = q;
    }
    b.stuck = delta < 1e-6;
  }

  function emit(m, out, t, f) {
    while (out.length) {
      let i = 0;
      if (!t || (!t.conv && !t.takes[out[0].k])) {
        if (m.store && t) { i = out.findIndex((o) => t.takes[o.k]); if (i < 0) return; }
        else if (out[0].k === 'empty' && !m.store) { out.shift(); continue; } // kein Abnehmer: verfällt
        else return;
      }
      const o = out[i], on = o.f ? o.n * (m.tier.chill || 1) : o.n;
      if (t.conv) {
        const ti = t.items;
        if ((ti.length && ti[ti.length - 1].p < GAP) || mustYield(t, f)) { t.want[f] = state.tick; return; }
        push(t, { id: state.nextId++, k: o.k, n: on, p: 0, f: 0, o: -1 }, f, 0);
      } else if (!accept(t, o.k, on)) return;
      if (m.mixed) made[o.k] += on; // Handarbeit kommt hier in die Fabrik
      if (i) out.splice(i, 1); else out.shift();
    }
  }

  /** Nimmt Zutaten für einen Vorgang. cur = {k,n} beschreibt, was herauskommt bzw. konsumiert wird. */
  function start(m) {
    if (m.out.length >= OUT_MAX) return false;
    const q = m.inb;
    if (m.kinds) {
      for (const k of m.kinds) if (q[k].length >= m.need) {
        let n = 0; for (let i = 0; i < m.need; i++) n += q[k].shift();
        if (m.b !== 'packer') used[k] += n; // Umpacken ist kein Verbrauch
        m.cur = { k, n }; return true;
      }
      return false;
    }
    if (!m.ins) { m.cur = { k: m.def.out, n: m.b === 'malt' ? stats.maltBatch : m.b === 'limo' ? stats.maltBatch * stats.brewBatch : 1 }; return true; } // Limo hält mit dem Sud mit
    for (const [k, c] of m.ins) if (q[k].length < c) return false;
    let n = 0;
    for (const [k, c] of m.ins) for (let i = 0; i < c; i++) { const v = q[k].shift(); used[k] += v; if (m.def.sum || !AUX.has(k)) n += v; }
    m.cur = { k: m.def.out || m.ins[0][0], n };
    if (m.def.out2) { m.cur.n2 = n; m.cur.n = n * stats.brewBatch * (m.def.batch || 1); }
    return true;
  }
  function finish(m) {
    const { k, n, n2 } = m.cur; m.cur = null;
    if (n2 && state.act >= WURST.act && m.out2.length < WURST.treberBuffer) { m.out2.push({ k: m.def.out2, n: n2 }); made[m.def.out2] += n2; }
    if (m.def.funnel) { hooks.funnel(m, k, n); if (m.def.out) { m.out.push({ k: 'empty', n }); made.empty += n; } }
    else if (m.b === 'pfand') hooks.pfand(n);
    else if (m.pier) hooks.ship(n);
    else if (m.def.wurst) hooks.wurst(n);
    else { m.out.push({ k, n }); if (m.b !== 'packer') made[k] += n; }
  }
  function stepMachine(m, dt) {
    if (m.out.length) emit(m, m.out, m.nx, m.nxf);
    if (m.nx2 && m.out2.length) emit(m, m.out2, m.nx2, m.nxf2);
    if (m.store || m.wasp) return;
    m.util += ((m.cur ? 1 : 0) - m.util) * Math.min(1, dt / 5);
    if (!m.cur && !start(m)) { m.prog = 0; return; }
    let sp = m.speed; if (m.out2.length >= WURST.treberBuffer) sp *= WURST.slow;
    m.prog += dt * sp;
    while (m.prog >= 1 - 1e-9) {
      finish(m); m.prog = Math.max(0, m.prog - 1); if (m.out.length) emit(m, m.out, m.nx, m.nxf);
      if (!start(m)) { m.prog = 0; break; }
    }
  }

  function step(dt) {
    // Jedes Band macht nur so viele Teilschritte, wie sein Tempo verlangt (höchstens eine halbe Zelle je Schritt)
    let sub = 1; for (let i = 0; i < order.length; i++) { const m = order[i]; m.sub = Math.max(1, Math.ceil((m.v * dt) / 0.5 - 1e-9)); if (m.sub > sub) sub = m.sub; }
    for (let s = 0; s < sub; s++) for (let i = 0; i < order.length; i++) { const m = order[i]; if (s < m.sub) stepConv(m, (m.v * dt) / m.sub); }
    for (let i = 0; i < machines.length; i++) stepMachine(machines[i], dt);
    const a = Math.min(1, dt / FLOW_TAU), pm = 60 / dt;
    for (let i = 0; i < ITEM_KINDS.length; i++) {
      const k = ITEM_KINDS[i], f = state.flow[k];
      f[0] += (made[k] * pm - f[0]) * a; f[1] += (used[k] * pm - f[1]) * a; made[k] = used[k] = 0;
      state.peak[k] = Math.max(f[0], state.peak[k] * (1 - dt / PEAK_TAU));
    }
  }

  const tier = (n) => (n < 6 ? 0 : n < 24 ? 1 : n < 100 ? 2 : n < 1000 ? 3 : 4);
  function itemRows() {
    const rows = [];
    for (const b of order) for (const it of b.items) {
      const p = it.p;
      if (b.entry ? p > 0.6 : b.exitOf && p < 0.4) continue; // unter Deck
      const d = p < 0.5 ? DIRS[it.f] : DIRS[b.split && it.o >= 0 ? b.outD[it.o] : b.r];
      rows.push([it.id, ITEM_KINDS.indexOf(it.k), tier(it.n), Math.round((b.x + 0.5 + d[0] * (p - 0.5)) * 100) / 100, Math.round((b.z + 0.5 + d[1] * (p - 0.5)) * 100) / 100]);
    }
    return rows;
  }
  const machineRow = (m) => [m.id, Math.round(m.prog * 100) / 100, m.wasp ? 3 : m.store || m.cur ? 0 : m.out.length >= OUT_MAX ? 2 : 1, m.out.length, 0, m.out2.length];
  /** Von Hand aufs Band legen */
  function lay(m, k, n) {
    const l = m.items.length; if (!m.conv || m.exitOf || (l && m.items[l - 1].p < GAP)) return false;
    push(m, { id: state.nextId++, k, n, p: 0, f: 0, o: -1 }, m.r, 0); return true;
  }

  /** Welche Sorte die Stege annehmen (null = zu). Beim Wechsel fliegt der Rest vom Steg ins Wasser. */
  function setPier(kind, clear) {
    pierTakes = { ...TAKES.versand }; if (kind) pierTakes[kind] = true;
    for (const m of machines) if (m.pier) { m.takes = pierTakes; if (clear) { for (const k in m.inb) m.inb[k].length = 0; m.cur = null; m.prog = 0; } }
  }
  /** Je Maschinentyp [läuft, wartet, blockiert, Wespen]. Kurze Lücken zwischen zwei Vorgängen zählen als laufend. */
  function mach() {
    const o = {};
    for (const m of machines) if (m.machine) (o[m.b] ||= [0, 0, 0, 0])[!m.wasp && m.util > 0.5 ? 0 : machineRow(m)[2]]++;
    return o;
  }

  return { lay, hasRoom, solid, GX, GZ, W, H, setPier, mach, at, rebuild, refresh, step, accept, itemRows, machineRow, info, machines: () => machines };
}
