// Engpass-Suche. Rein: Zustand rein, genau ein Befund raus. Kein DOM, testbar unter node.
// Rechnet nur mit gemessenen Werten (eco.flow, eco.mach), deshalb stimmen Skilltree, DJ und Bauteilstufen automatisch mit.
// Wer was herstellt und frisst, kommt aus BUILDINGS: neue Rezepte brauchen hier keine Zeile.
import { BUILDINGS, BUILDING_IDS, DRINKS, ITEMS, THIRST, TIERS, WURST, maxTier } from '../../../shared/defs.js';
import { shopAct, shopById } from '../../../shared/shop.js';
import { FULL, canBuild, deckUse, nameOf, openTier, typeName } from './tiers.js';

const GOOD = { warm: 'warmes Bier', dose: 'neue Dosen', export: 'Export', limo: 'Limo' };
export const good = (k) => GOOD[k] || ITEMS[k].name;
const power = (b, lv) => { const T = TIERS[b]?.[lv - 1]; return T ? T.supply || T.speed : 1; };
const cap = (t) => t[0].toUpperCase() + t.slice(1);
export const PRODUCER = {}; for (const b of BUILDING_IDS) { const o = BUILDINGS[b].out; if (o && o !== 'same' && o !== 'empty') (PRODUCER[o] ||= []).push(b); }
const eats = (b, k) => !!BUILDINGS[b].in?.[k], SINKS = BUILDING_IDS.filter((b) => BUILDINGS[b].funnel).reverse(), rank = (k) => DRINKS.indexOf(k);
const LIMIT = 0.3; // ab diesem Anteil wartender oder blockierter Maschinen ist es ein Befund, kein Rauschen

/** Was der aktuelle Durst für die Fabrik heißt. → {kind, share 0..1, made, text} | null. thirst: {kind,next} */
export function thirstTip(s) {
  const t = s.thirst, flow = s.eco?.flow || {}; if (s.act < THIRST.act || !t?.kind) return null; const k = t.kind, drunk = DRINKS.reduce((a, d) => a + (flow[d]?.[1] || 0), 0), made = flow[k]?.[0] || 0, used = flow[k]?.[1] || 0;
  const share = drunk > 0 ? Math.min(1, used / drunk) : 0, next = t.next && t.next !== k ? ` Danach ${ITEMS[t.next].name}: jetzt schon in Kisten sammeln.` : '';
  if (made < 0.5) return { kind: k, share, made, text: `Gerade entsteht kein ${ITEMS[k].name}. Kisten leeren oder aussitzen.${next}` };
  if (used < made * 0.6) return { kind: k, share, made, text: `${ITEMS[k].name} wird kaum getrunken. Per Sortierer auf die Trichter lenken.${next}` };
  return { kind: k, share, made, text: `${ITEMS[k].name} läuft auf die Trichter.${next}` };
}

/** s: {act, buildings, unlock:Set, eco:{looF,powF,loo,pow,flow,mach}, stats, thirst?}
 *  → {id, level:'bad'|'warn'|'ok', title, text, tip, b:Typ zum Zeigen|null} */
export function findBottleneck(s) {
  const mach = s.eco.mach || {}, flow = s.eco.flow || {}, S = s.stats || {}, num = (b) => s.buildings.filter((x) => x.b === b).length;
  const st = (b) => { const a = mach[b] || [0, 0, 0, 0], n = a[0] + a[1] + a[2] + a[3]; return { n, run: n ? a[0] / n : 0, wait: n ? a[1] / n : 0, block: n ? a[2] / n : 0, wasp: a[3] || 0 }; };
  const have = (b) => st(b).n > 0, un = (b) => canBuild(s, b), name = (b, n = 2) => (num(b) ? typeName(s, b, n) : nameOf(b, 1, n)), reach = (b) => BUILDINGS[b].act <= s.act;
  const out = (id, level, title, text, tip, b = null) => ({ id, level, title, text, tip, b: b && num(b) ? b : null });
  const room = () => (s.act >= 2 && deckUse(s) > FULL ? ' Kein Platz? Ponton anlegen: B, Seite Platz.' : '');
  const get = (b, n = 1) => { if (!un(b)) return `${nameOf(b, 1)} am Kiosk kaufen`; const l = openTier(s, b); return `Noch ${n} ${nameOf(b, l, n)} bauen`; };
  /** base = fehlende Leistung in Stufe-1-Bauteilen. Tauschen schlägt Danebenstellen: „2 Einkochtöpfe auf Braukessel tauschen“ */
  const fix = (b, base) => {
    if (!un(b)) return get(b) + '.'; const all = s.buildings.filter((x) => x.b === b), top = openTier(s, b), lvs = all.map((x) => x.lv || 1), low = Math.min(...lvs, 9), cap9 = (v) => Math.max(1, Math.min(Math.ceil(v - 1e-6) || 1, Math.max(6, all.length)));
    const build = `${cap9(base / power(b, top))} ${nameOf(b, top, cap9(base / power(b, top)))} bauen`; if (!all.length) return `Noch ${build}.` + room();
    if (low < top) { const k = Math.min(lvs.filter((l) => l === low).length, cap9(base / (power(b, top) - power(b, low)))); return `${k} ${nameOf(b, low, k)} auf ${nameOf(b, top)} tauschen (U) oder noch ${build}.`; }
    const it = shopById['u_' + b]; if (top < maxTier(b) && it && shopAct(it, top - 1) <= s.act) return `${nameOf(b, top + 1)} am Kiosk freischalten und tauschen, oder noch ${build}.`; return `Noch ${build}.` + room();
  };
  const avg = (b) => { const all = s.buildings.filter((x) => x.b === b); return all.length ? all.reduce((a, x) => a + power(b, x.lv || 1), 0) / all.length : 1; };
  const more = (b, need) => fix(b, need * avg(b)); // need = fehlende Bauteile im heutigen Schnitt
  // Wie viele Maschinen vom Typ p fehlen, damit die wartenden c satt werden?
  const missing = (p, c, kind) => { const P = st(p), C = st(c), made = (flow[kind]?.[0] || 0) / Math.max(0.5, P.run * P.n), ate = (flow[kind]?.[1] || 0) / Math.max(0.5, C.run * C.n); return made > 0 && ate > 0 ? (ate * C.wait * C.n) / made : C.wait * P.n || 1; };

  const sinks = SINKS.filter(have), types = Object.keys(mach).filter((b) => BUILDINGS[b] && have(b));
  if (!types.length) return out('leer', 'ok', 'Noch keine Fabrik', 'An Bord läuft bisher nichts von allein.', s.act < 2 ? 'Mit B: Dosenkorb, Holzband, Trichterständer. In dieser Reihenfolge.' : 'Mit B eine Malzsack-Rutsche setzen, dahinter einen Einkochtopf.');
  const wasp = types.find((b) => st(b).wasp); if (wasp) return out('wespen', 'bad', 'Wespen', `Belagern: ${name(wasp, 1)}. Da geht gerade nichts.`, 'Hingehen und E drücken.', wasp);

  // Strom und Klo bremsen alles, deshalb zuerst. Der schlimmere von beiden gewinnt.
  if (s.act >= 3) {
    const loo = s.eco.looF ?? 1, pow = s.eco.powF ?? 1;
    if (Math.min(loo, pow) < 0.97) {
      const p = pow <= loo, b = p ? 'solar' : 'loo', [need, has] = (p ? s.eco.pow : s.eco.loo) || [0, 0], each = p ? -BUILDINGS.solar.power * (S.powerCap || 1) : -BUILDINGS.loo.loo * (S.looCap || 1);
      const f = Math.round((p ? pow : loo) * 100);
      return out(p ? 'strom' : 'klo', 'bad', p ? 'Strom reicht nicht' : 'Zu wenig Klos', p ? `Alle Maschinen laufen nur mit ${f} %.` : `Alles, was trichtert, läuft nur mit ${f} %.`, fix(b, (need - has) / each), b);
    }
  }
  if (!sinks.length) return out('senke', 'bad', 'Keiner trichtert', 'Bier entsteht, aber keine Maschine trinkt es.', get('funnelbot') + '.', types[0]);

  // Treber: so viel fällt an, wie Malz in Kessel und Sudhaus geht. Was keiner holt, halbiert das Brautempo.
  const brew = BUILDING_IDS.filter((b) => BUILDINGS[b].out2 === 'treber' && have(b)), [tMade = 0, tUsed = 0] = flow.treber || [], tank = have('bocktank') ? 0.6 : 0.85, grist = Math.max(tMade, (flow.malt?.[1] || 0) * tank);
  const treber = () => {
    if (s.act < WURST.act || !brew.length || grist < 3 || tUsed >= grist * 0.7) return null;
    const G = st('grill'), per = tUsed > 1 && G.run * G.n > 0.2 ? tUsed / (G.run * G.n) : 60, n = Math.max(1, Math.ceil((grist - tUsed) / per)), idle = have('grill') && G.wait >= LIMIT;
    return out('treber', 'bad', 'Treber staut sich', `${cap(name(brew[0]))} ersticken daran und brauen bis zu ${Math.round((1 - WURST.slow) * 100)} % langsamer.`, idle ? `${name('grill')} warten: Band vom hinteren Ausgang dorthin legen.` : have('grill') ? more('grill', n) : get('grill', Math.min(n, 4)) + ' und hinten anschließen.', have('grill') && !idle ? 'grill' : brew[0]);
  };

  // Von der Senke rückwärts: wartet sie, liegt es am Lieferanten. Wartet der auch, eins weiter.
  const upstream = (c, kinds, seen = []) => {
    const makers = kinds.flatMap((k) => (PRODUCER[k] || []).filter(have).map((p) => [p, k])).filter(([p]) => !seen.includes(p));
    if (!makers.length) { const p = kinds.flatMap((x) => PRODUCER[x] || []).find(un) || kinds.flatMap((x) => PRODUCER[x] || []).find(reach); if (!p) return out('fehlt', 'bad', `${cap(good(kinds[0]))} fehlt`, `${name(c)} warten, aber niemand liefert.`, 'Band prüfen, notfalls von Hand einlegen.', c); const k = BUILDINGS[p].out; return out('fehlt-' + p, 'bad', `${cap(good(k))} fehlt`, `${name(c)} warten, aber niemand liefert.`, get(p) + '.', c); }
    const stuck = makers.find(([p]) => st(p).block >= LIMIT);
    if (stuck) return out('weg-' + stuck[0], 'bad', 'Stau auf dem Band', `${name(stuck[0])} werden nichts los, ${name(c)} warten. Dazwischen klemmt es.`, have('packer') || !un('packer') ? 'Weg abgehen: Pfeile, Lücken, volles Band, falscher Sortierer.' : 'Weg prüfen oder Fassabfüller davor, der fasst Bier zusammen.', stuck[0]);
    const dry = makers.filter(([p]) => st(p).wait >= LIMIT && BUILDINGS[p].in && !seen.includes(p)).sort((a, b) => st(b[0]).wait - st(a[0]).wait)[0];
    if (dry && seen.length < 8) return upstream(dry[0], scarce(dry[0]), [...seen, dry[0]]);
    const [p, k] = makers.sort((a, b) => st(b[0]).run - st(a[0]).run)[0];
    if (brew.includes(p)) { const t = treber(); if (t) return t; } // mehr Kessel helfen nicht, wenn die vorhandenen im Treber stehen
    return out('zuwenig-' + p, 'bad', `Engpass: ${name(p)}`, `${name(c)} warten auf ${good(k)}.`, more(p, missing(p, c, k)), p);
  };
  // Bei mehreren Zutaten zählt die, von der relativ zum Verbrauch am wenigsten entsteht. Leere Dosen kommen von den Trichtern, nicht aus der Produktion.
  const scarce = (b) => { const ks = Object.keys(BUILDINGS[b].in), cover = (k) => (flow[k]?.[0] || 0) / Math.max(0.01, flow[k]?.[1] || 0); return [ks.sort((x, y) => cover(x) - cover(y))[0]]; };
  const beerFor = (b) => BUILDINGS[b].anyOf.slice().sort((x, y) => rank(y) - rank(x)).filter((k) => (PRODUCER[k] || []).some(have) && (flow[k]?.[1] || 0) > 0);
  const thirsty = sinks.filter((b) => st(b).wait >= LIMIT).sort((a, b) => st(b).wait * BUILDINGS[b].funnel * st(b).n - st(a).wait * BUILDINGS[a].funnel * st(a).n)[0];
  if (thirsty) {
    if (num('korb') && !brew.length && !have('malt')) return out('korb', 'bad', 'Dosen gehen aus', `${name(thirsty)} warten auf Nachschub aus dem Korb.`, s.act >= 2 && openTier(s, 'korb') < 2 ? 'Volle Hände, E am Korb. Oder Fangkorb am Kiosk: der sammelt selbst.' : 'Volle Hände, dann E am Dosenkorb.', 'korb');
    const main = beerFor(thirsty).sort((x, y) => (flow[y][1]) - (flow[x][1]))[0], built = BUILDINGS[thirsty].anyOf.filter((k) => (PRODUCER[k] || []).some(have)).sort((x, y) => rank(y) - rank(x))[0], k = main || built;
    if (k === undefined && BUILDINGS[thirsty].anyOf.length === 1) return upstream(thirsty, BUILDINGS[thirsty].anyOf); return upstream(thirsty, k ? [k] : ['warm']);
  }
  const t0 = treber(); if (t0) return t0;

  // Senken satt, aber davor staut es: dann ist der Abnehmer zu langsam.
  const full = sinks.find((b) => st(b).block >= LIMIT);
  if (full) return out('leergut', 'bad', 'Leergut staut sich', `${name(full)} werden ihre Dosen nicht los.`, more(have('presse') && !have('pfand') ? 'presse' : 'pfand', st('pfand').n * 0.5 || 1), full);
  for (const b of BUILDING_IDS.filter((x) => BUILDINGS[x].in && BUILDINGS[x].out).reverse()) if (have(b) && st(b).block >= LIMIT) {
    const k = BUILDINGS[b].out, users = BUILDING_IDS.filter((c) => have(c) && eats(c, k)).sort((x, y) => st(y).run - st(x).run), best = sinks.filter((x) => BUILDINGS[x].anyOf.includes(k)).sort((x, y) => st(y).run - st(x).run)[0], t = users[0] && st(users[0]).run > 0.6 && !(best && st(best).run > 0.9) ? users[0] : best || users[0] || sinks[0];
    return out('voll-' + t, 'warn', `Engpass: ${name(t)}`, `${name(b)} stauen sich, weil dahinter zu langsam ${SINKS.includes(t) ? 'getrunken' : 'gearbeitet'} wird.`, more(t, st(b).block * st(t).n), t);
  }
  // Zutat wartet auf Zutat, obwohl die Trichter satt sind: verschenkte Maschine
  const lazy = BUILDING_IDS.filter((b) => have(b) && BUILDINGS[b].in && BUILDINGS[b].out && st(b).wait >= 0.5).reverse()[0];
  if (lazy) { const r = upstream(lazy, scarce(lazy), [lazy]); if (!(r.id === 'fehlt' || r.id === 'fehlt-' + lazy)) return { ...r, level: 'warn' }; }
  const [made = 0, used = 0] = flow.empty || []; if (made > 5 && used < made * 0.6) return out('pfand', 'warn', 'Leergut verfällt', `${Math.round((1 - used / made) * 100)} % der Dosen bringen kein Pfand.`, have('pfand') && st('pfand').wait >= LIMIT ? `${name('pfand')} warten: Band vom Trichterausgang dorthin legen.` : more('pfand', have('pfand') ? ((made - used) / Math.max(1, used)) * st('pfand').n : 1), have('pfand') ? 'pfand' : sinks[0]);
  if (s.act >= 3) { const [ln, lh] = s.eco.loo || [0, 1], [pn, ph] = s.eco.pow || [0, 1]; if (pn > ph * 0.9) return out('strom-knapp', 'warn', 'Strom wird knapp', 'Läuft noch rund, aber die nächste Maschine bremst alle.', get('solar') + ', dann erst ausbauen.'); if (ln > lh * 0.9) return out('klo-knapp', 'warn', 'Klos werden knapp', 'Läuft noch rund, aber der nächste Automat bremst alle.', get('loo', 2) + ', dann erst ausbauen.'); }
  const th = thirstTip(s); if (th && th.made >= 0.5 && th.share < 0.5) return out('durst', 'warn', `Durst auf ${ITEMS[th.kind].name}`, `Nur ${Math.round(th.share * 100)} % eures Biers ist das, was gerade alle wollen.`, `Weiche umstellen: ${ITEMS[th.kind].name} auf die Trichter, der Rest in Kisten.`, PRODUCER[th.kind]?.find(have));
  // Rund heißt: nächste Sorte oder alles größer
  const step = DRINKS.filter((k) => !(PRODUCER[k] || []).some(have) && (PRODUCER[k] || []).some(reach))[0], sp = step && PRODUCER[step].find(reach);
  return out('ok', 'ok', 'Läuft rund', 'Kein Engpass. Alle haben zu tun.', sp ? `Bessere Sorte anfangen: ${ITEMS[step].name}. ${get(sp)}.` : 'Jetzt die ganze Kette aufrüsten: hinten anfangen, dann nach vorn.' + room(), sinks[0]);
}

/** Auftrag o gegen den aktuellen Fluss: {state:'gut'|'knapp'|'nein'|'nix', secs} */
export function orderEta(o, flow, left = o.left ?? o.sec, rate = null) {
  const perMin = rate ?? (flow?.[o.kind]?.[0] || 0), rest = Math.max(0, o.n - (o.done || 0)); if (!rest) return { state: 'gut', secs: 0 }; if (perMin <= 0) return { state: 'nix', secs: Infinity };
  const secs = (rest / perMin) * 60; return { state: secs <= left * 0.9 ? 'gut' : secs <= left * 1.1 ? 'knapp' : 'nein', secs };
}
