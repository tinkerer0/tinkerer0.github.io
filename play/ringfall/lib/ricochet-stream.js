// M 전용 연속 세계. 실제 플레이·겨냥선이 수축, 충돌, 보충을 같은 고정 스텝으로 계산한다.
export const DT = 1 / 60, BALL_R = 6, RING_PTS = 1, WARN_ROOM = 80, DEATH_ROOM = 44;
export const SLOW = 0.18, GUIDE_STEPS = 180, GUIDE_HITS = 3, GUIDE_BREAKS = 18;
// 콤보: COMBO_T(물리 시간) 안에 다음 고리를 깨면 이어지고, 넘기면 끊긴다. 슬로우 중에는 그만큼 천천히 흐른다.
export const COMBO_T = 1.5;
// 관통: 콤보를 끊지 않고 고리를 PIERCE_NEED개 깨면 그 순간 가던 방향 그대로 틈과 상관없이 벽을 연달아 뚫기 시작한다.
// 누를 필요가 없다. 뚫는 동안에도 꺾을 수 있다.
// 터질 때마다 5겹씩 길어진다(40→60). 관통으로 깬 고리는 다음 관통에 세지 않는다. 콤보가 끊기면 모은 것도 0으로 돌아간다.
// 뚫는 동안 공은 PIERCE_SPEED로 천천히 나아가고 벽이 PIERCE_RUSH로 공 쪽에 쏟아져 들어온다.
// 둘을 고정해서 초당 약 30겹으로 고르게, 40겹이면 1.3초쯤 60겹이면 2초쯤 이어서 깨진다.
export const PIERCE_NEED = 60, PIERCE_SPEED = 300, PIERCE_RUSH = 600;
export const pierceCount = used => Math.min(60, 40 + 5 * used);
// 점수(2026-11-14): 깬 겹마다 10점 × 콤보 배수. 콤보 10마다 배수가 1씩 올라 ×10까지 간다. 관통으로 깬 겹은 두 배.
export const comboMult = chain => Math.min(10, 1 + Math.floor(Math.max(0, chain) / 10));
export const wallPoints = (chain, pierced) => 10 * comboMult(chain) * (pierced ? 2 : 1);
const MAXA = 0.87;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const speedFor = r => 285 + 1.4 * r;
export const wallCount = broken => 36 + 12 * [108, 300].filter(n => broken >= n).length;

// 첫 통로에서 조작을 익힌 뒤, 길게 쏟아짐·커지는 반사 연쇄·짧은 연속 조작을 섞는다.
const INTRO = [[12, 'flow'], [12, 'bank'], [3, 'control'], [3, 'control'], [3, 'control']];
const RHYTHMS = [
  [[18,'flow'], [9,'bank'], [3,'control'], [2,'control'], [12,'flow'], [7,'bank']],
  [[5,'flow'], [6,'bank'], [8,'bank'], [16,'bank'], [3,'control'], [10,'flow']],
  [[8,'flow'], [2,'control'], [3,'control'], [2,'control'], [20,'flow'], [10,'bank']],
  [[10,'flow'], [5,'bank'], [2,'control'], [13,'flow'], [3,'control'], [8,'flow']],
  [[4,'flow'], [4,'bank'], [4,'bank'], [4,'bank'], [3,'control'], [17,'flow']],
  [[14,'flow'], [2,'control'], [12,'flow'], [3,'control'], [2,'control'], [8,'bank']],
];
const hash = n => { n = Math.imul(n ^ n >>> 16, 0x45d9f3b); n = Math.imul(n ^ n >>> 16, 0x45d9f3b); return (n ^ n >>> 16) >>> 0; };
function rhythmOrder(seed, deck) {
  const order = [0, 1, 2, 3, 4, 5];
  for (let i = 5; i > 0; i--) { const j = hash(seed + deck * 7919 + i * 131) % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}
// 묶음 안에서 틈이 놓이는 모양. 전에는 모든 묶음이 한 줄로 뚫린 곧은 통로뿐이었다(2026-11-12에 늘림).
//   line 곧은 통로 · spiral 한쪽으로 휘는 통로 · weave 좌우로 엇갈리는 통로 · steps 몇 겹마다 꺾이는 계단
// 틈은 뒤로 갈수록 넓어지므로(겹마다 반폭 +0.05) 어긋남을 그 안에 두어, 첫 틈으로 곧게 쏜 공이 막히지는 않는다.
const SHAPES = ['line', 'line', 'spiral', 'spiral', 'weave', 'weave', 'steps', 'steps', 'line', 'spiral'];
// 틈 넓이 모양(2026-11-14에 늘림). 전에는 모든 묶음이 바깥으로 갈수록 넓어지기만 했다.
//   fan 바깥으로 넓어짐 · funnel 바깥으로 좁아짐 · even 고르게 · pulse 넓고 좁음이 번갈아
// fan이 아닌 묶음은 곧은 통로(line)만 쓴다. 공은 가운데에서 곧게 나가지 않아 바깥으로 갈수록 각도가 밀리는데,
// 좁아지는 틈에 엇갈림(weave)까지 겹치면 계속 막혀 콤보를 잇기 어려웠다(2026-11-14 사용자 "연속으로 아예 못 깨게",
// 한 번만 겨누는 시뮬레이션에서 funnel+weave는 콤보 끊김 16%·한 겹에 0.61초, fan은 0%·0.05초).
const GAPS = ['fan', 'fan', 'funnel', 'funnel', 'even', 'pulse'];
export function shapeOf(group, seed, mode) {
  if (group < INTRO.length || mode === 'control') return { shape: 'line', dir: 1, gapStep: 16, gap: 'fan' };
  const h = hash(seed * 31 + group * 977), gap = GAPS[(h >>> 12) % GAPS.length];
  let shape = SHAPES[h % SHAPES.length];
  if (gap !== 'fan') shape = 'line';
  return { shape, dir: h & 16 ? 1 : -1, gapStep: (h >>> 8) % 10 < 3 ? 21 : 16, gap }; // 열에 셋은 겹 사이가 넓다
}
export function gapWidth(gap, mode, slot) {
  if (mode === 'control') return .74 + slot * .1;
  switch (gap) {
    case 'funnel': return Math.max(.6, 1.25 - slot * .06);
    case 'even': return .85;
    case 'pulse': return slot % 2 ? .62 : 1.15;
    default: return .6 + Math.min(.9, slot * .1);
  }
}
export function gapOffset(shape, dir, slot) {
  switch (shape) {
    case 'spiral': return dir * Math.min(.6, .045 * slot);
    case 'weave': return slot ? dir * (slot % 2 ? 1 : -1) * Math.min(.2, .08 + .012 * slot) : 0;
    case 'steps': return dir * Math.min(.6, .17 * Math.floor(slot / 4));
    default: return 0;
  }
}
// intro: 첫 판(조작을 익히는 판)만 익힘 구간 다섯 묶음을 모두 거친다. 그 뒤 판은 첫 통로 다음에 바로 섞인 구간으로 간다.
export function section(group, seed = 7, intro = true) {
  if (!intro && group >= 1) group += INTRO.length - 1;
  if (group < INTRO.length) {
    const [count, mode] = INTRO[group];
    return { count, mode, turn: group === 1 ? Math.PI : [0, 0, 1.42, -1.76, 1.58][group], controlStep: Math.max(0, group - 1), rhythm: -1 };
  }
  const episode = Math.floor((group - INTRO.length) / 6), slot = (group - INTRO.length) % 6;
  const deck = Math.floor(episode / 6), order = rhythmOrder(seed, deck);
  // 섞은 여섯 묶음을 모두 쓰되 묶음 경계에서도 같은 리듬이 연속되지 않는다.
  if (deck && order[0] === rhythmOrder(seed, deck - 1)[5]) [order[0], order[1]] = [order[1], order[0]];
  const rhythm = order[episode % 6], pattern = RHYTHMS[rhythm], [base, mode] = pattern[slot];
  const noise = hash(seed + group * 193), side = hash(seed + episode * 313) & 1 ? 1 : -1;
  const count = mode === 'control' ? base : Math.max(3, base + noise % 5 - 2);
  const turn = mode === 'bank' ? Math.PI : side * (slot % 2 ? -1 : 1) *
    (mode === 'control' ? 1.3 + (noise % 71) / 100 : 1.7 + (noise % 61) / 100);
  let controlStep = 0;
  if (mode === 'control') for (let i = slot; i >= 0 && pattern[i][1] === 'control'; i--) controlStep++;
  return { count, mode, turn, controlStep, rhythm };
}

export function appendWalls(w, spawned) {
  while (w.rings.length < wallCount(w.broken)) {
    const gen = w.generator, part = section(gen.group, w.seed, w.intro !== false), prev = w.rings.at(-1);
    const look = shapeOf(gen.group + (w.intro === false && gen.group >= 1 ? INTRO.length - 1 : 0), w.seed, part.mode);
    if (gen.slot === 0) {
      gen.ang = gen.group === 0 ? -Math.PI / 2 : wrap(gen.ang + part.turn);
      if (part.mode !== 'bank') {
        gen.cx = gen.group === 0 ? 0 : 16 * Math.sin(gen.group * 2.4);
        gen.cy = gen.group === 0 ? 0 : 16 * Math.cos(gen.group * 2.4);
      }
    }
    const distance = prev ? Math.hypot(gen.cx - prev.cx, gen.cy - prev.cy) : 0;
    const r = prev ? prev.r + (gen.slot === 0 ? 72 + distance : look.gapStep) : 94;
    // 첫 틈을 통과하면 통로 뒤쪽은 부채꼴로 넓어진다. 긴 묶음 중간마다 다시 조준하게 만들지 않는다.
    const baseGap = gapWidth(look.gap, part.mode, gen.slot);
    const g = { id: w.nextId++, cx: gen.cx, cy: gen.cy, r, ang: wrap(gen.ang + gapOffset(look.shape, look.dir, gen.slot)), w: 0, shape: look.shape, gap: look.gap,
      baseGap, gapW: Math.max(baseGap, 48 / r), group: gen.group, slot: gen.slot,
      count: part.count, mode: part.mode, controlStep: part.controlStep, rhythm: part.rhythm,
      bank: part.mode === 'control' || (part.mode === 'bank' && gen.slot === 0) };
    w.rings.push(g); spawned?.(g);
    if (++gen.slot === part.count) { gen.group++; gen.slot = 0; }
  }
}

export function createWorld(seed = 7, intro = true) {
  const w = { seed, intro, rings: [], balls: [], T: 0, tick: 0, broken: 0, nextId: 0, over: false,
    generator: { group: 0, slot: 0, ang: 0, cx: 0, cy: 0 } };
  appendWalls(w); return w;
}

export function newBall(w, th) {
  const g = w.rings[0], speed = speedFor(g.r);
  return { x: g.cx, y: g.cy + g.r * .5, vx: Math.cos(th) * speed, vy: Math.sin(th) * speed,
    hits: 0, turnHits: 0, dry: 0, redirects: 0, broke: 0, chain: 0, lastBreak: -99, pts: 0, live: true,
    charge: 0, pierce: 0, pierces: 0 };
}

export function redirectBall(w, th) {
  const b = w.balls.find(b => b.live);
  if (w.over || !b || !Number.isFinite(th)) return false;
  const speed = b.pierce > 0 ? PIERCE_SPEED : speedFor(w.rings[0].r);
  b.vx = Math.cos(th) * speed; b.vy = Math.sin(th) * speed;
  b.dry = 0; b.turnHits = 0; b.redirects++; return true;
}

// 넓은 방은 빠르게 들어오고, 좁아진 뒤에도 멈추지 않는다. 파괴해서 새 공간을 얻어야 산다.
// 깬 겹 수가 늘수록 같은 방도 더 빨리 조여 온다(상한 없음). 오래 버틸수록 급해져서 판이 끝난다.
// 직선 항은 400이면 판을 확 줄여서(잘하는 조작이 3~4분) 2026-11-12에 1500으로 늦췄다.
// 제곱 항(2026-11-20): 익숙해지면 50만~70만 점까지 쉽게 가서(사용자) 뒤로 갈수록 더 가파르게 했다.
// 1000겹까지는 거의 그대로(+11%), 3000겹 +33%, 4000겹 +48%. 자동 조작 시뮬레이션에서 10° 오차 조작의 끝 점수 64만→44만.
export const RAMP_N = 1500, RAMP_Q = 3000;
export const pressure = broken => 1 + broken / RAMP_N + (broken / RAMP_Q) ** 2;
export const shrinkSpeed = w => Math.max(6, 18 + (w.rings[0].r - WARN_ROOM) * 1.6) * pressure(w.broken);
const shrinkNow = (w, b) => (b.pierce > 0 ? PIERCE_RUSH : shrinkSpeed(w));

// 수축하는 벽이 공을 따라잡아도 안쪽 법선을 쓰고 공을 벽 안으로 밀어낸다.
function contact(b, g) {
  const x = b.x - g.cx, y = b.y - g.cy, d = Math.hypot(x, y) || 1e-9;
  const a = Math.atan2(y, x), hg = g.gapW / 2;
  if (g.full || Math.abs(wrap(a - g.ang)) > hg) {
    if (d < g.r - BALL_R) return null;
    const ux = x / d, uy = y / d;
    b.x = g.cx + ux * (g.r - BALL_R); b.y = g.cy + uy * (g.r - BALL_R);
    return { nx: -ux, ny: -uy, hx: g.cx + ux * g.r, hy: g.cy + uy * g.r, ux, uy };
  }
  for (const a of [g.ang - hg, g.ang + hg]) {
    const ux = Math.cos(a), uy = Math.sin(a), ex = g.cx + ux * g.r, ey = g.cy + uy * g.r;
    const dx = b.x - ex, dy = b.y - ey, dd = Math.hypot(dx, dy);
    if (dd < BALL_R) {
      const nx = dd > 1e-9 ? dx / dd : -ux, ny = dd > 1e-9 ? dy / dd : -uy;
      b.x = ex + nx * BALL_R; b.y = ey + ny * BALL_R;
      return { nx, ny, hx: ex, hy: ey, ux, uy };
    }
  }
  return null;
}

function reflect(b, g, c, vn) {
  b.vx += 2 * vn * c.nx; b.vy += 2 * vn * c.ny;
  let speed = Math.hypot(b.vx, b.vy) || 1;
  if ((b.vx * c.nx + b.vy * c.ny) / speed < Math.cos(MAXA)) {
    const sign = Math.sign(-b.vx * c.ny + b.vy * c.nx) || 1;
    b.vx = c.nx * Math.cos(MAXA) - c.ny * sign * Math.sin(MAXA);
    b.vy = c.ny * Math.cos(MAXA) + c.nx * sign * Math.sin(MAXA); speed = 1;
  }
  const target = speedFor(g.r); b.vx *= target / speed; b.vy *= target / speed;
}

export function stepWorld(w, fx = null) {
  if (w.over) return;
  const b = w.balls.find(b => b.live);
  if (b) {
    // 공과 벽의 상대 이동을 작은 스텝으로 나눠 빠른 수축에서도 관통을 막는다.
    const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) + shrinkNow(w, b)) * DT / (BALL_R * .35)));
    const h = DT / n;
    for (let i = 1; i <= n; i++) {
      const dr = Math.min(Math.max(0, w.rings[0].r - DEATH_ROOM), shrinkNow(w, b) * h);
      for (const g of w.rings) { g.r -= dr; g.gapW = Math.max(g.baseGap, 48 / g.r); }
      b.x += b.vx * h; b.y += b.vy * h;
      // 관통 중에는 벽에 닿지 않고 반지름을 넘는 순간 그 고리를 깬다.
      const g = w.rings[0], piercing = b.pierce > 0, c = piercing ? null : contact(b, g);
      if (c) {
        const vn = -((b.vx + dr / h * c.ux) * c.nx + (b.vy + dr / h * c.uy) * c.ny);
        if (vn > 1e-7) {
          reflect(b, g, c, vn); b.hits++; b.turnHits++; b.dry++;
          fx?.bounce?.(b, g, c, vn, { dt: h * i });
        }
      }
      if ((piercing || !g.full) && Math.hypot(b.x - g.cx, b.y - g.cy) >= g.r - 1e-8) {
        w.rings.shift(); w.broken++; b.broke++; b.dry = 0;
        const kept = w.T + i * h - b.lastBreak < COMBO_T;
        b.chain = kept ? b.chain + 1 : 1;
        if (!kept) b.charge = 0; // 콤보가 끊겼다: 관통 게이지도 처음부터.
        b.lastBreak = w.T + i * h;
        const mult = Math.min(12, b.chain) * (1 + Math.min(3, b.turnHits)) * (piercing ? 2 : 1);
        b.pts += wallPoints(b.chain, piercing); // 점수: 10 × 콤보 배수, 관통 겹은 두 배. mult는 소리·흔들림 세기에만 쓴다.
        appendWalls(w, fx?.spawn);
        if (piercing) {
          if (--b.pierce === 0) { // 관통이 끝나면 원래 속도로 돌아간다.
            const speed = Math.hypot(b.vx, b.vy) || 1, target = speedFor(w.rings[0].r);
            b.vx *= target / speed; b.vy *= target / speed;
          }
        } else if (++b.charge >= PIERCE_NEED) { // 다 찼다: 가던 방향으로 곧바로 뚫는다.
          b.charge = 0; b.pierce = pierceCount(b.pierces++);
          const speed = Math.hypot(b.vx, b.vy) || 1;
          b.vx *= PIERCE_SPEED / speed; b.vy *= PIERCE_SPEED / speed;
          fx?.armed?.(b);
        }
        fx?.shatter?.(g, b, Math.atan2(b.y - g.cy, b.x - g.cx), mult, piercing);
        if (g.slot === g.count - 1) fx?.section?.(g, b);
      }
      // 같은 스텝에서 틈을 통과했다면 새 고리의 여유를 인정한다. 예상 경로에도 동일하게 적용한다.
      // 뚫고 나가는 중인 공은 눌려 죽지 않는다(곧 그 벽을 넘는다).
      if (b.pierce === 0 && w.rings[0].r <= DEATH_ROOM + 1e-8) {
        w.over = true; b.live = false;
        fx?.crush?.(b, w.rings[0]);
        break;
      }
    }
  }
  w.T += DT; w.tick++;
}

// 이어하기: 끝난 판을 되살린다. 벽 전체를 같은 간격으로 물려 방을 처음 크기로 넓히고, 공은 다시 쏠 때까지 없다.
// 깬 겹 수(=조이는 속도)는 그대로다.
export function reviveWorld(w, room = 94) {
  const d = room - w.rings[0].r;
  for (const g of w.rings) { g.r += d; g.gapW = Math.max(g.baseGap, 48 / g.r); }
  w.over = false; w.balls = [];
}

export function cloneWorld(w) {
  return { ...w, generator: { ...w.generator }, rings: w.rings.map(g => ({ ...g, hits: undefined })),
    balls: w.balls.filter(b => b.live).map(({ trail, ...b }) => ({ ...b })) };
}

// 사람의 방향은 보정하지 않는다. 시작 화면·자동 시연만 현재 틈으로 겨눈다.
export function aimForGap(w) {
  const g = w.rings[0], b = w.balls.find(b => b.live) || newBall(w, 0);
  const speed = speedFor(g.r);
  const pivot = WARN_ROOM - (18 - 6) / 1.6, base = WARN_ROOM - 18 / 1.6;
  const cross = g.r > pivot ? Math.log((g.r - base) / (pivot - base)) / 1.6 : 0;
  const at = t => Math.max(DEATH_ROOM, t < cross ? base + (g.r - base) * Math.exp(-1.6 * t) : Math.min(g.r, pivot) - 6 * (t - cross));
  let lo = 0, hi = 4;
  for (let i = 0; i < 18; i++) {
    const t = (lo + hi) / 2, r = at(t);
    if (Math.hypot(g.cx + Math.cos(g.ang) * r - b.x, g.cy + Math.sin(g.ang) * r - b.y) > speed * t) lo = t;
    else hi = t;
  }
  const r = at((lo + hi) / 2);
  return Math.atan2(g.cy + Math.sin(g.ang) * r - b.y, g.cx + Math.cos(g.ang) * r - b.x);
}

export function preview(w0, th, resume = false) {
  if (w0.over) return null;
  const w = cloneWorld(w0);
  if (resume) { if (!redirectBall(w, th)) return null; }
  else w.balls = [newBall(w, th)];
  const b = w.balls[0], before = b.broke, hits = b.hits;
  const points = [{ x: b.x, y: b.y, kind: 'start' }];
  const fx = { bounce: bb => points.push({ x: bb.x, y: bb.y, kind: 'bounce' }),
    shatter: (g, bb) => points.push({ x: bb.x, y: bb.y, kind: 'gap' }) };
  let steps = 0;
  // 관통 한 발은 끝까지 보여 준다.
  while (!w.over && steps < (b.pierce > 0 ? 2 * GUIDE_STEPS : GUIDE_STEPS) && b.hits - hits < GUIDE_HITS && (b.pierce > 0 || b.broke - before < GUIDE_BREAKS)) { stepWorld(w, fx); steps++; }
  points.push({ x: b.x, y: b.y, kind: 'end' });
  return { points, broke: b.broke, added: b.broke - before, hits: b.hits, pts: b.pts, steps, over: w.over };
}
