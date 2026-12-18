// 링폴(Ringfall) — 한 공으로 이어지는 고리를 부순다.
// 처음 한 번 발사한 뒤 무제한으로 꺾는다. 누르는 동안 공·수축·카메라가 함께 느려진다.
// 긴 연쇄와 여러 번의 자연 반사, 짧은 연속 조작 통로의 길이와 순서를 섞는다.
import { Particles, Bloom, Grain, vignette, ease, clamp, TAU } from '../lib/fx.js';
import { THEMES as SCENES, paintScene } from '../lib/rings-themes.js';
import { SKINS, skinById, drawBall, shed, pierceBurst, trailStyle, trailReset, trailColor, pierceMark, drawMarks, drawAura } from '../lib/rings-skins.js';
import { tr, LANG } from '../lib/i18n.js';
import * as icon from '../lib/icons.js';
import { wallPath, wallDeco, wallWidth } from '../lib/rings-walls.js';
import { DT, BALL_R, RING_PTS, SLOW, GUIDE_HITS, WARN_ROOM, DEATH_ROOM, wallCount, createWorld, newBall,
  redirectBall, stepWorld, aimForGap, preview, reviveWorld, PIERCE_NEED, pierceCount, COMBO_T, comboMult, wallPoints } from '../lib/ricochet-stream.js';

// 연속 100콤보마다 판 전체의 색·벽 장식·배경 그림이 다음 테마로 이어서 바뀐다(lib/rings-themes.js).
// 금빛 조작 벽·붉은 위험선은 의미를 유지한다.
const THEMES = SCENES.map(th => th.colors);
let [BLUE, BLUE_HI, VERM, VERM_HI, BACK] = THEMES[0];
let theme = 0, themeAge = 1.2, themeFrom = THEMES[0], themeBase = 0, themePrev = 0;
const themeIndex = (level = theme) => (themeBase + level) % THEMES.length;
const GOLD = [255, 179, 65], GOLD_HI = [255, 235, 172];
// 조작 구간(겹이 몇 안 되는 묶음)의 벽 색: 전에는 늘 금빛이었다. 이제 테마의 벽 색에서 색상을 55도 돌린 짝색이라 테마마다 다르다.
// 붉은색은 위험 표시라 피한다.
function gateColors(wall) {
  const [r, g, b] = wall.map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 55) % 360; if (h >= 335 || h < 25) h = (h + 45) % 360;
  const hsl = (l, sat) => { const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, k = Math.floor(h / 60);
    const [R, G, B] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][k]; return [R, G, B].map(v => Math.round((v + m) * 255)); };
  return [hsl(.62, .95), hsl(.87, 1)];
}
const HOT = [255, 36, 44]; // 방이 위험선에 가까워질 때 달아오르는 색(튕기기 A)
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;
const mixc = (p, q, k) => [0, 1, 2].map((i) => Math.round(p[i] + (q[i] - p[i]) * k));
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Rounded", "Apple SD Gothic Neo", system-ui, sans-serif';

const TRAIL_T = .16, LY = .5, SND_GAP = .12;
const FORM_T = .55, WAVE_T = .9, WAVE_D = 260;
const PULL_MIN = 18, PULL_FULL = 70, PULL_BACK = 4, LAUNCH_R = 12;
// 한 번 PULL_FAR 넘게 당긴 뒤에는 누른 자리 둘레 PULL_CANCEL 안으로 돌아와 놓으면 취소(슬로우만 풀림).
const PULL_FAR = 44, PULL_CANCEL = 30;
// 관통이 터지기 직전 세계가 멈추는 시간(초).
const HOLD_T = .5;
const ORB_Q = 1.3, ORB_R = 210, ARRIVE_T = .9, R_IN = 94, R_OUT_MAX = 178, VIEW_REST = 184;
// 웹 키보드: ←/→를 누르는 동안 겨냥이 돈다. 처음엔 천천히(미세 조정), 누르고 있으면 빨라진다(rad/s).
const KEY_ID = 'key', KEY_SLOW = 1, KEY_FAST = 5, KEY_RAMP = .45;
const playing = S => S.game?.state === 'play';
// 배경 음악(lib/sound.js TRACKS): 판마다 시작 곡이 테마와 함께 하나씩 넘어간다. 판 중에는 테마가 THEMES_PER_SONG번
// 바뀔 때마다 그 순간 다음 곡으로(사용자 2026-11-20 "배경이 몇 번 바뀔 때 한 번씩"). 테마는 빠르면 10초 남짓마다 바뀐다.
const THEMES_PER_SONG = 3;
let musicN = 0;
const songFor = level => Math.floor(level / THEMES_PER_SONG);
function playMusic(S) { const n = S.sound.trackCount || 1; S.sound.setTrack?.((themeBase + musicN) % n); }
// 기기에 남기는 것: 튜토리얼을 봤는지, 다음 판이 시작할 테마. 브라우저 밖(검사)에서는 아무것도 남기지 않는다.
const TUT_KEY = 'motionlab.tutorial.rings', THEME_KEY = 'motionlab.theme.rings';
const store = {
  get(k) { try { return globalThis.window?.localStorage?.getItem(k) ?? null; } catch (_) { return null; } },
  set(k, v) { try { globalThis.window?.localStorage?.setItem(k, v); } catch (_) {} },
};

// ── 실제 판 상태 ──────────────────────────────────────────────────────────
let marks = [];
let W, frags, waves, flashes, taps, puffs, combo, sched, sparks, bloom, grain, FX;
let multUp = null; // 콤보 배수가 오른 순간의 표시 { m, age }
let busy, core, sndAt, shake, flow, flowTo, beat, inDanger, warnAt, crush;
let punch = 0; // 관통이 터진 직후 아주 짧게 시간이 눌렸다 풀린다.
let hold = 0; // 관통 직전 멈춤의 남은 시간.
let lastCombo = 0; // 콤보가 끊기는 순간을 알아채려고 직전 값을 둔다.
let finger, charge, nudge, acc, stats, attractT;
let keys = { left: false, right: false, up: false, held: 0 };
let previous = new Map();
let pauseButton;
let phase, guideCache;
// 재화(깬 고리 수가 판이 끝날 때 쌓인다)와 스킨. 브라우저 밖(검사)에서는 메모리에만 둔다.
const WALLET_KEY = 'motionlab.rings.wallet', OWNED_KEY = 'motionlab.rings.skins', SKIN_KEY = 'motionlab.rings.skin';
const mem = new Map();
const keep = {
  get: k => (globalThis.window ? store.get(k) : mem.get(k) ?? null),
  set: (k, v) => (globalThis.window ? store.set(k, v) : void mem.set(k, v)),
};
let wallet = 0, owned = new Set(['core']), skin = SKINS[0], banked = 0, nowT = 0;
// 시험용: 켜 두면 앱·브라우저에서 스킨이 모두 열린다(저장은 건드리지 않는다). 출시 전에 false로.
const TRY_ALL_SKINS = false;
// 효과 단계(2 전부 · 1 입자 절반·번짐 속 자국 없음 · 0 흘리는 입자·필름 입자 없음). 프레임을 보고 스스로 바꾼다.
// 배경 그림은 따로 그려 두는 겹(bgLayer)에, 한 프레임 걸러 다시 그린다(BG_RES는 그 겹의 해상도 배율).
const BG_RES = 1;
let bgLayer = null, bgNext = null, bgAge = 9, bgShown = -1, bgNextOf = -1;
let quality = 2, slowFor = 0, fastFor = 0, dropN = 0, slowDrops = 0;
function watchFrames(S, dt) {
  if (S.fps < 46) { slowFor += dt; fastFor = 0; } else if (S.fps > 56) { fastFor += dt; slowFor = 0; } else { slowFor = Math.max(0, slowFor - dt); fastFor = 0; }
  // 폰이 뜨거우면(iOS 발열 상태, 앱이 window.__thermal로 알려 줌: 0 보통·1 약간·2 심함·3 위험) 효과 단계의 위를 막는다.
  const cap = thermalCap();
  if (quality > cap) { quality = cap; slowFor = 0; fastFor = 0; }
  if (slowFor > 2.5 && quality > 0) { quality--; slowFor = 0; slowDrops++; }
  // 폰이 뜨거워 느려졌다 빨라지기를 반복하면 효과 단계를 올렸다 내렸다 하며 끊긴다: 내린 횟수가 늘수록 다시 올리는 데 오래 기다린다(20초→40→80→120초).
  if (fastFor > Math.min(120, 20 * 2 ** Math.max(0, Math.min(slowDrops, 3) - 1)) && quality < cap) { quality++; fastFor = 0; }
}
const thermalCap = () => { const n = +globalThis.__thermal || 0; return n >= 3 ? 0 : n >= 2 ? 1 : 2; };
// 관통 중에 테마가 바뀌는 1.2초는 가장 무거운 순간이다(2026-11-16 측정: 그리기 1.93ms, 평소 1.17ms, 효과 단계 1이면 1.04ms). 그동안만 효과 단계를 1로 낮춘다.
const qNow = () => (themeAge < 1.2 && (hold > 0 || W.balls.some(b => b.pierce)) ? Math.min(quality, 1) : quality);
const emitFx = q => { if (qNow() < 2 && (dropN++ & 1)) return; sparks.emit(q); };
let walletShown = null; // 메인 화면에 보이는 재화(실제 값으로 올라간다)
let shop = null; // 상점이 열려 있으면 { i, fx, puffs, last }
function loadSave() {
  wallet = Math.max(0, Math.floor(+keep.get(WALLET_KEY) || 0));
  try { owned = new Set(['core', ...JSON.parse(keep.get(OWNED_KEY) || '[]')]); } catch (_) { owned = new Set(['core']); }
  if (TRY_ALL_SKINS && globalThis.window) for (const k of SKINS) owned.add(k.id);
  const id = keep.get(SKIN_KEY); skin = owned.has(id) ? skinById(id) : SKINS[0];
}
// 이번 판에서 깬 고리를 지갑에 넣는다(이어하기 뒤에는 늘어난 만큼만). 점수가 콤보 배수 점수가 된 뒤에도(2026-11-14) 재화는 깬 겹 수다.
function bank(S) {
  const add = (stats?.breaks || 0) - banked;
  if (add > 0) { wallet += add; banked += add; keep.set(WALLET_KEY, String(wallet)); }
}
function equip(id) { if (!owned.has(id)) return false; skin = skinById(id); keep.set(SKIN_KEY, id); return true; }
function buy(id) {
  const k = skinById(id);
  if (k.id !== id || owned.has(id) || wallet < k.price) return false;
  wallet -= k.price; owned.add(id);
  keep.set(WALLET_KEY, String(wallet)); keep.set(OWNED_KEY, JSON.stringify([...owned]));
  return equip(id);
}
// 꼬리 길이(초). 스킨 꼬리는 무늬가 보이도록 길고, 관통 중에는 더 길어진다. 길이는 b.tl로 부드럽게 바뀐다.
const TRAIL_SKIN = 1.9, TRAIL_HOT = 3;
const trailGoal = b => TRAIL_T * skin.trail[0] * (skin.base ? TRAIL_SKIN : 1) * (hot(b) ? TRAIL_HOT : 1);
const trailMax = () => TRAIL_T * skin.trail[0] * (skin.base ? TRAIL_SKIN : 1) * TRAIL_HOT;
const trailT = b => b.tl ?? trailGoal(b);
// 튜토리얼: 첫 판에만 단계별로 알려 준다. fire(쏘기) → turn(느려짐·꺾기) → combo → danger. tutForce는 메인의 '조작법'.
let tut = null, tutForce = false, fine = false;
const wantTut = () => tutForce || (!!globalThis.window && store.get(TUT_KEY) !== '1' && !/[?&]bot=1/.test(globalThis.location?.search || ''));
// 꺾기를 배우는 단계에서는 손을 댈 때까지 세계가 기다린다.
const tutWait = () => tut?.step === 'turn' && tut.age > .7 && !finger;
let CX = 0, CY = 0, SC = 1, UI_S = 1, zoom = 1, viewR = R_OUT_MAX;

const sfx = (S, kind, o) => { if (playing(S)) S.sound.play(kind, o); };
const buzz = (S, style) => { if (playing(S)) S.haptic(style); };

function layout(S) { UI_S = S.s; zoom = R_OUT_MAX / viewR; SC = S.s * zoom; CX = S.w / 2; CY = S.h * 0.47; }
const room = () => W.rings[0] || null;
const liveBall = () => W.balls.some((b) => b.live);
const activeBall = () => W.balls.find(b => b.live);
const canRedirect = () => phase === 'flight' && !!activeBall();
const redirecting = () => finger?.kind === 'redirect' && canRedirect();

// 키보드 겨냥(finger.key)은 끈 거리 대신 각도를 직접 가진다.
const pullLen = () => (!finger ? 0 : finger.key ? PULL_FULL : Math.hypot(finger.x0 - finger.x, finger.y0 - finger.y) / UI_S);
const pullOn = () => !!finger && (finger.key || pullLen() >= (finger.far ? PULL_CANCEL : PULL_MIN)); // 놓으면 나가는 상태
const pullAng = () => (!finger ? 0 : finger.key ? finger.th : Math.atan2(finger.y0 - finger.y, finger.x0 - finger.x)); // 끈 반대쪽(누른 곳 − 지금 손가락)
const launchPos = (g = room()) => [g?.cx ?? 0, (g?.cy ?? 0) + LY * (g ? g.r : R_IN)];

const heatNow = () => phase === 'flight' && room() ? clamp((WARN_ROOM - room().r) / (WARN_ROOM - DEATH_ROOM), 0, 1) : 0;
const ringState = (S, g, id, born = S.t) => ({ ...g, id, i: id, w: 0, born, exc: 0, wx: 0, wv: 0, hits: [], alive: true });

function resetTheme() {
  theme = 0; themePrev = 0; themeAge = 1.2; themeFrom = THEMES[themeIndex(0)];
  [BLUE, BLUE_HI, VERM, VERM_HI, BACK] = themeFrom;
}

function updateTheme(dt) {
  const next = stats.themes;
  if (next !== theme) {
    themeFrom = [BLUE, BLUE_HI, VERM, VERM_HI, BACK]; themePrev = theme; theme = next; themeAge = 0;
  }
  themeAge = Math.min(1.2, themeAge + dt);
  const u = themeAge / 1.2, blend = u * u * (3 - 2 * u);
  [BLUE, BLUE_HI, VERM, VERM_HI, BACK] = THEMES[themeIndex()].map((c, i) => mixc(themeFrom[i], c, blend));
}

// 물리는 고정 스텝, 화면은 남은 시간만큼 보간한다. 18% 슬로우에서도 매 프레임 이동한다.
function rememberPositions() {
  previous = new Map([
    ...W.rings.map(g => [g, { r: g.r, gapW: g.gapW }]),
    ...W.balls.map(b => [b, { x: b.x, y: b.y }]),
  ]);
}
function rendered(o) {
  const p = previous.get(o);
  if (!p || W.over) return o;
  const out = { ...o }, alpha = clamp(acc / DT, 0, 1);
  for (const key of Object.keys(p)) out[key] = p[key] + (o[key] - p[key]) * alpha;
  return out;
}

function loadFlow(S) {
  // 판마다 구간 순서가 다르다(전에는 늘 같은 순서였다). 조작을 익히는 첫 판과 메인 화면·검사는 정해진 순서를 쓴다.
  const fresh = !!globalThis.window && playing(S) && !/[?&]seed=/.test(globalThis.location?.search || '');
  W = createWorld(fresh ? 1 + Math.floor(Math.random() * 1e6) : 7, !(fresh && !tut)); W.rings = W.rings.map(g => ringState(S, g, g.id, S.t - FORM_T));
  viewR = VIEW_REST; layout(S); guideCache = null;
  phase = 'aim'; finger = null; charge = 1; acc = 0;
  previous.clear(); resetTheme();
}

function updateFlow(S, dt) {
  if (phase !== 'flight' || !activeBall()) return;
  const g = rendered(room()), b = rendered(activeBall());
  const target = Math.max(VIEW_REST, g.r + Math.hypot(g.cx, g.cy) + 30);
  viewR += (target - viewR) * (1 - Math.exp(-7 * dt));
  viewR = Math.max(viewR, Math.hypot(b.x, b.y) * 1.12 + BALL_R * 2);
  layout(S); flowTo = W.broken * .035 + W.T * .04;
}

function syncPauseButton(S) {
  if (pauseButton) pauseButton.hidden = !playing(S) || !!S.game.paused;
}

// 최초 한 번만 발사한다. 이후에는 살아 있는 공의 방향을 바꾼다.
const canFire = () => phase === 'aim' && charge >= 1 && W.rings.length > 0 && W.T >= ARRIVE_T - 1e-9 && !liveBall() && !crush;

function fire(S, th) {
  const b = Object.assign(newBall(W, th), { r: BALL_R, born: S.t, fade: null, pulse: .8 });
  b.trail = [{ x: b.x, y: b.y, t: S.t }]; W.balls = [b];
  phase = 'flight'; charge = 0; guideCache = null; core = playing(S) ? 1 : .3;
  sfx(S, 'snap', { tone: 4, gain: .4 }); buzz(S, 'light');
  if (playing(S)) { stats.shots++; stats.last = { th, at: S.t }; }
}

function redirect(S, th) {
  if (!redirectBall(W, th)) return;
  const b = activeBall(), p = rendered(b);
  b.trail = [{ x: p.x, y: p.y, t: S.t }]; b.pulse = 1; guideCache = null;
  if (playing(S)) stats.redirects++;
  sfx(S, 'snap', { tone: 7, gain: .55 }); buzz(S, 'medium');
}

// 튕김 연출(소리·불꽃·고리 떨림 — E 그대로). 움직임·hits는 이미 바뀜
function bounceFx(S, b, g, c, vn) {
  const hx = c.hx, hy = c.hy, ha = Math.atan2(hy - g.cy, hx - g.cx);
  const k = clamp(vn / 420, 0.25, 1);
  const pan = clamp(hx / viewR, -1, 1);
  busy += 1;
  // 부딪힘 소리는 간격을 두고 반복하며 파괴 소리가 올라갈 공간을 남긴다.
  if (S.t - sndAt >= SND_GAP) {
    sndAt = S.t;
    const quiet = 1 / (1 + 0.15 * busy);
    sfx(S, g.r < 105 ? 'pluck' : 'bell', { tone: 6 + b.hits % 5, gain: (0.2 + 0.2 * k) * quiet * (b.turnHits > GUIDE_HITS ? 0.6 : 1), pan });
  }
  const rel = ha - g.ang;
  flashes.push({ x: hx, y: hy, ring: g, rel, age: 0, k, big: false });
  if (g.hits) { g.hits.push({ rel, age: 0 }); if (g.hits.length > 6) g.hits.shift(); }
  g.exc = Math.min(1.3, (g.exc || 0) + 0.5 + 0.5 * k);
  g.wv = (g.wv || 0) + 38 * k;
  for (const o of W.rings) if (o.alive && o.i > g.i) sched.push({ at: S.t + (o.i - g.i) * 0.05, ring: o, amp: k * Math.pow(0.62, o.i - g.i) });
  b.pulse = 1;
  // 꼬리는 아래 update에서 보간된 화면 위치를 따라간다.
  const na = Math.atan2(c.ny, c.nx), ns = 6 + Math.round(7 * k);
  for (let n = 0; n < ns; n++) {
    const sa = na + S.R(-1.1, 1.1), spd = S.R(90, 320) * (0.6 + 0.6 * k);
    sparks.emit({ x: hx, y: hy, vx: Math.cos(sa) * spd, vy: Math.sin(sa) * spd, life: S.R(0.18, 0.42), size: S.R(0.9, 1.7),
      color: rgba(S.rand() < 0.4 ? VERM_HI : VERM, 1), drag: 5, shape: 'line' });
  }
}

// 게임 오버 때 날던 공: 그 자리에 멈춰 소리 없이 스르르 꺼짐
function retire(S, b) {
  b.live = false; b.fade = 0; b.vx = 0; b.vy = 0;
  puffs.push({ x: b.x, y: b.y, age: 0 });
  for (let n = 0; n < 7; n++) {
    const a = S.R(0, TAU), sp = S.R(20, 60);
    sparks.emit({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: S.R(0.3, 0.6), size: S.R(0.8, 1.3), color: rgba(VERM, 0.7), drag: 3 });
  }
}

// 고리가 깨짐(연출·점수 — E 그대로). b는 빠져나간 공, a는 빠져나간 자리 각도, x는 배수(몇 번째 고리 × (튕긴 수 + 1))
// 벽을 빠져나간 자리의 빛. 연달아 깨질 때는 0.07초에 하나만 남겨 도장처럼 줄줄이 찍히지 않게 한다.
function addMark(o, force) {
  const last = marks[marks.length - 1];
  if (!force && last && last.age < .07) return;
  marks.push(pierceMark(skin, o)); if (marks.length > 20) marks.shift();
}
function shatter(S, g, b, a, x, pierced) {
  g.alive = false;
  if (!pierced) { // 벽을 빠져나가는 순간의 빛: 스킨마다 모양이 다르다(관통 때는 같은 모양이 더 크게).
    const [lo, hi] = ballCols(b);
    addMark({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, lo, hi, n: b.chain, scale: .6 });
  }
  const c = b.chain, pan = clamp(b.x / viewR, -1, 1);
  if (pierced) {
    // 관통: 한 겹마다 사다리를 한 칸씩 끝없이 오르내리고, 마지막 겹에서 크게 울린다.
    const n = b.run = (b.run || 0) + 1, last = b.pierce === 0;
    sfx(S, 'glass', { tone: 4 + n, gain: 0.44, pan });
    if (n % 4 === 0) sfx(S, 'pluck', { tone: 8 + n / 4, gain: 0.26, pan });
    if (n % 3 === 0 || last) buzz(S, last ? 'heavy' : 'medium');
    shake = Math.max(shake, last ? 1 : .22);
    if (last) { sfx(S, 'bell', { tone: 14, gain: .5, delay: .02 }); sfx(S, 'thud', { tone: 0, gain: .4 }); b.pulse = 1.6; }
    const [lo, hi] = ballCols(b);
    pierceBurst(skin, { x: b.x, y: b.y, vx: b.vx, vy: b.vy, lo, hi, t: S.t, n, rnd: S.R,
      emit: emitFx, ring: (x, y) => puffs.push({ x, y, age: 0 }) });
    addMark({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, lo, hi, n, scale: last ? 2.4 : 1.5 }, last); // 관통은 평소보다 크게, 마지막 겹은 더 크게
  } else {
  // 깬 겹 수만큼 사다리를 두 칸씩 오르고, 튕겨서 빼냈으면(배수 2 이상) 종소리를 겹침
  sfx(S, 'glass', { tone: 2 + 2 * Math.min(14, c), gain: 0.48, pan });
  if (b.hits > (b.soundHits || 0)) sfx(S, 'bell', { tone: 4 + 2 * Math.min(6, c + b.hits), gain: 0.3 + 0.05 * Math.min(4, x), pan, delay: 0.03 });
  buzz(S, b.hits > (b.soundHits || 0) ? 'heavy' : 'light');
  }
  b.soundHits = b.hits;
  if (playing(S)) {
    S.game.add(wallPoints(c, pierced), false); // 점수 = 10 × 콤보 배수(관통은 두 배). 떠오르는 숫자는 띄우지 않는다.
    if (!pierced && c > 1 && comboMult(c) > comboMult(c - 1)) multUp = { m: comboMult(c), age: 0 };
    stats.breaks++; stats.chainMax = Math.max(stats.chainMax, c); stats.multMax = Math.max(stats.multMax, x);
    if (c % 100 === 0) stats.themes++;
    if (b.turnHits === 0) stats.direct++; else stats.banked++;
    if (c >= 2) combo = { c, age: 0, control: g.mode === 'control', pierce: !!pierced };
    if (x >= 4 && !pierced) shake = Math.min(1, 0.35 + 0.08 * Math.min(8, x));
  }
  const arcLen = TAU - g.gapW, a0 = g.ang + g.gapW / 2;
  const nf = Math.round(10 + g.r * zoom / 11);
  const tv = g.w * g.r * 0.8;
  const cuts = [0, arcLen];
  for (let n = 1; n < nf; n++) cuts.push(S.R(0, arcLen)); // 아무 데나 금이 감 → 길고 짧은 조각이 섞임
  cuts.sort((p, q) => p - q);
  for (let n = 0; n < cuts.length - 1; n++) {
    const span = cuts[n + 1] - cuts[n];
    if (span < 0.03) continue;
    const mid = a0 + (cuts[n] + cuts[n + 1]) / 2;
    const ux = Math.cos(mid), uy = Math.sin(mid);
    const near = Math.pow(Math.max(0, Math.cos(wrap(mid - a))), 3); // 빠져나간 자리 근처일수록 세게 튐
    const sp = (S.R(60, 200) + 320 * near) / zoom;
    const side = S.R(-50, 50) / zoom;
    frags.push({ x: g.cx + ux * g.r, y: g.cy + uy * g.r, mid, r: g.r, span: span * S.R(0.7, 0.9), vx: ux * sp - uy * (tv + side), vy: uy * sp + ux * (tv + side),
      spin: S.R(-1, 1) * Math.min(9, 1.6 / span), age: 0, life: S.R(0.5, 1.05), hot: near > 0.25 || S.rand() < 0.2 });
  }
  if (frags.length > 160) frags.splice(0, frags.length - 160);
  waves.push({ cx: g.cx, cy: g.cy, r: g.r, age: 0 });
  flashes.push({ x: b.x, y: b.y, ring: null, rel: 0, age: 0, k: 1, big: true });
  const nd = 22 + Math.round(g.r * zoom / 7);
  for (let n = 0; n < nd; n++) {
    const da = a0 + S.R(0, arcLen), sp = S.R(20, 110);
    sparks.emit({ x: g.cx + Math.cos(da) * g.r, y: g.cy + Math.sin(da) * g.r, vx: Math.cos(da) * sp - Math.sin(da) * tv, vy: Math.sin(da) * sp + Math.cos(da) * tv,
      life: S.R(0.5, 1.1), size: S.R(0.7, 1.6), color: rgba(S.rand() < 0.3 ? VERM : BLUE_HI, 1), drag: 1.8,
      shape: n % 2 ? 'shard' : 'dot', spin: S.R(-8, 8), rot: S.R(0, TAU) });
  }
  const ba = Math.atan2(b.vy, b.vx);
  for (let n = 0; n < 14; n++) {
    const sa = ba + S.R(-0.7, 0.7), sp = S.R(150, 420);
    sparks.emit({ x: b.x, y: b.y, vx: Math.cos(sa) * sp, vy: Math.sin(sa) * sp, life: S.R(0.25, 0.55), size: S.R(1, 1.9),
      color: rgba(S.rand() < 0.5 ? VERM_HI : VERM, 1), drag: 3.5, shape: 'line' });
  }
  for (const o of W.rings) if (o.alive && o.i > g.i) sched.push({ at: S.t + (o.i - g.i) * 0.04, ring: o, amp: 1.3 * Math.pow(0.7, o.i - g.i - 1) });
}

function onSection(S, g, b) {
  if (playing(S)) { stats.sections++; combo = { c: b.chain, age: 0, complete: true, control: g.mode === 'control', pierce: b.pierce > 0 }; }
  if (b.pierce > 0) return; // 관통 중에는 통로 끝 소리를 겹치지 않는다.
  sfx(S, 'bell', { tone: 10, gain: .25, delay: .08 }); buzz(S, 'success');
}

// 키보드로 누르기 시작한 순간의 방향: 날고 있으면 공이 가던 쪽, 발사 전이면 위쪽.
const heading = () => { const b = activeBall(); return phase === 'flight' && b ? Math.atan2(b.vy, b.vx) : -Math.PI / 2; };

// 방향키를 모두 떼면 터치를 놓은 것과 같다. 돌리지 않았거나 ↓로 취소했으면 가던 대로 간다.
function releaseKeys(S) {
  const { kind, th, turned } = finger; finger = null;
  if (S.game?.paused) return;
  if (!turned) { stats.cancels++; return; }
  if (kind === 'redirect') { if (canRedirect()) redirect(S, th); return; }
  if (canFire()) fire(S, th);
}

// 뚫는 중인 공은 금빛으로 달아오른다.
const hot = b => b.pierce > 0;
const skinCols = k => (k.base ? k.base(nowT) : [VERM, VERM_HI]); // 평소 색도 스킨마다 다르다(기본은 테마 색).
const ballCols = b => (hot(b) ? skin.hot(nowT, b.run || 0) : skinCols(skin)); // 관통 색은 스킨마다 다르다.

// 60겹이 찬 순간: 세계가 HOLD_T 동안 멈추고 공이 금빛으로 모인다. 그 뒤 pierceGo가 터뜨린다.
function armedFx(S, b) {
  hold = HOLD_T; b.pulse = 1.6; b.run = 0;
  if (playing(S)) stats.pierces++;
  flashes.push({ x: b.x, y: b.y, ring: null, rel: 0, age: 0, k: 1, big: true });
  sfx(S, 'bell', { tone: 12, gain: .42 }); sfx(S, 'bell', { tone: 16, gain: .3, delay: .12 }); sfx(S, 'bell', { tone: 19, gain: .3, delay: .24 });
  buzz(S, 'success');
}

function pierceGo(S) {
  const b = activeBall();
  if (!b) return;
  b.pulse = 2; punch = .11; shake = Math.max(shake, .9);
  flashes.push({ x: b.x, y: b.y, ring: null, rel: 0, age: 0, k: 1, big: true });
  { const [lo, hi] = skin.hot(nowT, 0); addMark({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, lo, hi, n: 0, scale: 2.8 }, true); } // 관통이 시작되는 순간의 큰 빛
  sfx(S, 'thud', { tone: 0, gain: .5 }); sfx(S, 'snap', { tone: 11, gain: .6 }); sfx(S, 'whoosh', { tone: 8, gain: .35 });
  buzz(S, 'heavy');
}

function physStep(S) { rememberPositions(); stepWorld(W, FX); }
const ghostFix = () => aimForGap(W);

// 다음 약 3초·세 번 반사·18겹까지. 계속 들어오는 세계도 실제와 똑같이 수축·보충한다.
function guidePath(th, resume = redirecting()) {
  const key = `${W.tick}:${th}:${!!resume}`;
  if (!guideCache || guideCache.key !== key) guideCache = { key, path: preview(W, th, resume) };
  return guideCache.path;
}

// 꼬리: 최근 f×TRAIL_T초 동안 지나간 길(튕긴 자리는 꺾인 점으로 남음)
function trailPath(ctx, b, t, f) {
  const pts = b.trail, tCut = t - f * trailT(b);
  ctx.beginPath(); ctx.moveTo(b.x, b.y);
  let prev = { x: b.x, y: b.y, t };
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    if (p.t <= tCut) {
      const k = (prev.t - tCut) / Math.max(1e-6, prev.t - p.t);
      ctx.lineTo(prev.x + (p.x - prev.x) * k, prev.y + (p.y - prev.y) * k);
      return;
    }
    ctx.lineTo(p.x, p.y); prev = p;
  }
}

// 고리 그림: 새 판이면 바깥에서 살짝 크게 그려지며 자리 잡음(물리는 처음부터 제자리)
function ringGeom(g, t) {
  const form = ease.outCubic(clamp((t - g.born) / FORM_T, 0, 1));
  const full = TAU - g.gapW, arc = full * form, a0 = g.ang + g.gapW / 2;
  const s0 = g.w > 0 ? a0 : a0 + full - arc; // 앞장서는 끝 쪽으로 자라남
  return { form, R: (g.r + g.wx) * (1 + 0.22 * (1 - form)), arc, s0, a0, full };
}

// 가장 안쪽 고리의 위험(마지막 공): m 붉은 정도, p 맥박(심장 소리와 같은 박자), h 정도. 게임 오버 뒤에는 붉게 남음
function ringHeat(S, g, t) {
  if (g.id !== W.rings[0]?.id) return null;
  if (crush) return { m: 1, p: Math.max(0, 1 - (t - crush.at) / 0.6), h: 1 };
  const h = heatNow(S);
  if (h <= 0) return null;
  return { m: Math.min(1, 0.25 + h), p: Math.pow(1 - beat, 3), h };
}

// 공 빛이 가까운 고리 선에 비침(주홍)
function ballLight(c, g, G, scale, lw) {
  for (const ball of W.balls) {
    const b = rendered(ball);
    const x = b.x - g.cx, y = b.y - g.cy, dd = Math.abs(Math.hypot(x, y) - G.R);
    if (dd > 40) continue;
    const k = Math.pow(1 - dd / 40, 2) * (b.fade != null ? clamp(1 - b.fade / 0.35, 0, 1) : 1) * scale;
    const rg = c.createRadialGradient(x, y, 0, x, y, 48);
    rg.addColorStop(0, rgba(VERM_HI, k)); rg.addColorStop(0.35, rgba(VERM, 0.7 * k)); rg.addColorStop(1, rgba(VERM, 0));
    c.strokeStyle = rg; c.lineWidth = lw;
    c.beginPath(); c.arc(0, 0, G.R, G.s0, G.s0 + G.arc); c.stroke();
  }
}

// 부딪힌 자리에서 고리를 타고 양쪽으로 퍼지는 빛(틈에 닿으면 사라짐)
function pulses(g, t, fn) {
  const hg = g.gapW / 2;
  for (const hh of g.hits) {
    const u = hh.age / 0.6;
    const pos = ((hh.rel % TAU) + TAU) % TAU;
    const dist = 2.6 * ease.outCubic(u);
    if (dist < TAU - hg - pos) fn(g.ang + hh.rel + dist, u);
    if (dist < pos - hg) fn(g.ang + hh.rel - dist, u);
  }
}

// 공 크기·밝기: 닿을수록 작아지고 마지막 한 번 남으면 깜빡임. 움직이는 동안 파괴 능력은 같음
function vigor(b, t) { return [1, 1]; } // 계속 움직이는 공은 닳거나 파괴 능력을 잃지 않는다.

function label(ctx, str, x, y, size, weight, color, glow, s, align = 'center') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.fillStyle = color;
  ctx.shadowColor = glow; ctx.shadowBlur = 10 * s;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
}

// 바깥 궤도 점선(튕기기 A): 판이 넘어갈 때 한 칸씩 흘러 들어옴
function orbits(fn) {
  const L = Math.log(ORB_Q), base = flow / L;
  for (let id = Math.ceil(base - 1); id <= Math.floor(base + 5); id++) {
    const r = ORB_R * Math.exp(L * (id - base));
    const al = clamp((r - 168) / 50, 0, 1) * (1 - clamp((r - 520) / 260, 0, 1));
    if (al > 0.01) fn(r / zoom, id, al);
  }
}

// 발사대(기준 px): 옅은 원 + 차오르는 공. 당기는 동안 공이 끈 쪽으로 살짝 물러나고, 끈 반대쪽으로 바늘과 튕길 길(E 그대로)
function drawLauncher(S, ctx) {
  const t = S.t, g = room(), over = S.game?.state === 'over';
  const resume = redirecting();
  if (!g || (liveBall() && !resume)) return;
  const H = ringHeat(S, g, t), hm = H ? H.m : 0, hp = H ? H.p : 0;
  const b = resume ? rendered(activeBall()) : null;
  const [lx, ly] = resume ? [b.x, b.y] : launchPos(g);
  const handle = resume ? 1 / zoom : 1;
  const form = clamp((W.T - 0.2) / (ARRIVE_T - 0.2), 0, 1); // 새 판: 고리가 자리 잡는 동안 발사 자리도 천천히 나타남
  ctx.globalAlpha = form;
  ctx.strokeStyle = rgba(mixc(BLUE_HI, HOT, hm), 0.22 + 0.45 * hm * (0.45 + 0.55 * hp));
  ctx.lineWidth = (1.1 + 0.8 * hm * hp) * handle;
  ctx.beginPath(); ctx.arc(lx, ly, LAUNCH_R * handle, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  if (over) return;
  const ready = resume || canFire();
  const len = pullLen(), armed = pullOn(), th = pullAng();
  const back = armed ? PULL_BACK * Math.min(1, len / PULL_FULL) : 0;
  const nz = nudge * Math.sin(t * 60) * 1.6; // 쏠 수 없을 때 놓으면 살짝 떨림
  const bx = lx - Math.cos(th) * back + nz, by = ly - Math.sin(th) * back;
  if (armed) {
    const c = Math.cos(th), s = Math.sin(th);
    const k = ready ? 1 : 0.35;
    // 겨냥은 화살표만 보여 준다(2026-11-12: 예상 선과 작은 전체 경로를 뺌).
    const r0 = 11 * handle, r1 = (44 + (ready ? 1.5 : 0)) * handle; // 예상 선이 없어 화살표를 길게
    const col = ready ? VERM_HI : mixc(VERM_HI, BLUE_HI, 0.35);
    ctx.strokeStyle = rgba(col, 0.9 * k); ctx.lineWidth = 2 * handle;
    ctx.beginPath(); ctx.moveTo(lx + c * r0, ly + s * r0); ctx.lineTo(lx + c * r1, ly + s * r1); ctx.stroke();
    ctx.fillStyle = rgba(col, 0.95 * k);
    ctx.beginPath();
    ctx.moveTo(lx + c * (r1 + 7 * handle), ly + s * (r1 + 7 * handle));
    ctx.lineTo(lx + c * r1 - s * 4.2 * handle, ly + s * r1 + c * 4.2 * handle);
    ctx.lineTo(lx + c * r1 + s * 4.2 * handle, ly + s * r1 - c * 4.2 * handle);
    ctx.closePath(); ctx.fill();
  }
  if (resume) return; // 이미 날고 있던 공을 겨냥하므로 장전 공을 겹쳐 그리지 않는다.
  // 차오르는 공(장전되면 살짝 숨쉼, 깰 수 있는 공이 아직 날고 있으면 흐림)
  const full = charge >= 1;
  const grow = (full ? 1 + 0.06 * Math.sin(t * 5) : Math.max(0, ease.outBack(clamp(charge, 0, 1)))) * form;
  const r = BALL_R * 0.95 * grow;
  if (r > 0.2) {
    const al = (full ? 1 : 0.55 + 0.45 * charge) * (ready || !full ? 1 : 0.4);
    { const [lo, hi] = skinCols(skin); drawBall(ctx, skin, { x: bx, y: by, r: r * (skin.base ? 1.35 : 1), ang: armed ? th : -Math.PI / 2, t, lo, hi, al }); }
  }
}

// 손가락이 끈 길(화면 좌표): 누른 자리 옅은 원 → 지금 손가락까지 가는 줄(E 그대로)
function drawPull(S, ctx) {
  if (!finger || finger.key || !playing(S)) return;
  const s = S.s, armed = pullOn();
  ctx.save();
  ctx.lineCap = 'round';
  if (finger.far) { // 취소 자리: 이 원 안으로 돌아와 놓으면 꺾지 않는다.
    ctx.fillStyle = rgba(BLUE_HI, armed ? 0 : 0.16);
    ctx.strokeStyle = rgba(BLUE_HI, armed ? 0.3 : 0.85); ctx.lineWidth = (armed ? 1 : 1.8) * s;
    ctx.setLineDash(armed ? [3 * s, 5 * s] : []);
    ctx.beginPath(); ctx.arc(finger.x0, finger.y0, PULL_CANCEL * UI_S, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    if (!armed) { ctx.textBaseline = 'middle'; label(ctx, tr('cancel'), finger.x0, finger.y0 - (PULL_CANCEL + 14) * UI_S, 12 * s, 700, rgba(BLUE_HI, .95), rgba(BLUE, .4), s); }
  }
  ctx.strokeStyle = rgba(BLUE_HI, armed ? 0.42 : 0.2); ctx.lineWidth = 1.4 * s;
  ctx.beginPath(); ctx.arc(finger.x0, finger.y0, 7 * s, 0, TAU); ctx.stroke();
  if (armed) {
    const dx = finger.x - finger.x0, dy = finger.y - finger.y0, d = Math.hypot(dx, dy) || 1;
    ctx.setLineDash([3 * s, 4 * s]);
    ctx.beginPath(); ctx.moveTo(finger.x0 + (dx / d) * 7 * s, finger.y0 + (dy / d) * 7 * s); ctx.lineTo(finger.x, finger.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = rgba(BLUE_HI, 0.5);
    ctx.beginPath(); ctx.arc(finger.x, finger.y, 2.4 * s, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// 테마별 벽 장식: 선 바깥쪽에 덧그린다. 틈 쪽으로는 넘어가지 않는다.
// 벽 무늬는 lib/rings-walls.js가 그린다.
function ringDeco(ctx, kind, G, col) { wallDeco(ctx, kind, G, 1 / zoom, col); }

// 튜토리얼 글자와 손가락 시범. 쏘기·꺾기는 해 볼 때까지 남고, 콤보·위험은 몇 초 보이고 사라진다.
const TUT_TEXT = { fire: ['tutFire', 'tutFireKey'], turn: ['tutTurn', 'tutTurnKey'], combo: ['tutCombo'], pierce: ['tutPierce'], danger: ['tutDanger'] };
const TUT_DUR = { combo: 7, danger: 4.5 };
// 관통 단계: 게이지를 거의 채워 두어 벽 몇 겹만 더 깨면 직접 뚫어 보게 한다. 뚫고 나서 잠깐 뒤 다음 단계, 끝내 못 뚫으면 TUT_PIERCE_MAX초 뒤 넘어간다.
const TUT_PIERCE_LEFT = 3, TUT_PIERCE_MAX = 25, TUT_PIERCE_AFTER = .6;
function drawTutorial(S, ctx) {
  if (!tut || !playing(S) || S.game.paused) return;
  const { w, h, s } = S, set = TUT_TEXT[tut.step], key = set[fine ? set.length - 1 : 0];
  const monoKey = S.game.settings?.monochrome && (tut.step === 'pierce' || tut.step === 'danger') ? key + 'Mono' : key;
  const lines = tr(monoKey), dur = TUT_DUR[tut.step];
  const al = clamp(tut.age / .35, 0, 1) * (dur ? clamp((dur - tut.age) / .4, 0, 1) : 1) * (tut.done != null ? clamp(1 - (tut.age - tut.done) / .3, 0, 1) : 1);
  ctx.save(); ctx.textBaseline = 'middle'; ctx.lineCap = 'round';
  if (tutWait()) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(0, 0, w, h); }
  const low = tut.step === 'combo' || tut.step === 'pierce'; // 콤보·관통 설명은 아래 막대 곁에 둔다.
  const y = low ? CY + (R_OUT_MAX + 112) * s : CY - (R_OUT_MAX + 60) * s;
  if (low) { // 설명하는 막대를 테두리로 짚고, 글에서 막대로 화살을 올린다. 콤보가 없을 때는 막대가 줄어드는(차오르는) 모습을 시범으로 보여 준다.
    const gold = tut.step === 'pierce', by = CY + (R_OUT_MAX + 30) * s + (gold ? 45 : 36) * s, half = 52 * s, beat = .5 + .5 * Math.sin(tut.age * 6);
    const col = gold ? GOLD_HI : VERM_HI, demo = (tut.age % 2.2) / 2.2;
    if (gold ? !(activeBall() && chargeNow(activeBall()) > 0) : !(currentCombo() > 0)) {
      ctx.strokeStyle = rgba(col, .9 * al); ctx.lineWidth = 2.4 * s; ctx.beginPath();
      if (gold) { ctx.moveTo(CX - half, by); ctx.lineTo(CX - half + half * 2 * demo, by); } else { ctx.moveTo(CX - half * (1 - demo), by); ctx.lineTo(CX + half * (1 - demo), by); }
      ctx.stroke();
    }
    const bx = CX - half - 9 * s, bw = half * 2 + 18 * s, bh = 12 * s, rr = bh / 2;
    ctx.strokeStyle = rgba(col, (.55 + .45 * beat) * al); ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.arc(bx + rr, by, rr, Math.PI / 2, Math.PI * 1.5); ctx.arc(bx + bw - rr, by, rr, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.stroke();
    const ay = by + (gold ? 15 : 24) * s + 3 * s * beat; ctx.lineWidth = 2.4 * s; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(CX - 7 * s, ay + 7 * s); ctx.lineTo(CX, ay); ctx.lineTo(CX + 7 * s, ay + 7 * s); ctx.stroke();
  }
  lines.forEach((ln, i) => label(ctx, ln, CX, y + i * 24 * s, (i ? 14 : 18) * s, i ? 600 : 800, `rgba(255,255,255,${(i ? .82 : 1) * al})`, 'rgba(0,0,0,.8)', s));
  // 틈 표시: 쏘기·꺾기를 배우는 동안 가장 안쪽 벽의 틈에 밖으로 나가는 화살 두 개가 깜박인다.
  if ((tut.step === 'fire' || tut.step === 'turn') && room()) {
    const g = rendered(room()), a = g.ang, ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux, beat = (tut.age * 1.4) % 1;
    const gx = CX + (g.cx + ux * g.r) * SC, gy = CY + (g.cy + uy * g.r) * SC;
    ctx.lineWidth = 2.6 * s; ctx.lineJoin = 'round';
    for (const k of [0, 1]) {
      const d = (-6 + k * 13 + beat * 8) * s, z = 8 * s, x = gx + ux * d, yy = gy + uy * d;
      ctx.strokeStyle = `rgba(255,255,255,${(.95 - k * .35) * al * (1 - beat * .5)})`;
      ctx.beginPath(); ctx.moveTo(x + px * z - ux * z, yy + py * z - uy * z); ctx.lineTo(x, yy); ctx.lineTo(x - px * z - ux * z, yy - py * z - uy * z); ctx.stroke();
    }
  }
  // 손가락 시범: 누르고(꺾기는 잠깐 머물고) 당겼다 놓는다.
  if (!fine && !finger && (tut.step === 'fire' || tut.step === 'turn')) {
    const u = (tut.age % 2) / 2, press = tut.step === 'turn' ? .38 : .16;
    const k = ease.outCubic(clamp((u - press) / .34, 0, 1)), fade = clamp(u / .08, 0, 1) * clamp((1 - u) / .12, 0, 1) * al;
    const x0 = CX + 26 * s, y0 = h * .8, x = x0 - 34 * s * k, yy = y0 + 46 * s * k;
    ctx.strokeStyle = `rgba(255,255,255,${.55 * fade})`; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.arc(x0, y0, 7 * s, 0, TAU); ctx.stroke();
    if (k > 0) { ctx.setLineDash([3 * s, 4 * s]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, yy); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = `rgba(255,255,255,${.26 * fade})`; ctx.strokeStyle = `rgba(255,255,255,${.9 * fade})`; ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.arc(x, yy, (u < press ? 15 + 2 * Math.sin(u * 60) : 15) * s, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// 메인 화면 아래의 '스킨'·'조작법' 글자 자리(그리기와 누름 판정이 같이 쓴다).
const skinSpot = S => ({ x: S.w / 2 - 76 * S.s, y: S.h * .74 + 68 * S.s, w: 68 * S.s, h: 52 * S.s });
const helpSpot = S => ({ x: S.w / 2, y: S.h * .74 + 68 * S.s, w: 68 * S.s, h: 52 * S.s });
const gearSpot = S => ({ x: S.w / 2 + 76 * S.s, y: S.h * .74 + 68 * S.s, w: 68 * S.s, h: 52 * S.s });
const playSpot = S => ({ x: S.w / 2, y: S.h * .74, w: 84 * S.s, h: 84 * S.s });
// 누른 단추를 줄여 그린다(게임 틀의 pressK). 검사처럼 틀이 없으면 그대로.
function squash(S, ctx, b) { const k = S.game?.pressK?.(b) ?? 1; if (k !== 1) { ctx.translate(b.x, b.y); ctx.scale(k, k); ctx.translate(-b.x, -b.y); } }
const tapFx = (S, strong) => { if (S.game?.tap) S.game.tap(strong); else S.haptic('select'); };
const inside = (p, b) => Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2;

// 재화 표시: 작은 고리 + 수. 가운데 정렬.
function coin(ctx, n, x, y, size, color, s, iconAlpha = 1) {
  ctx.font = `700 ${size}px ${FONT}`;
  const str = String(n), tw = ctx.measureText(str).width, r = size * .48, gap = size * .3, x0 = x - (tw + r * 2 + gap) / 2;
  icon.coin(ctx, x0 + r, y, size * .98, iconAlpha); // 재화 모양은 icons.coin 한 곳(금색 굵은 고리)
  label(ctx, str, x0 + r * 2 + gap, y + size * .04, size, 700, color, 'rgba(0,0,0,.5)', s, 'left');
}

// 상점: 스킨을 좌우로 넘겨 보고, 깬 고리 수로 사서 쓴다. 미리보기는 평소 모습과 관통 때 모습을 번갈아 보여 준다.
const shopSpots = S => ({
  prev: { x: 34 * S.s, y: S.h * .4, w: 68 * S.s, h: 220 * S.s }, next: { x: S.w - 34 * S.s, y: S.h * .4, w: 68 * S.s, h: 220 * S.s },
  act: { x: S.w / 2, y: S.h * .73, w: 200 * S.s, h: 54 * S.s }, close: { x: S.w / 2, y: S.h * .9, w: 160 * S.s, h: 48 * S.s },
});
function openShop() { shop = { i: Math.max(0, SKINS.indexOf(skin)), fx: new Particles(260), puffs: [], marks: [], last: null, acc: {}, burst: 0 }; }
function shopAct(S) {
  const k = SKINS[shop.i], now = S.t || 0;
  if (owned.has(k.id)) { if (equip(k.id)) tapFx(S); return; }
  if (wallet < k.price) { shop.no = now; S.haptic('warning'); return; }
  if (!(shop.sure && shop.sure.id === k.id && now < shop.sure.until)) { shop.sure = { id: k.id, until: now + 2.5 }; tapFx(S); return; }
  shop.sure = null;
  if (buy(k.id)) { S.haptic('success'); S.sound.play('bell', { tone: 12, gain: .35 }); }
}
function drawShop(S, ctx) {
  const { w, h, t, s } = S, cx = w / 2, k = SKINS[shop.i], B = shopSpots(S), have = owned.has(k.id), using = skin === k;
  const dt = shop.last == null ? 0 : Math.min(.05, t - shop.last); shop.last = t;
  ctx.fillStyle = rgba(BACK, .93); ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle'; ctx.lineCap = 'round';
  icon.sparkle(ctx, cx, h * .1, 26 * s, '#fff');
  coin(ctx, wallet, cx, h * .1 + 34 * s, 16 * s, rgba(GOLD_HI, 1), s);
  // 미리보기: 원을 그리며 도는 공. 4.4초 가운데 뒤 1.7초는 관통 모습.
  const u = t % 4.4, hotNow = u > 2.7, n = Math.floor((u - 2.7) / .11), py = h * .4, R = 66 * s, w0 = 2.9, a = t * w0;
  const x = cx + Math.cos(a) * R, y = py + Math.sin(a) * R, vx = -Math.sin(a) * R * w0, vy = Math.cos(a) * R * w0;
  const [lo, hi] = hotNow ? k.hot(t, Math.max(0, n)) : skinCols(k), r = BALL_R * 1.7 * s * (hotNow ? 1.25 : 1);
  ctx.strokeStyle = rgba(BLUE_HI, .12); ctx.lineWidth = s; ctx.beginPath(); ctx.arc(cx, py, R, 0, TAU); ctx.stroke();
  const span = w0 * TRAIL_T * k.trail[0] * 2.6 * (hotNow ? 1.7 : 1);
  trailStyle(ctx, k, r, a * R);
  for (let i = 0; i < 10; i++) { // 꼬리: 뒤로 갈수록 가늘고 옅게
    ctx.strokeStyle = rgba(trailColor(k, i * .5, t, i < 3 ? hi : lo), (k.base ? .8 : .5) * (1 - i / 10)); ctx.lineWidth = r * 1.5 * k.trail[1] * (hotNow ? 1.5 : 1) * (1 - i / 11);
    ctx.lineDashOffset = (a - span * (i + 1) / 10) * R; // 무늬를 자리에 붙인다
    ctx.beginPath(); ctx.arc(cx, py, R, a - span * (i + 1) / 10, a - span * i / 10 + .02); ctx.stroke();
  }
  trailReset(ctx);
  const o = { x, y, vx, vy, lo, hi, t, dt, hot: hotNow, rnd: S.R, acc: shop.acc, n: Math.max(0, n), emit: q => shop.fx.emit(q), ring: (px, py2) => shop.puffs.push({ x: px, y: py2, age: 0 }) };
  shed(k, o);
  if (hotNow && n !== shop.burst) { shop.burst = n; pierceBurst(k, o); if (n % 3 === 0) shop.marks.push(pierceMark(k, o)); }
  for (const m of shop.marks) m.age += dt;
  shop.marks = shop.marks.filter(m => m.age < m.life);
  drawMarks(ctx, shop.marks, r * .55);
  if (hotNow) drawAura(ctx, k, { x, y, r, ang: Math.atan2(vy, vx), t, lo, hi, al: 1 });
  shop.fx.update(dt); shop.fx.draw(ctx, { additive: true, sizeMul: 1.5 * s });
  for (const p of shop.puffs) { p.age += dt; const q = p.age / .45; ctx.strokeStyle = rgba(hi, .7 * (1 - q)); ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.arc(p.x, p.y, (5 + 20 * q) * s, 0, TAU); ctx.stroke(); }
  shop.puffs = shop.puffs.filter(p => p.age < .45);
  drawBall(ctx, k, { x, y, r: r * (k.base ? 1.35 : 1), ang: Math.atan2(vy, vx), t, lo, hi, al: 1, crisp: !!k.base });
  label(ctx, '‹', B.prev.x, B.prev.y, 40 * s, 300, 'rgba(255,255,255,.7)', 'rgba(0,0,0,0)', s);
  label(ctx, '›', B.next.x, B.next.y, 40 * s, 300, 'rgba(255,255,255,.7)', 'rgba(0,0,0,0)', s);
  label(ctx, k.name[LANG] || k.name.ko, cx, h * .6, 26 * s, 800, '#fff', 'rgba(0,0,0,.5)', s);
  SKINS.forEach((q, i) => { // 가진 것은 찬 점, 없는 것은 빈 점
    const dx = cx + (i - (SKINS.length - 1) / 2) * 14 * s;
    ctx.beginPath(); ctx.arc(dx, h * .6 + 32 * s, (i === shop.i ? 3.6 : 2.4) * s, 0, TAU);
    if (owned.has(q.id)) { ctx.fillStyle = `rgba(255,255,255,${i === shop.i ? 1 : .45})`; ctx.fill(); }
    else { ctx.strokeStyle = `rgba(255,255,255,${i === shop.i ? 1 : .45})`; ctx.lineWidth = s; ctx.stroke(); }
  });
  // 단추: 사용 중 / 사용 / 값. 값 단추는 한 번 누르면 금빛 확인 상태가 되고 다시 누르면 산다.
  const b = B.act, rr = b.h / 2, can = have ? !using : wallet >= k.price;
  const sure = !have && shop.sure && shop.sure.id === k.id && t < shop.sure.until, noAge = shop.no != null ? t - shop.no : 9;
  ctx.save(); squash(S, ctx, b);
  if (noAge < .4) ctx.translate(Math.sin(noAge * 60) * 6 * s * (1 - noAge / .4), 0); // 모자람: 좌우로 떨림
  ctx.beginPath(); ctx.arc(b.x - b.w / 2 + rr, b.y, rr, Math.PI / 2, Math.PI * 1.5); ctx.arc(b.x + b.w / 2 - rr, b.y, rr, -Math.PI / 2, Math.PI / 2); ctx.closePath();
  if (sure) { ctx.fillStyle = rgba(GOLD_HI, 1); ctx.fill(); }
  else if (can) { ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.fill(); } else { ctx.strokeStyle = noAge < .8 ? 'rgba(255,90,100,.9)' : 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.4 * s; ctx.stroke(); }
  const ink = can ? rgba(BACK, 1) : noAge < .8 ? 'rgba(255,110,120,1)' : 'rgba(255,255,255,.5)';
  if (have) icon.check(ctx, b.x, b.y, 24 * s, ink);
  else if (sure) { coin(ctx, k.price, b.x - 16 * s, b.y, 18 * s, ink, 0); icon.check(ctx, b.x + 46 * s, b.y, 20 * s, ink); }
  else coin(ctx, k.price, b.x, b.y, 18 * s, ink, 0);
  ctx.restore();
  if (!have && !can) coin(ctx, wallet, cx, b.y + 44 * s, 13 * s, noAge < .8 ? 'rgba(255,110,120,1)' : 'rgba(255,255,255,.45)', 0, noAge < .8 ? 1 : .45); // 가진 수를 값 아래에 보여 준다.
  ctx.save(); squash(S, ctx, B.close); icon.close(ctx, B.close.x, B.close.y, 22 * s, 'rgba(255,255,255,.6)'); ctx.restore();
}

const currentCombo = () => { const b = activeBall(); return b && W.T - b.lastBreak < COMBO_T ? b.chain : 0; };
// 콤보가 끊기기까지 남은 시간(1 → 0). 벽을 깰 때마다 1로 돌아간다.
const comboLeft = () => { const b = activeBall(); return b ? clamp(1 - (W.T + acc - b.lastBreak) / COMBO_T, 0, 1) : 0; };
// 관통 게이지: 콤보가 살아 있는 동안만 찬다.
const chargeNow = b => (b.pierce > 0 ? PIERCE_NEED : currentCombo() > 0 ? b.charge || 0 : 0);

// 콤보 목표는 숫자와 작은 막대로, 조작 설명은 시작 화면에만 둔다.
function drawProgress(S, ctx) {
  if (!playing(S)) return;
  const s = S.s, y = CY + (R_OUT_MAX + 30) * S.s;
  ctx.save(); ctx.textBaseline = 'middle';
  const chain = currentCombo(), target = (Math.floor(chain / 100) + 1) * 100;
  const m = comboMult(chain);
  label(ctx, `${chain} / ${target} COMBO${m > 1 ? `  ×${m}` : ''}`, CX, y + 23 * s, 11 * s, 700, rgba(VERM_HI, .8), rgba(VERM, .25), s);
  if (multUp) { // 배수가 오른 순간: 금빛 ×n이 콤보 글자 위로 떠오르며 사라진다.
    const k = multUp.age / .9, pop = 1 + .35 * Math.max(0, 1 - multUp.age / .15);
    label(ctx, `×${multUp.m}`, CX, y + (6 - 18 * k) * s, 22 * pop * s, 800, rgba(GOLD_HI, 1 - k * k), 'rgba(0,0,0,.6)', s);
  }
  // 콤보가 끊기기까지 남은 시간: 가운데로 줄어드는 막대. 벽을 깨면 다시 꽉 차고, 얼마 안 남으면 붉어진다.
  const left = comboLeft(), half = 52 * left * s;
  ctx.lineWidth = 2 * s; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(BLUE_HI, .18);
  ctx.beginPath(); ctx.moveTo(CX - 52 * s, y + 36 * s); ctx.lineTo(CX + 52 * s, y + 36 * s); ctx.stroke();
  if (chain > 0 && left > 0) {
    ctx.strokeStyle = rgba(mixc(HOT, VERM_HI, clamp(left * 3 - .15, 0, 1)), .9); ctx.lineWidth = (left < .34 ? 3 : 2) * s;
    ctx.beginPath(); ctx.moveTo(CX - half, y + 36 * s); ctx.lineTo(CX + half, y + 36 * s); ctx.stroke();
  }
  // 관통 게이지(금빛): 깬 만큼 차고, 뚫는 동안 남은 겹만큼 줄어든다.
  const b = activeBall();
  if (b) {
    const on = hot(b), fill = b.pierce > 0 ? b.pierce / pierceCount(b.pierces - 1) : chargeNow(b) / PIERCE_NEED;
    ctx.strokeStyle = rgba(GOLD, .16); ctx.lineWidth = (on ? 3 : 2) * s;
    ctx.beginPath(); ctx.moveTo(CX - 52 * s, y + 45 * s); ctx.lineTo(CX + 52 * s, y + 45 * s); ctx.stroke();
    if (fill > 0) {
      ctx.strokeStyle = rgba(on ? GOLD_HI : GOLD, on ? .8 + .2 * Math.sin(S.t * 14) : .8);
      ctx.beginPath(); ctx.moveTo(CX - 52 * s, y + 45 * s); ctx.lineTo(CX + (-52 + 104 * clamp(fill, 0, 1)) * s, y + 45 * s); ctx.stroke();
    }
  }
  ctx.restore();
}

export default {
  meta: {
    title: tr('title'),
    howto: '당겨서 쏘기 · 누르면 슬로우 · 다시 당겨 꺾기 · 60콤보를 이으면 자동 관통',
    desc: '한 공으로 끝없이 들어오는 고리를 부숩니다. 긴 통로에서는 와르르, 짧은 금빛 통로에서는 연달아 꺾으세요. 벽이 붉은 위험선까지 조여 오면 끝납니다.',
    game: '첫 판은 튜토리얼이 조작을 알려 줍니다. 아무 데나 누르면 공과 벽이 함께 느려집니다. 당겨 놓으면 방향을 바꿉니다. 당겼다가 누른 자리로 돌아와 놓으면 꺾지 않고 슬로우만 풀립니다. 벽이 좁아지기 전에 탈출하세요. 콤보를 끊지 않고 60겹을 깨면 잠깐 멈췄다가 공이 저절로 벽 수십 겹을 뚫습니다. 한동안 벽을 못 깨면 콤보가 끊깁니다. 100콤보를 이어 다음 테마를 여세요. 꺾기 횟수 제한은 없습니다.',
  },

  setup(S) {
    layout(S);
    sparks = new Particles(420);
    bloom = new Bloom(S, { strength: 0.95, wide: 0.75 });
    grain = new Grain(S.rand, { alpha: 0.045 });
    S.sound.pad(true);
    loadSave();
    // 마우스·키보드가 있는 웹에서는 튜토리얼이 방향키 조작을 알려 준다(폰 앱은 터치).
    fine = !!globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    if (fine) this.meta.howto = '←→ 돌려 겨냥 · 떼면 발사·꺾기 · ↑ 슬로우만 · ↓ 취소 · 60콤보를 이으면 자동 관통';
    // 오른쪽 위 일시정지. 다시 시작은 화면 아무 데나 탭(공통 틀).
    bgLayer = globalThis.document?.createElement ? document.createElement('canvas') : null; if (bgLayer && !bgLayer.getContext) bgLayer = null;
    bgNext = bgLayer ? document.createElement('canvas') : null; bgShown = -1; bgNextOf = -1;
    pauseButton?.remove();
    pauseButton = document.createElement('button');
    pauseButton.type = 'button'; pauseButton.hidden = true; pauseButton.className = 'press';
    pauseButton.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" style="display:block;margin:auto"><path d="M5 3v10M11 3v10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>'; // 다른 단추와 같은 흰 선
    pauseButton.setAttribute('aria-label', tr('paused'));
    pauseButton.style.cssText = `position:absolute;right:14px;top:calc(env(safe-area-inset-top) + 12px);z-index:6;width:44px;height:44px;padding:0;border:1px solid rgba(255,255,255,.3);border-radius:22px;background:rgba(0,0,0,.28);color:rgba(255,255,255,.8);font:700 15px ${FONT};cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;`;
    pauseButton.addEventListener('click', () => { if (playing(S) && !S.game.paused) { S.game.paused = true; finger = null; syncPauseButton(S); tapFx(S); } });
    S.canvas.parentElement.appendChild(pauseButton);
    // 공통 stage의 pointercancel→up보다 먼저 취소한다. OS가 끊은 터치를 발사로 취급하지 않는다.
    S.canvas.addEventListener?.('pointercancel', (e) => { if (finger?.id === e.pointerId) finger = null; });
    FX = {
      bounce: (b, g, c, vn) => bounceFx(S, b, g, c, vn),
      armed: b => armedFx(S, b),
      spawn: g => Object.assign(g, ringState(S, g, g.id, S.t - FORM_T)),
      shatter: (g, b, a, x, pierced) => shatter(S, g, b, a, x, pierced),
      section: (g, b) => onSection(S, g, b),
      crush: () => { if (playing(S)) S.game.end(); },
    };
    // 확인용(규칙 검사·봇): 판·공·예측(실제와 같은 stepWorld)
    S.puzzle = {
      get phase() { return phase; }, get totalBroken() { return stats.breaks; },
      get viewRadius() { return viewR; }, get zoom() { return zoom; },
      get targetWalls() { return wallCount(W.broken); }, get T() { return W.T; },
      get heat() { return heatNow(); }, get over() { return W.over; },
      get loaded() { return canFire(); }, get canRedirect() { return canRedirect(); },
      get redirecting() { return redirecting(); }, get slow() { return redirecting(); },
      get rings() { return W.rings.map(({id,cx,cy,r,ang,gapW,bank,group,slot,count,mode,controlStep,rhythm}) => ({id,cx,cy,r,ang,gapW,bank,group,slot,count,mode,controlStep,rhythm})); },
      get balls() { return W.balls.map(({x,y,vx,vy,hits,broke,chain,pts,redirects,live,charge,pierce,pierces}) => ({x,y,vx,vy,hits,broke,chain,pts,redirects,live,charge,pierce,pierces})); },
      get aim() { return finger ? { kind: finger.kind, armed: pullOn(), th: pullAng(), len: pullLen(), ghost: finger.ghost } : null; },
      get stats() { return { ...stats }; }, set runBreaks(n) { stats.breaks = n; }, /* runBreaks: 검사용(지갑은 이번 판에 깬 겹 수로 쌓인다) */ get hold() { return hold; },
      get combo() { return currentCombo(); }, get comboLeft() { return comboLeft(); }, get gauge() { const b = activeBall(); return b ? chargeNow(b) : 0; },
      get wallet() { return wallet; }, set wallet(n) { wallet = n; keep.set(WALLET_KEY, String(n)); },
      get skin() { return skin.id; }, get owned() { return [...owned]; }, get shop() { return shop ? SKINS[shop.i].id : null; },
      get skinSpot() { return skinSpot(S); }, get shopSpots() { return shopSpots(S); },
      buy, equip, resetSave() { mem.clear(); loadSave(); },
      get gearSpot() { return gearSpot(S); }, get quality() { return quality; },
      nextTheme() { stats.themes++; }, // 확인용: 테마를 하나 넘긴다
      get music() { return { n: musicN }; },
      get tutorial() { return tut ? { step: tut.step, waiting: tutWait() } : null; },
      set tutorial(on) { tutForce = !!on; },
      get helpSpot() { return helpSpot(S); },
      get theme() { return { level: theme, index: themeIndex(), count: THEMES.length, id: SCENES[themeIndex()].id, style: SCENES[themeIndex()].deco, colors: [BLUE, BLUE_HI, VERM, VERM_HI, BACK].map(c => [...c]) }; },
      get rendered() { return { balls: W.balls.map(b => { const p = rendered(b); return { x: p.x, y: p.y }; }), rings: W.rings.map(g => ({ id: g.id, r: rendered(g).r })) }; },
      get launch() { return launchPos(); },
      get suggested() { return aimForGap(W); },
      guide: (th, resume) => guidePath(th, resume),
    };
  },

  // 새 판. 시작 화면을 그리려고 setup 직후에도 한 번 불림
  start(S) {
    layout(S);
    frags = []; waves = []; flashes = []; taps = []; puffs = []; marks = []; combo = null; multUp = null; sched = [];
    sparks = new Particles(420);
    busy = 0; core = 0; sndAt = -1; shake = 0; flow = 0; flowTo = 0; beat = 0; inDanger = false; warnAt = -9; crush = null;
    finger = null; charge = 1; nudge = 0; acc = 0; attractT = 1.4; punch = 0; hold = 0; lastCombo = 0;
    keys = { left: false, right: false, up: false, held: 0 };
    stats = { shots: 0, redirects: 0, breaks: 0, direct: 0, banked: 0, chainMax: 0, multMax: 0, cancels: 0, blocked: 0, sections: 0, themes: 0, pierces: 0, last: null };
    // 판마다 시작 테마가 하나씩 넘어간다. 메인 화면은 다음 판의 테마로 보인다.
    themeBase = (+store.get(THEME_KEY) || 0) % THEMES.length;
    shop = null;
    if (playing(S)) {
      banked = 0;
      store.set(THEME_KEY, String((themeBase + 1) % THEMES.length));
      tut = wantTut() ? { step: 'fire', age: 0 } : null; tutForce = false;
    } else tut = null;
    loadFlow(S);
    flow = flowTo;
    musicN = 0; playMusic(S);
    syncPauseButton(S);
  },

  resize(S) { layout(S); },

  // 메인 화면: 뒤에서는 자동 시연이 돌고, 위에는 표식·이름·최고 기록·시작 단추만 둔다. 조작 설명은 첫 판 튜토리얼이 한다.
  drawReady(S, ctx, G) {
    if (shop) { drawShop(S, ctx); return; }
    const { w, h, t, s } = S, cx = w / 2;
    ctx.fillStyle = rgba(BACK, .72); ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = 'middle'; ctx.lineCap = 'round';
    // 표식(앱 아이콘과 같은 그림): 틈이 한 줄로 난 고리 셋, 그 사이로 공이 되풀이해 빠져나간다.
    const ey = h * .33, A = -Math.PI * .29, u = (t % 1.9) / 1.9, reach = 116;
    [34, 58, 82].forEach((r, i) => {
      const gap = .78 - i * .14, k = u * reach > r + 4 ? clamp(1 - (u * reach - r) / 26, .3, 1) : 1;
      ctx.strokeStyle = rgba(BLUE, .32 * k); ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.arc(cx, ey, r * s, A + gap / 2, A - gap / 2 + TAU); ctx.stroke();
      ctx.strokeStyle = rgba(BLUE_HI, .95 * k); ctx.lineWidth = 1.8 * s;
      ctx.beginPath(); ctx.arc(cx, ey, r * s, A + gap / 2, A - gap / 2 + TAU); ctx.stroke();
    });
    const d = u * reach * s, bx = cx + Math.cos(A) * d, by = ey + Math.sin(A) * d, fade = clamp((1 - u) * 5, 0, 1) * clamp(u * 8, 0, 1);
    const tail = ctx.createLinearGradient(cx, ey, bx, by);
    tail.addColorStop(0, rgba(VERM, 0)); tail.addColorStop(1, rgba(VERM_HI, .8 * fade));
    ctx.strokeStyle = tail; ctx.lineWidth = 4 * s; ctx.beginPath(); ctx.moveTo(cx, ey); ctx.lineTo(bx, by); ctx.stroke();
    const rg = ctx.createRadialGradient(bx, by, 0, bx, by, 11 * s);
    rg.addColorStop(0, rgba([255, 250, 245], fade)); rg.addColorStop(.4, rgba(VERM_HI, fade)); rg.addColorStop(.75, rgba(VERM, .9 * fade)); rg.addColorStop(1, rgba(VERM, 0));
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(bx, by, 11 * s, 0, TAU); ctx.fill();

    { // 이름: 넓게 벌린 가는 로마자(두 언어 공통)
      const word = 'RINGFALL', gap = 13 * s; ctx.font = `300 ${27 * s}px ${FONT}`;
      const ws = [...word].map(ch => ctx.measureText(ch).width), total = ws.reduce((p, q) => p + q, 0) + gap * (word.length - 1);
      let x0 = cx - total / 2;
      [...word].forEach((ch, i) => { label(ctx, ch, x0 + ws[i] / 2, ey + 142 * s, 27 * s, 300, '#fff', rgba(BLUE, .8), s); x0 += ws[i] + gap; });
    }
    if (G.best > 0) label(ctx, `BEST  ${G.best}`, cx, ey + 176 * s, 14 * s, 700, rgba(BLUE_HI, .8), 'rgba(0,0,0,.5)', s);
    if (walletShown == null || walletShown > wallet) walletShown = wallet;
    if (walletShown < wallet) walletShown = Math.min(wallet, walletShown + Math.max(1, (wallet - walletShown) * .06)); // 번 만큼 올라가는 것이 보인다.
    if (wallet > 0) coin(ctx, Math.floor(walletShown), cx, ey + 200 * s, (walletShown < wallet ? 16 : 14) * s, rgba(GOLD_HI, walletShown < wallet ? 1 : .9), s);
    // 시작 단추(화면 어디를 눌러도 시작된다)
    const by0 = h * .74, beat = .5 + .5 * Math.sin(t * 3.2), br = (36 + 1.5 * beat) * s;
    ctx.save(); squash(S, ctx, playSpot(S));
    ctx.beginPath(); ctx.arc(cx, by0, br, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${.92 + .08 * beat})`; ctx.fill();
    icon.play(ctx, cx + 2 * s, by0, 30 * s, rgba(BACK, 1)); ctx.restore();
    // 스킨: 상점을 연다. 조작법: 누르면 튜토리얼과 함께 시작한다. 설정: 효과음·진동.
    const sp = skinSpot(S), hp = helpSpot(S), gp = gearSpot(S);
    for (const q of [sp, hp, gp]) {
      ctx.save(); squash(S, ctx, q); icon.ring(ctx, q.x, q.y, 22 * s, 'rgba(255,255,255,.3)');
      if (q === sp) icon.sparkle(ctx, q.x, q.y, 26 * s, 'rgba(255,255,255,.85)');
      else if (q === hp) label(ctx, '?', q.x, q.y + s, 19 * s, 600, 'rgba(255,255,255,.85)', 'rgba(0,0,0,0)', s);
      else icon.gear(ctx, q.x, q.y, 24 * s, 'rgba(255,255,255,.85)');
      ctx.restore();
    }
  },

  // 메인 화면에서 누른 자리. true를 돌려주면 판을 시작하지 않는다(상점 조작).
  readyDown(S, p) {
    if (shop) {
      const B = shopSpots(S);
      if (inside(p, B.close)) { shop = null; tapFx(S); }
      else if (inside(p, B.act)) shopAct(S);
      else if (inside(p, B.prev)) { shop.i = (shop.i + SKINS.length - 1) % SKINS.length; shop.sure = null; tapFx(S); }
      else if (inside(p, B.next)) { shop.i = (shop.i + 1) % SKINS.length; shop.sure = null; tapFx(S); }
      return true;
    }
    if (inside(p, skinSpot(S))) { openShop(); tapFx(S); return true; }
    if (inside(p, gearSpot(S)) && S.game) { S.game.menu = 'settings'; tapFx(S); return true; }
    if (inside(p, helpSpot(S))) tutForce = true;
    return false;
  },

  // 광고를 보고 이어하기: 방을 처음 크기로 넓히고 다시 쏘는 자리에서 기다린다. 점수·깬 겹 수는 그대로.
  revive(S) {
    reviveWorld(W);
    crush = null; phase = 'aim'; charge = 1; finger = null; hold = 0; punch = 0; lastCombo = 0; inDanger = false; guideCache = null;
    previous.clear(); acc = 0;
    viewR = Math.max(VIEW_REST, room().r + Math.hypot(room().cx, room().cy) + 30); layout(S);
    core = 1; S.haptic('success'); S.sound.play('bell', { tone: 9, gain: .35 });
  },

  onLeave(S) { bank(S); },
  // 광고 보고 번 재화 2배: 이번 판에 번 만큼을 한 번 더 얹는다(판마다 한 번은 game.js가 막는다).
  doubleOffer() { return banked; },
  doubleReward() { if (banked > 0) { wallet += banked; keep.set(WALLET_KEY, String(wallet)); } },

  // 진행 중인 판을 저장할 값. 번 고리는 이때 지갑에 넣어 둔다(판 도중 앱이 꺼져도 남는다).
  snapshot(S) {
    if (!playing(S) || W.over || tut || (phase !== 'aim' && phase !== 'flight')) return null;
    bank(S);
    return {
      v: 1, phase, viewR, banked, themeBase, stats: { ...stats, last: null },
      world: { ...W, rings: W.rings.map(g => ({ ...g, hits: [] })),
        balls: W.balls.filter(b => b.live).map(({ trail, drawn, at, shed: _s, ...b }) => b) },
    };
  },
  // 저장된 판을 되살린다(start 직후에 불린다). 값이 이상하면 false.
  restore(S, d) {
    const num = v => typeof v === 'number' && Number.isFinite(v), wd = d?.world;
    if (!d || d.v !== 1 || !wd || !Array.isArray(wd.rings) || !wd.rings.length || !Array.isArray(wd.balls)) return false;
    if (!wd.rings.every(g => g && num(g.r) && num(g.cx) && num(g.cy) && num(g.ang) && num(g.gapW))) return false;
    if (!wd.balls.every(b => b && num(b.x) && num(b.y) && num(b.vx) && num(b.vy))) return false;
    if (!num(wd.T) || !num(wd.broken) || !num(d.viewR) || (d.phase !== 'aim' && d.phase !== 'flight')) return false;
    W = { ...wd, over: false, rings: wd.rings.map(g => ({ ...g, born: S.t - FORM_T, exc: 0, wx: 0, wv: 0, w: 0, hits: [], alive: true })),
      balls: wd.balls.map(b => ({ ...b, born: S.t, fade: null, pulse: 0, trail: [], tl: undefined })) };
    phase = W.balls.length ? 'flight' : 'aim'; viewR = d.viewR; layout(S);
    banked = Math.max(0, Math.floor(+d.banked || 0));
    if (d.stats && typeof d.stats === 'object') stats = { ...stats, ...d.stats, last: null };
    if (num(d.themeBase)) themeBase = Math.abs(Math.floor(d.themeBase)) % THEMES.length;
    resetTheme(); tut = null; finger = null; crush = null; charge = 1; acc = 0; previous.clear(); guideCache = null;
    musicN = songFor(theme); playMusic(S);
    return true;
  },

  update(S, dt) {
    layout(S); nowT = S.t;
    if (S.game?.paused) { finger = null; return; }
    if (playing(S)) watchFrames(S, dt);
    const t = S.t, play = playing(S), state = S.game?.state;
    if (finger?.key) {
      const dir = finger.rest ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (!finger.turned) finger.th = heading(); // 아직 안 돌렸으면 공이 튕겨도 지금 가는 길을 보여 준다.
      if (dir) {
        keys.held += dt;
        finger.th = wrap(finger.th + dir * (KEY_SLOW + (KEY_FAST - KEY_SLOW) * clamp(keys.held / KEY_RAMP, 0, 1)) * dt);
        finger.turned = true;
      } else keys.held = 0;
    }
    // 남은 시간은 0~DT로 보존해서 물리 스텝 사이에도 화면 위치를 이어 그린다.
    // 관통 직전에는 세계가 완전히 멈췄다가 터진다.
    const frozen = hold > 0;
    if (frozen && (hold -= dt) <= 0) { hold = 0; pierceGo(S); }
    if (tut && play) {
      tut.age += dt;
      if (tut.step === 'fire' && stats.shots > 0) tut = { step: 'turn', age: 0 };
      else if (tut.step === 'turn' && stats.redirects > 0) { store.set(TUT_KEY, '1'); tut = { step: 'combo', age: 0 }; }
      else if (tut.step === 'combo' && tut.age > TUT_DUR.combo) tut = { step: 'pierce', age: 0, p0: stats.pierces, done: null, end: 0 };
      else if (tut.step === 'pierce') {
        const b = activeBall();
        if (tut.done == null && stats.pierces > tut.p0) tut.done = tut.age;
        if (tut.done == null && b && b.pierce === 0 && hold <= 0) b.charge = Math.max(b.charge || 0, PIERCE_NEED - TUT_PIERCE_LEFT); // 콤보가 끊겨 0이 돼도 다시 채운다.
        if (tut.done != null && !(b && b.pierce > 0) && hold <= 0) tut.end += dt; // 관통이 다 끝난 뒤부터 센다.
        if (tut.end > TUT_PIERCE_AFTER || (tut.done == null && tut.age > TUT_PIERCE_MAX)) tut = { step: 'danger', age: 0 };
      }
      else if (tut.step === 'danger' && tut.age > TUT_DUR.danger) tut = null;
    }
    const worldDt = frozen || tutWait() ? 0 : dt * (redirecting() ? SLOW : punch > 0 ? .2 : 1);
    if (!frozen) punch = Math.max(0, punch - dt);
    if (S.calm) punch = 0;
    acc = Math.min(4 * DT, acc + worldDt);
    const n = Math.floor((acc + 1e-9) / DT);
    acc = Math.max(0, acc - n * DT);
    for (let k = 0; k < n; k++) physStep(S);
    updateTheme(dt);
    if (play && songFor(theme) !== musicN) { musicN = songFor(theme); playMusic(S); }
    const cnow = currentCombo();
    if (lastCombo >= 5 && cnow === 0 && play) { sfx(S, 'tick', { tone: 0, gain: .3 }); buzz(S, 'soft'); }
    lastCombo = cnow;

    updateFlow(S, worldDt);
    syncPauseButton(S);

    flow += (flowTo - flow) * (1 - Math.exp(-3.5 * worldDt));
    nudge *= Math.exp(-14 * dt);
    for (const g of W.rings) {
      g.exc *= Math.exp(-4.5 * dt);
      g.wv += (-900 * g.wx - 11 * g.wv) * dt; g.wx += g.wv * dt; // 고리 떨림(스프링)
      for (const hh of g.hits) hh.age += dt;
      if (g.hits.length && g.hits[0].age > 0.6) g.hits = g.hits.filter((hh) => hh.age < 0.6);
    }
    if (sched.length) {
      sched = sched.filter((e) => {
        if (t < e.at) return true;
        if (e.ring.alive) { e.ring.wv += 42 * e.amp; e.ring.exc = Math.min(1.2, e.ring.exc + 0.3 * e.amp); }
        return false;
      });
    }
    for (const fr of frags) { fr.age += dt; const d = Math.exp(-2.6 * dt); fr.vx *= d; fr.vy *= d; fr.x += fr.vx * dt; fr.y += fr.vy * dt; }
    frags = frags.filter((fr) => fr.age < fr.life);
    for (const w of waves) w.age += dt;
    waves = waves.filter((w) => w.age < WAVE_T);
    for (const fl of flashes) fl.age += dt;
    flashes = flashes.filter((fl) => fl.age < (fl.big ? 0.45 : 0.32));
    for (const p of taps) p.age += dt;
    taps = taps.filter((p) => p.age < 0.5);
    for (const p of puffs) p.age += dt;
    for (const m of marks) m.age += dt;
    marks = marks.filter(m => m.age < m.life);
    puffs = puffs.filter((p) => p.age < 0.45);
    if (combo && (combo.age += dt) > 0.85) combo = null;
    if (multUp && (multUp.age += dt) > 0.9) multUp = null;
    sparks.update(dt);
    core *= Math.exp(-5 * dt);
    busy *= Math.exp(-3 * dt);
    shake *= Math.exp(-7 * dt);
    for (const b of W.balls) {
      b.pulse *= Math.exp(-9 * dt);
      if (b.fade != null) b.fade += dt;
      const p = rendered(b);
      b.trail.push({ x: p.x, y: p.y, t });
      b.tl = trailT(b) + (trailGoal(b) - trailT(b)) * Math.min(1, dt * 5);
      while (b.trail.length > 2 && b.trail[1].t < t - trailMax()) b.trail.shift();
      if (b.live && hold <= 0 && !tutWait() && qNow() > 0) {
        const [lo, hi] = ballCols(b);
        shed(skin, { x: p.x, y: p.y, vx: b.vx, vy: b.vy, lo, hi, t, dt, hot: hot(b), rnd: S.R, acc: (b.shed ||= {}),
          emit: emitFx, ring: (x, y) => puffs.push({ x, y, age: 0 }) });
      }
      if (b.fade == null && !b.live && Math.hypot(b.x, b.y) * zoom > 700) b.fade = 0.35; // 축소된 화면에서도 충분히 벗어난 뒤 제거
    }
    if (W.balls.some((b) => b.fade != null && b.fade >= 0.35)) W.balls = W.balls.filter((b) => b.fade == null || b.fade < 0.35);

    // 좁아진 방: 붉게 맥박·심장 소리. 들어설 때만 warning 진동 한 번
    const heat = crush ? 0 : heatNow(S);
    if (heat > 0) {
      if (!inDanger) {
        inDanger = true; beat = 0;
        if (play && t - warnAt > 1) { warnAt = t; S.haptic('warning'); sfx(S, 'thud', { tone: 0, gain: 0.22 }); }
      } else {
        beat += dt * (1.2 + 2 * heat);
        if (beat >= 1) { beat -= 1; sfx(S, 'thud', { tone: 0, gain: 0.08 + 0.1 * heat }); }
      }
    } else inDanger = false;

    // 시작 화면은 같은 공을 계속 꺾어 두 리듬을 보여 준다(점수·소리 없음).
    if (state === 'ready') {
      if (W.over) { this.start(S); return; }
      attractT -= dt;
      if (attractT <= 0) {
        attractT = .65;
        if (canFire()) fire(S, aimForGap(W));
        else if (canRedirect() && (activeBall().dry || room().mode === 'control')) redirect(S, aimForGap(W));
      }
    }
  },

  draw(S, ctx) {
    const { w, h, t, s } = S;
    layout(S);
    if (S.game?.paused) finger = null; // 일시정지되면 당기던 손은 취소
    syncPauseButton(S);
    // 바탕색과 가운데 은은한 빛. 배경 겹이 있으면 겹에 함께 구워 두어 화면 전체를 두 번 덜 칠한다(2026-11-14 발열 줄이기).
    const backdrop = (g) => {
      g.fillStyle = rgba(BACK, 1); g.fillRect(0, 0, w, h);
      const bg = g.createRadialGradient(CX, CY, 0, CX, CY, 340 * S.s);
      bg.addColorStop(0, rgba(BLUE, .16)); bg.addColorStop(0.55, rgba(BLUE, .06)); bg.addColorStop(1, rgba(BLUE, 0));
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
    };
    if (!globalThis.document?.createElement || !bgLayer) backdrop(ctx);
    { // 배경 그림: 테마가 넘어갈 때 앞뒤 그림이 겹쳐 바뀐다.
      const u = themeAge / 1.2, k = u * u * (3 - 2 * u), from = themeIndex(themePrev), to = themeIndex();
      const C = { lo: BLUE, hi: BLUE_HI, acc: VERM_HI, cx: CX, cy: CY };
      const every = qNow() > 1 ? 2 : 4; // 느린 움직임이라 걸러 그려도 눈에 띄지 않는다. 효과 단계가 낮으면 더 드물게
      if (!globalThis.document?.createElement || !bgLayer) { if (from === to) paintScene(S, ctx, to, 1, C); else { paintScene(S, ctx, from, 1 - k, C); paintScene(S, ctx, to, k, C); } }
      else {
        const bw = Math.round(w * BG_RES), bh = Math.round(h * BG_RES);
        for (const L of [bgLayer, bgNext]) if (L.width !== bw || L.height !== bh) { L.width = bw; L.height = bh; bgAge = every; bgShown = -1; }
        const paintTo = (L, index) => { const bx = L.getContext('2d'); bx.setTransform(BG_RES, 0, 0, BG_RES, 0, 0); backdrop(bx); paintScene(S, bx, index, 1, C); }; // 겹은 불투명(바탕색까지 구움)
        const due = ++bgAge >= every; if (due) bgAge = 0;
        if (from === to) {
          if (bgShown !== to && bgNextOf === to) { [bgLayer, bgNext] = [bgNext, bgLayer]; bgShown = to; } // 넘어가기가 끝나면 새 그림의 겹을 그대로 이어 쓴다.
          if (due || bgShown !== to) { paintTo(bgLayer, to); bgShown = to; }
          ctx.drawImage(bgLayer, 0, 0, w, h);
        } else {
          // 넘어가는 동안: 앞 그림은 그려 둔 겹을 그대로 두고(다시 그리지 않는다), 새 그림만 걸러 그려 겹쳐 올린다.
          // 전에는 두 그림을 매 프레임 다시 그려서 테마가 바뀔 때 끊겼다(2026-11-13).
          if (bgShown !== from) { paintTo(bgLayer, from); bgShown = from; }
          if (due || bgNextOf !== to) { paintTo(bgNext, to); bgNextOf = to; }
          ctx.drawImage(bgLayer, 0, 0, w, h); // 두 겹 모두 불투명이라 앞 그림 위에 새 그림을 k만큼 올리면 (1-k)·앞 + k·새가 된다.
          ctx.globalAlpha = k; ctx.drawImage(bgNext, 0, 0, w, h); ctx.globalAlpha = 1;
        }
      }
    }
    const deco = SCENES[themeIndex(themeAge < .6 ? themePrev : theme)].deco;
    const [GATE, GATE_HI] = gateColors(BLUE);
    const quiet = S.calm ? 0 : 1, shx = shake * 4 * Math.sin(t * 83) * quiet, shy = shake * 4 * Math.cos(t * 71) * quiet;
    const rings = W.rings.map(rendered), balls = W.balls.map(rendered);

    ctx.save();
    ctx.translate(CX + shx * SC, CY + shy * SC); ctx.scale(SC, SC);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // 바깥 궤도 점선: 물결이 지나가면 잠깐 밝아짐
    ctx.setLineDash([1.4, 11]); ctx.lineWidth = 1.1;
    orbits((r, id, al) => {
      let lit = 0;
      for (const wv of waves) { const u = wv.age / WAVE_T, d = (wv.r + WAVE_D * ease.outCubic(u) - r) / 16; lit += Math.exp(-d * d) * (1 - u); }
      lit = Math.min(1, lit);
      ctx.save(); ctx.rotate(t * (0.035 - 0.006 * (id & 3)) * (id % 2 ? -1 : 1) + id * 0.9);
      ctx.strokeStyle = rgba(mixc(BLUE, BLUE_HI, lit), (0.26 - 0.0003 * r * zoom + 0.6 * lit) * al);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.restore();
    });
    ctx.setLineDash([]);
    // 안쪽 벽이 닿으면 끝나는 선. 위험할 때만 드러내고 현재 방의 중심을 따른다.
    const heat = heatNow(), inner = room();
    if (inner && (heat > 0 || crush)) {
      ctx.strokeStyle = rgba(HOT, .25 + .4 * (crush ? 1 : heat)); ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([3 / zoom, 5 / zoom]);
      ctx.beginPath(); ctx.arc(inner.cx, inner.cy, DEATH_ROOM, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    // 고리: 앞장서는 끝이 밝은 가는 선 + 틈 양 끝의 주홍 점. 가장 안쪽 고리는 마지막 공이면 붉게 달아오름
    const seeR = Math.hypot(w, h) / 2 / SC + Math.hypot(CX - w / 2, CY - h / 2) / SC + 24; // 이보다 큰 고리는 화면 밖이다.
    const qd = qNow(); let decoLeft = qd > 1 ? 99 : qd > 0 ? 14 : 0; // 효과 단계가 낮으면 안쪽 고리만 무늬를 그린다.
    for (const g of rings) {
      const G = ringGeom(g, t);
      if (G.form <= 0 || G.R - Math.hypot(g.cx, g.cy) > seeR) continue;
      ctx.save(); ctx.translate(g.cx, g.cy);
      const f = G.arc / TAU, ex = Math.min(1, g.exc), H = ringHeat(S, g, t), m = H ? H.m : 0, hp = H ? H.p : 0;
      const far = G.form;
      if (H) { // 안쪽 가장자리 열기(맥박마다 밝아짐)
        const rg = ctx.createRadialGradient(0, 0, G.R * 0.3, 0, 0, G.R);
        const k = (0.4 + 0.6 * H.h) * (0.35 + 0.65 * hp);
        rg.addColorStop(0, rgba(HOT, 0)); rg.addColorStop(0.7, rgba(HOT, 0.08 * k)); rg.addColorStop(1, rgba(HOT, 0.32 * k));
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, G.R, 0, TAU); ctx.fill();
      }
      const cg = ctx.createConicGradient(G.s0, 0, 0);
      const base = g.bank ? GATE : BLUE, bright = g.bank ? GATE_HI : BLUE_HI;
      const lo = rgba(mixc(base, HOT, m), (0.28 + 0.4 * ex + 0.45 * m + 0.25 * hp) * far), mid = rgba(mixc(base, HOT, m), (0.8 + 0.2 * ex) * far);
      const hi = rgba(mixc(mixc(base, bright, 0.6 + 0.4 * ex), VERM_HI, m), far);
      if (g.w > 0) { cg.addColorStop(0, lo); cg.addColorStop(f * 0.6, mid); cg.addColorStop(f, hi); }
      else { cg.addColorStop(0, hi); cg.addColorStop(f * 0.4, mid); cg.addColorStop(f, lo); }
      cg.addColorStop(Math.min(1, f + 0.002), 'rgba(0,0,0,0)');
      ctx.strokeStyle = cg; ctx.lineWidth = (1.2 * wallWidth(deco) + 0.4 * ex + (H ? 0.8 + 1.6 * hp : 0)) / zoom; ctx.lineJoin = 'round';
      wallPath(ctx, deco, G, 1 / zoom); ctx.stroke();
      if (decoLeft-- > 0) ringDeco(ctx, deco, G, mid);
      ballLight(ctx, g, G, 0.9, 1.7);
      for (const e of [G.s0, G.s0 + G.arc]) {
        const x = Math.cos(e) * G.R, y = Math.sin(e) * G.R;
        ctx.fillStyle = rgba(VERM, 0.95 * far); ctx.beginPath(); ctx.arc(x, y, 1.8 / zoom, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(VERM_HI, far); ctx.beginPath(); ctx.arc(x, y, 0.8 / zoom, 0, TAU); ctx.fill();
      }
      ctx.lineWidth = 2;
      pulses(g, t, (c, u) => {
        ctx.strokeStyle = rgba(mixc(VERM_HI, VERM, u), 0.85 * Math.pow(1 - u, 1.6));
        ctx.beginPath(); ctx.arc(0, 0, G.R, c - 0.14, c + 0.14); ctx.stroke();
      });
      ctx.restore();
    }
    // 부서진 고리 조각
    for (const fr of frags) {
      const u = fr.age / fr.life, al = Math.pow(1 - u, 1.3);
      const col = fr.hot ? mixc(VERM_HI, VERM, Math.min(1, u * 2.2)) : mixc(BLUE_HI, BLUE, Math.min(1, u * 2.2));
      const sp = fr.span * (1 - 0.45 * u);
      ctx.save(); ctx.translate(fr.x, fr.y); ctx.rotate(fr.spin * fr.age);
      ctx.strokeStyle = rgba(col, al); ctx.lineWidth = 2.2 * (1 - 0.5 * u);
      ctx.beginPath(); ctx.arc(-Math.cos(fr.mid) * fr.r, -Math.sin(fr.mid) * fr.r, fr.r, fr.mid - sp / 2, fr.mid + sp / 2); ctx.stroke();
      ctx.restore();
    }
    for (const wv of waves) {
      const u = wv.age / WAVE_T;
      ctx.strokeStyle = rgba(BLUE_HI, 0.5 * Math.pow(1 - u, 2)); ctx.lineWidth = 2.2 * (1 - u) + 0.3;
      ctx.beginPath(); ctx.arc(wv.cx, wv.cy, wv.r + WAVE_D * ease.outCubic(u), 0, TAU); ctx.stroke();
    }
    // 부딪힌 자리: 고리 위 짧은 불빛 + 십자 반짝임
    for (const fl of flashes) {
      const u = fl.age / (fl.big ? 0.45 : 0.32), al = Math.pow(1 - u, 2);
      if (fl.ring && fl.ring.alive) {
        const g = rendered(fl.ring), c = g.ang + fl.rel, R = g.r + g.wx;
        ctx.strokeStyle = rgba(skinCols(skin)[1], al); ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(fl.ring.cx, fl.ring.cy, R, c - 0.2, c + 0.2); ctx.stroke();
      }
      const a = Math.atan2(fl.y - (fl.ring?.cy ?? 0), fl.x - (fl.ring?.cx ?? 0)), tx = -Math.sin(a), ty = Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
      const L = (fl.big ? 32 : 12 + 16 * fl.k) * (0.35 + 0.65 * (1 - u));
      ctx.strokeStyle = rgba(skinCols(skin)[1], 0.9 * al); ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(fl.x - tx * L, fl.y - ty * L); ctx.lineTo(fl.x + tx * L, fl.y + ty * L);
      ctx.moveTo(fl.x - nx * L * 0.5, fl.y - ny * L * 0.5); ctx.lineTo(fl.x + nx * L * 0.5, fl.y + ny * L * 0.5);
      ctx.stroke();
    }
    // 누른 자리: 옅은 물결(누른 위치는 방향과 상관없음 — 받았다는 표시만)
    for (const p of taps) {
      const u = p.age / 0.5;
      ctx.strokeStyle = rgba(BLUE_HI, 0.4 * (1 - u)); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 6 + 30 * ease.outCubic(u), 0, TAU); ctx.stroke();
    }
    for (const p of puffs) {
      const u = p.age / 0.45;
      ctx.strokeStyle = rgba(VERM, 0.6 * (1 - u)); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4 + 14 * ease.outCubic(u), 0, TAU); ctx.stroke();
    }
    const [lx, ly] = launchPos();
    if (core > 0.03) { ctx.strokeStyle = rgba(VERM, 0.8 * core); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(lx, ly, 4 + 22 * (1 - core), 0, TAU); ctx.stroke(); }
    // 공과 꼬리
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const b of balls) {
      const life = b.fade != null ? clamp(1 - b.fade / 0.35, 0, 1) : 1;
      const [vg, fl] = vigor(b, t);
      const [lo, hi] = ballCols(b), wide = b.pierce > 0 ? 2.1 : 1;
      const tb = skin.base ? 1.6 : 1; // 스킨 꼬리는 모양이 보이도록 더 진하게
      if (b.at) b.dist = (b.dist || 0) + Math.hypot(b.x - b.at[0], b.y - b.at[1]);
      b.at = [b.x, b.y];
      if (hot(b)) { // 관통 중: 꼬리 둘레에 넓은 빛 띠
        for (const [fk, wm, al] of [[1, 5.5, .07], [.6, 3.4, .12]]) { trailPath(ctx, b, t, fk); ctx.strokeStyle = rgba(lo, al * life * fl); ctx.lineWidth = Math.max(b.r, 3 / zoom) * wm; ctx.stroke(); }
      }
      trailStyle(ctx, skin, Math.max(b.r, 3 / zoom), b.dist || 0);
      for (const [i, [fk, wm, al, col]] of [[1, 0.28, 0.22, lo], [0.7, 0.55, 0.26, lo], [0.45, 0.8, 0.32, lo], [0.22, 1.1, 0.42, hi]].entries()) {
        trailPath(ctx, b, t, fk); ctx.strokeStyle = rgba(trailColor(skin, i, t, col), al * tb * life * fl); ctx.lineWidth = Math.max(b.r, 3 / zoom) * wm * vg * wide * skin.trail[1]; ctx.stroke();
      }
      trailReset(ctx);
    }
    ctx.restore();
    for (const b of balls) {
      const life = b.fade != null ? clamp(1 - b.fade / 0.35, 0, 1) : 1;
      const [vg, fl] = vigor(b, t);
      const base = Math.max(b.r, 3 / zoom), [lo, hi] = ballCols(b);
      const r = base * vg * (1 + 0.4 * b.pulse) * (0.4 + 0.6 * life) * (hot(b) ? 1.25 + 0.12 * Math.sin(t * 18) : 1);
      if (r <= 0.1) { b.drawn = null; continue; }
      const al = life * fl;
      b.drawn = { r, al };
      drawBall(ctx, skin, { x: b.x, y: b.y, r, ang: Math.atan2(b.vy, b.vx), t, lo, hi, al });
      // 관통 게이지: 공 둘레의 금빛 호가 깬 만큼 차오른다. 다 차면 고리가 되어 맥박친다.
      const fill = clamp(chargeNow(b) / PIERCE_NEED, 0, 1);
      if (b.live && fill > 0) {
        ctx.strokeStyle = rgba(hot(b) ? GOLD_HI : GOLD, (hot(b) ? .75 + .25 * Math.sin(t * 14) : .55) * al);
        ctx.lineWidth = (hot(b) ? 2 : 1.4) / zoom; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(b.x, b.y, base * 2.5 + (hot(b) ? 1.5 / zoom : 0), -Math.PI / 2, -Math.PI / 2 + TAU * fill); ctx.stroke();
      }
      if (b.live && hold > 0) { // 멈춘 동안 금빛 고리 둘이 공으로 모여든다.
        const u = 1 - hold / HOLD_T;
        for (const k of [0, .35]) {
          const v = clamp(u * 1.35 - k, 0, 1);
          ctx.strokeStyle = rgba(GOLD_HI, .9 * v); ctx.lineWidth = (1 + 2 * v) / zoom;
          ctx.beginPath(); ctx.arc(b.x, b.y, base * (2.5 + 9 * (1 - v) * (1 - v)), 0, TAU); ctx.stroke();
        }
      }
    }
    sparks.draw(ctx, { additive: true });
    ctx.restore();

    // 빛 번짐
    const gb = bloom.begin();
    gb.translate(CX + shx * SC, CY + shy * SC); gb.scale(SC, SC); gb.lineCap = 'round';
    for (const g of rings) {
      const G = ringGeom(g, t);
      if (G.form <= 0 || G.R - Math.hypot(g.cx, g.cy) > seeR) continue;
      gb.save(); gb.translate(g.cx, g.cy);
      const H = ringHeat(S, g, t), far = G.form;
      if (H) { // 붉은 고리 둘레의 열기: 맥박마다 바깥으로 번짐
        const k = (0.45 + 0.55 * H.h) * (0.3 + 0.7 * H.p), R1 = G.R + 10 + 22 * H.p;
        const rg = gb.createRadialGradient(0, 0, Math.max(0, G.R - 8), 0, 0, R1);
        rg.addColorStop(0, rgba(HOT, 0)); rg.addColorStop(0.35, rgba(HOT, 0.85 * k)); rg.addColorStop(1, rgba(HOT, 0));
        gb.fillStyle = rg; gb.beginPath(); gb.arc(0, 0, R1, 0, TAU); gb.fill();
      }
      gb.strokeStyle = rgba(mixc(g.bank ? GATE : BLUE, HOT, H ? H.m : 0), (0.2 + 0.55 * Math.max(Math.min(1, g.exc), H ? 0.6 + 0.4 * H.p : 0)) * far);
      gb.lineWidth = (H ? 7 + 5 * H.p : 4) / zoom;
      gb.beginPath(); gb.arc(0, 0, G.R, G.s0, G.s0 + G.arc); gb.stroke();
      ballLight(gb, g, G, 0.6, 6);
      gb.lineWidth = 6;
      pulses(g, t, (c, u) => {
        gb.strokeStyle = rgba(VERM, 0.7 * Math.pow(1 - u, 1.6));
        gb.beginPath(); gb.arc(0, 0, G.R, c - 0.16, c + 0.16); gb.stroke();
      });
      gb.restore();
    }
    for (const fr of frags) {
      const u = fr.age / fr.life;
      gb.save(); gb.translate(fr.x, fr.y); gb.rotate(fr.spin * fr.age);
      gb.strokeStyle = rgba(fr.hot ? VERM : BLUE, 0.7 * Math.pow(1 - u, 1.3)); gb.lineWidth = 6;
      gb.beginPath(); gb.arc(-Math.cos(fr.mid) * fr.r, -Math.sin(fr.mid) * fr.r, fr.r, fr.mid - fr.span / 2, fr.mid + fr.span / 2); gb.stroke();
      gb.restore();
    }
    for (const wv of waves) {
      const u = wv.age / WAVE_T;
      gb.strokeStyle = rgba(BLUE, 0.22 * Math.pow(1 - u, 2)); gb.lineWidth = 6;
      gb.beginPath(); gb.arc(wv.cx, wv.cy, wv.r + WAVE_D * ease.outCubic(u), 0, TAU); gb.stroke();
    }
    for (const fl of flashes) {
      const u = fl.age / (fl.big ? 0.45 : 0.32), al = Math.pow(1 - u, 2) * (fl.big ? 0.7 : 1), R = fl.big ? 40 : 24 + 14 * fl.k;
      const rg = gb.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, R);
      const [flo, fhi] = skinCols(skin), fd = skin.base ? .55 : 1;
      rg.addColorStop(0, rgba(fhi, 0.9 * fd * al)); rg.addColorStop(0.4, rgba(flo, 0.5 * fd * al)); rg.addColorStop(1, rgba(flo, 0));
      gb.fillStyle = rg; gb.fillRect(fl.x - R, fl.y - R, R * 2, R * 2);
    }
    for (const b of balls) {
      const life = b.fade != null ? clamp(1 - b.fade / 0.35, 0, 1) : 1;
      const [vg, fl] = vigor(b, t);
      const [lo, hi] = ballCols(b), big = hot(b) ? 1.5 : 1, dim = skin.base ? .5 : 1; // 스킨 공은 번짐을 줄여 모양을 살린다.
      const tk = trailStyle(gb, skin, Math.max(b.r, 3 / zoom)); trailReset(gb);
      trailPath(gb, b, t, 0.8); gb.strokeStyle = rgba(lo, 0.4 * tk * life * fl); gb.lineWidth = Math.max(b.r, 3 / zoom) * 2 * vg * big; gb.stroke();
      const R = Math.max(22, 12 / zoom) * vg * (1 + 0.5 * b.pulse) * big;
      const rg = gb.createRadialGradient(b.x, b.y, 0, b.x, b.y, R);
      rg.addColorStop(0, rgba(hi, 0.9 * dim * life * fl)); rg.addColorStop(0.35, rgba(lo, 0.6 * dim * life * fl)); rg.addColorStop(1, rgba(lo, 0));
      gb.fillStyle = rg; gb.fillRect(b.x - R, b.y - R, R * 2, R * 2);
    }
    if (core > 0.03) {
      const R = 26 * core, rg = gb.createRadialGradient(lx, ly, 0, lx, ly, R);
      rg.addColorStop(0, rgba(VERM, 0.7 * core)); rg.addColorStop(1, rgba(VERM, 0));
      gb.fillStyle = rg; gb.fillRect(lx - R, ly - R, R * 2, R * 2);
    }
    if (S.game?.state !== 'over' && phase === 'aim' && !liveBall()) { // 장전된 공의 은은한 빛
      const R = 14 * clamp(charge, 0, 1) * clamp((W.T - 0.2) / (ARRIVE_T - 0.2), 0, 1), rg = gb.createRadialGradient(lx, ly, 0, lx, ly, Math.max(0.1, R));
      rg.addColorStop(0, rgba(VERM, 0.55)); rg.addColorStop(1, rgba(VERM, 0));
      gb.fillStyle = rg; gb.fillRect(lx - R, ly - R, R * 2, R * 2);
    }
    sparks.draw(gb, { sizeMul: 2.6, alpha: 0.9 });
    if (qNow() > 1) drawMarks(gb, marks, BALL_R, .7);
    bloom.end(ctx);
    { // 관통의 스킨별 자국과 기운은 빛 번짐 위에 또렷하게
      ctx.save(); ctx.translate(CX + shx * SC, CY + shy * SC); ctx.scale(SC, SC);
      drawMarks(ctx, marks, BALL_R);
      for (const b of balls) {
        if (!b.drawn || !hot(b)) continue;
        const [lo, hi] = ballCols(b);
        drawAura(ctx, skin, { x: b.x, y: b.y, r: b.drawn.r * 1.3, ang: Math.atan2(b.vy, b.vx), t, lo, hi, al: b.drawn.al });
      }
      ctx.restore();
    }
    if (skin.base) { // 스킨 공은 빛 번짐 위에 또렷하게 한 번 더, 조금 크게 그린다.
      ctx.save(); ctx.translate(CX + shx * SC, CY + shy * SC); ctx.scale(SC, SC);
      for (const b of balls) {
        if (!b.drawn) continue;
        const [lo, hi] = ballCols(b);
        drawBall(ctx, skin, { x: b.x, y: b.y, r: b.drawn.r * 1.35, ang: Math.atan2(b.vy, b.vx), t, lo, hi, al: b.drawn.al, crisp: true });
      }
      ctx.restore();
    }
    vignette(ctx, w, h, 0.6);
    const H0 = playing(S) && rings[0] ? ringHeat(S, rings[0], t) : null;
    if (H0) vignette(ctx, w, h, H0.h * (0.06 + 0.12 * H0.p) + 0.03, '255,24,36'); // 마지막 공: 화면 가장자리도 박자에 맞춰 붉게

    // 화면 가운데의 큰 겹 수 글자는 공을 가려서 뺐다. 콤보는 아래 진행 표시에 있다.
    drawProgress(S, ctx);
    drawTutorial(S, ctx);
    // 손가락이 끈 길, 발사대·바늘·차오르는 공: 조작의 전부라 글자에 가리지 않게 맨 위에
    drawPull(S, ctx);
    ctx.save(); ctx.translate(CX + shx * SC, CY + shy * SC); ctx.scale(SC, SC); ctx.lineCap = 'round';
    drawLauncher(S, ctx);
    ctx.restore();
    if (qNow() > 1) grain.draw(ctx, w, h, t); // 필름 입자는 화면 전체를 한 번 더 섞어 칠해서 효과 단계가 내려가면 먼저 끈다.
  },

  // 아무 데서나 눌러 끌기: 누른 위치는 방향과 상관없음(누른 곳 − 뗀 곳으로만 방향을 정함)
  down(S, p) {
    if (S.game?.paused || (finger && finger.id !== p.id)) return;
    const kind = canFire() ? 'launch' : playing(S) && canRedirect() ? 'redirect' : null;
    if (!kind) return;
    layout(S);
    finger = { id: p.id, kind, x0: p.x, y0: p.y, x: p.x, y: p.y, ghost: !!p.ghost, armed: false };
    taps.push({ x: (p.x - CX) / SC, y: (p.y - CY) / SC, age: 0 });
  },
  move(S, p) {
    if (!finger || p.id !== finger.id) return;
    finger.x = p.x; finger.y = p.y;
    if (pullLen() >= PULL_FAR) finger.far = true;
    const armed = pullOn();
    if (armed !== finger.armed) buzz(S, 'select'); // 놓으면 나가는 거리가 됨 / 취소 자리로 돌아옴
    finger.armed = armed;
  },
  // 짧게 당기면 기존 방향으로 계속 간다. 비행 중 꺾기 횟수는 제한하지 않는다.
  up(S, p) {
    if (!finger || p.id !== finger.id) return;
    finger.x = p.x; finger.y = p.y;
    if (pullLen() >= PULL_FAR) finger.far = true;
    const on = pullOn(), th = pullAng(), kind = finger.kind, ghost = finger.ghost;
    finger = null;
    if (S.game?.paused) return;
    if (!on) { stats.cancels++; return; }
    if (kind === 'redirect') { if (canRedirect()) redirect(S, ghost ? ghostFix() : th); return; }
    if (!canFire()) { if (phase === 'aim') { sfx(S, 'tick', { tone: 0, gain: 0.25 }); nudge = 1; stats.blocked++; } return; }
    fire(S, ghost ? ghostFix(th) : th);
  },

  // 웹 키보드(공통 틀이 플레이 중의 방향키를 넘긴다). ←/→ 겨냥 돌리기, ↑ 슬로우만, ↓ 취소. 모두 떼면 발사·꺾기.
  // name이 없으면 창이 포커스를 잃은 것: 꺾지 않고 놓는다.
  key(S, name, down) {
    if (!name) { keys = { left: false, right: false, up: false, held: 0 }; if (finger?.key) finger = null; return; }
    // ↓: 돌린 것을 버린다. 누르고 있던 ←/→는 새로 누를 때까지 쉰다.
    if (name === 'down') { if (down && finger?.key) { finger.turned = false; finger.rest = true; } return; }
    keys[name] = down;
    if (down) {
      if (finger?.key && name !== 'up') finger.rest = false;
      if (finger || S.game?.paused) return;
      const kind = canFire() ? 'launch' : playing(S) && canRedirect() ? 'redirect' : null;
      // 발사는 위쪽을 겨눈 채 시작해 그대로 떼어도 나간다. 꺾기는 돌려야 꺾인다.
      if (kind) { finger = { id: KEY_ID, key: true, kind, th: heading(), turned: kind === 'launch', ghost: false }; keys.held = 0; }
      return;
    }
    if (finger?.key && !keys.left && !keys.right && !keys.up) releaseKeys(S);
  },

  onEnd(S) {
    bank(S);
    finger = null; phase = 'over'; hold = 0;
    crush = { at: S.t };
    for (const b of W.balls) if (b.fade == null) retire(S, b);
    // 발사 자리가 눌려 꺼짐: 붉은 번쩍임과 불꽃
    const [lx, ly] = launchPos();
    puffs.push({ x: lx, y: ly, age: 0 });
    flashes.push({ x: lx, y: ly, ring: null, rel: 0, age: 0, k: 1, big: true });
    for (let n = 0; n < 18; n++) {
      const a = S.R(0, TAU), sp = S.R(30, 130);
      sparks.emit({ x: lx + Math.cos(a) * 6, y: ly + Math.sin(a) * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: S.R(0.35, 0.8), size: S.R(0.8, 1.6), color: rgba(S.rand() < 0.5 ? HOT : VERM, 0.9), drag: 3 });
    }
    const g = room();
    if (g) { g.exc = 1.3; g.wv += 70; }
    shake = 0.8;
    S.sound.play('thud', { tone: 0, gain: 0.45 });
    S.sound.play('glass', { tone: 0, gain: 0.2, delay: 0.05 });
  },

  // 자동 시연은 같은 공을 계속 꺾는다. 틈의 이동을 예측하는 보정은 시연에만 적용한다.
  demo: {
    length: 400,
    events: Array.from({ length: 500 }, (_, i) => ({ at: 1 + i * 0.8, drag: 'auto', dur: 0.32 })),
  },
  demoPick(S, ev) {
    layout(S);
    if (!ev.drag) return null;
    const u = ((Math.sin(ev.at * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const x0 = S.w * (0.42 + 0.16 * u), y0 = S.h * (0.8 + 0.03 * ((u * 7) % 1));
    const cancel = [[x0, y0], [x0 + 2 * S.s, y0 + 3 * S.s]];
    if (!playing(S) || (!canFire() && !canRedirect())) return cancel;
    const th = aimForGap(W);
    const L = 64 * S.s, m = 26 * S.s;
    const x1 = x0 - Math.cos(th) * L, y1 = y0 - Math.sin(th) * L;
    const sx = Math.max(0, m - Math.min(x0, x1)) - Math.max(0, Math.max(x0, x1) - (S.w - m));
    const sy = Math.max(0, S.h * 0.62 - Math.min(y0, y1)) - Math.max(0, Math.max(y0, y1) - (S.h - m));
    return [[x0 + sx, y0 + sy], [x1 + sx, y1 + sy]];
  },
};
