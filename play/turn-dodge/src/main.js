import { AudioEngine } from './audio.js';
import { Board3D } from './board3d.js';
import { ACTIONS, CHARGE, ITEMS, DodgeSim, SPAWN, createSeededRng } from './sim.js';
import { loadSave, persistSave } from './storage.js';
import { DEFAULT_PALETTE, applyPalette, paletteByKey } from './palettes.js';
import { applyStrings, t } from './i18n.js';
import { ads } from './ads.js';
import { itemBotAction } from './bot.js';
import { Tutorial, tutorialVariant } from './tutorial.js';
import { ALL_KINDS, unlockedKinds, unlockProgress, newlyUnlocked, nextUnlock } from './unlocks.js';

const VERSION = '1.0.3'; // 스토어 버전(package.json version, tools/build-app.mjs가 같은지 검사). README의 v2.0.0은 그림체 재디자인 표시
// 테스트 빌드: 설정에 '테스트용' 칸이 보이고, 켜면 아이템이 모두 열린다(2026-11-23 Jinwoo). 출시 전에 false로
const TEST_BUILD = false;
const testMode = () => TEST_BUILD && save.settings.test;
// 심사 녹화용 빌드(AUTOPLAY=1 RELEASE=1 npm run app)만 true: 판 안에서 스스로 움직이고 몇 수 뒤 부딪혀 끝난다.
// 결과 창·광고·설정 단추는 녹화 봇이 누른다(새 판을 스스로 시작하지 않음). 광고는 Google 시험 단위 그대로
const AUTOPLAY = false;
const autoMode = () => AUTOPLAY || (TEST_BUILD && save.settings.auto);
const openKinds = () => (testMode() ? [...ALL_KINDS] : unlockedKinds(save.totalBroken));
const params = new URLSearchParams(location.search);
const isDev = params.has('dev');
// 효과 시안 비교용(design/fx-glass-2026-11-22): 저장하지 않고, 같은 순서로 아이템 10종을 차례로 써 보이는 자동 판
const labMode = params.get('lab') === 'fx';
const fxTint = params.get('fx') === 'stained' ? 'stained' : 'clear';
// 2026-11-26 Jinwoo: 이 게임은 타격감이 재미라 기기 '동작 줄이기'와 상관없이 연출(화면 멈춤·점수 구슬·팝업)을 켠다.
// 어지러울 수 있는 화면 흔들림·당김만 설정(save.settings.shake)으로 끈다
const reducedMotion = false;

const byId = (id) => document.getElementById(id);
const dom = {
  boot: byId('boot'), app: byId('app'), canvas: byId('game-canvas'),
  home: byId('screen-home'), game: byId('screen-game'),
  homeBrand: byId('home-brand'), homeActions: byId('home-actions'), homeBest: byId('home-best'), homeRun: byId('home-run'), homeUnlock: byId('home-unlock'),
  btnStart: byId('btn-start'), btnNew: byId('btn-new'), btnSettings: byId('btn-settings'),
  hud: byId('hud'), hudTurn: byId('hud-turn'), hudMult: byId('hud-mult'), hudMultBar: byId('hud-mult-bar'), hudBest: byId('hud-best'), hudCharge: byId('hud-charge'), burstPop: byId('burst-pop'), burstCount: byId('burst-count'), overTurns: byId('over-turns'), overUnlock: byId('over-unlock'), overNext: byId('over-next'), fxLayer: byId('fx-layer'), btnPause: byId('btn-pause'), hint: byId('hint'),
  overlayPause: byId('overlay-pause'), btnResume: byId('btn-resume'), btnPauseSettings: byId('btn-pause-settings'), btnHome: byId('btn-home'),
  overlayOver: byId('overlay-over'), overNew: byId('over-new'), overTurn: byId('over-turn'), overBest: byId('over-best'),
  btnContinue: byId('btn-continue'), btnDouble: byId('btn-double'), btnRestart: byId('btn-restart'), btnOverHome: byId('btn-over-home'),
  overlayHelp: byId('overlay-help'), btnHelpClose: byId('btn-help-close'),
  overlaySettings: byId('overlay-settings'), btnSettingsClose: byId('btn-settings-close'),
  setSfx: byId('set-sfx'), setMusic: byId('set-music'), setHaptics: byId('set-haptics'), setShake: byId('set-shake'), setTest: byId('set-test'), setAuto: byId('set-auto'), hapticsNote: byId('haptics-note'),
  btnHelp: byId('btn-help'), settingsBest: byId('settings-best'), btnClearBest: byId('btn-clear-best'), appVersion: byId('app-version'),
  overlayConfirm: byId('overlay-confirm'), confirmTitle: byId('confirm-title'), confirmCopy: byId('confirm-copy'),
  btnConfirmYes: byId('btn-confirm-yes'), btnConfirmNo: byId('btn-confirm-no'),
  toast: byId('toast'), fatal: byId('fatal'), btnFatalReload: byId('btn-fatal-reload'), dev: byId('dev')
};
const overlays = [dom.overlayPause, dom.overlayOver, dom.overlayHelp, dom.overlaySettings, dom.overlayConfirm];
const keyActions = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', a: 'left', s: 'down', d: 'right' };
// 앱(Capacitor)에서는 번들러 없이 네이티브 플러그인을 이름으로 부른다(렉런과 같은 방식)
const isNativeApp = Boolean(globalThis.Capacitor?.isNativePlatform?.());
const nativeHaptics = () => isNativeApp && typeof globalThis.Capacitor.nativePromise === 'function';
const hapticsAvailable = Boolean(nativeHaptics()) || typeof navigator.vibrate === 'function';

let audio = null;
let board = null;
let tutorial = null;
let sim = null;
let mode = 'home';
let newRecord = false;
let revivedThisRun = false;
let doubledThisRun = false;
let settingsReturn = null;
let confirmContext = null;
let activeOverlay = null;
let toastTimer = 0;
let wakeLock = null;
let wakeRequest = 0;
let saveWarned = false;
let fatalShown = false;
let swipe = null;
let keyboardUser = false; // 키보드로 조작할 때만 덮개 단추에 초점을 옮긴다
let devFps = 0;
let devFrames = 0;
let devFpsAt = performance.now();
const bootAt = performance.now();

const loaded = loadSave();
const save = loaded.save;
const storageAvailable = loaded.available;

function persist() {
  if (!storageAvailable || labMode) return false;
  const ok = persistSave(save);
  if (!ok && !saveWarned) {
    saveWarned = true;
    showToast(t('saveFailed'));
  }
  return ok;
}

// 진동: 앱에서는 Capacitor Haptics, 브라우저에서는 vibrate
function haptic(kind) {
  if (!hapticsAvailable || !save.settings.haptics) return;
  const native = nativeHaptics();
  try {
    if (native) {
      const call = (method, options) => globalThis.Capacitor.nativePromise('Haptics', method, options).catch(() => {});
      if (kind === 'hit') call('notification', { type: 'ERROR' });
      else if (kind === 'burst') call('impact', { style: 'HEAVY' });
      else if (kind === 'smash' || kind === 'pick') call('impact', { style: 'MEDIUM' });
      else if (kind === 'best') call('notification', { type: 'SUCCESS' });
      else call('impact', { style: kind === 'blocked' ? 'MEDIUM' : 'LIGHT' });
      return;
    }
    const pattern = { move: 8, blocked: [6, 24, 6], hit: [30, 45, 90], best: [20, 50, 20, 50, 30], ui: 6, burst: [14, 30, 22], smash: 14, pick: [10, 30, 10] }[kind] ?? 8;
    navigator.vibrate(pattern);
  } catch (error) {}
}

function showToast(text, duration = 1800) {
  if (!text) return;
  dom.toast.textContent = text;
  dom.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { dom.toast.hidden = true; }, duration);
}

function updateDev() {
  if (!isDev) return;
  dom.dev.hidden = false;
  dom.dev.textContent = [
    `mode ${mode}`,
    `turn ${sim ? sim.turn : '-'}  obstacles ${sim ? sim.obstacles.length : '-'}`,
    `run ${save.run ? 'saved' : 'none'}  best ${save.bestBroken}`,
    `fps ${devFps}`
  ].join('\n');
}
function keepDevFps() {
  if (!isDev) return;
  const now = performance.now();
  devFrames += 1;
  if (now - devFpsAt >= 500) {
    devFps = Math.round((devFrames * 1000) / (now - devFpsAt));
    devFrames = 0; devFpsAt = now;
    updateDev();
  }
  requestAnimationFrame(keepDevFps);
}

/* ---------- 덮개 ---------- */
function showOverlay(overlay, focusTarget) {
  for (const element of overlays) element.hidden = element !== overlay;
  overlay.hidden = false;
  activeOverlay = overlay;
  dom.app.inert = true;
  const target = focusTarget || overlay.querySelector('button:not([disabled])');
  if (target && keyboardUser) requestAnimationFrame(() => { if (activeOverlay === overlay && target.isConnected) target.focus({ preventScroll: true }); });
}
function hideOverlay(overlay) {
  overlay.hidden = true;
  if (activeOverlay === overlay) activeOverlay = null;
  if (!activeOverlay) dom.app.inert = false;
}
function hideAllOverlays() {
  for (const element of overlays) element.hidden = true;
  activeOverlay = null;
  dom.app.inert = false;
}
function closeActiveOverlay() {
  if (activeOverlay === dom.overlayPause) resumeGame();
  else if (activeOverlay === dom.overlaySettings) closeSettings();
  else if (activeOverlay === dom.overlayHelp) closeHelp();
  else if (activeOverlay === dom.overlayConfirm) closeConfirm(false);
}
function setDim(on) { document.body.classList.toggle('dim', on); }

/* ---------- 화면 ---------- */
function showScreen(name) {
  dom.home.hidden = name !== 'home';
  dom.game.hidden = name !== 'game';
}
// 판이 HUD·제목·단추와 겹치지 않도록 비워 둘 높이를 3D 판에 알려 준다
function layout() {
  const h = window.innerHeight;
  if (!dom.game.hidden) {
    const hud = dom.hud.getBoundingClientRect();
    const hint = dom.hint.hidden ? null : dom.hint.getBoundingClientRect();
    // 아래 배너 광고 높이만큼 판을 올린다(안내 창은 CSS에서 이미 배너 위에 있다)
    const adH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ad')) || 0;
    board.setLayout('play', { top: hud.bottom + 16, bottom: hint ? h - hint.top + 14 : Math.max(34, h - hud.bottom > 700 ? 60 : 34) + adH, side: 10 });
  }
  if (!dom.home.hidden) {
    const brand = dom.homeBrand.getBoundingClientRect();
    const actions = dom.homeActions.getBoundingClientRect();
    board.setLayout('home', { top: brand.bottom + 16, bottom: h - actions.top + 20, side: 26 });
  }
}
function renderBest() {
  for (const el of [dom.homeBest, dom.hudBest, dom.settingsBest, dom.overBest]) el.textContent = String(save.bestBroken);
}
function refreshHome() {
  renderBest();
  const resume = Boolean(save.run);
  dom.homeRun.hidden = !resume;
  dom.homeRun.textContent = resume ? String(save.run.broken || 0) : '';
  dom.btnStart.setAttribute('aria-label', t(resume ? 'resume' : 'start'));
  dom.btnNew.hidden = !resume;
  renderHomeUnlock();
}
// 홈: 다음에 열릴 아이템 하나와 진행 막대(결과 창과 같은 부품). 모두 열었거나 테스트용 전부 열기면 숨김(2026-11-26 Jinwoo)
function renderHomeUnlock() {
  const el = dom.homeUnlock;
  const p = testMode() ? null : unlockProgress(save.totalBroken);
  el.hidden = !p;
  if (!p) { el.innerHTML = ''; return; }
  el.setAttribute('aria-label', `${t(`item_${p.next.kind}`)} ${save.totalBroken} / ${p.next.at}`);
  el.innerHTML = `${itemImg(p.next.kind, 'locked')}<div class="bar"><i style="width:${p.frac * 100}%"></i></div><small>${save.totalBroken} / ${p.next.at}</small>`;
}
// 스치기 게이지 칸
for (let i = 0; i < CHARGE.max; i += 1) dom.hudCharge.appendChild(document.createElement('i'));
let chargeTimer = 0;
// 스치기를 켜면 게이지, 끄면(기본) 무적 남은 턴을 보여 준다
function renderCharge(full = false) {
  clearTimeout(chargeTimer);
  const cells = dom.hudCharge.children;
  const graze = Boolean(sim && sim.tuning.graze);
  const smash = 0; // 무적 남은 턴은 내 큐브 위 칸으로 보여 준다(2026-11-22 "무적 몇번 남았나 보이면")
  const count = graze ? CHARGE.max : smash > 0 ? ITEMS.smashTurns : 0;
  dom.hudCharge.hidden = count === 0;
  dom.hudCharge.classList.toggle('full', graze && full);
  dom.hudCharge.classList.toggle('smash', !graze);
  for (let i = 0; i < cells.length; i += 1) {
    cells[i].hidden = i >= count;
    cells[i].classList.toggle('on', graze ? full || i < sim.charge : i < smash);
  }
}
function showBurst(count, delay = 250) {
  // 큐브가 깨지는 때에 맞춰 깬 수를 띄운다
  setTimeout(() => {
    dom.burstCount.textContent = String(count);
    dom.burstPop.hidden = false;
    dom.burstPop.classList.remove('show');
    void dom.burstPop.offsetWidth;
    dom.burstPop.classList.add('show');
  }, delay);
  if (sim && sim.tuning.graze) {
    renderCharge(true);
    chargeTimer = setTimeout(() => renderCharge(false), 700);
  }
}

/* ---------- 타격감: 점수 구슬·연쇄 수·아이템 알림·화면 번쩍임 ---------- */
const ITEM_HEX = { smash: '#ff8a3c', bolt: '#ffd84a', wave: '#9fe8ff', laser: '#ff5d7a', bomb: '#ff7048', ball: '#c8ff6a', hole: '#b48cff', freeze: '#bfeaff', meteor: '#ffb04a', shield: '#8fd3ff', firework: '#46e6ff', tornado: '#9aa8ff', saw: '#d0d6de', clone: '#4fdcc0', gold: '#ffc531', dice: '#ff4d6a', domino: '#c8874a', random: '#ff7ad8' };
// 해금 표시(홈·결과 창)의 아이템 그림: 판 위 3D 아이템을 같은 빛으로 찍은 그림(tools/make-item-sprites.mjs, 2026-11-26 Jinwoo "실루엣을 실제 아이템 모양으로")
const itemImg = (kind, cls = '') => `<img class="item-img ${cls}" src="assets/ui/items/${kind}.png" alt="" draggable="false">`;
let runStartTotal = 0;
// 이번 판 규칙: 열린 아이템만 나오고, 새로 연 아이템은 다음 판 첫 아이템으로 나온다
function runTuning(fresh) {
  const tuning = { ...SPAWN, itemKinds: openKinds() };
  if (fresh && save.nextFirstItem && tuning.itemKinds.includes(save.nextFirstItem)) tuning.firstItemKind = save.nextFirstItem;
  return tuning;
}
// 결과 창: 새로 연 아이템 카드(있으면)와, 그 아래 다음 아이템까지 막대(이번 판 전 → 지금으로 차오름).
// 새로 열려도 막대는 다음 아이템까지 이어서 찬다(2026-11-26 Jinwoo "해금 되도 다음 꺼 까지 게이지는 차게")
function renderUnlock() {
  const el = dom.overUnlock, bar = dom.overNext;
  const fresh = newlyUnlocked(runStartTotal, save.totalBroken);
  if (fresh.length) {
    const kind = fresh[0], color = ITEM_HEX[kind];
    save.nextFirstItem = kind;
    persist();
    el.className = 'unlock fresh';
    el.style.setProperty('--glow', color);
    el.innerHTML = `<span class="tag">NEW</span>${itemImg(kind)}<div><b>${t(`item_${kind}`)}</b><small>${t(`desc_${kind}`)}</small></div>`;
    el.hidden = false;
    setTimeout(() => { audio.play('unlock'); haptic('best'); }, 450);
  } else {
    el.hidden = true;
  }
  const p = unlockProgress(save.totalBroken);
  if (!p) { bar.hidden = true; } else {
    const before = Math.max(0, Math.min(1, (runStartTotal - p.from) / (p.next.at - p.from)));
    bar.className = 'unlock';
    bar.innerHTML = `${itemImg(p.next.kind, 'locked')}<div class="bar"><i style="width:${before * 100}%"></i></div><small>${save.totalBroken} / ${p.next.at}</small>`;
    bar.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => { const i = bar.querySelector('.bar i'); if (i) i.style.width = `${p.frac * 100}%`; }));
  }
  runStartTotal = save.totalBroken;
}
let shownScore = 0;
let beatBest = false;
let orbsFlying = 0;
const orbPool = [];
let comboTimer = 0;
let syncTimer = 0;
function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function setScore(v, hit) {
  shownScore = v;
  dom.hudTurn.textContent = String(v);
  dom.hudBest.textContent = String(Math.max(save.bestBroken, v));
  if (hit && !reducedMotion && dom.hudTurn.animate) dom.hudTurn.animate([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'ease-out' });
  // 판 도중 최고 기록을 넘는 순간 왕관이 튄다(첫 판은 빼고)
  if (!beatBest && v > save.bestBroken) {
    beatBest = true;
    restartAnim(dom.hudBest.parentElement, 'beat');
    audio.play('best');
  }
}
// 구슬이 닿은 수는 한 프레임에 모아 점수에 더한다(한꺼번에 수십 개가 닿아도 화면을 한 번만 고친다)
let arrived = 0;
let arriveRaf = 0;
// 판 위 큰 글자 알림(×2, 주사위 합): 튀어 올랐다가 target으로 날아가거나 제자리에서 사라진다
function callout(text, at, cls, target) {
  if (!at || !dom.fxLayer.animate) return;
  const el = document.createElement('b');
  el.className = 'callout ' + cls; el.textContent = text;
  el.style.left = at.x + 'px'; el.style.top = at.y + 'px';
  dom.fxLayer.appendChild(el);
  const frames = [{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: 0.18 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.32 }];
  if (target && !target.hidden) {
    const r = target.getBoundingClientRect();
    frames.push({ transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.62 }, { transform: `translate(calc(-50% + ${r.left + r.width / 2 - at.x}px), calc(-50% + ${r.top + r.height / 2 - at.y}px)) scale(.4)`, opacity: 0.2 });
  } else frames.push({ transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.75 }, { transform: 'translate(-50%,-80%) scale(.9)', opacity: 0 });
  const a = el.animate(frames, { duration: reducedMotion ? 600 : target ? 1300 : 1500, easing: 'ease-out', fill: 'forwards' });
  a.onfinish = () => { el.remove(); if (target && !reducedMotion) target.animate([{ transform: 'translateX(-50%) scale(1.35)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 260, easing: 'ease-out' }); };
}
// 황금 중 깬 큐브 자리에 "+2"(한꺼번에 많으면 앞의 몇 개만)
let plusLive = 0;
function plusTwo(at) {
  if (!at || plusLive >= 10 || reducedMotion || !dom.fxLayer.animate) return;
  const el = document.createElement('b');
  el.className = 'plus2'; el.textContent = '+2';
  el.style.left = at.x + 'px'; el.style.top = at.y + 'px';
  dom.fxLayer.appendChild(el); plusLive += 1;
  el.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-90%) scale(1.1)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-190%) scale(1)', opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = () => { el.remove(); plusLive -= 1; };
}
// value: 구슬 하나가 올리는 점수(황금 중에는 2)
function orbArrived(value = 1) {
  arrived += value;
  if (!arriveRaf) arriveRaf = requestAnimationFrame(() => {
    arriveRaf = 0;
    const n = arrived; arrived = 0;
    if (sim) setScore(Math.min(sim.broken, shownScore + n), true);
  });
}
function flyOrb(from, target, value = 1) {
  if (reducedMotion || !from || orbsFlying >= 28 || !dom.fxLayer.animate) { setTimeout(() => orbArrived(value), reducedMotion ? 0 : 560); return; }
  let el = orbPool.pop();
  if (!el) { el = document.createElement('i'); el.className = 'score-orb'; el.style.opacity = '0'; dom.fxLayer.appendChild(el); }
  orbsFlying += 1;
  const a = Math.random() * Math.PI * 2, d = 36 + Math.random() * 40;
  const mx = from.x + Math.cos(a) * d, my = from.y + Math.sin(a) * d - 20;
  const r0 = Math.random() * 360, r1 = r0 + (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 300);
  const anim = el.animate([
    { transform: `translate(${from.x}px, ${from.y}px) rotate(${r0}deg) scale(.6)`, opacity: 1, easing: 'cubic-bezier(.2,.7,.3,1)' },
    { transform: `translate(${mx}px, ${my}px) rotate(${(r0 + r1) / 2}deg) scale(1.3)`, opacity: 1, offset: 0.3, easing: 'cubic-bezier(.6,0,.9,.6)' },
    { transform: `translate(${target.x}px, ${target.y}px) rotate(${r1}deg) scale(.7)`, opacity: 1 }
  ], { duration: 520 + Math.random() * 180 });
  el.classList.toggle('gold', value > 1);
  anim.onfinish = () => { orbPool.push(el); orbsFlying -= 1; orbArrived(value); };
}
let comboShown = 0;
function comboTick(n, total) {
  if (total < 2) return;
  const el = dom.burstPop;
  if (n <= comboShown && !el.hidden && el.classList.contains('live')) return;
  comboShown = n;
  dom.burstCount.textContent = String(n);
  el.style.fontSize = `${26 + Math.min(16, n * 0.7)}px`;
  if (el.hidden || !el.classList.contains('live')) {
    el.hidden = false;
    el.classList.remove('show', 'out', 'tick');
    el.classList.add('live');
  }
  if (!reducedMotion && el.animate) el.animate([{ transform: 'translateX(-50%) scale(1.22)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 180, easing: 'ease-out' });
  clearTimeout(comboTimer);
  comboTimer = setTimeout(() => { el.classList.remove('live', 'tick'); el.classList.add('out'); comboShown = 0; }, 900);
}
// 깨짐 알림은 한 프레임에 모아서 처리한다(소리 한 번, 연쇄 수 한 번, 구슬은 하나씩)
const breakQueue = [];
let breakRaf = 0;
function flushBreaks() {
  breakRaf = 0;
  const list = breakQueue.splice(0);
  if (!list.length) return;
  const r = dom.hudTurn.getBoundingClientRect();
  const target = { x: r.left + r.width / 2, y: r.top + r.height * 0.55 };
  let top = list[0];
  for (const e of list) { flyOrb(e.screen, target, e.gold ? 2 : 1); if (e.gold) plusTwo(e.screen); if (e.seq > top.seq) top = e; }
  const first = list.some((e) => e.seq === 0);
  // 황금 효과 중 깨짐(onBreak의 gold)이면 동전 '칭'을 겹친다
  audio.play('crack', { seq: top.seq, kind: top.kind, first, gold: list.some((e) => e.gold) });
  comboTick(top.seq + 1, top.total);
  if (first) haptic(top.total >= 5 ? 'burst' : 'smash');
}
// 판에서 큐브가 실제로 깨지는 순간·아이템을 밟는 순간에 맞춰 소리·점수·진동을 낸다
function bindBoardFx() {
board.onBreak = (e) => {
  if (mode !== 'playing' && mode !== 'dying') return;
  breakQueue.push(e);
  if (!breakRaf) breakRaf = requestAnimationFrame(flushBreaks);
};
board.onPick = ({ kind, random, screen }) => {
  // 무작위: 판이 내 큐브 위에 나온 아이템 모양을 띄운다(board3d drawRandomPop). 소리는 짧게 훑은 뒤 그 아이템 소리
  void screen;
  audio.play(random ? 'roulette' : 'pick', kind);
  haptic('pick');
};
// 아이템 효과가 판에서 터지는 순간마다 그 아이템의 소리(audio.js ITEM_SOUNDS)
board.onFx = (e) => {
  if (mode !== 'playing' && mode !== 'dying') return;
  // 판 위 알림: 황금을 먹으면 "×2"가 떠서 점수 아래 칸으로 날아가고, 주사위가 멈추면 나온 합이 뜬다
  if (e.name === 'gold-start') callout('×2', e.screen, 'gold', dom.hudMult);
  if (e.name === 'dice-land') callout(String(e.sum), e.screen, 'dice', null);
  if (!save.settings.sfx) return;
  audio.fx(e);
};
}
// 화면 밖에 있다 돌아왔을 때 등 구슬이 빠지면 점수를 맞춘다
function scheduleScoreSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    if (sim && orbsFlying === 0 && board.pendingBreaks() === 0 && shownScore !== sim.broken) setScore(sim.broken, false);
  }, 2600);
}

function updateHud(bump) {
  if (!sim) return;
  // 큰 숫자 = 점수(깬 큐브 수). 깬 큐브에서 날아온 구슬이 닿을 때마다 1씩 오른다
  dom.hudTurn.textContent = String(shownScore);
  // 황금 중: 점수가 금빛, 점수 아래 "×2"와 남은 턴 막대(깬 큐브 하나에 2점)
  const goldOn = sim.gold > 0 && !sim.over;
  dom.hudTurn.classList.toggle('gold', goldOn);
  dom.hudMult.hidden = !goldOn;
  if (goldOn) dom.hudMultBar.style.transform = `scaleX(${Math.min(1, sim.gold / ITEMS.goldTurns)})`;
  if (!dom.hudCharge.classList.contains('full')) renderCharge(false);
  dom.hudBest.textContent = String(Math.max(save.bestBroken, shownScore));
  if (!bump || reducedMotion) return;
  dom.hudTurn.classList.remove('bump');
  void dom.hudTurn.offsetWidth;
  dom.hudTurn.classList.add('bump');
}

/* ---------- 판 흐름 ---------- */
function beginPlay() {
  mode = 'playing';
  hideAllOverlays();
  setDim(false);
  dom.btnPause.disabled = false;
  board.start();
  requestWakeLock();
  updateDev();
}

function startRun({ resume = false } = {}) {
  dom.burstPop.hidden = true;
  dom.burstPop.classList.remove('live', 'tick', 'out', 'show');
  let next = null;
  let resumed = false;
  if (resume && save.run) {
    try {
      next = DodgeSim.fromSnapshot(save.run, { tuning: runTuning(false) });
      resumed = true;
    } catch (error) {
      save.run = null;
      showToast(t('loadFailed'));
    }
  }
  if (!next) {
    next = new DodgeSim(undefined, undefined, Math.random, runTuning(true));
    save.nextFirstItem = null;
    next.seedObstacles(SPAWN.startCount);
  }
  sim = next;
  runStartTotal = save.totalBroken;
  shownScore = sim.broken;
  beatBest = save.bestBroken === 0 || sim.broken > save.bestBroken;
  newRecord = false;
  revivedThisRun = resumed ? save.runRevived : false;
  doubledThisRun = false;
  save.runRevived = revivedThisRun;
  save.run = sim.snapshot();
  persist();
  showScreen('game');
  // 첫 판 안내: 글 카드는 ?tut=now(예전)일 때만, 기본은 판 위 손가락 시범(src/tutorial.js)
  dom.hint.hidden = save.tutorialSeen || tutorialVariant() !== 'now';
  if (!save.tutorialSeen && !resumed) tutorial?.start(sim); else tutorial?.stop(false);
  board.bind(sim);
  board.setMode('play');
  layout();
  updateHud(false);
  renderBest();
  audio.play('ui');
  beginPlay();
}

function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  save.run = sim.snapshot();
  persist();
  releaseWakeLock();
  dom.btnPause.disabled = true;
  setDim(true);
  showOverlay(dom.overlayPause, dom.btnResume);
  setTimeout(() => { if (mode === 'paused') board.stop(); }, 380);
  audio.play('ui');
  updateDev();
}

function resumeGame() {
  if (mode !== 'paused') return;
  audio.unlock();
  audio.play('ui');
  beginPlay();
  if (keyboardUser) dom.btnPause.focus({ preventScroll: true });
}

function goHome() {
  tutorial?.stop(false);
  if (mode === 'playing' || mode === 'paused') {
    save.run = sim.snapshot();
    persist();
  }
  mode = 'home';
  releaseWakeLock();
  hideAllOverlays();
  setDim(false);
  showScreen('home');
  refreshHome();
  board.setShake(save.settings.shake);
  board.demoKinds = openKinds();
  board.demo = null; // 열린 아이템으로 시범 판을 새로 시작
  board.setMode('home');
  layout();
  board.start();
  audio.play('ui');
  updateDev();
  if (keyboardUser) dom.btnStart.focus({ preventScroll: true });
}

function endRun() {
  tutorial?.stop();
  mode = 'dying';
  dom.btnPause.disabled = true;
  releaseWakeLock();
  const score = sim.broken;
  setScore(score, false);
  newRecord = score > save.bestBroken;
  if (newRecord) save.bestBroken = score;
  save.run = null;
  save.runRevived = false;
  persist();
  renderBest();
  audio.play('hit');
  haptic('hit');
  board.impact();
  updateDev();
  setTimeout(() => { if (mode === 'dying') finishRun(score); }, reducedMotion ? 300 : 900);
}

function finishRun(score) {
  mode = 'over';
  setDim(true);
  dom.overNew.hidden = !newRecord;
  dom.overTurn.textContent = String(score);
  dom.overTurns.textContent = String(sim.turn);
  renderUnlock();
  dom.overBest.textContent = String(save.bestBroken);
  dom.btnContinue.hidden = !ads.available() || revivedThisRun;
  dom.btnContinue.disabled = false;
  // 해금 수치 2배: 깬 게 있고 아직 열 아이템이 남았을 때만, 한 판에 한 번
  dom.btnDouble.hidden = !ads.available() || doubledThisRun || score <= 0 || !nextUnlock(save.totalBroken);
  dom.btnDouble.disabled = false;
  showOverlay(dom.overlayOver, dom.btnRestart);
  setTimeout(() => { if (mode === 'over') board.stop(); }, 380);
  if (newRecord) {
    audio.play('best');
    haptic('best');
  }
  updateDev();
}

async function continueRun() {
  if (mode !== 'over' || revivedThisRun) return;
  dom.btnContinue.disabled = true;
  const rewarded = await ads.showRewarded();
  if (mode !== 'over') return;
  if (!rewarded) {
    dom.btnContinue.disabled = false;
    showToast(t('adFailed'));
    return;
  }
  revivedThisRun = true;
  save.runRevived = true;
  sim.revive();
  board.revived();
  save.run = sim.snapshot();
  persist();
  updateHud(false);
  audio.play('revive');
  beginPlay();
}

// 결과 창: 광고를 보면 이번 판에 깬 수만큼 해금 수치를 한 번 더 쌓는다(2026-11-24 Jinwoo "해금 그 수치 2배 끝나고 광고 보면").
// 받은 뒤에는 이 판을 끝난 것으로 보고 이어하기를 숨긴다(이어한 뒤 또 2배를 받지 못하게).
async function doubleRun() {
  if (mode !== 'over' || doubledThisRun) return;
  dom.btnDouble.disabled = true;
  const rewarded = await ads.showRewarded('double');
  if (mode !== 'over') return;
  if (!rewarded) {
    dom.btnDouble.disabled = false;
    showToast(t('adFailed'));
    return;
  }
  doubledThisRun = true;
  const before = save.totalBroken;
  save.totalBroken = Math.min(10000000, save.totalBroken + sim.broken);
  persist();
  dom.btnDouble.hidden = true;
  dom.btnContinue.hidden = true;
  runStartTotal = before;
  renderUnlock();
  audio.play('ui');
  haptic('best');
}

function performAction(action) {
  if (mode !== 'playing' || !sim || sim.over || !ACTIONS[action]) return;
  board.capture();
  const brokenBefore = sim.broken;
  const result = sim.step(action);
  if (sim.broken > brokenBefore) save.totalBroken = Math.min(10000000, save.totalBroken + sim.broken - brokenBefore);
  board.commit(action);
  updateHud(false);
  scheduleScoreSync();
  if (!save.tutorialSeen && tutorialVariant() === 'now') {
    save.tutorialSeen = true;
    dom.hint.hidden = true;
    layout();
  }
  tutorial?.afterStep(result);
  if (result.collided) {
    endRun();
    return;
  }
  audio.play(result.moved ? 'move' : 'blocked');
  if (sim.obstacles.length) audio.play('cubes');
  // 깨짐·아이템 소리와 진동은 판이 실제로 깨뜨리는 순간 board.onBreak / onPick에서 낸다
  if (result.burst && sim.tuning.graze) showBurst(result.burst.flat().length);
  else if (result.grazed && sim.tuning.graze) audio.play('graze', sim.charge);
  haptic(result.moved ? 'move' : 'blocked');
  save.run = sim.snapshot();
  persist();
  updateDev();
}

/* ---------- 설정·도움말·확인 ---------- */
function renderSettings() {
  const setSwitch = (element, value) => element.setAttribute('aria-checked', value ? 'true' : 'false');
  setSwitch(dom.setSfx, save.settings.sfx);
  setSwitch(dom.setMusic, save.settings.music);
  setSwitch(dom.setShake, save.settings.shake);
  setSwitch(dom.setHaptics, hapticsAvailable && save.settings.haptics);
  dom.setHaptics.disabled = !hapticsAvailable;
  dom.setTest.hidden = !TEST_BUILD;
  setSwitch(dom.setTest, testMode());
  dom.setAuto.hidden = !TEST_BUILD;
  setSwitch(dom.setAuto, autoMode());
  dom.hapticsNote.textContent = t(hapticsAvailable ? 'hapticsOk' : 'hapticsNo');
  dom.settingsBest.textContent = String(save.bestBroken);
}
function openSettings(origin) {
  settingsReturn = origin;
  renderSettings();
  showOverlay(dom.overlaySettings, dom.btnSettingsClose);
  audio.play('ui');
}
function closeSettings() {
  const origin = settingsReturn;
  settingsReturn = null;
  hideOverlay(dom.overlaySettings);
  audio.play('ui');
  if (origin === 'pause' && mode === 'paused') showOverlay(dom.overlayPause, dom.btnResume);
  else if (keyboardUser) dom.btnSettings.focus({ preventScroll: true });
}
function openHelp() {
  showOverlay(dom.overlayHelp, dom.btnHelpClose);
  audio.play('ui');
}
function closeHelp() {
  hideOverlay(dom.overlayHelp);
  showOverlay(dom.overlaySettings, dom.btnHelp);
  audio.play('ui');
}
function openConfirm({ title, copy, yesLabel, returnOverlay = null, returnFocus = null, onYes = () => {} }) {
  confirmContext = { returnOverlay, returnFocus, onYes };
  dom.confirmTitle.textContent = title;
  dom.confirmCopy.textContent = copy;
  dom.btnConfirmYes.textContent = yesLabel;
  showOverlay(dom.overlayConfirm, dom.btnConfirmNo);
}
function closeConfirm(confirmed) {
  if (!confirmContext) return;
  const context = confirmContext;
  confirmContext = null;
  hideOverlay(dom.overlayConfirm);
  audio.play('ui');
  if (confirmed) context.onYes();
  if (context.returnOverlay && activeOverlay === null) showOverlay(context.returnOverlay, context.returnFocus || undefined);
  else if (!confirmed && keyboardUser && context.returnFocus && document.contains(context.returnFocus)) context.returnFocus.focus({ preventScroll: true });
}

/* ---------- 화면 꺼짐 방지·소리 잠금 해제 ---------- */
async function requestWakeLock() {
  if (mode !== 'playing' || document.hidden) return;
  if (!('wakeLock' in navigator) || wakeLock) return;
  const requestId = ++wakeRequest;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (requestId !== wakeRequest || mode !== 'playing' || document.hidden || wakeLock) {
      try { lock.release().catch(() => {}); } catch (error) {}
      return;
    }
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch (error) {
    wakeLock = null;
  }
}
function releaseWakeLock() {
  wakeRequest += 1;
  if (!wakeLock) return;
  const lock = wakeLock;
  wakeLock = null;
  try { lock.release().catch(() => {}); } catch (error) {}
}
// 소리 깨우기: 첫 입력 뒤에도 입력마다 확인한다. iOS는 홈 화면에 다녀오면 컨텍스트가 멈추거나('interrupted')
// 'running'인데 소리가 안 나는 일이 있어, 입력 안에서 다시 깨우거나 새로 만든다(audio.gesture)
function installAudioUnlock() {
  const wake = () => audio.gesture();
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true });
  const back = () => audio.background();
  const front = () => { if (!document.hidden) audio.foreground(); };
  // Capacitor(iOS)는 앱이 뒤로 가거나 돌아올 때 document에 pause·resume을 보낸다
  document.addEventListener('pause', back);
  document.addEventListener('resume', front);
  window.addEventListener('pagehide', back);
  window.addEventListener('pageshow', front);
  window.addEventListener('focus', front);
}

/* ---------- 입력 ---------- */
// 누르는 동안 내려앉는 모션, 손가락이 단추 밖으로 나가면 취소
function bindPress(element, onActivate) {
  let press = null;
  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.isPrimary === false) return;
    event.preventDefault();
    event.stopPropagation();
    press = { id: event.pointerId, inside: true };
    element.classList.add('is-pressed');
    try { element.setPointerCapture(event.pointerId); } catch (error) {}
  });
  element.addEventListener('pointermove', (event) => {
    if (!press || event.pointerId !== press.id) return;
    const rect = element.getBoundingClientRect();
    const inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    if (inside !== press.inside) {
      press.inside = inside;
      element.classList.toggle('is-pressed', inside);
    }
  });
  const finish = (event, activate) => {
    if (!press || event.pointerId !== press.id) return;
    const inside = press.inside;
    press = null;
    element.classList.remove('is-pressed');
    try { element.releasePointerCapture(event.pointerId); } catch (error) {}
    if (activate && inside && !element.disabled) onActivate();
  };
  element.addEventListener('pointerup', (event) => finish(event, true));
  element.addEventListener('pointercancel', (event) => finish(event, false));
  element.addEventListener('click', (event) => { if (event.detail === 0 && !element.disabled) onActivate(); });
}

// 화면 어디서나 스와이프 한 번 = 한 칸
let peekTimer = 0;
function bindSwipe() {
  const area = dom.game;
  area.addEventListener('pointerdown', (event) => {
    if (mode !== 'playing' || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('button')) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, done: false };
    // 꾹 누르고 있으면 다음 턴 큐브 자리 미리보기(peek 후보, 2026-11-24). 빠른 스와이프에는 안 뜨게 0.18초 뒤
    clearTimeout(peekTimer); peekTimer = setTimeout(() => board.setPeek(true), 180);
    try { area.setPointerCapture(event.pointerId); } catch (error) {}
  });
  area.addEventListener('pointermove', (event) => {
    if (!swipe || event.pointerId !== swipe.id || swipe.done) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    // 손가락을 다 떼기 전에도 충분히 밀면 바로 한 칸(빠른 연속 입력)
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 12) { clearTimeout(peekTimer); }
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 34) {
      swipe.done = true; board.setPeek(false);
      performAction(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    }
  });
  area.addEventListener('pointerup', (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y, done = swipe.done;
    swipe = null; clearTimeout(peekTimer); board.setPeek(false);
    try { area.releasePointerCapture(event.pointerId); } catch (error) {}
    if (done || Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    performAction(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  area.addEventListener('pointercancel', () => { swipe = null; clearTimeout(peekTimer); board.setPeek(false); });
}

function toggleSetting(key, element, after) {
  save.settings[key] = !save.settings[key];
  persist();
  renderSettings();
  audio.setPreferences(save.settings);
  after?.();
  void element;
}

function bindEvents() {
  bindPress(dom.btnStart, () => { audio.unlock(); startRun({ resume: Boolean(save.run) }); });
  bindPress(dom.btnNew, () => {
    if (!save.run) return;
    openConfirm({
      title: t('confirmNewTitle'), copy: t('confirmNewCopy', save.run.turn), yesLabel: t('newGame'), returnFocus: dom.btnNew,
      onYes: () => {
        if ((save.run.broken || 0) > save.bestBroken) save.bestBroken = save.run.broken;
        save.run = null;
        persist();
        startRun();
      }
    });
  });
  bindPress(dom.btnSettings, () => openSettings('home'));
  bindPress(dom.btnPause, () => pauseGame());
  bindPress(dom.btnResume, () => resumeGame());
  bindPress(dom.btnPauseSettings, () => openSettings('pause'));
  bindPress(dom.btnHome, () => goHome());
  bindPress(dom.btnContinue, () => continueRun());
  bindPress(dom.btnDouble, () => doubleRun());
  bindPress(dom.btnRestart, () => { audio.unlock(); startRun(); });
  bindPress(dom.btnOverHome, () => goHome());
  bindPress(dom.btnHelp, () => openHelp());
  bindPress(dom.btnHelpClose, () => closeHelp());
  bindPress(dom.btnSettingsClose, () => closeSettings());
  bindPress(dom.btnConfirmYes, () => closeConfirm(true));
  bindPress(dom.btnConfirmNo, () => closeConfirm(false));
  bindPress(dom.btnFatalReload, () => location.reload());
  bindPress(dom.setSfx, () => toggleSetting('sfx', dom.setSfx, () => { if (save.settings.sfx) audio.unlock().then(() => audio.play('ui')); haptic('ui'); }));
  bindPress(dom.setMusic, () => toggleSetting('music', dom.setMusic, () => { if (save.settings.music) audio.unlock(); audio.play('ui'); haptic('ui'); }));
  bindPress(dom.setShake, () => toggleSetting('shake', dom.setShake, () => { board.setShake(save.settings.shake); audio.play('ui'); haptic('ui'); if (save.settings.shake) board.shakeNow(0.1); }));
  bindPress(dom.setHaptics, () => {
    if (!hapticsAvailable) return;
    toggleSetting('haptics', dom.setHaptics, () => { audio.play('ui'); if (save.settings.haptics) haptic('move'); });
  });
  bindPress(dom.setAuto, () => {
    if (!TEST_BUILD) return;
    toggleSetting('auto', dom.setAuto, () => { audio.play('ui'); haptic('ui'); });
  });
  bindPress(dom.setTest, () => {
    if (!TEST_BUILD) return;
    toggleSetting('test', dom.setTest, () => {
      audio.play('ui'); haptic('ui');
      // 홈 시범 판은 바로, 하던 판은 다음 판부터 바뀐다
      board.demoKinds = openKinds();
      if (mode === 'home') { board.demo = null; board.setMode('home'); renderHomeUnlock(); layout(); }
    });
  });
  bindPress(dom.btnClearBest, () => {
    if (save.bestBroken === 0) { showToast(t('nothingToClear')); return; }
    openConfirm({
      title: t('confirmClearTitle'), copy: t('confirmClearCopy', save.bestBroken), yesLabel: t('clear'),
      returnOverlay: dom.overlaySettings, returnFocus: dom.btnClearBest,
      onYes: () => { save.bestBroken = 0; persist(); renderBest(); renderSettings(); updateHud(false); showToast(t('cleared')); }
    });
  });
  bindSwipe();
  // 창 바깥(어두운 바탕)을 누르면 닫힌다. 결과 창은 실수로 닫히지 않게 뺀다
  for (const overlay of [dom.overlayPause, dom.overlaySettings, dom.overlayHelp, dom.overlayConfirm]) {
    overlay.addEventListener('pointerdown', (event) => { if (event.target === overlay) overlay.dataset.down = '1'; });
    overlay.addEventListener('pointerup', (event) => {
      if (event.target === overlay && overlay.dataset.down === '1' && activeOverlay === overlay) closeActiveOverlay();
      delete overlay.dataset.down;
    });
  }
  document.addEventListener('pointerdown', () => { keyboardUser = false; }, true);
  document.addEventListener('keydown', () => { keyboardUser = true; }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (activeOverlay) { event.preventDefault(); closeActiveOverlay(); }
      else if (mode === 'playing') { event.preventDefault(); pauseGame(); }
      return;
    }
    if (activeOverlay || mode !== 'playing') return;
    if (event.key === 'p' || event.key === 'P') { event.preventDefault(); pauseGame(); return; }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const action = keyActions[key];
    if (!action) return;
    event.preventDefault();
    if (event.repeat) return;
    performAction(action);
  });
  // 덮개 안에서만 Tab이 돌게
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || !activeOverlay) return;
    const focusable = [...activeOverlay.querySelectorAll('button:not([disabled])')].filter((el) => el.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    else if (!activeOverlay.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      persist();
      releaseWakeLock();
      audio.background();
      if (mode === 'playing') pauseGame();
      board.stop();
    } else {
      audio.foreground();
      if (mode === 'playing') requestWakeLock();
      if (mode === 'home' || mode === 'playing') board.start();
    }
  });
  window.addEventListener('blur', () => { if (mode === 'playing') pauseGame(); });
  window.addEventListener('pagehide', () => { persist(); releaseWakeLock(); });
  window.addEventListener('resize', () => { board.resize(); layout(); });
  window.addEventListener('error', (event) => {
    if (!event.message || event.message.includes('ResizeObserver loop')) return;
    showFatal();
  });
  window.addEventListener('unhandledrejection', (event) => {
    const stack = event.reason && event.reason.stack ? String(event.reason.stack) : '';
    if (stack && !stack.includes('/src/') && !stack.includes(location.origin)) return;
    showFatal();
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || isDev || isNativeApp) return;
  if (!location.protocol.startsWith('http')) return;
  window.addEventListener('load', () => { /* SW omitted in /play/ web demo */ });
}
function dismissBoot(immediate) {
  if (!dom.boot) return;
  const remove = () => { dom.boot.hidden = true; dom.boot.remove(); };
  if (immediate) { remove(); return; }
  setTimeout(() => { dom.boot.classList.add('done'); setTimeout(remove, 340); }, Math.max(0, 350 - (performance.now() - bootAt)));
}
function showFatal() {
  if (fatalShown) return;
  fatalShown = true;
  dom.fatal.hidden = false;
}

/* ---------- 효과 시안 자동 판 ---------- */
const LAB_ALL = ['wave', 'bolt', 'smash', 'laser', 'ball', 'bomb', 'meteor', 'shield', 'freeze', 'hole', 'firework', 'tornado', 'saw', 'clone', 'dice', 'gold', 'domino', 'random'];
// labk=bolt,laser: 고른 아이템만 번갈아 쓴다, slow=4: 효과를 1/4 속도로(시안 비교용)
const LAB_PICK = (params.get('labk') || '').split(',').filter((k) => LAB_ALL.includes(k));
const LAB_KINDS = LAB_PICK.length ? LAB_PICK : LAB_ALL;
const LAB_SLOW = Math.min(20, Math.max(1, Number(params.get('slow')) || 1));
function startLab() {
  board.timeScale = 1 / LAB_SLOW;
  save.totalBroken = 10000000; save.tutorialSeen = true; save.run = null;
  save.settings.sfx = false; save.settings.music = false; save.settings.haptics = false;
  const rng = createSeededRng(5);
  let k = 0;
  const begin = () => { startRun(); sim.rng = createSeededRng(11); sim.nextItemTurn = 1000000; };
  begin();
  const safeActions = () => Object.keys(ACTIONS).filter((a) => {
    const t = DodgeSim.fromSnapshot(sim.snapshot(), { rng: () => 0.999, tuning: { ...SPAWN, items: false, fairSpawns: false } });
    t.item = null; t.step(a); return !t.over;
  });
  const tick = () => {
    if (mode === 'over') { setTimeout(() => { begin(); setTimeout(tick, 900); }, 900); return; }
    if (mode !== 'playing') { setTimeout(tick, 400); return; }
    if (board.pendingBreaks() > 0) { setTimeout(tick, 200); return; } // 느린 재생: 깨짐이 끝난 뒤 다음 턴
    // 판에 큐브를 넉넉히(내 둘레 2칸 밖)
    for (let n = 0; sim.obstacles.length < 18 && n < 40; n += 1) {
      const x = Math.floor(rng() * sim.width), y = Math.floor(rng() * sim.height);
      if (Math.max(Math.abs(x - sim.playerX), Math.abs(y - sim.playerY)) <= 2 || sim.obstacles.some((o) => o.x === x && o.y === y)) continue;
      const d = [[0, 1], [0, -1], [1, 0], [-1, 0]][Math.floor(rng() * 4)];
      sim.obstacles.push({ x, y, dx: d[0], dy: d[1], bornTurn: sim.turn });
    }
    const busy = sim.smash > 0 || sim.freeze > 0 || sim.ball || sim.tornado || sim.clone || sim.saw > 0 || (sim.bombs && sim.bombs.length) || board.pendingBreaks() > 0;
    let action = null, picked = false;
    const safe = safeActions();
    if (!sim.item && !busy && safe.length) {
      action = safe[Math.floor(rng() * safe.length)];
      const d = ACTIONS[action], x = sim.playerX + d[0], y = sim.playerY + d[1];
      if (x >= 0 && x < sim.width && y >= 0 && y < sim.height) {
        sim.item = { x, y, kind: LAB_KINDS[k % LAB_KINDS.length], born: sim.turn - 2, expires: sim.turn + 20 };
        k += 1; picked = true;
      }
    }
    if (!action) action = itemBotAction(sim, rng);
    performAction(action);
    setTimeout(tick, (picked ? 1900 : 750) * Math.sqrt(LAB_SLOW));
  };
  setTimeout(tick, 1200);
}

// 테스트용 자동 플레이(2026-11-24 Jinwoo "테스트 할땐 내가 하는거 귀찮아"): 판 안에서는 홈 시범 봇과 같은 봇이
// 0.45초마다 한 수(안전하면 아이템 쪽, 무적이면 들이받음), 판이 끝나면 2초 뒤 새 판. 광고 이어하기는 누르지 않는다
let autoLast = 0, autoOverAt = 0, autoMoves = 0, autoRunAt = 0;
const AUTO_DIRS = ['up', 'down', 'left', 'right'];
// 녹화용: 바로 부딪히는 방향(없으면 아무 방향)
function crashAction() {
  const hits = AUTO_DIRS.filter((a) => { const t = DodgeSim.fromSnapshot(sim.snapshot()); t.step(a); return t.over; });
  const pool = hits.length ? hits : AUTO_DIRS;
  return pool[Math.floor(Math.random() * pool.length)];
}
function autoTick() {
  setTimeout(autoTick, 100);
  if (!autoMode() || document.hidden) { autoOverAt = 0; return; }
  const now = performance.now();
  if (mode === 'playing' && sim && !sim.over) {
    autoOverAt = 0;
    // 녹화용: 판이 시작되거나 이어진 뒤 2.5초는 가만히(첫 판 안내 세 줄이 보이게)
    if (AUTOPLAY && !autoRunAt) autoRunAt = now;
    if (AUTOPLAY && now - autoRunAt < 2500) return;
    // 녹화용은 0.75초마다(2026-11-27 Jinwoo: 0.45초 녹화가 "엄청 빨라"), 테스트용 자동 플레이는 0.45초 그대로
    if (now - autoLast >= (AUTOPLAY ? 750 : 450)) {
      autoLast = now; autoMoves += 1;
      // 녹화용: 14수까지는 아이템 봇, 그 뒤엔 부딪히는 방향으로 간다(영상이 60~120초에 들어가게.
      // 0.75초로 늦춘 뒤 24수 + 아무 방향은 137초가 됨, 2026-11-27)
      performAction(AUTOPLAY && autoMoves > 14 ? crashAction() : itemBotAction(sim));
    }
  } else if (AUTOPLAY) {
    autoMoves = 0; autoOverAt = 0; autoRunAt = 0;
  } else if (mode === 'over') {
    if (!autoOverAt) autoOverAt = now;
    else if (now - autoOverAt >= 2000) { autoOverAt = 0; startRun(); }
  } else autoOverAt = 0;
}

function init() {
  setTimeout(autoTick, 1000);
  if (!hapticsAvailable && save.settings.haptics) {
    save.settings.haptics = false;
    if (storageAvailable) persist();
  }
  const palette = paletteByKey(params.get('pal') || DEFAULT_PALETTE);
  applyPalette(document.documentElement, palette);
  applyStrings();
  dom.appVersion.textContent = `v${VERSION}`;
  audio = new AudioEngine();
  audio.setPreferences(save.settings);
  board = new Board3D(dom.canvas, palette, { reducedMotion, tint: fxTint, arrow: params.get('arrow') || 'pulse', mark: params.get('mark') || 'ring', top: params.get('top') === '1', hole: params.get('hole') || 'item', bomb: params.get('bomb') || 'item', laser: params.get('laser') || 'D', bolt: params.get('bolt') || 'A' });
  tutorial = new Tutorial({ board, scoreEl: dom.hudTurn, reducedMotion, t, onDone: () => { if (!save.tutorialSeen) { save.tutorialSeen = true; persist(); } } });
  board.demoKinds = openKinds();
  board.demo = null; // 열린 아이템으로 시범 판을 새로 시작
  bindBoardFx();
  bindEvents();
  installAudioUnlock();
  registerServiceWorker();
  showScreen('home');
  refreshHome();
  dom.btnPause.disabled = true;
  dom.toast.hidden = true;
  dom.fatal.hidden = true;
  board.setMode('home');
  board.resize();
  layout();
  board.start();
  document.fonts?.ready.then(() => layout());
  ads.start({ onLayout: () => { board.resize(); layout(); }, onAdStart: () => audio.suspend(), onAdEnd: () => audio.resume(), onPrivacyOptions: () => { byId('ad-privacy-wrap').hidden = false; } });
  bindPress(byId('btn-ad-privacy'), () => ads.showPrivacyOptions());
  ads.banner(true);
  if (isDev) { keepDevFps(); updateDev(); window.__td = { get sim() { return sim; }, get mode() { return mode; }, board, save, performAction, audio, setScore }; }
  // 효과 재료(Blender, assets/fx)를 다 읽은 뒤 화면을 연다(늦어도 4초)
  Promise.race([board.ready, new Promise((r) => setTimeout(r, 4000))]).then(() => {
    dismissBoot(false);
    if (labMode) startLab();
  });
  if (!storageAvailable) setTimeout(() => showToast(t('noStorage'), 2400), 900);
}

try {
  init();
} catch (error) {
  console.error(error);
  dismissBoot(true);
  showFatal();
}
