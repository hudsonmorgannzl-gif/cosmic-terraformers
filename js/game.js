// LONG THAW: ON FOOT - rules and state. No DOM, no three.js: runs in node.
import { createOrders, SHIFT } from './orders.js';
import { TRACKS, ITEMS, RECIPES, BUILD, STAGES, CHIPS, GEAR, SATS, LOOT, CUT_YIELD, START_ITEMS, VITALS, SURVEY, TECH, onto, PACE, paceGain, POD, LANDER, MINERALS } from './data.js';

const TK = Object.keys(TRACKS), DAY = 600, REGROW = 540, CELL = 32, REACH = 60;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const EFFORT = { iron: 1, magnesium: 1, silicon: 1, titanium: 1, ice: 1, cobalt: 1.4, aluminium: 2, sulfur: 2.5, iridium: 4, uranium: 4, osmium: 7, zeolite: 7 };
// room sides in local space: 0 +z, 1 +x, 2 -z, 3 -x
const SX = [0, 1, 0, -1], SZ = [1, 0, -1, 0];
export const nameOf = k => (ITEMS[k] || BUILD[k] || TECH[k] || {}).name || (RECIPES[k] && RECIPES[k].gear ? GEAR[RECIPES[k].gear].tiers[RECIPES[k].tier].name : k);

// 2D oriented rectangles {x,z,w,d,ry}
function toLocal(b, x, z) { const c = Math.cos(b.ry), s = Math.sin(b.ry), dx = x - b.x, dz = z - b.z; return [dx * c - dz * s, dx * s + dz * c]; }
function toWorld(b, lx, lz) { const c = Math.cos(b.ry), s = Math.sin(b.ry); return [b.x + lx * c + lz * s, b.z - lx * s + lz * c]; }
function corners(b) { const w = b.w / 2, d = b.d / 2; return [toWorld(b, w, d), toWorld(b, w, -d), toWorld(b, -w, -d), toWorld(b, -w, d)]; }
function overlap(a, b) {
  const R = (a.w + a.d + b.w + b.d) / 2; if (Math.abs(a.x - b.x) > R || Math.abs(a.z - b.z) > R) return false;
  const ca = corners(a), cb = corners(b);
  for (const q of [a, b]) for (let i = 0; i < 2; i++) {
    const ax = i ? Math.sin(q.ry) : Math.cos(q.ry), az = i ? Math.cos(q.ry) : -Math.sin(q.ry);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of ca) { const v = p[0] * ax + p[1] * az; if (v < a0) a0 = v; if (v > a1) a1 = v; }
    for (const p of cb) { const v = p[0] * ax + p[1] * az; if (v < b0) b0 = v; if (v > b1) b1 = v; }
    if (a1 <= b0 + 0.01 || b1 <= a0 + 0.01) return false;
  }
  return true;
}
function circleRect(b, x, z, r) { const [lx, lz] = toLocal(b, x, z); const dx = Math.max(0, Math.abs(lx) - b.w / 2), dz = Math.max(0, Math.abs(lz) - b.d / 2); return dx * dx + dz * dz < r * r; }

function hash(list) {
  const g = new Map();
  for (const o of list) { const k = Math.floor(o.x / CELL) * 4096 + Math.floor(o.z / CELL); let a = g.get(k); if (!a) g.set(k, a = []); a.push(o); }
  return (x, z, r, fn) => { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const a = g.get(i * 4096 + j); if (a) for (const o of a) { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d <= r * r) fn(o, d); } } };
}

export function createGame(world, saved) {
  if (typeof saved === 'string') { try { saved = JSON.parse(saved); } catch { saved = null; } }
  if (saved && (typeof saved !== 'object' || saved.v !== 1)) saved = null;
  const S = {
    time: 0, day: 0.3, tracks: { heat: 0, pressure: 0, oxygen: 0, biomass: 0 }, rates: { heat: 0, pressure: 0, oxygen: 0, biomass: 0 }, tx: 0, txRate: 0, stage: 0, stageProgress: 0,
    power: { made: 0, used: 0, ratio: 1 }, unlocked: new Set(), chipsUsed: 0, vitals: { o2: 90, o2Max: 90, water: 85, food: 85 }, inv: [], invMax: 12,
    gear: { tank: 0, bag: 0, boots: 0, jet: 0, torch: 0, pick: 0, cutter: 0 }, sats: {}, waterFrac: 0, plantFrac: 0, treeFrac: 0, airFrac: 0, weather: 'clear', won: false, torchOn: true, surveys: 0, probeT: 0, tech: {}, pace: PACE, order: null, ordersDone: 0, orderT: 0, lastOrder: '', bonusT: 0, log: {}, pin: '', way: null,
    player: { x: world.start.x, y: world.heightAt(world.start.x, world.start.z), z: world.start.z, yaw: world.start.yaw || 0, pitch: 0 },
  };
  const builds = new Map(), taken = new Set(), takenAt = new Map(), opened = new Set(), cut = new Set(), drops = [], subs = {};
  let nextId = 1, dirty = true, acc = 0, busy = 0, wLeft = 200, regrowI = 0, lowMark = {}, adviceT = -9, advice = null, stick = null, version = 0;
  const emit = (ev, d) => { for (const f of subs[ev] || []) f(d || {}); };
  const pickupById = new Map(world.pickups.map(p => [p.id, p]));
  const nearPick = hash(world.pickups), nearRock = hash(world.rocks || []);
  const maxRock = Math.min(60, (world.rocks || []).reduce((m, r) => Math.max(m, r.legs ? r.s / 2 + 6 : r.r || r.s || 1), 1));
  const byType = {}; for (const p of world.pickups) (byType[p.type] ||= []).push(p);
  const crates = new Map();
  for (const w of world.wrecks || []) for (const c of w.crates || []) { const [x, z] = toWorld({ x: w.x, z: w.z, ry: w.rot || 0 }, c.x, c.z); crates.set(c.id, { id: c.id, x, y: w.y + c.y, z, ry: (w.rot || 0) + (c.ry || 0), tier: c.tier || 1, wreck: w }); }
  for (const c of world.caches || []) crates.set(c.id, { id: c.id, x: c.x, y: c.y ?? world.heightAt(c.x, c.z), z: c.z, ry: c.rot || 0, tier: c.tier || 1, cave: c.cave });
  // chips are spread through crates in a fixed order, near ones first, so every design can be found
  const chipCrates = new Set(), crateOrder = [...crates.values()].sort((a, b) => Math.hypot(a.x - world.start.x, a.z - world.start.z) - Math.hypot(b.x - world.start.x, b.z - world.start.z));
  { const want = Math.min(crateOrder.length, CHIPS.length + 6); for (let i = 0; i < want; i++) chipCrates.add(crateOrder[Math.floor(i * crateOrder.length / want)].id); }

  // --- inventory ---
  const stackOf = k => ITEMS[k]?.stack || 5;
  function add(inv, max, key, n) { for (const s of inv) if (s.key === key && s.n < stackOf(key)) { const t = Math.min(n, stackOf(key) - s.n); s.n += t; n -= t; if (!n) return 0; } while (n > 0 && inv.length < max) { const t = Math.min(n, stackOf(key)); inv.push({ key, n: t }); n -= t; } return n; }
  function sub(inv, key, n) { for (let i = inv.length - 1; i >= 0 && n > 0; i--) if (inv[i].key === key) { const t = Math.min(n, inv[i].n); inv[i].n -= t; n -= t; if (!inv[i].n) inv.splice(i, 1); } return n; }
  const cnt = (inv, key) => { let n = 0; for (const s of inv) if (s.key === key) n += s.n; return n; };
  const room = key => { let n = (S.invMax - S.inv.length) * stackOf(key); for (const s of S.inv) if (s.key === key) n += stackOf(key) - s.n; return n; };
  let hubOn = false;
  // storage in reach: everything within REACH metres, or everything anywhere once a powered Drone Hub stands
  function sources() { const a = [S.inv]; for (const b of builds.values()) if (b.store && (hubOn || Math.hypot(b.x - S.player.x, b.z - S.player.z) < REACH)) a.push(b.store); return a; }
  const count = key => { let n = 0; for (const s of sources()) n += cnt(s, key); return n; };
  const countAll = key => { let n = cnt(S.inv, key); for (const b of builds.values()) if (b.store) n += cnt(b.store, key); return n; };
  const hasAll = cost => { for (const k in cost) if (count(k) < cost[k]) return false; return true; };
  const spend = cost => { const src = sources(); for (const k in cost) { let n = cost[k]; for (const s of src) if (n > 0) n = sub(s, k, n); } };
  function give(key, n) { const left = add(S.inv, S.invMax, key, n); if (left) spill([{ key, n: left }]); return left; }
  // Dropped things: loose ones beside each other share a crate. Only old meteorites are ever cleared away, never what the player left.
  function spill(items, x = S.player.x, z = S.player.z, extra, y = S.player.y) {
    if (!items.length) return null; const p = restSpot(x, y, z);
    if (!extra) { const o = drops.find(d => !d.meteor && !d.bag && Math.hypot(d.x - p.x, d.z - p.z) < 1.6 && Math.abs(d.y - p.y) < 1); if (o) { for (const s of items) add(o.items, Infinity, s.key, s.n); return o; } }
    const d = { id: 'd' + nextId++, ...p, items, ...extra }; drops.push(d); if (d.meteor && drops.length > 60) drops.splice(drops.findIndex(q => q.meteor), 1); return d;
  }
  const within = (c, x, z, pad) => { if (c.kind === 'cyl') return Math.hypot(x - c.x, z - c.z) < c.r + pad; const [lx, lz] = toLocal(c, x, z); return Math.abs(lx) < c.w / 2 + pad && Math.abs(lz) < c.d / 2 + pad; };
  const topOf = c => c.kind === 'cyl' ? c.y1 : c.y + c.h / 2, botOf = c => c.kind === 'cyl' ? c.y0 : c.y - c.h / 2;
  const solidSpot = (x, y, z, pad = 0.25, tall = 0.6) => colliders(x, z, 1).some(c => c.kind !== 'ramp' && topOf(c) > y + 0.35 && botOf(c) < y + tall && within(c, x, z, pad));
  // where a crate left at x,y,z comes to rest: on the floor or deck just below, never inside a machine, wall or rock
  function restSpot(x0, y0, z0) {
    const cave = !!world.inCave?.(x0, y0, z0); let first = null;
    for (let r = 0; r < 9; r += 0.5) for (let a = 0; a < (r ? 12 : 1); a++) {
      const x = x0 + Math.cos(a * 0.5236) * r, z = z0 + Math.sin(a * 0.5236) * r; let y = world.groundAt(x, cave ? y0 : world.heightAt(x, z), z);
      if (!cave) for (const b of builds.values()) if (isRoom(b)) { const [lx, lz] = toLocal(b, x, z), h = rsize(b).size / 2; if (Math.abs(lx) < h && Math.abs(lz) < h) y = Math.max(y, b.y); }
      if (!cave) for (const c of colliders(x, z, 1)) if (c.kind !== 'ramp' && within(c, x, z, 0)) { const t = topOf(c); if (t > y && t < y0 + 0.6 && t > y0 - 1.2) y = t; }
      first ||= { x, y, z }; if (cave ? world.freeAt(x, y + 0.4, z) && Math.abs(y - y0) < 4 : !solidSpot(x, y, z)) return { x, y, z };
    }
    return first;
  }
  // after building or removing, crates nearby move onto whatever is there now
  function settle(x, z, r) { for (const d of drops) if (Math.abs(d.x - x) < r && Math.abs(d.z - z) < r) Object.assign(d, restSpot(d.x, d.y, d.z)); }

  // --- rooms ---
  const def = b => BUILD[b.key], isRoom = b => !!def(b)?.room;
  const rsize = b => b.key === 'lander' ? LANDER : POD;
  const rectOf = b => { const s = def(b).size; return { x: b.x, z: b.z, w: s.w, d: s.d, ry: b.ry }; };
  let sideCache = new Map();
  function podSides(id) {
    let r = sideCache.get(id); if (r) return r;
    const b = builds.get(id); if (!b || !isRoom(b)) return null;
    r = [0, 1, 2, 3].map(i => ({ type: 'wall', id: null }));
    if (b.key === 'lander') r[0] = { type: 'door', id: null };
    else for (let i = 0; i < 4; i++) {
      const [nx, nz] = toWorld(b, SX[i] * POD.size, SZ[i] * POD.size);
      for (const o of builds.values()) {
        if (o !== b && isRoom(o) && o.key !== 'lander' && Math.abs(o.y - b.y) < 0.05 && Math.hypot(o.x - nx, o.z - nz) < 0.4) { r[i] = { type: 'open', id: o.id }; break; }
        if (def(o).wall && o.pod === b.id && o.side === i) r[i] = { type: o.key, id: o.id };
      }
    }
    sideCache.set(id, r); return r;
  }
  // sloped step from a doorway to the ground: {x,z centre, ry, w, len, y0 (top), y1 (bottom)}
  function doorRamps(id) {
    const b = builds.get(id), out = [], S4 = podSides(id); if (!S4) return out;
    if (b._ramps && b._rampV === version) return b._ramps;
    for (let i = 0; i < 4; i++) if (S4[i].type === 'door') {
      const h = rsize(b).size / 2; let len = 1.2, y1 = b.y;
      for (let k = 0; k < 5; k++) { const [ex, ez] = toWorld(b, SX[i] * (h + len), SZ[i] * (h + len)); y1 = world.heightAt(ex, ez); len = clamp((b.y - y1) * 1.7, 1.2, 7); }
      const [x, z] = toWorld(b, SX[i] * (h + len / 2), SZ[i] * (h + len / 2));
      out.push({ x, z, ry: b.ry + i * Math.PI / 2, w: POD.doorW + 0.5, len, y0: b.y, y1: Math.min(y1, b.y), side: i });
    }
    b._ramps = out; b._rampV = version; return out;
  }
  function roomAt(x, y, z, pad = 0) { for (const b of builds.values()) if (isRoom(b)) { const h = rsize(b).size / 2 + pad; if (y < b.y - 0.6 || y > b.y + rsize(b).h + 0.3) continue; const [lx, lz] = toLocal(b, x, z); if (Math.abs(lx) <= h && Math.abs(lz) <= h) return b; } return null; }
  const cluster = id => { const seen = new Set([id]), q = [id]; while (q.length) for (const s of podSides(q.pop()) || []) if (s.type === 'open' && !seen.has(s.id)) { seen.add(s.id); q.push(s.id); } return [...seen]; };
  const hasDoor = id => cluster(id).some(p => podSides(p).some(s => s.type === 'door'));
  function touch() { version++; sideCache.clear(); dirty = true; colCache = new Map(); }
  function autoDoor(id) {
    if (hasDoor(id)) return;
    let best = null; for (const p of cluster(id)) { const b = builds.get(p); podSides(p).forEach((s, i) => { if (s.type !== 'wall') return; const [x, z] = toWorld(b, SX[i] * (POD.size / 2 + 1.5), SZ[i] * (POD.size / 2 + 1.5)); const d = Math.hypot(x - S.player.x, z - S.player.z) + Math.abs(world.heightAt(x, z) - b.y) * 6 + (blocked({ x, z, w: 1.4, d: 1.4, ry: b.ry }, b.y, b.y + 2, 0) ? 100 : 0) + (doorFit(b, i) ? 60 : 0); if (!best || d < best.d) best = { d, p, i }; }); }
    if (best) addWall('door', best.p, best.i, true); touch();
  }
  function addWall(key, pod, side, free) { const b = builds.get(pod), [x, z] = toWorld(b, SX[side] * POD.size / 2, SZ[side] * POD.size / 2); const o = { id: 'b' + nextId++, key, x, y: b.y + (key === 'window' ? 0.8 : 0), z, ry: b.ry + side * Math.PI / 2, on: true, pod, side }; if (free) o.free = true; builds.set(o.id, o); touch(); return o; }

  // --- collision shapes ---
  let colCache = new Map(); const wreckCols = new Map();
  function wreckBoxes(w) {
    let a = wreckCols.get(w.id); if (a && a.cut === cut.size) return a;
    a = []; a.cut = cut.size; const base = { x: w.x, z: w.z, ry: w.rot || 0 };
    (w.parts || []).forEach((p, i) => {
      if (p.solid === false || cut.has(w.id + ':' + i)) return; const [x, z] = toWorld(base, p.x, p.z), ry = base.ry + (p.ry || 0);
      a.push({ kind: 'box', x, y: w.y + p.y, z, w: p.w, h: p.h, d: p.d, ry, id: w.id + ':' + i });
    });
    wreckCols.set(w.id, a); return a;
  }
  function buildCols(b) {
    let a = colCache.get(b.id); if (a) return a; a = []; const d = def(b);
    if (d.wall) { colCache.set(b.id, a); return a; }
    if (isRoom(b)) {
      const R = rsize(b), h = R.size / 2, t = POD.wall, sides = podSides(b.id);
      const box = (lx, ly, lz, w, hh, dd, ry = 0) => { const [x, z] = toWorld(b, lx, lz); a.push({ kind: 'box', x, y: b.y + ly, z, w, h: hh, d: dd, ry: b.ry + ry, build: b.id }); };
      box(0, -1, 0, R.size, 2, R.size); a[0].floor = true; box(0, R.h + 0.1, 0, R.size, 0.3, R.size);
      for (let i = 0; i < 4; i++) {
        const s = sides[i].type, ry = i * Math.PI / 2, o = h - t / 2, L = R.size - 0.02; if (s === 'open') continue;
        if (s === 'door') { const sw = (L - POD.doorW) / 2, off = (POD.doorW + sw) / 2, tx = SZ[i], tz = -SX[i]; for (const q of [-1, 1]) box(SX[i] * o + tx * off * q, R.h / 2, SZ[i] * o + tz * off * q, sw, R.h, t, ry); box(SX[i] * o, (POD.doorH + R.h) / 2, SZ[i] * o, POD.doorW, R.h - POD.doorH, t, ry); }
        else box(SX[i] * o, R.h / 2, SZ[i] * o, L, R.h, t, ry);
      }
      for (const r of doorRamps(b.id)) a.push({ kind: 'ramp', x: r.x, z: r.z, w: r.w, d: r.len + 0.3, ry: r.ry + Math.PI, y0: r.y1 - 0.05, yHi: r.y0, skirt: true, build: b.id });
    } else if (b.key === 'pad') a.push({ kind: 'box', x: b.x, y: b.y + 0.05, z: b.z, w: 7, h: 0.7, d: 7, ry: b.ry, build: b.id });
    else if (d.size.w < 0.9 && d.size.d < 0.9) a.push({ kind: 'cyl', x: b.x, z: b.z, r: Math.max(0.12, d.size.w * 0.35), y0: b.y - 1, y1: b.y + d.size.h, build: b.id });
    else if (b.key === 'turbine') a.push({ kind: 'cyl', x: b.x, z: b.z, r: 0.35, y0: b.y - 1, y1: b.y + d.size.h, build: b.id });
    else a.push({ kind: 'box', x: b.x, y: b.y + d.size.h / 2 - 0.5, z: b.z, w: d.size.w * 0.92, h: d.size.h + 1, d: d.size.d * 0.92, ry: b.ry, build: b.id });
    colCache.set(b.id, a); return a;
  }
  // near shapes: {kind:'box',x,y,z (centre),w,h,d,ry} {kind:'cyl',x,z,r,y0,y1} {kind:'ramp',x,z,w,d,ry,y0 (at local -z edge),yHi (at local +z edge)}
  function colliders(x, z, r) {
    const out = [];
    for (const b of builds.values()) if (Math.abs(b.x - x) < r + 12 && Math.abs(b.z - z) < r + 12) for (const c of buildCols(b)) out.push(c);
    nearRock(x, z, r + maxRock, (o, d2) => { if (o.legs) { for (const l of o.legs) if (Math.hypot(l.x - x, l.z - z) < r + l.r) { const y = world.heightAt(l.x, l.z); out.push({ kind: 'cyl', x: l.x, z: l.z, r: l.r, y0: y - 6, y1: y + (o.h || 20) * 0.8, rock: o }); } return; }
      const R = o.r ?? o.s; if (!(R > 0) || o.solid === false) return; if (d2 < (r + R) ** 2) { const y = o.y ?? world.heightAt(o.x, o.z); out.push({ kind: 'cyl', x: o.x, z: o.z, r: R, y0: y - 4, y1: y + (o.h ?? (o.s || R) * 0.8), rock: o }); } });
    for (const t of api.trees) if (Math.abs(t.x - x) < r + 1 && Math.abs(t.z - z) < r + 1) out.push(t);
    for (const w of world.wrecks || []) { const R = w.r || 45; if (Math.abs(w.x - x) < r + R && Math.abs(w.z - z) < r + R) for (const c of wreckBoxes(w)) { const q = (c.w + c.d) / 2 + r; if (Math.abs(c.x - x) < q && Math.abs(c.z - z) < q) out.push(c); } }
    return out;
  }
  // why a door on this side could not be walked through, or ''
  function doorFit(b, i) {
    const h = POD.size / 2, at = k => world.heightAt(...toWorld(b, SX[i] * (h + k), SZ[i] * (h + k))); let len = 1.2, y1 = b.y; for (let k = 0; k < 5; k++) { y1 = at(len); len = clamp((b.y - y1) * 1.7, 1.2, 7); }
    return b.y - y1 > 4.2 ? 'The ground drops away here' : at(1.2) > b.y + 1.1 ? 'The ground is too high for a door' : '';
  }

  // --- placing ---
  function canPlace(key, x, y, z, ry = 0) {
    const d = BUILD[key], R = (ok, reason, o) => ({ ok, reason: reason || '', x, y, z, ry, ...o });
    if (!d || d.hidden) return R(false, 'Unknown design');
    if (![x, y, z, ry].every(Number.isFinite) || Math.abs(x) > 2040 || Math.abs(z) > 2040 || (world.clampPos && Math.hypot(world.clampPos(x, z)[0] - x, world.clampPos(x, z)[1] - z) > 0.01)) return R(false, 'Out of bounds');
    if (!S.unlocked.has(key)) return R(false, 'Not unlocked yet');
    const afford = canAfford(key), money = o => afford ? R(true, '', o) : R(false, 'Need more materials', { ...o, short: true });
    if (d.wall) {
      let best = null;
      for (const b of builds.values()) if (isRoom(b) && b.key !== 'lander' && Math.hypot(b.x - x, b.z - z) < 7 && Math.abs(b.y - y) < 4) podSides(b.id).forEach((s, i) => { const [wx, wz] = toWorld(b, SX[i] * 3, SZ[i] * 3), q = Math.hypot(wx - x, wz - z); if (!best || q < best.q) best = { q, b, i, s, wx, wz }; });
      if (!best || best.q > 3.6) return R(false, 'Aim at a pod wall');
      const o = { x: best.wx, z: best.wz, y: best.b.y + (key === 'window' ? 0.8 : 0), ry: best.b.ry + best.i * Math.PI / 2, pod: best.b.id, side: best.i };
      if (best.s.type === 'open') return R(false, 'This side joins another pod', o); if (best.s.type !== 'wall') return R(false, 'Something is already there', o);
      if (key === 'door') { const why = doorFit(best.b, best.i); if (why) return R(false, why, o); }
      return money(o);
    }
    if (d.room) {
      let best = null;
      for (const b of builds.values()) if (isRoom(b) && b.key !== 'lander' && Math.hypot(b.x - x, b.z - z) < 11) for (let i = 0; i < 4; i++) { const [nx, nz] = toWorld(b, SX[i] * 6, SZ[i] * 6), q = Math.hypot(nx - x, nz - z); if (q < 4.6 && podSides(b.id)[i].type !== 'open' && (!best || q < best.q)) best = { q, x: nx, z: nz, y: b.y, ry: b.ry }; }
      if (best) { x = best.x; z = best.z; ry = best.ry; }
      let hi = -1e9, lo = 1e9; const rc = { x, z, w: 6, d: 6, ry };
      for (let i = -3; i <= 3; i += 1.5) for (let j = -3; j <= 3; j += 1.5) { const h = world.heightAt(...toWorld(rc, i, j)); hi = Math.max(hi, h); lo = Math.min(lo, h); }
      y = best ? best.y : hi + 0.45; const o = { x, y, z, ry, snapped: !!best };
      if (hi > y - 0.05) return R(false, 'The ground is too high here', o); if (y - lo > 3.4) return R(false, 'Too steep', o);
      if (y < world.waterLevel(S.waterFrac) + 0.2) return R(false, 'Too wet here', o);
      for (let i = -3; i <= 3; i += 1) for (let j = -3; j <= 3; j += 1) if (world.caveOpen?.(...toWorld(rc, i, j), 1)) return R(false, 'Too close to the cave mouth', o);
      const why = blocked(rc, y - 0.4, y + 3.2, best ? 0.02 : 0.1, true); if (why) return R(false, why, o);
      if (inRect(rc, S.player.x, S.player.z) && Math.abs(S.player.y - y) < 4) return R(false, 'Step back a little', o);
      return money({ ...o, warn: y < world.seaMax ? 'A lake may reach this spot one day' : '' });
    }
    const rc = { x, z, w: d.size.w, d: d.size.d, ry }, rm = roomAt(x, y + 0.3, z);
    if (rm) {
      if (d.indoor === 'no') return R(false, 'Goes outside'); if (rm.key === 'lander') return R(false, 'No room in the Escape Pod');
      y = rm.y; const small = { ...rc, w: rc.w * 0.94, d: rc.d * 0.94 };
      for (const [cx, cz] of corners(small)) { const q = roomAt(cx, y + 0.3, cz, -0.18) || (roomAt(cx, y + 0.3, cz) && openEdge(cx, y, cz)); if (!q) return R(false, 'Too close to the wall', { y }); }
      for (const p of cluster(rm.id)) { const b = builds.get(p); for (const [i, s] of podSides(p).entries()) if (s.type === 'door') { const [dx, dz] = toWorld(b, SX[i] * 2.4, SZ[i] * 2.4); if (overlap(small, { x: dx, z: dz, w: 1.2, d: 1.2, ry: b.ry })) return R(false, 'Keep the door clear', { y }); } }
      for (const b of builds.values()) if (!isRoom(b) && !def(b).wall && Math.abs(b.y - y) < 2.5 && overlap(small, rectOf(b))) return R(false, 'Something is in the way', { y });
      if (circleRect(small, S.player.x, S.player.z, 0.4) && Math.abs(S.player.y - y) < 1.5) return R(false, 'Step back a little', { y });
      return money({ y });
    }
    if (d.indoor === 'only') return R(false, 'Goes inside a pod');
    for (let q = Math.ceil(rc.w / 1.2), v = Math.ceil(rc.d / 1.2), i = 0; i <= q; i++) for (let j = 0; j <= v; j++) if (world.caveOpen?.(...toWorld(rc, (i / q - .5) * rc.w, (j / v - .5) * rc.d), 1)) return R(false, 'Too close to the cave mouth');
    let hi = -1e9, lo = 1e9, sum = 0; for (const [i, j] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = world.heightAt(...toWorld(rc, i * rc.w / 2, j * rc.d / 2)); hi = Math.max(hi, h); lo = Math.min(lo, h); sum += h; }
    y = sum / 9; const o = { y };
    if (hi - lo > 0.7 + 0.45 * Math.max(rc.w, rc.d)) return R(false, 'Too steep', o); if (y < world.waterLevel(S.waterFrac) - 0.3) return R(false, 'Too wet here', o);
    const why = blocked(rc, y - 0.5, y + d.size.h, 0.1); if (why) return R(false, why, o);
    if (circleRect(rc, S.player.x, S.player.z, 0.4) && Math.abs(S.player.y - y) < 2.5) return R(false, 'Step back a little', o);
    return money(o);
  }
  const inRect = (rc, x, z) => { const [a, b] = toLocal(rc, x, z); return Math.abs(a) < rc.w / 2 + 0.4 && Math.abs(b) < rc.d / 2 + 0.4; };
  function openEdge(x, y, z) { let n = 0; for (const b of builds.values()) if (isRoom(b) && Math.abs(b.y - y) < 0.1) { const [lx, lz] = toLocal(b, x, z); if (Math.abs(lx) <= 3 && Math.abs(lz) <= 3) { const S4 = podSides(b.id); const bad = (lx > 2.8 && S4[1].type !== 'open') || (lx < -2.8 && S4[3].type !== 'open') || (lz > 2.8 && S4[0].type !== 'open') || (lz < -2.8 && S4[2].type !== 'open'); if (!bad) n++; } } return n > 0; }
  function blocked(rc, y0, y1, shrink, room) {
    const s = { ...rc, w: rc.w - shrink, d: rc.d - shrink };
    for (const b of builds.values()) {
      if (def(b).wall) continue; if (overlap(s, rectOf(b))) return 'Something is in the way';
      if (isRoom(b)) for (const r of doorRamps(b.id)) { const L = Math.min(r.len, 1.6), k = (r.len - L) / 2, c = { x: r.x - Math.sin(r.ry) * k, z: r.z - Math.cos(r.ry) * k, w: r.w, d: L, ry: r.ry }; if (!overlap(s, c)) continue; const [jx, jz] = toWorld(b, SX[r.side] * 6, SZ[r.side] * 6); if (!(room && b.key !== 'lander' && Math.hypot(jx - rc.x, jz - rc.z) < 0.4)) return 'Keep the door clear'; }
    }
    let hit = ''; const rad = Math.hypot(rc.w, rc.d) / 2;
    nearRock(rc.x, rc.z, rad + maxRock, o => { const R = o.r ?? o.s; if ((R > 0 && o.solid !== false && circleRect(s, o.x, o.z, R)) || (o.legs || []).some(l => circleRect(s, l.x, l.z, l.r))) hit = 'A boulder is in the way'; }); if (hit) return hit;
    for (const w of world.wrecks || []) if (Math.hypot(w.x - rc.x, w.z - rc.z) < (w.r || 45) + rad) for (const c of wreckBoxes(w)) if (overlap(s, c) && (c.kind === 'ramp' || c.y - c.h / 2 < y1)) return 'The wreck is in the way';
    for (const c of crates.values()) if (!opened.has(c.id) && !c.wreck && !c.cave && circleRect(s, c.x, c.z, 0.7)) return 'A crate is in the way';
    return '';
  }
  function place(key, x, y, z, ry) {
    const c = canPlace(key, x, y, z, ry); if (!c.ok) return c;
    const d = BUILD[key]; spend(d.cost); let id;
    if (d.wall) id = addWall(key, c.pod, c.side).id;
    else {
      const b = { id: 'b' + nextId++, key, x: c.x, y: c.y, z: c.z, ry: c.ry, on: true }; if (d.store) b.store = []; if (d.makes || d.mines) b.timer = 0; id = b.id;
      builds.set(id, b); touch(); nearPick(c.x, c.z, 6, p => { if (!p.cave && !taken.has(p.id) && circleRect(rectOf(b), p.x, p.z, 0.3)) { take(p); if (ITEMS[p.type]) give(p.type, 1); } });
      if (d.room) autoDoor(id); settle(c.x, c.z, 8);
    }
    recompute(); orders.placed(key); if (S.pin === key) S.pin = ''; emit('placed', { id, key }); return { ...c, id };
  }
  function remove(id) {
    const b = builds.get(id); if (!b) return { ok: false, reason: 'Nothing there' }; const d = def(b); if (d.hidden) return { ok: false, reason: 'You may need this' };
    const items = []; const put = (k, n) => { if (n > 0) items.push({ key: k, n }); };
    if (d.room) {
      for (const o of builds.values()) if (o !== b && !isRoom(o) && !def(o).wall && Math.abs(o.y - b.y) < 0.3 && overlap(rectOf(o), rectOf(b))) return { ok: false, reason: 'Empty the pod first' };
      const nb = podSides(id).filter(s => s.type === 'open').map(s => s.id);
      for (const o of [...builds.values()]) if (o.pod === id) { builds.delete(o.id); if (!o.free) for (const k in def(o).cost) put(k, def(o).cost[k]); }
      builds.delete(id); touch(); for (const n of nb) autoDoor(n);
    } else if (b.key === 'door') { builds.delete(id); touch(); if (!hasDoor(b.pod)) { builds.set(id, b); touch(); return { ok: false, reason: 'The pod needs a door' }; } }
    else { builds.delete(id); touch(); }
    if (!b.free) for (const k in d.cost) put(k, d.cost[k]); for (const s of b.store || []) put(s.key, s.n);
    const left = []; for (const s of items) { const n = add(S.inv, S.invMax, s.key, s.n); if (n) left.push({ key: s.key, n }); }
    spill(left); settle(b.x, b.z, 8); recompute(); emit('removed', { id, key: b.key }); return { ok: true, reason: left.length ? 'Bag full: the rest is in a crate at your feet' : '' };
  }
  function toggle(id) { const b = builds.get(id); if (!b) return false; b.on = !b.on; recompute(); return b.on; }

  // --- economy ---
  // the multiplier your upgrades give one family: a track, 'power', 'mine' or 'air'
  const techMult = f => { let m = 1; for (const k in S.tech) { const q = TECH[k]?.gain || {}; m += (q[f] || 0) + (f in S.tracks ? q.all || 0 : 0); } return m; };
  function recompute() {
    dirty = false; let made = 0, used = 0; const r = { heat: 0, pressure: 0, oxygen: 0, biomass: 0 }, boosters = [];
    for (const b of builds.values()) { const p = def(b).power || 0; if (!b.on) continue; if (p > 0) made += p; else used -= p; if (def(b).boost) boosters.push(b); }
    made *= techMult('power'); const ratio = used > 0 ? Math.min(1, made / used) : 1; hubOn = false;
    for (const b of builds.values()) {
      const d = def(b); b.mult = 1; if (!b.on) continue; if (d.hub && ratio > 0.5) hubOn = true;
      if (boosters.some(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) <= def(o).range)) b.mult = 1 + def(boosters[0]).boost;
      if (d.makes) { const rm = roomAt(b.x, b.y + 0.3, b.z); if (rm && rm.key === 'glasspod') b.mult *= 2; }
      for (const k in d.rates) r[k] += d.rates[k] * b.mult * (b.old || 1);
    }
    for (const s in SATS) if (SATS[s].track) r[SATS[s].track] *= 1 + (S.sats[s] || 0);
    let t = 0; const study = 1 + SURVEY.gain * (S.surveys || 0); for (const k of TK) { r[k] *= ratio * study * techMult(k); t += r[k] * TRACKS[k].weight; }
    S.rates = r; S.txRate = t; S.power = { made, used, ratio };
  }
  // what one machine really gives right now, after power, boosters, satellites and surveys
  function output(id) { const b = builds.get(id), d = b && def(b); if (!d) return null; const rates = {}, sat = t => { let m = 1; for (const s in SATS) if (SATS[s].track === t) m += S.sats[s] || 0; return m; }; for (const k in d.rates) rates[k] = b.on ? d.rates[k] * (b.mult || 1) * (b.old || 1) * sat(k) * S.power.ratio * (1 + SURVEY.gain * (S.surveys || 0)) * techMult(k) : 0; return { on: b.on, rates, kw: (d.power || 0) * (d.power > 0 ? techMult('power') : 1), ratio: S.power.ratio, boosted: b.mult > 1, full: !!b.full }; }
  const canAfford = key => hasAll((BUILD[key] || RECIPES[key] || {}).cost || { none: 1 });
  function unlock(key, track) { if (S.unlocked.has(key)) return; S.unlocked.add(key); adviceT = -9; emit('unlock', { key, track }); }
  const ladder = []; for (const T of [BUILD, RECIPES]) for (const k in T) { const u = T[k].unlock; if (u.track === 'start') S.unlocked.add(k); else if (u.track in S.tracks || u.track === 'tx') ladder.push({ key: k, u }); }
  const trackVal = t => t === 'tx' ? S.tx : S.tracks[t];
  // what the next stage still lacks on one track: {track, need, have} or null
  function stageNeed() { const n = STAGES[S.stage + 1]?.need; for (const t in n) if (S.tracks[t] < n[t]) return { track: t, need: n[t], have: S.tracks[t] }; return null; }
  function checkProgress() {
    for (const l of ladder) if (!S.unlocked.has(l.key) && trackVal(l.u.track) >= l.u.at) unlock(l.key, l.u.track);
    while (S.stage < STAGES.length - 1 && S.tx >= STAGES[S.stage + 1].tx && !stageNeed()) { S.stage++; adviceT = -9; emit('stage', { stage: S.stage }); if (S.stage === STAGES.length - 1 && !S.won) { S.won = true; emit('won'); } }
    const a = STAGES[S.stage].tx, b = STAGES[S.stage + 1]?.tx; const sn = stageNeed(); S.stageProgress = b ? clamp(Math.min((S.tx - a) / (b - a), sn ? 0.5 + 0.49 * sn.have / sn.need : 1), 0, 1) : 1;
  }
  function nextUnlocks() {
    const out = []; for (const t of [...TK, 'tx']) { let best = null, prev = 0; for (const l of ladder) if (l.u.track === t) { if (S.unlocked.has(l.key)) prev = Math.max(prev, l.u.at); else if (!best || l.u.at < best.u.at) best = l; } if (best) out.push({ track: t, key: best.key, name: nameOf(best.key), at: best.u.at, progress: clamp((trackVal(t) - prev) / (best.u.at - prev || 1), 0, 1), eta: Math.max(0, best.u.at - trackVal(t)) / ((t === 'tx' ? S.txRate : S.rates[t]) || 1e-9) }); } return out;
  }

  function nearStation(st) { for (const b of builds.values()) if (b.key === st && Math.hypot(b.x - S.player.x, b.z - S.player.z) < 9) return b; return null; }
  function applyGear() { S.vitals.o2Max = GEAR.tank.tiers[S.gear.tank].o2; S.invMax = GEAR.bag.tiers[S.gear.bag].slots; }
  function craftable(key) {
    const r = RECIPES[key]; if (!r) return 'Unknown'; if (!S.unlocked.has(key)) return 'Not unlocked yet';
    if (r.gear) { if (S.gear[r.gear] >= r.tier) return 'You already have this'; if (S.gear[r.gear] < r.tier - 1) return 'Make ' + GEAR[r.gear].tiers[r.tier - 1].name + ' first'; }
    if (r.tech && S.tech[key]) return 'You already have this';
    if (r.launch && (S.sats[r.launch] || 0) >= SATS[r.launch].max) return 'Enough of these in orbit'; return '';
  }
  function craft(key, stationId) {
    const r = RECIPES[key], why = craftable(key), no = reason => ({ ok: false, reason }); if (why) return no(why);
    const st = r.station === 'hand' ? null : (stationId && builds.get(stationId)?.key === r.station && Math.hypot(builds.get(stationId).x - S.player.x, builds.get(stationId).z - S.player.z) < 12 ? builds.get(stationId) : nearStation(r.station));
    if (r.station !== 'hand' && !st) return no('Stand at a ' + BUILD[r.station].name);
    if (!hasAll(r.cost)) return no('Need more materials'); spend(r.cost); adviceT = -9;
    if (r.gear) { S.gear[r.gear] = r.tier; applyGear(); if (r.gear === 'tank') S.vitals.o2 = S.vitals.o2Max; }
    else if (r.tech) { S.tech[key] = 1; recompute(); }
    else if (r.launch) { S.sats[r.launch] = (S.sats[r.launch] || 0) + 1; emit('launch', { key: r.launch, x: st.x, y: st.y, z: st.z, id: st.id }); if (SATS[r.launch].meteor) meteors(st.x, st.z, 14); recompute(); }
    else give(r.out.key, r.out.n);
    if (S.pin === key) S.pin = ''; emit('craft', { key, gear: r.gear || null, tech: !!r.tech }); return { ok: true, reason: '' };
  }
  function meteors(x, z, n) {
    setWeather('meteor', 45); const T = S.stage < 3 ? ['iron', 'titanium', 'cobalt', 'aluminium', 'sulfur'] : S.stage < 6 ? ['aluminium', 'sulfur', 'iridium', 'uranium', 'cobalt'] : ['iridium', 'uranium', 'osmium', 'zeolite'];
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 22 + Math.random() * 60; let mx = x + Math.cos(a) * r, mz = z + Math.sin(a) * r; if (world.clampPos) [mx, mz] = world.clampPos(mx, mz); spill([{ key: T[Math.random() * T.length | 0], n: 2 + (Math.random() * 3 | 0) }], mx, mz, { meteor: true }, world.heightAt(mx, mz)); }
    emit('meteors', { x, z, n });
  }
  function setWeather(w, len) { wLeft = len; if (S.weather !== w) { S.weather = w; emit('weather', { weather: w }); } }
  function nextWeather() {
    if (S.weather !== 'clear') return setWeather('clear', 120 + Math.random() * 180); const q = Math.random();
    if (q < 0.16 && S.stage >= 1) return meteors(S.player.x, S.player.z, 5);
    if (S.stage < 4) return q < 0.6 ? setWeather('dust', 50 + Math.random() * 50) : (wLeft = 90);
    setWeather(q < 0.72 ? 'rain' : 'storm', 70 + Math.random() * 90);
  }

  // from Rain on, now and then an old probe comes down within a walk of you: a reason to go out in the long middle
  function probe() {
    S.probeT = S.time + 420 + Math.random() * 180; if (drops.some(d => d.probe)) return; const P = S.player;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.283, r = 170 + Math.random() * 170, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (Math.abs(x) > 1900 || Math.abs(z) > 1900) continue;
      const y = world.heightAt(x, z), flat = [[3, 0], [-3, 0], [0, 3], [0, -3]].every(([i, j]) => Math.abs(world.heightAt(x + i, z + j) - y) < 1.6);
      if (!flat || y < world.waterLevel(S.waterFrac) + 0.5 || world.caveOpen?.(x, z, 4) || colliders(x, z, 2).length) continue;
      const items = rollLoot({ tier: 2, probe: true }), d = spill(items, x, z, { probe: true }); d.y = y; emit('probe', { x, z, where: where(d) }); return;
    }
  }
  const take = p => { taken.add(p.id); takenAt.set(p.id, S.time); };
  function rollLoot(c) {
    const T = LOOT[clamp(Math.max(c.tier, S.stage >= 9 ? 4 : S.stage >= 6 ? 3 : S.stage >= 4 ? 2 : 1), 1, 4)], out = []; if (chipCrates.has(c.id) || c.probe && Math.random() < 0.6) out.push({ key: 'chip', n: 1 });
    const n = 2 + (Math.random() * 2 | 0) + (c.tier > 2 ? 1 : 0), pool = T.slice(); for (let i = 0; i < n && pool.length; i++) { let w = Math.random() * pool.reduce((a, q) => a + q[3], 0), j = 0; while ((w -= pool[j][3]) > 0) j++; const [k, a, b] = pool.splice(j, 1)[0]; out.push({ key: k, n: a + (Math.random() * (b - a + 1) | 0) }); }
    // if chips went missing (an old save, say), the next crates make up for it, so every design stays within reach
    if (!chipCrates.has(c.id)) { let have = countAll('chip'); for (const d of drops) have += cnt(d.items, 'chip'); for (const id of chipCrates) if (!opened.has(id)) have++; if (CHIPS.filter(k => !S.unlocked.has(k)).length > have) out.unshift({ key: 'chip', n: 1 }); }
    return out;
  }
  function decode() {
    if (!count('chip')) return { ok: false, reason: 'No chips. Search wrecks and crates.' };
    const k = CHIPS.find(c => !S.unlocked.has(c)); if (!k) { if (S.surveys >= SURVEY.max) return { ok: false, reason: 'Nothing left to learn from chips' }; spend({ chip: 1 }); S.surveys++; recompute(); emit('survey', { n: S.surveys }); return { ok: true, reason: '', survey: S.surveys }; }
    spend({ chip: 1 }); S.chipsUsed++; emit('chip', { key: k }); unlock(k, 'chip'); return { ok: true, reason: '', key: k };
  }
  function interact(t) {
    const no = reason => ({ ok: false, reason }), P = S.player; if (!t) return no('');
    const far = (o, r = 7) => Math.hypot(o.x - P.x, o.z - P.z) > r;
    if (t.kind === 'pickup') {
      const p = pickupById.get(t.id); if (!p || taken.has(p.id)) return no('Gone'); if (far(p)) return no('Too far'); if (busy > 0) return { ok: false, reason: '', busy: true };
      if (!room(p.type)) return no('Bag full'); take(p); add(S.inv, S.invMax, p.type, 1); busy = GEAR.pick.tiers[S.gear.pick].time; emit('pickup', { key: p.type, n: 1, id: p.id, x: p.x, y: p.y, z: p.z }); return { ok: true, reason: '', key: p.type };
    }
    if (t.kind === 'crate') {
      const c = crates.get(t.id); if (!c || opened.has(c.id)) return no('Empty'); if (far(c)) return no('Too far'); opened.add(c.id); adviceT = -9;
      const items = rollLoot(c); for (const s of items) give(s.key, s.n); emit('crate', { items, id: c.id }); orders.opened(c.id); return { ok: true, reason: '', items };
    }
    if (t.kind === 'drop') {
      const i = drops.findIndex(d => d.id === t.id); if (i < 0) return no('Gone'); const d = drops[i]; if (far(d)) return no('Too far'); const left = []; let got = 0;
      for (const s of d.items) { const n = add(S.inv, S.invMax, s.key, s.n); if (s.n - n) { got++; emit('pickup', { key: s.key, n: s.n - n }); } if (n) left.push({ key: s.key, n }); } d.items = left; if (!left.length) drops.splice(i, 1); return got ? { ok: true, reason: left.length ? 'Bag full' : '' } : no('Bag full');
    }
    if (t.kind === 'species') return orders.scan(t.key);
    if (t.kind === 'water') { if (S.stage < 5) return no(''); if (S.vitals.water > 98) return no('Not thirsty'); S.vitals.water = Math.min(100, S.vitals.water + 35); emit('drink'); return { ok: true, reason: '' }; }
    if (t.kind === 'wreckpart') {
      if (!S.gear.cutter) return no('Needs a Plasma Cutter'); if (cut.has(t.id)) return no('Gone'); const [wid, pi] = splitPart(t.id), w = (world.wrecks || []).find(q => String(q.id) === wid), p = w?.parts[pi]; if (!p || p.tag !== 'prop') return no('Too strong to cut');
      if (busy > 0) return { ok: false, reason: '', busy: true }; cut.add(t.id); busy = 0.8; let q = Math.random() * 10, j = 0; while ((q -= CUT_YIELD[j][1]) > 0) j++; const k = CUT_YIELD[j][0], n = k === 'alloy' ? 1 : 2; give(k, n); emit('cut', { id: t.id }); emit('pickup', { key: k, n }); return { ok: true, reason: '' };
    }
    if (t.kind === 'build') {
      const b = builds.get(t.id); if (!b) return no(''); if (far(b, 9)) return no('Too far'); const d = def(b);
      if (orders.serviced(b.id)) return { ok: true, reason: '' };
      if (d.makes) { if (!b.store.length) return no('Not ready yet'); let got = 0; for (const s of [...b.store]) { const n = add(S.inv, S.invMax, s.key, s.n); if (s.n > n) { emit('pickup', { key: s.key, n: s.n - n }); got++; } if (n) s.n = n; else b.store.splice(b.store.indexOf(s), 1); } return got ? { ok: true, reason: '' } : no('Bag full'); }
      if (b.key === 'decoder') return { ok: true, reason: '', open: 'decoder', id: b.id }; if (b.store) return { ok: true, reason: '', open: 'storage', id: b.id };
      if (['bench', 'biolab', 'pad'].includes(b.key)) return { ok: true, reason: '', open: 'station', id: b.id, station: b.key };
      if (b.key === 'bed') { if (S.day > 0.24 && S.day < 0.72) return no('Too bright to sleep'); S.day = 0.27; emit('sleep'); return { ok: true, reason: '' }; }
      if (b.key === 'gate') { const g = [...builds.values()].filter(q => q.key === 'gate' && q.on); if (g.length < 2) return no('Build a second Jump Gate'); if (S.power.ratio < 0.5) return no('Not enough power'); const o = g[(g.indexOf(b) + 1) % g.length]; const q = gateExit(o); if (!q) return no('Something blocks the other gate'); emit('teleport', { ...q, id: o.id }); return { ok: true, reason: '' }; }
      if (d.rates && Object.keys(d.rates).length || d.power) return { ok: true, reason: '', on: toggle(b.id) };
    }
    return no('');
  }
  // a clear spot beside a gate: in front if possible, on the same side of any wall
  function gateExit(o) {
    const rm = roomAt(o.x, o.y + 0.3, o.z);
    for (const r of [1.6, 1.2, 2.2, 3]) for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) {
      const [x, z] = toWorld(o, i * (r + (j ? 0 : 0.4)), j * r), q = roomAt(x, o.y + 0.3, z, rm ? -0.6 : 0.4); if (rm ? !q : q) continue;
      const y = rm ? rm.y : world.groundAt(x, world.heightAt(x, z), z); if (Math.abs(y - o.y) < 2 && !solidSpot(x, y, z, 0.38, 1.9)) return { x, y: y + 0.05, z };
    }
    return null;
  }
  const splitPart = id => { const i = id.lastIndexOf(':'); return [id.slice(0, i), +id.slice(i + 1)]; };
  function use(key) {
    const it = ITEMS[key]; if (!it || it.kind !== 'food') return { ok: false, reason: 'Cannot use that' }; if (!cnt(S.inv, key)) return { ok: false, reason: 'You have none' }; const v = S.vitals;
    if (it.o2 ? v.o2 >= v.o2Max - 1 : (!it.food || v.food > 97) && (!it.water || v.water > 97)) return { ok: false, reason: 'Not needed yet' };
    sub(S.inv, key, 1); if (it.o2) v.o2 = Math.min(v.o2Max, v.o2 + it.o2); if (it.food) v.food = Math.min(100, v.food + it.food); if (it.water) v.water = Math.min(100, v.water + it.water); lowMark = {}; adviceT = -9; emit(it.food ? 'eat' : 'drink', { key }); return { ok: true, reason: '' };
  }
  const part = (n, all) => Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), all) : all;
  function drop(i, n) { const s = S.inv[i]; if (!s) return { ok: false, reason: '' }; n = part(n, s.n); s.n -= n; if (!s.n) S.inv.splice(i, 1); const P = S.player, a = P.yaw || 0; let q = 0; while (q < 1.35) { const x = P.x - Math.sin(a) * (q + 0.15), z = P.z - Math.cos(a) * (q + 0.15); if (solidSpot(x, P.y, z, 0.15, 1) || (S.inCave && !world.freeAt(x, P.y + 0.6, z))) break; q += 0.15; }
    spill([{ key: s.key, n }], P.x - Math.sin(a) * q, P.z - Math.cos(a) * q); return { ok: true, reason: '' }; }
  // from {id:'bag'|buildId, i} to {id}: moves one slot. moveAll moves everything (or only kinds the target already holds).
  const invOf = id => id === 'bag' ? [S.inv, S.invMax] : [builds.get(id)?.store, def(builds.get(id) || {})?.store || 0];
  function move(from, to, n) { const [a] = invOf(from.id), [b, bm] = invOf(to.id), s = a?.[from.i]; if (!s || !b || a === b) return { ok: false, reason: '' }; n = part(n, s.n); const left = add(b, bm, s.key, n); if (left === n) return { ok: false, reason: 'Full' }; s.n -= n - left; if (!s.n) a.splice(from.i, 1); return { ok: true, reason: left ? 'Full' : '' }; }
  function moveAll(from, to, matching) { const [a] = invOf(from.id), [b] = invOf(to.id); if (!a || !b || a === b) return { ok: false, reason: '' }; const keys = matching && new Set(b.map(s => s.key)); let ok = false; for (let i = a.length - 1; i >= 0; i--) if (!keys || keys.has(a[i].key)) if (move({ id: from.id, i }, to).ok) ok = true; return { ok, reason: ok ? '' : !a.length ? 'Nothing to move' : keys && !a.some(s => keys.has(s.key)) ? 'Nothing matches' : 'No room left' }; }

  // one key to empty the pack at base: each thing goes to a store in reach that already holds its kind. Food and drink stay with you.
  function stow() {
    let n = 0; const to = new Set(), a = S.inv.reduce((q, s) => q + s.n, 0), near = [...builds.values()].filter(b => b.store && !def(b).makes && !def(b).mines && (hubOn || Math.hypot(b.x - S.player.x, b.z - S.player.z) < REACH)); if (!near.length) return { ok: false, reason: 'No storage in reach' };
    for (let i = S.inv.length - 1; i >= 0; i--) { const s = S.inv[i]; if (!s || ITEMS[s.key]?.kind === 'food') continue; for (const b of near) if (cnt(b.store, s.key)) { const left = add(b.store, def(b).store, s.key, s.n); if (left < s.n) { n += s.n - left; to.add(b.id); s.n = left; } if (!left) { S.inv.splice(i, 1); break; } } }
    return n ? { ok: true, reason: '', n, stores: to.size } : { ok: false, reason: a ? 'No store in reach holds these yet, or it is full' : 'Nothing to store' };
  }

  // --- advice: what to do now ---
  // expand a cost into missing raw minerals and the crafts on the way
  function plan(cost) {
    const have = {}, get = k => have[k] ?? (have[k] = countAll(k)), missing = {}, crafts = []; let locked = false, lacks = '';
    const need = (k, n, depth) => { const u = Math.min(get(k), n); have[k] -= u; n -= u; if (n <= 0) return; const r = RECIPES[k]; if (!r || depth > 6) { missing[k] = (missing[k] || 0) + n; if (!MINERALS.includes(k)) locked = true; return; } if (!S.unlocked.has(k)) { locked = true; missing[k] = (missing[k] || 0) + n; return; } for (const q in r.cost) need(q, r.cost[q] * n, depth + 1); for (let i = 0; i < n; i++) crafts.push(k); if (r.station !== 'hand' && !have1(r.station)) lacks = r.station; };
    for (const k in cost) need(k, cost[k], 0); let effort = 0; let trip = 0; for (const k in missing) { effort += (EFFORT[k] || 30) * missing[k]; if (EFFORT[k]) trip = Math.max(trip, farOf(k) - 150); } effort += trip / 30; return { missing, crafts, locked, effort, lacks };
  }
  let farT = -9, farM = {}; const farOf = k => { if (Math.abs(S.time - farT) > 5) { farT = S.time; farM = {}; } return farM[k] ??= Math.min(1200, nearest(k)?.dist ?? 0); };
  const have1 = key => { for (const b of builds.values()) if (b.key === key) return true; return false; };
  const have = key => { for (const b of builds.values()) if (b.key === key) return true; return false; };
  const num = key => { let n = 0; for (const b of builds.values()) if (b.key === key) n++; return n; };
  function nearest(type, x = S.player.x, z = S.player.z) { let best = null, bd = 1e18; for (const p of byType[type] || []) if (!p.cave && !taken.has(p.id)) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } } return best && { id: best.id, x: best.x, z: best.z, dist: Math.sqrt(bd) }; }
  function nearestCrate(x = S.player.x, z = S.player.z) { let best = null, bd = 1e18; for (const c of crates.values()) if (!c.cave && !opened.has(c.id)) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd) { bd = d; best = c; } } return best && { ...best, dist: Math.sqrt(bd) }; }
  function computeAdvice() {
    const V = S.vitals, ok = k => S.unlocked.has(k), mk = (act, key, x) => ({ act, key, missing: {}, crafts: [], ...x }), P = (act, key, cost) => {
      const p = plan(cost); if (p.locked) return null; const own = act === 'build' ? 'hand' : RECIPES[key].station, st = p.lacks || (own !== 'hand' && !have1(own) ? own : '');
      if (st) return ok(st) ? P('build', st, BUILD[st].cost) : null;   // the workbench or lab comes first
      return mk(act, key, p); };
    if (V.water < 28) { if (cnt(S.inv, 'water')) return mk('use', 'water'); for (const b of builds.values()) if (b.key === 'dew' && b.store.length) return mk('harvest', 'dew', { id: b.id }); return P('craft', 'water', RECIPES.water.cost); }
    if (V.food < 28) { for (const f of ['gourd', 'beans', 'ration']) if (cnt(S.inv, f)) return mk('use', f); for (const b of builds.values()) if (def(b).makes && b.key !== 'dew' && b.store.length) return mk('harvest', b.key, { id: b.id }); for (const f of ['gourd', 'beans', 'ration']) if (count(f)) return mk('fetch', f); }
    for (const k of ['turbine', 'drill1', 'bench', ...(ok('heater1') ? ['heater1'] : []), 'pod']) if (!have(k) && !(k === 'pod' && have('glasspod'))) return P('build', k, BUILD[k].cost);
    for (const g of ['tank1', 'bag1']) if (!craftable(g)) { const p = P('craft', g, RECIPES[g].cost); if (p) return p; }
    if (CHIPS.some(c => !ok(c)) || S.surveys < SURVEY.max) { if (count('chip') && have('decoder')) return mk('decode', 'chip'); if (count('chip') && ok('decoder')) return P('build', 'decoder', BUILD.decoder.cost); }
    let spare = 0; for (const b of builds.values()) if (b.store && !def(b).makes && !def(b).mines) spare += def(b).store - b.store.length;
    if (spare < 5) { const p = (ok('locker2') && P('build', 'locker2', BUILD.locker2.cost)) || P('build', 'locker', BUILD.locker.cost); if (p) return p; }
    // comfort and gear
    const cand = [], put = (p, score) => { if (p) cand.push({ ...p, score: score / (4 + p.effort) }); };
    const scale = S.txRate + 0.5;
    for (const k in RECIPES) { const r = RECIPES[k]; if (r.gear && !craftable(k) && !(r.gear === 'torch' && r.tier === 2)) put(P('craft', k, r.cost), ({ tank: 40, bag: 30, boots: 16, pick: 8, jet: 8, torch: 5, cutter: 3 })[r.gear] * 1.1); else if (r.tech && !craftable(k)) put(P('craft', k, r.cost), 60); }
    for (const [k, v] of [['planter', V.food < 60 ? 14 : 7], ['biolab', 14], ['decoder', 6], ['dew', 6], ['locker', 4], ['hub', 20], ['pad', 16], ['planter2', 5], ['locker2', 6]]) if (ok(k) && !have(k)) put(P('build', k, BUILD[k].cost), v);
    const free = S.power.made - S.power.used, bestPow = ['fusion', 'reactor2', 'reactor1', 'solar2', 'solar1', 'turbine'].filter(ok);
    const mult = t => 1 + (S.sats[{ heat: 'sat_mirror', pressure: 'sat_shield', oxygen: 'sat_algae', biomass: 'sat_seed' }[t]] || 0);
    const nu = {}; for (const n of nextUnlocks()) nu[n.track] = n;
    const sn = stageNeed(), lag = sn && S.tx > 0.5 * STAGES[S.stage + 1].tx ? sn.track : '';
    let powerWant = 0, bestM = null;
    for (const k in BUILD) {
      const d = BUILD[k]; if (!ok(k)) continue; const R = Object.keys(d.rates);
      if (R.length) { const p = P('build', k, d.cost); if (!p) continue; let sc = 0; for (const t of R) { const q = d.rates[t] * mult(t) * S.power.ratio, behind = t === lag ? 8 : nu[t] ? clamp(nu[t].eta / 240, 0.4, 4) : 0.7; sc += 16 * behind * q / (S.rates[t] + q + 1e-6) + 12 * q * TRACKS[t].weight / scale; } sc = Math.min(sc, 60); if (lag && d.rates[lag]) sc = Math.max(sc, 10 + 110 * Math.min(1, d.rates[lag] * mult(lag) * 240 / Math.max(1, sn.need - sn.have)));   // a track that holds the next stage back: big machines first
        put(p, sc); if (!bestM || sc / (4 + p.effort) > bestM.s) bestM = { s: sc / (4 + p.effort), k, p }; }
    }
    if (bestM && free + (BUILD[bestM.k].power || 0) < 0) powerWant = -(BUILD[bestM.k].power) - free;
    for (const k of ['miner2', 'miner1']) if (ok(k) && num(k) < (k === 'miner1' ? 2 : 3)) { put(P('build', k, BUILD[k].cost), 20); break; }
    if (have('pad')) for (const k in SATS) if (SATS[k].track && !craftable(k)) { const t = SATS[k].track, p = P('launch', k, RECIPES[k].cost); put(p, Math.min(70, 110 * S.rates[t] / mult(t) * TRACKS[t].weight / scale)); }
    const cr = nearestCrate(), chipsLeft = CHIPS.some(c => !ok(c));
    if (cr) { const walk = cr.dist / 5, reach = V.o2Max * 5 * 0.42; if (cr.dist < reach || S.stage >= 10) put(mk('explore', 'crate', { effort: walk / 6, target: cr }), chipsLeft ? 9 : 4); }
    cand.sort((a, b) => b.score - a.score); let top = cand[0];
    if (stick) { const s = cand.find(c => c.act === stick.act && c.key === stick.key); if (s && s.score > top.score * 0.5) top = s; }
    if (top && (powerWant > 0 && top.act === 'build' && (BUILD[top.key].power || 0) < 0) && free + BUILD[top.key].power < 0) { for (const k of bestPow) { const p = P('build', k, BUILD[k].cost); if (!p) continue; const q = p.effort / BUILD[k].power; if (!top.pw || q < top.pw.q) top = { ...top, pw: { q, p } }; } if (top.pw) return top.pw.p; }
    if (S.power.ratio < 0.97) { let b = null; for (const k of bestPow) { const p = P('build', k, BUILD[k].cost); if (p && (!b || p.effort / BUILD[k].power < b.q)) b = { q: p.effort / BUILD[k].power, p }; } if (b) return b.p; }
    stick = top ? { act: top.act, key: top.key } : null;
    return top || (cr ? mk('explore', 'crate', { target: cr }) : P('build', 'turbine', BUILD.turbine.cost));
  }
  function advise() { if (S.time - adviceT > 2 || !advice) { adviceT = S.time; advice = computeAdvice() || { act: 'explore', key: 'crate', missing: {}, crafts: [], target: nearestCrate() }; } return advice; }
  function where(o) { const dx = o.x - S.player.x, dz = o.z - S.player.z, a = Math.atan2(dx, -dz); const D = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a / (Math.PI / 4) + 8) % 8]; const d = Math.hypot(dx, dz); return (d < 15 ? 'right beside you' : Math.round(d / 10) * 10 + ' m ' + D); }
  const roomNear = (o, r) => { for (const b of builds.values()) if (isRoom(b) && Math.hypot(b.x - o.x, b.z - o.z) < r) return true; return false; };
  const an = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
  function hint() {
    const V = S.vitals, inside = isIndoors(S.player.x, S.player.y + 1, S.player.z); if (V.o2 < V.o2Max * 0.25 && !inside && S.stage < 10) return 'Air is low. Get back inside a pod.';
    const a = advise(), nm = nameOf(a.key), what = a.act === 'craft' ? nm : a.act === 'launch' ? 'the ' + nm : an(nm);
    if (a.act === 'use') return `Use ${an(nm)} from your bag.`; if (a.act === 'fetch') return `Take ${an(nm)} from storage and eat it.`; if (a.act === 'harvest') return `Collect from your ${nm}.`;
    if (a.act === 'decode') return 'Read your Blueprint Chip at the Decoder.'; if (a.act === 'explore') return a.target ? `Search for a crate ${where(a.target)}.` : 'Look around. The planet is yours.';
    const m = Object.keys(a.missing);
    if (m.length) { let best = null; for (const k of m) { const n = nearest(k); if (n && (!best || n.dist < best.dist)) best = { ...n, k }; } const list = m.slice(0, 3).map(k => `${a.missing[k]} ${nameOf(k)}`).join(', '); 
      if (best && S.stage < 10 && best.dist * 2.3 > V.o2Max * 6 && !roomNear(best, V.o2Max * 2)) return `${nameOf(best.k)} for ${what} is ${where(best)}, too far for one tank. Carry iron and titanium and build a Living Pod on the way.`;
      return best ? `For ${what} you need ${list}. ${nameOf(best.k)}: ${where(best)}.` : `Find ${list} for ${what}.`; }
    const rc = (BUILD[a.key] || RECIPES[a.key]).cost; if (!a.crafts.length && !hasAll(rc)) return `You have the parts for ${what}. Fetch them from your storage.`;
    if (a.act === 'build' && !a.crafts.length) return `Build ${what}${BUILD[a.key].indoor === 'only' ? ' inside a pod' : ''}.`;
    const c = a.crafts[0]; if (c && !hasAll(RECIPES[c].cost)) { const k = Object.keys(RECIPES[c].cost).find(q => count(q) < RECIPES[c].cost[q]); return `Fetch ${nameOf(k)} from your storage to make ${nameOf(c)}.`; }
    if (c) return `Make ${nameOf(c)} at a ${BUILD[RECIPES[c].station]?.name || 'bench'} for ${what}.`;
    return a.act === 'launch' ? `Launch ${what} from your Launch Pad.` : `Make ${what}${RECIPES[a.key].station === 'hand' ? '' : ' at a ' + BUILD[RECIPES[a.key].station].name}.`;
  }

  // --- time ---
  const isIndoors = (x, y, z) => !!roomAt(x, y, z);
  function spawnPoint() { let best = null, bd = 1e18; for (const b of builds.values()) if (isRoom(b)) { const d = Math.hypot(b.x - S.player.x, b.z - S.player.z); if (d < bd) { bd = d; best = b; } } if (!best) return { x: world.start.x, y: world.heightAt(world.start.x, world.start.z), z: world.start.z };
    let q = null; for (const [i, j] of [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [1.8, 1.8], [-1.8, 1.8], [1.8, -1.8], [-1.8, -1.8]]) { const [x, z] = toWorld(best, i, j); let ok = true; for (const o of builds.values()) if (!isRoom(o) && !def(o).wall && Math.abs(o.y - best.y) < 2 && circleRect(rectOf(o), x, z, 0.45)) ok = false; if (ok) { q = { x, z }; break; } } q ||= { x: best.x, z: best.z }; return { x: q.x, y: best.y, z: q.z }; }
  function faint() {
    const P = S.player, items = S.inv.filter(s => ITEMS[s.key]?.kind === 'mineral'); S.inv = S.inv.filter(s => ITEMS[s.key]?.kind !== 'mineral'); if (items.length) spill(items, P.x, P.z, { bag: true }); const s = spawnPoint(); const lost = items.length > 0;
    S.vitals.o2 = S.vitals.o2Max; S.vitals.food = Math.max(S.vitals.food, 45); S.vitals.water = Math.max(S.vitals.water, 45); P.x = s.x; P.y = s.y; P.z = s.z; adviceT = -9; emit('faint', { ...s, lost }); emit('teleport', s);
  }
  function vitals(dt) {
    const V = S.vitals, P = S.player, inside = isIndoors(P.x, P.y + 0.8, P.z), sub = P.y + 1.6 < world.waterLevel(S.waterFrac) && S.waterFrac > 0 && !inside && !S.inCave; S.indoors = inside;
    const leafy = S.inCave && world.airPlant?.(P.x, P.y, P.z); if (!!leafy !== !!S.leafy) { S.leafy = !!leafy; emit('leafy', { on: S.leafy }); }
    if (inside || leafy) V.o2 = Math.min(V.o2Max, V.o2 + V.o2Max * dt / 2.5);
    else if (S.stage >= 10 && !sub && !S.inCave) V.o2 = Math.min(V.o2Max, V.o2 + V.o2Max * dt / 5);
    else V.o2 -= dt / techMult('air') * (1 - 0.35 * S.airFrac) * (V.food <= 0 || V.water <= 0 ? 1.6 : 1);
    V.food = Math.max(0, V.food - dt * 100 / (VITALS.foodMin * 60)); V.water = Math.max(0, V.water - dt * 100 / (VITALS.waterMin * 60));
    for (const [k, v, at] of [['o2', V.o2 / V.o2Max * 100, 28], ['food', V.food, 20], ['water', V.water, 20]]) { if (v < at && !lowMark[k]) { lowMark[k] = true; emit('low', { vital: k }); } else if (v > at + 15) lowMark[k] = false; }
    if (V.o2 <= 0) faint();
  }
  function machines(dt) {
    for (const b of builds.values()) {
      const d = def(b); if (!b.on || !(d.makes || d.mines)) continue; const every = d.makes ? d.makes.every : d.mines; b.timer = (b.timer || 0) + dt * S.power.ratio * (b.mult || 1) * (d.mines ? techMult('mine') : 1);
      while (b.timer >= every) {
        const key = d.makes ? d.makes.key : mineType(b); let left = key ? add(b.store, d.makes ? 1 : d.store, key, d.makes && cnt(b.store, key) >= d.store ? 0 : 1) : 1;
        if (d.makes && cnt(b.store, d.makes.key) >= d.store) { b.timer = 0; b.full = true; break; }
        if (left && hubOn && d.mines) for (const o of builds.values()) if (o !== b && o.store && !def(o).makes && !def(o).mines && !(left = add(o.store, def(o).store, key, 1))) break;
        if (left) { b.timer = every; b.full = true; break; } b.full = false; b.timer -= every;
      }
    }
  }
  function mineType(b) { const o = world.ore(b.x, b.z) || {}; let t = 0; for (const k in o) t += o[k]; if (!(t > 0)) return 'iron'; let q = Math.random() * t; for (const k in o) if ((q -= o[k]) <= 0) return k; return 'iron'; }
  function step(dt) {
    if (!(dt > 0)) return; dt = Math.min(dt, 5); if (dirty) recompute();
    S.time += dt; S.day = (S.day + dt / DAY) % 1; busy = Math.max(0, busy - dt);
    S.tx = 0; const shift = S.bonusT > S.time ? 1 + SHIFT.gain : 1; for (const k of TK) { S.tracks[k] += S.rates[k] * shift * dt; S.tx += S.tracks[k] * TRACKS[k].weight; }
    vitals(dt); acc += dt;
    if (acc >= 0.25) {
      checkProgress(); machines(acc); orders.step(); if (S.way && !S.inCave && Math.hypot(S.way.x - S.player.x, S.way.z - S.player.z) < 9) S.way = null; if ((wLeft -= acc) <= 0) nextWeather(); if (S.stage >= 4) { if (!S.probeT) S.probeT = S.time + 90; else if (S.time > S.probeT && !S.inCave) probe(); }
      const s = S.stage + S.stageProgress, ap = (k, t) => { S[k] += clamp(t - S[k], -acc / 60, acc / 60); };
      ap('waterFrac', smooth((s - 4.7) / 3.6)); ap('plantFrac', smooth((s - 5.8) / 3.4)); ap('treeFrac', smooth((s - 7.8) / 2.8)); ap('airFrac', clamp(s / 10, 0, 1));
      if (takenAt.size) { const it = [...takenAt.keys()]; for (let n = 0; n < 40; n++) { const id = it[regrowI++ % it.length], p = pickupById.get(id); if (!p) { takenAt.delete(id); continue; } if (S.time - takenAt.get(id) > REGROW && Math.hypot(p.x - S.player.x, p.z - S.player.z) > 90) { let clear = true; if (!p.cave) for (const b of builds.values()) if (Math.abs(b.x - p.x) < 6 && Math.abs(b.z - p.z) < 6) { clear = false; break; } if (clear) { taken.delete(id); takenAt.delete(id); emit('regrow', { id }); } } } }
      acc = 0;
    }
  }
  function serialize() {
    const { rates, power, unlocked, ...s } = S; if (!s.order) delete s.order; if (!s.way) delete s.way; return JSON.parse(JSON.stringify({ v: 1, seed: world.seed, s: { ...s, unlocked: [...unlocked] }, builds: [...builds.values()].map(({ _ramps, _rampV, mult, full, ...b }) => b), taken: [...takenAt].map(([a, b]) => [a, Math.round(b)]), opened: [...opened], cut: [...cut], drops, nextId, wLeft }));
  }
  const orders = createOrders({ S, world, builds, BUILD, ITEMS, RECIPES, count, spend, give, emit, crates, opened, rnd: () => Math.random() });
  // --- start / load ---
  if (saved) {
    const s = tidy(saved); for (const k in S) if (s[k] !== undefined && k !== 'unlocked' && k !== 'rates' && k !== 'power') S[k] = (S[k] && typeof S[k] === 'object' && !Array.isArray(S[k])) ? { ...S[k], ...s[k] } : s[k];
    for (const k of s.unlocked || []) if (BUILD[k] || RECIPES[k]) S.unlocked.add(k); for (const b of saved.builds) builds.set(b.id, b);
    for (const [id, t] of saved.taken) if (pickupById.has(id)) { taken.add(id); takenAt.set(id, clamp(t, 0, S.time)); } for (const o of saved.opened) opened.add(o); for (const o of saved.cut) cut.add(o); drops.push(...saved.drops); nextId = saved.nextId; wLeft = saved.wLeft;
  } else for (const [k, n] of START_ITEMS) add(S.inv, 12, k, n);
  if (!builds.has('lander')) {
    const st = world.start, ry = (st.yaw || 0) + Math.PI, rc = { x: st.x, z: st.z, w: 4.4, d: 4.4, ry }; let hi = -1e9; for (let i = -2.2; i <= 2.2; i += 1.1) for (let j = -2.2; j <= 2.2; j += 1.1) hi = Math.max(hi, world.heightAt(...toWorld(rc, i, j)));
    builds.set('lander', { id: 'lander', key: 'lander', x: st.x, y: hi + 0.3, z: st.z, ry, on: true, store: [] }); if (!saved) S.player.y = hi + 0.3; nearPick(st.x, st.z, 5, p => { if (circleRect(rc, p.x, p.z, 0.4)) take(p); });
  }
  applyGear(); touch(); recompute(); checkProgress();
  if (saved) S.vitals.o2 = Math.min(S.vitals.o2, S.vitals.o2Max);

  const api = {
    state: S, builds, taken, opened, cut, drops, crates, world, step, canPlace, place, remove, toggle, interact: t => { const r = interact(t); if (r.open) api.openId = r.id; return r; }, craft, craftable, use, drop, move, moveAll, stow, output, stores: () => sources().length - 1, canAfford, count, nextUnlocks, hint, advise, plan, stageNeed, countAll, nearest, nearestCrate,
    isIndoors, colliders, podSides, doorRamps, roomAt, decode, spawnPoint, faint, meteors, nearPickups: (x, z, r) => { const a = []; nearPick(x, z, r, p => { if (!taken.has(p.id)) a.push(p); }); return a; }, pickupById, room, nameOf,
    get version() { return version; }, get hubOn() { return hubOn; }, on: (ev, f) => { (subs[ev] ||= new Set()).add(f); return () => subs[ev].delete(f); }, serialize, openId: null, orders, flora: [], fauna: [], trees: [],   // trunks near the player, filled by the renderer
    toggleTorch() { S.torchOn = !S.torchOn; return S.torchOn && S.gear.torch > 0; },
  };
  if (saved) for (const d of drops) Object.assign(d, restSpot(d.x, d.y, d.z));   // frees crates that older versions left under floors
  return api;

  // Makes any save safe to load, whatever is missing, broken or from another version. Changes `saved` in place, returns its clean state.
  function tidy(sv) {
    const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, arr = a => Array.isArray(a) ? a : [], N = (v, d, a = -1e18, b = 1e18) => Number.isFinite(v) ? clamp(v, a, b) : d;
    const items = l => arr(l).filter(q => q && own(ITEMS, q.key) && Number.isFinite(q.n) && q.n >= 1).map(q => ({ key: q.key, n: Math.floor(q.n) }));
    const s = obj(sv.s), o = {}, t = obj(s.tracks), v = obj(s.vitals), g = obj(s.gear), L = STAGES.length - 1;
    o.time = N(s.time, 0, 0); o.day = N(s.day, 0.3, 0, 1) % 1; o.tracks = {}; let sum = 0; for (const k of TK) sum += (o.tracks[k] = N(t[k], 0, 0)) * TRACKS[k].weight; o.tx = N(s.tx, sum, 0); o.pace = PACE; if (!(s.pace >= 2)) { const q = +paceGain(o.tx).toFixed(2); if (q > 1.05) for (const b of arr(sv.builds)) if (b && typeof b === 'object') b.old = q; for (const k of TK) o.tracks[k] = onto(k, o.tracks[k]); o.tx = onto('tx', o.tx); }   // planets from before the longer game
    o.stage = Math.floor(N(s.stage, 0, 0, L)); o.won = !!s.won || o.stage === L; o.chipsUsed = N(s.chipsUsed, 0, 0); o.torchOn = s.torchOn !== false; o.weather = ['clear', 'dust', 'rain', 'storm', 'meteor'].includes(s.weather) ? s.weather : 'clear';
    for (const k of ['stageProgress', 'waterFrac', 'plantFrac', 'treeFrac', 'airFrac']) o[k] = N(s[k], 0, 0, 1);
    o.tech = {}; for (const k in TECH) if (own(obj(s.tech), k)) o.tech[k] = 1; o.gear = {}; for (const k in S.gear) o.gear[k] = Math.floor(N(g[k], 0, 0, GEAR[k].tiers.length - 1)); o.sats = {}; for (const k in SATS) { const n = Math.floor(N(obj(s.sats)[k], 0, 0, SATS[k].max)); if (n) o.sats[k] = n; }
    Object.assign(o, orders.tidy(s));
    o.vitals = { o2: N(v.o2, 90, 0), water: N(v.water, 60, 0, 100), food: N(v.food, 60, 0, 100) }; o.inv = items(s.inv);
    if (Array.isArray(s.unlocked)) o.unlocked = s.unlocked.filter(k => own(BUILD, k) || own(RECIPES, k)); else o.unlocked = CHIPS.slice(0, o.chipsUsed);
    const p = obj(s.player), W = world.start; o.player = { x: p.x, y: p.y, z: p.z, yaw: N(p.yaw, 0), pitch: N(p.pitch, 0, -1.54, 1.54) }; for (const k in S) if (!(k in o) && typeof s[k] === typeof S[k] && typeof s[k] !== 'object' && (typeof s[k] !== 'number' || (Number.isFinite(s[k]) && s[k] >= 0))) o[k] = s[k];   // plain fields added later need no line here
    // builds: unknown designs, broken numbers, doors without a pod and repeated ids are left out or repaired
    let top = Math.max(N(sv.nextId, 1, 1, 1e12), 1); const ids = new Set(), used = new Set(), num = id => { const m = /^[bd](\d{1,12})$/.exec(id); if (m) top = Math.max(top, +m[1] + 1); }; for (const b of arr(sv.builds)) num(b?.id); for (const d of arr(sv.drops)) num(d?.id); top = Math.floor(top);
    const id = (q, c) => { let i = typeof q === 'string' && q ? q : c + top++; if (ids.has(i)) i = c + top++; ids.add(i); return i; }, B = [];
    for (const b of arr(sv.builds)) {
      if (!b || !own(BUILD, b.key) || ![b.x, b.y, b.z, b.ry].every(Number.isFinite) || Math.abs(b.x) > 2100 || Math.abs(b.z) > 2100 || Math.abs(b.y) > 2000 || (b.key === 'lander') !== (b.id === 'lander') || (b.key === 'lander' && ids.has('lander'))) continue;
      const d = BUILD[b.key], q = { ...b, id: id(b.id, 'b'), on: b.on !== false }; if (d.store) q.store = items(b.store); else delete q.store; if (d.makes || d.mines) q.timer = N(b.timer, 0, 0, 600); else delete q.timer; if (q.free !== true) delete q.free; if (q.old !== undefined) q.old = N(b.old, 1, 1, 200); B.push(q);
    }
    const pods = new Set(B.filter(b => BUILD[b.key].room && b.key !== 'lander').map(b => b.id)); sv.builds = B.filter(b => { if (!BUILD[b.key].wall) return true; const k = b.pod + ':' + b.side; if (!pods.has(b.pod) || ![0, 1, 2, 3].includes(b.side) || used.has(k)) return false; used.add(k); return true; });
    sv.drops = arr(sv.drops).filter(d => d && Number.isFinite(d.x) && Number.isFinite(d.z)).map(d => { const [x, z] = world.clampPos ? world.clampPos(d.x, d.z) : [d.x, d.z], q = { id: id(d.id, 'd'), x, y: N(d.y, world.heightAt(x, z), -2000, 2000), z, items: items(d.items) }; if (d.bag) q.bag = true; if (d.probe) q.probe = true; if (d.meteor) q.meteor = true; return q; }).filter(d => d.items.length);
    sv.taken = arr(sv.taken).filter(q => Array.isArray(q) && Number.isFinite(q[1])); sv.opened = arr(sv.opened).filter(q => typeof q === 'string'); sv.cut = arr(sv.cut).filter(q => typeof q === 'string'); sv.nextId = top; sv.wLeft = N(sv.wLeft, 100, 1, 400);
    const P = o.player, there = Number.isFinite(P.x) && Number.isFinite(P.z), h = there ? world.heightAt(P.x, P.z) : 0;   // lost in space or deep in the rock: wake up at the ship
    if (!there || !Number.isFinite(P.y) || Math.abs(P.x) > 2050 || Math.abs(P.z) > 2050 || P.y > h + 300 || (P.y < h - 3 && !world.inCave?.(P.x, P.y, P.z))) { const l = sv.builds.find(b => b.id === 'lander'); P.x = l ? l.x : W.x; P.z = l ? l.z : W.z; P.y = l ? l.y : world.heightAt(W.x, W.z) + 0.5; }
    return o;
  }
}
