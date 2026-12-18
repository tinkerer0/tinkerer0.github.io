// 새장 (aviary) — 섬 마을 in true 3D (2026-12-14 Jinwoo): a main garden island and seven islets
// at different heights over a sea of clouds, each a real 3D solid (island3d.js: flat top, earth
// slab, long rock root with faceted rocks and hanging root strands), soft cloud heaps between
// them at their own depths. Seen by the same 30° camera and sun as the pieces standing on them.
//
// The village wakes as it is furnished ("꾸미기 해도 하늘섬에 큰 변화가 없는 느낌", 2026-12-14):
// an islet starts asleep (warm sand, pebbles, pampas; staked plots where its pieces will stand;
// LOOK, chosen from design/aviary-look.html) and has no bridge. The first piece bought on it lays its bridge; each piece greens it
// more (grass spreading from what was bought, then flowers, fields, trees, vines down its face).
// Its landmark stands 1.7–2× its own size, so that it marks the islet; the smaller pieces 1.3–1.5×.
//   castle isle (high at the back: castle, golden statue, star lamps, phoenix nest; airship mast)
//   loft isle (golden loft, tiered bath, flower hill) · observatory isle (observatory, bell tower,
//   moon gate) · windmill isle (windmill, balloon, swing; wheat) · lighthouse cape (lighthouse,
//   waterfall) · greenhouse isle (greenhouse, star garden, crystal tree; flower rows) · fair isle
//   (carousel, gazebo, rainbow arch)
// The main island (height 0, front and centre) is the prize birds' garden: 8 marble pedestals and
// two rose arches (their seats) round the sky fountain's plaza; it greens with everything bought.
// The whale swims in a cloud bank. The ground plane is the sky far below (api.floorY).
// The solids and clouds do not depend on the decor: static props, kept between bakes; the islands'
// tops (islandTop), bridges and everything on them are drawn each bake.
//
// World coordinates: x, height, z = 2 × (game y − HV / 2). A piece on an island of height A stands
// at its true ground point (x, HV / 2 + z / 2) with opts.lift = A (api.lift while its island is
// being furnished); renderMap places its base line and block where it shows (y − A·cos 30°).
// For the game everything returned is where it shows on screen:
//   api.perches = [{ x, y, h }] (10, main island: h is the seat's height above the island)
//   api.walk = [{ cx, cy, rx, ry, lift, island }] (one per island, main first: its free lawn)
//   api.bridges = [{ a, b, x0, y0, x1, y1 }] (a, b: walk indices; the deck's ends at the two rims;
//     only the bridges laid: an islet with nothing bought is reached by flying)
//   api.landings = [{ x, y, h, island }] (where a bird can land: open ground h 0, the fountain's
//     rim, the tops of bought landmarks: castle towers, loft balcony, windmill gallery…)
import { clamp, raw } from './core.js';
import { ELEV, G } from './view.js';
import { frustum, capsule3, ball } from './core3d.js';
import { hash2, fbm2, rng } from './kit.js';
import { mats, flagstone, place, knoll, BASES, pedestal, roseArch, lamp, flowerBed, stampGlows, tree, bush, dockMast, cypress, pine, hayBale, boulder, clump, bunting, hedgeRow } from './aviary-kit.js';
import { islandSolid, islandTop, cloudHeap, bridgeW } from './island3d.js';

const { floor, abs, hypot, cos, sin, min, max, round, PI } = Math;
const TAU = PI * 2;
const UPK = cos(ELEV);

// the village (world units at HV 779; z, heights, slab and root scale with the screen's height)
const ISLES = [
  { id: 'main', x: 180, z: 60, A: 0, r: 152, T: 56, C: 280, lobes: [[2.3, 0.5, 1], [0.7, 0.55, 0.8], [-0.4, 0.42, 0.6]] },
  { id: 'castle', x: 180, z: -730, A: 34, r: 150, T: 50, C: 210, lobes: [[0.5, 0.45, 0.8]] },
  { id: 'loft', x: -34, z: -330, A: 44, r: 116, T: 42, C: 170, lobes: [] },
  { id: 'obs', x: 394, z: -326, A: 50, r: 116, T: 42, C: 180, lobes: [[2.6, 0.45, 0.9]] },
  { id: 'mill', x: -66, z: 176, A: -28, r: 104, T: 38, C: 150, lobes: [] },
  { id: 'light', x: 438, z: 226, A: -40, r: 92, T: 36, C: 140, lobes: [] },
  { id: 'green', x: 14, z: 590, A: -80, r: 138, T: 44, C: 190, lobes: [[0.6, 0.5, 0.8]] },
  { id: 'fair', x: 352, z: 604, A: -74, r: 126, T: 42, C: 180, lobes: [[2.5, 0.45, 0.8]] },
];
const RING = 100;
// how an islet looks before anything on it is bought (design/aviary-look.html compares them)
let LOOK = 'sand';
export const setSleepLook = (k) => {
  LOOK = k;
};
// what stands on each islet: [id, dx, dz (local world offsets), clearance radius, scale, base];
// the first is its landmark: the path from its bridge runs to it and branches off to the others.
// base: on its own knoll (BASES), scaled with it
const PIECES = {
  castle: [['skycastle', 0, -46, 66, 1.7, 1], ['goldstatue', 0, 62, 18, 1.5], ['starlamps', -66, 90, 32, 1.4], ['phoenixnest', 66, 90, 16, 1.5]],
  loft: [['goldenloft', 0, -30, 52, 2], ['tieredbath', -66, 46, 18, 1.5], ['flowerhill', 64, 44, 34, 1.4]],
  obs: [['observatory', 24, -34, 44, 2, 1], ['belltower', -62, -4, 16, 1.3], ['moongate', 40, 64, 34, 1.4]],
  mill: [['windmill', -8, -30, 26, 2], ['hotairballoon', -64, 34, 16, 1.4], ['cloudswing', 44, 50, 24, 1.4]],
  light: [['skylighthouse', 12, -16, 32, 1.8, 1], ['waterfall', -28, 0, 20, 1.3]],
  green: [['greenhouse', -60, -24, 54, 1.9, 1], ['stargarden', 64, -4, 46, 1.7, 1], ['crystaltree', 0, 74, 18, 1.5]],
  fair: [['carousel', -36, 4, 50, 2], ['skygazebo', 62, -42, 28, 1.6], ['rainbowarch', 14, 82, 38, 1.4]],
};
// the main island's own pieces (scale): the fountain in the plaza, the little sky bridge off its front
const MAIN_PIECES = { skyfountain: 1.3, skybridge: 1.3 };
// where a bird can land on a bought landmark: offset from its spot (game units at scale 1) and height
const TOPS = {
  skycastle: [[24, 6.5, 62], [-24, 6.5, 56]],
  goldenloft: [[0, 9, 31]],
  windmill: [[-9, 0, 36]],
  skylighthouse: [[2, 3.3, 61]],
  observatory: [[0, 6, 48]],
  greenhouse: [[0, 8, 30]],
  skygazebo: [[0, 0, 50]],
};

// a staked plot where a piece will stand: a raked dirt pad, pegs round it, a cord between them
function plot(X, x, y, r, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(LOOK === 'mud' ? X.dry : X.Mt.dirt, o);
    frustum([x, 0, z], [x, 0.7, z], r + 1, r, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.36 + 0.14 * l + (sin(wx * 1.6) > 0.5 ? -0.06 : 0) + (hash2(floor(wx), floor(wz)) - 0.5) * 0.1, 0.1, 0.8));
    const n = max(5, round(r / 4));
    const pegs = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      pegs.push([x + cos(a) * r, z + sin(a) * r]);
    }
    raw(X.root, o);
    for (const [px, pz] of pegs) capsule3([px, 0, pz], [px, 4.2 + R() * 0.8, pz], 0.55, (l) => clamp(0.4 + 0.4 * l, 0.1, 0.9));
    raw(X.cream, o);
    for (let i = 0; i < n; i++) {
      const [ax, az] = pegs[i];
      const [bx, bz] = pegs[(i + 1) % n];
      capsule3([ax, 3.4, az], [bx, 3.1, bz], 0.22, () => 0.62);
    }
  };
}
// a dead tree: a grey trunk and a few bare branches
function deadTree(X, x, y, h = 20, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.dry, o);
    const bark = (l) => clamp(0.3 + 0.42 * l, 0.06, 0.86);
    const top = [x + (R() - 0.5) * 2, h, z];
    capsule3([x, 0, z], top, 1.4, bark);
    for (let i = 0; i < 4; i++) {
      const a = R() * TAU;
      const y0 = h * (0.5 + R() * 0.4);
      const p0 = [x, y0, z];
      const p1 = [x + cos(a) * (4 + R() * 4), y0 + 3 + R() * 4, z + sin(a) * (3 + R() * 3)];
      capsule3(p0, p1, 0.7, bark);
      capsule3(p1, [p1[0] + cos(a + 0.6) * 2.4, p1[1] + 2.4, p1[2] + sin(a + 0.6) * 2], 0.4, bark);
    }
  };
}

// tall pampas grass: thin golden stems, cream plumes nodding out
function pampas(X, x, y, s = 1, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    const tips = [];
    raw(X.wheat, o);
    for (let k = 0; k < 7; k++) {
      const a = R() * TAU;
      const t = 0.25 + R() * 0.3;
      const p1 = [x + cos(a) * 9 * t * s, (13 + R() * 6) * s, z + sin(a) * 6 * t * s];
      capsule3([x + cos(a) * 1.2, 0, z + sin(a)], p1, 0.32, (l) => clamp(0.4 + 0.3 * l, 0.1, 0.8));
      tips.push([p1, a]);
    }
    for (let k = 0; k < 6; k++) ball([x + (R() - 0.5) * 7 * s, (1.2 + R()) * s, z + (R() - 0.5) * 5 * s], (1.8 + R()) * s, (l) => clamp(0.3 + 0.3 * l, 0.1, 0.7));
    raw(X.cream, o);
    for (const [p1, a] of tips) capsule3(p1, [p1[0] + cos(a) * 3.4 * s, p1[1] + 5.6 * s, p1[2] + sin(a) * 2.4 * s], 1.7 * s, (l) => clamp(0.62 + 0.3 * l, 0.3, 0.98));
  };
}
// a sapling: a thin stem and a small round crown of young leaves
function sapling(X, x, y, s = 1, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.Mt.bark, o);
    const h = (9 + R() * 4) * s;
    capsule3([x, 0, z], [x, h, z], 0.7 * s, (l) => clamp(0.35 + 0.4 * l, 0.1, 0.85));
    raw(X.Mt.canopy, o);
    const sh = (l, qx, qy, qz, nv, up) => clamp(0.5 + 0.34 * l + 0.08 * max(0, up), 0.2, 0.97);
    ball([x, h + 2 * s, z], 4.2 * s, sh);
    ball([x + 2.4 * s, h, z + 1], 2.8 * s, sh);
    ball([x - 2.2 * s, h + 0.6 * s, z - 0.6], 2.6 * s, sh);
  };
}

// dry scrub: a low tangle of dead grass and twigs
function scrub(X, x, y, s = 1, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.wheat, o);
    const dsh = (l) => clamp(0.2 + 0.3 * l, 0.06, 0.6);
    for (let k = 0; k < 6; k++) ball([x + (R() - 0.5) * 9 * s, (1.4 + R() * 1.6) * s, z + (R() - 0.5) * 6 * s], (2 + R() * 1.2) * s, dsh);
    raw(X.dry, o);
    for (let k = 0; k < 5; k++) {
      const a = R() * TAU;
      capsule3([x, 1, z], [x + cos(a) * 6 * s, (4 + R() * 3) * s, z + sin(a) * 4 * s], 0.35, (l) => clamp(0.3 + 0.4 * l, 0.06, 0.8));
    }
  };
}

export function buildAviary(api) {
  const X = mats(api);
  const { Mt } = X;
  const P = api.P;
  const HV = api.HV ?? api.H;
  const k = HV / 779;
  const MY = HV / 2;
  const glows = [];
  stampGlows(api, glows);
  const has = api.hasDecor || (() => false);
  const gyOf = (z) => MY + z / 2;
  const I = ISLES.map((q, n) => ({ ...q, n, z: q.z * k, A: q.A * k, T: q.T * k, C: q.C * k, seed: n }));
  const N = Object.fromEntries(I.map((q) => [q.id, q]));
  const M0 = N.main;
  // a sleeping islet's ground: material, lip shade, shade over its top (l: light), the patches on it
  // (h: a fine hash, f: a coarse noise; null = plain ground) and what stands round it
  const LOOKS = {
    mud: null,
    meadow: {
      m: X.sprout,
      lip: 0.42,
      shade: (l, wx, wz) => clamp(0.56 + 0.1 * l + (fbm2(wx * 0.04 + 3, wz * 0.04, 3) - 0.5) * 0.24 + (floor((wx + 400) / 14) % 2 ? 0.025 : -0.025) + (hash2(floor(wx / 3), floor(wz / 2)) > 0.94 ? 0.1 : 0), 0.15, 0.95),
      patch: (h, f, wx, wz) => (f > 0.62 && h > 0.4 ? { m: Mt.clover, s: clamp(0.5 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.2, 0.2, 0.8) } : h > 0.992 ? { m: Mt.daisy, s: 0.8 } : null),
      props: ['sapling', 'boulder', 'tuft'],
    },
    sand: {
      m: X.sand,
      lip: 0.46,
      shade: (l, wx, wz) => {
        const f = fbm2(wx * 0.03 + 9, wz * 0.03, 3);
        return clamp(0.6 + 0.08 * l + sin(wx * 0.3 + wz * 0.08 + f * 7) * 0.035 + (f - 0.5) * 0.2 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.05, 0.2, 0.95);
      },
      patch: (h, f, wx, wz) => (f > 0.66 && h > 0.72 ? { m: X.rock, s: clamp(0.56 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.3, 0.2, 0.9) } : f < 0.36 && h > 0.6 ? { m: X.wheat, s: clamp(0.5 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.2, 0.2, 0.8) } : null),
      props: ['pampas', 'boulder', 'pampas'],
    },
    golden: {
      m: X.wheat,
      lip: 0.42,
      shade: (l, wx, wz) => clamp(0.62 + 0.1 * l + sin(wz * 0.9 + sin(wx * 0.15) * 1.6) * 0.06 + (fbm2(wx * 0.04 + 5, wz * 0.04, 3) - 0.5) * 0.2 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.08, 0.15, 0.95),
      patch: (h, f, wx, wz) => (f > 0.7 && h > 0.7 ? { m: X.rock, s: clamp(0.5 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.3, 0.2, 0.85) } : h > 0.993 ? { m: Mt.daisy, s: 0.8 } : null),
      props: ['pampas', 'boulder', 'scrub'],
    },
    cloud: {
      m: X.cloud,
      lip: 0.6,
      shade: (l, wx, wz) => {
        const n = fbm2(wx * 0.06 + 1, wz * 0.07, 3);
        return clamp(0.66 + 0.1 * l + (n - 0.5) * 0.36 + clamp((n - fbm2(wx * 0.06 + 1, wz * 0.07 - 0.3, 3)) * 6, -0.08, 0.1), 0.3, 0.99);
      },
      patch: () => null,
      props: ['puff', 'puff', 'none'],
    },
  };
  const look = LOOKS[LOOK] || null;
  // the things round a sleeping islet: dead tree / scrub / boulder in the plain look, else the look's
  const sleeper = (slot, x, y, sz, seed) => {
    const kind = look ? look.props[slot] : ['dead', 'boulder', 'scrub'][slot];
    if (kind === 'dead') api.add(x, y, deadTree(X, x, y, 18 + sz * 10, seed), { block: { x, y: y - 1, rx: 3, ry: 2 } });
    else if (kind === 'sapling') api.add(x, y, sapling(X, x, y, 0.8 + sz * 0.4, seed), { block: { x, y: y - 1, rx: 3, ry: 2 } });
    else if (kind === 'pampas') api.add(x, y, pampas(X, x, y, 0.8 + sz * 0.4, seed), { noBlock: true });
    else if (kind === 'puff') api.add(x, y, cloudHeap(X, [x, 3, G(x, y)[2]], 14 + sz * 10, 7 + sz * 4, seed), { noBlock: true });
    else if (kind === 'boulder') api.add(x, y, boulder(X, x, y, 0.8 + sz * 0.5, seed), { block: { x, y: y - 1, rx: 6, ry: 3 } });
    else if (kind === 'scrub') api.add(x, y, scrub(X, x, y, 0.8 + sz * 0.4, seed), { noBlock: true });
    else if (kind === 'tuft') api.add(x, y, clump(X, x, y, [Mt.clover, Mt.clover, Mt.daisy], seed), { noBlock: true });
  };
  // a point on island q at local world offset (dx, dz): its true ground point (game x, y)
  const at = (q, dx, dz) => [q.x + dx, gyOf(q.z + dz)];
  // local world offset of a game point (true ground) from island q
  const loc = (q, x, y) => [x - q.x, (y - MY) * 2 - q.z];
  const inIsle = (q, x, y, m = 0) => hypot(...loc(q, x, y)) < q.r * 0.92 - m;
  const rimZ = (q, dx, m) => Math.sqrt(max(0, (q.r - m) ** 2 - dx * dx));
  const PC = Object.fromEntries(
    Object.entries(PIECES).map(([id, list]) => [id, list.map(([pid, dx, dz, r, S, b]) => ({ id: pid, dx, dz: pid === 'waterfall' ? rimZ(N[id], dx, 10) : dz, r, S, base: !!b, got: has(pid) }))]),
  );
  // how far each island has woken (0 dry … 1 all its pieces); the main island with everything bought
  const total = Object.values(PC).flat().length + Object.keys(MAIN_PIECES).length;
  const nGot = Object.values(PC).flat().filter((p) => p.got).length + Object.keys(MAIN_PIECES).filter(has).length;
  const life = {};
  for (const q of I) life[q.id] = q === M0 ? clamp(nGot / (total * 0.6), 0, 1) : PC[q.id].filter((p) => p.got).length / PC[q.id].length;

  // bridges: from the main island's rim toward each islet, to the islet's rim, at both heights;
  // laid once something on the islet is bought
  const bridges = I.slice(1).map((q) => {
    const a = Math.atan2(q.z - M0.z, q.x - M0.x);
    const A = [M0.x + cos(a) * (M0.r - 7), 0, M0.z + sin(a) * (M0.r - 7)];
    const B = [q.x - cos(a) * (q.r - 7), q.A, q.z - sin(a) * (q.r - 7)];
    return { q, A, B, laid: life[q.id] > 0 };
  });
  // the paths painted on the tops (world x/z): the main island's ring, plaza and spokes; on each
  // islet, from its bridge to its landmark, and from that path to each other piece
  const seg = (x, z, x0, z0, x1, z1, w) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const u = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1);
    return hypot(x - x0 - dx * u, z - z0 - dz * u) < w;
  };
  const PATHS = {};
  for (const b of bridges) {
    const q = b.q;
    const L = PC[q.id][0];
    const x0 = b.B[0] - q.x;
    const z0 = b.B[2] - q.z;
    const segs = [[x0, z0, L.dx, L.dz]];
    for (const p of PC[q.id].slice(1)) {
      const dx = L.dx - x0;
      const dz = L.dz - z0;
      const u = clamp(((p.dx - x0) * dx + (p.dz - z0) * dz) / (dx * dx + dz * dz), 0.15, 0.9);
      segs.push([x0 + dx * u, z0 + dz * u, p.dx, p.id === 'waterfall' ? p.dz - 16 : p.dz]);
    }
    PATHS[q.id] = segs;
  }
  const onPath = (q, wx, wz) => {
    if (q === M0) {
      const d = hypot(wx - M0.x, wz - M0.z);
      if (abs(d - RING) < 8 || d < 38) return true;
      for (const b of bridges) if (seg(wx, wz, M0.x, M0.z, b.A[0], b.A[2], 6)) return true;
      return false;
    }
    const x = wx - q.x;
    const z = wz - q.z;
    for (const [x0, z0, x1, z1] of PATHS[q.id]) if (seg(x, z, x0, z0, x1, z1, 6)) return true;
    // the castle's statue stands in a round plaza on its walk
    return q.id === 'castle' && hypot(x, z - 62) < 24;
  };
  const nearPiece = (q, wx, wz, m = 8) => (PC[q.id] || []).some((p) => hypot(wx - q.x - p.dx, wz - q.z - p.dz) < p.r + m);
  // green: everywhere once all its pieces stand; before, spreading out from each bought piece and
  // in patches as the island wakes
  const alive = (q, wx, wz) => {
    const L = life[q.id];
    if (L >= 1) return true;
    if (L <= 0) return false;
    const n = fbm2(wx * 0.02 + q.seed * 3, wz * 0.02, 3);
    if (n < 0.12 + L * 0.5) return true;
    if (q === M0) return hypot(wx - M0.x, wz - M0.z) < 40 + L * 120 + (n - 0.5) * 40;
    return PC[q.id].some((p) => p.got && hypot(wx - q.x - p.dx, wz - q.z - p.dz) < p.r + 26 + (n - 0.5) * 30);
  };
  const ROWS = [Mt.pink, null, X.gold, null, Mt.daisy, null, P.violet, null];
  const stone = (wx, wz) => flagstone(wx + 400, wz / 2 + 2000);
  const topOf = (q) => (wx, wz) => {
    const live = alive(q, wx, wz);
    if (onPath(q, wx, wz)) return { m: X.cream, s: clamp(stone(wx, wz) - (live ? 0 : 0.1), 0.05, 0.95) };
    const dx = wx - q.x;
    const dz = wz - q.z;
    const e = hypot(dx, dz) / q.r;
    if (q.id === 'light' && e < 0.9 && fbm2(wx * 0.09 + 3, wz * 0.06, 3) > 0.54 && !nearPiece(q, wx, wz)) {
      return { m: X.rock, s: clamp(0.5 + (fbm2(wx * 0.3, wz * 0.2, 2) - 0.5) * 0.4 + (hash2(floor(wx / 2), floor(wz / 4)) > 0.9 ? 0.16 : 0), 0.1, 0.92) };
    }
    if (!live && look) return look.patch(hash2(floor(wx / 2), floor(wz / 3)), fbm2(wx * 0.07 + q.seed, wz * 0.05, 3), wx, wz);
    if (!live) {
      // dry: patches of straw-coloured dead grass, grey stones, the odd green tuft, bare earth
      const h = hash2(floor(wx / 2), floor(wz / 3));
      if (fbm2(wx * 0.07 + q.seed, wz * 0.05, 3) > 0.62 && h > 0.55) return { m: X.rock, s: clamp(0.42 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.3, 0.1, 0.8) };
      const g = fbm2(wx * 0.045 + q.seed * 2 + 5, wz * 0.04, 3);
      if (g > 0.53 && hash2(floor(wx), floor(wz / 2)) > 0.25) return { m: X.wheat, s: clamp(0.26 + (g - 0.53) * 0.8 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.14 + (floor(wz / 2) & 1 ? 0.03 : 0), 0.12, 0.56) };
      if (h > 0.985) return { m: Mt.canopy, s: 0.34 };
      return null;
    }
    if (q.id === 'mill' && dz > -6 && e < 0.84 && life.mill > 0.5 && !nearPiece(q, wx, wz)) {
      return { m: X.wheat, s: clamp(0.56 + sin(wz * 1.05 + sin(wx * 0.2) * 1.4) * 0.12 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.16, 0.1, 0.95) };
    }
    if (q.id === 'green' && dz > 10 && e < 0.82 && life.green > 0.5 && !nearPiece(q, wx, wz, 10)) {
      // beds of rows with grass walks between: flowers dotted over their leaves, soil between rows
      if ((((wx + 400) % 34) + 34) % 34 >= 5) {
        const band = floor(dz / 5.2) & 7;
        if (band & 1) return { m: Mt.soil, s: 0.36 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.1 };
        if (hash2(floor(wx), floor(wz * 0.75)) > 0.5) return { m: ROWS[band], s: clamp(0.66 + (hash2(floor(wx / 1.5), floor(wz)) - 0.5) * 0.3, 0.2, 0.96) };
        return { m: Mt.canopy, s: clamp(0.5 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.2, 0.2, 0.8) };
      }
    }
    const p = fbm2(wx * 0.035 + 11, wz * 0.035 + 4, 3);
    if (p > 0.68 && hash2(floor(wx / 2), floor(wz / 4)) > 0.94 - life[q.id] * 0.04) return { m: Mt.daisy, s: clamp(0.62 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.3, 0.2, 0.95) };
    if (p < 0.4) return { m: Mt.clover, s: null };
    return null;
  };

  // ---- the sky far below: the ground plane, sunk under the lowest root ----
  api.floorY = -480 * k;
  api.staticKey = 'isles-3';
  const Y0 = api.Y0 ?? 0;
  const Y1 = api.Y1 ?? HV;
  api.ground = {
    mat: X.sky,
    skin: () => X.sky,
    shade: (wx, wz) => {
      const y = gyOf(wz) - api.floorY * UPK;
      const t = clamp((y - Y0) / (Y1 - Y0), 0, 1);
      const n = fbm2(wx * 0.012 + 2, y * 0.024, 4);
      const n2 = fbm2(wx * 0.012 + 2, (y - 5) * 0.024, 4);
      const bill = clamp((n - (0.5 - t * 0.16)) * 4, 0, 1);
      return clamp(0.2 + t * 0.2 + bill * (0.42 + t * 0.12) + clamp((n - n2) * 9, -0.1, 0.16) * bill + (fbm2(wx * 0.05, y * 0.08, 2) - 0.5) * 0.08, 0.04, 0.97);
    },
  };

  // ---- the static layer: the islands' solids, the clouds ----
  for (const q of I) {
    const s = islandSolid(X, { ...q, y: q.A, cover: true });
    api.add(q.x, gyOf(q.z) - q.A * UPK, s.draw, { static: true, flat: true, shadow: s.shadow });
  }
  const cloud = (x, h, z, w, ch, seed) => api.add(x, gyOf(z * k) - h * k * UPK, cloudHeap(X, [x, h * k, z * k], w, ch, seed), { static: true, flat: true, noShadow: true });
  // between the castle's root and the back islets; in front of the back islets' roots; round the
  // main root; in front of the front islets' roots; high up in the sky
  cloud(20, -40, -560, 110, 36, 1);
  cloud(350, -60, -600, 96, 32, 2);
  cloud(-190, -120, -180, 96, 32, 3);
  cloud(560, -110, -170, 96, 32, 4);
  cloud(-70, -210, 300, 116, 36, 5);
  cloud(430, -230, 330, 110, 34, 6);
  cloud(180, -400, 240, 100, 30, 7);
  cloud(-160, -310, 740, 120, 36, 8);
  cloud(520, -300, 760, 120, 36, 9);
  cloud(570, 150, -1020, 90, 28, 10);
  cloud(-190, 170, -1080, 80, 26, 11);
  // the whale's bank: a little in front of it, up to its belly (its body is 40 over its spot)
  const whale = [-90, -700 * k, 60 * k];
  cloud(whale[0] + 2, 60 + 20, -700 + 22, 60, 14, 12);

  // ---- each bake: the islands' tops (dry or green), the bridges laid ----
  for (const q of I) api.add(q.x, gyOf(q.z) - q.A * UPK, islandTop(X, { ...q, y: q.A, top: topOf(q), look, dry: (wx, wz) => !alive(q, wx, wz) }, life[q.id]), { flat: true, noShadow: true });
  for (const b of bridges) if (b.laid) api.add(b.A[0], gyOf(b.A[2]), bridgeW(X, b.A, b.B, 10), { flat: true });

  const keep = [];
  const free = (x, y, r) => !keep.some(([kx, ky, kr]) => hypot(kx - x, (ky - y) * 2 * 0.65) < kr + r);
  const hold = (x, y, r) => keep.push([x, y, r]);
  for (const b of bridges) {
    hold(...at(M0, b.A[0] - M0.x, b.A[2] - M0.z), 12);
    hold(...at(b.q, b.B[0] - b.q.x, b.B[2] - b.q.z), 12);
  }
  const landings = [];
  const land = (q, x, y, h = 0) => landings.push({ x, y: y - q.A * UPK, h, island: q.id });
  // a piece at scale S (its block too), or the staked plot where it will stand
  const scaled = (S, fn) => {
    const add = api.add;
    api.add = (x, y, f, o = {}) => add(x, y, f, { ...o, scale: S, block: o.block ? { ...o.block, rx: o.block.rx * S, ry: o.block.ry * S } : o.block });
    try {
      return fn();
    } finally {
      api.add = add;
    }
  };
  const tops = (q, id, x, y, S) => {
    for (const [ox, oy, h] of TOPS[id] || []) land(q, x + ox * S, y + oy * S, h * S);
  };
  const piece = (q, p, x, y, seed) => {
    hold(x, y, p.r);
    if (p.got) {
      if (p.base) {
        const B = BASES[p.id];
        scaled(p.S, () => api.add(x, y, knoll(X, x, y, B.r, B.h, seed), { block: { x, y: y - 1, rx: B.r + 4, ry: (B.r + 4) * 0.5 } }));
      }
      scaled(p.S, () => place(api, p.id, x, y));
      tops(q, p.id, x, y, p.S);
      return;
    }
    // not bought: its spot is still returned (a rare it brings lands by it)
    api.decorAt(p.id, x, y);
    const r = clamp(p.r * 0.62, 8, 34);
    api.add(x, y, plot(X, x, y, r, seed), { flat: true, block: { x, y: y - 1, rx: r * 0.7, ry: r * 0.35 } });
  };

  // ---- the main island: the prize birds' garden ----
  const LM = life.main;
  const perches = [];
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    const [x, y] = at(M0, cos(a) * RING, sin(a) * RING);
    api.add(x, y, pedestal(X, x, y, 24), { block: { x, y: y - 1, rx: 10, ry: 5 } });
    perches.push({ x, y, h: 24 });
    hold(x, y, 14);
  }
  for (const dz of [-56, 56]) {
    const [x, y] = at(M0, 0, dz);
    api.add(x, y, roseArch(X, x, y), { noBlock: true });
    perches.push({ x, y, h: 47 });
    hold(x, y, 10);
  }
  {
    const [x, y] = at(M0, 0, 0);
    piece(M0, { id: 'skyfountain', r: 32, S: MAIN_PIECES.skyfountain, got: has('skyfountain') }, x, y, 2);
    if (has('skyfountain')) {
      for (const [dx, dz] of [[0, 21], [-21, 0], [21, 0]]) land(M0, ...at(M0, dx * MAIN_PIECES.skyfountain, dz * MAIN_PIECES.skyfountain), 6 * MAIN_PIECES.skyfountain);
    }
    const fx = -40;
    const [bx, by] = at(M0, fx, rimZ(M0, fx, 8));
    piece(M0, { id: 'skybridge', r: 16, S: MAIN_PIECES.skybridge, got: has('skybridge') }, bx, by, 4);
  }
  // flower beds in the ring's quarters and by the rim, as many as the island has woken
  let bs = 0;
  const beds = [[-50, -48], [50, 48], [50, -48], [-50, 48], [-128, 0], [128, 0]];
  for (const [dx, dz] of beds.slice(0, round(beds.length * LM))) {
    const [x, y] = at(M0, dx, dz);
    if (!free(x, y, 12) || onPath(M0, x, (y - MY) * 2) || !inIsle(M0, x, y, 10)) continue;
    api.add(x, y, flowerBed(X, x, y, 9, 40 + bs, [[Mt.pink, Mt.daisy, Mt.pink], [X.gold, Mt.daisy, X.gold], [P.violet, Mt.daisy, P.violet]][bs++ % 3]), { block: { x, y: y - 1, rx: 10, ry: 5 } });
    hold(x, y, 14);
  }
  // a lamp beside each bridge's spoke, once the bridge is laid
  for (const b of bridges) {
    if (!b.laid) continue;
    const ux = b.A[0] - M0.x;
    const uz = b.A[2] - M0.z;
    const L = hypot(ux, uz);
    const [lx, ly] = at(M0, ux * 0.7 - (uz / L) * 10, uz * 0.7 + (ux / L) * 10);
    if (!free(lx, ly, 4)) continue;
    api.add(lx, ly, lamp(X, lx, ly, glows), { block: { x: lx, y: ly - 1, rx: 3, ry: 2 } });
    hold(lx, ly, 6);
  }

  // ---- each islet: its pieces round its landmark, lifted to its height ----
  const isle = (q, fn) => {
    api.lift = q.A;
    for (const [i, p] of PC[q.id].entries()) piece(q, p, ...at(q, p.dx, p.dz), 21 + q.n * 3 + i);
    fn(q, life[q.id]);
    // dry: dead trees, dry scrub and grey rocks where the green will come
    if (life[q.id] < 0.6) {
      ringOf(q, 22, 0.3, 0.88, 400 + q.n, (x, y, i, R) => {
        if (i % 4 === 0) sleeper(0, x, y, R(), 410 + q.n * 13 + i);
        else if (i % 4 === 2) sleeper(2, x, y, R(), 430 + q.n * 13 + i);
        else sleeper(1, x, y, R(), 420 + q.n * 13 + i);
      }, 6, round(10 * (1 - life[q.id] * 1.6)));
    }
    api.lift = 0;
  };
  // plants scattered round an islet on a ring (skipping paths, pieces and the rim); only the
  // first `upto` of them (the island's life decides how many)
  function ringOf(q, n, f0, f1, seed, make, r = 7, upto = n) {
    const R = rng(seed);
    let made = 0;
    for (let i = 0; i < n && made < upto; i++) {
      const a = (i / n) * TAU + R() * 0.3;
      const rr = q.r * (f0 + R() * (f1 - f0));
      const [x, y] = at(q, cos(a) * rr, sin(a) * rr);
      if (!inIsle(q, x, y, 6) || onPath(q, x, (y - MY) * 2) || !free(x, y, r)) continue;
      make(x, y, i, R);
      hold(x, y, r + 2);
      made++;
    }
  }
  const some = (n, L) => round(n * L);
  isle(N.castle, (q, L) => {
    const [mx, my] = at(q, -128, -14);
    api.add(mx, my, dockMast(X, mx, my), { block: { x: mx, y: my - 1, rx: 7, ry: 3 } });
    hold(mx, my, 12);
    // the airship's nose (46 in front of it) rests in the mast's cup
    place(api, 'airship', mx - 47, my);
    if (L > 0) {
      for (const s of [-1, 1]) {
        for (const dz of [24, 40]) {
          const [x0, y0] = at(q, s * 30, dz);
          const [x1] = at(q, s * 92, dz);
          api.add(x0, y0, hedgeRow(X, x0, y0, x1, y0, 2.4), { noBlock: true });
        }
        const [fx, fy] = at(q, s * 60, 32);
        hold(fx, fy, 30);
      }
    }
    ringOf(q, 14, 0.7, 0.88, 21, (x, y, i) => api.add(x, y, cypress(X, x, y, 22 + (i % 5)), { block: { x, y: y - 1, rx: 4, ry: 2 } }), 7, some(14, L));
  });
  isle(N.loft, (q, L) => {
    ringOf(q, 11, 0.62, 0.86, 12, (x, y, i) => api.add(x, y, clump(X, x, y, [X.gold, X.gold, Mt.daisy], 20 + i), { noBlock: true }), 7, some(11, L));
    ringOf(q, 4, 0.6, 0.78, 31, (x, y, i) => api.add(x, y, bush(Mt, x, y, 31 + i, X.gold), { block: { x, y: y - 3, rx: 10, ry: 6 } }), 10, some(4, L));
  });
  isle(N.obs, (q, L) => {
    ringOf(q, 10, 0.6, 0.86, 13, (x, y, i, R) => api.add(x, y, pine(X, x, y, 22 + R() * 8), { block: { x, y: y - 1, rx: 5, ry: 3 } }), 8, some(10, L));
    ringOf(q, 9, 0.5, 0.8, 14, (x, y, i) => api.add(x, y, i % 3 === 2 ? boulder(X, x, y, 0.9, 40 + i) : clump(X, x, y, [P.violet, P.violet, X.blue], 50 + i), { noBlock: i % 3 !== 2 }), 7, some(9, L));
  });
  isle(N.mill, (q, L) => {
    if (L > 0.5) {
      for (const [dx, dz, a] of [[70, 0, 0.4], [6, 76, -0.3]]) {
        const [x, y] = at(q, dx, dz);
        if (!free(x, y, 6) || !inIsle(q, x, y, 6)) continue;
        api.add(x, y, hayBale(X, x, y, a), { block: { x, y: y - 1, rx: 5, ry: 3 } });
        hold(x, y, 8);
      }
    }
    if (L > 0) {
      const [ox, oy] = at(q, 50, -58);
      if (free(ox, oy, 10)) {
        api.add(ox, oy, tree(Mt, ox, oy, 44, 0.8), { block: { x: ox, y: oy - 3, rx: 8, ry: 5 } });
        hold(ox, oy, 14);
      }
    }
  });
  isle(N.light, (q, L) => {
    ringOf(q, 12, 0.5, 0.84, 15, (x, y, i, R) => api.add(x, y, i % 2 ? boulder(X, x, y, 0.8 + R() * 0.4, 60 + i) : clump(X, x, y, [Mt.pink, Mt.pink, Mt.daisy], 70 + i, 0.7), { noBlock: !(i % 2) }), 6, 3 + some(9, L));
  });
  isle(N.green, (q, L) => {
    ringOf(q, 6, 0.62, 0.82, 16, (x, y, i) => api.add(x, y, bush(Mt, x, y, 80 + i, [Mt.pink, P.violet, X.gold][i % 3]), { block: { x, y: y - 3, rx: 10, ry: 6 } }), 10, some(6, L));
  });
  isle(N.fair, (q, L) => {
    if (L > 0) {
      const [ax, ay] = at(q, -86, -50);
      const [bx, by] = at(q, 20, -72);
      api.add(bx, by, bunting(X, ax, ay, bx, by, 18), { noBlock: true });
      const [ex, ey] = at(q, -76, 56);
      const [fx, fy] = at(q, -22, 84);
      api.add(fx, fy, bunting(X, ex, ey, fx, fy, 16), { noBlock: true });
    }
    ringOf(q, 4, 0.66, 0.8, 18, (x, y, i) => api.add(x, y, tree(Mt, x, y, 90 + i, 0.55), { block: { x, y: y - 3, rx: 7, ry: 4 } }), 10, some(4, L));
    ringOf(q, 9, 0.6, 0.82, 17, (x, y, i) => api.add(x, y, clump(X, x, y, [Mt.pink, X.gold, X.blue, Mt.daisy], 90 + i), { noBlock: true }), 7, some(9, L));
  });

  // ---- the main island's rim: round trees and rose bushes (dead trees and rocks while it is
  // bare), roses in clumps ----
  const R = rng(55);
  let nt = 0;
  const nLive = round(20 * LM);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const [x, y] = at(M0, cos(a) * M0.r * 0.83, sin(a) * M0.r * 0.81);
    if (!inIsle(M0, x, y, 6) || onPath(M0, x, (y - MY) * 2) || !free(x, y, 11)) continue;
    hold(x, y, 15);
    if (nt < nLive) {
      if (nt % 2 === 1) api.add(x, y, bush(Mt, x, y, 60 + nt, [Mt.pink, Mt.daisy][nt % 4 === 1 ? 0 : 1]), { block: { x, y: y - 3, rx: 10, ry: 6 } });
      else api.add(x, y, tree(Mt, x, y, 70 + nt, 0.5 + R() * 0.16), { block: { x, y: y - 3, rx: 7, ry: 4 } });
    } else if (nt % 3 === 0) sleeper(0, x, y, R() * 0.6, 80 + nt);
    else if (nt % 3 === 1) sleeper(1, x, y, R() * 0.8, 90 + nt);
    else sleeper(2, x, y, 0.25 + R() * 0.75, 95 + nt);
    nt++;
  }
  let clumps = 0;
  for (let i = 0; i < 600 && clumps < some(10, LM); i++) {
    const [x, y] = at(M0, (R() * 2 - 1) * M0.r, (R() * 2 - 1) * M0.r);
    const wz = (y - MY) * 2;
    if (!inIsle(M0, x, y, 12) || onPath(M0, x, wz) || onPath(M0, x + 6, wz) || onPath(M0, x - 6, wz) || !free(x, y, 9) || !alive(M0, x, wz)) continue;
    hold(x, y, 11);
    api.add(x, y, clump(X, x, y, [Mt.pink, Mt.daisy, Mt.pink], 500 + clumps), { noBlock: true });
    clumps++;
  }

  // ---- the sky: the whale in its bank, the train low over the cloud sea ----
  api.lift = whale[2];
  place(api, 'skywhale', whale[0], gyOf(whale[1]));
  api.lift = -230 * k;
  place(api, 'skytrain', 182, gyOf(790 * k));
  api.lift = 0;

  // ---- for the birds (screen coordinates) ----
  api.perches = perches;
  // where they walk: each island's open ground (the game keeps them off the blocks)
  const lawn = { main: [0, 0, 0.84, 0.82], castle: [0, 52, 0.72, 0.5], loft: [0, 14, 0.72, 0.7], obs: [-6, 14, 0.72, 0.7], mill: [0, 8, 0.72, 0.72], light: [-6, 8, 0.7, 0.7], green: [0, 8, 0.76, 0.74], fair: [0, 8, 0.74, 0.74] };
  api.walk = I.map((q) => {
    const [dx, dz, fx, fz] = lawn[q.id];
    const [cx, cy] = at(q, dx, dz);
    return { cx, cy: cy - q.A * UPK, rx: q.r * fx, ry: (q.r * fz) / 2, lift: q.A, island: q.id };
  });
  // the bridges' decks, rim to rim (only those laid)
  api.bridges = bridges.filter((b) => b.laid).map((b) => ({ a: 0, b: b.q.n, x0: b.A[0], y0: gyOf(b.A[2]), x1: b.B[0], y1: gyOf(b.B[2]) - b.q.A * UPK }));
  // open ground to land on: a few free spots round each island
  for (const q of I) {
    const R2 = rng(300 + q.n);
    let n = 0;
    for (let i = 0; i < 40 && n < 3; i++) {
      const a = R2() * TAU;
      const rr = q.r * (0.25 + R2() * 0.5);
      const [x, y] = at(q, cos(a) * rr, sin(a) * rr);
      if (!inIsle(q, x, y, 10) || !free(x, y, 8)) continue;
      land(q, x, y, 0);
      hold(x, y, 6);
      n++;
    }
  }
  api.landings = landings;
}
