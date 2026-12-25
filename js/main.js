// Glue: boots a planet, runs the clock, routes mouse, keys and touch, saves.
import { generateWorld } from './world.js';
import { createGame } from './game.js';
import { createPlayer } from './player.js';
import { createRenderer } from './render.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { BUILD } from './data.js';

const canvas = document.getElementById('view'), root = document.getElementById('ui');
const SAVE_KEY = 'longthaw.foot.v1', PREV_KEY = 'longthaw.foot.prev.v1';
const params = new URLSearchParams(location.search);
const audio = createAudio();

let world = null, game = null, player = null, renderer = null, ui = null;
let playing = false, booting = false, placing = null, target = null, sens = 1, dragLook = false;
const keys = new Set();

/* ---------- saving ---------- */
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const snapshot = () => playing ? { v: 1, seed: world.seed, minutes: Math.round(game.state.time / 60), game: game.serialize() } : null;
// One tab owns the save: the last one that opened a planet or pressed Save now. An older tab must not write over it.
const TAB_KEY = 'longthaw.foot.tab', TAB = Math.random().toString(36).slice(2); let warned = '';
const usable = s => typeof s?.game === 'object' && s.game?.v === 1 && !!s.game.s && typeof s.game.s === 'object' && !Array.isArray(s.game.s);
function save(claim = false) {
  const s = snapshot(); if (!s) return false; const owner = read(TAB_KEY), warn = (k, title, text) => { if (warned !== k) { warned = k; ui.toast({ title, text, tone: 'bad' }); } };
  if (claim) write(TAB_KEY, TAB); else if (owner && owner !== TAB) { warn('tab', 'Open in another tab', 'This one no longer saves by itself. Press Save now in the menu to keep this one.'); return false; }
  if (write(SAVE_KEY, s)) { warned = ''; return true; }
  if (!claim) warn('full', 'Could not save', 'Storage is full or blocked. Make a save code in the menu.'); return false;
}
const exportSave = () => { const s = snapshot(); return s ? btoa(unescape(encodeURIComponent(JSON.stringify(s)))) : ''; };
async function importSave(code) {
  let s; try { s = JSON.parse(decodeURIComponent(escape(atob(String(code).trim())))); } catch { return false; }
  if (booting || s?.v !== 1 || typeof s.seed !== 'string' || !usable(s)) return false;
  const back = snapshot();
  try { await boot({ seed: s.seed, saved: s }); return true; }
  catch (e) { console.warn('Save code refused:', e.message); if (back) await boot({ seed: back.seed, saved: back }); return false; }
}
function keepReplaced(saved) { const old = read(SAVE_KEY); if (usable(old) && old.minutes > 10 && !(saved && saved.seed === old.seed && saved.game.s.time >= old.game.s?.time)) write(PREV_KEY, old); }

/* ---------- mouse lock ---------- */
const isLocked = () => document.pointerLockElement === canvas;
let refusals = 0;   // refused clicks in a row. Only after three does the game switch to hold-and-drag looking.
function lockMouse(fromClick = false) {
  if (!playing || matchMedia('(pointer:coarse)').matches) return;
  const fail = () => { if (fromClick && ++refusals >= 3 && !dragLook) { dragLook = true; ui.toast({ title: 'Hold and drag to look', text: 'This browser will not lock the mouse here.', tone: 'info' }); } };
  try { const p = canvas.requestPointerLock?.(); if (p?.catch) p.catch(fail); else if (!canvas.requestPointerLock) fail(); } catch { fail(); }
}
let hadLock = false, skipMove = false;   // the first move after locking can be a jump
document.addEventListener('pointerlockchange', () => {
  if (isLocked() && ui.isOpen()) { hadLock = false; document.exitPointerLock(); return; }   // the lock came late, after a panel opened
  if (isLocked()) { skipMove = true; hadLock = true; dragLook = false; refusals = 0; return; }
  held.left = false;
  if (hadLock && playing && !ui.isOpen()) { if (placing) cancelPlacing(); else openPanel('settings'); } // Esc in the browser releases the mouse first
  hadLock = false;
});
function openPanel(name) {
  if (name) { if (placing) cancelPlacing(); keys.clear(); held.left = false; if (isLocked()) { hadLock = false; document.exitPointerLock(); } }
  ui.openPanel(name);
  if (!name) lockMouse();
}

/* ---------- building ---------- */
function startPlacing(key) { placing = { key, rot: 0, spot: null }; ui.openPanel(null); lockMouse(); updateGhost(); }
function cancelPlacing() { placing = null; renderer?.setGhost(null); ui.setPlacing(null); }
function updateGhost() {
  if (!placing) return;
  const s = player.placeSpot(placing.key, placing.rot); placing.spot = s;
  const afford = game.canAfford(placing.key), ok = s.ok && afford;
  renderer.setGhost(placing.key, s.x, s.y, s.z, s.ry, ok);
  ui.setPlacing({ key: placing.key, ok, reason: s.ok ? (afford ? '' : 'Not enough materials') : s.reason });
}
function confirmPlace() {
  updateGhost(); const s = placing?.spot; if (!s) return;
  const r = s.ok ? game.place(placing.key, s.x, s.y, s.z, s.ry) : s;
  if (!r.ok) { audio.play('deny'); ui.toast({ title: 'Can\u2019t build here', text: r.reason, tone: 'bad' }); return; }
  audio.play('place'); renderer.swing('place');
  if (!(keys.has('ShiftLeft') || keys.has('ShiftRight')) || !game.canAfford(placing.key)) cancelPlacing();   // Shift keeps placing
}

/* ---------- using things ---------- */
const held = { left: false, use: false }; let useCool = 0;
const PANEL_FOR = { storage: 'storage', bench: 'station', biolab: 'station', decoder: 'decoder' };
function use() {
  if (!target) return;
  const r = game.interact(target) || {};
  if (r.open || PANEL_FOR[r.panel]) { openPanel(r.open || PANEL_FOR[r.panel]); return; }
  if (r.ok === false) { if (r.reason) { audio.play('deny'); ui.toast({ title: r.reason, tone: 'bad' }); } }
  else renderer.swing(target.kind === 'pickup' ? 'mine' : 'use');
}
let sure = {};
function tryRemove() {
  if (target?.kind !== 'build') return;
  const b = game.builds.get(target.id), now = performance.now();   // rooms and full stores ask twice, so a stray R does no harm
  if (b && b.key !== 'lander' && (BUILD[b.key]?.room || (b.store?.length && !BUILD[b.key].makes)) && !(sure.id === b.id && now - sure.t < 3000)) { sure = { id: b.id, t: now }; audio.play('ui'); ui.toast({ title: 'Press again to take it apart', text: game.nameOf(b.key) }); return; }
  const r = game.remove(target.id); audio.play(r.ok ? 'remove' : 'deny');
  if (r.reason) ui.toast({ title: r.reason, tone: r.ok ? 'info' : 'bad' });
}
function primary() { if (placing) confirmPlace(); else { use(); useCool = 0.28; } }

/* ---------- input ---------- */
let drag = null;
canvas.addEventListener('mousedown', e => {
  audio.unlock(); if (!playing || ui.isOpen()) return;
  if (!isLocked() && !dragLook) { lockMouse(true); return; }
  if (e.button === 0) { if (dragLook) drag = { x: e.clientX, y: e.clientY, d: 0 }; else { primary(); held.left = !placing; } }
  if (e.button === 2) { if (placing) cancelPlacing(); }
});
addEventListener('mouseup', e => { if (e.button === 0) { held.left = false; if (drag && drag.d < 6 && playing) primary(); drag = null; } });
addEventListener('mousemove', e => {
  if (!playing || ui.isOpen()) return;
  if (isLocked() && skipMove) { skipMove = false; return; }
  if (isLocked()) player.look(clampMove(e.movementX) * 0.0022 * sens, clampMove(e.movementY) * 0.0022 * sens);
  else if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.d += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; player.look(dx * 0.005 * sens, dy * 0.005 * sens); }
});
const clampMove = v => Math.max(-220, Math.min(220, v || 0));  // browsers sometimes report one huge jump
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { if (placing) { e.preventDefault(); rotate(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
const rotate = d => { if (placing) { placing.rot += d * Math.PI / 12; updateGhost(); } };

const PANEL_KEYS = { Tab: 'bag', KeyI: 'bag', KeyB: 'build', KeyQ: 'build', KeyT: 'blueprints', KeyM: 'map', KeyO: 'orders' };
addEventListener('keydown', e => {
  if (!playing || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  const panel = PANEL_KEYS[e.code];
  if (panel) { e.preventDefault(); if (!e.repeat) { const was = ui.isOpen(); openPanel(was === panel || was === true ? null : panel); } return; }
  if (e.code === 'Escape') { if (placing) cancelPlacing(); else openPanel(ui.isOpen() ? null : 'settings'); return; }
  if (ui.isOpen()) return;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code); if (e.repeat) return;
  if (e.code === 'KeyE') { use(); useCool = 0.28; }
  else if (e.code === 'KeyR') { if (placing) rotate(1); else tryRemove(); }
  else if (e.code === 'KeyF') game.toggleTorch?.();
  else if (e.code === 'Digit1') ui.quick?.('water');
  else if (e.code === 'Digit2') ui.quick?.('food');
  else if (e.code === 'Digit3') ui.quick?.('o2');
  else if (e.code === 'KeyH') ui.skipTip?.();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); held.left = false; });
const K = (...c) => c.some(x => keys.has(x));
function input() {
  const t = ui.touch || {}, i = {
    fwd: (K('KeyW', 'ArrowUp') ? 1 : 0) - (K('KeyS', 'ArrowDown') ? 1 : 0) + (t.fwd || 0),
    right: (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0) + (t.right || 0),
    jump: K('Space') || !!t.jump, jet: K('Space') || !!t.jet || !!t.jump, run: K('ShiftLeft', 'ShiftRight') || !!t.run, crouch: K('KeyC'),
  };
  return ui.isOpen() ? { fwd: 0, right: 0, jump: false, jet: false, run: false, crouch: false } : i;
}

// How loud the nearest running machine is, 0..1.
function humNear() {
  let h = 0; const p = player.pos;
  for (const b of game.builds.values()) if (b.on) { const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < 18) h = Math.max(h, 1 - d / 18); }
  return h;
}
let wasGrounded = true, fall = 0, jetT = 0, thunderT = 9;
function moveSounds(dt) {
  if (!player.grounded) fall = Math.min(fall, player.vel.y); else { if (!wasGrounded && fall < -4) audio.play('land'); fall = 0; }
  wasGrounded = player.grounded;
  if (player.jet?.on && (jetT -= dt) <= 0) { jetT = 0.25; audio.play('jet'); }
  if (game.state.weather === 'storm' && (thunderT -= dt) <= 0) { thunderT = 6 + Math.random() * 14; renderer.lightning?.(); setTimeout(() => audio.play('thunder'), 400 + Math.random() * 1800); }
}

/* ---------- clock ---------- */
// Keeps the picture smooth: draws slightly fewer pixels when frames run long, and goes back up when there is room.
const coarse = matchMedia('(pointer:coarse)').matches, MIN = coarse ? 0.55 : 0.7, SLOW = coarse ? 0.0215 : 0.0195, ROOM = coarse ? 0.0182 : 0.0172;
let scale = 1, avg = 0.016, scaleT = 0, calm = 0;
function tuneScale(raw) {
  avg += (Math.min(raw, 0.1) - avg) * 0.04; if ((scaleT += raw) < 1.5) return; scaleT = 0;
  if (avg > SLOW && scale > MIN) { scale = Math.max(MIN, scale - (avg > 0.03 ? 0.15 : 0.08)); calm = 0; }
  else if (avg < ROOM && scale < 1) { if (++calm < 8) return; calm = 0; scale = Math.min(1, scale + 0.1); }
  else return;
  renderer.setScale(scale);
}
let last = 0, uiT = 0, saveT = 0, ambT = 0, slow = 0, autoLow = false, quality = 'mid';   // players can pick 'high' in Settings
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min((now - last) / 1000, 0.5), dt = Math.min(raw, 0.1); last = now;
  if (!renderer || booting) return;
  if (playing) {
    const paused = ui.isOpen() === 'settings' || ui.isOpen() === 'pause' || document.hidden;
    if (!paused) {
      const inp = input(); let left = dt;
      while (left > 1e-4) { const h = Math.min(left, 1 / 40); player.step(h, inp); left -= h; }
      game.step(dt); moveSounds(dt);
    }
    if (placing) updateGhost();
    target = placing || ui.isOpen() ? null : player.target();
    renderer.setHighlight(target); ui.setTarget(target);
    useCool -= dt; if ((held.left || K('KeyE')) && target?.kind === 'pickup' && useCool <= 0) { use(); useCool = 0.28; }
    if ((uiT += dt) > 0.066) { ui.update(uiT); uiT = 0; }
    if ((ambT += dt) > 0.5) {
      ambT = 0; const s = game.state;
      const cv = s.inCave; audio.setPlace(cv ? 1 : 0, s.day < 0.22 || s.day > 0.78 ? 1 : 0); audio.setAmbience({ wind: cv ? 0.12 : Math.max(0.15, 1 - s.stage / 9), rain: cv ? 0 : s.weather === 'rain' ? 1 : s.weather === 'storm' ? 1.4 : 0, water: cv ? 0.3 : player.inWater ? 1 : s.waterFrac * 0.4, life: cv ? 0 : Math.max(0, (s.stage - 6) / 6), indoor: player.indoors || cv ? 1 : 0, hum: humNear(), music: s.stage / 12 });
    }
    if ((saveT += dt) > 25) { saveT = 0; save(); }
    if (!document.hidden && game.state.time > 4) tuneScale(raw);
    if (!autoLow && scale <= MIN + 0.01 && !document.hidden && game.state.time > 6) { slow = raw > (coarse ? 0.042 : 0.03) ? slow + 1 : Math.max(0, slow - 2); if (slow > 150) { autoLow = true; quality = 'low'; renderer.setQuality('low'); ui.qualityChanged?.('low'); } }
  }
  renderer.update(dt, player); renderer.render();
}
const resize = () => renderer?.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5));
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
addEventListener('pagehide', () => save());

/* ---------- boot ---------- */
const api = {
  get game() { return game; }, get player() { return player; }, get renderer() { return renderer; }, get world() { return world; }, audio,
  quickKeys: true, startPlacing, cancelPlacing, rotatePlacing: () => rotate(1), confirmPlacing: () => placing && confirmPlace(), use: primary, remove: tryRemove, openPanel,
  newGame: o => boot({ seed: o.seed }), save: () => save(true), exportSave, importSave, lockMouse: () => lockMouse(), isLocked, needsClick: () => playing && !isLocked() && !dragLook && !matchMedia('(pointer:coarse)').matches, setQuality: q => { autoLow = true; quality = q; renderer?.setQuality(q); }, setSens: v => { sens = v; },
};
ui = createUI(root, api);
function wire() {
  const p = n => () => audio.play(n);
  game.on('unlock', p('unlock')); game.on('chip', p('decode')); game.on('stage', p('stage')); game.on('pickup', p('pickup')); game.on('craft', p('craft'));
  game.on('crate', p('crate')); game.on('low', p('low')); game.on('faint', () => { audio.play('faint'); renderer.shake(1); if (placing) cancelPlacing(); if (ui.isOpen() && ui.isOpen() !== 'settings') openPanel(null); });   // you wake elsewhere: no reaching into the far store
  game.on('teleport', q => { player.pos.x = q.x; player.pos.y = q.y; player.pos.z = q.z; });
}
async function boot({ seed, saved }) {
  if (saved && !usable(saved)) throw new Error('not a save');   // never start a fresh planet over a damaged one
  if (playing) save();
  playing = false; booting = true; placing = null; target = null; keys.clear();
  try {
    ui.showLoading(0, 'Entering orbit');
    const w = await generateWorld({ seed, onProgress: (a, l) => ui.showLoading(a * 0.8, l) });
    const g = createGame(w, saved?.game), pl = createPlayer(w, g);
    ui.showLoading(0.85, 'Landing'); await new Promise(r => setTimeout(r, 30));
    keepReplaced(saved);
    renderer?.dispose(); renderer = null;
    world = w; game = g; player = pl; ui.showLoading(0.87, 'Setting up the view'); await new Promise(r => setTimeout(r, 20)); renderer = createRenderer(canvas, w, g);
    renderer.setQuality(quality); renderer.setScale(scale);
    resize(); wire(); await renderer.prepare(q => ui.showLoading(0.88 + q * 0.12, 'Unpacking machines')); renderer.update(0.016, player); renderer.render();
    playing = true; ui.start({ fresh: !saved }); ui.update(0); warned = ''; save(true); lockMouse();
  } finally { booting = false; }
}
const existing = read(SAVE_KEY), previous = read(PREV_KEY);
const latest = () => { const now = read(SAVE_KEY), s = usable(now) ? now : existing; return { seed: s.seed, saved: s }; };   // another tab may have played on since
const title = (hasSave, problem) => ui.showTitle({
  hasSave, problem, minutes: existing?.minutes, previous: usable(previous) ? previous : null,
  onStart: o => boot({ seed: o.seed }),
  onContinue: () => boot(latest()).catch(e => { console.warn(e); title(false, 'That save could not be opened. Start a new planet below.'); }),
  onPrevious: () => boot({ seed: previous.seed, saved: previous }).catch(e => { console.warn(e); title(hasSave, 'The previous planet could not be opened.'); }),
});
title(!!existing?.game);
requestAnimationFrame(t => { last = t; frame(t); });
if (params.has('auto')) boot({ seed: params.get('auto') || 'test' });
window.__game = api;
