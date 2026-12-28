// Engpass-Suche. Rein: Zustand rein, genau ein Befund raus. Kein DOM, testbar unter node.
// Rechnet nur mit gemessenen Werten (eco.flow, eco.mach), deshalb stimmen Skilltree, DJ und Mk-Stufen automatisch mit.
import { BUILDINGS, MK, canUpgrade } from '../../../shared/defs.js';

const PLURAL = { malt: 'Malzsilos', kettle: 'Braukessel', cooler: 'Durchlaufkühler', funnelbot: 'Trichterautomaten', hops: 'Hopfengärten', refiner: 'Veredler', megafunnel: 'Megatrichter', pipeline: 'Bierpipelines', moonfunnel: 'Mondtrichter', pfand: 'Pfandautomaten', packer: 'Fassabfüller', loo: 'Dixi-Klos', solar: 'Solardecks', storage: 'Kühltruhen', dj: 'DJ-Pulte', versand: 'Versandstege' };
const GOOD = { malt: 'Malz', hops: 'Hopfen', warm: 'warmes Bier', cold: 'kaltes Bier', premium: 'Edelhell', beer: 'Bier', empty: 'Leergut' };
export const name = (b, n = 2) => (n === 1 ? BUILDINGS[b].name : PLURAL[b] || BUILDINGS[b].name);
const PRODUCER = { malt: ['malt'], hops: ['hops'], warm: ['kettle'], cold: ['cooler'], premium: ['refiner', 'pipeline'] };
const SINKS = ['moonfunnel', 'megafunnel', 'funnelbot'];
const LIMIT = 0.3; // ab diesem Anteil wartender oder blockierter Maschinen ist es ein Befund, kein Rauschen

/** s: {act, buildings, unlock:Set, eco:{looF,powF,loo,pow,flow,mach}, stats}
 *  → {id, level:'bad'|'warn'|'ok', title, text, tip, b:Typ zum Zeigen|null} */
export function findBottleneck(s) {
  const mach = s.eco.mach || {}, flow = s.eco.flow || {}, S = s.stats || {}, num = (b) => s.buildings.filter((x) => x.b === b).length;
  const st = (b) => { const a = mach[b] || [0, 0, 0, 0], n = a[0] + a[1] + a[2] + a[3]; return { n, run: n ? a[0] / n : 0, wait: n ? a[1] / n : 0, block: n ? a[2] / n : 0, wasp: a[3] || 0 }; };
  const have = (b) => st(b).n > 0, un = (b) => s.unlock.has(b) && BUILDINGS[b].act <= s.act;
  const out = (id, level, title, text, tip, b = null) => ({ id, level, title, text, tip, b });
  const get = (b, n = 1) => (un(b) ? `${n === 1 ? 'Noch 1' : `Noch ${n}`} ${name(b, n)} bauen` : `${name(b)} im Skilltree freischalten`);

  // „Noch 2 Malzsilos bauen oder 2 auf Mk 2“
  const more = (b, need) => {
    const n = Math.max(1, Math.min(Math.ceil(need - 1e-6) || 1, Math.max(3, num(b))));
    const all = s.buildings.filter((x) => x.b === b), up = canUpgrade(b) ? [2, 3].find((l) => s.unlock.has(MK.unlock[l - 1]) && all.some((x) => (x.lv || 1) === l - 1)) : 0;
    // Von Mk 2 auf 3 kommen zwei Grundmaschinen dazu, von 1 auf 2 eine; die gemessene Maschine ist im Schnitt schon größer.
    const avg = all.reduce((a, x) => a + MK.speed[(x.lv || 1) - 1], 0) / (all.length || 1), k = up ? Math.min(all.filter((x) => (x.lv || 1) === up - 1).length, Math.max(1, Math.ceil((n * avg) / (MK.speed[up - 1] - MK.speed[up - 2])))) : 0;
    return get(b, n) + (k ? ` oder ${k} auf Mk ${up} ausbauen` : '') + '.';
  };
  // Wie viele Maschinen vom Typ p fehlen, damit die wartenden c satt werden?
  const missing = (p, c, kind) => { const P = st(p), C = st(c), made = (flow[kind]?.[0] || 0) / Math.max(0.5, P.run * P.n), eats = (flow[kind]?.[1] || 0) / Math.max(0.5, C.run * C.n); return made > 0 && eats > 0 ? (eats * C.wait * C.n) / made : C.wait * P.n || 1; };

  const sinks = SINKS.filter(have), types = Object.keys(mach).filter((b) => BUILDINGS[b] && have(b));
  if (!types.length) return out('leer', 'ok', 'Noch keine Fabrik', 'An Bord läuft bisher nichts von allein.', un('malt') ? 'Mit B ein Malzsilo setzen, dann einen Braukessel dahinter.' : 'Heimbrauset im Skilltree kaufen.');
  const wasp = types.find((b) => st(b).wasp); if (wasp) return out('wespen', 'bad', 'Wespen', `Belagern: ${name(wasp, 1)}. Da geht gerade nichts.`, 'Hingehen und E drücken.', wasp);

  // Strom und Klo bremsen alles, deshalb zuerst. Der schlimmere von beiden gewinnt.
  if (s.act >= 3) {
    const loo = s.eco.looF ?? 1, pow = s.eco.powF ?? 1;
    if (Math.min(loo, pow) < 0.97) {
      const p = pow <= loo, b = p ? 'solar' : 'loo', [need, has] = (p ? s.eco.pow : s.eco.loo) || [0, 0], each = p ? -BUILDINGS.solar.power * (S.powerCap || 1) : -BUILDINGS.loo.loo * (S.looCap || 1);
      const n = Math.max(1, Math.ceil((need - has) / each)), f = Math.round((p ? pow : loo) * 100);
      return out(p ? 'strom' : 'klo', 'bad', p ? 'Strom reicht nicht' : 'Zu wenig Klos', p ? `Alle Maschinen laufen nur mit ${f} %.` : `Alles, was trichtert, läuft nur mit ${f} %.`, get(b, n) + '.', num(b) ? b : null);
    }
  }
  if (!sinks.length) return out('senke', 'bad', 'Keiner trichtert', 'Bier entsteht, aber keine Maschine trinkt es.', get('funnelbot') + '.', types[0]);

  // Von der Senke rückwärts: wartet sie, liegt es am Lieferanten. Wartet der auch, eins weiter.
  const upstream = (c, kinds, seen = []) => {
    const makers = kinds.flatMap((k) => (PRODUCER[k] || []).filter(have).map((p) => [p, k])).filter(([p]) => !seen.includes(p));
    if (!makers.length) { const k = kinds[0], p = kinds.map((x) => PRODUCER[x]?.find(un)).find(Boolean) || PRODUCER[k]?.[0]; return out('fehlt-' + p, 'bad', `${GOOD[kinds.length > 1 ? 'beer' : k]} fehlt`, `${name(c)} warten, aber niemand liefert.`, get(p) + '.', c); }
    const stuck = makers.find(([p]) => st(p).block >= LIMIT);
    if (stuck) return out('weg-' + stuck[0], 'bad', 'Stau auf dem Band', `${name(stuck[0])} werden nichts los, ${name(c)} warten. Dazwischen klemmt es.`, st('packer').n || !un('packer') ? 'Weg abgehen: Pfeile, Lücken, volles Band. Zweites Band legen hilft.' : 'Weg prüfen oder Fassabfüller davor, der fasst Bier zusammen.', stuck[0]);
    const dry = makers.filter(([p]) => st(p).wait >= LIMIT && BUILDINGS[p].in).sort((a, b) => st(b[0]).wait - st(a[0]).wait)[0];
    if (dry && !makers.some(([p]) => st(p).wait < LIMIT && st(p).run > 0.5 && (flow[dry[1]]?.[0] || 0) === 0)) return upstream(dry[0], scarce(dry[0]), [...seen, dry[0]]);
    const [p, k] = makers.sort((a, b) => st(b[0]).run - st(a[0]).run)[0];
    return out('zuwenig-' + p, 'bad', `Engpass: ${name(p)}`, `${name(c)} warten auf ${GOOD[k]}.`, more(p, missing(p, c, k)), p);
  };
  // Bei mehreren Zutaten zählt die, von der relativ zum Verbrauch am wenigsten entsteht.
  const scarce = (b) => { const ks = Object.keys(BUILDINGS[b].in); const cover = (k) => (flow[k]?.[0] || 0) / Math.max(0.01, flow[k]?.[1] || 0); return [ks.sort((x, y) => cover(x) - cover(y))[0]]; };
  const beerFor = (b) => (BUILDINGS[b].anyOf || []).slice().sort((x, y) => ['premium', 'cold', 'warm'].indexOf(x) - ['premium', 'cold', 'warm'].indexOf(y)).filter((k) => (PRODUCER[k] || []).some(have)).slice(0, 1);
  const thirsty = sinks.filter((b) => st(b).wait >= LIMIT).sort((a, b) => st(b).wait * BUILDINGS[b].funnel * st(b).n - st(a).wait * BUILDINGS[a].funnel * st(a).n)[0];
  if (thirsty) { const kinds = beerFor(thirsty); return upstream(thirsty, kinds.length ? kinds : BUILDINGS[thirsty].anyOf.slice().reverse()); }

  // Senken satt, aber davor staut es: dann ist der Abnehmer zu langsam.
  const full = sinks.find((b) => st(b).block >= LIMIT);
  if (full) return out('leergut', 'bad', 'Leergut staut sich', `${name(full)} werden ihre Dosen nicht los.`, more('pfand', st('pfand').n * 0.5 || 1), full);
  const EATS = { malt: ['kettle', 'pipeline'], kettle: ['cooler'], cooler: ['refiner'], hops: ['refiner', 'pipeline'], refiner: [], pipeline: [] };
  for (const b of ['refiner', 'pipeline', 'cooler', 'kettle']) if (have(b) && st(b).block >= LIMIT) {
    const c = EATS[b].find(have) && EATS[b].filter(have).sort((x, y) => st(y).run - st(x).run)[0], t = c && st(c).run > 0.6 && !sinks.every((x) => st(x).run > 0.9) ? c : sinks.slice().sort((x, y) => st(y).run - st(x).run)[0];
    return out('voll-' + t, 'warn', `Engpass: ${name(t)}`, `${name(b)} stauen sich, weil hinten zu langsam getrunken wird.`.replace('hinten zu langsam getrunken', SINKS.includes(t) ? 'hinten zu langsam getrunken' : 'dahinter zu langsam gearbeitet'), more(t, st(b).block * st(t).n), t);
  }
  const [made = 0, used = 0] = flow.empty || []; if (made > 5 && used < made * 0.6) return out('pfand', 'warn', 'Leergut verfällt', `${Math.round((1 - used / made) * 100)} % der Dosen bringen kein Pfand.`, have('pfand') && st('pfand').wait >= LIMIT ? 'Pfandautomaten warten: Band vom Trichterautomaten dorthin legen.' : more('pfand', have('pfand') ? ((made - used) / Math.max(1, used)) * st('pfand').n : 1), have('pfand') ? 'pfand' : sinks[0]);
  if (s.act >= 3) { const [ln, lh] = s.eco.loo || [0, 1], [pn, ph] = s.eco.pow || [0, 1]; if (pn > ph * 0.9) return out('strom-knapp', 'warn', 'Strom wird knapp', 'Läuft noch rund, aber die nächste Maschine bremst alle.', get('solar') + ', dann erst ausbauen.'); if (ln > lh * 0.9) return out('klo-knapp', 'warn', 'Klos werden knapp', 'Läuft noch rund, aber der nächste Automat bremst alle.', get('loo', 2) + ', dann erst ausbauen.'); }
  return out('ok', 'ok', 'Läuft rund', 'Kein Engpass. Alle haben zu tun.', 'Jetzt die ganze Kette vergrößern: hinten anfangen, dann nach vorn.', sinks[0]);
}

/** Auftrag o gegen den aktuellen Fluss: {state:'gut'|'knapp'|'nein'|'nix', secs} */
export function orderEta(o, flow, left = o.left ?? o.sec, rate = null) {
  const perMin = rate ?? (flow?.[o.kind]?.[0] || 0), rest = Math.max(0, o.n - (o.done || 0)); if (!rest) return { state: 'gut', secs: 0 }; if (perMin <= 0) return { state: 'nix', secs: Infinity };
  const secs = (rest / perMin) * 60; return { state: secs <= left * 0.9 ? 'gut' : secs <= left * 1.1 ? 'knapp' : 'nein', secs };
}
