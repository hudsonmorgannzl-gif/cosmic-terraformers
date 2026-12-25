// LONG THAW: ON FOOT - first person body: walking, jumping, jetpack, swimming, aiming. Runs in node.
// pos is the feet. The eye sits at pos.y + player.eye (eye dips and rises to smooth steps and crouching).
import { BUILD, GEAR, ITEMS } from './data.js';

const RAD = 0.34, TALL = 1.78, STEP = 0.55, GRAV = 13, JUMP = 5.6, SUB = 0.14;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = v => Number.isFinite(v) ? v : 0;
const loc = (c, x, z) => { const k = Math.cos(c.ry || 0), s = Math.sin(c.ry || 0), dx = x - c.x, dz = z - c.z; return [dx * k - dz * s, dx * s + dz * k]; };

export function createPlayer(world, game) {
  const S = game.state, pos = { x: S.player.x, y: S.player.y, z: S.player.z }, vel = { x: 0, y: 0, z: 0 };
  const good = { ...pos }; let stuck = 0, coyote = 0, buffer = 0, jumpHeld = false, dip = 0, stand = 1.7, cols = [], cx = 1e9, cz = 1e9, cv = -1, cAge = 9;
  const P = { pos, vel, yaw: S.player.yaw || 0, pitch: S.player.pitch || 0, eye: 1.7, radius: RAD, grounded: false, inWater: false, swimming: false, indoors: false, speed: 0, stride: 0, running: false, crouching: false, jet: { on: false, fuel: 1, max: 0 }, step, look, target, placeSpot, teleport };

  function near() { if (Math.abs(pos.x - cx) > 1.5 || Math.abs(pos.z - cz) > 1.5 || cv !== game.version || cAge > 1) { cols = game.colliders(pos.x, pos.z, 5); cx = pos.x; cz = pos.z; cv = game.version; cAge = 0; } return cols; }
  // height of the best surface at x,z that feet at y can stand on
  function support(x, y, z) {
    let best = world.groundAt(x, y, z), lim = y + STEP;
    for (const c of cols) {
      let t;
      if (c.kind === 'cyl') { if ((x - c.x) ** 2 + (z - c.z) ** 2 > (c.r + RAD * 0.5) ** 2) continue; t = c.y1; }
      else { const [lx, lz] = loc(c, x, z), pad = RAD * 0.6; if (Math.abs(lx) > c.w / 2 + pad || Math.abs(lz) > c.d / 2 + pad) continue; t = c.kind === 'ramp' ? c.y0 + (c.yHi - c.y0) * clamp(lz / c.d + 0.5, 0, 1) : c.y + c.h / 2; }
      if (t <= lim && t > best) best = t;
    }
    return best;
  }
  function solidAt(c, y) { if (c.kind === 'ramp') return false; const b = c.kind === 'cyl' ? c.y0 : c.y - c.h / 2, t = c.kind === 'cyl' ? c.y1 : c.y + c.h / 2; return t > y + STEP && b < y + TALL; }
  // push p out of walls and take the matching speed away
  function pushOut(p) {
    for (let k = 0; k < 4; k++) {
      let moved = false; const cp = world.cavePush(p.x, p.y, p.z, RAD + 0.12);
      if (cp) { p.x += cp[0]; p.z += cp[1]; const L = Math.hypot(cp[0], cp[1]) || 1, vn = (vel.x * cp[0] + vel.z * cp[1]) / L; if (vn < 0) { vel.x -= vn * cp[0] / L; vel.z -= vn * cp[1] / L; } if (L > 0.02) moved = true; }
      for (const c of cols) {
        if (!solidAt(c, p.y)) continue; let nx, nz, dep;
        if (c.kind === 'cyl') { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-6; dep = c.r + RAD - d; if (dep <= 0) continue; nx = dx / d; nz = dz / d; }
        else {
          const [lx, lz] = loc(c, p.x, p.z), hw = c.w / 2, hd = c.d / 2, qx = clamp(lx, -hw, hw), qz = clamp(lz, -hd, hd); let ax = lx - qx, az = lz - qz; const d = Math.hypot(ax, az);
          if (d >= RAD) continue; if (d > 1e-6) { ax /= d; az /= d; dep = RAD - d; } else { const ex = hw - Math.abs(lx), ez = hd - Math.abs(lz); if (ex < ez) { ax = lx < 0 ? -1 : 1; az = 0; dep = ex + RAD; } else { ax = 0; az = lz < 0 ? -1 : 1; dep = ez + RAD; } }
          const k2 = Math.cos(c.ry || 0), s2 = Math.sin(c.ry || 0); nx = ax * k2 + az * s2; nz = -ax * s2 + az * k2;
        }
        p.x += nx * (dep + 0.001); p.z += nz * (dep + 0.001); moved = true; const vn = vel.x * nx + vel.z * nz; if (vn < 0) { vel.x -= vn * nx; vel.z -= vn * nz; }
      }
      if (!moved) return;
    }
  }
  function free(p) {
    for (const c of cols) {
      if (!solidAt(c, p.y)) continue;
      if (c.kind === 'cyl') { if (Math.hypot(p.x - c.x, p.z - c.z) < c.r + RAD - 0.06) return false; }
      else { const [lx, lz] = loc(c, p.x, p.z); if (Math.hypot(lx - clamp(lx, -c.w / 2, c.w / 2), lz - clamp(lz, -c.d / 2, c.d / 2)) < RAD - 0.06) return false; }
    }
    return true;
  }
  function teleport(q) { pos.x = num(q.x); pos.z = num(q.z); pos.y = num(q.y); vel.x = vel.y = vel.z = 0; cx = 1e9; dip = 0; Object.assign(good, pos); stuck = 0; if (q.yaw !== undefined) P.yaw = q.yaw; sync(); }
  game.on('teleport', teleport);
  function unstick() { for (let r = 0.3; r < 9; r += 0.3) { cols = game.colliders(pos.x, pos.z, r + 3); for (let a = 0; a < 12; a++) { const p = { x: pos.x + Math.cos(a * 0.5236) * r, z: pos.z + Math.sin(a * 0.5236) * r, y: 0 }; p.y = support(p.x, pos.y + 0.4, p.z); if (Math.abs(p.y - pos.y) < 3 && free(p)) { Object.assign(pos, p); Object.assign(good, p); cx = 1e9; return true; } } } teleport(game.spawnPoint()); return false; }

  function step(dt, input) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1); const I = input || {}; if (![pos.x, pos.y, pos.z, vel.x, vel.y, vel.z].every(Number.isFinite)) teleport(Number.isFinite(good.x + good.y + good.z) ? good : game.spawnPoint());
    cAge += dt; near(); let f = clamp(num(I.fwd), -1, 1), r = clamp(num(I.right), -1, 1); const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), wl = S.waterFrac > 0 ? world.waterLevel(S.waterFrac) : -1e9, inside = game.isIndoors(pos.x, pos.y + 0.5, pos.z), depth = inside || S.inCave ? -1 : wl - pos.y;
    P.inWater = depth > 0.25; const swim = P.swimming = depth > 1.25; P.crouching = !!I.crouch && !swim; P.running = !!I.run && f > 0 && !P.crouching && !swim;
    const V = S.vitals, tired = V.food <= 0 || V.water <= 0 ? 0.7 : 1, boots = GEAR.boots.tiers[S.gear.boots].speed; let max = (swim ? 3.4 : P.crouching ? 2.4 : P.running ? 7 : 5) * tired * (swim ? 1 : boots); if (P.inWater && !swim) max *= 0.72;
    let wx = -sy * f + cy * r, wz = -cy * f - sy * r;   // wish direction
    // steep ground slows a climb but never stops it, so no hole can hold you
    if (P.grounded && l > 0.05 && !S.inCave) { const L = Math.hypot(wx, wz) || 1, h0 = world.heightAt(pos.x, pos.z); if (pos.y - h0 < 0.1) { const g = (world.heightAt(pos.x + wx / L * 0.7, pos.z + wz / L * 0.7) - h0) / 0.7; if (g > 0.35) max *= clamp(1 - (g - 0.35) * 0.62, 0.22, 1); } }
    const acc = 1 - Math.exp(-dt * (swim ? 4 : P.grounded ? (l > 0.05 ? 11 : 14) : l > 0.05 ? 3.2 : 0.4));
    vel.x += (wx * max - vel.x) * acc; vel.z += (wz * max - vel.z) * acc;
    // jump, jetpack, gravity
    const J = GEAR.jet.tiers[S.gear.jet], jump = !!I.jump; P.jet.max = J.fuel; if (jump && !jumpHeld) buffer = 0.13; jumpHeld = jump; buffer -= dt; coyote = P.grounded ? 0.12 : coyote - dt; P.jet.on = false;
    if (swim) {
      const up = (jump ? 1 : 0) - (I.crouch ? 1 : 0) + (f > 0 && Math.abs(P.pitch) > 0.35 ? Math.sin(P.pitch) * f : 0), float = clamp((depth - 1.42) * 2.2, -1.5, 0.9);
      const want = up ? up * 3 : float; vel.y += (want - vel.y) * (1 - Math.exp(-dt * 4)); if (jump && depth < 1.6) vel.y = Math.max(vel.y, 4.2);   // hop out at the shore
    } else {
      if (buffer > 0 && coyote > 0) { vel.y = JUMP; buffer = coyote = 0; P.grounded = false; }
      else if (J.fuel && (I.jet || jump) && !P.grounded && coyote <= 0 && vel.y < 2.5 + J.thrust * 0.15 && P.jet.fuel > 0) { P.jet.on = true; vel.y += J.thrust * dt; P.jet.fuel = Math.max(0, P.jet.fuel - dt / J.fuel); }
      vel.y = Math.max(vel.y - GRAV * dt, -38);
    }
    if (P.grounded || swim) P.jet.fuel = Math.min(1, P.jet.fuel + dt * 0.7);
    // move in small slices so nothing thin is skipped
    const dist = Math.hypot(vel.x, vel.y, vel.z) * dt, n = clamp(Math.ceil(dist / SUB), 1, 60), h = dt / n, wasGround = P.grounded; let g = false;
    for (let i = 0; i < n; i++) {
      const y0 = pos.y; pos.x += vel.x * h; pos.z += vel.z * h; pushOut(pos);
      const lim = world.clampPos ? world.clampPos(pos.x, pos.z) : [clamp(pos.x, -2030, 2030), clamp(pos.z, -2030, 2030)]; pos.x = lim[0]; pos.z = lim[1];
      let ny = pos.y + vel.y * h;
      if (vel.y > 0) for (const c of cols) {
        if (c.kind === 'ramp') continue; const b = c.kind === 'cyl' ? c.y0 : c.y - c.h / 2; if (b < y0 + TALL - 0.05 || b > ny + TALL) continue; let over;
        if (c.kind === 'cyl') over = Math.hypot(pos.x - c.x, pos.z - c.z) < c.r + RAD * 0.7; else { const [lx, lz] = loc(c, pos.x, pos.z); over = Math.abs(lx) < c.w / 2 + RAD * 0.7 && Math.abs(lz) < c.d / 2 + RAD * 0.7; }
        if (over) { ny = Math.min(ny, b - TALL); vel.y = 0; }
      }
      if (vel.y > 0 && !world.freeAt(pos.x, ny + TALL, pos.z)) { ny = Math.min(ny, y0); vel.y = 0; }
      const s = support(pos.x, y0, pos.z), falling = vel.y <= 0.01; g = false;
      if (ny <= s) { ny = s; if (falling) { g = true; vel.y = Math.max(vel.y, 0); } }
      else if (wasGround && falling && !swim && y0 - s < 0.5) { ny = s; g = true; vel.y = 0; }   // stay on the ground going downhill
      if (g && ny - y0 > 0.04) dip -= ny - y0; else if (g && wasGround && y0 - ny > 0.12) dip += y0 - ny; pos.y = ny;
      if (free(pos)) { good.x = pos.x; good.y = pos.y; good.z = pos.z; stuck = 0; }
else {   // wedged: keep only the up/down part of the move, else go back to the last clear spot
        pos.x = good.x; pos.z = good.z; vel.x *= 0.5; vel.z *= 0.5; pos.y = Math.max(ny, support(good.x, Math.max(y0, ny), good.z)); if (vel.y > 0) vel.y = 0;
        if (free(pos)) { good.y = pos.y; stuck = 0; } else { pos.y = Math.max(good.y, world.groundAt(good.x, good.y, good.z)); if ((stuck += h) > 0.4) { unstick(); stuck = 0; break; } }
      }
    }
    P.landed = g && !wasGround; P.grounded = g; P.speed = Math.hypot(vel.x, vel.z); if (g) P.stride += P.speed * dt;
    dip = clamp(dip * Math.exp(-dt * 11), -0.55, 0.55); stand += ((P.crouching ? 1.05 : 1.7) - stand) * (1 - Math.exp(-dt * 12)); P.eye = stand + dip; P.indoors = game.isIndoors(pos.x, pos.y + 0.5, pos.z); const cv0 = !!(P.cave = world.inCave(pos.x, pos.y, pos.z)); if (cv0 !== !!S.inCave) S.inCave = cv0; sync();
  }
  function sync() { const q = S.player; q.x = pos.x; q.y = pos.y; q.z = pos.z; q.yaw = P.yaw; q.pitch = P.pitch; }
  function look(dx, dy) { P.yaw = (P.yaw - num(dx)) % (Math.PI * 2); P.pitch = clamp(P.pitch - num(dy), -1.54, 1.54); }

  // --- aiming ---
  const ray = () => { const c = Math.cos(P.pitch); return { x: pos.x, y: pos.y + P.eye, z: pos.z, dx: -Math.sin(P.yaw) * c, dy: Math.sin(P.pitch), dz: -Math.cos(P.yaw) * c }; };
  function hitBox(R, c, y0, y1, w, d) {   // distance along the ray to an upright turned box, or Infinity
    const [ox, oz] = loc(c, R.x, R.z), k = Math.cos(c.ry || 0), s = Math.sin(c.ry || 0), dx = R.dx * k - R.dz * s, dz = R.dx * s + R.dz * k; let a = 0, b = 1e9;
    for (const [o, v, lo, hi] of [[ox, dx, -w / 2, w / 2], [oz, dz, -d / 2, d / 2], [R.y, R.dy, y0, y1]]) { if (Math.abs(v) < 1e-7) { if (o < lo || o > hi) return Infinity; continue; } let t0 = (lo - o) / v, t1 = (hi - o) / v; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); if (a > b) return Infinity; }
    return a;
  }
  function hitCyl(R, c) { const ox = R.x - c.x, oz = R.z - c.z, A = R.dx * R.dx + R.dz * R.dz, B = ox * R.dx + oz * R.dz, C = ox * ox + oz * oz - c.r * c.r, D = B * B - A * C; if (A < 1e-9 || D < 0) return Infinity; const t = (-B - Math.sqrt(D)) / A, y = R.y + R.dy * t; return t > 0 && y > c.y0 && y < c.y1 ? t : Infinity; }
  function hitGround(R, max) { for (let t = 0.2; t < max; t += 0.2) if (!world.freeAt(R.x + R.dx * t, R.y + R.dy * t, R.z + R.dz * t)) return t; return Infinity; }
  const VERB = { bench: 'Use', biolab: 'Use', pad: 'Use', decoder: 'Use', bed: 'Sleep', gate: 'Step through' };
  // structure:true marks pods, doors and windows (nothing to use, but they can be removed)
  function target(maxDist = 4) {
    const R = ray(); near(); let wall = maxDist, wallC = null, best = null, bs = 1e9;
    for (const c of cols) { if (c.kind === 'ramp') continue; const t = c.kind === 'cyl' ? hitCyl(R, c) : hitBox(R, c, c.y - c.h / 2, c.y + c.h / 2, c.w, c.d); if (t < wall) { wall = t; wallC = c; } }
    const gt = hitGround(R, maxDist);
    const point = (x, y, z, r, o) => { const vx = x - R.x, vy = y - R.y, vz = z - R.z, t = vx * R.dx + vy * R.dy + vz * R.dz; if (t < 0.1 || t > maxDist + 0.3 || t > wall + r + 0.35) return; const off = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - t * t)); if (off > r + 0.05 * t) return; const s = off / r + t * 0.12; if (s < bs) { bs = s; best = { ...o, x, y, z }; } };
    for (const p of game.nearPickups(pos.x, pos.z, maxDist + 0.6)) point(p.x, (p.y ?? world.heightAt(p.x, p.z)) + 0.18, p.z, 0.42, { kind: 'pickup', id: p.id, label: ITEMS[p.type]?.name || p.type, verb: 'Take', key: p.type });
    for (const d of game.drops) if (Math.abs(d.x - pos.x) < 6 && Math.abs(d.z - pos.z) < 6) point(d.x, d.y + 0.3, d.z, 0.6, { kind: 'drop', id: d.id, label: d.meteor ? 'Meteorite' : d.probe ? 'Fallen probe' : d.bag ? 'Your minerals' : 'Dropped crate', verb: 'Take' });
    for (const c of game.crates.values()) if (Math.abs(c.x - pos.x) < 6 && Math.abs(c.z - pos.z) < 6 && !game.opened.has(c.id)) point(c.x, c.y + 0.35, c.z, 0.7, { kind: 'crate', id: c.id, label: 'Crate', verb: 'Open' });
    if (best) return best;
    let bt = Math.min(maxDist + 0.01, gt + 0.3), bb = null, wallHit = null, wt = maxDist;
    for (const b of game.builds.values()) { if (Math.abs(b.x - pos.x) > 9 || Math.abs(b.z - pos.z) > 9) continue; const d = BUILD[b.key]; if (d.room) continue; const t = hitBox(R, b, b.y - (d.wall ? 0 : 0.2), b.y + d.size.h, d.size.w, Math.max(d.size.d, 0.3)); if (d.wall) { if (t < wt) { wt = t; wallHit = b; } } else if (t < bt && t < wall + 0.6) { bt = t; bb = b; } }
    const mk = (b, x) => { const d = BUILD[b.key]; let verb = VERB[b.key] || (d.power || Object.keys(d.rates).length ? (b.on ? 'Switch off' : 'Switch on') : ''), info = ''; if (d.makes) { const n = b.store.reduce((a, s) => a + s.n, 0); verb = n ? 'Collect' : ''; info = n ? n + ' ready' : Math.round(100 * (b.timer || 0) / d.makes.every) + '% ready'; } else if (b.store) verb = 'Open'; return { kind: 'build', id: b.id, key: b.key, label: d.name, verb, info, x: b.x, y: b.y + d.size.h / 2, z: b.z, ...x }; };
    if (bb) { const m = mk(bb), o = S.order; if (o?.type === 'service' && o.id === bb.id) m.verb = 'Tune up'; return m; }
    // life you have not logged yet: plants as upright posts, animals as balls
    if (!P.indoors && (game.flora.length || game.fauna.length)) { let st = 1e9, sp = null; for (const f of game.flora) { if (S.log[f.k]) continue; const t = hitCyl(R, { x: f.x, z: f.z, r: f.r, y0: f.y - .3, y1: f.y + f.h }); if (t < 7 && t < st && t < wall + 1.2) { st = t; sp = f; } } for (const f of game.fauna) { if (S.log[f.k]) continue; const vx = f.x - R.x, vy = f.y - R.y, vz = f.z - R.z, t = vx * R.dx + vy * R.dy + vz * R.dz; if (t < .2 || t > f.max || t >= st) continue; if (vx * vx + vy * vy + vz * vz - t * t < (f.r + .03 * t) ** 2) { st = t; sp = f; } } if (sp) return { kind: 'species', id: 'sp' + sp.k, key: sp.k, label: 'Unknown life', verb: 'Scan', x: sp.x, y: sp.y, z: sp.z }; }
    if (wallC?.id && S.gear.cutter) { const i = wallC.id.lastIndexOf(':'), w = world.wrecks.find(q => q.id === wallC.id.slice(0, i)), p = w?.parts[+wallC.id.slice(i + 1)]; if (p?.tag === 'prop') return { kind: 'wreckpart', id: wallC.id, label: 'Wreckage', verb: 'Cut', x: wallC.x, y: wallC.y, z: wallC.z }; }
    if (S.stage >= 5 && S.waterFrac > 0 && !P.indoors && R.dy < 0) { const wl = world.waterLevel(S.waterFrac), t = P.swimming ? 0.5 : (wl - R.y) / R.dy; if (t > 0 && t < maxDist && t < wall) { const x = R.x + R.dx * t, z = R.z + R.dz * t; if (world.heightAt(x, z) < wl) return { kind: 'water', id: 'water', label: 'Fresh water', verb: 'Drink', x, y: wl, z }; } }
    if (wallHit && wt <= wall + 0.4) return mk(wallHit, { verb: '', structure: true });
    if (wallC?.build === 'lander') return mk(game.builds.get('lander'));
    if (wallC?.build && BUILD[game.builds.get(wallC.build)?.key]?.room) return mk(game.builds.get(wallC.build), { verb: '', structure: true });
    return null;
  }
  function placeSpot(key, rot = 0) {
    if (S.inCave) return { ok: false, reason: 'There is no room to build down here', x: pos.x - Math.sin(P.yaw) * 3, y: pos.y, z: pos.z - Math.cos(P.yaw) * 3, ry: 0 };
    const d = BUILD[key], R = ray(); if (!d) return { ok: false, reason: 'Unknown', x: pos.x, y: pos.y, z: pos.z, ry: 0 }; const min = d.wall ? 0.6 : Math.max(d.size.w, d.size.d) / 2 + (d.room ? 1.7 : 0.8), max = Math.max(8, min + 3), rm = game.roomAt(pos.x, pos.y + 0.5, pos.z); let t = max;
    for (let q = 0.4; q < max; q += 0.15) { const x = R.x + R.dx * q, y = R.y + R.dy * q, z = R.z + R.dz * q, o = game.roomAt(x, pos.y + 0.5, z); if (y < (o ? o.y : world.heightAt(x, z)) || (d.wall && !!rm !== !!o)) { t = q; break; } }
    const c = Math.hypot(R.dx, R.dz) || 1e-6, D = clamp(t * c, d.wall ? 0.6 : Math.min(min, rm && !d.room ? 2 : min), max), x = pos.x - Math.sin(P.yaw) * D, z = pos.z - Math.cos(P.yaw) * D, o = game.roomAt(x, pos.y + 0.5, z);
    return game.canPlace(key, x, o ? o.y : d.wall ? pos.y : world.heightAt(x, z), z, P.yaw + rot);
  }
  sync(); return P;
}
