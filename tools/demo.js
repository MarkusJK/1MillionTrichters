// Erzeugt server/demo-fabriken.json aus Bot-Läufen: node tools/demo.js [--seeds 1,2,3]
// Je Akt gewinnt der Stand mit der höchsten Rate, der die neuen Ketten des Akts zeigt, bei dem jedes Band Ware führt und Klo und Strom reichen.
import fs from 'node:fs';
import { simulate } from './bot.js';
import { createGame } from '../server/engine/game.js';

const SHOW = { 2: ['export'], 3: ['export', 'premium', 'treber'], 4: ['premium', 'radler', 'bock'], 5: ['premium', 'radler', 'bock', 'kosmos'] };

export function check(act, list, minutes = 10) {
  const g = createGame({ seed: 1 }), pid = g.join('markus', 'demo'), S = g.state;
  const err = g.admin(pid, { do: 'preset', act }, { [act]: list }); if (err) throw new Error(err);
  const seen = new Set(); let low = 1;
  for (let i = 0; i < minutes * 600; i++) {
    g.step(0.1); g.drain();
    for (const b of S.buildings) if (b.conv && b.lastF >= 0) seen.add(b.id); // auf Expressbändern überspringt Ware zwischen zwei Ticks ganze Zellen
    low = Math.min(low, g.info.looF, g.info.powF);
  }
  const idle = S.buildings.filter((b) => b.conv && !seen.has(b.id)).map((b) => `${b.b} ${b.x},${b.z}`);
  const lack = SHOW[act].filter((k) => S.flow[k][0] < 1);
  return { lack, placed: S.buildings.length, pontons: S.pontons.length, idle, low, rate: S.rate, mach: g.ecoMsg().mach };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--seeds'), seeds = (i < 0 ? '1,2,3,4,5,6' : process.argv[i + 1]).split(',').map(Number);
  const runs = seeds.map((seed) => simulate({ seed })), out = {};
  for (const act of [2, 3, 4, 5]) {
    const c = runs.map((R) => ({ seed: R.seed, list: R.snap[act] })).filter((e) => e.list).map((e) => ({ ...e, ...check(act, e.list) }));
    const ok = c.filter((e) => !e.lack.length && !e.idle.length && e.low > 0.99 && e.placed === e.list.b.length).sort((a, b) => b.rate - a.rate)[0];
    for (const e of c) console.log(`Akt ${act} Seed ${e.seed}: ${e.placed} Teile, ${e.pontons} Pontons, ${e.rate.toFixed(1)}/s, Versorgung ${e.low.toFixed(2)}, fehlt ${e.lack.join(' ') || 'nichts'}, leere Bänder ${e.idle.length} ${e.idle.slice(0, 4).join('; ')}`);
    if (!ok) throw new Error(`Akt ${act}: kein brauchbarer Stand`);
    const { pontons, b } = ok.list; out[act] = { pontons, b }; console.log(`  -> Seed ${ok.seed} ${JSON.stringify(ok.mach)}`);
  }
  // Echter Einstieg in Akt n = Stand des Bots mit mittlerer Spielzeit am Ende von Akt n-1
  const mid = [...runs].filter((R) => R.won).sort((a, b) => a.time - b.time)[Math.floor(runs.length / 2)]; out.start = {};
  for (const act of [2, 3, 4, 5]) out.start[act] = mid.snap[act - 1];
  console.log(`Einstiege aus Seed ${mid.seed}: ${[2, 3, 4, 5].map((a) => `Akt ${a} ${Math.round(out.start[a].rt / 60)} min`).join(', ')}`);
  fs.writeFileSync(new URL('../server/demo-fabriken.json', import.meta.url), JSON.stringify(out) + '\n');
}
