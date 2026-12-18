// Original synthesized sounds. All AudioContext creation/resume is user-gesture gated.
// Overall level. 0.45 was too quiet on earphones.
const LEVEL = 1.1;
// Soft clip to a -1 dBFS ceiling: transparent below about -6 dBFS.
const CEIL = 0.89;
const CEILING_CURVE = (() => { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2; c[i] = CEIL * Math.tanh(x / CEIL); } return c; })();
export class Sound {
  constructor() {
    this.enabled = true; this.ctx = null; this.ready = false;
    this.cues = new Set();
    // Bumped whenever the context is replaced; anything holding nodes (the music) rebuilds them.
    this.generation = 0; this.stale = false;
  }
  // iOS: after the app has been in the background, the context can come back reporting
  // 'running' yet make no sound. Leaving marks it stale; the next touch builds a new one.
  background() {
    if (!this.ctx || this.ctx.state === 'closed') return;
    this.stale = true; this.ready = false;
    try { this.cues.clear(); this.ctx.suspend(); } catch {}
  }
  async unlock() {
    try {
      if (this.ctx && this.stale) {
        const old = this.ctx; this.ctx = null; this.master = null; this.engine = null; this.engineGain = null; this.stale = false;
        try { await old.close(); } catch {}
      }
      if (!this.ctx) {
        this.generation++;
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        this.ctx = new Audio();
        this.master = this.ctx.createGain(); this.master.gain.value = this.enabled ? LEVEL : 0;
        // Louder overall, with a limiter so a pile-up of sounds does not crackle.
        this.limiter = this.ctx.createDynamicsCompressor(); this.limiter.threshold.value = -10; this.limiter.knee.value = 8; this.limiter.ratio.value = 8; this.limiter.attack.value = .003; this.limiter.release.value = .12;
        // The compressor adds its own make-up gain, so it cannot be trusted as a ceiling. A soft clipper
        // after it keeps every pile-up under -1 dBFS (0.89).
        // A shaper reads its curve over input -1..1, so the signal is halved first and the curve spans -2..2.
        this.ceilingIn = this.ctx.createGain(); this.ceilingIn.gain.value = 0.5;
        this.ceiling = this.ctx.createWaveShaper(); this.ceiling.curve = CEILING_CURVE; this.ceiling.oversample = '2x';
        this.master.connect(this.limiter); this.limiter.connect(this.ceilingIn); this.ceilingIn.connect(this.ceiling); this.ceiling.connect(this.ctx.destination);
        // Coming back from the home screen leaves the context suspended or interrupted.
        this.ctx.addEventListener('statechange', () => { this.ready = this.ctx.state === 'running'; });
        this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
        this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 240;
        this.engine = this.ctx.createOscillator(); this.engine.type = 'sawtooth'; this.engine.frequency.value = 38;
        this.engine.connect(this.engineFilter); this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master); this.engine.start();
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        // Two persistent turbo sources share the existing context/master. Drive
        // only changes their parameters; no per-frame voices or JS timers.
        this.turboGain = this.ctx.createGain(); this.turboGain.gain.value = 0; this.turboGain.connect(this.master);
        this.turbo = this.ctx.createOscillator(); this.turbo.type = 'triangle'; this.turbo.frequency.value = 240;
        this.turboToneGain = this.ctx.createGain(); this.turboToneGain.gain.value = 0.065;
        this.turbo.connect(this.turboToneGain); this.turboToneGain.connect(this.turboGain); this.turbo.start();
        this.turboAir = this.ctx.createBufferSource(); this.turboAir.buffer = this.noise; this.turboAir.loop = true;
        this.turboFilter = this.ctx.createBiquadFilter(); this.turboFilter.type = 'bandpass'; this.turboFilter.Q.value = 1.1; this.turboFilter.frequency.value = 1700;
        this.turboAirGain = this.ctx.createGain(); this.turboAirGain.gain.value = 0.045;
        this.turboAir.connect(this.turboFilter); this.turboFilter.connect(this.turboAirGain); this.turboAirGain.connect(this.turboGain); this.turboAir.start();
      }
      await this.ctx.resume(); this.ready = this.ctx.state === 'running';
    } catch { this.ready = false; }
  }
  // A full-screen ad covers the game: hold every sound, then carry on where it was.
  pauseForAd() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.adPaused = true; try { this.cancelCues(); this.ctx.suspend(); } catch {}
  }
  async resumeAfterAd() {
    if (!this.adPaused || !this.ctx) return;
    this.adPaused = false; try { await this.ctx.resume(); } catch {}
    this.ready = this.ctx.state === 'running';
  }
  // True when the context exists but has stopped (after a phone call, the home screen, a locked phone).
  stalled() { return !!this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed'; }
  _available() { return !!(this.ctx && this.master && this.enabled && this.ready && this.ctx.state === 'running'); }
  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) { this.cancelCues(); this.drive(0, false); }
    if (this.ctx && this.master && this.ctx.state !== 'closed') this.master.gain.setTargetAtTime(this.enabled ? LEVEL : 0, this.ctx.currentTime, 0.02);
  }
  drive(speed, running, boost = 0, release = false) {
    if (!this.ctx || !this.engine || !this.engineGain || this.ctx.state === 'closed') return;
    const t = this.ctx.currentTime;
    speed = Number.isFinite(speed) ? Math.max(0, Math.min(120, speed)) : 0;
    boost = Number.isFinite(boost) ? Math.max(0, Math.min(1, boost)) : 0;
    release = !!release;
    const fever = boost >= 0.8, rush = fever || release;
    this.engine.frequency.setTargetAtTime(36 + speed * (release ? 1.6 : 1.4) + boost * 14 + (release ? 32 : fever ? 26 : 0), t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(240 + boost * 120 + (release ? 520 : fever ? 360 : 0), t, 0.08);
    this.turbo.frequency.setTargetAtTime(release ? 300 + speed * 4 : 220 + speed * 3.2, t, 0.1);
    this.turboFilter.frequency.setTargetAtTime(release ? Math.min(4800, 2200 + speed * 22) : 1400 + speed * 18, t, 0.1);
    // Release trades tonal weight for air, with a lower combined gain than fever.
    this.turboToneGain.gain.setTargetAtTime(release ? 0.035 : 0.065, t, 0.08);
    this.turboAirGain.gain.setTargetAtTime(release ? 0.065 : 0.045, t, 0.08);
    if (!running || !this._available()) {
      this.engineGain.gain.cancelScheduledValues(t);
      this.engineGain.gain.setValueAtTime(0, t);
      this.turboGain.gain.cancelScheduledValues(t);
      this.turboGain.gain.setValueAtTime(0, t);
    } else {
      this.engineGain.gain.setTargetAtTime(0.055 + (release ? 0 : boost * 0.006), t, 0.05);
      this.turboGain.gain.setTargetAtTime(rush ? 1 : 0, t, rush ? 0.045 : 0.07);
    }
  }
  // Audio-clock scheduling only: no JS timers to survive a pause. Every transient
  // disconnects on end; musical voices also have immediate, idempotent cancellation.
  _track(source, nodes, group) {
    const voice = { group, stop: null };
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      source.onended = null;
      for (const node of nodes) node.disconnect();
      this.cues.delete(voice);
    };
    voice.stop = () => { try { source.stop(); } catch { /* Already ended/closed. */ } cleanup(); };
    source.onended = cleanup;
    if (group !== null) {
      // A repeated cue storm remains bounded even if currentTime is suspended.
      if (this.cues.size >= 32) this.cues.values().next().value.stop();
      this.cues.add(voice);
    }
  }
  cancelCues(group) {
    for (const voice of this.cues) if (group === undefined || voice.group === group) voice.stop();
  }
  _cue({ from = 440, to = from, duration = 0.12, volume = 0.08, type = 'sine', delay = 0,
    attack = 0.006, group = 'tone', noise = false, at = null }) {
    if (!this._available()) return;
    const c = this.ctx, t = (at ?? c.currentTime) + delay, gain = c.createGain();
    const source = noise ? c.createBufferSource() : c.createOscillator();
    const nodes = [source, gain];
    if (noise) {
      source.buffer = this.noise;
      const filter = c.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.6;
      filter.frequency.setValueAtTime(from, t); filter.frequency.exponentialRampToValueAtTime(to, t + duration);
      source.connect(filter); filter.connect(gain); nodes.push(filter);
    } else {
      source.type = type; source.frequency.setValueAtTime(from, t);
      source.frequency.exponentialRampToValueAtTime(to, t + duration); source.connect(gain);
    }
    gain.gain.setValueAtTime(attack ? 0 : volume, t);
    if (attack) gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    gain.connect(this.master);
    this._track(source, nodes, group);
    source.start(t); source.stop(t + duration);
  }
  tone(from, to, duration, volume, type = 'sine', delay = 0, group = 'tone') {
    // Zero attack preserves the existing impact envelope exactly.
    this._cue({ from, to, duration, volume, type, delay, attack: 0, group });
  }
  hit(mass, pan = 0, strength = 1) {
    if (!this._available()) return;
    const c = this.ctx, t = c.currentTime;
    this.tone(115 / mass, 29, 0.19 + mass * 0.03, 0.7 * strength, 'sine', 0, null);
    this.tone(370, 105, 0.085, 0.09 * strength, 'triangle', 0, null);
    const src = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain(), stereo = c.createStereoPanner();
    src.buffer = this.noise; filter.type = 'lowpass'; filter.frequency.setValueAtTime(3100 / mass, t);
    filter.frequency.exponentialRampToValueAtTime(380, t + 0.2);
    gain.gain.setValueAtTime(0.34 * strength, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    stereo.pan.value = Math.max(-0.7, Math.min(0.7, pan));
    src.connect(filter); filter.connect(gain); gain.connect(stereo); stereo.connect(this.master);
    this._track(src, [src, filter, gain, stereo], null);
    src.start(); src.stop(t + 0.27);
    // Phone speakers drop almost everything under 500 Hz: a short bright knock carries the impact there.
    this._cue({ from: 2400, to: 1100, duration: 0.06, volume: 0.65 * strength, attack: 0.001, noise: true, group: null });
    this._cue({ from: 1500 / Math.sqrt(mass), to: 700 / Math.sqrt(mass), duration: 0.06, volume: 0.25 * strength, attack: 0.001, type: 'triangle', group: null });
    this.tone(690, 310, 0.065, 0.07 * strength, 'triangle', 0.095, null);
    this.tone(410, 180, 0.055, 0.045 * strength, 'triangle', 0.17, null);
  }
  chain(count, { precision = false, fever = false } = {}) {
    if (!this._available()) return;
    this.cancelCues('chain');
    const notes = [0, 2, 4, 7, 9, 12, 14, 16];
    const length = Number.isFinite(count) ? Math.max(0, Math.min(8, Math.floor(count))) : 0;
    const base = precision ? 587.33 : 440, at = this.ctx.currentTime;
    for (let i = 0; i < length; i++) {
      const pitch = base * 2 ** (notes[i] / 12);
      this._cue({ from: pitch, to: pitch * 1.005, duration: 0.105, delay: i * 0.075,
        at, volume: precision ? 0.26 : 0.2, type: fever ? 'triangle' : 'sine', group: 'chain' });
    }
  }
  // One rising note per consecutive strike inside a weave.
  step(count, fever = false) {
    if (!this._available()) return;
    const notes = [0, 2, 4, 7, 9, 12, 14, 16, 19], n = Math.max(1, Math.min(9, Math.floor(count) || 1));
    const pitch = 523.25 * 2 ** (notes[n - 1] / 12);
    this._cue({ from: pitch, to: pitch * 1.01, duration: 0.09, at: this.ctx.currentTime,
      volume: 0.22, type: fever ? 'triangle' : 'sine', group: 'step' });
  }
  // Fuel car: two rising notes.
  refuel() {
    if (!this._available()) return;
    const at = this.ctx.currentTime;
    this._cue({ from: 520, to: 780, at, duration: 0.12, volume: 0.14, type: 'triangle', group: 'refuel' });
    this._cue({ from: 780, to: 1170, at, duration: 0.2, volume: 0.13, type: 'triangle', delay: 0.09, group: 'refuel' });
  }
  // Tanker blast: a low thump with a rush of noise.
  boom() {
    if (!this._available()) return;
    this.cancelCues('boom');
    const at = this.ctx.currentTime;
    this._cue({ from: 150, to: 34, at, duration: 0.5, volume: 0.5, group: 'boom' });
    this._cue({ from: 2600, to: 220, at, duration: 0.55, volume: 0.2, attack: 0.004, noise: true, group: 'boom' });
    this._cue({ from: 520, to: 180, at, duration: 0.22, volume: 0.08, type: 'triangle', delay: 0.05, group: 'boom' });
    this._cue({ from: 2800, to: 1200, at, duration: 0.09, volume: 0.55, attack: 0.001, noise: true, group: 'boom' });
  }
  feverReady() {
    if (!this._available()) return;
    this.cancelCues('ready');
    const at = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((pitch, i) => this._cue({ from: pitch, to: pitch * 1.025,
      at, duration: 0.13, volume: 0.17, delay: i * 0.075, group: 'ready' }));
  }
  feverStart() {
    if (!this._available()) return;
    this.cancelCues('ready'); this.cancelCues('fever'); this.cancelCues('release');
    const at = this.ctx.currentTime;
    // Soft toy-motor ignition, a small major chord, and an airy upward sweep.
    [261.63, 329.63, 392].forEach(pitch => this._cue({ from: pitch, to: pitch * 1.12,
      at, duration: 0.28, volume: 0.065, type: 'triangle', group: 'fever' }));
    this._cue({ from: 450, to: 2400, at, duration: 0.28, volume: 0.055, attack: 0.04, noise: true, group: 'fever' });
  }
  // Bus bowling: a two-note toy horn, then a rising knock for every car it sends flying.
  horn() {
    if (!this._available()) return;
    const at = this.ctx.currentTime;
    for (const [pitch, delay] of [[311, 0], [392, 0], [311, 0.2], [392, 0.2]]) this._cue({ from: pitch, to: pitch, at, duration: 0.15, volume: 0.09, type: 'square', delay, group: 'horn' });
  }
  pin(count) {
    if (!this._available()) return;
    const pitch = 330 * Math.pow(1.06, Math.min(count, 16));
    this._cue({ from: pitch * 2, to: pitch, duration: 0.08, volume: 0.36, type: 'triangle', group: 'pin' });
    this._cue({ from: 1800, to: 600, duration: 0.06, volume: 0.2, attack: 0.002, noise: true, group: 'pin' });
  }
  // Sports car: a quick rising whine as it takes off, a bright ping off every rail.
  rev() {
    if (!this._available()) return;
    const at = this.ctx.currentTime;
    this._cue({ from: 180, to: 720, at, duration: 0.32, volume: 0.11, type: 'sawtooth', group: 'rev' });
    this._cue({ from: 360, to: 1440, at, duration: 0.32, volume: 0.05, type: 'triangle', group: 'rev' });
  }
  bank() {
    if (!this._available()) return;
    this._cue({ from: 1320, to: 1760, duration: 0.07, volume: 0.3, type: 'triangle', group: 'bank' });
  }
  // A truck broken during fever: a short, bright crunch on top of the hit.
  smash() {
    if (!this._available()) return;
    const at = this.ctx.currentTime;
    this._cue({ from: 220, to: 55, at, duration: 0.26, volume: 0.34, group: 'smash' });
    this._cue({ from: 3200, to: 500, at, duration: 0.2, volume: 0.13, attack: 0.003, noise: true, group: 'smash' });
    this._cue({ from: 880, to: 1320, at, duration: 0.12, volume: 0.07, type: 'triangle', delay: 0.03, group: 'smash' });
  }
  // Three quick ticks: the fever is about to end.
  feverWarn() {
    if (!this._available()) return;
    const at = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this._cue({ from: 990, to: 940, at, duration: 0.07, volume: 0.07, type: 'square', delay: i * 0.3, group: 'fever' });
  }
  feverEnd() {
    if (!this._available()) return;
    this.cancelCues('ready'); this.cancelCues('fever');
    const at = this.ctx.currentTime;
    this._cue({ from: 523.25, to: 392, at, duration: 0.16, volume: 0.055, group: 'fever' });
    this._cue({ from: 329.63, to: 261.63, at, duration: 0.22, volume: 0.045, delay: 0.075, group: 'fever' });
    this._cue({ from: 440, to: 130, at, duration: 0.26, volume: 0.07, type: 'triangle', group: 'fever' });
    this._cue({ from: 1800, to: 400, at, duration: 0.23, volume: 0.035, attack: 0.025, noise: true, group: 'fever' });
  }
  roadOpen() {
    if (!this._available()) return;
    this.cancelCues('fever'); this.cancelCues('release');
    const at = this.ctx.currentTime;
    this._cue({ from: 700, to: 3600, at, duration: 0.42, volume: 0.055, attack: 0.055, noise: true, group: 'release' });
    this._cue({ from: 360, to: 640, at, duration: 0.28, volume: 0.035, attack: 0.02, type: 'triangle', group: 'release' });
  }
  miss() { this.tone(220, 145, 0.14, 0.12, 'triangle'); }
  // A soft wooden tick for any button.
  tap() { this.tone(620, 430, 0.05, 0.22, 'triangle'); }
  double() {
    this.tone(520,780,.11,.10,'triangle',.08);
    this.tone(780,1040,.16,.08,'sine',.15);
  }
  upgrade() {
    this.tone(392,440,.14,.12,'triangle');
    this.tone(523,587,.15,.12,'triangle',.08);
    this.tone(784,880,.23,.10,'sine',.16);
  }
}
