// Gemeinsame Uniforms, GLSL-Bausteine, Geometrie-Builder und Materialien der Welt.
import * as THREE from 'three';
import { WATER_Y, ACTS } from '../../../shared/defs.js';

export const LAYER_REFLECT = 2;
export const C = (h) => new THREE.Color(h);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const lerp = (a, b, k) => a + (b - a) * k;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), f), lerp(h2(i, j + 1), h2(i + 1, j + 1), f), g); }
export const fbm = (x, y) => (noise(x, y) * 4 + noise(x * 2.1 + 7, y * 2.1) * 2 + noise(x * 4.3, y * 4.3 + 3)) / 7;

// ---- Wellen: JS und GLSL aus derselben Tabelle ----
const WAVES = [[0.8, 0.6, 0.42, 0.045, 0.95], [-0.5, 0.866, 0.71, 0.03, 1.35], [0.97, -0.24, 1.13, 0.018, 1.8], [-0.86, -0.5, 1.9, 0.01, 2.5]];
export function waveAt(x, z, t, amp, travel) {
  const zz = z + travel, r = Math.hypot(x, z - 10), f = 1 - smooth(70, 200, r);
  if (f <= 0) return WATER_Y;
  let h = 0;
  for (let i = 0; i < 4; i++) { const w = WAVES[i]; h += w[3] * Math.sin((w[0] * x + w[1] * zz) * w[2] + t * w[4]); }
  return WATER_Y + h * amp * f;
}
const fl = (v) => v.toFixed(5);
export const GLSL_WAVE = `
uniform float uAmp, uTravel;
float waveH(vec2 p){ float r=length(p-vec2(0.,10.)); float f=1.-smoothstep(70.,200.,r); vec2 q=p+vec2(0.,uTravel); float h=0.;
${WAVES.map((w) => `h+=${fl(w[3])}*sin(dot(q,vec2(${fl(w[0])},${fl(w[1])}))*${fl(w[2])}+uTime*${fl(w[4])});`).join('\n')}
return h*uAmp*f; }`;

// ---- Uniforms (eine Instanz, von allen Weltmaterialien geteilt) ----
export function makeUniforms() {
  const v = (x) => ({ value: x });
  return {
    uTime: v(0), uAmp: v(1), uTravel: v(0), uSpeed: v(0),
    uZenith: v(C('#2a6fb5')), uMid: v(C('#8cc4e8')), uHorizon: v(C('#ffe2b0')), uGlowCol: v(C('#ffb35c')), uSunCol: v(C('#fff0d0')), uMist: v(C('#f6e3c4')),
    uSunDir: v(new THREE.Vector3(0.4, 0.4, 0.7).normalize()), uHaze: v(0), uFall: v(3), uFogD: v(0.0016), uSpace: v(0), uUnder: v(0),
    uCloud: v(0.5), uCloudCol: v(C('#fff4e2')), uCloudShade: v(C('#b9a9b8')), uDeep: v(C('#0d4a63')), uShallow: v(C('#4fa39a')), uUnderCol: v(C('#0f5f66')),
    uGlow: v(1), uStencil: v(null), uGrow: v(0), uSdf: v(null), uMorph: v(1), uSplash: v(new THREE.Vector4(0, 0, 9, 0)), uDeck: v(new THREE.Vector4(5, 8, 0, 0)),
    uNoise: v(noiseTexture()), uShore: v(null), uShoreC: v(10), uIsles: v([0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -1, 0))), uSceneZ: v(0),
    uDisc: v(1e5), uRefl: v(null), uReflOn: v(0), uReflM: v(new THREE.Matrix4()), uWarm: v(0),
  };
}
export const GLSL_SKY = `
uniform vec3 uZenith,uMid,uHorizon,uGlowCol,uMist,uSunDir,uUnderCol; uniform float uHaze,uFall,uSpace,uUnder;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.); y=mix(y,abs(d.y),uSpace);
  vec3 c=mix(uMid,uZenith,smoothstep(.08,.85,y)); c=mix(uHorizon,c,1.-exp(-y*uFall*2.6));
  float s=max(dot(d,uSunDir),0.);
  c+=uGlowCol*(pow(s,6.)*.22*exp(-y*2.5)+pow(s,40.)*.4);
  return mix(c,uMist,uHaze*(1.-.35*y));
}`;

function noiseTexture() {
  // R: kachelbares fbm, GB: Normalen daraus, A: feineres Rauschen
  const S = 256, H = new Float32Array(S * S), F = new Float32Array(S * S);
  const per = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const q = (a, b) => h2(((a % p) + p) % p + s * 57, ((b % p) + p) % p + s * 131); return lerp(lerp(q(i, j), q(i + 1, j), f), lerp(q(i, j + 1), q(i + 1, j + 1), f), g); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, w = 0.5, p = 4, b = 0;
    for (let o = 0; o < 5; o++) { a += w * per(x / S * p, y / S * p, p, o); if (o > 1) b += w * 4 * per(x / S * p, y / S * p, p, o + 9); w *= 0.5; p *= 2; }
    H[y * S + x] = a / 0.97; F[y * S + x] = b / 0.875;
  }
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, xp = y * S + ((x + 1) % S), xm = y * S + ((x + S - 1) % S), yp = ((y + 1) % S) * S + x, ym = ((y + S - 1) % S) * S + x;
    d[i * 4] = clamp(H[i], 0, 1) * 255; d[i * 4 + 1] = clamp(0.5 + (H[xm] - H[xp]) * 5, 0, 1) * 255; d[i * 4 + 2] = clamp(0.5 + (H[ym] - H[yp]) * 5, 0, 1) * 255; d[i * 4 + 3] = clamp(F[i], 0, 1) * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---- Material: Vertexfarben + Leuchtanteil + Himmelsnebel. mode: '', sway, float, grow, deck ----
export function matte(U, { mode = '', side = THREE.FrontSide, rough = 0.85, map = null, metal = 0, transparent = false, opacity = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: !map, roughness: rough, metalness: metal, side, map, alphaTest: map ? 0.5 : 0, transparent, opacity });
  m.onBeforeCompile = (s) => {
    for (const k in U) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime; uniform float uGrow; varying vec3 vWP; varying float vGlow; varying vec3 vLP; ${map ? '' : 'attribute float aGlow;'} ${mode === 'deck' ? 'attribute vec3 aKind; varying vec3 vK;' : ''} ${GLSL_WAVE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vGlow=${map ? '0.' : 'aGlow'}; vLP=position;
      ${mode === 'grow' ? 'transformed.y-=uGrow;' : mode === 'deck' ? 'vK=aKind;' : ''}
      vec4 wp0=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wp0=instanceMatrix*wp0; vec3 ip=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        ${mode === 'sway' ? 'float sw=transformed.y*.012*sin(uTime*1.3+ip.x*.35+ip.z*.27+transformed.y*.25); transformed.x+=sw; transformed.z+=sw*.6;' : ''}
        ${mode === 'reed' ? 'float sw=transformed.y*transformed.y*.022*sin(uTime*1.7+ip.x*.5+ip.z*.4); transformed.x+=sw; transformed.z+=sw*.7;' : ''}
        ${mode === 'fish' ? 'float fs=max(length(instanceMatrix[1].xyz),.01); transformed.x+=sin(uTime*7./sqrt(fs)+ip.x*2.+ip.z*3.-position.z*4.)*.10*smoothstep(.45,-.6,position.z);' : ''}
        ${mode === 'flap' ? 'float fr=mix(9.,3.2,step(.9,length(instanceMatrix[1].xyz))); transformed.y+=abs(position.x)*sin(uTime*fr+ip.x*1.7+float(gl_InstanceID)*2.1)*.75;' : ''}
        ${mode === 'float' ? 'transformed.y+=waveH(ip.xz)/max(length(instanceMatrix[1].xyz),.01);' : ''}
      #endif
      vWP=(modelMatrix*wp0).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime,uGlow,uFogD; uniform sampler2D uNoise,uStencil,uSdf; uniform float uMorph; ${mode === 'deck' ? 'varying vec3 vK;' : ''} uniform vec3 uSunCol; varying vec3 vWP; varying float vGlow; varying vec3 vLP; ${GLSL_SKY}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${mode === 'deck' ? DECK_FRAG : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vGlow*uGlow;
      if(uUnder>.5&&vWP.y<-.75){ float ca=abs(texture2D(uNoise,vWP.xz*.16+uTime*.013).r-texture2D(uNoise,vWP.xz*.21-uTime*.016).r); totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*(smoothstep(.075,.0,ca)*1.1+.10)*(1.-uSpace*.7); }
      ${mode === 'gloss' ? 'float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2); diffuseColor.rgb*=.35+.4*fr; totalEmissiveRadiance+=vec3(.35,.85,.95)*fr*.9;' : ''}`)
      .replace('#include <fog_fragment>', `
      { vec3 fd=vWP-cameraPosition; float dist=length(fd); fd/=dist; fd.y=max(fd.y,0.)*.3; vec3 fc=skyBase(normalize(fd+vec3(0.,.012,0.)));
        float f=1.-exp(-pow(dist*uFogD,1.35)-pow(dist*.0245*uHaze,3.)); f=mix(f,1.-exp(-dist*.055),uUnder);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(fc,uUnderCol*(1.+.8*(vWP.y-cameraPosition.y)/(dist+1.)),uUnder),f*(1.-uSpace*(1.-uUnder))); }`);
  };
  m.customProgramCacheKey = () => 'w' + mode + (map ? 'm' : '');
  return m;
}
// Deck: jede frühere Ausbaustufe behält eigene Planken (Ton, Richtung). Stahlnaht an den Stufen, Fugen der Floßmodule (8 m),
// Laufwege, Schablonenschrift und Luken sind nur gemalt, alles bleibt flach und bebaubar. Jede vierte Plankenfuge = Rasterlinie.
const R4 = ACTS.map((a) => `vec2(${a.deck.x1.toFixed(1)},${a.deck.z1.toFixed(1)})`);
// Deckfläche als Abstandstextur: R = alte, G = neue Kontur (positiv = Wasser), uMorph blendet
export const SDF = { x0: -64, z0: -48, size: 128, res: 256 };
const DECK_FRAG = `
 float ed=-mix(texture2D(uSdf,(vLP.xz-vec2(${SDF.x0}.,${SDF.z0}.))/${SDF.size}.).r,texture2D(uSdf,(vLP.xz-vec2(${SDF.x0}.,${SDF.z0}.))/${SDF.size}.).g,uMorph);
 if(vK.z<.5&&uMorph<.999&&ed<0.) discard;
 if(vK.z>.5){ // Ponton: selbst gezimmert, eigener Rahmen, vier Bauarten
   bool air=vK.z>9.; float kind=mod(vK.z,10.)-1.; vec2 p=vLP.xz,q=p-vK.xy; vec2 fwp=max(fwidth(p),vec2(.0001)); float fm=max(fwp.x,fwp.y); float sd=fract(sin(dot(vK.xy,vec2(12.7,39.3)))*4375.5);
   if(air) ed=4.-max(abs(q.x),abs(q.y));
   bool cr=sd>.5; if(kind<.5) cr=mod(floor(p.x*.5)+floor(p.y*.5),2.)>.5; vec2 a=cr?p.yx:p,fa=cr?fwp.yx:fwp;
   vec3 lo=vec3(.44,.30,.155),hi=vec3(.68,.50,.30),fr=vec3(.035,.17,.26);
   if(kind>2.5){ lo=vec3(.15,.23,.135); hi=vec3(.26,.35,.205); fr=vec3(.52,.115,.045); } else if(kind>1.5){ lo=vec3(.25,.12,.065); hi=vec3(.39,.205,.115); fr=vec3(.68,.60,.44); } else if(kind>.5){ lo=vec3(.10,.215,.265); hi=vec3(.185,.335,.385); fr=vec3(.70,.38,.025); }
   float px=a.x*4.,id=floor(px),fw=fa.x*4.; float r1=fract(sin(id*12.99+sd*91.)*43758.5),r2=fract(sin((id+floor(a.y*.5)*17.)*78.2+sd*7.)*12543.7);
   float gr=texture2D(uNoise,vec2(a.x*1.9+r1*3.,a.y*.12+r2)).a; float worn=texture2D(uNoise,p*.31+sd).r*.6+gr*.4;
   vec3 w=mix(lo,hi,kind<1.5&&kind>.5?r1:r2*.7+r1*.3)*(.74+gr*.5); if(kind>.5) w=mix(w,vec3(.46,.32,.19)*(.7+gr*.5),smoothstep(.54,.64,worn)*.75);
   float e=abs(fract(px)-.5); w*=1.-.6*smoothstep(.46-fw,.478,e)*clamp(.16/fw,0.,1.);
   vec2 g=abs(fract(p+.5)-.5); vec2 gl=1.-smoothstep(vec2(.011),vec2(.011)+fwp*1.5,g); w*=1.-.38*max(gl.x,gl.y);
   float sy=abs(fract(a.y+.5)-.5)-.07; float nail=(1.-smoothstep(.010,.014+fm,length(vec2(abs((fract(px)-.5)*.25)-.06,sy))))*clamp(.02/fm,0.,1.); w=mix(w,vec3(.12,.09,.07),nail*.8);
   float wear=smoothstep(.30,.62,worn); float e8=4.-max(abs(q.x),abs(q.y)); vec2 al=abs(q); float along=al.x>al.y?q.y:q.x;
   // Rahmen, Stoß und Kupplungsbleche
   float frm=1.-smoothstep(.17,.17+fm,e8); w=mix(w,fr*(.75+gr*.4)*(.8+.35*wear),frm); w*=1.-.45*(1.-smoothstep(.012,.012+fm,abs(e8-.19)));
   float inner=step(.6,ed); float pl=step(abs(abs(along)-2.),.26)*(1.-smoothstep(.30,.30+fm,e8))*inner; w=mix(w,vec3(.30,.33,.34)*(.85+gr*.3),pl); vec2 bv=vec2(abs(abs(abs(along)-2.)-.16),e8-.2); w=mix(w,vec3(.07),pl*(1.-smoothstep(.022,.026+fm,length(bv))));
   w*=1.-.7*inner*(1.-smoothstep(.02,.02+fm,e8));
   vec2 tu=vec2((2.-q.x)/4.,(q.y+3.3)/1.); if(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.){ float n=floor(fract(sd*7.31)*8.)+8.; vec2 tc=vec2((mod(n,2.)+tu.x)*.5,1.-(floor(n*.5)+1.-tu.y)*.125); w=mix(w,vec3(.88,.81,.64),texture2D(uStencil,tc).r*(.30+.40*wear)); }
   w=mix(w,vec3(.085,.085,.09)*(.8+gr*.5),(1.-smoothstep(.09,.09+fm,ed))*.85); diffuseColor.rgb=w;
 } else { vec2 p=vLP.xz; vec2 fwp=max(fwidth(p),vec2(.0001)); float far=smoothstep(.02,.12,max(fwp.x,fwp.y));
   vec2 S0=${R4[0]},S1=${R4[1]},S2=${R4[2]},S3=${R4[3]};
   float d0=max(abs(p.x)-S0.x,p.y-S0.y),d1=max(abs(p.x)-S1.x,p.y-S1.y),d2=max(abs(p.x)-S2.x,p.y-S2.y),d3=max(abs(p.x)-S3.x,p.y-S3.y);
   float sec=step(0.,d0)+step(0.,d1)+step(0.,d2)+step(0.,d3);
   bool cross_=sec==1.||sec==3.; vec2 a=cross_?p.yx:p; vec2 fa=cross_?fwp.yx:fwp;
   float px=a.x*4.; float id=floor(px); float fw=fa.x*4.; float fz=fa.y;
   float rnd=fract(sin((id+sec*31.)*12.9898)*43758.5453); float seg=floor((a.y+rnd*7.)/4.); float r2=fract(sin((id+seg*17.3+sec*7.)*78.233)*12543.7);
   float gr=texture2D(uNoise,vec2(a.x*1.9+rnd*3.,a.y*.11+r2)).a; float gr2=texture2D(uNoise,p*.045).r;
   vec3 lo=vec3(.39,.185,.075),hi=vec3(.60,.335,.155);
   if(sec==1.){ lo=vec3(.50,.29,.125); hi=vec3(.70,.46,.235); } else if(sec==2.){ lo=vec3(.30,.115,.055); hi=vec3(.47,.215,.105); }
   else if(sec==3.){ lo=vec3(.335,.255,.18); hi=vec3(.50,.405,.30); } else if(sec==4.){ lo=vec3(.44,.23,.095); hi=vec3(.62,.38,.18); }
   vec3 w=mix(lo,hi,r2*.75+rnd*.25); w=mix(w,vec3(.50,.38,.25),smoothstep(.45,.75,gr2)*.3); w*=.72+gr*.56;
   vec2 mp=vec2(p.x,p.y-4.)/8.; vec2 mi=floor(mp),ml=fract(mp)*8.; float mh=fract(sin(dot(mi,vec2(41.3,17.9)))*2843.7); w*=1.+(mh-.5)*.16*step(1.,sec);
   float e=abs(fract(px)-.5); float gap=smoothstep(.465-fw,.48,e)*clamp(.16/fw,0.,1.);
   vec2 g=abs(fract(p+.5)-.5); vec2 gl=1.-smoothstep(vec2(.011),vec2(.011)+fwp*1.5,g);
   float jz=abs(fract((a.y+rnd*7.)/4.+.5)-.5)*4.; float joint=1.-smoothstep(.008,.008+fz*1.5,jz);
   float sy=abs(fract(a.y+.5)-.5)-.05; vec2 s2=vec2(abs((fract(px)-.5)*.25)-.06,sy); float screw=(1.-smoothstep(.009,.013+fz,length(s2)))*clamp(.02/fz,0.,1.);
   w*=1.-.62*gap; w*=1.-.36*max(gl.x,gl.y); w*=1.-.5*joint; w=mix(w,vec3(.13,.09,.06),screw*.8);
   float wear=smoothstep(.30,.62,texture2D(uNoise,p*.23).r*.6+gr*.4); vec3 paint=vec3(.86,.78,.58);
   // Laufweg in der Mitte und zwei Querwege: rutschhemmend abgesetzt, gestrichelter Rand
   float lane=step(abs(p.x),1.)*step(9.,p.y); float cl=max(step(abs(p.y-19.),1.),step(abs(p.y-41.),1.))*step(1.,sec)*step(abs(p.x),30.);
   float lanes=max(lane,cl); w=mix(w,w*.70+vec3(.035,.045,.05),lanes*.75);
   float ex=lane<.5?0.:1.-smoothstep(.035,.035+fwp.x,abs(abs(p.x)-.93)); ex*=step(.35,fract(p.y*.5))*(1.-cl);
   float ez=cl<.5?0.:1.-smoothstep(.035,.035+fwp.y,min(abs(abs(p.y-19.)-.93),abs(abs(p.y-41.)-.93))); ez*=step(.35,fract(p.x*.5))*(1.-lane);
   w=mix(w,paint,max(ex,ez)*(.30+.4*wear));
   if(sec>=1.){ // Luke in einzelnen Zellen
     vec2 ce=floor(p),cf=fract(p)-.5; float ch=fract(sin(dot(ce,vec2(12.98,78.23)))*43758.5); if(ch<.009&&lanes<.5){ float bx=max(abs(cf.x),abs(cf.y)); float tr=step(.5,fract((cf.x+cf.y)*7.))*step(.5,fract((cf.x-cf.y)*7.)); vec3 st=vec3(.20,.225,.23)*(1.+.35*tr*(1.-far)); st=mix(st,vec3(.09,.09,.09),smoothstep(.37,.385,bx)); w=mix(w,st,1.-smoothstep(.41,.415+fwp.x,bx)); } }
   if(sec>=2.){ // Modulfugen, Eckwinkel, Schrift
     vec2 md=min(ml,8.-ml); float seam=1.-smoothstep(.022,.022+max(fwp.x,fwp.y)*1.2,min(md.x,md.y)); w*=1.-.55*seam;
     float cor=step(max(md.x,md.y),.95)*step(.16,min(md.x,md.y))*(1.-smoothstep(.24,.24+fwp.x,min(md.x,md.y))); w=mix(w,paint,cor*(.22+.35*wear)*(1.-lanes));
     if(mod(mi.x+mi.y,2.)>.5&&lanes<.5){ vec2 tu=vec2((5.6-ml.x)/3.2,(ml.y-.45)/.8); if(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.){ float n=mod(mi.x*3.+mi.y*5.+80.,8.); vec2 tc=vec2((mod(n,2.)+tu.x)*.5,1.-(floor(n*.5)+1.-tu.y)*.125); w=mix(w,paint,texture2D(uStencil,tc).r*(.28+.42*wear)); } } }
   // Stahlnaht mit Bolzen zwischen den Ausbaustufen
   float sd=min(min(abs(d0),abs(d1)),min(abs(d2),abs(d3))); float al=min(abs(d0),min(abs(d1),min(abs(d2),abs(d3))));
   float strip=(1.-smoothstep(.075,.075+max(fwp.x,fwp.y),sd))*step(.2,ed); vec2 bo=abs(fract(p*2.)-.5)*.5; float bolt=1.-smoothstep(.016,.022+max(fwp.x,fwp.y),length(vec2(al,min(bo.x,bo.y))+0.));
   w=mix(w,vec3(.25,.275,.285)*(.85+gr*.3),strip*.9); w=mix(w,vec3(.09),bolt*strip*(1.-far));
   // Gummikante außen
   w=mix(w,vec3(.085,.085,.09)*(.8+gr*.5),(1.-smoothstep(.13,.13+fwp.x,ed))*.85);
   diffuseColor.rgb=w; }`;

// ---- Builder: sammelt transformierte Primitive in eine Geometrie ----
const cache = new Map();
const unit = (k, f) => { if (!cache.has(k)) { const g = f(); cache.set(k, g.index ? g.toNonIndexed() : g); } return cache.get(k); };
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), N3 = new THREE.Matrix3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), P = new THREE.Vector3();
export class Builder {
  constructor(anchored = false) { this.p = []; this.n = []; this.c = []; this.g = []; this.a = anchored ? [] : null; this.stack = [new THREE.Matrix4()]; this.anchor = null; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)); this.stack.push(new THREE.Matrix4().multiplyMatrices(this.stack.at(-1), m)); return this; }
  pop() { this.stack.pop(); return this; }
  // o: {rx,ry,rz,glow,top(Farbe oben),flat}
  add(geo, sx, sy, sz, x, y, z, color, o = {}) {
    if (geo.index) geo = geo.toNonIndexed();
    E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); M.compose(P.set(x, y, z), Q.setFromEuler(E), S.set(sx, sy, sz)); M2.multiplyMatrices(this.stack.at(-1), M); N3.getNormalMatrix(M2);
    const pos = geo.attributes.position, nor = geo.attributes.normal, c0 = color.isColor ? color : C(color), c1 = o.top ? C(o.top) : null;
    if (!geo.boundingBox) geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, yh = geo.boundingBox.max.y - y0 || 1; const gc = geo.attributes.color;
    const cx = M2.elements[12], cz = M2.elements[14];
    for (let i = 0; i < pos.count; i++) {
      V.fromBufferAttribute(pos, i); const k = (V.y - y0) / yh; V.applyMatrix4(M2); this.p.push(V.x, V.y, V.z);
      if (this.a) { if (this.anchor === 'self') this.a.push(V.x, V.z); else if (this.anchor) this.a.push(this.anchor[0], this.anchor[1]); else this.a.push(cx, cz); }
      V.fromBufferAttribute(nor, i).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z);
      let r = c0.r, g = c0.g, b = c0.b; if (c1) { r = lerp(r, c1.r, k); g = lerp(g, c1.g, k); b = lerp(b, c1.b, k); } if (gc) { r *= gc.getX(i); g *= gc.getY(i); b *= gc.getZ(i); }
      this.c.push(r, g, b); this.g.push(o.glow || 0);
    }
    return this;
  }
  box(w, h, d, x, y, z, c, o) { return this.add(unit('box', () => new THREE.BoxGeometry(1, 1, 1)), w, h, d, x, y, z, c, o); }
  cyl(r, h, x, y, z, c, o = {}) { const s = o.seg || 10, t = o.taper ?? 1; return this.add(unit(`cy${s},${t}`, () => new THREE.CylinderGeometry(t, 1, 1, s)), r, h, r, x, y, z, c, o); }
  cone(r, h, x, y, z, c, o = {}) { const s = o.seg || 8; return this.add(unit(`co${s}`, () => new THREE.ConeGeometry(1, 1, s)), r, h, r, x, y, z, c, o); }
  ball(r, x, y, z, c, o = {}) { const d = o.det ?? 1; return this.add(unit(`ic${d}`, () => smoothIco(d)), r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), x, y, z, c, o); }
  torus(r, t, x, y, z, c, o = {}) { const k = t / r; return this.add(unit(`to${k.toFixed(3)}${o.seg || 20}${o.arc || ''}`, () => new THREE.TorusGeometry(1, k, o.tube || 6, o.seg || 20, o.arc || Math.PI * 2)), r, r, r, x, y, z, c, o); }
  prism(w, h, d, x, y, z, c, o) { return this.add(unit('prism', prismGeo), w, h, d, x, y, z, c, o); } // Satteldach, First entlang z, Unterkante y
  vault(w, h, d, x, y, z, c, o) { return this.add(unit('vault', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2)), w / 2, h, d, x, y, z, c, o); }
  tri(a, b, c, col, glow = 0) { const g = new THREE.BufferGeometry(); const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; V.set(ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]).normalize(); const n = [V.x, V.y, V.z]; g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n], 3)); return this.add(g, 1, 1, 1, 0, 0, 0, col, { glow }); }
  // Stab zwischen zwei Punkten
  rod(a, b, r, c, o = {}) { V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = V.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V.normalize()); const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return this.cyl(r, L, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, c, { seg: 4, ...o, rx: e.x, ry: e.y, rz: e.z }); }
  build() {
    const g = new THREE.BufferGeometry(); const f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aGlow', f(this.g, 1)); if (this.a) g.setAttribute('aAnchor', f(this.a, 2)); return g;
  }
  mesh(mat, { cast = false, recv = true } = {}) { const m = new THREE.Mesh(this.build(), mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
}
function smoothIco(d) { const g = new THREE.IcosahedronGeometry(1, d); const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i)); return g; }
function prismGeo() {
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0, 1, 0.5], d = [-0.5, 0, -0.5], e = [0.5, 0, -0.5], f = [0, 1, -0.5];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f, a, d, e, a, e, b].flat(), 3)); g.computeVertexNormals(); return g;
}
// Schilder-Atlas 1024x1024: Zeichenfunktion je Region; liefert Quad-Geometrie mit UVs
export class SignAtlas {
  constructor() { this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = 1024; this.g = this.cv.getContext('2d'); this.y = 0; this.x = 0; this.rowH = 0; this.r = {}; this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; }
  region(id, w, h, draw) { if (this.r[id]) return; if (this.x + w > 1024) { this.x = 0; this.y += this.rowH; this.rowH = 0; } this.rowH = Math.max(this.rowH, h); const g = this.g; g.save(); g.translate(this.x, this.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(g, w, h); g.restore(); this.r[id] = [this.x + 1, this.y + 1, w - 2, h - 2]; this.x += w; this.tex.needsUpdate = true; }
  quad(id, w, h, x, y, z, ry = 0, rx = 0) { const [a, b, c, d] = this.r[id]; const g = new THREE.PlaneGeometry(w, h); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (a + u.getX(i) * c) / 1024, 1 - (b + (1 - u.getY(i)) * d) / 1024); g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return g; }
}
export const onReflect = (o) => o.traverse((c) => { if (!c.userData.noRefl) c.layers.enable(LAYER_REFLECT); });
export function disposeTree(o) { o.traverse((c) => { if (c.geometry && !c.userData.shared) c.geometry.dispose(); if (c.isInstancedMesh) c.dispose(); }); }
