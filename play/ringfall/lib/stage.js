// Motion Lab 무대: 캔버스·화면 맞춤·반복 그리기·터치·자동 시연(유령 손가락)·정지 화면·무작위 씨앗.
//
// 모듈(motions/<id>.js)이 export default 하는 객체:
//   meta: { title, name, desc, data, game }      // 목록·화면 위 설명
//   setup(S)            처음 한 번(그리고 화면 크기가 바뀌면 resize(S))
//   update(S, dt)       상태 진행(dt 초). 시간은 S.t, 무작위는 S.rand()/S.R(a,b)만 씀
//   draw(S, ctx)        배경까지 화면 전체를 그림(ctx는 stage 좌표, CSS px)
//   down/move/up(S, p)  p = { x, y, id, ghost }  (ghost=true면 자동 시연 손가락)
//   demo: { length: 초, events: [ {at, tap|hold|drag, dur} ... ] }  // 위치는 [0~1, 0~1] 또는 'auto'
//   demoPick(S, ev)     'auto' 위치를 고름 → [x,y] (tap/hold) 또는 [[x,y],...] (drag)
//
// URL 옵션: m=모듈, embed=1(틀 없이), mute=1, demo=0, seed=n, t=초(그 순간에서 멈춘 한 장 — 확인용), hud=1(fps)

import { Sound } from './sound.js';

export const PHONE_W = 390, PHONE_H = 844;

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const APPROACH = 0.42; // 유령 손가락이 다음 위치로 옮겨 가는 시간(demoPick에서 움직이는 목표의 위치 예측에 씀)

class Ghost {
  constructor(S, demo) {
    this.S = S;
    this.events = (demo?.events || []).slice().sort((a, b) => a.at - b.at);
    this.len = demo?.length || 10;
    this.time = 0; this.idx = 0; this.loop = 0;
    this.x = S.w * 0.5; this.y = S.h * 0.86;
    this.fromX = this.x; this.fromY = this.y;
    this.active = null; this.pending = null;
    this.alpha = 0; this.press = 0; this.idle = 0;
  }
  _pt(v) { return [v[0] * this.S.w, v[1] * this.S.h]; }
  _resolve(ev) {
    const S = this.S;
    const kind = ev.drag ? 'drag' : ev.hold ? 'hold' : 'tap';
    const spec = ev[kind];
    let pos = spec === 'auto' || spec === true ? (S.mod.demoPick ? S.mod.demoPick(S, ev) : null) : null;
    if (!pos) {
      if (kind === 'drag') pos = (Array.isArray(spec) ? spec : [[0.2, 0.6], [0.8, 0.4]]).map((v) => this._pt(v));
      else pos = this._pt(Array.isArray(spec) ? spec : [0.5, 0.5]);
    }
    const path = kind === 'drag' ? pos : [pos];
    const dur = ev.dur ?? (kind === 'tap' ? 0.1 : kind === 'hold' ? 1 : 0.8);
    return { kind, path, dur, at: ev.at };
  }
  _along(path, u) {
    if (path.length === 1) return path[0];
    const seg = [];
    let total = 0;
    for (let i = 1; i < path.length; i++) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(d); total += d; }
    let want = u * total;
    for (let i = 0; i < seg.length; i++) {
      if (want <= seg[i] || i === seg.length - 1) {
        const k = seg[i] > 0 ? Math.min(1, want / seg[i]) : 1;
        return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
      }
      want -= seg[i];
    }
    return path[path.length - 1];
  }
  update(dt) {
    const S = this.S, mod = S.mod;
    this.time += dt;
    if (this.active) {
      const g = this.active;
      const u = Math.min(1, (this.time - g.at) / g.dur);
      const e = g.kind === 'drag' ? (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2) : u;
      const [x, y] = this._along(g.path, e);
      this.x = x; this.y = y;
      if (g.kind !== 'tap') mod.move?.(S, { x, y, id: 'ghost', ghost: true });
      if (u >= 1) {
        mod.up?.(S, { x, y, id: 'ghost', ghost: true });
        this.active = null;
        this.fromX = x; this.fromY = y;
      }
    } else {
      if (this.idx >= this.events.length && this.time >= this.len) {
        this.time -= this.len; this.idx = 0; this.loop++;
      }
      const ev = this.events[this.idx];
      if (ev) {
        if (!this.pending && this.time >= ev.at - APPROACH) {
          this.pending = this._resolve(ev);
          this.fromX = this.x; this.fromY = this.y;
        }
        if (this.pending) {
          const u = Math.min(1, Math.max(0, (this.time - (ev.at - APPROACH)) / APPROACH));
          const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
          const [tx, ty] = this.pending.path[0];
          this.x = this.fromX + (tx - this.fromX) * e;
          this.y = this.fromY + (ty - this.fromY) * e;
          if (this.time >= ev.at) {
            this.active = this.pending; this.pending = null; this.idx++;
            this.x = tx; this.y = ty;
            mod.down?.(S, { x: tx, y: ty, id: 'ghost', ghost: true });
          }
        }
      }
    }
    const busy = this.active || this.pending;
    this.idle = busy ? 0 : this.idle + dt;
    const wantA = this.idle < 0.6 ? 1 : 0;
    this.alpha += (wantA - this.alpha) * Math.min(1, dt * 6);
    const wantP = this.active ? 1 : 0;
    this.press += (wantP - this.press) * Math.min(1, dt * 18);
  }
  cancel() {
    if (this.active) this.S.mod.up?.(this.S, { x: this.x, y: this.y, id: 'ghost', ghost: true });
    this.active = null; this.pending = null;
  }
  draw(ctx) {
    if (this.alpha < 0.02) return;
    const s = this.S.s;
    const r = (24 - 5 * this.press) * s;
    ctx.save();
    ctx.globalAlpha = this.alpha * 0.9;
    ctx.fillStyle = `rgba(255,255,255,${0.16 + 0.14 * this.press})`;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

export async function start(mod) {
  const P = new URLSearchParams(location.search);
  const freezeAt = P.has('t') ? Math.max(0, parseFloat(P.get('t'))) : null;
  const embed = P.get('embed') === '1';
  const canvas = document.getElementById('stage');
  const S = {
    mod, params: P, embed, canvas,
    ctx: canvas.getContext('2d', { alpha: false }),
    w: PHONE_W, h: PHONE_H, s: 1, dpr: 1,
    t: 0, frame: 0, fps: 60,
    rand: rng(parseInt(P.get('seed') || '7', 10)),
    sound: new Sound({ muted: P.get('mute') === '1' || freezeAt !== null || embed }),
  };
  S.R = (a = 0, b = 1) => a + (b - a) * S.rand();
  // 진동: iOS 앱(WKWebView)에서는 Swift가 받아 냄. 웹에서는 아무 일 없음.
  // style: light | medium | heavy | soft | rigid | success | warning | error | select
  S.hapticOn = true; // 설정에서 끌 수 있다(lib/game.js)
  S.haptic = (style = 'light') => {
    if (!S.hapticOn) return;
    try { window.webkit?.messageHandlers?.haptic?.postMessage(String(style)); } catch (_) {}
  };
  // 움직임 줄이기(기기 설정): 화면 흔들림 같은 큰 움직임을 뺀다.
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  S.calm = !!calm?.matches || P.get('calm') === '1';
  calm?.addEventListener?.('change', e => { S.calm = e.matches; });
  window.__motion = S;
  // 안전 영역(노치·홈 막대). 폰 전체 화면일 때만 0보다 큼. 게임 틀(lib/game.js)이 점수 위치에 씀
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
  document.body.appendChild(probe);

  const fit = () => {
    const cw = canvas.clientWidth || PHONE_W, ch = canvas.clientHeight || PHONE_H;
    // 폰이 뜨거우면(window.__thermal 2 이상, iOS 앱이 알려 줌) 칠할 화소를 줄인다: 2배 → 1.5배(화소 수 약 56%).
    const dpr = Math.min(embed ? 1 : (+window.__thermal >= 2 ? 1.5 : 2), window.devicePixelRatio || 1);
    const changed = cw !== S.w || ch !== S.h || dpr !== S.dpr;
    S.w = cw; S.h = ch; S.dpr = dpr; S.s = Math.min(cw / PHONE_W, ch / PHONE_H * 1.0);
    const cs = getComputedStyle(probe);
    S.insetTop = parseFloat(cs.paddingTop) || 0; S.insetBottom = parseFloat(cs.paddingBottom) || 0;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    return changed;
  };
  fit();
  mod.setup?.(S);
  const ghost = new Ghost(S, P.get('demo') === '0' ? null : mod.demo);
  S.ghost = ghost;
  const hasDemo = !!(mod.demo && mod.demo.events && mod.demo.events.length);
  let demoOn = P.get('demo') !== '0' && hasDemo;
  let lastUser = -1e9;

  const frame = (dt) => {
    S.t += dt; S.frame++;
    if (demoOn) ghost.update(dt);
    else if (hasDemo && !embed && S.t - lastUser > 7) { demoOn = true; ghost.idle = 0; }
    mod.update?.(S, dt);
  };
  const paint = () => {
    const ctx = S.ctx;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    mod.draw(S, ctx);
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    if (demoOn) ghost.draw(ctx);
    if (P.get('hud') === '1') {
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = `${12 * S.s}px -apple-system, sans-serif`;
      ctx.textAlign = 'right'; // 왼쪽 위는 게임 화면의 닫기 버튼 자리
      ctx.fillText(`${S.fps.toFixed(0)} fps`, S.w - 12 * S.s, Math.max(S.insetTop || 0, 0) + 22 * S.s);
      ctx.textAlign = 'left';
    }
  };

  window.addEventListener('error', (e) => { document.documentElement.dataset.error = String(e.message || e); });

  if (freezeAt !== null) {
    const steps = Math.round(freezeAt * 60);
    for (let i = 0; i < steps; i++) frame(1 / 60);
    paint();
    document.documentElement.dataset.ready = '1';
    return S;
  }

  // 터치(마우스·펜 포함)
  const toStage = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (S.w / r.width), y: (e.clientY - r.top) * (S.h / r.height), id: e.pointerId, ghost: false };
  };
  const live = new Set();
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    S.sound.unlock();
    if (demoOn) { ghost.cancel(); demoOn = false; }
    lastUser = S.t;
    live.add(e.pointerId);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    mod.down?.(S, toStage(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!live.has(e.pointerId)) return;
    lastUser = S.t;
    mod.move?.(S, toStage(e));
  });
  const end = (e) => {
    if (!live.has(e.pointerId)) return;
    live.delete(e.pointerId);
    lastUser = S.t;
    mod.up?.(S, toStage(e));
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  new ResizeObserver(() => { if (fit()) mod.resize?.(S); }).observe(canvas);
  window.addEventListener('thermal', () => { if (fit()) mod.resize?.(S); }); // 발열 상태가 바뀌면 화소 배율을 다시 맞춘다.

  let last = performance.now();
  let acc = 0, n = 0, skip = false;
  const loop = (now) => {
    // 정지 화면에서는 한 프레임씩 건너뛰어 발열을 줄인다(S.slow는 게임 틀이 켠다).
    if (S.slow && (skip = !skip)) { requestAnimationFrame(loop); return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    acc += dt; n++;
    if (acc > 0.5) { S.fps = n / acc; acc = 0; n = 0; }
    frame(dt);
    paint();
    requestAnimationFrame(loop);
  };
  document.documentElement.dataset.ready = '1';
  requestAnimationFrame((now) => { last = now; requestAnimationFrame(loop); });
  return S;
}
