// Rules and input only. Meters/seconds are prototype units, not vehicle physics.
// The road is a traffic jam (v0.7). A car you ram is launched like a billiard
// ball and wrecks whatever it reaches. Nothing here is random after the
// player acts: the same hit always produces the same pile-up.
// v0.8: more kinds of car, each with its own answer (ram it, dodge it, snipe
// it, chase it), and oil that visibly runs down between refuels.
export const TYPES = {
  compact: { width: 1.65, length: 3.5, mass: 1, score: 20, color: 0x42b69e },
  van: { width: 1.9, length: 4.3, mass: 1.5, score: 30, color: 0xe9bd51 },
  // Too heavy to ram: costs hull unless fever is running or something explodes.
  // `block` is the hull lost by ramming it; `heavy` also shrugs off flying cars.
  truck: { width: 2.3, length: 6.4, mass: 4, score: 100, color: 0x566573, heavy: true, block: 30 },
  // Blows up when wrecked and throws its neighbours outward.
  tanker: { width: 2.05, length: 5.6, mass: 2.5, score: 60, color: 0xe2553d, explosive: true },
  // Rammed, it ploughs down its lane like a bowling ball: everything it
  // reaches is knocked aside, trucks included.
  bus: { width: 2.2, length: 7, mass: 3, score: 80, color: 0x3f6fb5, bowl: true },
  // Weaves across the open road between jams. Do not touch it: throw a car at it.
  patrol: { width: 1.7, length: 3.6, mass: 1, score: 80, color: 0xf4f1e6, block: 20 },
  // The refuel: sits in the thin lane, away from the crowd.
  fuel: { width: 1.75, length: 3.8, mass: 1.2, score: 40, color: 0x5fb04a, oil: 14 },
  // Wrecked, it spins across the road like a pinball, banking off the
  // guardrails and off trucks, and sweeps every lane it crosses.
  racer: { width: 1.7, length: 3.7, mass: .8, score: 60, color: 0x7d5bd6, pin: true },
  // v0.12: each stretch of road has its own cars.
  // Wrecked, the cars it carries spill up the road and wreck what they reach.
  carrier: { width: 2.3, length: 7.6, mass: 3.5, score: 80, color: 0xd9793a, spill: 4 },
  // Wrecked, its drum breaks loose and rolls up the road two lanes wide.
  mixer: { width: 2.3, length: 6, mass: 3.5, score: 80, color: 0xe0a93b, drum: true },
  // Wrecked, the car on its hook swings out across the road, away from the side it was hit on.
  tow: { width: 2, length: 8, mass: 2.5, score: 60, color: 0xf0c53a, whip: true },
  // The repair: gives hull back, and waits in the thin lane like the fuel car.
  ambulance: { width: 1.9, length: 4.4, mass: 1.5, score: 40, color: 0x7cc6ee, repair: 12 },
  // Rare. Pays parts on top of the run's count.
  cash: { width: 2, length: 4.6, mass: 2.2, score: 100, color: 0x27386a, parts: 8 },
  // Roadworks: a closed lane. Costs hull like a truck, a little less.
  barrier: { width: 2.6, length: 1.4, mass: 2, score: 30, color: 0xf08a2e, heavy: true, block: 14 },
  // A carrier once its cars have come off, and those cars in their own colours. Never part of the traffic.
  rack: { width: 2.3, length: 7.6, mass: 3, score: 0, color: 0xd9793a },
  cargoA: { width: 1.65, length: 3.5, mass: 1, score: 20, color: 0xe9bd51 },
  cargoB: { width: 1.65, length: 3.5, mass: 1, score: 20, color: 0xe2553d },
  cargoC: { width: 1.65, length: 3.5, mass: 1, score: 20, color: 0x7d5bd6 },
  // A tow truck once its car is off the hook.
  towcab: { width: 2, length: 4.3, mass: 2, score: 0, color: 0xf0c53a },
  // The mixer's drum. Never part of the traffic.
  drum: { width: 5.4, length: 2.4, mass: 4, score: 0, color: 0xe9e2d0, roller: true }
};
// Five stretches of road, one per stage. Each has two cars of its own; compacts, vans,
// trucks and fuel cars are everywhere. Every run starts in the city; each later stage
// draws another stretch at random, never the one just driven.
export const ZONES = Object.freeze([
  { id: 'city', name: '시내', stars: ['bus', 'ambulance'], procession: 'buses', odds: { bus: .5, ambulance: .3, tanker: .12 } },
  { id: 'industry', name: '공단', stars: ['tanker', 'mixer'], procession: 'convoy', odds: { tanker: .6, mixer: .4, bus: .06 } },
  { id: 'highway', name: '고속도로', stars: ['racer', 'carrier'], procession: 'racers', odds: { racer: .5, carrier: .4, tanker: .1 } },
  { id: 'works', name: '공사 구간', stars: ['tow', 'barrier'], procession: ['works', 'trucks'], odds: { tow: .45, barrier: .5, tanker: .15 } },
  { id: 'checkpoint', name: '단속 구간', stars: ['patrol', 'cash'], procession: 'patrols', odds: { cash: .35, patrol: .3, tanker: .15, bus: .08 } }
].map(Object.freeze));
// The road as it was before v0.12: every older car anywhere, none of the new ones. Kept so the two can be compared.
export const CLASSIC = Object.freeze({ id: 'classic', name: '', stars: [], procession: ['buses', 'convoy', 'trucks', 'racers', 'patrols'], odds: { tanker: .28, bus: .22, racer: .2 } });
export const zoneOf = s => s.classic ? CLASSIC : ZONES[s.zone] || ZONES[0];
// The next stretch: any open one except the one just driven.
function nextZone(s) {
  if (s.zones <= 1 || s.classic) return 0;
  const pick = Math.floor(random(s) * (s.zones - 1)); return pick >= s.zone ? pick + 1 : pick;
}
export const WHIP_TIME = 1.3;       // seconds a rammed tow truck and its car spin round each other
export const WHIP_TURNS = 2;        // how many times round
export const WHIP_REACH = 3.4;      // each end's distance from the middle of the chain: one lane to either side
export const WHIP_LEAD = 12;        // how much faster than the player the pair travels meanwhile
export const ROLL_TIME = 1.7;       // seconds a loose drum keeps rolling
export const ROLL_LEAD = 18;        // how much faster than the player it travels
export const PLAYER = { z: 6, width: 1.7, length: 3.6, limit: 4.5 };
export const STEP = 1 / 120;
export const FEVER_DURATION = 6;
export const FEVER_WARNING = 1.5;  // seconds of notice before trucks are walls again
export const LANES = [-3.2, 0, 3.2];
export const ROW_GAP = 5.4;
export const WALL = 4.5;          // guardrail: wrecks bank off it
export const LETHAL_SPEED = 15;   // a slower wreck no longer breaks cars
export const BLAST_RADIUS = 6.5;
export const TRUCK_DAMAGE = TYPES.truck.block;
export const STAGE_OIL = 18;     // refuel for clearing a stage
export const BOWL_TIME = 2.6;      // seconds a rammed bus keeps ploughing down its lane
export const BOWL_LEAD = 24;       // how much faster than the player it travels
export const PIN_TIME = 1.7;        // seconds a sports car keeps bouncing across the road
export const PIN_SPEED = 46;       // sideways
export const PIN_LEAD = 8;         // how much faster than the player it creeps ahead
export const CRASH_SPEED = .2;    // share of speed kept after hitting a truck or patrol car
export const FADE = .45;         // seconds a spent wreck takes to crumble away
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const heatStage = combo => combo >= 40 ? 3 : combo >= 20 ? 2 : combo >= 8 ? 1 : 0;

// In-run upgrades offered after every cleared stage. Levels stack.
export const PERKS = Object.freeze([
  { id: 'ram', name: '강철 범퍼', desc: '받은 차가 더 세게 날아간다', max: 3 },
  { id: 'heavy', name: '묵직한 한 방', desc: '날아간 차가 더 멀리 부수고 간다', max: 3 },
  { id: 'wide', name: '넓은 날개', desc: '내 차가 닿는 폭이 넓어진다', max: 3 },
  { id: 'ignite', name: '불꽃 연쇄', desc: '연쇄로 부서진 차가 작게 폭발한다', max: 3 },
  { id: 'siphon', name: '연료 회수', desc: '오일을 더 많이 얻는다', max: 3 },
  { id: 'armor', name: '장갑판', desc: '트럭·순찰차에 덜 다친다', max: 2 },
  { id: 'nitro', name: '니트로', desc: '부스터가 더 오래 간다', max: 3 },
  { id: 'repair', name: '긴급 수리', desc: '내구도를 회복한다', max: 99 }
].map(Object.freeze));

export function createRun(seed = 1947, capacities = {}) {
  const safe = v => Number.isFinite(v) ? clamp(Math.floor(v), 1, 10000) : 100;
  const maxOil = safe(capacities.oil), maxHull = safe(capacities.hull);
  const s = { status: 'running', time: 0, elapsed: 0, distance: 0, speed: 0, x: 0, vx: 0,
    oil: maxOil, hull: maxHull, maxOil, maxHull, score: 0, kills: 0, crashes: 0,
    combo: 0, comboTimer: 0, bestCombo: 0, bestCascade: 0, booms: 0,
    // Garage "밀어내기": each level launches cars 8% harder.
    chainLimit: Number.isFinite(capacities.chainLimit) ? clamp(Math.floor(capacities.chainLimit), 1, 10) : 3,
    rewardBonus: Number.isInteger(capacities.rewardBonus) ? clamp(capacities.rewardBonus, 0, 150) : 0,
    vehicleId: capacities.vehicleId || 'starter',
    // A car's own trait, on top of anything picked up during the run.
    traits: { reach: trait(capacities.reach, 1), fever: trait(capacities.fever, 5), charge: trait(capacities.charge, 1), armor: trait(capacities.armor, .9),
      refuel: trait(capacities.refuel, 20), thrift: Number.isFinite(capacities.thrift) ? clamp(capacities.thrift, -.5, .5) : 0,
      // pace: share added to road speed; grip: share of the crash slowdown shrugged off;
      // patrolRam: patrol cars are rammed and flung like any other car.
      pace: Number.isFinite(capacities.pace) ? clamp(capacities.pace, -.3, .5) : 0, grip: trait(capacities.grip, 1), patrolRam: capacities.patrolRam === true,
      // fuelLuck: extra chance of a fuel car per jam; bowlRam: seconds a rammed car ploughs down
      // its lane like a bus; feverBlast: radius of the blast that opens each fever.
      fuelLuck: trait(capacities.fuelLuck, .6), bowlRam: trait(capacities.bowlRam, 2), feverBlast: trait(capacities.feverBlast, 14),
      // truckRam: trucks and patrol cars still cost hull, but they are wrecked and flung.
      truckRam: capacities.truckRam === true,
      // stomp: radius of the shove a ram gives the cars beside it (trucks and patrol cars excepted).
      stomp: trait(capacities.stomp, 6),
      // patrolLuck: extra chance of a patrol stretch between jams; patrolCharge: booster meter gained by ramming one.
      patrolLuck: trait(capacities.patrolLuck, .6), patrolCharge: trait(capacities.patrolCharge, 100) },
    targets: [], wrecks: [], groups: [], events: [], serial: 0,
    cascades: {}, cascadeSerial: 0, pendingBlasts: [],
    stage: 1, perks: {}, choice: null,
    charge: 0, feverReady: false, feverRemaining: 0, feverCount: 0, feverKills: 0,
    coasting: false, coastRemaining: 0, clearAnnounced: false, revived: false,
    freeze: 0, recovery: 0, calm: 0,
    // Traffic generator state.
    spawning: true, rowAt: 0, rows: 0, blockRows: 10, gapRows: 0, blocks: 0,
    truckWait: 14, tankerRow: -1, busRow: -1, fuelRow: -1, patrolRow: -1, busy: [0, 0, 0], pattern: 'full', bandAt: 0,
    classic: capacities.classic === true,
    zones: Number.isInteger(capacities.zones) ? clamp(capacities.zones, 1, ZONES.length) : ZONES.length, zone: 0,
    extra: {}, closure: null, closureRow: -1, pendingSpills: [], side: 0, extraParts: 0, repairs: 0, spills: 0,
    refuels: 0, bowls: 0, smashes: 0, pinballs: 0, racerRow: -1, script: capacities.tutorial ? TUTORIAL.map(row => [...row]) : [], eventIn: 0, processions: 0,
    // The fever meter stays empty until the introduction has shown every car.
    tutorial: !!capacities.tutorial,
    seed: seed >>> 0, reason: null };
  return s;
}
const trait = (value, max) => Number.isFinite(value) ? clamp(value, 0, max) : 0;
function random(s) { s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0; return s.seed / 4294967296; }
const perk = (s, id) => s.perks[id] || 0;
export const cruiseSpeed = s => (34 + Math.min(s.time / 40, 1) * 4 + 2.2 * Math.min(s.stage - 1, 8)) * (1 + (s.traits?.pace ?? 0));
export const feverLength = s => FEVER_DURATION + 1.5 * perk(s, 'nitro') + s.traits.fever;
// Oil is a countdown you can see. It burns at a steady rate that climbs with
// the stage. A wrecked car pays back a little; fuel cars and cleared stages
// pay back a lot. Wrecking faster reaches the next refuel sooner.
export const fuelDrain = s => (4.5 + 1.2 * Math.min(s.stage - 1, 14)) * (1 - (s.traits?.thrift ?? 0));
export const siphon = s => 1 + .15 * perk(s, 'siphon');
export const fuelGain = s => .15 * siphon(s);
export const launchPower = s => (1 + .08 * (s.chainLimit - 3)) * (1 + .25 * perk(s, 'ram')) * (s.feverRemaining > 0 ? 1.3 : 1);
// Each stage asks for more wrecking before the next fever.
// The first fever comes quickly so every run reaches an upgrade choice.
export const chargeRate = s => (1 + s.traits.charge) / (.55 + .45 * Math.min(s.stage - 1, 12));
export const reachBonus = s => .3 * perk(s, 'wide') + s.traits.reach;

export function addTarget(s, type, x, z = -92) {
  const item = { id: ++s.serial, type, x, z };
  s.targets.push(item); return item;
}
// ---------------------------------------------------------------- traffic
// Rows of a jam arrive by distance. Each block crowds different lanes, so
// there is always a better line to read and follow. [left, centre, right]
// chance of a car per row; `band` slides its crowded lane across the road.
export const PATTERNS = Object.freeze({
  full: [.7, .7, .7], left: [.92, .7, .1], right: [.1, .7, .92],
  centre: [.14, .94, .14], split: [.9, .08, .9], band: null
});
const BAND = [0, 1, 2, 1];
function nextBlock(s) {
  const names = Object.keys(PATTERNS).filter(n => n !== s.pattern);
  s.blocks++; s.pattern = names[Math.floor(random(s) * names.length)];
  s.blockRows = 9 + Math.floor(random(s) * 7); s.bandAt = Math.floor(random(s) * 4);
  // A tanker in some blocks, more often as the stages rise.
  // Which special cars this block holds depends on the stretch of road.
  const odds = zoneOf(s).odds, lap = Math.floor((s.stage - 1) / 5), has = type => random(s) < (odds[type] || 0);
  const inside = () => 2 + Math.floor(random(s) * (s.blockRows - 4));
  s.tankerRow = random(s) < (s.classic ? Math.min(.6, .28 + .04 * (s.stage - 1)) : Math.min(.7, (odds.tanker || 0) + .04 * lap)) ? inside() : -1;
  s.fuelRow = random(s) < .2 + s.traits.fuelLuck ? 1 + Math.floor(random(s) * (s.blockRows - 2)) : -1;
  s.busRow = s.blocks > 1 && has('bus') ? s.blockRows - 1 - Math.floor(random(s) * 3) : -1;
  s.racerRow = has('racer') ? inside() : -1;
  s.extra = {};
  for (const type of ['carrier', 'mixer', 'tow', 'ambulance', 'cash']) if (has(type)) s.extra[type] = inside();
  s.closure = null; s.closureRow = has('barrier') ? s.blockRows - 2 - Math.floor(random(s) * 3) : -1;
}
// Where a special car is parked: in the crowd, in the thinnest lane, or anywhere.
const PLACE = { carrier: 'crowd', mixer: 'crowd', tow: 'crowd', ambulance: 'thin', cash: 'any' };
// Processions: one set piece per stage from the second on, a stretch of road
// built around a single kind of car. Rows are listed in the order they arrive.
const C = 'compact', B = 'bus', K = 'tanker', T = 'truck', F = 'fuel', R = 'racer', _ = null;
export const PROCESSIONS = Object.freeze({
  // Three buses, each at the head of its lane's crowd. One hit sets the rest off.
  buses: [[B, C, C], [_, C, C], [C, C, C], [C, C, C], [C, B, C], [C, _, C], [C, C, C], [C, C, C], [C, C, B], [C, C, _], [C, C, C], [C, C, C], [C, C, C]],
  // Tankers close enough to set each other off, zigzagging up the road.
  convoy: [[C, C, C], [K, C, C], [_, K, C], [C, _, K], [C, K, _], [K, _, C], [_, C, C], [C, C, C]],
  // Truck pairs with the open lane stepping across: weave through, refuel at the end.
  trucks: [[T, T, C], [_, _, C], [_, _, C], [_, C, C], [T, C, T], [_, C, _], [_, C, _], [C, C, _], [C, T, T], [C, _, _], [C, _, _], [C, C, _], [T, C, T], [_, C, _], [_, F, _]],
  // Sports cars scattered through a full road.
  racers: [[C, C, C], [C, R, C], [C, C, C], [C, C, C], ['carrier', C, C], [_, C, C], [C, C, C], [C, C, R], [C, C, C], [C, 'carrier', C], [C, _, C], [C, C, C]],
  // Roadworks: the closed lane steps across the road, with a tow truck in each opening.
  works: [['barrier', C, C], ['barrier', C, C], ['barrier', C, 'tow'], [_, C, _], [C, C, C], [C, C, 'barrier'], [C, C, 'barrier'], ['tow', C, 'barrier'], [_, C, _], [C, F, C], [C, C, C]],
  // A checkpoint: patrol cars sweeping an empty stretch, out of step with each other.
  // A cash van waits in the middle of it.
  patrols: [[_, _, _], ['patrol', 0], [_, _, _], [_, 'cash', _], [_, _, _], ['patrol', 2.1], [_, _, _], ['patrol', 4.2], [_, _, _]]
});
// The first run opens with one car of each kind, in the order worth learning.
// A `cue` row is empty road that announces the car about to appear; each
// lesson is long enough that its car is reached before the next is announced.
const lesson = (name, rows, total = 18) => [['cue', name], [_, _, _], ...rows,
  ...Array(Math.max(0, total - rows.length - 4)).fill([C, C, C]), [_, _, _], [_, _, _]];
// A stretch's new cars, met one at a time on a clear road the first time the stretch is driven.
// (The cars of the opening introduction are not repeated.)
const NEW_CARS = Object.freeze({
  ambulance: [[_, 'ambulance', _], [C, _, C]],
  mixer: [[_, 'mixer', _], [_, _, _], [C, C, C], [C, C, C]],
  carrier: [[_, 'carrier', _], [_, _, _], [C, C, C], [C, C, C]],
  tow: [[C, 'tow', C], [C, _, C], [C, C, C]],
  barrier: [['barrier', C, C], ['barrier', C, C], ['barrier', C, C]],
  cash: [[_, 'cash', _], [_, _, _], [C, C, C]]
});
// Starts those lessons for the stretch being driven. Returns the cars it will show.
export function teach(s, types = zoneOf(s).stars) {
  const fresh = types.filter(type => NEW_CARS[type]);
  if (!fresh.length || s.script.length) return [];
  s.script = fresh.flatMap(type => lesson(type, NEW_CARS[type], 12)).map(row => [...row]); s.tutorial = true;
  return fresh;
}
export const TUTORIAL = Object.freeze([
  ...lesson('compact', [[_, C, _], [_, C, _], [C, C, C]]),
  ...lesson('truck', [[C, T, C], [C, _, C], [C, _, C]]),
  ...lesson('fuel', [[_, _, F], [C, C, _]]),
  ...lesson('tanker', [[C, C, C], [C, K, C]]),
  // The bus ploughs far down its lane, so the car that follows it waits in another lane.
  ...lesson('bus', [[_, B, _], [_, _, _]]),
  ...lesson('racer', [[_, _, _], [R, _, C], [C, _, C]]),
  ['cue', 'patrol'], [_, _, _], [_, _, _], ['patrol', 0], [_, _, _], [_, _, _], [_, _, _], [_, _, _], [C, F, C], [C, C, C], [C, C, C]
]);
function spawnScripted(s, z) {
  const row = s.script.shift();
  if (row[0] === 'cue') s.events.push({ kind: 'lesson', name: row[1], last: !s.script.some(r => r[0] === 'cue') });
  else if (row[0] === 'patrol') spawnPatrol(s, z, row[1]);
  else row.forEach((type, i) => { if (type) addTarget(s, type, LANES[i], z - Math.max(0, TYPES[type].length - 3.5) / 2); });
  if (!s.script.length) { s.tutorial = false; s.blockRows = 0; s.busy = [0, 0, 0]; s.truckWait = Math.max(s.truckWait, 5); }
}
// A patrol car sweeps the whole road. It only appears in the open stretch
// between two jams, so its path is always in plain sight.
function spawnPatrol(s, z, phase) {
  const car = addTarget(s, 'patrol', 0, z);
  car.weave = { amp: 3.2, rate: 2.2 + .12 * Math.min(s.stage - 1, 8), phase };
  car.x = car.weave.amp * Math.sin(phase + car.weave.rate * s.time);
}
// Trucks never close the road: at most one truck event is active, and the
// next waits long enough to change lanes.
function spawnRow(s, z) {
  s.rows++;
  for (let i = 0; i < 3; i++) if (s.busy[i] > 0) s.busy[i]--;
  if (s.gapRows > 0) {
    s.gapRows--;
    if (s.patrolRow === s.gapRows) {
      const phase = random(s) * Math.PI * 2;
      spawnPatrol(s, z, phase);
      if (s.stage >= 4 && random(s) < .4) spawnPatrol(s, z - ROW_GAP * 1.5, phase + Math.PI);
    }
    return;
  }
  if (s.script.length) { spawnScripted(s, z); return; }
  if (s.blockRows <= 0) {
    s.gapRows = 2 + Math.floor(random(s) * 2); s.patrolRow = -1;
    if (s.eventIn > 0 && --s.eventIn === 0) {
      const list = [].concat(zoneOf(s).procession), name = list[(s.classic ? s.stage - 2 + s.processions : s.processions) % list.length];
      s.processions++; s.script = PROCESSIONS[name].map(row => row.map(c => s.classic && (c === 'cash' || c === 'carrier') ? (c === 'cash' ? null : 'compact') : c)); s.gapRows = 3;
      s.events.push({ kind: 'procession', name });
      return;
    }
    s.closure = null;
    if (s.rows > 24 && random(s) < Math.min(.5, .22 + .05 * (s.stage - 1)) + (zoneOf(s).odds.patrol || 0) + s.traits.patrolLuck) { s.gapRows = 5; s.patrolRow = 2; }
    nextBlock(s); return;
  }
  s.blockRows--;
  const fever = s.feverRemaining > 0, crowd = 1 + .04 * Math.min(s.stage - 1, 6) + (fever ? .15 : 0);
  const band = BAND[(s.bandAt + Math.floor(s.blockRows / 3)) % 4];
  const chance = i => Math.min(.96, (s.pattern === 'band' ? [.94, .45, .06][Math.abs(i - band)] : PATTERNS[s.pattern][i]) * crowd);
  // Roadworks close one lane for a few rows. Never while a truck could close another:
  // a closed lane keeps the trucks away, and they wait a while after it reopens.
  if (!s.closure && s.closureRow === s.blockRows && !fever && s.truckWait <= 0 && s.busy.every(n => n <= 0))
    s.closure = { lane: Math.floor(random(s) * 3), rows: 3 + Math.floor(random(s) * 2) };
  if (s.closure) {
    const c = s.closure; addTarget(s, 'barrier', LANES[c.lane], z); s.busy[c.lane] = Math.max(s.busy[c.lane], 1);
    if (--c.rows <= 0) { s.closure = null; s.truckWait = Math.max(s.truckWait, 4); }
  }
  const free = [0, 1, 2].filter(i => s.busy[i] <= 0);
  const types = [null, null, null];
  s.truckWait--;
  // Fever turns the walls into prizes: trucks pour in, alone or two abreast.
  // None is sent so late that it would arrive after the fever has ended.
  const prizes = fever && s.feverRemaining > 92 / Math.max(20, s.speed) + .7;
  if (prizes && s.truckWait <= 0 && free.length === 3) {
    const open = Math.floor(random(s) * 3), pair = random(s) < .5;
    for (const i of [0, 1, 2]) if (pair ? i !== open : i === open) types[i] = 'truck';
    s.truckWait = 3;
  } else if (!fever && s.truckWait <= 0 && s.rows > 12 && free.length === 3) {
    const lead = cruiseSpeed(s) * 1.3;
    if (random(s) < Math.min(.55, .24 + .05 * (s.stage - 1))) {
      const double = s.stage >= 3 && random(s) < .3, open = Math.floor(random(s) * 3);
      if (double) { for (const i of [0, 1, 2]) if (i !== open) types[i] = 'truck'; s.truckWait = Math.ceil(lead * 1.0 / ROW_GAP) + 2; }
      else { types[open] = 'truck'; s.truckWait = Math.ceil(lead * .5 / ROW_GAP) + 2; }
    }
  }
  if (s.tankerRow === s.blockRows) {
    // Park it in the crowd, where a blast is worth the most.
    const options = free.filter(i => !types[i]).sort((a, b) => chance(b) - chance(a));
    if (options.length) types[options[0]] = 'tanker';
  }
  if (s.busRow === s.blockRows) {
    const options = free.filter(i => !types[i]).sort((a, b) => chance(b) - chance(a));
    if (options.length) types[options[0]] = 'bus';
  }
  if (s.racerRow === s.blockRows) {
    const options = free.filter(i => !types[i]);
    if (options.length) types[options[Math.floor(random(s) * options.length)]] = 'racer';
  }
  for (const type of Object.keys(s.extra)) {
    if (s.extra[type] !== s.blockRows) continue;
    const options = free.filter(i => !types[i]), where = PLACE[type];
    if (where === 'crowd') options.sort((a, b) => chance(b) - chance(a)); else if (where === 'thin') options.sort((a, b) => chance(a) - chance(b));
    if (options.length) types[options[where === 'any' ? Math.floor(random(s) * options.length) : 0]] = type;
  }
  if (s.fuelRow === s.blockRows) {
    // The refuel waits where the road is thinnest: leave the crowd to get it.
    const options = free.filter(i => !types[i]).sort((a, b) => chance(a) - chance(b));
    if (options.length) types[options[0]] = 'fuel';
  }
  for (const i of free) {
    if (!types[i]) { if (random(s) >= chance(i)) continue; types[i] = random(s) < .16 ? 'van' : 'compact'; }
    const type = types[i], long = TYPES[type].length > ROW_GAP - 1.2;
    if (long) s.busy[i] = 1;
    const jitter = long ? 0 : (random(s) - .5) * .5;
    addTarget(s, type, LANES[i] + (long ? 0 : (random(s) - .5) * .7), z - (long ? (TYPES[type].length - 3.5) / 2 : 0) + jitter);
  }
}
// ---------------------------------------------------------------- wrecks
function cascadeOf(s, id) { return s.cascades[id] || (s.cascades[id] = { count: 0, points: 0, live: 0, ignites: 0 }); }
export const ESCORT = Object.freeze({ time: 2.8, speed: 20, lead: 22 });
function launch(s, body, vx, vf, gen, cascade, heavy = false, plough = 0, escort = false) {
  const cfg = TYPES[body.type]; let bowlTime = 0, pinTime = 0, pinSpeed = PIN_SPEED, pinLead = PIN_LEAD;
  // A patrol car rammed by a patrol-ramming car runs ahead, zigzagging from rail to rail.
  // Unlike a sports car it goes through trucks instead of banking off them.
  if (escort) { heavy = true; pinSpeed = ESCORT.speed; pinLead = ESCORT.lead; pinTime = ESCORT.time; vx = (Math.abs(vx) > .5 ? Math.sign(vx) : body.id % 2 ? 1 : -1) * pinSpeed; vf = s.speed + pinLead; s.events.push({ kind: 'escort', x: body.x, z: body.z }); }
  // A car rammed by a ploughing car holds its lane and clears it, the way a bus does.
  if (plough > 0 && !cfg.bowl && !cfg.pin && !cfg.roller && !cfg.whip) { vx = 0; vf = s.speed + BOWL_LEAD; heavy = true; bowlTime = plough; }
  if (cfg.roller) {
    // A loose drum rolls straight up the road and flattens two lanes.
    vx = 0; vf = s.speed + ROLL_LEAD; heavy = true; bowlTime = ROLL_TIME;
    s.events.push({ kind: 'roll', x: body.x, z: body.z });
  } else if (cfg.bowl) {
    // However it is hit, a bus lurches forward and bowls down its own lane.
    vx = 0; vf = s.speed + BOWL_LEAD; heavy = true; bowlTime = BOWL_TIME;
    s.bowls++; s.events.push({ kind: 'bowl', x: body.x, z: body.z });
  } else if (cfg.pin) {
    // A sports car leaves sideways, the way it was pushed, and keeps bouncing.
    vx = (Math.abs(vx) > .5 ? Math.sign(vx) : body.id % 2 ? 1 : -1) * PIN_SPEED; vf = s.speed + PIN_LEAD; pinTime = PIN_TIME;
    s.pinballs++; s.events.push({ kind: 'pinball', x: body.x, z: body.z });
  }
  const speed = Math.hypot(vx, vf);
  // A wrecked carrier flies off empty: its cars are let go one after another (see spill).
  s.wrecks.push({ id: body.id, type: cfg.spill ? 'rack' : cfg.whip ? 'towcab' : body.type, x: body.x, z: body.z, vx, vf, gen, cascade, heavy, bowlTime, pinTime, pinSpeed, pinLead, strikes: 0,
    lethal: speed >= LETHAL_SPEED, age: 0, roll: 0, hop: clamp(speed / 45, .25, 1.5), cool: 0 });
  if (speed >= LETHAL_SPEED) cascadeOf(s, cascade).live++;
}
// Score, fuel and meters for one wrecked car. Returns false when it exploded.
function destroy(s, target, gen, cascade, by) {
  const cfg = TYPES[target.type], fever = s.feverRemaining > 0;
  // Cars wrecked further down a chain are worth more, up to triple.
  const points = cfg.score * Math.min(3, 1 + .5 * (gen - 1)) * (fever ? 2 : 1);
  s.score += points; s.kills++; s.combo++; s.comboTimer = 2; s.bestCombo = Math.max(s.bestCombo, s.combo);
  const refuel = cfg.oil ? Math.round(cfg.oil * siphon(s) + s.traits.refuel) : 0;
  s.oil = Math.min(s.maxOil, s.oil + fuelGain(s) + refuel);
  if (refuel) { s.refuels++; s.events.push({ kind: 'refuel', x: target.x, z: target.z, oil: refuel }); }
  if (cfg.repair) { const hull = Math.min(s.maxHull - s.hull, cfg.repair); s.hull += hull; s.repairs++; s.events.push({ kind: 'repair', x: target.x, z: target.z, hull }); }
  if (cfg.parts) { s.extraParts = Math.min(500, s.extraParts + cfg.parts); s.events.push({ kind: 'cash', x: target.x, z: target.z, parts: cfg.parts }); }
  // What it carried comes loose a moment later, in the same pile-up.
  if (cfg.spill || cfg.whip || cfg.drum) s.pendingSpills.push({ delay: 0, type: target.type, id: target.id, x: target.x, z: target.z, gen, cascade, side: by === 'ram' ? s.side : 0 });
  if (fever) s.feverKills++;
  else if (!s.coasting && !s.feverReady && !s.tutorial) {
    s.charge = Math.min(100, s.charge + 1.2 * chargeRate(s));
    if (s.charge === 100) { s.feverReady = true; s.events.push({ kind: 'fever_ready' }); }
  }
  const c = cascadeOf(s, cascade); c.count++; c.points += points;
  s.events.push({ kind: 'hit', id: target.id, type: target.type, x: target.x, z: target.z, gen, points, by, fever, combo: s.combo, cascade });
  if (cfg.explosive) {
    s.pendingBlasts.push({ x: target.x, z: target.z, delay: by === 'ram' ? 0 : .09, gen, cascade, radius: BLAST_RADIUS });
    return false;
  }
  return true;
}
const CARGO = ['compact', 'cargoA', 'cargoB', 'cargoC'];
// Cargo let loose by a wrecked carrier, tow truck or mixer.
function spill(s, p) {
  const cfg = TYPES[p.type], side = p.side > .05 ? 1 : p.side < -.05 ? -1 : p.id % 2 ? 1 : -1, gen = p.gen + 1;
  const cargo = (x, z, vx, vf, type = 'compact') => {
    const body = { id: ++s.serial, type, x: clamp(x, -WALL, WALL), z };
    destroy(s, body, gen, p.cascade, 'spill'); launch(s, body, vx, vf, gen, p.cascade);
    return s.wrecks[s.wrecks.length - 1];
  };
  if (p.car !== undefined) {
    // One car leaves the carrier, wherever the carrier has got to: a high arc, out to one side.
    const from = s.wrecks.find(w => w.id === p.id) || p, k = p.car - (CARGO.length - 1) / 2;
    const w = cargo(from.x + k * .6, from.z, k * 7.5, s.speed + 17 + (p.car % 2) * 7, CARGO[p.car]); w.hop = 1.5; w.spilled = true;
    s.events.push({ kind: 'cargo', x: w.x, z: w.z, index: p.car });
    return;
  }
  s.spills++;
  if (cfg.spill) {
    // Its cars come off one after another and fan out up the road.
    for (let i = 0; i < cfg.spill; i++) s.pendingSpills.push({ ...p, car: i, delay: .05 + i * .11 });
    s.events.push({ kind: 'spill', x: p.x, z: p.z, count: cfg.spill });
  } else if (cfg.whip) {
    // Truck and car spin round the middle of their chain like a thrown hammer, the car going out to `side` first.
    const w = cargo(p.x, p.z + WHIP_REACH, side * 20, s.speed + WHIP_LEAD, 'cargoB'), cab = s.wrecks.find(o => o.id === p.id && !o.gone);
    const orbit = angle => ({ mate: 0, cx: p.x, cz: p.z, vf: s.speed + WHIP_LEAD, dir: side, angle, left: WHIP_TIME });
    // Spinning on the chain, both ends go through trucks and roadworks too.
    w.orbit = orbit(0); w.heavy = true; if (cab) cab.heavy = true;
    if (cab) { cab.orbit = orbit(Math.PI); cab.orbit.mate = w.id; w.orbit.mate = cab.id; if (!cab.lethal) { cab.lethal = true; cascadeOf(s, cab.cascade).live++; } }
    s.events.push({ kind: 'whip', x: p.x, z: p.z, side });
  } else {
    // Lanes are 3.2 apart: the drum sits between this lane and the next one in.
    const x = p.x < -1 ? -1.6 : p.x > 1 ? 1.6 : side * 1.6;
    launch(s, { id: ++s.serial, type: 'drum', x, z: p.z - 1 }, 0, 0, p.gen, p.cascade);
  }
}
function blast(s, b, resolved) {
  let count = 0;
  for (const t of s.targets) {
    if (resolved.has(t.id) || (b.soft && TYPES[t.type].block)) continue;
    const dx = t.x - b.x, dz = t.z - b.z, d = Math.hypot(dx, dz);
    if (d > b.radius + TYPES[t.type].length * .3) continue;
    resolved.add(t.id); count++;
    if (!destroy(s, t, b.gen + 1, b.cascade, 'blast')) continue;
    const n = d > .01 ? 1 / d : 0, speed = 30 * (1 - .45 * Math.min(1, d / b.radius));
    // dz<0 is farther up the road, which is forward (+vf).
    launch(s, t, dx * n * speed, -dz * n * speed + s.speed * .5, b.gen + 1, b.cascade, !!TYPES[t.type].heavy);
  }
  if (!b.small) s.booms++;
  s.events.push({ kind: 'boom', x: b.x, z: b.z, radius: b.radius, count, small: !!b.small });
}
function settleCascade(s, id) {
  const c = s.cascades[id]; if (!c || c.live > 0) return;
  if (s.pendingBlasts.some(b => String(b.cascade) === String(id)) || s.pendingSpills.some(p => String(p.cascade) === String(id))) return;
  delete s.cascades[id];
  s.bestCascade = Math.max(s.bestCascade, c.count);
  if (c.count >= 4) {
    // A big pile-up fills the meter faster than the same cars one by one.
    if (!s.feverRemaining && !s.coasting && !s.feverReady && !s.tutorial) {
      s.charge = Math.min(100, s.charge + Math.min(15, c.count * 1.2) * chargeRate(s));
      if (s.charge === 100) { s.feverReady = true; s.events.push({ kind: 'fever_ready' }); }
    }
    s.events.push({ kind: 'cascade', id: Number(id), count: c.count, points: c.points });
  }
}
function stepWrecks(s, dt, resolved) {
  const keep = perk(s, 'heavy') * .07, drag = Math.exp(-dt * 1.8);
  for (const w of s.wrecks) {
    const wasLethal = w.lethal, bowling = w.bowlTime > 0, pinning = w.pinTime > 0;
    w.age += dt; w.cool = Math.max(0, w.cool - dt);
    if (bowling) {
      // A bowling bus holds its lane and its lead on the player until its time is up.
      w.vx = 0; w.vf = TYPES[w.type].roller ? Math.max(w.vf, s.speed + ROLL_LEAD) : w.type === 'towcab' ? s.speed + WHIP_LEAD : Math.max(w.vf, s.speed + BOWL_LEAD);
      w.bowlTime = Math.max(0, w.bowlTime - dt);
      if (!w.bowlTime) { w.spent = true; w.roll = 0; w.fade = .9; w.vx = (w.id % 2 ? 1 : -1) * 5; w.vf = s.speed * .9; s.events.push({ kind: 'bowl_end', type: w.type, x: w.x, z: w.z, count: w.strikes, cascade: w.cascade }); }
    }
    if (pinning) {
      w.vf = s.speed + (w.pinLead ?? PIN_LEAD); w.vx = Math.sign(w.vx || 1) * (w.pinSpeed ?? PIN_SPEED);
      w.pinTime = Math.max(0, w.pinTime - dt);
      if (!w.pinTime) { w.spent = true; w.roll = 0; w.fade = .7; w.vx *= .2; w.vf = s.speed * .9; s.events.push({ kind: 'pin_end', x: w.x, z: w.z, count: w.strikes, cascade: w.cascade }); }
    }
    if (w.orbit && w.orbit.left <= 0) {
      // The chain lets go: the car has done its turn.
      w.orbit = null; w.spent = true; w.roll = 0; w.fade = .6; w.vx *= .3; w.vf = s.speed * .9; s.events.push({ kind: 'whip_end', x: w.x, z: w.z, count: w.strikes, cascade: w.cascade });
    }
    if (w.orbit) {
      const o = w.orbit, rate = Math.PI * 2 * WHIP_TURNS / WHIP_TIME; o.left -= dt; o.angle += rate * dt; o.cz += (s.speed - o.vf) * dt;
      w.x = clamp(o.cx + o.dir * WHIP_REACH * Math.sin(o.angle), -WALL, WALL); w.z = o.cz + WHIP_REACH * Math.cos(o.angle);
      w.vx = o.dir * WHIP_REACH * rate * Math.cos(o.angle); w.vf = o.vf + WHIP_REACH * rate * Math.sin(o.angle);
    } else {
    w.x += w.vx * dt; w.z += (s.speed - w.vf) * dt;
    if (!bowling && !pinning) { w.vx *= drag; w.vf *= drag; }
    }
    if (Math.abs(w.x) > WALL) {
      w.x = Math.sign(w.x) * WALL; w.vx = -w.vx * (pinning ? 1 : .7);
      if (pinning) s.events.push({ kind: 'bank', x: w.x, z: w.z });
    }
    const speed = Math.hypot(w.vx, w.vf);
    w.roll += speed * dt * .22;
    if (w.lethal) {
      const mine = TYPES[w.type];
      for (const t of s.targets) {
        if (resolved.has(t.id)) continue;
        const cfg = TYPES[t.type], dx = t.x - w.x, dz = t.z - w.z;
        if (Math.abs(dx) > (mine.width + cfg.width) / 2 - .1 || Math.abs(dz) > (mine.length + cfg.length) / 2 - .35) continue;
        // Unit vector wreck -> target in (sideways, forward) road axes.
        const d = Math.hypot(dx, dz) || 1, nx = dx / d, nf = -dz / d;
        const along = w.vx * nx + w.vf * nf;
        if (along <= 0) continue;
        if (cfg.heavy && !w.heavy) {
          // Ordinary wrecks bounce off a truck.
          if (w.cool > 0) continue;
          // A pinballing sports car banks off a truck as it does off the rail.
          if (w.orbit) continue;
          if (pinning) { w.vx = -w.vx; w.cool = .15; s.events.push({ kind: 'bank', x: t.x, z: t.z }); continue; }
          w.vx = (w.vx - 2 * along * nx) * .5; w.vf = (w.vf - 2 * along * nf) * .5; w.cool = .2;
          s.events.push({ kind: 'clang', x: t.x, z: t.z });
          continue;
        }
        resolved.add(t.id);
        if (bowling) {
          // Pins: whatever the bus reaches is knocked out to the side, and the bus does not slow.
          w.strikes++;
          const side = dx > .02 ? 1 : dx < -.02 ? -1 : t.id % 2 ? 1 : -1;
          if (destroy(s, t, w.gen + 1, w.cascade, 'wreck')) launch(s, t, side * (23 + t.id % 3 * 3), w.vf * .36, w.gen + 1, w.cascade, !!cfg.heavy);
          s.events.push({ kind: 'strike', x: t.x, z: t.z, count: w.strikes });
          continue;
        }
        if (pinning || w.orbit) {
          // Whatever the sports car (or a car swung on a chain) crosses is popped forward; it does not slow.
          w.strikes++;
          if (destroy(s, t, w.gen + 1, w.cascade, 'wreck')) launch(s, t, Math.sign(w.vx || 1) * 9, s.speed * 1.15 + 14 + t.id % 3 * 3, w.gen + 1, w.cascade, false);
          s.events.push({ kind: 'strike', x: t.x, z: t.z, count: w.strikes });
          continue;
        }
        const now = Math.hypot(w.vx, w.vf) || 1;
        const gen = w.gen + 1, alive = destroy(s, t, gen, w.cascade, 'wreck');
        // The struck car leaves mostly along the line of centres; the wreck
        // keeps its sideways part. Head-on it nearly stops, glancing it carries on.
        const out = now * (.57 + keep), blend = .55;
        let tx = nx * blend + w.vx / now * (1 - blend), tf = nf * blend + w.vf / now * (1 - blend);
        const tn = Math.hypot(tx, tf) || 1; tx /= tn; tf /= tn;
        if (alive) launch(s, t, tx * out, tf * out, gen, w.cascade, w.heavy && !!cfg.heavy);
        const carry = w.heavy ? .25 : .82;
        w.vx = (w.vx - along * nx * carry) * (.75 + keep); w.vf = (w.vf - along * nf * carry) * (.75 + keep);
        // Sparks from a long chain: a small blast, limited per pile-up.
        const level = perk(s, 'ignite'), c = cascadeOf(s, w.cascade);
        if (level && alive && gen >= 3 && c.ignites < 2 * level) {
          c.ignites++;
          s.pendingBlasts.push({ x: t.x, z: t.z, delay: .05, gen, cascade: w.cascade, radius: 3 + .5 * level, small: true });
        }
        if (Math.hypot(w.vx, w.vf) < LETHAL_SPEED) break;
      }
    }
    w.lethal = w.lethal && !w.spent && Math.hypot(w.vx, w.vf) >= LETHAL_SPEED;
    if (wasLethal && !w.lethal) cascadeOf(s, w.cascade).live--;
    // A spent wreck crumbles away instead of littering the lane.
    if (!w.lethal) { w.fade = (w.fade ?? FADE) - dt; if (w.fade <= 0) w.gone = true; }
  }
  for (const w of s.wrecks) {
    if (w.z > PLAYER.z + 14 || w.z < -130 || w.age > 6) { if (w.lethal) { w.lethal = false; cascadeOf(s, w.cascade).live--; } w.gone = true; }
  }
  // Bound the pile left on the road: drop the oldest harmless wrecks first.
  for (let extra = s.wrecks.filter(w => !w.gone).length - 44, i = 0; extra > 0 && i < s.wrecks.length; i++) {
    if (!s.wrecks[i].lethal && !s.wrecks[i].gone) { s.wrecks[i].gone = true; extra--; }
  }
}
// ---------------------------------------------------------------- driving
function updateDriveMode(s, dt) {
  let coastDt = dt;
  if (s.feverRemaining > 0) {
    coastDt = Math.max(0, dt - s.feverRemaining);
    const before = s.feverRemaining;
    s.feverRemaining = Math.max(0, s.feverRemaining - dt);
    if (before > FEVER_WARNING && s.feverRemaining <= FEVER_WARNING && s.feverRemaining > 0) s.events.push({ kind: 'fever_warn' });
    if (!s.feverRemaining) {
      s.coasting = true; s.coastRemaining = 3.2; s.clearAnnounced = false; s.spawning = false;
      s.events.push({ kind: 'fever_end', kills: s.feverKills });
    }
  }
  if (s.coasting && s.targets.length === 0) {
    if (!s.clearAnnounced) { s.clearAnnounced = true; s.events.push({ kind: 'road_open' }); }
    s.coastRemaining = Math.max(0, s.coastRemaining - coastDt);
    if (!s.coastRemaining) {
      s.coasting = false; s.spawning = true; s.rowAt = s.distance; s.gapRows = 0; s.truckWait = 6; s.busy = [0, 0, 0]; nextBlock(s);
      s.stage++; s.zone = nextZone(s); s.oil = Math.min(s.maxOil, s.oil + STAGE_OIL); s.script = []; s.eventIn = 1 + Math.floor(random(s) * 2);
      if (!s.classic) quiet(s, 1.5);
      s.events.push({ kind: 'stage_up', stage: s.stage, oil: STAGE_OIL, zone: zoneOf(s).id });
      offerPerks(s);
    }
  }
}
function offerPerks(s) {
  const pool = PERKS.filter(p => perk(s, p.id) < p.max && (p.id !== 'repair' || s.hull < s.maxHull));
  const options = [];
  while (options.length < 3 && pool.length) options.push(pool.splice(Math.floor(random(s) * pool.length), 1)[0].id);
  if (!options.length) return;
  s.choice = { stage: s.stage, options }; s.status = 'choosing';
  s.events.push({ kind: 'choice', options });
}
// A second chance, once per run: the car is put back on an emptied stretch with
// at least half its oil and hull.
export function revive(s) {
  if (s.status !== 'over' || !['oil', 'hull'].includes(s.reason) || s.revived) return false;
  s.revived = true; s.status = 'running'; s.reason = null;
  s.oil = Math.max(s.oil, Math.ceil(s.maxOil / 2)); s.hull = Math.max(s.hull, Math.ceil(s.maxHull / 2));
  s.targets = s.targets.filter(t => t.z < -45); s.freeze = 0; s.recovery = 0; s.combo = 0; s.comboTimer = 0;
  return true;
}
// Empty road for a few seconds, with the oil held: time to read what the next stretch brings.
export function quiet(s, seconds) {
  if (!(seconds > 0)) return;
  s.calm = Math.max(s.calm, seconds); s.gapRows = Math.max(s.gapRows, Math.ceil(cruiseSpeed(s) * seconds / ROW_GAP)); s.patrolRow = -1;
}
export function choosePerk(s, id) {
  if (s.status !== 'choosing' || !s.choice?.options.includes(id)) return false;
  if (id === 'repair') s.hull = Math.min(s.maxHull, s.hull + 40);
  else s.perks[id] = perk(s, id) + 1;
  s.choice = null; s.status = 'running';
  return true;
}
// Earliest contact of a moving point with a rectangle, using relative motion.
export function sweptContact(x0, z0, x1, z1, halfWidth, halfLength) {
  let entry = 0, exit = 1;
  for (const [a, b, extent] of [[x0, x1, halfWidth], [z0, z1, halfLength]]) {
    const d = b - a;
    if (Math.abs(d) < 1e-10) { if (Math.abs(a) > extent) return null; continue; }
    const t0 = (-extent - a) / d, t1 = (extent - a) / d;
    entry = Math.max(entry, Math.min(t0, t1)); exit = Math.min(exit, Math.max(t0, t1));
    if (entry > exit) return null;
  }
  return entry;
}
export function step(s, dt, input = {}) {
  s.events.length = 0;
  if (s.status !== 'running' || dt <= 0) return;
  s.elapsed += dt;
  // Hit-stop pauses everything, fever clock included.
  if (s.freeze > 0) { s.freeze = Math.max(0, s.freeze - dt); return; }
  s.time += dt;
  s.recovery = Math.max(0, s.recovery - dt);
  const cruise = cruiseSpeed(s), fever = s.feverRemaining > 0;
  // The reward for clearing the road is a short, unimpeded acceleration.
  const openRoad = s.coasting && s.clearAnnounced;
  const releaseSpeed = 1 + .85 * clamp(s.coastRemaining / .65, 0, 1);
  const speedGoal = cruise * (fever ? 1.3 : openRoad ? releaseSpeed : 1) * (s.recovery > 0 ? .55 : 1);
  s.speed += (speedGoal - s.speed) * (1 - Math.exp(-dt * 3));
  s.distance += s.speed * dt;
  const oldX = s.x;
  const desired = Number.isFinite(input.targetX)
    ? clamp((input.targetX - s.x) * 15, -11, 11)
    : clamp(input.axis || 0, -1, 1) * 11;
  s.vx += (desired - s.vx) * (1 - Math.exp(-dt * 20));
  s.x = clamp(s.x + s.vx * dt, -PLAYER.limit, PLAYER.limit);
  if (Math.abs(s.x) === PLAYER.limit && Math.sign(s.x) === Math.sign(s.vx)) s.vx = 0;
  if (s.spawning) while (s.distance >= s.rowAt) { spawnRow(s, -92 + (s.distance - s.rowAt)); s.rowAt += ROW_GAP; }
  // Player against traffic.
  const resolved = new Set(), contacts = [], wide = reachBonus(s);
  for (const target of s.targets) {
    const cfg = TYPES[target.type], oldZ = target.z, wasX = target.x;
    target.z += s.speed * dt;
    if (target.weave) target.x = target.weave.amp * Math.sin(target.weave.phase + target.weave.rate * s.time);
    // A wider ram reaches more cars; it does not make trucks harder to miss.
    const halfL = (PLAYER.length + cfg.length) * .5, halfW = (PLAYER.width + cfg.width) * .5 - .12 + (cfg.block && !(s.feverRemaining > 0) ? 0 : wide);
    const t = sweptContact(wasX - oldX, oldZ - PLAYER.z, target.x - s.x, target.z - PLAYER.z, halfW, halfL);
    if (t !== null) contacts.push({ target, t, halfW, dx: target.x - (oldX + (s.x - oldX) * t) });
  }
  contacts.sort((a, b) => a.t - b.t || a.target.id - b.target.id);
  for (const { target, halfW, dx } of contacts) {
    if (s.status !== 'running') break;
    if (resolved.has(target.id)) continue;
    const cfg = TYPES[target.type];
    if (s.feverReady) {
      s.feverReady = false; s.charge = 0; s.feverRemaining = feverLength(s); s.feverCount++; s.feverKills = 0;
      s.speed = Math.max(s.speed, cruise * 1.22); s.freeze = Math.max(s.freeze, .12);
      s.events.push({ kind: 'fever_start' });
      if (s.traits.feverBlast > 0) s.pendingBlasts.push({ x: s.x, z: PLAYER.z - 7, delay: 0, gen: 1, cascade: ++s.cascadeSerial, radius: s.traits.feverBlast });
    }
    const boosted = s.feverRemaining > 0, u = clamp(dx / halfW, -1, 1);
    resolved.add(target.id);
    if (cfg.block && !boosted && !(s.traits.patrolRam && target.type === 'patrol')) {
      // Trucks and patrol cars are not for ramming. They are shoved aside so the run can continue.
      const damage = Math.round(cfg.block * (1 - .3 * perk(s, 'armor')) * (1 - s.traits.armor));
      if (s.traits.truckRam) {
        // A heavy car pays a little hull and goes straight through.
        s.hull = Math.max(0, s.hull - damage); s.crashes++;
        s.events.push({ kind: 'crash', id: target.id, type: target.type, x: target.x, z: target.z, damage });
        if (s.hull === 0) { s.status = 'over'; s.reason = 'hull'; continue; }
      } else {
      s.hull = Math.max(0, s.hull - damage); s.crashes++; s.combo = 0; s.comboTimer = 0;
      if (!s.feverReady) s.charge = Math.max(0, s.charge - 15);
      s.recovery = .45 * (1 - s.traits.grip); s.freeze = Math.max(s.freeze, .16 * (1 - .6 * s.traits.grip));
      s.wrecks.push({ id: target.id, type: target.type, x: target.x, z: target.z, vx: (u || 1) * 7, vf: s.speed * .8, gen: 0, cascade: 0, heavy: true, lethal: false, shoved: true, fade: cfg.heavy ? 1.1 : .7, age: 0, roll: 0, hop: .2, cool: 0 });
      // The car all but stops, then pulls away again.
      s.speed *= CRASH_SPEED + (1 - CRASH_SPEED) * s.traits.grip;
      s.events.push({ kind: 'crash', id: target.id, type: target.type, x: target.x, z: target.z, damage });
      if (s.hull === 0) { s.status = 'over'; s.reason = 'hull'; }
      continue;
      }
    }
    const cascade = ++s.cascadeSerial, power = launchPower(s);
    s.side = u;
    const alive = destroy(s, target, 1, cascade, 'ram');
    s.freeze = Math.max(s.freeze, cfg.explosive ? .06 : cfg.block ? .05 : .014);
    if (cfg.block) s.smashes++;
    // Where you touch the car decides where it goes: centre sends it straight
    // up the lane, an edge sends it across, and swerving adds to the fling.
    if (alive) launch(s, target, u * 26 * power + s.vx * 1.1, (s.speed * 1.45 + 12) * power * (1 - .3 * u * u), 1, cascade, !!cfg.heavy, s.traits.bowlRam, s.traits.patrolRam && target.type === 'patrol');
    if (s.traits.patrolRam && target.type === 'patrol' && s.traits.patrolCharge > 0 && !boosted && !s.feverReady && !s.coasting && !s.tutorial) {
      s.charge = Math.min(100, s.charge + s.traits.patrolCharge);
      if (s.charge === 100) { s.feverReady = true; s.events.push({ kind: 'fever_ready' }); }
    }
    if (s.traits.stomp > 0 && !cfg.explosive) s.pendingBlasts.push({ x: target.x, z: target.z, delay: 0, gen: 1, cascade, radius: s.traits.stomp, small: true, soft: true });
  }
  stepWrecks(s, dt, resolved);
  for (const p of s.pendingSpills) p.delay = (p.delay || 0) - dt;
  for (const p of s.pendingSpills.filter(p => p.delay <= 0)) { s.pendingSpills.splice(s.pendingSpills.indexOf(p), 1); spill(s, p); }
  for (const b of s.pendingBlasts) b.delay -= dt;
  for (let guard = 0; guard < 8; guard++) {
    const due = s.pendingBlasts.filter(b => b.delay <= 0); if (!due.length) break;
    s.pendingBlasts = s.pendingBlasts.filter(b => b.delay > 0);
    for (const b of due) { blast(s, b, resolved); s.freeze = Math.max(s.freeze, b.small ? .02 : .07); }
  }
  s.targets = s.targets.filter(t => !resolved.has(t.id) && t.z < PLAYER.z + 12);
  s.wrecks = s.wrecks.filter(w => !w.gone);
  for (const id of Object.keys(s.cascades)) settleCascade(s, id);
  if (s.combo && (s.comboTimer -= dt) <= 0) s.combo = 0;
  if (s.status === 'running') {
    s.calm = Math.max(0, s.calm - dt);
    if (!s.feverRemaining && !s.coasting && !s.calm) {
      s.oil = Math.max(0, s.oil - fuelDrain(s) * dt);
      if (s.oil === 0) { s.status = 'over'; s.reason = 'oil'; }
    }
    if (s.status === 'running') updateDriveMode(s, dt);
  }
  if (s.status === 'over') s.events.push({ kind: 'end', reason: s.reason });
}
