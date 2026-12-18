// Motion Lab 소리: WebAudio 합성만 씀(샘플 파일 없음).
// 음이 있는 소리는 모두 "지금 화음의 구성음"에서 고른다 — 아무렇게나 눌러도 음이 틀리지 않게(Slice에서 가져온 원칙).

// 곡(2026-11-21): 길게 깔리는 화음(패드)만으로 된 곡 여섯. 게임이 setTrack으로 판 중에 바꾼다.
// 북·멜로디는 넣지 않는다 — 사용자 "처음에 우리 곡 하나만 있을 때 곡만 안 거슬리거든? 둥둥 거리는 거나 멜로디가 들어가면
// 거슬리기 시작하네"(2026-11-21). 11-20에 넣었던 북·베이스·멜로디 곡(네온·느긋·통통·오르골·북소리)은 그래서 뺐다.
// 모든 곡이 1.2.0의 화음(CHORDS_120)과 화음 길이(4.8초)를 쓴다. 효과음은 지금 화음의 구성음에서 음을 고르므로,
// 이렇게 해야 어느 곡에서든 깨지는 소리가 1.2.0과 같다(사용자 "벽 부수는 효과음 원래 좋았는데 뭐가 자꾸 바뀐다?" → "응 배경음만 다르면 돼").
// 곡끼리는 음역·음색·움직임으로만 구별한다.
//   sec: 화음 하나 길이(초). glide: 화음이 바뀔 때 음이 옮겨 가는 시간 상수(초). gain: 곡 전체 크기. send: 잔향 양.
//   chords: 화음마다 구성음 다섯(C4=60 기준 반음 수, 첫 음이 뿌리).
//   layers: 겹. wave 파형, tones [[구성음 번호, 옥타브 이동(반음)], ...](기본: 뿌리 한 옥타브 아래 + 2·3·4번째 음, C3=48 기준),
//     gain(음 하나 크기), uni(음마다 오실레이터 수), detune(센트, ±로 벌림), lp·q(거르개), lfo [Hz, 깊이 Hz](거르개가 천천히 열고 닫힘),
//     formants [[Hz, Q, 크기], ...](목소리처럼 거름), vib [Hz, 센트](음 높이 떨림).
//   amp [Hz, 깊이]: 전체 크기가 천천히 부풀고 줄어듦. pan [Hz, 깊이]: 좌우로 천천히 오감.
//   크기(gain)는 Chrome에서 잰 음악 RMS를 표류(1.3.0 개발판에서 들은 크기, 약 −28.5 dB)에 맞춤. 폰 스피커 흉내(350Hz 아래 깎음)로도 함께 봄.
//   패드의 가장 높은 음은 A5(880Hz) 이하(docs/SOUND_COMFORT.md).
// 1.2.0의 화음: Cmaj9 → Am9 → Fmaj9 → G6/9
const CHORDS_120 = [[0, 4, 7, 11, 14], [9, 12, 16, 19, 23], [5, 9, 12, 16, 19], [7, 11, 14, 16, 21]];
const SEC_120 = 4.8;
export const TRACKS = [
  // 1.2.0까지의 유일한 곡(사용자가 안 거슬린다고 한 곡): 세모파
  { id: 'drift', name: { ko: '표류', en: 'Drift' }, sec: SEC_120, glide: .25, gain: .198, chords: CHORDS_120,
    layers: [{ wave: 'triangle', gain: .25, lp: 900 }] },
  // 심해: 낮은 톱니파 두 겹이 거르개로 천천히 열렸다 닫힘, 음이 느리게 미끄러짐
  { id: 'deep', name: { ko: '심해', en: 'Deep' }, sec: SEC_120, glide: 1.2, gain: .22, chords: CHORDS_120,
    layers: [
      { wave: 'sawtooth', tones: [[0, -12], [2, -12], [1, 0], [3, 0]], uni: 2, detune: 4, gain: .25, lp: 700, q: 1.5, lfo: [.07, 300] },
      { wave: 'sine', tones: [[0, -24]], gain: .3 },
    ] },
  // 별빛: 높은 사인파가 두 개씩 살짝 어긋나 반짝이듯 맥놀이
  { id: 'stars', name: { ko: '별빛', en: 'Stars' }, sec: SEC_120, glide: .8, gain: .16, chords: CHORDS_120,
    layers: [
      { wave: 'sine', tones: [[1, 12], [2, 12], [3, 12]], uni: 2, detune: 6, gain: .2 }, // 맨 위 음은 G5(784Hz)
      { wave: 'triangle', tones: [[0, 0], [2, 0]], gain: .15, lp: 1200 },
    ] },
  // 합창: 톱니파를 '아' 모음처럼 거른 사람 목소리 같은 화음, 느린 떨림
  { id: 'choir', name: { ko: '합창', en: 'Choir' }, sec: SEC_120, glide: .5, gain: .45, chords: CHORDS_120,
    layers: [{ wave: 'sawtooth', tones: [[0, 0], [1, 12], [2, 12], [3, 12]], uni: 2, detune: 8, gain: .3, vib: [.3, 6],
      formants: [[730, 6, 1], [1090, 7, .6]] }] },
  // 노을: 속이 빈 듯한 네모파를 둥글게 거름, 뿌리를 낮추지 않은 위쪽 화음(9도 포함), 좌우로 천천히 오감
  { id: 'sunset', name: { ko: '노을', en: 'Sunset' }, sec: SEC_120, glide: 1, gain: .24, pan: [.05, .55], chords: CHORDS_120,
    layers: [{ wave: 'square', tones: [[0, 0], [2, 0], [3, 0], [4, 0]], uni: 2, detune: 3, gain: .16, lp: 1000, q: .7 }] }, // 어긋남 3센트: 맥놀이가 2Hz 아래로(4Hz 근처 울렁임 피함)
  // 물결: 화음마다 크기가 파도처럼 부풀었다 가라앉음(화음 하나에 한 번), 세모파 + 높은 사인
  { id: 'waves', name: { ko: '물결', en: 'Waves' }, sec: SEC_120, glide: .6, gain: .15, amp: [1 / SEC_120, .55], chords: CHORDS_120,
    layers: [
      { wave: 'triangle', tones: [[0, -12], [1, 0], [2, 0], [3, 0], [4, 0]], gain: .22, lp: 1500 },
      { wave: 'sine', tones: [[2, 12]], gain: .08 },
    ] },
];
const BASE_MIDI = 57; // 사다리 맨 아래 근처(A3)
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const mod = (n, m) => ((n % m) + m) % m;

function ladder(chord) {
  const notes = new Set();
  for (let oct = -1; oct < 4; oct++) for (const n of chord) notes.add(60 + n + 12 * oct);
  return [...notes].filter((m) => m >= BASE_MIDI && m <= BASE_MIDI + 36).sort((a, b) => a - b);
}
const LADDERS = TRACKS.map((t) => t.chords.map(ladder));
// 패드 음: [구성음 번호, 옥타브 이동]을 C3=48 기준 주파수로. 기본은 뿌리 한 옥타브 아래 + 구성음 셋.
const PAD_TONES = [[0, -12], [1, 0], [2, 0], [3, 0]];
const padHz = (ch, [i, off]) => mtof(48 + ch[i] + off);

export class Sound {
  constructor({ muted = false } = {}) {
    this.muted = muted;
    this.ac = null;
    this.voices = 0;
    this.last = {};
    this.padOn = false;
    this.padNodes = null;
    this.padChord = -1;
    this.track = 0; // 지금 곡(TRACKS 번호)
    this.trackStart = 0; // 지금 곡의 첫 화음이 시작한 시각(오디오 시계)
    this.ticking = false;
  }

  // 첫 터치 때 stage가 부른다(브라우저 자동재생 규칙).
  unlock() {
    if (this.muted) return;
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.muted = true; return; }
      this.ac = new AC({ latencyHint: 'interactive' });
      this._buildChain();
    }
    if (this.ac.state !== 'running') this.ac.resume(); // iOS는 전화·뒤로 가기 뒤에 'interrupted'가 된다
    if (this.padOn && !this.padNodes) this._startPad();
  }

  // 설정에서 소리를 켜고 끈다. 켤 때는 손가락이 닿은 순간이어야 소리가 풀린다.
  setMuted(m) { this.muted = !!m; if (this.ac) { if (m) this.ac.suspend?.(); else this.ac.resume?.(); } else if (!m) this.unlock(); }

  get ready() { return !!this.ac && !this.muted && this.ac.state === 'running'; }
  get now() { return this.ac ? this.ac.currentTime : 0; }

  get trackCount() { return TRACKS.length; }
  // 지금 곡에서 화음 번호와 사다리
  chordIndex(at = this.now) { const t = TRACKS[this.track]; return Math.floor(Math.max(0, at - this.trackStart) / t.sec) % t.chords.length; }
  // k번째 구성음의 주파수. 꼭대기를 넘으면 되돌아 내려옴(Slice 사다리와 같음).
  toneFreq(k, at = this.now) {
    const lad = LADDERS[this.track][this.chordIndex(at)];
    const n = lad.length;
    const period = 2 * (n - 1);
    let i = ((Math.round(k) % period) + period) % period;
    if (i >= n) i = period - i;
    return mtof(lad[i]);
  }

  _buildChain() {
    const ac = this.ac;
    this.master = ac.createGain();
    this.master.gain.value = 0.9;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 10;
    comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp).connect(ac.destination);
    this.music = ac.createGain(); // 배경 음악 전체 크기
    this.music.gain.value = 1;
    this.music.connect(this.master);
    // 잔향: 만든 임펄스 응답(2.4초, 지수 감쇠)
    this.reverb = ac.createConvolver();
    const len = Math.floor(ac.sampleRate * 2.4);
    const ir = ac.createBuffer(2, len, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const x = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
        lp += (x - lp) * 0.35; // 살짝 어둡게
        d[i] = lp;
      }
    }
    this.reverb.buffer = ir;
    this.revGain = ac.createGain();
    this.revGain.gain.value = 0.32;
    this.reverb.connect(this.revGain).connect(this.master);
    this.noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  _out(pan = 0, send = 0.3, bus = this.master) {
    const ac = this.ac;
    const g = ac.createGain();
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(bus); } else g.connect(bus);
    if (send > 0) { const s = ac.createGain(); s.gain.value = send; g.connect(s).connect(this.reverb); }
    return g;
  }

  _noise(t0, dur) {
    const src = this.ac.createBufferSource();
    src.buffer = this.noiseBuf;
    src.start(t0, Math.random() * 0.5, dur + 0.05);
    return src;
  }

  _env(param, t0, peak, attack, decay) {
    param.setValueAtTime(0.0001, t0);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    param.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  // kind: pluck | pop | bell | thud | glass | squish | whoosh | tick | snap | drip
  // o: { tone(정수, 화음 사다리 칸), freq(직접 지정), gain 0~1, pan -1~1, delay 초, pitch 배수 }
  play(kind, o = {}) {
    if (!this.ready) return;
    const ac = this.ac;
    const t = ac.currentTime;
    if (this.voices > 28) return;
    const t0 = t + 0.005 + (o.delay || 0);
    // 같은 소리 겹침 방지: 울릴 시각(t0) 기준 12ms 안에 같은 종류가 이미 예약돼 있으면 건너뜀.
    // (부른 시각 기준이면 한 프레임에 delay를 달리해 여러 번 부를 때 첫 번째만 나던 문제가 있었음)
    const rec = (this.last[kind] || []).filter((x) => x > t - 0.05);
    if (rec.some((x) => Math.abs(x - t0) < 0.012)) { this.last[kind] = rec; return; }
    rec.push(t0);
    this.last[kind] = rec;
    const gain = (o.gain ?? 0.6) * 0.55;
    const f = (o.freq || this.toneFreq(o.tone ?? 0, t0)) * (o.pitch || 1);
    const fn = this['_' + kind];
    if (!fn) return;
    this.voices++;
    const dur = fn.call(this, t0, f, gain, o.pan || 0) || 1;
    setTimeout(() => { this.voices--; }, (dur + 0.2) * 1000);
  }

  _pluck(t0, f, gain, pan) {
    const out = this._out(pan, 0.35);
    for (const [mul, a, dec] of [[1, 1, 0.9], [2, 0.35, 0.45], [3, 0.12, 0.25]]) {
      const o = this.ac.createOscillator(); o.type = mul === 1 ? 'triangle' : 'sine';
      o.frequency.value = f * mul;
      const g = this.ac.createGain(); this._env(g.gain, t0, gain * a, 0.004, dec);
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + dec + 0.1);
    }
    return 1.0;
  }

  _bell(t0, f, gain, pan) {
    const out = this._out(pan, 0.45);
    const car = this.ac.createOscillator(); car.frequency.value = f;
    const mod = this.ac.createOscillator(); mod.frequency.value = f * 2.76;
    const mg = this.ac.createGain(); mg.gain.setValueAtTime(f * 1.6, t0); mg.gain.exponentialRampToValueAtTime(f * 0.05, t0 + 1.2);
    mod.connect(mg).connect(car.frequency);
    const g = this.ac.createGain(); this._env(g.gain, t0, gain * 0.7, 0.003, 1.6);
    car.connect(g).connect(out);
    car.start(t0); mod.start(t0); car.stop(t0 + 1.8); mod.stop(t0 + 1.8);
    return 1.8;
  }

  _pop(t0, f, gain, pan) {
    // 물방울 '퐁': 위에서 아래로 빠르게 미끄러지는 사인 + 짧은 바람 소리
    const out = this._out(pan, 0.25);
    const o = this.ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 2, t0);
    o.frequency.exponentialRampToValueAtTime(f * 0.9, t0 + 0.07);
    const g = this.ac.createGain(); this._env(g.gain, t0, gain, 0.002, 0.16);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.25);
    const n = this._noise(t0, 0.06);
    const bp = this.ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.2;
    const ng = this.ac.createGain(); this._env(ng.gain, t0, gain * 0.5, 0.001, 0.045);
    n.connect(bp).connect(ng).connect(out);
    // 음 높이가 남도록 맑은 줄 소리를 얇게 겹침
    const p = this.ac.createOscillator(); p.type = 'triangle'; p.frequency.value = f;
    const pg = this.ac.createGain(); this._env(pg.gain, t0 + 0.01, gain * 0.35, 0.004, 0.5);
    p.connect(pg).connect(out); p.start(t0); p.stop(t0 + 0.6);
    return 0.6;
  }

  _thud(t0, f, gain, pan) {
    const out = this._out(pan, 0.12);
    const o = this.ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(52, t0 + 0.12);
    const g = this.ac.createGain(); this._env(g.gain, t0, gain * 1.1, 0.002, 0.2);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.3);
    const n = this._noise(t0, 0.03);
    const lp = this.ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const ng = this.ac.createGain(); this._env(ng.gain, t0, gain * 0.4, 0.001, 0.03);
    n.connect(lp).connect(ng).connect(out);
    // 음 높이(화음)도 살짝
    const p = this.ac.createOscillator(); p.type = 'sine'; p.frequency.value = f / 2;
    const pg = this.ac.createGain(); this._env(pg.gain, t0, gain * 0.3, 0.004, 0.35);
    p.connect(pg).connect(out); p.start(t0); p.stop(t0 + 0.45);
    return 0.45;
  }

  _glass(t0, f, gain, pan) {
    const out = this._out(pan, 0.5);
    for (const [mul, a, dec] of [[2, 0.6, 0.5], [4.64, 0.3, 0.3], [8.5, 0.22, 0.18], [13.26, 0.12, 0.12]]) {
      const o = this.ac.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul;
      const g = this.ac.createGain(); this._env(g.gain, t0 + Math.random() * 0.01, gain * a, 0.001, dec);
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + dec + 0.1);
    }
    const n = this._noise(t0, 0.12);
    const hp = this.ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000;
    const ng = this.ac.createGain(); this._env(ng.gain, t0, gain * 0.5, 0.001, 0.1);
    n.connect(hp).connect(ng).connect(out);
    return 0.7;
  }

  _squish(t0, f, gain, pan) {
    const out = this._out(pan, 0.15);
    const n = this._noise(t0, 0.25);
    const lp = this.ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
    lp.frequency.setValueAtTime(300, t0); lp.frequency.exponentialRampToValueAtTime(1400, t0 + 0.08);
    lp.frequency.exponentialRampToValueAtTime(380, t0 + 0.22);
    const ng = this.ac.createGain(); this._env(ng.gain, t0, gain * 0.8, 0.01, 0.2);
    n.connect(lp).connect(ng).connect(out);
    const o = this.ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.5, t0); o.frequency.linearRampToValueAtTime(f * 0.56, t0 + 0.1); o.frequency.linearRampToValueAtTime(f * 0.5, t0 + 0.25);
    const g = this.ac.createGain(); this._env(g.gain, t0, gain * 0.45, 0.02, 0.3);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.4);
    return 0.4;
  }

  _whoosh(t0, f, gain, pan) {
    const out = this._out(pan, 0.3);
    const n = this._noise(t0, 0.45);
    const bp = this.ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(500, t0); bp.frequency.exponentialRampToValueAtTime(3200, t0 + 0.3);
    const ng = this.ac.createGain(); ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.exponentialRampToValueAtTime(gain * 0.6, t0 + 0.12); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
    n.connect(bp).connect(ng).connect(out);
    return 0.5;
  }

  _tick(t0, f, gain, pan) {
    const out = this._out(pan, 0.1);
    const o = this.ac.createOscillator(); o.type = 'square'; o.frequency.value = f * 4;
    const hp = this.ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    const g = this.ac.createGain(); this._env(g.gain, t0, gain * 0.25, 0.0005, 0.02);
    o.connect(hp).connect(g).connect(out); o.start(t0); o.stop(t0 + 0.05);
    return 0.1;
  }

  _snap(t0, f, gain, pan) {
    const out = this._out(pan, 0.25);
    const o = this.ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.5, t0); o.frequency.exponentialRampToValueAtTime(f * 2, t0 + 0.05);
    const g = this.ac.createGain(); this._env(g.gain, t0, gain * 0.8, 0.002, 0.12);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.2);
    this._pluck(t0 + 0.02, f, gain * 0.6, pan);
    return 1.0;
  }

  _drip(t0, f, gain, pan) {
    const out = this._out(pan, 0.4);
    const o = this.ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.2, t0); o.frequency.exponentialRampToValueAtTime(f * 2.2, t0 + 0.06);
    const g = this.ac.createGain(); this._env(g.gain, t0, gain * 0.7, 0.002, 0.14);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + 0.2);
    return 0.3;
  }

  // 계속 나는 소리(붓기·문지르기 등): 걸러진 잡음. h.set(0~1, 밝기 0~1), h.stop()
  loop({ pan = 0, color = 0.5 } = {}) {
    if (!this.ready) return { set() {}, stop() {} };
    const ac = this.ac;
    const out = this._out(pan, 0.3);
    const src = ac.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.value = 400 + color * 2400;
    const g = ac.createGain(); g.gain.value = 0.0001;
    src.connect(bp).connect(g).connect(out); src.start();
    return {
      set(level, c = color) {
        const t = ac.currentTime;
        g.gain.setTargetAtTime(Math.max(0.0001, level * 0.25), t, 0.05);
        bp.frequency.setTargetAtTime(400 + c * 2400, t, 0.08);
      },
      stop() { const t = ac.currentTime; g.gain.setTargetAtTime(0.0001, t, 0.08); src.stop(t + 0.5); },
    };
  }

  // 배경 음악(패드 + 곡의 악기들). 모듈 setup에서 S.sound.pad(true)
  pad(on = true) {
    this.padOn = on;
    if (on && this.ready && !this.padNodes) this._startPad();
    if (!on && this.padNodes) { this._fadeVoice(this.padNodes, 0.4); this.padNodes = null; }
  }

  // 곡을 바꾼다. 소리가 아직 안 풀렸으면 번호만 기억했다가 풀릴 때 그 곡으로 시작한다.
  // 새 곡은 첫 화음부터, 옛 패드는 1.5초쯤에 걸쳐 사라지고 새 패드가 올라온다.
  setTrack(i) {
    i = mod(Math.floor(i) || 0, TRACKS.length);
    if (i === this.track) return;
    this.track = i;
    if (!this.padNodes || !this.ac) return;
    this._fadeVoice(this.padNodes, 0.5);
    this._restartClock();
    this.padNodes = this._padVoice(0.6);
  }

  _restartClock() { this.trackStart = this.now + 0.05; this.padChord = -1; }

  _startPad() {
    this._restartClock();
    this.padNodes = this._padVoice(1.2);
    if (!this.ticking) { this.ticking = true; this._padTick(); }
  }

  _padVoice(rise) {
    const ac = this.ac, T = TRACKS[this.track], ch = T.chords[0];
    const g = ac.createGain(); g.gain.value = 0.0001;
    const oscs = [], mods = [];
    const lfo = (hz, depth, param) => {
      const o = ac.createOscillator(); o.frequency.value = hz;
      const d = ac.createGain(); d.gain.value = depth; o.connect(d).connect(param); o.start(); mods.push(o); return d;
    };
    let tail = g;
    if (T.amp) { const a = ac.createGain(); a.gain.value = 1; tail.connect(a); lfo(T.amp[0], T.amp[1], a.gain); tail = a; }
    if (T.pan && ac.createStereoPanner) { const pn = ac.createStereoPanner(); tail.connect(pn); lfo(T.pan[0], T.pan[1], pn.pan); tail = pn; }
    tail.connect(this._out(0, T.send ?? 0.6, this.music));
    for (const L of T.layers) {
      // 오실레이터 → 거르개(lp) → 모음 거르개(formants) → g
      let into = g;
      if (L.formants) {
        const inp = ac.createGain();
        for (const [f, q, a] of L.formants) {
          const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
          const fg = ac.createGain(); fg.gain.value = a; inp.connect(bp).connect(fg).connect(into);
        }
        into = inp;
      }
      if (L.lp) {
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = L.lp;
        if (L.q) lp.Q.value = L.q;
        lp.connect(into); into = lp;
        if (L.lfo) lfo(L.lfo[0], L.lfo[1], lp.frequency);
      }
      let vib = null;
      if (L.vib) { const o = ac.createOscillator(); o.frequency.value = L.vib[0]; vib = ac.createGain(); vib.gain.value = L.vib[1]; o.connect(vib); o.start(); mods.push(o); }
      const uni = L.uni || 1;
      (L.tones || PAD_TONES).forEach((tn, i) => {
        for (let u = 0; u < uni; u++) {
          const o = ac.createOscillator(); o.type = L.wave; o.frequency.value = padHz(ch, tn);
          if (L.detune) o.detune.value = (uni > 1 ? (u ? 1 : -1) : (i % 2 ? 1 : -1)) * L.detune;
          if (vib) vib.connect(o.detune);
          const og = ac.createGain(); og.gain.value = L.gain / uni; o.connect(og).connect(into); o.start();
          oscs.push({ o, tn });
        }
      });
    }
    g.gain.setTargetAtTime(T.gain, ac.currentTime, rise);
    return { g, oscs, mods };
  }

  _fadeVoice(v, tc) {
    const t = this.now;
    v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0.0001, t, tc);
    for (const o of [...v.oscs.map((x) => x.o), ...v.mods]) o.stop(t + tc * 6);
  }

  // 0.1초마다: 화음이 바뀌면 패드 음을 옮긴다.
  // (이름을 _tick으로 하면 효과음 'tick'의 _tick을 덮어써서, play('tick')이 소리 대신 이 반복을 하나 더 띄웠다 — 1.3.0 개발 중 버그)
  _padTick() {
    if (!this.padOn || !this.padNodes || !this.ac) { this.ticking = false; return; }
    if (this.ready) {
      const T = TRACKS[this.track], ci = this.chordIndex();
      if (ci !== this.padChord) {
        this.padChord = ci;
        for (const { o, tn } of this.padNodes.oscs) o.frequency.setTargetAtTime(padHz(T.chords[ci], tn), this.now, T.glide ?? 0.25);
      }
    }
    setTimeout(() => this._padTick(), 100);
  }
}
