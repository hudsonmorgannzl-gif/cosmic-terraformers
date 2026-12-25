// Terrain and content generator (pure data, runs in a worker, on the page or in node).
import { buildWreck, WRECK_R } from './world-wrecks.js';
export const SIZE = 4096, N = 2049, HALF = 2048, SEA = 24, LIMIT = 1840;
const M = 1025, G = 513; // 4 m macro grid, 8 m path grid
export function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hashSeed(s) { if (typeof s === 'number') return s >>> 0; let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
export function noiseOf(rng) {
  const p = new Uint8Array(512), gx = new Float32Array(512), gz = new Float32Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) { p[i] = p[i & 255]; const a = p[i] / 256 * Math.PI * 2; gx[i] = Math.cos(a) * 1.5; gz[i] = Math.sin(a) * 1.5; }
  return (x, z) => { // gradient noise, about -1..1
    const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const a = p[X] + Z, b = p[X + 1] + Z;
    const n0 = gx[a] * fx + gz[a] * fz, n1 = gx[b] * (fx - 1) + gz[b] * fz, n2 = gx[a + 1] * fx + gz[a + 1] * (fz - 1), n3 = gx[b + 1] * (fx - 1) + gz[b + 1] * (fz - 1);
    const q = n0 + u * (n1 - n0); return q + v * (n2 + u * (n3 - n2) - q);
  };
}
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export const edgeDist = (x, z) => Math.sqrt(Math.sqrt(x * x * x * x + z * z * z * z)); // rounded square

const NAMES = {
  plain: ['Touchdown Flat', 'Lantern Plain', 'Quiet Pan', 'Ember Flat'], dunes: ['The Slow Waves', 'Rustcomb Dunes', 'Sleeper Sands', 'Amber Drift'],
  canyon: ['The Long Cut', 'Whisper Gorge', 'Redrib Canyon', 'The Narrows'], crater: ['Hammerfall', 'The Bowl', 'Old Bruise Crater', 'Stonewell'],
  ice: ['Glasswater Shelf', 'The Blue Tongue', 'Palefrost', 'Shardfield'], volcanic: ['The Cinder Field', 'Mount Grudge', 'Blackvein', 'The Forge'],
  highland: ['The Shoulders', 'Kestrel Heights', 'High Terraces', 'Windward Rise'], basin: ['Hollow Mere', 'Saltpan Deep', 'Sump Basin', 'Lowglass', 'Thirst Basin', 'The Dish', 'Echo Pan', 'Drybay'],
};

function layoutOf(seed) {
  const R = rngOf(seed ^ 0x51ab), pick = a => a.splice(Math.floor(R() * a.length), 1)[0], j = a => (R() * 2 - 1) * a;
  const sx = j(90), sz = j(90), t0 = R() * Math.PI * 2, D = Math.PI / 180, regions = [], nm = {}; for (const k in NAMES) nm[k] = NAMES[k].slice();
  const add = (kind, deg, dist, r, o = {}) => { const a = t0 + deg * D; const q = { id: kind + regions.length, name: pick(nm[kind]), kind, x: Math.round(sx + Math.cos(a) * dist), z: Math.round(sz + Math.sin(a) * dist), r, ang: a, ...o };
    const e = edgeDist(q.x, q.z), lim = 1720 - r * (kind === 'basin' ? 0.6 : 0.8); if (e > lim) { q.x = Math.round(q.x * lim / e); q.z = Math.round(q.z * lim / e); } regions.push(q); return q; };
  add('plain', 0, 0, 330);
  const far = ['crater', 'ice', 'volcanic'], near = ['dunes', 'canyon', 'highland'];
  for (let k = 0; k < 3; k++) { const kind = pick(far); add(kind, k * 120 + j(9), 1240 + j(40), kind === 'crater' ? 430 : 500, { cr: 235 + R() * 50, breach: Math.PI + j(0.5) }); }
  for (let k = 0; k < 3; k++) { const kind = pick(near); add(kind, 60 + k * 120 + j(9), { dunes: 640, canyon: 900, highland: 880 }[kind] + j(40), { dunes: 400, canyon: 460, highland: 440 }[kind], { ph: R() * 6.28, sl: R() < 0.5 ? -1 : 1 }); }
  const c = (regions.find(q => q.kind === 'canyon').ang - t0) / D, q = R() < 0.5 ? 1 : -1; // keep lakes clear of the canyon mouth
  add('basin', c + 86 * q + j(5), 500 + j(20), 320, { fl: 3.5 }); add('basin', c + 150 * q + j(5), 1010 + j(40), 740, { fl: 3 }); // the start lake and the great lake fill first
  add('basin', c - 88 * q + j(6), 730 + j(40), 450, { fl: 10 }); add('basin', c - 150 * q + j(6), 1060 + j(40), 510, { fl: 9 }); add('basin', c - 120 * q + j(8), 1600, 520, { fl: 11 }); add('basin', c + 27 * q + j(4), 1450, 440, { fl: 10 }); add('basin', c + 118 * q + j(6), 1600, 450, { fl: 10 });
  return { sx, sz, regions, wind: R() * 6.28 };
}

// Shared field: region masks and mineral weights, rebuilt cheaply on the page for ore()
export function fieldOf(seed) {
  const L = layoutOf(seed), n = noiseOf(rngOf(seed ^ 0x77aa)), m = noiseOf(rngOf(seed ^ 0x1234)), rs = L.regions, by = k => rs.find(r => r.kind === k);
  const out = new Float32Array(rs.length); // normalised distance per region
  const ice = by('ice'), il = Math.hypot(ice.x - L.sx, ice.z - L.sz);
  const f = { L, n, m, by, dn: out,
    dist(x, z) { const wx = x + 70 * n(x / 310, z / 310) + 18 * n(x / 90 + 9, z / 90), wz = z + 70 * n(x / 310 + 40, z / 310 + 7) + 18 * n(x / 90, z / 90 + 5);
      for (let i = 0; i < rs.length; i++) { const r = rs[i], dx = wx - r.x, dz = wz - r.z; if (r.kind === 'canyon') { const c = Math.cos(r.ang), s = Math.sin(r.ang), a = dx * c + dz * s, b = -dx * s + dz * c; out[i] = Math.sqrt(a * a / 193600 + b * b / 78400); } else out[i] = Math.sqrt(dx * dx + dz * dz) / r.r; } return out; },
    index(x, z) { f.dist(x, z); let b = 0, v = 1e9; for (let i = 0; i < rs.length; i++) { const d = rs[i].kind === 'basin' ? out[i] * 1.25 : out[i]; if (d < v) { v = d; b = i; } } return b; },
    minerals(x, z) {
      const d = Math.hypot(x - L.sx, z - L.sz), w = {}, reg = {}; f.dist(x, z); rs.forEach((r, i) => { reg[r.kind] = Math.max(reg[r.kind] || 0, ss(1.12, 0.75, out[i])); });
      const v = (k, s, o) => 0.35 + 1.5 * ss(-0.35, 0.6, m(x / s + o, z / s - o)); // veins: each mineral has its own patches
      const rare = Math.max(reg.ice, reg.volcanic, reg.crater, reg.canyon), c = 1 - 0.55 * rare;
      w.iron = 10 * c * v(0, 160, 3); w.magnesium = 7 * c * v(0, 150, 31); w.silicon = (7 + 6 * reg.dunes) * c * v(0, 170, 57); w.titanium = (6 + 3 * reg.highland) * c * v(0, 150, 83); w.cobalt = (5 + 2 * reg.basin) * c * v(0, 140, 111);
      w.ice = (6 + 14 * reg.ice + 3 * reg.basin) * (1 - 0.8 * reg.volcanic) * v(0, 130, 139);
      const side = ((x - L.sx) * (ice.x - L.sx) + (z - L.sz) * (ice.z - L.sz)) / (il * (d + 1));
      w.aluminium = ss(400, 560, d) * (9 * reg.ice + 6 * ss(0.35, 0.9, side) + 1.2) * v(0, 150, 167);
      w.sulfur = ss(700, 820, d) * 12 * reg.volcanic * v(0, 120, 195); w.iridium = ss(700, 800, d) * 9 * reg.canyon * v(0, 110, 223);
      w.uranium = ss(1000, 1080, d) * 9 * reg.crater * v(0, 110, 251); w.osmium = ss(1280, 1420, d) * 8 * reg.ice * v(0, 110, 279); w.zeolite = ss(1280, 1420, d) * 8 * reg.volcanic * v(0, 110, 307);
      return w; } };
  return f;
}
export function oreAt(f, x, z) { const w = f.minerals(x, z); let s = 0; for (const k in w) s += w[k]; const o = {}; let t = 0; for (const k in w) if (w[k] / s > 0.03) { o[k] = w[k]; t += w[k]; } for (const k in o) o[k] = Math.round(o[k] / t * 100) / 100; return o; }

const WRECKS = [ // [name, kind, region, distance range, crate tiers]
  ['Lander Shell', 'capsule', 'plain', 170, 240, [1]], ['Spilled Cargo', 'containers', 'any', 320, 420, [1, 1]], ['Shoreline Growhouse', 'greenhouse', 'basin', 400, 640, [1, 2]],
  ['Dune Station', 'lab', 'dunes', 560, 760, [1, 2]], ['Ridge Camp', 'habitat', 'highland', 700, 920, [2, 1, 2]], ['The Wedged Hauler', 'freighter', 'canyon', 0, 9999, [2, 2, 3]],
  ['Frostline Lab', 'lab', 'ice', 850, 1050, [2, 3]], ['Ashfall Rig', 'rig', 'volcanic', 850, 1080, [2, 3]], ['Crater Command', 'command', 'crater', 0, 9999, [4, 3, 3, 3]],
  ['High Pass Drop', 'containers', 'highland', 1000, 1300, [2, 3]], ['The Icebound Freighter', 'freighter', 'ice', 1370, 1700, [4, 3, 4, 3]], ['Cinder Colony', 'habitat', 'volcanic', 1370, 1700, [4, 3, 3]],
  ['Lost Escape Shell', 'capsule', 'any', 1450, 1800, [3, 3]], ['Tideless Lab', 'lab', 'basin', 1000, 1450, [3, 2]], ['Farwatch Rig', 'rig', 'crater', 750, 1150, [3, 2]],
];

export async function generate({ seed, onProgress = () => {}, tick = async () => {} }) {
  const S = hashSeed(seed), f = fieldOf(S), { L, n, m } = f, rs = L.regions, R = rngOf(S ^ 0xbeef), { sx, sz } = L;
  const step = async (p, l) => { onProgress(p, l); await tick(); };
  const at = {}; rs.forEach((r, i) => { if (r.kind !== 'basin') at[r.kind] = i; });
  const can = f.by('canyon'), cra = f.by('crater'), vol = f.by('volcanic'), cc = Math.cos(can.ang), cs = Math.sin(can.ang);
  const cenB = a => 62 * Math.sin(a / 105 + can.ph) + 26 * Math.sin(a / 47 + can.ph * 2), CAN = (a, b) => [can.x + a * cc - b * cs, can.z + a * cs + b * cc];
  const volA = vol.ang, vx = vol.x + Math.cos(volA) * 90, vz = vol.z + Math.sin(volA) * 90, wc = Math.cos(L.wind), ws = Math.sin(L.wind), fl = Math.floor;
  const lk = rs.find(q => q.kind === 'basin'), la = Math.atan2(lk.z - sz, lk.x - sx), lc = Math.cos(la), ls = Math.sin(la), hs = 37 + 0.3 * (9 * n(sx / 620, sz / 620) + 4 * n(sx / 210, sz / 210 + 8));
  // ---- macro height on the 4 m grid
  const H = new Float32Array(M * M), rough = new Float32Array(M * M), lava = new Float32Array(M * M);
  await step(0.02, 'Raising the land');
  for (let zi = 0; zi < M; zi++) {
    if (zi % 128 === 0) await step(0.02 + 0.4 * zi / M, 'Raising the land');
    for (let xi = 0; xi < M; xi++) {
      const x = xi * 4 - HALF, z = zi * 4 - HALF, d = f.dist(x, z), ed = edgeDist(x, z) + 60 * n(x / 260 + 3, z / 260) + 130 * ss(0, 0.7, n(x / 340 + 90, z / 340)); // spurs reach into the map
      let dry = 0; for (const k in at) if (k !== 'plain') { const v = k === 'canyon' || k === 'crater' ? ss(1.1, 0.85, d[at[k]]) : ss(0.95, 0.68, d[at[k]]); if (v > dry) dry = v; }
      const pd = Math.hypot(x - sx, z - sz), safe = ss(330, 190, pd);
      let h = 37 + 9 * n(x / 620, z / 620) + 4 * n(x / 210, z / 210 + 8); if (h < 29) h = 29 + (h - 29) * 0.1; h = mix(h, 37 + (h - 37) * 0.3, safe);
      let rg = 1, lv = 0;
      let bw = 0, bf = 10; for (let i = 0; i < rs.length; i++) if (rs[i].kind === 'basin') { const v = ss(1, 0.45, d[i]); if (v > bw) { bw = v; bf = rs[i].fl; } } bw *= (1 - dry) * (1 - safe);
      const wild = (1 - dry) * (1 - safe) * (1 - ss(0, 0.35, bw)); // country between the named places: hills, buttes, washes
      if (wild > 0) { const u = x * 0.8 + z * 0.6, v = z * 0.8 - x * 0.6, q = 1 - Math.abs(n(u / 270 + 21, v / 190)), k = n(u / 210 + 33, v / 210 + 71) + 0.05 * n(x / 28, z / 28), am = 0.5 + 0.5 * n(x / 420 + 7, z / 420 + 61), g = Math.abs(n(u / 330 + 51, v / 330));
        h += wild * (20 * ss(0, 0.6, n(u / 300 + 13, v / 300 + 27)) * (0.4 + q * q) + 6 * q * q * q + (5 + 16 * am) * ss(0.47, 0.54, k) + 13 * ss(0.62, 0.69, k) - 9 * ss(0.4, 0.75, am) * ss(0.12, 0.02, g) * (1 - ss(0.37, 0.47, k))); }
      if (safe < 1) { const gx = fl(x / 230), gz = fl(z / 230); let e = Math.sin(gx * 127.1 + gz * 311.7 + S % 997) * 43758.5; e -= fl(e); if (e < 0.55) { const cr = 16 + 50 * e, dx = x - (gx + 0.5 + (e * 7 % 1 - 0.5) * 0.4) * 230, dz = z - (gz + 0.5 + (e * 13 % 1 - 0.5) * 0.4) * 230, q = Math.sqrt(dx * dx + dz * dz) / cr; // old impact scars
          if (q < 1.8) h += (1 - safe) * (1 - bw) * (1 - 0.7 * dry) * cr * (q < 1 ? 0.3 * q * q - 0.22 : 0.08 * Math.pow((1.8 - q) / 0.8, 2)); } }
      if (bw > 0) { h = mix(h, bf + 0.2 * bf * n(x / 120, z / 120), bw) + bw * 27 * ss(0.45, 0.8, n(x / 150 + 60, z / 150)); rg = mix(rg, 0.6, bw); }
      const view = pd < 480 ? (x - sx) * lc + (z - sz) * ls : 0; // open slope from the start down to its lake, so the water can be seen arriving
      const vw = view > 20 ? ss(1.5, 0.8, Math.abs((z - sz) * lc - (x - sx) * ls) / (30 + 0.36 * view)) * ss(470, 400, view) : 0, vh = Math.max(10, hs - 0.2 - Math.max(0, view - 40) * 0.062);
      let w = ss(1.05, 0.65, d[at.dunes]);
      if (w > 0) { const u = (x * wc + z * ws) + 60 * n(x / 260, z / 260 + 30) + 14 * n(x / 80, z / 80), t = u / 105, p = t - fl(t), am = 6 + 9 * (0.5 + 0.5 * n(x / 190 + 20, z / 190)); h += w * (3 + am * (p < 0.68 ? ss(0, 0.68, p) : ss(1, 0.68, p))); rg = mix(rg, 0.25, w); }
      w = ss(1.05, 0.55, d[at.highland]);
      if (w > 0) { const q = 1 - Math.abs(n(x / 330 + 11, z / 330)), k = 1 - Math.abs(n(x / 130, z / 130 + 17)), t = 12 + 50 * q * q * q + 9 * k * k, s = 11, b = fl(t / s), c = t / s - b; h += w * mix(t, (b + ss(0.35, 0.95, c)) * s, 0.55); rg = mix(rg, 1.5, w); }
      w = ss(1.05, 0.7, d[at.ice]);
      if (w > 0) { const cl = ss(0.35, 0.6, w), q = Math.abs(n(x / 95 + 8, z / 240)); h += 9 * w + 9 * cl + w * (7 * n(x / 230, z / 230 + 70) + 5 * ss(0.25, 0, Math.abs(n(x / 160 + 77, z / 160)))) - 5 * w * ss(0.07, 0, q) * ss(-0.1, 0.4, n(x / 200, z / 200 + 44)); rg = mix(rg, 0.4, w); }
      w = ss(1.05, 0.65, d[at.volcanic]);
      { const r = Math.hypot(x - vx, z - vz) + 16 * n(x / 90, z / 90); if (w > 0) { h += w * (6 + 8 * n(x / 170 + 5, z / 170)); lv = w; rg = mix(rg, 1.1, w); }
        if (r < 370) { const k = 1 - Math.max(r, 42) / 370; h += -12 * ss(42, 4, r) + 200 * Math.pow(k, 1.2) * (1 + 0.03 * n(x / 40, z / 40)); } }
      { const dx = x - cra.x, dz = z - cra.z, r = Math.hypot(dx, dz) + 14 * n(x / 110 + 2, z / 110), Rr = cra.cr; if (r < Rr * 2.1) {
        let da = Math.atan2(dz, dx) - cra.ang - cra.breach; da = Math.abs(da - Math.round(da / 6.2832) * 6.2832); const br = ss(0.12, 0.34, da), top = (56 + 9 * n(x / 100, z / 100 + 3)) * mix(0.16, 1, br), q = r / Rr;
        if (q > 1) h += top * Math.pow(Math.max(0, 1 - (q - 1) / 1.1), 2); else { h = mix(33 + 2 * n(x / 90, z / 90), h, ss(0.55, 1, q)); h += top * ss(0.6, 1, q) + 22 * ss(0.2, 0, q); } rg = mix(rg, 1.2, ss(2, 1.2, q)); } }
      { const dx = x - can.x, dz = z - can.z, a = dx * cc + dz * cs, b = -dx * cs + dz * cc;
        if (Math.abs(a) < 620 && Math.abs(b) < 460) {
          const an = Math.atan2(b * can.sl, a), band = mix(0.16, 0.75, ss(1.2, 0.5, Math.abs(an - 1.5))), dc = d[at.canyon]; // one gentle flank leads up to the mesa
          let me = ss(1, 1 - band, dc); if (me > 0) {
            const e = 5, sl0 = (cenB(a + e) - cenB(a - e)) / (2 * e), half = 13 + 6 * n(a / 70, 5.5) + 24 * Math.exp(-a * a / 2600), dd = Math.abs(b - cenB(a)) / Math.sqrt(1 + sl0 * sl0) + 3 * n(x / 22, z / 22);
            let cut = 0.55 * ss(half, half + 11, dd) + 0.45 * ss(half + 19, half + 29, dd);
            const sa = a - 150, sb = (b - cenB(150)) * can.sl; if (sb > 0 && sb < 150) cut = Math.min(cut, ss(9, 20, Math.abs(sa + 14 * Math.sin(sb / 30))) + ss(125, 150, sb));
            const tp = 47 + 6 * n(x / 130, z / 130); h = mix(h, 33.5 + 2 * n(x / 140, z / 140), me) + me * cut * tp; rg = mix(rg, 0.9, me); } } }
      if (vw > 0 && h > vh) h = mix(h, vh, vw);
      if (ed > 1690) { const t = (ed - 1690) / 200, u = x * 0.8 + z * 0.6 + 40 * n(x / 150, z / 150), v = z * 0.8 - x * 0.6, q = 1 - Math.abs(n(u / 330, v / 330)), q2 = 1 - Math.abs(n(u / 120 + 6, v / 120)), k = 0.45 + 0.5 * q * q + 0.25 * q2 * q2; h += (t < 1 ? 235 * (0.35 * t + 0.65 * t * t) : 235 + 50 * (t - 1)) * k; rg = mix(rg, 3, ss(0, 0.6, t)); }
      const i = zi * M + xi; H[i] = h; rough[i] = rg; lava[i] = lv;
    }
  }
  const Hm = (x, z) => { const u = Math.max(0, Math.min(M - 1.001, (x + HALF) / 4)), v = Math.max(0, Math.min(M - 1.001, (z + HALF) / 4)), a = fl(u), b = fl(v), fx = u - a, fz = v - b, i = b * M + a; return mix(mix(H[i], H[i + 1], fx), mix(H[i + M], H[i + M + 1], fx), fz); };
  // ---- choose sites
  await step(0.44, 'Scattering old wrecks');
  const flat = (x, z, r) => { let a = 1e9, b = -1e9; for (let k = 0; k < 9; k++) { const t = k * 0.785, q = k ? r : 0, h = Hm(x + Math.cos(t) * q, z + Math.sin(t) * q); if (h < a) a = h; if (h > b) b = h; } return [a, b]; };
  const sites = [], sd = (x, z) => Math.hypot(x - sx, z - sz), nearest = (x, z) => { let b = 1e9; for (const s of sites) b = Math.min(b, Math.hypot(x - s.x, z - s.z)); return b; };
  const kindAt = (x, z) => rs[f.index(x, z)].kind;
  const find = (reg, d0, d1, r, gap) => { let best = null, bs = 1e9; const cs2 = rs.filter(q => q.kind === reg && !(reg === 'basin' && (sd(q.x, q.z) - q.r > d1 || sd(q.x, q.z) + q.r * 1.3 < d0)));
    for (let k = 0; k < 900; k++) { let x, z; if (cs2.length && reg !== 'plain') { const q = cs2[k % cs2.length], a = R() * 6.283, l = Math.sqrt(R()) * q.r * (reg === 'basin' ? 1.35 : 1.05); x = q.x + Math.cos(a) * l; z = q.z + Math.sin(a) * l; } else { const a = R() * 6.283, l = d0 + R() * (d1 - d0); x = sx + Math.cos(a) * l; z = sz + Math.sin(a) * l; }
      const D = sd(x, z); if (D < d0 || D > d1 || edgeDist(x, z) > 1610) continue; if (reg !== 'any' && reg !== 'plain' && reg !== 'basin' && kindAt(x, z) !== reg) continue;
      const [lo, hi] = flat(x, z, r + 8); if (lo < SEA + 3) continue; const g = nearest(x, z), s = (hi - lo) + Math.max(0, gap - g) * 0.12 + Math.max(0, g - 420) * 0.01 + (reg === 'any' && k % 2 ? 1 : 0); if (s < bs) { bs = s; best = { x: Math.round(x), z: Math.round(z) }; } }
    return best; };
  WRECKS.forEach(([name, kind, reg, d0, d1, tiers], i) => { const r = WRECK_R[kind]; let p, rot;
    if (reg === 'canyon') { const [x, z] = CAN(0, cenB(0)); p = { x, z }; } else if (reg === 'crater' && d1 === 9999) { const a = cra.ang + cra.breach + 2.2, q = cra.cr * 0.36; p = { x: cra.x + Math.cos(a) * q, z: cra.z + Math.sin(a) * q }; }
    else p = find(reg, d0, d1, r, 230) || find('any', d0, d1, r, 160) || find('any', 300, 1500, r, 100);
    rot = Math.atan2(sx - p.x, sz - p.z) + (R() - 0.5) * 0.7; if (reg === 'canyon') { const [a, b] = CAN(-1, cenB(0) + 1.2 * can.sl * 0); rot = Math.atan2(a - p.x, b - p.z); }
    sites.push({ name, kind, tiers, reg, x: p.x, z: p.z, rot, r }); });
  const caches = [], cp = (x, z, tier) => { sites.push({ x, z, r: 2, cache: 1 }); caches.push({ id: 'k' + caches.length, x, z, tier }); };
  const yaw0 = Math.atan2(sites[0].x - sx, sites[0].z - sz) + 0.35; cp(sx + Math.sin(yaw0) * 80, sz + Math.cos(yaw0) * 80, 1);
  { const [x, z] = CAN(150 - 14 * Math.sin(108 / 30), cenB(150) + 108 * can.sl); cp(x, z, 3); }
  cp(cra.x + Math.cos(cra.ang + cra.breach + 1.1) * cra.cr * 1.03, cra.z + Math.sin(cra.ang + cra.breach + 1.1) * cra.cr * 1.03, 3);
  for (const [reg, a, b, t] of [['dunes', 700, 950, 2], ['highland', 850, 1200, 2], ['volcanic', 1100, 1500, 3]]) { const p = find(reg, a, b, 5, 200) || find('any', a, b, 5, 100); cp(p.x, p.z, t); }
  // ---- cheapest walks from the start to everything, then graded into real paths
  await step(0.5, 'Wearing in the paths');
  const ghost = new Float32Array(G * G), block = new Uint8Array(G * G), gi = (x, z) => Math.round((z + HALF) / 8) * G + Math.round((x + HALF) / 8);
  for (let i = 0; i < G * G; i++) ghost[i] = H[fl(i / G) * 2 * M + (i % G) * 2];
  for (const s of sites) if (!s.cache) { const c = Math.ceil((s.r + 4) / 8), g0 = gi(s.x, s.z); for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) if (Math.hypot(a, b) * 8 < s.r + 3) block[g0 + a * G + b] = 1; }
  const cost = new Float32Array(G * G).fill(1e9), from = new Int32Array(G * G).fill(-1), hk = new Float32Array(1 << 22), hv = new Int32Array(1 << 22); let hn = 0;
  const push = (k, v) => { let i = hn++; while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
  const pop = () => { const v = hv[0], k = hk[--hn], w = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = w; return v; };
  const s0 = gi(sx, sz), done = new Uint8Array(G * G); cost[s0] = 0; push(0, s0);
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (hn) { const c = pop(); if (done[c]) continue; done[c] = 1; const cx = c % G, cz = fl(c / G);
    for (const [a, b] of NB) { const X = cx + a, Z = cz + b; if (X < 2 || Z < 2 || X > G - 3 || Z > G - 3) continue; const q = Z * G + X; if (done[q]) continue; const l = a && b ? 11.314 : 8, s = Math.abs(ghost[q] - ghost[c]) / l;
      const cr = Math.abs(ghost[q + (a ? G : 1)] - ghost[q - (a ? G : 1)]) / 16; // side slope: prefer valley floors and ridges
      let k = l * (1 + 6 * s * s + 60 * Math.max(0, s - 0.38) + 400 * Math.max(0, s - 0.6) + 2.5 * cr); if (ghost[q] < SEA + 2.5) k += l * (14 + 2 * (SEA + 2.5 - ghost[q])); if (block[q]) k += l * 150; if (edgeDist(X * 8 - HALF, Z * 8 - HALF) > 1700) k += l * 60;
      const t = cost[c] + k; if (t < cost[q]) { cost[q] = t; from[q] = c; push(t, q); } } }
  const targets = sites.map(s => s.cache ? { x: s.x, z: s.z, s } : { x: s.x + Math.sin(s.rot) * (s.r + 5), z: s.z + Math.cos(s.rot) * (s.r + 5), s });
  for (const r of rs) if (r.kind !== 'basin' && r.kind !== 'plain') targets.push({ x: r.x, z: r.z });
  for (const a of [-430, -200, 200, 440]) { const [x, z] = CAN(a, cenB(a)); targets.push({ x, z }); } { const [x, z] = CAN(-40, 190 * can.sl); targets.push({ x, z }); }
  targets.push({ x: vx + Math.cos(volA + 2.6) * 52, z: vz + Math.sin(volA + 2.6) * 52 });
  targets.sort((a, b) => cost[gi(a.x, a.z)] - cost[gi(b.x, b.z)]);
  const pw = new Float32Array(N * N), ps = new Float32Array(N * N), pmax = new Float32Array(N * N), nodeH = new Map([[s0, Hm(sx, sz)]]), paths = [];
  for (const t of targets) {
    let c = gi(t.x, t.z); const cells = []; while (c >= 0 && !nodeH.has(c)) { cells.push(c); c = from[c]; }
    const h0 = nodeH.get(c >= 0 ? c : s0); if (!cells.length) { t.h = h0; if (t.s) t.s.y = h0; continue; }
    cells.push(c >= 0 ? c : s0); cells.reverse();
    let px = cells.map(q => (q % G) * 8 - HALF), pz = cells.map(q => fl(q / G) * 8 - HALF); const e = cells.length - 1; if (t.s) { px[e] = t.x; pz[e] = t.z; }
    for (let k = 0; k < 4; k++) { const ax = px.slice(), az = pz.slice(); for (let i = 1; i < e; i++) { px[i] = (ax[i - 1] + 2 * ax[i] + ax[i + 1]) / 4; pz[i] = (az[i - 1] + 2 * az[i] + az[i + 1]) / 4; } }
    let ph = px.map((x, i) => Math.max(SEA + 1.8, Hm(x, pz[i]))); ph[0] = h0;
    for (let k = 0; k < 3; k++) { const q = ph.slice(); for (let i = 1; i < e; i++) ph[i] = (q[i - 1] + 2 * q[i] + q[i + 1]) / 4; }
    for (let i = 1; i <= e; i++) { const l = Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]) * 0.5; ph[i] = Math.max(ph[i - 1] - l, Math.min(ph[i - 1] + l, ph[i])); }
    cells.forEach((q, i) => { if (!nodeH.has(q)) nodeH.set(q, ph[i]); }); if (t.s) t.s.y = ph[e];
    const line = []; for (let i = 0; i < e; i++) for (let k = 0; k < 4; k++) { const u = k / 4; line.push([mix(px[i], px[i + 1], u), mix(pz[i], pz[i + 1], u), mix(ph[i], ph[i + 1], u)]); } line.push([px[e], pz[e], ph[e]]);
    paths.push(line.filter((_, i) => i % 4 === 0 || i === line.length - 1).map(q => [Math.round(q[0]), Math.round(q[1])]));
    for (const [x, z, h] of line) { const xi = Math.round((x + HALF) / 2), zi = Math.round((z + HALF) / 2);
      for (let b = -7; b <= 7; b++) for (let a = -7; a <= 7; a++) { const X = xi + a, Z = zi + b; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const q = Math.hypot(X * 2 - HALF - x, Z * 2 - HALF - z); if (q > 13) continue; const v = ss(13, 2.6, q), i = Z * N + X, v2 = v * v * v + 1e-6; pw[i] += v2; ps[i] += v2 * h; if (v > pmax[i]) pmax[i] = v; } }
  }
  // ---- full resolution height
  const height = new Float32Array(N * N); await step(0.6, 'Weathering the rock');
  for (let zi = 0; zi < N; zi++) { if (zi % 256 === 0) await step(0.6 + 0.25 * zi / N, 'Weathering the rock');
    const z = zi * 2 - HALF, zb = zi >> 1, z1 = zi & 1;
    for (let xi = 0; xi < N; xi++) { const x = xi * 2 - HALF, a = xi >> 1, x1 = xi & 1, i = zi * N + xi, q = zb * M + a;
      let h, rg = rough[q]; // midpoint cubic upsampling keeps cliffs crisp and slopes smooth
      const cub = (p, s, c) => c > 0 && c < M - 2 ? (9 * (H[p] + H[p + s]) - H[p - s] - H[p + 2 * s]) / 16 : (H[p] + H[p + s]) / 2;
      if (!x1 && !z1) h = H[q]; else if (x1 && !z1) h = cub(q, 1, a); else if (!x1) h = cub(q, M, zb); else h = (cub(q, 1, a) + cub(q + M, 1, a) + cub(q, M, zb) + cub(q + 1, M, zb)) / 4;
      const u = x * 0.77 + z * 0.64, v = z * 0.77 - x * 0.64, n1 = m(u / 46, v / 46), n2 = m((u - v) / 24 + 5, (u + v) / 24); let dt = rg * (1.1 * n1 + 0.34 * n2 * (0.6 + 0.8 * Math.abs(n1)) + 0.09 * m(u / 6.3, v / 6.3 + 3));
      if (lava[q] > 0) { const k = Math.abs(m(u / 31 + 9 + 0.5 * n2, v / 31)); dt += lava[q] * 1.8 * ss(0.32, 0.04, k); }
      if (rg < 0.5 && !lava[q]) dt += 0.05 * Math.sin((x * wc + z * ws) / 1.3 + 3 * n1); // wind ripples
      const sd2 = (x - sx) * (x - sx) + (z - sz) * (z - sz), sf = sd2 < 14400 ? ss(120, 30, Math.sqrt(sd2)) : 0; if (sf) { dt *= 1 - 0.75 * sf; h = mix(h, Hm(sx, sz) + (h - Hm(sx, sz)) * 0.25, sf); }
      if (pmax[i] > 0) { h = mix(h, ps[i] / pw[i], pmax[i]); dt *= 1 - 0.6 * pmax[i]; }
      height[i] = h + dt; } }
  for (const s of sites) { const y = s.y, fe = s.cache ? 6 : 18, r = s.cache ? 2.5 : s.r + 1.5, c = Math.ceil((r + fe) / 2) + 1, X0 = Math.round((s.x + HALF) / 2), Z0 = Math.round((s.z + HALF) / 2);
    for (let b = -c; b <= c; b++) for (let a = -c; a <= c; a++) { const X = X0 + a, Z = Z0 + b; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const q = Math.hypot(X * 2 - HALF - s.x, Z * 2 - HALF - s.z), i = Z * N + X, w = ss(r + fe, r + 1.5, q); if (w) height[i] = mix(height[i], y, w); } }
  const hAt = (x, z) => { const u = Math.max(0, Math.min(N - 1.001, (x + HALF) / 2)), v = Math.max(0, Math.min(N - 1.001, (z + HALF) / 2)), a = fl(u), b = fl(v), fx = u - a, fz = v - b, i = b * N + a; return mix(mix(height[i], height[i + 1], fx), mix(height[i + N], height[i + N + 1], fx), fz); };
  const slope = (x, z, e = 2) => Math.hypot(hAt(x + e, z) - hAt(x - e, z), hAt(x, z + e) - hAt(x, z - e)) / (2 * e);
  // ---- wrecks
  const wrecks = sites.filter(s => !s.cache).map((s, i) => { const b = buildWreck(s.kind, s.tiers, 'w' + i, rngOf(S + i * 977 + 5)); return { id: 'w' + i, name: s.name, kind: s.kind, x: s.x, z: s.z, y: s.y, rot: s.rot, r: s.r, ...b }; });
  // ---- rocks
  await step(0.87, 'Rolling boulders'); const rocks = [], occ = new Map(), key = (x, z) => fl(x / 16) * 4096 + fl(z / 16);
  const onPath = (x, z, r) => { for (let k = 0; k < 9; k++) { const q = k ? r : 0, a = k * 0.785, X = Math.round((x + Math.cos(a) * q + HALF) / 2), Z = Math.round((z + Math.sin(a) * q + HALF) / 2); if (X < 0 || Z < 0 || X >= N || Z >= N || pmax[Z * N + X] > 0.35) return true; } return false; };
  const clear = (x, z, r) => { if (sd(x, z) < 24 + r || onPath(x, z, r)) return false; for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r + r + (s.cache ? 2 : 5)) return false; return true; };
  const put = (x, z, s, r, kind, o = {}) => { let y = hAt(x, z); for (let k = 0; k < 6; k++) y = Math.min(y, hAt(x + Math.cos(k) * r * 0.7, z + Math.sin(k) * r * 0.7)); const q = { x: +x.toFixed(1), z: +z.toFixed(1), y: +(y - 0.12 * s).toFixed(2), s: +s.toFixed(2), rot: +(R() * 6.283).toFixed(2), kind, r: +r.toFixed(2), ...o }; rocks.push(q); const k = key(x, z); if (!occ.has(k)) occ.set(k, []); occ.get(k).push(q); return q; };
  const landmarks = [{ name: vol.name, kind: "cone", x: vx, z: vz, y: hAt(vx, vz), h: 170 }];
  for (const r of rs) if (r.kind !== 'plain' && r.kind !== 'volcanic') for (let k = 0, got = 0; k < 60 && got < (r.kind === 'basin' ? 1 : 2); k++) { // tall spires to steer by
    const a = R() * 6.283, l = r.r * (0.45 + R() * 0.5), x = r.x + Math.cos(a) * l, z = r.z + Math.sin(a) * l, h = 26 + R() * 34, rr = h * 0.13; if (sd(x, z) < 200 || edgeDist(x, z) > 1650 || !clear(x, z, rr + 3) || hAt(x, z) < SEA + 1 || slope(x, z, 5) > 0.7) continue; got++; const q = put(x, z, h, rr, r.kind === 'ice' ? 'serac' : 'spire', { h: +h.toFixed(1) }); landmarks.push({ name: r.name + ' spire', kind: q.kind, x: q.x, z: q.z, y: q.y, h }); }
  for (const a of [-260, 255]) { const b = cenB(a), sl0 = (cenB(a + 5) - cenB(a - 5)) / 10, half = 13 + 6 * n(a / 70, 5.5) + 24 * Math.exp(-a * a / 2600) + 9, [x, z] = CAN(a, b), q = 1 / Math.sqrt(1 + sl0 * sl0), lx = -sl0 * q, lz = q, ux = lx * cc - lz * cs, uz = lx * cs + lz * cc, h = 24;
    rocks.push({ x: +x.toFixed(1), z: +z.toFixed(1), y: +hAt(x, z).toFixed(2), s: +(half * 2).toFixed(1), rot: Math.atan2(-uz, ux), kind: 'arch', r: 0, h, legs: [-1, 1].map(k => ({ x: x + ux * half * k, z: z + uz * half * k, r: 4 })) }); }
  const DENS = { plain: 0.35, dunes: 0.15, canyon: 1.1, crater: 1, ice: 0.8, volcanic: 1.2, highland: 1.2, basin: 0.5 };
  for (let k = 0; k < 9000 && rocks.length < 2600; k++) { const x = (R() * 2 - 1) * 1800, z = (R() * 2 - 1) * 1800, kd = kindAt(x, z), cl = 0.25 + 1.3 * ss(-0.1, 0.5, m(x / 90 + 50, z / 90)); if (R() > DENS[kd] * cl * 0.8 || edgeDist(x, z) > 1780) continue;
    const u = R(), s = 0.6 + 2.2 * u * u + (R() < 0.06 ? 3 + 5 * R() : 0), kind = kd === 'ice' ? 'serac' : kd === 'volcanic' ? 'basalt' : kd === 'highland' && R() < 0.5 ? 'slab' : 'boulder', nb = 1 + fl(R() * R() * 4);
    for (let j = 0; j < nb; j++) { const q = j ? s * (0.25 + 0.4 * R()) : s, X = j ? x + (R() - 0.5) * s * 5 : x, Z = j ? z + (R() - 0.5) * s * 5 : z, r = q * 0.85; if (clear(X, Z, r) && slope(X, Z) < 1.1) put(X, Z, q, r, kind); } }
  // ---- loose minerals
  await step(0.92, 'Scattering minerals'); const pickups = []; let pid = 0;
  const blocked = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of occ.get(key(x + a * 16, z + b * 16)) || []) if (Math.hypot(q.x - x, q.z - z) < q.r + 0.7) return true; for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r + (s.cache ? 0 : 1)) return true; return false; };
  const drop = (type, x, z) => { if (edgeDist(x, z) > 1760 || slope(x, z) > 0.78 || blocked(x, z)) return false; pickups.push({ id: pid++, type, x: +x.toFixed(2), z: +z.toFixed(2), rot: +(R() * 6.283).toFixed(2), s: +(0.8 + R() * 0.5).toFixed(2) }); return true; };
  for (const [t, c] of [['iron', 16], ['magnesium', 11], ['silicon', 12], ['titanium', 10], ['ice', 12], ['cobalt', 9]]) for (let k = 0, g = 0; k < 400 && g < c; k++) { const a = R() * 6.283, l = 7 + R() * 50; if (drop(t, sx + Math.cos(a) * l, sz + Math.sin(a) * l)) g++; }
  const RARE = new Set(['aluminium', 'sulfur', 'iridium', 'uranium', 'osmium', 'zeolite']), roll = (w, only) => { let s = 0; for (const k in w) if (!only || only.has(k)) s += w[k]; if (s < (only ? 0.8 : 1e-6)) return null; let t = R() * s; for (const k in w) if (!only || only.has(k)) { t -= w[k]; if (t <= 0) return k; } return 'iron'; };
  const cl = 36; for (let gz = -48; gz <= 48; gz++) for (let gx = -48; gx <= 48; gx++) { const x = (gx + R()) * cl, z = (gz + R()) * cl, d = sd(x, z); if (edgeDist(x, z) > 1720 || R() > 0.62 + 0.38 * ss(420, 150, d)) continue; // small handfuls, 1-3 pieces
    const w = f.minerals(x, z), t = roll(w), c = 1 + fl(R() * (d < 300 ? 4 : 1.9)); for (let j = 0; j < c; j++) drop(R() < 0.75 ? t : roll(w), x + (R() - 0.5) * 9, z + (R() - 0.5) * 9); }
  for (let k = 0; k < 420; k++) { const x = (R() * 2 - 1) * 1700, z = (R() * 2 - 1) * 1700; if (hAt(x, z) < SEA + 1) continue; const w = f.minerals(x, z), t = roll(w, RARE); if (!t) continue; const c = 4 + fl(R() * 5); for (let j = 0; j < c; j++) drop(t, x + (R() - 0.5) * 22, z + (R() - 0.5) * 22); } // rich veins
  await step(0.97, 'Drawing the map');
  const regionMap = new Uint8Array(512 * 512); for (let z = 0; z < 512; z++) for (let x = 0; x < 512; x++) regionMap[z * 512 + x] = f.index(x * 8 + 4 - HALF, z * 8 + 4 - HALF);
  let lo = 1e9; for (let i = 0; i < height.length; i += 3) if (height[i] < lo) lo = height[i];
  const dx = sites[0].x - sx, dz = sites[0].z - sz;
  return { seed, S, height, regionMap, lo, regions: rs.map(({ id, name, kind, x, z, r }) => ({ id, name, kind, x, z, r })), start: { x: +sx.toFixed(1), z: +sz.toFixed(1), yaw: Math.atan2(-dx, -dz) - 0.15 }, pickups, rocks, wrecks, caches, landmarks, paths };
}
