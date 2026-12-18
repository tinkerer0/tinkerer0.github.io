export const BOARD_WIDTH = 9;
export const BOARD_HEIGHT = 13;

export const ACTIONS = Object.freeze({
  up: Object.freeze([0, -1]),
  down: Object.freeze([0, 1]),
  left: Object.freeze([-1, 0]),
  right: Object.freeze([1, 0])
});

export const SPAWN = Object.freeze({
  // 2026-11-22 초반을 조금 채움: 원작 0.3 → 0.45, 시작 장애물 2 → 3
  // 2026-11-26 Jinwoo "초반이 좀 지루해서": 시작 3 → 6, 곡선을 30턴 앞당겨 시작(rampOffset). 봇 400판: 20턴 판 위 큐브 4.9 → 8.5,
  //   20턴까지 깬 수 2.4 → 3.8, 150턴 판 위 큐브 16.4 → 17.4(후반은 거의 그대로), 30턴 전 죽음 5% → 9%(실수 8% 봇)
  startCount: 6,
  rampOffset: 30,
  chanceBase: 0.45,
  chanceLimit: 0.9,
  chanceHalfTurns: 80,
  countGrowthTurns: 40,
  maxAttempts: 8,
  // 새 장애물은 놓은 뒤에도 끝까지 살아남는 길이 남을 때만 놓는다(어디로 가도 죽는 배치를 만들지 않는다)
  fairSpawns: true,
  // 스치기 게이지(꺼 둠: 2026-11-22 "뭔가 어려울거 같아") / 아이템(켬)
  graze: false,
  items: true
});

// 아이템: 판에 하나씩 놓이고, 밟으면 바로 쓴다. 깬 큐브 수가 점수다.
// smash: 몇 턴 동안 내 큐브가 커져 부딪히거나 바로 옆에 온 큐브를 깨부숨 / bolt: 가까운 큐브부터 번개가 이어지며 깸 / wave: 주변 큐브를 붙은 것까지 한꺼번에 깸
// laser: 내 자리에서 여덟 방향(가로·세로·대각선) 줄의 큐브를 가까운 것부터 깸 / meteor: 판 아무 데나 큐브 몇 개를 하나씩 깸
// hole: 큐브가 가장 많이 모인 5×5를 빨아들임 / bomb: 밟은 자리에 폭탄을 두고 몇 턴 뒤 둘레 7×7을 깸
// ball: 네 대각선 중 가장 많이 깰 쪽으로 공이 튀며 지나는 칸을 깸 / freeze: 몇 턴 동안 큐브가 멈추고(밟으면 깨짐, 새 큐브도 안 나옴),
//   얼음이 풀리는 턴에 판의 얼어 있던 큐브가 내 자리에서부터 모두 깨짐
// shield: 한 번 부딪혀도 판이 끝나지 않고, 막이 깨지며 그 큐브와 내 옆 8칸 큐브가 깨짐
// 2026-11-24 Jinwoo "점수가 너무 잘 안 올라서 만족감이 떨어짐", "얼음 의미가 없어 보임", "탱탱볼 거의 안 맞음":
//   아이템을 더 자주(3~5턴), 약한 아이템(공·레이저·폭탄·얼음·방패)을 키웠다
// 2026-11-24 Jinwoo가 고른 새 아이템 여섯:
// firework: 큐브가 가장 많이 든 3×3에 폭죽이 하나씩 떨어져 그 3×3을 깸(앞 폭죽이 깬 큐브는 빼고 다음 3×3을 고름)
// tornado: 내 자리에서 회오리가 생겨 턴마다 몇 칸씩, 큐브가 많은 쪽으로 한 칸씩 가며 지나는 칸과 둘레 8칸을 깸
// saw: 몇 턴 동안 내 둘레를 톱날이 돌며 날이 지나는 칸(직선 거리 sawNear~sawFar)의 큐브를 자름
// clone: 내 좌우 거울 자리에 분신이 생겨 몇 턴 동안 내 움직임을 좌우만 바꿔 따라 하며 제 자리와 둘레 8칸을 깸
// dice(2026-11-24 도미노를 바꿈, Jinwoo가 도미노 패를 주사위로 읽음): 주사위 두 개(1~6)를 굴려 나온 합(2~12)만큼 내게서 가까운 큐브를 하나씩 깸
// domino(2026-11-24 Jinwoo "둘다 넣자"로 주사위와 함께 17번째로 되돌림): 내게서 가장 가까운 큐브가 넘어지며 가까운(dominoReach) 큐브를 차례로 넘어뜨림.
//   그 뒤 몇 턴 동안 다른 아이템으로 깨진 큐브에 붙은 큐브도 함께 깨짐
// gold: 몇 턴 동안 깬 큐브 하나가 goldMultiplier점(깨지는 큐브 수는 같고 점수만 늘어남)
// kinds와 weights는 같은 차례로 맞춘다(무게 합 1)
export const ITEMS = Object.freeze({
  kinds: ['bolt', 'wave', 'laser', 'meteor', 'smash', 'bomb', 'ball', 'hole', 'freeze', 'shield', 'firework', 'tornado', 'saw', 'clone', 'dice', 'gold', 'domino', 'random'],
  // 2026-11-24 Jinwoo "너무 좋은 아이템이면 가끔 뜨게": 한 번에 많이 깨는 얼음(판 전체)·블랙홀·유성우는 드물게, 보통 아이템은 자주.
  //   새 여섯을 넣으며 처음 열 가지의 무게 비율은 그대로 줄이고, 새 아이템은 봇 300판에서 점수 몫이 처음 것들과 같게(각 6~7%) 맞췄다:
  //   한 번에 많이 깨는 폭죽(12)·회오리(11.5)는 드물게, 황금(늘어난 점수 약 5.5)·톱날(6)은 자주
  //   2026-11-24 도미노를 주사위(한 번에 평균 7개)로 바꾸며 주사위 무게만 올리고 나머지는 같은 비율로 줄였다(봇 200판에서 주사위 몫 6~7%)
  //   같은 날 도미노(한 번에 약 16개 + 연쇄)를 17번째로 되돌리며 도미노는 드물게, 나머지는 같은 비율로 줄였다(봇 200판에서 도미노 몫 6~7%)
  //   같은 날 무작위(먹으면 열린 아이템 중 하나가 무작위로 발동)를 18번째로 넣으며 무작위 .05, 나머지는 같은 비율로 0.95배
  weights: [0.0771, 0.0494, 0.0883, 0.0446, 0.0712, 0.0712, 0.0712, 0.0333, 0.0162, 0.0276, 0.0389, 0.0408, 0.077, 0.0627, 0.0684, 0.0836, 0.0285, 0.05],
  firstAt: 3,
  gapMin: 3,
  gapMax: 5,
  // 2026-11-24 Jinwoo "피하다가 아이템 놓칠 때가 꽤 있다, 근데 퍼주면 먹었을 때 쾌감이 줄 것 같다" →
  // 수·간격은 그대로 두고 놓치는 일만 줄인다: 지금 큐브만으로 따져 reachTurns턴 안에 안전하게 닿는 칸에만 놓고,
  // 줍지 못해 사라졌으면 다음 아이템은 missGap턴 뒤에 바로 놓는다
  reachTurns: 8,
  missGap: 1,
  life: 12,
  smashTurns: 5,
  smashReach: 1, // 무적일 때 커진 내 큐브가 짓누르는 거리(옆 8칸)
  boltJumps: 8,
  boltRange: 3.5,
  waveRadius: 3, // 2026-11-24 "하늘색으로 퍼지는 이펙트만큼 안 깨져서 이상해" → 5×5에서 7×7로, 고리도 이 크기에 맞춤
  meteorCount: 10,
  holeRadius: 2, // 블랙홀이 빨아들이는 거리(가운데에서 5×5)
  bombFuse: 2, // 놓은 뒤 몇 턴 뒤에 터지는지(놓은 턴은 세지 않음)
  bombRadius: 3,
  bombMax: 8,
  ballSteps: 30, // 공이 사라질 때까지 움직이는 칸 수
  ballPerTurn: 3,
  freezeTurns: 3, // 마지막 턴에 판의 큐브가 모두 깨지므로 풀린 뒤 길이 막힐 걱정이 없다
  shieldReach: 1, // 방패가 깨질 때 함께 깨는 거리(옆 8칸)
  fireworkShells: 3, // 폭죽 수(큐브가 남아 있는 3×3이 없으면 덜 쏜다)
  fireworkRadius: 1, // 폭죽 하나가 깨는 거리(가운데에서 3×3)
  tornadoSteps: 8, // 회오리가 사라질 때까지 움직이는 칸 수
  tornadoPerTurn: 2,
  tornadoRadius: 1, // 회오리가 깨는 거리(제 칸과 둘레 8칸)
  tornadoSeek: 2, // 다음 칸을 고를 때 큐브 수를 세는 거리(그 칸에서 5×5)
  sawTurns: 4, // 톱날이 도는 턴 수(주운 턴 포함)
  // 톱날 고리: 내 칸 중심에서 직선 거리 sawNear~sawFar인 칸(대각 1칸·둘레 2칸·곧게 3칸, 24칸). 화면의 날(반지름 2.15, 날 폭 ±0.63)이 닿는 칸과 같다.
  // 2026-11-26 전에는 체비쇼프 2칸만 잘라 날이 닿아 보이는 대각 이웃·곧게 3칸 큐브가 남았다(Jinwoo "톱니에 닿아있는데 안부서지는 애들")
  sawNear: 1.4,
  sawFar: 3,
  cloneTurns: 8, // 분신이 따라 움직이는 턴 수(주운 턴은 생기기만 함)
  cloneReach: 1, // 분신이 깨는 거리(제 칸과 둘레 8칸)
  diceSides: 6, // 주사위 하나의 면 수(두 개를 굴려 합만큼 깸)
  dominoTurns: 10, // 주운 다음 턴부터 연쇄가 이어지는 턴 수
  dominoReach: 2, // 넘어지는 큐브가 닿는 거리(2: 한 칸 떨어진 큐브까지 넘어뜨림. 1이면 8칸으로 붙은 큐브만)
  dominoChainReach: 1, // 연쇄 턴에 깨진 큐브 자리에서 함께 깨지는 거리(옆 8칸)
  goldTurns: 20, // 주운 다음 턴부터 점수가 늘어나는 턴 수
  goldMultiplier: 2 // 황금 턴에 큐브 하나가 주는 점수
});

// 칸 둘레(radius) 안의 큐브
function within(list, x, y, radius) {
  return list.filter((o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) <= radius);
}

// 8방향(체비쇼프) 거리
function chebyshev(o, x, y) {
  return Math.max(Math.abs(o.x - x), Math.abs(o.y - y));
}

// 거리별로 묶어 가까운 묶음부터 돌려준다(빈 거리는 건너뜀). 묶음 차례가 깨지는 차례다
function ringsByDistance(list, distance) {
  const groups = new Map();
  for (const o of list) {
    const d = distance(o);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(o);
  }
  return [...groups.keys()].sort((a, b) => a - b).map((d) => groups.get(d));
}

// 스치기와 연쇄 깨기: 턴이 끝났을 때 내 옆(8칸)에 있는 큐브 수만큼 게이지가 찬다(턴당 perTurn까지).
// 게이지가 max에 닿으면 바로 내 옆 큐브가 깨지고, 깨진 큐브에 붙어 있던 큐브도 차례로 깨진다.
export const CHARGE = Object.freeze({ max: 10, perTurn: 1 });

// 장애물이 판 밖으로 나가기까지 남은 턴
function lifetime(o, width, height) {
  const kx = o.dx > 0 ? width - o.x : o.dx < 0 ? o.x + 1 : Infinity;
  const ky = o.dy > 0 ? height - o.y : o.dy < 0 ? o.y + 1 : Infinity;
  return Math.min(kx, ky);
}

// 지금 있는 장애물만으로(앞으로 나올 것은 빼고) 몇 턴을 살아남을 수 있는지 센다.
// 지금 장애물이 모두 판을 떠날 때까지 살아남는 길이 있으면 Infinity(그 뒤로는 부딪힐 것이 없다).
// 장애물은 곧게만 움직이므로 k턴 뒤 자리는 (x + dx·k, y + dy·k)이고, 부딪힘 판정은 step()과 같다.
// 칸마다 'k턴 뒤 여기 살아 있을 수 있나'를 한 번씩만 계산한다.
const DIR_BIT = { '1,0': 1, '-1,0': 2, '0,1': 4, '0,-1': 8 };
const MOVES = Object.values(ACTIONS).map(([mx, my]) => ({ mx, my, back: DIR_BIT[`${-mx},${-my}`] }));
let buffers = null;
function survivalBuffers(cells) {
  if (!buffers || buffers.cells !== cells) {
    buffers = { cells, cur: new Uint8Array(cells), next: new Uint8Array(cells), hit: new Uint8Array(cells), came: new Uint8Array(cells) };
  }
  return buffers;
}

export function survivalTurns(px, py, obstacles, width = BOARD_WIDTH, height = BOARD_HEIGHT) {
  const cells = width * height;
  let horizon = 0;
  for (const o of obstacles) horizon = Math.max(horizon, lifetime(o, width, height));
  if (horizon === 0) return Infinity;
  const buf = survivalBuffers(cells);
  let { cur, next } = buf;
  const { hit, came } = buf;
  cur.fill(0);
  cur[py * width + px] = 1;
  for (let k = 1; k <= horizon; k += 1) {
    hit.fill(0);
    came.fill(0);
    for (const o of obstacles) {
      const ax = o.x + o.dx * k;
      const ay = o.y + o.dy * k;
      if (ax < 0 || ax >= width || ay < 0 || ay >= height) continue;
      const at = ay * width + ax;
      hit[at] = 1;
      // 곧게 움직이는 장애물만 나와 자리를 바꿀 수 있다: 어느 방향에서 이 칸으로 왔는지 적어 둔다
      if (o.dx === 0) came[at] |= o.dy > 0 ? 4 : 8;
      else if (o.dy === 0) came[at] |= o.dx > 0 ? 1 : 2;
    }
    next.fill(0);
    let alive = 0;
    for (let from = 0; from < cells; from += 1) {
      if (!cur[from]) continue;
      const x = from % width;
      const y = (from - x) / width;
      for (const m of MOVES) {
        const tx = x + m.mx;
        const ty = y + m.my;
        const inside = tx >= 0 && tx < width && ty >= 0 && ty < height;
        const to = inside ? ty * width + tx : from;
        if (next[to] || hit[to]) continue;
        // 내가 to로 가는 동안 장애물이 to에서 from으로 왔다면(반대 방향) 자리 바꿈 충돌
        if (inside && came[from] & m.back) continue;
        next[to] = 1;
        alive += 1;
      }
    }
    if (!alive) {
      buf.cur = cur; buf.next = next;
      return k - 1;
    }
    const t = cur; cur = next; next = t;
  }
  buf.cur = cur; buf.next = next;
  return Infinity;
}

// 지금 장애물만으로 1~maxTurns턴 안에 살아서 설 수 있는 칸(부딪힘 판정은 survivalTurns·step()과 같다)
export function reachableCells(px, py, obstacles, maxTurns, width = BOARD_WIDTH, height = BOARD_HEIGHT) {
  const cells = width * height;
  const seen = new Uint8Array(cells), hit = new Uint8Array(cells), came = new Uint8Array(cells);
  let cur = new Uint8Array(cells), next = new Uint8Array(cells);
  cur[py * width + px] = 1;
  for (let k = 1; k <= maxTurns; k += 1) {
    hit.fill(0); came.fill(0);
    for (const o of obstacles) {
      const ax = o.x + o.dx * k, ay = o.y + o.dy * k;
      if (ax < 0 || ax >= width || ay < 0 || ay >= height) continue;
      const at = ay * width + ax;
      hit[at] = 1;
      if (o.dx === 0) came[at] |= o.dy > 0 ? 4 : 8;
      else if (o.dy === 0) came[at] |= o.dx > 0 ? 1 : 2;
    }
    next.fill(0);
    let alive = 0;
    for (let from = 0; from < cells; from += 1) {
      if (!cur[from]) continue;
      const x = from % width, y = (from - x) / width;
      for (const m of MOVES) {
        const tx = x + m.mx, ty = y + m.my;
        const inside = tx >= 0 && tx < width && ty >= 0 && ty < height;
        const to = inside ? ty * width + tx : from;
        if (next[to] || hit[to]) continue;
        if (inside && came[from] & m.back) continue;
        next[to] = 1; seen[to] = 1; alive += 1;
      }
    }
    if (!alive) break;
    const t = cur; cur = next; next = t;
  }
  return seen;
}

export function spawnParameters(turn, tuning = SPAWN) {
  // rampOffset: 곡선을 그만큼 앞당겨 시작한다(초반만 빽빽해지고 뒤로 갈수록 차이가 줄어든다)
  const progress = Math.max(0, turn + (tuning.rampOffset || 0));
  const chance = tuning.chanceBase + (tuning.chanceLimit - tuning.chanceBase) * (
    progress / (progress + tuning.chanceHalfTurns)
  );
  const meanCount = 1 + Math.log2(1 + progress / tuning.countGrowthTurns);
  return { chance, meanCount };
}

function randomChoice(values, rng) {
  return values[Math.floor(rng() * values.length)];
}

function randomInt(limit, rng) {
  return Math.floor(rng() * limit);
}

export function makeSpawnObstacle(width, height, player, rng = Math.random) {
  for (let attempt = 0; attempt < SPAWN.maxAttempts; attempt += 1) {
    const edge = randomChoice(['top', 'bottom', 'left', 'right'], rng);
    let x;
    let y;
    let dx;
    let dy;
    if (edge === 'top') {
      x = randomInt(width, rng);
      y = 0;
      dx = randomChoice([-1, 0, 1], rng);
      dy = 1;
    } else if (edge === 'bottom') {
      x = randomInt(width, rng);
      y = height - 1;
      dx = randomChoice([-1, 0, 1], rng);
      dy = -1;
    } else if (edge === 'left') {
      x = 0;
      y = randomInt(height, rng);
      dx = 1;
      dy = randomChoice([-1, 0, 1], rng);
    } else {
      x = width - 1;
      y = randomInt(height, rng);
      dx = -1;
      dy = randomChoice([-1, 0, 1], rng);
    }
    if (x === player.x && y === player.y) continue;
    if (x + dx === player.x && y + dy === player.y) continue;
    return { x, y, dx, dy, bornTurn: 0 };
  }
  return null;
}

export class DodgeSim {
  constructor(width = BOARD_WIDTH, height = BOARD_HEIGHT, rng = Math.random, tuning = SPAWN) {
    this.width = width;
    this.height = height;
    this.rng = rng;
    this.tuning = tuning;
    this.reset();
  }

  reset() {
    this.playerX = Math.floor(this.width / 2);
    this.playerY = Math.floor(this.height / 2);
    this.obstacles = [];
    this.turn = 0;
    this.over = false;
    this.charge = 0;
    this.broken = 0;
    this.lastBurst = null;
    this.lastBreaks = [];
    this.item = null;
    this.nextItemTurn = ITEMS.firstAt;
    this.firstItemDone = false;
    this.smash = 0;
    this.bombs = [];
    this.ball = null;
    this.freeze = 0;
    this.shield = false;
    this.tornado = null;
    this.saw = 0;
    this.clone = null;
    this.domino = 0;
    this.gold = 0;
    // 이번 턴 안에서만 쓰는 값(저장하지 않음): 황금 턴인지, 연쇄를 일으킬 깨진 큐브
    this.goldNow = false;
    this.turnBroken = [];
  }

  // 점수는 깬 큐브 수(2026-11-22 바꿈. 버틴 턴 수는 turn)
  get score() {
    return this.broken;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  // 지금 장애물만으로 살아남을 수 있는 턴(끝까지면 Infinity)
  survival() {
    return survivalTurns(this.playerX, this.playerY, this.obstacles, this.width, this.height);
  }

  // 막다른 칸(2026-11-27 Jinwoo "무조건 죽는 턴이 있네" → 알아서): 지금 들어가도 바로 부딪히지는 않지만, 지금 큐브만으로 몇 턴 안에
  // 반드시 죽는 옆 칸. 새 큐브는 살 길을 줄이지 않는 자리에만 나오므로 이 판단은 앞으로 나올 큐브와 상관없이 맞다(아이템이 구해 줄 수는 있다).
  // 살 수 있는 방향이 하나라도 있을 때만 돌려준다(이미 갇혔으면 빈 목록). 무적·얼음·방패 중엔 계산하지 않는다
  deadEnds() {
    if (this.over || this.smash > 0 || this.freeze > 0 || this.shield) return [];
    const next = this.obstacles.map((o) => ({ x: o.x + o.dx, y: o.y + o.dy, dx: o.dx, dy: o.dy, px: o.x, py: o.y }));
    const dead = [];
    let safe = 0;
    for (const [mx, my] of Object.values(ACTIONS)) {
      const tx = this.playerX + mx, ty = this.playerY + my;
      if (!this.inBounds(tx, ty)) continue;
      const hit = next.some((o) => (o.x === tx && o.y === ty) || (o.px === tx && o.py === ty && o.x === this.playerX && o.y === this.playerY));
      if (hit) continue; // 바로 부딪히는 칸은 다음 칸 표시로 이미 보인다
      const left = next.filter((o) => this.inBounds(o.x, o.y));
      if (survivalTurns(tx, ty, left, this.width, this.height) === Infinity) safe += 1;
      else dead.push({ x: tx, y: ty });
    }
    return safe ? dead : [];
  }

  // 이 장애물을 놓아도 살아남을 수 있는 턴이 need 이상 남는지
  keepsSafeLine(obstacle, need) {
    if (!this.tuning.fairSpawns) return true;
    this.obstacles.push(obstacle);
    const ok = this.survival() >= need;
    this.obstacles.pop();
    return ok;
  }

  seedObstacles(count) {
    const occupied = new Set(this.obstacles.map((obstacle) => `${obstacle.x},${obstacle.y}`));
    const need = this.tuning.fairSpawns ? this.survival() : 0;
    let placed = 0;
    for (let attempt = 0; attempt < count * 8 && placed < count; attempt += 1) {
      const obstacle = makeSpawnObstacle(
        this.width,
        this.height,
        { x: this.playerX, y: this.playerY },
        this.rng
      );
      if (!obstacle) continue;
      const key = `${obstacle.x},${obstacle.y}`;
      if (occupied.has(key)) continue;
      if (!this.keepsSafeLine(obstacle, need)) continue;
      obstacle.bornTurn = this.turn;
      this.obstacles.push(obstacle);
      occupied.add(key);
      placed += 1;
    }
    return placed;
  }

  spawnWave() {
    const { chance, meanCount } = spawnParameters(this.turn, this.tuning);
    if (this.rng() >= chance) return 0;
    let count = Math.floor(meanCount);
    if (this.rng() < meanCount - count) count += 1;
    let spawned = 0;
    // 놓기 전 판보다 살아남을 길을 줄이는 장애물은 다른 자리로 다시 뽑고, 끝내 못 찾으면 이번엔 놓지 않는다
    const need = this.tuning.fairSpawns ? this.survival() : 0;
    for (let i = 0; i < count; i += 1) {
      for (let attempt = 0; attempt < this.tuning.maxAttempts; attempt += 1) {
        const obstacle = makeSpawnObstacle(
          this.width,
          this.height,
          { x: this.playerX, y: this.playerY },
          this.rng
        );
        if (!obstacle) break;
        // 방금 터진 폭탄 범위나 톱날이 도는 자리에는 놓지 않는다: 화면에선 그 안에 있는데 안 깨진 큐브로 보였다(2026-11-26)
        if (this.blasts?.some((b) => chebyshev(obstacle, b.x, b.y) <= ITEMS.bombRadius)) continue;
        if (this.sawCut && this.inSaw(obstacle)) continue;
        if (!this.keepsSafeLine(obstacle, need)) continue;
        obstacle.bornTurn = this.turn;
        this.obstacles.push(obstacle);
        spawned += 1;
        break;
      }
    }
    return spawned;
  }

  step(action) {
    if (this.over) {
      return { moved: false, collided: false, spawned: 0, turn: this.turn, breaks: [] };
    }
    const dir = ACTIONS[action];
    if (!dir) {
      throw new Error(`Unknown action: ${action}`);
    }

    const smashing = this.smash > 0;
    // 황금·도미노는 주운 다음 턴부터 센다(이 턴 시작에 켜져 있던 것만 이 턴에 쓴다)
    const goldNow = this.gold > 0;
    const dominoOn = this.domino > 0;
    this.goldNow = goldNow;
    // 얼음: 이 턴엔 큐브가 멈춰 있고, 내가 밟은 큐브는 깨지며, 새 큐브도 나오지 않는다
    const frozen = this.freeze > 0;
    const playerBeforeX = this.playerX;
    const playerBeforeY = this.playerY;
    const targetX = this.playerX + dir[0];
    const targetY = this.playerY + dir[1];
    if (this.inBounds(targetX, targetY)) {
      this.playerX = targetX;
      this.playerY = targetY;
    }
    const moved = this.playerX !== playerBeforeX || this.playerY !== playerBeforeY;

    const previous = [];
    for (const obstacle of this.obstacles) {
      previous.push({ x: obstacle.x, y: obstacle.y });
      if (frozen) continue;
      obstacle.x += obstacle.dx;
      obstacle.y += obstacle.dy;
    }

    // 부딪힘: 무적이면 그 큐브(와 바로 옆 큐브)가 깨지고, 얼음이면 밟은 큐브가 깨지고,
    // 방패가 있으면 방패를 쓰고 그 큐브가 깨지며, 아니면 판이 끝난다(무적 > 얼음 > 방패)
    let collided = false;
    const smashed = [];
    const hits = [];
    for (let i = 0; i < this.obstacles.length; i += 1) {
      const obstacle = this.obstacles[i];
      const before = previous[i];
      const hit = (obstacle.x === this.playerX && obstacle.y === this.playerY) || (
        before.x === this.playerX && before.y === this.playerY &&
        obstacle.x === playerBeforeX && obstacle.y === playerBeforeY
      );
      const near = smashing && Math.max(Math.abs(obstacle.x - this.playerX), Math.abs(obstacle.y - this.playerY)) <= ITEMS.smashReach;
      if (!hit && !near) continue;
      if (smashing) smashed.push(obstacle);
      else hits.push(obstacle);
    }
    this.lastBreaks = [];
    this.lastBurst = null;
    this.turnBroken = [];
    // 이번 턴에 터진 폭탄 자리·톱날이 돈 자리(새 큐브가 깨지지 않은 채 그 안에 떨어지지 않게)
    this.blasts = [];
    this.sawCut = false;
    if (smashed.length) {
      this.shatter(smashed);
      this.lastBreaks.push({ kind: 'smash', rings: [smashed] });
    } else if (hits.length) {
      if (frozen) {
        this.shatter(hits);
        this.lastBreaks.push({ kind: 'freeze', rings: [hits] });
      } else if (this.shield) {
        this.shield = false;
        const around = this.obstacles.filter((o) => !hits.includes(o) && chebyshev(o, this.playerX, this.playerY) <= ITEMS.shieldReach);
        this.shatter([...hits, ...around]);
        this.lastBreaks.push({ kind: 'shield', rings: around.length ? [hits, around] : [hits] });
      } else {
        collided = true;
      }
    }
    if (smashing) this.smash -= 1;
    // 이번 턴 얼음을 여기서 줄여 둔다: 이 턴에 얼음을 새로 밟으면 다음 턴부터 freezeTurns턴이 꽉 찬다
    if (frozen) this.freeze -= 1;
    // 황금·도미노도 여기서 줄인다: 이 턴에 또 주우면 다음 턴부터 꽉 찬 턴 수가 된다
    if (goldNow) this.gold -= 1;
    if (dominoOn) this.domino -= 1;
    // 얼음이 풀리는 턴: 얼어 있던 큐브가 내 자리에서 가까운 것부터 모두 깨진다
    if (frozen && this.freeze === 0 && this.obstacles.length) {
      const all = [...this.obstacles];
      const rings = ringsByDistance(all, (o) => chebyshev(o, this.playerX, this.playerY));
      this.shatter(all);
      this.lastBreaks.push({ kind: 'thaw', rings });
    }

    const survivors = [];
    for (const obstacle of this.obstacles) {
      if (this.inBounds(obstacle.x, obstacle.y)) survivors.push(obstacle);
    }
    this.obstacles = survivors;

    this.turn += 1;
    let spawned = 0;
    let grazed = 0;
    let picked = null;
    let itemSpawned = false;
    if (collided) {
      this.over = true;
    } else {
      if (this.tuning.graze) {
        grazed = this.adjacentCount();
        const charge = this.tuning.charge ?? CHARGE;
        if (grazed > 0) this.charge = Math.min(charge.max, this.charge + Math.min(grazed, charge.perTurn));
        if (this.charge >= charge.max) {
          this.lastBurst = this.burst();
          this.lastBreaks.push({ kind: 'graze', rings: this.lastBurst });
          this.charge = 0;
        }
      }
      // 이미 놓인 폭탄은 아이템을 줍기 전에 심지가 준다(이 턴에 놓은 폭탄은 이 턴엔 줄지 않음)
      this.tickBombs();
      // 분신은 주운 다음 턴부터 내 움직임을 따라 한다(주운 턴엔 생기기만 함)
      this.moveClone(action);
      if (this.tuning.items) picked = this.pickItem();
      // 톱날·공·회오리는 주운 턴부터 돈다. 모두 부딪힘을 정한 뒤라 나를 구하지 않는다
      this.cutSaw();
      this.moveBall();
      this.moveTornado();
      // 도미노 연쇄는 이 턴의 다른 깨짐이 모두 끝난 뒤 한 번
      if (dominoOn) this.dominoChain();
      if (goldNow && this.gold === 0) this.lastBreaks.push({ kind: 'gold-end', rings: [] });
      if (this.tuning.items) itemSpawned = this.updateItem(picked);
      if (!frozen) spawned = this.spawnWave();
    }
    // 황금 턴의 깨짐 표시(화면에서 ×2를 보이게)
    if (goldNow) for (const ev of this.lastBreaks) if (ev.kind !== 'gold-start' && ev.kind !== 'gold-end') ev.gold = true;
    this.goldNow = false;

    this.lastPicked = picked;
    return { moved, collided, spawned, turn: this.turn, grazed, burst: this.lastBurst, breaks: this.lastBreaks, picked, itemSpawned, frozen, gold: goldNow };
  }

  // 큐브를 판에서 빼고 깬 수에 더한다(같은 객체를 그대로 뺀다). 큐브를 깨는 모든 길은 여기를 지난다.
  // 황금 턴이면 큐브 하나가 goldMultiplier점. chain이 참이면 도미노 연쇄를 일으키는 깨짐으로 적어 둔다
  shatter(list, chain = true) {
    if (!list.length) return;
    const gone = new Set(list);
    this.obstacles = this.obstacles.filter((o) => !gone.has(o));
    this.broken += gone.size * (this.goldNow ? ITEMS.goldMultiplier : 1);
    if (chain) for (const o of gone) this.turnBroken.push({ x: o.x, y: o.y });
  }

  // 폭탄: 턴마다 심지가 하나씩 줄고, 0이 되면 둘레(bombRadius) 큐브를 가까운 것부터 깬다. 나는 다치지 않는다
  tickBombs() {
    if (!this.bombs.length) return;
    const waiting = [];
    for (const bomb of this.bombs) {
      bomb.fuse -= 1;
      if (bomb.fuse > 0) {
        waiting.push(bomb);
        continue;
      }
      this.blasts.push({ x: bomb.x, y: bomb.y });
      const caught = this.obstacles.filter((o) => chebyshev(o, bomb.x, bomb.y) <= ITEMS.bombRadius);
      const rings = ringsByDistance(caught, (o) => chebyshev(o, bomb.x, bomb.y));
      this.shatter(caught);
      this.lastBreaks.push({ kind: 'bomb', rings, origin: { x: bomb.x, y: bomb.y } });
    }
    this.bombs = waiting;
  }

  // 튀는 공: 턴마다 ballPerTurn칸씩 대각선으로 가며 벽에서 튕기고, 들어간 칸의 큐브를 깬다
  // rings는 한 칸에 하나씩(깬 게 없어도 빈 묶음으로 남겨 차례를 맞춘다), path는 출발 자리와 칸마다의 자리
  moveBall() {
    const ball = this.ball;
    if (!ball) return;
    const rings = [];
    const path = [{ x: ball.x, y: ball.y }];
    for (let s = 0; s < ITEMS.ballPerTurn && ball.left > 0; s += 1) {
      const nx = ball.x + ball.dx;
      const ny = ball.y + ball.dy;
      if (nx < 0 || nx >= this.width) ball.dx = -ball.dx;
      if (ny < 0 || ny >= this.height) ball.dy = -ball.dy;
      ball.x += ball.dx;
      ball.y += ball.dy;
      const hit = this.obstacles.filter((o) => o.x === ball.x && o.y === ball.y);
      this.shatter(hit);
      rings.push(hit);
      path.push({ x: ball.x, y: ball.y });
      ball.left -= 1;
    }
    if (ball.left <= 0) this.ball = null;
    if (rings.length) this.lastBreaks.push({ kind: 'ball', rings, path });
  }

  // 공 방향: 네 대각선으로 보냈을 때 몇 개를 깰지 미리 굴려 보고 가장 많은 쪽(큐브가 턴마다 움직이는 것도 셈). 같으면 rng로 고른다
  ballDirection() {
    const quadrants = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
    const counts = quadrants.map(([dx, dy]) => this.ballHits(dx, dy));
    const most = Math.max(...counts);
    const ties = quadrants.filter((_, i) => counts[i] === most);
    return ties.length === 1 ? ties[0] : ties[randomInt(ties.length, this.rng)];
  }

  // 공을 (dx, dy)로 보냈을 때 깰 큐브 수. 주운 턴부터 ballPerTurn칸씩, 그다음 턴부터 큐브도 한 칸씩 움직인다
  ballHits(dx, dy) {
    const cubes = this.obstacles.map((o) => ({ x: o.x, y: o.y, dx: o.dx, dy: o.dy, alive: true }));
    let x = this.playerX, y = this.playerY, hits = 0;
    for (let s = 0; s < ITEMS.ballSteps; s += 1) {
      if (s > 0 && s % ITEMS.ballPerTurn === 0) for (const c of cubes) { c.x += c.dx; c.y += c.dy; }
      if (x + dx < 0 || x + dx >= this.width) dx = -dx;
      if (y + dy < 0 || y + dy >= this.height) dy = -dy;
      x += dx; y += dy;
      for (const c of cubes) if (c.alive && c.x === x && c.y === y) { c.alive = false; hits += 1; }
    }
    return hits;
  }

  // 블랙홀 가운데: holeRadius 안에 큐브가 가장 많은 칸. 같으면 나와 가까운 칸(맨해튼), 그다음 위쪽(y 작은), 그다음 왼쪽
  holeCenter() {
    let best = { x: this.playerX, y: this.playerY };
    let bestCount = -1;
    let bestD = Infinity;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        let count = 0;
        for (const o of this.obstacles) if (chebyshev(o, x, y) <= ITEMS.holeRadius) count += 1;
        const d = Math.abs(x - this.playerX) + Math.abs(y - this.playerY);
        if (count > bestCount || (count === bestCount && d < bestD)) {
          best = { x, y };
          bestCount = count;
          bestD = d;
        }
      }
    }
    return best;
  }

  // 아이템 칸에 서면 바로 쓴다
  pickItem() {
    this.lastRandom = false;
    const item = this.item;
    if (!item || item.x !== this.playerX || item.y !== this.playerY) return null;
    this.item = null;
    // 무작위: 지금 나올 수 있는 다른 아이템 중 하나(같은 확률)가 대신 발동한다. 돌려주는 종류도 실제로 발동한 것
    let kind = item.kind;
    if (kind === 'random') {
      const pool = this.itemPool().kinds.filter((k) => k !== 'random');
      const all = pool.length ? pool : ITEMS.kinds.filter((k) => k !== 'random');
      kind = all[randomInt(all.length, this.rng)];
      this.lastRandom = true;
    }
    if (kind === 'smash') {
      this.smash = ITEMS.smashTurns;
      this.lastBreaks.push({ kind: 'smash-start', rings: [] });
    } else if (kind === 'bolt') {
      const rings = this.bolt();
      if (rings.length) this.lastBreaks.push({ kind: 'bolt', rings, origin: { x: this.playerX, y: this.playerY } });
    } else if (kind === 'wave') {
      const rings = this.burst(ITEMS.waveRadius);
      this.lastBreaks.push({ kind: 'wave', rings });
    } else if (kind === 'laser') {
      const px = this.playerX;
      const py = this.playerY;
      // 여덟 방향 줄 위의 큐브. 차례 = 거리(체비쇼프) - 1이고 빈 거리도 묶음으로 남겨 빛줄기 머리와 깨지는 때를 맞춘다
      const caught = this.obstacles.filter((o) => o.x === px || o.y === py || Math.abs(o.x - px) === Math.abs(o.y - py));
      const far = caught.reduce((m, o) => Math.max(m, chebyshev(o, px, py)), 0);
      const rings = Array.from({ length: far }, () => []);
      for (const o of caught) rings[chebyshev(o, px, py) - 1].push(o);
      this.shatter(caught);
      this.lastBreaks.push({ kind: 'laser', rings, origin: { x: px, y: py } });
    } else if (kind === 'meteor') {
      const pool = [...this.obstacles];
      const rings = [];
      while (rings.length < ITEMS.meteorCount && pool.length) rings.push(pool.splice(randomInt(pool.length, this.rng), 1));
      this.shatter(rings.flat());
      this.lastBreaks.push({ kind: 'meteor', rings });
    } else if (kind === 'hole') {
      const c = this.holeCenter();
      const caught = this.obstacles.filter((o) => chebyshev(o, c.x, c.y) <= ITEMS.holeRadius);
      const rings = ringsByDistance(caught, (o) => chebyshev(o, c.x, c.y));
      this.shatter(caught);
      this.lastBreaks.push({ kind: 'hole', rings, origin: c });
    } else if (kind === 'bomb') {
      this.bombs.push({ x: this.playerX, y: this.playerY, fuse: ITEMS.bombFuse });
      if (this.bombs.length > ITEMS.bombMax) this.bombs.shift();
      this.lastBreaks.push({ kind: 'bomb-start', rings: [], origin: { x: this.playerX, y: this.playerY } });
    } else if (kind === 'ball') {
      const [dx, dy] = this.ballDirection();
      // 공이 있을 때 또 주우면 새 공으로 바꾼다
      this.ball = { x: this.playerX, y: this.playerY, dx, dy, left: ITEMS.ballSteps };
      this.lastBreaks.push({ kind: 'ball-start', rings: [], origin: { x: this.playerX, y: this.playerY } });
    } else if (kind === 'freeze') {
      this.freeze = ITEMS.freezeTurns;
      this.lastBreaks.push({ kind: 'freeze-start', rings: [] });
    } else if (kind === 'shield') {
      this.shield = true;
      this.lastBreaks.push({ kind: 'shield-start', rings: [] });
    } else if (kind === 'firework') {
      const { rings, origins } = this.fireworks();
      this.lastBreaks.push({ kind: 'firework', rings, origins });
    } else if (kind === 'tornado') {
      // 회오리가 있을 때 또 주우면 내 자리에서 새로 시작한다
      this.tornado = { x: this.playerX, y: this.playerY, left: ITEMS.tornadoSteps };
      this.lastBreaks.push({ kind: 'tornado-start', rings: [], origin: { x: this.playerX, y: this.playerY } });
    } else if (kind === 'saw') {
      this.saw = ITEMS.sawTurns;
      this.lastBreaks.push({ kind: 'saw-start', rings: [] });
    } else if (kind === 'clone') {
      this.clone = { x: this.width - 1 - this.playerX, y: this.playerY, left: ITEMS.cloneTurns };
      this.lastBreaks.push({ kind: 'clone-start', rings: [], origin: { x: this.clone.x, y: this.clone.y } });
    } else if (kind === 'dice') {
      // 주사위 두 개를 굴려 합만큼, 내 자리에서 가까운(직선 거리) 큐브부터 하나씩 깬다. 같으면 위쪽, 그다음 왼쪽
      const dice = [1 + randomInt(ITEMS.diceSides, this.rng), 1 + randomInt(ITEMS.diceSides, this.rng)];
      const px = this.playerX;
      const py = this.playerY;
      const d2 = (o) => (o.x - px) ** 2 + (o.y - py) ** 2;
      const order = [...this.obstacles].sort((a, b) => d2(a) - d2(b) || a.y - b.y || a.x - b.x);
      const caught = order.slice(0, dice[0] + dice[1]);
      this.shatter(caught);
      this.lastBreaks.push({ kind: 'dice', rings: caught.map((o) => [o]), dice, origin: { x: px, y: py } });
    } else if (kind === 'domino') {
      const first = this.nearestCube();
      const rings = first ? this.toppleFrom(first) : [];
      this.shatter(rings.flat(), false);
      this.lastBreaks.push({ kind: 'domino', rings, origin: first ? { x: first.x, y: first.y } : { x: this.playerX, y: this.playerY } });
      this.domino = ITEMS.dominoTurns;
    } else if (kind === 'gold') {
      this.gold = ITEMS.goldTurns;
      this.lastBreaks.push({ kind: 'gold-start', rings: [] });
    }
    return kind;
  }

  // 폭죽: 남은 큐브가 가장 많이 든 3×3의 가운데를 하나씩 고른다(고른 3×3의 큐브는 빼고 다음을 셈).
  // 같으면 나와 가까운 칸(맨해튼), 그다음 위쪽, 그다음 왼쪽. 하나도 못 깨는 3×3에는 쏘지 않는다
  fireworks() {
    const r = ITEMS.fireworkRadius;
    const rings = [];
    const origins = [];
    let pool = [...this.obstacles];
    for (let shell = 0; shell < ITEMS.fireworkShells && pool.length; shell += 1) {
      let best = null;
      let bestCount = 0;
      let bestD = Infinity;
      for (let y = 0; y < this.height; y += 1) {
        for (let x = 0; x < this.width; x += 1) {
          const count = within(pool, x, y, r).length;
          const d = Math.abs(x - this.playerX) + Math.abs(y - this.playerY);
          if (count > bestCount || (count > 0 && count === bestCount && d < bestD)) {
            best = { x, y };
            bestCount = count;
            bestD = d;
          }
        }
      }
      if (!best) break;
      const caught = within(pool, best.x, best.y, r);
      pool = pool.filter((o) => !caught.includes(o));
      rings.push(caught);
      origins.push(best);
    }
    this.shatter(rings.flat());
    return { rings, origins };
  }

  // 회오리: 턴마다 tornadoPerTurn칸씩, 여덟 이웃 칸 중 바로 깰 큐브가 가장 많은 칸(같으면 그 칸 둘레 tornadoSeek에 큐브가 많은 칸)으로
  // 한 칸 가고, 들어간 칸과 둘레(tornadoRadius) 큐브를 깬다. 둘레에 큐브가 없으면 가장 가까운 큐브 쪽으로 간다.
  // 같으면 위쪽, 그다음 왼쪽 칸. rings는 한 칸에 하나씩(빈 묶음도 남김), path는 출발 자리와 칸마다의 자리
  moveTornado() {
    const tw = this.tornado;
    if (!tw) return;
    const rings = [];
    const path = [{ x: tw.x, y: tw.y }];
    for (let s = 0; s < ITEMS.tornadoPerTurn && tw.left > 0; s += 1) {
      const next = this.tornadoNext(tw.x, tw.y);
      tw.x = next.x;
      tw.y = next.y;
      const hit = within(this.obstacles, tw.x, tw.y, ITEMS.tornadoRadius);
      this.shatter(hit);
      rings.push(hit);
      path.push({ x: tw.x, y: tw.y });
      tw.left -= 1;
    }
    if (tw.left <= 0) this.tornado = null;
    this.lastBreaks.push({ kind: 'tornado', rings, path });
  }

  tornadoNext(x, y) {
    const near = this.obstacles.length ? this.nearestCube(x, y) : null;
    let best = { x, y };
    let bestScore = -Infinity;
    for (let ny = y - 1; ny <= y + 1; ny += 1) {
      for (let nx = x - 1; nx <= x + 1; nx += 1) {
        if ((nx === x && ny === y) || !this.inBounds(nx, ny)) continue;
        // 먼저 그 칸에서 바로 깰 큐브 수, 그다음 둘레(tornadoSeek)의 큐브 수
        let score = within(this.obstacles, nx, ny, ITEMS.tornadoRadius).length * 1000 + within(this.obstacles, nx, ny, ITEMS.tornadoSeek).length;
        // 둘레가 비었으면 가장 가까운 큐브에 가까워지는 칸(점수는 음수라 큐브 수가 있는 칸보다 늘 낮다)
        if (score === 0) score = near ? -chebyshev(near, nx, ny) - Math.hypot(near.x - nx, near.y - ny) / 100 : -1;
        if (score > bestScore) { bestScore = score; best = { x: nx, y: ny }; }
      }
    }
    return best;
  }

  // 톱날: 나와 정확히 sawRadius칸(체비쇼프) 떨어진 큐브를 위에서부터 시계 방향 차례로 자른다(큐브 하나에 묶음 하나).
  // 부딪힘을 정한 뒤에 돌아서 이번 턴 부딪힘을 막지 않는다. 깬 게 없어도 도는 턴마다 알린다
  inSaw(o) { const d = Math.hypot(o.x - this.playerX, o.y - this.playerY); return d >= ITEMS.sawNear && d <= ITEMS.sawFar; }
  cutSaw() {
    if (this.saw <= 0) return;
    const px = this.playerX;
    const py = this.playerY;
    const angle = (o) => {
      const a = Math.atan2(o.x - px, py - o.y);
      return a < 0 ? a + 2 * Math.PI : a;
    };
    const cut = this.obstacles.filter((o) => this.inSaw(o)).sort((a, b) => angle(a) - angle(b));
    this.sawCut = true;
    this.shatter(cut);
    this.lastBreaks.push({ kind: 'saw', rings: cut.map((o) => [o]), origin: { x: px, y: py } });
    this.saw -= 1;
  }

  // 분신: 내 움직임을 좌우만 바꿔 한 칸 따라가고(판 끝에서는 멈춤), 제 자리와 둘레(cloneReach) 큐브를 깬다.
  // 부딪히지도 죽지도 않고, 나를 지켜 주지도 않는다(부딪힘을 정한 뒤에 깬다)
  moveClone(action) {
    const c = this.clone;
    if (!c) return;
    const [dx, dy] = ACTIONS[action];
    const from = { x: c.x, y: c.y };
    c.x = Math.min(this.width - 1, Math.max(0, c.x - dx));
    c.y = Math.min(this.height - 1, Math.max(0, c.y + dy));
    const hit = within(this.obstacles, c.x, c.y, ITEMS.cloneReach);
    this.shatter(hit);
    this.lastBreaks.push({ kind: 'clone', rings: [hit], path: [from, { x: c.x, y: c.y }] });
    c.left -= 1;
    if (c.left <= 0) {
      this.lastBreaks.push({ kind: 'clone-end', rings: [], origin: { x: c.x, y: c.y } });
      this.clone = null;
    }
  }

  // (x, y)에서 가장 가까운 큐브(직선 거리). 같으면 위쪽, 그다음 왼쪽
  nearestCube(x = this.playerX, y = this.playerY) {
    let best = null;
    let bestD = Infinity;
    for (const o of this.obstacles) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bestD || (d === bestD && (o.y < best.y || (o.y === best.y && o.x < best.x)))) { best = o; bestD = d; }
    }
    return best;
  }

  // 도미노: first부터 dominoReach 안에 붙은 큐브를 넓이 우선으로 넘어뜨린다. 묶음 = 넘어지는 차례
  toppleFrom(first) {
    const rings = [[first]];
    const done = new Set([first]);
    let ring = rings[0];
    while (ring.length) {
      const next = this.obstacles.filter((o) => !done.has(o) && ring.some((b) => chebyshev(b, o.x, o.y) <= ITEMS.dominoReach));
      for (const o of next) done.add(o);
      if (next.length) rings.push(next);
      ring = next;
    }
    return rings;
  }

  // 도미노 연쇄: 이 턴에 다른 아이템으로 깨진 큐브 자리에 붙어 있던(dominoChainReach) 남은 큐브가 함께 깨진다(한 번만, 더 번지지 않음)
  dominoChain() {
    if (!this.turnBroken.length) return;
    const from = this.turnBroken;
    const caught = this.obstacles.filter((o) => from.some((b) => chebyshev(b, o.x, o.y) <= ITEMS.dominoChainReach));
    if (!caught.length) return;
    this.shatter(caught, false);
    this.lastBreaks.push({ kind: 'domino', rings: [caught], chain: true });
  }

  // 이 판에 나올 수 있는 아이템과 무게: tuning.itemKinds(열린 아이템)가 있으면 그 안에서만 고르고 무게를 다시 맞춘다
  itemPool() {
    const allowed = Array.isArray(this.tuning.itemKinds) ? this.tuning.itemKinds : null;
    const kinds = [];
    const weights = [];
    ITEMS.kinds.forEach((kind, i) => {
      if (allowed && !allowed.includes(kind)) return;
      kinds.push(kind);
      weights.push(ITEMS.weights[i]);
    });
    return { kinds, weights };
  }

  // 아이템이 사라지거나 쓰였으면 다음 차례를 잡고, 차례가 되면 새로 놓는다
  updateItem(picked) {
    if (picked) this.nextItemTurn = this.turn + this.itemGap();
    if (this.item && this.turn >= this.item.expires) {
      this.item = null;
      this.nextItemTurn = this.turn + (('missGap' in this.tuning ? this.tuning.missGap : ITEMS.missGap) ?? this.itemGap());
    }
    if (this.item || this.turn < this.nextItemTurn) return false;
    // 판의 첫 아이템은 tuning.firstItemKind로 정할 수 있다(새로 연 아이템을 바로 써 보게)
    const first = this.tuning.firstItemKind;
    const forced = !this.firstItemDone && ITEMS.kinds.includes(first) ? first : null;
    const pool = this.itemPool();
    if (!forced && !pool.kinds.length) return false;
    // 내게서 2~4칸 떨어진, 지금도 다음 턴에도 큐브가 없는 칸
    const taken = new Set();
    for (const o of this.obstacles) { taken.add(`${o.x},${o.y}`); taken.add(`${o.x + o.dx},${o.y + o.dy}`); }
    const cells = [];
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const d = Math.max(Math.abs(x - this.playerX), Math.abs(y - this.playerY));
        if (d >= 2 && d <= 4 && !taken.has(`${x},${y}`)) cells.push([x, y]);
      }
    }
    if (!cells.length) return false;
    // 닿을 수 있는 칸만. 그런 칸이 없으면 한 턴씩 미루되, 3턴 넘게 밀리면 아무 칸에나 놓는다
    let pick = cells;
    const reach = this.tuning.reachTurns ?? ITEMS.reachTurns;
    if (reach) {
      const ok = reachableCells(this.playerX, this.playerY, this.obstacles, reach, this.width, this.height);
      const near = cells.filter(([cx, cy]) => ok[cy * this.width + cx]);
      if (near.length) pick = near;
      else if (this.turn - this.nextItemTurn < 3) return false;
    }
    const [x, y] = pick[Math.floor(this.rng() * pick.length)];
    let kind = forced;
    if (!kind) {
      const total = pool.weights.reduce((sum, w) => sum + w, 0);
      let roll = this.rng() * total;
      kind = pool.kinds[pool.kinds.length - 1];
      for (let i = 0; i < pool.kinds.length; i += 1) {
        if (roll < pool.weights[i]) { kind = pool.kinds[i]; break; }
        roll -= pool.weights[i];
      }
    }
    this.firstItemDone = true;
    this.item = { x, y, kind, born: this.turn, expires: this.turn + ITEMS.life };
    return true;
  }

  itemGap() {
    return ITEMS.gapMin + Math.floor(this.rng() * (ITEMS.gapMax - ITEMS.gapMin + 1));
  }

  // 번개: 내게서 가장 가까운 큐브로, 그다음엔 직전 큐브에서 boltRange 안의 가장 가까운 큐브로 이어진다
  bolt() {
    const rings = [];
    let fromX = this.playerX;
    let fromY = this.playerY;
    const left = [...this.obstacles];
    for (let jump = 0; jump < ITEMS.boltJumps && left.length; jump += 1) {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < left.length; i += 1) {
        const d = Math.hypot(left[i].x - fromX, left[i].y - fromY);
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best < 0 || (jump > 0 && bestD > ITEMS.boltRange)) break;
      const target = left.splice(best, 1)[0];
      rings.push([target]);
      fromX = target.x; fromY = target.y;
    }
    this.shatter(rings.flat());
    return rings;
  }

  // 내 옆 8칸에 있는 큐브 수
  adjacentCount() {
    let n = 0;
    for (const o of this.obstacles) {
      if (Math.max(Math.abs(o.x - this.playerX), Math.abs(o.y - this.playerY)) === 1) n += 1;
    }
    return n;
  }

  // 연쇄 깨기: 내 옆 큐브부터, 깨진 큐브에 붙은(8칸) 큐브를 차례로 깬다. 고리(차례)별로 돌려준다
  burst(radius = 1) {
    const rings = [];
    const gone = new Set();
    let ring = this.obstacles.filter((o) => Math.max(Math.abs(o.x - this.playerX), Math.abs(o.y - this.playerY)) <= radius);
    while (ring.length) {
      for (const o of ring) gone.add(o);
      rings.push(ring);
      const next = [];
      for (const o of this.obstacles) {
        if (gone.has(o) || next.includes(o)) continue;
        if (ring.some((b) => Math.max(Math.abs(b.x - o.x), Math.abs(b.y - o.y)) <= 1)) next.push(o);
      }
      ring = next;
    }
    this.shatter([...gone]);
    return rings;
  }

  // 광고 보고 이어하기: 부딪힌 자리 둘레(5×5)의 장애물을 치우고 판을 다시 연다. 턴 수는 그대로다
  revive(radius = 2) {
    if (!this.over) return 0;
    const before = this.obstacles.length;
    this.obstacles = this.obstacles.filter((obstacle) =>
      Math.max(Math.abs(obstacle.x - this.playerX), Math.abs(obstacle.y - this.playerY)) > radius);
    this.over = false;
    return before - this.obstacles.length;
  }

  snapshot() {
    return {
      width: this.width,
      height: this.height,
      turn: this.turn,
      playerX: this.playerX,
      playerY: this.playerY,
      over: this.over,
      charge: this.charge,
      broken: this.broken,
      smash: this.smash,
      nextItemTurn: this.nextItemTurn,
      item: this.item ? { ...this.item } : null,
      firstItemDone: this.firstItemDone,
      bombs: this.bombs.map((bomb) => ({ x: bomb.x, y: bomb.y, fuse: bomb.fuse })),
      ball: this.ball ? { x: this.ball.x, y: this.ball.y, dx: this.ball.dx, dy: this.ball.dy, left: this.ball.left } : null,
      freeze: this.freeze,
      shield: this.shield,
      tornado: this.tornado ? { x: this.tornado.x, y: this.tornado.y, left: this.tornado.left } : null,
      saw: this.saw,
      clone: this.clone ? { x: this.clone.x, y: this.clone.y, left: this.clone.left } : null,
      domino: this.domino,
      gold: this.gold,
      obstacles: this.obstacles.map((obstacle) => ({
        x: obstacle.x,
        y: obstacle.y,
        dx: obstacle.dx,
        dy: obstacle.dy,
        bornTurn: obstacle.bornTurn ?? 0
      }))
    };
  }

  static fromSnapshot(snapshot, { rng = Math.random, tuning = SPAWN } = {}) {
    if (!snapshot || typeof snapshot !== 'object') throw new Error('Invalid snapshot');
    const { width, height } = snapshot;
    if (!Number.isInteger(width) || width < 4 || width > 40) throw new Error('Invalid width');
    if (!Number.isInteger(height) || height < 4 || height > 40) throw new Error('Invalid height');
    if (!Number.isInteger(snapshot.turn) || snapshot.turn < 0 || snapshot.turn > 1000000) {
      throw new Error('Invalid turn');
    }
    if (!Number.isInteger(snapshot.playerX) || !Number.isInteger(snapshot.playerY)) {
      throw new Error('Invalid player');
    }
    if (snapshot.playerX < 0 || snapshot.playerX >= width) throw new Error('Invalid player x');
    if (snapshot.playerY < 0 || snapshot.playerY >= height) throw new Error('Invalid player y');
    if (snapshot.over !== false) throw new Error('A saved run cannot be over');
    if (!Array.isArray(snapshot.obstacles) || snapshot.obstacles.length > 400) {
      throw new Error('Invalid obstacles');
    }
    const sim = new DodgeSim(width, height, rng, tuning);
    sim.turn = snapshot.turn;
    sim.playerX = snapshot.playerX;
    sim.playerY = snapshot.playerY;
    // 스치기 게이지·깬 수(없던 예전 저장은 0)
    if (snapshot.charge !== undefined) {
      if (!Number.isInteger(snapshot.charge) || snapshot.charge < 0 || snapshot.charge >= CHARGE.max) throw new Error('Invalid charge');
      sim.charge = snapshot.charge;
    }
    if (snapshot.smash !== undefined) {
      if (!Number.isInteger(snapshot.smash) || snapshot.smash < 0 || snapshot.smash > ITEMS.smashTurns) throw new Error('Invalid smash');
      sim.smash = snapshot.smash;
    }
    if (snapshot.nextItemTurn !== undefined) {
      if (!Number.isInteger(snapshot.nextItemTurn) || snapshot.nextItemTurn < 0 || snapshot.nextItemTurn > 2000000) throw new Error('Invalid next item');
      sim.nextItemTurn = snapshot.nextItemTurn;
    }
    if (snapshot.item !== undefined && snapshot.item !== null) {
      const it = snapshot.item;
      if (!it || typeof it !== 'object' || !ITEMS.kinds.includes(it.kind)) throw new Error('Invalid item');
      if (![it.x, it.y, it.born, it.expires].every(Number.isInteger)) throw new Error('Invalid item value');
      if (it.x < 0 || it.x >= width || it.y < 0 || it.y >= height) throw new Error('Item out of bounds');
      sim.item = { x: it.x, y: it.y, kind: it.kind, born: it.born, expires: it.expires };
    }
    // 폭탄·공·얼음·방패·첫 아이템 표시(없던 예전 저장은 기본값)
    const inside = (x, y) => x >= 0 && x < width && y >= 0 && y < height;
    if (snapshot.firstItemDone !== undefined) {
      if (typeof snapshot.firstItemDone !== 'boolean') throw new Error('Invalid first item flag');
      sim.firstItemDone = snapshot.firstItemDone;
    }
    if (snapshot.bombs !== undefined) {
      if (!Array.isArray(snapshot.bombs) || snapshot.bombs.length > ITEMS.bombMax) throw new Error('Invalid bombs');
      sim.bombs = snapshot.bombs.map((bomb) => {
        if (!bomb || typeof bomb !== 'object' || ![bomb.x, bomb.y, bomb.fuse].every(Number.isInteger)) throw new Error('Invalid bomb');
        if (!inside(bomb.x, bomb.y)) throw new Error('Bomb out of bounds');
        if (bomb.fuse < 1 || bomb.fuse > ITEMS.bombFuse) throw new Error('Invalid bomb fuse');
        return { x: bomb.x, y: bomb.y, fuse: bomb.fuse };
      });
    }
    if (snapshot.ball !== undefined && snapshot.ball !== null) {
      const b = snapshot.ball;
      if (!b || typeof b !== 'object' || ![b.x, b.y, b.dx, b.dy, b.left].every(Number.isInteger)) throw new Error('Invalid ball');
      if (!inside(b.x, b.y)) throw new Error('Ball out of bounds');
      if (Math.abs(b.dx) !== 1 || Math.abs(b.dy) !== 1) throw new Error('Invalid ball direction');
      if (b.left < 1 || b.left > ITEMS.ballSteps) throw new Error('Invalid ball steps');
      sim.ball = { x: b.x, y: b.y, dx: b.dx, dy: b.dy, left: b.left };
    }
    if (snapshot.freeze !== undefined) {
      // 예전 저장(얼음 4턴)도 받아 지금 길이로 줄인다
      if (!Number.isInteger(snapshot.freeze) || snapshot.freeze < 0 || snapshot.freeze > 4) throw new Error('Invalid freeze');
      sim.freeze = Math.min(snapshot.freeze, ITEMS.freezeTurns);
    }
    if (snapshot.shield !== undefined) {
      if (typeof snapshot.shield !== 'boolean') throw new Error('Invalid shield');
      sim.shield = snapshot.shield;
    }
    // 회오리·톱날·분신·도미노·황금(없던 예전 저장은 기본값)
    const walker = (w, max, name) => {
      if (!w || typeof w !== 'object' || ![w.x, w.y, w.left].every(Number.isInteger)) throw new Error(`Invalid ${name}`);
      if (!inside(w.x, w.y)) throw new Error(`${name} out of bounds`);
      if (w.left < 1 || w.left > max) throw new Error(`Invalid ${name} steps`);
      return { x: w.x, y: w.y, left: w.left };
    };
    const turns = (value, max, name) => {
      if (!Number.isInteger(value) || value < 0 || value > max) throw new Error(`Invalid ${name}`);
      return value;
    };
    if (snapshot.tornado !== undefined && snapshot.tornado !== null) sim.tornado = walker(snapshot.tornado, ITEMS.tornadoSteps, 'tornado');
    if (snapshot.clone !== undefined && snapshot.clone !== null) sim.clone = walker(snapshot.clone, ITEMS.cloneTurns, 'clone');
    if (snapshot.saw !== undefined) sim.saw = turns(snapshot.saw, ITEMS.sawTurns, 'saw');
    if (snapshot.domino !== undefined) sim.domino = turns(snapshot.domino, ITEMS.dominoTurns, 'domino');
    if (snapshot.gold !== undefined) sim.gold = turns(snapshot.gold, ITEMS.goldTurns, 'gold');
    if (snapshot.broken !== undefined) {
      if (!Number.isInteger(snapshot.broken) || snapshot.broken < 0 || snapshot.broken > 10000000) throw new Error('Invalid broken');
      sim.broken = snapshot.broken;
    }
    sim.obstacles = snapshot.obstacles.map((obstacle) => {
      if (!obstacle || typeof obstacle !== 'object') throw new Error('Invalid obstacle');
      const { x, y, dx, dy } = obstacle;
      if (![x, y, dx, dy].every(Number.isInteger)) throw new Error('Invalid obstacle value');
      if (x < 0 || x >= width || y < 0 || y >= height) throw new Error('Obstacle out of bounds');
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) {
        throw new Error('Invalid obstacle direction');
      }
      const bornTurn = Number.isInteger(obstacle.bornTurn) ? obstacle.bornTurn : 0;
      return { x, y, dx, dy, bornTurn };
    });
    return sim;
  }
}

export function createSeededRng(seed) {
  let value = seed >>> 0;
  return function next() {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
