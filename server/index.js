// HTTP (dist/), WebSocket (/ws), Takt und Autosave.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createGame } from './engine/game.js';
import { TICK_HZ } from '../shared/defs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist'), EIGENES = process.env.EIGENES || path.join(ROOT, 'eigenes');
const SAVES = process.env.SAVES || path.join(ROOT, 'saves');
const FILE = path.join(SAVES, 'spiel.json'), BAK = FILE + '.bak';
const PORT = Number(process.env.PORT) || 3000;
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

// ---- Spielstand
fs.mkdirSync(SAVES, { recursive: true });
function archive(f, why) {
  if (!fs.existsSync(f)) return;
  const to = path.join(SAVES, `spiel-${why}-${stamp()}${f === BAK ? '.bak' : ''}.json`);
  fs.renameSync(f, to); console.log(`  Archiviert: ${to}`);
}
let bakGuard = false; // nach Rückgriff auf .bak die gute Sicherung nicht sofort überschreiben
function loadGame() {
  if (process.argv.includes('--neu')) { archive(FILE, 'alt'); archive(BAK, 'alt'); }
  for (const f of [FILE, BAK]) {
    if (!fs.existsSync(f)) continue;
    try {
      const g = createGame({ save: JSON.parse(fs.readFileSync(f, 'utf8')) });
      console.log(`  Spielstand geladen: ${path.basename(f)}`); bakGuard = f === BAK; return g;
    } catch (e) { console.error(`  ${path.basename(f)} ist kaputt (${e.message}).`); archive(f, 'kaputt'); }
  }
  return createGame({ seed: (Math.random() * 2 ** 32) >>> 0 });
}
let game = loadGame();
// ---- Admin: erlaubt am Host-Rechner selbst, mit --admin für alle im Netz.
const VOR = path.join(SAVES, 'vor-admin.json'), ALL_ADMIN = process.argv.includes('--admin');
if (process.argv.includes('--neu')) archive(VOR, 'alt');
const LAYOUTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'server', 'demo-fabriken.json'), 'utf8'));
function mayAdmin(req) { const a = String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''); return ALL_ADMIN || a === '::1' || a.startsWith('127.') || lanIps().includes(a); }
/** Anderes Spiel einwechseln. Alle Clients verbinden sich danach von selbst neu. */
function swapGame(next) {
  game = next; const old = [...conns.values()]; conns.clear(); lobbyKey = '';
  for (const ws of old) { ws.pid = null; ws.ready = false; ws.close(4000, 'Neuer Spielstand'); }
  dirty = false; save();
}
function admin(ws, m) {
  const no = (msg) => raw(ws, JSON.stringify({ t: 'fx', k: 'error', msg }));
  if (!ws.admin) return no('Nur der Gastgeber darf schummeln.');
  if (m.do === 'restore') {
    if (!fs.existsSync(VOR)) return no('Es wurde noch nicht geschummelt.');
    const g = createGame({ save: JSON.parse(fs.readFileSync(VOR, 'utf8')) }); swapGame(g); fs.rmSync(VOR, { force: true }); return;
  }
  if (m.do === 'new') { save(); archive(FILE, 'alt'); archive(BAK, 'alt'); archive(VOR, 'alt'); return swapGame(createGame({ seed: (Math.random() * 2 ** 32) >>> 0 })); }
  if (!fs.existsSync(VOR)) fs.writeFileSync(VOR, JSON.stringify(game.serialize()));
  const err = game.admin(ws.pid, m, LAYOUTS); if (err) no(err); else raw(ws, JSON.stringify({ t: 'fx', k: 'admin', ok: true }));
  flushSoon();
}
function save() {
  try {
    const tmp = FILE + '.tmp', fd = fs.openSync(tmp, 'w');
    try { fs.writeFileSync(fd, JSON.stringify(game.serialize())); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (fs.existsSync(FILE) && !bakGuard) fs.copyFileSync(FILE, BAK);
    fs.renameSync(tmp, FILE); bakGuard = false;
  } catch (e) { console.error('Speichern fehlgeschlagen:', e.message); }
}

// ---- HTTP
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.map': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.flac': 'audio/flac',
};
const AUDIO = new Set(['.mp3', '.ogg', '.opus', '.wav', '.m4a', '.webm', '.flac']);
// eigenes/: private Bilder und Töne der Runde. Kein SVG, kein HTML, nichts Verstecktes.
const PRIVAT = new Set([...AUDIO, '.png', '.jpg', '.jpeg', '.webp', '.gif']), hidden = (f) => f.split(/[\\/]/).some((x) => x.startsWith('.'));
const listSounds = () => list(path.join(DIST, 'sounds'), '/sounds/', AUDIO);
function list(dir, url, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => ext.has(path.extname(f).toLowerCase()) && !hidden(f) && fs.statSync(path.join(dir, f), { throwIfNoEntry: false })?.isFile())
    .map((f) => url + f.split(path.sep).map(encodeURIComponent).join('/')).sort();
}
const server = http.createServer((req, res) => {
  const fail = (c, t) => { res.writeHead(c, { 'content-type': 'text/plain; charset=utf-8' }); res.end(t); };
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Nur gucken.');
  let p; try { p = decodeURIComponent(req.url.split('?')[0]); } catch { return fail(400, 'Komische Adresse.'); }
  if (p.includes('\0')) return fail(400, 'Komische Adresse.');
  try {
    if (p === '/sounds.json') { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-cache' }); return res.end(JSON.stringify(listSounds())); }
    if (p === '/eigenes.json') { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-cache' }); return res.end(JSON.stringify(list(EIGENES, '/eigenes/', PRIVAT))); }
    let rel = path.posix.normalize('/' + p.replaceAll('\\', '/')), root = DIST;
    if (rel.startsWith('/eigenes/')) {
      root = EIGENES; rel = rel.slice(8); if (!PRIVAT.has(path.extname(rel).toLowerCase()) || hidden(rel)) return fail(404, 'Nicht gefunden.');
      const real = fs.existsSync(path.join(root, rel)) ? fs.realpathSync(path.join(root, rel)) : null; if (!real || !real.startsWith(fs.realpathSync(root) + path.sep)) return fail(404, 'Nicht gefunden.'); // auch keine Verknüpfungen nach draußen
    }
    const f = path.resolve(root, '.' + rel + (p.endsWith('/') ? 'index.html' : ''));
    if (f !== root && !f.startsWith(root + path.sep)) return fail(403, 'Unter Deck ist nichts für dich.');
    const st = fs.statSync(f, { throwIfNoEntry: false });
    if (!st?.isFile()) return fail(404, fs.existsSync(path.join(DIST, 'index.html')) ? 'Nicht gefunden.' : 'dist/ fehlt. Erst „npm run build“ oder gleich „npm start“.');
    const head = { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': p.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' };
    // Teilanfragen: Safari spielt Audio sonst nicht ab
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let a = 0, b = st.size - 1, code = 200;
    if (m && (m[1] || m[2])) {
      if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else a = Math.max(0, st.size - m[2]);
      if (a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
      code = 206; head['content-range'] = `bytes ${a}-${b}/${st.size}`;
    }
    head['content-length'] = st.size ? b - a + 1 : 0; res.writeHead(code, head);
    if (req.method === 'HEAD' || !st.size) return res.end();
    fs.createReadStream(f, { start: a, end: b }).on('error', () => res.destroy()).pipe(res);
  } catch (e) { console.error('HTTP:', e.message); if (!res.headersSent) fail(500, 'Kurzer Schaum im Getriebe.'); else res.destroy(); }
});

// ---- WebSocket
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const conns = new Map(); // pid -> ws
const RATE = 150, BURST = 300; // Nachrichten je Sekunde und Verbindung
const raw = (ws, s) => { if (ws.readyState === 1) ws.send(s); };
let flushing = false;
function flush() {
  flushing = false;
  for (const { to, msg } of game.drain()) {
    if (to !== null) { const ws = conns.get(to); if (ws) { if (msg.t === 'welcome') ws.ready = true; raw(ws, JSON.stringify(msg)); } continue; }
    const s = JSON.stringify(msg); for (const ws of conns.values()) if (ws.ready) raw(ws, s);
  }
}
// Wer noch im Menü steht, sieht belegte Plätze und die Adresse für die anderen.
const lanIps = () => Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);
let lobbyKey = '';
const lobby = () => ({ t: 'lobby', taken: [...conns.keys()].map((pid) => game.state.players.get?.(pid)?.crew ?? [...game.state.players].find?.((p) => p.id === pid)?.crew).filter(Boolean), lan: lanIps()[0] ? `${lanIps()[0]}:${PORT}` : null });
function sendLobby(only) { const s = JSON.stringify(lobby()); if (only) return raw(only, s); if (s === lobbyKey) return; lobbyKey = s; for (const ws of wss.clients) if (ws.pid === null) raw(ws, s); }
const flushSoon = () => { if (!flushing) { flushing = true; setImmediate(flush); } };
wss.on('connection', (ws, req) => {
  Object.assign(ws, { pid: null, ready: false, alive: true, tokens: BURST, at: Date.now() });
  ws.admin = mayAdmin(req); raw(ws, JSON.stringify({ t: 'rights', admin: ws.admin })); sendLobby(ws);
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', (data, bin) => {
    const now = Date.now(); ws.tokens = Math.min(BURST, ws.tokens + ((now - ws.at) / 1000) * RATE); ws.at = now;
    if (bin || ws.tokens < 1) return; ws.tokens--;
    let m; try { m = JSON.parse(data.toString()); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (m.t === 'join') {
        const pid = game.join(m.crew, m.token);
        if (pid === null) return raw(ws, JSON.stringify({ t: 'fx', k: 'error', msg: game.joinError }));
        const old = conns.get(pid);
        if (ws.pid !== null && ws.pid !== pid) { conns.delete(ws.pid); game.leave(ws.pid); }
        if (old && old !== ws) { old.pid = null; old.ready = false; raw(old, JSON.stringify({ t: 'fx', k: 'error', msg: 'Du spielst jetzt in einem anderen Fenster.' })); }
        ws.pid = pid; ws.ready = false; conns.set(pid, ws);
        flush(); sendLobby();
      } else if (ws.pid !== null && m.t === 'admin') admin(ws, m);
      else if (ws.pid !== null) { game.handle(ws.pid, m); if (m.t !== 'pos') flushSoon(); }
    } catch (e) { console.error(`Fehler bei "${String(m.t).slice(0, 20)}":`, e); }
  });
  ws.on('close', () => { if (ws.pid !== null && conns.get(ws.pid) === ws) { conns.delete(ws.pid); game.leave(ws.pid); flushSoon(); sendLobby(); } });
});
const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);

// ---- Takt. Ohne Spieler an Bord steht die Zeit.
const DT = 1 / TICK_HZ; let last = performance.now(), acc = 0, ecoAcc = 0, dirty = false;
const loop = setInterval(() => {
  const now = performance.now(), el = (now - last) / 1000; last = now;
  if (!conns.size) { acc = 0; return; }
  acc = Math.min(acc + el, DT * 10); ecoAcc += el; dirty = true;
  if (acc < DT) return;
  try {
    while (acc >= DT) { game.step(DT); acc -= DT; }
    flush();
    const busy = [...conns.values()].some((w) => w.bufferedAmount > 1e6);
    if (busy) game.resetTick();
    const s = JSON.stringify(game.tickMsg()), eco = ecoAcc >= 0.25 - 0.02 ? JSON.stringify(game.ecoMsg()) : null; if (eco) ecoAcc %= 0.25;
    for (const ws of conns.values()) if (ws.ready && ws.bufferedAmount <= 1e6) { raw(ws, s); if (eco) raw(ws, eco); }
  } catch (e) { console.error('Taktfehler:', e); }
}, 1000 / TICK_HZ / 4);
const saver = setInterval(() => { if (dirty) { dirty = false; save(); } }, 20000);

let down = false;
function stop() {
  if (down) return; down = true;
  clearInterval(loop); clearInterval(saver); clearInterval(beat); save();
  console.log('\n  Gespeichert. Prost und bis morgen.'); process.exit(0);
}
process.on('SIGINT', stop); process.on('SIGTERM', stop);

const portFail = (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} ist belegt. Anderer Port: PORT=3001 npm run serve` : e); process.exit(1); };
server.on('error', portFail); wss.on('error', portFail);
server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(['', '  1 MILLION TRICHTER', '  Der Kahn liegt bereit. Browser auf, Bier kalt:', '', `    hier:    http://localhost:${PORT}`, ...ips.map((i) => `    im LAN:  http://${i}:${PORT}`), '', '  Beenden mit Strg+C (speichert). Neu anfangen: node server/index.js --neu', ''].join('\n'));
  if (!fs.existsSync(path.join(DIST, 'index.html'))) console.log('  Hinweis: dist/ fehlt noch, bitte „npm run build“.\n');
});
