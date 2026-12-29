import * as THREE from 'three';
import { WATER_Y } from '../../../shared/defs.js';
import { DISC } from '../gameplay/physics.js';
import { SDF, GLSL_SKY, GLSL_WAVE } from './common.js';

export function createWater(U) {
  // Polares Gitter: innen fein, außen grob
  const rings = [0]; let r = 0; while (r < 1300) { r += r < 76 ? 1.7 : Math.max(2, (r - 50) * 0.16); rings.push(r); }
  const SEG = 112, pos = [0, 0, 0], idx = [];
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < SEG; j++) { const a = (j + (i % 2) * 0.5) / SEG * Math.PI * 2; pos.push(Math.sin(a) * rings[i], 0, Math.cos(a) * rings[i]); }
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + j, 1 + (j + 1) % SEG);
  for (let i = 1; i < rings.length - 1; i++) for (let j = 0; j < SEG; j++) { const a = 1 + (i - 1) * SEG + j, b = 1 + (i - 1) * SEG + (j + 1) % SEG, c = a + SEG, d = b + SEG; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, side: THREE.DoubleSide,
    vertexShader: `uniform float uTime; uniform mat4 uReflM; varying vec3 vW; varying vec4 vR; varying float vH; ${GLSL_WAVE}
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vH=waveH(w.xz); vR=uReflM*w; w.y+=vH; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
    uniform float uTime,uAmp,uTravel,uSpeed,uFogD,uReflOn,uDisc,uShoreC,uSceneZ,uWarm; uniform vec4 uDeck; uniform vec4 uIsles[4]; uniform vec4 uSplash; uniform float uMorph; uniform sampler2D uNoise,uRefl,uShore,uSdf; uniform vec3 uDeep,uShallow,uSunCol;
    varying vec3 vW; varying vec4 vR; varying float vH; ${GLSL_SKY}
    float sdBox(vec2 p,vec2 c,vec2 b){ vec2 d=abs(p-c)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
    void main(){
      vec2 p=vW.xz; vec2 q=p+vec2(0.,uTravel); vec3 toC=cameraPosition-vW; float dist=length(toC); vec3 V=toC/dist;
      vec2 dc=p-vec2(0.,${DISC.z.toFixed(1)}); float dr=length(dc);
      float rimN=texture2D(uNoise,vec2(atan(dc.x,dc.y)*.9,.3)).r-.5; float rim=uDisc+rimN*5.-dr; if(rim<0.) discard;
      vec2 n1=texture2D(uNoise,q*.045+uTime*vec2(.008,.005)).gb-.5, n2=texture2D(uNoise,q*.13+uTime*vec2(-.017,.012)).gb-.5, n3=texture2D(uNoise,q*.41+uTime*vec2(.03,-.035)).gb-.5;
      float fd=1./(1.+dist*.018); vec2 nn=(n1*.55+n2*.55*mix(.5,1.,fd)+n3*.42*fd)*(.42+.42*uAmp);
      // sanfte Windfelder: glatte und gekräuselte Bahnen
      float wind=texture2D(uNoise,q*.006+uTime*.0012).r; nn*=mix(.35,1.25,smoothstep(.32,.66,wind));
      vec3 N=normalize(vec3(nn.x,1.,nn.y));
      if(cameraPosition.y<vW.y){ // von unten
        float up=max(dot(-V,vec3(0.,1.,0.)),0.); vec3 R=refract(-V,vec3(-N.x,-N.y,-N.z),1.33);
        float win=smoothstep(.60,.80,up+nn.x*.6); vec3 c=mix(uUnderCol*1.25,skyBase(normalize(vec3(-V.x,.7,-V.z)))*vec3(.62,.95,.9)+uSunCol*pow(max(dot(-V,uSunDir),0.),24.)*1.2,win);
        float ca=abs(texture2D(uNoise,q*.16+uTime*.012).r-texture2D(uNoise,q*.21-uTime*.015).r); c*=.72+.5*texture2D(uNoise,q*.09+uTime*.01).r; c+=(uUnderCol*.7+uSunCol*.25)*smoothstep(.07,.0,ca)*.75; c=mix(c,uUnderCol*(1.+up*.4),1.-exp(-dist*.05)); gl_FragColor=vec4(c,1.);
      } else {
        // Ufer
        vec2 sp=p-vec2(0.,uShoreC+uSceneZ); float sr=length(sp); float sd=texture2D(uShore,vec2(atan(sp.x,sp.y)/6.2831853+.5,.5)).r-sr;
        for(int i=0;i<4;i++) if(uIsles[i].z>0.) sd=min(sd,length(p-uIsles[i].xy-vec2(0.,uSceneZ))-uIsles[i].z);
        sd=mix(sd,60.,min(1.,step(1000.,sd)+step(uDisc,1000.)));
        vec4 dt=texture2D(uSdf,(p-vec2(${SDF.x0}.,${SDF.z0}.))/${SDF.size}.); float hull=min(mix(dt.r,dt.g,uMorph),sdBox(p,vec2(0.,-4.7),vec2(5.05,4.5)));
        float fN=texture2D(uNoise,q*.11+uTime*vec2(.012,.01)).r, fF=texture2D(uNoise,q*.5-uTime*vec2(.02,.03)).a;
        float ndv=max(dot(N,V),0.); float fres=.025+.975*pow(max(1.-ndv,0.),5.); fres=min(fres,.93);
        float shal=exp(-max(sd,0.)*.16);
        vec3 body=mix(uDeep,uShallow,clamp(shal*.9+.10+(wind-.5)*.18+vH*1.2,0.,1.));
        body+=uShallow*uSunCol*.22*pow(max(dot(-V,normalize(uSunDir+vec3(0.,-.3,0.))),0.),3.)*(.6+4.*max(vH,0.));
        body*=mix(.55,1.,smoothstep(-1.2,2.2,hull)); // Schatten am Rumpf
        body+=uShallow*uSpace*(.10+.22*smoothstep(.5,.72,fN)*fF+.5*smoothstep(26.,0.,rim)); vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; R=normalize(R); vec3 refl=skyBase(R);
        float ch=texture2D(uNoise,R.xz/(R.y+.3)*.045).r; refl=mix(refl,refl*.92+uSunCol*.05,smoothstep(.5,.7,ch));
        if(uReflOn<.5) refl=mix(refl,uDeep*.55+vec3(.03,.06,.02),(1.-smoothstep(.10,.34,R.y))*(1.-uSpace)*.75*(1.-smoothstep(90.,260.,dist))); if(uReflOn>.5){ vec2 ruv=vR.xy/vR.w+nn*vec2(.16,.30)*(.35+.65*fd); vec4 rt=texture2D(uRefl,clamp(ruv,.002,.998)); refl=mix(refl,rt.rgb/max(rt.a,.001),clamp(rt.a,0.,1.)*.92); }
        vec3 c=mix(body,refl,fres);
        // Glitzer
        vec2 g1=texture2D(uNoise,q*.33+uTime*vec2(.035,.02)).gb-.5,g2=texture2D(uNoise,q*.71-uTime*vec2(.03,.045)).gb-.5; vec3 GN=normalize(vec3((g1+g2)*(.75+.25*uAmp)+nn*.7,1.).xzy);
        vec3 H=normalize(V+uSunDir); float sp1=pow(max(dot(GN,H),0.),420.); c+=uSunCol*min(sp1*9.,mix(1.1,7.,smoothstep(4.,30.,dist)))*(1.-uHaze)*mix(1.,.35,smoothstep(150.,500.,dist));
        // Schaum: Rumpf, Ufer, Heckwelle
        float foam=0.; float hb=.16+.16*sin(uTime*1.4+p.x*.7+p.y*.6)+uSpeed*.35; foam+=smoothstep(hb+.42,hb-.08,hull+(fF-.5)*.8)*step(-.05,hull)*.95;
        float ring=abs(hull-1.05-.35*sin(uTime*.7)-(fN-.5)*1.3); foam+=smoothstep(.13,.0,ring)*smoothstep(.42,.58,fF)*.5;
        float sb=.8+.5*sin(uTime*.9+fN*9.); foam+=smoothstep(sb+.7,sb-.5,sd+(fF-.5)*1.4)*.75;
        if(uSplash.z<2.2){ float sr2=sdBox(p,uSplash.xy,vec2(3.6))-uSplash.z*4.5; float am=(1.-uSplash.z/2.2)*uSplash.w; foam+=smoothstep(1.3,.1,abs(sr2+(fF-.5)*1.6))*smoothstep(.34,.55,fF+.25*am)*am*1.3; }
        if(uSpeed>.01){ float bz=-9.2-p.y; float w=smoothstep(0.,1.5,bz); float half_=3.2+bz*.16; float ed=abs(abs(p.x)-half_-bz*.22); float wake=w*exp(-bz*.028)*(smoothstep(half_,half_*.2,abs(p.x))*smoothstep(.36,.62,fF+.12*exp(-bz*.05))+smoothstep(1.4,.1,ed)*smoothstep(.38,.6,fF)*.9);
          float bow=p.y-uDeck.y; float bk=(abs(p.x)-uDeck.x); wake+=smoothstep(.9,.0,abs(bk-(-bow)*.32-.3))*step(bow,.5)*step(-uDeck.y-4.,bow)*smoothstep(.4,.65,fF)*.7; foam+=wake*uSpeed; }
        foam+=smoothstep(2.2,.0,rim)*smoothstep(.3,.6,fF+.25*smoothstep(1.2,0.,rim));
        foam=clamp(foam,0.,1.); c=mix(c,(uHorizon*.35+uSunCol*.42)*(.75+.3*fF)*mix(1.,1.25,uSpace),foam*.88);
        float f=1.-exp(-pow(dist*uFogD,1.35)-pow(dist*.0245*uHaze,3.)); f=max(f,smoothstep(500.,1100.,dist)); vec3 fdv=normalize(vec3(-V.x,.012,-V.z)); c=mix(c,skyBase(fdv),f*(1.-uSpace));
        float a=mix(.84,1.,clamp(fres*2.5+foam+dist*.03,0.,1.)); gl_FragColor=vec4(c,a);
      }
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(0, WATER_Y, 10); mesh.frustumCulled = false; mesh.name = 'water'; mesh.renderOrder = 1;
  return mesh;
}

// Planare Spiegelung der Ebene y = WATER_Y (nur Ebene LAYER_REFLECT)
export function createReflection(U, layer) {
  const rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType }); const cam = new THREE.PerspectiveCamera(); cam.layers.set(layer);
  const p = new THREE.Vector3(), rot = new THREE.Matrix4(), look = new THREE.Vector3(), tgt = new THREE.Vector3(), plane = new THREE.Plane(), cp = new THREE.Vector4(), q = new THREE.Vector4(), nrm = new THREE.Vector3(0, 1, 0), pt = new THREE.Vector3(0, WATER_Y - 0.12, 0), cc = new THREE.Color();
  U.uRefl.value = rt.texture;
  return {
    size(w, h, s) { rt.setSize(Math.max(64, Math.round(w * s)), Math.max(64, Math.round(h * s))); },
    render(renderer, scene, camera) {
      p.setFromMatrixPosition(camera.matrixWorld); if (p.y < WATER_Y + 0.05) { U.uReflOn.value = 0; return; } U.uReflOn.value = 1;
      rot.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(p);
      cam.position.set(p.x, 2 * WATER_Y - p.y, p.z); tgt.set(look.x, 2 * WATER_Y - look.y, look.z); cam.up.set(0, 1, 0).applyMatrix4(rot); cam.up.y *= -1; cam.lookAt(tgt); cam.near = camera.near; cam.far = camera.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
      const M = U.uReflM.value; M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); M.multiply(cam.projectionMatrix); M.multiply(cam.matrixWorldInverse);
      plane.setFromNormalAndCoplanarPoint(nrm, pt).applyMatrix4(cam.matrixWorldInverse); cp.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements; q.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const old = renderer.getRenderTarget(), sa = renderer.shadowMap.autoUpdate, a = renderer.getClearAlpha(); renderer.getClearColor(cc); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.setClearColor(cc, a); renderer.shadowMap.autoUpdate = sa;
    },
    dispose() { rt.dispose(); },
  };
}
