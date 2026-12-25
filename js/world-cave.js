// Caves: tunnels and chambers described by a 3D distance field, so the floor you see is the floor you walk on.
// rock distance d(x,y,z) < 0 means open air. Runs in node. Shares nothing with the height map except that every roof stays under the ground.
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); }, lerp = (a, b, t) => a + (b - a) * t;
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise3(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  const f = (i, j) => lerp(hash(X, Y + i, Z + j), hash(X + 1, Y + i, Z + j), a); return lerp(lerp(f(0, 0), f(1, 0), b), lerp(f(0, 1), f(1, 1), b), c) * 2 - 1; }
const NAMES = ['Lantern Hollow', 'The Whispering Stair', 'Glasswort Deep', 'Old Throat', 'Violet Gallery', 'Sleeper\u2019s Vault', 'The Long Quiet', 'Ember Cellar', 'Mirror Well', 'Root of the World'];
// what makes each cave its own place: crystal colour, glow plant colour, minerals
const KINDS = [
  { id: 'teal', crystal: [.18, .85, .78], plant: [1, .50, .20], ores: ['cobalt', 'iridium', 'silicon'], tier: 2 }, { id: 'violet', crystal: [.55, .32, 1], plant: [.25, .95, .75], ores: ['iridium', 'uranium', 'osmium'], tier: 3 },
  { id: 'amber', crystal: [1, .52, .14], plant: [.40, .62, 1], ores: ['sulfur', 'zeolite', 'uranium'], tier: 3 }, { id: 'ice', crystal: [.45, .75, 1], plant: [.95, .38, .80], ores: ['ice', 'aluminium', 'osmium'], tier: 2 }];

export function sdfOf(cave) {
  const S = cave.segs, sx = cave.x, sz = cave.z;
  return (x, y, z) => { let d = 99, fw = 0, fs = 0;
    for (const s of S) { const wx = x - s[0], wz = z - s[2], t = cl((wx * s[8] + wz * s[9]) / s[10]), r = s[3] + (s[7] - s[3]) * t, f = s[1] + (s[5] - s[1]) * t, dx = wx - s[8] * t, dz = wz - s[9] * t, q = Math.hypot(dx, dz); if (q - r > 9) continue;
      const cy = f + r * .45, up = y > cy ? (y - cy) * 1.12 : (y - cy) * .9; const a = Math.hypot(q, up) - r;
      const w = 1 / (q * q + .4) ** 2; fw += w; fs += w * f; const h = cl(.5 + .5 * (d - a) / 1.6); d = d + (a - d) * h - 1.6 * h * (1 - h); }
    if (d > 3 || !fw) return d; const f = fs / fw, fl = f - y; d = d > fl + .9 ? d : fl > d + .9 ? fl : (d + fl + Math.sqrt((d - fl) ** 2 + .12)) * .5; const k = ss(.15, 1.7, y - f), lx = x - sx, lz = z - sz;
    return d + (noise3(lx * .3, y * .36, lz * .3) * .75 + noise3(lx * .85, y * .7, lz * .85) * .26) * k + noise3(lx * .5, 3, lz * .5) * .10; };
}
function floorOf(cave) { const S = cave.segs; return (x, z) => { let b = 1e9, f = 0; for (const s of S) { const wx = x - s[0], wz = z - s[2], t = cl((wx * s[8] + wz * s[9]) / s[10]), q = Math.hypot(wx - s[8] * t, wz - s[9] * t) - (s[3] + (s[7] - s[3]) * t); if (q < b) { b = q; f = s[1] + (s[5] - s[1]) * t; } } return f; }; }

export function addCaves(world, count = 5) {
  let q = 0; for (const c of String(world.seed) + 'cave') q = Math.imul(q ^ c.charCodeAt(0), 16777619) >>> 0; const R = () => { q = Math.imul(q ^ q >>> 15, 2246822519) + 0x9e3779b9 >>> 0; let t = q ^ q >>> 13; t = Math.imul(t, 3266489917); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
  const H = world.heightAt, st = world.start, caves = [], paths = world.paths || [], flatPaths = paths.flat(Array.isArray(paths[0]?.[0]) ? 1 : 0), kinds = KINDS.map(k => k).sort(() => R() - .5), names = NAMES.map(n => [R(), n]).sort((a, b) => a[0] - b[0]).map(n => n[1]);
  const lowest = (x, z, r) => { let m = H(x, z); for (let i = 0; i < 12; i++) m = Math.min(m, H(x + Math.cos(i * .5236) * r, z + Math.sin(i * .5236) * r), H(x + Math.cos(i * .5236) * r * .5, z + Math.sin(i * .5236) * r * .5)); return m; };
  // two tunnels must never cross, or one floor would open into the next
  const segDist = (ax, az, bx, bz, cx, cz, dx, dz) => { const pt = (px, pz, ux, uz, vx, vz) => { const ex = vx - ux, ez = vz - uz, t = cl(((px - ux) * ex + (pz - uz) * ez) / (ex * ex + ez * ez || 1)); return Math.hypot(px - ux - ex * t, pz - uz - ez * t); }, o = (a, b, c, d, e, f) => Math.sign((c - a) * (f - b) - (d - b) * (e - a)); if (o(ax, az, bx, bz, cx, cz) !== o(ax, az, bx, bz, dx, dz) && o(cx, cz, dx, dz, ax, az) !== o(cx, cz, dx, dz, bx, bz)) return 0; return Math.min(pt(ax, az, cx, cz, dx, dz), pt(bx, bz, cx, cz, dx, dz), pt(cx, cz, ax, az, bx, bz), pt(dx, dz, ax, az, bx, bz)); };
  const clash = (nodes, a, b, upto) => { for (let i = 1; i <= upto; i++) { const p = nodes[i - 1], n = nodes[i]; if (segDist(a[0], a[2], b[0], b[2], p[0], p[2], n[0], n[2]) < Math.max(a[3], b[3]) + Math.max(p[3], n[3]) + 2.5) return true; } return false; };
  const busy = (x, z, r) => world.wrecks.some(w => Math.hypot(w.x - x, w.z - z) < r + (w.r || 12)) || world.caches.some(w => Math.hypot(w.x - x, w.z - z) < r + 4);
  // ring of distances from the start: the first cave is an early find, later ones are trips
  const want = [[190, 330], [420, 700], [650, 1000], [850, 1350], [1150, 1700]];
  for (let n = 0; n < count; n++) { let made = null;
    for (let tr = 0; tr < 900 && !made; tr++) { const [d0, d1] = want[n % want.length], a = R() * 6.283, d = lerp(d0, d1 + tr * .3, R()), x = st.x + Math.cos(a) * d, z = st.z + Math.sin(a) * d; if (Math.abs(x) > 1750 || Math.abs(z) > 1750) continue;
      const h = H(x, z); if (h < world.seaMax + 3 || world.normalAt(x, z)[1] < .955 || busy(x, z, 40) || caves.some(c => Math.hypot(c.x - x, c.z - z) < 380)) continue;
      if (flatPaths.length && tr < 500 && !flatPaths.some(p => Math.hypot(p[0] - x, p[1] - z) < 90)) continue;
      // go in where the ground rises ahead
      let best = 0, bh = -1e9; for (let i = 0; i < 24; i++) { const b = i * .2618, g = Math.min(H(x + Math.cos(b) * 35, z + Math.sin(b) * 35), H(x + Math.cos(b) * 70, z + Math.sin(b) * 70) + 1); if (g > bh) { bh = g; best = b; } } if (bh < h - 2) continue;
      let yaw = best, px = x - Math.cos(yaw) * 7, pz = z - Math.sin(yaw) * 7, y = H(px, pz) + .05; const nodes = [[px, y, pz, 3.1]], chambers = []; let ok = true; const steps = 11 + n; const step = (len, drop, r) => { px += Math.cos(yaw) * len; pz += Math.sin(yaw) * len; const roof = lowest(px, pz, r + 5) - r * 1.35 - (nodes.length < 4 ? 0 : 4.5), dy = cl(roof - y, -len * .36, drop > 0 ? -drop : len * .12); y += dy; if (nodes.length > 3 && y > roof + .5) ok = false; if (H(px, pz) < world.seaMax - 1 || busy(px, pz, r + 6)) ok = false; const nn = [px, y, pz, r]; if (clash(nodes, nodes.at(-1), nn, nodes.length - 3)) ok = false; nodes.push(nn); };
      step(9, 2.6, 3.0); step(10, 3.4, 2.9); step(11, 3.7, 3.0); step(11, 3.6, 3.1);
      for (let i = 0; i < steps && ok; i++) { const by = yaw, back = [px, y, pz]; yaw += (R() - .5) * 1.3; const big = i % 3 === 2 || i === steps - 1, r = big ? 7.5 + R() * 4 + (i === steps - 1 ? 3 : 0) : 2.7 + R() * 1.1; for (let k = 0; k < 9; k++) { ok = true; if (k) { [px, y, pz] = back; nodes.length = i + 5; yaw = by + (R() - .5) * (1 + k * .4); } step(big ? r + 9 : 11 + R() * 5, i < 7 ? 1.4 + R() * 2 : R(), r); if (ok) break; } if (big) chambers.push(nodes.length - 1); if (Math.hypot(px - x, pz - z) > 118) yaw = Math.atan2(z - pz, x - px) + (R() - .5); }
      if (!ok) continue; const segs = []; const link = (a, b) => { const dx = b[0] - a[0], dz = b[2] - a[2]; segs.push([...a, ...b, dx, dz, dx * dx + dz * dz || 1]); }; for (let i = 1; i < nodes.length; i++) link(nodes[i - 1], nodes[i]);
      // side pockets hold the best finds
      const ends = []; for (const c of chambers) { const o = nodes[c], b = Math.atan2(o[2] - nodes[c - 1][2], o[0] - nodes[c - 1][0]) + (R() < .5 ? 1 : -1) * (1.2 + R() * .5), L = o[3] + 9 + R() * 6, e = [o[0] + Math.cos(b) * L, o[1] - 1 - R() * 1.5, o[2] + Math.sin(b) * L, 3.6 + R() * 1.6]; if (lowest(e[0], e[2], e[3] + 4) - e[3] * 1.35 - 4 > e[1] && !busy(e[0], e[2], e[3] + 6) && !clash(nodes, o, e, c - 1) && !nodes.some((p, i) => i > c + 1 && clash(nodes.slice(i - 1, i + 1), [o[0], 0, o[2], 3], e, 1)) && !ends.some(f => Math.hypot(f[0] - e[0], f[2] - e[2]) < 16)) { link([o[0], o[1], o[2], 2.6], [e[0], e[1], e[2], 2.8]); link(e, [e[0] + .5, e[1], e[2] + .5, e[3]]); ends.push(e); } }
      const k = kinds[n % 4], c = made = { id: 'v' + n, n, name: names[n], kind: k.id, crystal: k.crystal, plant: k.plant, x, z, y: h, yaw: best, main: nodes.length - 1, segs, chambers: chambers.map(i => nodes[i]), ends, box: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], glow: [], decor: [], air: [] };
      for (const s of segs) for (const o of [0, 4]) { const r = s[o + 3] + 2.5; for (let i = 0; i < 3; i++) { c.box[i] = Math.min(c.box[i], s[o + i] - r); c.box[i + 3] = Math.max(c.box[i + 3], s[o + i] + r + (i === 1 ? r * .4 : 0)); } }
      c.floorAt = floorOf(c); c.sdf = sdfOf(c); caves.push(c);
      // crystals break the surface around the mouth, so it can be seen from far off
      for (let i = 0; i < 9; i++) { const b = c.yaw + (i - 4) * .5 + (R() - .5) * .3, d = 7.5 + R() * 3.5, X = x + Math.cos(b) * d, Z = z + Math.sin(b) * d; if (c.sdf(X, H(X, Z), Z) > .9) c.decor.push([i % 3 === 1 ? 'stal' : 'crystal', X, H(X, Z), Z, i % 3 === 1 ? 2 + R() * 2 : 1.3 + R() * 1.9, R() * 6.283, R()]); }
      // dress it
      const floor = (X, Z, y0) => { let Y = y0 + 1.5; if (c.sdf(X, Y, Z) > -.2) return null; for (let i = 0; i < 60; i++) { Y -= .12; if (c.sdf(X, Y, Z) > 0) return Y + .06; } return null; }, spot = (o, r0, r1) => { for (let i = 0; i < 20; i++) { const b = R() * 6.283, r = o[3] * lerp(r0, r1, R()), X = o[0] + Math.cos(b) * r, Z = o[2] + Math.sin(b) * r, Y = floor(X, Z, o[1]); if (Y !== null && c.sdf(X, Y + 1, Z) < -.25) return [X, Y, Z]; } return null; };
      const pick = (o, m, type, r0 = .35, r1 = .85) => { for (let i = 0; i < m; i++) { const p = spot(o, r0, r1); if (p) world.pickups.push({ id: 'cv' + n + '_' + world.pickups.length, type, x: p[0], y: p[1], z: p[2], rot: R() * 6.283, s: .9 + R() * .5, cave: 1 }); } };
      const deco = (o, m, t, r0, r1, s0, s1) => { for (let i = 0; i < m; i++) { const p = spot(o, r0, r1); if (p) { const s = lerp(s0, s1, R()); c.decor.push([t, ...p, s, R() * 6.283, R()]); if (t !== 'stal') c.glow.push([p[0], p[1] + s * (t === 'crystal' ? .7 : .45), p[2], ...(t === 'crystal' ? k.crystal : k.plant), (t === 'crystal' ? 7 : 4.5) + s * 3]); } } };
      c.chambers.forEach((o, i) => { deco(o, 5 + (i > 1 ? 3 : 0), 'crystal', .55, .98, .7, 2.2 + i * .35); deco(o, 9, 'shroom', .3, .95, .3, 1); deco(o, 7, 'stal', .3, .95, .8, 2.4); pick(o, 4, k.ores[0]); pick(o, 3, k.ores[1]); if (i > 1) pick(o, 3, k.ores[2]); if (i % 2 === 0 || i === c.chambers.length - 1) c.air.push([o[0], o[1], o[2], Math.min(o[3], 9)]); });
      ends.forEach((o, i) => { deco(o, 4, 'crystal', .5, .95, .6, 1.6); deco(o, 4, 'shroom', .3, .9, .3, .8); pick(o, 4, k.ores[2]); const p = spot(o, 0, .35); if (p) world.caches.push({ id: 'cv' + n + 'e' + i, x: p[0], y: p[1], z: p[2], rot: R() * 6.283, tier: cl(k.tier + (n > 2 ? 1 : 0), 1, 4), cave: 1 }); });
      for (let i = 5; i < nodes.length; i++) if (!chambers.includes(i)) { deco(nodes[i], 2, 'shroom', .45, .9, .25, .6); if (R() < .5) deco(nodes[i], 1, 'crystal', .6, .95, .4, .9); if (R() < .5) deco(nodes[i], 1, 'stal', .5, .9, .5, 1.1); }
    } }
  // the mouth: nothing may stand on the hole or poke into the way in
  const at = (x, z) => { for (const c of caves) if (x > c.box[0] && x < c.box[3] && z > c.box[2] && z < c.box[5]) return c; return null; };
  const open = (x, z, pad = 0) => { const c = at(x, z); return !!c && c.sdf(x, H(x, z), z) < pad; };
  world.rocks = world.rocks.filter(r => { const c = caves.find(c => Math.hypot(c.x - r.x, c.z - r.z) < 34 + (r.s || r.r || 1)); if (!c) return true; for (const s of c.segs.slice(0, 5)) for (const o of [0, 4]) if (Math.hypot(s[o] - r.x, s[o + 2] - r.z) < 6.5 + (r.s || r.r || 1)) return false; return true; });
  world.pickups = world.pickups.filter(p => p.cave || !open(p.x, p.z, .6));
  const free = (x, y, z) => { if (y > H(x, z)) return true; const c = at(x, z); return !!c && c.sdf(x, y, z) < 0; };
  Object.assign(world, { caves, caveAt: at, caveOpen: open, freeAt: free,
    inCave(x, y, z) { const c = at(x, z); return c && y < H(x, z) - 1.2 && c.sdf(x, y + .9, z) < .3 ? c : null; },
    // surface under feet at height y. step: how far up a foot may reach
    groundAt(x, y, z, step = .55) { const h = H(x, z), c = at(x, z); if (!c || (y >= h - .6 && c.sdf(x, h, z) > 0)) return h; let Y = Math.min(y + step, Math.max(h + .01, y)); if (Y < h && c.sdf(x, Y, z) >= 0) { if (c.sdf(x, Y + .5, z) < 0) return Y; return y >= h - .6 ? h : y; }
      if (Y >= h) { Y = h; if (c.sdf(x, h, z) >= 0) return h; } for (let i = 0; i < 500; i++) { const n = Y - .12; if (c.sdf(x, n, z) >= 0) { let a = n, b = Y; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (c.sdf(x, m, z) >= 0) a = m; else b = m; } return b; } Y = n; } return h; },
    // push a body of radius r out of cave walls: returns [dx,dz] or null
    cavePush(x, y, z, r) { const c = at(x, z); if (!c) return null; let ox = 0, oz = 0, hit = false; for (const e of [.75, 1.45]) { const Y = y + e, X = x + ox, Z = z + oz; if (Y >= H(X, Z) - .02) continue; const d = c.sdf(X, Y, Z) + r; if (d <= 0) continue; if (d > 3) return null; const gx = c.sdf(X + .12, Y, Z) - c.sdf(X - .12, Y, Z), gz = c.sdf(X, Y, Z + .12) - c.sdf(X, Y, Z - .12), g = Math.hypot(gx, gz); if (g < 1e-4) continue; const m = Math.min(d, .5); ox -= gx / g * m; oz -= gz / g * m; hit = true; } return hit ? [ox, oz] : null; },
    airPlant(x, y, z) { const c = at(x, z); if (!c) return null; for (const a of c.air) if (Math.hypot(a[0] - x, a[2] - z) < a[3] && Math.abs(a[1] - y) < 5) return a; return null; } });
  return world;
}
