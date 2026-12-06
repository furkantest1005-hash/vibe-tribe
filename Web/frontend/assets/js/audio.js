// Hybrid WebAudio + local CC0 royalty-free SFX samples + Web Speech API English NPC voices.
// Browsers start muted until user gesture; samples preload asynchronously and fall back to synthesis if needed.
const KEY = 'vt.sound';
const defaults = { master: 0.8, music: 0.45, sfx: 0.9, amb: 0.75, muted: false, station: 'island', voice: true };
export const settings = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
export const STATIONS = [
  { id: 'island', name: 'Island FM', text: 'Marimba, bass and a shaker. Sunny.' },
  { id: 'chill', name: 'Lagoon Lo-fi', text: 'Slow chords and soft keys.' },
  { id: 'night', name: 'Night Tide', text: 'Bells over a warm pad.' },
  { id: 'off', name: 'Radio off', text: 'Only the world: sea, wind, birds, people.' },
];

let ctx = null, master, musicBus, sfxBus, ambBus, duck, verb, verbSend;
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); musicBus = ctx.createGain(); sfxBus = ctx.createGain(); ambBus = ctx.createGain(); duck = ctx.createGain();
  duck.connect(musicBus); musicBus.connect(master); sfxBus.connect(master); ambBus.connect(master);
  // a gentle limiter so stacked booms never clip
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.2;
  // underwater: everything passes a low-pass that closes when the player dives
  uw = ctx.createBiquadFilter(); uw.type = 'lowpass'; uw.frequency.value = 22000; uw.Q.value = 0.5;
  master.connect(uw); uw.connect(comp); comp.connect(ctx.destination);
  // synthetic reverb: decaying stereo noise impulse
  verb = ctx.createConvolver(); verb.buffer = impulse(2.4, 2.6); verbSend = ctx.createGain(); verbSend.gain.value = 1; verbSend.connect(verb); verb.connect(master);
  apply();
  preloadSamples();
  return ctx;
}
const SAMPLE_FILES = {
  click: '/assets/audio/click.wav',
  accept: '/assets/audio/accept.wav',
  close: '/assets/audio/close.wav',
  nope: '/assets/audio/nope.wav',
  open: '/assets/audio/open.wav',
  notify: '/assets/audio/notify.wav',
  siren: '/assets/audio/siren.mp3',
  dispatch_arrive: '/assets/audio/dispatch_arrive.mp3',
  door: '/assets/audio/door.mp3',
  explode: '/assets/audio/explode.mp3',
  boat_engine: '/assets/audio/boat_engine.mp3',
  boat_start: '/assets/audio/boat_start.mp3',
  step_stone: '/assets/audio/step_stone.mp3',
  step_wood: '/assets/audio/step_wood.mp3',
  step_grass: '/assets/audio/step_grass.mp3',
  step_sand: '/assets/audio/step_sand.mp3',
  step_metal: '/assets/audio/step_metal.mp3',
  coin: '/assets/audio/coin.mp3',
  buy: '/assets/audio/buy.mp3',
  card: '/assets/audio/card.mp3',
  sit: '/assets/audio/sit.mp3',
  creak: '/assets/audio/creak.mp3',
  page: '/assets/audio/page.mp3',
  pickup: '/assets/audio/pickup.mp3',
  quest: '/assets/audio/quest.mp3',
  treasure: '/assets/audio/treasure.mp3',
  laser: '/assets/audio/laser.mp3',
  zap: '/assets/audio/zap.mp3',
  jump2: '/assets/audio/jump2.mp3',
  beep: '/assets/audio/beep.mp3',
  chime_up: '/assets/audio/chime_up.mp3',
  chime_down: '/assets/audio/chime_down.mp3',
};
const sampleBufs = {};
let samplesStarted = false;
function preloadSamples() {
  if (samplesStarted || !ctx) return; samplesStarted = true;
  for (const [k, url] of Object.entries(SAMPLE_FILES)) {
    fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(ab => ab && ctx.decodeAudioData(ab)).then(buf => { if (buf) sampleBufs[k] = buf; }).catch(() => {});
  }
}
function playSample(name, { gain = 0.7, rate = 1, dist = 0, pan = 0, max = 350, ref = 20 } = {}) {
  const b = sampleBufs[name]; if (!b || !live()) return false;
  const out = dist > 0 ? spot({ dist, pan, ref, max }) : sfxBus;
  if (!out) return true;
  const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(g); g.connect(out); s.start();
  return true;
}

// ---------- English NPC Voice Synthesis (Web Speech API) ----------
const ROLE_VOICE = {
  warden: { pitch: 0.78, rate: 0.94 }, guard: { pitch: 0.85, rate: 0.98 },
  police: { pitch: 0.92, rate: 1.03 }, medic: { pitch: 1.15, rate: 1.04 },
  prisoner: { pitch: 0.88, rate: 1.06 }, elder: { pitch: 0.86, rate: 0.88 },
  kid: { pitch: 1.32, rate: 1.08 }, chef: { pitch: 1.1, rate: 1.02 },
  pilot: { pitch: 0.96, rate: 1.04 }, captain: { pitch: 0.88, rate: 0.98 },
  mayor: { pitch: 0.94, rate: 0.97 }, guide: { pitch: 1.12, rate: 1.05 },
  couple: { pitch: 1.08, rate: 1.02 }, troublemaker: { pitch: 0.82, rate: 1.12 },
};
export function speak(text, role = '') {
  if (!text || settings.muted || !settings.voice) return;
  try {
    const ss = window.speechSynthesis; if (!ss) return;
    ss.cancel();
    const clean = String(text).replace(/[🪙🔒✓○⚠▶🌀🚁🚤🚙🚑🚓]/g, '').slice(0, 260);
    const u = new SpeechSynthesisUtterance(clean);
    const voices = ss.getVoices?.() || [];
    const enVoices = voices.filter(v => /^en[-_]/i.test(v.lang));
    if (enVoices.length) {
      let idx = 0; for (let i = 0; i < role.length; i++) idx = (idx * 31 + role.charCodeAt(i)) | 0;
      u.voice = enVoices[Math.abs(idx) % enVoices.length];
    }
    const r = String(role).toLowerCase();
    const prof = Object.entries(ROLE_VOICE).find(([k]) => r.includes(k))?.[1] || { pitch: 1.02, rate: 1.02 };
    u.lang = u.voice?.lang || 'en-US';
    u.pitch = prof.pitch;
    u.rate = prof.rate;
    u.volume = Math.max(0.05, Math.min(1, (settings.master ?? 0.8) * (settings.sfx ?? 0.9)));
    ss.speak(u);
  } catch {}
}
export function stopSpeak() { try { window.speechSynthesis?.cancel(); } catch {} }
function impulse(sec, decay) { const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
export const unlocked = () => !!ctx && ctx.state === 'running';
/** Call from a user gesture. Returns true when audio is running. */
export async function unlock() { ensure(); if (ctx?.state === 'suspended') await ctx.resume().catch(() => {}); startAmbience(); listeners.forEach(f => f()); return unlocked(); }

function apply() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(settings.muted ? 0 : settings.master, t, 0.05);
  musicBus.gain.setTargetAtTime(settings.music * 0.5, t, 0.1);
  sfxBus.gain.setTargetAtTime(settings.sfx, t, 0.05);
  ambBus.gain.setTargetAtTime(settings.amb * 0.9, t, 0.1);
}
export function set(patch) { Object.assign(settings, patch); localStorage.setItem(KEY, JSON.stringify(settings)); apply(); if ('station' in patch && musicOn) { stopMusic(); startMusic(); } listeners.forEach(f => f()); }

// ---------- building blocks ----------
function env(g, t, a, peak, d, end = 0.0001) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
function noiseBuffer(sec = 1, brown = false) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate); const d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
  return b;
}
let nbuf, bbuf, uw;
const white = () => (nbuf ||= noiseBuffer(2));
const brown = () => (bbuf ||= noiseBuffer(4, true));
function noise(t, dur, { type = 'bandpass', f0 = 800, f1 = f0, q = 1, peak = 0.4, attack = 0.01, out = sfxBus, buf } = {}) {
  const src = ctx.createBufferSource(); src.buffer = buf || white(); src.loop = true; src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
  const g = ctx.createGain(); env(g, t, attack, peak, dur);
  src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random() * 1.5); src.stop(t + attack + dur + 0.05);
}
function tone(t, dur, { type = 'sine', f0 = 440, f1 = f0, peak = 0.3, attack = 0.005, out = sfxBus, detune = 0 } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
  const g = ctx.createGain(); env(g, t, attack, peak, dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + attack + dur + 0.05);
}
/** a positional output: distance gain, stereo pan, distance low-pass and a reverb send that grows with distance */
function spot({ dist = 0, pan = 0, ref = 12, max = 260 } = {}) {
  if (dist > max) return null;
  const g = ctx.createGain(); g.gain.value = 1 / (1 + (dist / ref) ** 2);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 16000 / (1 + dist / 40));
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) p.pan.value = Math.max(-1, Math.min(1, pan));
  const send = ctx.createGain(); send.gain.value = Math.min(0.5, 0.06 + dist / 300);
  g.connect(lp); if (p) { lp.connect(p); p.connect(sfxBus); } else lp.connect(sfxBus); lp.connect(send); send.connect(verbSend);
  return g;
}

// ---------- the sound palette ----------
const live = () => unlocked() && !settings.muted;
const R = (a, b) => a + Math.random() * (b - a);
export const sfx = {
  /** letter / name fly-in */
  whoosh(pan = 0, pitch = 1) { if (!live()) return; const t = ctx.currentTime; noise(t, 0.35, { f0: 400 * pitch, f1: 2400 * pitch, q: 2.5, peak: 0.22, attack: 0.08 }); },
  /** a letter or name settles */
  tick(pitch = 1) { if (!live()) return; const t = ctx.currentTime; tone(t, 0.08, { type: 'triangle', f0: 880 * pitch, f1: 660 * pitch, peak: 0.1 }); },
  /** building lands */
  thud(size = 1) { if (!live()) return; const t = ctx.currentTime; tone(t, 0.32, { f0: 120 / size, f1: 48, peak: 0.5 }); noise(t, 0.18, { type: 'lowpass', f0: 900, f1: 200, peak: 0.25 }); },
  /** portal rising: slow swell */
  portal() {
    if (!live()) return; const t = ctx.currentTime;
    for (const [f, d] of [[110, 0], [164.8, 0.08], [220, 0.16]]) tone(t + d, 2.4, { type: 'sawtooth', f0: f * 0.5, f1: f, peak: 0.05, attack: 1.2 });
    noise(t, 2.2, { f0: 200, f1: 3200, q: 4, peak: 0.08, attack: 1.0 });
  },
  /** START THE WORLD reveal */
  boom() {
    if (!live()) return; const t = ctx.currentTime;
    tone(t, 1.4, { f0: 90, f1: 28, peak: 0.9, attack: 0.004 });
    tone(t, 0.6, { type: 'square', f0: 60, f1: 30, peak: 0.12 });
    noise(t, 0.9, { type: 'lowpass', f0: 2400, f1: 80, q: 0.7, peak: 0.6, attack: 0.003 });
    noise(t + 0.02, 1.6, { f0: 3000, f1: 300, q: 0.8, peak: 0.12, attack: 0.02, out: verbSend });
  },
  click() { if (!live()) return; if (playSample('click', { gain: 0.45, rate: R(0.95, 1.05) })) return; const t = ctx.currentTime; tone(t, 0.04, { type: 'square', f0: 1500, f1: 1000, peak: 0.045 }); noise(t, 0.02, { type: 'highpass', f0: 4000, peak: 0.04, attack: 0.001 }); },
  open() { if (!live()) return; if (playSample('open', { gain: 0.5 })) return; const t = ctx.currentTime; tone(t, 0.12, { type: 'triangle', f0: 520, f1: 1040, peak: 0.07 }); tone(t + 0.05, 0.12, { type: 'sine', f0: 1040, peak: 0.05 }); },
  close() { if (!live()) return; if (playSample('close', { gain: 0.45 })) return; const t = ctx.currentTime; tone(t, 0.12, { type: 'triangle', f0: 900, f1: 450, peak: 0.06 }); },
  /** passing through the portal */
  warp() { if (!live()) return; const t = ctx.currentTime; noise(t, 1.2, { f0: 300, f1: 6000, q: 3, peak: 0.35, attack: 0.5 }); tone(t, 1.3, { type: 'sawtooth', f0: 80, f1: 640, peak: 0.08, attack: 0.4 }); [1047, 1319, 1568].forEach((f, i) => tone(t + 0.9 + i * 0.06, 0.5, { type: 'sine', f0: f, peak: 0.05, out: verbSend })); },
  /** footsteps by surface */
  step(surface = 'stone', run = false) {
    if (!live()) return; const t = ctx.currentTime, k = run ? 1.25 : 1, p = R(0.9, 1.1);
    if (surface === true || surface === false) { run = surface; surface = 'stone'; }
    const sKey = surface === 'water' ? null : `step_${({ grass: 'grass', sand: 'sand', wood: 'wood', metal: 'metal' }[surface] || 'stone')}`;
    if (sKey && playSample(sKey, { gain: run ? 0.34 : 0.24, rate: R(0.92, 1.08) })) return;
    switch (surface) {
      case 'grass': noise(t, 0.07, { type: 'highpass', f0: 2600 * p, peak: 0.05 * k, attack: 0.008 }); noise(t, 0.05, { f0: 700 * p, q: 1, peak: 0.035 * k, attack: 0.004 }); break;
      case 'sand': noise(t, 0.11, { type: 'lowpass', f0: 1700 * p, f1: 700, peak: 0.07 * k, attack: 0.025 }); break;
      case 'wood': tone(t, 0.07, { type: 'triangle', f0: 190 * p, f1: 120, peak: 0.09 * k }); noise(t, 0.04, { f0: 900 * p, q: 2, peak: 0.05 * k, attack: 0.002 }); break;
      case 'metal': tone(t, 0.12, { type: 'triangle', f0: 820 * p, peak: 0.035 * k }); tone(t, 0.18, { type: 'sine', f0: 1310 * p, peak: 0.02 * k }); noise(t, 0.03, { f0: 3000, q: 2, peak: 0.04 * k, attack: 0.001 }); break;
      case 'water': noise(t, 0.16, { f0: 600 * p, f1: 1700, q: 1.4, peak: 0.08 * k, attack: 0.02 }); break;
      default: noise(t, 0.045, { f0: 2100 * p, q: 1.6, peak: 0.05 * k, attack: 0.002 }); tone(t, 0.05, { f0: 110 * p, f1: 70, peak: 0.05 * k });
    }
  },
  swim() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.35, { f0: 500, f1: 1400, q: 1.2, peak: 0.09, attack: 0.08 }); noise(t + 0.15, 0.25, { type: 'highpass', f0: 3000, peak: 0.03, attack: 0.05 }); },
  jump() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.12, { f0: 500, f1: 1600, q: 1.5, peak: 0.06, attack: 0.01 }); tone(t, 0.14, { type: 'triangle', f0: 300, f1: 560, peak: 0.04 }); },
  jump2() { if (!live()) return; if (playSample('jump2', { gain: 0.38 })) return; const t = ctx.currentTime; noise(t, 0.4, { f0: 300, f1: 2800, q: 3, peak: 0.12, attack: 0.06 }); tone(t, 0.22, { type: 'triangle', f0: 440, f1: 880, peak: 0.05 }); tone(t + 0.08, 0.2, { type: 'triangle', f0: 660, f1: 1320, peak: 0.04 }); },
  land(hard = false) { if (!live()) return; const t = ctx.currentTime; noise(t, hard ? 0.22 : 0.12, { type: 'lowpass', f0: hard ? 900 : 600, f1: 100, peak: hard ? 0.25 : 0.12, attack: 0.003 }); if (hard) tone(t, 0.25, { f0: 90, f1: 40, peak: 0.3 }); },
  splash() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.7, { f0: 2500, f1: 400, q: 0.7, peak: 0.3, attack: 0.005 }); noise(t + 0.05, 0.9, { type: 'highpass', f0: 3500, peak: 0.08, attack: 0.05 }); tone(t, 0.25, { f0: 160, f1: 60, peak: 0.15 }); },
  sit() { if (!live()) return; if (playSample('sit', { gain: 0.35, rate: R(0.95, 1.05) })) return; const t = ctx.currentTime; noise(t, 0.12, { type: 'lowpass', f0: 500, f1: 150, peak: 0.08, attack: 0.01 }); },
  stairs() { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < 10; i++) tone(t + i * 0.14, 0.06, { type: 'triangle', f0: 170 + i * 6, f1: 120, peak: 0.06 }); },
  door() { if (!live()) return; if (playSample('door', { gain: 0.5 })) return; const t = ctx.currentTime; tone(t, 0.25, { type: 'triangle', f0: 520, f1: 780, peak: 0.06 }); noise(t, 0.3, { f0: 800, f1: 300, q: 1, peak: 0.05 }); tone(t + 0.02, 0.5, { type: 'sine', f0: 1568, peak: 0.03, out: verbSend }); tone(t + 0.12, 0.5, { type: 'sine', f0: 2093, peak: 0.025, out: verbSend }); },
  coin() { if (!live()) return; if (playSample('coin', { gain: 0.48, rate: R(0.96, 1.06) })) return; const t = ctx.currentTime; tone(t, 0.07, { type: 'square', f0: 988, peak: 0.05 }); tone(t + 0.07, 0.28, { type: 'square', f0: 1319, peak: 0.05 }); tone(t + 0.07, 0.35, { type: 'sine', f0: 2638, peak: 0.02 }); },
  buy() { if (!live()) return; if (playSample('buy', { gain: 0.5 })) return; const t = ctx.currentTime; [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.05, 0.18, { type: 'triangle', f0: f, peak: 0.07 })); noise(t, 0.2, { type: 'highpass', f0: 5000, peak: 0.04, attack: 0.002 }); },
  card() { if (!live()) return; if (playSample('card', { gain: 0.45, rate: R(0.95, 1.05) })) return; sfx.tick(); },
  page() { if (!live()) return; if (playSample('page', { gain: 0.42, rate: R(0.95, 1.05) })) return; sfx.tick(); },
  creak() { if (!live()) return; if (playSample('creak', { gain: 0.4 })) return; sfx.sit(); },
  nope() { if (!live()) return; if (playSample('nope', { gain: 0.5 })) return; const t = ctx.currentTime; tone(t, 0.14, { type: 'square', f0: 220, f1: 180, peak: 0.05 }); tone(t + 0.15, 0.2, { type: 'square', f0: 180, f1: 150, peak: 0.05 }); },
  notify() { if (!live()) return; if (playSample('notify', { gain: 0.55 })) return; const t = ctx.currentTime; tone(t, 0.12, { f0: 1175, peak: 0.07 }); tone(t + 0.12, 0.3, { f0: 1568, peak: 0.06 }); },
  shutter() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.04, { type: 'highpass', f0: 2500, peak: 0.2, attack: 0.001 }); noise(t + 0.09, 0.05, { type: 'highpass', f0: 2000, peak: 0.15, attack: 0.001 }); },
  /** quest complete jingle */
  quest() { if (!live()) return; if (playSample('quest', { gain: 0.5 })) return; const t = ctx.currentTime; [523, 659, 784, 1047].forEach((f, i) => { tone(t + i * 0.09, 0.35, { type: 'triangle', f0: f, peak: 0.1 }); tone(t + i * 0.09, 0.6, { type: 'sine', f0: f * 2, peak: 0.02, out: verbSend }); }); tone(t + 0.36, 0.9, { type: 'sine', f0: 1047, peak: 0.06 }); },
  accept() { if (!live()) return; if (playSample('accept', { gain: 0.55 })) return; const t = ctx.currentTime; [659, 880].forEach((f, i) => tone(t + i * 0.08, 0.22, { type: 'triangle', f0: f, peak: 0.08 })); },
  /** vote up / down */
  chime(up = true) { if (!live()) return; if (playSample(up ? 'chime_up' : 'chime_down', { gain: 0.45 })) return; const t = ctx.currentTime; const n = up ? [659, 880] : [523, 392]; n.forEach((f, i) => tone(t + i * 0.09, 0.25, { type: 'triangle', f0: f, peak: 0.12 })); },
  piano(f = 440) { if (!live()) return; const t = ctx.currentTime; tone(t, 1.6, { type: 'triangle', f0: f, peak: 0.12, attack: 0.003 }); tone(t, 1.0, { type: 'sine', f0: f * 2, peak: 0.04, attack: 0.003 }); tone(t, 1.6, { f0: f, peak: 0.03, out: verbSend }); },
  sleep() { if (!live()) return; const t = ctx.currentTime; [523, 440, 349, 262].forEach((f, i) => tone(t + i * 0.3, 0.9, { f0: f, peak: 0.06, attack: 0.08, out: verbSend })); },

  // ---------- world v4 ----------
  /** countdown beep; last = the ignition tone */
  beep(last = false) { if (!live()) return; if (!last && playSample('beep', { gain: 0.4 })) return; const t = ctx.currentTime; tone(t, last ? 0.6 : 0.12, { type: 'square', f0: last ? 1320 : 880, peak: 0.06 }); tone(t, 0.4, { f0: last ? 2640 : 1760, peak: 0.02, out: verbSend }); },
  /** ignition + liftoff: deep crackling roar, sub-bass, the shockwave */
  ignition() { if (!live()) return; const t = ctx.currentTime;
    noise(t, 9, { type: 'lowpass', f0: 140, f1: 420, q: 0.6, peak: 0.9, attack: 1.4, buf: brown() }); noise(t + 0.3, 8, { f0: 900, f1: 300, q: 0.4, peak: 0.25, attack: 1.8 });
    tone(t, 9, { f0: 38, f1: 30, peak: 0.6, attack: 1.2 }); tone(t, 8, { type: 'sawtooth', f0: 55, f1: 42, peak: 0.08, attack: 2 });
    for (let i = 0; i < 40; i++) noise(t + 1 + i * 0.18 + Math.random() * 0.1, 0.06, { type: 'highpass', f0: 1800, peak: R(0.05, 0.14), attack: 0.002 });
    noise(t + 0.2, 3.5, { f0: 3000, f1: 200, q: 0.5, peak: 0.12, attack: 0.05, out: verbSend }); },
  /** klaxon-style warning (suit or hull) */
  alarm() { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < 3; i++) { tone(t + i * 0.42, 0.2, { type: 'square', f0: 740, f1: 990, peak: 0.07 }); tone(t + i * 0.42 + 0.2, 0.2, { type: 'square', f0: 990, f1: 740, peak: 0.07 }); } },
  laser(p = 1) { if (!live()) return; if (playSample('laser', { gain: 0.42, rate: p })) return; const t = ctx.currentTime; tone(t, 0.18, { type: 'sawtooth', f0: 1800 * p, f1: 160 * p, peak: 0.07 }); tone(t, 0.12, { type: 'square', f0: 2400 * p, f1: 600, peak: 0.025 }); noise(t, 0.05, { type: 'highpass', f0: 5000, peak: 0.05, attack: 0.001 }); },
  zap() { if (!live()) return; if (playSample('zap', { gain: 0.42 })) return; const t = ctx.currentTime; tone(t, 0.25, { type: 'sawtooth', f0: 300, f1: 90, peak: 0.08 }); noise(t, 0.2, { f0: 1200, q: 3, peak: 0.08 }); },
  explode(big = 1) { if (!live()) return; if (playSample('explode', { gain: Math.min(1, 0.55 * big), rate: R(0.9, 1.1) })) return; const t = ctx.currentTime; noise(t, 1.1 * big, { type: 'lowpass', f0: 2600, f1: 90, q: 0.5, peak: 0.55, attack: 0.002, buf: brown() }); noise(t, 0.6, { f0: 1600, f1: 200, q: 0.6, peak: 0.3, attack: 0.002 }); tone(t, 0.8, { f0: 85, f1: 30, peak: 0.5 }); noise(t + 0.05, 1.5, { f0: 2400, f1: 300, peak: 0.08, attack: 0.05, out: verbSend }); },
  hit() { if (!live()) return; const t = ctx.currentTime; tone(t, 0.15, { type: 'square', f0: 200, f1: 70, peak: 0.12 }); noise(t, 0.15, { type: 'lowpass', f0: 1500, f1: 200, peak: 0.2, attack: 0.002 }); },
  pickup() { if (!live()) return; if (playSample('pickup', { gain: 0.45 })) return; const t = ctx.currentTime; [880, 1175, 1760].forEach((f, i) => tone(t + i * 0.05, 0.15, { type: 'triangle', f0: f, peak: 0.07 })); },
  treasure() { if (!live()) return; if (playSample('treasure', { gain: 0.52 })) return; const t = ctx.currentTime; [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tone(t + i * 0.07, 0.5, { type: 'triangle', f0: f, peak: 0.08 }); tone(t + i * 0.07, 0.8, { f0: f * 2, peak: 0.02, out: verbSend }); }); noise(t, 0.8, { type: 'highpass', f0: 6000, peak: 0.05, attack: 0.2 }); },
  /** hyperspace jump: rising tear, then the snap into a new place */
  hyper() { if (!live()) return; const t = ctx.currentTime; noise(t, 2.2, { f0: 120, f1: 9000, q: 2, peak: 0.3, attack: 1.6 }); tone(t, 2.2, { type: 'sawtooth', f0: 40, f1: 900, peak: 0.07, attack: 1.4 }); tone(t + 2.1, 1.2, { f0: 70, f1: 30, peak: 0.5 }); noise(t + 2.1, 1.2, { type: 'lowpass', f0: 3000, f1: 100, peak: 0.3, attack: 0.002, out: verbSend }); },
  thrust() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.6, { type: 'lowpass', f0: 600, f1: 300, peak: 0.12, attack: 0.08, buf: brown() }); },
  /** the teleport sky-cam: lift-off whoosh, each zoom step lands with a thump, the final drop */
  skyUp() { if (!live()) return; const t = ctx.currentTime; noise(t, 1.1, { f0: 200, f1: 5000, q: 1.5, peak: 0.3, attack: 0.5 }); tone(t, 1.0, { type: 'triangle', f0: 220, f1: 880, peak: 0.05, attack: 0.4 }); },
  skyStep(i = 0) { if (!live()) return; const t = ctx.currentTime; tone(t, 0.5, { f0: 110 - i * 10, f1: 45, peak: 0.45 }); noise(t, 0.25, { type: 'lowpass', f0: 1800, f1: 150, peak: 0.25, attack: 0.003 }); noise(t, 0.8, { f0: 3000, f1: 400, peak: 0.08, attack: 0.002, out: verbSend }); tone(t, 0.18, { type: 'square', f0: 1760 - i * 220, peak: 0.025 }); },
  skyLand() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.6, { f0: 5000, f1: 300, q: 1.2, peak: 0.25, attack: 0.15 }); tone(t + 0.4, 0.6, { f0: 90, f1: 35, peak: 0.5 }); [784, 1175].forEach((f, i) => tone(t + 0.45 + i * 0.07, 0.6, { f0: f, peak: 0.05, out: verbSend })); },
  bark(p = 1) { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < 2; i++) { tone(t + i * 0.2, 0.09, { type: 'sawtooth', f0: 520 * p, f1: 240 * p, peak: 0.09 }); noise(t + i * 0.2, 0.08, { f0: 900 * p, q: 2, peak: 0.08, attack: 0.004 }); } },
  pet() { if (!live()) return; const t = ctx.currentTime; tone(t, 0.25, { type: 'triangle', f0: 880, f1: 1320, peak: 0.06 }); tone(t + 0.2, 0.3, { f0: 1760, peak: 0.03, out: verbSend }); },
  build() { if (!live()) return; const t = ctx.currentTime; tone(t, 0.12, { type: 'triangle', f0: 330, f1: 660, peak: 0.08 }); noise(t, 0.1, { type: 'lowpass', f0: 1200, f1: 300, peak: 0.12, attack: 0.002 }); },
  dig() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.18, { type: 'lowpass', f0: 900, f1: 200, peak: 0.18, attack: 0.01, buf: brown() }); },
  undo() { if (!live()) return; const t = ctx.currentTime; tone(t, 0.12, { type: 'triangle', f0: 660, f1: 330, peak: 0.06 }); },
  siren() { if (!live()) return; if (playSample('siren', { gain: 0.5 })) return; const t = ctx.currentTime; for (let i = 0; i < 4; i++) tone(t + i * 1.2, 1.2, { type: 'sawtooth', f0: 420, f1: 760, peak: 0.05, attack: 0.5, out: verbSend }); },
  sirenArrive() { if (!live()) return; if (playSample('dispatch_arrive', { gain: 0.55 })) return; sfx.siren(); },
  bubble() { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < 3; i++) tone(t + i * 0.07, 0.06, { f0: R(500, 900), f1: R(1200, 1800), peak: 0.04 }); },
  shark() { if (!live()) return; const t = ctx.currentTime; tone(t, 0.6, { type: 'sawtooth', f0: 82, peak: 0.08, attack: 0.05 }); tone(t + 0.6, 0.6, { type: 'sawtooth', f0: 87, peak: 0.08, attack: 0.05 }); },
  zip() { if (!live()) return; const t = ctx.currentTime; noise(t, 5, { f0: 1800, f1: 3500, q: 6, peak: 0.08, attack: 0.3 }); },
  sizzle() { if (!live()) return; const t = ctx.currentTime; noise(t, 0.8, { type: 'highpass', f0: 3000, peak: 0.12, attack: 0.05 }); },
  typing(n = 3) { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < n; i++) { const d = i * 0.055; noise(t + d, 0.018, { type: 'bandpass', f0: R(2400, 3800), q: 3, peak: 0.08, attack: 0.001 }); tone(t + d, 0.02, { type: 'triangle', f0: R(320, 480), peak: 0.03 }); } },
  cameraRec(start = true) { if (!live()) return; const t = ctx.currentTime; noise(t, 0.03, { type: 'highpass', f0: 2800, peak: 0.18, attack: 0.001 }); tone(t + 0.04, 0.12, { type: 'sine', f0: start ? 1047 : 784, peak: 0.12 }); if (start) tone(t + 0.17, 0.15, { type: 'sine', f0: 1319, peak: 0.1 }); },
  phoneRing() { if (!live()) return; const t = ctx.currentTime; for (let r = 0; r < 2; r++) for (let p = 0; p < 5; p++) tone(t + r * 0.55 + p * 0.05, 0.045, { type: 'sine', f0: p % 2 ? 1180 : 940, peak: 0.09, out: verbSend }); },
  deployBuild() { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < 4; i++) tone(t + i * 0.08, 0.07, { type: 'triangle', f0: 440 + i * 160, peak: 0.07 }); noise(t + 0.3, 0.45, { f0: 350, f1: 2200, q: 1.5, peak: 0.14, attack: 0.05 }); tone(t + 0.35, 0.5, { type: 'sine', f0: 1319, peak: 0.1, out: verbSend }); },
  pomoBell() { if (!live()) return; const t = ctx.currentTime; for (const [f, pk] of [[528, 0.14], [1056, 0.06], [1584, 0.025]]) tone(t, 2.4, { type: 'sine', f0: f, peak: pk, attack: 0.015, out: verbSend }); },
  applePop() { if (!live()) return; const t = ctx.currentTime; tone(t, 0.055, { type: 'sine', f0: 760, f1: 1180, peak: 0.08, attack: 0.002 }); },
  waterPour() { if (!live()) return; const t = ctx.currentTime; for (let i = 0; i < 5; i++) tone(t + i * 0.07, 0.06, { type: 'sine', f0: R(480, 920), f1: R(1100, 1650), peak: 0.05 }); noise(t, 0.35, { type: 'bandpass', f0: 1100, f1: 1800, q: 2, peak: 0.07, attack: 0.04 }); },

  /** a positional world sound: name, distance in metres, pan -1..1 */
  at(name, dist = 0, pan = 0) {
    if (!live()) return; const t = ctx.currentTime;
    switch (name) {
      case 'firework': { const o = spot({ dist, pan, ref: 60, max: 700 }); if (!o) return; const d = Math.min(1.5, dist / 340); noise(t + d, 1.4, { type: 'lowpass', f0: 1800, f1: 80, q: 0.6, peak: 0.55, attack: 0.003, out: o }); tone(t + d, 0.8, { f0: 70, f1: 30, peak: 0.4, out: o }); noise(t + d + 0.1, 1.6, { type: 'highpass', f0: 3000, peak: 0.05, attack: 0.3, out: o }); break; }
      case 'horn': { playSample('boat_start', { gain: 0.5, dist, pan, ref: 30, max: 400 }); }
      // falls through to the synth horn on top of the real motor start
      case 'hornSynth': { const o = spot({ dist, pan, ref: 70, max: 600 }); if (!o) return; for (const f of [98, 147]) tone(t, 1.8, { type: 'sawtooth', f0: f, peak: 0.08, attack: 0.12, out: o }); break; }
      case 'engine': { const o = spot({ dist, pan, ref: 30 }); if (!o) return; tone(t, 3, { type: 'sawtooth', f0: 50, f1: 110, peak: 0.08, attack: 0.6, out: o }); noise(t, 3, { f0: 300, f1: 900, q: 1, peak: 0.12, attack: 0.8, out: o }); break; }
      case 'burner': { const o = spot({ dist, pan, ref: 20 }); if (!o) return; noise(t, 1.2, { type: 'lowpass', f0: 900, f1: 600, peak: 0.25, attack: 0.05, out: o }); noise(t, 1.2, { f0: 2400, q: 0.5, peak: 0.06, attack: 0.05, out: o }); break; }
      case 'jet': { const o = spot({ dist, pan, ref: 90, max: 900 }); if (!o) return; noise(t, 5, { f0: 500, f1: 1800, q: 0.4, peak: 0.22, attack: 2, out: o }); tone(t, 5, { type: 'sawtooth', f0: 70, f1: 55, peak: 0.03, attack: 2, out: o }); break; }
      case 'gull': { const o = spot({ dist, pan, ref: 25, max: 160 }); if (!o) return; for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) tone(t + i * 0.22, 0.18, { type: 'sawtooth', f0: R(1500, 1700), f1: R(900, 1100), peak: 0.04, attack: 0.02, out: o }); break; }
      case 'splash': { const o = spot({ dist, pan, ref: 10 }); if (o) noise(t, 0.6, { f0: 2400, f1: 400, q: 0.7, peak: 0.3, attack: 0.005, out: o }); break; }
      case 'ride': { const o = spot({ dist, pan, ref: 10 }); if (o) { tone(t, 0.6, { type: 'triangle', f0: 330, f1: 495, peak: 0.07, out: o }); noise(t, 1.5, { f0: 200, f1: 400, q: 2, peak: 0.05, attack: 0.3, out: o }); } break; }
      case 'thunder': { const o = spot({ dist, pan, ref: 200, max: 3000 }); if (!o) return; const d = Math.min(4, dist / 340); noise(t + d, 0.25, { type: 'highpass', f0: 1500, peak: 0.25, attack: 0.002, out: o }); noise(t + d, 4, { type: 'lowpass', f0: 600, f1: 60, q: 0.5, peak: 0.7, attack: 0.05, buf: brown(), out: o }); for (let i = 0; i < 5; i++) noise(t + d + 0.3 + i * R(0.3, 0.6), 0.8, { type: 'lowpass', f0: 400, f1: 80, peak: R(0.2, 0.4), attack: 0.05, buf: brown(), out: o }); break; }
      case 'jetpass': { const o = spot({ dist, pan, ref: 160, max: 2500 }); if (!o) return; noise(t, 3.5, { f0: 600, f1: 2600, q: 0.5, peak: 0.45, attack: 1.2, out: o }); tone(t, 3.5, { type: 'sawtooth', f0: 90, f1: 60, peak: 0.08, attack: 1.2, out: o }); noise(t + 2, 3, { type: 'lowpass', f0: 900, f1: 200, peak: 0.3, attack: 0.2, buf: brown(), out: o }); break; }
      case 'sonic': { const o = spot({ dist, pan, ref: 300, max: 4000 }); if (!o) return; tone(t, 0.6, { f0: 60, f1: 25, peak: 0.9, out: o }); noise(t, 0.4, { type: 'lowpass', f0: 3000, f1: 100, peak: 0.6, attack: 0.001, out: o }); noise(t + 0.18, 0.5, { type: 'lowpass', f0: 2000, f1: 100, peak: 0.4, attack: 0.001, out: o }); break; }
      case 'bark': { const o = spot({ dist, pan, ref: 8, max: 80 }); if (!o) return; for (let i = 0; i < 2; i++) { tone(t + i * 0.18, 0.09, { type: 'sawtooth', f0: R(450, 620), f1: 240, peak: 0.1, out: o }); noise(t + i * 0.18, 0.08, { f0: 900, q: 2, peak: 0.08, attack: 0.004, out: o }); } break; }
      // fist whoosh, punch impact and a body hitting the ground (synth fallbacks; a CC0 sample with the same name wins if loaded)
      case 'whiff': { if (playSample('whiff', { gain: 0.35, dist, pan, ref: 6, max: 60, rate: R(0.9, 1.15) })) return; const o = spot({ dist, pan, ref: 6, max: 60 }); if (!o) return; noise(t, 0.16, { f0: 700, f1: 2600, q: 1.8, peak: 0.16, attack: 0.03, out: o }); break; }
      case 'punch': { if (playSample('punch', { gain: 0.6, dist, pan, ref: 8, max: 80, rate: R(0.9, 1.1) })) return; const o = spot({ dist, pan, ref: 8, max: 80 }); if (!o) return; tone(t, 0.12, { f0: 140, f1: 55, peak: 0.55, attack: 0.002, out: o }); noise(t, 0.09, { type: 'lowpass', f0: 2400, f1: 300, q: 0.7, peak: 0.45, attack: 0.001, out: o }); noise(t + 0.004, 0.05, { type: 'highpass', f0: 3200, peak: 0.12, attack: 0.001, out: o }); break; }
      case 'thump': { if (playSample('thump', { gain: 0.55, dist, pan, ref: 8, max: 80, rate: R(0.85, 1.05) })) return; const o = spot({ dist, pan, ref: 8, max: 80 }); if (!o) return; tone(t, 0.22, { f0: 95, f1: 38, peak: 0.6, attack: 0.003, out: o }); noise(t, 0.2, { type: 'lowpass', f0: 900, f1: 120, q: 0.6, peak: 0.4, attack: 0.002, out: o }); break; }
      case 'explode': { if (playSample('explode', { gain: 0.65, dist, pan, ref: 40, max: 900 })) return; const o = spot({ dist, pan, ref: 30, max: 900 }); if (!o) return; noise(t, 1.1, { type: 'lowpass', f0: 2600, f1: 90, q: 0.5, peak: 0.55, attack: 0.002, buf: brown(), out: o }); tone(t, 0.8, { f0: 85, f1: 30, peak: 0.5, out: o }); break; }
      case 'siren': { if (playSample('siren', { gain: 0.5, dist, pan, ref: 35, max: 500 })) return; const o = spot({ dist, pan, ref: 30, max: 500 }); if (!o) return; for (let i = 0; i < 2; i++) tone(t + i * 0.9, 0.9, { type: 'sawtooth', f0: 420, f1: 760, peak: 0.05, attack: 0.3, out: o }); break; }
      case 'crackle': { const o = spot({ dist, pan, ref: 12, max: 120 }); if (!o) return; for (let i = 0; i < 6; i++) noise(t + R(0, 0.8), 0.05, { type: 'highpass', f0: 2200, peak: R(0.04, 0.12), attack: 0.002, out: o }); break; }
      case 'laser': { if (playSample('laser', { gain: 0.45, dist, pan, ref: 20, max: 300 })) return; const o = spot({ dist, pan, ref: 20, max: 300 }); if (!o) return; tone(t, 0.18, { type: 'sawtooth', f0: 1200, f1: 200, peak: 0.07, out: o }); break; }
    }
  },
};

// ---------- ambience ----------
let amb = null, ambState = {};
function loop(buf, type, freq, q = 0.7) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(ambBus); s.start(0, Math.random() * 2); return { s, f, g }; }
function lfo(freq, depth, param) { const o = ctx.createOscillator(); o.frequency.value = freq; const g = ctx.createGain(); g.gain.value = depth; o.connect(g); g.connect(param); o.start(); return o; }
function startAmbience() {
  if (amb || !ctx) return;
  const waves = loop(brown(), 'lowpass', 480, 0.4), surf = loop(white(), 'bandpass', 1700, 0.5), wind = loop(white(), 'bandpass', 520, 1.4), crowd = loop(brown(), 'bandpass', 520, 0.9), fountain = loop(white(), 'highpass', 1900, 0.5), room = loop(brown(), 'lowpass', 220, 0.5);
  // swell: the sea breathes; the wind gusts; the crowd murmurs
  const swell = ctx.createGain(); swell.gain.value = 0.6; waves.g.disconnect(); surf.g.disconnect(); waves.g.connect(swell); surf.g.connect(swell); swell.connect(ambBus);
  lfo(0.09, 0.3, swell.gain); lfo(0.053, 0.15, swell.gain); lfo(0.11, 240, wind.f.frequency); lfo(0.031, 160, wind.f.frequency);
  const mur = ctx.createGain(); mur.gain.value = 0.7; crowd.g.disconnect(); crowd.g.connect(mur); mur.connect(ambBus); lfo(2.7, 0.18, mur.gain); lfo(0.41, 0.2, mur.gain);
  // the festival stage (heard from afar, muffled)
  const stage = ctx.createGain(); stage.gain.value = 0; const stageLp = ctx.createBiquadFilter(); stageLp.type = 'lowpass'; stageLp.frequency.value = 800; stage.connect(stageLp); stageLp.connect(ambBus);
  // world v4 loops: rain (light + heavy), waterfall roar, helicopter rotor (chopped), rocket rumble, space drone
  const rain = loop(white(), 'highpass', 2600, 0.3), rain2 = loop(brown(), 'lowpass', 1100, 0.4), falls = loop(white(), 'bandpass', 1000, 0.35), falls2 = loop(brown(), 'lowpass', 320, 0.5);
  const rotor = loop(brown(), 'lowpass', 520, 0.6), rchop = ctx.createGain(); rchop.gain.value = 0.55; rotor.g.disconnect(); rotor.g.connect(rchop); rchop.connect(ambBus); const rl = lfo(17, 0.45, rchop.gain);
  const rumble = loop(brown(), 'lowpass', 170, 0.7), whine = loop(white(), 'bandpass', 2400, 8);
  const drone = ctx.createGain(); drone.gain.value = 0; drone.connect(ambBus); for (const [f, d] of [[55, 0], [82.4, 3], [110, -4], [164.8, 6]]) { const o = ctx.createOscillator(); o.frequency.value = f; o.detune.value = d; const g = ctx.createGain(); g.gain.value = 0.25 / (1 + f / 80); o.connect(g); g.connect(drone); o.start(); lfo(0.05 + f / 2000, 0.08, g.gain); }
  amb = { waves, surf, wind, crowd, fountain, room, swell, stage, stageLp, rain, rain2, falls, falls2, rotor, rl, rumble, whine, drone, beat: 0, nextBeat: ctx.currentTime + 0.1, lastChirp: 0 };
  amb.timer = setInterval(ambTick, 90);
}
const lvl = (node, v, tc = 0.6) => node.gain.setTargetAtTime(Math.max(0, v), ctx.currentTime, tc);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** Feed with the world's onAmbience state (4 times a second). */
/** Debug: which recorded samples are decoded and the current level of the real loops. */
export function debugInfo() { return { samples: Object.keys(sampleBufs).sort(), loops: Object.fromEntries(['boat_engine'].map(k => [k, amb?.[k] ? +amb[k].gain.value.toFixed(3) : null])) }; }
/** Real recorded loop (CC0) started lazily once its buffer is decoded; returns the gain node or null. */
function sampleLoop(name) {
  if (amb[name]) return amb[name]; const b = sampleBufs[name]; if (!b) return null;
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(ambBus); s.start(0, Math.random() * b.duration);
  return (amb[name] = g);
}
export function ambience(a) {
  ambState = a || {};
  if (!amb || !ctx) return;
  const A = ambState, inside = !!A.inside;
  { const g = sampleLoop('boat_engine'); if (g) lvl(g, A.ride === 'ferry' && !inside ? 0.55 : 0, 0.8); }
  // v4 layers (also active indoors at reduced level)
  { const rk = clamp01(A.rain || 0), fd = A.falls ?? 9999;
    lvl(amb.rain.g, rk * (inside ? 0.08 : 0.3)); lvl(amb.rain2.g, rk * rk * (inside ? 0.1 : 0.3));
    lvl(amb.falls.g, inside ? 0 : clamp01(1 - fd / 110) ** 1.6 * 0.42); lvl(amb.falls2.g, inside ? 0 : clamp01(1 - fd / 160) ** 1.4 * 0.55);
    lvl(amb.rotor.g, clamp01(A.rotor || 0) * 0.7, 0.3); amb.rl.frequency.setTargetAtTime(8 + clamp01(A.rotor || 0) * 11, ctx.currentTime, 0.4);
    lvl(amb.rumble.g, clamp01(A.rumble || 0) * 0.9, 0.3); lvl(amb.whine.g, clamp01(A.whine || 0) * 0.06, 0.3);
    lvl(amb.drone, A.space ? 0.5 : 0, 1.5);
    if (uw) uw.frequency.setTargetAtTime(A.under ? 520 : 22000, ctx.currentTime, 0.15); }
  if (A.space) { for (const k of ['waves', 'surf', 'wind', 'crowd', 'fountain', 'room']) lvl(amb[k].g, 0); lvl(amb.stage, 0); lvl(amb.wind.g, A.surface ? 0 : 0); duckMusic(0.6); return; }
  if (inside) {
    const busy = ['cafe', 'mart', 'bakery', 'terminal', 'skyport', 'arcade', 'cinema', 'gym', 'hotel'].includes(A.inside);
    lvl(amb.waves.g, ['lighthouse', 'cottage', 'surf', 'hotel'].includes(A.inside) ? 0.12 : 0.02); lvl(amb.surf.g, 0); lvl(amb.wind.g, A.inside === 'lighthouse' ? 0.05 : 0);
    lvl(amb.crowd.g, busy ? 0.16 : 0); lvl(amb.fountain.g, 0); lvl(amb.room.g, 0.12); lvl(amb.stage, 0); duckMusic(0.75); return;
  }
  const shore = A.shore ?? 99, coast = A.coast ?? 99, h = A.height || 0;
  const near = clamp01(1 - coast / 45), sea = A.swim ? 1 : near;
  lvl(amb.waves.g, (A.map ? 0.25 : 0.12 + sea * 0.75) * (A.ride === 'flight' ? 0.1 : 1));
  lvl(amb.surf.g, A.map ? 0.04 : clamp01(1 - coast / 14) * 0.22 + (A.swim ? 0.08 : 0));
  lvl(amb.wind.g, clamp01(h / 40) * 0.5 + (A.ride === 'flight' ? 0.5 : A.ride === 'balloon' ? 0.3 : A.ride === 'ferry' ? 0.22 : 0) + (A.map ? 0.12 : 0.03), 1.2);
  lvl(amb.crowd.g, A.map ? 0 : clamp01(A.crowd / 4) * 0.45);
  lvl(amb.fountain.g, A.map ? 0 : clamp01(1 - (A.fountain ?? 99) / 16) * 0.16);
  lvl(amb.room.g, 0);
  // stage: always a little music near the festival; during the live concert it is loud
  const sd = A.stage ?? 9999, concert = A.event === 'concert';
  const sv = clamp01(1 - sd / (concert ? 220 : 90)) ** 1.6 * (concert ? 1 : 0.4) * (A.map ? 0.3 : 1);
  lvl(amb.stage, sv * 0.55, 0.4); amb.stageLp.frequency.setTargetAtTime(500 + 9000 * clamp01(1 - sd / 70), ctx.currentTime, 0.4);
  duckMusic(sv > 0.15 ? 0.15 : 1);
}
function duckMusic(v) { if (duck) duck.gain.setTargetAtTime(v, ctx.currentTime, 0.8); }
function ambTick() {
  if (!ctx || ctx.state !== 'running' || settings.muted) return;
  const A = ambState, now = ctx.currentTime;
  // birds by day (more in forest and farm), crickets at night; none at sea, inside or in the air
  if (!A.inside && !A.map && !A.swim && !A.ride) {
    const green = (A.forest ?? 999) < 90 || (A.farm ?? 999) < 90 ? 2.5 : (A.coast ?? 0) > 8 ? 1 : 0.35;
    if ((A.night ?? 0) < 0.5) { if (Math.random() < 0.06 * green) chirp(now); }
    else if (Math.random() < 0.25) cricket(now);
  }
  // festival beat scheduler (lookahead), only while audible
  if (amb.stage.gain.value > 0.003) { while (amb.nextBeat < now + 0.25) { beat(amb.nextBeat, amb.beat++); amb.nextBeat += 60 / 124 / 2; } }
  else amb.nextBeat = now + 0.1;
}
function chirp(t) {
  const out = ctx.createGain(); out.gain.value = R(0.02, 0.05); const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.value = R(-0.9, 0.9); out.connect(p); p.connect(ambBus); } else out.connect(ambBus);
  const n = 2 + Math.floor(Math.random() * 4), base = R(2600, 4200), kind = Math.random();
  for (let i = 0; i < n; i++) { const s = t + i * R(0.07, 0.12); if (kind < 0.5) tone(s, 0.06, { f0: base, f1: base * R(1.2, 1.5), peak: 0.8, attack: 0.005, out }); else tone(s, 0.09, { f0: base * 1.3, f1: base * 0.8, peak: 0.7, attack: 0.01, out }); }
}
function cricket(t) { const out = ctx.createGain(); out.gain.value = R(0.006, 0.014); out.connect(ambBus); const f = R(4300, 4900); for (let i = 0; i < 3; i++) tone(t + i * 0.045, 0.025, { f0: f, peak: 1, attack: 0.003, out }); }
const BASS = [55, 55, 65.4, 49];
function beat(t, i) {
  const o = amb.stage, s = i % 16, bar = Math.floor(i / 16) % 4;
  if (s % 4 === 0) tone(t, 0.25, { f0: 150, f1: 42, peak: 0.9, out: o });                       // kick
  if (s % 4 === 2) noise(t, 0.05, { type: 'highpass', f0: 7000, peak: 0.25, attack: 0.002, out: o }); // open hat
  if (s % 8 === 4) noise(t, 0.16, { f0: 1800, q: 0.8, peak: 0.35, attack: 0.002, out: o });          // clap
  if (s % 2 === 1) tone(t, 0.18, { type: 'sawtooth', f0: BASS[bar] * 2, peak: 0.12, out: o });       // bass
  if ([0, 3, 6, 10, 12].includes(s)) { const sc = [440, 523, 587, 659, 784]; tone(t, 0.16, { type: 'square', f0: sc[(s + bar * 2) % 5], peak: 0.05, out: o }); }
}

// ---------- music: generative radio stations (original, synthesised) ----------
let musicOn = false, mus = null;
export function music(on) { if (!ctx) ensure(); if (!ctx) return; musicOn = !!on; if (on) startMusic(); else stopMusic(); }
export function setStation(id) { set({ station: id }); }
const CH = { // chord roots + tones (Hz), 2 bars each
  island: [[261.6, 329.6, 392, 523.3], [220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [196, 246.9, 293.7, 392]],
  chill: [[220, 277.2, 329.6, 415.3], [196, 246.9, 293.7, 370], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]],
  night: [[220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2], [164.8, 207.7, 246.9, 329.6]],
};
function startMusic() {
  if (mus || !ctx) return;
  const station = settings.station; if (station === 'off') return;
  const out = ctx.createGain(); out.gain.value = 0; out.connect(duck); out.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
  const send = ctx.createGain(); send.gain.value = station === 'island' ? 0.15 : 0.4; out.connect(send); send.connect(verbSend);
  let pad = null;
  if (station !== 'island') {
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 850; lp.Q.value = 0.4; lp.connect(out); const l = lfo(0.05, 380, lp.frequency);
    const voices = [0, 1, 2, 3].map(() => { const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'triangle'; o2.type = 'sine'; o2.detune.value = 7; const g = ctx.createGain(); g.gain.value = station === 'night' ? 0.035 : 0.05; o1.connect(g); o2.connect(g); g.connect(lp); o1.start(); o2.start(); return { o1, o2 }; });
    pad = { voices, l };
  }
  mus = { out, pad, station, step: 0, next: ctx.currentTime + 0.15 };
  mus.timer = setInterval(musicTick, 80);
}
function stopMusic() {
  if (!mus) return; const m = mus; mus = null; clearInterval(m.timer);
  m.out.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
  setTimeout(() => { m.pad?.voices.forEach(v => { v.o1.stop(); v.o2.stop(); }); m.pad?.l.stop(); m.out.disconnect(); }, 2600);
}
function musicTick() {
  const m = mus; if (!m || ctx.state !== 'running') return;
  const bpm = m.station === 'island' ? 100 : m.station === 'chill' ? 76 : 64, sixteenth = 60 / bpm / 4, chords = CH[m.station];
  while (m.next < ctx.currentTime + 0.3) {
    const t = m.next, s = m.step, bar = Math.floor(s / 16), ch = chords[Math.floor(bar / 2) % 4], pos = s % 16;
    if (pos === 0 && bar % 2 === 0 && m.pad) ch.forEach((f, k) => { m.pad.voices[k].o1.frequency.setTargetAtTime(f / 2, t, 0.6); m.pad.voices[k].o2.frequency.setTargetAtTime(f / 2, t, 0.6); });
    if (m.station === 'island') {
      if (pos % 2 === 0 && Math.random() < (pos % 4 === 0 ? 0.95 : 0.6)) { const f = ch[Math.floor(Math.random() * 4)] * (Math.random() < 0.3 ? 2 : 1); marimba(t, f, m.out); }
      if (pos === 0 || pos === 8 || (pos === 11 && Math.random() < 0.5)) tone(t, 0.35, { type: 'triangle', f0: ch[0] / 2, peak: 0.16, out: m.out });
      if (pos % 4 === 2) noise(t, 0.05, { type: 'highpass', f0: 6000, peak: 0.03, attack: 0.01, out: m.out });
    } else if (m.station === 'chill') {
      if (pos % 4 === 0 && Math.random() < 0.55) { const f = ch[Math.floor(Math.random() * 4)] * 2; tone(t, 1.2, { type: 'triangle', f0: f, peak: 0.05, attack: 0.01, out: m.out }); tone(t, 0.8, { f0: f * 2, peak: 0.012, out: m.out }); }
      if (pos === 0) tone(t, 1.4, { f0: ch[0] / 2, peak: 0.12, attack: 0.02, out: m.out });
      if (pos === 4 || pos === 12) noise(t, 0.08, { f0: 1500, q: 0.6, peak: 0.025, attack: 0.004, out: m.out });
    } else {
      if (pos % 8 === 0 && Math.random() < 0.6) bell(t, ch[Math.floor(Math.random() * 4)] * 2, m.out);
    }
    m.step++; m.next += sixteenth;
  }
}
function marimba(t, f, out) { tone(t, 0.45, { f0: f, peak: 0.09, attack: 0.002, out }); tone(t, 0.12, { f0: f * 4, peak: 0.02, attack: 0.001, out }); }
function bell(t, f, out) { tone(t, 2.6, { f0: f, peak: 0.06, attack: 0.003, out }); tone(t, 1.6, { f0: f * 2.76, peak: 0.02, attack: 0.002, out }); tone(t, 0.8, { f0: f * 5.4, peak: 0.008, attack: 0.001, out }); }
