// Coo Square — between-round data: pigeon types, rare pigeons, bread kinds,
// upgrades, maps, prices, save. Content and balance live in these tables only (SOP 10).
// IDs never change.

import { RARES, DECOR, EFFECTS, AVIARY_DECOR } from './content.js';
export { RARES, DECOR, EFFECTS };

export const SAVE_KEY = 'coo-square.save';
export const SAVE_VERSION = 8;

// unlock: the map that must be open before the type can be bought.
// ability: the type's own visible behaviour (rules.js).
// retired: no longer sold (2026-12-13: one shop pigeon); old saves turn them into basic.
// rare: never sold; one shows up on the map now and then and is caught with a tap (RARES).
export const PIGEON_TYPES = [
  { id: 'basic', unlock: 'plaza', speed: 72, eatTime: 0.55, eatRadius: 7, bite: 1, cost: 25, growth: 1.14 },
  { id: 'swift', unlock: 'plaza', speed: 145, eatTime: 0.4, eatRadius: 7, bite: 1, cost: 120, growth: 1.11, ability: 'preempt', retired: true },
  { id: 'gulper', unlock: 'plaza', speed: 64, eatTime: 0.6, eatRadius: 22, bite: 5, cost: 260, growth: 1.12, ability: 'gulp', retired: true },
  // rare pigeons come from content.js (stats there when not the defaults)
  ...RARES.map((r) => ({ id: r.id, rare: true, speed: 70, eatTime: 0.5, eatRadius: 7, bite: 1, ...(r.stat || {}), ...(r.ability ? { ability: r.ability } : {}) })),
];
export const SHOP_TYPES = PIGEON_TYPES.filter((t) => !t.rare && !t.retired);

// Rare pigeons: one visits now and then (only on its own `map`: each map has its own kinds), stays a
// while, and joins the flock when tapped. Each catch of the same kind raises its level (up to
// RARE_MAX); its ability works for the whole flock and grows with the level.
export const RARE_MAX = 5;
// tier: how rare. A visit is one of the rarer tiers with the chance in TIERS (when the map has
// one), else a plain rare. The rarer tiers are the long game after everything is bought.
export const TIERS = [
  { id: 'rare', odds: 0, stay: 24 },
  { id: 'epic', odds: 0.08, stay: 30 },
  { id: 'legend', odds: 0.015, stay: 40 },
  { id: 'myth', odds: 0.002, stay: 50 },
];
// 광장 가꾸기 (2026-12-13 Jinwoo): things bought for a map; most bring a rare that visits only a
// map with them. Every decor has its own fixed price (buying one never changes another's,
// 2026-12-13 Jinwoo): its place in DECOR_ORDER (map by map; small ones first, then by the rare's
// tier) sets it to about DECOR_BASE × DECOR_GROWTH^rank (two significant figures).
export const DECOR_BASE = 30;
export const DECOR_GROWTH = 1.55;
const sig2 = (v) => {
  const e = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1));
  return Math.round(v / e) * e;
};
// past DECOR_SOFT_AT the price rises more gently (income stops growing once the flock is full)
export const DECOR_SOFT_AT = 26;
export const DECOR_SOFT_GROWTH = 1.22;
export const decorPrice = (n) => sig2(DECOR_BASE * Math.pow(DECOR_GROWTH, Math.min(n, DECOR_SOFT_AT)) * Math.pow(DECOR_SOFT_GROWTH, Math.max(0, n - DECOR_SOFT_AT)));
export const decorFor = (rare) => DECOR.find((d) => d.rare === rare) || null;
const tierRank = (d) => (d.rare ? 1 + TIERS.findIndex((t) => t.id === (RARES.find((r) => r.id === d.rare)?.tier || 'rare')) : 0);
// (worked out on first use: MAPS is defined further down)
let order = null;
export const decorOrder = () =>
  (order ??= DECOR.map((d, i) => ({ d, i }))
    .sort((a, b) => MAPS.findIndex((m) => m.id === a.d.map) - MAPS.findIndex((m) => m.id === b.d.map) || tierRank(a.d) - tierRank(b.d) || a.i - b.i)
    .map((x) => x.d.id));
export const decorCostOf = (id) => decorPrice(decorOrder().indexOf(id));
// the cheapest decor that can be bought now (an open map, not yet bought); null: none left
export function nextDecorCost(s) {
  const left = DECOR.filter((d) => s.maps.includes(d.map) && !(s.decor || []).includes(d.id));
  return left.length ? Math.min(...left.map((d) => decorCostOf(d.id))) : null;
}

export const tierOf = (id) => TIERS.find((t) => t.id === (RARES.find((r) => r.id === id)?.tier || 'rare'));
export const rareLv = (s, id) => s.rare?.[id] || 0;
// what each level adds, read by rules.js (timers run this much faster)
export const lvRate = (lv) => 1 + 0.35 * Math.max(0, lv - 1);

// behaviours switched on by rare levels (rules.js reads g.tr)
const RARE_TRAITS = [
  { rare: 'crowned', lv: 1, id: 'together' },
  { rare: 'fantail', lv: 1, id: 'signal' },
  { rare: 'bully', lv: 2, id: 'drop' },
  { rare: 'herald', lv: 3, id: 'chorus' },
  { rare: 'pouter', lv: 3, id: 'bigGulp' },
  { rare: 'hen', lv: 3, id: 'twins' },
  { rare: 'golden', lv: 3, id: 'gild10' },
];

// One-time bread kinds: each adds a new kind of toss to every round.
export const BREADS = [
  { id: 'bag', cost: 300, every: 11 }, // a big pile pours out
  { id: 'baguette', cost: 900, every: 8 }, // crumbs in a long line
  { id: 'popcorn', cost: 3500, every: 14 }, // a kid walks across spilling a trail
  { id: 'cake', cost: 16000, every: 18 }, // a golden pile
];

// Nothing but maps and decor is bought (2026-12-13 Jinwoo). The square grows from them by itself:
// every decor brings a pigeon, every map three; the people throwing bread and the bread kinds
// follow (growth(s)). applyGrowth writes these into the save fields the rounds read.
export const FLOCK_BASE = 3;
export const FLOCK_PER_DECOR = 1;
export const FLOCK_PER_MAP = 3;
export const FEEDERS_MAX = 8;
// the aviary's decor: the i-th (AVIARY_DECOR order) costs about 500 × 3.1^i up to the phoenix nest (36B).
// Past the last map the bread per minute hardly grows, so ×3.1 steps there would be hours apart (probe
// 2026-12-13): the late ones (from the sky lighthouse) rise by AVIARY_LATE each, more of them closer together
export { AVIARY_DECOR };
export const AVIARY_BONUS = 0.04;
export const AVIARY_LATE = 1.2;
const LATE_FROM = 17; // index of the sky lighthouse
export const aviaryCostOf = (id) => {
  const i = AVIARY_DECOR.indexOf(id);
  // the sky castle, last, a step above the rest (×1.6)
  const top = i === AVIARY_DECOR.length - 1 ? 1.6 : 1;
  return sig2(500 * Math.pow(3.1, Math.min(i, LATE_FROM - 1)) * Math.pow(AVIARY_LATE, Math.max(0, i - LATE_FROM + 1)) * top);
};
export const aviaryBonus = (s) => 1 + AVIARY_BONUS * (s.aviary || []).length;
export function nextAviaryCost(s) {
  const left = AVIARY_DECOR.filter((id) => !(s.aviary || []).includes(id));
  return left.length ? aviaryCostOf(left[0]) : null;
}
export function buyAviary(s, id) {
  if (!AVIARY_DECOR.includes(id)) return { ok: false, reason: 'unknown' };
  if ((s.aviary || []).includes(id)) return { ok: false, reason: 'owned' };
  const c = aviaryCostOf(id);
  if (s.crumbs < c) return { ok: false, reason: 'crumbs', need: c - s.crumbs };
  s.crumbs -= c;
  s.aviary = AVIARY_DECOR.filter((x) => x === id || (s.aviary || []).includes(x));
  return { ok: true, cost: c };
}
// away earnings (2026-12-13 Jinwoo): time with the app closed earns AWAY_SHARE of the bread per second
// measured while playing, for at most AWAY_MAX_H hours; under a minute away earns nothing
export const AWAY_SHARE = 0.5;
export const AWAY_MAX_H = 8;
export function awayGain(s, now) {
  if (!s.seen || !s.rate || now <= s.seen) return { gain: 0, sec: 0 };
  const sec = Math.min((now - s.seen) / 1000, AWAY_MAX_H * 3600);
  if (sec < 60) return { gain: 0, sec };
  return { gain: Math.floor(s.rate * sec * AWAY_SHARE), sec };
}
// one measured window of play (bread banked over sec seconds) folded into the rate
export function measureRate(s, bread, sec) {
  if (sec <= 0) return;
  const r = bread / sec;
  s.rate = s.rate ? s.rate * 0.8 + r * 0.2 : r;
}
export const DECOR_BONUS = 0.02;
export function growth(s) {
  const n = (s.decor || []).length;
  const m = Math.max(0, (s.maps || ['plaza']).length - 1);
  const want = FLOCK_BASE + FLOCK_PER_DECOR * n + FLOCK_PER_MAP * m;
  return {
    flock: Math.min(MAX_OWNED, want),
    // once the flock is full (maps 5–8), each further decor makes every crumb worth DECOR_BONUS more
    bonus: 1 + DECOR_BONUS * Math.max(0, want - MAX_OWNED),
    feeders: Math.min(FEEDERS_MAX, Math.floor(n / 4) + m),
    breadSteps: Math.min(BREADS.length * BREAD_MAX, Math.floor(n / 2) + 2 * m),
  };
}
// bread steps go round the kinds in list order: bag 1, baguette 1, popcorn 1, cake 1, bag 2, …
export function applyGrowth(s) {
  const gr = growth(s);
  s.owned.basic = gr.flock;
  if (!s.peak) s.peak = {};
  s.peak.basic = Math.max(s.peak.basic || 0, gr.flock);
  s.up = { feeders: gr.feeders };
  s.breads = [];
  s.breadLv = {};
  BREADS.forEach((b, i) => {
    const lv = Math.floor(gr.breadSteps / BREADS.length) + (i < gr.breadSteps % BREADS.length ? 1 : 0);
    if (lv > 0) {
      s.breads.push(b.id);
      s.breadLv[b.id] = Math.min(BREAD_MAX, lv);
    }
  });
  return s;
}

// bread kinds level up: each level comes more often and pours more
export const BREAD_MAX = 5;
export const breadLv = (s, id) => (s.breads.includes(id) ? s.breadLv?.[id] || 1 : 0);
export const breadTotal = (s) => BREADS.reduce((n, b) => n + breadLv(s, b.id), 0);

// rule: the map's own event (rules.js). Maps open in any order, each at its own fixed price
// (MAP_COSTS, by its place in MAPS); the bread value grows with how many are open (MAP_VALUES),
// wherever you are. What a map changes: its look, its event and which rare pigeons visit (RARES).
export const MAP_COSTS = [800, 30000, 600000];
export const MAP_VALUES = [1, 3, 10, 40];
// maps added later go on with the last steps' growth (cost ×8, value ×4 per map)
const stepOf = (list, i, k) => list[i] ?? list[list.length - 1] * Math.pow(k, i - list.length + 1);
export const mapCostOf = (id) => {
  const i = MAPS.findIndex((m) => m.id === id);
  return i <= 0 ? 0 : stepOf(MAP_COSTS, i - 1, 8);
};
// the cheapest map not yet open; null: all open
export function nextMapCost(s) {
  const left = MAPS.filter((m) => !s.maps.includes(m.id));
  return left.length ? Math.min(...left.map((m) => mapCostOf(m.id))) : null;
}
export const mapValue = (s) => stepOf(MAP_VALUES, s.maps.length - 1, 4);
export const MAPS = [
  { id: 'plaza', cost: 0, value: 1, time: 35, tossEvery: 1.1, crumbMin: 14, crumbMax: 22, rivals: 6, maxScatters: 6, rule: null },
  { id: 'park', cost: 800, value: 3, time: 35, tossEvery: 1.05, crumbMin: 18, crumbMax: 28, rivals: 8, maxScatters: 7, rule: 'ducks' },
  { id: 'market', cost: 30000, value: 10, time: 35, tossEvery: 1.0, crumbMin: 22, crumbMax: 34, rivals: 12, maxScatters: 8, rule: 'stall' },
  { id: 'station', cost: 600000, value: 40, time: 35, tossEvery: 0.95, crumbMin: 26, crumbMax: 42, rivals: 16, maxScatters: 9, rule: 'train' },
  // maps 5–8 (2026-12-13 Jinwoo): beach, winter park, funfair, night market
  { id: 'beach', time: 35, tossEvery: 0.93, crumbMin: 28, crumbMax: 44, rivals: 16, maxScatters: 9, rule: 'waves' },
  { id: 'winter', time: 35, tossEvery: 0.92, crumbMin: 28, crumbMax: 46, rivals: 16, maxScatters: 9, rule: 'sled' },
  { id: 'funfair', time: 35, tossEvery: 0.9, crumbMin: 30, crumbMax: 48, rivals: 16, maxScatters: 10, rule: 'balloon' },
  { id: 'nightmarket', time: 35, tossEvery: 0.9, crumbMin: 30, crumbMax: 50, rivals: 16, maxScatters: 10, rule: 'lanterns' },
];

// basic pigeons on the map: at most 25 (2026-12-13 Jinwoo: 50 grey pigeons buried the rares);
// decor past that makes every crumb worth more instead (growth().bonus). Rares and helpers come on top.
export const MAX_OWNED = 25;
const OLD_CAP = 50; // the cap old saves were made under (migrations)

// The view stays one screen wide (2026-12-13 Jinwoo: with at most 50 pigeons a wider view only made
// everything small). The maps are drawn WORLD_SPAN wide; the edge beyond stays scenery.
export const WORLD_SPAN = 3;
export const SPAN_MAX = 1;
export function spanFor(s) {
  return SPAN_MAX;
}

export function typeById(id) {
  return PIGEON_TYPES.find((t) => t.id === id);
}
export function mapById(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

export function defaultSave() {
  return applyGrowth({
    v: SAVE_VERSION,
    crumbs: 0, // spendable
    earned: 0, // lifetime
    best: 0, // best single round
    owned: Object.fromEntries(PIGEON_TYPES.map((t) => [t.id, t.id === 'basic' ? 3 : 0])),
    peak: Object.fromEntries(PIGEON_TYPES.map((t) => [t.id, t.id === 'basic' ? 3 : 0])), // most ever owned: traits stay after a swap
    up: { feeders: 0 },
    breads: [],
    breadLv: {}, // bread id → level (1 when bought)
    maps: ['plaza'],
    map: 'plaza',
    decor: [], // bought decor ids (광장 가꾸기)
    aviary: [], // bought aviary decor ids (새장)
    rate: 0, // bread per second lately, measured while the square plays (away earnings)
    seen: 0, // when the game was last open (ms since 1970): time after it is time away
    rounds: 0,
    rare: Object.fromEntries(RARES.map((r) => [r.id, 0])), // rare id → level (0: not caught yet)
    avNew: 0, // kinds caught for the first time since the aviary was last opened (its button's count)
    settings: { sfx: true, vib: true }, // screen shake removed (2026-12-17): an old shakeOn key is dropped on load
    hints: { zoom: false, rare: false, cat: false, dog: false }, // one-time hints already shown
  });
}

const int = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d);

// v1 had a numeric "bread" upgrade; it became bread kinds. Refund what was spent on it.
function migrate(raw) {
  if (raw && typeof raw === 'object' && raw.v === 1) {
    const lv = int(raw.up?.bread, 0, 10, 0);
    let refund = 0;
    for (let i = 0; i < lv; i++) refund += Math.round(80 * Math.pow(1.75, i));
    raw = { ...raw, v: 2, crumbs: (Number(raw.crumbs) || 0) + refund };
  }
  // v2 had a round timer upgrade (+4 s); rounds are gone. Refund it.
  if (raw && typeof raw === 'object' && raw.v === 2) {
    const lv = int(raw.up?.time, 0, 8, 0);
    let refund = 0;
    for (let i = 0; i < lv; i++) refund += Math.round(150 * Math.pow(1.85, i));
    raw = { ...raw, v: 3, crumbs: (Number(raw.crumbs) || 0) + refund };
  }
  // v3 sold bullies, heralds, hens and golden pigeons; they became rare catches. Owned ones turn
  // into that rare at a level from how many there were, and their price comes back.
  if (raw && typeof raw === 'object' && raw.v === 3) {
    const old = { bully: [1400, 1.13], herald: [2800, 1.14], hen: [11000, 1.14], golden: [110000, 1.15] };
    const rare = { ...(raw.rare || {}) };
    const owned = { ...(raw.owned || {}) };
    let refund = 0;
    for (const [id, [cost, growth]] of Object.entries(old)) {
      const n = int(owned[id], 0, OLD_CAP, 0);
      for (let i = 0; i < n; i++) refund += Math.round(cost * Math.pow(growth, i));
      if (n > 0) rare[id] = Math.min(RARE_MAX, 1 + Math.floor(n / 10));
      owned[id] = 0;
    }
    raw = { ...raw, v: 4, owned, rare, crumbs: (Number(raw.crumbs) || 0) + refund };
  }
  // v4 had wings, beak and handful; they became one 'train' upgrade. Refund all three.
  if (raw && typeof raw === 'object' && raw.v === 4) {
    const old = { wings: [100, 1.75, 10], beak: [100, 1.75, 10], handful: [300, 2.1, 10] };
    let refund = 0;
    const up = { ...(raw.up || {}) };
    for (const [id, [cost, growth, max]] of Object.entries(old)) {
      const lv = int(up[id], 0, max, 0);
      for (let i = 0; i < lv; i++) refund += Math.round(cost * Math.pow(growth, i));
      delete up[id];
    }
    raw = { ...raw, v: 5, up, crumbs: (Number(raw.crumbs) || 0) + refund };
  }
  // v5 sold swift and gulper pigeons; the shop has one pigeon now. They become basic pigeons.
  if (raw && typeof raw === 'object' && raw.v === 5) {
    const owned = { ...(raw.owned || {}) };
    const n = int(owned.swift, 0, OLD_CAP, 0) + int(owned.gulper, 0, OLD_CAP, 0);
    owned.basic = Math.min(OLD_CAP, int(owned.basic, 0, OLD_CAP, 0) + n);
    owned.swift = 0;
    owned.gulper = 0;
    raw = { ...raw, v: 6, owned };
  }
  // v6 allowed 400 pigeons; the cap is 50 now. Pigeons past it go back for their price.
  if (raw && typeof raw === 'object' && raw.v === 6) {
    const owned = { ...(raw.owned || {}) };
    const n = int(owned.basic, 0, 400, 0);
    let refund = 0;
    for (let i = OLD_CAP; i < n; i++) refund = Math.min(1e12, refund + Math.round(25 * Math.pow(1.1, Math.max(0, i - 3))));
    owned.basic = Math.min(OLD_CAP, n);
    raw = { ...raw, v: 7, owned, crumbs: Math.min(1e12, (Number(raw.crumbs) || 0) + refund) };
  }
  // v7 sold pigeons, bread throwers, training and bread; now only maps and decor are bought and
  // the rest grows from them. What was spent on those comes back.
  if (raw && typeof raw === 'object' && raw.v === 7) {
    let refund = 0;
    const n = int(raw.owned?.basic, 0, OLD_CAP, 3);
    for (let i = 0; i < n - 3; i++) refund += Math.round(25 * Math.pow(1.14, i));
    for (let i = 0; i < int(raw.up?.feeders, 0, 8, 0); i++) refund += Math.round(250 * Math.pow(2.6, i));
    for (let i = 0; i < int(raw.up?.train, 0, 10, 0); i++) refund += Math.round(150 * Math.pow(2, i));
    let steps = 0;
    for (const b of BREADS) if (Array.isArray(raw.breads) && raw.breads.includes(b.id)) steps += int(raw.breadLv?.[b.id], 1, BREAD_MAX, 1);
    for (let i = 0; i < steps; i++) refund += Math.round(300 * Math.pow(1.73, i));
    raw = { ...raw, v: 8, crumbs: Math.min(1e12, (Number(raw.crumbs) || 0) + refund) };
  }
  return raw;
}

// Reads any value; returns a valid save. Unknown ids are dropped, missing ones defaulted.
export function sanitize(input) {
  const raw = migrate(input);
  const d = defaultSave();
  if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return d;
  const s = defaultSave();
  s.crumbs = int(raw.crumbs, 0, 1e12, 0);
  s.rate = Number.isFinite(raw.rate) && raw.rate > 0 ? Math.min(raw.rate, 1e10) : 0;
  s.seen = Number.isFinite(raw.seen) && raw.seen > 0 ? raw.seen : 0;
  s.earned = int(raw.earned, 0, 1e13, 0);
  s.best = int(raw.best, 0, 1e12, 0);
  s.rounds = int(raw.rounds, 0, 1e9, 0);
  for (const r of RARES) s.rare[r.id] = int(raw.rare?.[r.id], 0, RARE_MAX, 0);
  s.avNew = int(raw.avNew, 0, RARES.length, 0);
  for (const t of PIGEON_TYPES) s.owned[t.id] = t.rare ? (s.rare[t.id] > 0 ? 1 : 0) : int(raw.owned?.[t.id], 0, MAX_OWNED, d.owned[t.id]);
  for (const t of PIGEON_TYPES) s.peak[t.id] = Math.max(s.owned[t.id], int(raw.peak?.[t.id], 0, MAX_OWNED, 0));
  const maps = Array.isArray(raw.maps) ? raw.maps.filter((m) => MAPS.some((x) => x.id === m)) : [];
  s.maps = maps.includes('plaza') ? [...new Set(maps)] : ['plaza', ...new Set(maps)];
  s.map = s.maps.includes(raw.map) ? raw.map : 'plaza';
  s.aviary = Array.isArray(raw.aviary) ? AVIARY_DECOR.filter((id) => raw.aviary.includes(id)) : [];
  s.decor = Array.isArray(raw.decor) ? [...new Set(raw.decor.filter((d) => DECOR.some((x) => x.id === d && s.maps.includes(x.map))))] : [];
  for (const k of Object.keys(d.settings)) s.settings[k] = typeof raw.settings?.[k] === 'boolean' ? raw.settings[k] : d.settings[k];
  for (const k of Object.keys(d.hints)) s.hints[k] = raw.hints?.[k] === true;
  return applyGrowth(s);
}

// a save this build can't read (broken text, or a newer version after going back to an older build) is
// kept aside under SAVE_KEY + '.bak' before the fresh one replaces it, so it is never simply lost
export function load(storage) {
  let txt = null;
  try {
    txt = storage.getItem(SAVE_KEY);
  } catch {
    return defaultSave();
  }
  if (!txt) return defaultSave();
  let raw = null;
  try {
    raw = JSON.parse(txt);
  } catch {}
  const unreadable = !raw || typeof raw !== 'object' || !(raw.v <= SAVE_VERSION);
  if (unreadable) {
    try {
      if (!storage.getItem(SAVE_KEY + '.bak')) storage.setItem(SAVE_KEY + '.bak', txt);
    } catch {}
    return defaultSave();
  }
  return sanitize(raw);
}

export function store(storage, s) {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function ownedTotal(s) {
  return PIGEON_TYPES.reduce((n, t) => n + (s.owned[t.id] || 0), 0);
}
// bought pigeons only: the flock cap counts these (caught rares come on top)
export function shopTotal(s) {
  return SHOP_TYPES.reduce((n, t) => n + (s.owned[t.id] || 0), 0);
}

export function typeUnlocked(s, id) {
  const t = typeById(id);
  return !!t && !t.rare && !t.retired && s.maps.includes(t.unlock);
}

// the most of a type ever owned (an earned trait is kept when pigeons are swapped away)
export const peakOf = (s, type) => Math.max(s.owned[type], s.peak?.[type] ?? 0);

export function traits(s) {
  return new Set(RARE_TRAITS.filter((m) => rareLv(s, m.rare) >= m.lv).map((m) => m.id));
}

// a rare caught: joins the flock (level 1) or goes up a level. max: it was already at the top.
export function catchRare(s, id) {
  if (!RARES.some((r) => r.id === id)) return { ok: false, reason: 'unknown' };
  const lv = rareLv(s, id);
  if (!s.rare) s.rare = {};
  if (lv >= RARE_MAX) return { ok: true, lv, max: true, first: false };
  s.rare[id] = lv + 1;
  s.owned[id] = 1;
  return { ok: true, lv: lv + 1, max: false, first: lv === 0 };
}
// rares that can visit the map now: that map's own kinds
export function rarePool(s) {
  return RARES.filter((r) => r.map === s.map && rareCanCome(s, r.id));
}
// a rare tied to a decor comes only to a map with it
export function rareCanCome(s, id) {
  const d = decorFor(id);
  return !d || (s.decor || []).includes(d.id);
}
// the decor of a map, in order, and which of them are bought
export const decorOf = (s, map) => DECOR.filter((d) => d.map === map && (s.decor || []).includes(d.id)).map((d) => d.id);
// buy a decor: for an open map, at its own price
export function buyDecor(s, id) {
  const d = DECOR.find((x) => x.id === id);
  if (!d) return { ok: false, reason: 'unknown' };
  if ((s.decor || []).includes(id)) return { ok: false, reason: 'owned' };
  if (!s.maps.includes(d.map)) return { ok: false, reason: 'map' };
  const c = decorCostOf(id);
  if (s.crumbs < c) return { ok: false, reason: 'crumbs', need: c - s.crumbs };
  s.crumbs -= c;
  s.decor = [...(s.decor || []), id];
  const before = s.owned.basic;
  applyGrowth(s);
  return { ok: true, cost: c, arrived: s.owned.basic - before };
}

export function buyMap(s, id) {
  const m = MAPS.find((x) => x.id === id);
  if (!m) return { ok: false, reason: 'unknown' };
  if (s.maps.includes(id)) {
    s.map = id;
    return { ok: true, cost: 0 };
  }
  const c = mapCostOf(id);
  if (s.crumbs < c) return { ok: false, reason: 'crumbs', need: c - s.crumbs };
  s.crumbs -= c;
  s.maps.push(id);
  s.map = id;
  applyGrowth(s);
  return { ok: true, cost: c };
}

export function bankRound(s, earned) {
  s.crumbs += earned;
  s.earned += earned;
  s.best = Math.max(s.best, earned);
  s.rounds++;
  return s;
}

// Round modifiers derived from the save.
// the plain stat effects of caught rares (content.js eff), folded per effect kind
export function effects(s) {
  const e = Object.fromEntries(EFFECTS.map((k) => [k, 1]));
  for (const r of RARES) {
    const lv = rareLv(s, r.id);
    if (!lv || !r.eff) continue;
    const k = r.eff.k;
    // faster / sooner / cheaper effects shrink a time; the rest grow a value
    if (k === 'eat') e.eat *= Math.pow(1 - r.eff.per, lv);
    else if (k === 'visit' || k === 'feeder') e[k] /= 1 + r.eff.per * lv;
    else e[k] *= 1 + r.eff.per * lv;
  }
  return e;
}
export function roundStats(s) {
  const map = { ...mapById(s.map), value: mapValue(s) };
  const fx = effects(s);
  return {
    visitMul: fx.visit,
    stayMul: fx.stay,
    critMul: fx.critter,
    feederMul: fx.feeder,
    map,
    time: map.time,
    tossEvery: map.tossEvery,
    feeders: s.up.feeders,
    speedMul: (1 + 0.05 * rareLv(s, 'featherfoot')) * fx.walk,
    rl: Object.fromEntries(RARES.map((r) => [r.id, rareLv(s, r.id)])), // rare levels
    pool: rarePool(s).map((r) => ({ id: r.id, tier: r.tier })),
    eatMul: Math.pow(0.94, rareLv(s, 'silver')) * fx.eat,
    traits: traits(s),
    breads: BREADS.filter((b) => s.breads.includes(b.id)).map((b) => ({ ...b, lv: breadLv(s, b.id) })),
    handful: (1 + 0.1 * rareLv(s, 'pink')) * fx.toss,
    valMul: growth(s).bonus * aviaryBonus(s) * (1 + 0.1 * rareLv(s, 'jacobin')) * (rareLv(s, 'rainbow') ? 1.5 + 0.5 * rareLv(s, 'rainbow') : 1) * fx.value,
    goldMul: (rareLv(s, 'night') ? 1 + 0.5 * rareLv(s, 'night') : 1) * fx.gold,
  };
}
