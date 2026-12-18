// Original background music, written as note patterns and played on the audio
// clock: a laid-back workshop loop for the garage and a driving loop for the road.
// It shares the sound effects' AudioContext, so the same first touch unlocks both.
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
// Each bar: chord root (MIDI), chord tones, and eight melody notes (null = rest).
const TRACKS = {
  garage: { bpm: 92, swing: .14, bars: [
    { root: 36, tones: [60, 64, 67], lead: [64, 67, 72, 67, 64, 67, 69, 67] },
    { root: 33, tones: [57, 60, 64], lead: [64, 69, 72, 69, 64, 69, 71, 69] },
    { root: 29, tones: [53, 57, 60], lead: [65, 69, 72, 69, 65, 69, 74, 72] },
    { root: 31, tones: [55, 59, 62], lead: [62, 67, 71, 67, 74, 71, 67, null] },
    { root: 36, tones: [60, 64, 67], lead: [72, null, 67, 64, 67, null, 64, 60] },
    { root: 33, tones: [57, 60, 64], lead: [69, null, 64, 60, 64, null, 69, 72] },
    { root: 29, tones: [53, 57, 60], lead: [72, 69, 65, 69, 72, 74, 72, 69] },
    { root: 31, tones: [55, 59, 62], lead: [67, null, 71, null, 74, 71, 67, null] }
  ] },
  drive: { bpm: 138, swing: 0, bars: [
    { root: 33, tones: [57, 60, 64], lead: [69, 72, 76, 72, 69, 72, 76, 79] },
    { root: 29, tones: [53, 57, 60], lead: [69, 72, 77, 72, 69, 72, 77, 81] },
    { root: 36, tones: [60, 64, 67], lead: [67, 72, 76, 72, 67, 72, 76, 79] },
    { root: 31, tones: [55, 59, 62], lead: [67, 71, 74, 71, 79, 74, 71, 74] },
    { root: 33, tones: [57, 60, 64], lead: [81, null, 76, 72, 76, null, 72, 69] },
    { root: 29, tones: [53, 57, 60], lead: [77, null, 72, 69, 72, null, 77, 81] },
    { root: 36, tones: [60, 64, 67], lead: [79, 76, 72, 76, 79, 84, 79, 76] },
    { root: 31, tones: [55, 59, 62], lead: [74, 71, 74, 79, 83, 79, 74, 71] }
  ] }
};
export class Music {
  constructor(sound) { this.sound = sound; this.enabled = true; this.track = null; this.wanted = null; this.step = 0; this.next = 0; this.boost = false; this.timer = null; }
  setEnabled(on) { this.enabled = !!on; if (!this.enabled) this._silence(); }
  // Called every frame with the track the screen calls for (or null); cheap when nothing changes.
  want(name, boost = false) {
    this.boost = boost; this.wanted = name;
    const ctx = this.sound.ctx, ok = this.enabled && this.sound._available();
    // A new sound context (after the app came back from the background): start over on it.
    if (this.gen !== this.sound.generation) { this.gen = this.sound.generation; this.out = null; this.track = null; }
    if (!ok || !name) { if (this.track) this._silence(); return; }
    if (!this.out) { this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(this.sound.master); }
    if (this.track !== name) {
      this.track = name; this.step = 0; this.next = ctx.currentTime + .08;
      this.out.gain.cancelScheduledValues(ctx.currentTime); this.out.gain.setTargetAtTime(name === 'garage' ? .5 : .42, ctx.currentTime, .25);
    }
    if (!this.timer) this.timer = setInterval(() => this._schedule(), 80);
    this._schedule();
  }
  _silence() {
    this.track = null; if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const ctx = this.sound.ctx; if (this.out && ctx && ctx.state !== 'closed') { this.out.gain.cancelScheduledValues(ctx.currentTime); this.out.gain.setTargetAtTime(0, ctx.currentTime, .06); }
  }
  _schedule() {
    const ctx = this.sound.ctx; if (!this.track || !ctx || ctx.state !== 'running') return;
    const def = TRACKS[this.track], eighth = 30 / def.bpm;
    // A stalled tab must not dump a backlog of notes at once.
    if (this.next < ctx.currentTime - .2) this.next = ctx.currentTime + .05;
    while (this.next < ctx.currentTime + .3) {
      const i = this.step % 8, bar = def.bars[Math.floor(this.step / 8) % def.bars.length], t = this.next + (i % 2 ? def.swing * eighth : 0);
      if (this.track === 'garage') this._garage(bar, i, t, eighth); else this._drive(bar, i, t, eighth);
      this.step++; this.next += eighth;
    }
  }
  _garage(bar, i, t, eighth) {
    if (bar.lead[i] !== null) this._mallet(midi(bar.lead[i]), t, .5, .16);
    if (i === 0 || i === 4) this._tone(midi(bar.root), t, eighth * 2.6, 'triangle', .3);
    if (i === 3) this._tone(midi(bar.root + 7), t, eighth * 1.2, 'triangle', .2);
    if (i === 2 || i === 6) for (const n of bar.tones) this._mallet(midi(n), t, .28, .05);
    if (i % 2) this._noise(t, .035, 6500, .035);
  }
  _drive(bar, i, t, eighth) {
    const up = this.boost ? 12 : 0;
    this._tone(midi(bar.root + (i % 2 ? 12 : 0)), t, eighth * .85, 'sawtooth', .16, 520);
    if (bar.lead[i] !== null) this._tone(midi(bar.lead[i] + up), t, eighth * .9, 'square', .055, 2600);
    if (i === 0 || i === 4) for (const n of bar.tones) this._tone(midi(n), t, eighth * 1.7, 'triangle', .05);
    if (i % 2 === 0) this._kick(t);
    if (i === 2 || i === 6) this._noise(t, .11, 1900, .16);
    this._noise(t, .03, 8000, i % 2 ? .07 : .035);
  }
  _voice(osc, gain, t, length) { osc.connect(gain); gain.connect(this.out); osc.start(t); osc.stop(t + length + .05); osc.onended = () => { osc.disconnect(); gain.disconnect(); }; }
  _tone(freq, t, length, type, level, cutoff = 0) {
    const ctx = this.sound.ctx, osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(level, t + .008); gain.gain.exponentialRampToValueAtTime(.0008, t + length);
    if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; osc.connect(f); f.connect(gain); gain.connect(this.out); osc.start(t); osc.stop(t + length + .05); osc.onended = () => { osc.disconnect(); f.disconnect(); gain.disconnect(); }; return; }
    this._voice(osc, gain, t, length);
  }
  // A wooden mallet: a sine with a short bright partial on top.
  _mallet(freq, t, length, level) {
    this._tone(freq, t, length, 'sine', level); this._tone(freq * 4, t, .07, 'sine', level * .35);
  }
  _kick(t) {
    const ctx = this.sound.ctx, osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = 'sine';
    osc.frequency.setValueAtTime(130, t); osc.frequency.exponentialRampToValueAtTime(45, t + .11);
    gain.gain.setValueAtTime(.42, t); gain.gain.exponentialRampToValueAtTime(.001, t + .16); this._voice(osc, gain, t, .16);
  }
  _noise(t, length, freq, level) {
    const ctx = this.sound.ctx; if (!this.sound.noise) return;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gain = ctx.createGain(); src.buffer = this.sound.noise;
    f.type = freq > 4000 ? 'highpass' : 'bandpass'; f.frequency.value = freq;
    gain.gain.setValueAtTime(level, t); gain.gain.exponentialRampToValueAtTime(.001, t + length);
    src.connect(f); f.connect(gain); gain.connect(this.out); src.start(t, Math.random() * .5, length + .02); src.onended = () => { src.disconnect(); f.disconnect(); gain.disconnect(); };
  }
}
