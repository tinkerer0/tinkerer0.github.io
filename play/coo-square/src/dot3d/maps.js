// Coo Square maps as 3D dot dioramas (dot engine: analytic ray casting → palette ramps, cast
// shadows from the afternoon sun, 1-dot coloured outlines, Bayer-dithered gradients, glow).
// renderMap returns the baked background, the props that must cover pigeons walking behind
// them (cut out by ord, sorted by their ground y), block ellipses, bread tossers and people.
// Each map is a builder in map-<id>.js: build(api) fills api.ground ({ skin, shade } for the
// floor), adds props with api.add(gx, gy, (ord) => draw, { block }), pushes people / tossers,
// shadow-only geometry (api.shadowOnly) and post-light passes such as glows (api.after).
import { raw } from './core.js';
import { AVIARY_DECOR } from '../content.js';
import { floor3, shadow3, light3, skin3, shadowRes, shadowFresh, depth64, g3, setLift, snap3, restore3 } from './core3d.js';
import { beginView, finishView, viewPixels, cutout, G, M, CAM_D, gOrd, ELEV } from './view.js';
import { palette } from './props.js';
import { buildPlaza } from './map-plaza.js';
import { buildPark } from './map-park.js';
import { buildMarket } from './map-market.js';
import { buildStation } from './map-station.js';
import { buildBeach } from './map-beach.js';
import { buildWinter } from './map-winter.js';
import { buildFunfair } from './map-funfair.js';
import { buildNightmarket } from './map-nightmarket.js';
import { buildAviary } from './map-aviary.js';
import { tossRelease } from './person3d.js';
import { addDecor, decorMats } from './decor3d.js';

// every decor on a plain floor, for their icons (the cut-out props, keyed by decor id)
export const DECOR_SHEET = {
  W: 600,
  H: 680,
  ids: ['dovecote', 'birdbath', 'popcorncart', 'wishingwell', 'flowerbed', 'rosearch', 'cherrytree', 'gazebo', 'henhouse', 'fruitcart', 'breadstand', 'flowerbuckets', 'handpump', 'streetclock', 'smallfountain', 'newsstand', 'luggagecart', 'phonebooth',
    'flowerpots', 'bikerack', 'signpost', 'mailbox', 'picnic', 'birdfeeder', 'tulips', 'stump', 'sacks', 'barrels', 'baskets', 'scale', 'timetable', 'suitcases', 'coffeecart', 'routemap',
    'lifeguard', 'sandcastle', 'beachhut', 'icecream', 'surfboards', 'shells', 'sandbucket', 'deckchair',
    'snowman', 'xmastree', 'cocoastand', 'igloo', 'sledge', 'snowballs', 'skis', 'snowshovel',
    'balloonstall', 'teacups', 'cottoncandy', 'ringtoss', 'ticketbooth', 'giftboxes', 'flagpole', 'stripelamp',
    'dumplingstall', 'fishscoop', 'lanterngate', 'skewerstall', 'stools', 'neonsign', 'drinkcrates', 'paperlanterns'],
};
DECOR_SHEET.H = 100 + Math.ceil(DECOR_SHEET.ids.length / 6) * 110;
function buildDecorSheet(api) {
  api.ground = { skin: null, shade: () => 0.6 };
  // 6 columns × 6 rows, 100 apart, rows 110 apart; low enough for the tallest (clock ~90, cherry ~70).
  // Builders work in core-local coordinates: the sheet starts at api.X0 (the core is centred)
  DECOR_SHEET.ids.forEach((id, i) => api.decorAt(id, api.X0 + 50 + (i % 6) * 100, api.Y0 + 100 + Math.floor(i / 6) * 110));
}
// the aviary's decor (some very big: castle, whale) on their own sheet, 2 columns 300 apart, rows 280 apart
export const AVIARY_SHEET = { W: 600, H: 120 + Math.ceil(AVIARY_DECOR.length / 2) * 280, ids: AVIARY_DECOR };
function buildAviarySheet(api) {
  api.ground = { skin: null, shade: () => 0.6 };
  AVIARY_SHEET.ids.forEach((id, i) => api.decorAt(id, api.X0 + 150 + (i % 2) * 300, api.Y0 + 220 + Math.floor(i / 2) * 280));
}
const BUILDERS = { plaza: buildPlaza, aviary: buildAviary, aviarysheet: buildAviarySheet, park: buildPark, market: buildMarket, station: buildStation, beach: buildBeach, winter: buildWinter, funfair: buildFunfair, nightmarket: buildNightmarket, decorsheet: buildDecorSheet };
// map candidates in design previews add their builders here (not used by the game)
export const registerBuilder = (id, fn) => (BUILDERS[id] = fn);
let ORD = 10;
const nextOrd = () => ++ORD;
// a raised prop (opts.lift = h: standing on a sky island at height h) shows h·cos(elev) higher on screen
const UPK = Math.cos(ELEV);
// the static layer of the last bake (floor + props marked static, e.g. the aviary's island solids),
// kept so that the next bake of the same map and size (a decor bought) restores it instead of drawing it
let STATIC = null;
// the bake worker keeps it between app launches (IndexedDB): read it after a bake, put it back before one
export const staticLayer = () => STATIC;
export const setStaticLayer = (s) => {
  STATIC = s;
};

// renderMap(mapId, WW, WH, top, { adBottom, t, coreH }) bakes a WORLD of WW × WH game units.
// The CORE is the 360 × coreH phone screen composition, centred in the world: core.x = (WW − 360) / 2,
// core.y = (WH − coreH) / 2. top (HUD band) and adBottom (banner ad band) are measured inside the
// core. With WW = 360 and WH = coreH it is exactly the one-screen map. Builders work in core-local
// game coordinates (the core's top-left is (0, 0); the world spans api.X0..X1 × api.Y0..Y1), and
// everything returned is in world coordinates (core-local + core offset).
export function renderMap(mapId, WW, WH, top = 74, { adBottom = 0, t = 0, coreH = WH, decor = [] } = {}) {
  ORD = 10;
  const T = [['start', performance.now()]];
  const mark = (k) => T.push([k, performance.now()]);
  const CW = Math.min(360, WW);
  const core = { x: (WW - CW) / 2, y: (WH - coreH) / 2, w: CW, h: coreH };
  const outer = WW > CW + 0.5 || WH > coreH + 0.5;
  shadowRes(2048);
  const P = palette();
  const X0 = -core.x;
  const Y0 = -core.y;
  // a far eye keeps the bigger view orthographic (1 unit = 1 dot everywhere): the dot error grows
  // with offset × depth / eye distance, ~13 dots at the corners of a 3× world with the screen's eye
  depth64(outer);
  beginView(X0, Y0, WW, WH, { camD: outer ? CAM_D * 9 * (WW / CW) * (WH / coreH) : CAM_D });
  const geo = [];
  const api = {
    P, W: CW, H: coreH - adBottom, HV: coreH, adBottom, top, t,
    // world bounds in core-local coordinates, and whether there is any world beyond the core
    X0, Y0, X1: X0 + WW, Y1: Y0 + WH, outer, core,
    extraMats: [],
    // extra materials for this map (recorded so animated frames can rebuild the same palette)
    M: (...args) => {
      api.extraMats.push(args);
      return M(...args);
    },
    ground: null,
    people: [],
    tossers: [],
    shadowOnly: [],
    after: [],
    overlay: null,
    trainY: null,
    // night maps: api.night = { ambient: [r, g, b] } and lamps in api.lights, each
    // { x, y (ground point under the light, core-local), h (height of the lamp), r (pool radius on
    // the ground), rgb, k (strength), core? (radius of the lamp's own glow) }. The game multiplies
    // a light map from them over everything drawn (pigeons too) and adds the lamps' glow.
    night: null,
    lights: [],
    // opts: { block, noBlock, flat, anim, decor } and, for raised worlds (the aviary): lift (height
    // of the island it stands on; api.lift applies to every add while set), noShadow, shadow (a cheap
    // stand-in drawn in the sun's passes instead), static (drawn once and kept between bakes)
    add: (gx, gy, fn, opts = {}) => geo.push({ gx, gy, fn, opts: api.lift && opts.lift == null ? { ...opts, lift: api.lift } : opts }),
    // a place in the finished map for a decor the player can buy (광장 가꾸기): drawn only when
    // bought; the spot is returned either way (a rare it brings lands by it)
    decorSpots: {},
    // whether a piece of decor is bought (a map can change with what was bought)
    hasDecor: (id) => decor.includes(id),
    decorAt: (id, x, y) => {
      api.decorSpots[id] = api.lift ? { x, y: y - api.lift * UPK } : { x, y };
      if (!decor.includes(id)) return;
      api.decorMats ??= decorMats(api);
      addDecor(api, api.decorMats, id, x, y);
    },
    // inside the world, m units from its edges (core-local coordinates)
    inWorld: (x, y, m = 16) => x >= X0 + m && x <= X0 + WW - m && y >= Y0 + m && y <= Y0 + WH - m,
  };
  (BUILDERS[mapId] || buildPlaza)(api);
  mark('build');
  // static props first (their ords and the buffers they leave are what the cache restores)
  const nStatic = geo.filter((g) => g.opts.static).length;
  if (nStatic) {
    const st = geo.filter((g) => g.opts.static);
    const live = geo.filter((g) => !g.opts.static);
    geo.length = 0;
    geo.push(...st, ...live);
  }
  const props = [];
  const drawOne = (g, ord, sun) => {
    const L = g.opts.lift;
    const Sc = g.opts.scale;
    if (Sc) setLift(L || 0, Sc, G(g.gx, g.gy, 0));
    else if (L) setLift(L);
    (sun && g.opts.shadow ? g.opts.shadow : g.fn)(ord);
    if (L || Sc) setLift(0);
  };
  const drawAll = (rec, k0 = 0, k1 = geo.length) => {
    for (let k = k0; k < k1; k++) {
      const g = geo[k];
      const ords = new Set();
      drawOne(g, () => {
        const o = nextOrd();
        ords.add(o);
        return o;
      }, !rec);
      if (!rec) continue;
      const L = g.opts.lift || 0;
      const b = g.opts.block || null;
      // raised props: base line and block where they show (screen), not under them on the plane
      props.push({ x: g.gx, y: L ? g.gy - L * UPK : g.gy, ords, block: b && L ? { ...b, y: b.y - L * UPK } : b, flat: !!g.opts.flat, noBlock: !!g.opts.noBlock });
    }
  };
  const casters = () => {
    ORD = 10;
    for (const g of geo) {
      if (g.opts.noShadow) continue;
      drawOne(g, nextOrd, true);
    }
    for (const f of api.shadowOnly) f();
  };
  // cast shadows: depth from the sun over the core (as a one-screen map), and for a world a
  // second, coarser map over everything (the core keeps its sharp shadows)
  // Props that draw random detail (crowns, flowers) take the next numbers of their generator on
  // each call: the core's sun pass and view pass stay the first and second call, as in a
  // one-screen bake, and the world pass comes last (it only writes its own depth map).
  const fine = shadow3(G(CW / 2, coreH / 2, 0), Math.max(CW, coreH) * 1.15, casters);
  mark('shadowFine');
  ORD = 10;
  const sKey = nStatic && api.staticKey != null ? [mapId, WW, WH, top, adBottom, t, coreH, api.staticKey].join('|') : null;
  if (sKey && STATIC && STATIC.key === sKey) {
    restore3(STATIC.snap);
    ORD = STATIC.ord;
    props.push(...STATIC.recs);
  } else {
    // a sunken floor (api.floorY < 0: the sky far below the islands) takes no shadows
    raw(api.ground.mat ?? P.pave, 1);
    skin3(api.ground.skin);
    floor3(api.floorY ?? 0, api.ground.shade, api.floorY == null);
    skin3(null);
    drawAll(true, 0, nStatic);
    if (sKey) STATIC = { key: sKey, snap: snap3(), ord: ORD, recs: props.slice(0, nStatic) };
  }
  mark('floor');
  drawAll(true, nStatic);
  const ordEnd = ORD;
  mark('props');
  let maps = null;
  if (outer) {
    shadowFresh(4096);
    maps = [fine, shadow3(G(CW / 2, coreH / 2, 0), Math.max(WW, WH) * 1.15, casters)];
  }
  mark('shadowWorld');
  light3({ shade: 0.24, bias: 1.2, maps });
  mark('light');
  finishView({ outline: 4 });
  for (const f of api.after) f();
  const img = viewPixels(false);
  depth64(false);
  mark('resolve');
  // bounding box (view dots) of every ord in one pass, so each cutout scans only its own box
  const nOrd = ordEnd + 1;
  const bb = new Int32Array(nOrd * 4);
  for (let o = 0; o < nOrd; o++) {
    bb[o * 4] = 1e9;
    bb[o * 4 + 1] = 1e9;
    bb[o * 4 + 2] = -1;
    bb[o * 4 + 3] = -1;
  }
  for (let y = 0, i = 0; y < WH; y++) for (let x = 0; x < WW; x++, i++) {
    if (!g3[i] || g3[i] === 2) continue;
    const o = gOrd[i] * 4;
    if (o >= nOrd * 4) continue;
    if (x < bb[o]) bb[o] = x;
    if (y < bb[o + 1]) bb[o + 1] = y;
    if (x > bb[o + 2]) bb[o + 2] = x;
    if (y > bb[o + 3]) bb[o + 3] = y;
  }
  const out = [];
  // flat props (rugs, rails, puddles…) stay in the background: pigeons walk over them
  for (let k = 0; k < props.length; k++) {
    const p = props[k];
    if (!p.ords.size || p.flat) continue;
    const box = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 };
    for (const o of p.ords) {
      if (o >= nOrd || bb[o * 4 + 2] < 0) continue;
      box.x0 = Math.min(box.x0, bb[o * 4]);
      box.y0 = Math.min(box.y0, bb[o * 4 + 1]);
      box.x1 = Math.max(box.x1, bb[o * 4 + 2]);
      box.y1 = Math.max(box.y1, bb[o * 4 + 3]);
    }
    if (box.x1 < 0) continue;
    const c = cutout(p.ords, img.data, box);
    if (c && !p.block && !p.noBlock) p.block = footprint(c, p.y);
    if (c) out.push({ ...c, baseY: p.y, block: p.block, anim: geo[k].opts.anim ? { period: geo[k].opts.anim.period } : null, decor: geo[k].opts.decor || null, src: k });
  }
  mark('cutouts');
  // animated props (fountain water…): re-render just that prop for each frame in its own box,
  // lit by its own shadows; the full-map frame above stays as frame 0's look for the background
  for (const o of out) {
    const a = geo[o.src].opts.anim;
    if (!a) continue;
    const frames = [];
    for (let f = 0; f < a.frames; f++) {
      const tt = (f / a.frames) * a.period;
      const fn = a.make(tt);
      shadowRes(512);
      beginView(o.x - 2, o.y - 2, o.w + 4, o.h + 4);
      palette();
      for (const m of api.extraMats || []) M(...m);
      let ordK = 10;
      const ords = new Set();
      const L = geo[o.src].opts.lift || 0;
      const Sc = geo[o.src].opts.scale;
      const run = () => {
        ordK = 10;
        if (Sc) setLift(L, Sc, G(geo[o.src].gx, geo[o.src].gy, 0));
        else if (L) setLift(L);
        fn(() => {
          const v = ++ordK;
          ords.add(v);
          return v;
        });
        if (L || Sc) setLift(0);
      };
      shadow3(G(o.x + o.w / 2, geo[o.src].gy, L), Math.max(o.w, o.h), run);
      run();
      light3({ shade: 0.24, bias: 1.2 });
      finishView({ outline: 4 });
      const fi = viewPixels(false);
      const c = cutout(ords, fi.data);
      if (c) frames.push(c);
    }
    o.frames = frames;
  }
  for (const o of out) delete o.src;
  mark('anim');
  // people marked toss throw the bread: hand position at release, facing, and which person
  const tossers = [];
  api.people.forEach((p, i) => {
    if (!p.toss) return;
    const r = tossRelease(p);
    tossers.push({ x: p.x + r.dx, y: p.y + r.dy, gy: p.y, dir: p.dir ?? Math.PI / 2, who: i });
  });
  // pigeons walk around props and standing people (bench sitters are inside the bench's block)
  const blocks = props.filter((p) => p.block).map((p) => p.block);
  for (const p of api.people) if (!p.seat && p.pose !== 'sit') blocks.push({ x: p.x, y: p.y - 1, rx: 6 * (p.scale || 1), ry: 3.5 * (p.scale || 1) });
  // core-local → world coordinates
  const dx = core.x;
  const dy = core.y;
  if (dx || dy) {
    for (const o of out) {
      o.x += dx;
      o.y += dy;
      o.baseY += dy;
      if (o.frames) for (const f of o.frames) {
        f.x += dx;
        f.y += dy;
      }
    }
    // block objects can be shared between a prop and the blocks list: move each once
    for (const b of new Set([...blocks, ...out.map((o) => o.block).filter(Boolean)])) {
      b.x += dx;
      b.y += dy;
    }
    for (const p of api.people) {
      p.x += dx;
      p.y += dy;
      if (p.sortY !== undefined) p.sortY += dy;
    }
    for (const tq of tossers) {
      tq.x += dx;
      tq.y += dy;
      tq.gy += dy;
    }
  }
  img.x = 0;
  img.y = 0;
  return {
    bg: img,
    props: out,
    blocks,
    walkTop: api.walkTop != null ? api.walkTop + dy : null,
    trainY: api.trainY != null ? api.trainY + dy : null,
    sledY: api.sledY != null ? api.sledY + dy : null, // winter: the sled run (grooves in the snow)
    // aviary: raised seats for the prize birds ({ x, y ground, h }) and the walkable ellipse
    perches: (api.perches || []).map((q) => ({ ...q, x: q.x + dx, y: q.y + dy })),
    walk: !api.walk ? null : Array.isArray(api.walk) ? api.walk.map((w) => ({ ...w, cx: w.cx + dx, cy: w.cy + dy })) : { ...api.walk, cx: api.walk.cx + dx, cy: api.walk.cy + dy },
    // aviary: the bridges between the walks ({ a, b: walk indices, x0, y0, x1, y1: deck ends }) and
    // where a flying bird can land ({ x, y, h, island })
    ...(api.bridges ? { bridges: api.bridges.map((b) => ({ ...b, x0: b.x0 + dx, y0: b.y0 + dy, x1: b.x1 + dx, y1: b.y1 + dy })) } : {}),
    ...(api.landings ? { landings: api.landings.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })) } : {}),
    gaps: (api.gaps || []).map(([y0, y1]) => [y0 + dy, y1 + dy]),
    decorSpots: Object.fromEntries(Object.entries(api.decorSpots).map(([k, s]) => [k, { x: s.x + dx, y: s.y + dy }])),
    tossers,
    people: api.people,
    overlay: api.overlay,
    night: api.night,
    lights: api.lights.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })),
    core: { x: core.x, y: core.y, w: CW, h: coreH },
    // bake time per stage (ms), for tuning
    timing: Object.fromEntries(T.slice(1).map(([k, v], i) => [k, Math.round(v - T[i][1])])),
  };
}

// a prop without its own block: the ellipse of what touches the ground (the drawn pixels in the
// rows just above its base line), e.g. a lamp base, a bin, a suitcase
function footprint(c, baseY) {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (let y = Math.max(0, Math.floor(baseY - 4 - c.y)); y <= Math.min(c.h - 1, Math.ceil(baseY + 1 - c.y)); y++) {
    for (let x = 0; x < c.w; x++) {
      if (c.data[(y * c.w + x) * 4 + 3] < 200) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
    }
  }
  if (x0 > x1) return null;
  const rx = (x1 - x0 + 1) / 2 + 1;
  return { x: c.x + (x0 + x1 + 1) / 2, y: baseY - 1, rx, ry: Math.max(3, rx * 0.55) };
}
