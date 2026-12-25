// Textures: height (float + half float with mips), normals, noise, rock detail, regions, leaf atlas.
import * as THREE from 'three';
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = v; const x = u32[0], s = (x >> 16) & 0x8000, m = x & 0x7fffff, e = ((x >> 23) & 255) - 112;
  if (e <= 0) return s; if (e >= 31) return s | 0x7bff;
  const r = s | (e << 10) | (m >> 13); return (m & 0x1000) ? r + 1 : r;
}
const fin = (t, wrap, mip, aniso = 1) => { t.wrapS = t.wrapT = wrap; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t; };

export function heightTextures(world, aniso) {
  const N = world.N, H = world.height, n = N - 1;
  const raw = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.FloatType);
  raw.minFilter = raw.magFilter = THREE.NearestFilter; raw.unpackAlignment = 4; raw.needsUpdate = true;
  // half float copy relative to the sea level, texel i sits on grid point 2i, used for depth, shadow and occlusion work
  const mips = []; let w = n >> 1, src = new Float32Array(w * w);
  for (let z = 0; z < w; z++) for (let x = 0; x < w; x++) { const i = z * 2 * N + x * 2; src[z * w + x] = (H[i] + H[i + 1] + H[i + N] + H[i + N + 1]) * .25 - world.seaMax; }
  for (;;) {
    const d = new Uint16Array(w * w); for (let i = 0; i < d.length; i++) d[i] = toHalf(src[i]);
    mips.push({ data: d, width: w, height: w }); if (w <= 1) break;
    const h = w >> 1, q = new Float32Array(h * h); for (let z = 0; z < h; z++) for (let x = 0; x < h; x++) { const i = z * 2 * w + x * 2; q[z * h + x] = (src[i] + src[i + 1] + src[i + w] + src[i + w + 1]) * .25; } src = q; w = h;
  }
  const lo = new THREE.DataTexture(mips[0].data, n >> 1, n >> 1, THREE.RedFormat, THREE.HalfFloatType); lo.mipmaps = mips; lo.unpackAlignment = 2;
  fin(lo, THREE.MirroredRepeatWrapping, false); lo.minFilter = THREE.LinearMipmapLinearFilter;
  const D = new Uint8Array(n * n * 2);
  for (let z = 0; z < n; z++) { const zu = Math.max(z - 1, 0) * N, zd = (z + 1) * N, zz = z * N; for (let x = 0; x < n; x++) {
    const gx = (H[zz + x + 1] - H[zz + Math.max(x - 1, 0)]) * .25, gz = (H[zd + x] - H[zu + x]) * .25, l = 1 / Math.sqrt(gx * gx + gz * gz + 1), o = (z * n + x) * 2;
    D[o] = 127.5 - gx * l * 127; D[o + 1] = 127.5 - gz * l * 127; } }
  const nor = new THREE.DataTexture(D, n, n, THREE.RGFormat); fin(nor, THREE.MirroredRepeatWrapping, true, aniso);
  return { raw, lo, nor };
}

function rng(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const pack = (N, a, b, d, k) => { // a, b into RG, slope of d into BA
  const o = new Uint8Array(N * N * 4), c = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x;
    o[i * 4] = c(a[i] * 255); o[i * 4 + 1] = c(b[i] * 255);
    o[i * 4 + 2] = c(127.5 + (d[y * N + (x + 1) % N] - d[y * N + (x + N - 1) % N]) * k); o[i * 4 + 3] = c(127.5 + (d[((y + 1) % N) * N + x] - d[((y + N - 1) % N) * N + x]) * k); }
  return o; };
export function noiseTexture(N = 512, aniso) { // R fbm, G ridged, BA slope
  const P = new Uint8Array(512), rnd = rng(1337), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0;[p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const gX = new Float32Array(256), gY = new Float32Array(256); for (let i = 0; i < 256; i++) { const a = rnd() * 6.283; gX[i] = Math.cos(a); gY[i] = Math.sin(a); }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const gn = (x, y, per, z) => { const xi = x | 0, yi = y | 0, xf = x - xi, yf = y - yi, x1 = (xi + 1) % per, y1 = (yi + 1) % per, u = fade(xf), v = fade(yf);
    const a = P[(P[xi & 255] + yi + z) & 255], b = P[(P[x1 & 255] + yi + z) & 255], c = P[(P[xi & 255] + y1 + z) & 255], d = P[(P[x1 & 255] + y1 + z) & 255];
    const A = gX[a] * xf + gY[a] * yf, B = gX[b] * (xf - 1) + gY[b] * yf, C = gX[c] * xf + gY[c] * (yf - 1), D = gX[d] * (xf - 1) + gY[d] * (yf - 1);
    return (A + (B - A) * u) * (1 - v) + (C + (D - C) * u) * v; };
  const A = new Float32Array(N * N), R = new Float32Array(N * N), D = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let f = 0, r = 0, a = .5, per = 4, d = 0; const u = x / N, v = y / N;
    for (let o = 0; o < 6; o++) { const n = gn(u * per, v * per, per, o * 17); f += n * a; if (o < 5) { const q = 1 - Math.abs(gn(u * per, v * per, per, 91 + o * 13)) * 2.6; if (q > 0) r += q * a; } if (o > 0) d += n * Math.pow(.62, o); a *= .5; per *= 2; }
    const i = y * N + x; A[i] = f; R[i] = r; D[i] = d; }
  const norm = T => { let m = 0, q = 0; for (const v of T) m += v; m /= T.length; for (const v of T) q += (v - m) ** 2; q = Math.sqrt(q / T.length); for (let i = 0; i < T.length; i++) T[i] = 1 / (1 + Math.exp(-1.7 * (T[i] - m) / q)); };
  norm(A); norm(R);
  return { tex: fin(new THREE.DataTexture(pack(N, A, R, D, 1100), N, N, THREE.RGBAFormat), THREE.RepeatWrapping, true, aniso), fbm: A, N };
}
export function rockTexture(N = 512, aniso) { // R stone height, G crack lines, BA slope of both
  const rnd = rng(77), cells = (k) => { const pt = new Float32Array(k * k * 3); for (let i = 0; i < k * k; i++) { pt[i * 3] = rnd(); pt[i * 3 + 1] = rnd(); pt[i * 3 + 2] = rnd(); } return pt; };
  const lay = [[9, cells(9)], [22, cells(22)], [47, cells(47)]], h = new Float32Array(N * N), g = new Float32Array(N * N), d = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let hh = 0, cr = 0; const i = y * N + x;
    for (let l = 0; l < 3; l++) { const [k, pt] = lay[l], u = x / N * k + (l ? 0 : Math.sin(y / N * 12.566) * .25), v = y / N * k + (l ? 0 : Math.sin(x / N * 18.85) * .2), cx = Math.floor(u), cy = Math.floor(v); let a = 9, b = 9, id = 0;
      for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const j = (((cy + q) % k + k) % k * k + ((cx + w) % k + k) % k) * 3, dx = cx + w + pt[j] - u, dy = cy + q + pt[j + 1] - v, e = dx * dx + dy * dy; if (e < a) { b = a; a = e; id = pt[j + 2]; } else if (e < b) b = e; }
      a = Math.sqrt(a); b = Math.sqrt(b);
      if (l === 0) cr = Math.max(0, 1 - (b - a) * 9); else if (id > (l === 1 ? .55 : .4)) hh = Math.max(hh, Math.max(0, 1 - a * a * (2.6 + id * 2)) * (l === 1 ? 1 : .55) * (.5 + id * .5)); }
    h[i] = hh; g[i] = cr; d[i] = hh - cr * .5; }
  return fin(new THREE.DataTexture(pack(N, h, g, d, 210), N, N, THREE.RGBAFormat), THREE.RepeatWrapping, true, aniso);
}
// R ice, G volcanic, B loose sand, A canyon/crater rock
export function regionTexture(world) {
  const n = 512, D = new Uint8Array(n * n * 4), K = { plain: [0, 0, .55, .1], dunes: [0, 0, 1, 0], canyon: [0, 0, .15, 1], crater: [0, .35, .25, .6], ice: [1, 0, 0, 0], volcanic: [0, 1, .1, .1], highland: [0, .08, 0, .45], basin: [0, 0, .57, .25] };
  let F = new Float32Array(n * n * 4); const ks = world.regions.map(r => K[r.kind] || K.plain);
  for (let i = 0; i < n * n; i++) { const k = ks[world.regionMap[i]] || K.plain; for (let c = 0; c < 4; c++) F[i * 4 + c] = k[c]; }
  for (let pass = 0; pass < 2; pass++) for (const s of [4, n * 4]) { const G = new Float32Array(F.length); for (let i = 0; i < F.length; i++) { const a = F[i - s * 5] ?? F[i], b = F[i - s * 2] ?? F[i], c = F[i + s * 2] ?? F[i], d = F[i + s * 5] ?? F[i]; G[i] = (a + b + F[i] + c + d) * .2; } F = G; }
  for (let i = 0; i < F.length; i++) D[i] = F[i] * 255;
  return fin(new THREE.DataTexture(D, n, n, THREE.RGBAFormat), THREE.MirroredRepeatWrapping, true);
}
// 4x2 atlas of leaf sprays: 0 broad, 1 needles, 2 small round, 3 fern, 4 bark-free twig blossom, 5 reed, 6 flower, 7 butterfly wing. R shade, G hue shift, A mask
export function leafAtlas(phone) {
  const S = phone ? 256 : 512, Z = S / 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2; const g = cv.getContext('2d'), rnd = rng(4242), TAU = 6.283;
  // one leaf: two halves folded along the midrib (one catches less light), fine side veins. Leaves of one twig share a tone, each has its own G so the shader can tilt it
  const leaf = (x, y, a, l, w, v, h) => { g.save(); g.translate(x, y); g.rotate(a); const bow = (rnd() - .5) * w * .5, c = (k, q = 1) => `rgba(${Math.min(255, v * k) | 0},${h | 0},0,${q})`; for (const s of [-1, 1]) { g.fillStyle = c(s > 0 ? 1 : .8); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .22, s * w * 1.15, l * .68, s * w + bow, l, bow); g.quadraticCurveTo(l * .5, bow * .6, 0, 0); g.fill(); }
    if (l > 13) { g.strokeStyle = c(1.22, .7); g.lineWidth = .7; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .5, bow * .6, l * .93, bow); for (let q = 1; q < 4; q++) for (const s of [-1, 1]) { g.moveTo(l * q * .2, bow * q * .12); g.lineTo(l * (q * .2 + .15), s * w * .55); } g.stroke(); } g.restore(); };
  const cell = (i, f) => { g.save(); g.beginPath(); g.rect((i % 4) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); g.scale(Z, Z); f(); g.restore(); };
  const Hh = () => rnd() * 255;
  // leafy twigs growing out from the middle: n twigs, leaf length and half width, over a loose layer of darker leaves
  const twigs = (n, len, l0, w0, under) => { for (let k = 0; k < under; k++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * len * .88; leaf(Math.cos(a) * r, Math.sin(a) * r, rnd() * TAU, l0 * (.8 + rnd() * .4), w0, 72 + rnd() * 62, Hh()); }
    for (let k = 0; k < n; k++) { let a = k / n * TAU + (rnd() - .5) * .5, x = 0, y = 0; const L = len * (.72 + .3 * rnd()), st = l0 * .4, tone = 118 + rnd() * 62, cv = (rnd() - .5) * .16; for (let d = 0, i = 0; d < L; d += st, i++) { const X = x + Math.cos(a) * st, Y = y + Math.sin(a) * st, t = d / L; g.strokeStyle = 'rgb(74,150,0)'; g.lineWidth = 2.6 - 1.8 * t; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); x = X; y = Y; a += cv + (rnd() - .5) * .12; const s = i & 1 ? 1 : -1, z = 1 - .35 * t; if (d > st) { leaf(x, y, a + s * (.75 + rnd() * .4), l0 * z * (.85 + rnd() * .3), w0 * z, tone + 45 * t + rnd() * 34, Hh()); if (rnd() < .5) leaf(x, y, a - s * (.5 + rnd() * .5), l0 * z * .8, w0 * z * .85, tone - 14 + 40 * t + rnd() * 30, Hh()); } } leaf(x, y, a, l0 * .8, w0 * .7, tone + 70, Hh()); }
    g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 16; k++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * len; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 1.5 + rnd() * 2, 1 + rnd(), a, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; };
  const bloom = (n, R0, z) => { for (let k = 0; k < n; k++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * R0, x = Math.cos(a) * r, y = Math.sin(a) * r, p = rnd() * 6, sq = .6 + rnd() * .4; for (let q = 0; q < 5; q++) { const b = p + q * 1.257; g.fillStyle = `rgb(${196 + rnd() * 46 | 0},0,255)`; g.beginPath(); g.ellipse(x + Math.cos(b) * z * .8, y + Math.sin(b) * z * .8 * sq, z * .72, z * .5 * sq, b, 0, 7); g.fill(); } g.fillStyle = 'rgb(150,120,170)'; g.beginPath(); g.arc(x, y, z * .3, 0, 7); g.fill(); } };
  cell(0, () => { g.lineCap = 'round'; const grow = (x, y, a, l, w, k) => { if (k > 7 || l < 5) return; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; if (Math.hypot(X, (Y - 126) * .98) > 236 || Math.abs(X) > 118 || Y < -122) return; const v = 120 + k * 15 + rnd() * 30; g.strokeStyle = `rgb(${v | 0},${40 + rnd() * 150 | 0},0)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + X) / 2 + (rnd() - .5) * l * .2, (y + Y) / 2, X, Y); g.stroke(); const n = k < 1 ? 5 : k < 5 ? 2 : 2; for (let i = 0; i < n; i++) grow(X, Y, a + (n > 2 ? (i / (n - 1) - .5) * 2.1 : (i - .5) * (.74 + rnd() * .3)) + (rnd() - .5) * .14, l * (k ? .86 : 1.5) * (.9 + rnd() * .2), Math.max(2.5, w * .74), k + 1); }; for (let q = 0; q < 2; q++) grow(0, 126, -1.57 + (q - .5) * .5, 24, 8, 0);
    g.strokeStyle = 'rgb(128,120,0)'; g.lineWidth = 1.6; g.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 24; k++) { g.beginPath(); g.arc(0, 126, 20 + k * 10, 3.3, 6.1); g.stroke(); } g.globalCompositeOperation = 'source-over'; });
  // a fir bough seen from above: stem up the middle, side twigs swept forward, needles all round each twig
  cell(1, () => { const twig = (x, y, a, L, v) => { const n = Math.ceil(L / 2.1); g.lineWidth = 1.9; g.strokeStyle = 'rgb(62,170,0)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); g.lineWidth = 1.35; for (let i = 0; i <= n; i++) { const t = i / n, X = x + Math.cos(a) * L * t, Y = y + Math.sin(a) * L * t; for (const s of [-1, 1]) { const b = a + s * (.75 + rnd() * .35) * (1 - t * .5), l = (9.5 - 3 * t) * (.75 + rnd() * .4); g.strokeStyle = `rgb(${v + 62 * t + rnd() * 36 | 0},${Hh() | 0},0)`; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(b) * l, Y + Math.sin(b) * l); g.stroke(); } } };
    for (const under of [1, 0]) for (let k = 0; k < 10; k++) for (const s of [-1, 1]) { const t = (k + (under ? .5 : 0) + rnd() * .3) / 10, L = (112 * (1 - t) ** .72 + 12) * (.72 + rnd() * .34) * (under ? .42 : 1), up = .62 - .1 * t + (rnd() - .5) * .16; twig(0, 126 - t * 222, s > 0 ? -up : -Math.PI + up, L, under ? 66 : 104 + rnd() * 24); } twig(0, 126, -Math.PI / 2, 236, 120); });
  cell(2, () => { twigs(9, 108, 16, 5, 110); bloom(6, 84, 5.2); });
  // fern frond: each side leaflet is itself cut into small lobes
  cell(3, () => { g.translate(0, 125); for (let k = 0; k < 15; k++) for (const s of [-1, 1]) { const t = (k + .3) / 15, y = -10 - t * 222, l = (Math.sin(Math.pow(t * .94 + .05, .62) * 3.1) * 104 + 7) * (.92 + rnd() * .16), a = s > 0 ? -.24 - t * .45 : Math.PI + .24 + t * .45, v = 104 + rnd() * 40 + t * 46, h = 40 + t * 90 + rnd() * 60, n = Math.max(3, Math.round(l / 5.2)); g.strokeStyle = `rgb(${v * .7 | 0},${h | 0},0)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y); g.lineTo(Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); for (let i = 0; i <= n; i++) { const u = i / n, q = (6.6 * (1 - u) ** .7 + 1.6); for (const e of [-1, 1]) leaf(Math.cos(a) * l * u, y + Math.sin(a) * l * u, a + e * .95, q, q * .36, v * (.86 + rnd() * .3), h); } }
    g.strokeStyle = 'rgb(92,190,0)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -236); g.stroke(); });
  cell(4, () => { twigs(8, 108, 19, 5.4, 80); bloom(20, 98, 6.2); });
  cell(5, () => { g.translate(0, 126); for (let k = 0; k < 16; k++) { const x = (k - 7.5) * 13, b = (rnd() - .5) * 50, h = 150 + rnd() * 90, v = 100 + rnd() * 120; g.strokeStyle = `rgb(${v | 0},${Hh() | 0},0)`; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x, -h * .6, x + b, -h); g.stroke(); if (k % 3 === 0) { g.fillStyle = 'rgb(90,255,90)'; g.beginPath(); g.ellipse(x + b * .85, -h * .93, 5, 20, b * .006, 0, 7); g.fill(); } } });
  cell(6, () => { for (let q = 0; q < 7; q++) { g.save(); g.rotate(q * .8976); const gr = g.createLinearGradient(0, 0, 112, 0); gr.addColorStop(0, 'rgb(120,0,255)'); gr.addColorStop(.5, 'rgb(220,0,255)'); gr.addColorStop(1, 'rgb(255,0,255)'); g.fillStyle = gr; g.beginPath(); g.moveTo(10, 0); g.quadraticCurveTo(66, -52, 118, 0); g.quadraticCurveTo(66, 52, 10, 0); g.fill(); g.restore(); } g.fillStyle = 'rgb(255,255,90)'; g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill(); });
  cell(7, () => { g.translate(-124, 0); g.fillStyle = 'rgb(235,0,255)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(40, -130, 240, -140, 236, -60); g.bezierCurveTo(230, -10, 100, 0, 0, 0); g.fill(); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(100, 0, 200, 30, 170, 90); g.bezierCurveTo(130, 130, 40, 90, 0, 0); g.fill(); g.strokeStyle = 'rgb(40,0,255)'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(40, -130, 240, -140, 236, -60); g.stroke(); g.fillStyle = 'rgb(60,0,255)'; for (const [x, y, r] of [[185, -80, 17], [130, 55, 12], [140, -70, 9]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } });
  // coverage-preserving mips by hand keep distant leaves from vanishing
  const id = g.getImageData(0, 0, S * 4, S * 2); let w = S * 4, h = S * 2, src = new Uint8Array(id.data.buffer); const mips = [{ data: src, width: w, height: h }];
  while (w > 1 || h > 1) { const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), d = new Uint8Array(nw * nh * 4); for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { let a = 0, r = 0, q = 0, b = 0; for (let k = 0; k < 4; k++) { const j = (Math.min(h - 1, y * 2 + (k >> 1)) * w + Math.min(w - 1, x * 2 + (k & 1))) * 4, al = src[j + 3]; a += al; r += src[j] * al; q += src[j + 1] * al; b += src[j + 2] * al; } const o = (y * nw + x) * 4; if (a) { d[o] = r / a; d[o + 1] = q / a; d[o + 2] = b / a; } d[o + 3] = Math.min(255, a / 4 * 1.13); } mips.push({ data: d, width: nw, height: nh }); src = d; w = nw; h = nh; }
  // empty texels take the colour of the leaves around them, or every leaf gets a dark cut-out rim
  for (let l = mips.length - 2; l >= 0; l--) { const a = mips[l], b = mips[l + 1]; for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) { const o = (y * a.width + x) * 4; if (a.data[o + 3] > 8) continue; const p = ((y >> 1) * b.width + (x >> 1)) * 4; if (p + 2 < b.data.length) { a.data[o] = b.data[p]; a.data[o + 1] = b.data[p + 1]; a.data[o + 2] = b.data[p + 2]; } } }
  const t = new THREE.DataTexture(mips[0].data, S * 4, S * 2, THREE.RGBAFormat); t.mipmaps = mips; fin(t, THREE.ClampToEdgeWrapping, false); t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

// Seamless value noise, k cells across the tile.
function tileNoise(k, seed) { const r = rng(seed), g = new Float32Array(k * k).map(() => r()); return (u, v) => { u *= k; v *= k; const a = Math.floor(u), b = Math.floor(v); let x = u - a, y = v - b; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); const f = (i, j) => g[((b + j) % k + k) % k * k + ((a + i) % k + k) % k]; return (f(0, 0) * (1 - x) + f(1, 0) * x) * (1 - y) + (f(0, 1) * (1 - x) + f(1, 1) * x) * y; }; }
export function gravelTexture(N = 1024, aniso) { // R height, G each stone's own shade, BA slope
  const r = rng(411), h = new Float32Array(N * N), g = new Float32Array(N * N), n1 = tileNoise(12, 5), n2 = tileNoise(64, 6), n3 = tileNoise(230, 7); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = y * N + x; h[i] = .06 + .14 * n1(u, v) + .08 * n2(u, v) + .07 * n3(u, v); g[i] = .35 + .25 * n2(v, u) + .1 * n3(v, u); }
  for (const [cnt, a, b, H] of [[15000, .0028, .0058, .20], [3600, .006, .012, .38], [620, .012, .024, .60], [46, .028, .042, .85]]) for (let k = 0; k < cnt; k++) { const cx = r() * N, cy = r() * N, R = (a + (b - a) * r() * r()) * N, q = .6 + r() * .4, t = r() * 6.283, c = Math.cos(t), s = Math.sin(t), sh = r(), top = H * (.6 + r() * .5), cut = []; for (let j = 0; j < 6; j++) { const w = j * 1.047 + r() * .7; cut.push(Math.cos(w), Math.sin(w), .72 + r() * .28); }
    const e = Math.ceil(R * 1.15); for (let dy = -e; dy <= e; dy++) for (let dx = -e; dx <= e; dx++) { const X = (dx * c + dy * s) / R, Y = (-dx * s + dy * c) / (R * q); let d = 0; for (let j = 0; j < 18; j += 3) d = Math.max(d, (X * cut[j] + Y * cut[j + 1]) / cut[j + 2]); if (d >= 1) continue; const i = ((Math.round(cy + dy) % N + N) % N) * N + (Math.round(cx + dx) % N + N) % N, z = .13 + top * Math.min(1, (1 - d) * 2.4) * (.86 + .14 * (X * .6 + Y * .5)) + .03 * n3((cx + dx) / N, (cy + dy) / N); if (z > h[i]) { h[i] = z; g[i] = sh; } } }
  for (let i = 0; i < h.length; i++) h[i] = Math.min(h[i], 1); return fin(new THREE.DataTexture(pack(N, h, g, h, 620 * N / 1024), N, N, THREE.RGBAFormat), THREE.RepeatWrapping, true, aniso); }
export function cragTexture(N = 512, aniso) { // broken rock face: chips, ledges, pores
  const O = [3, 7, 15, 31, 66, 140].map((k, i) => tileNoise(k, 31 + i)), P = tileNoise(24, 90), h = new Float32Array(N * N), g = new Float32Array(N * N), r = rng(12), K = 11, pt = new Float32Array(K * K * 5).map(() => r()); let lo = 9, hi = -9;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u0 = x / N, v0 = y / N, i = y * N + x; let s = 0, a = .5; for (const f of O) { s += a * (1 - Math.abs(f(u0, v0) * 2 - 1)); a *= .54; }
    const u = (u0 + (O[1](u0, v0) - .5) * .11 + (O[3](u0, v0) - .5) * .03) * K, v = (v0 + (O[1](v0, u0) - .5) * .11 + (O[3](v0, u0) - .5) * .03) * K, cx = Math.floor(u), cy = Math.floor(v); let A = 9, B = 9, id = 0, fx = 0, fy = 0; for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const j = (((cy + q) % K + K) % K * K + ((cx + w) % K + K) % K) * 5, dx = cx + w + pt[j] - u, dy = cy + q + pt[j + 1] - v, e = dx * dx + dy * dy; if (e < A) { B = A; A = e; id = j; fx = dx; fy = dy; } else if (e < B) B = e; }
    const facet = pt[id + 2] * .5 + (fx * (pt[id + 3] - .5) + fy * (pt[id + 4] - .5)) * 1.1, edge = Math.min(1, (Math.sqrt(B) - Math.sqrt(A)) * 5), pore = Math.max(0, P(u0, v0) - .72) * O[4](u0, v0) * 1.6; h[i] = s * 1.05 + facet * .62 * (.5 + .5 * edge) - (1 - edge) * .05 * O[1](v0, u0) - pore; g[i] = pt[id + 2]; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo); return fin(new THREE.DataTexture(pack(N, h, g, h, 520), N, N, THREE.RGBAFormat), THREE.RepeatWrapping, true, aniso); }
