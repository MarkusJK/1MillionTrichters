import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Bloom + Schlusspass (Kater, Vignette, Farbkorrektur, Tonemapping). Nur Qualität 'high'.
export function createPost(renderer, scene, camera, w, h) {
  const pr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 });
  const comp = new EffectComposer(renderer, rt); comp.setPixelRatio(pr); comp.setSize(w, h); comp.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.3, 0.6, 1.05); comp.addPass(bloom);
  const fin = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uK: { value: 0 }, uT: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uUnderP: { value: 0 } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uK,uT,uUnderP; uniform vec3 uTint;
    void main(){ vec2 c=vUv-.5; vec2 uv=vUv+vec2(sin(uT*1.1+vUv.y*7.),cos(uT*.9+vUv.x*6.))*.007*uK+vec2(sin(uT*1.6+vUv.y*22.),cos(uT*1.4+vUv.x*18.))*.0025*uUnderP;
      vec3 a=texture2D(tDiffuse,uv).rgb;
      if(uK>.01){ vec2 o=vec2(.011*sin(uT*.7),.004*cos(uT*.8))*uK; float r=dot(c,c)*.018*uK; a=a*.4+.3*texture2D(tDiffuse,uv+o+c*r).rgb+.3*texture2D(tDiffuse,uv-o-c*r).rgb; float l=dot(a,vec3(.3,.6,.1)); a=mix(a,vec3(l)*vec3(1.05,1.,.86),.38*uK); }
      a*=uTint; float l=dot(a,vec3(.2126,.7152,.0722)); a=mix(vec3(l),a,1.12); a=a*(.90+.22*smoothstep(.0,.55,l));
      a*=1.-smoothstep(.36,1.,length(c*vec2(1.05,1.)))*(.34+.3*uK);
      gl_FragColor=vec4(max(a,0.),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
    }` })); comp.addPass(fin); fin.renderToScreen = true;
  return { u: fin.material.uniforms, bloom, render: () => comp.render(), size(w2, h2) { comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w2, h2); }, dispose() { comp.passes.forEach((p) => p.dispose?.()); comp.dispose(); rt.dispose(); } };
}
