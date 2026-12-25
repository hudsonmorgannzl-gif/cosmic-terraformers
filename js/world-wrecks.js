// Wreck layouts. Local coords: origin on the levelled ground, +z = front (main door side).
// Every part is a box given by its CENTRE x,y,z and full size w(x) h(y) d(z); ry turns it like three.js rotation.y.
// Ramps are runs of low treads (rise <= 0.25 m), so a plain box collider with step-up is enough.
const T = 0.24, FLOOR = 0.4, DOOR_H = 2.5;

function hull(P, rooms, open, o = {}) {
  // rooms: [{x,z,w,d,h}] on a plan, touching edges get a doorway. open: [{room,side:'n|s|e|w',at,w,h,y0,plain}]
  const { rng, broken = 0.25 } = o, ops = [];
  const side = (r, s) => s === 'n' ? { ax: 'x', c: r.z - r.d / 2, a: r.x - r.w / 2, b: r.x + r.w / 2 } : s === 's' ? { ax: 'x', c: r.z + r.d / 2, a: r.x - r.w / 2, b: r.x + r.w / 2 }
    : s === 'w' ? { ax: 'z', c: r.x - r.w / 2, a: r.z - r.d / 2, b: r.z + r.d / 2 } : { ax: 'z', c: r.x + r.w / 2, a: r.z - r.d / 2, b: r.z + r.d / 2 };
  const opp = { n: 's', s: 'n', e: 'w', w: 'e' };
  for (const q of open) {
    const r = rooms[q.room], s = side(r, q.side), at = (s.a + s.b) / 2 + (q.at || 0);
    ops.push({ ax: s.ax, c: s.c, at, w: q.w || 1.8, h: q.h || DOOR_H, y0: q.y0 || 0 });
    if (q.y0) continue;
    const out = q.side === 's' || q.side === 'e' ? 1 : -1, W = (q.w || 1.8) + 0.5;
    if (!q.plain) for (let i = 0; i < 3; i++) { // three treads down to the ground
      const top = 0.3 - i * 0.1, off = s.c + out * (T / 2 + 0.3 + i * 0.6);
      P.push(s.ax === 'x' ? { x: at, y: top / 2 - 0.15, z: off, w: W, h: top + 0.3, d: 0.62, tag: 'ramp' } : { x: off, y: top / 2 - 0.15, z: at, w: 0.62, h: top + 0.3, d: W, tag: 'ramp' });
    }
    if (rng() < 0.7) { // door leaf hanging open, scenery only
      const a2 = at + (q.w || 1.8) * 0.95, off = s.c + out * (T / 2 + 0.09);
      if (a2 + 0.8 < s.b) P.push(s.ax === 'x' ? { x: a2, y: FLOOR + 1.2, z: off, w: 1.5, h: 2.4, d: 0.1, tag: 'door', solid: false } : { x: off, y: FLOOR + 1.2, z: a2, w: 0.1, h: 2.4, d: 1.5, tag: 'door', solid: false });
    }
  }
  const walls = [];
  rooms.forEach((r, i) => {
    P.push({ x: r.x, y: FLOOR / 2 - 0.15, z: r.z, w: r.w + (i ? 0 : T), h: FLOOR + 0.3, d: r.d + (i ? 0 : T), tag: 'floor' });
    for (const sd of 'nsew') {
      const s = side(r, sd); let spans = [[s.a, s.b]];
      for (let j = 0; j < i; j++) {
        const t = side(rooms[j], opp[sd]); if (Math.abs(t.c - s.c) > 0.01) continue;
        const lo = Math.max(s.a, t.a), hi = Math.min(s.b, t.b); if (hi - lo < 0.1) continue;
        ops.push({ ax: s.ax, c: s.c, at: (lo + hi) / 2, w: Math.min(1.9, hi - lo - 0.5), h: DOOR_H, y0: 0 });
        spans = spans.flatMap(([a, b]) => [[a, Math.min(b, lo)], [Math.max(a, hi), b]].filter(q => q[1] - q[0] > 0.1));
      }
      for (const [a, b] of spans) walls.push({ ax: s.ax, c: s.c, a, b, h: r.h });
    }
  });
  const box = (w, a, b, y0, y1) => { if (b - a < 0.04 || y1 - y0 < 0.04) return; const m = (a + b) / 2, y = FLOOR + (y0 + y1) / 2;
    P.push(w.ax === 'x' ? { x: m, y, z: w.c, w: b - a, h: y1 - y0, d: T, tag: 'hull' } : { x: w.c, y, z: m, w: T, h: y1 - y0, d: b - a, tag: 'hull' }); };
  for (const w of walls) {
    const cut = ops.filter(q => q.ax === w.ax && Math.abs(q.c - w.c) < 0.01 && q.at > w.a && q.at < w.b).sort((p, q) => p.at - q.at);
    let a = w.a - (w.ax === 'x' ? T / 2 : -T / 2); const end = w.b + (w.ax === 'x' ? T / 2 : -T / 2);
    for (const q of cut) { const l = q.at - q.w / 2, r = q.at + q.w / 2; box(w, a, l, 0, w.h); box(w, l, r, q.y0 + q.h, w.h); if (q.y0) box(w, l, r, 0, q.y0); a = r; }
    box(w, a, end, 0, w.h);
  }
  rooms.forEach((r, i) => { // roof in strips, a few torn away to let light in
    const n = Math.max(2, Math.round(r.w / 2.2)), sw = r.w / n;
    for (let k = 0; k < n; k++) { if (!r.deck && rng() < broken) continue;
      P.push({ x: r.x - r.w / 2 + sw * (k + 0.5), y: FLOOR + r.h + 0.1, z: r.z, w: sw + (r.deck ? 0.02 : -0.04), h: 0.2, d: r.d + T, tag: 'hull' }); }
  });
  return ops;
}
const spots = (r, ops) => { // clear places against the walls, away from doorways
  const L = []; const hx = r.w / 2 - 0.85, hz = r.d / 2 - 0.85;
  for (const [x, z, ry] of [[-hx, -hz, 0], [hx, -hz, 0], [-hx, hz, Math.PI], [hx, hz, Math.PI], [-hx, 0, Math.PI / 2], [hx, 0, -Math.PI / 2], [0, -hz, 0], [0, hz, Math.PI]]) {
    const X = r.x + x, Z = r.z + z;
    if (ops.every(q => q.y0 || Math.hypot(q.ax === 'x' ? X - q.at : X - q.c, q.ax === 'x' ? Z - q.c : Z - q.at) > 1.75)) L.push({ x: X, z: Z, ry });
  }
  return L;
};
const mast = (P, x, z, h, w) => { // lattice tower: landmark
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push({ x: x + a * w, y: h / 2 - 0.3, z: z + b * w, w: 0.3, h: h + 0.6, d: 0.3, tag: 'pipe' });
  for (let y = 3; y < h; y += 4) { P.push({ x, y, z: z - w, w: 2 * w, h: 0.18, d: 0.18, tag: 'pipe', solid: false }, { x, y, z: z + w, w: 2 * w, h: 0.18, d: 0.18, tag: 'pipe', solid: false }, { x: x - w, y, z, w: 0.18, h: 0.18, d: 2 * w, tag: 'pipe', solid: false }, { x: x + w, y, z, w: 0.18, h: 0.18, d: 2 * w, tag: 'pipe', solid: false }); }
  P.push({ x, y: h + 0.3, z, w: 2 * w + 1, h: 0.5, d: 2 * w + 1, tag: 'prop' }, { x, y: h + 2.5, z, w: 0.16, h: 4, d: 0.16, tag: 'pipe', solid: false });
};

const KINDS = {
  capsule(P, g) { const R = [{ x: 0, z: 0, w: 5.6, d: 5.6, h: 3 }];
    const ops = hull(P, R, [{ room: 0, side: 's', w: 2.2 }, { room: 0, side: 'e', w: 1.8, y0: 1.1, h: 0.9 }], g);
    P.push({ x: 0, y: 1.3, z: -3.8, w: 3.4, h: 2.4, d: 1.7, tag: 'prop' }, { x: -4.6, y: 0.2, z: 1.5, w: 1.6, h: 0.9, d: 1.1, ry: 0.5, tag: 'prop' }); return { R, ops }; },
  containers(P, g) { const all = [], add = (dx, dz, a, l) => { const Q = [], r = [{ x: 0, z: 0, w: 3.6, d: l, h: 2.9 }];
      const ops = hull(Q, r, [{ room: 0, side: 's', w: 2.6 }], { ...g, broken: 0.1 }), c = Math.cos(a), s = Math.sin(a), tr = p => ({ ...p, x: dx + p.x * c + p.z * s, z: dz - p.x * s + p.z * c, ry: (p.ry || 0) + a });
      for (const p of Q) P.push(tr(p)); all.push(tr({ x: 0, z: -l / 2 + 1, ry: 0 })); };
    add(-5, -1, 0.25, 7); add(4.6, -2.5, -0.5, 6.5); add(0, -9, 1.35, 6); P.push({ x: 8.2, y: 0.5, z: 4.6, w: 2, h: 1.6, d: 1.4, ry: 0.7, tag: 'prop' });
    return { R: [], ops: [], fixed: all }; },
  lab(P, g) { const R = [{ x: -2, z: 0, w: 7.5, d: 6.4, h: 3.2 }, { x: 4.75, z: 0.4, w: 6, d: 5.2, h: 3.2 }];
    const ops = hull(P, R, [{ room: 0, side: 's', w: 2 }, { room: 1, side: 'e', w: 1.7 }, { room: 0, side: 'n', w: 2.6, y0: 1, h: 1.1 }], g);
    P.push({ x: -7, y: 1.2, z: -1, w: 1.8, h: 2.6, d: 1.8, tag: 'prop' }, { x: 5, y: 1.5, z: -3.2, w: 5, h: 0.4, d: 0.4, tag: 'pipe' }); return { R, ops }; },
  greenhouse(P, g) { const R = [{ x: 0, z: 0, w: 6.4, d: 15, h: 3.4 }], op = [{ room: 0, side: 's', w: 2.2 }, { room: 0, side: 'n', w: 1.8 }];
    for (const s of 'ew') for (const at of [-5.6, -2, 2, 5.6]) op.push({ room: 0, side: s, at, w: 2.8, y0: 1, h: 1.7 });
    const ops = hull(P, R, op, { ...g, broken: 0.6 });
    for (const z of [-3.2, 1.6]) P.push({ x: 0, y: FLOOR + 0.4, z, w: 1.3, h: 0.8, d: 3.4, tag: 'prop' }); return { R, ops }; },
  habitat(P, g) { const R = [{ x: 0, z: 0, w: 7.4, d: 7, h: 3.4 }, { x: -6.5, z: -0.4, w: 5.6, d: 5.2, h: 3 }, { x: 6.5, z: 0.4, w: 5.6, d: 5.2, h: 3 }, { x: 0, z: -6.2, w: 5.2, d: 5.4, h: 3 }];
    const ops = hull(P, R, [{ room: 0, side: 's', w: 2.2 }, { room: 1, side: 'w', w: 1.7 }, { room: 2, side: 's', w: 2, y0: 1.1, h: 1 }, { room: 3, side: 'n', w: 2, y0: 1.1, h: 1 }], g);
    P.push({ x: 6.5, y: 1.1, z: -3.6, w: 2.6, h: 2.2, d: 1.8, tag: 'prop' }); return { R, ops }; },
  freighter(P, g) { const R = [{ x: -6, z: 0, w: 10.5, d: 8.4, h: 4.8 }, { x: 1.95, z: 0, w: 5.4, d: 5, h: 3.2 }, { x: 7.65, z: 0, w: 6, d: 6.2, h: 3.2 }, { x: 13.15, z: 0, w: 5, d: 5, h: 3 }];
    const ops = hull(P, R, [{ room: 0, side: 's', at: -0.5, w: 4, h: 3.4 }, { room: 2, side: 's', w: 1.8 }, { room: 3, side: 'e', w: 3, y0: 1.1, h: 1.2 }], g);
    P.push({ x: -9.5, y: 9, z: -3.2, w: 3.6, h: 7.4, d: 0.35, tag: 'hull' }, { x: -9.5, y: 7.6, z: 3.2, w: 3, h: 4.4, d: 0.35, tag: 'hull' });
    for (const z of [-2.6, 2.6]) P.push({ x: -13, y: 1.6, z, w: 3.4, h: 2.4, d: 2.4, tag: 'pipe' }); P.push({ x: 2, y: 1.2, z: -3.4, w: 4, h: 1.2, d: 1, tag: 'pipe' }); return { R, ops }; },
  command(P, g) { const H = 3.2, R = [{ x: 0, z: 0, w: 8.4, d: 8, h: H, deck: 1 }, { x: -7, z: 0, w: 5.6, d: 6, h: H }, { x: 0, z: -6.7, w: 6, d: 5.4, h: H }];
    const ops = hull(P, R, [{ room: 0, side: 's', w: 2.4 }, { room: 1, side: 's', w: 1.8 }, { room: 0, side: 'w', at: 3.4, w: 0.8, y0: 1.2, h: 0.8 }], g);
    const top = FLOOR + H + 0.2, n = 16; for (let i = 0; i < n; i++) { const h = top * (i + 1) / n; P.push({ x: 4.2 + T / 2 + 0.75, y: h / 2 - 0.15, z: 5 - i * 0.45, w: 1.5, h: h + 0.3, d: 0.46, tag: 'ramp' }); }
    P.push({ x: 4.2 + T / 2 + 0.75, y: top / 2 - 0.15, z: -3.1, w: 1.5, h: top + 0.3, d: 1.7, tag: 'floor' });
    mast(P, -7, -6.5, 20, 1); return { R, ops, deck: { x: -2.8, z: -2.6, y: top, ry: 0 } }; },
  rig(P, g) { const R = [{ x: 3.6, z: 1, w: 6.6, d: 6, h: 3.2 }, { x: 3.6, z: -4.6, w: 5, d: 5.2, h: 3 }];
    const ops = hull(P, R, [{ room: 0, side: 's', w: 2 }, { room: 1, side: 'e', w: 1.7 }], g);
    mast(P, -4.6, 0, 26, 1.7); P.push({ x: -4.6, y: 6, z: 0, w: 0.8, h: 12.6, d: 0.8, tag: 'pipe' }, { x: -4.6, y: 1, z: 4.6, w: 2.4, h: 2, d: 1.8, tag: 'prop' }); return { R, ops }; },
};
export const WRECK_R = { capsule: 7, containers: 13.5, lab: 11, greenhouse: 10.5, habitat: 12, freighter: 17, command: 12.5, rig: 11 };

export function buildWreck(kind, tiers, id, rng) {
  const P = [], g = { rng }, { R, ops, fixed, deck } = KINDS[kind](P, g), crates = [];
  const free = R.map(r => spots(r, ops));
  if (kind === 'greenhouse') free[0] = free[0].filter(s => Math.abs(s.z) > 5);
  const put = (s, y) => crates.push({ id: id + 'c' + crates.length, x: s.x, y, z: s.z, ry: s.ry, tier: tiers[crates.length] });
  if (deck) put(deck, deck.y);
  for (let k = 0; crates.length < tiers.length && k < 40; k++) {
    if (fixed) { put(fixed[crates.length % fixed.length], FLOOR); continue; }
    const f = free[R.length - 1 - k % R.length]; if (f.length) put(f.splice(Math.floor(rng() * f.length), 1)[0], FLOOR);
  }
  free.forEach(f => { for (let n = 0; n < 2 && f.length > 1; n++) { // consoles and lockers against free walls
    const s = f.splice(Math.floor(rng() * f.length), 1)[0], h = rng() < 0.5 ? 0.95 : 2; 
    if (crates.every(c => Math.hypot(c.x - s.x, c.z - s.z) > 1.9)) P.push({ x: s.x, y: FLOOR + h / 2, z: s.z, w: 1.1, h, d: 0.6, ry: s.ry, tag: 'prop' }); } });
  for (const p of P) { p.shape = 'box'; p.ry = p.ry || 0; if (p.solid === undefined) p.solid = true; }
  return { parts: P, crates };
}
