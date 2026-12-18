// Sound, synthesized from the pigeon: soft coos, beak taps, wing flutter. No samples.
let settings = () => ({ sfx: true, vib: true });
export function initSound(get) {
  settings = get;
}
let AC = null;
let master = null;
// going to the background: let the audio sleep (resumed by the next touch or sound)
export function suspendAudio() {
  AC?.suspend?.().catch(() => {});
}
// sound check only (tools/soundcheck-scenario.js): forget the context so the next sound makes a new one
export function resetAudio() {
  AC = null;
  master = null;
}
function audio() {
  if (!settings().sfx) return null;
  if (AC && AC.state === 'closed') AC = null; // the system took it away: start a new one
  if (!AC) {
    try {
      // iOS: follow the silent switch and leave the player's own music playing
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const comp = AC.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      master = AC.createGain();
      master.gain.value = 1.75; // +10 dB over 0.55: the busy flock measured −37 LUFS (polish §7 aims −16…−18)
      // +6 dB after the compressor (its auto makeup gain undoes level changes before it):
      // the busy flock measured −25.8 LUFS, polish §7 aims −16…−18 (2026-12-17, Jinwoo OK)
      const out = AC.createGain();
      out.gain.value = 2;
      // peak limiter so many cues at once stay under −1 dB
      const lim = AC.createDynamicsCompressor();
      lim.threshold.value = -4;
      lim.knee.value = 0;
      lim.ratio.value = 20;
      lim.attack.value = 0.001;
      lim.release.value = 0.08;
      master.connect(comp).connect(out).connect(lim).connect(AC.destination);
    } catch {
      return null;
    }
  }
  if (AC.state !== 'running') AC.resume().catch(() => {});
  return AC;
}
let noiseBuf = null;
function noise() {
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.5, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
function tap(gain = 0.35, freq = 2600) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise();
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq * (0.85 + Math.random() * 0.3);
  bp.Q.value = 6;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
  src.connect(bp).connect(g).connect(master);
  src.start(t, Math.random() * 0.4, 0.05);
}
function coo(pitch = 1, gain = 0.25) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  [0, 0.16].forEach((dt, i) => {
    const o = a.createOscillator();
    o.type = 'triangle';
    const f0 = (620 - i * 70) * pitch;
    o.frequency.setValueAtTime(f0 * 0.92, t + dt);
    o.frequency.linearRampToValueAtTime(f0, t + dt + 0.05);
    o.frequency.linearRampToValueAtTime(f0 * 0.86, t + dt + 0.14);
    const lp = a.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t + dt);
    g.gain.exponentialRampToValueAtTime(gain, t + dt + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.15);
    o.connect(lp).connect(g).connect(master);
    o.start(t + dt);
    o.stop(t + dt + 0.17);
  });
}
function flutter(len = 0.35, gain = 0.25) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise();
  src.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1100;
  bp.Q.value = 1.2;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  for (let i = 0; i < len / 0.06; i++) {
    g.gain.setValueAtTime(gain, t + i * 0.06);
    g.gain.exponentialRampToValueAtTime(0.01, t + i * 0.06 + 0.045);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(g).connect(master);
  src.start(t);
  src.stop(t + len + 0.05);
}
function chime(notes, gain = 0.2, step = 0.09) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  notes.forEach((f, i) => {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t + i * step);
    g.gain.exponentialRampToValueAtTime(gain, t + i * step + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * step + 0.35);
    o.connect(g).connect(master);
    o.start(t + i * step);
    o.stop(t + i * step + 0.4);
  });
}
const SND = {
  press: () => tap(0.3, 1800),
  peck: (n) => tap(Math.min(0.42, 0.22 + n * 0.03), 2400 + Math.min(n, 8) * 120),
  toss: () => flutter(0.18, 0.12),
  startle: () => flutter(0.45, 0.22),
  clear: () => chime([587, 698], 0.05, 0.07), // a pile emptied (gold number): soft and low, it comes often
  land: () => {
    tap(0.3, 900);
    setTimeout(() => tap(0.2, 2000), 40);
  },
  summon: () => coo(0.95 + Math.random() * 0.2, 0.12),
  buy: () => {
    coo(1.15, 0.22);
    setTimeout(() => tap(0.3, 2600), 120);
  },
  denied: () => tap(0.25, 700),
  end: () => chime([784, 659, 523], 0.18, 0.12),
  start: () => {
    flutter(0.6, 0.2);
    coo(1, 0.2);
  },
  best: () => chime([523, 659, 784, 1046], 0.18),
  gulp: () => {
    for (let i = 0; i < 5; i++) setTimeout(() => tap(0.32, 1500 + i * 260), i * 28);
  },
  shoo: () => {
    flutter(0.3, 0.26);
    tap(0.3, 1200);
  },
  call: () => {
    coo(1.2, 0.26);
    setTimeout(() => coo(1.3, 0.22), 260);
  },
  lay: () => tap(0.22, 1100),
  hatch: () => chirp(),
  gild: () => {
    // crumbs turn gold: a soft beak tap and a low glint, not a bright bell
    tap(0.16, 1500);
    chime([587], 0.045, 0);
  },
  quack: () => quack(),
  mew: () => mew(0.95 + Math.random() * 0.1),
  hiss: () => {
    // a cat sent off: a startled mew and a scramble
    mew(1.12);
    flutter(0.22, 0.14);
  },
  woof: () => woof(),
  yelp: () => {
    // a dog sent off: a short high-ish woof and paws
    woof();
    setTimeout(() => tap(0.2, 900), 90);
    setTimeout(() => tap(0.16, 800), 170);
  },
  train: () => rumble(1.4),
  kid: () => tap(0.2, 2200),
  // maps 5–8: a wave washing in, a sled swishing by, a balloon popping
  wave: () => {
    flutter(0.32, 0.45);
    setTimeout(() => flutter(0.2, 0.3), 260);
  },
  sled: () => flutter(0.22, 0.5),
  pop: () => {
    tap(0.42, 760);
    setTimeout(() => flutter(0.2, 0.14), 40);
  },
  signal: () => coo(1.35, 0.18),
  trait: () => chime([659, 880, 1046], 0.2, 0.08),
  // a rare pigeon lands: wings, then a low coo
  rareIn: (tier) => {
    flutter(0.3, 0.16);
    setTimeout(() => coo(0.82, 0.22), 200);
    // the rarer tiers: a low two-note call after the coo
    if (tier && tier !== 'rare') setTimeout(() => chime(tier === 'myth' ? [392, 523, 659] : [392, 523], 0.09, 0.14), 520);
  },
  // caught: wings, a coo, three soft rising notes (no high bell)
  catchRare: () => {
    flutter(0.4, 0.2);
    coo(1.1, 0.24);
    setTimeout(() => chime([523, 659, 784], 0.1, 0.08), 160);
  },
  // a kind caught for the first time: the catch, then a slower low rising call (top 784 Hz)
  newKind: () => {
    SND.catchRare();
    setTimeout(() => chime([392, 523, 659, 784], 0.16, 0.1), 620);
  },
};
function chirp() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  [0, 0.09].forEach((dt) => {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1500, t + dt);
    o.frequency.exponentialRampToValueAtTime(2100, t + dt + 0.06);
    const gn = a.createGain();
    gn.gain.setValueAtTime(0.0001, t + dt);
    gn.gain.exponentialRampToValueAtTime(0.14, t + dt + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.07);
    o.connect(gn).connect(master);
    o.start(t + dt);
    o.stop(t + dt + 0.08);
  });
}
function quack() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(520, t);
  o.frequency.linearRampToValueAtTime(380, t + 0.14);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 900;
  bp.Q.value = 3;
  const gn = a.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(bp).connect(gn).connect(master);
  o.start(t);
  o.stop(t + 0.18);
}
// a cat: a short soft mew, a voiced glide down through a mellow band (kept under ~800 Hz)
function mew(k = 1) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(560 * k, t);
  o.frequency.linearRampToValueAtTime(700 * k, t + 0.07);
  o.frequency.exponentialRampToValueAtTime(430 * k, t + 0.26);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1300;
  const gn = a.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(lp).connect(gn).connect(master);
  o.start(t);
  o.stop(t + 0.32);
}
// a dog: one low soft woof (a voiced thump and a breath of noise)
function woof() {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const o = a.createOscillator();
  o.type = 'sawtooth';
  // pitched up enough for a phone speaker: most of it above 500 Hz, still a low voice
  o.frequency.setValueAtTime(420, t);
  o.frequency.exponentialRampToValueAtTime(250, t + 0.13);
  const lp = a.createBiquadFilter();
  lp.type = 'bandpass';
  lp.frequency.value = 820;
  lp.Q.value = 1.1;
  const gn = a.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(0.26, t + 0.015);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(lp).connect(gn).connect(master);
  o.start(t);
  o.stop(t + 0.18);
}
function rumble(len) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise();
  src.loop = true;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 650;
  bp.Q.value = 0.8;
  const gn = a.createGain();
  gn.gain.setValueAtTime(0.0001, t);
  gn.gain.exponentialRampToValueAtTime(0.16, t + 0.3);
  for (let i = 0; i < len / 0.18; i++) gn.gain.setValueAtTime(i % 2 ? 0.12 : 0.17, t + 0.3 + i * 0.18);
  gn.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(bp).connect(gn).connect(master);
  src.start(t);
  src.stop(t + len + 0.05);
}

// the iOS app has no web vibration: Capacitor's Haptics plugin taps instead
const nativeHaptics = () => window.Capacitor?.isNativePlatform?.() && typeof window.Capacitor.nativePromise === 'function';
function haptic(ms = 8) {
  if (!settings().vib) return;
  try {
    if (nativeHaptics()) window.Capacitor.nativePromise('Haptics', 'impact', { style: ms >= 40 ? 'HEAVY' : ms >= 20 ? 'MEDIUM' : 'LIGHT' }).catch(() => {});
    else navigator.vibrate?.(ms);
  } catch {}
}

export { audio, tap, coo, flutter, chime, SND, chirp, quack, rumble, haptic };
