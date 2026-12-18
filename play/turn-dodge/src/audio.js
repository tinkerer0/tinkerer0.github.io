// 소리: 유리 큐브가 대리석 위를 구르는 소리와 깨지는 소리, 아이템마다 같은 재질(유리·대리석)로 만든 효과음.
// 배경은 낮은 패드(가장 높은 음 659Hz). 마지막에 압축기 + 부드러운 천장(−1 dB)을 둬서 폰 스피커에서도 크게 들리되 찢어지지 않게 한다.
const CHORDS = [
  [110.0, 164.81, 220.0, 261.63, 329.63],
  [87.31, 130.81, 174.61, 220.0, 329.63],
  [98.0, 146.83, 196.0, 246.94, 293.66],
  [82.41, 123.47, 164.81, 196.0, 293.66]
];
const CHORD_EVERY_MS = 9000;
const MUSIC_GAIN = 0.12;
const SFX_GAIN = 1.0;
// 최종 출력 천장: −1 dB(0.891)보다 조금 아래
const CEILING = 0.87;

// 아이템 효과음 후보. 'A'가 기본, tools/sound-board.html에서 들어 보고 'B'로 바꿀 수 있다
export const ITEM_VARIANT = {
  bolt: 'A', wave: 'A', laser: 'L1', meteor: 'A', smash: 'A', // laser L1(포탑 광선, 2026-11-27 Jinwoo "알아서 어울리게")
  bomb: 'A', ball: 'A', hole: 'A', freeze: 'A', shield: 'A',
  firework: 'A', tornado: 'A', saw: 'A', clone: 'A', dice: 'A', gold: 'A', domino: 'A'
};
// board.onFx 이름 → 아이템
export const FX_ITEM = {
  bolt: 'bolt', 'bolt-charge': 'bolt', wave: 'wave', laser: 'laser', 'laser-charge': 'laser', 'laser-end': 'laser', 'meteor-fall': 'meteor', 'meteor-hit': 'meteor',
  'smash-start': 'smash', 'smash-step': 'smash', bomb: 'bomb', 'ball-bounce': 'ball', 'hole-open': 'hole', 'hole-close': 'hole',
  'freeze-start': 'freeze', thaw: 'freeze', shield: 'shield',
  'firework-launch': 'firework', 'firework-burst': 'firework', 'tornado-start': 'tornado', tornado: 'tornado',
  'saw-start': 'saw', saw: 'saw', 'clone-start': 'clone', clone: 'clone', 'clone-end': 'clone',
  'dice-roll': 'dice', 'dice-land': 'dice', domino: 'domino', 'gold-start': 'gold', 'gold-end': 'gold'
};

const IS_IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
// 주사위 깨짐을 세는 음: 1~12번째가 장음계로 한 음씩 올라간다('하나, 둘, 셋 …')
const COUNT_STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noise = null;
    this.preferences = { sfx: true, music: true };
    this.unlocked = false; // 지금 소리를 낼 수 있음(컨텍스트가 돌고 있음)
    this.started = false; // 사용자 입력으로 한 번이라도 깨웠음
    this.stale = false; // 다음 입력 때 컨텍스트를 새로 만든다
    this.hidden = false;
    // iOS WKWebView는 홈 화면에 다녀오면 'running'이라 해도 소리가 안 나는 일이 있어, 돌아온 뒤 첫 입력에서 새로 만든다
    this.rebuildAfterBackground = IS_IOS;
    this.musicRunning = false;
    this.musicTimer = null;
    this.chordStep = 0;
    this.watch = null;
    this.pendingResume = null;
    this.holeVoices = [];
    this.variants = { ...ITEM_VARIANT };
    this.pitch = 1; // 아이템 소리를 낼 때마다 조금씩 다른 높이(같은 소리가 자주 나도 덜 지루하게)
  }

  setPreferences(preferences) {
    this.preferences = { sfx: preferences.sfx !== false, music: preferences.music !== false };
    if (!this.preferences.music) this.stopMusic();
    else if (this.unlocked) this.startMusic();
  }

  /* ---------- 컨텍스트 만들기·깨우기 ---------- */
  build() {
    const Context = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Context) return false;
    let ctx;
    try {
      ctx = new Context();
    } catch (error) {
      return false;
    }
    this.ctx = ctx;
    this.noise = null;
    this.holeVoices = [];
    // sfx·music → master → 압축기 → 맞춤 → 부드러운 천장 → 스피커
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 8;
    comp.ratio.value = 6;
    comp.attack.value = 0.002;
    comp.release.value = 0.2;
    const trim = ctx.createGain();
    trim.gain.value = 0.5; // 천장 곡선이 [-2, 2] 입력을 받도록 절반으로
    const shaper = ctx.createWaveShaper();
    shaper.curve = softCeiling();
    this.master.connect(comp); comp.connect(trim); trim.connect(shaper); shaper.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = SFX_GAIN;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.0001;
    this.musicBus.connect(this.master);
    ctx.onstatechange = () => this.onState(ctx);
    return true;
  }

  rebuild() {
    const old = this.ctx;
    this.pauseMusic();
    this.ctx = null;
    this.unlocked = false;
    this.stale = false;
    if (old) {
      old.onstatechange = null;
      try { old.close().catch(() => {}); } catch (error) {}
    }
    return this.build();
  }

  onState(ctx) {
    if (ctx !== this.ctx) return;
    const state = ctx.state;
    if (state === 'running') {
      if (!this.hidden) this.markRunning();
      return;
    }
    this.unlocked = false;
    this.pauseMusic();
    // iOS: 전화·다른 앱 소리로 끊긴 뒤('interrupted')나 닫힌 컨텍스트는 다음 입력에서 새로 만든다
    if (state === 'interrupted' || state === 'closed') this.stale = true;
  }

  markRunning() {
    this.unlocked = true;
    this.started = true;
    if (this.preferences.music) this.startMusic();
  }

  settle(ctx) {
    if (ctx === this.ctx && ctx.state === 'running' && !this.hidden) this.markRunning();
  }

  // 입력 안에서 resume을 부른다. iOS는 무음 버퍼를 한 번 재생해야 깨어나는 일이 있다
  kick() {
    const ctx = this.ctx;
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start(0);
    } catch (error) {}
    let promise = null;
    try { promise = ctx.resume(); } catch (error) {}
    this.pendingResume = promise && promise.then ? promise.then(() => this.settle(ctx), () => {}) : null;
    clearTimeout(this.watch);
    // iOS에서 resume이 끝나지 않거나 돌지 않으면 다음 입력에서 새로 만든다
    this.watch = setTimeout(() => {
      if (ctx !== this.ctx) return;
      if (ctx.state !== 'running') this.stale = true;
      else this.settle(ctx);
    }, 700);
    this.settle(ctx);
  }

  // 사용자 입력(pointerdown·pointerup·touchend·click·keydown)마다 동기로 부른다
  gesture() {
    if (this.hidden) return;
    if (!this.ctx || this.stale || this.ctx.state === 'closed') {
      if (!this.rebuild()) return;
    }
    if (this.ctx.state !== 'running') this.kick();
    else if (!this.unlocked) this.markRunning();
  }

  async unlock() {
    this.gesture();
    const ctx = this.ctx;
    if (!ctx) return false;
    if (ctx.state !== 'running' && this.pendingResume) {
      await Promise.race([this.pendingResume, new Promise((resolve) => setTimeout(resolve, 700))]);
    }
    this.settle(ctx);
    return this.unlocked;
  }

  // 화면이 가려질 때(홈 화면·다른 앱·잠금)
  background() {
    this.hidden = true;
    this.unlocked = false;
    this.pauseMusic();
    this.stopHole(0);
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.rebuildAfterBackground) this.stale = true;
    if (ctx.state === 'running') {
      try { ctx.suspend().catch(() => {}); } catch (error) {}
    }
  }

  // 화면이 돌아왔을 때. 입력 없이 깨울 수 있으면 깨우고, 안 되면 다음 입력에서 새로 만든다
  foreground() {
    const wasHidden = this.hidden;
    this.hidden = false;
    const ctx = this.ctx;
    if (!ctx || !this.started || this.stale) return;
    if (ctx.state === 'running' && !wasHidden) { this.settle(ctx); return; }
    try { ctx.resume().then(() => this.settle(ctx), () => {}); } catch (error) {}
    clearTimeout(this.watch);
    this.watch = setTimeout(() => {
      if (ctx !== this.ctx || this.hidden) return;
      if (ctx.state !== 'running') { this.stale = true; this.unlocked = false; return; }
      // 'running'인데 시계가 멈춰 있으면 소리가 안 나는 상태로 본다
      const t0 = ctx.currentTime;
      setTimeout(() => {
        if (ctx !== this.ctx || this.hidden) return;
        if (ctx.state !== 'running' || ctx.currentTime - t0 < 0.05) { this.stale = true; this.unlocked = false; this.pauseMusic(); }
        else this.settle(ctx);
      }, 250);
    }, 450);
  }

  async suspend() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      await this.ctx.suspend();
    } catch (error) {}
  }

  async resume() {
    this.foreground();
  }

  canPlay() {
    return Boolean(this.ctx && this.unlocked && this.preferences.sfx && this.ctx.state === 'running');
  }

  /* ---------- 목소리 ---------- */
  // 유리를 두드린 소리: 기본음 + 어긋난 배음(2.76배)이 빨리 사라진다. endFrequency면 음이 미끄러진다
  glass({ frequency, duration = 0.08, gain = 0.06, at = 0, partial = 2.76, partialGain = 0.35, filter = 0, endFrequency = 0 }) {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime + at;
    frequency *= this.pitch; endFrequency *= this.pitch;
    const out = this.ctx.createGain();
    out.gain.value = 0.0001;
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.003);
    out.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    let last = out;
    if (filter > 0) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = filter;
      out.connect(lp); last = lp;
    }
    last.connect(this.sfxBus);
    for (const [ratio, g] of [[1, 1], [partial, partialGain]]) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency * ratio, now);
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency * ratio), now + duration);
      og.gain.value = g;
      osc.connect(og); og.connect(out);
      osc.start(now); osc.stop(now + duration + 0.03);
    }
  }

  // filter = { type, frequency, endFrequency, q }
  tone({ frequency, endFrequency, type = 'sine', duration = 0.1, gain = 0.1, attack = 0.005, at = 0, filter = null }) {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, frequency * this.pitch), now);
    if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency * this.pitch), now + duration);
    env.gain.value = 0.0001;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(attack, duration * 0.9));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    let src = osc;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = filter.type || 'lowpass';
      f.frequency.value = filter.frequency;
      f.frequency.setValueAtTime(filter.frequency, now);
      if (filter.endFrequency) f.frequency.exponentialRampToValueAtTime(filter.endFrequency, now + duration);
      f.Q.value = filter.q ?? 1;
      osc.connect(f); src = f;
    }
    src.connect(env); env.connect(this.sfxBus);
    osc.start(now); osc.stop(now + duration + 0.03);
  }

  noiseSource() {
    if (!this.noise) {
      const length = Math.floor(this.ctx.sampleRate * 1.2);
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    return src;
  }

  noiseBurst({ duration = 0.2, gain = 0.1, type = 'bandpass', frequency = 4000, endFrequency = 0, q = 0.8, at = 0, attack = 0.004 }) {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime + at;
    const src = this.noiseSource();
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    // 시작 전에도 기본값(350Hz·이득 1)이 아니라 시작 값으로 둔다. 안 그러면 at으로 늦게 낸 고역 잡음이 튄다(측정 −4dB 튐)
    f.frequency.value = frequency * this.pitch;
    f.frequency.setValueAtTime(frequency * this.pitch, now);
    if (endFrequency) f.frequency.exponentialRampToValueAtTime(endFrequency * this.pitch, now + duration);
    const env = this.ctx.createGain();
    env.gain.value = 0.0001;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(attack, duration * 0.9));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(f); f.connect(env); env.connect(this.sfxBus);
    src.start(now, Math.random() * 0.8); src.stop(now + duration + 0.02);
  }

  // 출렁이는 음(용수철 '보잉'): rate Hz로 depth만큼 흔들리고 흔들림이 줄어든다
  wobble({ frequency, rate = 16, depth = 120, duration = 0.3, gain = 0.1, at = 0, type = 'sine' }) {
    if (!this.ctx || !this.unlocked) return;
    const now = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    const env = this.ctx.createGain();
    osc.type = type; osc.frequency.value = frequency * this.pitch;
    lfo.frequency.value = rate;
    lg.gain.setValueAtTime(depth, now);
    lg.gain.exponentialRampToValueAtTime(Math.max(1, depth * 0.08), now + duration);
    lfo.connect(lg); lg.connect(osc.frequency);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env); env.connect(this.sfxBus);
    for (const o of [osc, lfo]) { o.start(now); o.stop(now + duration + 0.03); }
  }

  // 버티는 소리(광선 '브으응'): attack 동안 오르고 hold 동안 그대로, release 동안 사라진다. vibrato = 음높이 떨림, tremolo = 크기 떨림
  hum({ frequency, endFrequency = 0, type = 'sawtooth', duration = 0.5, gain = 0.06, attack = 0.02, release = 0.15, at = 0, filter = null, vibrato = null, tremolo = null, detune = 0 }) {
    if (!this.ctx || !this.unlocked) return;
    const ctx = this.ctx, now = ctx.currentTime + at, end = now + duration;
    const env = ctx.createGain();
    env.gain.value = 0.0001;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + Math.min(attack, duration * 0.5));
    env.gain.setValueAtTime(Math.max(0.0002, gain), Math.max(now + attack, end - release));
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    let out = env;
    if (tremolo) {
      const tg = ctx.createGain(), lfo = ctx.createOscillator(), ld = ctx.createGain();
      tg.gain.value = 1 - tremolo.depth / 2; lfo.frequency.value = tremolo.rate; ld.gain.value = tremolo.depth / 2;
      lfo.connect(ld); ld.connect(tg.gain); env.connect(tg); out = tg;
      lfo.start(now); lfo.stop(end + 0.03);
    }
    out.connect(this.sfxBus);
    let dest = env;
    if (filter) {
      const f = ctx.createBiquadFilter();
      f.type = filter.type || 'lowpass'; f.Q.value = filter.q ?? 1;
      f.frequency.value = filter.frequency; f.frequency.setValueAtTime(filter.frequency, now);
      if (filter.endFrequency) f.frequency.exponentialRampToValueAtTime(filter.endFrequency, end);
      f.connect(env); dest = f;
    }
    for (const dt of detune ? [-detune, detune] : [0]) {
      const osc = ctx.createOscillator();
      osc.type = type; osc.detune.value = dt;
      osc.frequency.setValueAtTime(Math.max(20, frequency * this.pitch), now);
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency * this.pitch), end);
      if (vibrato) {
        const lfo = ctx.createOscillator(), ld = ctx.createGain();
        lfo.frequency.value = vibrato.rate; ld.gain.value = vibrato.depth;
        lfo.connect(ld); ld.connect(osc.frequency); lfo.start(now); lfo.stop(end + 0.03);
      }
      const g = ctx.createGain(); g.gain.value = detune ? 0.6 : 1;
      osc.connect(g); g.connect(dest);
      osc.start(now); osc.stop(end + 0.03);
    }
  }

  // 소용돌이 바람: 잡음이 띠 필터를 지나고, 필터 높이가 from→to로 오르며 swirl Hz로 흔들린다(회오리 '휘이잉')
  wind({ duration, from = 600, to = 1600, swirl = 5, depth = 0.4, q = 2, gain = 0.1, at = 0, attack = 0 }) {
    if (!this.ctx || !this.unlocked) return;
    const ctx = this.ctx, now = ctx.currentTime + at;
    const src = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.value = from * this.pitch;
    bp.frequency.setValueAtTime(from * this.pitch, now);
    bp.frequency.exponentialRampToValueAtTime(to * this.pitch, now + duration);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.setValueAtTime(swirl * rand(0.9, 1.1), now);
    lfo.frequency.linearRampToValueAtTime(swirl * 1.6, now + duration);
    lg.gain.value = from * depth * this.pitch;
    lfo.connect(lg); lg.connect(bp.frequency);
    const env = ctx.createGain();
    const rise = clamp(attack || duration * 0.35, 0.01, duration * 0.8);
    env.gain.value = 0.0001;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + rise);
    env.gain.setValueAtTime(Math.max(0.0002, gain), now + Math.max(rise, duration * 0.7));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(bp); bp.connect(env); env.connect(this.sfxBus);
    src.start(now, Math.random() * 0.8); src.stop(now + duration + 0.03);
    lfo.start(now); lfo.stop(now + duration + 0.03);
  }

  // 대리석에 무거운 것이 닿는 '쿵': 낮은 음 + 폰 스피커에서 들리는 중간 '똑' + 짧은 잡음
  knock(at, gain = 0.2, frequency = 170) {
    this.tone({ frequency, endFrequency: frequency * 0.42, duration: 0.24, gain: gain * 0.45, at });
    this.glass({ frequency: frequency * 4, duration: 0.1, gain: gain * 0.7, partial: 1.5, partialGain: 0.4, filter: 2400, at });
    this.noiseBurst({ duration: 0.07, gain: gain * 0.6, frequency: 1400, q: 0.8, at });
  }

  // 흩어지는 유리 조각들
  shards(at, n, lo, hi, spread, gain) {
    for (let i = 0; i < n; i += 1) {
      this.glass({ frequency: rand(lo, hi), duration: rand(0.1, 0.3), gain: gain * rand(0.6, 1.2), at: at + Math.random() * spread, partialGain: 0.25 });
    }
  }

  // 아주 짧은 '틱'들(얼음 갈라짐·조각이 바닥에 튀는 소리)
  ticks(at, n, spread, gain, frequency = 6500) {
    for (let i = 0; i < n; i += 1) {
      this.noiseBurst({ duration: rand(0.012, 0.03), gain: gain * rand(0.5, 1.1), frequency: frequency * rand(0.75, 1.35), q: 4, at: at + Math.random() * spread, attack: 0.002 });
    }
  }

  // 주사위가 판에 닿는 '딱': 짧고 좁은 잡음 + 상아 결(3.9배 배음)의 아주 짧은 울림. g = 크기 배수, tone = 높이 배수
  diceClack(at, g = 1, tone = 1) {
    this.noiseBurst({ duration: 0.014, gain: 0.1 * g, frequency: 3000 * tone, q: 2.5, at, attack: 0.001 });
    this.glass({ frequency: 2000 * tone, duration: 0.04, gain: 0.07 * g, partial: 3.9, partialGain: 0.3, filter: 7000, at });
  }

  play(name, arg = null) {
    if (!this.canPlay()) return;
    const j = 1 + (Math.random() - 0.5) * 0.06;
    if (name === 'move') {
      // 내 큐브가 한 번 굴러 대리석에 닿는 '또각'
      this.glass({ frequency: 1480 * j, duration: 0.07, gain: 0.09, at: 0.18, filter: 6000 });
      this.noiseBurst({ duration: 0.03, gain: 0.045, frequency: 5200, q: 1.2, at: 0.18 });
    } else if (name === 'cubes') {
      // 장애물 큐브들이 같이 내려앉는 낮은 '톡'
      this.glass({ frequency: 920 * j, duration: 0.05, gain: 0.04, at: 0.2, filter: 3000, partialGain: 0.2 });
    } else if (name === 'blocked') {
      this.glass({ frequency: 520 * j, duration: 0.09, gain: 0.1, partial: 1.5, partialGain: 0.3, filter: 1800 });
    } else if (name === 'ui') {
      this.glass({ frequency: 1700 * j, duration: 0.04, gain: 0.06, partialGain: 0.15 });
    } else if (name === 'hit') {
      // 부딪힘: 낮은 쿵 + 크게 깨지는 유리
      this.tone({ frequency: 120, endFrequency: 60, duration: 0.25, gain: 0.12 });
      this.tone({ frequency: 520, endFrequency: 260, type: 'triangle', duration: 0.16, gain: 0.08 });
      this.noiseBurst({ duration: 0.34, gain: 0.17, frequency: 4600, q: 0.7 });
      this.noiseBurst({ duration: 0.12, gain: 0.12, frequency: 1300, q: 0.7 });
      for (let i = 0; i < 7; i += 1) {
        this.glass({ frequency: 2200 + Math.random() * 3000, duration: 0.15 + Math.random() * 0.3, gain: 0.05 + Math.random() * 0.04, at: Math.random() * 0.14, partialGain: 0.25 });
      }
    } else if (name === 'best') {
      this.glass({ frequency: 1046.5, duration: 0.55, gain: 0.2, partialGain: 0.2 });
      this.glass({ frequency: 1568, duration: 0.75, gain: 0.17, partialGain: 0.2, at: 0.13 });
    } else if (name === 'graze') {
      // 스칠 때: 게이지 칸마다 한 음씩 올라가는 맑은 '팅'(5음계)
      const level = Math.max(1, Math.min(10, arg || 1));
      this.glass({ frequency: 880 * Math.pow(2, PENTA[level - 1] / 12), duration: 0.16, gain: 0.07, partialGain: 0.18, at: 0.2 });
    } else if (name === 'pick' || name === 'roulette') {
      // 보석 밟기: 짧게 올라가는 세 음. 종류마다 높이가 다르다(5음계)
      // 무작위(roulette): 먼저 여러 종류의 높이를 빠르게 훑는 '따르륵' 뒤에, 실제로 나온 아이템의 세 음
      const roots = { meteor: 440, bomb: 392, smash: 523.25, wave: 587.33, bolt: 659.25, laser: 783.99, ball: 880, hole: 329.63, freeze: 1046.5, shield: 698.46, firework: 932.33, tornado: 493.88, saw: 622.25, clone: 554.37, dice: 466.16, gold: 987.77, domino: 415.3 };
      const root = roots[arg] || 587.33;
      let lead = 0;
      if (name === 'roulette') {
        const spin = [392, 523.25, 440, 659.25, 493.88, 783.99, 587.33];
        spin.forEach((f, i) => { const at = i * 0.035 + i * i * 0.004; this.glass({ frequency: f * 2, duration: 0.07, gain: 0.05, partialGain: 0.15, at }); this.noiseBurst({ duration: 0.012, gain: 0.04, frequency: 3500, q: 2, at, attack: 0.001 }); });
        lead = 0.42;
      }
      [1, 1.25, 1.5].forEach((m, i) => this.glass({ frequency: root * m * 2, duration: 0.24, gain: 0.1, partialGain: 0.2, at: lead + i * 0.05 }));
      this.noiseBurst({ duration: 0.25, gain: 0.06, frequency: 3000, q: 0.5, at: lead });
    } else if (name === 'crack') {
      this.crack(arg || {}, j);
    } else if (name === 'zap') {
      // 번개: 칸마다 지직하는 소리(arg = { links, start, step })
      const { links = 1, start = 0.25, step = 0.095 } = arg || {};
      for (let i = 0; i < links; i += 1) {
        const at = start + i * step - 0.03;
        this.noiseBurst({ duration: 0.09, gain: 0.07, frequency: 6500 - i * 300, q: 2.4, at });
        this.tone({ frequency: 1800 - i * 80, endFrequency: 260, type: 'sawtooth', duration: 0.08, gain: 0.025, at });
      }
    } else if (name === 'burst') {
      // 깨기: 낮은 '쿵' 뒤에 차례마다 유리 깨지는 소리가 한 단계씩 높아진다
      // arg = 차례별 개수 배열, 또는 { rings, start, step, thump }
      const opt = Array.isArray(arg) ? { rings: arg } : (arg && arg.rings ? arg : { rings: [arg || 1] });
      const rings = opt.rings;
      const base = opt.start ?? 0.25;
      const spacing = opt.step ?? 0.085;
      if (opt.thump !== false) {
        this.tone({ frequency: 150, endFrequency: 70, duration: 0.3, gain: 0.14, at: base });
        this.noiseBurst({ duration: 0.25, gain: 0.08, frequency: 5200, q: 0.6, at: base });
      }
      let voices = 0;
      rings.forEach((count, i) => {
        const at = base + i * spacing;
        this.noiseBurst({ duration: 0.12, gain: Math.min(0.09, 0.03 + count * 0.008), frequency: 4200 + i * 300, q: 0.9, at });
        const pings = Math.min(4, count);
        for (let k = 0; k < pings && voices < 26; k += 1, voices += 1) {
          this.glass({ frequency: (1900 + i * 160) * (1 + Math.random() * 0.5), duration: 0.12 + Math.random() * 0.2, gain: 0.025 + Math.random() * 0.02, at: at + Math.random() * 0.05, partialGain: 0.25 });
        }
      });
    } else if (name === 'unlock') {
      // 새 아이템: 밝게 올라가는 네 음
      [659.25, 830.6, 987.8, 1318.5].forEach((f, i) => this.glass({ frequency: f, duration: 0.55, gain: 0.17, partialGain: 0.2, at: i * 0.08 }));
    } else if (name === 'revive') {
      [784, 988, 1175].forEach((f, i) => this.glass({ frequency: f, duration: 0.45, gain: 0.17, partialGain: 0.2, at: i * 0.09 }));
    }
  }

  // 큐브 하나가 깨지는 소리. 한 턴 안에서 깨질수록 한 음씩 높아진다(5음계). 아이템마다 깨지는 결이 조금씩 다르다
  // gold: 황금 효과 중이면 깨질 때마다 동전 '칭'이 위에 겹친다
  crack({ seq = 0, kind = 'wave', first = seq === 0, at = 0, gold = false }, j = 1) {
    let f = 784 * Math.pow(2, PENTA[Math.min(seq, 8)] / 12) * j;
    if (gold) {
      const c = 2637 * j * rand(0.98, 1.04) * Math.pow(2, PENTA[Math.min(seq, 6)] / 36);
      this.glass({ frequency: c, duration: 0.35, gain: 0.06, partial: 2.4, partialGain: 0.4, at: at + 0.012 });
      this.glass({ frequency: c * 1.5, duration: 0.25, gain: 0.03, partial: 2.4, partialGain: 0.3, at: at + 0.06 });
    }
    if (first) {
      this.knock(at, kind === 'smash' || kind === 'bomb' || kind === 'meteor' || kind === 'holeburst' ? 0.24 : 0.17, 160);
      this.noiseBurst({ duration: 0.22, gain: 0.1, frequency: 4800, q: 0.6, at });
    }
    if (kind === 'hole') {
      // 빨려 들어감: 깨지지 않고 음이 아래로 미끄러지며 사라진다
      this.glass({ frequency: f, endFrequency: f * 0.4, duration: 0.2, gain: 0.1, partialGain: 0.2, at });
      this.noiseBurst({ duration: 0.09, gain: 0.05, type: 'lowpass', frequency: 1800, endFrequency: 500, q: 0.7, at });
      return;
    }
    if (kind === 'dice') {
      // 주사위: 깨질 때마다 세는 맑은 '틱'이 한 음씩 올라간다(12개까지). 그 위에 상아 '딱'과 작은 유리 깨짐
      const n = Math.min(seq, COUNT_STEPS.length - 1);
      const c = 1174.7 * Math.pow(2, COUNT_STEPS[n] / 12) * j;
      this.noiseBurst({ duration: 0.016, gain: 0.1, frequency: 3400, q: 2.5, at, attack: 0.001 });
      this.glass({ frequency: c, duration: 0.13, gain: 0.16, partial: 2.0, partialGain: 0.3, at });
      this.glass({ frequency: c * 2, duration: 0.06, gain: 0.04, partialGain: 0.1, at: at + 0.004 });
      this.noiseBurst({ duration: 0.07, gain: 0.06, frequency: 4200 + n * 200, q: 0.9, at: at + 0.01 });
      this.glass({ frequency: rand(2400, 3400), duration: 0.1, gain: 0.03, partialGain: 0.25, at: at + 0.025 });
      return;
    }
    let partial = 2.76, dur = 0.24;
    if (kind === 'smash') { f *= 0.8; this.noiseBurst({ duration: 0.12, gain: 0.1, frequency: 1500, q: 0.5, at }); this.knock(at, 0.08, 200); }
    else if (kind === 'bomb' || kind === 'meteor' || kind === 'holeburst') { partial = 2.4; this.noiseBurst({ duration: 0.08, gain: 0.07, frequency: 1800, q: 0.6, at }); }
    else if (kind === 'ball') { f *= 1.12; dur = 0.16; }
    else if (kind === 'laser') { partial = 2.4; f *= 0.85; this.noiseBurst({ duration: 0.09, gain: 0.09, frequency: 1300, q: 0.6, at }); this.tone({ frequency: 190, endFrequency: 70, duration: 0.13, gain: 0.07, at }); }
    else if (kind === 'thaw') {
      // 얼음이 풀리며 깨짐: 더 높고 날카로운 얼음 결 + 작은 '틱'
      partial = 3.3; f *= 1.06;
      this.noiseBurst({ duration: 0.09, gain: 0.08, type: 'highpass', frequency: 5500, q: 0.7, at });
      this.glass({ frequency: f * 2, duration: 0.12, gain: 0.04, partial: 3.3, partialGain: 0.15, at: at + 0.012 });
      this.ticks(at + 0.01, 2, 0.05, 0.05, 7500);
    } else if (kind === 'firework') {
      // 불티: 짧은 '팍' + 타닥 두 번 + 높은 반짝
      this.noiseBurst({ duration: 0.05, gain: 0.08, frequency: 1600, q: 0.7, at });
      this.ticks(at + 0.02, 3, 0.08, 0.06, 5500);
      this.glass({ frequency: f * 2, endFrequency: f * 1.8, duration: 0.14, gain: 0.035, partialGain: 0.2, at: at + 0.03 });
    } else if (kind === 'tornado') {
      // 바람에 휩쓸림: 음이 살짝 위로 휘고 짧은 '휙'
      this.noiseBurst({ duration: 0.1, gain: 0.07, frequency: 1200, endFrequency: 4000, q: 1.5, at });
      this.glass({ frequency: f, endFrequency: f * 1.25, duration: 0.16, gain: 0.05, partialGain: 0.2, at: at + 0.01 });
    } else if (kind === 'saw') {
      // 쇠날에 잘림: 금속 결(2.4배 배음) + 짧은 '칭'
      partial = 2.4;
      this.tone({ frequency: 2600, endFrequency: 1900, type: 'sawtooth', duration: 0.05, gain: 0.025, at, filter: { type: 'highpass', frequency: 1500, q: 0.7 } });
      this.noiseBurst({ duration: 0.05, gain: 0.07, type: 'highpass', frequency: 3500, q: 0.7, at });
    } else if (kind === 'clone') {
      // 분신: 같은 소리가 조금 뒤에 작게 한 번 더(메아리)
      this.glass({ frequency: f * 1.003, duration: dur * 0.8, gain: 0.045, partial, partialGain: 0.25, at: at + 0.07 });
    } else if (kind === 'domino') {
      // 도미노: 먼저 패가 닿는 '딱' 뒤에 깨짐
      this.noiseBurst({ duration: 0.016, gain: 0.1, frequency: 3000, q: 2.5, at, attack: 0.001 });
      this.glass({ frequency: 2200 * j, duration: 0.035, gain: 0.05, partial: 3.9, partialGain: 0.3, filter: 7000, at });
      f *= 0.95; dur = 0.2;
    } else if (kind === 'shield') { partial = 2.9; this.glass({ frequency: f * 2.5, duration: 0.1, gain: 0.035, partialGain: 0.2, at: at + 0.015 }); }
    else if (kind === 'freeze') { partial = 3.3; this.noiseBurst({ duration: 0.07, gain: 0.07, type: 'highpass', frequency: 6500, q: 0.7, at }); this.glass({ frequency: f * 2, duration: 0.07, gain: 0.03, partialGain: 0.1, at: at + 0.01 }); }
    else if (kind === 'bolt') {
      this.noiseBurst({ duration: 0.09, gain: 0.07, frequency: 6500, q: 2.4, at });
      this.tone({ frequency: 1800, endFrequency: 260, type: 'sawtooth', duration: 0.08, gain: 0.025, at });
    }
    this.noiseBurst({ duration: 0.1, gain: 0.08, frequency: 4200 + Math.min(seq, 10) * 200, q: 0.9, at });
    this.glass({ frequency: f, duration: dur, gain: 0.11, partial, partialGain: 0.25, at });
    this.glass({ frequency: f * 1.5, duration: dur * 0.6, gain: 0.035, partialGain: 0.2, at: at + 0.02 });
  }

  // board.onFx({ name, ...data }) 연결. variant를 주면 그 후보로 낸다(소리 시안 페이지용)
  fx(event, variant) {
    if (!event || !this.canPlay()) return;
    // 모르는 이름(예전·다음 버전의 효과)은 조용히 넘긴다
    const item = Object.prototype.hasOwnProperty.call(FX_ITEM, event.name) ? FX_ITEM[event.name] : null;
    const set = item && ITEM_SOUNDS[item];
    if (!set) return;
    const take = set[variant || this.variants[item]] || set.A;
    this.pitch = rand(0.95, 1.05);
    try {
      take.call(this, event.name, event);
    } finally {
      this.pitch = 1;
    }
  }

  // 블랙홀 끄는 소리(닫힐 때·화면을 떠날 때)
  // 레이저 모으기: ms 동안 차오르는 충전음과 바람(발사 '퐉' 앞)
  // 파괴 광선(2026-11-27 "묵직하게"): 높은 충전음 대신 낮게 끓어오르는 '우우웅' + 빨아들이는 바람
  laserCharge(d) {
    const T = clamp((d.ms ?? 400) / 1000, 0.15, 0.8);
    this.tone({ frequency: 55, endFrequency: 130, type: 'sawtooth', duration: T + 0.04, gain: 0.08, attack: T * 0.9, filter: { type: 'lowpass', frequency: 300, endFrequency: 1100, q: 1.2 } });
    this.tone({ frequency: 82, endFrequency: 196, type: 'triangle', duration: T + 0.04, gain: 0.06, attack: T * 0.9 });
    this.noiseBurst({ duration: T + 0.04, gain: 0.08, type: 'lowpass', frequency: 300, endFrequency: 2200, q: 1.0, attack: T * 0.9 });
    this.wobble({ frequency: 150, rate: 18, depth: 25, duration: T, gain: 0.03, type: 'triangle' });
    // 포탑이 점점 빨리 도는 '우웅—'(모터)
    this.tone({ frequency: 90, endFrequency: 420, type: 'sawtooth', duration: T + 0.03, gain: 0.04, attack: T * 0.9, filter: { type: 'bandpass', frequency: 600, endFrequency: 1500, q: 2 } });
  }
  // 레이저 포탑이 다 쏘고 스윽 사라짐: 내려가는 '스우웅' + 옅은 바람
  laserEnd() {
    this.tone({ frequency: 700, endFrequency: 220, type: 'sine', duration: 0.3, gain: 0.04, attack: 0.03 });
    this.noiseBurst({ duration: 0.28, gain: 0.04, type: 'lowpass', frequency: 1600, endFrequency: 300, q: 0.8, attack: 0.04 });
  }
  // 번개 모으기: 점점 잦아지는 '찌직' 잔불꽃(내리꽂기 앞)
  boltCharge(d) {
    const T = clamp((d.ms ?? 220) / 1000, 0.1, 0.5);
    for (let t = 0, i = 0; t < T; i += 1) { this.noiseBurst({ duration: 0.014, gain: 0.05 + 0.08 * (t / T), frequency: rand(4500, 8000), q: 3, at: t, attack: 0.002 }); t += 0.05 * (1 - 0.6 * (t / T)); }
    this.tone({ frequency: 90, endFrequency: 160, type: 'sawtooth', duration: T, gain: 0.04, attack: T * 0.8, filter: { type: 'lowpass', frequency: 600, q: 1 } });
  }
  stopHole(fade = 0.04) {
    if (!this.ctx) { this.holeVoices = []; return; }
    const now = this.ctx.currentTime;
    for (const v of this.holeVoices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setValueAtTime(Math.max(0.0001, v.gain.gain.value), now);
        v.gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.01, fade));
        for (const o of v.sources) o.stop(now + Math.max(0.01, fade) + 0.03);
      } catch (error) {}
    }
    this.holeVoices = [];
  }

  // 블랙홀 웅웅거림: 낮은 톱니파 두 개가 띠 필터를 지나며 소용돌이(LFO)치고, T초 동안 올라간다
  holeDrone(T, { type = 'sawtooth', from = 65, to = 150, detune = 12, band = [500, 1600], swirl = 5, gain = 0.1, tremolo = 0 }) {
    const ctx = this.ctx, now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(gain, now + T * 0.85);
    out.gain.setValueAtTime(gain, now + T);
    out.gain.exponentialRampToValueAtTime(0.0001, now + T + 0.25);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(band[0], now);
    bp.frequency.exponentialRampToValueAtTime(band[1], now + T);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.setValueAtTime(swirl, now);
    lfo.frequency.linearRampToValueAtTime(swirl * 2.2, now + T);
    lg.gain.value = band[0] * 0.5;
    lfo.connect(lg); lg.connect(bp.frequency);
    const sources = [lfo];
    for (const d of [0, detune]) {
      const osc = ctx.createOscillator();
      osc.type = type; osc.detune.value = d;
      osc.frequency.setValueAtTime(from, now);
      osc.frequency.exponentialRampToValueAtTime(to, now + T);
      osc.connect(bp);
      sources.push(osc);
    }
    let last = bp;
    if (tremolo > 0) {
      const tg = ctx.createGain(), tl = ctx.createOscillator(), td = ctx.createGain();
      tg.gain.value = 0.6; tl.frequency.value = tremolo; td.gain.value = 0.4;
      tl.connect(td); td.connect(tg.gain);
      bp.connect(tg); last = tg; sources.push(tl);
    }
    last.connect(out); out.connect(this.sfxBus);
    for (const o of sources) { o.start(now); o.stop(now + T + 0.3); }
    this.holeVoices.push({ gain: out, sources });
  }

  playChord() {
    if (!this.ctx || !this.musicRunning || this.ctx.state !== 'running' || !this.preferences.music) return;
    const notes = CHORDS[this.chordStep % CHORDS.length];
    this.chordStep += 1;
    const now = this.ctx.currentTime;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1000;
    lp.connect(this.musicBus);
    // 위의 두 음은 한 옥타브 위(최고 659Hz)에도 작게 겹쳐 폰 스피커에서도 패드가 들리게 한다
    const voices = notes.map((f) => [f, 0.05]).concat(notes.slice(-2).map((f) => [f * 2, 0.03]));
    for (const [f, level] of voices) {
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(level, now + 3.5);
      env.gain.setValueAtTime(level, now + 6.5);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 12);
      env.connect(lp);
      for (const [type, detune] of [['sine', 0], ['triangle', 5]]) {
        const osc = this.ctx.createOscillator();
        osc.type = type; osc.frequency.value = f; osc.detune.value = detune;
        osc.connect(env); osc.start(now); osc.stop(now + 12.2);
      }
    }
  }

  startMusic() {
    if (!this.ctx || !this.unlocked || this.musicRunning || !this.preferences.music) return;
    this.musicRunning = true;
    const now = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(MUSIC_GAIN, now, 0.4);
    this.playChord();
    clearInterval(this.musicTimer);
    this.musicTimer = setInterval(() => this.playChord(), CHORD_EVERY_MS);
  }

  // 타이머만 멈춘다(화면을 떠날 때·컨텍스트를 새로 만들 때). 돌아오면 startMusic이 다시 켠다
  pauseMusic() {
    this.musicRunning = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  stopMusic() {
    this.pauseMusic();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(0.0001, now, 0.3);
  }
}

// 부드러운 천장: 입력 [-2, 2](앞에서 절반으로 줄여 [-1, 1]로 들어옴)를 0.6까지는 그대로, 그 위는 CEILING에 붙게 접는다
function softCeiling() {
  const n = 2048, curve = new Float32Array(n), knee = 0.6, room = CEILING - knee;
  for (let i = 0; i < n; i += 1) {
    const u = (i / (n - 1)) * 4 - 2, a = Math.abs(u);
    const y = a <= knee ? a : knee + room * Math.tanh((a - knee) / room);
    curve[i] = Math.sign(u) * y;
  }
  return curve;
}

// 아이템 효과음. this = AudioEngine, (name = onFx 이름, d = onFx 데이터). 모든 소리는 at(초)으로 예약한다
const ITEM_SOUNDS = {
  bolt: {
    // A: 칸마다 '지직' 잔 불꽃 세 번 + 톱니파가 떨어지고, 유리 '틱'이 한 칸씩 높아진다
    A(name, d) {
      if (name === 'bolt-charge') return this.boltCharge(d);
      const links = clamp(d.links || 1, 1, 12), step = d.step ?? 0.095;
      this.noiseBurst({ duration: 0.14, gain: 0.12, type: 'highpass', frequency: 5000, q: 0.7 });
      for (let i = 0; i < links; i += 1) {
        const at = i * step;
        for (let k = 0; k < 3; k += 1) this.noiseBurst({ duration: 0.018, gain: 0.16, frequency: rand(5000, 8000), q: 3, at: at + k * 0.012 + Math.random() * 0.006, attack: 0.002 });
        this.tone({ frequency: 2600 - i * 90, endFrequency: 320, type: 'sawtooth', duration: 0.07, gain: 0.06, at });
        this.glass({ frequency: 2349 * Math.pow(2, PENTA[Math.min(i, 9)] / 24), duration: 0.12, gain: 0.05, partialGain: 0.3, at: at + 0.01 });
        // 맞을 때마다 낮은 '콰직'(2026-11-26 타격감)
        this.tone({ frequency: 130, endFrequency: 48, duration: 0.16, gain: i === links - 1 ? 0.13 : 0.08, at });
        // 가지 번개(2026-11-27): 갈라지는 가지 '파직' + 깨진 자리 잔불이 0.3초 '지지직'
        this.noiseBurst({ duration: 0.05, gain: 0.09, type: 'highpass', frequency: 3500, q: 0.7, at: at + 0.015 });
        this.ticks(at + 0.06, 4, 0.26, 0.05, 6500);
      }
      // 끝에 사슬 전체가 한 번 더 번쩍: '치익'
      const end = (links - 1) * step + 0.05;
      this.noiseBurst({ duration: 0.22, gain: 0.1, type: 'highpass', frequency: 4200, q: 0.7, at: end, attack: 0.01 });
      this.tone({ frequency: 1500, endFrequency: 300, type: 'sawtooth', duration: 0.12, gain: 0.035, at: end });
    },
    // B: 칸마다 낮은 '지이잉' 윙윙(사각파) + 띠 잡음, 위로 올라가는 5음계 종소리
    B(name, d) {
      if (name === 'bolt-charge') return this.boltCharge(d);
      const links = clamp(d.links || 1, 1, 12), step = d.step ?? 0.095;
      this.tone({ frequency: 1200, endFrequency: 200, type: 'sawtooth', duration: 0.15, gain: 0.06 });
      for (let i = 0; i < links; i += 1) {
        const at = i * step;
        this.tone({ frequency: 150, endFrequency: 110, type: 'square', duration: 0.09, gain: 0.06, at, filter: { type: 'highpass', frequency: 450, q: 0.7 } });
        this.noiseBurst({ duration: 0.07, gain: 0.11, frequency: 3200, q: 1.5, at });
        this.glass({ frequency: 1174.7 * Math.pow(2, PENTA[Math.min(i, 9)] / 12), duration: 0.2, gain: 0.055, partialGain: 0.25, at: at + 0.005 });
      }
    }
  },
  wave: {
    // A: 바람 '휘익' + 대리석 '쿵' + 유리 돔이 울리는 맑은 두 음
    A(name, d) {
      const big = clamp((d.count || 1) / 12, 0, 1);
      this.noiseBurst({ duration: 0.38, gain: 0.18, frequency: 700, endFrequency: 3600, q: 0.9, attack: 0.03 });
      this.tone({ frequency: 120, endFrequency: 45, duration: 0.42, gain: 0.11 + big * 0.04 });
      this.glass({ frequency: 560, duration: 0.16, gain: 0.14, partial: 1.5, partialGain: 0.4, filter: 1600 });
      this.glass({ frequency: 1318.5, duration: 0.7, gain: 0.07, partialGain: 0.2, at: 0.02 });
      this.glass({ frequency: 1975.5, duration: 0.5, gain: 0.05, partialGain: 0.2, at: 0.05 });
      this.noiseBurst({ duration: 0.5, gain: 0.04, type: 'highpass', frequency: 6000, q: 0.7, at: 0.05 });
    },
    // B: 빨아들였다 터지는 '후웅—퉁' 뒤에 고리처럼 퍼지는 다섯 음
    B(name, d) {
      this.noiseBurst({ duration: 0.2, gain: 0.15, type: 'lowpass', frequency: 300, endFrequency: 5000, q: 0.8, attack: 0.14 });
      this.tone({ frequency: 140, endFrequency: 50, duration: 0.35, gain: 0.12, at: 0.12 });
      this.glass({ frequency: 620, duration: 0.14, gain: 0.12, partial: 1.5, partialGain: 0.4, filter: 1800, at: 0.12 });
      this.noiseBurst({ duration: 0.12, gain: 0.13, frequency: 1100, q: 0.7, at: 0.12 });
      [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) => this.glass({ frequency: f, duration: 0.35, gain: 0.05, partialGain: 0.2, at: 0.12 + i * 0.035 }));
    }
  },
  laser: {
    // A: 파괴 광선(2026-11-27). 낮게 끓다가 '콰아앙' 터지고, 광선이 버티는 동안 거친 '우르르르' 굉음이 이어지다 잦아든다
    A(name, d) {
      if (name === 'laser-charge') return this.laserCharge(d);
      if (name === 'laser-end') return this.laserEnd();
      const L = clamp(0.6 + (d.count || 1) * 0.02, 0.65, 1.0);
      this.tone({ frequency: 110, endFrequency: 32, duration: 0.6, gain: 0.22 });
      this.noiseBurst({ duration: 0.28, gain: 0.2, type: 'lowpass', frequency: 3200, endFrequency: 380, q: 0.7 });
      this.knock(0, 0.24, 140);
      this.wind({ duration: L, from: 420, to: 240, swirl: 9, depth: 0.35, q: 0.9, gain: 0.15, at: 0.02, attack: 0.05 });
      this.wind({ duration: L * 0.85, from: 900, to: 520, swirl: 13, depth: 0.3, q: 1.2, gain: 0.07, at: 0.02, attack: 0.04 }); // 폰 스피커에서도 들리는 굉음 결
      this.tone({ frequency: 62, endFrequency: 52, type: 'sawtooth', duration: L, gain: 0.07, attack: 0.04, filter: { type: 'lowpass', frequency: 700, endFrequency: 260, q: 1 }, at: 0.02 });
      this.tone({ frequency: 93, endFrequency: 78, type: 'sawtooth', duration: L * 0.9, gain: 0.04, attack: 0.04, filter: { type: 'lowpass', frequency: 600, endFrequency: 240, q: 1 }, at: 0.02 });
      this.wobble({ frequency: 190, rate: 24, depth: 35, duration: L, gain: 0.05, type: 'triangle', at: 0.02 });
    },
    // 레이저 소리 후보(2026-11-27 Jinwoo "레이저가 레이저 소리가 안 난다"): design/laser-sound-2026-11-27에서 고른다
    // L1 포탑 광선: 도는 포탑 '위이이잉'(빨라지는 회전 틱) → '퓨앙' → 굵은 광선 '브으으응'이 떨리며 버티다 내려앉음
    L1(name, d) {
      if (name === 'laser-end') return this.laserEnd();
      if (name === 'laser-charge') {
        const T = clamp((d.ms ?? 400) / 1000, 0.15, 0.8);
        this.tone({ frequency: 160, endFrequency: 1100, type: 'sawtooth', duration: T + 0.03, gain: 0.05, attack: T * 0.9, filter: { type: 'bandpass', frequency: 700, endFrequency: 2200, q: 2.5 } });
        for (let t = 0, i = 0; t < T; i += 1) { this.noiseBurst({ duration: 0.012, gain: 0.03 + 0.05 * (t / T), frequency: 2500 + 2500 * (t / T), q: 4, at: t, attack: 0.002 }); t += 0.07 * (1 - 0.75 * (t / T)); }
        return;
      }
      const L = clamp(0.55 + (d.count || 1) * 0.02, 0.6, 0.95);
      this.tone({ frequency: 1500, endFrequency: 160, type: 'square', duration: 0.2, gain: 0.07, filter: { type: 'lowpass', frequency: 4000, endFrequency: 800, q: 1 } });
      this.noiseBurst({ duration: 0.06, gain: 0.12, type: 'highpass', frequency: 3000, q: 0.7 });
      this.tone({ frequency: 120, endFrequency: 40, duration: 0.35, gain: 0.16 });
      this.hum({ frequency: 220, endFrequency: 150, type: 'sawtooth', duration: L, gain: 0.07, attack: 0.03, release: 0.2, detune: 14, filter: { type: 'lowpass', frequency: 2200, endFrequency: 700, q: 2 }, tremolo: { rate: 26, depth: 0.5 }, at: 0.03 });
      this.hum({ frequency: 880, endFrequency: 600, type: 'sine', duration: L * 0.9, gain: 0.025, attack: 0.02, release: 0.2, vibrato: { rate: 9, depth: 18 }, at: 0.03 });
    },
    // L2 일제 사격: 여덟 포신이 거의 같이 '퓨퓨퓽' 쏘고, 지글거리는 빛 '치이이—'가 이어진다(가볍고 빠름)
    L2(name, d) {
      if (name === 'laser-end') return this.laserEnd();
      if (name === 'laser-charge') {
        const T = clamp((d.ms ?? 400) / 1000, 0.15, 0.8);
        this.hum({ frequency: 300, endFrequency: 1600, type: 'sine', duration: T + 0.02, gain: 0.05, attack: T * 0.8, release: 0.03, vibrato: { rate: 14, depth: 25 } });
        this.tone({ frequency: 150, endFrequency: 320, type: 'triangle', duration: T, gain: 0.04, attack: T * 0.9 });
        return;
      }
      const L = clamp(0.45 + (d.count || 1) * 0.02, 0.5, 0.85);
      for (let i = 0; i < 8; i += 1) this.tone({ frequency: 2600 + (i % 4) * 160, endFrequency: 420 + (i % 3) * 60, type: i % 2 ? 'square' : 'sine', duration: 0.16, gain: 0.05, at: i * 0.012, filter: i % 2 ? { type: 'lowpass', frequency: 3200, q: 0.7 } : null });
      this.tone({ frequency: 140, endFrequency: 45, duration: 0.3, gain: 0.14 });
      this.noiseBurst({ duration: L, gain: 0.05, frequency: 3200, q: 1.5, attack: 0.03, at: 0.05 });
      this.hum({ frequency: 660, endFrequency: 520, type: 'square', duration: L, gain: 0.03, attack: 0.03, release: 0.18, filter: { type: 'lowpass', frequency: 1800, q: 1 }, vibrato: { rate: 30, depth: 20 }, at: 0.05 });
    },
    // L3 충전포: 높아지며 떨리는 충전 '위이잉—' → 크고 낮은 '브와앙' → 거칠게 떨리는 '브르르르' 광선
    L3(name, d) {
      if (name === 'laser-end') return this.laserEnd();
      if (name === 'laser-charge') {
        const T = clamp((d.ms ?? 400) / 1000, 0.15, 0.8);
        this.hum({ frequency: 250, endFrequency: 1900, type: 'sine', duration: T + 0.02, gain: 0.06, attack: T * 0.85, release: 0.03, vibrato: { rate: 18, depth: 40 } });
        this.hum({ frequency: 125, endFrequency: 950, type: 'sawtooth', duration: T + 0.02, gain: 0.025, attack: T * 0.85, release: 0.03, filter: { type: 'lowpass', frequency: 1200, q: 1 } });
        this.noiseBurst({ duration: T, gain: 0.05, type: 'lowpass', frequency: 400, endFrequency: 2500, q: 1, attack: T * 0.9 });
        return;
      }
      const L = clamp(0.6 + (d.count || 1) * 0.02, 0.65, 1.0);
      this.tone({ frequency: 330, endFrequency: 110, type: 'sawtooth', duration: 0.3, gain: 0.09, filter: { type: 'lowpass', frequency: 3500, endFrequency: 500, q: 3 } });
      this.tone({ frequency: 100, endFrequency: 35, duration: 0.5, gain: 0.2 });
      this.noiseBurst({ duration: 0.22, gain: 0.15, type: 'lowpass', frequency: 3000, endFrequency: 400, q: 0.7 });
      this.hum({ frequency: 110, endFrequency: 82, type: 'sawtooth', duration: L, gain: 0.09, attack: 0.05, release: 0.25, detune: 18, filter: { type: 'lowpass', frequency: 1400, endFrequency: 500, q: 3 }, tremolo: { rate: 38, depth: 0.7 }, at: 0.04 });
      this.hum({ frequency: 440, endFrequency: 330, type: 'square', duration: L * 0.8, gain: 0.02, attack: 0.03, release: 0.2, filter: { type: 'bandpass', frequency: 1300, q: 2 }, at: 0.04 });
    },
    // B: 예전 A(2026-11-26, 맑은 빛줄기): 맑은 빛줄기가 이어지고, 여덟 방향으로 유리 '팅'이 빠르게 번진다
    B(name, d) {
      if (name === 'laser-charge') return this.laserCharge(d);
      if (name === 'laser-end') return this.laserEnd();
      const L = clamp(0.25 + (d.count || 1) * 0.03, 0.3, 0.8);
      // 모은 빛이 터지는 '퐉': 낮은 쿵 + 짧은 파열
      this.tone({ frequency: 150, endFrequency: 45, duration: 0.28, gain: 0.13 });
      this.noiseBurst({ duration: 0.07, gain: 0.14, type: 'highpass', frequency: 2500, q: 0.7 });
      this.tone({ frequency: 300, endFrequency: 1400, type: 'sawtooth', duration: 0.16, gain: 0.07, filter: { type: 'bandpass', frequency: 1200, q: 2 } });
      this.tone({ frequency: 880, type: 'square', duration: L, gain: 0.04, attack: 0.02, filter: { type: 'lowpass', frequency: 2600, q: 0.7 }, at: 0.03 });
      this.tone({ frequency: 1760, endFrequency: 1700, duration: L, gain: 0.06, attack: 0.01, at: 0.03 });
      for (let i = 0; i < 8; i += 1) this.glass({ frequency: 2349 * Math.pow(2, PENTA[i] / 24), duration: 0.12, gain: 0.04, partialGain: 0.3, at: 0.03 + i * 0.01 });
      this.noiseBurst({ duration: L, gain: 0.045, frequency: 5500, q: 2, attack: 0.02, at: 0.03 });
    }
  },
  meteor: {
    // A: 떨어지는 '휘이—' 휘파람 뒤 '쿵' + 유리 조각
    A(name, d) {
      if (name === 'meteor-fall') {
        const T = clamp((d.ms ?? 260) / 1000, 0.08, 0.5);
        this.tone({ frequency: 2400, endFrequency: 900, duration: T, gain: 0.05, attack: T * 0.8 });
        this.noiseBurst({ duration: T + 0.02, gain: 0.08, frequency: 5000, endFrequency: 1500, q: 1.2, attack: T * 0.85 });
      } else {
        this.tone({ frequency: 150, endFrequency: 50, duration: 0.3, gain: 0.07 });
        this.noiseBurst({ duration: 0.14, gain: 0.18, frequency: 1600, q: 0.7 });
        this.glass({ frequency: 620, duration: 0.12, gain: 0.1, partial: 1.5, partialGain: 0.4, filter: 2200 });
        this.shards(0, 3, 1800, 4200, 0.06, 0.035);
      }
    },
    // B: 공기를 가르는 '쉬익' 뒤 날카로운 '탁-쿵'과 지글거리는 꼬리
    B(name, d) {
      if (name === 'meteor-fall') {
        const T = clamp((d.ms ?? 260) / 1000, 0.08, 0.5);
        this.noiseBurst({ duration: T, gain: 0.09, type: 'highpass', frequency: 7000, endFrequency: 2500, q: 0.8, attack: T * 0.9 });
      } else {
        this.noiseBurst({ duration: 0.03, gain: 0.11, type: 'highpass', frequency: 3000, q: 0.7 });
        this.tone({ frequency: 110, endFrequency: 42, duration: 0.35, gain: 0.06 });
        this.noiseBurst({ duration: 0.12, gain: 0.14, frequency: 1300, q: 0.7 });
        this.noiseBurst({ duration: 0.35, gain: 0.04, type: 'highpass', frequency: 4500, q: 0.7, at: 0.02 });
        this.glass({ frequency: 520, duration: 0.1, gain: 0.09, partial: 2.2, partialGain: 0.4, filter: 1800 });
      }
    }
  },
  smash: {
    // A: 커지는 '우우웅'(올라가는 톱니파+유리 세 음) 뒤 무거운 '쿵'. 무적 중 한 칸 움직일 때마다(smash-step)는 '쿵'만
    A(name) {
      if (name === 'smash-step') {
        this.tone({ frequency: 120, endFrequency: 45, duration: 0.3, gain: 0.07 });
        this.knock(0, 0.16, 150);
        this.noiseBurst({ duration: 0.14, gain: 0.09, frequency: 900, q: 0.7 });
        return;
      }
      this.tone({ frequency: 140, endFrequency: 300, type: 'sawtooth', duration: 0.38, gain: 0.08, attack: 0.3, filter: { type: 'bandpass', frequency: 1100, q: 0.8 } });
      [523.25, 784, 1046.5].forEach((f, i) => this.glass({ frequency: f, duration: 0.25, gain: 0.06, partialGain: 0.3, at: i * 0.1 }));
      this.noiseBurst({ duration: 0.36, gain: 0.06, type: 'lowpass', frequency: 400, endFrequency: 2000, q: 0.7, attack: 0.3 });
      this.tone({ frequency: 120, endFrequency: 40, duration: 0.4, gain: 0.08, at: 0.36 });
      this.knock(0.36, 0.2, 160);
      this.noiseBurst({ duration: 0.18, gain: 0.12, frequency: 900, q: 0.7, at: 0.36 });
    },
    // B: 힘이 차오르는 다섯 음 뒤 바닥을 찍는 '쾅'과 부서지는 유리
    B(name) {
      if (name === 'smash-step') {
        this.tone({ frequency: 90, endFrequency: 35, duration: 0.35, gain: 0.07 });
        this.glass({ frequency: 600, duration: 0.12, gain: 0.09, partial: 1.5, partialGain: 0.4, filter: 2000 });
        this.noiseBurst({ duration: 0.16, gain: 0.1, frequency: 1800, q: 0.5 });
        return;
      }
      [0, 4, 7, 12, 16].forEach((s, i) => this.glass({ frequency: 392 * Math.pow(2, s / 12), duration: 0.3, gain: 0.06, partialGain: 0.3, at: i * 0.045 }));
      this.tone({ frequency: 196, endFrequency: 392, type: 'triangle', duration: 0.25, gain: 0.07 });
      this.tone({ frequency: 90, endFrequency: 35, duration: 0.5, gain: 0.08, at: 0.25 });
      this.glass({ frequency: 600, duration: 0.14, gain: 0.12, partial: 1.5, partialGain: 0.4, filter: 2000, at: 0.25 });
      this.noiseBurst({ duration: 0.2, gain: 0.15, frequency: 1800, q: 0.5, at: 0.25 });
      this.shards(0.25, 4, 1800, 4000, 0.08, 0.04);
    }
  },
  bomb: {
    // A: 깊은 '콰앙' + 중간 잡음 몸통 + 유리 파편이 흩어지고 바닥에 튀는 '틱틱'
    A(name, d) {
      const n = clamp(d.count || 1, 1, 25);
      this.tone({ frequency: 95, endFrequency: 32, duration: 0.7, gain: 0.08 });
      this.noiseBurst({ duration: 0.6, gain: 0.2, type: 'lowpass', frequency: 3000, endFrequency: 900, q: 0.7 });
      this.noiseBurst({ duration: 0.22, gain: 0.17, frequency: 1200, q: 0.6 });
      this.noiseBurst({ duration: 0.06, gain: 0.12, type: 'highpass', frequency: 3500, q: 0.7 });
      this.glass({ frequency: 560, duration: 0.18, gain: 0.14, partial: 1.5, partialGain: 0.4, filter: 1800 });
      this.shards(0.04, Math.round(4 + n / 3), 1600, 4800, 0.45, 0.035);
      this.ticks(0.15, 6, 0.5, 0.06, 3500);
    },
    // B: 날카로운 '딱' 뒤 '쿠웅' 울림과 긴 우르르, 파편 음이 점점 낮아진다
    B(name, d) {
      const n = clamp(d.count || 1, 1, 25);
      this.noiseBurst({ duration: 0.04, gain: 0.2, type: 'highpass', frequency: 2500, q: 0.7 });
      this.tone({ frequency: 120, endFrequency: 38, duration: 0.55, gain: 0.08, at: 0.01 });
      this.noiseBurst({ duration: 0.25, gain: 0.15, frequency: 900, q: 0.6, at: 0.01 });
      this.tone({ frequency: 240, endFrequency: 70, type: 'triangle', duration: 0.3, gain: 0.09, at: 0.01 });
      this.noiseBurst({ duration: 0.95, gain: 0.14, type: 'lowpass', frequency: 2200, endFrequency: 500, q: 0.7, attack: 0.02 });
      const m = Math.round(6 + n / 4);
      for (let i = 0; i < m; i += 1) this.glass({ frequency: (4200 - i * 250) * rand(1, 1.2), duration: 0.15, gain: 0.035, partialGain: 0.25, at: 0.05 + i * 0.05 });
    }
  },
  ball: {
    // A: 용수철 '보잉' + 대리석에 닿는 '톡'
    A() {
      this.wobble({ frequency: 520 * rand(0.94, 1.08), rate: 17, depth: 140, duration: 0.3, gain: 0.14 });
      this.tone({ frequency: 260, endFrequency: 520, type: 'triangle', duration: 0.06, gain: 0.07 });
      this.glass({ frequency: 2200 * rand(0.95, 1.05), duration: 0.04, gain: 0.05, partialGain: 0.2 });
    },
    // B: 고무공 '뽀잉'(빠르게 올라갔다 살짝 내려옴) + 유리 '틱'
    B() {
      const j = rand(0.94, 1.08);
      this.tone({ frequency: 320 * j, endFrequency: 980 * j, duration: 0.07, gain: 0.11 });
      this.tone({ frequency: 980 * j, endFrequency: 760 * j, duration: 0.12, gain: 0.075, at: 0.06 });
      this.glass({ frequency: 1760, duration: 0.05, gain: 0.05, partialGain: 0.2 });
      this.noiseBurst({ duration: 0.03, gain: 0.05, frequency: 2500, q: 2 });
    }
  },
  hole: {
    // A: 낮은 웅웅거림이 소용돌이치며 올라가다(열린 시간 ms 동안) 닫힐 때 안으로 '뽁' 꺼진다
    A(name, d) {
      if (name === 'hole-open') {
        const T = clamp((d.ms ?? 900) / 1000, 0.3, 6);
        this.holeDrone(T, { type: 'sawtooth', from: 65, to: 150, band: [500, 1600], swirl: 5, gain: 0.16 });
        this.noiseBurst({ duration: T, gain: 0.09, frequency: 800, endFrequency: 2400, q: 2, attack: T * 0.8 });
      } else {
        this.stopHole(0.03);
        this.tone({ frequency: 1100, endFrequency: 140, duration: 0.1, gain: 0.16 });
        this.noiseBurst({ duration: 0.05, gain: 0.1, type: 'lowpass', frequency: 1800, q: 0.7 });
        this.glass({ frequency: 784, duration: 0.18, gain: 0.07, partialGain: 0.3, at: 0.06 });
        this.tone({ frequency: 90, endFrequency: 40, duration: 0.25, gain: 0.07 });
      }
    },
    // B: 맥놀이하는 두 음과 떨리는 바람 소리가 올라가다, 닫힐 때 거꾸로 빨려드는 '훕—쿵'
    B(name, d) {
      if (name === 'hole-open') {
        const T = clamp((d.ms ?? 900) / 1000, 0.3, 6);
        this.holeDrone(T, { type: 'triangle', from: 220, to: 440, detune: 24, band: [700, 1700], swirl: 3, gain: 0.2, tremolo: 6 });
        this.noiseBurst({ duration: T, gain: 0.06, frequency: 1200, endFrequency: 600, q: 1.5, attack: T * 0.7 });
      } else {
        this.stopHole(0.05);
        this.noiseBurst({ duration: 0.1, gain: 0.11, frequency: 600, endFrequency: 2400, q: 1, attack: 0.08 });
        this.tone({ frequency: 300, endFrequency: 90, duration: 0.22, gain: 0.07, at: 0.08 });
        this.glass({ frequency: 620, duration: 0.12, gain: 0.1, partial: 1.5, partialGain: 0.4, filter: 1800, at: 0.08 });
        [1568, 1174.7].forEach((f, i) => this.glass({ frequency: f, endFrequency: f * 0.6, duration: 0.16, gain: 0.05, partialGain: 0.2, at: 0.08 + i * 0.04 }));
      }
    }
  },
  freeze: {
    // A: 높은 유리 종 다섯 개가 번지고, 얼음이 '자작자작' 갈라지며 차가운 숨.
    // 풀릴 때(thaw): 날카로운 '쩍' 뒤 얼음 종이 ms 동안 쏟아져 내리고 끝에 맑은 두 음
    A(name, d) {
      if (name === 'thaw') {
        const T = clamp((d.ms ?? 900) / 1000, 0.4, 2);
        this.noiseBurst({ duration: 0.08, gain: 0.17, type: 'highpass', frequency: 3500, q: 0.7 });
        this.knock(0, 0.14, 200);
        const n = Math.round(clamp(T * 14, 6, 24));
        for (let i = 0; i < n; i += 1) this.glass({ frequency: 3951 * Math.pow(2, -PENTA[i % 10] / 24) * rand(0.97, 1.03), duration: 0.35, gain: 0.04, partial: 3.3, partialGain: 0.15, at: (i / n) * T });
        this.ticks(0.02, Math.round(T * 30), T, 0.07, 6500);
        this.noiseBurst({ duration: T, gain: 0.04, type: 'highpass', frequency: 6000, q: 0.7, attack: 0.05 });
        this.glass({ frequency: 2093, duration: 0.9, gain: 0.08, partialGain: 0.15, at: T });
        this.glass({ frequency: 3136, duration: 0.8, gain: 0.06, partialGain: 0.15, at: T + 0.06 });
        return;
      }
      [2093, 2637, 3136, 3951, 3520].forEach((f, i) => this.glass({ frequency: f, duration: 0.9, gain: 0.05, partialGain: 0.15, at: i * 0.035 }));
      this.glass({ frequency: 1046.5, duration: 0.6, gain: 0.05, partial: 2.0, partialGain: 0.3 });
      this.ticks(0.03, 14, 0.6, 0.08, 6500);
      this.noiseBurst({ duration: 0.5, gain: 0.05, type: 'highpass', frequency: 5000, q: 0.7, attack: 0.04 });
    },
    // B: 위로 번지는 반짝이 여덟 음 + 길게 갈라지는 얼음 + 부풀었다 사라지는 서리 바람.
    // 풀릴 때(thaw): 갈라지는 소리가 ms 동안 차오르며 5음계로 올라가고 끝에 반짝 터진다
    B(name, d) {
      if (name === 'thaw') {
        const T = clamp((d.ms ?? 900) / 1000, 0.4, 2);
        this.noiseBurst({ duration: T, gain: 0.08, type: 'highpass', frequency: 3000, endFrequency: 9000, q: 0.7, attack: T * 0.8 });
        const n = Math.round(clamp(T * 10, 5, 16));
        for (let i = 0; i < n; i += 1) this.glass({ frequency: 1318.5 * Math.pow(2, PENTA[Math.min(i, 9)] / 12) * (i >= 10 ? 2 : 1), duration: 0.3, gain: 0.045, partialGain: 0.2, at: (i / n) * T });
        this.ticks(0.02, Math.round(T * 36), T, 0.06, 7000);
        this.shards(T, 8, 3000, 6500, 0.12, 0.045);
        this.noiseBurst({ duration: 0.3, gain: 0.08, type: 'highpass', frequency: 5000, q: 0.7, at: T });
        return;
      }
      PENTA.slice(0, 8).forEach((s, i) => this.glass({ frequency: 1568 * Math.pow(2, s / 12), duration: 0.7, gain: 0.045, partialGain: 0.15, at: i * 0.04 }));
      this.ticks(0.05, 20, 0.9, 0.06, 7000);
      this.noiseBurst({ duration: 0.6, gain: 0.055, frequency: 7000, q: 0.8, attack: 0.2 });
    }
  },
  shield: {
    // A: 유리 돔이 크게 깨지는 '쨍그랑' + 돔의 울림 + 바닥에 튀는 조각
    A() {
      this.noiseBurst({ duration: 0.45, gain: 0.15, type: 'highpass', frequency: 3000, q: 0.7 });
      this.noiseBurst({ duration: 0.14, gain: 0.15, frequency: 1500, q: 0.7 });
      this.shards(0, 14, 2000, 6000, 0.25, 0.045);
      this.glass({ frequency: 1174.7, duration: 0.6, gain: 0.08, partialGain: 0.35 });
      this.tone({ frequency: 220, endFrequency: 110, duration: 0.16, gain: 0.08 });
      this.ticks(0.2, 6, 0.5, 0.05, 5000);
    },
    // B: 비눗방울처럼 '뽁' 터지고 조각이 위에서 아래로 쏟아지며 바람이 빠진다
    B() {
      this.tone({ frequency: 420, endFrequency: 1500, duration: 0.045, gain: 0.15 });
      this.noiseBurst({ duration: 0.05, gain: 0.11, frequency: 2500, q: 1 });
      for (let i = 0; i < 10; i += 1) this.glass({ frequency: (5200 - i * 320) * rand(0.95, 1.05), duration: 0.18, gain: 0.04, partialGain: 0.25, at: 0.03 + i * 0.03 });
      this.noiseBurst({ duration: 0.3, gain: 0.05, type: 'highpass', frequency: 4000, q: 0.7, at: 0.02, attack: 0.02 });
    }
  },
  firework: {
    // A: 발사 '퉁' 뒤 포탄마다 '휘이익' 올라가는 휘파람(조금씩 늦고 높이가 다름).
    // 터질 때(firework-burst): '펑' + 타닥타닥 불티 + 높은 유리 반짝이가 살짝 내려앉으며 흩어진다
    A(name, d) {
      if (name === 'firework-launch') {
        const n = clamp(d.shells || 1, 1, 5);
        this.noiseBurst({ duration: 0.1, gain: 0.12, frequency: 1500, q: 0.8 });
        this.tone({ frequency: 240, endFrequency: 110, duration: 0.12, gain: 0.06 });
        for (let i = 0; i < n; i += 1) {
          const at = i * 0.05, k = rand(0.92, 1.1), g = 1 / Math.sqrt(n);
          this.tone({ frequency: 1000 * k, endFrequency: 2900 * k, duration: 0.42, gain: 0.08 * g, attack: 0.06, at });
          this.noiseBurst({ duration: 0.4, gain: 0.06 * g, type: 'highpass', frequency: 3500, endFrequency: 7000, q: 0.7, attack: 0.3, at });
        }
        return;
      }
      const n = clamp(d.count || 1, 1, 12);
      this.noiseBurst({ duration: 0.09, gain: 0.17, frequency: 1300, q: 0.6 });
      this.tone({ frequency: 160, endFrequency: 60, duration: 0.25, gain: 0.07 });
      this.noiseBurst({ duration: 0.04, gain: 0.1, type: 'highpass', frequency: 3000, q: 0.7 });
      this.ticks(0.06, 6 + n, 0.5, 0.07, 5000);
      const pings = Math.round(3 + n / 3);
      for (let i = 0; i < pings; i += 1) {
        const f = 2349 * Math.pow(2, PENTA[(i * 3) % 10] / 24) * rand(0.97, 1.03);
        this.glass({ frequency: f, endFrequency: f * 0.92, duration: 0.3, gain: 0.035, partialGain: 0.25, at: 0.03 + Math.random() * 0.25 });
      }
    },
    // B: 불붙은 심지가 '치지직' 타며 길게 올라가는 휘파람 한 줄.
    // 터질 때: 깊은 '쿵' 뒤 0.15초 늦게 팝콘처럼 촘촘한 불티가 터지고 반짝이가 아래로 미끄러진다
    B(name, d) {
      if (name === 'firework-launch') {
        const n = clamp(d.shells || 1, 1, 5);
        this.tone({ frequency: 600, endFrequency: 2300, duration: 0.5, gain: 0.085, attack: 0.08 });
        this.tone({ frequency: 610, endFrequency: 2330, type: 'triangle', duration: 0.5, gain: 0.035, attack: 0.08 });
        this.ticks(0, 6 + n * 2, 0.45, 0.07, 6500);
        this.noiseBurst({ duration: 0.45, gain: 0.055, frequency: 4500, q: 1.5, attack: 0.05 });
        return;
      }
      const n = clamp(d.count || 1, 1, 12);
      this.tone({ frequency: 120, endFrequency: 42, duration: 0.35, gain: 0.07 });
      this.noiseBurst({ duration: 0.35, gain: 0.13, type: 'lowpass', frequency: 2600, endFrequency: 700, q: 0.7 });
      this.glass({ frequency: 640, duration: 0.12, gain: 0.08, partial: 1.5, partialGain: 0.4, filter: 2000 });
      this.ticks(0.15, 14 + n, 0.55, 0.06, 3800);
      for (let i = 0; i < 4; i += 1) {
        const f = (4200 - i * 500) * rand(0.95, 1.05);
        this.glass({ frequency: f, endFrequency: f * 0.7, duration: 0.4, gain: 0.03, partialGain: 0.2, at: 0.15 + i * 0.07 });
      }
    }
  },
  tornado: {
    // A: 소용돌이 바람이 '휘이잉' 감아 오르고 높은 바람 휘파람이 겹친다. 턴마다(tornado) ms 동안 감도는 바람 + 날리는 조각 '틱'
    A(name, d) {
      if (name === 'tornado-start') {
        this.wind({ duration: 0.75, from: 500, to: 2200, swirl: 5, depth: 0.45, q: 2.5, gain: 0.22, attack: 0.4 });
        this.wind({ duration: 0.65, from: 1800, to: 4200, swirl: 7, depth: 0.3, q: 5, gain: 0.09, attack: 0.35, at: 0.05 });
        this.glass({ frequency: 1318.5, endFrequency: 1975.5, duration: 0.35, gain: 0.05, partialGain: 0.2, at: 0.3 });
        return;
      }
      const T = clamp((d.ms ?? 600) / 1000, 0.25, 2.5), n = clamp(d.count || 0, 0, 12);
      this.wind({ duration: T, from: 700, to: 1400, swirl: 6, depth: 0.5, q: 2.5, gain: 0.32, attack: T * 0.3 });
      this.wind({ duration: T, from: 2200, to: 3000, swirl: 9, depth: 0.25, q: 6, gain: 0.13, attack: T * 0.4 });
      this.ticks(0.05, 3 + n, T * 0.8, 0.07, 4500);
    },
    // B: 낮은 바람 몸통 위에 떨리는 '우우웅' 울부짖음(흔들리는 음). 턴마다 바람이 한 번 감겼다 빠진다
    B(name, d) {
      if (name === 'tornado-start') {
        this.wind({ duration: 0.8, from: 350, to: 1100, swirl: 3, depth: 0.5, q: 1.2, gain: 0.22, attack: 0.45 });
        this.wobble({ frequency: 900, rate: 6, depth: 200, duration: 0.8, gain: 0.05, type: 'triangle', at: 0.1 });
        this.noiseBurst({ duration: 0.6, gain: 0.05, type: 'highpass', frequency: 3000, endFrequency: 6000, q: 0.7, attack: 0.4 });
        return;
      }
      const T = clamp((d.ms ?? 600) / 1000, 0.25, 2.5), n = clamp(d.count || 0, 0, 12);
      this.wind({ duration: T, from: 450, to: 900, swirl: 4, depth: 0.5, q: 1.2, gain: 0.2, attack: T * 0.45 });
      this.wobble({ frequency: 1100, rate: 5, depth: 180, duration: T, gain: 0.04, type: 'triangle' });
      this.shards(0.08, Math.min(5, 1 + Math.round(n / 2)), 2200, 4200, T * 0.7, 0.03);
    }
  },
  saw: {
    // A: 날이 돌기 시작하는 '위이이잉'(톱니파가 올라감) 끝에 쇠 '칭'. 턴마다(saw) '즈즈즉' 갈리는 소리 + 쇠 '칭' + 불똥
    A(name, d) {
      if (name === 'saw-start') {
        this.tone({ frequency: 180, endFrequency: 1400, type: 'sawtooth', duration: 0.5, gain: 0.07, attack: 0.3, filter: { type: 'bandpass', frequency: 900, endFrequency: 3000, q: 2 } });
        this.tone({ frequency: 360, endFrequency: 2800, type: 'square', duration: 0.5, gain: 0.025, attack: 0.35, filter: { type: 'highpass', frequency: 1200, q: 0.7 } });
        this.noiseBurst({ duration: 0.5, gain: 0.04, frequency: 4000, q: 2, attack: 0.4 });
        this.glass({ frequency: 2637, duration: 0.5, gain: 0.07, partial: 2.4, partialGain: 0.45, at: 0.45 });
        return;
      }
      const n = clamp(d.count || 0, 0, 10);
      this.tone({ frequency: 1500, endFrequency: 1150, type: 'sawtooth', duration: 0.28, gain: 0.1, attack: 0.02, filter: { type: 'bandpass', frequency: 2400, q: 2.5 } });
      this.tone({ frequency: 190, type: 'square', duration: 0.26, gain: 0.08, attack: 0.02, filter: { type: 'highpass', frequency: 600, q: 0.7 } });
      this.noiseBurst({ duration: 0.22, gain: 0.11, frequency: 3800, q: 3, attack: 0.02 });
      for (let i = 0; i < Math.min(n, 4); i += 1) this.glass({ frequency: 3136 * rand(0.94, 1.06), duration: 0.2, gain: 0.055, partial: 2.4, partialGain: 0.4, at: 0.04 + i * 0.05 });
      this.ticks(0.02, 3 + n, 0.22, 0.05, 6000);
    },
    // B: '브르르릉' 떨리며 올라가는 모터음. 턴마다 '샤악' 베는 바람 + 길게 울리는 쇠 '칭—'
    B(name, d) {
      if (name === 'saw-start') {
        this.wobble({ frequency: 900, rate: 55, depth: 70, duration: 0.5, gain: 0.07, type: 'triangle' });
        this.tone({ frequency: 600, endFrequency: 2400, type: 'sawtooth', duration: 0.5, gain: 0.055, attack: 0.35, filter: { type: 'bandpass', frequency: 1800, q: 1.5 } });
        this.glass({ frequency: 2093, duration: 0.6, gain: 0.06, partial: 2.4, partialGain: 0.45, at: 0.45 });
        return;
      }
      const n = clamp(d.count || 0, 0, 10);
      this.noiseBurst({ duration: 0.18, gain: 0.1, type: 'highpass', frequency: 2000, endFrequency: 8000, q: 0.8, attack: 0.03 });
      this.tone({ frequency: 2400, endFrequency: 900, type: 'sawtooth', duration: 0.16, gain: 0.04, filter: { type: 'highpass', frequency: 800, q: 0.7 } });
      this.glass({ frequency: 2093, duration: 0.45, gain: 0.07, partial: 2.4, partialGain: 0.45, at: 0.06 });
      if (n > 2) this.glass({ frequency: 2793, duration: 0.35, gain: 0.045, partial: 2.4, partialGain: 0.4, at: 0.1 });
    }
  },
  clone: {
    // A: 내 큐브의 '또각'(1480Hz)이 위로 세 음 → 거울처럼 거꾸로 세 음, 각 음에 메아리. 턴마다(clone) 부드러운 '톡' + 메아리.
    // 사라질 때(clone-end): 세 음이 내려가며 흐려진다
    A(name, d) {
      const notes = [1480, 1760, 2217];
      if (name === 'clone-start') {
        notes.concat(notes.slice().reverse()).forEach((f, i) => {
          const g = i < 3 ? 0.07 : 0.045;
          this.glass({ frequency: f, duration: 0.25, gain: g, partialGain: 0.2, at: i * 0.06 });
          this.glass({ frequency: f * 1.004, duration: 0.2, gain: g * 0.4, partialGain: 0.2, at: i * 0.06 + 0.09 });
        });
        this.noiseBurst({ duration: 0.5, gain: 0.04, type: 'highpass', frequency: 6000, q: 0.7, attack: 0.25 });
        return;
      }
      if (name === 'clone-end') {
        notes.slice().reverse().forEach((f, i) => {
          this.glass({ frequency: f, duration: 0.3, gain: 0.07 - i * 0.012, partialGain: 0.2, at: i * 0.08 });
          this.glass({ frequency: f * 1.004, duration: 0.25, gain: 0.028, partialGain: 0.2, at: i * 0.08 + 0.1 });
        });
        this.noiseBurst({ duration: 0.4, gain: 0.03, type: 'highpass', frequency: 5000, endFrequency: 2500, q: 0.7, attack: 0.02 });
        return;
      }
      this.glass({ frequency: 1110, duration: 0.08, gain: 0.13, partial: 1.5, partialGain: 0.35, filter: 2600 });
      this.noiseBurst({ duration: 0.03, gain: 0.055, frequency: 1800, q: 1 });
      this.glass({ frequency: 1110 * 1.005, duration: 0.07, gain: 0.055, partial: 1.5, partialGain: 0.35, filter: 2400, at: 0.09 });
    },
    // B: 거꾸로 재생한 유리 소리처럼 '스으읍' 차오른 뒤 '또각'. 턴마다 두 발짝 '톡톡'. 사라질 때 '또각' 뒤 음이 내려가며 빠진다
    B(name, d) {
      if (name === 'clone-start') {
        this.tone({ frequency: 1480, duration: 0.28, gain: 0.07, attack: 0.26 });
        this.tone({ frequency: 1480 * 2.76, duration: 0.28, gain: 0.025, attack: 0.26 });
        this.noiseBurst({ duration: 0.28, gain: 0.05, type: 'highpass', frequency: 4500, q: 0.7, attack: 0.26 });
        this.glass({ frequency: 1480, duration: 0.2, gain: 0.09, partialGain: 0.3, at: 0.27 });
        this.glass({ frequency: 2960, duration: 0.3, gain: 0.04, partialGain: 0.2, at: 0.3 });
        return;
      }
      if (name === 'clone-end') {
        this.glass({ frequency: 1480, duration: 0.12, gain: 0.1, partialGain: 0.3 });
        this.tone({ frequency: 1480, endFrequency: 740, duration: 0.35, gain: 0.065, at: 0.03 });
        this.noiseBurst({ duration: 0.35, gain: 0.035, type: 'highpass', frequency: 4500, endFrequency: 2000, q: 0.7, at: 0.03 });
        return;
      }
      this.glass({ frequency: 1300, duration: 0.06, gain: 0.11, partial: 1.5, partialGain: 0.3, filter: 3000 });
      this.glass({ frequency: 1300 * rand(1.02, 1.06), duration: 0.06, gain: 0.08, partial: 1.5, partialGain: 0.3, filter: 3000, at: 0.07 });
    }
  },
  dice: {
    // A: 상아 주사위 두 개가 대리석 판에 '따그닥' 구르다 멈춤 — 두 줄기 '딱' 소리가 점점 성기고 작아진다(약 0.65초).
    // 멈출 때(dice-land) 두 개가 '탁·탁' 자리 잡고, 합이 클수록 조금 높은 밝은 두 음이 숫자를 알린다
    A(name, d) {
      if (name === 'dice-land') {
        const k = Math.pow(2, (clamp(d.sum || 7, 2, 12) - 2) * 0.7 / 12);
        this.diceClack(0, 1.1, 1);
        this.diceClack(0.035, 0.9, 1.08);
        this.diceClack(0.075, 0.45, 1.04);
        this.glass({ frequency: 1568 * k, duration: 0.45, gain: 0.1, partialGain: 0.2, at: 0.06 });
        this.glass({ frequency: 2349.3 * k, duration: 0.55, gain: 0.08, partialGain: 0.2, at: 0.12 });
        this.noiseBurst({ duration: 0.35, gain: 0.03, type: 'highpass', frequency: 7000, q: 0.7, attack: 0.08, at: 0.1 });
        return;
      }
      // 주사위마다 첫 '딱'에서 멈출 때까지 간격이 벌어지며(구르다 느려짐) 소리가 작아진다
      for (const [off, tone, n] of [[0, 1, 9], [0.028, 1.12, 8]]) {
        let t = off, gap = 0.04;
        for (let i = 0; i < n && t < 0.62; i += 1) {
          this.diceClack(t, 1.4 - (i / n) * 0.9, tone * rand(0.96, 1.04));
          t += gap * rand(0.85, 1.15);
          gap *= 1.17;
        }
      }
      // 판 위를 구르는 낮은 '사르륵'(500Hz 위)
      this.noiseBurst({ duration: 0.6, gain: 0.035, frequency: 1800, endFrequency: 900, q: 0.8, attack: 0.03 });
    },
    // B: 유리 주사위 — '딸그락'이 더 높고 맑게 울리고(유리 배음) 구를 때 '사르르' 잡음이 길다. 멈출 때 '팅' 하나 + 반짝임
    B(name, d) {
      if (name === 'dice-land') {
        const k = Math.pow(2, (clamp(d.sum || 7, 2, 12) - 2) * 0.7 / 12);
        this.glass({ frequency: 2637, duration: 0.08, gain: 0.1, partial: 2.76, partialGain: 0.3, filter: 7000 });
        this.glass({ frequency: 2960, duration: 0.07, gain: 0.08, partial: 2.76, partialGain: 0.3, filter: 7000, at: 0.04 });
        this.glass({ frequency: 1760 * k, duration: 0.6, gain: 0.12, partialGain: 0.25, at: 0.07 });
        this.ticks(0.12, 6, 0.3, 0.035, 8000);
        return;
      }
      for (const [off, tone, n] of [[0, 1, 9], [0.03, 1.19, 8]]) {
        let t = off, gap = 0.04;
        for (let i = 0; i < n && t < 0.62; i += 1) {
          const g = 1.15 - (i / n) * 0.75;
          this.glass({ frequency: 2349.3 * tone * rand(0.95, 1.05), duration: 0.06, gain: 0.07 * g, partial: 2.76, partialGain: 0.35, filter: 7000, at: t });
          this.noiseBurst({ duration: 0.012, gain: 0.08 * g, frequency: 4200 * rand(0.9, 1.1), q: 3, at: t, attack: 0.001 });
          t += gap * rand(0.85, 1.15);
          gap *= 1.17;
        }
      }
      this.noiseBurst({ duration: 0.65, gain: 0.045, frequency: 3000, endFrequency: 1500, q: 1.2, attack: 0.05 });
    }
  },
  domino: {
    // A: 상아 패가 '딱딱딱' 넘어지며 점점 빨라지고(ms 동안), 끝에 대리석에 닿는 '톡'. chain(다음 턴의 작은 연쇄)은 작고 짧게
    A(name, d) {
      const chain = Boolean(d.chain);
      const n = Math.round(clamp(d.count || 6, 3, chain ? 10 : 24));
      const T = clamp((d.ms ?? n * 70) / 1000, 0.15, 2.5);
      const lvl = chain ? 0.95 : 1.3;
      for (let i = 0; i < n; i += 1) {
        const u = i / (n - 1), t = T * Math.pow(u, 0.7), g = lvl * (0.8 + 0.4 * u);
        this.glass({ frequency: 2200 * Math.pow(2, Math.min(i, 12) / 36) * rand(0.96, 1.04), duration: 0.035, gain: 0.07 * g, partial: 3.9, partialGain: 0.3, filter: 7000, at: t });
        this.noiseBurst({ duration: 0.014, gain: 0.09 * g, frequency: 3200 * rand(0.9, 1.1), q: 2.5, at: t, attack: 0.001 });
      }
      if (!chain) this.glass({ frequency: 1760, duration: 0.1, gain: 0.06, partial: 1.5, partialGain: 0.4, filter: 3000, at: T + 0.04 });
    },
    // B: 나무 패 '톡-딱'(넘어지는 소리 + 바닥에 닿는 소리 한 쌍)이 점점 빨라진다
    B(name, d) {
      const chain = Boolean(d.chain);
      const n = Math.round(clamp(d.count || 6, 3, chain ? 10 : 24));
      const T = clamp((d.ms ?? n * 70) / 1000, 0.15, 2.5);
      const lvl = chain ? 0.95 : 1.3;
      for (let i = 0; i < n; i += 1) {
        const u = i / (n - 1), t = T * Math.pow(u, 0.65), g = lvl * (0.8 + 0.4 * u), k = rand(0.95, 1.05) * Math.pow(2, Math.min(i, 12) / 48);
        this.tone({ frequency: 950 * k, endFrequency: 760 * k, type: 'triangle', duration: 0.04, gain: 0.11 * g, attack: 0.002, at: t });
        this.noiseBurst({ duration: 0.02, gain: 0.11 * g, frequency: 1900 * k, q: 4, at: t, attack: 0.001 });
        this.noiseBurst({ duration: 0.012, gain: 0.07 * g, frequency: 3400 * k, q: 3, at: t + 0.022, attack: 0.001 });
      }
    }
  },
  gold: {
    // A: 동전 '칭'(쇠 배음 2.4배) 네 음이 밝게 올라가고 맨 위 '칭—'과 반짝임. 끝날 때(gold-end) 네 음이 부드럽게 내려간다
    A(name) {
      if (name === 'gold-end') {
        [3136, 2349.3, 1975.5, 1568].forEach((f, i) => this.glass({ frequency: f, duration: 0.45, gain: 0.06, partial: 2.4, partialGain: 0.35, at: i * 0.08 }));
        this.noiseBurst({ duration: 0.4, gain: 0.025, type: 'highpass', frequency: 6500, q: 0.7, attack: 0.03 });
        return;
      }
      [1568, 1975.5, 2349.3, 3136].forEach((f, i) => this.glass({ frequency: f, duration: 0.5, gain: 0.056, partial: 2.4, partialGain: 0.4, at: i * 0.06 }));
      this.glass({ frequency: 4186, duration: 0.8, gain: 0.04, partial: 2.4, partialGain: 0.3, at: 0.24 });
      this.ticks(0.1, 10, 0.6, 0.04, 8000);
      this.noiseBurst({ duration: 0.6, gain: 0.04, type: 'highpass', frequency: 7000, q: 0.7, attack: 0.15 });
    },
    // B: 금고 '차-칭'(두 번 친 동전) + 동전 짤랑임 + 위로 미끄러지는 음. 끝날 때 '칭' 하나가 아래로 흐려진다
    B(name) {
      if (name === 'gold-end') {
        this.glass({ frequency: 2637, endFrequency: 2093, duration: 0.6, gain: 0.1, partial: 2.4, partialGain: 0.35 });
        this.ticks(0.05, 4, 0.25, 0.05, 6000);
        return;
      }
      [[2637, 3520, 0], [3136, 4186, 0.09]].forEach(([a, b, at]) => {
        this.glass({ frequency: a, duration: 0.7, gain: 0.07, partial: 2.4, partialGain: 0.4, at });
        this.glass({ frequency: b, duration: 0.55, gain: 0.04, partial: 2.4, partialGain: 0.3, at: at + 0.004 });
      });
      this.ticks(0.02, 8, 0.18, 0.05, 4500);
      this.glass({ frequency: 1568, endFrequency: 3136, duration: 0.3, gain: 0.035, partialGain: 0.2, at: 0.15 });
    }
  }
};
