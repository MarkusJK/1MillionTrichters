// Fadenkreuz-Interaktion: Dosen, Sauger, Bordgeräte, Maschinen, Ping, Emote.
import { BED_Y, BUILDINGS, GRILL, ITEMS, ITEM_KINDS, TRUHEN, canUpgrade, fmt, tierName } from '../../shared/defs.js';
import { lvOf } from './gameplay/blueprint.js';
import { upgradePrompt } from './ui/tiers.js';
import { accepts, createHoldKey } from './gameplay/tools/logic.js';
import { lookDir, hitBuilding, hitPickup, hitFixture, hitWorld } from './gameplay/targeting.js';

const ROLLBACK = 1500;

const HAND = new Set(ITEM_KINDS.filter((k) => k !== 'empty'));
export function createInteract({ store, send, player, models, ui, audio, toast, openKiosk = () => {}, openFilter = () => {} }) {
  const pending = new Map();      // vorhergesagte Dosen: id → {at, into:'hand'|'tank'}; bis der Server bestätigt unsichtbar
  const eKey = createHoldKey({ hold: 0.4, repeat: 0.25 }), tKey = createHoldKey({ hold: 0.45, repeat: 99 });
  let prompt, promptAt = 0, pickCd = 0, emoteAt = 0, pingAt = 0, fullAt = 0, upAt = 0, upHold = 0, flights = [];
  const I = {
    target: null, enabled: true, pending,
    free: () => Math.max(0, Math.floor(store.stats.carryCap) - store.carried() - I.pendingIn('hand')),
    pendingIn(w) { let n = 0; for (const q of pending.values()) n += q.into === w; return n; },
    /** Sorte in einer Lagerkiste, soweit bekannt */
    held: (b) => store.machines[b.id]?.kind || b.k || null,
    /** Liste fürs Rendern: Vorhergesagtes fliegt zur Hand und verschwindet. */
    display(now = performance.now()) {
      if (!pending.size && !flights.length) return store.pickups;
      const e = player.eye, out = store.pickups.filter((p) => !pending.has(p.id));
      flights = flights.filter((f) => now - f.at < f.dur);
      for (const { at, p, dur, still, via } of flights) {
        if (still) { out.push(p); continue; }
        if (via) { out.push(scoopPose(p, via, (now - at) / dur, e)); continue; } const k = Math.max(0, (now - at) / dur), u = k * k; out.push({ ...p, w: 0, x: p.x + (e[0] - p.x) * u, y: p.y + (e[1] - 0.5 - p.y) * u + Math.sin(k * 3.14) * 0.25, z: p.z + (e[2] - p.z) * u }); }
      return out;
    },
    setPrompt(t, sticky = 0) {
      const now = performance.now(); if (!sticky && now < promptAt) return;
      if (sticky) promptAt = now + sticky;
      if (t === prompt) return; prompt = t; ui.setPrompt(t);
    },
    ping() { const n = performance.now(); if (n - pingAt < 700) return; pingAt = n; const [x, y, z] = hitWorld(store.buildings, store.deck, player.eye, dir()); send({ t: 'ping', x: r2(x), y: r2(y), z: r2(z) }); },
    emote(id = 'dosenbier') { const n = performance.now(); if (n - emoteAt < 2500) return false; emoteAt = n; send({ t: 'emote', id }); return true; },
    fishing: null,
    /** Harpune: Dosen gehören schon uns, bleiben aber liegen, bis nach delay ms das Netz da ist. */
    expect(list, delay) { const at = performance.now(); for (const p of list) { pending.set(p.id, { at, into: 'hand' }); flights.push({ at, p, dur: delay, still: true }); } },
    /** Kescher: Dosen fliegen erst in den Netzkreis, dann zur Hand. */
    scoop(list, via) { const at = performance.now(); list.forEach((p, i) => { pending.set(p.id, { at, into: 'hand' }); flights.push({ at: at + i * 14, p, dur: 330, via }); }); },
    take(list, into = 'hand') { const now = performance.now(); for (const p of list) { pending.set(p.id, { at: now, into }); if (into === 'tank') continue;           // den Flug in die Düse zeichnen die Modelle
      flights.push({ at: now, p, dur: 110 + 40 * Math.hypot(p.x - player.eye[0], p.y - player.eye[1], p.z - player.eye[2]) }); } },
    /** Gebäude eine Stufe ausbauen; ohne Argument das anvisierte. */
    upgrade(b = I.target?.type === 'building' ? I.target.b : null) {
      if (!b) return false; if (!canUpgrade(b.b)) { deny('Da gibt es keine bessere Stufe.'); return false; }
      const u = upgradePrompt(store, b); if (!u.next) { deny(`${u.name}: besser geht nicht.`); return false; }
      if (!u.open) { deny(u.text ? u.text.replace('[K]', '(K)') + '.' : `${tierName(b.b, u.next)} kommt erst später.`); return false; }
      if (!u.ok) { deny(u.text); return false; }
      if (performance.now() - upAt < 250) return false; upAt = performance.now();
      send({ t: 'upgrade', x: b.x, z: b.z }); models.viewmodel.swing(); return true;
    },
    /** E gedrückt. Eindeutiges passiert sofort; bei Maschinen mit Inhalt entscheidet kurz/gehalten. */
    use() {
      if (player.seat) return player.stand();
      const t = I.target; if (!t || !I.enabled) return;
      if (t.type === 'building' && !t.wasps && !BUILDINGS[t.b.b].filter && takeable(t.b)) { eKey.press(); return; }
      act('use');
    },
    /** T: sofort das letzte Stück ablegen, gehalten den Rest. */
    drop() { if (!store.you.carry.length) return deny('Nichts zum Ablegen.'); dropNow(false); tKey.press(); },
    toolText: null,
    grab() { if (store.tool !== 'hand') return; pickCd = 0.16; act('grab'); },
    rollback() { pending.clear(); flights = []; },
    update(dt) {
      const now = performance.now();
      for (const [id, at] of pending) if (now - at.at > ROLLBACK) pending.delete(id);
      findTarget();
      const busy = !I.enabled || !player.active || player.drinking;
      const ev = eKey.step(dt, !busy && player.keys.has('KeyE'));
      if (ev === 'tap') act('use'); else if (ev) takeOut(ev === 'repeat');
      if (tKey.step(dt, !busy && player.keys.has('KeyT')) === 'hold' && store.you.carry.length) dropNow(true);
      const k = eKey.k || (store.you.carry.length ? tKey.k : 0); store.holdRing = k > 0.12 ? { k, what: eKey.k ? 'take' : 'drop' } : null;
      pickCd -= dt;
      if (!busy && store.tool === 'hand' && player.mouse.l && pickCd <= 0) { pickCd = 0.14; if (I.target?.type === 'pickup') act('grab', true); }
      if (!busy && player.keys.has('KeyU')) { upHold += dt; if (upHold > 0.7) { upHold = 0.2; const u = I.target?.type === 'building' && upgradePrompt(store, I.target.b); if (u && u.ok) I.upgrade(); } } else upHold = 0;
      if (I.enabled && !player.drinking) I.setPrompt(player.active ? mix() : null);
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
    const tr = !t && store.eco.truhe && TRUHEN[store.act];
    if (tr && Math.hypot(o[0] - tr[0], o[1] - BED_Y, o[2] - tr[1]) < 3.4) t = { type: 'gimmick', id: 'truhe', f: { id: 'truhe' } };
    I.target = t;
    if (t?.type !== prev?.type || t?.id !== prev?.id) models.highlight(I.enabled && t ? { type: t.type, id: t.id } : null);
  }
  const nameOf = (c) => ITEMS[c.k]?.name || c.k;
  const buf = (b) => (store.machines[b.id]?.buf || 0) + (store.machines[b.id]?.buf2 || 0);
  const putItem = (b) => store.you.carry.find((c) => c.n > 0 && accepts(b, c.k, store.orders.active, I.held(b))) || null;
  const takeable = (b) => canTake(b) && buf(b) > 0;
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
      case 'heck': return '[E] Heckleiter hoch aufs Dach';
      case 'heckrunter': return '[E] Heckleiter runter';
      case 'truhe': return '[E] Truhe aufbrechen';
      case 'horn': return '[E] Tuten';
      case 'kuehlbox': return '[E] Eiskaltes nehmen';
      case 'musik': return '[E] Nächste Platte';
      case 'angel': return I.fishing === 'biss' ? '[E] Anschlagen!' : I.fishing ? 'Warten … [E] einholen' : '[E] Angel auswerfen';
      case 'grill': { const g = store.eco.grill ?? -1; return g < 0 ? '[E] Wurst auflegen' : g < GRILL.ready ? 'Noch roh. Geduld.' : g <= GRILL.burnt ? '[E] Wurst essen!' : '[E] Kohle entsorgen'; }
      default: return '[E] Hinlegen';
    }
  }
  // Werkzeugtext gewinnt, wo das Werkzeug gerade etwas Bestimmtes tun würde.
  function mix() {
    const T = I.toolText, t = I.target?.type, w = store.tool; if (!T || w === 'hand') return text();
    return !t || t === 'pickup' || I.toolBusy || (t === 'building' && !I.target.wasps && ['sauger', 'pistole'].includes(w)) ? T : text();
  }
  function text() {
    if (player.seat) return '[E] Aufstehen';
    const t = I.target; if (!t) return null;
    if (t.type === 'gimmick') return gimmickText(t.f);
    if (t.type === 'pickup') { const n = t.p.n || 1, k = t.p.k || 'cold', what = k === 'cold' ? (t.p.g === 2 ? `Kiste, ${fmt(n)} Dosen,` : t.p.g === 1 ? `Sixpack, ${fmt(n)} Dosen,` : n >= 2 ? fmt(n) + ' Dosen' : 'Dose') : `${n > 1 ? fmt(n) + '× ' : ''}${ITEMS[k].name}`; return I.free() || k === 'empty' ? `[${store.tool === 'hand' ? 'LMB' : 'E'}] ${what} nehmen` : store.beers() ? 'Hände voll. [F] trichtern' : 'Hände voll. [T] ablegen'; }
    if (t.type === 'fixture') {
      if (t.id === 'helm') return helm();
      if (t.id === 'pfandbox') { const n = store.empties(); return n ? `[E] ${fmt(n)}× Leergut abgeben` : 'Pfandkiste. Kein Leergut dabei'; }
      if (t.id === 'kiosk') return '[E] Kiosk: Werkzeug und Maschinen gegen Pfand';
      const best = store.records.slice(0, 3).map((r, i) => `${i + 1}. ${r.crew[0].toUpperCase() + r.crew.slice(1)} ${r.time.toFixed(2).replace('.', ',')} s`);
      return best.length ? 'Bestzeiten: ' + best.join(' · ') : 'Bestzeiten: noch leer. Blamabel.';
    }
    const b = t.b, d = BUILDINGS[b.b];
    if (t.wasps) return '[E] Wespen verscheuchen';
    if (d.filter) return `Sortierer: ${b.k ? ITEMS[b.k].name + ' geradeaus, Rest zur Seite' : 'lässt alles durch'} · [E] einstellen`;
    if (d.size === 1 && b.b !== 'loo') return last() ? `[T] ${nameOf(last())} aufs Band` : null;
    const u = upgradePrompt(store, b).text, name = tierName(b.b, lvOf(b));
    const put = putItem(b), n = buf(b), parts = [];
    if (put) { const all = b.b === 'korb' ? store.you.carry.filter((c) => accepts(b, c.k)).length : 0; parts.push(all > 1 ? `[E] alle ${all} Biere einlegen` : `[E] ${nameOf(put)} einlegen`); }
    if (n > 0 && canTake(b)) parts.push(I.free() || d.out === 'empty' ? `[E] halten: entnehmen (${n})` : 'Hände voll');
    const st = store.machines[b.id]?.state, A = store.orders.active;
    const say = parts.length ? ': ' + parts.join(' · ') : b.b === 'versand' ? (A ? `: ${fmt(A.done || 0)} / ${fmt(A.n)} ${ITEMS[A.kind]?.name}` : ': kein Auftrag. [L] Leitstand') : st === 1 ? ': wartet auf Nachschub' : st === 2 ? ': Ausgang voll' : '';
    return name + say + (u ? ' · ' + u : '');
  }
  const last = () => store.you.carry.at(-1) || null;
  /** Bewegungskurve der Kescherbeute: zur Netzmitte, hochreißen, zur Hand. */
  function scoopPose(p, via, k, e) {
    k = Math.max(0, Math.min(1, k)); const a = Math.min(1, k / 0.38), b = Math.max(0, (k - 0.38) / 0.62), ea = 1 - (1 - a) ** 2, eb = b * b, mx = p.x + (via.x - p.x) * ea * 0.8, mz = p.z + (via.z - p.z) * ea * 0.8, my = Math.max(p.y, via.y) + ea * 0.55;
    return { ...p, w: 0, x: mx + (e[0] - mx) * eb, y: my + (e[1] - 0.45 - my) * eb + Math.sin(b * Math.PI) * 0.3, z: mz + (e[2] - mz) * eb };
  }
  function dropNow(all) {
    const t = I.target, m = { t: 'drop' }, L = last(); if (!L) return; if (all) m.all = true;
    if (t?.type === 'building') { const b = t.b, d = BUILDINGS[b.b]; if (['belt', 'splitter', 'tunnel', 'filter'].includes(b.b)) { m.x = b.x; m.z = b.z; m.id = b.id; } else if ((all ? store.you.carry : [L]).some((c) => accepts(b, c.k, store.orders.active, I.held(b)))) m.id = b.id; else if (d.size > 1) toast(`${tierName(b.b, lvOf(b))} will kein ${nameOf(L)}. Liegt jetzt davor.`, 'info'); }
    send(m); models.viewmodel.swing(); audio.play('drop', { vol: 0.7 });
  }
  function takeOut(quiet) {
    const t = I.target; if (t?.type !== 'building' || !takeable(t.b)) return;
    if (!I.free() && BUILDINGS[t.b.b].out !== 'empty') { if (!quiet) deny('Hände voll. T legt was ab.'); return; }
    send({ t: 'take', id: t.id }); models.viewmodel.swing(); audio.play('take', { vol: 0.6 });
  }
  const canTake = (b) => b.b === 'storage' || b.b === 'korb' || !!BUILDINGS[b.b].out || !!BUILDINGS[b.b].out2;
  function act(how, quiet) {
    const t = I.target; if (!t || !I.enabled) return;
    if (t.type === 'pickup') return pick(t.p, quiet);
    if (t.type === 'gimmick') {
      if (how !== 'use') return;
      if (t.id === 'heck' || t.id === 'heckrunter') { player.climb(t.id === 'heck', true); audio.play('step', { vol: 0.6 }); return; }
      if (t.id === 'leiter' || t.id === 'runter') { player.climb(t.id === 'leiter'); audio.play('step', { vol: 0.6 }); return; }
      if (t.id === 'grill' && (store.eco.grill ?? -1) >= 0 && store.eco.grill < GRILL.ready - 0.3) return deny('Noch roh. Finger weg.');
      send({ t: 'gimmick', id: t.id }); models.viewmodel.swing(); return;
    }
    if (t.type === 'fixture') {
      if (t.id === 'pfandbox') { if (store.empties()) { send({ t: 'deposit' }); models.fx('coins', { x: 4, y: 1, z: 0.6, count: 10 }); models.viewmodel.swing(); audio.play('deposit', { vol: 1 }); } else if (!quiet) deny('Kein Leergut dabei'); }
      if (t.id === 'kiosk') { openKiosk(); return; }
      if (t.id === 'helm') { if (store.total >= store.actDef().goal && !store.won) send({ t: 'advance' }); else if (!quiet && !store.won) deny(`Noch ${fmt(store.actDef().goal - store.total)} Trichter bis zum Ablegen`); }
      return;
    }
    if (t.wasps) { send({ t: 'fix', id: t.id }); models.viewmodel.swing(); return; }
    if (how !== 'use') return;
    if (BUILDINGS[t.b.b].filter) { openFilter(t.b); return; }
    if (putItem(t.b)) { send({ t: 'put', id: t.id }); models.viewmodel.swing(); audio.play('put', { vol: 0.7 }); return; }
    if (takeable(t.b)) deny('E gedrückt halten zum Entnehmen.');
    else { const L = store.you.carry.find((c) => HAND.has(c.k)); if (L && BUILDINGS[t.b.b].size > 1) deny(`${nameOf(L)} passt hier nicht rein. T legt es ab.`); }
  }
  function deny(msg) { const n = performance.now(); if (n - fullAt < 900) return; fullAt = n; toast(msg, 'info'); audio.play('error', { vol: 0.5 }); }
  function take(list) {
    if (!list.length) return; I.take(list);
    if (!send({ t: 'pick', ids: list.map((p) => p.id) })) return I.rollback();
    audio.play('pick', { vol: 0.8 });
  }
  function pick(p, quiet) {
    let room = I.free(); if (!room && p.k !== 'empty') { if (!quiet) deny(store.beers() ? 'Hände voll. F drücken, dann wird das was.' : 'Hände voll'); return; }
    const list = [p], r = store.stats.pickRadius; room--;
    const near = store.pickups.filter((q) => q !== p && !pending.has(q.id)).map((q) => [Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), q]).filter((e) => e[0] <= r).sort((a, b) => a[0] - b[0]);
    for (const [, q] of near) { if (!room--) break; list.push(q); }
    take(list); models.viewmodel.swing();
  }
  return I;
}
