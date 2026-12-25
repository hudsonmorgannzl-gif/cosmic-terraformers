import { generate } from './world-gen.js';
self.onmessage = async e => {
  try { const d = await generate({ seed: e.data.seed, onProgress: (p, label) => self.postMessage({ p, label }) }); self.postMessage({ done: d }, [d.height.buffer, d.regionMap.buffer]); }
  catch (err) { self.postMessage({ error: String(err && err.stack || err) }); }
};
self.postMessage({ ready: true });
