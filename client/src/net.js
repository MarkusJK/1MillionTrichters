// WebSocket mit Reconnect. Schreibt alles Eingehende über store.apply in den Zustand.
import { readLocal, writeLocal } from './gameplay/settings.js';

// randomUUID gibt es über http im LAN nicht, getRandomValues schon.
function makeToken() {
  const a = new Uint8Array(16);
  try { crypto.getRandomValues(a); } catch { for (let i = 0; i < 16; i++) a[i] = Math.random() * 256; }
  return [...a].map((v) => v.toString(16).padStart(2, '0')).join('');
}
export function getToken(suffix = '') {
  const k = '1mt.token' + suffix; let t = readLocal(k);
  if (!t) { t = makeToken(); writeLocal(k, t); }
  return t;
}
export const backoff = (n) => Math.min(5000, 400 * 2 ** Math.min(n, 5));

export function createNet({ store, onStatus = () => {}, url, tokenSuffix = '' }) {
  const target = url || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  const token = getToken(tokenSuffix);
  let ws = null, tries = 0, crew = null, timer = 0, stopped = false, wasOpen = false, getPos = null, lastPos = '', lastSent = 0;
  const net = {
    connect, token,
    send(m) { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; },
    join(c) { crew = c; if (!net.send({ t: 'join', crew, token })) connect(); },
    leave() { crew = null; },
    startPos(fn) { getPos = fn; },
    close() { stopped = true; clearTimeout(timer); clearInterval(posTimer); ws?.close(); },
  };
  function setConn(v, info) { store.conn = v; store.emit('conn', v); onStatus(v, info); }
  function connect() {
    if (stopped || (ws && ws.readyState < 2)) return;
    clearTimeout(timer);
    let sock; try { sock = ws = new WebSocket(target); } catch (e) { console.error('[net]', e); return retry(); }
    sock.onopen = () => {
      const again = wasOpen; tries = 0; wasOpen = true; lastPos = '';
      setConn('open', { again });
      if (crew) net.send({ t: 'join', crew, token });
    };
    sock.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return console.error('[net] kein JSON'); }
      try { store.apply(m); } catch (err) { console.error(`[net] ${m.t}`, err); }
    };
    sock.onclose = () => { if (sock !== ws) return; if (!stopped) retry(); };
    sock.onerror = () => {};
  }
  function retry() { const ms = backoff(tries++) * (0.8 + Math.random() * 0.4); setConn('lost', { tries, ms }); clearTimeout(timer); timer = setTimeout(connect, ms); }
  const posTimer = setInterval(() => {
    if (!getPos || store.me === null || ws?.readyState !== 1) return;
    const m = getPos(); if (!m) return;
    const s = JSON.stringify(m), now = performance.now();
    if (s === lastPos && now - lastSent < 1000) return;
    lastPos = s; lastSent = now; ws.send(s);
  }, 66);
  return net;
}
