// Bestzeiten-Tafel an der Kajütenwand
import * as THREE from 'three';
import { FIXTURES, CREW } from '../../../shared/defs.js';
import { Geo, PAL as C, solidMat } from './kit.js';
export class Board {
  constructor(parent) {
    const f = FIXTURES.find((x) => x.id === 'board'); this.g = new THREE.Group(); this.g.position.set(f.x, 1.55, 0.07); parent.add(this.g);
    const g = new Geo(); for (const y of [-0.68, 0.64]) g.box(2.02, 0.09, 0.07, 0, y, 0, C.wood, { m: 'matte' }); for (const x of [-1, 1]) g.box(0.09, 1.4, 0.07, x * 0.97, -0.68, 0, C.wood, { m: 'matte' }); g.box(1.9, 1.3, 0.03, 0, -0.65, -0.03, C.night);
    for (const x of [-0.6, 0.6]) g.rod([x, 0.7, 0], [x * 0.3, 0.92, -0.02], 0.012, C.foam); g.ball(0.035, -0.18, 0.92, 0, C.brass); g.ball(0.035, 0.18, 0.92, 0, C.brass);
    g.push(1.08, 0.35, 0.05, 0, 0, 0.12, 0.62); g.lathe([[0.03, -0.18], [0.03, 0], [0.2, 0.24], [0.22, 0.26], [0.22, 0.29]], 0, 0, 0, C.red, { seg: 14 }); g.tor(0.215, 0.018, 0, 0.28, 0, C.foam); g.pop();
    this.frame = new THREE.Mesh(g.build({ ao: 0 }), solidMat()); this.frame.castShadow = this.frame.receiveShadow = true; this.g.add(this.frame);
    this.cv = document.createElement('canvas'); this.cv.width = 768; this.cv.height = 528; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.28), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.95, emissiveMap: this.tex, emissive: '#ffffff', emissiveIntensity: 0.18 })); this.face.position.z = 0.012; this.face.receiveShadow = true; this.g.add(this.face); this.set([]);
  }
  set(rec) {
    const k = JSON.stringify(rec || []); if (k === this.k) return false; this.k = k; const c = this.cv.getContext('2d'), W = 768, H = 528; c.fillStyle = '#23352f'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < 26; i++) { c.save(); c.translate((i * 197) % W, (i * 131) % H); c.rotate(i); c.fillRect(-120, -7, 240, 14); c.restore(); }
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = C.amber; c.font = '900 64px "Arial Black","DejaVu Sans",sans-serif'; c.fillText('BESTZEITEN', W / 2, 52, W - 60); c.fillRect(60, 92, W - 120, 5);
    const best = [...(rec || [])].filter((r) => r && Number.isFinite(r.time)).sort((a, b) => a.time - b.time).slice(0, 8);
    if (!best.length) { c.fillStyle = C.foam; c.font = '700 40px "Trebuchet MS","DejaVu Sans",sans-serif'; c.fillText('Noch keine Zeit.', W / 2, 250); c.fillText('Noch keine Ausreden.', W / 2, 310); }
    best.forEach((r, i) => { const m = CREW.find((x) => x.id === r.crew), y = 128 + i * 50; c.font = `800 ${i ? 38 : 42}px "Trebuchet MS","DejaVu Sans",sans-serif`; c.textAlign = 'right'; c.fillStyle = i ? '#cfc7ae' : C.amber; c.fillText(i + 1 + '.', 106, y); c.fillStyle = m ? m.color : '#fff'; c.beginPath(); c.arc(140, y, 13, 0, 7); c.fill(); c.strokeStyle = C.foam; c.lineWidth = 3; c.stroke(); c.textAlign = 'left'; c.fillStyle = i ? C.foam : C.amber; c.fillText(r.name || (m ? m.name : r.crew), 172, y, 330); c.textAlign = 'right'; c.fillText(r.time.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' s', W - 60, y); });
    this.tex.needsUpdate = true; const top = best.length ? best[0].time : null, hit = this.top != null && top != null && top < this.top; this.top = top; return hit;
  }
  dispose() { this.g.parent && this.g.parent.remove(this.g); this.frame.geometry.dispose(); this.face.geometry.dispose(); this.face.material.dispose(); this.tex.dispose(); }
}
