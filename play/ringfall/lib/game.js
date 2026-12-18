// Motion Lab 게임 틀: 시작 화면 → 플레이 → 게임 오버 → 탭해서 다시. 점수·최고 기록·떠오르는 점수 글자·일시정지.
//
// 게임 모듈(web/games/<id>.js)은 모션 모듈 형식(lib/stage.js)에 아래를 더한다:
//   meta: { title, name, howto(조작 한 줄), ui: { text, sub, shade, glow } }   // 밝은 바탕이면 ui로 글자색을 어둡게
//   start(S)        새 판 상태를 전부 새로 만든다. 처음 화면을 그리려고 시작 화면에서도 한 번 불린다.
//   update(S, dt)   항상 불린다(배경이 살아 있게). 위험 요소·점수는 S.game.state === 'play'일 때만 진행한다.
//   down/move/up    S.game.state === 'play'일 때만 들어온다(시작·다시 하기 탭은 틀이 먹는다).
//   onEnd(S)        (선택) 게임 오버 순간 연출
//   drawReady(S, ctx, G)  (선택) 시작(메인) 화면을 모듈이 직접 그린다. 없으면 틀의 기본 글자
//   readyDown(S, p)       (선택) 메인 화면을 누른 자리를 모듈이 먼저 본다. true를 돌려주면 판을 시작하지 않는다(상점 등)
//   revive(S)             (선택) 있으면 게임 오버 화면에 '광고 보고 이어하기'가 한 판에 한 번 뜬다. 보상을 받으면 불린다
//   onLeave(S)            (선택) 일시정지 메뉴에서 메인으로 나갈 때
// 광고: 앱은 window.webkit.messageHandlers.rewardedAd 로 요청을 받고 window.__adResult(true|false)로 답한다.
//   웹에서는 game.html?ads=test 일 때만 단추가 보이고 바로 보상을 준다(흐름 확인용).
//   key(S, name, down)  (선택) 웹 키보드. name은 'left'|'right'|'up'|'down', 포커스를 잃으면 null
// 모듈이 쓰는 것:
//   S.game.add(n, x, y, color)   점수 더하기, x·y에서 +n 글자가 떠오름(x가 false면 글자 없이 점수만)
//   meta.unit                    (선택) 점수 뒤에 붙는 단위 글자(예: '겹')
//   S.game.end(reason)           게임 오버. reason은 한국어 한 줄(예: '방울 세 개를 놓쳤어요')
//   S.game.state / score / best / elapsed(이번 판 경과 초)
//   S.game.home()                판을 접고 메인 화면으로(일시정지 메뉴의 '메인으로'). 그때까지의 점수는 최고 기록에 반영
//   S.haptic(style)              lib/stage.js 참고
// 확인용: game.html?bot=1 이면 바로 플레이 상태로 시작하고 모듈의 demo(유령 손가락)가 대신 조작한다.
//   정지 화면(&t=초)과 같이 쓰면 플레이 중·게임 오버 장면을 결정적으로 찍을 수 있다.

import { start } from './stage.js';
import { tr } from './i18n.js';
import * as icon from './icons.js';
import { VERSION } from './version.js';

const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Rounded", "Apple SD Gothic Neo", system-ui, sans-serif';

// bestId: 최고 기록 저장 이름. 점수 계산이 바뀌면 바꿔서 예전 기록과 섞이지 않게 한다(저장된 판 이름은 id 그대로).
export function startGame(mod, id, bestId = id) {
  const key = `motionlab.best.${bestId}`;
  let stored = 0;
  try { stored = +(localStorage.getItem(key) || 0); } catch (_) {}
  // 설정(효과음·진동·모노톤)과 진행 중인 판. 예전 설정에는 모노톤이 없으므로 기본은 끔.
  const SET_KEY = 'motionlab.settings', RUN_KEY = `motionlab.run.${id}`;
  const settings = { sound: true, haptic: true, monochrome: false };
  try { const o = JSON.parse(localStorage.getItem(SET_KEY) || 'null'); if (o && o.v === 1) { settings.sound = o.sound !== false; settings.haptic = o.haptic !== false; settings.monochrome = o.monochrome === true; } } catch (_) {}
  let forcedMute = false; // 주소 옵션으로 소리를 끈 화면(미리보기)은 설정이 소리를 켜지 않는다.
  const applySettings = (S) => {
    S.hapticOn = settings.haptic; if (!forcedMute) S.sound.setMuted?.(!settings.sound);
    // 완성된 화면에 한 번 적용해 배경·스킨·관통·UI까지 같은 흑백으로 보이게 한다.
    document.documentElement.classList.toggle('monochrome', settings.monochrome);
  };
  const G = {
    settings, menu: null, arm: null, press: null,
    setSetting(k, on) {
      settings[k] = !!on;
      try { localStorage.setItem(SET_KEY, JSON.stringify({ v: 1, ...settings })); } catch (_) {}
      if (this.S) applySettings(this.S);
    },
    // 단추 누름: 누른 자리의 단추가 내려앉았다가 튕겨 돌아온다. 그리기에서 pressK(자리)만큼 줄여 그린다.
    pressK(b) {
      const p = this.press, S = this.S;
      if (!p || !S || S.calm || Math.abs(p.x - b.x) > b.w / 2 || Math.abs(p.y - b.y) > b.h / 2) return 1;
      const age = S.t - p.t;
      return age > .6 ? 1 : 1 - .1 * Math.exp(-age * 11) * Math.cos(age * 20);
    },
    tap(strong) { const S = this.S; if (!S) return; S.sound.play?.('pluck', { tone: strong ? 12 : 9, gain: .16 }); S.haptic(strong ? 'medium' : 'select'); },
    // 한 번 더 눌러야 하는 행동(판 포기·구매): 처음 누르면 2.5초 동안 확인 상태가 되고, 그 안에 다시 누르면 true.
    confirm(what) {
      const S = this.S, now = S ? S.t : 0;
      if (this.arm && this.arm.what === what && now < this.arm.until) { this.arm = null; return true; }
      this.arm = { what, until: now + 2.5 }; return false;
    },
    armed(what) { return !!this.arm && this.arm.what === what && (this.S ? this.S.t : 0) < this.arm.until; },
    // 진행 중인 판: 정지·뒤로 가기 때와 몇 초마다 저장하고, 앱을 다시 켜면 정지 화면에서 이어진다.
    saveRun() {
      if (this.state !== 'play' || !mod.snapshot || !this.S) return;
      try { const data = mod.snapshot(this.S); if (data) localStorage.setItem(RUN_KEY, JSON.stringify({ v: 1, score: this.score, revived: this.revived, data })); } catch (_) {}
    },
    clearRun() { try { localStorage.removeItem(RUN_KEY); } catch (_) {} },
    state: 'ready', score: 0, best: stored, newBest: false, reason: '',
    revived: false, doubled: false, adBusy: false, overAt: 0, startAt: 0, round: 0, paused: false, floats: [], ui: null, S: null,
    get elapsed() { return this.state === 'play' && this.S ? this.S.t - this.startAt : 0; },
    add(n, x, y, color) {
      if (this.state !== 'play') return;
      this.score += n;
      if (x === false) return;
      const S = this.S;
      this.floats.push({ text: (n >= 0 ? '+' : '') + n, x: x ?? S.w / 2, y: y ?? S.h * 0.3, age: 0, color });
      if (this.floats.length > 24) this.floats.shift();
    },
    home() {
      const S = this.S;
      this.clearRun(); this.arm = null;
      mod.onLeave?.(S);
      if (this.state === 'play' && this.score > this.best) {
        this.best = this.score;
        try { localStorage.setItem(key, String(this.best)); } catch (_) {}
      }
      this.state = 'ready'; this.paused = false; this.floats = []; this.newBest = false;
      mod.start?.(S);
    },
    end(reason = '') {
      if (this.state !== 'play') return;
      const S = this.S;
      this.state = 'over'; this.reason = reason; this.overAt = S.t; this.clearRun();
      if (this.score > this.best) {
        this.best = this.score; this.newBest = this.score > 0;
        try { localStorage.setItem(key, String(this.best)); } catch (_) {}
      }
      S.haptic('error');
      mod.onEnd?.(S);
    },
  };

  const begin = (S) => {
    G.state = 'play'; G.score = 0; G.revived = false; G.doubled = false; G.adBusy = false; G.newBest = false; G.reason = ''; G.floats = []; G.round++;
    G.startAt = S.t;
    mod.start?.(S);
    S.haptic('light');
  };

  const pauseAndSave = () => {
    if (G.state === 'play') { G.paused = true; G.saveRun(); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAndSave(); });
  window.addEventListener('ringfall:pause', pauseAndSave); // Android Activity가 뒤로 갈 때도 저장·정지

  // 웹 키보드: 방향키·Enter·Space는 탭처럼 시작·계속·다시 하기. 플레이 중 방향키는 모듈의 key(S, 이름, 눌림)로 넘긴다.
  // 떼는 쪽은 상태와 상관없이 넘겨서 모듈에 눌린 키가 남지 않게 한다. 창이 포커스를 잃으면 key(S, null, false).
  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', ' ': 'ok' };
  window.addEventListener('keydown', (e) => {
    const name = KEYS[e.key], S = G.S;
    if (!name || !S || e.metaKey || e.ctrlKey || e.altKey) return;
    if (name === 'ok' && e.target?.closest?.('button, a, input, textarea, select')) return; // 버튼 위의 Enter·Space는 버튼 것
    e.preventDefault();
    if (e.repeat) return;
    S.sound.unlock?.();
    if (G.paused) { G.paused = false; return; }
    if (G.state === 'ready') { begin(S); return; }
    if (G.state === 'over') { if (S.t - G.overAt > 0.8) begin(S); return; }
    if (name !== 'ok') mod.key?.(S, name, true);
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYS[e.key];
    if (name && name !== 'ok' && G.S) mod.key?.(G.S, name, false);
  });
  window.addEventListener('blur', () => { if (G.S) mod.key?.(G.S, null, false); });

  const bot = new URLSearchParams(location.search).get('bot') === '1';
  let wasPaused = false, saveT = 0;
  const proxy = {
    meta: mod.meta,
    demo: bot ? mod.demo || null : null,
    demoPick: mod.demoPick ? (S, ev) => mod.demoPick(S, ev) : undefined,
    setup(S) {
      G.S = S; S.game = G;
      const ui = mod.meta?.ui || {};
      G.ui = {
        text: ui.text || '#ffffff', sub: ui.sub || 'rgba(255,255,255,0.72)',
        shade: ui.shade || 'rgba(0,0,0,0.42)', glow: ui.glow || 'rgba(0,0,0,0.45)',
      };
      forcedMute = !!S.sound.muted; applySettings(S);
      mod.setup?.(S);
      mod.start?.(S);
      if (bot) begin(S);
      else if (!S.embed && !S.params?.has('t')) { // 하던 판이 남아 있으면 정지 화면에서 이어 간다.
        try {
          const o = JSON.parse(localStorage.getItem(RUN_KEY) || 'null');
          if (o && o.v === 1 && o.data && mod.restore) {
            G.state = 'play'; G.round++; G.startAt = S.t; G.floats = [];
            mod.start?.(S);
            if (mod.restore(S, o.data) !== true) throw new Error('bad run');
            G.score = Math.max(0, Math.floor(+o.score || 0)); G.revived = !!o.revived; G.paused = true;
          }
        } catch (_) { G.clearRun(); G.state = 'ready'; G.paused = false; G.score = 0; mod.start?.(S); }
      }
    },
    resize(S) { mod.resize?.(S); },
    update(S, dt) {
      S.slow = G.paused || !!G.menu; // 정지·설정 화면은 프레임을 절반으로
      if (G.paused !== wasPaused) { wasPaused = G.paused; if (G.paused) G.saveRun(); }
      if (G.arm && S.t >= G.arm.until) G.arm = null;
      if (G.paused) { mod.update?.(S, dt); return; }
      if (G.state === 'play' && (saveT += dt) > 3) { saveT = 0; G.saveRun(); }
      mod.update?.(S, dt);
      for (const f of G.floats) f.age += dt;
      if (G.floats.length && G.floats[0].age > 0.9) G.floats = G.floats.filter((f) => f.age < 0.9);
    },
    draw(S, ctx) {
      mod.draw(S, ctx);
      drawHud(S, ctx, G, mod.meta || {}, mod);
    },
    down(S, p) {
      G.press = { x: p.x, y: p.y, t: S.t };
      const hit = (b) => Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2;
      if (G.menu === 'settings') {
        const B = settingsSpots(S);
        if (hit(B.sound)) { G.setSetting('sound', !settings.sound); if (settings.sound) S.sound.unlock?.(); G.tap(); }
        else if (hit(B.haptic)) { G.setSetting('haptic', !settings.haptic); G.tap(); }
        else if (hit(B.monochrome)) { G.setSetting('monochrome', !settings.monochrome); G.tap(); }
        else if (hit(B.feedback)) { G.tap(); openNative('openFeedback', () => { noteUntil = S.t + 2.5; }); }
        else if (hit(B.rate) && hasRate()) { G.tap(); openNative('openRate'); }
        else if (hit(B.privacy)) { G.tap(); openPrivacy(); }
        else if (adPrivacyShown && hit(B.adPrivacy)) { G.tap(); openNativeMsg('adPrivacy', 'open'); }
        else if (hit(B.close)) { G.menu = null; G.tap(); }
        return;
      }
      if (G.paused) { // 일시정지 메뉴: '메인으로'는 한 번 더 눌러야 나간다. 단추 밖의 자리는 계속
        const B = pauseButtons(S);
        if (hit(B.home)) { if (G.confirm('home')) { G.tap(true); G.paused = false; G.home(); } else G.tap(); }
        else if (hit(B.sound)) { G.setSetting('sound', !settings.sound); if (settings.sound) S.sound.unlock?.(); G.tap(); }
        else if (hit(B.haptic)) { G.setSetting('haptic', !settings.haptic); G.tap(); }
        else { G.arm = null; G.paused = false; G.tap(); }
        return;
      }
      if (G.state === 'ready') { if (mod.readyDown?.(S, p) !== true) { G.tap(true); begin(S); } return; }
      if (G.state === 'over') {
        if (G.adBusy) return;
        const pr = adPair(G, mod, S), b = reviveButton(S, pr);
        if (canRevive(G, mod) && Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2) {
          G.adBusy = true;
          requestAd((ok) => {
            G.adBusy = false;
            if (!ok || G.state !== 'over') return;
            G.revived = true; G.state = 'play'; G.newBest = false; G.reason = '';
            mod.revive(S);
          });
          return;
        }
        const d = doubleButton(S, pr);
        if (canDouble(G, mod, S) && Math.abs(p.x - d.x) <= d.w / 2 && Math.abs(p.y - d.y) <= d.h / 2) {
          G.adBusy = true;
          requestAd((ok) => {
            G.adBusy = false;
            if (!ok || G.state !== 'over' || G.doubled) return;
            G.doubled = true; mod.doubleReward(S); G.tap(true);
          }, 'double');
          return;
        }
        if (S.t - G.overAt > 0.8) { G.tap(); begin(S); }
        return;
      }
      mod.down?.(S, p);
    },
    move(S, p) { if (G.state === 'play' && !G.paused) mod.move?.(S, p); },
    up(S, p) { if (G.state === 'play' && !G.paused) mod.up?.(S, p); },
  };
  return start(proxy);
}

function text(ctx, str, x, y, size, weight, color, glow, s) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.shadowColor = glow; ctx.shadowBlur = 10 * s; ctx.shadowOffsetY = 1 * s;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}

function drawHud(S, ctx, G, meta, mod) {
  const { w, h, s } = S;
  const ui = G.ui, unit = meta.unit || '';
  const top = Math.max(S.insetTop || 0, 44 * s);
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';

  // 떠오르는 점수 글자
  for (const f of G.floats) {
    const u = f.age / 0.9;
    ctx.globalAlpha = Math.max(0, 1 - u * u);
    text(ctx, f.text, f.x, f.y - 46 * s * (1 - Math.pow(1 - u, 3)), 20 * s, 800, f.color || ui.text, ui.glow, s);
  }
  ctx.globalAlpha = 1;

  if (G.state === 'play') {
    text(ctx, G.score + unit, w / 2, top + 44 * s, 46 * s, 800, ui.text, ui.glow, s);
    text(ctx, `BEST ${G.best}${unit}`, w / 2, top + 66 * s, 12 * s, 600, ui.sub, ui.glow, s);
  }

  const overlay = (alpha) => { ctx.globalAlpha = alpha; ctx.fillStyle = ui.shade; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; };
  const blink = 0.55 + 0.45 * Math.sin(S.t * 4);

  if (G.state === 'ready' && mod?.drawReady) {
    overlay(1);
    ctx.save(); mod.drawReady(S, ctx, G); ctx.restore();
  } else if (G.state === 'ready') {
    overlay(1);
    text(ctx, meta.title || '', w / 2, h * 0.36, 40 * s, 800, ui.text, ui.glow, s);
    if (meta.name) text(ctx, meta.name, w / 2, h * 0.36 + 28 * s, 15 * s, 600, ui.sub, ui.glow, s);
    if (meta.howto) wrap(ctx, meta.howto, w / 2, h * 0.36 + 70 * s, w * 0.8, 20 * s, 15 * s, 500, ui.text, ui.glow, s);
    if (G.best > 0) text(ctx, `BEST ${G.best}${unit}`, w / 2, h * 0.66, 14 * s, 700, ui.sub, ui.glow, s);
    ctx.globalAlpha = blink;
    text(ctx, tr('tapStart'), w / 2, h * 0.72, 17 * s, 700, ui.text, ui.glow, s);
    ctx.globalAlpha = 1;
  }

  if (G.state === 'over') {
    const u = Math.min(1, (S.t - G.overAt) / 0.35);
    overlay(u);
    ctx.globalAlpha = u;
    if (!unit) text(ctx, 'SCORE', w / 2, h * 0.33, 14 * s, 700, ui.sub, ui.glow, s);
    text(ctx, G.score + unit, w / 2, h * 0.33 + 64 * s, 72 * s, 800, ui.text, ui.glow, s);
    text(ctx, G.newBest ? 'NEW BEST' : `BEST ${G.best}${unit}`, w / 2, h * 0.33 + 96 * s, 15 * s, 800, G.newBest ? '#ffd166' : ui.sub, ui.glow, s);
    if (G.reason) wrap(ctx, G.reason, w / 2, h * 0.33 + 134 * s, w * 0.8, 20 * s, 15 * s, 500, ui.text, ui.glow, s);
    if (mod.doubleOffer && mod.doubleOffer(S) > 0 && adMode()) { // 이번 판에 번 재화(고리): 2배를 받으면 두 배로 바뀐다.
      ringNum(ctx, mod.doubleOffer(S) * (G.doubled ? 2 : 1), w / 2, h * 0.545, 20 * s, G.doubled ? '#ffd166' : ui.text, ui.glow, s, u);
    }
    const pair = adPair(G, mod, S);
    if (canRevive(G, mod)) {
      const b = reviveButton(S, pair);
      ctx.save(); ctx.textBaseline = 'middle'; ctx.globalAlpha = u * (G.adBusy ? .4 : 1);
      pressed(ctx, G, b);
      pill(ctx, b, 'rgba(255,255,255,0.92)', 'rgba(255,255,255,0)', s);
      icon.video(ctx, b.x - 29 * s, b.y, 26 * s, 'rgba(10,12,20,1)');
      ctx.strokeStyle = 'rgba(10,12,20,1)'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round'; // 생명이 하나 더 생긴다는 뜻의 +(하트에 붙여 한 덩어리로 읽힌다)
      ctx.beginPath(); ctx.moveTo(b.x + 4 * s, b.y); ctx.lineTo(b.x + 14 * s, b.y); ctx.moveTo(b.x + 9 * s, b.y - 5 * s); ctx.lineTo(b.x + 9 * s, b.y + 5 * s); ctx.stroke();
      icon.heart(ctx, b.x + 28 * s, b.y, 24 * s, 'rgba(10,12,20,1)', true);
      ctx.restore();
    }
    if (canDouble(G, mod, S)) {
      const b = doubleButton(S, pair);
      ctx.save(); ctx.textBaseline = 'middle'; ctx.globalAlpha = u * (G.adBusy ? .4 : 1);
      pressed(ctx, G, b);
      pill(ctx, b, 'rgba(255,255,255,0.92)', 'rgba(255,255,255,0)', s);
      icon.video(ctx, b.x - 38 * s, b.y, 26 * s, 'rgba(10,12,20,1)');
      ctx.restore();
      ringNum(ctx, '+' + mod.doubleOffer(S), b.x + 22 * s, b.y, 20 * s, 'rgba(10,12,20,1)', 'rgba(0,0,0,0)', s, u * (G.adBusy ? .4 : 1));
    }
    if (S.t - G.overAt > 0.8) {
      ctx.globalAlpha = blink;
      const rb = { x: w / 2, y: h * 0.72, w: 90 * s, h: 90 * s };
      ctx.save(); pressed(ctx, G, rb); icon.retry(ctx, rb.x, rb.y, 34 * s, ui.text); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  if (G.paused) {
    overlay(1);
    ctx.textBaseline = 'middle';
    const B = pauseButtons(S), sure = G.armed('home');
    ctx.save(); pressed(ctx, G, B.resume);
    pill(ctx, B.resume, 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0.75)', s);
    icon.play(ctx, B.resume.x + 2 * s, B.resume.y, 24 * s, ui.text); ctx.restore();
    ctx.save(); pressed(ctx, G, B.home); // 한 번 누르면 붉게 바뀌고, 다시 누르면 나간다.
    pill(ctx, B.home, sure ? 'rgba(255,70,84,0.9)' : 'rgba(255,255,255,0.04)', sure ? 'rgba(255,70,84,0)' : 'rgba(255,255,255,0.32)', s);
    icon.home(ctx, B.home.x - (sure ? 16 * s : 0), B.home.y, 24 * s, sure ? '#fff' : ui.sub);
    if (sure) icon.check(ctx, B.home.x + 18 * s, B.home.y, 22 * s, '#fff');
    ctx.restore();
    for (const [b, draw, on] of [[B.sound, icon.speaker, G.settings.sound], [B.haptic, icon.buzz, G.settings.haptic]]) {
      ctx.save(); pressed(ctx, G, b);
      icon.ring(ctx, b.x, b.y, 22 * s, 'rgba(255,255,255,.3)');
      draw(ctx, b.x, b.y, 24 * s, on ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.4)', on); ctx.restore();
    }
  }

  if (G.menu === 'settings') {
    askAdPrivacy();
    if (adPrivacyShown) { // 처리방침과 광고 개인정보 설정을 한 줄에 나란히 놓는다(세로로 늘리면 작은 화면에서 닫기 단추와 겹친다). 누름 판정도 이 자리를 쓴다.
      ctx.font = `600 ${13 * s}px ${FONT}`;
      const l1 = ctx.measureText(tr('privacyLink') + ' ›').width, l2 = ctx.measureText(tr('adPrivacy') + ' ›').width, gap = 28 * s, x0 = w / 2 - (l1 + gap + l2) / 2;
      pairLayout = { privacy: { x: x0 + l1 / 2, w: l1 + 12 * s }, adPrivacy: { x: x0 + l1 + gap + l2 / 2, w: l2 + 12 * s } };
    }
    const B = settingsSpots(S);
    ctx.fillStyle = 'rgba(4,6,12,1)'; ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = 'middle';
    icon.gear(ctx, w / 2, h * .12, 30 * s, '#fff');
    for (const [b, draw, on] of [[B.sound, icon.speaker, G.settings.sound], [B.haptic, icon.buzz, G.settings.haptic]]) {
      ctx.save(); pressed(ctx, G, b);
      draw(ctx, b.x - 66 * s, b.y, 34 * s, '#fff', on);
      icon.toggle(ctx, b.x + 52 * s, b.y, 30 * s, on, s); ctx.restore();
    }
    ctx.save(); pressed(ctx, G, B.monochrome);
    ctx.textAlign = 'left';
    text(ctx, tr('monochrome'), B.monochrome.x - 100 * s, B.monochrome.y, 17 * s, 600, '#fff', 'rgba(0,0,0,0)', s);
    icon.toggle(ctx, B.monochrome.x + 52 * s, B.monochrome.y, 30 * s, G.settings.monochrome, s); ctx.restore();
    text(ctx, tr('feedbackNote'), w / 2, B.feedback.y + 22 * s, 11 * s, 500, 'rgba(255,255,255,.5)', 'rgba(0,0,0,0)', s);
    if (hasRate()) text(ctx, tr('rateNote'), w / 2, B.rate.y + 22 * s, 11 * s, 500, 'rgba(255,255,255,.5)', 'rgba(0,0,0,0)', s);
    const py = B.privacy.y - 28 * s;
    if (S.t < noteUntil) text(ctx, tr('copied'), w / 2, py, 12 * s, 600, '#ffd166', 'rgba(0,0,0,0)', s); // 메일을 못 열어 주소를 복사했을 때 안내 줄을 잠깐 바꾼다
    else text(ctx, tr('privacy'), w / 2, py, 12 * s, 500, 'rgba(255,255,255,.6)', 'rgba(0,0,0,0)', s);
    for (const [b, key] of [[B.feedback, 'feedback'], [B.rate, 'rate'], [B.privacy, 'privacyLink'], [B.adPrivacy, 'adPrivacy']]) { // 앱 안 링크: 의견·평가·처리방침(심사 가이드 5.1.1(i))·광고 개인정보 설정(동의가 필요한 지역만)
      if (b === B.rate && !hasRate()) continue;
      if (b === B.adPrivacy && !adPrivacyShown) continue;
      ctx.save(); pressed(ctx, G, b);
      const label = tr(key) + ' ›';
      text(ctx, label, b.x, b.y, 13 * s, 600, 'rgba(255,255,255,.85)', 'rgba(0,0,0,0)', s);
      ctx.font = `600 ${13 * s}px ${FONT}`; const lw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(b.x - lw / 2, b.y + 9 * s, lw, 1 * s); ctx.restore();
    }
    text(ctx, `v${VERSION}`, w / 2, py + 56 * s, 12 * s, 600, 'rgba(255,255,255,.45)', 'rgba(0,0,0,0)', s);
    ctx.save(); pressed(ctx, G, B.close); icon.close(ctx, B.close.x, B.close.y, 22 * s, 'rgba(255,255,255,.6)'); ctx.restore();
  }
  ctx.restore();
}

// 광고 보고 이어하기: 한 판에 한 번, 광고를 틀 수 있을 때만.
const adMode = () => (globalThis.window?.webkit?.messageHandlers?.rewardedAd ? 'native'
  : /[?&]ads=test/.test(globalThis.location?.search || '') ? 'test' : null);
const canRevive = (G, mod) => !!mod.revive && !G.revived && G.state === 'over' && !!adMode();
// 이어하기와 2배가 함께 뜨면 나란히, 하나만 뜨면 가운데에 놓는다.
const adPair = (G, mod, S) => canRevive(G, mod) && canDouble(G, mod, S);
const reviveButton = (S, pair = false) => ({ x: S.w / 2 - (pair ? 78 : 0) * S.s, y: S.h * 0.6, w: (pair ? 146 : 150) * S.s, h: 52 * S.s });
// 재화 표시: 고리 + 수(가운데 정렬). 번 재화를 어디서나 같은 모양으로 보여 준다.
function ringNum(ctx, n, cx, y, sz, color, glow, s, alpha = 1) {
  const str = String(n); ctx.save(); ctx.textBaseline = 'middle'; ctx.font = `800 ${sz}px sans-serif`;
  const tw = ctx.measureText(str).width, r = sz * .48, gap = sz * .3, x0 = cx - (tw + r * 2 + gap) / 2;
  ctx.globalAlpha = alpha; icon.coin(ctx, x0 + r, y, sz * .98); ctx.restore();
  ctx.save(); ctx.globalAlpha = alpha; text(ctx, str, x0 + r * 2 + gap + tw / 2, y + 6 * s, sz, 800, color, glow, s); ctx.restore();
}
// 광고 보고 번 재화 2배: 판마다 한 번, 번 재화가 있을 때만(모듈이 doubleOffer로 번 수를 알려 준다).
const canDouble = (G, mod, S) => !!mod.doubleOffer && !G.doubled && G.state === 'over' && !!adMode() && mod.doubleOffer(S) > 0;
const doubleButton = (S, pair = false) => ({ x: S.w / 2 + (pair ? 78 : 0) * S.s, y: S.h * 0.6, w: (pair ? 146 : 150) * S.s, h: 52 * S.s });
function requestAd(done, kind = 'revive') {
  if (adMode() === 'native') {
    window.__adResult = (ok) => { window.__adResult = null; done(!!ok); };
    try { window.webkit.messageHandlers.rewardedAd.postMessage(kind); } catch (_) { window.__adResult = null; done(false); }
  } else setTimeout(() => done(true), 300);
}

// 일시정지 메뉴의 두 단추 자리(그리기와 누름 판정이 같이 쓴다).
function pauseButtons(S) {
  const { w, h, s } = S, y = h * 0.47 + 142 * s;
  return { resume: { x: w / 2, y: h * 0.47, w: 200 * s, h: 54 * s }, home: { x: w / 2, y: h * 0.47 + 70 * s, w: 200 * s, h: 50 * s },
    sound: { x: w / 2 - 38 * s, y, w: 60 * s, h: 52 * s }, haptic: { x: w / 2 + 38 * s, y, w: 60 * s, h: 52 * s } };
}
const settingsSpots = (S) => withPair({
  sound: { x: S.w / 2, y: S.h * .36, w: 280 * S.s, h: 68 * S.s }, haptic: { x: S.w / 2, y: S.h * .36 + 84 * S.s, w: 280 * S.s, h: 68 * S.s },
  monochrome: { x: S.w / 2, y: S.h * .36 + 168 * S.s, w: 280 * S.s, h: 68 * S.s },
  // 모노톤 줄(y+168) 아래로 한 줄씩: 링크 → 짧은 안내 → 링크 → 안내 → 개인정보 문구 → 처리방침 링크(+ 같은 줄에 광고 개인정보 설정) → 버전. 작은 화면에서도 겹치지 않게 모두 화면 배율 s로 잰다.
  feedback: { x: S.w / 2, y: S.h * .36 + 234 * S.s, w: 220 * S.s, h: 40 * S.s },
  rate: { x: S.w / 2, y: S.h * .36 + 288 * S.s, w: 220 * S.s, h: 40 * S.s },
  privacy: { x: S.w / 2, y: S.h * .36 + 380 * S.s, w: 200 * S.s, h: 40 * S.s },
  adPrivacy: { x: S.w / 2, y: S.h * .36 + 380 * S.s, w: 200 * S.s, h: 40 * S.s },
  close: { x: S.w / 2, y: S.h * .9, w: 160 * S.s, h: 56 * S.s },
});
let pairLayout = null;
function withPair(B) {
  if (adPrivacyShown && pairLayout) { Object.assign(B.privacy, pairLayout.privacy); Object.assign(B.adPrivacy, pairLayout.adPrivacy); }
  return B;
}
// 처리방침은 기기 브라우저로 연다(앱 웹뷰는 번들 밖으로 나가지 않는다). 주소는 네이티브 쪽에 고정돼 있다.
export const PRIVACY_URL = 'https://tinkerer0.github.io/ringfall/privacy.html';
// 광고 개인정보 설정: 유럽 등 동의가 필요한 지역에서만 보인다. 설정을 처음 열 때 앱에 한 번 묻는다(?adprivacy=1 이면 브라우저에서도 보임).
let adPrivacyShown = /[?&]adprivacy=1/.test(globalThis.location?.search || ''), adPrivacyAsked = false;
function askAdPrivacy() {
  if (adPrivacyAsked) return;
  adPrivacyAsked = true;
  if (!globalThis.window?.webkit?.messageHandlers?.adPrivacy) return;
  window.__adPrivacy = (on) => { adPrivacyShown = !!on; };
  openNativeMsg('adPrivacy', 'status');
}
function openNativeMsg(name, body) {
  const h = globalThis.window?.webkit?.messageHandlers?.[name];
  if (h) { try { h.postMessage(body); } catch (_) {} }
}
// 의견 보내기·평가하기는 네이티브가 연다(메일 작성 화면·App Store 리뷰 작성). 평가는 iOS 앱에서만 있다(Android는 스토어 출시 전).
let noteUntil = 0;
const hasRate = () => !!globalThis.window?.webkit?.messageHandlers?.openRate || /[?&]rate=1/.test(globalThis.location?.search || '');
function openNative(name, copied) {
  const h = globalThis.window?.webkit?.messageHandlers?.[name];
  window.__feedbackCopied = copied || null;
  if (h) { try { h.postMessage('open'); } catch (_) {} }
}
function openPrivacy() {
  const h = globalThis.window?.webkit?.messageHandlers?.openPrivacy;
  if (h) { try { h.postMessage('open'); } catch (_) {} return; }
  globalThis.open?.(PRIVACY_URL, '_blank', 'noopener');
}
// 누른 단추를 그 자리에서 줄여 그리도록 좌표를 바꾼다(ctx.save/restore 사이에서 쓴다).
export function pressed(ctx, G, b) { const k = G?.pressK?.(b) ?? 1; if (k !== 1) { ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.translate(-b.x, -b.y); } }

function pill(ctx, b, fill, stroke, s) {
  const r = b.h / 2;
  ctx.beginPath();
  ctx.arc(b.x - b.w / 2 + r, b.y, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(b.x + b.w / 2 - r, b.y, r, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = stroke; ctx.lineWidth = 1.4 * s; ctx.stroke();
}

// 긴 문장은 띄어쓰기 단위로 줄을 나눔(한 어절이 너무 길면 글자 단위). 세 줄까지
function wrap(ctx, str, x, y, maxW, lineH, size, weight, color, glow, s) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [];
  let cur = '';
  for (const word of str.split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (ctx.measureText(next).width <= maxW) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = '';
    for (const ch of word) {
      if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch;
    }
  }
  if (cur) lines.push(cur);
  lines.slice(0, 3).forEach((ln, i) => text(ctx, ln, x, y + i * lineH, size, weight, color, glow, s));
}
