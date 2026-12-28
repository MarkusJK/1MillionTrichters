// Ablauf ums Trichter-Minispiel: starten, verketten, Ergebnis, persönliche Bestzeit.
import { createFunnel, timeBonus } from '../funnel.js';
import { readLocal, writeLocal } from './settings.js';
import { fmt } from '../../../shared/defs.js';

/** Dosen je Vorgang: Schluck × Anzahl Trichter. */
export const gulp = (S) => Math.max(1, Math.floor(S.gulpCans + 1e-6)) * Math.max(1, Math.floor((S.dual || 1) + 1e-6));
export function createDrink({ store, send, player, models, ui, audio, toast, card, now = () => performance.now() }) {
  let f = null, ht = 1, consumed = 0, queued = false, lastDone = 0, foamed = 0, needRelease = false;
  const key = () => '1mt.best.' + (store.myCrew?.id || '');
  const D = {
    get active() { return !!f; }, get state() { return f; },
    ready: () => store.beers() - consumed,
    press() {
      if (f) { if (f.progress > 0.75) queued = true; return; }
      if (D.ready() <= 0) { toast(store.pickups.length ? 'Kein Bier in der Hand. Dosen liegen an Deck und im See.' : 'Kein Bier in der Hand.', 'info'); audio.play('error', { vol: 0.5 }); return; }
      const S = store.stats; ht = S.handTime * (katerOn() ? 1.3 : 1) * (store.buffLeft('mega') > 0 ? S.megaHand : 1);
      f = createFunnel({ handTime: ht, handFoam: S.handFoam }); foamed = 0; queued = false; needRelease = false;
      player.drinking = true; send({ t: 'drink', start: true }); audio.play('open', { vol: 0.9 }); card.hide();
    },
    cancel(silent) { if (!f) return false; end(); if (!silent) toast('Abgesetzt. Bier bleibt voll.', 'info'); return true; },
    update(dt) {
      card.update(dt);
      if (!f) {
        if (player.active && player.keys.has('KeyF') && lastDone && now() - lastDone > 220 && D.ready() > 0 && !needRelease) D.press();
        return;
      }
      const hold = player.mouse.l || player.keys.has('Space') || player.keys.has('KeyF');
      f.update(dt, { hold });
      if (f.foamed > foamed) { foamed = f.foamed; audio.play('foam', { vol: 0.9 }); }
      ui.funnelHud({ pressure: f.pressure, zone: f.zone, progress: f.progress, time: f.time, foam: f.foam });
      models.viewmodel.funnel(f.progress, f.pressure, f.foam);
      if (f.done) finish();
    },
  };
  const katerOn = () => (store.eco.kater || 0) > 0;
  store.on('you', () => { consumed = 0; });
  store.on('welcome', () => { consumed = 0; if (f) end(); });
  function end() { f = null; player.drinking = false; ui.funnelHud(null); models.viewmodel.funnel(null); }
  function finish() {
    const time = Math.round(f.time * 1000) / 1000, clean = f.clean, cans = Math.min(gulp(store.stats), D.ready());
    const old = parseFloat(readLocal(key())) || null, record = !old || time < old, again = queued;
    end(); lastDone = now(); consumed += cans; queued = false;
    if (record) writeLocal(key(), String(time));
    send({ t: 'drink', time, clean });
    const bonus = timeBonus(time, ht);
    const res = { time, clean, cans, bonus, best: record ? time : old, record: record && !!old, first: !old };
    store.emit('result', res); audio.play(res.record ? 'record' : 'done', { vol: 0.9 });
    card.show(res);
    if (again && D.ready() > 0) D.press();
  }
  return D;
}

/** Ergebnis-Bierdeckel als Ersatz, falls die UI keinen eigenen zeigt (sie hört auf 'result'). */
export function createCard(root, wanted = () => true) {
  const el = document.createElement('div'); el.id = 'funnel-result'; el.hidden = true; root.appendChild(el);
  let left = 0;
  const de = (v, n) => v.toFixed(n).replace('.', ',');
  return {
    el,
    show(r) {
      if (!wanted()) return;
      const add = (c, t) => { const d = document.createElement('div'); d.className = c; d.textContent = t; el.appendChild(d); };
      el.textContent = ''; add('t', de(r.time, 2) + ' s'); add('b', `Zeitbonus ×${de(r.bonus, 2)}`);
      add('n', r.clean ? 'Sauber, kein Schaum' : 'Geschäumt. Serie futsch');
      add('r', r.record ? 'Persönliche Bestzeit!' : r.first ? 'Erste Zeit steht' : `Bestzeit ${de(r.best, 2)} s`);
      if (r.cans > 1) add('n', fmt(r.cans) + ' Dosen auf einmal');
      el.classList.toggle('rec', r.record); el.hidden = false; left = 1.9;
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    },
    hide() { el.hidden = true; left = 0; },
    update(dt) { if (left > 0 && (left -= dt) <= 0) el.hidden = true; },
  };
}
