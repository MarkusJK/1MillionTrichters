// Werkzeugleiste: Auswahl, Eingabe → gameplay/tools/logic.js, sofortige Rückmeldung, Versand.
import { TOOLS, fmt } from '../../../shared/defs.js';
import { TOOL, accepts, cycleTool } from './tools/logic.js';
import { createPreview } from './tools/preview.js';
import { lookDir } from './targeting.js';

const SAY = { full: 'Hände voll. F drücken, dann wird das was.', tank: 'Kanister voll. F trichtern oder mit Rechtsklick in eine Maschine pusten.', empty: 'Kanister ist leer.', where: 'Maschine oder Kiste anvisieren, die das nimmt.', machine: 'Da ist keine Maschine.', cool: 'Noch nicht bereit.', ammo: 'Kein Bier im Magazin. Erst Dosen sammeln.', aim: 'Kein Ziel in Reichweite.' };
export function createToolbelt({ store, send, player, scene, camera, models, audio, interact, toast }) {
  const tools = Object.fromEntries(TOOLS.map((t) => [t.id, TOOL[t.id]()])), see = createPreview(scene, camera), vm = models.viewmodel;
  let wasL = false, wasR = false, spent = 0, sayAt = 0, last = 'hand', T = 0, used = null, blowAt = 0, shotAt = null;
  const now = () => performance.now(), at = (e) => [e.x, e.y ?? 0.5, e.z];
  const B = {
    tools, get id() { return store.tool; }, get aiming() { return !!tools[store.tool].aiming; }, get sucking() { return !!tools.sauger.sucking && store.tool === 'sauger'; }, get blowing() { return !!tools.sauger.blowing && store.tool === 'sauger'; },
    index: () => TOOLS.findIndex((t) => t.id === store.tool),
    select(id, by = 'key') {
      const t = TOOLS.find((x) => x.id === id); if (!t) return false;
      if (!store.hasTool(id)) { if (by === 'key') { toast(`${t.name} gibt es im Kiosk (K).`, 'info'); audio.play('error', { vol: 0.35 }); } return false; }
      if (id === store.tool) { if (by === 'key' && id !== 'hand' && last !== id) return B.select(last, 'swap'); return true; }     // nochmal drücken = zurück zum vorigen
      tools[store.tool].reset?.(); last = store.tool; store.tool = id; wasL = player.mouse.l; wasR = player.mouse.r;
      audio.play('tool', { vol: 0.7 }); for (const k in held) delete held[k]; store.emit('tool', { id, by }); return true;
    },
    slot(n) { const t = TOOLS[n - 1]; if (t) B.select(t.id); },
    wheel(dir) { const id = cycleTool(store.tool, dir, store.hasTool); if (id !== store.tool) B.select(id, 'wheel'); },
    cancel() { return !!tools[store.tool].cancel?.(); },
    update(dt, active) {
      T += dt; if (!store.hasTool(store.tool)) store.tool = 'hand';
      const id = store.tool, tool = tools[id], m = player.mouse;
      if (!active) { tool.reset?.(); pose('hold', false); pose('alt', false); pose('aim', false); see.show(null, player, dt, T); wasL = m.l; wasR = m.r; return null; }
      const S = store.stats, hands = interact.free(), tankRoom = store.hasTool('sauger') ? Math.max(0, Math.floor(S.suckTank + 1e-6) - store.tank.length - interact.pendingIn('tank')) : 0;
      const c = {
        l: m.l, r: m.r, lDown: m.l && !wasL, lUp: !m.l && wasL, rDown: m.r && !wasR, S, act: store.act, eye: player.eye, dir: lookDir(player.body.yaw, player.body.pitch), now: now(),
        pickups: store.pickups, pending: interact.pending, room: hands + tankRoom, tankRoom, tank: store.tank, buildings: store.buildings, players: store.players, npcs: store.npcs, me: store.me, order: store.orders.active,
        ammo: Math.max(0, store.beers() - spent), cd: store.cdLeft(id), machine: (b) => store.machines[b.id], held: (b) => interact.held(b),
      };
      wasL = m.l; wasR = m.r;
      for (const a of tool.step(dt, c)) run(id, a, c);
      const v = tool.view(c); see.show(v, player, dt, T); pose('hold', B.sucking || (id === 'pistole' && m.l && c.ammo > 0)); pose('alt', B.blowing); pose('aim', B.aiming);
      vm.setTank(id === 'pistole' ? Math.min(1, c.ammo / Math.max(1, Math.floor(S.carryCap))) : store.tank.length / Math.max(1, Math.floor(S.suckTank))); return v;
    },
  };
  function say(k) { const n = now(); if (n - sayAt < 900) return; sayAt = n; toast(SAY[k], 'info'); audio.play('error', { vol: 0.45 }); }
  function run(id, a, c) {
    if (a.swing) vm.use('fire');
    if (a.say) return say(a.say);
    if (!send(a.send)) return;
    if (a.cd) { store.cooldowns[id] = { until: now() + a.cd * 1000, dur: a.cd }; used = { id, at: now() }; }
    switch (id) {
      case 'kescher': {
        vm.use('fire', { n: a.cans.length }); audio.play('net2', { vol: 1 }); see.pop(); player.punch(a.cans.length ? 2.2 : 0.8);
        models.fx('net', { pid: store.me, x: a.at.x, y: a.at.y, z: a.at.z, n: 0 });          // Platscher; die Beute fliegt aus ihrer echten Lage (interact.scoop)
        if (a.cans.length) { interact.scoop(a.cans, a.at); a.cans.slice(0, 7).forEach((_, i) => setTimeout(() => audio.play('pick', { vol: 0.55 + i * 0.06 }), 90 + i * 48)); setTimeout(() => models.fx('points', { x: a.at.x, y: a.at.y + 0.8, z: a.at.z, text: '+' + a.cans.length, size: 0.24 + Math.min(0.3, a.cans.length * 0.03), life: 0.8 }), 110); }
        break;
      }
      case 'sauger': if (a.cans) { interact.take(a.cans, 'tank'); audio.play('pick', { vol: 0.5 }); } else if (a.target && T - blowAt > 0.18) { blowAt = T; const i = c.tank.find((x) => accepts(a.target, x.k, c.order, c.held(a.target))); models.fx('blow', { pid: store.me, id: a.target.id, k: i?.k, count: 1 }); audio.play('drop', { vol: 0.4 }); } break;
      case 'zange': vm.use('fire'); player.punch(1.5); setTimeout(() => { audio.play('wrench', { vol: 1 }); models.fx('wrench', { pid: store.me, id: a.target.id }); }, 90); break;
      case 'megafon': vm.use('fire'); player.punch(1.5); audio.play('mega', { vol: 0.7 }); audio.shout(store.myCrew?.id || 'richard', 'Dosenbier saufn!'); models.fx('mega', { pid: store.me }); break;
      case 'pistole': spent++; shotAt = a.target; vm.use('fire'); player.punch(0.5); audio.play('gun', { vol: 0.8 }); models.fx('gun', { pid: store.me, e: a.target.e, id: a.target.id }); setTimeout(() => audio.play('splat', { vol: 0.5, pos: at(a.target) }), 120 + a.target.dist * 45); break;
      case 'harpune': { const delay = 160 + a.at.dist * 18; vm.use('fire', { cd: c.S.harpCd }); audio.play('harpoon', { vol: 0.9 }); player.punch(3); if (a.cans.length) setTimeout(() => audio.play('net', { vol: 0.7 }), delay); models.fx('harpoon', { pid: store.me, x: a.at.x, y: a.at.y, z: a.at.z, n: a.cans.length }); interact.expect(a.cans, delay); break; }
      case 'boje': vm.use('fire', { cd: c.S.buoyCd }); audio.play('buoy', { vol: 0.9 }); models.fx('buoy', { pid: store.me, x: a.at.x, y: a.at.y, z: a.at.z }); break;
      case 'drohne': vm.use('fire'); audio.play('drone', { vol: 0.8 }); if (a.back) toast('Drohne kommt zurück.', 'info'); else models.fx('drone', { pid: store.me, x: a.at.x, y: a.at.y, z: a.at.z }); break;
    }
  }
  /** Eigener Treffer bestätigt: Zahl übers Ziel */
  B.hit = (n) => { if (shotAt) models.fx('points', { x: shotAt.x, y: shotAt.y + 0.5, z: shotAt.z, text: '+' + fmt(n), size: 0.28, life: 0.9 }); };
  // Dauerbewegungen ans Viewmodel, nur bei Wechsel
  const held = {}; function pose(k, on) { on = !!on; if (held[k] !== on) { held[k] = on; vm.use(k, on); } }
  store.on('you', () => { spent = 0; });
  store.on('fx', (m) => { if (m.k !== 'error') return; spent = 0; if (used && now() - used.at < 900 && used.id !== 'megafon') delete store.cooldowns[used.id]; used = null; });   // Wurf abgelehnt: sofort wieder bereit
  // Neues Werkzeug: wer noch mit bloßen Händen dasteht, hält es sofort.
  store.on('levels', (m) => {
    const o = owned(), was = known || o, neu = [...o].filter((x) => !was.has(x)); known = o; if (neu.length !== 1) return; const id = neu[0], t = TOOLS.find((x) => x.id === id)
    const mine = m.by === store.me; if (mine || store.tool === 'hand') B.select(id, 'buy');
    toast(`${t.name}! Taste ${TOOLS.indexOf(t) + 1}${store.tool === id ? ', liegt schon in der Hand' : ''}.`, 'success'); audio.play('record', { vol: 0.7 });
    models.fx('confetti', { x: player.body.x - Math.sin(player.body.yaw) * 1.6, y: player.eye[1] - 0.3, z: player.body.z - Math.cos(player.body.yaw) * 1.6, count: 50 });
  });
  let known = null; const owned = () => new Set(TOOLS.filter((t) => store.hasTool(t.id)).map((t) => t.id));
  store.on('welcome', () => { known = owned(); spent = 0; if (!store.hasTool(store.tool)) store.tool = 'hand'; });
  return B;
}
