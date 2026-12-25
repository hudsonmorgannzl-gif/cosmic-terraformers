// Cosmic Terraformers - interface. Owns everything inside #ui: visor HUD, panels, unlock moments, touch controls, title and ending.
//
// The overlay ignores pointers except on controls. main.js routes all game keys. Handled here, only while a panel is open:
//   E closes storage, station and decoder      Esc closes from a text box or slider
// Optional hooks for main.js: ui.quick('water'|'food'|'o2') and ui.skipTip(); set api.quickKeys = true once keys 1 2 3 and H call them, and the HUD shows those keys.
// api.game / player / renderer / world are replaced on every new planet, so they are read through `api` each time.
// main.js plays the game sounds; this file only plays 'ui', 'deny' (refused clicks), 'eat', 'drink' and 'step'.
import { RANKS, rankOf, SHIFT, SPECIES } from './orders.js';
import { createTess } from './tess.js';
import { ITEMS, RECIPES, BUILD, STAGES, CHIPS, GEAR, TRACKS, SATS, SURVEY, TECH, readings, fmtReading, fmtTX } from './data.js';

/* ---------- small helpers ---------- */
const NS = 'http://www.w3.org/2000/svg';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function add(node, kids) { for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false) node.append(k.nodeType ? k : document.createTextNode(String(k))); return node; }
function props(node, p) { for (const [k, v] of Object.entries(p || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v === true ? '' : v); } return node; }
const h = (tag, p, ...kids) => add(props(document.createElement(tag), p), kids);   // text goes in as text nodes, never as markup
const s = (tag, p, ...kids) => add(props(document.createElementNS(NS, tag), p), kids);
// Write to the DOM only when a value really changed. This is what keeps update() cheap.
const seen = new WeakMap();
function put(n, key, val, write) { let m = seen.get(n); if (!m) seen.set(n, m = {}); if (m[key] === val) return; m[key] = val; write(val); }
const text = (n, v) => put(n, 't', v, x => { n.textContent = x; });
const cls = (n, c, on) => put(n, 'c' + c, !!on, x => n.classList.toggle(c, x));
const show = (n, on) => put(n, 'h', !on, x => n.toggleAttribute('hidden', x));
const css = (n, k, v) => put(n, 's' + k, v, x => n.style.setProperty(k, x));
const bar = (n, f) => css(n, 'transform', `scaleX(${clamp(f || 0, 0, 1).toFixed(3)})`);
const KEY = 'longthaw.foot.ui';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  set(o) { try { localStorage.setItem(KEY, JSON.stringify({ ...store.get(), ...o })); } catch { /* storage can be blocked */ } },
};

/* ---------- numbers and words ---------- */
function num(v) { v = Number.isFinite(v) ? v : 0; const u = ['', 'k', 'M', 'G', 'T']; let i = 0; while (Math.abs(v) >= 999.5 && i < 4) { v /= 1000; i++; } const a = Math.abs(v); return (i || a % 1 ? (a < 10 ? v.toFixed(i ? 2 : 1) : a < 100 ? v.toFixed(1) : v.toFixed(0)) : String(v)) + u[i]; }
const mins = m => (m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min');
const CATS = { base: 'Habitat', craft: 'Crafting', storage: 'Storage', power: 'Power', heat: 'Heat', pressure: 'Pressure', oxygen: 'Oxygen', biomass: 'Biomass', supply: 'Supplies', space: 'Space', decor: 'Comfort' };
const TK = Object.keys(TRACKS), TNAME = t => TRACKS[t]?.name || (t === 'tx' ? 'Thaw Index' : t === 'chip' ? 'Decoder' : '');
const gearOf = k => { const r = RECIPES[k]; return r?.gear ? GEAR[r.gear].tiers[r.tier] : null; };
const nameOf = k => BUILD[k]?.name || TECH[k]?.name || gearOf(k)?.name || ITEMS[RECIPES[k]?.out?.key || RECIPES[k]?.launch || k]?.name || k;
const blurbOf = k => BUILD[k]?.blurb || TECH[k]?.blurb || (RECIPES[k]?.gear ? GEAR[RECIPES[k].gear].blurb : ITEMS[RECIPES[k]?.out?.key || k]?.blurb) || '';
const colorOf = k => BUILD[k]?.color || (RECIPES[k]?.gear ? GEAR[RECIPES[k].gear].color : ITEMS[RECIPES[k]?.out?.key || k]?.color) || '#b8a68f';
const thresh = u => (u.track === 'chip' ? 'Chip' : u.track === 'tx' ? fmtTX(u.at) : num(u.at));
const points = u => thresh(u) + (TRACKS[u.track] ? ' points' : '');
const STATION = { hand: 'By hand', bench: 'Workbench', biolab: 'Bio Lab', pad: 'Launch Pad' };
// Every blueprint on one ladder, cheapest first.
const LADDER = {};
for (const [k, d] of [...Object.entries(BUILD), ...Object.entries(RECIPES)]) if (!d.hidden && d.unlock && !['start', 'chip', 'hidden'].includes(d.unlock.track)) (LADDER[d.unlock.track] ||= []).push(k);
const atOf = k => (BUILD[k] || RECIPES[k]).unlock.at;
for (const t in LADDER) LADDER[t].sort((a, b) => atOf(a) - atOf(b));

/* ---------- line glyphs, 24 px ---------- */
const P = {
  orders: 'M7 4h10v16H7zM10 2h4v4h-4M10 10h5M10 13h5M10 16h3',
  tess: 'M4 10v4M8 7v10M12 4v16M16 8v8M20 10v4',
  heat: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .500 1.500 1 2 2 2 0-3-.500-5 1-8z', pressure: 'M4.500 18a9 9 0 1 1 15 0M12 14l4-5M12 14.010V14', oxygen: 'M9 5a5.500 5.500 0 1 0 0 11A5.500 5.500 0 0 0 9 5zM17 15a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM18 6.010V6',
  biomass: 'M5 20c0-9 5-15 15-16 0 10-5 15-13 14M5 20c2-5 5-8 9-10', tx: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.500 10c4-2 6 2 9 1s4-3 8-2M4 15c3 0 4 2 7 2s4-2 9-1', chip: 'M7 7h10v10H7zM10 10h4v4h-4zM9 7V4M15 7V4M9 20v-3M15 20v-3M7 9H4M7 15H4M20 9h-3M20 15h-3',
  o2: 'M8 9h8v9a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM10 9V6h4v3M12 6V3M9 3h6M8 13h8', water: 'M12 3c3.500 4.500 6 7 6 11a6 6 0 0 1-12 0c0-4 2.500-6.500 6-11z', food: 'M6 3v7a2.500 2.500 0 0 0 5 0V3M8.500 3v18M17 21v-8c-2 0-3-2-3-5s1-5 3-5z', power: 'M13 2L5 13h6l-1 9 9-12h-7z',
  bag: 'M6 9a6 6 0 0 1 12 0v11H6zM9.500 5V3h5v2M6 13h12M10 13v3h4v-3', build: 'M4 20L13 11M11 6l7 7M9 8l5-5 3 1 4 4-1.500 1.500-2-.500L14 12.500', blueprints: 'M4 5h16v14H4zM8 9h5v6H8zM13 12h4M17 9v6', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  close: 'M6 6l12 12M18 6L6 18', jump: 'M12 20V6M6 12l6-6 6 6', use: 'M8 12V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11 6.500a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6c-3 0-4-1.500-6-5l-1-2.500c1-1 2-.500 3 1z', rotate: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 13a8 8 0 0 1-15 3', check: 'M5 12l5 5 9-10', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  tank: 'M8 9h8v9a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM10 9V6h4v3M12 6V3', boots: 'M8 3h6v9c0 2 6 2 6 5v3H8zM8 16h12', jet: 'M8 4h8v9H8zM8 13l-2 3h4zM16 13l2 3h-4zM7 19v2M17 19v2', torch: 'M4 10h9v5H4zM13 9l3-2v11l-3-2M19 12.500h2M18.500 8l1.500-1M18.500 17l1.500 1', pick: 'M5 20L16 9M8 5c5-1 10 3 11 9M8 5l3 3M19 14l-3-3', cutter: 'M4 14l8-8 4 4-8 8zM16 6l4-3M17 10h4M13 3V2',
  home: 'M4 12l8-8 8 8M6 10v10h12V10M10 20v-6h4v6', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', ready: 'M12 3l2.500 6 6.500.500-5 4.200 1.600 6.300L12 16.500 6.400 20 8 13.700 3 9.500 9.500 9z', craft: 'M4 9h16v3H4zM6 12v8M18 12v8M8 9V5h5v4', storage: 'M5 4h14v16H5zM5 12h14M10 8h4M10 16h4', supply: 'M5 9h14l-1.500 11h-11zM8 9c0-3 2-5 4-5s4 2 4 5', space: 'M12 2c3 3 4 6 4 10l2 4H6l2-4c0-4 1-7 4-10zM10 19v3M14 19v3M12 9.010V9', decor: 'M4 17V8M4 13h16v4M20 17v-2M4 17h16M7 13v-2h5v2', base: 'M3 18a9 9 0 0 1 18 0zM10 18v-5h4v5M12 9V5',
};
const glyph = (n, c = '') => s('svg', { viewBox: '0 0 24 24', class: 'gl ' + c, 'aria-hidden': 'true' }, s('path', { d: P[n] || P.build }));

export function createUI(root, api) {
  const prefs = { tess: 'voice', volume: 0.8, music: 0.8, muted: false, sens: 1, quality: null, fov: null, ...store.get() };
  const G = () => api.game?.state, au = (n, o) => api.audio?.play(n, o);
  function applyPref(k) {
    try {
      if (k === 'volume') api.audio?.setVolume(prefs.volume); else if (k === 'music') api.audio?.setMusicVolume?.(prefs.music); else if (k === 'muted') api.audio?.setMuted(prefs.muted); else if (k === 'tess') { if (playing && prefs.tess !== 'voice') helmet().stop(); }
      else if (k === 'sens') api.setSens?.(prefs.sens); else if (k === 'quality') { if (prefs.quality) api.setQuality?.(prefs.quality); } else if (k === 'fov') { if (prefs.fov) api.renderer?.setFov?.(prefs.fov); }
    } catch (e) { console.warn(e); }
  }
  const setPref = (k, v) => { prefs[k] = v; store.set({ [k]: v }); applyPref(k); };
  const kbd = k => h('kbd', null, k);
  // key: the key that presses this button while its menu is open (see the menu keys below)
  const btn = (label, onclick, c = '', { key, ...p } = {}) => h('button', { type: 'button', class: 'btn ' + c, 'data-key': key, ...p, onclick: e => { au('ui'); onclick(e); } }, label, key && kbd(key));

  /* ---------- real item icons, drawn by the renderer a few at a time ---------- */
  let icons = new Map(), want = [], pumping = false;
  function pump() {
    pumping = false; const t0 = performance.now();
    while (want.length && performance.now() - t0 < 5) {
      const { key, el } = want.shift(); if (!el.isConnected && want.length > 40) continue;
      let u = icons.get(key);
      if (u === undefined) { try { u = api.renderer?.iconFor?.(key, 128) || null; } catch { u = null; } icons.set(key, u); }
      if (u) { el.style.backgroundImage = `url("${u}")`; el.classList.remove('wait'); el.replaceChildren(); }
    }
    if (want.length) { pumping = true; requestAnimationFrame(pump); }
  }
  function icn(key, c = '') {
    const r = RECIPES[key], u = icons.get(key), el = h('span', { class: 'icn ' + c, style: `--c:${colorOf(key)}` });
    if (TECH[key]) { el.append(glyph(TECH[key].glyph)); return el; }
    if (u) { el.style.backgroundImage = `url("${u}")`; return el; }
    el.classList.add('wait'); el.append(glyph(r?.gear || (BUILD[key] ? BUILD[key].cat : ITEMS[key]?.kind === 'chip' ? 'chip' : 'supply')));
    if (u === undefined) { want.push({ key, el }); if (!pumping) { pumping = true; requestAnimationFrame(pump); } }
    return el;
  }

  /* ---------- what the player owns ---------- */
  const reachNote = () => { const n = api.game?.stores?.() || 0; return api.game?.hubOn ? 'Drones bring parts from all your storage.' : n > 0 ? 'Uses your bag and ' + (n === 1 ? 'the store' : n + ' stores') + ' within 60 m.' : 'Uses what is in your bag. Storage within 60 m counts too.'; };
  const inBag = k => { let n = 0; for (const x of G()?.inv || []) if (x?.key === k) n += x.n; return n; };
  const count = k => { const g = api.game; return g?.count ? g.count(k) : inBag(k); };
  const affordable = cost => { for (const k in cost) if (count(k) < cost[k]) return false; return true; };
  const unlocked = k => (BUILD[k] || RECIPES[k])?.unlock?.track === 'start' || !!G()?.unlocked?.has(k);
  const costs = (cost, c = '') => h('span', { class: 'costs ' + c }, Object.entries(cost).map(([k, n]) => { const a = count(k); return h('span', { class: 'cost' + (a >= n ? ' ok' : ''), title: ITEMS[k]?.name + ': ' + inBag(k) + ' in your bag, ' + Math.max(0, a - inBag(k)) + ' in storage' }, icn(k), h('b', null, Math.min(a, 99) + '/' + n), c && h('i', null, ITEMS[k]?.name)); }));

  /* ================= HUD ================= */
  const hud = h('div', { class: 'hud' }), ref = {};
  const R = (k, n) => (ref[k] = n);
  const vital = (k, key) => R('v' + k, h('button', { type: 'button', class: 'vit ' + k, 'aria-label': k, onclick: () => quick(k) }, glyph(k), h('span', { class: 'vb' }, h('i', { class: 'bar' }, R('b' + k, h('i')))), R('q' + k, h('span', { class: 'vq', hidden: true }, h('kbd', { class: 'qk' }, key), R('c' + k, h('span'))))));
  const compass = h('canvas', { class: 'compass' });
  const navBtn = p => R('nav_' + p, h('button', { type: 'button', class: 'tb', 'aria-label': p, onclick: () => { au('ui'); api.openPanel(p); } }, glyph(p), h('i', { class: 'dot' })));
  hud.append(
    R('frost', h('div', { class: 'frost' })),
    h('div', { class: 'thaw' }, R('tx', h('b')), h('i', { class: 'bar' }, R('stb', h('i')))),
    h('div', { class: 'top' }, compass, R('region', h('div', { class: 'region' })),
      R('hint', h('div', { class: 'hint' }, R('hintT', h('span')), R('skip', h('button', { type: 'button', class: 'skip', hidden: true, onclick: () => skipTip() }, h('kbd', { class: 'qk' }, 'H'), 'Skip')))),
      R('job', h('div', { class: 'job', hidden: true }, R('jobO', h('span')), R('jobP', h('span', { class: 'pn' })))),
      R('tess', h('div', { class: 'tess', role: 'status' }, h('i', null, h('b'), h('b'), h('b'), h('b'), h('b')), h('span')))),
    R('cross', h('div', { class: 'cross' })), R('jet', h('div', { class: 'jetb', hidden: true }, h('i', { class: 'bar' }, R('jetB', h('i'))))),
    R('tgt', h('div', { class: 'tgt' }, R('tgtV', h('div', { class: 'tv' }, kbd('E'), R('tgtW', h('span')))), R('tgtL', h('div', { class: 'tl' })), R('tgtS', h('div', { class: 'tr' })))),
    h('div', { class: 'vits' }, vital('o2', '3'), vital('water', '1'), vital('food', '2'), R('pw', h('div', { class: 'pw', hidden: true }, glyph('power'), R('pwt', h('span'))))),
    R('feed', h('div', { class: 'feed' })),
    R('keys', h('div', { class: 'keys' }, [['Tab', 'Bag', 'bag'], ['B', 'Build', 'build'], ['T', 'Blueprints', 'blueprints'], ['M', 'Map', 'map']].map(([k, l, p]) => R('key_' + p, h('span', null, kbd(k), l, h('i', { class: 'dot' })))))),
    R('place', h('div', { class: 'placing' },
      h('div', { class: 'pl-t' }, R('plI', h('span')), h('span', null, R('plN', h('b')), R('plR', h('span', { class: 'why' })))),
      h('div', { class: 'pl-k' }, h('span', null, kbd('Click'), 'Place'), h('span', null, kbd('R'), 'Turn'), h('span', null, kbd('Right-click'), 'Cancel')),
      h('div', { class: 'pl-b' }, btn([glyph('rotate'), 'Turn'], () => api.rotatePlacing?.()), R('plOk', btn([glyph('check'), 'Place'], () => api.use?.(), 'main')), btn([glyph('close'), 'Cancel'], () => api.cancelPlacing())))));

  const toasts = h('div', { class: 'toasts', role: 'status' }), moment = h('div', { class: 'moment', hidden: true }), cardBox = h('div', { class: 'cards' });

  /* ---------- touch ---------- */
  const touch = { fwd: 0, right: 0, jump: false, run: false, jet: false };
  const lookZone = h('div', { class: 'zone' }), stick = h('div', { class: 'stick' }, R('knob', h('i'))), pad = h('div', { class: 'pad' });
  const useB = h('button', { type: 'button', class: 'big use', 'aria-label': 'Use' }, glyph('use'), R('useT', h('span'))), jumpB = h('button', { type: 'button', class: 'big jump', 'aria-label': 'Jump' }, glyph('jump'));
  const remB = h('button', { type: 'button', class: 'big rem', 'aria-label': 'Take apart', onclick: () => api.remove?.() }, glyph('trash'));
  pad.append(stick, useB, jumpB, remB, h('div', { class: 'tbs' }, ['bag', 'build', 'blueprints'].map(navBtn), h('button', { type: 'button', class: 'tb', 'aria-label': 'Ask TESS', onclick: () => askTess() }, glyph('tess')), navBtn('settings')));
  let isTouch = false, useTimer = 0;
  function setTouch(on) { isTouch = on; root.classList.toggle('touch', on); }
  setTouch(matchMedia('(pointer:coarse)').matches);
  addEventListener('touchstart', () => { if (!isTouch) setTouch(true); api.audio?.unlock(); }, { passive: true });
  function grab(el, down, move, up) {
    let id = null;
    el.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch { /* fine */ } e.preventDefault(); down(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) move?.(e); });
    const end = e => { if (e.pointerId === id) { id = null; up?.(e); } };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  const stickMove = e => {
    const r = stick.getBoundingClientRect(), R0 = r.width / 2; let x = (e.clientX - r.left - R0) / (R0 * 0.8), y = (e.clientY - r.top - R0) / (R0 * 0.8); const m = Math.hypot(x, y);
    touch.run = m > 1.25; if (m > 1) { x /= m; y /= m; } if (m < 0.15) x = y = 0;
    touch.right = x; touch.fwd = -y; ref.knob.style.transform = `translate(${x * R0 * 0.6}px,${y * R0 * 0.6}px)`; cls(stick, 'run', touch.run);
  };
  grab(stick, stickMove, stickMove, () => { touch.fwd = touch.right = 0; touch.run = false; ref.knob.style.transform = ''; cls(stick, 'run', false); });
  let lx = 0, ly = 0, ld = 0, lt = 0;
  grab(lookZone, e => { lx = e.clientX; ly = e.clientY; ld = 0; lt = performance.now(); }, e => {
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; ld += Math.hypot(dx, dy); api.player?.look(dx * 0.0055 * prefs.sens, dy * 0.0055 * prefs.sens);
  }, () => { if (ld < 8 && performance.now() - lt < 280 && !placing) api.use?.(); });
  grab(useB, () => { api.use?.(); clearInterval(useTimer); useTimer = setInterval(() => { if (target?.kind === 'pickup') api.use?.(); }, 300); }, null, () => clearInterval(useTimer));
  grab(jumpB, () => { touch.jump = touch.jet = true; }, null, () => { touch.jump = touch.jet = false; });

  /* ---------- target and placing ---------- */
  let target = null, lastBuild = null, placing = null, statT = 0, statId = null;
  // one quiet line under a machine's name: what it gives, and whether it has power
  function status(t) {
    const b = t?.kind === 'build' && !t.structure && api.game.builds.get(t.id), d = b && BUILD[b.key]; if (!d || d.room || d.wall) return ['', false];
    if (b.store && !d.makes && !d.mines) { const by = {}; for (const x of b.store) by[x.key] = (by[x.key] || 0) + x.n; const top = Object.entries(by).sort((a, c) => c[1] - a[1]).slice(0, 3).map(([k, n]) => n + ' ' + ITEMS[k].name); if (!d.power) return [b.store.length + ' of ' + d.store + ' stacks' + (top.length ? ': ' + top.join(', ') : ''), b.store.length >= d.store]; }
    const o = api.game.output(t.id), kw = num(Math.abs(o.kw)) + ' kW', short = o.kw < 0 && o.ratio < 0.995; if (!o.kw && !Object.keys(o.rates).length) return ['', false];
    if (!o.on) return ['Switched off', true]; const p = G().power; if (o.kw > 0) return ['Makes ' + kw + '. Base uses ' + num(Math.round(p.used * 10) / 10) + ' of ' + num(Math.round(p.made * 10) / 10) + ' kW', p.used > p.made];
    const give = Object.entries(o.rates).map(([k, v]) => '+' + num(+v.toFixed(v < 10 ? 2 : 0)) + '/s ' + TNAME(k)).join(', '), run = !o.kw ? 'needs no power' : short ? (o.ratio < 0.01 ? 'no power' : 'short of power, at ' + Math.round(o.ratio * 100) + '%') : 'powered, ' + kw;
    const kept = d.mines ? b.store.reduce((a, x) => a + x.n, 0) + ' pieces dug' + (o.full ? ', full' : '') : ''; const s = [give, kept, run + (o.boosted ? ', boosted' : '')].filter(Boolean).join(', '); return [s[0].toUpperCase() + s.slice(1), short || o.full && !!d.mines];
  }
  function setTarget(t) {
    target = t; if (t?.kind === 'build') lastBuild = t.id;
    show(ref.tgt, !!t && !placing); cls(ref.cross, 'on', !!t); show(remB, isTouch && t?.kind === 'build' && !BUILD[t.key]?.hidden);
    if (t) { const v = t.verb || ''; show(ref.tgtV, !!v); text(ref.tgtW, v); text(ref.tgtL, (t.label || '') + (t.info ? ', ' + t.info : '')); text(ref.useT, v.split(' ')[0]); const now = performance.now(), id = t.id + (t.verb || ''); if (id !== statId || now - statT > 400) { statId = id; statT = now; const [w, bad] = status(t); text(ref.tgtS, w); cls(ref.tgtS, 'bad', bad); show(ref.tgtS, !!w); } } else { text(ref.useT, ''); statId = null; }
  }
  function oreLine(key) {
    const o = BUILD[key]?.mines && api.world?.ore?.(api.player.pos.x, api.player.pos.z); if (!o) return '';
    const e = Object.entries(o).sort((a, b) => b[1] - a[1]), sum = e.reduce((a, x) => a + x[1], 0) || 1;
    return 'Ore here: ' + e.slice(0, 3).map(([k, w]) => (ITEMS[k]?.name || k) + ' ' + Math.round(w / sum * 100) + '%').join(', ');
  }
  function setPlacing(p) {
    if (p && p.key !== placing) ref.plI.replaceChildren(icn(p.key));
    placing = p ? p.key : null; show(ref.place, !!p); cls(root, 'is-placing', !!p); if (!p) { cls(ref.cross, 'no', false); return; }
    text(ref.plN, nameOf(p.key)); text(ref.plR, p.ok ? oreLine(p.key) || blurbOf(p.key) : p.reason || 'Not here'); cls(ref.place, 'bad', !p.ok); cls(ref.cross, 'no', !p.ok); cls(ref.plOk, 'off', !p.ok);
  }

  /* ---------- quick supplies: the smallest helping that fits the need ---------- */
  const best = v => { let b = null; for (const x of G()?.inv || []) { const d = x && ITEMS[x.key]; if (d?.kind === 'food' && d[v] && (v !== 'water' || !d.food) && (!b || d[v] < ITEMS[b][v])) b = x.key; } return b; };
  function consume(key) { const r = api.game.use(key); if (r?.ok === false) { au('deny'); toast({ title: r.reason || 'Not now', tone: 'bad' }); return; } hintT = 9; }
  function quick(v) { if (!playing) return; const k = best(v); if (k) consume(k); else { au('deny'); toast({ title: v === 'water' ? 'No water in your bag' : v === 'food' ? 'No food in your bag' : 'No air canisters', text: v === 'water' ? 'Melt ice into a flask by hand.' : '', tone: 'bad' }); } }

  /* ---------- messages ---------- */
  function toast(o) {
    if (typeof o === 'string') o = { title: o }; if (o.title === 'Bag full') say('bag');
    const id = (o.title || '') + '|' + (o.text || ''), same = [...toasts.children].find(n => n.dataset.id === id);
    if (same) { clearTimeout(same.timer); same.timer = setTimeout(() => same.remove(), 2600); return; }
    const n = h('div', { class: 'toast ' + (o.tone || ''), 'data-id': id }, o.title && h('b', null, o.title), o.text && h('span', null, o.text));
    toasts.prepend(n); while (toasts.children.length > 3) toasts.lastChild.remove();
    n.timer = setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 250); }, o.time || 3200);
  }
  const feedRows = new Map();
  function feed(key, n) {
    let f = feedRows.get(key);
    if (!f || !f.el.isConnected) { f = { n: 0, el: h('div', { class: 'fd' }, icn(key), h('b'), h('span', null, nameOf(key)), h('i')) }; feedRows.set(key, f); ref.feed.append(f.el); while (ref.feed.children.length > 4) ref.feed.firstChild.remove(); }
    f.n += n; f.el.children[1].textContent = '+' + f.n; f.el.lastChild.textContent = ITEMS[key] ? inBag(key) : '';
    f.el.classList.remove('pop'); void f.el.offsetWidth; f.el.classList.add('pop'); clearTimeout(f.t); f.t = setTimeout(() => f.el.remove(), 2800);
  }

  /* ---------- unlock cards: one at a time, never a pile ---------- */
  let queue = [], cardT = null, momentT = null, fresh = new Set(store.get().fresh || []);
  function unlockCard(key, trackKey) { const d = BUILD[key] || RECIPES[key]; if (!d) return; queue.push({ key, track: trackKey || d.unlock.track }); fresh.add(key); store.set({ fresh: [...fresh] }); marks(); if (!cardT) cardT = setTimeout(nextCard, 60); }
  function nextCard() {
    cardT = null; cardBox.replaceChildren(); if (!queue.length) return;
    if (momentT || open) { cardT = setTimeout(nextCard, 500); return; }
    const many = queue.length > 4, list = many ? queue.splice(0) : [queue.shift()], { key, track: t } = list[0], d = BUILD[key];
    const where = d ? 'Build menu' : STATION[RECIPES[key].station];
    cardBox.append(h('div', { class: 'ucard' + (many ? ' many' : ''), style: `--t:${TRACKS[t]?.color || '#5fc6b0'}` },
      many ? h('div', { class: 'uc-m' }, list.slice(0, 4).map(x => icn(x.key))) : h('div', { class: 'uc-i' }, icn(key)),
      h('div', { class: 'uc-t' }, h('span', { class: 'uc-o' }, many ? null : glyph(TRACKS[t] ? t : t === 'chip' ? 'chip' : 'tx'), many ? 'New blueprints' : 'New blueprint'), h('b', null, many ? list.length + ' designs unlocked' : nameOf(key)), h('span', { class: 'uc-w' }, many ? 'See them in Blueprints' : where, d && !many && !isTouch ? kbd('B') : null)), h('i', { class: 'uc-l' })));
    cardT = setTimeout(() => { cardBox.firstChild?.classList.add('out'); cardT = setTimeout(nextCard, 260); }, queue.length > 1 ? 2300 : 3600);
  }
  function stageMoment(i) {
    const S = STAGES[i]; if (!S) return; clearTimeout(momentT); clearTimeout(cardT); cardT = queue.length ? setTimeout(nextCard, 500) : null; cardBox.replaceChildren();
    moment.replaceChildren(h('div', { class: 'mo' }, h('span', { class: 'mo-n' }, 'Stage ' + i + ' of ' + (STAGES.length - 1)), h('h1', null, S.name), h('i', { class: 'mo-l' }), h('p', null, S.text)));
    moment.removeAttribute('hidden'); moment.classList.remove('out'); cls(root, 'in-moment', true);
    momentT = setTimeout(() => { moment.classList.add('out'); cls(root, 'in-moment', false); momentT = setTimeout(() => { moment.setAttribute('hidden', ''); momentT = null; endNow(); }, 700); }, 5600);
  }
  const endNow = () => { if (wonNow && !momentT && playing) { wonNow = false; api.openPanel('ending'); } };

  /* ---------- first-run tips: the first one that applies shows in the hint line ---------- */
  const done = { take: 0, craft: 0, place: 0 }; let tipsOn = false, tip = null, from = null, lowSeen = false, tipIx = {};
  const T = (desk, tch) => (isTouch ? tch : desk);
  const canBuildAny = () => { for (const k in BUILD) if (k !== 'door' && !BUILD[k].hidden && unlocked(k) && affordable(BUILD[k].cost)) return true; return false; };
  const TIPS = [
    { id: 'breathe', when: st => st.stage < 10 && (lowSeen ||= st.vitals.o2 < st.vitals.o2Max * 0.55), done: st => lowSeen && st.vitals.o2 > st.vitals.o2Max * 0.95, text: () => 'Your air is running down. Step back inside the pod to refill it.' },
    { id: 'move', when: () => true, done: () => { const p = api.player.pos; from ||= { x: p.x, z: p.z }; return Math.hypot(p.x - from.x, p.z - from.z) > 5; }, text: () => T('Walk with W A S D. Look with the mouse. Hold Shift to run.', 'Walk with the left stick. Drag anywhere else to look.') },
    { id: 'take', when: () => true, done: () => done.take >= 4, text: () => T('Aim at a loose mineral and hold E to pick it up.', 'Aim at a loose mineral and hold the hand button.') },
    { id: 'place', when: canBuildAny, done: () => done.place > 0, text: () => T('You can build something. Press B, choose it, then click to place it.', 'You can build something. Tap the hammer, choose it, then tap Place.') },
    { id: 'craft', when: () => inBag('ice') > 0, done: () => done.craft > 0, text: () => T('You have ice. Press Tab and make a Water Flask.', 'You have ice. Open your bag and make a Water Flask.') },
  ];
  function tipNow(st) { if (!tipsOn) return null; let left = 0; for (const t of TIPS) { if (tipIx[t.id]) continue; if (t.done(st)) { tipIx[t.id] = 1; continue; } left++; if (t.when(st)) return t; } if (!left) { tipsOn = false; store.set({ tipsDone: true }); } return null; }
  function skipTip() { if (tip) { tipIx[tip.id] = 1; au('ui'); hintT = 9; } else askTess(); }
  /* ---------- T.E.S.S., the company's voice in your helmet ---------- */
  let tess = null, tipSaid = '', walked = 0, quietT = 0, wasNight = null, wasCave = false, placedSaid = 0; const helmet = () => (tess ||= createTess({ el: ref.tess, mode: () => prefs.tess, volume: () => (prefs.muted ? 0 : prefs.volume), duck: on => api.audio?.setMusicVolume?.(prefs.music * (on ? 0.4 : 1)), said: store.get().tessSaid || [], keep: l => store.set({ tessSaid: l }) }));
  const say = id => playing && helmet().say(id);
  function askTess() { if (!playing) return; au('ui'); const t = api.game.hint?.() || 'I have nothing to add.'; if (prefs.tess === 'off') toast({ title: t, time: 5000 }); else helmet().read(t, true); }
  addEventListener('pointerdown', () => helmet().unlock(), { once: true });
  // things she notices by herself, checked twice a second
  function watch(st, pw) { const night = st.day < 0.22 || st.day > 0.78, p = api.player.pos; if (wasNight === false && night) say(isTouch ? 'nightT' : 'night'); wasNight = night; if (st.inCave && !wasCave) say('cave'); wasCave = !!st.inCave; if (pw.used > pw.made + 0.5) say('power');
    if (from2) walked += Math.min(20, Math.hypot(p.x - from2.x, p.z - from2.z)); from2 = { x: p.x, z: p.z }; quietT = helmet().busy || open || tip ? 0 : quietT + 0.5; if (quietT > 420 && walked > 500) { quietT = walked = 0; say('idle'); }
    const line = tip ? tip.text() : ''; if (line !== tipSaid) { tipSaid = line; if (line) helmet().read(line); } }
  let from2 = null;

  /* ================= compass ================= */
  const cx = compass.getContext('2d'); let cSig = '', cW = 0, found = new Set(), marksList = [];
  const FONT = "'B612','DIN Alternate','Segoe UI',Roboto,sans-serif";
  function sizeCompass() { const w = innerWidth < 500 ? innerWidth - 40 : innerWidth < 900 ? 210 : 400, r = Math.min(devicePixelRatio || 1, 2); cW = w; compass.width = w * r; compass.height = 40 * r; compass.style.width = w + 'px'; cx.setTransform(r, 0, 0, r, 0, 0); cSig = ''; }
  addEventListener('resize', sizeCompass); sizeCompass();
  // Things worth walking to: home, dropped bags, beacons, and the closest wreck you have not emptied yet.
  const crateLeft = w => { const o = api.game.opened; return (w.crates || []).some(c => !o?.has(c.id)); };
  function refreshMarks() {
    const g = api.game, w = api.world, p = api.player?.pos; if (!g || !w || !p) return; const out = [], beacons = [], d2 = o => (o.x - p.x) ** 2 + (o.z - p.z) ** 2;
    let home = null; for (const b of g.builds?.values() || []) { if (BUILD[b.key]?.room && (!home || d2(b) < d2(home))) home = b; if (BUILD[b.key]?.beacon) beacons.push(b); }
    home ||= w.start; if (home) out.push({ kind: 'home', x: home.x, z: home.z, name: 'Home' });
    let near = null, nd = 1e9, grew = false; for (const k of w.wrecks || []) { const d = Math.sqrt(d2(k)); if (d < 130 && !found.has(k.id)) { found.add(k.id); grew = true; } if (d < nd && crateLeft(k)) { nd = d; near = k; } }
    if (near) out.push({ kind: 'wreck', x: near.x, z: near.z, name: found.has(near.id) ? near.name : 'Signal', id: near.id });
    let cv = null, cd = 480; for (const c of w.caves || []) { const d = Math.sqrt(d2(c)); if (d < cd) { cd = d; cv = c; } } if (cv && !g.state.inCave) out.push({ kind: 'cave', x: cv.x, z: cv.z, name: found.has(cv.id) ? cv.name : 'Cave', id: cv.id });
    if (g.state.inCave && api.player.cave && !found.has(api.player.cave.id)) { const c = api.player.cave; found.add(c.id); grew = true; toast({ title: c.name, text: 'Plants glow in the big chambers. Stand among them to breathe.', tone: 'good', time: 7000 }); }
    for (const b of beacons) out.push({ kind: 'beacon', x: b.x, z: b.z, name: 'Beacon' }); for (const d of g.drops || []) if (d.bag || d.probe || Math.sqrt(d2(d)) < (d.meteor ? 70 : 250)) out.push({ kind: 'drop', x: d.x, z: d.z, name: d.bag ? 'Your minerals' : d.probe ? 'Probe' : d.meteor ? 'Meteorite' : 'Crate' });
    const od = g.state.order; if (od && Number.isFinite(od.x)) out.push({ kind: 'order', x: od.x, z: od.z, name: 'Work order' }); if (g.state.way) out.push({ kind: 'way', x: g.state.way.x, z: g.state.way.z, name: 'Your pin' });
    marksList = out; if (grew) store.set({ found: { seed: w.seed, ids: [...found] } });
  }
  const MC = { order: '#dcb469', way: '#ffffff', home: '#efe5d0', wreck: '#f0a04b', beacon: '#ff7f50', drop: '#5fc6b0', cave: '#b9a2ff' };
  function mark(c, kind, x, y, r) { c.fillStyle = MC[kind]; c.beginPath(); if (kind === 'home') { c.moveTo(x - r, y); c.lineTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x + r * 0.7, y); c.lineTo(x + r * 0.7, y + r); c.lineTo(x - r * 0.7, y + r); c.lineTo(x - r * 0.7, y); } else if (kind === 'wreck') { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); } else if (kind === 'drop') c.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); else if (kind === 'cave') { c.arc(x, y + r * 0.2, r, Math.PI, 0); c.lineTo(x + r, y + r); c.lineTo(x - r, y + r); } else if (kind === 'way') { c.moveTo(x - r * .8, y - r); c.lineTo(x + r * .8, y - r); c.lineTo(x, y + r); } else if (kind === 'order') { for (let i = 0; i < 6; i++) c.lineTo(x + Math.cos(i * 1.047) * r, y + Math.sin(i * 1.047) * r); } else c.arc(x, y, r * 0.8, 0, 7); c.closePath(); c.fill(); }
  function drawCompass() {
    requestAnimationFrame(drawCompass); if (!playing || !api.player || open) return;
    const p = api.player, head = -p.yaw, sig = Math.round(head * 300) + '|' + Math.round(p.pos.x) + '|' + Math.round(p.pos.z) + '|' + marksList.length; if (sig === cSig) return; cSig = sig;
    const mid = cW / 2, k = cW / 2.3; cx.clearRect(0, 0, cW, 40); cx.lineWidth = 3; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(12,7,4,.55)'; cx.textAlign = 'center';
    const rel = a => { a -= head; return a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI; }, fade = x => clamp((mid - Math.abs(x - mid)) / 34, 0, 1);
    for (let i = 0; i < 24; i++) {
      const x = mid + rel(i * Math.PI / 12) * k; if (x < 0 || x > cW) continue; cx.globalAlpha = fade(x);
      if (i % 3 === 0) { const l = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i / 3]; cx.font = (i % 6 ? '11px ' : '700 13px ') + FONT; cx.fillStyle = i % 6 ? '#d3c4aa' : '#fff6e4'; cx.strokeText(l, x, 13); cx.fillText(l, x, 13); } else { cx.fillStyle = 'rgba(239,229,208,.6)'; cx.fillRect(x - 0.5, 5, 1, 7); }
    }
    cx.font = '11px ' + FONT; let lastX = -99;
    for (const m of [...marksList].reverse()) {
      const dx = m.x - p.pos.x, dz = m.z - p.pos.z, d = Math.hypot(dx, dz); if (d < 12) continue; const x = clamp(mid + rel(Math.atan2(dx, -dz)) * k, 10, cW - 10);
      cx.globalAlpha = x <= 10 || x >= cW - 10 ? 0.55 : 1; mark(cx, m.kind, x, 22, 5); if (Math.abs(x - mid) < cW / 2 - 24 && Math.abs(x - lastX) > 50) { const l = d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'; cx.strokeText(l, x, 39); cx.fillStyle = MC[m.kind]; cx.fillText(l, x, 39); lastX = x; }
    }
    cx.globalAlpha = 1; cx.fillStyle = '#5fc6b0'; cx.fillRect(mid - 0.75, 0, 1.5, 3);
  }

  /* ================= panels ================= */
  const sheet = h('div', { class: 'sheet' }), nav = h('nav', { class: 'tabs' }), body = h('div', { class: 'body' }), titleEl = h('h2', { class: 'ptitle' });
  const TABS = [['bag', 'Bag', 'Tab'], ['build', 'Build', 'B'], ['blueprints', 'Blueprints', 'T'], ['map', 'Map', 'M'], ['orders', 'Orders', 'O'], ['settings', 'Settings', 'Esc']], tabEl = {};
  for (const [p, l, k] of TABS) nav.append(tabEl[p] = h('button', { type: 'button', class: 'tab', 'aria-label': l, onclick: () => { au('ui'); api.openPanel(p); } }, glyph(p), h('span', null, l), kbd(k), h('i', { class: 'dot' })));
  const foot = h('footer');
  sheet.append(h('header', null, titleEl, nav, R('sum', h('div', { class: 'sum' }, R('sumT', h('span')), R('sumP', h('span')))), h('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: () => { au('ui'); api.openPanel(null); } }, glyph('close'))), body, foot);
  let open = null, station = null, view = null, sigNow = '', sel = -1, buildCat = 'ready', buildSel = null, mapV = null, playing = false, wonNow = false;

  // A panel body is redrawn only when what it shows has changed. Scroll positions and focus survive.
  function redraw(force) {
    if (!open || !view) return; const sg = view.sig?.() ?? ''; if (!force && sg === sigNow) return; sigNow = sg;
    const pos = [...body.querySelectorAll('[data-sc]')].map(n => [n.dataset.sc, n.scrollTop, n.scrollLeft]), f = document.activeElement?.dataset?.k;
    body.replaceChildren(...[view.draw()].flat(3).filter(Boolean)); for (const [k, t, l] of pos) { const n = body.querySelector(`[data-sc="${k}"]`); if (n) { n.scrollTop = t; n.scrollLeft = l; } }
    if (f) body.querySelector(`[data-k="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); view.after?.();
  }
  const invSig = () => { const st = G(); return st.inv.map(x => (x ? x.key + x.n : '-')).join() + '|' + st.invMax + '|' + (st.unlocked?.size || 0) + '|' + JSON.stringify(st.gear) + JSON.stringify(st.tech); };

  /* ---------- bag ---------- */
  const slotGrid = (inv, max, onpick, o = {}) => h('div', { class: 'slots', 'data-sc': o.sc || 'slots' }, Array.from({ length: Math.max(max || 0, inv.length) }, (_, i) => { const x = inv[i]; return x ? h('button', { type: 'button', class: 'slot' + (o.sel === i ? ' sel' : ''), 'data-k': (o.sc || 's') + i, title: ITEMS[x.key]?.name, onclick: e => onpick(i, x, e), ondblclick: () => o.dbl?.(i, x) }, icn(x.key), x.n > 1 && h('b', null, x.n), h('span', null, ITEMS[x.key]?.name || x.key)) : h('span', { class: 'slot none' }); }));
  function craft(key, times, e) {
    const n = e?.shiftKey ? 5 : times; let made = 0, r = null; for (let i = 0; i < n; i++) { r = api.game.craft(key, station ?? undefined); if (r?.ok === false) break; made++; }
    if (!made) { au('deny'); toast({ title: r?.reason || 'Not enough materials', tone: 'bad' }); }
    else { if (RECIPES[key].launch) toast({ title: 'Lift-off: ' + nameOf(key), text: ITEMS[key]?.blurb, tone: 'good', time: 5000 }); else if (RECIPES[key].tech) toast({ title: nameOf(key) + ' installed', text: blurbOf(key), tone: 'good', time: 5000 }); else if (RECIPES[key].gear) toast({ title: nameOf(key) + ' equipped', text: blurbOf(key), tone: 'good' }); fresh.delete(key); marks(); }
    redraw(true);
  }
  function recipeRow(k, i) {
    const key = i < 9 ? String(i + 1) : null;
    const r = RECIPES[k], ok = affordable(r.cost), have = r.out ? count(r.out.key) : 0;
    return h('div', { class: 'rec' + (ok ? ' can' : '') }, h('button', { type: 'button', class: 'rec-b', 'data-k': 'r' + k, 'data-key': key, title: blurbOf(k), onclick: e => craft(k, 1, e) }, icn(k), h('span', { class: 'rec-t' }, h('b', null, nameOf(k), have ? h('i', null, have + ' held') : r.launch && !SATS[k].meteor ? h('i', null, (G().sats?.[k] || 0) + ' of ' + SATS[k].max + ' in orbit') : null, fresh.has(k) ? h('i', { class: 'new' }, 'New') : null), costs(r.cost)), h('span', { class: 'mk' }, r.launch ? 'Launch' : 'Make', key && kbd(key))), r.out && ok ? h('button', { type: 'button', class: 'five', 'data-k': 'f' + k, title: 'Make five. Shift-click does this too.', onclick: () => craft(k, 5) }, '\u00d75') : null);
  }
  // Gear shows only the next tier of each kind, and vanishes once owned.
  function recipesAt(st) { const g = G().gear || {}; return Object.keys(RECIPES).filter(k => { const r = RECIPES[k]; return r.station === st && unlocked(k) && (!r.gear || r.tier === +(g[r.gear] || 0) + 1) && !(r.tech && G().tech?.[k]); }).sort((a, b) => affordable(RECIPES[b].cost) - affordable(RECIPES[a].cost)); }
  const gearRow = () => h('div', { class: 'gear' }, Object.entries(GEAR).map(([k, d]) => { const t = +(G().gear?.[k] || 0), none = !t && d.tiers[0].name === 'None'; return h('div', { class: 'gr' + (none ? ' none' : '') }, glyph(k), h('span', null, h('b', null, none ? d.name : d.tiers[t].name), h('i', null, none ? 'Not made yet' : k === 'tank' ? d.tiers[t].o2 + ' s of air' : k === 'bag' ? d.tiers[t].slots + ' slots' : 'Mark ' + (t || 1)))); }));
  const used = inv => inv.filter(Boolean).length;
  const stowAll = () => { const r = api.game.stow(); if (r.ok) { sel = -1; toast({ title: 'Stowed ' + r.n + (r.n === 1 ? ' item' : ' items'), text: 'Into ' + (r.stores === 1 ? 'one store' : r.stores + ' stores') + ' nearby.', tone: 'good' }); } else { au('deny'); toast({ title: r.reason, tone: 'bad' }); } redraw(true); };
  const V = {};
  V.bag = { sig: invSig, draw() {
    const st = G(), n = used(st.inv), x = st.inv[sel], d = x && ITEMS[x.key];
    return [h('section', { class: 'col grow' }, h('h2', null, 'Bag', h('small', null, n + ' of ' + st.invMax + ' slots'), btn('Stow', stowAll, 'sm', { title: 'Sends each thing to a store nearby that already holds its kind', 'data-k': 'stow', key: 'G' })), slotGrid(st.inv, st.invMax, i => { sel = sel === i ? -1 : i; au('ui'); redraw(true); }, { sel, dbl: (i, it) => { if (ITEMS[it.key]?.kind === 'food') { consume(it.key); redraw(true); } } }),
      h('div', { class: 'act' }, d ? [h('span', null, h('b', null, d.name), ' ', d.blurb), d.kind === 'food' && btn(d.o2 ? 'Breathe' : d.food ? 'Eat' : 'Drink', () => { consume(x.key); redraw(true); }, 'main', { 'data-k': 'use', key: 'F' }), btn('Drop', () => { api.game.drop(sel); sel = -1; redraw(true); }, '', { 'data-k': 'drop', key: 'X' })] : h('span', { class: 'dim' }, n ? 'Choose an item to use or drop it.' : 'Empty. Loose minerals are lying all around you.'))),
    h('section', { class: 'col side', 'data-sc': 'side' }, h('h2', null, 'Make by hand'), recipesAt('hand').map(recipeRow), h('p', { class: 'dim note' }, 'Parts and gear are made at a Workbench. ' + reachNote()), h('h2', null, 'Gear'), gearRow())];
  } };

  /* ---------- build ---------- */
  const catList = c => Object.keys(BUILD).filter(k => !BUILD[k].hidden && (c === 'ready' ? unlocked(k) && affordable(BUILD[k].cost) : BUILD[k].cat === c)).sort((a, b) => unlocked(b) - unlocked(a));
  const rate = d => [d.power ? h('span', { class: d.power < 0 ? 'neg' : 'pos' }, glyph('power'), (d.power > 0 ? '+' : '\u2212') + num(Math.abs(d.power)) + ' kW') : null, Object.entries(d.rates || {}).map(([t, v]) => h('span', { style: `color:${TRACKS[t].color}` }, glyph(t), '+' + num(v) + '/s'))];
  const place = k => { if (!affordable(BUILD[k].cost)) { au('deny'); buildSel = k; redraw(true); return; } au('ui'); fresh.delete(k); marks(); store.set({ fresh: [...fresh] }); api.startPlacing(k); };
  function buildInfo(k) {
    const d = BUILD[k]; if (!d) return [h('p', { class: 'dim' }, isTouch ? 'Tap a design to see what it does.' : 'Point at a design to see what it does. Click to place it.')];
    if (!unlocked(k)) return [icn(k, 'huge sil'), h('h3', null, 'Locked'), h('p', null, d.unlock.track === 'chip' ? 'Hidden in a Blueprint Chip. Wrecks have them; a Decoder reads them.' : `Unlocks when ${TNAME(d.unlock.track)} reaches ${points(d.unlock)}.`)];
    const ok = affordable(d.cost);
    return [icn(k, 'huge'), h('h3', null, d.name), h('p', null, d.blurb), h('div', { class: 'rates' }, rate(d)), costs(d.cost, 'full'), d.indoor === 'only' ? h('p', { class: 'dim' }, 'Goes inside a pod.') : null, btn(ok ? 'Place' : 'Not enough materials', () => place(k), ok ? 'main' : 'off', { key: 'F' }), pinBtn(k), d.science ? h('p', { class: 'sci' }, d.science) : null].filter(Boolean);
  }
  const pinBtn = k => btn(G().pin === k ? 'Stop tracking' : 'Track what it needs', () => { const st = G(); st.pin = st.pin === k ? '' : k; jobT = 9; redraw(true); }, 'sm pinb', { key: 'P' });
  V.build = { sig: () => invSig() + buildCat + G().pin, draw() {
    if (buildSel && buildCat !== 'ready' && BUILD[buildSel].cat !== buildCat) buildSel = null;
    const list = catList(buildCat); if (!buildSel && !isTouch) buildSel = list[0] || null; const info = h('section', { class: 'col side info', 'data-sc': 'info' }, buildInfo(buildSel));
    const pickIt = k => { if (buildSel === k) return; buildSel = k; info.replaceChildren(...buildInfo(k)); for (const n of grid.children) n.classList.toggle('sel', n.dataset.k === 'b' + k); };
    const grid = h('div', { class: 'cards-g', 'data-sc': 'grid' }, list.map(k => { const d = BUILD[k], u = unlocked(k), ok = u && affordable(d.cost); return h('button', { type: 'button', class: 'bc' + (u ? (ok ? ' can' : ' poor') : ' locked') + (buildSel === k ? ' sel' : ''), 'data-k': 'b' + k, onpointerenter: e => { if (e.pointerType === 'mouse') pickIt(k); }, onfocus: () => pickIt(k), onclick: () => { if (!u) { pickIt(k); au('deny'); } else if (isTouch) { pickIt(k); au('ui'); } else place(k); } }, icn(k, u ? '' : 'sil'), h('b', null, u ? d.name : [glyph(TRACKS[d.unlock.track] ? d.unlock.track : d.unlock.track === 'chip' ? 'chip' : 'tx'), thresh(d.unlock)]), u && fresh.has(k) && h('i', { class: 'new' }, 'New')); }), !list.length && h('p', { class: 'dim empty' }, 'Nothing you can afford yet. Pick a group to see what each design needs.'));
    const ready = catList('ready').length;
    return [h('nav', { class: 'cats', 'data-sc': 'cats' }, [['ready', 'Ready'], ...Object.entries(CATS)].map(([c, l], i) => h('button', { type: 'button', class: 'cat' + (c === buildCat ? ' on' : ''), 'data-k': 'c' + c, 'data-key': '1234567890-='[i], onclick: () => { buildCat = c; buildSel = null; au('ui'); redraw(true); } }, glyph(c), h('span', null, l), c === 'ready' && ready ? h('em', null, ready) : null, kbd('1234567890-='[i]), c !== 'ready' && catList(c).some(k => fresh.has(k)) && h('i', { class: 'dot on' })))), grid, info];
  } };

  /* ---------- blueprints ---------- */
  let bpSel = null;
  const ltab = () => { const L = body.querySelector('.lads'); if (!L) return; const i = Math.round(L.scrollLeft / Math.max(1, (L.scrollWidth - L.clientWidth) / 4 || 1)); body.querySelectorAll('.ltabs button').forEach((b, j) => b.classList.toggle('on', i === j)); };
  function bpButton(k, next, label, sub) { const u = unlocked(k); return h('button', { type: 'button', class: 'bp' + (u ? '' : next ? ' next' : ' locked') + (bpSel === k ? ' sel' : ''), 'data-k': 'p' + k, onclick: () => { bpSel = bpSel === k ? null : k; au('ui'); redraw(true); } }, icn(k, u ? '' : 'sil'), h('span', null, h('b', null, label), sub && h('i', null, sub))); }
  const lad = (t, name, live, f, rows) => h('section', { class: 'lad', style: `--t:${TRACKS[t]?.color || '#5fc6b0'}`, 'data-sc': 'l' + t }, h('header', null, glyph(t), h('b', null, name), live, h('i', { class: 'bar' }, h('i', { style: `transform:scaleX(${f})` }))), rows);
  function ladder(t) {
    const val = G().tracks[t] || 0, list = LADDER[t] || [], ni = list.findIndex(k => !unlocked(k)), prev = ni > 0 ? atOf(list[ni - 1]) : 0;
    return lad(t, TNAME(t), [h('strong', { 'data-read': t, title: TRACKS[t].reads }), h('span', { 'data-live': t })], ni < 0 ? 1 : clamp((val - prev) / Math.max(1e-6, atOf(list[ni]) - prev), 0, 1), list.map((k, i) => { const u = unlocked(k), n = i === ni, at = thresh((BUILD[k] || RECIPES[k]).unlock); return bpButton(k, n, u || n ? nameOf(k) : at, n && 'at ' + at); }));
  }
  function chipLadder() { const got = CHIPS.filter(unlocked).length; return lad('chip', 'Chips', h('span', null, got + '/' + CHIPS.length), got / CHIPS.length, CHIPS.map((k, i) => bpButton(k, i === got, unlocked(k) ? nameOf(k) : 'Chip ' + (i + 1)))); }
  V.blueprints = { cls: 'wide', sig: () => (G().unlocked?.size || 0) + '|' + G().stage, draw() {
    const st = G(), k = bpSel, d = k && (BUILD[k] || RECIPES[k]), u = k && unlocked(k);
    return [h('ol', { class: 'stages', 'data-sc': 'stg' }, STAGES.map((S, i) => h('li', { class: i < st.stage ? 'past' : i === st.stage ? 'now' : '' }, h('i'), h('span', null, i <= st.stage + 1 ? S.name : fmtTX(S.tx)), i === st.stage + 1 && h('em', null, fmtTX(S.tx) + Object.entries(S.need || {}).map(([t, v]) => ' and ' + num(v) + ' ' + TNAME(t)).join(''))))),
      h('nav', { class: 'ltabs' }, [...TK, 'chip'].map(t => h('button', { type: 'button', 'aria-label': t === 'chip' ? 'Chips' : TNAME(t), 'data-lt': t, style: `--t:${TRACKS[t]?.color || '#5fc6b0'}`, onclick: () => { au('ui'); const L = body.querySelector('.lads'), n = body.querySelector(`[data-sc=l${t}]`); L.scrollTo({ left: n.offsetLeft - L.offsetLeft - 10, behavior: 'smooth' }); } }, glyph(t), h('span', null, t === 'chip' ? 'Chips' : TNAME(t))))),
      h('div', { class: 'lads', 'data-sc': 'lads', onscroll: () => ltab() }, TK.map(ladder), chipLadder()),
      d && h('div', { class: 'bpi' }, icn(k, u ? '' : 'sil'), h('div', null, h('b', null, u ? nameOf(k) : 'Locked'), h('p', null, u ? blurbOf(k) + (d.station ? ' Made at: ' + STATION[d.station] + '.' : '') : d.unlock.track === 'chip' ? 'Decode another chip to open the next one.' : `Opens when ${TNAME(d.unlock.track)} reaches ${points(d.unlock)}.`, u && d.science ? h('span', { class: 'sci' }, ' ' + d.science) : null)), u && d.cost ? h('div', { class: 'bpc' }, costs(d.cost), pinBtn(k)) : null)];
  }, live() { const st = G(); for (const n of body.querySelectorAll('[data-live]')) { const t = n.dataset.live; text(n, num(st.tracks[t]) + ' points  +' + num(st.rates?.[t] || 0) + '/s'); } const now = readings(st); for (const n of body.querySelectorAll('[data-read]')) text(n, fmtReading(n.dataset.read, now[n.dataset.read])); },
  after() { this.live(); ltab(); if (this.once) return; this.once = true; for (const l of body.querySelectorAll('.lad')) { const n = l.querySelector('.next'); if (n) l.scrollTop = Math.max(0, n.offsetTop - l.clientHeight / 2); } const now = body.querySelector('.now'); if (now) now.parentNode.scrollLeft = now.offsetLeft - now.parentNode.clientWidth / 2; } };

  /* ---------- map: view = {x, z, span (metres across), scale (px per metre)} ---------- */
  V.map = { cls: 'wide', sig: () => '', draw() {
    const cv = h('canvas', { class: 'mapc' }), p = api.player.pos; mapV ||= { span: 1800 }; mapV.x = p.x; mapV.z = p.z; const pts = new Map();
    const zoom = f => { mapV.span = clamp(mapV.span * f, 400, 4400); paintMap(); };
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.2 : 1 / 1.2); }, { passive: false });
    let tap = null; cv.addEventListener('pointerdown', e => { tap = pts.size ? null : { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      const a = pts.get(e.pointerId); if (!a) return; const o = [...pts.values()].find(q => q !== a);
      if (o) { const d0 = Math.hypot(a.x - o.x, a.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (d1 > 10) mapV.span = clamp(mapV.span * d0 / d1, 400, 4400); }
      else { const k = mapV.span / cv.clientWidth; mapV.x = clamp(mapV.x - (e.clientX - a.x) * k, -2048, 2048); mapV.z = clamp(mapV.z - (e.clientY - a.y) * k, -2048, 2048); }
      a.x = e.clientX; a.y = e.clientY; paintMap();
    });
    const pinAt = (X, Z) => { const st = G(), k = mapV.span / cv.clientWidth; st.way = st.way && Math.hypot(st.way.x - X, st.way.z - Z) < 16 * k ? null : { x: clamp(X, -2040, 2040), z: clamp(Z, -2040, 2040) }; au('ui'); markT = 9; paintMap(); };
    cv.addEventListener('pointerup', e => { if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 7) { const b = cv.getBoundingClientRect(), k = mapV.span / cv.clientWidth; pinAt(mapV.x + (e.clientX - b.left - b.width / 2) * k, mapV.z + (e.clientY - b.top - b.height / 2) * k); } tap = null; });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => pts.delete(e.pointerId));
    const lg = (k, l) => { const c = h('canvas', { width: 14, height: 14 }); mark(c.getContext('2d'), k, 7, 7, 6); return h('span', null, c, l); };
    return [cv, h('div', { class: 'mz' }, btn('+', () => zoom(1 / 1.4), 'sq', { 'aria-label': 'Zoom in', 'data-key': '=' }), btn('\u2212', () => zoom(1.4), 'sq', { 'aria-label': 'Zoom out', 'data-key': '-' }), btn(glyph('home'), () => { mapV.x = p.x; mapV.z = p.z; paintMap(); }, 'sq', { 'aria-label': 'Centre on you', 'data-key': 'C' })), h('div', { class: 'lg' }, lg('home', 'Home'), lg('wreck', 'Wreck'), lg('beacon', 'Beacon'), lg('drop', 'Dropped things, probes'), lg('way', isTouch ? 'Tap to pin' : 'Click to pin'))];
  }, after() { requestAnimationFrame(paintMap); }, live() { if ((this.t = (this.t || 0) + 1) % 8 === 0) paintMap(); }, move(x, y) { const k = mapV.span * .08; mapV.x = clamp(mapV.x + x * k, -2048, 2048); mapV.z = clamp(mapV.z + y * k, -2048, 2048); paintMap(); } };
  function paintMap() {
    const cv = body.querySelector('.mapc'); if (!cv?.clientWidth) return; const r = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(w * r); cv.height = Math.round(H * r); }
    const c = cv.getContext('2d'); c.setTransform(r, 0, 0, r, 0, 0); c.fillStyle = '#2a1a12'; c.fillRect(0, 0, w, H); const k = w / mapV.span, X = x => w / 2 + (x - mapV.x) * k, Y = z => H / 2 + (z - mapV.z) * k;
    c.save(); try { api.renderer?.drawMap?.(c, w, H, { ...mapV, scale: k }); } catch (e) { console.warn('map', e.message); } c.restore(); c.setTransform(r, 0, 0, r, 0, 0);
    c.textAlign = 'center'; c.lineJoin = 'round'; const label = (t, x, y, col, f) => { c.lineWidth = 3; c.strokeStyle = 'rgba(20,10,5,.7)'; c.font = f; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
    if (mapV.span > 700) for (const g of api.world.regions || []) { const x = X(g.x), y = Y(g.z); if (x > -60 && y > -20 && x < w + 60 && y < H + 20) label(g.name, x, y, 'rgba(255,246,228,.85)', 'italic 13px ' + FONT); }
    refreshMarks(); for (const q of api.world.wrecks || []) if (found.has(q.id)) { const left = crateLeft(q); c.globalAlpha = left ? 1 : 0.45; mark(c, 'wreck', X(q.x), Y(q.z), 7); if (mapV.span < 2600) label(q.name + (left ? '' : ' (cleared)'), X(q.x), Y(q.z) + 21, '#f7c890', '12px ' + FONT); c.globalAlpha = 1; }
    for (const q of api.world.caves || []) if (found.has(q.id)) { mark(c, 'cave', X(q.x), Y(q.z), 7); label(q.name, X(q.x), Y(q.z) + 21, MC.cave, '12px ' + FONT); }
    for (const m of marksList) { if ((m.kind === 'wreck' || m.kind === 'cave') && found.has(m.id)) continue; mark(c, m.kind, X(m.x), Y(m.z), 7); label(m.name, X(m.x), Y(m.z) + 21, MC[m.kind], '12px ' + FONT); }
    const p = api.player; c.save(); c.translate(X(p.pos.x), Y(p.pos.z)); c.rotate(-p.yaw); c.fillStyle = '#5fc6b0'; c.strokeStyle = '#0d211d'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -11); c.lineTo(7.5, 8); c.lineTo(0, 4); c.lineTo(-7.5, 8); c.closePath(); c.fill(); c.stroke(); c.restore();
  }

  /* ---------- work orders and the field log ---------- */
  const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function jobText(o) { const near = o.x !== undefined && api.player ? Math.round(Math.hypot(o.x - api.player.pos.x, o.z - api.player.pos.z) / 10) * 10 + ' m' : ''; return { deliver: () => ['Send ' + o.n + ' ' + nameOf(o.key), Math.min(count(o.key), o.n) + ' of ' + o.n, 'Head office wants samples. Bag and nearby storage both count.'], build: () => ['Build ' + (o.n > 1 ? o.n + ' \u00d7 ' : '') + nameOf(o.key), (o.have || 0) + ' of ' + o.n, 'More plant means more planet.'], survey: () => ['Survey ' + o.place, near, 'Walk to the marker on your compass. TESS does the rest.'], crate: () => ['Recover a crate', near, 'One of ours, with parts inside. It is marked on your compass.'], service: () => ['Tune up the ' + nameOf(o.key), near, 'One of your machines is running rough. Go to it and give it a turn.'], scan: () => ['Scan ' + o.n + ' new ' + (o.n > 1 ? 'life forms' : 'life form'), (o.have || 0) + ' of ' + o.n, 'Aim at a plant or animal you have not logged, up close.'] }[o.type](); }
  V.orders = { sig: () => invSig() + JSON.stringify(G().order) + G().ordersDone + Object.keys(G().log).length, draw() {
    const st = G(), o = st.order, rk = rankOf(st.ordersDone), nx = RANKS[rk + 1], J = o && jobText(o), left = st.bonusT - st.time, keys = Object.keys(SPECIES), got = keys.filter(k => st.log[k]).length, R1 = RANKS[rk][0];
    return [h('section', { class: 'col grow jobs', 'data-sc': 'jobs' }, h('h2', null, 'Work order', h('small', null, RANKS[rk][1])), o ? h('div', { class: 'jobc' }, h('div', { class: 'jt' }, h('h3', null, J[0]), h('b', { 'data-job': 1 }, J[1])), h('p', { class: 'dim' }, J[2]), o.pay && h('p', { class: 'pay' }, 'Pays ', icn(o.pay.key), h('span', null, o.pay.n + ' ' + nameOf(o.pay.key) + ', and a bonus shift: everything thaws ' + Math.round(SHIFT.gain * 100) + '% faster for ' + mmss(SHIFT.base + SHIFT.rank * rk) + '.')), h('div', { class: 'row' }, o.type === 'deliver' && btn('Send it up', () => { const r = api.game.orders.send(); if (!r.ok) { au('deny'); toast({ title: r.reason, tone: 'bad' }); } redraw(true); }, api.game.orders.ready() ? 'main' : 'off', { key: 'F' }), btn('Ask for another', () => { api.game.orders.skip(); redraw(true); }, 'sm', { key: 'R' }))) : h('p', { class: 'dim' }, st.time < 420 && !st.ordersDone ? 'Head office is still finding your file. Settle in first.' : 'The next order is on its way.'),
      left > 0 && h('p', { class: 'shift', 'data-shift': 1 }, 'Bonus shift: ' + mmss(left) + ' left'),
      h('div', { class: 'rank' }, h('span', null, st.ordersDone + ' done'), h('i', { class: 'bar' }, h('i', { style: 'transform:scaleX(' + (nx ? (st.ordersDone - R1) / (nx[0] - R1) : 1) + ')' })), h('span', null, nx ? nx[1] + ' at ' + nx[0] : 'Top rank'))),
      h('section', { class: 'col side logs', 'data-sc': 'logs' }, h('h2', null, 'Field log', h('small', null, got + ' of ' + keys.length)), h('div', { class: 'sps' }, keys.map(k => h('div', { class: 'sp' + (st.log[k] ? '' : ' un') }, icn(['trundle', 'stilt', 'bird', 'fish'].includes(k) ? k : k === 'flutter' ? 'flutter0' : 'flora:' + k, st.log[k] ? '' : 'sil'), h('div', null, h('b', null, st.log[k] ? SPECIES[k][0] : 'Not found yet'), st.log[k] && h('span', null, SPECIES[k][1]))))))];
  }, live() { const st = G(), a = body.querySelector('[data-job]'), b = body.querySelector('[data-shift]'); if (a && st.order) text(a, jobText(st.order)[1]); if (b) text(b, 'Bonus shift: ' + mmss(Math.max(0, st.bonusT - st.time)) + ' left'); } };
  // one quiet line under the compass: the order, and what a tracked design still needs
  let jobT = 9; function jobLine(st) { const o = st.order, J = o && jobText(o), ready = o && api.game.orders.ready(), pin = st.pin && (BUILD[st.pin] || RECIPES[st.pin]), miss = pin ? Object.entries(pin.cost).filter(([k, n]) => count(k) < n) : [];
    show(ref.jobO, !!o); if (o) { text(ref.jobO, J[0] + '  ' + (ready ? (isTouch ? 'ready to send' : 'ready, press O') : J[1])); cls(ref.jobO, 'ok', !!ready); } show(ref.jobP, !!pin); if (pin) { text(ref.jobP, nameOf(st.pin) + ': ' + (miss.length ? miss.slice(0, 3).map(([k, n]) => count(k) + '/' + n + ' ' + ITEMS[k].name).join(', ') : 'you have it all')); cls(ref.jobP, 'ok', !miss.length); } show(ref.job, !!(o || pin) && !tip); }

  /* ---------- storage, station, decoder ---------- */
  const theBuild = () => api.game.builds.get(station), kindOf = () => BUILD[theBuild()?.key];
  const mv = (i, toBag) => api.game.move({ id: toBag ? station : 'bag', i }, { id: toBag ? 'bag' : station });
  const moveAll = (toBag, same) => { const r = api.game.moveAll({ id: toBag ? station : 'bag' }, { id: toBag ? 'bag' : station }, same); if (r?.ok === false) { au('deny'); toast({ title: r.reason || 'Nothing to move', tone: 'bad' }); } redraw(true); };
  function shift(i, toBag) { const r = mv(i, toBag); if (r === false || r?.ok === false) { au('deny'); toast({ title: r?.reason || 'No room', tone: 'bad' }); } else au('ui'); redraw(true); }
  V.storage = { title: () => kindOf()?.name || 'Storage', sig: () => invSig() + JSON.stringify(theBuild()?.store || 0), draw() {
    const st = G(), b = theBuild(); if (!b) return h('p', { class: 'dim empty' }, 'It is no longer there.'); const S = b.store || [], cap = kindOf().store || S.length;
    return [h('section', { class: 'col half' }, h('h2', null, 'Bag', h('small', null, used(st.inv) + ' of ' + st.invMax), btn('Store matching', () => moveAll(false, true), 'sm', { title: 'Only kinds that are already in there', key: 'G' }), btn('Store all', () => moveAll(false), 'sm', { key: 'F' })), slotGrid(st.inv, st.invMax, i => shift(i, false), { sc: 'g' })), h('section', { class: 'col half' }, h('h2', null, kindOf().name, h('small', null, used(S) + ' of ' + cap), btn('Take all', () => moveAll(true), 'sm', { key: 'R' })), slotGrid(S, cap, i => shift(i, true), { sc: 't' }))];
  } };
  V.station = { title: () => kindOf()?.name || 'Workbench', sig: invSig, draw() {
    const st = G(), key = theBuild()?.key || 'bench', list = recipesAt(key), ready = list.filter(k => affordable(RECIPES[k].cost)).length, gear = list.filter(k => RECIPES[k].gear || RECIPES[k].tech), items = list.filter(k => !gear.includes(k));
    return [h('section', { class: 'col grow', 'data-sc': 'recs' }, h('h2', null, key === 'pad' ? 'Rockets' : 'Parts', h('small', null, ready ? ready + ' ready now' : 'gather more minerals')), h('p', { class: 'dim reach' }, reachNote()), h('div', { class: 'recs' }, items.map(recipeRow)), gear.length ? [h('h2', null, 'Gear and upgrades'), h('div', { class: 'recs' }, gear.map((k, i) => recipeRow(k, items.length + i)))] : null, !list.length && h('p', { class: 'dim' }, 'No designs for this yet. Watch the Blueprints page.')),
      h('section', { class: 'col side' }, h('h2', null, 'Bag', h('small', null, used(st.inv) + ' of ' + st.invMax)), slotGrid(st.inv, st.invMax, () => {}, { sc: 'g' }))];
  } };
  let decoding = false;
  const deco = (ic, title, line, b, c = '') => h('div', { class: 'deco ' + c }, h('div', { class: 'reel' }, icn(ic, 'huge'), h('i')), h('h3', null, title), h('p', { class: 'dim' }, line), b);
  let revealed = null;
  V.decoder = { title: () => 'Decoder', sig: () => invSig() + decoding, draw() {
    const n = count('chip'), got = CHIPS.filter(unlocked).length, known = got >= CHIPS.length, sv = G().surveys || 0, all = known && sv >= SURVEY.max, pct = v => Math.round(v * SURVEY.gain * 100) + '%';
    const go = () => { if (decoding) return; decoding = true; revealed = null; redraw(true); setTimeout(() => { decoding = false; const had = new Set(CHIPS.filter(unlocked)), r = api.game.decode(station), k = r?.key || CHIPS.find(c => unlocked(c) && !had.has(c)); if (r?.ok === false) { au('deny'); toast({ title: r.reason || 'That did not work', tone: 'bad' }); } else if (!r?.survey && k) { revealed = k; queue = queue.filter(q => q.key !== k); } redraw(true); }, 900); };
    const b = !all && btn(revealed ? 'Decode another' : 'Decode a chip', go, n && !decoding ? 'main' : 'off', { disabled: !n || decoding, 'data-k': 'dec', key: 'F' });
    return [revealed && !decoding ? deco(revealed, nameOf(revealed), blurbOf(revealed) + (BUILD[revealed] ? ' Find it in the build menu.' : ' Make it at a Workbench.'), b, 'won')
      : deco('chip', all ? 'Every chip is read' : decoding ? 'Reading the chip' : n ? n + (n === 1 ? ' chip to read' : ' chips to read') : 'No chips in your bag', all ? 'Survey data speeds up the thaw by ' + pct(sv) + '.' : known ? 'Every design is yours. Each spare chip holds survey data: the whole planet thaws ' + pct(1) + ' faster. Now +' + pct(sv) + '.' : n ? 'Each chip gives one new design: gear, comforts and strong machines.' : 'Look in the crates of crashed ships. Orange diamonds on your compass lead to them.', b, decoding ? 'run' : ''),
    h('div', { class: 'chips' }, CHIPS.map((k, i) => h('span', { class: unlocked(k) ? 'got' : i === got ? 'nxt' : '', title: unlocked(k) ? nameOf(k) : 'Locked' }, icn(k, unlocked(k) ? '' : 'sil'))))];
  } };

  /* ---------- settings ---------- */
  const slider = (label, val, a, b, st, f, set) => { const o = h('output', null, f(val)); return h('label', { class: 'set' }, h('span', null, label), h('input', { type: 'range', min: a, max: b, step: st, value: val, oninput: e => { const v = +e.target.value; o.textContent = f(v); set(v); } }), o); };
  const seg = (label, k, opts) => h('div', { class: 'set' }, h('span', null, label), h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { type: 'button', class: prefs[k] === v ? 'on' : '', 'data-k': k + v, onclick: () => { setPref(k, v); au('ui'); redraw(true); } }, l))));
  let ask = null, codeOut = '';
  const p100 = v => Math.round(v * 100) + '%';
  const WORDS = [['Red', 'Dust', 'Iron', 'Cold', 'Quiet', 'Long', 'Pale', 'Ochre', 'Lost', 'Salt'], ['Harbour', 'Hollow', 'Morrow', 'Ridge', 'Lantern', 'Tide', 'Meadow', 'Anvil', 'Orchard', 'Beacon']];
  function randomSeed() { const r = a => a[Math.random() * a.length | 0]; return r(WORDS[0]) + ' ' + r(WORDS[1]) + ' ' + (10 + Math.random() * 90 | 0); }
  const seedBox = () => h('input', { type: 'text', class: 'seed', maxlength: 24, value: randomSeed(), 'aria-label': 'Planet name', spellcheck: 'false', autocomplete: 'off' });
  const fail = e => { console.warn(e); toast({ title: 'That planet could not be made', text: 'Try another name.', tone: 'bad' }); };
  V.settings = { cls: 'narrow', sig: () => '', draw() {
    const code = h('textarea', { rows: 3, spellcheck: 'false', placeholder: 'Paste a save code here', 'aria-label': 'Save code' }), seed = seedBox(), go = a => () => { ask = a; redraw(true); }; code.value = codeOut;
    const make = () => { codeOut = api.exportSave(); code.value = codeOut; code.select(); const no = () => toast({ title: 'Code selected', text: 'Copy it with Ctrl+C.' }); try { navigator.clipboard.writeText(codeOut).then(() => toast({ title: 'Code copied', tone: 'good' }), no); } catch { no(); } };
    const load = async () => { const c = codeOut; ask = null; codeOut = ''; if (!await api.importSave(c)) { toast({ title: 'That code did not work', text: 'Check that you pasted all of it.', tone: 'bad' }); redraw(true); } };
    return h('section', { class: 'col grow', 'data-sc': 'set' }, h('h2', null, 'Paused'), h('div', { class: 'row' }, btn('Continue', () => api.openPanel(null), 'main', { key: 'Esc' }), btn('Save now', () => { toast(api.save() ? { title: 'Saved', tone: 'good' } : { title: 'This browser blocks saving', text: 'Use a save code instead.', tone: 'bad' }); }, '', { key: 'K' })),
      slider('Volume', prefs.volume, 0, 1, 0.05, p100, v => setPref('volume', v)), slider('Music', prefs.music, 0, 1, 0.05, p100, v => setPref('music', v)), h('div', { class: 'set' }, h('span', null, 'Track'), h('div', { class: 'row' }, btn('Play another', () => api.audio?.nextTrack?.(), 'sm', { key: 'J' }))), seg('Sound', 'muted', [[false, 'On'], [true, 'Off']]), seg('TESS', 'tess', [['voice', 'Voice'], ['text', 'Text only'], ['off', 'Off']]), slider('Look speed', prefs.sens, 0.3, 2.5, 0.1, v => v.toFixed(1), v => setPref('sens', v)),
      api.renderer?.setFov ? slider('Field of view', prefs.fov || 72, 55, 100, 1, v => v + '\u00b0', v => setPref('fov', v)) : null, seg('Picture', 'quality', [['low', 'Fast'], ['mid', 'Balanced'], ['high', 'Best']]),
      h('div', { class: 'set' }, h('span', null, 'First-day tips'), h('div', { class: 'seg' }, [[true, 'On'], [false, 'Off']].map(([v, l]) => h('button', { type: 'button', class: tipsOn === v ? 'on' : '', onclick: () => { tipsOn = v; if (v) tipIx = {}; store.set({ tipsDone: !v }); au('ui'); hintT = 9; redraw(true); } }, l)))),
      h('h2', null, 'Save code'), h('p', { class: 'dim' }, 'Moves your planet to another browser or device.'), code,
      h('div', { class: 'row' }, ask === 'load' ? [h('span', null, 'Replace this planet?'), btn('Load it', load, 'danger'), btn('Keep playing', go(null))] : [btn('Make a code', make), btn('Load this code', () => { codeOut = code.value.trim(); if (codeOut) go('load')(); else code.focus(); })]),
      h('h2', null, 'New planet'), ask === 'new' ? [h('p', null, 'Start over? This planet is kept on the title screen as the previous one if you played it for more than 10 minutes.'), h('div', { class: 'row' }, seed, btn('Start over', () => { ask = null; Promise.resolve(api.newGame({ seed: seed.value.trim() || randomSeed() })).catch(fail); }, 'danger'), btn('Keep playing', go(null)))] : h('div', { class: 'row' }, btn('New planet', go('new'), '', { key: 'N' })),
      isTouch ? h('p', { class: 'dim ctl' }, 'Left stick walks; push it further to run. Drag to look. Hold the arrow in the air to fly.') : [h('h2', null, 'Keys'), h('div', { class: 'keylist' }, KEYS.map(([k, l]) => h('span', null, k.split(' ').map(kbd), l)))], h('p', { class: 'dim ctl' }, 'Planet: ' + (api.world?.seed ?? '')));
  } };
  V.ending = { title: () => 'A living world', cls: 'narrow', sig: () => '', draw() {
    const st = G(), n = [...api.game.builds.values()].filter(b => !BUILD[b.key]?.hidden).length, f = (v, l) => h('div', null, h('b', null, v), h('span', null, l));
    return h('section', { class: 'col grow fin' }, h('h1', null, 'You brought a planet to life.'), h('p', null, 'There was dust here, and frost, and nothing else. Now there is weather, and shade, and something grazing on the hill. The rescue ship is asking whether you want a lift home.'), h('div', { class: 'stats' }, f(mins(st.time / 60), 'on the planet'), f(num(n), 'things built'), f(fmtTX(st.tx), 'Thaw Index'), f(CHIPS.filter(unlocked).length + '/' + CHIPS.length, 'chips read')), btn('Stay a while', () => api.openPanel(null), 'main', { key: 'F' }));
  } };

  const KEYS = [['W A S D', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump, jetpack'], ['C', 'Crouch'], ['E', 'Use, pick up'], ['R', 'Take apart, turn'], ['F', 'Torch'], ['H', 'Ask TESS'], ['1 2 3', 'Drink, eat, breathe'], ['Tab', 'Bag'], ['B', 'Build'], ['T', 'Blueprints'], ['M', 'Map'], ['O', 'Orders'], ['Esc', 'Settings'], ['U', 'Hide the display']];
  const MOVE = ['W A S D', 'Choose'], FOOT = { bag: [MOVE, ['1-9', 'Make'], ['G', 'Stow'], ['F', 'Use'], ['X', 'Drop']], build: [['1-9', 'Group'], MOVE, ['F', 'Place']], blueprints: [MOVE, ['Enter', 'Details']], map: [['W A S D', 'Move'], ['+ -', 'Zoom'], ['C', 'Centre']], settings: [MOVE, ['Enter', 'Press']], station: [['1-9', 'Make'], ['Shift', 'Hold for five'], MOVE], storage: [MOVE, ['Enter', 'Move one kind']], decoder: [] };
  const TITLED = { storage: 1, station: 1, decoder: 1, ending: 1 };
  function openPanel(name) {
    name = { pause: 'settings', bench: 'station', biolab: 'station', pad: 'station' }[name] || name || null;
    if (name && !V[name]) return; const was = open;
    if (name && name !== 'ending' && TITLED[name]) station = api.game.openId ?? (target?.kind === 'build' ? target.id : lastBuild); else station = null;
    open = name; view = V[name] || null; show(sheet, !!name); cls(root, 'has-panel', !!name);
    if (!name) { body.replaceChildren(); document.activeElement?.blur?.(); return; }
    ask = null; codeOut = ''; sel = -1; revealed = null; if (view === V.blueprints) { view.once = false; bpSel = null; }
    if (name === 'build' && was !== 'build') { buildSel = null; if (buildCat === 'ready' && !catList('ready').length) buildCat = 'base'; }
    const own = !!TITLED[name]; sheet.className = 'sheet p-' + name + ' ' + (view.cls || ''); show(nav, !own); show(titleEl, own); text(titleEl, own ? view.title() : ''); show(ref.sum, !own && name !== 'settings'); const fk = FOOT[name] || []; show(foot, !!fk.length || !own); foot.replaceChildren(...[...fk, ...(own ? [['E', 'Close']] : [['Q E', 'Other menus'], ['Esc', 'Close']])].map(([k, l]) => h('span', null, k.split(' ').map(kbd), l)));
    for (const [p] of TABS) cls(tabEl[p], 'on', p === name); body.className = 'body b-' + name; body.replaceChildren(); redraw(true);
    if (name === 'blueprints') { fresh.clear(); store.set({ fresh: [] }); marks(); }
  }
  const marks = () => { const b = [...fresh].some(k => BUILD[k]); for (const p of [ref.nav_build, ref.key_build, tabEl.build]) cls(p, 'has', b); for (const p of [ref.nav_blueprints, ref.key_blueprints, tabEl.blueprints]) cls(p, 'has', fresh.size > 0); };

  // Menu keys. Every button may carry data-key; pressing that key presses the button. W A S D and the arrows move between buttons.
  const nameOfKey = e => e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : { Minus: '-', NumpadSubtract: '-', Equal: '=', NumpadAdd: '=', Escape: 'Esc' }[e.code] || e.code;
  const DIR = { W: [0, -1], ArrowUp: [0, -1], S: [0, 1], ArrowDown: [0, 1], A: [-1, 0], ArrowLeft: [-1, 0], D: [1, 0], ArrowRight: [1, 0] };
  const press = (box, key, e) => { const b = [...box.querySelectorAll('[data-key]')].find(n => n.dataset.key === key && !n.disabled && n.offsetParent); if (!b) return false; b.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: e.shiftKey })); return true; };
  function walk(box, [dx, dy]) {
    const all = [...box.querySelectorAll('button:not(:disabled), input, textarea')].filter(n => n.offsetParent); if (!all.length) return; const at = all.includes(document.activeElement) ? document.activeElement : null;
    let to = null; if (!at) to = box.querySelector('.sel') || all[0]; else { const a = at.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let bd = 1e9; for (const n of all) { if (n === at) continue; const b = n.getBoundingClientRect(), x = b.left + b.width / 2 - ax, y = b.top + b.height / 2 - ay, f = x * dx + y * dy, side = dx ? Math.max(0, Math.abs(y) - (a.height + b.height) / 2 + 4) : Math.max(0, Math.abs(x) - (a.width + b.width) / 2 + 4); if (f < 6) continue; const d = f + side * 3 + Math.abs(dx ? y : x) * .3; if (d < bd) { bd = d; to = n; } } }
    if (to) { to.focus(); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (to.classList.contains('slot') && open === 'bag') to.click(); }
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const typing = /TEXTAREA/.test(e.target.tagName) || e.target.type === 'text', slide = e.target.type === 'range', k = nameOfKey(e), take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (!playing) { if (front.hasAttribute('hidden') || front.classList.contains('load')) return; if (typing) { if (k === 'Enter') { take(); front.querySelector('.go')?.click(); } else if (k === 'Esc') { take(); e.target.blur(); } return; } if (k === 'Enter' && document.activeElement?.tagName === 'BUTTON') return; if (!e.repeat && press(front, k, e)) take(); else if (DIR[k]) { take(); walk(front, DIR[k]); } return; }
    if (!open) { if (k === 'U' && !typing && !e.repeat) { cls(root, 'no-hud', !root.classList.contains('no-hud')); take(); } return; }
    if (typing) { if (k === 'Esc') { take(); e.target.blur(); } return; }
    if (k === 'Esc' || (k === 'Tab' && slide)) { take(); api.openPanel(null); return; }
    const own = TITLED[open]; if (own && k === 'E') { take(); if (!e.repeat) api.openPanel(null); return; }
    if (!own && (k === 'Q' || k === 'E')) { take(); if (!e.repeat) { const i = TABS.findIndex(t => t[0] === open); au('ui'); api.openPanel(TABS[(i + (k === 'E' ? 1 : TABS.length - 1)) % TABS.length][0]); } return; }
    if (slide && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
    if (DIR[k]) { take(); if (view.move) view.move(...DIR[k]); else walk(body, DIR[k]); return; }
    if (press(body, k, e)) take();
  }, true);

  /* ================= title and loading ================= */
  const front = h('div', { class: 'front', hidden: true });
  // The title view: the same planet before and after, taken in the game.
  const scene = () => h('div', { class: 'scene', 'aria-hidden': 'true' }, h('i', { class: 'before' }), h('i', { class: 'after' }));
  const offHud = () => { playing = false; openPanel(null); for (const n of [hud, pad, lookZone]) show(n, false); };
  function showTitle(o = {}) {
    const { hasSave, onStart, onContinue, problem, minutes, previous, onPrevious } = o; offHud(); const seed = seedBox();
    const go = f => () => { api.audio?.unlock(); Promise.resolve().then(f).catch(e => { fail(e); showTitle(o); }); };
    front.className = 'front'; front.replaceChildren(scene(), h('div', { class: 'tt' }, h('h1', null, 'Cosmic Terraformers'), h('p', { class: 'tag' }, 'One crashed pod. One frozen planet. Bring it back to life, on foot.'), problem ? h('p', { class: 'prob' }, problem) : '',
      hasSave ? btn(['Continue', minutes ? h('small', null, mins(minutes) + ' played') : null], go(onContinue), 'main wide', { key: 'Enter' }) : '',
      h('div', { class: 'nw' }, h('label', null, h('span', null, 'Planet name'), seed), h('button', { type: 'button', class: 'btn sq', 'aria-label': 'Another name', 'data-key': 'R', onclick: () => { au('ui'); seed.value = randomSeed(); } }, glyph('rotate'))), btn(hasSave ? 'Land on a new planet' : 'Land', go(() => onStart({ seed: seed.value.trim() || randomSeed() })), (hasSave ? '' : 'main ') + 'wide go', { key: hasSave ? 'N' : 'Enter' }),
      previous ? btn(['Previous planet', h('small', null, String(previous.seed) + (previous.minutes ? ', ' + mins(previous.minutes) : ''))], go(onPrevious), 'quiet wide', { key: 'P' }) : ''));
    front.removeAttribute('hidden');
  }
  const FACTS = Object.values(BUILD).map(b => b.science).filter(x => x && x.length > 30); let factT = 0;
  function showLoading(p, label) {
    if (!front.classList.contains('load')) { offHud(); front.className = 'front load'; factT = -9e9; front.replaceChildren(scene(), h('div', { class: 'ld' }, R('ldT', h('b')), h('i', { class: 'bar' }, R('ldB', h('i'))), R('ldF', h('p')))); front.removeAttribute('hidden'); }
    bar(ref.ldB, p); text(ref.ldT, label || ''); const now = performance.now(); if (now - factT > 5000) { factT = now; text(ref.ldF, FACTS[Math.random() * FACTS.length | 0] || ''); }
  }

  /* ================= running ================= */
  let hintT = 9, markT = 9, lastRegion = null, panT = 0, airT = 0, warned = false, stride = 0, px = 0, pz = 0, ground = 'sand';
  const LOW = { o2: ['Low oxygen', 'Get back inside a pod.'], water: ['You are thirsty', 'Melt ice into a flask.'], food: ['You are hungry', 'Eat something soon.'] }; LOW.oxygen = LOW.o2;
  function start({ fresh: isNew } = {}) {
    const g = api.game, w = api.world, sv = store.get(); front.setAttribute('hidden', ''); front.className = 'front'; front.replaceChildren(); for (const n of [hud, pad, lookZone]) show(n, true);
    icons = new Map(); want = []; queue = []; clearTimeout(cardT); clearTimeout(momentT); cardT = momentT = null; moment.setAttribute('hidden', ''); cls(root, 'in-moment', false); for (const n of [cardBox, toasts, ref.feed]) n.replaceChildren();
    feedRows.clear(); mapV = null; target = null; lastBuild = station = null; wonNow = false; lastRegion = null; from = null; lowSeen = false; tipIx = {}; buildCat = 'ready'; decoding = false; done.take = done.craft = done.place = 0; setPlacing(null); setTarget(null);
    if (isNew) { fresh.clear(); store.set({ fresh: [], found: null }); } found = new Set(!isNew && sv.found?.seed === w.seed ? sv.found.ids : []); tipsOn = !!isNew && !sv.tipsDone; hintT = markT = 9; px = api.player.pos.x; pz = api.player.pos.z; marks();
    root.classList.toggle('noqk', !api.quickKeys); playing = true; tipSaid = ''; from2 = null; walked = quietT = 0; wasNight = null; wasCave = !!g.state.inCave; if (isNew) store.set({ tessSaid: [] }); helmet().reset(isNew ? [] : store.get().tessSaid || []); setTimeout(() => { if (g === api.game) say(isNew ? 'hello' : 'back'); }, 1400); for (const k of ['volume', 'music', 'muted', 'sens', 'quality', 'fov']) applyPref(k);
    const on = (ev, f) => g.on(ev, x => { if (g !== api.game) return; try { f(x || {}); } catch (e) { console.warn('ui', ev, e); } });
    on('unlock', e => { if (e.key !== revealed) unlockCard(e.key, e.track); }); on('stage', e => { const i = e.stage ?? g.state.stage; stageMoment(i); setTimeout(() => say('s' + i), 6600); });
    on('survey', e => say('survey') || toast({ title: 'Survey data read', text: 'All four measurements now rise ' + Math.round(e.n * SURVEY.gain * 100) + '% faster.', tone: 'good', time: 5000 })); on('order', o => { jobT = markT = 9; const [t, , why] = jobText(o); setTimeout(() => { if (g.state.order !== o) return; if (prefs.tess === 'off') toast({ title: 'New work order', text: t, time: 5000 }); else helmet().read((g.state.ordersDone ? 'New work order. ' : 'Head office has found your file. Your first work order. ') + t.replace('\u00d7 ', '') + '. ' + why, true); }, 600); });
    on('orderDone', e => { jobT = markT = 9; au('unlock'); const p = e.order.pay; toast({ title: e.up ? 'Promoted: ' + RANKS[e.rank][1] : 'Work order done', text: (p ? p.n + ' ' + nameOf(p.key) + (e.up ? ' and a Blueprint Chip' : '') + '. ' : '') + 'Bonus shift started.', tone: 'good', time: 5500 }); say(e.up ? 'promo' : 'done'); }); on('orderGone', () => { jobT = markT = 9; });
    on('species', e => { au('unlock'); toast({ title: SPECIES[e.key][0] + ' logged', text: SPECIES[e.key][1], tone: 'good', time: 6500 }); if (e.n === 1) say('species1'); else if (e.n === Object.keys(SPECIES).length) say('speciesAll'); });
    on('sleep', () => say('sleep')); on('launch', () => say('launch')); on('probe', e => { markT = 9; say('probe'); toast({ title: 'An old probe came down', text: 'Rare parts, ' + e.where + '. It is on your compass.', time: 7000 }); });
    on('pickup', e => { done.take += e.n || 1; feed(e.key, e.n || 1); });
    on('craft', e => { done.craft++; const r = RECIPES[e.key], k = r?.out?.key || (r ? null : e.key); if (ITEMS[k]) feed(k, e.n || r?.out.n || 1); });
    on('eat', () => au('eat')); on('drink', () => au('drink')); on('placed', e => { done.place++; markT = 9; say(e.key) || BUILD[e.key]?.tier > 2 && say('tier' + BUILD[e.key].tier); }); on('removed', () => { markT = 9; say('removed'); });
    on('crate', e => { let chip = false; for (const x of e.items || []) { const k = x.key || x[0]; feed(k, x.n || x[1] || 1); chip ||= k === 'chip'; } say(chip ? 'chip' : 'crate'); if (chip) toast({ title: 'Blueprint Chip found', text: 'Read it at a Decoder.', tone: 'good', time: 5000 }); markT = 9; });
    on('low', e => { const m = LOW[e.vital]; if (m && !say({ oxygen: 'o2' }[e.vital] || e.vital)) toast({ title: m[0], text: m[1], tone: 'bad', time: 4500 }); });
    on('faint', e => { root.classList.remove('faint'); void root.offsetWidth; root.classList.add('faint'); toast({ title: 'You blacked out', text: (e.lost ? 'Your loose minerals are where you fell: follow the green square. ' : '') + 'Parts, food and chips are still with you.', tone: 'bad', time: 9000 }); markT = 9; setTimeout(() => say('faint'), 1200); });
    on('weather', e => { const m = { dust: 'Dust storm coming in', storm: 'Thunderstorm overhead', meteor: 'Meteor shower: rare rocks are falling' }[e.weather || g.state.weather]; if (m && !say(e.weather || g.state.weather)) toast({ title: m }); });
    on('won', () => { wonNow = true; say('won'); setTimeout(endNow, 1500); });
  }
  // Warn while there is still time to walk back: air left against the way to the nearest pod, at a run, with a margin.
  function airWarn(st, v, air) {
    if (st.indoors || st.leafy || (air && !st.inCave && !api.player.inWater)) { warned = false; return; } if (warned) return;
    const p = api.player.pos; let d = 1e9; for (const b of api.game.builds.values()) if (BUILD[b.key]?.room) d = Math.min(d, Math.hypot(b.x - p.x, b.z - p.z)); if (d > 1e8) return;
    const left = v.o2 / ((1 - 0.35 * st.airFrac) * (v.food <= 0 || v.water <= 0 ? 1.6 : 1)), way = d * (st.inCave ? 1.7 : 1.3) / (7 * GEAR.boots.tiers[st.gear.boots].speed); if (way < 6 || left > way + 14 + way * 0.25) return;
    warned = true; au('low'); toast({ title: left > way ? 'Turn back now' : 'Too far to walk back', text: Math.round(left) + ' s of air. ' + Math.round(d / 10) * 10 + ' m to the nearest pod' + (left > way ? ', about ' + Math.round(way) + ' s at a run.' : '. ' + (st.inCave ? 'Use an Air Canister or find glowing plants.' : 'Use an Air Canister or build a pod here.')), tone: 'bad', time: 6500 });
  }
  const SOIL = { ice: 'ice', canyon: 'rock', highland: 'rock', volcanic: 'rock', crater: 'rock' };
  function steps() {
    const p = api.player, d = Math.hypot(p.pos.x - px, p.pos.z - pz); px = p.pos.x; pz = p.pos.z; if (!(p.grounded || p.inWater) || d > 6 || d < 0.01) return;
    stride += d; const len = p.inWater ? 2.2 : (p.speed || 0) > 6 ? 2.7 : 1.9; if (stride > len) { stride = 0; au('step', p.inWater ? 'water' : p.indoors ? 'metal' : ground); }
  }
  function update(dt) {
    const st = G(); if (!st || !playing) return;
    if (open) { if ((panT += dt) > 0.25) { panT = 0; redraw(); view?.live?.(); } } else steps();
    text(ref.tx, fmtTX(st.tx)); bar(ref.stb, st.stageProgress);
    const pw = st.power || { made: 0, used: 0 }, r1 = v => num(Math.round(v * 10) / 10), short = pw.used > pw.made; show(ref.pw, short); if (short) text(ref.pwt, 'Too little power');
    if (open) { text(ref.sumT, (STAGES[st.stage]?.name || '') + '  ' + fmtTX(st.tx) + (st.txRate > 0 ? '  +' + fmtTX(st.txRate) + '/s' : '')); text(ref.sumP, r1(pw.used) + ' of ' + r1(pw.made) + ' kW'); cls(ref.sumP, 'bad', short); }
    const v = st.vitals, air = st.stage >= 10, fo = v.o2 / (v.o2Max || 1); show(ref.vo2, !air || api.player?.inWater);
    bar(ref.bo2, fo); cls(ref.vo2, 'low', fo < 0.28); for (const k of ['water', 'food']) { bar(ref['b' + k], v[k] / 100); cls(ref['v' + k], 'low', v[k] < 22); }
    const jt = api.player.jet, flying = jt?.max > 0 && jt.fuel < 0.99; show(ref.jet, !!flying); if (flying) bar(ref.jetB, jt.fuel);
    css(ref.frost, 'opacity', (!air && fo < 0.35 ? (0.35 - fo) / 0.35 : 0).toFixed(2));
    if ((airT += dt) > 0.5) { airT = 0; airWarn(st, v, air); }
    if ((hintT += dt) > 0.5) {
      hintT = 0; for (const k of ['o2', 'water', 'food']) { const b = best(k); show(ref['q' + k], !!b); if (b) text(ref['c' + k], '\u00d7' + inBag(b)); }
      tip = tipNow(st); let line = tip ? tip.text() : ''; if (!isTouch && api.needsClick?.()) line = 'Click to look around'; text(ref.hintT, line); cls(ref.hint, 'tip', !!tip); show(ref.skip, !!tip && (isTouch || !!api.quickKeys)); show(ref.hint, !!line); show(ref.keys, tipsOn && !isTouch); watch(st, pw);
    }
    if ((jobT += dt) > 0.5) { jobT = 0; jobLine(st); }
    if ((markT += dt) > 1) { markT = 0; cSig = ''; refreshMarks(); const p = api.player.pos, r = api.world.regionAt?.(p.x, p.z), n = r?.name || ''; ground = st.stage >= 7 && r?.kind !== 'ice' && r?.kind !== 'volcanic' ? 'grass' : SOIL[r?.kind] || 'sand'; if (n !== lastRegion) { lastRegion = n; text(ref.region, n); ref.region.classList.remove('ann'); void ref.region.offsetWidth; ref.region.classList.add('ann'); } }
  }

  root.append(lookZone, hud, pad, cardBox, moment, sheet, toasts, front); for (const n of [hud, pad, lookZone, sheet, ref.place, ref.tgt, remB]) show(n, false);
  for (const k of ['volume', 'music', 'muted']) applyPref(k); drawCompass();
  return { showTitle, showLoading, start, update, setTarget, setPlacing, openPanel, isOpen: () => open || false, toast, touch, setTouch, quick, skipTip, unlockCard, stageMoment, qualityChanged() { if (!prefs.quality) toast({ title: 'Picture set to Fast', text: 'It was running slowly. Change it in Settings.' }); } };
}
