// 유리와 대리석 3D 판: 대리석 체스판, 호박색 유리 큐브(나), 청록 유리 큐브(장애물)
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/three/examples/jsm/environments/RoomEnvironment.js';
import { ACTIONS, CHARGE, ITEMS, DodgeSim, SPAWN, createSeededRng } from './sim.js';
import { botAction, itemBotAction } from './bot.js';
import { Fx } from './fx3d.js';
import { BakedShatter } from './shatter3d.js';
import { loadFxAssets } from './fxassets.js';
import { FlipLayer } from './flipfx.js';
import { makeItem, ITEM_SCALE, makeDie, DIE_FACE, makeDominoTile, makeTwisterFx, makeSawFx, makeTennisBall, solidSize, makeShell } from './items3d.js';

const BW = 9.7, BD = 13.7, RAD = 0.12; // 판 가로·세로·모서리
const CUBE_RAD = 0.1; // 큐브 모서리 둥글기
const CS = 0.64; // 큐브 한 변(나와 장애물이 같다)
const TWEEN_MS = 250;
const DEMO_TURN_MS = 1050;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const ang = (dx, dy) => Math.atan2(dx, dy);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
let blobTex = null;
function blob(size, opacity, color = 0x000000) {
  blobTex ||= canvasTexture(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blobTex, color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}
function marbleTexture(P, cols, rows) {
  const ppu = 112, fw = BW - RAD * 2, fd = BD - RAD * 2;
  const wx = (x) => x - (cols - 1) / 2, wz = (y) => y - (rows - 1) / 2;
  return canvasTexture(Math.round(fw * ppu), Math.round(fd * ppu), (g, w, h) => {
    const r = createSeededRng(11);
    const X = (x) => (x + fw / 2) * ppu, Z = (z) => (z + fd / 2) * ppu;
    g.fillStyle = P.cellA; g.fillRect(0, 0, w, h);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      g.fillStyle = (x + y) % 2 ? P.cellB : P.cellA;
      g.fillRect(X(wx(x) - 0.5), Z(wz(y) - 0.5), ppu, ppu);
    }
    // 가는 결(실처럼 보이는 선)은 쓰지 않는다(2026-11-22 "바닥 실 같은 것들 너무 눈에 거슬림").
    // 넓고 흐린 얼룩만 겹쳐 돌의 깊이만 남긴다
    const [v0, v1, v2] = P.vein;
    for (let k = 0; k < 46; k++) {
      const cx = r() * w, cy = r() * h, rad = (0.6 + r() * 1.8) * ppu, al = 0.025 + r() * 0.05;
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(${v0},${v1},${v2},${al})`); grad.addColorStop(1, `rgba(${v0},${v1},${v2},0)`);
      g.fillStyle = grad; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    g.filter = 'none';
    for (let k = 0; k < 6000; k++) { g.fillStyle = `rgba(${P.vein.join(',')},${r() * 0.035})`; g.fillRect(r() * w, r() * h, 1.4, 1.4); }
    for (let x = 0; x <= cols; x++) { const px = X(x - cols / 2); g.fillStyle = P.groove; g.fillRect(px - 1.5, Z(-rows / 2), 3, rows * ppu); g.fillStyle = P.grooveHi; g.fillRect(px + 1.5, Z(-rows / 2), 1, rows * ppu); }
    for (let y = 0; y <= rows; y++) { const pz = Z(y - rows / 2); g.fillStyle = P.groove; g.fillRect(X(-cols / 2), pz - 1.5, cols * ppu, 3); g.fillStyle = P.grooveHi; g.fillRect(X(-cols / 2), pz + 1.5, cols * ppu, 1); }
  });
}
function roundRectShape(w, r) {
  const s = new THREE.Shape(), h = w / 2;
  s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r); s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
  return s;
}
// 큐브 위 방향 화살표(머리 + 몸통). 그림 평면에서 끝이 -y, 판에 눕히면 +z(앞)를 가리킨다
function arrowShape(s) {
  const a = new THREE.Shape();
  a.moveTo(0, -0.3 * s); a.lineTo(0.22 * s, -0.04 * s); a.lineTo(0.065 * s, -0.04 * s); a.lineTo(0.065 * s, 0.26 * s);
  a.lineTo(-0.065 * s, 0.26 * s); a.lineTo(-0.065 * s, -0.04 * s); a.lineTo(-0.22 * s, -0.04 * s); a.closePath();
  return a;
}
function pointerGeo(s) {
  const sh = new THREE.Shape(); sh.moveTo(0, -0.36 * s); sh.lineTo(0.3 * s, 0.16 * s); sh.lineTo(-0.3 * s, 0.16 * s); sh.closePath();
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); return g;
}
// 내 큐브 재질(앱 판과 제목 속 큐브 그림이 같이 쓴다)
export function makeHeroMaterial(P) {
  const p = P.player;
  return new THREE.MeshPhysicalMaterial({ color: p.color, transmission: p.trans ?? 0.92, thickness: 0.6, roughness: 0.04, ior: 1.52, attenuationColor: new THREE.Color(p.atten), attenuationDistance: p.attenDist ?? 0.6, emissive: new THREE.Color(p.emissive ?? 0xff6a1a), emissiveIntensity: p.emissiveI ?? 0, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1 });
}
export { CS, CUBE_RAD };
function rollQ(dx, dy, angle, out = new THREE.Quaternion()) {
  const ax = new THREE.Vector3(dy, 0, -dx);
  if (ax.lengthSq() === 0) return out.identity();
  return out.setFromAxisAngle(ax.normalize(), angle);
}
function boxPoints(hw, hd, yTop, yBot) {
  const pts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [yTop, yBot]) pts.push(new THREE.Vector3(sx * hw, y, sz * hd));
  return pts;
}
const BOARD_POINTS = boxPoints(BW / 2, BD / 2, 0, -0.75);
const HOME_POINTS = boxPoints(BW / 2, BD / 2, 0.6, -0.75);

// 판 상태: 말마다 지난 칸을 기억해 한 턴 움직임을 그린다
let idSeq = 1;
function tag(sim) { for (const o of sim.obstacles) if (!o._id) o._id = idSeq++; }
function freshTrack() { return { prev: null, leaving: [], born: new Set(), t0: -1e9, crashT: 0, crash: null, face: { dx: 0, dy: 1 }, moved: false, before: null, breaking: [], burstAt: -1e9, burstCenter: null, burstCount: 0, bolt: null, pickAt: -1e9, pickKind: null, pickPos: null, smashAt: -1e9, evFx: [], ballPath: null, shieldPopAt: -1e9, thawAt: -1e9, thawUntil: -1e9, thawCenter: null, diceRoll: null, dominoQ: [], dominoTiles: [], tornado: null, sawUntil: -1e9, sawAt: 0, clone: null, cloneEnd: null, fireworks: null, goldFx: null, goldEnd: null }; }
// 아이템 색: 무적=주황, 번개=노랑, 충격파=청백
const ITEM_COLOR = { smash: 0xff8a3c, bolt: 0xffe066, wave: 0x9fe8ff, laser: 0xff5dc8, bomb: 0xff4f4f, ball: 0xb8ff5a, hole: 0xa98bff, freeze: 0xcdeeff, meteor: 0xffb04a, shield: 0x8fd3ff, firework: 0x46e6ff, tornado: 0x9aa8ff, saw: 0xd0d6de, clone: 0x4fdcc0, gold: 0xffc531, dice: 0xff4d6a, domino: 0xc8874a, random: 0xff7ad8 };
export { ITEM_COLOR };
// 깨질 때 불꽃 색(아이템 색에 흰빛을 섞는다)
const BREAK_COLOR = { smash: 0xffb27a, bolt: 0xfff2a0, wave: 0xd6f7ff, graze: 0xffd2a8, laser: 0xff9ee0, bomb: 0xff9a6a, ball: 0xdcff9e, hole: 0xc9b5ff, freeze: 0xe6f7ff, thaw: 0xe6f7ff, meteor: 0xffcf8a, shield: 0xbfe6ff, firework: 0xb8f6ff, tornado: 0xd0d6ff, saw: 0xffd2a0, clone: 0xbff4e8, dice: 0xffb0bd, domino: 0xffd2a0, gold: 0xffe28a, random: 0xffc0ee };
// 색유리 시안(B)에서 깨진 조각이 물드는 옅은 유리색
const GLASS_TINT = { smash: 0xffc79a, bolt: 0xffe9a0, wave: 0xbfeeff, graze: 0xffd2a8, laser: 0xffb8e6, bomb: 0xffa898, ball: 0xd8ffaa, hole: 0xc9b8ff, freeze: 0xdff4ff, thaw: 0xdff4ff, meteor: 0xffd8a0, shield: 0xbfe2ff, firework: 0xbff4ff, tornado: 0xd4dbff, saw: 0xe6e9ee, clone: 0xbff4e8, dice: 0xffc0ca, domino: 0xf0c89a, gold: 0xffe6a0, random: 0xffc8f0 };
const WARM = 0xfff1e0; // 맑은 유리 시안(A)의 순간 빛
// 아이템별 깨짐 시작(움직임 대비)과 차례 간격(ms)
const BREAK_START = { smash: 0.45, freeze: 0.45, shield: 0.45, thaw: 0.5 };
// 블랙홀은 빨려 드는 모습이 보이게 천천히(2026-11-24 "블랙홀 이펙트가 너무 짧음"), 얼음이 풀릴 때는 판 전체가 내 자리에서부터 와르르
const BREAK_STEP = { domino: 70, dice: 95, bolt: 125, laser: 45, meteor: 110, hole: 170, bomb: 70, ball: 110, thaw: 75, tornado: 150, saw: 35, firework: 110, clone: 0 };
const FW_FLIGHT = 420; // 불꽃놀이 알이 올라가 터지기까지
const SAW_R = 2.15, SAW_W = (Math.PI * 2) / 900; // 톱날 두 개가 내 둘레 2칸을 0.9초에 한 바퀴(시계 방향, 위에서 시작)
const DOMINO_FALL = 280; // 패가 서서 쓰러져 큐브를 치기까지
const DICE_ROLL = 760, DICE_HOLD = 260; // 주사위가 굴러 멈추기까지, 숫자를 보여 주고 깨기 시작하기까지
const sawHit = (from, dx, dy) => { const phi = Math.atan2(dx, -dy), th = from * SAW_W; const d = (((phi - th) % Math.PI) + Math.PI) % Math.PI; return from + d / SAW_W; };
// 흔들림·당김 세기 배율(2026-11-26 폰에서 처음 켜 보고 "화면 흔들림이 좀 과하다" → 0.45배, "조금만 더" → 흔들림 0.3배, 당김 0.6배)
const SHAKE_K = 0.3, PUNCH_K = 0.6;
// 블랙홀 효과(2026-11-26 효과 기준 1·2·4): 판 위 아이템과 같은 3D 블랙홀을 크게 띄우고 큐브를 그 속으로 빨아올린 뒤, 닫힐 때 한 번 터진다. ?hole=old 는 예전(바닥 소용돌이 + 검은 원판)
const HOLE_Y = 1.05, HOLE_SC = 3.4;
// 레이저·번개는 내 큐브에 힘을 모았다가 쏜다(2026-11-26 Jinwoo "먹자마자 슉 하고 나가서 타격감이 부족"; 같은 날 66110b3에서 넣었다가
// '동작 줄이기'가 원인이라 되돌렸던 레이저 모으기·번개 내리꽂기를 다시 넣고, 번개에도 짧은 모으기를 붙임)
const LASER_CHARGE = 430, BOLT_CHARGE = 260;
// 파괴 광선(2026-11-27 Jinwoo "레이저 느낌보다 능력은 같은데 파괴하는 광선 느낌으로 묵직하게"): 굵은 몸통이 한 칸 55ms로 밀고 나가며
// 판 끝까지 닿은 뒤에도 버티다가 내 자리부터 끊겨 사라진다. 나가는 동안 화면이 우르릉 떨린다. ?laser=old 는 예전 가는 빛줄기
const RAY_STEP = 55, RAY_AGE = 40;
// 레이저·번개 다시(2026-11-27 Jinwoo "원래 아이템 만드는 느낌대로"): 효과 기준 1(효과는 판 위 아이템 모양에서 시작)대로 후보 셋씩.
// 레이저 A 포탑 일제 사격(3D 광선, 기본 — 같은 날 Jinwoo "레이저는 a로") · B 포탑 차례 사격 · C 포탑 + 빛 그림 광선. ?laser=A|B|C|ray|old
// 번개는 3D 물체 없이 빛 효과로(같은 날 Jinwoo "번개는 효과 같은 건데, 3d 물체는 없는 게 좋아"): A 가지 번개(기본) · B 점점 세지는 연쇄 · C 한 번에 콰지직. ?bolt=A|B|C|cur
// 비교: design/laser-bolt-2026-11-27/index.html
const TUR_S = Number(new URLSearchParams(globalThis.location?.search || '').get('tur')) || 1.7, TUR_Y = 0.7, LB_SEQ = 85, LB_TILE = 25; // ?tur= 포탑 크기 비교용
// 포탑 크기 1.7(2026-11-27 Jinwoo "레이저 포탑이 좀 크다" → 비교 페이지에서 "더 작게 크기가 딱좋다": 3.0 한 칸 반, 2.2 한 칸, 1.7 내 큐브보다 조금 큼)
const TUR_DIRS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [Math.round(Math.cos((k * Math.PI) / 4)), Math.round(-Math.sin((k * Math.PI) / 4))]); // 포신 k가 가리키는 판 방향(dx, dz)
const LB_ORDER = [2, 1, 0, 7, 6, 5, 4, 3]; // 차례 사격: 위부터 시계 방향(포신 번호)
const turK = (dx, dz) => TUR_DIRS.findIndex(([a, b]) => a === Math.sign(dx) && b === Math.sign(dz));
const HOLE_LEAD = 520, HOLE_PULL = 760, HOLE_CLOSE = 620; // 열리고 첫 큐브가 빨려 들기까지 / 빨려 드는 시간 / 닫히는 시간
const RING_MS = 85; // 연쇄 한 고리마다 늦게 깨지는 시간
const SHARD_MS = 1100;

export class Board3D {
  constructor(canvas, palette, { reducedMotion = false, tint = 'clear', arrow = 'none', mark = 'ring', top = false, hole = 'item', bomb = 'item', laser = 'ray', bolt = 'cur' } = {}) {
    // 큐브가 갈 방향 표시(2026-11-24 "하얀 블럭이 많아지면 어느 방향으로 움직이는지 자세히 봐야 안다").
    // none: 다음 칸 바닥에만 세모(붐비면 다른 큐브에 가리고 주인이 헷갈림), etch·glass·glow: 모든 큐브 위 화살표 후보
    // ("디자인이 다 해쳐지는 느낌" → near: 내 둘레 2칸 큐브만 새김 화살표, tilt: 갈 쪽으로 살짝 기운 큐브, trail: 큐브 밑에서 다음 칸으로 좁아지는 바닥 띠)
    // 기본은 pulse(2026-11-24 Jinwoo "맥박 괜찮은데"). 방향을 알려 주는 정보라 동작 줄이기 설정에서도 켠다(같은 날 Jinwoo "그냥 기본으로"). 나머지는 ?arrow= 로 다시 볼 수 있는 후보
    // 3차("신박한 방안"): pulse: 턴 사이 1.1초마다 모든 큐브가 갈 쪽으로 툭 기울었다 돌아옴, shimmer: 윗면 유리 속 빛줄기가 갈 쪽으로 흐름,
    // peek: 화면을 꾹 누르고 있는 동안 다음 턴 큐브 자리에 반투명 큐브
    // 다음 칸 바닥 표시(2026-11-25 "흰큐브 밑 바닥 표시가 흰큐브랑 차이가 안 나", 주황은 "디자인을 해친다", 어둡게는 빈 칸에서 덜 보임, 2차에서 "테두리가 났다"): ring 기본(테두리 사각+세모, 큐브보다 넓어 겹쳐도 둘레로 보임), now 예전 흰 사각+세모, dark 바닥보다 어둡게 새김, tri 세모만, amber 주황, ring 테두리 사각+세모, glow 흰 표시 둘레에 은은한 빛(큐브 밑에 깔려도 빛이 둘레로 새어 나옴), ringglow 테두리+빛
    // top: 겹친 칸이면 그 큐브 윗면에 짙은 세모("이상한데"로 기본 끔, ?top=1로 다시 봄)
    this.markMode = ['now', 'tri', 'dark', 'amber', 'ring', 'glow', 'ringglow'].includes(mark) ? mark : 'ring';
    this.topMark = Boolean(top);
    this.holeFx = hole === 'old' ? 'old' : 'item';
    // 놓인 폭탄 모양(효과 기준 1): item = 판 위 아이템과 같은 빨간 폭탄, old = Blender 검붉은 유리 폭탄
    this.bombFx = bomb === 'old' ? 'old' : 'item'; // 2026-11-26 Jinwoo "바꾼거 좋네영"
    this.laserFx = ['old', 'ray', 'A', 'B', 'C', 'D'].includes(laser) ? laser : 'D'; // 2026-11-27 Jinwoo "어울리게": 포탑 + 빛 줄기(D)
    this.boltFx = ['cur', 'A', 'B', 'C'].includes(bolt) ? bolt : 'A'; // 2026-11-27 Jinwoo "1번 ㄱㄱ"(가지 번개)
    this.arrowMode = ['etch', 'glass', 'glow', 'near', 'tilt', 'trail', 'pulse', 'shimmer', 'peek'].includes(arrow) ? arrow : 'none';
    this.peekOn = false; this.peekK = 0; this.peeks = []; this.pulseK = 0;
    this.lean = this.arrowMode === 'tilt' ? 0.15 : 0;
    this.tint = tint === 'stained' ? 'stained' : 'clear';
    this.canvas = canvas;
    this.P = palette;
    this.reducedMotion = reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 300);
    this.cols = 9; this.rows = 13;
    this.mode = 'home';
    this.layout = { play: { top: 130, bottom: 90, side: 10 }, home: { top: 360, bottom: 170, side: 30 } };
    this.cam = null; // 보간 중인 카메라 값
    this.sim = null; this.track = freshTrack();
    this.demo = null;
    this.running = false; this.raf = 0; this.last = 0;
    this.shakeAt = -1e9; this.shakeAmp = 0.16;
    // 효과용 시계: 깨지는 순간 잠깐 멈추거나(히트스톱) 느려진다. 모든 움직임은 이 시계로 잰다
    this.flats = [];
    this.vclock = 0; this.lastReal = performance.now(); this.stopUntil = 0; this.slowUntil = 0; this.timeScale = 1;
    this.punchAt = -1e9; this.punchAmp = 0;
    this.onBreak = null; this.onPick = null;
    // 아이템 효과가 판에서 실제로 터지는 순간(소리용): onFx({ name, ...data }). 플레이 판에서만 부른다
    this.onFx = null;
    this.build();
    this.resize();
    this.precompile();
    // 효과 재료(Blender)를 읽어 바꿔 끼운다. 다 읽은 뒤 화면을 연다(main이 ready를 기다림)
    this.ready = loadFxAssets().then((a) => { this.applyAssets(a); return true; }).catch((error) => { console.error('fx assets', error); return false; });
  }

  // 처음 쓰일 때 셰이더를 만드느라 멈추지 않게, 숨은 효과 물체까지 한 번에 미리 만든다
  // Blender에서 만든 효과 재료로 바꿔 끼운다(tools/blender/*.py → assets/fx). 재질은 이름으로 판의 유리·황동 재질에 잇는다
  applyAssets(a) {
    const scene = this.scene;
    const src = (name) => { const o = a.scene.getObjectByName(name); if (!o) throw new Error('fx asset ' + name); return o; };
    const geo = (name) => { let g = null; src(name).traverse((m) => { if (!g && m.isMesh) g = m.geometry; }); return g; };
    const tinted = (color) => new THREE.MeshPhysicalMaterial({ color, transmission: 0.4, thickness: 0.5, attenuationColor: new THREE.Color(color), attenuationDistance: 0.8, roughness: 0.08, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.04, emissive: color, emissiveIntensity: 0.28, specularIntensity: 1 });
    const matFor = (name) => {
      if (name.startsWith('tint_')) return tinted(ITEM_COLOR[name.slice(5)] ?? 0xffffff);
      switch (name) {
        case 'brass': return this.brassMat;
        case 'bomb_glass': return new THREE.MeshPhysicalMaterial({ color: 0x2a1c1c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04, transmission: 0.15, thickness: 0.6, emissive: 0xff2a1a, emissiveIntensity: 0 });
        case 'fuse': return new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.85 });
        case 'ember': return new THREE.MeshStandardMaterial({ color: 0xffa060, emissive: 0xff5a1a, emissiveIntensity: 0.5, roughness: 0.4 });
        case 'frame_red': return new THREE.MeshPhysicalMaterial({ color: 0xd8483a, roughness: 0.1, clearcoat: 1, emissive: 0xb02818, emissiveIntensity: 0.4, transparent: true, opacity: 0.3, depthWrite: false });
        case 'marble_core': return new THREE.MeshStandardMaterial({ color: ITEM_COLOR.ball, emissive: ITEM_COLOR.ball, emissiveIntensity: 0.6, roughness: 0.3 });
        case 'obsidian': return new THREE.MeshPhysicalMaterial({ color: 0x07040f, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.2 });
        case 'glass_clear': return new THREE.MeshPhysicalMaterial({ color: 0xd8efff, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.2, specularIntensity: 1, envMapIntensity: 2.6, depthWrite: false });
        default: return null;
      }
    };
    const dress = (obj, shadow = true) => { obj.traverse((m) => { if (m.isMesh) { const mt = matFor(m.material.name); if (mt) m.material = mt; m.castShadow = shadow; } }); return obj; };

    // 아이템 10종은 src/items3d.js의 실제 물건 모양을 쓴다(fx.glb의 item_* 그림은 쓰지 않음, 2026-11-24)
    // 폭탄(검붉은 유리 몸통·황동 띠·뚜껑·심지·불씨)과 바닥의 붉은 유리 테
    for (const bm of this.bombMeshes) {
      bm.g.clear();
      const body = dress(src('bomb').clone()), area = dress(src('bomb_area').clone(), false);
      area.renderOrder = 1;
      const ak = (2 * ITEMS.bombRadius + 1) / 5; area.scale.set(ak, 1, ak); // 재료 틀은 5×5, 폭발 범위에 맞춘다(지금 7×7)
      bm.g.add(body, area);
      bm.body = body.getObjectByName('bomb_body'); bm.cap = body.getObjectByName('bomb_tip'); bm.area = area;
    }
    if (this.bombFx === 'item') for (const bm of this.bombMeshes) {
      const area = bm.area; bm.g.clear();
      const it = makeItem('bomb'), sc = 1.3; it.g.scale.setScalar(sc); it.g.position.y = 0.25 * sc;
      let body = null, cap = null;
      it.g.traverse((m) => { if (!m.isMesh) return; const t = m.geometry.type; if (!body && t === 'SphereGeometry') body = m; else if (!cap && t === 'CylinderGeometry') cap = m; });
      body.material = body.material.clone(); body.material.emissive = new THREE.Color(0xff2a1a); body.castShadow = true;
      cap.material = cap.material.clone(); cap.material.emissive = new THREE.Color(0xff5a2a);
      bm.g.add(it.g, area); bm.body = body; bm.cap = cap; bm.tick = it.tick;
    }
    this.holeGroup.clear(); this.holeGroup.add(dress(src('hole_disc').clone(), false));
    this.holeArcs = [0, 1, 2].map((i) => { const m = dress(src('hole_arm' + i).clone(), false); this.holeGroup.add(m); return m; });
    scene.remove(this.shieldMesh); this.shieldMesh = dress(src('shield').clone(), false); this.shieldMesh.visible = false; scene.add(this.shieldMesh);
    // 번개·레이저·충격파·폭탄 터짐·유성: Blender 연속 그림(물체가 아니라 번쩍이고 사라지는 효과)
    this.flipBolt = new FlipLayer(scene, a.flip.boltx || a.flip.bolt, { max: 110, gain: 1.4 }); // boltx: 같은 번개 2.2배 굵게(2026-11-27)
    this.flipBeam = new FlipLayer(scene, a.flip.beam, { max: 200, wrap: true, gain: 1.3 });
    this.flipHead = new FlipLayer(scene, a.flip.head, { max: 8, loop: true, gain: 1.3 });
    if (a.flip.ray) {
      this.flipRay = new FlipLayer(scene, a.flip.ray, { max: 240, wrap: true, gain: 1.0 });
      this.flipRayHead = new FlipLayer(scene, a.flip.rayhead, { max: 8, loop: true, gain: 1.3 });
      this.flipMuzzle = new FlipLayer(scene, a.flip.muzzle, { max: 2, loop: true, gain: 1.3 });
    }
    this.flipComet = new FlipLayer(scene, a.flip.comet, { max: 12, loop: true, gain: 1.3 });
    this.flipRing = new FlipLayer(scene, a.flip.ring, { max: 6, gain: 1.35 });
    // 블랙홀 닫힘 고리: 흰 고리가 보라 소용돌이와 안 어울림(2026-11-25 Jinwoo) → 같은 그림을 보라로 물들임
    this.flipRingHole = new FlipLayer(scene, a.flip.ring, { max: 2, gain: 1.15, tint: 0x8a5cff });
    this.flipBlast = new FlipLayer(scene, a.flip.blast, { max: 14, gain: 1.35 });
    // 블랙홀 소용돌이(반복)·얼음 서리빛·부수기 충격·방패 깨짐(2026-11-23: 한 번 터지고 사라지는 효과는 모두 빛 줄기로)
    this.flipVortex = new FlipLayer(scene, a.flip.vortex, { max: 2, loop: true, gain: 1.4 });
    this.flipChill = new FlipLayer(scene, a.flip.chill, { max: 3, gain: 1.35 });
    this.flipImpact = new FlipLayer(scene, a.flip.impact, { max: 40, gain: 1.3 });
    this.flipPop = new FlipLayer(scene, a.flip.pop, { max: 8, gain: 1.4 });
    // 새 아이템: 톱날 고리(반복)·불꽃 터짐·금빛 반짝임·불꽃놀이 로켓(유성 불꼬리 그림)
    // 회오리의 빛 깔때기 그림은 뺐다(2026-11-24 Jinwoo "빛나는 회오리 빼고 요소 회오리에 주변 효과만") → makeTwisterFx
    this.flipFw = new FlipLayer(scene, a.flip.fwburst, { max: 10, gain: 1.35 });
    this.flipGlint = new FlipLayer(scene, a.flip.glint, { max: 48, gain: 1.3 });
    this.flipRocket = new FlipLayer(scene, a.flip.comet, { max: 8, loop: true, gain: 1.3 });
    for (const m of this.holeArcs) m.visible = false; // 3D 팔 대신 빛 소용돌이
    // 처음 터질 때 그림을 GPU에 올리느라 멈추지 않게 미리 올린다
    for (const t of Object.values(a.flip)) this.renderer.initTexture(t);
    // 남은 턴: 깎은 유리 보석 + 어두운 받침
    const pip = geo('pip');
    for (const P of this.pips) { P.m.geometry = pip; P.m.material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, clearcoat: 1, transparent: true, depthWrite: false, depthTest: false }); }
    this.pipPlate.geometry = geo('pip_plate');
    this.pipPlate.material = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.3, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false });
    // 서리 무늬(Blender에서 구운 결정 무늬)
    const ft = a.frost; // 판 전체에 한 장(가장자리에서 안쪽으로 끼는 서리)
    this.frost.material.map = null; this.frost.material.alphaMap = ft; this.frost.material.needsUpdate = true;
    // 강체 기록 재생: 큐브 깨짐, 내 큐브 깨짐, 유리 가루, 떠 있는 물체 깨짐
    const cut = this.cubeMat.clone(); cut.roughness = 0.03; cut.transmission = Math.max(0.85, this.cubeMat.transmission);
    this.baked = new BakedShatter(scene, a.shatter, { outer: this.cubeMat, cut });
    const heroOuter = this.hero.material, heroCut = heroOuter.clone(); heroCut.roughness = 0.04;
    this.bakedHero = new BakedShatter(scene, a.shatter, { outer: heroOuter, cut: heroCut }, { perVariant: 1, keep: true, variants: 1 });
    this.bSpray = new BakedShatter(scene, a.spray, { outer: this.cubeMat, cut }, { perVariant: 24 });
    const tg = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.35, thickness: 0.4, roughness: 0.07, ior: 1.5, clearcoat: 1, specularIntensity: 1 });
    const tgCut = tg.clone(); tgCut.roughness = 0.02;
    this.bBurst = new BakedShatter(scene, a.burst, { outer: tg, cut: tgCut }, { perVariant: 6 });
    this.bakedAll = [this.baked, this.bakedHero, this.bSpray, this.bBurst];
    this.precompile();
  }
  // 유리 가루: 바닥에서 튀는 잔 유리(Blender 기록). 크기·색만 바꾼다
  sprayAt(x, z, now, { scale = 1, color = 0xffffff } = {}) { if (this.bSpray) this.bSpray.spawn(x, 0.11 * scale, z, 0, 0, now, { scale, color, snap: false }); }
  // 떠 있는 물체(아이템·방패·폭탄)가 깨짐: 깎은 보석 모양 유리가 터져 판에 떨어진다
  burstAt(x, z, now, { scale = 1, color = 0xffffff } = {}) { if (this.bBurst) this.bBurst.spawn(x, 0.45 * scale, z, 0, 0, now, { scale, color, snap: false }); }
  precompile() {
    const hidden = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const dummy = new THREE.Mesh(this.cubeGeo, this.iceMat); this.scene.add(dummy);
    try { this.renderer.compile(this.scene, this.camera); } catch (error) { /* 미리 만들기는 실패해도 그때 만든다 */ }
    this.scene.remove(dummy);
    for (const o of hidden) o.visible = false;
  }
  // 효과 색: 맑은 유리(A)는 흰 유리·따뜻한 빛, 색유리(B)는 아이템 색으로 물든다
  shardTint(kind) { if (kind === 'holeburst') kind = 'hole'; return this.tint === 'stained' ? GLASS_TINT[kind] ?? 0xffffff : 0xffffff; }
  lightTint(kind) { if (kind === 'holeburst') kind = 'hole'; return this.tint === 'stained' ? ITEM_COLOR[kind] ?? WARM : WARM; }
  wx(x) { return x - (this.cols - 1) / 2; }
  wz(y) { return y - (this.rows - 1) / 2; }

  build() {
    const P = this.P, scene = this.scene;
    const makeEnv = () => { const pm = new THREE.PMREMGenerator(this.renderer); const t = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose(); return t; };
    scene.environment = makeEnv();
    // 그래픽 연결이 끊겼다 돌아오면(아이폰 메모리 부족 등) three가 재질·텍스처는 다시 올리지만, 렌더 타깃에 구운 반사 환경은 비어 버려
    // 판이 어둡고 큐브가 회색이 된다 → 다시 굽는다. 끊긴 동안은 three가 그리기를 건너뛴다
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      const old = scene.environment; scene.environment = makeEnv(); old?.dispose?.();
      this.cam = null; this.resize?.();
    });
    scene.environmentIntensity = 0.72;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc0, 0.45));
    const key = new THREE.DirectionalLight(0xfff6ea, 2.3);
    key.position.set(-5, 12, 6); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 80 });
    key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02; key.shadow.radius = 6;
    scene.add(key, key.target);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: P.dark ? 0.4 : 0.18 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.95; floor.receiveShadow = true; scene.add(floor);
    const slab = new THREE.Mesh(new RoundedBoxGeometry(BW, 0.62, BD, 4, RAD), new THREE.MeshPhysicalMaterial({ color: P.side, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1 }));
    slab.position.y = -0.31; slab.castShadow = true; slab.receiveShadow = true; scene.add(slab);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(BW - RAD * 2, BD - RAD * 2), new THREE.MeshPhysicalMaterial({ map: marbleTexture(P, this.cols, this.rows), roughness: P.top?.rough ?? (P.dark ? 0.12 : 0.16), clearcoat: P.top?.coat ?? 1, clearcoatRoughness: P.top?.coatRough ?? 0.06 }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.001; top.receiveShadow = true; scene.add(top);
    const brass = new THREE.Mesh(new RoundedBoxGeometry(BW + 0.26, 0.24, BD + 0.26, 4, 0.1), new THREE.MeshStandardMaterial({ color: P.brass, metalness: 1, roughness: 0.26 }));
    this.brassMat = brass.material;
    brass.position.y = -0.74; brass.castShadow = true; scene.add(brass);

    this.cubeGeo = new RoundedBoxGeometry(CS, CS, CS, 4, CUBE_RAD);
    // 나: 장애물과 같은 유리 큐브, 색만 다르다
    this.hero = new THREE.Mesh(this.cubeGeo, makeHeroMaterial(P));
    scene.add(this.hero);
    // 분신: 내 큐브와 같은 유리, 조금 비친다(판 반대편에서 거울처럼 따라 움직임)
    this.cloneMesh = new THREE.Mesh(this.cubeGeo, makeHeroMaterial(P));
    this.cloneMesh.material.transparent = true; this.cloneMesh.material.opacity = 0.62; this.cloneMesh.material.depthWrite = false;
    this.cloneMesh.visible = false; scene.add(this.cloneMesh);
    this.vaneM = new THREE.MeshStandardMaterial({ color: P.player.vane, roughness: 0.3 });
    this.mShadow = blob(1.0, P.dark ? 0.55 : 0.38, P.player.shadow); scene.add(this.mShadow);
    this.caustic = blob(0.46, 0.5, P.player.caustic); this.caustic.material.blending = THREE.AdditiveBlending; scene.add(this.caustic);

    // 장애물·다음 칸 표시는 아이디별로 재사용
    this.cubeMat = new THREE.MeshPhysicalMaterial({ color: P.cube.color, transmission: P.cube.trans ?? 1, thickness: 0.55, roughness: P.cube.rough ?? 0.05, ior: 1.5, attenuationColor: new THREE.Color(P.cube.atten), attenuationDistance: P.cube.dist, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1 });
    const mk = this.markMode;
    const gc = mk === 'dark' ? [0x000000, 0x000000] : mk === 'amber' ? [0xff9a3c, 0xffa64d] : P.ghost;
    // 판 색(어두운/밝은)별 [사각, 세모] 불투명도
    this.ghostA = { now: [[0.14, 0.42], [0.2, 0.55]], tri: [[0, 0.6], [0, 0.7]], dark: [[0.34, 0.92], [0.22, 0.7]], amber: [[0.16, 0.85], [0.22, 0.9]], ring: [[0.5, 0.5], [0.6, 0.6]], glow: [[0.14, 0.42], [0.2, 0.55]], ringglow: [[0.5, 0.5], [0.6, 0.6]] }[mk];
    if (mk === 'glow' || mk === 'ringglow') {
      // 둥근 사각 둘레로 번지는 빛(더하기 섞기). 큐브(0.64)보다 넓게(1.2) 깔아 큐브 밑에서도 가장자리로 새어 나온다
      const tex = canvasTexture(128, 128, (g) => {
        g.shadowColor = '#fff'; g.shadowBlur = 22; g.fillStyle = '#fff';
        g.beginPath(); g.roundRect(30, 30, 68, 68, 12); g.fill(); g.fill();
      });
      this.glowMat = new THREE.MeshBasicMaterial({ map: tex, color: P.ghost[1], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      this.glowGeo = new THREE.PlaneGeometry(1.2, 1.2);
    }
    // 불투명 목록에 두되 직접 섞는다(CustomBlending): 투명 목록은 유리 투과 그림에 안 들어가 흰 큐브 밑 표시가 안 비쳤다
    const ghostMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: false, blending: THREE.CustomBlending, opacity: 0.2, depthWrite: false });
    this.ghostM = ghostMat(gc[0]);
    this.ghostP = ghostMat(gc[1]);
    // 다음 칸에 다른 흰 큐브가 서 있으면 세모가 그 밑에 가린다: 그 큐브 윗면에 같은 세모를 띄운다(2026-11-25 "겹칠 때 보이기만 하면 돼")
    this.ghostT = new THREE.MeshBasicMaterial({ color: mk === 'amber' ? gc[1] : 0x1d2026, transparent: true, opacity: 0, depthWrite: false, depthTest: false });
    // 막다른 칸(2026-11-27): 들어가면 바로 부딪히진 않지만 몇 턴 안에 반드시 죽는 옆 칸의 바닥을 옅게 붉게 칠한다(sim.deadEnds)
    {
      // 속은 옅게 칠하고, 큐브보다 넓은 테두리는 진하게: 칸에 큐브가 서 있어도(떠나는 중) 둘레로 보인다
      const dgeo = new THREE.ShapeGeometry(roundRectShape(0.8, 0.1)); dgeo.rotateX(-Math.PI / 2);
      const rsh = roundRectShape(0.97, 0.16); rsh.holes.push(new THREE.Path(roundRectShape(0.8, 0.1).getPoints(8).reverse()));
      const rgeo = new THREE.ShapeGeometry(rsh); rgeo.rotateX(-Math.PI / 2);
      this.dangerMat = new THREE.MeshBasicMaterial({ color: 0xff4a4a, transparent: true, opacity: 0, depthWrite: false });
      this.dangerRingMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0, depthWrite: false });
      this.dangers = [0, 1, 2, 3].map(() => { const g = new THREE.Group(); const f = new THREE.Mesh(dgeo, this.dangerMat), r = new THREE.Mesh(rgeo, this.dangerRingMat); f.renderOrder = 1; r.renderOrder = 1; g.add(f, r); g.visible = false; scene.add(g); return g; });
    }
    if (mk === 'ring' || mk === 'ringglow') {
      const sh = roundRectShape(0.82, 0.14), hole = roundRectShape(0.68, 0.08);
      sh.holes.push(new THREE.Path(hole.getPoints(8).reverse()));
      this.ghostSq = new THREE.ShapeGeometry(sh);
    } else this.ghostSq = new THREE.ShapeGeometry(roundRectShape(0.82, 0.14));
    this.ghostPt = pointerGeo(0.5);
    if (this.arrowMode === 'etch' || this.arrowMode === 'near') {
      // 유리 윗면에 새긴 어두운 화살표
      const geo = new THREE.ShapeGeometry(arrowShape(0.95)); geo.rotateX(-Math.PI / 2);
      this.arrowGeo = geo;
      this.arrowMat = new THREE.MeshBasicMaterial({ color: P.dark ? 0x23272d : 0x4c5a62, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    } else if (this.arrowMode === 'glass') {
      // 큐브 위에 떠 있는 두께 있는 짙은 유리 화살표(흰 화살표는 흰 큐브 위에서 안 읽혔다)
      const geo = new THREE.ExtrudeGeometry(arrowShape(0.8), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2); geo.translate(0, -0.025, 0);
      this.arrowGeo = geo;
      this.arrowMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 1 });
      this.arrowShadowGeo = new THREE.ShapeGeometry(arrowShape(0.82)); this.arrowShadowGeo.rotateX(-Math.PI / 2);
      this.arrowShadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    } else if (this.arrowMode === 'glow') {
      // 윗면에서 빛나는 주황 화살표 + 더하기로 섞은 번짐(흰빛은 흰 큐브 위에서 안 보였다)
      const geo = new THREE.ShapeGeometry(arrowShape(0.9)); geo.rotateX(-Math.PI / 2);
      this.arrowGeo = geo;
      this.arrowMat = new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      this.arrowHaloGeo = new THREE.ShapeGeometry(arrowShape(1.25)); this.arrowHaloGeo.rotateX(-Math.PI / 2);
      this.arrowHaloMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1 });
    }
    if (this.arrowMode === 'shimmer') {
      this.shimGeo = new THREE.PlaneGeometry(0.56, 0.56); this.shimGeo.rotateX(-Math.PI / 2);
      this.shimT = { value: 0 }; this.shimA = { value: 1 };
    }
    if (this.arrowMode === 'peek') this.peekMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, transparent: true, opacity: 0, depthWrite: false });
    if (this.arrowMode === 'trail') {
      // 큐브 가운데(넓음) → 다음 칸 가운데(좁음). 그림 평면 +y = 뒤(큐브 쪽), 판에 눕히면 -z
      const wedge = (L) => { const a = new THREE.Shape(); a.moveTo(-0.27, L); a.lineTo(0.27, L); a.lineTo(0.035, 0); a.lineTo(-0.035, 0); a.closePath(); const g = new THREE.ShapeGeometry(a); g.rotateX(-Math.PI / 2); return g; };
      this.trailGeo = [wedge(1), wedge(Math.SQRT2)];
      this.trailM = new THREE.MeshBasicMaterial({ color: P.ghost[0], transparent: true, opacity: 0.2, depthWrite: false });
    }
    this.cubes = new Map(); this.freeCubes = [];
    this.ghosts = new Map(); this.freeGhosts = [];

    // 연쇄로 깨진 큐브 조각(재사용)과 터질 때 퍼지는 고리
    this.heroEI = P.player.emissiveI ?? 0;

    // 아이템: 칸 위에 떠 있는 실제 물건 모양(유성 = 불붙은 바위, 블랙홀 = 빛 원반을 두른 검은 구 …, src/items3d.js)
    this.itemMeshes = {}; this.itemTicks = {};
    for (const k of ITEMS.kinds) {
      const it = makeItem(k);
      it.g.visible = false; it.g.scale.setScalar(ITEM_SCALE); scene.add(it.g);
      this.itemMeshes[k] = it.g; this.itemTicks[k] = it.tick;
    }
    // 크기 맞추기: 몸체 가장 긴 변이 가운데값이 되게(너무 줄거나 키우지는 않게 0.7~1.25배)
    const sizes = {}; for (const k of ITEMS.kinds) { this.itemTicks[k](0); const g = this.itemMeshes[k], sc = g.scale.x; g.scale.setScalar(1); sizes[k] = solidSize(g); g.scale.setScalar(sc); }
    const med = Object.values(sizes).sort((a, b) => a - b)[Math.floor(ITEMS.kinds.length / 2)];
    // 잰 값이 눈에 보이는 크기와 어긋나는 것(길쭉한 회오리, 반투명 사본을 못 잰 분신, 빛 팔이 긴 레이저·블랙홀·충격파)은 손으로 맞춘다
    const FIT_FIX = { tornado: 0.95, clone: 1.0, laser: 0.95, hole: 1.0, wave: 1.0, firework: 1.25 };
    this.itemFit = {}; for (const k of ITEMS.kinds) this.itemFit[k] = FIT_FIX[k] ?? Math.min(1.25, Math.max(0.7, med / (sizes[k] || med)));
    this.itemSizes = sizes;
    // 판 위를 움직이는 아이템 물체(2026-11-24 Jinwoo "회오리·톱날은 효과가 아니라 요소로 나오고 거기에 효과가", "로켓은 효과가 로켓으로"):
    // 아이템 모양을 크게 키워 판에 세우고, 빛 그림은 그 둘레에 덧붙인다
    const big = (k, sc) => { const it = makeItem(k); it.g.visible = false; it.g.scale.setScalar(sc); it.sc = sc; scene.add(it.g); return it; };
    this.twObj = big('tornado', 3.2);
    this.twFx = makeTwisterFx(); scene.add(this.twFx.g);
    this.sawObjs = [big('saw', 1.9), big('saw', 1.9)];
    this.holeBig = big('hole', HOLE_SC);
    // 레이저 포탑(아이템 그대로 크게)과 3D 광선 여덟
    this.turret = big('laser', TUR_S);
    const addM = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); cyl.rotateZ(-Math.PI / 2); cyl.translate(0.5, 0, 0);
    const ball = new THREE.SphereGeometry(1, 16, 10);
    this.beams3 = TUR_DIRS.map(() => {
      const g = new THREE.Group(); g.visible = false;
      const parts = [[0xff2a9a, 0.22], [0xff4fb8, 0.6], [0xffffff, 1]].map(([c, o]) => { const m = new THREE.Mesh(cyl, addM(c, o)); m.renderOrder = 5; g.add(m); return m; });
      const head = [[0xff4fb8, 0.55], [0xffffff, 1]].map(([c, o]) => { const m = new THREE.Mesh(ball, addM(c, o)); m.renderOrder = 5; g.add(m); return m; });
      scene.add(g); return { g, parts, head };
    });
    this.sawFx = makeSawFx(SAW_R); this.sawFx.g.visible = false; scene.add(this.sawFx.g);
    // 불꽃놀이(2026-11-24 "로켓은 불꽃놀이로"): 로켓 대신 빛나는 불꽃 알이 올라가 터지고, 색색 불꽃 알이 사방으로 퍼져 떨어진다
    this.shells = [0, 1, 2, 3, 4].map(() => { const it = makeShell(); it.g.visible = false; scene.add(it.g); return it; });
    const FWN = 52, fwDirs = [];
    for (let i = 0; i < FWN; i++) { const y = 1 - (i + 0.5) / FWN * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996; fwDirs.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r)); }
    this.fwDirs = fwDirs;
    this.fwSparks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), FWN * 6);
    this.fwSparks.frustumCulled = false; this.fwSparks.count = 0; this.fwSparks.renderOrder = 5; scene.add(this.fwSparks);
    { const c = new THREE.Color(1, 1, 1); for (let i = 0; i < FWN * 6; i++) this.fwSparks.setColorAt(i, c); }
    this.goldCoin = big('gold', 1.15);
    // 무작위로 나온 아이템을 내 큐브 위에 띄워 보여 줄 모형(2026-11-24 Jinwoo "글씨로 뜨지 말고 아이템 모양 보여주는 게"):
    // 처음 쓸 때 셰이더를 만드느라 멈추지 않게 미리 모두 만든다
    this.randModels = {};
    for (const k of ITEMS.kinds) if (k !== 'random') this.randModels[k] = big(k, ITEM_SCALE * (this.itemFit?.[k] ?? 1));
    // 유성(2026-11-24 Jinwoo "빛나는 별똥별 같아서 메테오같이"): 불붙은 바위 물체가 떨어지고, 빛 꼬리는 작게 뒤에만
    this.meteorRocks = [0, 1, 2, 3, 4, 5].map(() => big('meteor', 2.1));
    // 주사위 두 개: 굴러가 멈춘 윗면 합만큼 깬다
    this.dice = [makeDie(0.72), makeDie(0.72)];
    // 도미노 패(큐브를 치며 쓰러짐): 한꺼번에 많아도 이만큼만
    this.dominoPool = Array.from({ length: 40 }, () => { const t = makeDominoTile(0.98, 0.5, false); t.pivot.traverse((m) => { m.castShadow = false; }); t.pivot.visible = false; t.pivot.rotation.order = 'YXZ'; scene.add(t.pivot); return t.pivot; });
    for (const d of this.dice) { d.visible = false; scene.add(d); }

    // 판 위에 남는 아이템 물체: 폭탄, 튕기는 공, 블랙홀, 방패 막, 레이저 줄기, 유성
    const areaTex = canvasTexture(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(8, 8, 240, 240);
      g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 10; g.lineJoin = 'round';
      g.strokeRect(10, 10, 236, 236);
    });
    this.bombMeshes = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x2a1c1c, roughness: 0.25, clearcoat: 1, emissive: 0xff2a1a, emissiveIntensity: 0 }));
      body.position.y = 0.31; body.castShadow = true; g.add(body);
      // 터질 범위 5×5를 바닥에 붉은 테두리로 보여 준다
      const area = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 4.9), new THREE.MeshBasicMaterial({ map: areaTex, color: 0xd8483a, transparent: true, opacity: 0.3, depthWrite: false }));
      area.rotation.x = -Math.PI / 2; area.position.y = 0.014; area.renderOrder = 1; g.add(area);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0xc8a26a, metalness: 0.9, roughness: 0.3, emissive: 0xff5a2a, emissiveIntensity: 0 }));
      cap.position.y = 0.62; g.add(cap);
      g.visible = false; scene.add(g); this.bombMeshes.push({ g, body, area, cap });
    }
    // 튕기는 공(2026-11-24 Jinwoo "테니스 공은 너무 밋밋함"): 펠트 테니스공이 굴러가며 높이 튀고, 닿을 때 납작해지며 잔상을 남긴다
    const tb = makeTennisBall(0.33); this.ballMesh = tb.g; this.ballBody = tb.body; this.ballSphere = tb.ball;
    this.ballMesh.visible = false; scene.add(this.ballMesh);
    this.ballGhosts = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12), new THREE.MeshBasicMaterial({ color: 0x9ccc3a, transparent: true, opacity: 0.5 - i * 0.09, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.visible = false; scene.add(m); return m; });
    this.ballHist = [];
    this.holeGroup = new THREE.Group(); this.holeGroup.visible = false; scene.add(this.holeGroup);
    const holeDisc = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshPhysicalMaterial({ color: 0x07040f, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.2 }));
    holeDisc.rotation.x = -Math.PI / 2; holeDisc.position.y = 0.03; this.holeGroup.add(holeDisc);
    this.holeArcs = [];
    for (let i = 0; i < 3; i++) {
      // 보라 유리 고리 조각이 소용돌이친다
      const arcShape = new THREE.Shape(); arcShape.absarc(0, 0, 0.62 + i * 0.3, 0, Math.PI * 1.2, false); arcShape.absarc(0, 0, 0.5 + i * 0.3, Math.PI * 1.2, 0, true);
      const arc = new THREE.Mesh(new THREE.ExtrudeGeometry(arcShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 2, curveSegments: 32 }), new THREE.MeshPhysicalMaterial({ color: ITEM_COLOR.hole, transmission: 0.35, thickness: 0.3, roughness: 0.08, clearcoat: 1, emissive: ITEM_COLOR.hole, emissiveIntensity: 0.25 }));
      arc.rotation.x = -Math.PI / 2; arc.position.y = 0.04 + i * 0.01; this.holeGroup.add(arc); this.holeArcs.push(arc);
    }
    // 방패: 내 큐브를 감싼 유리 구슬(굴절)
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 24), new THREE.MeshPhysicalMaterial({ color: 0xd8efff, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.2, specularIntensity: 1, envMapIntensity: 2.6, depthWrite: false }));
    this.shieldMesh.visible = false; scene.add(this.shieldMesh);
    // 얼음: 큐브 재질을 잠깐 바꾸고 판에 서리가 낀다
    this.iceMat = new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, transmission: 0.35, thickness: 0.55, roughness: 0.32, ior: 1.31, clearcoat: 1, clearcoatRoughness: 0.2, emissive: 0x6fb8ff, emissiveIntensity: 0.18 });
    const frostTex = canvasTexture(256, 256, (g) => {
      const r = createSeededRng(5);
      g.clearRect(0, 0, 256, 256);
      for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(220,240,255,${0.05 + r() * 0.12})`; const x = r() * 256, y = r() * 256, w = 2 + r() * 9; g.beginPath(); g.arc(x, y, w, 0, Math.PI * 2); g.fill(); }
    });
    frostTex.wrapS = frostTex.wrapT = THREE.RepeatWrapping; frostTex.repeat.set(3, 4);
    this.frost = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.3, BD - 0.3), new THREE.MeshBasicMaterial({ map: frostTex, color: 0xcfeaff, transparent: true, opacity: 0, depthWrite: false }));
    this.frost.rotation.x = -Math.PI / 2; this.frost.position.y = 0.012; this.frost.renderOrder = 1; scene.add(this.frost);
    this.itemShadow = blob(0.8, 0.42, P.cube.shadow); this.itemShadow.visible = false; scene.add(this.itemShadow);

    this.fx = new Fx(scene);
    // 남은 턴 칸: 내 큐브 위에 떠서 카메라를 본다(무적·얼음 등 시간 있는 상태)
    const pipTex = canvasTexture(64, 64, (g) => {
      g.fillStyle = '#fff'; const r = 14, w = 64;
      g.beginPath(); g.moveTo(r, 4); g.lineTo(w - r, 4); g.quadraticCurveTo(w - 4, 4, w - 4, r); g.lineTo(w - 4, w - r); g.quadraticCurveTo(w - 4, w - 4, w - r, w - 4);
      g.lineTo(r, w - 4); g.quadraticCurveTo(4, w - 4, 4, w - r); g.lineTo(4, r); g.quadraticCurveTo(4, 4, r, 4); g.fill();
    });
    this.pipGroup = new THREE.Group(); this.pipGroup.visible = false; scene.add(this.pipGroup);
    // 칸 뒤 어두운 받침(밝은 판 위에서도 보이게)
    this.pipPlate = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.34), new THREE.MeshBasicMaterial({ map: pipTex, color: 0x101014, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }));
    this.pipPlate.renderOrder = 7; this.pipGroup.add(this.pipPlate);
    this.pips = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: pipTex, transparent: true, depthWrite: false, depthTest: false }));
      m.renderOrder = 8; this.pipGroup.add(m); this.pips.push({ m, was: false, offAt: -1e9 });
    }
  }

  makeCube() {
    const g = new THREE.Group();
    const cube = new THREE.Mesh(this.cubeGeo, this.cubeMat); g.add(cube);
    const sh = blob(1.0, 0.34, this.P.cube.shadow); sh.position.set(0.1, 0.012, 0.08); g.add(sh);
    let arrow = null;
    if (this.arrowGeo) {
      arrow = new THREE.Group();
      arrow.add(new THREE.Mesh(this.arrowGeo, this.arrowMat));
      if (this.arrowHaloGeo) { const h = new THREE.Mesh(this.arrowHaloGeo, this.arrowHaloMat); h.position.y = -0.002; arrow.add(h); }
      if (this.arrowShadowGeo) { const s = new THREE.Mesh(this.arrowShadowGeo, this.arrowShadowMat); s.name = 'shadow'; arrow.add(s); }
      arrow.children.forEach((m) => { m.renderOrder = 4; });
      g.add(arrow);
    }
    let shim = null;
    if (this.shimGeo) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uT: this.shimT, uA: this.shimA, uDir: { value: new THREE.Vector2(0, 1) } },
        vertexShader: 'varying vec2 vP; void main() { vP = position.xz / 0.28; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uT; uniform float uA; uniform vec2 uDir; varying vec2 vP;
          void main() {
            float s = dot(vP, uDir);
            float c1 = mix(-1.7, 1.7, fract(uT)), c2 = mix(-1.7, 1.7, fract(uT + 0.5));
            float b = exp(-pow((s - c1) / 0.2, 2.0)) + 0.6 * exp(-pow((s - c2) / 0.2, 2.0));
            float m = smoothstep(1.0, 0.72, max(abs(vP.x), abs(vP.y)));
            gl_FragColor = vec4(1.0, 0.72, 0.42, b * m * uA * 0.75);
          }`,
        transparent: true, depthWrite: false
      });
      shim = new THREE.Mesh(this.shimGeo, m); shim.renderOrder = 4; g.add(shim);
    }
    g.userData = { cube, sh, q: new THREE.Quaternion(), arrow, shim };
    this.scene.add(g);
    return g;
  }
  // 꾹 누르기 미리보기(peek 후보에서만 보인다)
  setPeek(on) { this.peekOn = Boolean(on); }
  makeGhost() {
    const g = new THREE.Group();
    const sq = new THREE.Mesh(this.ghostSq, this.ghostM); sq.rotation.x = -Math.PI / 2; sq.renderOrder = 2; g.add(sq);
    const pt = new THREE.Mesh(this.ghostPt, this.ghostP); pt.position.set(0, 0.002, 0.03); pt.renderOrder = 3; g.add(pt);
    const top = new THREE.Mesh(this.ghostPt, this.ghostT); top.position.set(0, CS + 0.01, 0.03); top.renderOrder = 9; top.visible = false; g.add(top); g.userData.top = top;
    if (this.glowGeo) { const gl = new THREE.Mesh(this.glowGeo, this.glowMat); gl.rotation.x = -Math.PI / 2; gl.position.y = -0.002; gl.renderOrder = 1; g.add(gl); }
    if (this.trailGeo) { const tm = new THREE.Mesh(this.trailGeo[0], this.trailM); tm.position.y = -0.001; g.add(tm); g.userData.trail = tm; }
    this.scene.add(g);
    return g;
  }

  /* ---------- 배치·크기 ---------- */
  // 화면 위·아래에 비워 둘 높이(px). 홈은 제목과 시작 단추 사이에 판을 둔다
  setLayout(kind, box) { this.layout[kind] = { ...this.layout[kind], ...box }; this.cam = null; }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.vw = w; this.vh = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.cam = null;
    if (!this.running) this.render(this.vclock);
  }
  targetCam(now) {
    const L = this.layout[this.mode === 'home' ? 'home' : 'play'];
    const toY = (px) => (2 * px) / this.vh;
    const maxW = Math.min(this.vw - 2 * L.side, 560); // 넓은 화면에서는 판 폭을 제한
    const sx = maxW / this.vw;
    const box = [-sx, sx, -1 + toY(L.bottom), 1 - toY(L.top)];
    if (this.mode === 'home') return { pitch: 0.62, yaw: this.reducedMotion || this.shakeOff ? 0 : Math.sin(now * 0.0003) * 0.13, box, pts: HOME_POINTS, topBias: 0.4 };
    return { pitch: 1.2, yaw: 0, box, pts: BOARD_POINTS, topBias: 0.3 };
  }
  fitCamera(c) {
    const cam = this.camera, [x0, x1, y0, y1] = c.box, v = new THREE.Vector3();
    cam.fov = 40;
    const dir = new THREE.Vector3(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
    let dist = cam.userData.dist || 40, b;
    const target = new THREE.Vector3();
    const measure = () => {
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of c.pts) { v.copy(p).project(cam); minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y); }
      return { minX, maxX, minY, maxY };
    };
    for (let i = 0; i < 10; i++) {
      b = measure();
      const k = Math.max((b.maxX - b.minX) / (x1 - x0), (b.maxY - b.minY) / (y1 - y0));
      if (Math.abs(k - 1) < 0.002) break;
      dist *= k;
    }
    b = measure();
    cam.userData.dist = dist;
    // 판 폭이 먼저 차서 위아래가 남으면 남는 높이의 일부만 위에 두고 판을 위로 붙인다(아래는 엄지 자리)
    const slack = Math.max(0, (y1 - y0) - (b.maxY - b.minY));
    const sy = c.topBias ? (y1 - slack * c.topBias) - b.maxY : (y0 + y1) / 2 - (b.minY + b.maxY) / 2;
    cam.projectionMatrix.elements[8] = -((x0 + x1) / 2 - (b.minX + b.maxX) / 2);
    cam.projectionMatrix.elements[9] = -sy;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  /* ---------- 판 연결 ---------- */
  setMode(mode) {
    this.mode = mode;
    if (mode === 'home' && !this.demo) this.newDemo(this.vclock);
    this.fx.clear(); this.flats.length = 0;
    if (this.bakedAll) for (const b of this.bakedAll) b.clear();
  }
  // 한 번 터지고 사라지는 효과: 연속 그림 16장을 life ms 동안. 판에 눕히거나(충격파·폭탄·유성 자리·얼음) 카메라를 보게(부수기·방패)
  flatFx(kind, x, z, now, { half = 2, life = 500, rev = false } = {}) {
    this.flats.push({ kind, x, y: 0.03, z, t0: now, half, life, sprite: false, rev });
    if (this.flats.length > 32) this.flats.shift();
  }
  spriteFx(kind, x, y, z, now, { size = 1, life = 320 } = {}) {
    this.flats.push({ kind, x, y, z, t0: now, half: size, life, sprite: true });
    if (this.flats.length > 32) this.flats.shift();
  }
  drawFlats(now) {
    if (!this.flipRing) return;
    const L = { ring: this.flipRing, ringHole: this.flipRingHole, blast: this.flipBlast, chill: this.flipChill, impact: this.flipImpact, pop: this.flipPop, fwburst: this.flipFw, glint: this.flipGlint };
    for (const k in L) L[k].begin(this.camera);
    this.flats = this.flats.filter((e) => now - e.t0 < e.life);
    const c = (this._fc ||= new THREE.Vector3()), right = (this._fr ||= new THREE.Vector3()).set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    for (const e of this.flats) {
      let f = (now - e.t0) / e.life * 16;
      if (f < 0) continue;
      if (e.rev) f = 15.99 - f; // 거꾸로: 퍼지는 고리가 안으로 모여든다
      if (e.sprite) L[e.kind].sprite(c.set(e.x, e.y, e.z), right, e.half, f, { x0: -1, x1: 1, h: 1 });
      else L[e.kind].flat(c.set(e.x, e.y, e.z), e.half, f);
    }
    for (const k in L) L[k].end();
  }
  bind(sim) { this.sim = sim; tag(sim); this.track = freshTrack(); this.track.danger = sim.deadEnds?.() || []; if (this.bakedHero) this.bakedHero.clear(); }
  capture() {
    const sim = this.sim;
    this.track.before = { obs: new Map(sim.obstacles.map((o) => [o._id, { x: o.x, y: o.y, dx: o.dx, dy: o.dy }])), player: { x: sim.playerX, y: sim.playerY }, smash: sim.smash || 0 };
  }
  commit(action, now = this.vclock) { this.applyStep(this.sim, this.track, action, now); }
  // 히트스톱: 실제 시간 ms 동안 거의 멈췄다가, slow ms 동안 느리게 흐른다
  hitStop(ms, slow = 0) {
    if (this.reducedMotion) return;
    const r = performance.now();
    this.stopUntil = Math.max(this.stopUntil, r + ms);
    if (slow) this.slowUntil = Math.max(this.slowUntil, r + ms + slow);
  }
  // 화면 흔들림 설정(끄면 흔들림·당김·홈 카메라 흔들기만 빠지고 화면 멈춤 등 나머지 연출은 그대로)
  setShake(on) { this.shakeOff = !on; }
  shakeNow(amp) { this.shakeAt = this.vclock; this.shakeAmp = amp; }
  punch(amp) { if (this.reducedMotion || this.shakeOff) return; this.punchAt = this.vclock; this.punchAmp = Math.max(amp, this.punchAmp * 0.5); }
  pendingBreaks() { return this.track.breaking.filter((b) => !b.done).length; }
  applyStep(sim, tr, action, now) {
    const before = tr.before;
    tag(sim);
    tr.danger = sim.deadEnds?.() || [];
    const ids = new Set(sim.obstacles.map((o) => o._id));
    // 연쇄로 깨지는 큐브: 이번 칸까지 굴러간 뒤 고리 차례대로 깨진다
    // 깨지는 큐브: 무적은 부딪히는 순간(움직임 절반), 번개·충격파는 움직임이 끝난 뒤 차례대로
    // 앞 턴에서 아직 안 깨진 큐브는 이어서 깨진다(빠르게 넘겨도 점수 표시가 빠지지 않게)
    tr.breaking = tr.breaking.filter((b) => !b.done).map((b) => ({ ...b, still: true }));
    tr.bolt = tr.bolt && now < tr.bolt.at + tr.bolt.points.length * tr.bolt.step + 300 ? tr.bolt : null;
    let shaken = 0;
    const firstNew = tr.breaking.length;
    tr.evFx = tr.evFx.filter((e) => now < e.end + HOLE_CLOSE + 200 || (e.kind === 'laser' && now < e.at + 1500)); // 광선은 큐브가 없어도 판 끝까지 간다
    if (tr.ballPath && now > tr.ballPath.start + tr.ballPath.path.length * tr.ballPath.step) tr.ballPath = null;
    for (const ev of sim.lastBreaks || []) {
      const k = ev.kind;
      const start = k === 'laser' ? now + TWEEN_MS + LASER_CHARGE : k === 'bolt' ? now + TWEEN_MS + BOLT_CHARGE
        : BREAK_START[k] !== undefined ? now + TWEEN_MS * BREAK_START[k]
        : k === 'ball' ? now + 170 : k === 'meteor' ? now + TWEEN_MS + 150 : k === 'hole' ? now + TWEEN_MS + HOLE_LEAD
          : k === 'tornado' ? now + 150 : k === 'saw' ? now + TWEEN_MS * 0.6 : k === 'firework' ? now + TWEEN_MS + FW_FLIGHT
            : k === 'clone' ? now + TWEEN_MS * 0.9 : k === 'domino' ? now + TWEEN_MS * 0.6 + DOMINO_FALL + (ev.chain ? 300 : 0)
              : k === 'dice' ? now + TWEEN_MS * 0.6 + DICE_ROLL + DICE_HOLD : now + TWEEN_MS;
      const step = k === 'laser' && (this.laserFx === 'ray' || 'ACD'.includes(this.laserFx)) ? RAY_STEP : BREAK_STEP[k] ?? RING_MS;
      const lb = k === 'laser' && this.laserFx === 'B';
      const stepK = k === 'bolt' && this.boltFx === 'C' ? 40 : step; // 번개 C: 한 번에 이어진 줄기를 따라 빠르게 와르르
      const center = ev.origin || (k === 'meteor' || k === 'ball' ? null : { x: sim.playerX, y: sim.playerY });
      // 회오리는 걸음마다 그 칸, 불꽃놀이는 발마다 터진 자리, 분신은 분신 자리에서 밀려난다
      const ringCenter = (i) => (k === 'tornado' && ev.path ? ev.path[i + 1] : k === 'firework' && ev.origins ? ev.origins[i] : k === 'clone' && ev.path ? ev.path[1] : center);
      // 한 묶음에 큐브가 많으면(도미노 연쇄 등) 한 프레임에 몰려 깨지지 않게 나와 가까운 순으로 조금씩 늦춘다
      ev.rings.forEach((ring, i) => {
        const rc = ringCenter(i);
        const list = ring.length > 6 ? [...ring].sort((a, b) => Math.hypot(a.x - sim.playerX, a.y - sim.playerY) - Math.hypot(b.x - sim.playerX, b.y - sim.playerY)) : ring;
        list.forEach((o, j) => {
          if (!before.obs.has(o._id)) return;
          // 톱날은 돌던 날이 그 큐브 자리를 지나는 순간에 자른다
          const at = k === 'saw' ? sawHit(start, o.x - sim.playerX, o.y - sim.playerY)
            : lb ? start + LB_ORDER.indexOf(turK(o.x - rc.x, o.y - rc.y)) * LB_SEQ + (Math.max(Math.abs(o.x - rc.x), Math.abs(o.y - rc.y)) - 1) * LB_TILE + 40 // 차례 사격: 그 방향 포신이 쏠 때
            : start + i * stepK + (ring.length > 6 ? j * 22 : 0);
          if (k === 'saw') tr.sawUntil = Math.max(tr.sawUntil, at + 420);
          tr.breaking.push({ id: o._id, x: o.x, y: o.y, dx: o.dx, dy: o.dy, at, t0: now, kind: k, done: false, cx: rc ? rc.x : o.x, cy: rc ? rc.y : o.y, gold: Boolean(ev.gold),
            // 블랙홀: 빨려 들어간 큐브는 그때 깨지지 않고, 블랙홀이 닫히며 터질 때(닫힘 0.85, 섬광과 같은 때) 한꺼번에 깨져 튀어나온다
            // (2026-11-26 Jinwoo "빨려 들어갔다가 터질 때 애들이 부서지면")
            burstAt: k === 'hole' ? start + ev.rings.length * step + HOLE_CLOSE * 0.85 : undefined });
          // 도미노: 큐브 앞(원점 쪽)에 패가 서서 쓰러지며 큐브를 친다
          if (k === 'domino') tr.dominoTiles.push({ x: o.x, y: o.y, fx: rc ? rc.x : o.x, fy: rc ? rc.y : o.y, at });
        });
      });
      if (k === 'laser' || k === 'bomb' || k === 'hole') {
        tr.evFx.push({ kind: k, at: k === 'hole' ? start - HOLE_LEAD : start - (k === 'laser' ? 30 : 0), origin: ev.origin || { x: sim.playerX, y: sim.playerY }, total: ev.rings.flat().length, end: lb ? start + 8 * LB_SEQ + 300 : start + ev.rings.length * step, fired: false });
        if (k === 'laser' && 'ABCD'.includes(this.laserFx)) tr.turret = { t0: now + TWEEN_MS * 0.4, at: start - 30, origin: ev.origin || { x: sim.playerX, y: sim.playerY }, ang: 0, last: now, burst: false, recoil: [] };
      }
      // 모으기: 내 큐브로 빛(레이저: 바닥 고리가 모여듦, 번개: 불꽃이 튐)이 차오르다가 start에 쏜다
      if (k === 'laser' || k === 'bolt') tr.charge = { kind: k, t0: now + TWEEN_MS * 0.4, at: start - (k === 'laser' ? 30 : 40), origin: ev.origin || { x: sim.playerX, y: sim.playerY }, started: false, half: false, nextL: 0 };
      if (k === 'ball' && ev.path) tr.ballPath = { path: ev.path, start: now + 60, step: 110 };
      if (k === 'shield') tr.shieldPopAt = start;
      if (k === 'thaw') { tr.thawAt = start; tr.thawUntil = start + ev.rings.length * step + 120; tr.thawCenter = { x: sim.playerX, y: sim.playerY }; tr.thawFx = false; }
      if (ev.kind === 'wave' || ev.kind === 'graze') { tr.burstAt = start; tr.burstCenter = { x: sim.playerX, y: sim.playerY }; tr.burstCount = ev.rings.flat().length; shaken += tr.burstCount; }
      if (ev.kind === 'bolt') { tr.bolt = { t0: now + TWEEN_MS * 0.4, at: start, step: stepK, points: [ev.origin, ...ev.rings.map((r) => ({ x: r[0].x, y: r[0].y }))] }; shaken += ev.rings.length; }
      if (ev.kind === 'smash-start') tr.smashAt = now;
      // 새 아이템 6종(2026-11-24): 불꽃놀이·회오리·톱날·분신·도미노·황금
      if (k === 'tornado' && ev.path) tr.tornado = { path: ev.path, start: now, step, until: now + ev.path.length * step + 420, fx: false, count: ev.rings.flat().length };
      if (k === 'saw') { tr.sawAt = start; tr.sawFx = false; tr.sawCount = ev.rings.flat().length; tr.sawUntil = Math.max(tr.sawUntil, start + 600); }
      if (k === 'domino') tr.dominoQ.push({ at: start - DOMINO_FALL, count: ev.rings.flat().length, ms: ev.rings.length * step + DOMINO_FALL, chain: Boolean(ev.chain), fired: false });
      if (k === 'dice' && ev.dice) tr.diceRoll = { at: now + TWEEN_MS * 0.6, vals: ev.dice, from: { x: sim.playerX, y: sim.playerY }, rolled: false, landed: false, until: start + ev.rings.length * step + 500, seed: Math.random() };
      if (k === 'saw-start') tr.sawUntil = Math.max(tr.sawUntil, now + 700);
      if (k === 'clone-start') tr.clone = { from: ev.origin, to: ev.origin, t0: now, born: true, startFx: false, fx: true, count: 0 };
      if (k === 'clone' && ev.path) tr.clone = { from: ev.path[0], to: ev.path[1], t0: now, born: false, startFx: true, fx: false, count: ev.rings.flat().length };
      if (k === 'clone-end') tr.cloneEnd = { at: now + TWEEN_MS, origin: ev.origin, fx: false };
      if (k === 'firework') tr.fireworks = { origins: ev.origins || [], counts: ev.rings.map((r) => r.length), at: now + TWEEN_MS, step, from: { x: sim.playerX, y: sim.playerY }, burst: [], launchFx: false };
      if (k === 'gold-start') tr.goldFx = { at: now + TWEEN_MS * 0.85, fired: false };
      if (k === 'gold-end') tr.goldEnd = { at: now + TWEEN_MS, fired: false };
    }
    // 이번 턴에 생긴 깨짐에 차례 번호를 매긴다(소리 높이·히트스톱·점수 구슬)
    const fresh = tr.breaking.slice(firstNew).sort((a, b) => (a.burstAt ?? a.at) - (b.burstAt ?? b.at));
    fresh.forEach((b, i) => { b.seq = i; b.total = fresh.length; });
    if (tr.burstCenter && tr.burstAt >= now) tr.burstFx = false;
    if (sim.lastPicked) { tr.pickAt = now + TWEEN_MS * 0.85; tr.pickKind = sim.lastPicked; tr.pickRandom = Boolean(sim.lastRandom); tr.randPool = tr.pickRandom ? sim.itemPool().kinds.filter((k) => k !== 'random' && k !== sim.lastPicked) : null; tr.pickPos = { x: sim.playerX, y: sim.playerY }; tr.pickFx = false; }
    tr.landFx = false;
    if (sim.item && sim.item.born === sim.turn) tr.itemFx = false;
    const breakingIds = new Set(tr.breaking.map((b) => b.id));
    tr.leaving = [...before.obs.entries()].filter(([id]) => !ids.has(id) && !breakingIds.has(id)).map(([id, o]) => ({ id, ...o }));
    tr.born = new Set(sim.obstacles.filter((o) => !before.obs.has(o._id)).map((o) => o._id));
    tr.bornFx = new Set();
    tr.prev = before;
    tr.moved = before.player.x !== sim.playerX || before.player.y !== sim.playerY;
    const d = ACTIONS[action]; tr.face = { dx: d[0], dy: d[1] };
    tr.t0 = now;
    if (sim.over) { tr.crash = { x: sim.playerX, y: sim.playerY }; tr.crashT = now; tr.crashFx = false; }
  }
  impact() { this.shakeAt = this.vclock; this.shakeAmp = 0.2; this.hitStop(110, 420); this.punch(0.07); }
  // 이어하기: 치운 장애물은 사라지고 구슬이 다시 놓인다
  revived() {
    const tr = this.track;
    tr.crash = null; tr.prev = null; tr.leaving = []; tr.born = new Set(); tr.breaking = []; tr.bolt = null;
    tr.t0 = this.vclock; tr.revivedAt = tr.t0;
    // 부서진 내 큐브 조각(판에 남겨 두는 keep 조각)을 치운다(2026-11-25 "이어가기 하면 주인공 잔해가 안 없어짐")
    if (this.bakedHero) this.bakedHero.clear();
    tag(this.sim);
  }
  newDemo(now) {
    const seed = 303 + Math.floor(Math.random() * 1000);
    const rng = createSeededRng(seed);
    let sim;
    for (let s = 0; s < 20; s++) {
      sim = new DodgeSim(this.cols, this.rows, rng, { ...SPAWN, itemKinds: this.demoKinds || undefined }); sim.seedObstacles(SPAWN.startCount);
      let ok = true;
      while (sim.turn < 70) { sim.step(botAction(sim, rng)); if (sim.over) { ok = false; break; } }
      if (ok) break;
    }
    tag(sim);
    this.demo = { sim, track: freshTrack(), nextAt: now + DEMO_TURN_MS, rng };
  }
  tickDemo(now) {
    const D = this.demo;
    if (D.sim.over) { if (now - D.track.crashT > 1700) this.newDemo(now); return; }
    if (now < D.nextAt) return;
    D.track.before = { obs: new Map(D.sim.obstacles.map((o) => [o._id, { x: o.x, y: o.y, dx: o.dx, dy: o.dy }])), player: { x: D.sim.playerX, y: D.sim.playerY }, smash: D.sim.smash || 0 };
    const a = itemBotAction(D.sim, D.rng);
    D.sim.step(a);
    this.applyStep(D.sim, D.track, a, now);
    D.nextAt = now + DEMO_TURN_MS;
  }

  /* ---------- 그리기 ---------- */
  start() { if (this.running) return; this.running = true; this.lastReal = performance.now(); this.last = this.vclock; this.raf = requestAnimationFrame((t) => this.loop(t)); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  loop(real) {
    if (!this.running) return;
    const d = Math.min(100, Math.max(0, real - this.lastReal)); this.lastReal = real;
    this.vclock += d * (real < this.stopUntil ? 0.04 : real < this.slowUntil ? 0.35 : 1) * this.timeScale; // timeScale: 효과 확인용 느린 재생(개발용)
    this.render(this.vclock);
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }
  render(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (this.mode === 'home') { if (!this.demo) this.newDemo(now); this.tickDemo(now); }
    const sim = this.mode === 'home' ? this.demo.sim : this.sim;
    const tr = this.mode === 'home' ? this.demo.track : this.track;
    if (!sim) { this.renderer.render(this.scene, this.camera); return; }
    // 카메라: 홈↔플레이 전환을 부드럽게
    const tc = this.targetCam(now);
    if (!this.cam) this.cam = { pitch: tc.pitch, yaw: tc.yaw, box: [...tc.box], pts: tc.pts };
    const k = 1 - Math.exp(-dt * 7);
    this.cam.pitch = lerp(this.cam.pitch, tc.pitch, k); this.cam.yaw = lerp(this.cam.yaw, tc.yaw, k);
    this.cam.box = this.cam.box.map((v, i) => lerp(v, tc.box[i], k)); this.cam.pts = tc.pts; this.cam.topBias = tc.topBias || 0;
    this.fitCamera(this.cam);
    if (this.mode !== 'home' && !this.reducedMotion && !this.shakeOff) {
      const s = (now - this.shakeAt) / 320;
      if (s >= 0 && s < 1) { const a = (1 - s) * this.shakeAmp * SHAKE_K; this.camera.position.x += Math.sin(now * 0.09) * a; this.camera.position.z += Math.cos(now * 0.07) * a * 0.6; }
      // 크게 깨질 때 화면이 살짝 당겨졌다 돌아온다
      const ps = (now - this.punchAt) / 260;
      if (ps >= 0 && ps < 1) {
        const z = 1 + this.punchAmp * PUNCH_K * Math.sin(Math.PI * ps) * (1 - ps), el = this.camera.projectionMatrix.elements;
        el[0] *= z; el[5] *= z; this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      }
    }
    this.pieceDt = dt;
    this.drawPieces(sim, tr, now);
    this.drawEffects(sim, tr, now, dt);
    this.drawFlats(now);
    this.fx.update(now, dt);
    if (this.bakedAll) for (const b of this.bakedAll) b.update(now);
    this.renderer.render(this.scene, this.camera);
  }
  drawPieces(sim, tr, now) {
    const t = clamp01((now - tr.t0) / TWEEN_MS), e = easeInOut(t), age = now - tr.t0;
    // 나: 한 칸 움직이면 90° 구른다. 벽에 막히면 그쪽으로 살짝 기울었다 돌아온다
    const pp = tr.prev ? tr.prev.player : { x: sim.playerX, y: sim.playerY };
    const dx = sim.playerX - pp.x, dy = sim.playerY - pp.y;
    const px = lerp(pp.x, sim.playerX, e), py = lerp(pp.y, sim.playerY, e);
    let h = 0;
    const rq = this.heroQ || (this.heroQ = new THREE.Quaternion());
    if (dx || dy) { rollQ(dx, dy, (Math.PI / 2) * e, rq); h = (CS / 2) * (Math.SQRT2 - 1) * Math.sin(Math.PI * e); }
    else if (tr.prev) { rollQ(tr.face.dx, tr.face.dy, Math.sin(Math.PI * t) * 0.22, rq); }
    else rq.identity();
    if ((dx || dy) && t >= 1) rq.identity(); // 다 구른 큐브는 똑같이 보이므로 자세를 되돌려 눌림을 위아래로 준다
    // 내려앉을 때 살짝 눌렸다 튀어 오른다
    const land = (now - tr.t0 - TWEEN_MS) / 170;
    this.heroSquash = tr.prev && land >= 0 && land < 1 ? Math.sin(Math.PI * land) * (1 - land) * (tr.moved ? 0.17 : 0.1) : 0;
    if (tr.prev && !tr.landFx && t >= 1 && !sim.over) {
      tr.landFx = true;
      const lx = this.wx(sim.playerX), lz = this.wz(sim.playerY);
      if (tr.prev.smash > 0) {
        // 무적 중 한 칸 움직일 때마다: 무거워진 큐브가 내려앉으며 바닥의 유리 가루가 튀고, 먹을 때와 같은 충격 빛살과 고리가 터진다
        // (2026-11-24 Jinwoo "망치 먹었을 때 나오는 이펙트가 남은 움직임에도 나오면 좋겠어")
        this.sprayAt(lx, lz, now, { scale: 1, color: this.tint === 'stained' ? GLASS_TINT.smash : 0xffffff });
        this.spriteFx('impact', lx, CS / 2, lz, now, { size: 1.25, life: 340 });
        this.flatFx('blast', lx, lz, now, { half: 1.5, life: 360 });
        this.fx.light(lx, lz, { color: this.lightTint('smash'), intensity: 6, life: 300 }, now);
        if (tr === this.track && this.mode !== 'home') { this.shakeAt = now; this.shakeAmp = 0.05; this.punch(0.02); }
        this.emitFx(tr, 'smash-step');
      }
    }
    if (tr.revivedAt) { const r = clamp01((now - tr.revivedAt) / 420); h += (1 - easeOut(r)) * 2.2; if (r >= 1) tr.revivedAt = 0; }
    const broken = tr.crash && now - tr.crashT > 40;
    if (broken && !tr.crashFx) {
      tr.crashFx = true;
      const cx = this.wx(tr.crash.x), cz = this.wz(tr.crash.y);
      this.fx.light(cx, cz, { color: 0xff7a3a, intensity: 9, life: 520 }, now);
      // 내 큐브도 Blender 깨짐으로(움직이던 쪽으로 쏟아진다), 조각은 판에 남는다
      if (this.bakedHero) {
        const pp = tr.prev ? tr.prev.player : null, mx = pp ? sim.playerX - pp.x : 0, my = pp ? sim.playerY - pp.y : 0;
        this.bakedHero.clear(); this.bakedHero.spawn(cx, CS / 2, cz, mx, my, now);
      }
    }
    this.hero.visible = !broken; this.mShadow.visible = !broken; this.caustic.visible = !broken;
    this.hero.position.set(this.wx(px), CS / 2 + h, this.wz(py)); this.hero.quaternion.copy(rq);
    this.mShadow.position.set(this.wx(px) + 0.1, 0.012, this.wz(py) + 0.08);
    this.mShadow.material.opacity = (this.P.dark ? 0.55 : 0.38) * clamp01(1 - h * 0.5);
    this.caustic.position.set(this.wx(px) + 0.16, 0.014, this.wz(py) + 0.13);

    // 큐브
    const seen = new Set();
    const frozen = (sim.freeze > 0 || now < tr.thawUntil) && !sim.over;
    this.pulseK = 0;
    if (this.arrowMode === 'pulse' && !frozen && !sim.over) {
      // 구른 뒤 0.2초에 첫 맥박, 그 뒤 1.1초마다: 110ms에 툭 기울어 80ms 머물고 310ms에 돌아온다
      const p0 = (tr.prev ? age : now) - TWEEN_MS - 200;
      if (p0 > 0) { const ph = p0 % 1100; this.pulseK = ph < 110 ? easeOut(ph / 110) : ph < 190 ? 1 : ph < 500 ? 1 - easeInOut((ph - 190) / 310) : 0; }
    }
    if (this.shimT) { this.shimT.value = now / 950; const k = tr.prev ? 1 - Math.sin(Math.PI * e) : 1; this.shimA.value = k * k; }
    const place = (id, o, leaving, still = false) => {
      seen.add(id);
      let g = this.cubes.get(id);
      if (!g) { g = this.freeCubes.pop() || this.makeCube(); g.visible = true; this.cubes.set(id, g); }
      const b = !leaving && !still && tr.prev ? tr.prev.obs.get(id) : null;
      const fx = leaving ? o.x : (b ? b.x : o.x), fy = leaving ? o.y : (b ? b.y : o.y);
      const tx = leaving ? o.x + o.dx : o.x, ty = leaving ? o.y + o.dy : o.y;
      const born = !leaving && tr.born.has(id);
      const { cube, sh, q } = g.userData;
      cube.material = frozen ? this.iceMat : this.cubeMat;
      let hh, s = 1, vis = true;
      // 기운 자세(tilt 후보): 갈 쪽으로 L만큼 기운 채 서 있다가 그 자세에서 굴러 다시 L만큼 기운 채 멈춘다. 바닥에 닿는 높이는 정확히 계산
      const L = this.lean + (leaving ? 0 : 0.34 * this.pulseK);
      const lift = (a) => o.dx && o.dy
        ? (CS / 2 - CUBE_RAD) * (Math.SQRT2 * Math.abs(Math.sin(a)) + Math.abs(Math.cos(a))) + CUBE_RAD - CS / 2
        : (CS / 2 - CUBE_RAD) * (Math.abs(Math.sin(a)) + Math.abs(Math.cos(a))) + CUBE_RAD - CS / 2;
      if (o.dx && o.dy) {
        // 대각선: 진행 방향에 수직인 축으로 180° 넘어간다(꼭짓점으로 섰다가 반대로 눕는다). 90°에서 멈추면 비스듬히 서 있게 된다
        const a = Math.PI * e + L;
        rollQ(o.dx, o.dy, a, q);
        hh = lift(a);
      } else if (L) {
        const a = (Math.PI / 2) * e + L;
        rollQ(o.dx, o.dy, a, q); hh = lift(a);
      } else {
        hh = (CS / 2) * (Math.SQRT2 - 1) * Math.sin(Math.PI * e);
        rollQ(o.dx, o.dy, (Math.PI / 2) * e, q);
      }
      if (!tr.prev || still) { hh = L ? lift(L) : 0; if (L) rollQ(o.dx, o.dy, L, q); else q.identity(); }
      if (born) {
        // 위에서 떨어져 한 번 통 튀고 앉는다
        hh = t < 0.72 ? 2.6 * (1 - Math.pow(t / 0.72, 2)) : 0.16 * Math.sin(Math.PI * (t - 0.72) / 0.28);
        s = 0.6 + 0.4 * clamp01(t / 0.5); q.identity();
        if (L && t >= 0.72) { const k = easeInOut(clamp01((t - 0.72) / 0.28)); rollQ(o.dx, o.dy, L * k, q); hh += lift(L * k); }
        if (t >= 0.72 && tr.bornFx && !tr.bornFx.has(id)) {
          tr.bornFx.add(id);
          const bx = this.wx(o.x), bz = this.wz(o.y);
          this.sprayAt(bx, bz, now, { scale: 0.6 });
        }
      }
      if (leaving) { const kk = Math.max(0, e - 0.42) / 0.58; hh -= kk * kk * 2.4; s = 1 - kk * 0.5; if (t >= 1) vis = false; }
      g.visible = vis;
      g.position.set(this.wx(lerp(fx, tx, e)), 0, this.wz(lerp(fy, ty, e)));
      cube.position.y = CS / 2 + hh; cube.quaternion.copy(q); cube.scale.setScalar(s);
      if (this.pulseK && !leaving) { const n = Math.hypot(o.dx, o.dy) || 1, k = 0.1 * this.pulseK / n; g.position.x += o.dx * k; g.position.z += o.dy * k; }
      const shm = g.userData.shim;
      if (shm) {
        const on = !leaving && !frozen && !sim.over && (!born || t >= 0.72);
        shm.visible = on;
        if (on) { const n = Math.hypot(o.dx, o.dy) || 1; shm.material.uniforms.uDir.value.set(o.dx / n, o.dy / n); shm.position.y = CS + Math.max(0, hh) + 0.004; }
      }
      const ar = g.userData.arrow;
      if (ar) {
        // 굴러가는 동안 윗면이 기울어 납작한 화살표는 잠깐 숨기고(아래 재질 투명도), 떠 있는 화살표는 큐브를 따라 위아래로만 움직인다
        const near = this.arrowMode !== 'near' || Math.max(Math.abs(o.x - sim.playerX), Math.abs(o.y - sim.playerY)) <= 2;
        const show = near && !leaving && !frozen && !sim.over && (!born || t >= 0.72);
        ar.visible = show;
        if (show) {
          ar.rotation.y = ang(o.dx, o.dy);
          if (this.arrowMode === 'glass') {
            const lift = 0.26 + 0.025 * Math.sin(now / 420 + id * 1.7);
            ar.position.y = CS + Math.max(0, hh) + lift;
            const sd = ar.getObjectByName('shadow'); sd.position.y = -lift - Math.max(0, hh) + 0.004;
          } else ar.position.y = CS + Math.max(0, hh) + 0.004;
        }
      }
      sh.material.opacity = (this.P.dark ? 0.5 : 0.34) * clamp01(1 - Math.max(0, hh) * 0.6); sh.visible = !leaving || e < 0.45;
    };
    for (const o of sim.obstacles) place(o._id, o, false);
    for (const o of tr.leaving) place(o.id, o, true);
    for (const b of tr.breaking) {
      if (now < b.at) {
        place(b.id, b, false, b.still);
        // 깨지기 직전 살짝 부풀었다 터진다
        const left = b.at - now, g = this.cubes.get(b.id);
        if (b.kind === 'hole' && g && left < HOLE_PULL) {
          // 블랙홀: 중심으로 빨려 들며 줄어들고 돈다
          const k = easeInOut(1 - left / HOLE_PULL);
          if (this.holeFx === 'item') {
            // 중심 둘레를 돌며(최대 반 바퀴) 떠 있는 블랙홀 높이로 빨려 올라가 작아진다
            const cx = this.wx(b.cx), cz = this.wz(b.cy), ox = g.position.x - cx, oz = g.position.z - cz, a = k * 1.6, r = 1 - k;
            g.position.x = cx + (ox * Math.cos(a) - oz * Math.sin(a)) * r; g.position.z = cz + (ox * Math.sin(a) + oz * Math.cos(a)) * r;
            g.userData.cube.scale.setScalar(1 - 0.85 * k); g.userData.cube.rotation.y += 0.3; g.userData.cube.position.y = CS / 2 + (HOLE_Y - CS / 2) * k * k;
          } else {
            g.position.x = lerp(g.position.x, this.wx(b.cx), k); g.position.z = lerp(g.position.z, this.wz(b.cy), k);
            g.userData.cube.scale.setScalar(1 - 0.75 * k); g.userData.cube.rotation.y += 0.25; g.userData.cube.position.y = CS / 2 + 0.25 * Math.sin(Math.PI * k);
          }
        } else if (left < 80 && g) { const k = 1 - left / 80; g.userData.cube.scale.setScalar(1 + 0.26 * k); g.userData.cube.position.y += 0.07 * k; }
      } else if (b.burstAt !== undefined && !b.done) {
        // 삼킴: 큐브는 사라지고 블랙홀이 툭 부푼다. 터질 때 블랙홀 자리에서 큐브가 왔던 쪽으로 조각이 튀어나온다
        if (!b.swallowed) { b.swallowed = true; this.holeGulp = now; }
        if (now >= b.burstAt + (b.seq || 0) * 14) {
          b.done = true;
          let ox = b.x - b.cx, oy = b.y - b.cy;
          if (!ox && !oy) { const a = (b.seq || 0) * 2.4; ox = Math.cos(a); oy = Math.sin(a); }
          const l = Math.hypot(ox, oy); ox /= l; oy /= l;
          // 깨지는 자리를 가운데에서 0.7~1.5칸 바깥으로 흩어 조각이 한 덩어리로 뭉치지 않게 한다
          const r = 0.7 + (((b.seq || 0) * 7) % 5) * 0.2;
          this.breakCube({ ...b, kind: 'holeburst', x: b.cx + ox * r, y: b.cy + oy * r, cx: b.cx, cy: b.cy }, now, tr);
        }
      } else if (!b.done) { b.done = true; this.breakCube(b, now, tr); }
    }
    for (const [id, g] of this.cubes) if (!seen.has(id)) { g.visible = false; this.freeCubes.push(g); this.cubes.delete(id); }

    // 다음 칸 표시
    const gseen = new Set();
    let pn = 0;
    if (this.peekMat) {
      this.peekK += ((this.peekOn && !sim.over && !frozen ? 1 : 0) - this.peekK) * 0.25;
      this.peekMat.opacity = 0.5 * this.peekK * (tr.prev ? easeOut(clamp01((age - 60) / 200)) : 1);
    }
    const taken = new Set(sim.obstacles.map((o) => o.x * 100 + o.y));
    if (!sim.over && !frozen) for (const o of sim.obstacles) {
      const gx = o.x + o.dx, gy = o.y + o.dy;
      if (gx < 0 || gx >= sim.width || gy < 0 || gy >= sim.height) continue;
      if (this.peekMat && this.peekK > 0.02) {
        let m = this.peeks[pn];
        if (!m) { m = new THREE.Mesh(this.cubeGeo, this.peekMat); m.renderOrder = 6; this.scene.add(m); this.peeks.push(m); }
        m.visible = true; m.position.set(this.wx(gx), CS / 2, this.wz(gy)); m.scale.setScalar(0.94); pn++;
      }
      gseen.add(o._id);
      let g = this.ghosts.get(o._id);
      if (!g) { g = this.freeGhosts.pop() || this.makeGhost(); g.visible = true; this.ghosts.set(o._id, g); }
      g.position.set(this.wx(gx), 0.006, this.wz(gy)); g.rotation.y = ang(o.dx, o.dy);
      g.userData.top.visible = this.topMark && taken.has(gx * 100 + gy);
      if (g.userData.trail) g.userData.trail.geometry = this.trailGeo[o.dx && o.dy ? 1 : 0];
    }
    for (const [id, g] of this.ghosts) if (!gseen.has(id)) { g.visible = false; this.freeGhosts.push(g); this.ghosts.delete(id); }
    for (let i = pn; i < this.peeks.length; i++) this.peeks[i].visible = false;
    const ga = tr.prev ? easeOut(clamp01((age - 90) / 260)) : 1;
    // 막다른 칸: 큐브가 다 구른 뒤 나타나 천천히 맥박친다(홈 시범 판에는 안 보임)
    const dl = this.mode === 'home' || sim.over ? [] : tr.danger || [];
    this.dangers.forEach((m, i) => { const d = dl[i]; m.visible = Boolean(d); if (d) m.position.set(this.wx(d.x), 0.006, this.wz(d.y)); });
    { const k = (0.75 + 0.25 * Math.sin(now * 0.006)) * (tr.prev ? easeOut(clamp01((age - TWEEN_MS) / 200)) : 1); this.dangerMat.opacity = 0.24 * k; this.dangerRingMat.opacity = 0.75 * k; }
    const gA = this.ghostA[this.P.dark ? 0 : 1]; this.ghostM.opacity = gA[0] * ga; this.ghostP.opacity = gA[1] * ga;
    if (this.glowMat) this.glowMat.opacity = (this.P.dark ? 0.32 : 0.45) * ga;
    // 윗면 세모는 큐브가 다 구른 뒤에 나온다(구르는 동안은 아래 큐브가 그 칸에 아직 없다)
    this.ghostT.opacity = (this.markMode === 'amber' ? 0.95 : 0.85) * (tr.prev ? easeOut(clamp01((age - TWEEN_MS) / 160)) : 1);
    if (this.trailM) this.trailM.opacity = (this.P.dark ? 0.2 : 0.26) * ga;
    if (this.arrowMat) {
      // 화살표가 모든 큐브 위에 있으면 바닥 세모는 빼고 다음 칸 사각만 옅게 남긴다
      if (this.arrowMode !== 'near') this.ghostP.opacity = 0;
      if (this.arrowMode !== 'glass') {
        const k = tr.prev ? 1 - Math.sin(Math.PI * e) : 1, fade = k * k;
        this.arrowMat.opacity = (this.arrowMode === 'glow' ? 0.95 : 0.72) * fade;
        if (this.arrowHaloMat) this.arrowHaloMat.opacity = 0.35 * fade;
      }
    }

  }
  // 깨진 큐브 한 개: 소리·점수 연결(플레이 판만), 히트스톱, 화면 당김
  breakCube(b, now, tr) {
    this.shatterAt(b.x, b.y, now, b);
    // 파괴 광선에 맞은 큐브는 그 자리에서 빛이 터지며 부서진다
    if (b.kind === 'laser' && this.laserFx !== 'old') {
      const qx = this.wx(b.x), qz = this.wz(b.y);
      this.spriteFx('impact', qx, CS / 2, qz, now, { size: 1.05, life: 280 });
      this.fx.light(qx, qz, { color: ITEM_COLOR.laser, intensity: 6, life: 200 }, now);
    }
    if (tr !== this.track || this.mode === 'home') return;
    const total = b.total ?? 1, seq = b.seq ?? 0;
    if (seq === 0) { this.hitStop(38 + Math.min(60, total * 5)); this.punch(Math.min(0.06, 0.016 + total * 0.003)); }
    if (b.kind === 'smash') { this.shakeAt = now; this.shakeAmp = Math.max(this.shakeAmp * 0.5, 0.08); }
    if (total >= 6 && seq === total - 1) { this.hitStop(70); this.shakeAt = now; this.shakeAmp = Math.min(0.16, 0.05 + total * 0.004); }
    if (this.onBreak) this.onBreak({ kind: b.kind, seq, total, gold: Boolean(b.gold), screen: this.screenOf(this.wx(b.x), CS / 2, this.wz(b.y)) });
  }
  // 조각 10개가 튀어 올라 판에 통통 튀고 미끄러지다 사라진다. 터진 중심에서 바깥으로 밀린다
  shatterAt(x, y, now, b = {}) {
    const cx = this.wx(x), cz = this.wz(y), kind = b.kind || 'wave';
    let ox = x - (b.cx ?? x), oz = y - (b.cy ?? y);
    const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
    const push = ox || oz ? (kind === 'smash' ? 3 : 2) : 0;
    const many = (b.total || 1) > 12, col = this.shardTint(kind);
    // 블랙홀은 조각 없이 빨려 사라진다(가루만 조금)
    // Blender에서 쪼개고 물리로 터뜨린 깨짐(조각이 깨지기 전 큐브 모양에서 시작한다). 블랙홀은 빨려 들어가 조각 없음
    if (kind === 'hole') this.holeGulp = now;
    if (this.baked && kind !== 'hole') this.baked.spawn(cx, CS / 2, cz, push ? ox : 0, push ? oz : 0, now);
    // 부수기: 커진 내 큐브가 짓누른 자리마다 충격 빛살
    if (kind === 'smash') this.spriteFx('impact', cx, CS / 2, cz, now, { size: 1.0, life: 320 });
    else if (kind === 'saw') this.spriteFx('impact', cx, CS / 2, cz, now, { size: 0.65, life: 260 });
    else if (kind === 'dice') this.spriteFx('impact', cx, CS / 2, cz, now, { size: 0.6, life: 240 });
    else if (kind === 'domino') this.spriteFx('impact', cx, CS * 0.7, cz, now, { size: 0.55, life: 240 });
    else if (kind === 'clone') this.spriteFx('pop', cx, CS / 2, cz, now, { size: 0.85, life: 320 });
    if (b.gold) this.spriteFx('glint', cx, CS * 0.8, cz, now, { size: 0.8, life: 420 }); // 황금 중: 깬 큐브마다 금빛 반짝임(점수 2배)
    void many; void col;
    if (!b.seq || b.seq % 3 === 0) this.fx.light(cx, cz, { color: this.lightTint(kind), intensity: 4 + Math.min(4, (b.total || 1) * 0.35), life: 260 }, now);
  }
  // 새 아이템 6종의 판 위 모습(2026-11-24): 회오리·톱날 고리·분신·불꽃놀이 로켓·도미노·황금
  // 무작위: 내 큐브 위에서 다른 아이템 모양이 빠르게 바뀌다가(소리 '따르륵'과 같은 0.36초) 나온 아이템에서 멈춰 커지고,
  // 잠깐 떠 있다가 내 큐브로 작아지며 들어간다
  drawRandomPop(tr, now) {
    const R = tr.randPop, M = this.randModels;
    if (!M) return;
    let show = null, sc = 0, y = 0;
    if (R) {
      const age = now - R.t0, SPIN = 360, POP = 240, HOLD = 1050, OUT = 220;
      if (age >= SPIN + HOLD + OUT) tr.randPop = null;
      else if (age < SPIN) { show = R.pool[Math.floor(age / 60) % R.pool.length]; sc = 0.9 + 0.4 * easeOutBack(clamp01(age / 120)); y = 1.6; }
      else {
        show = R.kind;
        if (!R.revealed) { R.revealed = true; const hx = this.hero.position.x, hz = this.hero.position.z; this.spriteFx('glint', hx, 1.8, hz, now, { size: 2.2, life: 420 }); this.fx.light(hx, hz, { color: ITEM_COLOR[R.kind] ?? 0xffffff, intensity: 5, life: 320 }, now); }
        const a = age - SPIN;
        if (a < POP) { sc = 1.3 + 0.9 * easeOutBack(a / POP); y = 1.6 + 0.2 * (a / POP); }
        else if (a < HOLD) { sc = 2.2; y = 1.8 + Math.sin(a * 0.006) * 0.05; }
        else { const k = clamp01((a - HOLD) / OUT); sc = 2.2 * (1 - k); y = 1.8 - 1.2 * k; }
      }
    }
    for (const k in M) {
      const it = M[k], on = k === show && sc > 0.01;
      it.g.visible = on;
      if (!on) continue;
      it.g.position.set(this.hero.position.x, y, this.hero.position.z);
      it.g.scale.setScalar(it.sc * sc); it.tick(now);
    }
  }
  drawNewItems(sim, tr, now) {
    if (!this.flipFw) return; // 빛 그림(에셋)이 올라온 뒤부터
    const play = tr === this.track && this.mode !== 'home';
    const hx = this.hero.position.x, hz = this.hero.position.z;
    const cam = (this._camP ||= new THREE.Vector3()); this.camera.getWorldPosition(cam);
    const U = (this._U ||= new THREE.Vector3(0, 1, 0)), V = (this._nv ||= new THREE.Vector3()), W = (this._nw ||= new THREE.Vector3()), Q = (this._nq ||= new THREE.Vector3());
    // 회오리: 회오리 물체가 걸음마다 다음 칸으로 미끄러지며 돌고, 둘레에 유리 조각·바람 고리·바닥 먼지가 감긴다
    let tp = null, tfade = 1;
    const T = tr.tornado;
    if (T && now < T.until) {
      const f = (now - T.start) / T.step, i = Math.min(T.path.length - 2, Math.max(0, Math.floor(f))), u = easeInOut(clamp01(f - i));
      const a = T.path[i], b = T.path[i + 1] || a;
      tp = { x: lerp(this.wx(a.x), this.wx(b.x), u), z: lerp(this.wz(a.y), this.wz(b.y), u) };
      if (!T.fx) { T.fx = true; this.emitFx(tr, 'tornado', { count: T.count, ms: (T.path.length - 1) * T.step }); if (play) { this.shakeAt = now; this.shakeAmp = 0.04; } }
      if (!sim.tornado) tfade = clamp01((T.until - now) / 420);
    } else if (sim.tornado && !sim.over) tp = { x: this.wx(sim.tornado.x), z: this.wz(sim.tornado.y) };
    const TW = this.twObj;
    TW.g.visible = Boolean(tp);
    this.twFx.g.visible = Boolean(tp);
    if (tp) {
      const born = T ? easeOutBack(clamp01((now - T.start) / 320)) : 1, k = born * (0.25 + 0.75 * tfade);
      TW.g.position.set(tp.x, 0.95, tp.z); TW.g.scale.setScalar(TW.sc * k); TW.tick(now);
      // 둘레 효과는 깔때기 축에 맞춘다(2026-11-24 "이펙트가 각도가 안 맞는 느낌"): 깔때기는 화면 쪽으로 기울어 있어
      // 판에 수직으로 세우면 어긋나 보인다. 깔때기 밑동(모형 y -0.3)에서 같은 기울기로 세운다
      const face = TW.g.children[0]; TW.g.updateMatrixWorld(true);
      face.localToWorld(this.twFx.g.position.set(0, -0.3, 0)); face.getWorldQuaternion(this.twFx.g.quaternion);
      this.twFx.tick(now, k, tfade);
      if (play && now >= (this._twDust || 0)) { this._twDust = now + 160; this.sprayAt(tp.x + (Math.random() - 0.5) * 0.6, tp.z + (Math.random() - 0.5) * 0.6, now, { scale: 0.5 }); }
      if (play && T && now >= (this._twRing || 0)) { this._twRing = now + 340; this.flatFx('ring', tp.x, tp.z, now, { half: 1.15 * k, life: 520 }); }
    }
    // 톱날: 원형 톱 두 개가 내 양쪽에서 내 둘레 2칸을 돈다(나를 따라다님). 뒤로 쇳빛 바람 자국, 바깥으로 불똥
    const sawOn = ((sim.saw > 0 && !sim.over) || now < tr.sawUntil) && this.hero.visible;
    this.sawFx.g.visible = sawOn;
    if (sawOn) {
      const fade = sim.saw > 0 ? 1 : clamp01((tr.sawUntil - now) / 420), th = now * SAW_W;
      this.sawObjs.forEach((it, i) => {
        const a = th + i * Math.PI;
        it.g.visible = true; it.g.position.set(hx + Math.sin(a) * SAW_R, 0.42, hz - Math.cos(a) * SAW_R);
        it.g.scale.setScalar(it.sc * (0.2 + 0.8 * fade)); it.tick(now * 1.8);
      });
      this.sawFx.g.position.set(hx, 0, hz); this.sawFx.tick(now, th, fade);
    } else for (const it of this.sawObjs) it.g.visible = false;
    if (tr.sawAt && !tr.sawFx && now >= tr.sawAt) { tr.sawFx = true; this.emitFx(tr, 'saw', { count: tr.sawCount }); }
    // 분신: 판 반대편에서 거울처럼 움직이는 비치는 내 큐브
    const C = tr.clone, CM = this.cloneMesh;
    const cloneAlive = Boolean(C) && ((sim.clone && !sim.over) || (tr.cloneEnd && now < tr.cloneEnd.at + 160));
    CM.visible = cloneAlive;
    if (cloneAlive) {
      const e = easeInOut(clamp01((now - C.t0) / TWEEN_MS));
      let x = lerp(this.wx(C.from.x), this.wx(C.to.x), e), z = lerp(this.wz(C.from.y), this.wz(C.to.y), e);
      if (Math.abs(x - hx) < 0.5 && Math.abs(z - hz) < 0.5) x += 0.42; // 가운데 줄에서는 거울 자리가 내 칸과 겹쳐 살짝 비켜 그린다
      CM.position.set(x, CS / 2 + Math.sin(Math.PI * e) * 0.22, z);
      CM.scale.setScalar(C.born ? easeOutBack(clamp01((now - C.t0) / 320)) : 1);
      CM.material.opacity = 0.55 + 0.1 * Math.sin(now * 0.01);
      if (!C.startFx) { C.startFx = true; this.spriteFx('pop', x, CS / 2, z, now, { size: 1.3, life: 420 }); this.fx.light(x, z, { color: ITEM_COLOR.clone, intensity: 6, life: 360 }, now); }
      if (!C.fx && now >= C.t0 + TWEEN_MS * 0.9) {
        C.fx = true; this.emitFx(tr, 'clone', { count: C.count });
        // 분신이 내려앉으면 둘레 8칸을 치는 충격 고리(2026-11-26 Jinwoo "복제품 근처가 부서지는 게 안 보여")
        const tx = this.wx(C.to.x), tz = this.wz(C.to.y);
        this.flatFx('ring', tx, tz, now, { half: 1.75, life: 380 });
        this.fx.light(tx, tz, { color: ITEM_COLOR.clone, intensity: C.count ? 9 : 5, life: 300 }, now);
        if (C.count) { this.flatFx('blast', tx, tz, now, { half: 1.6, life: 340 }); this.spriteFx('impact', tx, CS / 2, tz, now, { size: 1.2, life: 300 }); if (play) { this.hitStop(40); this.shakeAt = now; this.shakeAmp = 0.07; } }
      }
    }
    if (tr.cloneEnd && !tr.cloneEnd.fx && now >= tr.cloneEnd.at) {
      tr.cloneEnd.fx = true;
      const o = tr.cloneEnd.origin || (C && C.to);
      if (o) this.spriteFx('pop', this.wx(o.x), CS / 2, this.wz(o.y), now, { size: 1.2, life: 400 });
      this.emitFx(tr, 'clone-end');
    }
    if (tr.cloneEnd && now > tr.cloneEnd.at + 400) { tr.cloneEnd = null; tr.clone = null; }
    // 불꽃놀이: 내 자리에서 불꽃 알이 차례로 쏘아 올라가 큐브가 많은 곳 위에서 색색으로 터지고, 불꽃 알이 사방으로 퍼져 처지며 꺼진다
    const FR = this.flipRocket, FW = tr.fireworks, shown = new Set();
    const FWC = [0x46e6ff, 0xff7ad8, 0xffe066, 0xb8ff5a, 0xff8a3c];
    FR.begin(this.camera);
    const SP = this.fwSparks, M4 = (this._fwm ||= new THREE.Matrix4()), Qi = (this._fwq ||= new THREE.Quaternion()), Sv = (this._fws ||= new THREE.Vector3()), Cc = (this._fwc ||= new THREE.Color()), Pp = (this._fwp ||= new THREE.Vector3());
    let ns = 0;
    if (FW) {
      if (!FW.launchFx && now >= FW.at) { FW.launchFx = true; this.emitFx(tr, 'firework-launch', { shells: FW.origins.length }); }
      const sx = this.wx(FW.from.x), sz = this.wz(FW.from.y);
      FW.burstT ||= [];
      FW.origins.forEach((o, i) => {
        const t0 = FW.at + i * FW.step, t1 = t0 + FW_FLIGHT;
        if (now < t0) return;
        const tx = this.wx(o.x), tz = this.wz(o.y), col = FWC[i % FWC.length];
        if (now < t1) {
          const k = (now - t0) / FW_FLIGHT, kk = easeOut(k);
          const P = V.set(lerp(sx, tx, kk), lerp(0.3, 1.35, k) + Math.sin(Math.PI * k) * 0.5, lerp(sz, tz, kk));
          const k2 = Math.min(1, k + 0.05), kk2 = easeOut(k2);
          const D = W.set(lerp(sx, tx, kk2), lerp(0.3, 1.35, k2) + Math.sin(Math.PI * k2) * 0.5, lerp(sz, tz, kk2)).sub(P).normalize();
          const R = this.shells[i % this.shells.length];
          R.g.visible = true; R.g.position.copy(P); R.g.scale.setScalar(Math.min(1, k * 5)); R.glow.material.color.setHex(col); R.tick(now);
          shown.add(R);
          FR.sprite(Q.copy(P).addScaledVector(D, -0.2), D, 0.42, now / 30, { x0: -0.85, x1: 0.15, h: 0.4, alpha: 0.75 });
        } else {
          if (!FW.burst[i]) {
            FW.burst[i] = true; FW.burstT[i] = now;
            this.spriteFx('fwburst', tx, 1.35, tz, now, { size: 1.6, life: 700 });
            this.fx.light(tx, tz, { color: col, intensity: 8, life: 420 }, now);
            this.emitFx(tr, 'firework-burst', { count: FW.counts[i] || 0 });
            if (play) { this.shakeAt = now; this.shakeAmp = 0.06; }
          }
          // 터진 불꽃 알: 빠르게 퍼졌다가 느려지고 아래로 처지며 작아진다(0.95초)
          const age = (now - FW.burstT[i]) / 950;
          if (age < 1 && ns + this.fwDirs.length <= SP.instanceMatrix.count) {
            const spread = 1.25 * (1 - Math.pow(1 - age, 3)), drop = 0.9 * age * age, sc = (1 - age) * (0.7 + 0.3 * Math.sin(now * 0.04 + i));
            this.fwDirs.forEach((d, j) => {
              Pp.set(tx + d.x * spread, 1.35 + d.y * spread * 0.85 - drop, tz + d.z * spread);
              Sv.setScalar(Math.max(1e-4, sc * (j % 3 ? 1 : 1.35)));
              SP.setMatrixAt(ns, M4.compose(Pp, Qi, Sv));
              SP.setColorAt(ns, Cc.setHex(j % 4 === 0 ? 0xffffff : col));
              ns += 1;
            });
          }
        }
      });
      if (now > FW.at + FW.origins.length * FW.step + FW_FLIGHT + 1000) tr.fireworks = null;
    }
    SP.count = ns; SP.visible = ns > 0;
    if (ns) { SP.instanceMatrix.needsUpdate = true; SP.instanceColor.needsUpdate = true; }
    for (const R of this.shells) if (!shown.has(R)) R.g.visible = false;
    FR.end();
    this.drawDice(tr, now, play);
    this.drawDominoes(tr, now);
    // 황금: 먹는 순간 크게 반짝, 남은 턴 동안 내 큐브 둘레에 금빛이 반짝인다
    if (tr.goldFx && !tr.goldFx.fired && now >= tr.goldFx.at) { tr.goldFx.fired = true; this.spriteFx('glint', hx, CS * 0.7, hz, now, { size: 1.8, life: 520 }); this.emitFx(tr, 'gold-start', { screen: this.screenOf(hx, CS * 1.2, hz) }); }
    if (tr.goldEnd && !tr.goldEnd.fired && now >= tr.goldEnd.at) { tr.goldEnd.fired = true; this.emitFx(tr, 'gold-end'); }
    // 황금 중: 작은 금화가 내 큐브 위를 돈다(점수 2배인 동안)
    const GC = this.goldCoin, goldOn = sim.gold > 0 && !sim.over && this.hero.visible;
    GC.g.visible = goldOn;
    if (goldOn) { const a = now * 0.0035; GC.g.position.set(hx + Math.cos(a) * 0.55, CS + 0.45 + Math.sin(now * 0.006) * 0.06, hz + Math.sin(a) * 0.4); GC.tick(now); }
    if (sim.gold > 0 && !sim.over && this.hero.visible && now >= (this._goldNext || 0)) {
      this._goldNext = now + 260 + Math.random() * 200;
      const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.25;
      this.spriteFx('glint', hx + Math.cos(a) * r, CS * (0.4 + Math.random() * 0.7), hz + Math.sin(a) * r, now, { size: 0.45, life: 380 });
    }
  }
  // 도미노: 패가 솟아 서고 → 점점 빨리 쓰러져 큐브를 치고(at) → 누운 채 잠깐 있다 가라앉는다
  drawDominoes(tr, now) {
    for (const d of tr.dominoQ) if (!d.fired && now >= d.at) { d.fired = true; this.emitFx(tr, 'domino', { count: d.count, ms: d.ms, chain: d.chain }); }
    tr.dominoQ = tr.dominoQ.filter((d) => !d.fired || now < d.at + 3000);
    tr.dominoTiles = tr.dominoTiles.filter((d) => now < d.at + 520);
    const pool = this.dominoPool;
    let n = 0;
    for (const d of tr.dominoTiles) {
      if (now < d.at - DOMINO_FALL - 140 || n >= pool.length) continue;
      const p = pool[n++];
      let dx = d.x - d.fx, dz = d.y - d.fy; const L = Math.hypot(dx, dz) || 1; if (L < 0.01) { dx = 0; dz = 1; } else { dx /= L; dz /= L; }
      const bx = this.wx(d.x) - dx * 0.6, bz = this.wz(d.y) - dz * 0.6;
      const rise = clamp01((now - (d.at - DOMINO_FALL - 140)) / 140);
      const k = clamp01((now - (d.at - DOMINO_FALL)) / DOMINO_FALL);
      const sink = clamp01((now - d.at - 260) / 260);
      p.visible = true;
      p.position.set(bx, -0.75 * (1 - easeOut(rise)) - 0.3 * sink, bz);
      p.rotation.set(1.45 * k * k, Math.atan2(dx, dz), 0, 'YXZ');
      p.scale.setScalar(1 - 0.4 * sink);
    }
    for (; n < pool.length; n++) pool[n].visible = false;
  }
  // 주사위: 내 자리에서 앞쪽으로 던져 통통 튀며 구르다 멈추고(윗면 = 나온 수), 합을 알린 뒤 그만큼 깬다
  drawDice(tr, now, play) {
    const D = tr.diceRoll, dice = this.dice;
    if (!D || now < D.at || now > D.until) { for (const d of dice) d.visible = false; if (D && now > D.until) tr.diceRoll = null; return; }
    if (!D.rolled) { D.rolled = true; this.emitFx(tr, 'dice-roll', { dice: D.vals }); }
    const t = clamp01((now - D.at) / DICE_ROLL);
    const Y = (this._dy ||= new THREE.Vector3(0, 1, 0)), n = (this._dn ||= new THREE.Vector3()), q = (this._dq ||= new THREE.Quaternion()), qs = (this._dqs ||= new THREE.Quaternion());
    const ax = (this._dax ||= new THREE.Vector3());
    const fx = this.wx(D.from.x), fz = this.wz(D.from.y);
    dice.forEach((d, i) => {
      const side = i ? 1 : -1, r = (D.seed * 7 + i * 3.1) % 1;
      // 앞쪽(화면 아래)으로 1.6칸, 좌우로 0.45칸 벌어져 멈춘다
      const ex = fx + side * 0.6, ez = fz + 1.6 * (fz > 3 ? -1 : 1);
      const e = easeOut(t);
      const bounce = Math.abs(Math.sin(t * Math.PI * 3.2)) * (1 - t) * (1 - t) * 1.4;
      d.visible = true; d.position.set(lerp(fx, ex, e), 0.25 + bounce + (1 - t) * 0.5, lerp(fz, ez, e));
      // 멈춘 모습: 나온 수가 위. 굴러가는 동안은 축을 따라 남은 회전을 풀어 간다
      const v = D.vals[i]; n.set(...DIE_FACE[v]);
      q.setFromUnitVectors(n, Y); qs.setFromAxisAngle(Y, (r - 0.5) * 1.2); q.premultiply(qs);
      ax.set(1, 0.3 * side, 0.4 * r).normalize();
      qs.setFromAxisAngle(ax, (1 - e) * (Math.PI * 6 + r * 3));
      d.quaternion.copy(q).premultiply(qs);
      d.scale.setScalar(Math.min(1, (now - D.at) / 120));
    });
    if (!D.landed && t >= 1) {
      D.landed = true;
      const mx = (dice[0].position.x + dice[1].position.x) / 2, mz = (dice[0].position.z + dice[1].position.z) / 2;
      this.spriteFx('impact', mx, 0.3, mz, now, { size: 1.1, life: 300 });
      this.fx.light(mx, mz, { color: ITEM_COLOR.dice, intensity: 6, life: 360 }, now);
      if (play) { this.shakeAt = now; this.shakeAmp = 0.05; }
      this.emitFx(tr, 'dice-land', { sum: D.vals[0] + D.vals[1], dice: D.vals, screen: this.screenOf(mx, 1.3, mz) });
    }
    // 다 깨면 작아지며 사라진다
    const fade = clamp01((D.until - now) / 300);
    if (fade < 1) for (const d of dice) d.scale.setScalar(fade);
  }
  emitFx(tr, name, data = {}) {
    if (this.onFx && tr === this.track && this.mode !== 'home') this.onFx({ name, ...data });
  }
  screenOf(x, y, z) {
    const v = (this._sv ||= new THREE.Vector3()).set(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * this.vw, y: (1 - v.y) / 2 * this.vh };
  }
  drawEffects(sim, tr, now, dt = 0.016) {
    // 충격파: 터지는 순간 유리 돔
    if (tr.burstCenter && !tr.burstFx && now >= tr.burstAt && now < tr.burstAt + 400) {
      tr.burstFx = true;
      const bx = this.wx(tr.burstCenter.x), bz = this.wz(tr.burstCenter.y);
      // 빛 고리가 바닥을 따라 퍼지며 가늘어지고 끊겨 사라진다(Blender 연속 그림)
      // 고리 끝 반지름(반폭의 0.92) ≈ 3.6칸 = 깨는 범위 7×7(waveRadius 3)의 가장자리
      this.flatFx('ring', bx, bz, now, { half: 3.9, life: 600 });
      this.flatFx('ring', bx, bz, now + 110, { half: 2.8, life: 520 }); // 뒤따르는 두 번째 고리
      this.fx.light(bx, bz, { color: this.lightTint('wave'), intensity: 9, life: 420 }, now);
      this.emitFx(tr, 'wave', { count: tr.burstCount });
    }
    const rt = (now - tr.burstAt) / 600;
    // 내 큐브: 게이지가 찰수록 안쪽 빛이 세지고, 터질 때 한 번 번쩍인다. 무적이면 커지고 맥박치듯 빛난다
    const max = sim.tuning?.charge?.max ?? CHARGE.max;
    const frac = sim.tuning?.graze ? Math.min(1, (sim.charge || 0) / max) : 0;
    const flash = rt >= 0 && rt < 0.6 ? 1 - rt / 0.6 : 0;
    const pick = (now - tr.pickAt) / 450;
    const pickFlash = pick >= 0 && pick < 1 ? 1 - pick : 0;
    const smashing = sim.smash > 0 && !sim.over;
    const pulse = smashing ? 0.6 + 0.4 * Math.sin(now * 0.012) : 0;
    const lk = this.chargeK || 0; // 레이저·번개를 모으는 동안 안쪽 빛이 차오르고 살짝 웅크린다
    this.hero.material.emissiveIntensity = this.heroEI + frac * 0.9 + flash * 1.6 + pickFlash * 1.4 + pulse * 1.1 + lk * lk * 3;
    const targetScale = (smashing ? 1.36 : 1) * (1 - 0.07 * lk);
    this.heroScale = (this.heroScale ?? 1) + (targetScale - (this.heroScale ?? 1)) * 0.2;
    const hs = this.heroScale, sq = this.heroSquash || 0;
    this.hero.scale.set(hs * (1 + sq * 0.5), hs * (1 - sq), hs * (1 + sq * 0.5));
    this.hero.position.y += (CS / 2) * (hs * (1 - sq) - 1);

    // 무적: 유리 속 빛이 맥박치고, 바닥에 비친 내 큐브 색 빛(유리를 지난 빛)이 커진다
    this.caustic.scale.setScalar(smashing ? 2.2 + 0.25 * Math.sin(now * 0.012) : 1);
    this.caustic.material.opacity = smashing ? 0.85 : 0.5;

    // 남은 턴 칸(내 큐브 위): 한 턴 지날 때마다 칸 하나가 톡 터지며 꺼진다. 마지막 칸은 깜박인다
    const freezing = (sim.freeze > 0 || now < tr.thawUntil) && !sim.over;
    const status = smashing ? { max: ITEMS.smashTurns, left: sim.smash, color: ITEM_COLOR.smash }
      : freezing ? { max: ITEMS.freezeTurns ?? 4, left: sim.freeze, color: ITEM_COLOR.freeze } : null;
    this.pipGroup.visible = Boolean(status && this.hero.visible) && !this.hidePips; // hidePips: 앱 아이콘 장면
    if (this.pipGroup.visible) {
      // 카메라가 거의 내려다보므로 '화면 위쪽' 방향으로 띄워야 큐브에 가리지 않는다
      const up = (this._up ||= new THREE.Vector3()).set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.pipGroup.position.set(this.hero.position.x, this.hero.position.y + (CS / 2) * hs, this.hero.position.z).addScaledVector(up, 0.42 + 0.3 * hs);
      this.pipPlate.scale.set(status.max * 0.31 + 0.14, 1.15, 1);
      this.pipGroup.quaternion.copy(this.camera.quaternion);
      for (let i = 0; i < this.pips.length; i++) {
        const P = this.pips[i], m = P.m, show = i < status.max;
        m.visible = show;
        if (!show) continue;
        m.position.set((i - (status.max - 1) / 2) * 0.31, 0, 0.01);
        const lit = i < status.left;
        if (P.was && !lit) P.offAt = now;
        P.was = lit;
        const off = (now - P.offAt) / 280;
        if (lit) {
          const last = status.left === 1;
          m.material.color.setHex(status.color); m.material.emissive?.setHex(status.color).multiplyScalar(0.35);
          m.material.opacity = last ? 0.55 + 0.45 * Math.abs(Math.sin(now * 0.012)) : 1;
          m.scale.setScalar(1);
        } else if (off >= 0 && off < 1) {
          m.material.color.setHex(0xffffff); m.material.emissive?.setHex(0x000000);
          m.material.opacity = 1 - off;
          m.scale.setScalar(1 + off * 0.9);
        } else {
          m.material.color.setHex(0x55555c); m.material.emissive?.setHex(0x000000);
          m.material.opacity = 0.5;
          m.scale.setScalar(0.82);
        }
      }
    } else for (const P of this.pips) P.was = false;

    // 아이템을 밟는 순간: 색유리 아이템이 깨진다, 잠깐 멈춤
    if (tr.pickKind && !tr.pickFx && now >= tr.pickAt) {
      tr.pickFx = true;
      const col = ITEM_COLOR[tr.pickKind] ?? 0xffffff, px = this.wx(tr.pickPos.x), pz = this.wz(tr.pickPos.y);
      // 색유리 아이템이 깨지며 그 색 조각이 튀고, 그 색 빛이 대리석에 비친다
      this.burstAt(px, pz, now, { scale: 0.9, color: col });
      this.fx.light(px, pz, { color: col, intensity: 6, life: 380 }, now);
      // 얼음: 내 자리에서 여섯 갈래 서리빛이 판으로 퍼진다. 부수기: 커지는 순간 충격 빛살
      if (tr.pickKind === 'freeze') { this.flatFx('chill', px, pz, now, { half: 4.2, life: 720 }); this.emitFx(tr, 'freeze-start'); }
      else if (tr.pickKind === 'tornado' || tr.pickKind === 'saw' || tr.pickKind === 'clone') this.emitFx(tr, tr.pickKind + '-start');
      else if (tr.pickKind === 'smash') { this.spriteFx('impact', px, CS / 2, pz, now, { size: 1.35, life: 380 }); this.emitFx(tr, 'smash-start'); }
      if (tr === this.track && this.mode !== 'home') {
        this.hitStop(60); this.punch(0.04);
        if (this.onPick) this.onPick({ kind: tr.pickKind, random: tr.pickRandom, screen: this.screenOf(px, CS / 2, pz) });
      }
      if (tr.pickRandom) tr.randPop = { kind: tr.pickKind, pool: tr.randPool?.length ? tr.randPool : [tr.pickKind], t0: now, revealed: false };
    }
    this.drawRandomPop(tr, now);

    // 얼음이 풀리는 턴: 내 자리에서 서리빛이 크게 퍼지고, 얼어 있던 큐브가 가까운 것부터 와르르 깨진다
    if (tr.thawCenter && !tr.thawFx && now >= tr.thawAt) {
      tr.thawFx = true;
      const tx = this.wx(tr.thawCenter.x), tz = this.wz(tr.thawCenter.y);
      this.flatFx('chill', tx, tz, now, { half: 6.2, life: 820 });
      this.flatFx('ring', tx, tz, now + 60, { half: 5.2, life: 700 });
      this.fx.light(tx, tz, { color: this.lightTint('freeze'), intensity: 10, life: 520 }, now);
      if (tr === this.track && this.mode !== 'home') { this.hitStop(70); this.punch(0.05); this.shakeAt = now; this.shakeAmp = 0.14; }
      this.emitFx(tr, 'thaw', { ms: Math.max(0, tr.thawUntil - now) });
    }

    this.drawItemObjects(sim, tr, now, dt, freezing);
    this.drawNewItems(sim, tr, now);

    // 아이템
    for (const k of Object.keys(this.itemMeshes)) this.itemMeshes[k].visible = false;
    this.itemShadow.visible = false;
    const it = sim.item;
    if (it && !sim.over) {
      const m = this.itemMeshes[it.kind];
      const age = sim.turn - it.born, left = it.expires - sim.turn;
      const pop = age === 0 ? clamp01((now - tr.t0 - TWEEN_MS * 0.4) / 380) : 1;
      const blinkOff = left <= 3 && Math.sin(now * (left <= 1 ? 0.03 : 0.018)) < -0.2;
      // 나타날 때: 위에서 떨어져 통 튀며 앉는다
      if (pop >= 0.62 && !tr.itemFx && age === 0) { tr.itemFx = true; this.sprayAt(this.wx(it.x), this.wz(it.y), now, { scale: 0.6 }); }
      if (pop > 0 && !blinkOff) {
        m.visible = true;
        const fall = pop < 0.62 ? 2.4 * (1 - Math.pow(pop / 0.62, 2)) : 0.14 * Math.sin(Math.PI * (pop - 0.62) / 0.38);
        m.position.set(this.wx(it.x), 0.5 + fall + (pop >= 1 ? Math.sin(now * 0.004) * 0.05 : 0), this.wz(it.y));
        // 모양마다 기울기·움직임(유성 불꼬리, 블랙홀 원반 회전, 공 통통 …)은 tick이 맡는다
        this.itemTicks[it.kind](now);
        m.scale.setScalar(ITEM_SCALE * (this.itemFit?.[it.kind] ?? 1) * (pop < 1 ? 0.7 + 0.3 * clamp01(pop / 0.62) : 1));
        this.itemShadow.visible = true;
        this.itemShadow.position.set(this.wx(it.x) + 0.06, 0.013, this.wz(it.y) + 0.05);
        this.itemShadow.material.opacity = 0.42 * clamp01(1 - fall * 0.4);
      }
    }

    // 번개: 내 큐브 → 첫 큐브 → 다음 큐브… 칸마다 BREAK_STEP.bolt ms씩 늦게 그어진다. 줄기 하나 = Blender 연속 그림 16장(20ms씩):
    // 40ms마다 다시 갈라지며 지직거리다 가늘어지고 토막 나 사라진다(tools/blender/fx_flip.py)
    const b = tr.bolt, FB = this.flipBolt;
    if (FB) {
      FB.begin(this.camera);
      if (b) {
        if (!b.fxStart && now >= b.at - 40) {
          b.fxStart = true;
          const o = b.points[0];
          this.fx.light(this.wx(o.x), this.wz(o.y), { color: ITEM_COLOR.bolt, intensity: 8, life: 300 }, now);
          this.emitFx(tr, 'bolt', { links: b.points.length - 1, step: b.step / 1000 });
        }
        const y = CS * 0.55, A = (this._ba ||= new THREE.Vector3()), C = (this._bc ||= new THREE.Vector3());
        const mode = this.boltFx, links = b.points.length - 1, last = links - 1, play = tr === this.track && this.mode !== 'home';
        const P = (i) => b.points[i], X = (i) => this.wx(P(i).x), Z = (i) => this.wz(P(i).y);
        const hash = (n) => { const v = Math.sin(n * 127.1 + (b.at | 0) * 0.013) * 43758.5; return v - Math.floor(v); };
        // 큐브 자리에서 바깥으로 뻗는 짧은 번개(가지·잔불·마지막 방전)
        const spur = (qx, qz, ang, len, w, f, alpha = 1, flip = false) => { A.set(qx, y, qz); C.set(qx + Math.cos(ang) * len, y, qz + Math.sin(ang) * len); FB.ribbon(A, C, w, 0, 1, f, f, alpha, flip); };
        const hitFx = (i, k) => {
          // k: 0~1 세기(B는 연쇄가 갈수록 커진다)
          const qx = X(i + 1), qz = Z(i + 1), lastHit = i === last;
          this.spriteFx('impact', qx, CS / 2, qz, now, { size: 1.25 + 0.6 * k, life: 320 });
          this.flatFx('blast', qx, qz, now, { half: 1.25 + 0.7 * k, life: 320 });
          this.fx.light(qx, qz, { color: ITEM_COLOR.bolt, intensity: 10 + 5 * k, life: 280 }, now);
          if (play) { this.hitStop(i === 0 ? 55 : lastHit ? 80 + 30 * k : 28 + 25 * k); this.shakeAt = now; this.shakeAmp = lastHit ? 0.12 + 0.04 * k : 0.07 + 0.04 * k; if (lastHit) this.punch(0.045 + 0.02 * k); }
        };
        b.hit ||= [];
        if (mode === 'C') {
          // C 한 번에 콰지직: 줄기 전체가 한꺼번에 번쩍 이어지고 두 번 더 다시 내리치며, 큐브가 그 줄기를 따라 40ms씩 와르르 깨진다
          const t = now - (b.at - 40);
          [0, 130, 260].forEach((c0, n) => {
            const f = (t - c0) / (n < 2 ? 14 : 20);
            if (f < 0 || f >= (n < 2 ? 11 : 16)) return;
            if (f < 1 && !b['cf' + n]) {
              b['cf' + n] = true;
              const m = Math.floor(links / 2);
              this.fx.light(X(m), Z(m), { color: ITEM_COLOR.bolt, intensity: n ? 9 : 14, life: 220 }, now);
              if (play) { if (n === 0) { this.hitStop(90, 120); this.punch(0.055); } this.shakeAt = now; this.shakeAmp = n ? 0.1 : 0.16; }
            }
            for (let i = 0; i < links; i++) {
              A.set(X(i), y, Z(i)); C.set(X(i + 1), y, Z(i + 1));
              FB.ribbon(A, C, 1.35, 0, 1, f, f, 1, (i + n) % 2 === 1);
              FB.ribbon(A, C, 0.8, 0, 1, Math.min(15.9, f + 2), Math.min(15.9, f + 2), 0.6, (i + n) % 2 === 0);
            }
          });
          for (let i = 0; i < links; i++) if (!b.hit[i] && now >= b.at + i * b.step - 40) { b.hit[i] = true; hitFx(i, i === last ? 1 : 0.3); }
        } else {
          for (let i = 0; i < links; i++) {
            const f = (now - (b.at + i * b.step - 40)) / 20;
            if (f < 0 || f >= 16) continue;
            const qx = X(i + 1), qz = Z(i + 1), k = mode === 'B' ? (last ? i / last : 1) : 0;
            A.set(X(i), y, Z(i)); C.set(qx, y, qz);
            const flip = (i * 7 + (b.at | 0)) % 2 === 1;
            // 굵은 줄기 + 뒤집어 겹친 둘째 줄기. B는 연쇄가 갈수록 굵어진다
            FB.ribbon(A, C, mode === 'B' ? 0.85 + 0.95 * k : 1.15, 0, 1, f, f, 1, flip);
            FB.ribbon(A, C, mode === 'B' ? 0.55 + 0.6 * k : 0.75, 0, 1, Math.min(15.9, f + 2), Math.min(15.9, f + 2), 0.55, !flip);
            if (mode === 'A') {
              // A 가지 번개: 맞은 큐브에서 가지 셋이 바깥으로 갈라져 뻗고, 깨진 자리에 잔불이 0.3초 지직거린다
              const back = Math.atan2(Z(i) - qz, X(i) - qx);
              for (let n = 0; n < 3; n++) spur(qx, qz, back + Math.PI + (n - 1) * 0.9 + (hash(i * 3 + n) - 0.5) * 0.6, 1.0 + 0.7 * hash(i * 5 + n), 0.6, Math.min(15.9, f + 1), 0.85, n % 2 === 1);
              if (f > 3) for (let n = 0; n < 2; n++) { const w = Math.floor((f - 3) / 3); spur(qx, qz, hash(i * 11 + n + w * 7) * Math.PI * 2, 0.55, 0.42, (f * 3) % 9, 0.8, (n + w) % 2 === 1); }
            }
            if (!b.hit[i]) { b.hit[i] = true; hitFx(i, k); }
          }
          // B: 마지막 큐브에서 사방으로 방전이 터진다
          if (mode === 'B') {
            const fl = (now - (b.at + last * b.step - 20)) / 18;
            if (fl >= 0 && fl < 16) for (let n = 0; n < 7; n++) spur(X(links), Z(links), (n / 7) * Math.PI * 2 + hash(n) * 0.5, 1.2 + 0.6 * hash(n + 9), 0.75, fl, 1, n % 2 === 1);
          }
          // 마지막 큐브를 친 뒤 사슬 전체가 한 번 더 번쩍 지진다(B는 방전으로 대신)
          const re = (now - (b.at + last * b.step + 50)) / 20 + 3;
          if (links > 1 && re >= 3 && re < 16 && mode !== 'B') {
            for (let i = 0; i < links; i++) { A.set(X(i), y, Z(i)); C.set(X(i + 1), y, Z(i + 1)); FB.ribbon(A, C, 1.0, 0, 1, re, re, 0.9, i % 2 === 0); }
            if (!b.re) { b.re = true; this.fx.light(X(links), Z(links), { color: ITEM_COLOR.bolt, intensity: 8, life: 240 }, now); }
          }
        }
      }
      FB.end();
    }
  }
  // 레이저 후보 A·B·C: 판 위 레이저 아이템(여덟 포신 포탑)이 내 큐브 위로 크게 떠올라 돌며 빛을 모으고(B는 돌지 않음),
  // 포신이 반동하며 쏜다. A = 여덟 포신이 한꺼번에 3D 광선(흰 심 + 분홍 겉빛), B = 위부터 시계 방향으로 한 발씩, C = 광선은 빛 그림(drawRay).
  // 광선이 다 사라지면 포탑이 스윽 줄어들며 떠올라 사라진다(처음엔 깨지며 터졌으나 2026-11-27 Jinwoo "별로")
  drawTurret(tr, las, now, dt, play) {
    const T = tr.turret, it = this.turret, B3 = this.beams3, mode = this.laserFx;
    for (const b of B3) b.g.visible = false;
    if (!T || now < T.t0 || !'ABCD'.includes(mode)) { it.g.visible = false; if (T && !'ABCD'.includes(mode)) tr.turret = null; return; }
    const P = it.parts, ox = this.wx(T.origin.x), oz = this.wz(T.origin.y), tf = now - T.at;
    const hx2 = (this.cols - 1) / 2 + 0.5, hz2 = (this.rows - 1) / 2 + 0.5;
    const reaches = TUR_DIRS.map(([dx, dz]) => Math.min(dx > 0 ? hx2 - ox : dx < 0 ? hx2 + ox : Infinity, dz > 0 ? hz2 - oz : dz < 0 ? hz2 + oz : Infinity));
    const far = Math.max(...reaches);
    const shotT = (k) => 30 + LB_ORDER.indexOf(k) * LB_SEQ; // B: 포신 k가 쏘는 때(발사 기준)
    const endT = mode === 'B' ? shotT(LB_ORDER[7]) + far * LB_TILE + 300 : far * RAY_STEP + RAY_AGE * 10 + 160;
    // 다 쏜 포탑은 깨지지 않고 스윽 줄어들며 떠올라 사라진다(2026-11-27 Jinwoo "부서지는 건 별로, 스윽 사라지게")
    const GONE = 280;
    if (tf > endT && !T.burst) { T.burst = true; this.emitFx(tr, 'laser-end'); }
    if (tf > endT + GONE) { it.g.visible = false; tr.turret = null; return; }
    it.g.visible = true;
    const age = now - T.t0, dtl = Math.min(50, Math.max(0, now - T.last)), ck = clamp01(age / Math.max(1, T.at - T.t0));
    T.last = now;
    // 모으기: 돌기 시작해 점점 빨라지고, 쏘기 직전에 포신이 판의 여덟 방향에 맞춰 선다
    if (tf < 0 && mode !== 'B') {
      T.ang += (0.003 + 0.04 * ck * ck) * dtl;
      if (tf > -100) { const q = Math.PI / 4, tgt = Math.round(T.ang / q) * q; T.ang += (tgt - T.ang) * 0.4; }
    } else if (tf >= 0) T.ang = Math.round(T.ang / (Math.PI / 4)) * (Math.PI / 4);
    const pop = easeOutBack(clamp01(age / 200)), jit = tf < 0 ? 0.025 * ck : 0;
    let sq = 0;
    if (mode !== 'B' && tf >= 0) sq = Math.pow(1 - clamp01(tf / 170), 2);
    const gone = tf > endT ? clamp01((tf - endT) / GONE) : 0;
    const S = TUR_S * pop * (1 + 0.1 * ck) * (1 - gone * gone * (3 - 2 * gone));
    it.g.scale.set(S * (1 + 0.14 * sq), S * (1 - 0.25 * sq), S * (1 + 0.14 * sq));
    it.g.position.set(ox + (Math.random() - 0.5) * jit, 0.32 + (TUR_Y - 0.32) * easeOut(clamp01(age / 220)) + 0.35 * gone, oz + (Math.random() - 0.5) * jit);
    it.g.rotation.set(0, T.ang, 0);
    const glow = tf < 0 ? ck : 1 - 0.6 * clamp01((tf - endT + 200) / 200);
    P.lens.scale.setScalar(1 + 0.9 * glow + (tf >= 0 ? 0.15 * Math.sin(now * 0.08) : 0));
    P.lg.scale.setScalar(0.5 + 1.3 * glow); P.lg.material.opacity = 0.7 + 0.3 * glow;
    for (const a of P.arms) {
      const k = a.arm.userData.k ?? (a.arm.userData.k = P.arms.indexOf(a));
      a.beam.visible = a.bglow.visible = tf < 0; a.beam.scale.set(1, Math.max(0.01, 1 - ck), 1); a.bglow.scale.copy(a.beam.scale);
      a.mouth.scale.setScalar(1 + 1.6 * glow);
      const r = mode === 'B' ? clamp01((tf - shotT(k)) / 160) : clamp01(tf / 180);
      const off = (tf >= (mode === 'B' ? shotT(k) : 0) && r < 1 ? Math.pow(1 - r, 2) : 0) * (mode === 'B' ? 0.1 : 0.075);
      a.arm.position.set(-Math.cos(a.th) * off, 0, Math.sin(a.th) * off);
      // B: 쏘는 포신마다 포구 섬광·작은 멈춤·흔들림
      if (mode === 'B' && tf >= shotT(k) && !T.recoil[k]) {
        T.recoil[k] = true;
        const [dx, dz] = TUR_DIRS[k], m0 = 0.285 * TUR_S * a.len;
        this.spriteFx('impact', ox + dx * m0 / Math.hypot(dx, dz), TUR_Y, oz + dz * m0 / Math.hypot(dx, dz), now, { size: 0.9, life: 220 });
        this.fx.light(ox, oz, { color: ITEM_COLOR.laser, intensity: 7, life: 140 }, now);
        if (play) { this.hitStop(28); this.shakeAt = now; this.shakeAmp = 0.1; }
      }
    }
    if (play && mode !== 'B' && tf >= 0 && tf < far * RAY_STEP + 320) { if (now - this.shakeAt > 90 || this.shakeAmp <= 0.07) { this.shakeAt = now - 60; this.shakeAmp = 0.07; } }
    if (tf < 0 || mode === 'C' || mode === 'D') return;
    // 3D 광선(A·B): 포구에서 판 끝까지. 머리(흰 구)가 앞서 가고, 버티다 가늘어져 사라진다
    T.wall ||= [];
    TUR_DIRS.forEach(([dx, dz], k) => {
      const diag = dx && dz, len = diag ? Math.SQRT2 : 1, reachW = reaches[k] * len;
      const m0 = 0.285 * TUR_S * (diag ? 0.78 : 1) + 0.02;
      const t = mode === 'A' ? tf : tf - shotT(k), stepT = mode === 'A' ? RAY_STEP : LB_TILE;
      if (t < 0) return;
      const headW = Math.min(reachW, m0 + (t / stepT + 0.3) * len);
      const holdT = mode === 'A' ? far * RAY_STEP + 320 : reaches[k] * LB_TILE + 90;
      const u = clamp01((t - holdT) / (mode === 'A' ? 200 : 150));
      if (u >= 1) return;
      const w = (mode === 'A' ? 1 : 0.85) * (1 + 0.45 * clamp01(1 - t / 140)) * (1 + 0.07 * Math.sin(now * 0.09 + k * 1.7)) * Math.pow(1 - u, 1.5) * (diag ? 0.9 : 1);
      const b = B3[k]; b.g.visible = true; b.g.position.set(ox, TUR_Y, oz); b.g.rotation.set(0, Math.atan2(-dz, dx), 0);
      const L = Math.max(0.01, headW - m0);
      [0.5, 0.3, 0.13].forEach((r, i) => { const p = b.parts[i]; p.position.x = m0; p.scale.set(L, r * w, r * w); });
      const going = headW < reachW - 0.01;
      b.head.forEach((h, i) => { h.visible = going; h.position.x = headW; h.scale.setScalar((i ? 0.17 : 0.34) * w); });
      if (!going && !T.wall[k] && reaches[k] > 0.3) {
        T.wall[k] = true;
        const ex = ox + dx * reaches[k], ez = oz + dz * reaches[k];
        this.spriteFx('impact', ex, TUR_Y, ez, now, { size: 1.0, life: 260 });
        this.fx.light(ex, ez, { color: ITEM_COLOR.laser, intensity: 5, life: 220 }, now);
      }
    });
  }
  // 파괴 광선: 굵은 몸통 여덟 갈래가 내 자리에서 가로·세로·대각선으로 판 끝까지 밀고 나간다(한 칸 RAY_STEP).
  // 몸통 무늬(나선·불티)는 바깥쪽으로 흐르고, 칸마다 지나간 뒤 RAY_AGE ms씩 나이를 먹어 굵게 버티다 내 자리부터 끊겨 사라진다.
  // 머리는 앞을 밀어내는 빛 덩이, 내 자리에는 발사 빛이 맥동하고, 나가는 동안 화면이 우르릉 떨린다. 판 끝에 닿으면 벽에 부딪혀 튄다
  drawRay(tr, las, now, play) {
    const FR = this.flipRay, FH = this.flipRayHead, FM = this.flipMuzzle;
    if (!FR) return;
    FR.begin(this.camera); FH.begin(this.camera); FM.begin(this.camera);
    if (las && (this.laserFx === 'ray' || this.laserFx === 'C')) {
      const cand = this.laserFx === 'C', s00 = cand ? 0.285 * TUR_S : 0; // C: 포탑 포신 끝에서 나간다
      const t = now - las.at, d = t / RAY_STEP + 0.3 + s00 * 0.5, y = cand ? TUR_Y : CS * 0.5;
      const ox = this.wx(las.origin.x), oz = this.wz(las.origin.y), hx2 = (this.cols - 1) / 2 + 0.5, hz2 = (this.rows - 1) / 2 + 0.5;
      const A = (this._ra ||= new THREE.Vector3()), C = (this._rc ||= new THREE.Vector3()), D = (this._rd ||= new THREE.Vector3());
      const ageF = (dist) => (t - dist * RAY_STEP) / RAY_AGE;
      const swell = 1 + 0.2 * clamp01(1 - t / 160), flow = t * 0.0035;
      las.wall ||= [];
      let far = 0;
      [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([dx, dz], di) => {
        const rx = dx > 0 ? hx2 - ox : dx < 0 ? hx2 + ox : Infinity, rz = dz > 0 ? hz2 - oz : dz < 0 ? hz2 + oz : Infinity;
        const reach = Math.min(rx, rz), diag = dx && dz, len = diag ? Math.SQRT2 : 1, w = (diag ? 1.25 : 1.55) * swell;
        far = Math.max(far, reach);
        const end = Math.min(d, reach);
        for (let s0 = cand ? s00 / len * (diag ? 0.78 : 1) : 0; s0 < end - 1e-3; s0 += 0.5) {
          const s1 = Math.min(end, s0 + 0.5);
          if (ageF(s1) >= 16) continue;
          A.set(ox + dx * s0, y, oz + dz * s0); C.set(ox + dx * s1, y, oz + dz * s1);
          FR.ribbon(A, C, w, s0 * len - flow, s1 * len - flow, Math.max(0, ageF(s0)), Math.max(0, ageF(s1)), 1, di % 2 === 1);
        }
        if (d < reach + 0.2) FH.sprite(A.set(ox + dx * end, y, oz + dz * end), D.set(dx, 0, dz).normalize(), diag ? 1.2 : 1.4, t / 30);
        else if (!las.wall[di] && reach > 0.3) {
          // 판 끝(벽)에 부딪힌 자리: 짧은 섬광과 빛살
          las.wall[di] = true;
          const ex = ox + dx * reach, ez = oz + dz * reach;
          this.spriteFx('impact', ex, CS / 2, ez, now, { size: 1.0, life: 260 });
          this.fx.light(ex, ez, { color: ITEM_COLOR.laser, intensity: 5, life: 220 }, now);
        }
      });
      // 발사 빛: 몸통이 다 사라질 때까지 맥동하다 줄어든다. 그동안 화면이 우르릉 떨리고 빛이 깜빡인다
      const hold = far * RAY_STEP + RAY_AGE * 10, fade = clamp01(1 - (t - hold) / 220);
      if (fade > 0) {
        if (!cand) FM.sprite(A.set(ox, CS * 0.55, oz), D.set(1, 0, 0), (1.25 + 0.1 * Math.sin(t * 0.05)) * (0.4 + 0.6 * fade), t / 28, { x0: -1, x1: 1, h: 1 });
        if (now >= (las.nextL || 0)) { las.nextL = now + 70; this.fx.light(ox, oz, { color: ITEM_COLOR.laser, intensity: (6 + 3 * Math.random()) * fade, life: 110 }, now); }
        if (play && t < hold) { const a = 0.07; if (now - this.shakeAt > 90 || this.shakeAmp <= a) { this.shakeAt = now - 60; this.shakeAmp = a; } }
      }
    }
    FR.end(); FH.end(); FM.end();
  }
  // 아이템이 남기는 물체와 터지는 효과: 폭탄, 레이저, 블랙홀, 튕기는 공, 유성, 얼음, 방패
  drawItemObjects(sim, tr, now, dt, freezing) {
    const play = tr === this.track && this.mode !== 'home';
    const hx = this.hero.position.x, hz = this.hero.position.z;
    // 모으기: 레이저는 바닥 고리 둘이 내 큐브로 모여들고 분홍 빛이, 번개는 노란 불꽃이 튀며 빛이 점점 세지고 큐브가 웅크린다
    const CH = tr.charge;
    this.chargeK = 0;
    if (CH && now >= CH.t0) {
      if (now >= CH.at + 30) tr.charge = null;
      else {
        const k = clamp01((now - CH.t0) / (CH.at - CH.t0)), ox = this.wx(CH.origin.x), oz = this.wz(CH.origin.y), left = Math.max(60, CH.at - now), laser = CH.kind === 'laser';
        this.chargeK = k;
        if (!CH.started) { CH.started = true; this.emitFx(tr, CH.kind + '-charge', { ms: left }); if (laser) this.flatFx('ring', ox, oz, now, { half: 3, life: left, rev: true }); }
        if (laser && !CH.half && k > 0.45) { CH.half = true; this.flatFx('ring', ox, oz, now, { half: 1.9, life: left, rev: true }); }
        // 파괴 광선: 모으는 동안 판이 점점 세게 웅웅 떨린다
        if (laser && play && this.laserFx !== 'old') { const a = 0.015 + 0.05 * k; if (now - this.shakeAt > 120 || this.shakeAmp <= a) { this.shakeAt = now; this.shakeAmp = a; } }
        if (now >= CH.nextL) {
          CH.nextL = now + (laser ? 80 : 55);
          this.fx.light(ox, oz, { color: ITEM_COLOR[CH.kind], intensity: 2 + 8 * k, life: laser ? 120 : 70 }, now);
          if (laser) this.spriteFx('glint', ox, CS * 0.6, oz, now, { size: 0.5 + 1.3 * k, life: 110 });
          else { const a = Math.random() * Math.PI * 2; this.spriteFx('glint', ox + Math.cos(a) * 0.35, CS * (0.5 + Math.random() * 0.5), oz + Math.sin(a) * 0.35, now, { size: 0.35 + 0.6 * k, life: 90 }); }
        }
      }
    }
    // 순간 효과(레이저 발사, 폭탄 폭발, 블랙홀 열림)
    for (const e of tr.evFx) {
      if (e.fired || now < e.at) continue;
      e.fired = true;
      const ox = this.wx(e.origin.x), oz = this.wz(e.origin.y), col = ITEM_COLOR[e.kind];
      if (e.kind === 'bomb') {
        // 검은 유리 폭탄이 깨지고, 섬광에서 빛살이 사방으로 뻗으며 고리가 퍼진다(Blender 연속 그림)
        this.burstAt(ox, oz, now, { scale: 1.3, color: 0x4a3434 });
        this.flatFx('blast', ox, oz, now, { half: 3.9, life: 560 }); // 7×7(반폭 3.5칸)을 덮는다
        this.spriteFx('impact', ox, CS / 2, oz, now, { size: 1.9, life: 360 });
        this.fx.light(ox, oz, { color: this.tint === 'stained' ? 0xff7a3a : 0xffd9b0, intensity: 10, life: 460 }, now);
        if (play) { this.hitStop(80); this.punch(0.06); this.shakeAt = now; this.shakeAmp = 0.15; }
        this.emitFx(tr, 'bomb', { count: e.total });
      } else if (e.kind === 'laser') {
        this.emitFx(tr, 'laser', { count: e.total });
        // 퐉: 모은 빛이 한 번에 터지며 섬광·충격 고리·화면 멈춤
        this.fx.light(ox, oz, { color: this.lightTint('laser'), intensity: 13, life: 420 }, now);
        this.spriteFx('impact', ox, CS / 2, oz, now, { size: 1.8, life: 340 });
        this.flatFx('blast', ox, oz, now, { half: 2.2, life: 380 });
        this.flatFx('ring', ox, oz, now, { half: 3.4, life: 460 });
        // 슬로우(뒤 0.15초 1/3 속도)는 뺌: 쏜 직후 다음 이동까지 느려져 렉처럼 느껴졌다(2026-11-27 Jinwoo). 멈춤 0.1초만
        if (play) { this.hitStop(95); this.punch(0.055); this.shakeAt = now; this.shakeAmp = 0.13; }
      } else if (e.kind === 'hole') {
        this.fx.light(ox, oz, { color: this.lightTint('hole'), intensity: 5, life: 500 }, now);
        this.emitFx(tr, 'hole-open', { count: e.total, ms: Math.max(0, e.end - now) });
      }
    }
    // 레이저: 빛줄기 여덟이 내 자리에서 가로·세로·대각선으로 판 끝까지 뻗는다(큐브 깨짐 간격 45ms = 초당 22칸, 대각선은 한 칸 = 한 차례).
    // 머리(반복 그림)가 앞서 가고, 몸통은 머리가 지나간 자리부터 차례로 가늘어지고 끊겨 사라진다(30ms씩 16장)
    const las = tr.evFx.find((e) => e.kind === 'laser' && e.fired && now < e.at + 1500);
    this.drawRay(tr, las, now, play);
    this.drawTurret(tr, las, now, dt, play);
    const FL = this.flipBeam, FH = this.flipHead;
    if (FL) {
      FL.begin(this.camera); FH.begin(this.camera);
      // old: 예전 가는 빛줄기 / D: 포탑 포신 끝에서 같은 빛 줄기 그림을 굵게(번개·충격파와 같은 Blender 빛 그림, 2026-11-27 "레이저 빔이 이질감")
      const dmode = this.laserFx === 'D';
      if (las && (this.laserFx === 'old' || dmode)) {
        const STEP = dmode ? RAY_STEP : 45, AGE = dmode ? 38 : 30, WK = dmode ? 1.75 : 1;
        const t = now - las.at, d = t / STEP + 0.3 + (dmode ? 0.3 : 0), y = dmode ? TUR_Y : CS * 0.45;
        const ox = this.wx(las.origin.x), oz = this.wz(las.origin.y), hx2 = (this.cols - 1) / 2 + 0.5, hz2 = (this.rows - 1) / 2 + 0.5;
        const A = (this._la ||= new THREE.Vector3()), C = (this._lc ||= new THREE.Vector3()), D = (this._ld ||= new THREE.Vector3());
        const ageF = (dist) => (t - dist * STEP) / AGE;
        [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([dx, dz]) => {
          const rx = dx > 0 ? hx2 - ox : dx < 0 ? hx2 + ox : Infinity, rz = dz > 0 ? hz2 - oz : dz < 0 ? hz2 + oz : Infinity;
          const reach = Math.min(rx, rz), diag = dx && dz, len = diag ? Math.SQRT2 : 1, w = WK * (diag ? 0.62 : 0.8) * (1 + 0.7 * clamp01(1 - t / 220));
          const end = Math.min(d, reach);
          for (let s0 = dmode ? 0.285 * TUR_S * (diag ? 0.78 : 1) / len : 0; s0 < end - 1e-3; s0 += 0.5) {
            const s1 = Math.min(end, s0 + 0.5);
            if (ageF(s1) >= 16) continue;
            A.set(ox + dx * s0, y, oz + dz * s0); C.set(ox + dx * s1, y, oz + dz * s1);
            FL.ribbon(A, C, w, s0 * len, s1 * len, ageF(s0), ageF(s1));
          }
          if (d < reach + 0.2) FH.sprite(A.set(ox + dx * end, y, oz + dz * end), D.set(dx, 0, dz).normalize(), (diag ? 0.9 : 1.1) * (dmode ? 1.5 : 1), t / 30);
        });
      }
      FL.end(); FH.end();
    }
    // 폭탄: 남은 차례가 줄수록 빨갛게 빨리 깜박이고 심지에서 불티가 튄다
    const bombs = [...(sim.bombs || []).map((b) => ({ x: b.x, y: b.y, fuse: b.fuse })), ...tr.evFx.filter((e) => e.kind === 'bomb' && !e.fired).map((e) => ({ x: e.origin.x, y: e.origin.y, fuse: 0 }))];
    this.bombMeshes.forEach((bm, i) => {
      const b = bombs[i];
      bm.g.visible = Boolean(b) && !sim.over;
      if (!bm.g.visible) return;
      const bx = this.wx(b.x), bz = this.wz(b.y), rate = b.fuse >= 2 ? 0.006 : b.fuse === 1 ? 0.014 : 0.03;
      const p = 0.5 + 0.5 * Math.sin(now * rate);
      bm.g.position.set(bx, 0, bz);
      bm.tick?.(now);
      bm.body.scale.setScalar(1 + 0.08 * p + (b.fuse === 0 ? 0.12 : 0));
      bm.body.material.emissiveIntensity = 0.15 + p * (b.fuse >= 2 ? 0.5 : 1.2);
      bm.area.material.opacity = (b.fuse >= 2 ? 0.12 : 0.2) + p * (b.fuse >= 2 ? 0.06 : 0.16);
      bm.cap.material.emissiveIntensity = p * (b.fuse >= 2 ? 0.6 : 1.5);
    });
    // 블랙홀
    const hole = tr.evFx.find((e) => e.kind === 'hole' && e.fired && now < e.end + HOLE_CLOSE);
    const newHole = this.holeFx === 'item';
    this.holeGroup.visible = Boolean(hole) && !newHole;
    this.holeBig.g.visible = Boolean(hole) && newHole;
    if (hole && newHole) {
      const open = clamp01((now - hole.at) / 300), close = clamp01((now - hole.end) / HOLE_CLOSE);
      const ox = this.wx(hole.origin.x), oz = this.wz(hole.origin.y);
      // 발동: 아이템이 그 자리에서 크게 벌어진다(뒤로 넘칠 듯 커졌다 자리 잡음). 큐브를 삼킬 때마다 툭 부푼다
      const gulp = 1 + 0.1 * clamp01(1 - (now - (this.holeGulp || -1e9)) / 180);
      const grow = easeOutBack(open) * (1 - easeInOut(close));
      this.holeBig.g.position.set(ox, HOLE_Y, oz);
      this.holeBig.g.scale.setScalar(HOLE_SC * (grow + 0.001) * gulp);
      this.holeBig.tick(now * (2 + 2 * open));
      if (!hole.opened) {
        hole.opened = true;
        this.spriteFx('glint', ox, HOLE_Y, oz, now, { size: 2.4, life: 360 });
        this.flatFx('ringHole', ox, oz, now, { half: 3, life: 460 });
        this.fx.light(ox, oz, { color: ITEM_COLOR.hole, intensity: 10, life: 520, y: HOLE_Y + 0.4 }, now);
      }
      if (now >= (hole.nextL || 0) && close === 0) { hole.nextL = now + 160; this.fx.light(ox, oz, { color: ITEM_COLOR.hole, intensity: 4, life: 220, y: HOLE_Y }, now); }
      // 마무리 터짐(큼): 점으로 꺼졌다가 보라 섬광·고리 둘·조각이 한 번에 터지고 긴 멈춤
      if (close > 0.85 && !hole.closed) {
        hole.closed = true;
        this.emitFx(tr, 'hole-close');
        this.spriteFx('impact', ox, HOLE_Y * 0.6, oz, now, { size: 2.4, life: 380 });
        this.flatFx('blast', ox, oz, now, { half: 3.2, life: 480 });
        this.flatFx('ringHole', ox, oz, now, { half: 3.8, life: 520 });
        this.fx.light(ox, oz, { color: ITEM_COLOR.hole, intensity: 15, life: 520 }, now);
        this.burstAt(ox, oz, now, { scale: 1.4, color: ITEM_COLOR.hole });
        this.sprayAt(ox, oz, now, { scale: 1.8, color: ITEM_COLOR.hole });
        if (play) { this.hitStop(100, 160); this.punch(0.07); this.shakeAt = now; this.shakeAmp = 0.18; }
      }
    }
    if (hole && !newHole) {
      const open = clamp01((now - hole.at) / 260), close = clamp01((now - hole.end) / HOLE_CLOSE);
      this.holeGroup.position.set(this.wx(hole.origin.x), 0, this.wz(hole.origin.y));
      this.holeGroup.scale.setScalar(easeOutBack(open) * (1 - close) + 0.001);
      if (close > 0.7 && !hole.closed) { hole.closed = true; this.emitFx(tr, 'hole-close'); this.flatFx('ringHole', this.wx(hole.origin.x), this.wz(hole.origin.y), now, { half: 2.4, life: 420 }); this.fx.light(this.wx(hole.origin.x), this.wz(hole.origin.y), { color: ITEM_COLOR.hole, intensity: 9, life: 420 }, now); this.sprayAt(this.wx(hole.origin.x), this.wz(hole.origin.y), now, { scale: 1.3, color: ITEM_COLOR.hole }); }
    }
    // 블랙홀: 빛 팔 셋이 안쪽으로 감겨 들며 돈다(Blender 연속 그림, 반복). 검은 원판 위에 겹친다
    const FV = this.flipVortex;
    if (FV) {
      FV.begin(this.camera);
      if (hole) {
        const open = clamp01((now - hole.at) / 260), close = clamp01((now - hole.end) / HOLE_CLOSE);
        FV.flat((this._vc ||= new THREE.Vector3()).set(this.wx(hole.origin.x), 0.05, this.wz(hole.origin.y)), 2.9 * (easeOutBack(open) * (1 - close) + 0.001), (now - hole.at) / 40, (1 - close * 0.5) * (this.holeFx === 'item' ? 0.25 : 1));
      }
      FV.end();
    }
    // 유성: 깨질 큐브마다 불붙은 바위가 하늘에서 비스듬히 떨어진다. 뒤에 짧은 불꼬리, 떨어진 자리에 그을음·돌 조각·흙먼지
    const FC = this.flipComet;
    if (FC) {
      FC.begin(this.camera);
      const P = (this._mp ||= new THREE.Vector3()), dir = (this._md ||= new THREE.Vector3()), tail = (this._mt ||= new THREE.Vector3());
      let ri = 0;
      for (const b of tr.breaking) {
        if (b.kind !== 'meteor' || b.metHit) continue;
        const left = b.at - now;
        if (left > 300) continue;
        const tx = this.wx(b.x), tz = this.wz(b.y);
        if (!b.metFall) { b.metFall = true; this.emitFx(tr, 'meteor-fall', { ms: left }); }
        if (left <= 16) {
          b.metHit = true;
          this.flatFx('blast', tx, tz, now, { half: 1.4, life: 380 });
          this.burstAt(tx, tz, now, { scale: 1.3, color: 0x6a4630 }); // 바위 조각
          this.sprayAt(tx, tz, now, { scale: 1.1, color: 0xffb070 });
          this.fx.light(tx, tz, { color: 0xff8a30, intensity: 7, life: 300 }, now);
          if (tr === this.track && this.mode !== 'home') { this.shakeAt = now; this.shakeAmp = Math.max(this.shakeAmp || 0, 0.07); }
          this.emitFx(tr, 'meteor-hit'); continue;
        }
        const k = 1 - left / 300, kk = k * k, sx = tx - 1.8, sy = 6, sz = tz - 1.4;
        P.set(lerp(sx, tx, kk), lerp(sy, CS * 0.55, kk), lerp(sz, tz, kk));
        dir.set(tx - sx, CS * 0.55 - sy, tz - sz).normalize();
        const R = this.meteorRocks[ri++];
        if (R) { R.g.visible = true; R.g.position.copy(P).addScaledVector(dir, -0.15); R.g.scale.setScalar(R.sc * (0.75 + 0.25 * k)); R.tick(now * 3); }
        FC.sprite(tail.copy(P).addScaledVector(dir, -0.35), dir, 0.95, now / 30, { x0: -0.85, x1: 0.15, h: 0.45, alpha: 0.7 });
      }
      for (; ri < this.meteorRocks.length; ri++) this.meteorRocks[ri].g.visible = false;
      FC.end();
    }
    // 튕기는 공: 이번 턴 길을 따라 통통 튀며 가고, 벽에서 꺾일 때 번쩍인다
    const bp = tr.ballPath;
    let ballPos = null;
    if (bp && now < bp.start + (bp.path.length - 1) * bp.step + 40) {
      const f = clamp01((now - bp.start) / bp.step), i = Math.min(bp.path.length - 2, Math.floor(f)), u = Math.min(1, f - i);
      const fi = Math.min(bp.path.length - 2, Math.floor((now - bp.start) / bp.step));
      const seg = Math.max(0, fi), uu = clamp01((now - bp.start - seg * bp.step) / bp.step);
      const a = bp.path[seg], c = bp.path[seg + 1];
      if (a && c) ballPos = { x: lerp(this.wx(a.x), this.wx(c.x), uu), z: lerp(this.wz(a.y), this.wz(c.y), uu), y: 0.33 + 0.62 * Math.sin(Math.PI * uu), dx: c.x - a.x, dz: c.y - a.y, uu, moving: true };
      // 칸마다 닿는 순간: 작은 충격 고리 + 먼지
      if (seg >= 1 && bp.landed !== seg) { bp.landed = seg; const p1 = bp.path[seg]; this.sprayAt(this.wx(p1.x), this.wz(p1.y), now, { scale: 0.55, color: 0xd8ff9a }); this.fx.light(this.wx(p1.x), this.wz(p1.y), { color: ITEM_COLOR.ball, intensity: 2.5, life: 160 }, now); }
      void i; void u;
      if (seg >= 1 && bp.bounced !== seg) {
        const p0 = bp.path[seg - 1], p1 = bp.path[seg], p2 = bp.path[seg + 1];
        if (p2 && (Math.sign(p1.x - p0.x) !== Math.sign(p2.x - p1.x) || Math.sign(p1.y - p0.y) !== Math.sign(p2.y - p1.y))) {
          bp.bounced = seg;
          this.sprayAt(this.wx(p1.x), this.wz(p1.y), now, { scale: 0.9, color: ITEM_COLOR.ball });
          this.spriteFx('impact', this.wx(p1.x), 0.3, this.wz(p1.y), now, { size: 0.8, life: 260 });
          this.fx.light(this.wx(p1.x), this.wz(p1.y), { color: ITEM_COLOR.ball, intensity: 5, life: 260 }, now);
          if (play) { this.shakeAt = now; this.shakeAmp = Math.max(this.shakeAmp || 0, 0.05); }
          this.emitFx(tr, 'ball-bounce');
        }
      }
    } else if (sim.ball && !sim.over) {
      const hop = Math.abs(Math.sin(now * 0.006));
      ballPos = { x: this.wx(sim.ball.x), z: this.wz(sim.ball.y), y: 0.33 + 0.16 * hop, dx: sim.ball.dx, dz: sim.ball.dy, uu: hop < 0.12 ? 0 : 0.5, moving: false };
    }
    this.ballMesh.visible = Boolean(ballPos);
    const BH = this.ballHist;
    if (ballPos) {
      this.ballMesh.position.set(ballPos.x, ballPos.y, ballPos.z);
      // 닿을 때 납작(진행 방향으로 늘어남), 공중에선 살짝 길쭉
      const edge = Math.min(ballPos.uu, 1 - ballPos.uu), sq = edge < 0.12 ? 1 - (0.12 - edge) * 2.6 : 1 + 0.06 * Math.sin(Math.PI * ballPos.uu);
      this.ballBody.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      // 진행 방향으로 굴린다
      const len = Math.hypot(ballPos.dx || 0, ballPos.dz || 0) || 1;
      const ax = (this._bax ||= new THREE.Vector3()).set(ballPos.dz / len, 0, -ballPos.dx / len);
      if (ax.lengthSq() > 0.5) this.ballSphere.rotateOnWorldAxis(ax, (ballPos.moving ? 0.32 : 0.06) * Math.min(2, dt * 60));
      if (ballPos.moving) BH.unshift({ x: ballPos.x, y: ballPos.y, z: ballPos.z, t: now }); else BH.length = 0;
      if (BH.length > 30) BH.length = 30;
    } else BH.length = 0;
    this.ballGhosts.forEach((g, i) => {
      const h = BH.find((e) => now - e.t >= (i + 1) * 22);
      g.visible = Boolean(ballPos && h);
      if (g.visible) { g.position.set(h.x, h.y, h.z); g.scale.setScalar(1 - i * 0.12); }
    });
    // 얼음: 판에 서리가 낀다
    this.frostA = lerp(this.frostA || 0, freezing ? 0.8 : 0, 1 - Math.exp(-dt * 6));
    this.frost.material.opacity = this.frostA;
    this.frost.visible = this.frostA > 0.01;
    // 방패: 내 큐브를 감싼 막. 부딪히면 깨지며 번쩍인다
    const shielded = Boolean(sim.shield) && !sim.over && this.hero.visible;
    this.shieldMesh.visible = shielded;
    if (shielded) {
      const w = 1 + 0.04 * Math.sin(now * 0.008);
      this.shieldMesh.position.set(hx, this.hero.position.y, hz); this.shieldMesh.scale.setScalar(w);
    }
    if (tr.shieldPopAt > 0 && now >= tr.shieldPopAt) {
      tr.shieldPopAt = -1e9;
      // 유리 막이 깨져 조각이 튄다
      this.burstAt(hx, hz, now, { scale: 2.2, color: 0xe2f2ff });
      // 육각 빛 막이 변 여섯 개로 갈라져 흩어진다(Blender 연속 그림)
      this.spriteFx('pop', hx, this.hero.position.y, hz, now, { size: 1.45, life: 440 });
      this.flatFx('ring', hx, hz, now, { half: 2.2, life: 420 }); // 옆 8칸까지 깨는 충격
      this.emitFx(tr, 'shield');
      this.fx.light(hx, hz, { color: this.lightTint('shield'), intensity: 6, life: 360 }, now);
      if (play) { this.hitStop(90); this.punch(0.05); this.shakeAt = now; this.shakeAmp = 0.12; }
    }
  }
  // 첫 판 안내용: 내 큐브의 화면 위치(px)
  playerScreen() {
    if (!this.sim) return null;
    const v = new THREE.Vector3(this.wx(this.sim.playerX), CS / 2, this.wz(this.sim.playerY)).project(this.camera);
    return { x: (v.x + 1) / 2 * this.vw, y: (1 - v.y) / 2 * this.vh };
  }
}
