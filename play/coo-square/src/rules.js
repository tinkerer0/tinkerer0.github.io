// Coo Square — one timed round on a map (no DOM).
// The pigeons you own are summoned onto the map and collect crumbs on their own.
// Each type has its own visible ability (swift: gets to the bread first, gulper:
// every 10th peck swallows a patch, bully: chases rivals off, herald: coos helpers in,
// hen: lays eggs that hatch helpers, golden: turns crumbs gold). Owning 10/25 of a type
// adds a trait (meta.js MILESTONES). Since 0.3 the ability kinds are rare pigeons that visit
// now and then and join the flock when tapped (catchVisitor); their level sets the strength. Bread kinds bought in the shop add new tosses, and
// each map has its own event (park ducks, market stall seeds, station train).
// Rival pigeons go for the same crumbs. When the time runs out the round ends;
// crumbs eaten × map value (gold ×5 / ×10) are banked for the shop.

import { PIGEON_TYPES, roundStats, lvRate, TIERS, decorFor } from './meta.js';

export const VERSION = '1.0.0';

export const TUNE = {
  hudTop: 74, // walkable area starts below the HUD
  trainBelow: 26, // nobody stands closer than this below a passing train's track (sprite bottom +10, a pigeon's height +16)
  trainClear: 34, // pigeons above train.y + this get out of the train's way (platform edge)
  guestLife: 45, // s a called guest stays in endless play
  chickLife: 60, // s a chick stays in endless play
  stuckTime: 1.2, // s with hardly any progress toward a goal before a bird hops over what blocks it
  visitFirst: 14, // s before the first rare visit of a save that has caught none
  visitMin: 40, // s between rare visits…
  visitMax: 70,
  visitStay: 24, // s a rare visitor stays before it flies off
  pouterEvery: 5, // pecks between a pouter's gulps (fewer with its level)
  solidPad: 2.5, // pigeon half-width added to block ellipses when walking
  trainWarn: 70, // …once its front is this close
  spookTime: 0.55,
  margin: 14,
  landTime: 0.7, // bread toss flight time
  summonSpan: 1.6, // owned pigeons drop in over this many seconds
  maxCrumbs: 700,
  // half the bread on the ground, each crumb worth twice (2026-12-13: with 25 pigeons the bread
  // carpeted the square): every pile and trail drops crumbScale × the crumbs, each worth 1 / crumbScale
  crumbScale: 0.5,
  // each crumb is worth crumbWorth (not 1 / crumbScale): with half the crumbs the 25 pigeons eat all of
  // them, so full value made the whole game twice as fast (probe 2026-12-13)
  crumbWorth: 1.2,
  crumbCap: 2400, // bread on the ground never passes this (drawing every crumb each frame is what slows a big late game)
  feederEvery: 2.6, // each bought feeder throws this often…
  feederShare: 0.6, // …this share of a normal toss
  idleWalk: 0.35, // idle pigeons stroll at this fraction of their speed
  patchCells: 2.6, // a pigeon eats bread within this many home cells of its home
  patchMin: 110,
  rival: { speed: 52, eatTime: 0.6, bite: 1, eatRadius: 6 },
  duck: { speed: 40, eatTime: 0.35, bite: 2, eatRadius: 10 },
  rivalRespawn: 5,
  duckShare: 1 / 3, // ducks per map 'rivals' (a duck eats about three pigeons' worth)
  // a cat now and then: creeps up on the flock, leaps, and the pigeons near it fly off; a tap
  // sends it running. A dog: zoomies — dashes straight through the flock, the pigeons along its
  // path take off and come back; pants a moment, runs through again; a tap sends it off.
  cat: { first: [35, 55], every: [45, 80], walk: 46, stalk: 15, near: 75, leapAt: 28, pounceR: 70, rest: 2.2, pounces: 3 },
  dog: { first: [55, 85], every: [55, 100], walk: 55, run: 150, near: 110, lane: 24, past: 90, pant: 1.6, runs: 3 },
  critterRun: 230,
  critterLife: 70,
  gulpEvery: 10,
  gulp: { r: 40, cap: 15 },
  bigGulp: { r: 60, cap: 25 },
  shooRange: 60,
  callEvery: 9,
  callN: 3,
  maxGuests: 40,
  eggEvery: 10,
  hatchTime: 3,
  maxChicks: 30,
  gildEvery: 5,
  gildR: 30,
  gold: 5,
  gold10: 10,
  stallEvery: 6,
  trainEvery: 12,
  // maps 5–8: beach waves leave a line of bread on the shore, a sled spills bread across the
  // snow, a popped balloon rains popcorn, a night stall shakes out crumbs
  waveEvery: 8,
  sledEvery: 10,
  sledSpeed: 150,
  balloonEvery: 9,
  balloonRise: 1.1,
  lanternEvery: 6.5,
  trainSpeed: 210,
};

const HELPERS = {
  guest: { speed: 70, eatTime: 0.55, eatRadius: 7, bite: 1, credit: 'herald' },
  chick: { speed: 56, eatTime: 0.6, eatRadius: 6, bite: 1, credit: 'hen' },
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// the walkable / bread area: the visible part of the map (set by the camera in endless play),
// else the whole w × h below the HUD
export function area(g) {
  if (g.view) return { x0: g.view.x0, x1: g.view.x1, y0: Math.max(g.view.y0, g.walkTop ?? -Infinity), y1: g.view.y1 };
  return { x0: TUNE.margin, x1: g.w - TUNE.margin, y0: Math.max(TUNE.hudTop + TUNE.margin, g.walkTop ?? 0), y1: g.h - TUNE.margin };
}
const areaSize = (a) => Math.max(1, (a.x1 - a.x0) * (a.y1 - a.y0));
// bread and rivals grow with the area in use (1 at the first view)
function areaMul(g) {
  return g.baseArea ? areaSize(area(g)) / g.baseArea : 1;
}

function rnd(g, a, b) {
  return a + (b - a) * g.rand();
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// gaps: bands of map y nobody walks on and no bread lands on (the station's track beds); the
// ground between them is a zone: pigeons walk inside their zone and fly to another
const inGap = (g, y, pad = 0) => g.gaps.find(([y0, y1]) => y > y0 - pad && y < y1 + pad) || null;
const zoneOf = (g, y) => g.gaps.reduce((n, [, y1]) => n + (y >= y1 ? 1 : 0), 0);
// y moved out of a gap: to the side of `toward` (a y in the zone it belongs to), else the nearer side
function offGap(g, y, toward = y) {
  const gp = inGap(g, y);
  if (!gp) return y;
  const side = toward <= gp[0] ? -1 : toward >= gp[1] ? 1 : y - gp[0] < gp[1] - y ? -1 : 1;
  return side < 0 ? gp[0] : gp[1];
}
// a y spread evenly over the open ground of [y0, y1] (gaps skipped): t in 0..1
function groundY(g, y0, y1, t) {
  const open = [];
  let from = y0;
  for (const [a, b] of g.gaps) {
    if (b <= from || a >= y1) continue;
    if (a > from) open.push([from, a]);
    from = Math.max(from, b);
  }
  if (from < y1) open.push([from, y1]);
  if (!open.length) return y0 + (y1 - y0) * t;
  let left = t * open.reduce((n, [a, b]) => n + b - a, 0);
  for (const [a, b] of open) {
    if (left <= b - a) return a + left;
    left -= b - a;
  }
  return open[open.length - 1][1];
}

function blocked(b, x, y, pad) {
  const dx = (x - b.x) / (b.rx + pad);
  const dy = (y - b.y) / (b.ry + pad);
  return dx * dx + dy * dy < 1;
}

// blocks: ground ellipses { x, y, rx, ry } (props) where bread never lands
// tossers: hand positions of the people on the map who throw the bread (drawing only)
// walkTop: the top of the walkable ground when it is lower than the HUD line (station platform)
// feederHand(dir, i): where a feeder's bread leaves the hand, from their feet (drawing supplies it)
// baseArea: the walk area at the first view (bread and rivals scale with area / baseArea)
// view: { x0, x1, y0, y1 } walk area inside a bigger map (endless play; the camera moves it with setView)
// endless: no timer; trainY: the train's track line (map y)
// gaps: [[y0, y1], …] bands of map y off the ground (track beds), sorted from the top
export function createRound(save, { seed = 1, w = 360, h = 640, blocks = [], tossers = [], walkTop = null, gaps = [], feederHand = null, view = null, endless = false, trainY = null, sledY = null, baseArea = 0, decorSpots = {} } = {}) {
  const rs = roundStats(save);
  const g = {
    seed,
    rand: mulberry32(seed),
    w,
    h,
    t: 0,
    phase: 'play', // play | over
    rs,
    tr: rs.traits,
    blocks,
    tossers,
    walkTop,
    gaps: [...gaps].sort((u, v) => u[0] - v[0]),
    view: view ? { ...view } : null,
    endless,
    trainY,
    sledY,
    feederHand,
    baseArea,
    value: rs.map.value,
    timeLeft: endless ? Infinity : rs.time,
    timeMax: endless ? Infinity : rs.time,
    flock: [],
    rivals: [],
    leavers: [], // own pigeons swapped away: they fly off
    crumbs: [],
    scatters: [],
    eggs: [],
    walkers: [], // popcorn kid, train, sled
    balloons: [], // funfair: rising balloons ({ x, y, t: seconds to the pop })
    critters: [], // a cat or a dog passing through (tap to send it off)
    respawn: [],
    tossTimer: 0.6,
    breadT: Object.fromEntries(rs.breads.map((b) => [b.id, b.every * 0.5])),
    ruleT: rs.map.rule === 'train' ? 4 : 3,
    signalT: 0,
    critT: null, // seconds to the next cat / dog
    visitor: null, // the rare pigeon visiting now (tap it to catch it)
    visitT: 0,
    guests: 0,
    chicks: 0,
    nextId: 1,
    events: [],
    eaten: 0, // crumbs eaten by your side
    total: 0, // banked value
    stats: {
      byType: Object.fromEntries(PIGEON_TYPES.map((t) => [t.id, 0])),
      stolen: 0,
      tossed: 0,
      feeder: 0,
      gold: 0,
      ability: { preempt: 0, gulp: 0, shoo: 0, call: 0, hatch: 0, gild: 0, signal: 0, together: 0 },
      breads: { bag: 0, baguette: 0, popcorn: 0, cake: 0 },
      rule: 0,
    },
  };
  const a = area(g);
  if (!g.baseArea) g.baseArea = areaSize(a);
  g.visitT = Object.values(rs.rl).some((v) => v > 0) ? rnd(g, TUNE.visitMin * 0.5, TUNE.visitMax * 0.5) : TUNE.visitFirst;
  const cx = (a.x0 + a.x1) / 2;
  const cy = a.y0 + (a.y1 - a.y0) * 0.55;
  // summon owned pigeons in a shuffled order
  const list = [];
  for (const t of PIGEON_TYPES) for (let i = 0; i < save.owned[t.id]; i++) list.push(t);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(g.rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  list.forEach((t, i) => {
    const ang = g.rand() * Math.PI * 2;
    const r = 18 + g.rand() * (20 + Math.sqrt(list.length) * 8);
    const p = makeOwn(g, t.id, t, clamp(cx + Math.cos(ang) * r, a.x0, a.x1), clamp(cy + Math.sin(ang) * r, a.y0, a.y1));
    p.delay = list.length > 1 ? (i / (list.length - 1)) * TUNE.summonSpan : 0;
    if (t.id === 'swift' && g.tr.has('double')) {
      p.bite = 2;
      p.eatRadius = 10;
    }
    if (t.ability === 'call') p.cd = rnd(g, 2.5, 4.5);
    if (t.ability === 'egg') p.cd = rnd(g, 3.5, 5.5);
    g.flock.push(p);
  });
  // everyone lands on a home spot spread over the ground
  spreadHomes(g);
  for (const p of g.flock) {
    if (p.hx === undefined) continue;
    p.x = p.tx = clamp(p.hx + rnd(g, -6, 6), a.x0, a.x1);
    p.y = p.ty = clamp(p.hy + rnd(g, -5, 5), a.y0, a.y1);
  }
  // ducks (the bread thieves) start scattered on the map; the park has two more
  const nRivals = duckCount(g);
  for (let i = 0; i < nRivals; i++) g.rivals.push(makeRival(g, 'duck', rnd(g, a.x0, a.x1), groundY(g, a.y0, a.y1, g.rand())));
  g.critT = { cat: rnd(g, ...TUNE.cat.first) * critMul(rs.map, 'cat'), dog: rnd(g, ...TUNE.dog.first) * critMul(rs.map, 'dog') };
  if (rs.map.rule === 'ducks') for (let i = 0; i < 2; i++) g.rivals.push(makeRival(g, 'duck', rnd(g, a.x0 + 40, a.x1 - 40), rnd(g, a.y0 + 60, a.y1 - 60)));
  g.mapBlocks = blocks;
  g.decorSpots = decorSpots;
  g.feeders = [];
  placeFeeders(g);
  // nobody starts inside a prop
  solid = g.blocks;
  for (const p of g.flock.concat(g.rivals)) {
    const [sx, sy] = steer(p, 0, 0);
    p.x += sx;
    p.y += sy;
  }
  return g;
}
// the map changed under a running round (a decor was put down): new blocks; birds and bread
// standing where it went move out of the way
export function setMapBlocks(g, blocks, decorSpots = g.decorSpots) {
  g.mapBlocks = blocks;
  g.decorSpots = decorSpots;
  placeFeeders(g);
  for (const p of g.flock.concat(g.rivals)) {
    const [sx, sy] = steer(p, 0, 0);
    p.x += sx;
    p.y += sy;
  }
  for (const c of g.crumbs) {
    for (const b of g.blocks) {
      const dx = (c.x - b.x) / (b.rx + 3);
      const dy = (c.y - b.y) / (b.ry + 3);
      const d = Math.hypot(dx, dy);
      if (d >= 1) continue;
      // out to the nearest edge, below the prop when straight under it
      const k = d < 1e-3 ? 0 : 1 / d;
      c.x = b.x + (d < 1e-3 ? 0 : dx * k * (b.rx + 3));
      c.y = b.y + (d < 1e-3 ? b.ry + 3 : dy * k * (b.ry + 3));
    }
  }
}

function makeOwn(g, type, stat, x, y) {
  return {
    id: g.nextId++,
    type,
    own: type !== 'chick' && type !== 'guest', // bought pigeons (helpers follow their caller)
    credit: stat.credit || type,
    speed: stat.speed * g.rs.speedMul,
    eatTime: stat.eatTime * g.rs.eatMul,
    eatRadius: stat.eatRadius,
    bite: stat.bite,
    ability: stat.ability || null,
    x,
    y,
    tx: x,
    ty: y,
    retarget: 0,
    vx: 0,
    vy: 0,
    dir: g.rand() * Math.PI * 2,
    z: 90,
    delay: 0,
    target: null,
    chew: 0,
    peck: 0,
    pecks: 0,
    dash: 0,
    cd: 0,
    pre: null,
    hunt: null,
    phase: g.rand() * 10,
    landed: false,
  };
}

function makeRival(g, kind, x, y, arriving = false) {
  const s = kind === 'duck' ? TUNE.duck : TUNE.rival;
  return {
    id: g.nextId++,
    kind,
    ...s,
    x,
    y,
    vx: 0,
    vy: 0,
    dir: g.rand() * 6.28,
    z: arriving ? 40 : 0,
    state: arriving ? 'arrive' : 'roam', // roam | arrive | flee
    target: null,
    chew: 0,
    peck: 0,
    phase: g.rand() * 10,
    tx: x,
    ty: y,
    retarget: g.rand() * 2,
  };
}

const duckCount = (g) => Math.max(1, Math.round(g.rs.map.rivals * TUNE.duckShare * Math.sqrt(areaMul(g))));
// each map leans one way: cats more often in the market, dogs at the station, fewer in the park
function critMul(map, kind) {
  const m = { park: { cat: 1.25, dog: 1.25 }, market: { cat: 0.75 }, station: { dog: 0.75 } }[map.id] || {};
  return m[kind] || 1;
}

function edgePoint(g) {
  const a = area(g);
  const side = Math.floor(g.rand() * 4);
  if (side === 0) return { x: rnd(g, a.x0, a.x1), y: a.y0 - 40 };
  if (side === 1) return { x: rnd(g, a.x0, a.x1), y: a.y1 + 44 };
  if (side === 2) return { x: a.x0 - 44, y: rnd(g, a.y0, a.y1) };
  return { x: a.x1 + 44, y: rnd(g, a.y0, a.y1) };
}

// ---------- bread ----------
// where a toss flies in from: the nearest person on the map who faces that spot (they swing
// their arm: event 'throw'), else a screen edge
function tossFrom(g, a, at, flight) {
  let best = null;
  let bd = Infinity;
  for (const p of g.tossers) {
    if (g.view && (p.x < a.x0 - 24 || p.x > a.x1 + 24 || p.gy < a.y0 - 60 || p.gy > a.y1 + 40)) continue; // out of view
    const dx = at.x - p.x;
    const dy = (at.y - p.gy) * 2; // ground is drawn at half height
    const d = Math.hypot(dx, dy);
    if (d > 1 && (dx * Math.cos(p.dir) + dy * Math.sin(p.dir)) / d < -0.1) continue; // behind them
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (!best) return { x: g.rand() < 0.5 ? a.x0 - 34 : a.x1 + 34, y: rnd(g, a.y0, a.y1) };
  g.events.push({ type: 'throw', who: best.who, flight });
  return { x: best.x, y: best.y, gy: best.gy, hand: true };
}
// feet positions for n bought feeders: down both sides of the walk area, alternating, clear of props
// rect: the walk area ({ x0, x1, y0, y1 }); without it, the whole w × h below the HUD
// what each bought feeder does between throws, in turn: stands, looks at a phone, sits on the
// ground, walks up and down the side, holds a snack
export const FEEDER_STYLES = ['stand', 'phone', 'ground', 'pace', 'bag'];
export const feederStyle = (i) => FEEDER_STYLES[i % FEEDER_STYLES.length];
const FEEDER_INSET = [6, 24, 14, 32, 10, 20, 28, 12];
export function feederSpots(w, h, n, blocks = [], walkTop = null, rect = null, gaps = []) {
  const a = rect || { x0: TUNE.margin, x1: w - TUNE.margin, y0: Math.max(TUNE.hudTop + TUNE.margin, walkTop ?? 0), y1: h - TUNE.margin };
  const fr = [0.56, 0.34, 0.78, 0.46, 0.66, 0.2, 0.9, 0.08];
  const cx = (a.x0 + a.x1) / 2;
  const cy = (a.y0 + a.y1) / 2;
  const out = [];
  const free = (x, y) =>
    !blocks.some((b) => ((x - b.x) / (b.rx + 12)) ** 2 + ((y - b.y) / (b.ry + 10)) ** 2 < 1) && !out.some((o) => Math.abs(o.x - x) < 20 && Math.abs(o.y - y) < 34) && !gaps.some(([y0, y1]) => y > y0 - 30 && y < y1 + 20);
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0;
    const ins = FEEDER_INSET[i % FEEDER_INSET.length];
    const x = left ? a.x0 + ins : a.x1 - ins;
    const y0 = a.y0 + 40 + (a.y1 - a.y0 - 60) * fr[i % fr.length];
    let y = null;
    for (let k = 0; k < 14 && y === null; k++) {
      const yy = y0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 16;
      if (yy > a.y0 + 30 && yy < a.y1 - 6 && free(x, yy)) y = yy;
    }
    if (y === null) continue;
    // face the middle, mostly sideways (ground y counts double for facing)
    out.push({ x, y, dir: Math.atan2((cy - y) * 2 * 0.3, cx - x) });
  }
  return out;
}
// (re)place the bought feeders down the sides of the current area; ones already standing keep their timers
function placeFeeders(g) {
  const spots = feederSpots(g.w, g.h, g.rs.feeders, g.mapBlocks, g.walkTop, area(g), g.gaps);
  g.feeders = spots.map((f, i) => {
    const hand = g.feederHand ? g.feederHand(f.dir, i) : { dx: Math.cos(f.dir) * 7, dy: -26 };
    const old = g.feeders[i];
    return { ...f, i, style: feederStyle(i), gy: f.y, hd: hand.dy, hx: f.x + hand.dx, hy: f.y + hand.dy, t: old ? old.t : rnd(g, 0.4, TUNE.feederEvery), isNew: !old };
  });
  g.blocks = g.mapBlocks.concat(g.feeders.map((f) => ({ x: f.x, y: f.y - 1, rx: 6, ry: 3.5 })));
  solid = g.blocks;
}

// endless play: the camera's area changed (more pigeons → a wider view)
// Each own pigeon keeps a home spot: homes are spread evenly over the open ground, so a wider
// view is taken up by the flock instead of everyone crowding the middle. A pigeon eats around its
// home (bread within its patch) and strolls back there when idle.
function spreadHomes(g) {
  const a = area(g);
  const own = g.flock.filter((p) => p.own);
  const n = own.length;
  if (!n) return;
  const w = a.x1 - a.x0;
  const h = Math.max(1, a.y1 - a.y0 - g.gaps.reduce((s, [y0, y1]) => s + Math.max(0, Math.min(y1, a.y1) - Math.max(y0, a.y0)), 0));
  const cols = Math.max(1, Math.round(Math.sqrt((n * w) / h)));
  const rows = Math.ceil(n / cols);
  const cw = w / cols;
  const ch = h / rows;
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let x = a.x0 + (c + 0.5) * cw + rnd(g, -0.3, 0.3) * cw;
    let y = groundY(g, a.y0, a.y1, clamp(((r + 0.5) * ch + rnd(g, -0.3, 0.3) * ch) / h, 0, 1));
    const zy = y;
    for (let k = 0; k < 6 && (g.blocks.some((b) => blocked(b, x, y, 6)) || inGap(g, y, 8)); k++) {
      x = clamp(x + rnd(g, -cw, cw) * 0.5, a.x0, a.x1);
      y = clamp(y + rnd(g, -ch, ch) * 0.5, a.y0, a.y1);
    }
    if (inGap(g, y, 8)) y = offGap(g, y, zy);
    cells.push({ x, y, used: false });
  }
  // nearest free cell, pigeons in random order: little walking for everyone
  const order = own.map((p) => [g.rand(), p]).sort((u, v) => u[0] - v[0]).map((q) => q[1]);
  for (const p of order) {
    let best = null;
    let bd = Infinity;
    for (const c of cells) {
      if (c.used) continue;
      const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    best.used = true;
    p.hx = best.x;
    p.hy = best.y;
  }
  g.patch = Math.max(TUNE.patchMin, TUNE.patchCells * Math.max(cw, ch));
}

export function setView(g, view) {
  g.view = { ...view };
  placeFeeders(g);
  spreadHomes(g);
  // ducks: more of them over more ground (√ of the area); the park's two extra stay as they are
  const want = duckCount(g) + (g.rs.map.rule === 'ducks' ? 2 : 0);
  const have = g.rivals.filter((r) => r.kind === 'duck').length + g.respawn.filter((r) => r.kind === 'duck').length;
  for (let i = have; i < want; i++) g.respawn.push({ t: rnd(g, 0.2, 3), kind: 'duck' });
}

// endless play: apply a purchase without restarting. Returns the newly arrived pigeons.
export function syncSave(g, save) {
  const rs = roundStats(save);
  g.rs = rs;
  g.tr = rs.traits;
  for (const b of rs.breads) if (g.breadT[b.id] === undefined) g.breadT[b.id] = b.every * 0.3;
  // wings / beak apply to everyone already here
  for (const p of g.flock) {
    const t = PIGEON_TYPES.find((x) => x.id === p.type);
    if (!t) continue; // guests, chicks
    p.speed = t.speed * rs.speedMul;
    p.eatTime = t.eatTime * rs.eatMul;
    if (t.id === 'swift' && g.tr.has('double')) {
      p.bite = 2;
      p.eatRadius = 10;
    }
  }
  // new pigeons drop in near the middle
  const a = area(g);
  const cx = (a.x0 + a.x1) / 2;
  const cy = a.y0 + (a.y1 - a.y0) * 0.55;
  const arrived = [];
  for (const t of PIGEON_TYPES) {
    const here = g.flock.filter((p) => p.type === t.id).length;
    for (let i = here; i < save.owned[t.id]; i++) {
      const ang = g.rand() * Math.PI * 2;
      const r = g.rand() * Math.min(a.x1 - a.x0, a.y1 - a.y0) * 0.3;
      const p = makeOwn(g, t.id, t, clamp(cx + Math.cos(ang) * r, a.x0, a.x1), clamp(cy + Math.sin(ang) * r * 0.7, a.y0, a.y1));
      p.delay = arrived.length * 0.06;
      if (t.id === 'swift' && g.tr.has('double')) {
        p.bite = 2;
        p.eatRadius = 10;
      }
      if (t.ability === 'call') p.cd = rnd(g, 2.5, 4.5);
      if (t.ability === 'egg') p.cd = rnd(g, 3.5, 5.5);
      g.flock.push(p);
      arrived.push(p);
    }
  }
  // pigeons swapped away (flock full, a better kind bought) take off and leave
  let left = 0;
  for (const t of PIGEON_TYPES) {
    const mine = g.flock.filter((p) => p.type === t.id);
    for (let k = save.owned[t.id]; k < mine.length; k++) {
      const p = mine[k];
      g.flock.splice(g.flock.indexOf(p), 1);
      const ang = -Math.PI / 2 + rnd(g, -0.9, 0.9);
      g.leavers.push({ id: p.id, type: p.type, x: p.x, y: p.y, z: p.z || 0, dir: p.dir, vx: 0, vy: 0, peck: 0, chew: 0, tx: p.x + Math.cos(ang) * 700, ty: p.y + Math.sin(ang) * 700, t: 0 });
      left++;
    }
  }
  if (left) g.events.push({ type: 'leave', n: left });
  if (arrived.length || left) {
    spreadHomes(g);
    // newcomers fly straight to their home spot
    for (const p of arrived) {
      p.x = clamp(p.hx + rnd(g, -8, 8), a.x0, a.x1);
      p.y = clamp(p.hy + rnd(g, -6, 6), a.y0, a.y1);
      p.tx = p.x;
      p.ty = p.y;
    }
  }
  if (g.feeders.length !== rs.feeders) placeFeeders(g);
  // a caught rare stays where it was tapped and walks home from there
  if (g.caught) {
    const p = arrived.find((q) => q.type === g.caught.kind);
    if (p) {
      p.x = g.caught.x;
      p.y = g.caught.y;
      p.z = 0;
      p.delay = 0;
      p.landed = true;
      arrived.splice(arrived.indexOf(p), 1);
    }
    g.caught = null;
  }
  if (arrived.length) g.events.push({ type: 'arrive', n: arrived.length });
  return arrived;
}

function feederFrom(g, f, flight) {
  g.events.push({ type: 'throw', who: 'f' + f.i, flight });
  return { x: f.hx, y: f.hy, gy: f.gy, hand: true };
}
// a spot in front of a feeder, within a long throw, clear of props and other piles
function feederTarget(g, f) {
  const a = area(g);
  let x = 0;
  let y = 0;
  for (let k = 0; k < 12; k++) {
    const ang = f.dir + rnd(g, -0.8, 0.8);
    const d = rnd(g, 60, 220);
    x = clamp(f.x + Math.cos(ang) * d, a.x0 + 24, a.x1 - 24);
    y = clamp(f.gy + (Math.sin(ang) * d) / 2, a.y0 + 24, a.y1 - 24);
    if (zoneOf(g, y) !== zoneOf(g, f.gy) || inGap(g, y, 24)) continue;
    if (!g.blocks.some((b) => blocked(b, x, y, 20)) && !g.scatters.some((s) => Math.hypot(s.x - x, s.y - y) < 50)) break;
  }
  return { x, y };
}
// a train sweeps the strip in front of the platform edge: pigeons there hop clear of it
function trainNear(g, x, y) {
  for (const wk of g.walkers) {
    if (wk.kind !== 'train') continue;
    if (y < wk.y + TUNE.trainClear && y > wk.y - 30 && x > wk.x - wk.len - 20 && x < wk.x + TUNE.trainWarn) return wk;
  }
  return null;
}
function startle(g, p, wk) {
  p.spook = TUNE.spookTime;
  p.sx = clamp(p.x + rnd(g, -14, 14), area(g).x0, area(g).x1);
  p.sy = wk.y + TUNE.trainClear + rnd(g, 6, 26);
  p.target = null;
  p.chew = 0;
  g.events.push({ type: 'startle', x: p.x, y: p.y });
}
// returns true while the pigeon is still fluttering out of the way
function spooked(g, p, dt) {
  if (p.spook > 0) {
    p.spook -= dt;
    moveToward(p, p.sx, p.sy, 130, dt);
    p.z = Math.sin(Math.max(0, p.spook / TUNE.spookTime) * Math.PI) * 9;
    if (p.spook <= 0) p.z = 0;
    return true;
  }
  const wk = trainNear(g, p.x, p.y);
  if (wk) {
    startle(g, p, wk);
    return true;
  }
  return false;
}
function freeSpot(g, pad) {
  const a = area(g);
  let x = 0;
  let y = 0;
  for (let i = 0; i < 10; i++) {
    x = rnd(g, a.x0 + pad, a.x1 - pad);
    y = groundY(g, a.y0 + pad, a.y1 - pad, g.rand());
    if (!g.scatters.some((s) => Math.hypot(s.x - x, s.y - y) < 70) && !g.blocks.some((b) => blocked(b, x, y, 26)) && !inGap(g, y, 24)) break;
  }
  return { x, y };
}

// opts: { kind, count, shape: 'disc'|'line', gold, x, y, angle, len, radius, flight }
function spawnScatter(g, opts) {
  const a = area(g);
  const at = opts.x !== undefined ? { x: opts.x, y: opts.y } : freeSpot(g, opts.shape === 'line' ? 50 : 30);
  const count = Math.max(3, Math.round(opts.count * TUNE.crumbScale));
  const sc = {
    id: g.nextId++,
    kind: opts.kind || 'toss',
    x: at.x,
    y: at.y,
    count,
    shape: opts.shape || 'disc',
    angle: opts.angle ?? rnd(g, 0, Math.PI),
    len: opts.len || 120,
    radius: opts.radius || 12 + Math.sqrt(count) * 4.4,
    gold: !!opts.gold,
    land: opts.flight ?? TUNE.landTime,
    flight: opts.flight ?? TUNE.landTime,
    // fromAt: a fixed point it flies from (the sea, a balloon) instead of a person or an edge
    arc: opts.arc ?? null, // height of its flight (default: by who throws it)
    from: opts.fromAt ? { ...opts.fromAt } : opts.from ? feederFrom(g, opts.from, opts.flight ?? TUNE.landTime) : tossFrom(g, a, at, opts.flight ?? TUNE.landTime),
    got: 0, // bread value eaten from this pile
    feeder: !!opts.from, // feeders' piles do not count against the map's own toss cap
    left: 0,
    landed: false,
  };
  g.scatters.push(sc);
  g.stats.tossed += count;
  g.events.push({ type: 'toss', x: sc.x, y: sc.y, count, kind: sc.kind, gold: sc.gold });
  // swift: heads for the spot before the bread lands
  for (const p of g.flock) {
    if (p.ability === 'preempt' && p.landed && !p.target && !p.pre && p.chew <= 0 && zoneOf(g, p.y) === zoneOf(g, sc.y)) {
      p.pre = sc;
      g.stats.ability.preempt++;
    }
  }
  return sc;
}

function addCrumb(g, x, y, gold, sc) {
  const a = area(g);
  if (g.crumbs.length >= Math.min(TUNE.crumbCap, TUNE.maxCrumbs * areaMul(g))) return null;
  x = clamp(x, a.x0, a.x1);
  y = clamp(y, a.y0, a.y1);
  if (g.blocks.some((b) => blocked(b, x, y, 2)) || inGap(g, y)) return null;
  const c = { id: g.nextId++, x, y, kind: Math.floor(g.rand() * 3), gold: !!gold, taken: false, sc: sc ? sc.id : 0 };
  g.crumbs.push(c);
  if (sc) sc.left++;
  return c;
}

function landScatter(g, sc) {
  const n = sc.count;
  for (let i = 0; i < n; i++) {
    if (sc.shape === 'line') {
      const k = (i + 0.5) / n - 0.5;
      const along = k * sc.len;
      const off = rnd(g, -5, 5);
      addCrumb(g, sc.x + Math.cos(sc.angle) * along - Math.sin(sc.angle) * off, sc.y + Math.sin(sc.angle) * along * 0.6 + Math.cos(sc.angle) * off, sc.gold, sc);
    } else {
      const r = sc.radius * Math.sqrt((i + 0.5) / n) * rnd(g, 0.8, 1.15);
      const ang = i * 2.39996 + rnd(g, -0.3, 0.3);
      addCrumb(g, sc.x + Math.cos(ang) * r, sc.y + Math.sin(ang) * r, sc.gold, sc);
    }
  }
  sc.landed = true;
  g.events.push({ type: 'land', x: sc.x, y: sc.y, n, kind: sc.kind, gold: sc.gold });
}

// goldPull: your pigeons see gold crumbs as this much closer
function nearest(g, x, y, maxR, ok, goldPull = 1) {
  let best = null;
  let bd = maxR * maxR;
  for (const c of g.crumbs) {
    if (c.taken || !ok(c)) continue;
    let d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (c.gold) d *= goldPull * goldPull;
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.5) {
    p.vx = p.vy = 0;
    return d;
  }
  const s = Math.min(speed, d / dt);
  let sx = (dx / d) * s * dt;
  let sy = (dy / d) * s * dt;
  p.dir = Math.atan2(dy, dx);
  // on foot, props and people are solid: slide along their edge (flying birds pass over)
  if (solid.length && !(p.z > 2) && !p.fly) {
    [sx, sy] = steer(p, sx, sy);
    if (sx || sy) p.dir = Math.atan2(sy, sx);
  }
  p.vx = sx / dt;
  p.vy = sy / dt;
  p.x += sx;
  p.y += sy;
  return d;
}
let solid = [];
// props in a coarse grid (cell 64): a step only looks at the props around it
const GRID = 64;
const grids = new WeakMap();
function nearSolid(x, y) {
  let gr = grids.get(solid);
  if (!gr) {
    gr = new Map();
    const pad = TUNE.solidPad + 2;
    for (const b of solid) {
      for (let cx = Math.floor((b.x - b.rx - pad) / GRID); cx <= Math.floor((b.x + b.rx + pad) / GRID); cx++)
        for (let cy = Math.floor((b.y - b.ry - pad) / GRID); cy <= Math.floor((b.y + b.ry + pad) / GRID); cy++) {
          const k = cx * 100003 + cy;
          if (!gr.has(k)) gr.set(k, []);
          gr.get(k).push(b);
        }
    }
    grids.set(solid, gr);
  }
  return gr.get(Math.floor(x / GRID) * 100003 + Math.floor(y / GRID)) || NONE;
}
const NONE = [];
function steer(p, sx, sy) {
  const pad = TUNE.solidPad;
  const mag = Math.hypot(sx, sy);
  const near = nearSolid(p.x + sx, p.y + sy);
  if (!near.length) return [sx, sy];
  for (const b of near) {
    const ex = b.rx + pad;
    const ey = b.ry + pad;
    const u = (p.x + sx - b.x) / ex;
    const v = (p.y + sy - b.y) / ey;
    if (u * u + v * v >= 1) continue;
    let nx = u / ex;
    let ny = v / ey;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    const into = sx * nx + sy * ny;
    if (into >= 0) continue;
    sx -= into * nx;
    sy -= into * ny;
    if (Math.hypot(sx, sy) < mag * 0.25) {
      // head-on: go round, each bird always the same way
      const k = p.id % 2 ? 0.8 : -0.8;
      sx = -ny * k * mag;
      sy = nx * k * mag;
    }
  }
  // never end up inside: put the step's end on the edge of whatever it is in
  for (const b of near) {
    const ex = b.rx + pad;
    const ey = b.ry + pad;
    const u = (p.x + sx - b.x) / ex;
    const v = (p.y + sy - b.y) / ey;
    const r = Math.hypot(u, v);
    if (r >= 1 || r === 0) continue;
    sx = b.x + (u / r) * ex - p.x;
    sy = b.y + (v / r) * ey - p.y;
  }
  return [sx, sy];
}

function take(g, c, who, credit) {
  c.taken = true;
  const sc = c.sc ? g.scatters.find((s) => s.id === c.sc) : null;
  if (sc) sc.left--;
  if (who === 'rival') {
    g.stats.stolen++;
    return 0;
  }
  const mul = ((c.gold ? (g.tr.has('gild10') ? TUNE.gold10 : TUNE.gold) * (g.rs.goldMul || 1) : 1) * (g.rs.valMul || 1)) * TUNE.crumbWorth;
  g.eaten++;
  c.val = g.value * mul;
  g.total += c.val;
  if (sc) sc.got += c.val;
  if (c.gold) g.stats.gold++;
  g.stats.byType[credit]++;
  return 1;
}

// a short flight to (x, y) over whatever is in the way (own pigeons fly, rivals 'arrive')
function hop(p, x, y) {
  if (p.kind) p.state = 'arrive';
  else p.fly = true;
  p.tx = x;
  p.ty = y;
}
// a tap on the square: birds near it burst up, fly out and come back to where they were
// A tap: own pigeons startle out of the patch and come back; rival pigeons and ducks in it fly
// off the map for good (new ones keep coming in from the edges).
export function scatter(g, x, y, r) {
  let n = 0;
  let off = 0;
  for (const p of g.flock.concat(g.rivals)) {
    if (p.delay > 0 || p.landed === false || p.state === 'flee' || p.loop) continue;
    const dx = p.x - x;
    const dy = (p.y - y) * 2; // ground is drawn at half height
    const d = Math.hypot(dx, dy);
    if (d > r) continue;
    if (p.kind) {
      // a rival (rivals have a kind: duck)
      flee(g, p, x, y);
      p.fast = true;
      off++;
      continue;
    }
    flyOff(g, p, x, y, d, rnd(g, r * 0.8, r * 1.2)); // a short hop off the tapped spot, then back
    n++;
  }
  // a cat or a dog in the patch runs off
  let crit = null;
  for (const c of g.critters) {
    if (c.state === 'flee' || Math.hypot(c.x - x, (c.y - y) * 2) > r + 14) continue;
    critterFlee(g, c, x, y);
    crit = c.kind;
  }
  if (n) g.events.push({ type: 'scatter', x, y, n });
  if (off) g.events.push({ type: 'shooAway', x, y, n: off, duck: true });
  if (crit) g.events.push({ type: 'critterOut', kind: crit, x, y });
  return n + off + (crit ? 1 : 0);
}

// an own pigeon flies up away from (x, y), lands `far` off and later comes back where it was
function flyOff(g, p, x, y, d, far) {
  const dx = p.x - x;
  const dy = (p.y - y) * 2;
  const ang = d > 0.5 ? Math.atan2(dy, dx) + rnd(g, -0.5, 0.5) : rnd(g, 0, Math.PI * 2);
  const inAir = p.fly || p.state === 'arrive';
  const back = { x: inAir ? p.tx : p.x, y: inAir ? p.ty : p.y };
  hop(p, p.x + Math.cos(ang) * far, p.y + (Math.sin(ang) * far) / 2);
  p.loop = back;
  p.target = null;
  p.chew = 0;
  p.hunt = null;
  p.pre = null;
}
// ---------- cats and dogs ----------
const CAT_LOOKS = ['ginger', 'tuxedo', 'grey'];
const DOG_LOOKS = ['shiba', 'spotty', 'blackdog'];
function critterFlee(g, c, x, y) {
  const a = area(g);
  c.state = 'flee';
  c.t = 0;
  // straight away from the tap, to well past the nearest side edge
  const right = c.x >= x ? c.x > (a.x0 + a.x1) / 2 || c.x - x > 4 : false;
  c.tx = right ? a.x1 + 120 : a.x0 - 120;
  c.ty = clamp(c.y + (c.y - y) * 2, a.y0, a.y1);
}
function spawnCritter(g, kind) {
  const e = edgePoint(g);
  const looks = kind === 'cat' ? CAT_LOOKS : DOG_LOOKS;
  const c = { id: g.nextId++, kind, look: looks[Math.floor(g.rand() * looks.length)], x: e.x, y: e.y, vx: 0, vy: 0, dir: 0, state: 'walk', t: 0, age: 0, n: 0, prey: null, pile: null, tx: e.x, ty: e.y, shoveT: 0 };
  g.critters.push(c);
  g.events.push({ type: 'critterIn', kind, x: c.x, y: c.y });
  return c;
}
const onGround = (p) => p.landed !== false && !p.loop && !p.fly && !(p.spook > 0) && (p.z || 0) < 1;
function preyFor(g, c) {
  const a = area(g);
  const ok = g.flock.filter((p) => onGround(p) && p.x > a.x0 + 10 && p.x < a.x1 - 10 && p.y > a.y0 + 10 && p.y < a.y1 - 10);
  if (!ok.length) return null;
  // one of the closer few, so the cat does not cross the whole map
  ok.sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y));
  return ok[Math.floor(g.rand() * Math.min(5, ok.length))];
}
function leave(g, c) {
  const a = area(g);
  c.state = 'leave';
  c.t = 0;
  c.tx = c.x < (a.x0 + a.x1) / 2 ? a.x0 - 90 : a.x1 + 90;
  c.ty = c.y;
}
function updateCritters(g, dt, a) {
  // arrivals
  for (const kind of ['cat', 'dog']) {
    if (g.critters.some((c) => c.kind === kind)) continue;
    g.critT[kind] -= dt;
    if (g.critT[kind] <= 0 && g.flock.length >= 3) {
      spawnCritter(g, kind);
      const T = TUNE[kind];
      g.critT[kind] = rnd(g, ...T.every) * critMul(g.rs.map, kind) * (g.rs.critMul || 1);
    }
  }
  for (const c of g.critters) {
    c.t += dt;
    c.age += dt;
    if (c.state !== 'flee' && c.state !== 'leave' && c.age > TUNE.critterLife) leave(g, c);
    if (c.state === 'flee') {
      moveToward(c, c.tx, c.ty, TUNE.critterRun, dt);
      continue;
    }
    if (c.state === 'leave') {
      moveToward(c, c.tx, c.ty, TUNE[c.kind].walk, dt);
      continue;
    }
    if (c.kind === 'cat') {
      const T = TUNE.cat;
      if (c.state === 'walk' || c.state === 'stalk') {
        if (!c.prey || !g.flock.includes(c.prey) || !onGround(c.prey)) c.prey = preyFor(g, c);
        if (!c.prey) {
          // nothing on the ground to stalk: stroll and wait
          if (Math.hypot(c.tx - c.x, c.ty - c.y) < 4 || c.t > 4) {
            c.t = 0;
            c.tx = rnd(g, a.x0 + 30, a.x1 - 30);
            c.ty = groundY(g, a.y0 + 30, a.y1 - 30, g.rand());
          }
          moveToward(c, c.tx, c.ty, T.walk * 0.6, dt);
          continue;
        }
        const dd = Math.hypot(c.prey.x - c.x, c.prey.y - c.y);
        if (c.state === 'walk') {
          moveToward(c, c.prey.x, c.prey.y, T.walk, dt);
          if (dd < T.near) {
            c.state = 'stalk';
            c.t = 0;
          }
        } else {
          moveToward(c, c.prey.x, c.prey.y, T.stalk, dt);
          if (dd < T.leapAt || c.t > 6) {
            c.state = 'pounce';
            c.t = 0;
            c.tx = c.prey.x;
            c.ty = c.prey.y;
          }
        }
      } else if (c.state === 'pounce') {
        moveToward(c, c.tx, c.ty, 140, dt);
        if (c.t > 0.45) {
          // the leap lands: every own pigeon on the ground near it flies off
          let n = 0;
          for (const p of g.flock) {
            if (!onGround(p)) continue;
            const d = Math.hypot(p.x - c.x, (p.y - c.y) * 2);
            if (d > T.pounceR) continue;
            flyOff(g, p, c.x, c.y, d, rnd(g, T.pounceR * 1.8, T.pounceR * 2.8));
            n++;
          }
          g.events.push({ type: 'pounce', x: c.x, y: c.y, n });
          c.n++;
          c.state = 'sit';
          c.t = 0;
          c.prey = null;
        }
      } else if (c.state === 'sit') {
        if (c.t > T.rest) {
          if (c.n >= T.pounces) leave(g, c);
          else {
            c.state = 'walk';
            c.t = 0;
          }
        }
      }
    } else {
      const T = TUNE.dog;
      if (c.state === 'walk') {
        // trot toward the flock; close enough: a dash straight through the thick of it
        if (!c.prey || !g.flock.includes(c.prey) || !onGround(c.prey)) c.prey = preyFor(g, c);
        if (!c.prey) {
          if (Math.hypot(c.tx - c.x, c.ty - c.y) < 4 || c.t > 5) {
            c.t = 0;
            c.tx = rnd(g, a.x0 + 30, a.x1 - 30);
            c.ty = groundY(g, a.y0 + 30, a.y1 - 30, g.rand());
          }
          moveToward(c, c.tx, c.ty, T.walk * 0.6, dt);
          continue;
        }
        moveToward(c, c.prey.x, c.prey.y, T.walk, dt);
        if (Math.hypot(c.prey.x - c.x, c.prey.y - c.y) < T.near) {
          // through the middle of the birds around it and out the other side
          const near = g.flock.filter((p) => onGround(p) && Math.hypot(p.x - c.prey.x, p.y - c.prey.y) < 60);
          const mx = near.reduce((s2, p) => s2 + p.x, 0) / near.length;
          const my = near.reduce((s2, p) => s2 + p.y, 0) / near.length;
          const dx = mx - c.x;
          const dy = my - c.y;
          const l = Math.hypot(dx, dy) || 1;
          c.state = 'zoom';
          c.t = 0;
          c.tx = clamp(mx + (dx / l) * T.past, a.x0 + 10, a.x1 - 10);
          c.ty = offGap(g, clamp(my + (dy / l) * T.past, a.y0 + 10, a.y1 - 10), my);
          g.events.push({ type: 'zoom', x: c.x, y: c.y });
        }
      } else if (c.state === 'zoom') {
        const dd = moveToward(c, c.tx, c.ty, T.run, dt);
        // the birds in its lane take off and come back
        let n = 0;
        for (const p of g.flock) {
          if (!onGround(p)) continue;
          const d = Math.hypot(p.x - c.x, (p.y - c.y) * 2);
          if (d > T.lane) continue;
          flyOff(g, p, c.x, c.y, d, rnd(g, 60, 110));
          n++;
        }
        if (n) g.events.push({ type: 'trample', x: c.x, y: c.y, n });
        if (dd < 4 || c.t > 3) {
          c.n++;
          c.state = 'sit';
          c.t = 0;
          c.prey = null;
        }
      } else if (c.state === 'sit') {
        // pants a moment (tongue out), then again or off
        if (c.t > T.pant) {
          if (c.n >= T.runs) leave(g, c);
          else {
            c.state = 'walk';
            c.t = 0;
          }
        }
      }
    }
  }
  // gone past an edge: off the map
  g.critters = g.critters.filter((c) => !((c.state === 'flee' || c.state === 'leave') && (c.x < a.x0 - 70 || c.x > a.x1 + 70 || c.y < a.y0 - 70 || c.y > a.y1 + 70)));
}

function flee(g, r, fromX, fromY) {
  r.state = 'flee';
  r.target = null;
  r.chew = 0;
  const ang = Math.atan2(r.y - fromY, r.x - fromX) + rnd(g, -0.5, 0.5);
  r.tx = r.x + Math.cos(ang) * 4000; // far past any view's edge: it is removed once out of the area
  r.ty = r.y + Math.sin(ang) * 4000;
}

// ---------- update ----------
export function update(g, dt) {
  solid = g.blocks;
  dt = Math.min(dt, 0.05);
  if (g.phase === 'over') return g;
  g.t += dt;
  const a = area(g);
  const m = g.rs.map;
  if (!g.endless) g.timeLeft -= dt;
  const am = areaMul(g);

  // regular tosses
  for (const f of g.feeders) {
    // a pacing feeder walks slowly up and down its side, and stands still to throw
    if (f.style === 'pace') {
      const k = TUNE.feederEvery * 0.18;
      if (f.t > k) {
        f.ph = (f.ph ?? f.i * 1.7) + dt * 0.6;
        f.y = f.gy + Math.sin(f.ph) * 16;
        f.hy = f.y + f.hd;
        f.walk = Math.cos(f.ph) > 0 ? 1 : -1;
      } else f.walk = 0;
    }
    f.t -= dt;
    if (f.t > 0) continue;
    f.t = TUNE.feederEvery * rnd(g, 0.8, 1.2) * (g.rs.feederMul || 1);
    const at = feederTarget(g, f);
    spawnScatter(g, { count: Math.max(4, Math.round(rnd(g, m.crumbMin, m.crumbMax) * TUNE.feederShare * (g.rs.handful || 1))), x: at.x, y: at.y, from: f });
    g.stats.feeder++;
  }
  g.tossTimer -= dt;
  if (g.tossTimer <= 0 && g.scatters.filter((s) => s.kind === 'toss' && !s.feeder).length < m.maxScatters * am) {
    spawnScatter(g, { count: Math.round(rnd(g, m.crumbMin, m.crumbMax) * (g.rs.handful || 1)) });
    g.tossTimer = (g.rs.tossEvery / am) * rnd(g, 0.8, 1.2);
  }
  // bread kinds: more often over wider ground (√ of the area), more often and more with each level
  for (const b of g.rs.breads) {
    const lv = b.lv || 1;
    const more = 1 + 0.15 * (lv - 1);
    g.breadT[b.id] -= dt;
    if (g.breadT[b.id] > 0) continue;
    g.breadT[b.id] = (b.every / (Math.sqrt(am) * (1 + 0.2 * (lv - 1)))) * rnd(g, 0.85, 1.15);
    g.stats.breads[b.id]++;
    if (b.id === 'bag') spawnScatter(g, { kind: 'bag', count: Math.round(m.crumbMax * 2.6 * more), radius: 34 + m.crumbMax * 0.6 * Math.sqrt(more) });
    else if (b.id === 'baguette') spawnScatter(g, { kind: 'baguette', count: Math.round(m.crumbMax * 1.6 * more), shape: 'line', len: 150 * Math.sqrt(more) });
    else if (b.id === 'cake') spawnScatter(g, { kind: 'cake', count: Math.round(16 * more), gold: true });
    else if (b.id === 'popcorn') {
      const ltr = g.rand() < 0.5;
      let y = groundY(g, a.y0 + 60, a.y1 - 40, g.rand());
      const gp = inGap(g, y, 30);
      if (gp) y = y - gp[0] < gp[1] - y ? gp[0] - 30 : gp[1] + 30;
      g.walkers.push({ id: g.nextId++, kind: 'kid', x: ltr ? a.x0 - 34 : a.x1 + 34, y, vx: ltr ? 70 : -70, vy: g.gaps.length ? 0 : rnd(g, -8, 8), drop: 0, more });
      g.events.push({ type: 'kid' });
    }
  }
  // map events
  if (m.rule && m.rule !== 'ducks') {
    g.ruleT -= dt;
    if (g.ruleT <= 0) {
      g.stats.rule++;
      if (m.rule === 'stall') {
        g.ruleT = TUNE.stallEvery * rnd(g, 0.85, 1.15);
        const left = g.rand() < 0.5;
        spawnScatter(g, { kind: 'stall', count: 14, shape: 'line', x: left ? a.x0 + 76 : a.x1 - 76, y: a.y0 + 40, angle: left ? 0.35 : -0.35 + Math.PI, len: 110, flight: 0.35 });
      } else if (m.rule === 'waves') {
        g.ruleT = TUNE.waveEvery * rnd(g, 0.85, 1.15);
        // the shore: just below the water's edge, or the top of the view when the sea is above it
        const y = clamp(Math.max(a.y0 + 34, (g.walkTop ?? a.y0) + 24), a.y0 + 34, a.y1 - 40);
        const x = rnd(g, a.x0 + 100, a.x1 - 100);
        spawnScatter(g, { kind: 'wave', count: 16, shape: 'line', x, y, angle: rnd(g, -0.08, 0.08), len: 170, flight: 0.55, arc: 6, fromAt: { x, y: y - 44 } });
        g.events.push({ type: 'wave', x, y, len: 170 });
      } else if (m.rule === 'sled') {
        g.ruleT = TUNE.sledEvery * rnd(g, 0.85, 1.15);
        const ltr = g.rand() < 0.5;
        // along the grooves when they are in view, else anywhere across it
        let y = g.sledY != null && g.sledY > a.y0 + 30 && g.sledY < a.y1 - 30 ? g.sledY + rnd(g, -4, 4) : rnd(g, a.y0 + 90, a.y1 - 70);
        const gp = inGap(g, y, 30);
        if (gp) y = y - gp[0] < gp[1] - y ? gp[0] - 30 : gp[1] + 30;
        g.walkers.push({ id: g.nextId++, kind: 'sled', x: ltr ? a.x0 - 40 : a.x1 + 40, y, vx: ltr ? TUNE.sledSpeed : -TUNE.sledSpeed, vy: rnd(g, -6, 6), drop: 0 });
        g.events.push({ type: 'sled' });
      } else if (m.rule === 'balloon') {
        g.ruleT = TUNE.balloonEvery * rnd(g, 0.85, 1.15);
        // a balloon rises over a free spot, then pops: popcorn rains down there
        const at = freeSpot(g, 34);
        g.balloons.push({ x: at.x, y: at.y, t: TUNE.balloonRise });
        g.events.push({ type: 'balloon', x: at.x, y: at.y, rise: TUNE.balloonRise });
      } else if (m.rule === 'lanterns') {
        g.ruleT = TUNE.lanternEvery * rnd(g, 0.85, 1.15);
        const left = g.rand() < 0.5;
        const y = rnd(g, a.y0 + 80, a.y1 - 80);
        spawnScatter(g, { kind: 'stall', count: 14, shape: 'line', x: left ? a.x0 + 70 : a.x1 - 70, y, angle: left ? 0.3 : -0.3 + Math.PI, len: 100, flight: 0.4 });
      } else {
        g.ruleT = TUNE.trainEvery;
        g.walkers.push({ id: g.nextId++, kind: 'train', x: a.x0 - 134, y: g.trainY ?? TUNE.hudTop + 48, vx: TUNE.trainSpeed, vy: 0, drop: 0, len: 110 }); // on the main track (map top + 48), above the platform
        g.events.push({ type: 'train' });
      }
    }
  }
  for (const b of g.balloons) {
    b.t -= dt;
    if (b.t <= 0) {
      spawnScatter(g, { kind: 'popcorn', count: 18, shape: 'disc', x: b.x, y: b.y, radius: 30, flight: 0.6, arc: 10, fromAt: { x: b.x, y: b.y - 70 } });
      g.events.push({ type: 'pop', x: b.x, y: b.y - 70 });
    }
  }
  g.balloons = g.balloons.filter((b) => b.t > 0);
  for (const sc of g.scatters) {
    if (sc.land > 0) {
      sc.land -= dt;
      if (sc.land <= 0) landScatter(g, sc);
    }
  }
  // walkers drop crumbs as they cross
  for (const wk of g.walkers) {
    wk.x += wk.vx * dt;
    wk.y += wk.vy * dt;
    wk.drop -= dt;
    const onScreen = wk.x > a.x0 && wk.x < a.x1;
    if (onScreen && wk.drop <= 0) {
      if (wk.kind === 'sled') {
        wk.drop = 0.05 / TUNE.crumbScale;
        addCrumb(g, wk.x - Math.sign(wk.vx) * rnd(g, 4, 14), wk.y + rnd(g, -3, 5), false, null);
        g.stats.tossed++;
      } else if (wk.kind === 'kid') {
        wk.drop = 0.08 / (wk.more || 1) / TUNE.crumbScale;
        addCrumb(g, wk.x + rnd(g, -6, 6), wk.y + rnd(g, 2, 8), false, null);
        g.stats.tossed++;
      } else {
        wk.drop = 0.035 / TUNE.crumbScale;
        addCrumb(g, wk.x - rnd(g, 0, wk.len), wk.y + rnd(g, 12, 56), false, null);
        g.stats.tossed++;
      }
    }
  }
  g.walkers = g.walkers.filter((wk) => wk.x > a.x0 - 214 && wk.x < a.x1 + 214);
  // eggs
  for (const e of g.eggs) {
    e.t -= dt;
    if (e.t <= 0) {
      for (let i = 0; i < e.n; i++) {
        const p = makeOwn(g, 'chick', HELPERS.chick, e.x + rnd(g, -4, 4), e.y + rnd(g, -3, 3));
        p.life = rnd(g, TUNE.chickLife * 0.8, TUNE.chickLife * 1.2);
        p.z = 0;
        p.landed = true;
        g.flock.push(p);
      }
      g.stats.ability.hatch++;
      g.events.push({ type: 'hatch', x: e.x, y: e.y, n: e.n });
    }
  }
  g.eggs = g.eggs.filter((e) => e.t > 0);

  const eatenAt = [];
  const reserved = new Set();
  for (const p of g.flock) if (p.target) reserved.add(p.target.id);

  // owned pigeons
  for (const p of g.flock) {
    p.phase += dt;
    p.peck = Math.max(0, p.peck - dt);
    p.dash = Math.max(0, p.dash - dt);
    if (p.delay > 0) {
      p.delay -= dt;
      continue;
    }
    if (!p.landed) {
      p.z = Math.max(0, p.z - 220 * dt);
      if (p.z === 0) {
        p.landed = true;
        g.events.push({ type: 'summon', x: p.x, y: p.y, kind: p.type });
      }
      continue;
    }
    // timed abilities run even while eating
    if (p.ability === 'call' || p.ability === 'egg') {
      p.cd -= dt;
      if (p.cd <= 0) {
        const lv = g.rs.rl?.[p.type] || 1;
        if (p.ability === 'call') {
          p.cd = TUNE.callEvery / lvRate(lv);
          const n = Math.min((g.tr.has('chorus') ? TUNE.callN * 2 : TUNE.callN) + lv - 1, TUNE.maxGuests - g.guests);
          for (let i = 0; i < n; i++) {
            const e = edgePoint(g);
            const q = makeOwn(g, 'guest', HELPERS.guest, e.x, e.y);
            q.z = 40;
            q.fly = true;
            q.landed = true;
            q.tx = clamp(p.x + rnd(g, -30, 30), a.x0, a.x1);
            q.ty = offGap(g, clamp(p.y + rnd(g, -30, 30), a.y0, a.y1), p.y);
            q.life = rnd(g, TUNE.guestLife * 0.8, TUNE.guestLife * 1.2);
            g.flock.push(q);
          }
          g.guests += n;
          if (n > 0) {
            g.stats.ability.call++;
            g.events.push({ type: 'call', x: p.x, y: p.y, n });
          }
        } else {
          p.cd = TUNE.eggEvery / lvRate(lv);
          const n = g.tr.has('twins') ? 2 : 1;
          if (g.chicks + n <= TUNE.maxChicks) {
            g.chicks += n;
            g.eggs.push({ id: g.nextId++, x: p.x, y: p.y + 2, t: TUNE.hatchTime, n });
            g.events.push({ type: 'lay', x: p.x, y: p.y });
          }
        }
      }
    }
    // flying: guests coming in, hops over a prop, flights home across the tracks, and scatters
    // from a tap (out to p.tx, then back to p.loop)
    if (p.fly) {
      const d = moveToward(p, p.tx, p.ty, p.loop || p.back ? 230 : 150, dt);
      p.z = p.loop ? Math.min(70, p.z + 160 * dt) : Math.min(p.back ? 70 : 40, d * 0.3, p.z + 160 * dt);
      if (p.loop && d < 14) {
        p.tx = p.loop.x;
        p.ty = p.loop.y;
        p.loop = null;
        p.back = true;
      } else if (d < 2) {
        p.back = false;
        p.fly = false;
        p.z = 0;
      }
      continue;
    }
    if (spooked(g, p, dt)) continue;
    if (p.chew > 0) {
      p.chew -= dt;
      if (p.chew <= 0) {
        let got = 0;
        const rr = p.eatRadius * p.eatRadius;
        for (const c of g.crumbs) {
          if (got >= p.bite) break;
          if (!c.taken && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < rr) {
            take(g, c, 'own', p.credit);
            eatenAt.push(c);
            got++;
          }
        }
        if (got) {
          p.peck = 0.25;
          p.pecks++;
          if (p.type === 'swift' && g.tr.has('dash')) p.dash = 0.8;
          const pouter = p.type === 'pouter';
          const every = pouter ? Math.max(2, TUNE.pouterEvery - ((g.rs.rl?.pouter || 1) - 1)) : TUNE.gulpEvery;
          if (p.ability === 'gulp' && p.pecks % every === 0) {
            const G = pouter && g.tr.has('bigGulp') ? TUNE.bigGulp : TUNE.gulp;
            let n = 0;
            for (const c of g.crumbs) {
              if (n >= G.cap) break;
              if (!c.taken && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < G.r * G.r) {
                take(g, c, 'own', p.credit);
                eatenAt.push(c);
                n++;
              }
            }
            g.stats.ability.gulp++;
            g.events.push({ type: 'gulp', x: p.x, y: p.y, r: G.r, n });
            if (g.tr.has('scare')) for (const r of g.rivals) if (r.state === 'roam' && Math.hypot(r.x - p.x, r.y - p.y) < 70) flee(g, r, p.x, p.y);
          }
          if (p.ability === 'gild' && p.pecks % Math.max(2, TUNE.gildEvery - ((g.rs.rl?.golden || 1) - 1)) === 0) {
            let n = 0;
            for (const c of g.crumbs) {
              if (!c.taken && !c.gold && (c.x - p.x) ** 2 + (c.y - p.y) ** 2 < TUNE.gildR * TUNE.gildR) {
                c.gold = true;
                n++;
              }
            }
            g.stats.ability.gild++;
            g.events.push({ type: 'gild', x: p.x, y: p.y, r: TUNE.gildR, n });
          }
        }
        p.target = null;
      }
      continue;
    }
    // bully: chase rivals off before eating
    if (p.ability === 'shoo') {
      if (p.hunt && p.hunt.state !== 'roam') p.hunt = null;
      if (!p.hunt && (p.look = (p.look || 0) - dt) <= 0) {
        let best = null;
        const sr = TUNE.shooRange * (1 + 0.2 * ((g.rs.rl?.bully || 1) - 1));
        let bd = sr * sr;
        for (const r of g.rivals) {
          if (r.state !== 'roam' || zoneOf(g, r.y) !== zoneOf(g, p.y)) continue;
          const d = (r.x - p.x) ** 2 + (r.y - p.y) ** 2;
          if (d < bd) {
            bd = d;
            best = r;
          }
        }
        p.hunt = best;
      }
      if (p.hunt) {
        const d = moveToward(p, p.hunt.x, p.hunt.y, p.speed * 1.4, dt);
        if (d < 9) {
          const r = p.hunt;
          flee(g, r, p.x, p.y);
          if (g.tr.has('drop')) for (let i = 0; i < 3; i++) addCrumb(g, r.x + rnd(g, -8, 8), r.y + rnd(g, -5, 5), false, null);
          g.stats.ability.shoo++;
          g.events.push({ type: 'shoo', x: r.x, y: r.y, duck: r.kind === 'duck' });
          p.hunt = null;
          p.look = 1.0; // eat a little before the next chase
        }
        p.x = clamp(p.x, a.x0, a.x1);
        p.y = clamp(p.y, a.y0, a.y1);
        continue;
      }
    }
    if (p.target && p.target.taken) p.target = null;
    // home is beyond the tracks: fly over
    const zp = zoneOf(g, p.y);
    if (!p.target && p.hx !== undefined && zp !== zoneOf(g, p.hy)) {
      p.fly = true;
      p.tx = p.hx;
      p.ty = p.hy;
      p.pre = null;
      continue;
    }
    if (!p.target && (p.lookC = (p.lookC || 0) - dt) <= 0) {
      p.lookC = 0.2;
      const c = p.hx !== undefined
        ? nearest(g, p.x, p.y, 520, (c) => !reserved.has(c.id) && Math.abs(c.x - p.hx) < g.patch && Math.abs(c.y - p.hy) < g.patch && zoneOf(g, c.y) === zp && !trainNear(g, c.x, c.y), 0.35)
        : nearest(g, p.x, p.y, 520, (c) => !reserved.has(c.id) && zoneOf(g, c.y) === zp && !trainNear(g, c.x, c.y), 0.35);
      if (c) {
        p.target = c;
        p.lookC = 0;
        p.pre = null;
        reserved.add(c.id);
      }
    }
    const spd = p.speed * (p.dash > 0 ? 1.6 : 1);
    if (p.target) {
      const d = moveToward(p, p.target.x, p.target.y, spd, dt);
      if (d < Math.max(3, p.eatRadius * 0.5)) {
        p.chew = p.eatTime;
        // crowned pigeon caught: pecking together is faster for everyone
        if (g.tr.has('together')) {
          let near = 0;
          for (const q of g.flock) if (q !== p && q.landed && Math.abs(q.x - p.x) < 18 && Math.abs(q.y - p.y) < 18 && ++near >= 2) break;
          if (near >= 2) {
            p.chew *= Math.max(0.45, 0.75 - 0.06 * ((g.rs.rl?.crowned || 1) - 1));
            g.stats.ability.together++;
          }
        }
        p.vx = p.vy = 0;
      }
    } else if (p.pre && p.pre.land > 0) {
      moveToward(p, p.pre.x, p.pre.y, spd, dt);
    } else {
      p.pre = null;
      p.retarget -= dt;
      if (p.retarget <= 0) {
        p.retarget = rnd(g, 0.8, 2.2);
        // stroll, drifting back home when far from it
        const far = p.hx !== undefined && Math.hypot(p.x - p.hx, p.y - p.hy) > g.patch * 0.35;
        const bx = far ? p.x + (p.hx - p.x) * 0.5 : p.x;
        const by = far ? p.y + (p.hy - p.y) * 0.5 : p.y;
        p.tx = clamp(bx + rnd(g, -30, 30), a.x0, a.x1);
        p.ty = offGap(g, clamp(by + rnd(g, -30, 30), a.y0, a.y1), p.y);
      }
      moveToward(p, p.tx, p.ty, p.speed * TUNE.idleWalk, dt);
    }
    p.x = clamp(p.x, a.x0, a.x1);
    p.y = offGap(g, clamp(p.y, a.y0, a.y1));
  }

  // guests and grown chicks fly off after a while (endless play): the herald and the hen keep working
  if (g.endless) {
    let gone = 0;
    for (const p of g.flock) {
      if (p.life === undefined) continue;
      p.life -= dt;
      if (p.life > 0 || p.chew > 0) continue;
      const ang = -Math.PI / 2 + rnd(g, -0.9, 0.9);
      g.leavers.push({ id: p.id, type: p.type, x: p.x, y: p.y, z: p.z || 0, dir: p.dir, vx: 0, vy: 0, peck: 0, chew: 0, tx: p.x + Math.cos(ang) * 700, ty: p.y + Math.sin(ang) * 700, t: 0 });
      if (p.type === 'guest') g.guests--;
      else g.chicks--;
      p.gone = true;
      gone++;
    }
    if (gone) g.flock = g.flock.filter((p) => !p.gone);
  }
  // swapped-away pigeons fly off
  for (const l of g.leavers) {
    l.t += dt;
    l.z = Math.min(60, l.z + 60 * dt);
    moveToward(l, l.tx, l.ty, 170, dt);
  }
  if (g.leavers.length) g.leavers = g.leavers.filter((l) => l.t < 4);
  // rivals
  for (const r of g.rivals) {
    r.phase += dt;
    r.peck = Math.max(0, r.peck - dt);
    if (r.state === 'flee') {
      // shooed by a tap: up fast and away
      r.z = Math.min(r.fast ? 90 : 60, r.z + (r.fast ? 200 : 60) * dt);
      moveToward(r, r.tx, r.ty, r.fast ? 300 : 170, dt);
      continue;
    }
    if (r.state === 'arrive') {
      const d = moveToward(r, r.tx, r.ty, r.loop || r.back ? 230 : 140, dt);
      r.z = r.loop ? Math.min(70, r.z + 160 * dt) : Math.min(r.back ? 70 : 40, d * 0.3, r.z + 160 * dt);
      if (r.loop && d < 14) {
        r.tx = r.loop.x;
        r.ty = r.loop.y;
        r.loop = null;
        r.back = true;
      } else if (d < 2) {
        r.back = false;
        r.state = 'roam';
        r.z = 0;
      }
      continue;
    }
    if (spooked(g, r, dt)) continue;
    if (r.chew > 0) {
      r.chew -= dt;
      if (r.chew <= 0) {
        let got = 0;
        for (const c of g.crumbs) {
          if (got >= r.bite) break;
          if (!c.taken && Math.abs(c.x - r.x) < r.eatRadius && Math.abs(c.y - r.y) < r.eatRadius) {
            take(g, c, 'rival');
            got++;
            if (g.events.length < 200) g.events.push({ type: 'steal', x: c.x, y: c.y });
          }
        }
        if (got) r.peck = 0.25;
        r.target = null;
      }
      continue;
    }
    if (r.target && r.target.taken) r.target = null;
    if (!r.target) {
      r.retarget -= dt;
      if (r.retarget <= 0) {
        r.retarget = rnd(g, 0.3, 0.8);
        const zr = zoneOf(g, r.y);
        r.target = nearest(g, r.x, r.y, 200, (c) => zoneOf(g, c.y) === zr && !trainNear(g, c.x, c.y));
        if (!r.target) {
          r.tx = clamp(r.x + rnd(g, -50, 50), a.x0, a.x1);
          r.ty = offGap(g, clamp(r.y + rnd(g, -50, 50), a.y0, a.y1), r.y);
        }
      }
    }
    if (r.target) {
      const d = moveToward(r, r.target.x, r.target.y, r.speed, dt);
      if (d < 3) r.chew = r.eatTime;
    } else moveToward(r, r.tx, r.ty, r.speed * 0.45, dt);
  }
  // rivals that fled come back later from an edge
  const gone = g.rivals.filter((r) => r.state === 'flee' && (r.x < a.x0 - 74 || r.x > a.x1 + 74 || r.y < a.y0 - 74 || r.y > a.y1 + 74));
  for (const r of gone) g.respawn.push({ t: TUNE.rivalRespawn, kind: r.kind });
  if (gone.length) g.rivals = g.rivals.filter((r) => !gone.includes(r));
  for (const s of g.respawn) {
    s.t -= dt;
    if (s.t <= 0) {
      const e = edgePoint(g);
      const r = makeRival(g, s.kind, e.x, e.y, true);
      r.tx = rnd(g, a.x0 + 20, a.x1 - 20);
      r.ty = groundY(g, a.y0 + 20, a.y1 - 20, g.rand());
      g.rivals.push(r);
    }
  }
  g.respawn = g.respawn.filter((s) => s.t > 0);

  updateCritters(g, dt, a);
  separate(g, g.flock, 8, 30, dt);
  // a passing train: whatever is still in its strip (landing, fluttering, pushed by the crowd) is
  // kept below it, far enough that no head overlaps the carriages
  for (const wk of g.walkers) {
    if (wk.kind !== 'train') continue;
    const minY = wk.y + TUNE.trainBelow;
    for (const p of g.flock.concat(g.rivals)) {
      if (p.y < minY && p.y > wk.y - 30 && p.x > wk.x - wk.len - 30 && p.x < wk.x + 70 && !(p.state === 'flee' && p.z > 20)) {
        p.y = minY;
        if (p.spook <= 0 || p.spook === undefined) startle(g, p, wk);
      }
    }
  }
  // nobody on foot stays inside a prop (spawned there, or standing still while it was nudged)
  for (const p of g.flock.concat(g.rivals)) {
    if (p.z > 2 || p.fly || p.delay > 0 || p.landed === false || p.state === 'flee' || p.state === 'arrive') continue;
    const [sx, sy] = steer(p, 0, 0);
    p.x += sx;
    p.y = offGap(g, p.y + sy);
    // pinned against a prop (or a jam of them) on the way somewhere: hop over it, as pigeons do
    if (p.chew > 0 || p.spook > 0) {
      p.stT = 0;
      continue;
    }
    if ((p.stT = (p.stT || 0) + dt) < TUNE.stuckTime) continue;
    const goal = p.target || p.hunt || (p.pre && p.pre.land > 0 ? p.pre : null) || { x: p.tx, y: p.ty };
    if (p.stX !== undefined && Math.hypot(p.x - p.stX, p.y - p.stY) < 3 && Math.hypot(goal.x - p.x, goal.y - p.y) > 6) hop(p, goal.x, goal.y);
    p.stT = 0;
    p.stX = p.x;
    p.stY = p.y;
  }

  visit(g, dt);
  if (eatenAt.length) g.events.push({ type: 'eat', n: eatenAt.length, at: eatenAt.map((c) => ({ x: c.x, y: c.y, kind: c.kind, gold: c.gold, v: c.val || 0 })), total: g.total });
  g.crumbs = g.crumbs.filter((c) => !c.taken);
  // emptied piles; basic ×25: an emptied pile calls more bread
  g.signalT = Math.max(0, g.signalT - dt);
  for (const sc of g.scatters) {
    if (sc.landed && sc.left <= 0 && !sc.done) {
      sc.done = true;
      // a pile picked clean: its whole worth pops up
      if (sc.got > 0 && sc.count >= 8) g.events.push({ type: 'clear', x: sc.x, y: sc.y, v: sc.got, kind: sc.kind });
      if (g.tr.has('signal') && sc.kind !== 'signal' && g.signalT <= 0) {
        const lv = g.rs.rl?.fantail || 1;
        g.signalT = 3 / lvRate(lv);
        g.stats.ability.signal++;
        g.events.push({ type: 'signal', x: sc.x, y: sc.y });
        spawnScatter(g, { kind: 'signal', count: 8 + 2 * lv, x: clamp(sc.x + rnd(g, -40, 40), a.x0 + 20, a.x1 - 20), y: clamp(sc.y + rnd(g, -30, 30), a.y0 + 20, a.y1 - 20) });
      }
    }
  }
  g.scatters = g.scatters.filter((sc) => !sc.done);

  if (g.timeLeft <= 0) {
    g.timeLeft = 0;
    g.phase = 'over';
    g.events.push({ type: 'over', total: g.total, eaten: g.eaten });
  }
  return g;
}

// ---------- rare visitors ----------
// one at a time: flies in to an open spot in view, potters about, flies off after a while
function visit(g, dt) {
  const a = area(g);
  // flower pigeon caught: a pile of bread now and then
  const fl = g.rs.rl?.flower || 0;
  if (fl) {
    g.rainT = (g.rainT ?? 20) - dt;
    if (g.rainT <= 0) {
      g.rainT = 20 / lvRate(fl);
      spawnScatter(g, { kind: 'rain', count: Math.round(18 * areaMul(g) ** 0.5) });
      g.events.push({ type: 'rain' });
    }
  }
  const v = g.visitor;
  if (!v) {
    const all = g.rs.pool || [];
    if (!all.length) return;
    g.visitT -= dt;
    if (g.visitT > 0) return;
    // the tier first: the rarest one this map has whose chance comes up, else a plain rare
    let tier = 'rare';
    const roll = g.rand();
    let edge = 0;
    for (const t of [...TIERS].reverse()) {
      if (!t.odds || !all.some((r) => r.tier === t.id)) continue;
      edge += t.odds;
      if (roll < edge) {
        tier = t.id;
        break;
      }
    }
    let pool = all.filter((r) => r.tier === tier).map((r) => r.id);
    if (!pool.length) {
      tier = all[0].tier;
      pool = all.filter((r) => r.tier === tier).map((r) => r.id);
    }
    // kinds not caught yet come more often; maxed ones seldom
    const w = pool.map((id) => ((g.rs.rl?.[id] || 0) === 0 ? 4 : g.rs.rl[id] >= 5 ? 0.5 : 1.5));
    let pick = g.rand() * w.reduce((n, x) => n + x, 0);
    let kind = pool[0];
    for (let i = 0; i < pool.length; i++) if ((pick -= w[i]) <= 0) {
      kind = pool[i];
      break;
    }
    const stay = TIERS.find((t) => t.id === tier).stay * (g.rs.stayMul || 1);
    // a rare that a decor brings lands by it (in front, a little to the side)
    const dk = decorFor(kind);
    const ds = dk && g.decorSpots?.[dk.id];
    const at = ds ? { x: clamp(ds.x + (g.rand() < 0.5 ? -1 : 1) * rnd(g, 8, 18), area(g).x0, area(g).x1), y: clamp(ds.y + rnd(g, 17, 24), area(g).y0, area(g).y1) } : freeSpot(g, 40);
    const e = edgePoint(g);
    g.visitor = { id: g.nextId++, type: kind, x: e.x, y: e.y, z: 60, tx: at.x, ty: at.y, vx: 0, vy: 0, dir: Math.atan2(at.y - e.y, at.x - e.x), peck: 0, chew: 0, state: 'in', t: stay, tier, walk: 0 };
    g.events.push({ type: 'visitIn', kind, tier });
    return;
  }
  if (v.state === 'in' || v.state === 'out') {
    const d = moveToward(v, v.tx, v.ty, v.state === 'in' ? 170 : 200, dt);
    v.z = v.state === 'in' ? Math.min(60, d * 0.35) : Math.min(70, v.z + 140 * dt);
    if (v.state === 'in' && d < 2) {
      v.state = 'stay';
      v.z = 0;
      v.vx = v.vy = 0;
      g.events.push({ type: 'visitLand', kind: v.type, tier: v.tier, x: v.x, y: v.y });
    } else if (v.state === 'out' && d < 4) {
      g.visitor = null;
      g.visitT = rnd(g, TUNE.visitMin, TUNE.visitMax) * (g.rs.visitMul || 1);
    }
    return;
  }
  // staying: a few steps now and then, pecking in between
  v.t -= dt;
  v.peck = Math.max(0, v.peck - dt);
  v.chew = Math.max(0, v.chew - dt);
  v.walk -= dt;
  if (v.walk <= 0) {
    v.walk = rnd(g, 1.2, 2.6);
    if (g.rand() < 0.5) {
      v.tx = clamp(v.x + rnd(g, -24, 24), a.x0 + 20, a.x1 - 20);
      v.ty = offGap(g, clamp(v.y + rnd(g, -14, 14), a.y0 + 20, a.y1 - 20), v.y);
    } else v.chew = 0.6;
  }
  if (v.chew <= 0 && Math.hypot(v.tx - v.x, v.ty - v.y) > 1.5) moveToward(v, v.tx, v.ty, 40, dt);
  else v.vx = v.vy = 0;
  if (v.t <= 0) {
    const e = edgePoint(g);
    v.state = 'out';
    v.tx = e.x;
    v.ty = e.y;
    g.events.push({ type: 'visitOut', kind: v.type });
  }
}

// a tap at (x, y), r: how near counts. The visitor is caught (a gold pile drops where it stood)
// and the game adds it to the save (meta catchRare) and the flock (syncSave). Returns its kind.
export function catchVisitor(g, x, y, r) {
  const v = g.visitor;
  if (!v || v.state === 'out') return null;
  if (Math.hypot(v.x - x, (v.y - v.z * 0.6 - y) * 0.9) > r) return null;
  g.visitor = null;
  g.visitT = rnd(g, TUNE.visitMin, TUNE.visitMax) * (g.rs.visitMul || 1);
  const a = area(g);
  spawnScatter(g, { kind: 'cake', gold: true, count: 14, x: clamp(v.x, a.x0 + 20, a.x1 - 20), y: clamp(v.y + 6, a.y0 + 20, a.y1 - 20), flight: 0.05 });
  g.events.push({ type: 'catch', kind: v.type, tier: v.tier, x: v.x, y: v.y });
  g.caught = { kind: v.type, x: v.x, y: v.y };
  return v.type;
}

function separate(g, list, radius, strength, dt) {
  const a = area(g);
  const cell = 10;
  const grid = new Map();
  for (const p of list) {
    if (!p.landed || p.fly) continue;
    const k = ((p.x / cell) | 0) * 4096 + ((p.y / cell) | 0);
    let arr = grid.get(k);
    if (!arr) grid.set(k, (arr = []));
    arr.push(p);
  }
  const r2 = radius * radius;
  for (const p of list) {
    if (!p.landed || p.fly || p.chew > 0) continue;
    const cx = (p.x / cell) | 0;
    const cy = (p.y / cell) | 0;
    let px = 0;
    let py = 0;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const arr = grid.get((cx + ox) * 4096 + (cy + oy));
        if (!arr) continue;
        for (const q of arr) {
          if (q === p) continue;
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < r2 && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            px += (dx / d) * (radius - d);
            py += (dy / d) * (radius - d);
          }
        }
      }
    }
    // the nudge also respects the walk area and solid props
    const [sx, sy] = steer(p, px * strength * dt, py * strength * dt);
    p.x = clamp(p.x + sx, a.x0, a.x1);
    p.y = clamp(p.y + sy, a.y0, a.y1);
  }
}

export function drainEvents(g) {
  const e = g.events;
  g.events = [];
  return e;
}
