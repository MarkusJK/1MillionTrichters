// Fadenkreuz-Interaktion: Dosen, Sauger, Bordgeräte, Maschinen, Ping, Emote.
import { BUILDINGS, GRILL, ITEMS, fmt } from '../../shared/defs.js';
import { BEER } from './store.js';
import { upgradeInfo, lvOf } from './gameplay/blueprint.js';
import { lookDir, hitBuilding, hitPickup, hitFixture, inCone, hitWorld } from './gameplay/targeting.js';

const accepts = (b, k, order) => { const d = BUILDINGS[b]; if (b === 'versand') return !!order && order.kind === k && (order.done || 0) < order.n; return b === 'storage' ? BEER.has(k) : !!(d.in?.[k] || d.anyOf?.includes(k)); };
export const upText = (b, u) => (!u ? '' : u.max ? '' : !u.open ? '' : `[U] Mk ${u.next}: ${fmt(u.cost)} ${BUILDINGS[b].currency === 'pfand' ? 'Pfand' : 'Punkte'}${u.ok ? '' : ' (zu teuer)'}`);
const ROLLBACK = 1500;

export function createInteract({ store, send, player, models, ui, audio, toast }) {
  const pending = new Map();      // vorhergesagte Dosen: id → Zeitpunkt; bis der Server bestätigt unsichtbar
  let prompt, promptAt = 0, suckAcc = 0, pickCd = 0, useCd = 0, emoteAt = 0, pingAt = 0, fullAt = 0, upAt = 0, upHold = 0, flights = [];
  const I = {
    target: null, enabled: true, pending,
    free: () => Math.max(0, Math.floor(store.stats.carryCap) - store.carried() - pending.size),
    /** Liste fürs Rendern: Vorhergesagtes fliegt zur Hand und verschwindet. */
    display(now = performance.now()) {
      if (!pending.size && !flights.length) return store.pickups;
      const e = player.eye, out = store.pickups.filter((p) => !pending.has(p.id));
      flights = flights.filter((f) => now - f.at < f.dur);
      for (const { at, p, dur, still } of flights) { if (still) { out.push(p); continue; } const k = Math.max(0, (now - at) / dur), u = k * k; out.push({ ...p, w: 0, x: p.x + (e[0] - p.x) * u, y: p.y + (e[1] - 0.5 - p.y) * u + Math.sin(k * 3.14) * 0.25, z: p.z + (e[2] - p.z) * u }); }
      return out;
    },
    setPrompt(t, sticky = 0) {
      const now = performance.now(); if (!sticky && now < promptAt) return;
      if (sticky) promptAt = now + sticky;
      if (t === prompt) return; prompt = t; ui.setPrompt(t);
    },
    ping() { const n = performance.now(); if (n - pingAt < 700) return; pingAt = n; const [x, y, z] = hitWorld(store.buildings, store.act, player.eye, dir()); send({ t: 'ping', x: r2(x), y: r2(y), z: r2(z) }); },
    emote(id = 'dosenbier') { const n = performance.now(); if (n - emoteAt < 2500) return false; emoteAt = n; send({ t: 'emote', id }); return true; },
    fishing: null,
    /** Harpune: Dosen gehören schon uns, bleiben aber liegen, bis nach delay ms das Netz da ist. */
    expect(list, delay) { const at = performance.now(); for (const p of list) { pending.set(p.id, at); flights.push({ at, p, dur: delay, still: true }); } },
    /** Gebäude eine Stufe ausbauen; ohne Argument das anvisierte. */
    upgrade(b = I.target?.type === 'building' ? I.target.b : null) {
      if (!b) return false; const u = upgradeInfo(store, b); if (!u) { deny('Da gibt es nichts auszubauen.'); return false; }
      if (u.max) { deny('Mehr Mk geht nicht.'); return false; }
      if (!u.open) { deny(`Mk ${u.next} gibt es im Skilltree.`); return false; }
      if (!u.ok) { deny(BUILDINGS[b.b].currency === 'pfand' ? 'Zu wenig Pfand' : 'Zu wenig Punkte'); return false; }
      if (performance.now() - upAt < 250) return false; upAt = performance.now();
      send({ t: 'upgrade', x: b.x, z: b.z }); models.viewmodel.swing(); return true;
    },
    use() { useCd = 0.28; if (player.seat) return player.stand(); act('use'); },
    grab() { pickCd = 0.16; act('grab'); },
    rollback() { pending.clear(); flights = []; },
    update(dt) {
      const now = performance.now();
      for (const [id, at] of pending) if (now - at > ROLLBACK) pending.delete(id);
      findTarget();
      const busy = !I.enabled || !player.active || player.drinking;
      player.sucking = !busy && player.mouse.r && store.stats.suckRange > 0;
      if (player.sucking) suck(dt); else suckAcc = 0;
      pickCd -= dt; useCd -= dt;
      if (!busy && player.mouse.l && pickCd <= 0) { pickCd = 0.14; if (I.target?.type === 'pickup') act('grab', true); }
      if (!busy && player.keys.has('KeyE') && useCd <= 0) { useCd = 0.2; if (I.target?.type === 'building' && !I.target.wasps || I.target?.type === 'pickup') act('use', true); }
      if (!busy && player.keys.has('KeyU')) { upHold += dt; if (upHold > 0.7) { upHold = 0.2; const u = I.target?.type === 'building' && upgradeInfo(store, I.target.b); if (u && u.ok) I.upgrade(); } } else upHold = 0;
      if (I.enabled && !player.drinking && !I.aiming) I.setPrompt(player.active ? text() : null);
    },
  };
  const r2 = (v) => Math.round(v * 100) / 100, dir = () => lookDir(player.body.yaw, player.body.pitch);
  store.on('welcome', () => I.rollback());
  store.on('ent', (m) => { for (const [e, id] of m.del || []) if (e === 'p') pending.delete(id); });
  store.on('fx', (m) => { if (m.k === 'error') I.rollback(); });

  function findTarget() {
    const o = player.eye, d = dir(), S = store.stats, reach = S.reach + 0.5, prev = I.target;
    const hb = hitBuilding(store.buildings, o, d, reach + 0.6), hf = hitFixture(o, d, reach + 0.6);
    const hp = hitPickup(store.pickups, o, d, reach, pending, Math.min(hb?.t ?? 99, hf?.t ?? 99));
    let t = null;
    if (hp && (!hf || hp.off < 0.2)) t = { type: 'pickup', id: hp.p.id, p: hp.p };
    if (!t && hf && (!hb || hf.t < hb.t)) t = { type: hf.gimmick ? 'gimmick' : 'fixture', id: hf.f.id, f: hf.f };
    if (!t && hb) t = { type: 'building', id: hb.b.id, b: hb.b, wasps: store.machines[hb.b.id]?.state === 3 };
    I.target = t;
    if (t?.type !== prev?.type || t?.id !== prev?.id) models.highlight(I.enabled && t ? { type: t.type, id: t.id } : null);
  }
  const nameOf = (c) => ITEMS[c.k]?.name || c.k;
  const buf = (b) => store.machines[b.id]?.buf || 0;
  const putItem = (b) => store.you.carry.find((c) => c.n > 0 && accepts(b.b, c.k, store.orders.active)) || null;
  function helm() {
    const A = store.actDef(), done = store.total >= A.goal;
    if (store.won) return 'Orbit erreicht. Es gibt kein Zurück, nur Nachschub.';
    if (!done) return `Noch nicht. ${A.name}: ${fmt(store.total)} / ${fmt(A.goal)} Trichter`;
    return store.act >= 5 ? '[E] Eine Million. Offiziell machen!' : '[E] Leinen los!';
  }
  function gimmickText(f) {
    switch (f.id) {
      case 'leiter': return '[E] Aufs Dach klettern';
      case 'runter': return '[E] Runterklettern, oder einfach springen';
      case 'horn': return '[E] Tuten';
      case 'kuehlbox': return '[E] Eiskaltes nehmen';
      case 'musik': return '[E] Nächste Platte';
      case 'angel': return I.fishing === 'biss' ? '[E] Anschlagen!' : I.fishing ? 'Warten … [E] einholen' : '[E] Angel auswerfen';
      case 'grill': { const g = store.eco.grill ?? -1; return g < 0 ? '[E] Wurst auflegen' : g < GRILL.ready ? 'Noch roh. Geduld.' : g <= GRILL.burnt ? '[E] Wurst essen!' : '[E] Kohle entsorgen'; }
      default: return '[E] Hinlegen';
    }
  }
  function text() {
    if (player.seat) return '[E] Aufstehen';
    const t = I.target; if (!t) return null;
    if (t.type === 'gimmick') return gimmickText(t.f);
    if (t.type === 'pickup') { const n = t.p.n || 1; return I.free() ? `[LMB] ${n > 1 ? n + ' Dosen' : 'Dose'} nehmen` : store.beers() ? 'Hände voll. [F] trichtern' : 'Hände voll'; }
    if (t.type === 'fixture') {
      if (t.id === 'helm') return helm();
      if (t.id === 'pfandbox') { const n = store.empties(); return n ? `[E] ${fmt(n)}× Leergut abgeben` : 'Pfandkiste. Kein Leergut dabei'; }
      const best = store.records.slice(0, 3).map((r, i) => `${i + 1}. ${r.crew[0].toUpperCase() + r.crew.slice(1)} ${r.time.toFixed(2).replace('.', ',')} s`);
      return best.length ? 'Bestzeiten: ' + best.join(' · ') : 'Bestzeiten: noch leer. Blamabel.';
    }
    const b = t.b, d = BUILDINGS[b.b];
    if (t.wasps) return '[E] Wespen verscheuchen';
    if (d.size === 1 && b.b !== 'loo') return null;
    const u = upText(b.b, upgradeInfo(store, b)), name = d.name + (lvOf(b) > 1 ? ` Mk ${lvOf(b)}` : '');
    const put = putItem(b), n = buf(b), parts = [];
    if (put) parts.push(`[E] ${nameOf(put)} einlegen`);
    if (n > 0 && canTake(b)) parts.push(I.free() || d.out === 'empty' ? `${put ? '[LMB]' : '[E]'} entnehmen (${n})` : 'Hände voll');
    const st = store.machines[b.id]?.state, A = store.orders.active;
    const say = parts.length ? ': ' + parts.join(' · ') : b.b === 'versand' ? (A ? `: ${fmt(A.done || 0)} / ${fmt(A.n)} ${ITEMS[A.kind]?.name}` : ': kein Auftrag. [L] Leitstand') : st === 1 ? ': wartet auf Nachschub' : st === 2 ? ': Ausgang voll' : '';
    return name + say + (u ? ' · ' + u : '');
  }
  const canTake = (b) => b.b === 'storage' || !!BUILDINGS[b.b].out;
  function act(how, quiet) {
    const t = I.target; if (!t || !I.enabled) return;
    if (t.type === 'pickup') return pick(t.p, quiet);
    if (t.type === 'gimmick') {
      if (how !== 'use') return;
      if (t.id === 'leiter' || t.id === 'runter') { player.climb(t.id === 'leiter'); audio.play('step', { vol: 0.6 }); return; }
      if (t.id === 'grill' && (store.eco.grill ?? -1) >= 0 && store.eco.grill < GRILL.ready - 0.3) return deny('Noch roh. Finger weg.');
      send({ t: 'gimmick', id: t.id }); models.viewmodel.swing(); return;
    }
    if (t.type === 'fixture') {
      if (t.id === 'pfandbox') { if (store.empties()) { send({ t: 'deposit' }); models.fx('coins', { x: 4, y: 1, z: 0.6, count: 10 }); models.viewmodel.swing(); audio.play('deposit', { vol: 1 }); } else if (!quiet) deny('Kein Leergut dabei'); }
      if (t.id === 'helm') { if (store.total >= store.actDef().goal && !store.won) send({ t: 'advance' }); else if (!quiet && !store.won) deny(`Noch ${fmt(store.actDef().goal - store.total)} Trichter bis zum Ablegen`); }
      return;
    }
    if (t.wasps) { send({ t: 'fix', id: t.id }); models.viewmodel.swing(); return; }
    const put = putItem(t.b);
    if (how === 'use' && put) { send({ t: 'put', id: t.id }); models.viewmodel.swing(); return; }
    if (canTake(t.b) && buf(t.b) > 0) {
      if (!I.free() && BUILDINGS[t.b.b].out !== 'empty') { if (!quiet) deny('Hände voll'); return; }
      send({ t: 'take', id: t.id }); models.viewmodel.swing();
    }
  }
  function deny(msg) { const n = performance.now(); if (n - fullAt < 900) return; fullAt = n; toast(msg, 'info'); audio.play('error', { vol: 0.5 }); }
  function take(list) {
    const now = performance.now(), ids = [];
    for (const p of list) { pending.set(p.id, now); flights.push({ at: now, p, dur: 110 + 40 * Math.hypot(p.x - player.eye[0], p.y - player.eye[1], p.z - player.eye[2]) }); ids.push(p.id); }
    if (!ids.length) return;
    if (!send({ t: 'pick', ids })) return I.rollback();
    audio.play('pick', { vol: 0.8 });
  }
  function pick(p, quiet) {
    let room = I.free(); if (!room) { if (!quiet) deny(store.beers() ? 'Hände voll. F drücken, dann wird das was.' : 'Hände voll'); return; }
    const list = [p], r = store.stats.pickRadius; room--;
    const near = store.pickups.filter((q) => q !== p && !pending.has(q.id)).map((q) => [Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), q]).filter((e) => e[0] <= r).sort((a, b) => a[0] - b[0]);
    for (const [, q] of near) { if (!room--) break; list.push(q); }
    take(list); models.viewmodel.swing();
  }
  function suck(dt) {
    const room = I.free(), S = store.stats; if (!room) { deny('Hände voll'); return; }
    suckAcc = Math.min(suckAcc + dt * S.suckRate, Math.max(1, S.suckRate * 0.25));
    if (suckAcc < 1) return;
    const list = inCone(store.pickups, player.eye, dir(), S.suckRange, 0.87, pending).slice(0, Math.min(room, Math.floor(suckAcc)));
    suckAcc -= list.length; take(list);
  }
  return I;
}
