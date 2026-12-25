// World entry point: generates in a worker when it can, on the page (or in node) when it cannot.
// Extras beyond the brief: world.limit / clampPos(x,z) (invisible edge), landmarks[{name,kind,x,z,y,h}], paths[[x,z]..],
// wreck.r (footprint radius), rock.h (spire height), arch rocks have r 0 and legs[{x,z,r}] in world coords, span s along local x.
// Wreck parts: box centre + full size, local to wreck {x,y,z,rot} turned like three.js rotation.y; crate.y is its base.
import { addCaves } from './world-cave.js';
import { generate, fieldOf, oreAt, edgeDist, SIZE, N, HALF, SEA, LIMIT } from './world-gen.js';

function inWorker(seed, onProgress) {
  return new Promise((ok, no) => {
    if (typeof Worker === 'undefined' || typeof window === 'undefined') return no(new Error('no worker'));
    let w, t; const fail = e => { clearTimeout(t); try { w && w.terminate(); } catch {} no(e); };
    try { w = new Worker(new URL('./world-worker.js', import.meta.url), { type: 'module' }); } catch (e) { return no(e); }
    t = setTimeout(() => fail(new Error('worker silent')), 4000); w.onerror = e => { e.preventDefault && e.preventDefault(); fail(new Error('worker error')); };
    w.onmessage = ({ data: d }) => { if (d.ready) { clearTimeout(t); w.postMessage({ seed }); } else if (d.error) fail(new Error(d.error)); else if (d.done) { w.terminate(); ok(d.done); } else onProgress(d.p, d.label); };
  });
}
export async function generateWorld({ seed = 1, onProgress = () => {} } = {}) {
  let d; try { d = await inWorker(seed, onProgress); } catch { d = await generate({ seed, onProgress, tick: () => new Promise(r => setTimeout(r, 0)) }); }
  const { height, regionMap, regions, lo } = d, field = fieldOf(d.S), top = N - 1.0001;
  const heightAt = (x, z) => { let u = (x + HALF) / 2, v = (z + HALF) / 2; u = u < 0 ? 0 : u > top ? top : u; v = v < 0 ? 0 : v > top ? top : v; const a = u | 0, b = v | 0, fx = u - a, fz = v - b, i = b * N + a, p = height[i] + (height[i + 1] - height[i]) * fx, q = height[i + N] + (height[i + N + 1] - height[i + N]) * fx; return p + (q - p) * fz; };
  onProgress(1, 'Ready');
  return addCaves({ seed, size: SIZE, N, height, heightAt, regions, regionMap, seaMax: SEA, wind: field.L.wind, limit: LIMIT, start: d.start, pickups: d.pickups, rocks: d.rocks, wrecks: d.wrecks, caches: d.caches, landmarks: d.landmarks, paths: d.paths,
    normalAt(x, z) { const a = heightAt(x - 1, z) - heightAt(x + 1, z), b = heightAt(x, z - 1) - heightAt(x, z + 1), l = Math.hypot(a, 2, b); return [a / l, 2 / l, b / l]; },
    regionAt(x, z) { const c = v => Math.max(0, Math.min(511, Math.floor((v + HALF) / 8))); return regions[regionMap[c(z) * 512 + c(x)]]; },
    waterLevel(f) { f = Math.max(0, Math.min(1, f)); return lo - 1 + (SEA - lo + 1) * Math.sqrt(f); },
    ore: (x, z) => oreAt(field, x, z),
    clampPos(x, z) { const e = edgeDist(x, z); return e <= LIMIT ? [x, z] : [x * LIMIT / e, z * LIMIT / e]; } });
}
