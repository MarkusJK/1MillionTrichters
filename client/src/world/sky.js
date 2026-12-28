import * as THREE from 'three';
import { GLSL_SKY } from './common.js';
export function createSky(U) {
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `
    varying vec3 vD; uniform float uTime,uCloud; uniform sampler2D uNoise; uniform vec3 uCloudCol,uCloudShade,uSunCol,uDeep; ${GLSL_SKY}
    float cl(vec2 p){ return texture2D(uNoise,p).r*.62+texture2D(uNoise,p*2.7+.31).r*.26+texture2D(uNoise,p*7.3+.7).a*.12; }
    float c2(vec2 p){ return texture2D(uNoise,p).r*.72+texture2D(uNoise,p*3.1+.31).a*.28; }
    float tri(vec3 p,vec3 w){ return c2(p.yz)*w.x+c2(p.xz+.37)*w.y+c2(p.xy+.71)*w.z; }
    float hash(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
    void main(){
      vec3 d=normalize(vD); vec3 c=skyBase(d); float s=max(dot(d,uSunDir),0.);
      if(uSpace>.01){
        float band=exp(-pow(dot(d,normalize(vec3(.45,.75,-.5)))*3.2,2.));
        vec3 w=abs(d); w*=w*w; w/=w.x+w.y+w.z; float n=tri(d*.21,w),n2=tri(d*.47+.4,w);
        c+=uSpace*(vec3(.10,.055,.20)*smoothstep(.42,.8,n)*(.35+band*1.6)+vec3(.02,.13,.17)*smoothstep(.45,.85,n2)*(.25+band));
        for(int i=0;i<2;i++){ float sc=i==0?95.:46.; vec3 g=d*sc; vec3 id=floor(g); vec3 f=fract(g)-.5; float h=hash(id+float(i)); float th=mix(.968,.93,band); float r=length(f-(vec3(hash(id+3.),hash(id+5.),hash(id+7.))-.5)*.6);
          float st=step(th,h)*smoothstep(i==0?.16:.12,0.,r); c+=uSpace*st*(i==0?1.1:3.2)*mix(vec3(.7,.85,1.),vec3(1.,.82,.6),hash(id+9.))*(.75+.25*sin(uTime*2.+h*900.)); }
      }
      if(uCloud>.01 && d.y>.004){
        vec2 p=d.xz/(d.y+.22)*.085+vec2(uTime*.0009,uTime*.0004); float n=cl(p); float n2=cl(p+uSunDir.xz*.018);
        float cov=mix(.66,.42,uCloud); float a=smoothstep(cov,cov+.085,n); float lit=clamp((n-n2)*5.5+.72-smoothstep(cov+.05,cov+.3,n)*.35,0.,1.);
        vec3 cc=mix(uCloudShade,uCloudCol,lit)+uSunCol*pow(s,14.)*.35*(1.-a*.6); a*=smoothstep(.02,.11,d.y);
        c=mix(c,mix(cc,skyBase(d),.35*(1.-smoothstep(.0,.4,d.y))),a*.94*(1.-uHaze));
      }
      float disc=smoothstep(.99935,.99965,s); c+=uSunCol*(disc*9.+pow(s,900.)*1.6)*(1.-uHaze*.8);
      c=mix(c,uDeep*1.3+uHorizon*.10,smoothstep(.0,-.12,d.y)*(1.-uSpace)*(1.-uHaze));
      if(uUnder>.5){ float sh=texture2D(uNoise,vec2(atan(d.x,d.z)*.955,uTime*.006)).r; c=uUnderCol*(1.+1.4*max(d.y,-.6))*(.86+.5*sh*smoothstep(-.7,.3,d.y)); }
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  return mesh;
}
