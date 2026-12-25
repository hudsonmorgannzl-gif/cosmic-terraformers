// Picture finishing. The world is drawn in high dynamic range, then: contact shadows, bloom, sun shafts, tone curve, colour grade, sharpening, grain.
import * as THREE from 'three';
const VERT = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
import { AGX } from './render-glsl.js';
const HEAD = 'precision highp float; varying vec2 vUv; ';

// Occlusion from depth alone: how much nearby geometry rises above each pixel's own surface.
const AO = HEAD + `uniform highp sampler2D tD; uniform vec2 uPx; uniform vec4 uP; uniform float uSpin;
float lin(float d){ return uP.x*uP.y/(uP.y-d*(uP.y-uP.x)); }
vec3 at(vec2 u){ float z=lin(textureLod(tD,u,0.).r); return vec3((u*2.-1.)*uP.zw*z,-z); }
void main(){ float d0=textureLod(tD,vUv,0.).r; if(d0<.03||d0>.99999){ gl_FragColor=vec4(1.,0.,0.,1.); return; }
  vec3 p=at(vUv); vec2 ex=vec2(uPx.x,0.),ey=vec2(0.,uPx.y); vec3 l=p-at(vUv-ex),r=at(vUv+ex)-p,b=p-at(vUv-ey),t=at(vUv+ey)-p;
  vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t)); float z=-p.z;
  float a=6.283*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+uSpin),o=0.;
  for(int i=0;i<TAPS;i++){ float f=(float(i)+.5)/float(TAPS),q=a+float(i)*2.39996; float R=mix(.12,1.5,f*f); vec2 u=vUv+vec2(cos(q),sin(q))*R/(uP.zw*z*2.);
    vec3 v=at(u)-p; float L=length(v); o+=max(dot(v/max(L,1e-3),n)-.12,0.)*smoothstep(2.4,.2,L); }
  gl_FragColor=vec4(clamp(1.-o*1.75/float(TAPS),0.,1.),z,0.,1.); }`;
const AOBLUR = HEAD + `uniform sampler2D tA; uniform vec2 uPx; void main(){ vec2 c=texture2D(tA,vUv).rg; float s=0.,w=0.; for(int x=-2;x<2;x++) for(int y=-2;y<2;y++){ vec2 q=texture2D(tA,vUv+(vec2(x,y)+.5)*uPx).rg; float k=exp(-abs(q.g-c.g)*4./(1.+c.g*.12)); s+=q.r*k; w+=k; } gl_FragColor=vec4(w>.01?s/w:c.r,c.g,0.,1.); }`;
const DOWN = HEAD + `uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 o){ vec3 c=min(texture2D(tA,vUv+o*uPx).rgb,vec3(24.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(1.5,4.5,l); c/=1.+l*.1; } return c; }
void main(){ gl_FragColor=vec4(s(vec2(0.))*.2+(s(vec2(-1.))+s(vec2(1.))+s(vec2(-1.,1.))+s(vec2(1.,-1.)))*.125+(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.075,1.); }`;
const UP = HEAD + `uniform sampler2D tA,tB; uniform vec2 uPx; void main(){ vec3 c=texture2D(tA,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.); c+=texture2D(tA,vUv+o*uPx).rgb*3.; } gl_FragColor=vec4(c/16.*1.02+texture2D(tB,vUv).rgb,1.); }`;
const RAYS = HEAD + `uniform sampler2D tA; uniform highp sampler2D tD; uniform vec2 uSun; uniform float uAsp;
void main(){ vec2 d=(uSun-vUv)/22.,u=vUv+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); vec3 c=vec3(0.); float k=1.;
  for(int i=0;i<22;i++){ if(textureLod(tD,u,0.).r>.99999){ vec2 e=(u-uSun)*vec2(uAsp,1.); c+=min(texture2D(tA,u).rgb,vec3(3.))*k*exp(-dot(e,e)*9.); } u+=d; k*=.95; } gl_FragColor=vec4(c/22.,1.); }`;
const FINAL = HEAD + `uniform sampler2D tA,tAO,tB,tR; uniform vec2 uPx; uniform float uBloom,uRay,uAO,uSat,uTime,uSharp,uCave; uniform vec3 uTint;
${AGX}
void main(){ vec2 q=vUv-.5; float v=dot(q,q); vec3 c=texture2D(tA,vUv).rgb;
  vec3 a=texture2D(tA,vUv+vec2(uPx.x,0.)).rgb,b=texture2D(tA,vUv-vec2(uPx.x,0.)).rgb,e=texture2D(tA,vUv+vec2(0.,uPx.y)).rgb,f=texture2D(tA,vUv-vec2(0.,uPx.y)).rgb;
  vec3 lo=min(c,min(min(a,b),min(e,f))),hi=max(c,max(max(a,b),max(e,f))); c=clamp(c+(c-(a+b+e+f)*.25)*uSharp,lo,hi);
  vec2 ao=texture2D(tAO,vUv).rg; float A=mix(1.,ao.r,uAO*smoothstep(90.,25.,ao.g)); c*=mix(vec3(A),pow(vec3(A),vec3(.82,.95,1.05)),.6);
  c+=texture2D(tB,vUv).rgb*uBloom+texture2D(tR,vUv).rgb*uRay*uTint; c*=(1.-v*.42)*mix(.80,1.05,uCave);
  c=agx(c*1.62); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c+=vec3(-.006,.0,.010)*(1.-l)*(1.-l)*(1.-uCave)*l*3.+vec3(.010,.004,-.012)*l*l; c=clamp(c,0.,1.);
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014; gl_FragColor=vec4(c,1.); }`;

export function createPost(gl, G, phone) {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(tri), sc = new THREE.Scene(), cam = new THREE.Camera(); mesh.frustumCulled = false; sc.add(mesh);
  const u = v => ({ value: v }), V2 = () => new THREE.Vector2(), mk = (fragmentShader, uniforms, defines) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, ...(defines ? { defines } : {}), depthTest: false, depthWrite: false });
  const M = {
    ao: mk(AO, { tD: u(null), uPx: u(V2()), uP: u(new THREE.Vector4()), uSpin: u(0) }, { TAPS: 10 }), aob: mk(AOBLUR, { tA: u(null), uPx: u(V2()) }), down: mk(DOWN, { tA: u(null), uPx: u(V2()), uFirst: u(0) }),
    up: mk(UP, { tA: u(null), tB: u(null), uPx: u(V2()) }), rays: mk(RAYS, { tA: u(null), tD: u(null), uSun: u(V2()), uAsp: u(1) }),
    fin: mk(FINAL, { tA: u(null), tAO: u(null), tB: u(null), tR: u(null), uPx: u(V2()), uBloom: u(.5), uRay: u(0), uAO: u(1), uSat: G.uSat, uTime: G.uTime, uSharp: u(.28), uCave: u(0), uTint: u(new THREE.Vector3(1, 1, 1)) }),
  };
  let T = null, w = 0, h = 0; const size = V2(), sun = new THREE.Vector3(), fw = new THREE.Vector3();
  const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const small = phone ? { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : {};   // 4 bytes a pixel instead of 8
  function drop() { if (!T) return; T.hdr.depthTexture.dispose(); for (const t of [T.hdr, T.scn, T.rayb, T.ao, T.aob, T.rays, ...T.d, ...T.u]) t.dispose(); T = null; }
  function make() { gl.getDrawingBufferSize(size); if (T && size.x === w && size.y === h) return; drop(); w = size.x; h = size.y;
    const hdr = rt(w, h, { depthBuffer: true, samples: phone ? 2 : 4, ...small }); hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); hdr.depthTexture.minFilter = hdr.depthTexture.magFilter = THREE.NearestFilter;
    const d = [], up = []; for (let i = 1; i <= 6 && (h >> i) > 4; i++) { d.push(rt(w >> i, h >> i, small)); up.push(rt(w >> i, h >> i, small)); }
    T = { hdr, scn: phone ? rt(1, 1) : rt(w, h), rayb: rt(w / 4, h / 4), ao: rt(w / 2, h / 2), aob: rt(w / 2, h / 2), rays: rt(w / 4, h / 4), d, u: up }; }
  const COPY = mk(HEAD + 'uniform sampler2D tA; uniform highp sampler2D tD; uniform vec2 uZ; void main(){ float d=textureLod(tD,vUv,0.).r; gl_FragColor=vec4(texture2D(tA,vUv).rgb,d>.99999?9000.:uZ.x*uZ.y/(uZ.y-d*(uZ.y-uZ.x))); }', { tA: u(null), tD: u(null), uZ: u(V2()) });
  const pass = (m, to) => { mesh.material = m; gl.setRenderTarget(to); gl.render(sc, cam); };
  return {
    target() { make(); return T.hdr; }, dispose() { drop(); tri.dispose(); for (const k in M) M[k].dispose(); COPY.dispose(); },
    copy(view, o) { const U = COPY.uniforms; U.tA.value = T.hdr.texture; U.tD.value = T.hdr.depthTexture; U.uZ.value.set(view.near, view.far); pass(COPY, T.scn); o.set(1 / w, 1 / h, 1, 0); return T.scn.texture; },
    taps(n) { M.ao.defines.TAPS = n; M.ao.needsUpdate = true; },
    finish(view, o) { // o: under, cave 0..1, shafts 0..1
      const D = T.hdr.depthTexture, C = T.hdr.texture, ty = Math.tan(view.fov * Math.PI / 360);
      let U = M.ao.uniforms; U.tD.value = D; U.uPx.value.set(1 / w, 1 / h); U.uP.value.set(view.near, view.far, ty * view.aspect, ty); pass(M.ao, T.ao);
      U = M.aob.uniforms; U.tA.value = T.ao.texture; U.uPx.value.set(2 / w, 2 / h); pass(M.aob, T.aob);
      U = M.down.uniforms; let src = C, a = w, b = h; T.d.forEach((t, i) => { U.tA.value = src; U.uFirst.value = i ? 0 : 1; U.uPx.value.set(1 / a, 1 / b); pass(M.down, t); src = t.texture; a = t.width; b = t.height; });
      U = M.up.uniforms; for (let i = T.d.length - 2; i >= 0; i--) { U.tA.value = src; U.tB.value = T.d[i].texture; U.uPx.value.set(1 / a, 1 / b); pass(M.up, T.u[i]); src = T.u[i].texture; a = T.u[i].width; b = T.u[i].height; }
      const F = M.fin.uniforms; F.tB.value = src; view.getWorldDirection(fw); const face = fw.dot(G.uSunD.value); let ray = 0;
      if (face > .15 && G.uSunD.value.y > -.06 && !o.under && o.cave < .95) { sun.copy(view.position).addScaledVector(G.uSunD.value, 1000).project(view); const R = M.rays.uniforms; R.tA.value = C; R.tD.value = D; R.uSun.value.set(sun.x * .5 + .5, sun.y * .5 + .5); R.uAsp.value = view.aspect; pass(M.rays, T.rays); U = M.down.uniforms; U.tA.value = T.rays.texture; U.uFirst.value = 0; U.uPx.value.set(4 / w, 4 / h); pass(M.down, T.rayb); const L = G.uLC.value, k = Math.max(L.x, L.y, L.z, .01); F.uTint.value.set(L.x / k, L.y / k, L.z / k).multiplyScalar(.9).addScalar(.05); ray = Math.min(1, (face - .15) * 1.8) * o.shafts; }
      F.tA.value = C; F.tAO.value = T.aob.texture; F.tR.value = T.rayb.texture; F.uRay.value = ray; F.uAO.value = o.under ? .3 : 1; F.uPx.value.set(1 / w, 1 / h); F.uBloom.value = o.bloom; F.uCave.value = o.cave; pass(M.fin, null); },
  };
}
