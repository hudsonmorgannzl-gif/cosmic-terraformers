// Cosmic Terraformers - sound effects are synthesised here with WebAudio. The score is six original pieces in music/ (made by music/score.py in the project).
//
//   createAudio() -> { unlock(), play(name, opt), setAmbience({wind,rain,water,life,indoor,music,hum}), setVolume(0..1), setMusicVolume(0..1), setMuted(b), muted, volume }
//   play('step', 'sand'|'rock'|'metal'|'grass'|'water'|'ice')   opt is the surface; 'jet' may be called every frame while thrusting.
//   Ambience values are 0..1. indoor muffles the outside and lifts the machine hum; music is the warmth of the score (stage/12).
//
// Outside beds -> outdoor low-pass -> amb; everything -> master -> gentle low-pass -> limiter. Every voice has a soft attack.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
// Minimum gap between two plays of the same sound; also swallows duplicate calls from game code and UI.
const GAP = { step: 0.16, pickup: 0.04, ui: 0.04, craft: 0.06, deny: 0.25, unlock: 0.5, stage: 3, low: 4, faint: 3, thunder: 2, jet: 0.09, land: 0.2, crate: 0.4, place: 0.12, drink: 0.4, eat: 0.4 };

export function createAudio() {
  let ctx = null, master, sfx, amb, outside, music, score, limitIn, verb, noise, layers = null;
  let muted = false, volume = 0.8, musicVol = 0.8;
  let musicTimer = 0, lifeTimer = 0, gustTimer = 0, chord = 0;
  const last = {};
  const mix = { wind: 0.7, rain: 0, water: 0, life: 0, indoor: 0, music: 0, hum: 0 };

  function makeNoise(seconds) {
    // Pink-ish noise (Paul Kellet's filter), with the ends cross-faded so the loop has no click.
    const sr = ctx.sampleRate, n = (seconds * sr) | 0, f = (0.5 * sr) | 0;
    const raw = new Float32Array(n + f);
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913;
      raw[i] = (a + b + c + w * 0.1848) * 0.16;
    }
    const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = i < f ? raw[i] * (i / f) + raw[n + i] * (1 - i / f) : raw[i];
    return buf;
  }

  function makeRoom() {
    const sr = ctx.sampleRate, n = (sr * 2.6) | 0, buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n, k = 0.35 - 0.3 * t;               // the tail gets darker as it fades
        lp += k * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.pow(1 - t, 2.6) * Math.min(1, i / 300);
      }
    }
    const c = ctx.createConvolver(); c.buffer = buf; return c;
  }

  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  function loop(to, rate = 1) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate;
    s.connect(to); s.start(0, Math.random() * 5); return s;
  }

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return false; }
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.25;
    limit.connect(ctx.destination); limitIn = limit; score = gain(0, limit);   // the score skips the soft filter the effects go through
    master = gain(0, filt('lowpass', 7500, 0.3, limit));
    sfx = gain(0.75, master); amb = gain(0.5, master); music = gain(0.42 * musicVol, master);
    outside = filt('lowpass', 7000, 0.3, amb);
    noise = makeNoise(7);
    verb = makeRoom(); verb.connect(gain(0.9, master));
    sfx.connect(gain(0.14, verb)); music.connect(gain(0.8, verb));

    const windOut = gain(0, outside), rainOut = gain(0, outside), waterOut = gain(0, outside), leafOut = gain(0, outside), bugOut = gain(0, outside), humOut = gain(0, amb);
    const windLow = filt('bandpass', 260, 0.8, windOut);
    const whistleGain = gain(0.12, windOut), whistle = filt('bandpass', 720, 5, whistleGain);
    loop(windLow, 0.7); loop(whistle, 0.9);
    loop(filt('bandpass', 1900, 0.35, gain(0.55, rainOut)), 1.15); loop(filt('lowpass', 420, 0.4, gain(0.5, rainOut)), 0.9);
    const swell = gain(0.6, waterOut), lap = gain(0.1, waterOut);
    loop(filt('lowpass', 520, 0.4, swell), 0.8); loop(filt('bandpass', 1400, 0.7, lap), 1);
    loop(filt('bandpass', 3000, 0.5, leafOut), 1);
    const osc = (f, to, type = 'sine') => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    osc(0.11, gain(0.32, swell.gain)); osc(0.17, gain(0.08, lap.gain));
    // Insects: a high soft tone whose level flutters.
    const flutter = gain(0.5, bugOut); osc(3900, flutter); osc(4130, flutter); osc(23, gain(0.5, flutter.gain));
    // Machines: a low fifth with slow beating.
    const humLp = filt('lowpass', 240, 0.5, humOut);
    osc(55, gain(0.5, humLp)); osc(55.35, gain(0.4, humLp)); osc(82.6, gain(0.22, humLp), 'triangle'); loop(filt('bandpass', 180, 1.2, gain(0.25, humOut)), 0.6);
    layers = { windOut, rainOut, waterOut, leafOut, bugOut, humOut, windLow, whistle, whistleGain };
    applyMix(0.1);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });
    gust(); nextPiece(1.5); schedLife(3000);
    return true;
  }

  function applyMix(tc = 1.6) {
    if (!layers) return;
    const t = ctx.currentTime, set = (p, v, k = tc) => p.setTargetAtTime(v, t, k), dry = 1 - mix.indoor * 0.55;
    set(layers.windOut.gain, (0.05 + mix.wind * 0.55) * dry);
    set(layers.rainOut.gain, mix.rain * 0.5 * (1 - mix.indoor * 0.35));
    set(layers.waterOut.gain, mix.water * 0.5 * dry);
    set(layers.leafOut.gain, mix.life * 0.05 * dry);
    set(layers.bugOut.gain, Math.max(0, mix.life - 0.35) * 0.006 * dry);
    set(layers.humOut.gain, mix.hum * (0.16 + mix.indoor * 0.12), 0.5);
    set(outside.frequency, 7000 * Math.pow(0.075, mix.indoor), 0.25);
  }

  function gust() {
    clearTimeout(gustTimer);
    if (layers && ctx.state === 'running') {
      const t = ctx.currentTime;
      layers.windLow.frequency.setTargetAtTime(rnd(170, 420), t, 1.8);
      layers.whistle.frequency.setTargetAtTime(rnd(480, 980), t, 2.2);
      layers.whistleGain.gain.setTargetAtTime(rnd(0.02, 0.2) * (0.2 + mix.wind), t, 2);
    }
    gustTimer = setTimeout(gust, rnd(2500, 6000));
  }

  // One soft voice. Peak level `v`, attack `a`, then an exponential fall over `d` seconds.
  function tone({ f, f2, type = 'sine', t = 0, a = 0.008, d = 0.3, v = 0.2, to = sfx, cut, pan = 0 }) {
    const t0 = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + a + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    let head = o;
    if (cut) { const b = filt('lowpass', cut, 0.4); o.connect(b); head = b; }
    head.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to);
    o.start(t0); o.stop(t0 + a + d + 0.05);
  }
  function hiss({ type = 'lowpass', f, f2, q = 0.7, t = 0, a = 0.005, d = 0.2, v = 0.2, to = sfx }) {
    const t0 = ctx.currentTime + t, s = ctx.createBufferSource(), g = ctx.createGain(), b = filt(type, f, q, g);
    s.buffer = noise; s.loop = true;
    b.frequency.setValueAtTime(f, t0);
    if (f2) b.frequency.exponentialRampToValueAtTime(f2, t0 + a + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    s.connect(b); g.connect(to); s.start(t0, Math.random() * 5); s.stop(t0 + a + d + 0.05);
  }
  // A struck metal bar: a fundamental plus one quiet inharmonic partial.
  function bell(n, t, v, d = 1.6, to = sfx) {
    const f = NOTE(n);
    tone({ f, t, a: 0.012, d, v, to });
    tone({ f: f * 2.76, t, a: 0.006, d: d * 0.25, v: v * 0.12, to });
  }

  let foot = 0, combo = 0, comboAt = 0;
  const STEP = {
    sand(k, p) { hiss({ type: 'bandpass', f: 620 * k, f2: 380, q: 0.7, a: 0.012, d: 0.11, v: 0.2 }); tone({ f: 88 * k, f2: 58, a: 0.005, d: 0.07, v: 0.09, pan: p }); },
    rock(k, p) { hiss({ type: 'bandpass', f: 1300 * k, q: 1, a: 0.003, d: 0.045, v: 0.15 }); tone({ f: 125 * k, f2: 75, a: 0.003, d: 0.06, v: 0.12, pan: p }); },
    metal(k, p) { tone({ f: 215 * k, f2: 190, a: 0.003, d: 0.11, v: 0.07, pan: p }); tone({ f: 497 * k, a: 0.003, d: 0.07, v: 0.018, pan: p }); hiss({ type: 'bandpass', f: 900 * k, q: 1.2, a: 0.002, d: 0.04, v: 0.12 }); },
    grass(k) { hiss({ type: 'bandpass', f: 2100 * k, f2: 1300, q: 0.6, a: 0.02, d: 0.1, v: 0.09 }); hiss({ f: 320 * k, a: 0.006, d: 0.07, v: 0.13 }); },
    water(k, p) { hiss({ type: 'bandpass', f: 800 * k, f2: 1500, q: 0.8, a: 0.02, d: 0.16, v: 0.16 }); tone({ f: 330 * k, f2: 560, t: 0.05, a: 0.008, d: 0.07, v: 0.03, pan: p }); },
    ice(k, p) { hiss({ type: 'bandpass', f: 1900 * k, q: 1.6, a: 0.003, d: 0.05, v: 0.12 }); hiss({ type: 'bandpass', f: 1100 * k, q: 1.4, t: 0.035, a: 0.004, d: 0.06, v: 0.1 }); tone({ f: 105 * k, f2: 70, a: 0.004, d: 0.06, v: 0.08, pan: p }); },
  };
  const FX = {
    step(s) { foot = -foot || 0.12; (STEP[s] || STEP.sand)(rnd(0.9, 1.1), foot); },
    ui() { const k = rnd(0.96, 1.05); hiss({ type: 'bandpass', f: 1500 * k, q: 1.2, a: 0.002, d: 0.022, v: 0.16 }); tone({ f: 430 * k, f2: 320, a: 0.003, d: 0.045, v: 0.06 }); },
    // Picking up several things in a row climbs a pentatonic scale.
    pickup() {
      const now = ctx.currentTime; combo = now - comboAt < 2.2 ? Math.min(combo + 1, 7) : 0; comboAt = now;
      const n = 67 + [0, 2, 4, 7, 9, 12, 14, 16][combo];
      hiss({ type: 'bandpass', f: 1100, q: 1.4, a: 0.003, d: 0.05, v: 0.16 }); tone({ f: NOTE(n), a: 0.006, d: 0.16, v: 0.1 }); tone({ f: NOTE(n + 12), t: 0.05, a: 0.008, d: 0.2, v: 0.035 });
    },
    craft() { hiss({ type: 'bandpass', f: 700, f2: 1700, q: 1.4, a: 0.05, d: 0.16, v: 0.18 }); tone({ f: 165, f2: 120, a: 0.004, d: 0.1, v: 0.18 }); bell(74, 0.16, 0.1, 0.5); bell(81, 0.24, 0.07, 0.7); },
    place() { tone({ f: 150, f2: 58, a: 0.005, d: 0.26, v: 0.4 }); hiss({ f: 900, f2: 200, a: 0.004, d: 0.16, v: 0.28 }); hiss({ type: 'bandpass', f: 1200, q: 2, t: 0.11, a: 0.003, d: 0.05, v: 0.14 }); bell(62, 0.14, 0.09, 0.8); bell(69, 0.22, 0.07, 1); },
    remove() { hiss({ type: 'bandpass', f: 1500, f2: 420, q: 1, a: 0.02, d: 0.26, v: 0.2 }); tone({ f: 190, f2: 95, a: 0.01, d: 0.24, v: 0.18 }); },
    deny() { tone({ f: 185, a: 0.01, d: 0.11, v: 0.17, type: 'triangle', cut: 650 }); tone({ f: 147, t: 0.12, a: 0.01, d: 0.18, v: 0.17, type: 'triangle', cut: 550 }); },
    unlock() { [62, 69, 74, 78].forEach((n, i) => bell(n, i * 0.085, 0.13, 1.5)); bell(81, 0.4, 0.1, 2.2); tone({ f: NOTE(50), a: 0.08, d: 1.4, v: 0.12 }); },
    stage() {
      [50, 57, 62, 66, 69, 74, 78].forEach((n, i) => bell(n, 0.3 + i * 0.16, 0.12, 3));
      [[38, 0], [45, 0.2], [43, 2], [50, 2.2], [38, 3.8]].forEach(([n, t]) => { tone({ f: NOTE(n), t, a: 0.6, d: 3, v: 0.13 }); tone({ f: NOTE(n + 12) * 1.003, t, a: 0.8, d: 2.6, v: 0.05, type: 'triangle', cut: 700 }); });
      hiss({ type: 'bandpass', f: 300, f2: 1700, a: 1.1, d: 2.2, v: 0.1 }); bell(86, 2.4, 0.06, 3); bell(81, 2.7, 0.06, 3);
    },
    crate() { hiss({ type: 'bandpass', f: 500, f2: 1300, q: 0.8, a: 0.06, d: 0.3, v: 0.22 }); tone({ f: 120, f2: 80, a: 0.005, d: 0.14, v: 0.25 }); bell(69, 0.24, 0.08, 0.8); bell(76, 0.34, 0.08, 1); },
    drink() { for (let i = 0; i < 3; i++) tone({ f: rnd(300, 360), f2: rnd(520, 620), t: i * 0.15, a: 0.02, d: 0.09, v: 0.12 }); },
    eat() { for (let i = 0; i < 3; i++) hiss({ type: 'bandpass', f: rnd(800, 1200), q: 1, t: i * 0.14, a: 0.006, d: 0.07, v: 0.18 }); },
    low() { bell(69, 0, 0.12, 0.6); bell(65, 0.22, 0.12, 1); },
    faint() { tone({ f: 220, f2: 55, a: 0.1, d: 2, v: 0.26 }); hiss({ f: 900, f2: 90, a: 0.2, d: 1.9, v: 0.3 }); tone({ f: 58, a: 0.02, d: 0.2, v: 0.35 }); tone({ f: 58, t: 0.7, a: 0.02, d: 0.25, v: 0.25 }); },
    jet() { hiss({ type: 'bandpass', f: rnd(420, 560), q: 0.6, a: 0.05, d: 0.2, v: 0.15 }); hiss({ f: 160, a: 0.04, d: 0.2, v: 0.16 }); },
    land() { tone({ f: 98, f2: 48, a: 0.004, d: 0.15, v: 0.3 }); hiss({ f: 700, f2: 240, a: 0.005, d: 0.14, v: 0.24 }); },
    decode() { for (let i = 0; i < 9; i++) tone({ f: NOTE(74 + pick([0, 3, 5, 7, 10, 12])), t: i * 0.075, a: 0.006, d: 0.06, v: 0.045 }); bell(74, 0.78, 0.1, 1.2); bell(81, 0.88, 0.09, 1.6); },
    thunder() { const t = rnd(0.1, 0.8); hiss({ f: 420, f2: 60, t, a: 0.08, d: 3.2, v: 0.42 }); hiss({ f: 200, f2: 50, t: t + 0.6, a: 0.5, d: 3, v: 0.3 }); tone({ f: 52, f2: 30, t, a: 0.06, d: 2.2, v: 0.25 }); },
  };

  // The score: one piece, then a quiet gap, then another that fits the planet now. Loaded one at a time, so a phone never holds more than one.
  let now = null, wait = 0, lastPiece = '', token = 0, scoreOk = true, cave = 0, night = 0;
  const choose = () => {
    if (cave) return 'under-the-ice'; const w = mix.music, set = w < 0.2 ? ['the-long-road', 'red-silence'] : w < 0.55 ? ['the-long-road', 'first-rain', 'red-silence'] : ['green-returning', 'first-rain', 'the-long-road'];
    if (night && lastPiece !== 'night-watch' && Math.random() < 0.65) return 'night-watch'; const left = set.filter((x) => x !== lastPiece); return lastPiece ? pick(left) : set[0];
  };
  function nextPiece(delay) {
    clearTimeout(wait); const id = ++token;
    wait = setTimeout(async () => {
      if (!scoreOk) return schedMusic(0); if (ctx.state !== 'running' || muted || musicVol <= 0) return nextPiece(3);
      const name = choose();
      try {
        const q = await fetch(new URL('../music/' + name + '.mp3', import.meta.url)); if (!q.ok) throw new Error('music ' + q.status); const buf = await ctx.decodeAudioData(await q.arrayBuffer()); if (id !== token) return;
        const src = ctx.createBufferSource(), g = gain(1, score); src.buffer = buf; src.connect(g); src.start(); lastPiece = name; now = { src, g, name };
        src.onended = () => { g.disconnect(); if (now?.src === src) { now = null; nextPiece(rnd(35, 80)); } };
      } catch (e) { console.warn('score:', e.message); scoreOk = false; schedMusic(500); }   // no files: fall back to the small built-in score
    }, delay * 1000);
  }
  function fadePiece(then, secs = 4) { if (now) { const { src, g } = now; now = null; g.gain.setTargetAtTime(0, ctx.currentTime, secs / 3); setTimeout(() => { try { src.stop(); } catch { /* over already */ } }, secs * 1300); } if (scoreOk) nextPiece(then); }

  // Fallback music: a slow pad and a few notes, then a long gap. Bare fifths on the dead planet, minor when water comes, open major with life.
  const SCORE = [
    { scale: [0, 7, 0, 5, 10], roots: [38, 38, 36], pad: [0, 7] },
    { scale: [0, 2, 3, 5, 7, 10], roots: [38, 34, 41, 36], pad: [0, 7, 12] },
    { scale: [0, 2, 4, 7, 9, 11], roots: [38, 43, 35, 45], pad: [0, 7, 14, 16] },
  ];
  function schedMusic(ms) {
    clearTimeout(musicTimer);
    musicTimer = setTimeout(() => {
      const w = mix.music;
      if (ctx.state === 'running' && !muted && musicVol > 0) {
        const S = SCORE[w > 0.5 ? 2 : w > 0.2 ? 1 : 0], root = S.roots[chord++ % S.roots.length];
        S.pad.forEach((n, i) => {
          const f = NOTE(root + n + (i > 1 ? 12 : 0)), v = 0.1 / (1 + i * 0.7);
          tone({ f, t: i * 0.35, a: 2.2, d: 7, v, to: music, pan: (i % 2 ? 0.4 : -0.4) }); tone({ f: f * 1.004, t: i * 0.35, a: 2.6, d: 6, v: v * 0.45, to: music, type: 'triangle', cut: 380 + w * 500 });
        });
        const n = 2 + ((Math.random() * (1.5 + w * 4)) | 0); let t = rnd(0.8, 1.6), k = (Math.random() * S.scale.length) | 0;
        for (let i = 0; i < n; i++) {   // a wandering line: small steps read as a melody, not as random notes
          k = Math.max(0, Math.min(S.scale.length * 2 - 1, k + pick([-2, -1, 1, 1, 2])));
          const m = 62 + S.scale[k % S.scale.length] + 12 * ((k / S.scale.length) | 0);
          tone({ f: NOTE(m), t, a: rnd(0.02, 0.09), d: rnd(2.5, 4.5), v: rnd(0.04, 0.07), to: music, pan: rnd(-0.5, 0.5) }); t += pick([0.75, 0.75, 1.5, 1.125]);
        }
      }
      schedMusic(rnd(8000, 14000) * (1 - w * 0.3));
    }, ms);
  }

  // Life: single soft calls, never a dense chorus. Water: small drips near the shore.
  function schedLife(ms) {
    clearTimeout(lifeTimer);
    lifeTimer = setTimeout(() => {
      if (ctx.state === 'running' && !muted) {
        if (Math.random() < (mix.life - 0.5) * 1.6) {
          const f = rnd(1300, 2300), pan = rnd(-0.8, 0.8), n = 1 + ((Math.random() * 4) | 0);
          for (let i = 0; i < n; i++) tone({ f: f * rnd(0.97, 1.05), f2: f * rnd(1.08, 1.25), t: i * rnd(0.13, 0.2), a: 0.025, d: 0.08, v: 0.05, to: outside, pan });
        }
        if (Math.random() < mix.water * 0.7) { const f = rnd(420, 760); tone({ f, f2: f * 1.5, a: 0.006, d: 0.09, v: 0.05, to: outside, pan: rnd(-0.7, 0.7) }); }
      }
      schedLife(rnd(1400, 4800));
    }, ms);
  }

  const applyVolume = () => { if (!ctx) return; master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.08); score.gain.setTargetAtTime(muted ? 0 : volume * musicVol * 0.95, ctx.currentTime, 0.1); };

  return {
    // Call from a user gesture. Safe to call as often as you like.
    unlock() {
      if (!ctx && !init()) return;
      if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
      applyVolume();
    },
    play(name, opt) {
      if (!ctx || muted || ctx.state !== 'running' || !FX[name]) return;
      const now = ctx.currentTime;
      if (last[name] !== undefined && now - last[name] < (GAP[name] || 0.05)) return;
      last[name] = now;
      try { FX[name](opt); } catch { /* a lost sound is never worth breaking the game */ }
    },
    setAmbience(o = {}) {
      let moved = 0;
      for (const k in mix) if (Number.isFinite(o[k])) moved += Math.abs(clamp01(o[k]) - mix[k]);
      if (moved < 0.01) return;    // cheap enough to call every frame
      for (const k in mix) if (Number.isFinite(o[k])) mix[k] = clamp01(o[k]);
      applyMix();
    },
    setMuted(b) { muted = !!b; applyVolume(); },
    setVolume(v) { volume = clamp01(v); applyVolume(); },
    setMusicVolume(v) { musicVol = clamp01(v); if (ctx) { music.gain.setTargetAtTime(0.42 * musicVol, ctx.currentTime, 0.1); applyVolume(); } },
    setPlace(c, n) { night = n; if (c !== cave) { cave = c; if (ctx && scoreOk) fadePiece(c ? 5 : 12); } },   // caves have their own music
    nextTrack() { if (ctx && scoreOk) fadePiece(1.2, 1.2); }, get track() { return now?.name || ''; },
    get muted() { return muted; },
    get volume() { return volume; },
    get musicVolume() { return musicVol; },
  };
}
