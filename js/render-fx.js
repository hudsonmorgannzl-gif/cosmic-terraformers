// Particles, rain, blown dust and meteors.
import * as THREE from 'three';
import * as GL from './render-glsl.js';
export function createFx(scene, G) {
  const N = 2200, q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), A = {}, R = Math.random; g.index = q.index; g.setAttribute('position', q.attributes.position);
  for (const k of ['iP', 'iV', 'iK', 'iQ']) { A[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); A[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, A[k]); } for (let i = 0; i < N; i++) A.iP.array[i * 4 + 3] = -1e6; g.instanceCount = N;
  const PM = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: G, vertexShader: GL.partVert, fragmentShader: GL.partFrag, ...PM })); m.frustumCulled = false; m.renderOrder = 30; scene.add(m); let head = 0, lo = N, hi = 0;
  const rn = 5200, rg = new THREE.InstancedBufferGeometry(), ra = new Float32Array(rn * 4); rg.index = q.index.clone(); rg.setAttribute('position', q.attributes.position.clone()); for (let i = 0; i < ra.length; i++) ra[i] = R(); rg.setAttribute('iP', new THREE.InstancedBufferAttribute(ra, 4)); rg.instanceCount = rn;
  const ru = { ...G, uRV: { value: new THREE.Vector3(1.5, -13, .8) }, uRC: { value: new THREE.Vector3(1, 1, 1) } }, rain = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: ru, vertexShader: GL.rainVert, fragmentShader: GL.rainFrag, side: THREE.DoubleSide, ...PM })); rain.frustumCulled = false; rain.renderOrder = 31; rain.visible = false; scene.add(rain);
  const col = new THREE.Color();
  const emit = (x, y, z, vx, vy, vz, life, c, a, size, grow = 1.5, grav = 0, drag = .8) => { const i = head * 4; col.set(c); A.iP.array.set([x, y, z, G.uTime.value], i); A.iV.array.set([vx, vy, vz, life], i); A.iK.array.set([col.r, col.g, col.b, a], i); A.iQ.array.set([grav, Math.max(drag, .01), size, grow], i); lo = Math.min(lo, head); hi = Math.max(hi, head); head = (head + 1) % N; };
  const burst = (x, y, z, n, c, o = {}) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, s = (o.v || 1.2) * (.3 + R()); emit(x, y, z, Math.cos(a) * s, (o.up || 1) * (.3 + R()), Math.sin(a) * s, (o.life || .9) * (.6 + R() * .7), c, o.a ?? .55, (o.size || .3) * (.6 + R() * .8), o.grow ?? 1.8, o.g ?? -.8, o.drag ?? 1.6); } };
  const met = [], rk = [];
  const api = { emit, burst, met, rk, flash: 0, rainMesh: rain, ru,
    meteor(x, y, z, delay, id) { const a = R() * 6.283; met.push({ x, y, z, dx: Math.cos(a) * .55, dz: Math.sin(a) * .55, t: -delay, id, r: 0 }); },
    step(dt, cam, shake) {
      for (let i = met.length - 1; i >= 0; i--) { const m = met[i], T = 3.2; m.t += dt; if (m.t < 0) continue;
        if (m.t < T) { const h = (T - m.t) * 150, x = m.x + m.dx * h, z = m.z + m.dz * h, y = m.y + h, k = Math.max(1, Math.hypot(x - cam.x, z - cam.z, y - cam.y) * .012); m.r += dt; emit(x, y, z, 0, 0, 0, .12, '#ffd9a0', -1, 5 * k, 0); while (m.r > .014) { m.r -= .014; const j = R() * dt * 200; emit(x + m.dx * j, y + j, z + m.dz * j, (R() - .5) * 3, (R() - .5) * 3, (R() - .5) * 3, .5 + R() * .4, '#ff9040', -.8, 2.6 * k, -.3); if (R() < .3) emit(x + m.dx * j, y + j, z + m.dz * j, 0, 1, 0, 2.6, '#7a6a5c', .4, 3 * k, 2); } }
        else { const d = Math.hypot(m.x - cam.x, m.z - cam.z); emit(m.x, m.y + 1, m.z, 0, 0, 0, .5, '#ffc070', -1, 16, 1); burst(m.x, m.y + .3, m.z, 26, '#b9784f', { v: 9, up: 9, size: 2, life: 3, a: .7, g: -3, drag: 1.2 }); burst(m.x, m.y + .5, m.z, 16, '#ff8a3a', { v: 8, up: 10, size: .5, life: 1.4, a: -1, g: -9, grow: -.6, drag: .5 }); shake(Math.min(1, 14 / (d + 8))); api.flash = Math.max(api.flash, Math.min(1, 30 / (d + 20))); met.splice(i, 1); } }
      api.flash *= Math.exp(-dt * 5); if (hi >= lo) { for (const k in A) { A[k].addUpdateRange(lo * 4, (hi - lo + 1) * 4); A[k].needsUpdate = true; } lo = N; hi = 0; } },
    dispose() { g.dispose(); rg.dispose(); m.material.dispose(); rain.material.dispose(); } };
  return api;
}
