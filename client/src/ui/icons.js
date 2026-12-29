// Vektor-Icons im 24er-Raster. f = Fläche, s = Linie (Breite 2), c = Aussparung in Hintergrundfarbe (Linie).
export const PATHS = {
  funnel: { f: 'M3 4h18l-6.6 8.5V21l-4.8-2.4v-6.1z', c: 'M7.2 7.2h9.6' },
  can: { f: 'M8 1.800h8l1.600 2.700v15L16 22.200H8l-1.600-2.700v-15z', c: 'M7 5.500h10M7 18.500h10M9.300 9.200h5.400l-2 2.900v3h-1.400v-3z' },
  net: { s: 'M3 21l7-7M10 14a6.2 6.2 0 1 1 6.5 1.4c-2.4 1-5 .3-6.5-1.4zM11.5 5.2l6.6 9M17.8 4.9l-6.6 7.6M14.7 3.4v12.2' },
  vacuum: { f: 'M3 8h9l3 3v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', s: 'M13 10c0-5 6-7 7.5-2.5V17M17.5 20h5', c: 'M6 12.5h5M6 15.5h5' },
  belt: { s: 'M6 12h12a4 4 0 0 1 0 8H6a4 4 0 0 1 0-8z', f: 'M8 3h8v7H8zM5 16a1.4 1.4 0 1 0 2.8 0A1.4 1.4 0 1 0 5 16zM10.6 16a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0zM16.2 16a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0z' },
  splitter: { s: 'M12 21V12M12 12L5.5 6M12 12l6.5-6', f: 'M2.5 3l7 .5-6 6zM21.5 3l-7 .5 6 6zM9 17h6v5H9z' },
  tunnel: { f: 'M2 20V11a10 8.5 0 0 1 20 0v9h-4.5v-8a5.5 5 0 0 0-11 0v8z', s: 'M9.5 17h5M12.5 14.5l2.5 2.5-2.5 2.5' },
  malt: { s: 'M12 22V8', f: 'M12 1.5c2.2 2 2.2 4.500 0 6.500-2.200-2-2.200-4.500 0-6.500zM11 12.500c-4 .2-5.800-1.800-5.800-5.200 3.600 0 5.800 1.800 5.800 5.200zM13 12.500c4 .2 5.800-1.800 5.800-5.200-3.600 0-5.800 1.800-5.800 5.200zM11 18.500c-4 .2-5.800-1.800-5.800-5.200 3.600 0 5.800 1.800 5.800 5.200zM13 18.500c4 .2 5.800-1.800 5.800-5.200-3.600 0-5.800 1.800-5.800 5.200z' },
  kettle: { f: 'M4 9h16v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM3 6.500h18V9H3zM9.500 3h5v3.500h-5z', c: 'M8 13c1.300-1.400 2.700-1.400 4 0s2.700 1.400 4 0' },
  hops: { f: 'M12 5c4 0 6.500 3.200 6.500 7.200C18.500 17 15.500 20.500 12 23c-3.500-2.500-6.500-6-6.500-10.800C5.500 8.200 8 5 12 5z', c: 'M6.500 11.500c2.200 0 4 1 5.500 3 1.500-2 3.300-3 5.500-3M7.500 16.200c1.800 0 3.300.8 4.500 2.300 1.200-1.500 2.700-2.300 4.500-2.300M12 5v5.500', s: 'M12 6c0-2.500 1.500-4 4-4' },
  snow: { s: 'M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9.300 3.500L12 6l2.700-2.500M9.300 20.500L12 18l2.700 2.500M3 11l3.300-1.700-.3-3.500M21 13l-3.300 1.700.3 3.500M21 11l-3.300-1.700.3-3.500M3 13l3.300 1.700-.3 3.500' },
  gear: { f: 'M10 1.500h4l.7 3 2 .9 2.700-1.600 2.800 2.800-1.600 2.700.9 2 3 .7v4l-3 .7-.9 2 1.600 2.700-2.800 2.800-2.700-1.600-2 .9-.7 3h-4l-.7-3-2-.9-2.700 1.600-2.800-2.800 1.600-2.700-.9-2-3-.7v-4l3-.7.9-2L1.800 6.600l2.800-2.800 2.700 1.600 2-.9zM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0z', evenodd: true, fit: [0.9, 0.7, 0.5] },
  bolt: { f: 'M14 1.500L4.500 13.500H11L9 22.500 19.500 9.500H13z' },
  toilet: { f: 'M5 4.500L12 1l7 3.500V6H5zM6 7.500h12V22H6z', c: 'M8.700 10.300h6.600V22M13.200 16.500v.1M10.300 13h3.400' },
  sun: { f: 'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0z', s: 'M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2.100 2.100M17.300 17.300l2.100 2.100M4.600 19.400l2.100-2.100M17.300 6.700l2.100-2.100' },
  keg: { f: 'M6 2.500h12l.6 3.500c1.200 4 1.200 8 0 12l-.6 3.500H6L5.400 18c-1.200-4-1.200-8 0-12z', c: 'M4.500 7h15M4.500 17h15M12 10v4M10 12h4' },
  crew: { f: 'M5 7.500a3.200 3.200 0 1 0 6.400 0 3.200 3.200 0 1 0-6.400 0zM13.600 8.500a2.700 2.700 0 1 0 5.400 0 2.700 2.700 0 1 0-5.400 0zM2 20c0-5 2.200-8 6.200-8s6.200 3 6.200 8zM16 20c0-3-.6-5.300-1.800-7 4.600-1.500 7.800 1.500 7.800 7z' },
  star: { f: 'M12 1.500l3.200 6.900 7.500.9-5.500 5.200 1.400 7.500L12 18.300 5.400 22l1.400-7.500L1.300 9.300l7.500-.9z' },
  music: { f: 'M3 18a3.300 2.800 0 1 0 6.600 0A3.300 2.800 0 1 0 3 18zM13.500 16a3.300 2.800 0 1 0 6.600 0 3.300 2.800 0 1 0-6.600 0zM7.600 5.500L20.100 2.500v4.300L7.600 9.800z', s: 'M8.600 18V7M19.100 16V5' },
  clock: { s: 'M3.500 13.500a8.500 8.500 0 1 0 17 0 8.500 8.500 0 1 0-17 0zM12 13.500V8.500M12 13.500l3 2M12 5V2M9.300 2h5.400M18.700 6.500l1.600-1.600' },
  coin: { f: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0z', c: 'M16 8.300a5 5 0 1 0 0 7.400M6.700 10.800h6M6.700 13.400h6' },
  moon: { f: 'M20.500 14.800A9.500 9.500 0 1 1 9.800 2.500a7.500 7.500 0 0 0 10.700 12.300z', s: 'M17 4v4M15 6h4' },
  shoe: { f: 'M3 7l5-1 2.500 4 7.500 3c2.500.8 3.500 2 3.500 4H3zM3 18.500h18.500V21H3z', c: 'M10.500 11l2-1.200M13 12.200l2-1.200' },
  wave: { s: 'M1.500 8c2.600-3 4.400-3 7 0s4.400 3 7 0 4.400-3 7 0M1.500 14c2.600-3 4.400-3 7 0s4.400 3 7 0 4.400-3 7 0M1.500 20c2.600-3 4.400-3 7 0s4.400 3 7 0 4.400-3 7 0' },
  arm: { f: 'M5 3l5-1 1.500 4-3.500 2v3.500C10 9.700 13 8.800 16 9.700c3.800 1.200 5.800 4 5.500 7-.3 3.300-3 5.300-7.500 5.300H4.500C3 15 3 9 5 3z', c: 'M12.500 15.500c1.500-1.500 3.200-1.800 5-1' },
  hand: { f: 'M7 12V5.500a1.500 1.500 0 0 1 3 0V11h.6V3.300a1.500 1.500 0 0 1 3 0V11h.6V4.500a1.500 1.500 0 0 1 3 0V12h.6V7.500a1.500 1.500 0 0 1 3 0V15c0 4.500-3 7.500-7 7.500-3.600 0-5.300-1.700-7-4.500l-4-6.400c-.9-1.600 1.200-3 2.500-1.700z' },
  foam: { f: 'M4.500 11h11.500v10.500h-11.500zM3 7.500a3 3 0 0 1 3-3 3.800 3.800 0 0 1 6.800-1A3.300 3.300 0 0 1 17.500 7c.3 1.700-.8 3-2.500 3H5.500C4 10 3 9 3 7.500z', s: 'M17 12.500h2a2 2 0 0 1 2 2v2.500a2 2 0 0 1-2 2h-2', c: 'M8.300 13.500v5.500M12.200 13.500v5.500' },
  heart: { f: 'M12 21.500C4.500 16 1.500 12 1.500 8a5.500 5.500 0 0 1 10.500-2.500A5.500 5.500 0 0 1 22.500 8c0 4-3 8-10.500 13.500z' },
  rocket: { f: 'M12 1c4 3 5.500 7 5.500 11l-2 5h-7l-2-5C6.500 8 8 4 12 1zM5.700 12L2.500 17v4l4.700-3zM18.300 12l3.200 5v4l-4.700-3zM10 18.500h4L12 23z', c: 'M10.200 9a1.800 1.800 0 1 0 3.600 0 1.800 1.800 0 1 0-3.600 0z' },
  megaphone: { f: 'M2 9h5l10-6v17L7 14.500H2zM5 16h4l1.500 6h-4z', s: 'M20 8.500c1.300 1.800 1.300 4.200 0 6' },
  anchor: { s: 'M12 7.500V21M7.500 10.500h9M3 14c.8 4.500 4 7 9 7s8.200-2.500 9-7M9.500 4.800a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0z', f: 'M1 17l2-5 4 3.600zM23 17l-2-5-4 3.600z' },
  bottle: { f: 'M9.700 1.500h4.600v6c2 1.500 2.700 3 2.700 5V20.500l-1.500 2h-7L7 20.500v-8c0-2 .7-3.500 2.700-5z', c: 'M8 13h8M8 18h8' },
  bee: { f: 'M7 14a5.500 5 0 0 1 14 0 5.500 5 0 0 1-14 0zM3 13.500a2.800 2.800 0 1 0 5 0 2.800 2.800 0 1 0-5 0z', c: 'M12 9.500v9M16 9.500v9', s: 'M12.500 8C9 6 9 2.500 11.500 2.500S14.500 5 13.500 8C15 4 18.500 3 19 5s-1.500 3.500-4 4' },
  shield: { f: 'M12 1.500l9 3V11c0 5.500-3.500 9-9 11.500C6.500 20 3 16.500 3 11V4.500z', c: 'M7.500 11.500l3.200 3.300 5.800-6' },
  wrench: { f: 'M21.500 6.500a6 6 0 0 1-8 6L6 20.500A2.500 2.500 0 0 1 2.500 17L11 9.800a6 6 0 0 1 6.500-7.600L14 5.700l.7 3.200 3.200.7z' },
  flame: { f: 'M12.500 1c.8 4 6.500 6.500 6.500 13a7 7 0 0 1-14 0c0-3 1.500-5 3-6.500.2 2 1 3 2 3.500C9.500 7 10.500 3.500 12.500 1z', c: 'M12 20c-2 0-2.800-2.500-.5-5 2.800 1.700 3 5 .5 5z' },
  pizza: { f: 'M2 6.500C8 2 16 2 22 6.500L12 22.500z', c: 'M4 9c5-3.300 11-3.300 16 0M10 12.500v.1M14 13v.1M12 17v.1' },
  trophy: { f: 'M6.500 2h11v7a5.500 5.500 0 0 1-11 0zM10.500 14h3v4h-3zM7 18h10v4H7z', s: 'M6.500 4.500H2.500c0 4 1.500 6 4.500 6.500M17.500 4.500h4c0 4-1.500 6-4.500 6.500' },
  box: { f: 'M2 7l10-5 10 5v10l-10 5-10-5z', c: 'M2.500 7.200L12 12l9.500-4.800M12 12v9.500M7 4.500l9.500 5' },
  diamond: { f: 'M6 3h12l5 6.500L12 22 1 9.500z', c: 'M1.500 9.500h21M9 9.500L12 21M15 9.500L12 21M9 9.500L12 3.500l3 6' },
  // nur UI
  sack: { f: 'M9 2h6l-1.500 3.500C18 7.500 20.500 12 20.500 16.500c0 3.500-2 5.500-5.500 5.500H9c-3.500 0-5.500-2-5.500-5.500C3.500 12 6 7.500 10.500 5.500z', c: 'M8.500 8h7M9 15h6' },
  lemon: { f: 'M3.500 12.500C3.500 7 8 4 12.500 4c2.500 0 4 .8 5.500 1.500l2.500-1-.7 3c.8 1.500 1.200 3 1.200 5 0 5-4 8.500-8.800 8.500S3.500 17.500 3.500 12.500z', c: 'M8 13.500c.4-2.700 2-4.200 4.500-4.500' },
  goat: { f: 'M7 8c-4 0-5.500-3-4.500-6.500C4 4.500 6 5 8.500 5h7c2.500 0 4.500-.5 6-3.500C22.500 5 21 8 17 8l-.7 8L12 22.500 7.700 16z', c: 'M9.700 11v.1M14.300 11v.1M10.500 17h3' },
  sausage: { s: 'M3 5.500l3 2.500M21 5.500L18 8', f: 'M6.500 6C9 7.700 15 7.700 17.500 6c2-1 4.500 1.500 3 4-3.500 6-13.500 6-17 0-1.500-2.500 1-5 3-4zM5 19h14v3H5z', c: 'M9 10l1.500 2M13.500 10l1.500 2' },
  sort: { s: 'M12 22V3M7.500 7L12 2.500 16.500 7', f: 'M1 11.500l6-4v3h2.500v3H7v3zM23 14.500l-6-4v3h-2.500v3H17v3z' },
  can2: { f: 'M8 7h8l1.600 2.300v10L16 22H8l-1.600-2.700v-10zM12 0l1.200 2.500L16 3l-2 1.800.4 2.200L12 5.800 9.600 7l.4-2.200L8 3l2.800-.5z', c: 'M7 11h10M7 18.500h10' },
  tank: { f: 'M4 8a8 6 0 0 1 16 0v10H4zM5 19h3v3.500H5zM16 19h3v3.500h-3z', c: 'M4.500 12h15M12 15v.1' },
  dome: { f: 'M2 19C2 9 6 4 12 4s10 5 10 15zM1 20h22v2.500H1zM11 1h2v4h-2z', c: 'M12 5v13.500M7 18.500C7 12 8.500 7 12 5M17 18.500C17 12 15.500 7 12 5' },
  gun: { f: 'M1.500 6H17v2h5.500v3H17v1.500h-5l-1 3H8.500L7 22H2l2-9.500H1.500zM12 2h4v3h-4z', c: 'M5 9h8' },
  buoy: { f: 'M9 2h6v3h1l3 11H5L8 5h1zM2 18h20c-1 3-3.500 4.500-6 4.500H8C5.500 22.500 3 21 2 18z', c: 'M7.500 12.500h9M8.300 9h7.400' },
  drone: { s: 'M4 6h16M12 6v5M1.500 4h6M16.500 4h6M9 16.500L6.500 21M15 16.500l2.500 4.500', f: 'M7 9.500h10l-1.500 7h-7zM10 16h4v3h-4z' },
  harpoon: { s: 'M3 21L20 4M13 5l7-1-1 7M3 15.500l5.500 5.500', f: 'M20 4l-7 1 6 6z' },
  helmet: { f: 'M3 15a9 8 0 0 1 18 0v2H3zM1.500 1.500h6L5.500 6v3h-2V6zM16.500 1.500h6l-2 4.500v3h-2V6zM9 1.500h6L13 5v2.500h-2V5z', c: 'M3.500 14h17', s: 'M6 18v4M18 18v4' },
  wagon: { f: 'M2 6h17v9H2zM3.500 18.500a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM12.500 18.500a3 3 0 1 0 6 0 3 3 0 1 0-6 0z', s: 'M19 12l4-8', c: 'M7 6.500v8M13 6.500v8' },
  fins: { f: 'M4 2h5v7l2 9c.4 3-7 5-8.500 3-.8-2 1.500-8 1.500-12zM15 2h5v7c0 4 2.300 10 1.500 12-1.500 2-8.900 0-8.500-3l2-9z', c: 'M5.500 12v7M18.500 12v7' },
  skate: { f: 'M4 2h7l1 7 6 2.500c2 .8 3 2 3 4H4zM4.500 20a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0zM14.500 20a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0z', c: 'M7 6h4' },
  basket: { f: 'M2 9h20l-2.500 13h-15zM7 1.500h4l.6 6H6.400zM13 2.500h4l.6 5h-5.200z', c: 'M4 13.500h16M5 17.500h14M9 9.500v12M15 9.500v12' },
  raft: { f: 'M2 8l10-4.500L22 8l-10 4.500zM2 10.500l9 4v5l-9-4zM22 10.500l-9 4v5l9-4z', c: 'M7 6l10 4.500' },
  shop: { f: 'M2 3h20v5a3.300 3.300 0 0 1-6.700 0 3.300 3.300 0 0 1-6.600 0A3.300 3.300 0 0 1 2 8zM3.500 13h17v9h-17z', c: 'M8.700 3v4.500M15.300 3v4.500M7 17.500h10' },
  lock: { f: 'M4.500 10.500h15V22h-15z', s: 'M7.500 10.500V7a4.500 4.500 0 0 1 9 0v3.500', c: 'M12 15v3' },
  goggles: { f: 'M1.500 8h21v3c0 4-2 6-5.500 6-2.500 0-3.500-1.800-5-1.800S9.500 17 7 17c-3.500 0-5.500-2-5.500-6z', c: 'M5 11.500c0 1.700.8 2.500 2.300 2.500M15 11.500c0 1.700.8 2.500 2.300 2.500' },
};
const P = globalThis.Path2D, cache = {};
function paths(id) {
  if (cache[id]) return cache[id]; const d = PATHS[id] || PATHS.star;
  return (cache[id] = { f: d.f && new P(d.f), s: d.s && new P(d.s), c: d.c && new P(d.c), rule: d.evenodd ? 'evenodd' : 'nonzero', fit: d.fit });
}
// Mittig bei (x,y), Kantenlänge size; bg = Farbe der Aussparungen.
export function drawIcon(g, id, x, y, size, color, bg) {
  const p = paths(id), k = size / 24; g.save(); g.translate(x - size / 2, y - size / 2); g.scale(k, k); if (p.fit) { g.translate(p.fit[1], p.fit[1]); g.scale(p.fit[0], p.fit[0]); }
  g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = color;
  if (p.f) g.fill(p.f, p.rule); if (p.s) g.stroke(p.s); if (p.c) { g.strokeStyle = bg; g.lineWidth = 1.7; g.stroke(p.c); } g.restore();
}
const NS = 'http://www.w3.org/2000/svg';
export function svgIcon(id, bg = 'var(--ibg, transparent)') {
  const d = PATHS[id] || PATHS.star, svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
  const add = (path, a) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', path); for (const k in a) p.setAttribute(k, a[k]); if (d.fit) p.setAttribute('transform', `translate(${d.fit[1]} ${d.fit[1]}) scale(${d.fit[0]})`); svg.append(p); };
  const line = { fill: 'none', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  if (d.f) add(d.f, { fill: 'currentColor', 'fill-rule': d.evenodd ? 'evenodd' : 'nonzero' }); if (d.s) add(d.s, { ...line, stroke: 'currentColor' }); if (d.c) add(d.c, { ...line, style: `stroke:${bg}`, 'stroke-width': 1.7 });
  return svg;
}
export const BUILDING_ICON = { korb: 'basket', ponton: 'raft', belt: 'belt', splitter: 'splitter', filter: 'sort', tunnel: 'tunnel', malt: 'malt', kettle: 'kettle', cooler: 'snow', funnelbot: 'funnel', pfand: 'coin', storage: 'box', presse: 'gear', filler: 'can2', loo: 'toilet', solar: 'sun', grill: 'sausage', hops: 'hops', refiner: 'diamond', packer: 'keg', versand: 'anchor', limo: 'lemon', mixer: 'wave', bocktank: 'tank', megafunnel: 'funnel', dj: 'music', sudhaus: 'flame', dom: 'dome', moonfunnel: 'moon' };
export const ITEM_ICON = { malt: 'malt', hops: 'hops', warm: 'flame', cold: 'keg', export: 'can', premium: 'diamond', radler: 'lemon', bock: 'goat', kosmos: 'star', empty: 'can', dose: 'can2', treber: 'sack', limo: 'bottle' };
export const TOOL_ICON = { hand: 'hand', kescher: 'net', sauger: 'vacuum', megafon: 'megaphone', pistole: 'gun', harpune: 'harpoon', boje: 'buoy', drohne: 'drone' };
export const GEAR_ICON = { doppel: 'funnel', helm: 'helmet', wagen: 'wagon', flossen: 'fins', rollen: 'skate' };
export const CREW_ICON = { erik: 'anchor', sebastian: 'box', max: 'pizza', markus: 'arm', richard: 'megaphone', plinski: 'goggles', franz: 'sausage', paul: 'shoe' };
/** Vektor-Ersatz für 'tool:x', 'gear:x', 'b:x' oder Gebäude-id */
export const thingIcon = (id) => { const [k, v] = id.includes(':') ? id.split(':') : ['b', id]; return ({ tool: TOOL_ICON, gear: GEAR_ICON, b: BUILDING_ICON }[k] || {})[v] || 'box'; };
/** Bild aus dem Modell-Modul; solange es noch rendert (null), steht das Vektor-Icon da und wird später getauscht. */
export function livePic(getIcon, ids, fallback, tries = 24) { ids = [ids].flat(); // ids: erstes vorhandenes Bild gewinnt, z. B. ['kettle@2', 'kettle']
  const get = () => { for (const id of ids) try { const u = getIcon?.(id); if (typeof u === 'string' && u.startsWith('data:')) return u; } catch { /* nächstes */ } return null; }, img = (u) => { const e = document.createElement('img'); e.src = u; e.alt = ''; return e; };
  const u = get(); if (u) return img(u); const e = svgIcon(fallback); if (!getIcon) return e;
  const again = () => { if (!e.isConnected || tries-- <= 0) return; const v = get(); if (v) e.replaceWith(img(v)); else setTimeout(again, 350); }; setTimeout(again, 250); return e;
}
