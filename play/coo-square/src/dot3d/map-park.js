// Park: mown lawn with a dirt path across the bottom third, a stone-rimmed pond with lily pads
// (top right), flower beds, four broad trees throwing dappled shade, bushes, a lamp, and a bench
// where a grandmother tosses crumbs. Layout and blocks follow scene-art buildScene('park').
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, skin3 } from './core3d.js';
import { G } from './view.js';
import { lamp, benchWithSitter, edgeCanopies, stampGlow, benchToward, stander } from './props.js';
import { PEOPLE } from './person3d.js';
import { hash2, hash3, fbm2, noise2, rng, lit, gridded } from './kit.js';

// view height: ground y ↔ depth conversions use the whole screen; api.H is the play height above the banner
let HV = 0;

const { floor, max, min, abs, sin, cos, PI, hypot, atan2, sqrt } = Math;
const TAU = PI * 2;

export function parkMats(api) {
  const { M } = api;
  return {
    grass: M('243a2e 30493a 3e5c40 4f6f45 63834b 789752 8faa60 a9bd74 c6d293 e0e2b4', '1a2a22', 0.3, 0.08),
    clover: M('213a2c 2c4a33 39603a 497541 5b8947 6f9c50 86ae5f a0c073 bed28e', '172a1e', 0.3, 0.08),
    dirt: M('2e1f24 46302d 5e4234 795639 946c44 ad8455 c59e6e dcb98c ecd3ab', '1f141a', 0.28, 0.08),
    pond: M('13263d 183a57 1f5170 2a6c88 3c8aa0 58a8b6 82c6c8 b6e2d8 eafaf0', '0c1a2c', 0.32, 0.06),
    deep: M('13263d 183a57 1f5170 2a6c88 3c8aa0 58a8b6 82c6c8', '0c1a2c', 0.32, 0.04),
    pad: M('16301f 1f4426 2c5a2e 3c7134 518a3c 6ca448 8cbd5a', '0e1e14', 0.16, 0.1),
    soil: M('21151a 33201f 4a2f26 60402e 785338 916845', '160d12', 0.3, 0.06),
    stone: M('22212f 302f40 434155 5a5669 76708a 948ca0 b2a9b6 d0c8cc', '15141f', 0.2, 0.14),
    bark: M('1c1218 2c1b1f 3f2826 553629 6c472f 85593a a0704a', '130c10', 0.2, 0.1),
    canopy: M('0f1f1c 152c26 1d3c2e 284e33 356236 467838 5c8f3c 78a842 9cc052 c4d96e', '0a1614', 0.3, 0.08),
    daisy: M('9a9a9a c8c4bc ebe6dc fffaf0', '6a6a6a', 0, 0),
    pink: M('3d1628 66223c 943350 c04a62 e06a78 f496a0', '24101a', 0.16, 0.12),
  };
}

// precomputed top edge of the dirt path (game y per game x) from the same bezier as before; in a
// world bake the path runs on beyond the core's sides, leaving with the slope it had at each side
function pathEdge(W, H, world = false) {
  const top = new Float32Array(W + 1).fill(H * 0.8);
  const P0 = [-10, H * 0.78];
  const P1 = [W * 0.3, H * 0.66];
  const P2 = [W * 0.6, H * 0.92];
  const P3 = [W + 10, H * 0.8];
  let lastX = -1;
  for (let i = 0; i <= 2000; i++) {
    const k = i / 2000;
    const a = (1 - k) ** 3;
    const b = 3 * (1 - k) ** 2 * k;
    const c = 3 * (1 - k) * k * k;
    const d = k ** 3;
    const x = a * P0[0] + b * P1[0] + c * P2[0] + d * P3[0];
    const y = a * P0[1] + b * P1[1] + c * P2[1] + d * P3[1];
    const xi = Math.round(x);
    if (xi >= 0 && xi <= W && xi !== lastX) {
      top[xi] = y;
      lastX = xi;
    }
  }
  if (!world) return (x) => top[clamp(Math.round(x), 0, W)];
  const sL = (top[0] - top[8]) / 8;
  const sR = (top[W] - top[W - 8]) / 8;
  const { x0, x1 } = world;
  const ext = new Float32Array(x1 - x0 + 1);
  for (let xi = x0; xi <= x1; xi++) {
    let y;
    if (xi >= 0 && xi <= W) y = top[xi];
    else if (xi < 0) {
      const u = -xi;
      y = top[0] + sL * 60 * Math.tanh(u / 60) + 30 * sin(u / 120) * (1 - Math.exp(-u / 40));
    } else {
      const u = xi - W;
      y = top[W] + sR * 60 * Math.tanh(u / 60) - 26 * sin(u / 135) * (1 - Math.exp(-u / 40));
    }
    ext[xi - x0] = y;
  }
  return (x) => ext[clamp(Math.round(x), x0, x1) - x0];
}

// distance (game units) from each ground dot of the world to the nearest branch path centreline,
// stamped along Catmull-Rom curves through the given points; open circles (gazebo lawns) count as 0
function pathField(api, curves, circles, R = 17) {
  const { X0, Y0, X1, Y1 } = api;
  const w = Math.ceil(X1 - X0);
  const h = Math.ceil(Y1 - Y0);
  const d = new Float32Array(w * h).fill(1e9);
  const stamp = (cx, cy, r0 = 0) => {
    const rr = R + r0;
    for (let y = Math.max(0, floor(cy - Y0 - rr)); y <= Math.min(h - 1, Math.ceil(cy - Y0 + rr)); y++) {
      for (let x = Math.max(0, floor(cx - X0 - rr)); x <= Math.min(w - 1, Math.ceil(cx - X0 + rr)); x++) {
        const ex = x + 0.5 + X0 - cx;
        const ey = y + 0.5 + Y0 - cy;
        const v = Math.max(0, Math.sqrt(ex * ex + ey * ey) - r0);
        const i = y * w + x;
        if (v < d[i]) d[i] = v;
      }
    }
  };
  for (const pts of curves) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const n = Math.ceil(hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const t2 = t * t;
        const t3 = t2 * t;
        const f = (a, b, c, e) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t2 + (-a + 3 * b - 3 * c + e) * t3);
        stamp(f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]));
      }
    }
  }
  for (const c of circles) stamp(c.x, c.y, c.r);
  return (gx, gy) => {
    const x = floor(gx - X0);
    const y = floor(gy - Y0);
    return x < 0 || y < 0 || x >= w || y >= h ? 1e9 : d[y * w + x];
  };
}

// wd (world bakes only): more ponds, the branch path field
function parkGround(api, Mt, pond, beds, wd = null) {
  const { W, H } = api;
  const edge = wd ? wd.edge : pathEdge(W, H);
  const PW = 26;
  // world bakes read the smooth lawn noise from grids (the core's own bake computes it exactly)
  const { X0, Y0, X1, Y1 } = api;
  const lawnA = wd ? gridded((x, y) => fbm2(x * 0.03, y * 0.05, 3), X0, Y0, X1, Y1, 4) : (x, y) => fbm2(x * 0.03, y * 0.05, 3);
  const lawnB = wd ? gridded((x, y) => fbm2((x + y) * 0.09 + 9, (y - x * 0.6) * 0.14, 2), X0, Y0, X1, Y1, 2) : (x, y) => fbm2((x + y) * 0.09 + 9, (y - x * 0.6) * 0.14, 2);
  const cloverN = wd ? gridded((x, y) => fbm2(x * 0.045 + 7, y * 0.07, 3), X0, Y0, X1, Y1, 3) : (x, y) => fbm2(x * 0.045 + 7, y * 0.07, 3);
  const toGame = (wx, wz) => [wx, wz / 2 + HV / 2];
  // ponds: ground ellipses (x, y) rx × ry; cur is the one nearest the last inPond() call
  const ponds = wd ? [pond, ...wd.ponds] : [pond];
  let cur = pond;
  const inPond = (gx, gy) => {
    if (ponds.length === 1) return ((gx - pond.x) / pond.rx) ** 2 + ((gy - pond.y) / pond.ry) ** 2;
    let best = 9;
    for (const p of ponds) {
      // only values under 1.6 matter (water, the dark grass around it)
      if (abs(gx - p.x) > p.rx * 1.3 || abs(gy - p.y) > p.ry * 1.3) continue;
      const v = ((gx - p.x) / p.rx) ** 2 + ((gy - p.y) / p.ry) ** 2;
      if (v < best) {
        best = v;
        cur = p;
      }
    }
    return best;
  };
  const pads = [];
  ponds.forEach((pd, j) => {
    const R = rng(41 + j * 2);
    for (let i = 0; i < 7 + j * 3; i++) {
      const a = R() * TAU;
      const r = 0.25 + R() * 0.5;
      pads.push({ x: pd.x + cos(a) * r * pd.rx * 0.8, y: pd.y + sin(a) * r * pd.ry * 0.8, r: 3 + R() * 2.4, notch: R() * TAU });
    }
  });
  const branch = wd ? wd.paths : null;
  const padAt = (gx, gy) => {
    for (const p of pads) {
      const dx = gx - p.x;
      const dy = (gy - p.y) * 2;
      const d = hypot(dx, dy);
      if (d < p.r) {
        let a = atan2(dy, dx) - p.notch;
        a = ((a % TAU) + TAU) % TAU;
        if (a < 0.5) return null; // the notch
        return { p, d };
      }
    }
    return null;
  };
  const bedAt = (gx, gy) => {
    for (const b of beds) if (abs(gx - b.x) < 23 && abs(gy - b.y) < 10.5 && ((gx - b.x) / 23) ** 2 + ((gy - b.y) / 10.5) ** 2 < 1) return b;
    return null;
  };
  const skin = (wx, wy, wz) => {
    const [gx, gy] = toGame(wx, wz);
    const pd = inPond(gx, gy);
    if (pd < 1) {
      if (padAt(gx, gy)) return Mt.pad;
      return pd < 0.45 ? Mt.deep : Mt.pond;
    }
    if (bedAt(gx, gy)) return Mt.soil;
    const e = edge(gx);
    const f = gy - e;
    const wob = (noise2(gx * 0.18, 3.1) - 0.5) * 3;
    if (f > -1 + wob && f < PW + 1 - wob) return Mt.dirt;
    if (branch) {
      const d = branch(gx, gy);
      if (d < PW / 2 + 2.5 && d < PW / 2 + 1 + (noise2(gx * 0.18, gy * 0.18) - 0.5) * 3) return Mt.dirt;
    }
    // daisies: a single white dot now and then, a little more near the path
    const h = hash2(floor(wx), floor(wz / 2));
    // daisies grow in loose patches
    if (h > 0.996 && fbm2(gx * 0.06 + 3, gy * 0.09, 2) > 0.58) return Mt.daisy;
    if (cloverN(gx, gy) > 0.62) return Mt.clover;
    return Mt.grass;
  };
  const shade = (wx, wz, z, m) => {
    const [gx, gy] = toGame(wx, wz);
    if (m === Mt.daisy) return hash2(floor(wx) + 3, floor(wz)) > 0.3 ? 0.95 : 0.7;
    if (m === Mt.pond || m === Mt.deep) {
      const pd = inPond(gx, gy);
      // sky reflection: lighter band across the far side, ripple rings, glints
      const pond = cur;
      let sh = 0.56 + (1 - min(1, pd)) * -0.06;
      sh += max(0, 0.35 - abs((gy - pond.y + pond.ry * 0.35) / pond.ry)) * 0.5;
      sh += sin(hypot(gx - pond.x + 10, (gy - pond.y) * 2) * 0.9) * 0.06;
      if (hash2(floor(wx / 2), floor(wz / 2)) > 0.985) sh += 0.3;
      if (pd > 0.86) sh -= 0.14; // dark water at the rim
      return clamp(sh, 0.05, 0.98);
    }
    if (m === Mt.pad) {
      const p = padAt(gx, gy);
      const k = p ? p.d / p.p.r : 0.5;
      return clamp(0.62 - k * 0.22 + (k < 0.2 ? 0.08 : 0), 0.1, 0.95);
    }
    if (m === Mt.soil) {
      const b = bedAt(gx, gy);
      const k = b ? ((gx - b.x) / 23) ** 2 + ((gy - b.y) / 10.5) ** 2 : 1;
      return clamp(0.5 - (k > 0.8 ? 0.16 : 0) + (hash2(floor(wx), floor(wz)) - 0.5) * 0.14, 0.05, 0.9);
    }
    if (m === Mt.dirt) {
      const e = edge(gx);
      let f = (gy - e) / PW;
      let rim = 0;
      if (branch && (f < -0.1 || f > 1.1)) {
        // a branch path: from its middle (0.5) out to either edge (1), a soft dark rim at both
        const d = branch(gx, gy);
        f = 0.5 + min(0.5, d / PW);
        if (d > PW / 2 - 1.4) rim = -0.12;
      }
      let sh = 0.6 + (fbm2(gx * 0.06, gy * 0.12, 3) - 0.5) * 0.18;
      // worn darker ruts along the middle, lighter dusty edges, a lip of shade at the far edge
      sh -= max(0, 1 - abs(f - 0.38) * 8) * 0.07 + max(0, 1 - abs(f - 0.66) * 8) * 0.06;
      if (f < 0.07) sh -= 0.18;
      else if (f > 0.93) sh += 0.06;
      // pebbles
      const ph = hash3(floor(wx / 2), floor(wz / 3), 5);
      if (ph > 0.975) sh += 0.22;
      else if (ph < 0.02) sh -= 0.2;
      return clamp(sh + rim, 0.05, 0.95);
    }
    // lawn: broad mowing stripes, soft patchiness, blade flecks, darker by the path edge
    const stripe = floor((wx + wz * 0.35) / 40) & 1 ? 0.025 : -0.015;
    let sh = 0.56 + stripe + (lawnA(gx, gy) - 0.5) * 0.16 + (lawnB(gx, gy) - 0.5) * 0.035;
    const fl = hash2(floor(wx), floor(wz / 2));
    if (fl > 0.95) sh += 0.1;
    else if (fl < 0.05) sh -= 0.1;
    const e = edge(gx);
    let dPath = min(abs(gy - e), abs(gy - e - PW));
    if (branch) dPath = min(dPath, max(0, branch(gx, gy) - PW / 2));
    if (dPath < 3) sh -= 0.1 * (1 - dPath / 3);
    // grass grows long and dark around the pond rim
    const pd = inPond(gx, gy);
    if (pd < 1.6) sh -= 0.1 * (1 - (pd - 1) / 0.6);
    if (m === Mt.clover) sh += 0.04;
    return clamp(sh, 0.05, 0.95);
  };
  return { mat: Mt.grass, skin, shade };
}

// leaf-cluster shading: lit side bright, shade side cool, broken up by leaf noise
export const leafShade = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) =>
  clamp(0.26 + 0.5 * l + 0.16 * max(0, up) + (fbm2(wx * 0.45 + wy * 0.3, wz * 0.45 - wy * 0.2, 2) - 0.5) * 0.4, 0.03, 0.97);

export function tree(Mt, gx, gy, seed, big) {
  const R = rng(seed * 131 + 7);
  const bark = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) =>
    clamp(0.26 + 0.5 * l + (sin(atan2(qz, qx) * 7 + wy * 0.25) > 0.6 ? -0.1 : 0) + (hash2(floor(wy / 3), floor(atan2(qz, qx) * 3)) - 0.5) * 0.08, 0.03, 0.95);
  return (ord) => {
    const o = ord();
    raw(Mt.bark, o);
    const H = 26 * big;
    // root flare + trunk + two main limbs into the crown
    frustum(G(gx, gy, 0), G(gx, gy, 4), 5 * big, 3.2 * big, bark);
    frustum(G(gx, gy, 3), G(gx, gy, H * 0.9), 3.4 * big, 2.4 * big, bark);
    for (const [dx, dz] of [[-1, 0.3], [1, -0.4]]) capsule3(G(gx, gy, H * 0.7), G(gx + dx * 10 * big, gy + dz * 5 * big, H * 1.15), 1.5 * big, bark);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.5;
      capsule3(G(gx, gy, 0.6), G(gx + cos(a) * 6.5 * big, gy + sin(a) * 3 * big, 0.3), 1.2 * big, bark);
    }
    // crown: a big rounded mass of leaf clusters, densest in the middle, sparse at the rim
    const c = ord();
    raw(Mt.canopy, c);
    const cy = H + 10 * big;
    ball(G(gx, gy, cy), [20 * big, 14 * big, 19 * big], leafShade);
    for (let i = 0; i < 34; i++) {
      const a = R() * TAU;
      const r = sqrt(R());
      const px = gx + cos(a) * r * 22 * big;
      const pz = gy + sin(a) * r * 10.5 * big;
      const ph = cy + (R() - 0.35) * 16 * big + (1 - r) * 7 * big;
      const s = (6 + R() * 6) * big;
      ball(G(px, pz, ph), [s, s * 0.85, s], leafShade);
    }
  };
}

export function bush(Mt, gx, gy, seed, flowers) {
  const R = rng(seed * 17 + 3);
  return (ord) => {
    const o = ord();
    raw(Mt.canopy, o);
    for (let i = 0; i < 9; i++) {
      const a = R() * TAU;
      const r = sqrt(R());
      const s = 4.5 + R() * 3;
      ball(G(gx + cos(a) * r * 9, gy + sin(a) * r * 4, 5 + R() * 4 + (1 - r) * 3), [s, s * 0.85, s], leafShade);
    }
    if (flowers) {
      raw(flowers, o);
      for (let i = 0; i < 7; i++) {
        const a = R() * TAU;
        const r = sqrt(R());
        ball(G(gx + cos(a) * r * 9, gy + sin(a) * r * 4 + 1, 10 + R() * 3), [1.4, 1.2, 1.4], lit(0.42, 0.42, 0.2));
      }
    }
  };
}

function flowerBed(api, Mt, b, cols, seed) {
  const R = rng(seed);
  const { P } = api;
  return (ord) => {
    const o = ord();
    // stone edging around the bed
    raw(Mt.stone, o);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      ball(G(b.x + cos(a) * 23, b.y + sin(a) * 10.5, 0.8), [2.4, 1.6, 2.6], lit(0.32, 0.46, 0.2));
    }
    // leafy clumps and blooms
    raw(Mt.canopy, o);
    for (let i = 0; i < 22; i++) {
      const a = R() * TAU;
      const r = sqrt(R()) * 0.85;
      ball(G(b.x + cos(a) * r * 19, b.y + sin(a) * r * 8, 3.4 + (1 - r) * 2), [4, 3.4, 4], leafShade);
    }
    for (let i = 0; i < 40; i++) {
      raw(cols[i % cols.length], o);
      const a = R() * TAU;
      const r = sqrt(R()) * 0.85;
      ball(G(b.x + cos(a) * r * 19, b.y + sin(a) * r * 8, 6.4 + (1 - r) * 2 + R() * 1.6), [1.7, 1.4, 1.7], lit(0.42, 0.42, 0.22));
    }
  };
}

function pondRim(Mt, pond) {
  const R = rng(77);
  return (ord) => {
    const o = ord();
    raw(Mt.stone, o);
    const n = 30;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (R() - 0.5) * 0.08;
      const gx = pond.x + cos(a) * (pond.rx + 1.5);
      const gy = pond.y + sin(a) * (pond.ry + 1);
      const s = 3.4 + R() * 1.8;
      ball(G(gx, gy, 0.6), [s, 1.9 + R() * 0.8, s * 0.9], lit(0.3, 0.48, 0.22));
    }
    // leafy clumps on the far bank
    raw(Mt.canopy, o);
    for (let i = 0; i < 10; i++) {
      const a = PI * 1.15 + (i / 9) * PI * 0.5;
      const gx = pond.x + cos(a) * (pond.rx + 5) + (R() - 0.5) * 4;
      const gy = pond.y + sin(a) * (pond.ry + 3);
      const s = 3.5 + R() * 2.5;
      ball(G(gx, gy, 3 + R() * 2), [s, s * 0.9, s], leafShade);
    }
  };
}

export function buildPark(api) {
  HV = api.HV ?? api.H;
  const { P, W, H, top, add } = api;
  const Mt = parkMats(api);
  const pond = { x: W - 40, y: top + 40, rx: 58, ry: 27 };
  const beds = [{ x: 40, y: H * 0.4 }, { x: W - 50, y: H * 0.55 }];
  const wd = api.outer ? parkWorldPlan(api) : null;
  if (wd) beds.push(...wd.beds);
  api.ground = parkGround(api, Mt, pond, beds, wd);
  add(pond.x, pond.y, pondRim(Mt, pond), { flat: true, block: { x: pond.x, y: pond.y, rx: pond.rx + 2, ry: pond.ry + 2 } });
  for (const [b, cols, seed] of [[beds[0], [P.red, P.yellow, P.white, Mt.pink], 5], [beds[1], [P.violet, P.white, Mt.pink, P.yellow], 6]]) {
    add(b.x, b.y, flowerBed(api, Mt, b, cols, seed), { flat: true, block: { x: b.x, y: b.y, rx: 25, ry: 12 } });
  }
  for (const [x, y, s, big] of [[22, top + 40, 11, 1.1], [W * 0.42, top + 20, 12, 0.9], [16, H * 0.6, 13, 1], [W - 18, H * 0.72, 14, 1.15]]) {
    add(x, y, tree(Mt, x, y, s, big * 1.2), { block: { x, y: y - 4, rx: 14 * big, ry: 9 * big } });
  }
  for (const [x, y, s, fl] of [[W * 0.3, H - 14, 21, Mt.pink], [W * 0.75, top + 76, 22, null], [W - 14, H * 0.36, 23, P.white]]) {
    add(x, y, bush(Mt, x, y, s, fl), { block: { x, y: y - 4, rx: 12, ry: 7 } });
  }
  benchWithSitter(api, W * 0.55, H * 0.83 - 18, Math.PI - 0.18, 'gran'); // faces the lawn
  // decor the player can buy: a rose arch over the old lady's bench; a raised rose bed on the
  // lawn by the flower bed and tree on the left
  api.decorAt?.('rosearch', W * 0.55, H * 0.83 - 16);
  api.decorAt?.('flowerbed', W * 0.3, H * 0.52);
  // a gazebo up on the left lawn between the corner tree and the flower bed; a cherry tree on
  // the right, between the white bush and the second bed
  api.decorAt?.('gazebo', 74, H * 0.27);
  api.decorAt?.('cherrytree', W * 0.78, H * 0.43);
  // small decor: a picnic rug on the lawn right of the middle, a bird feeder on the left above
  // the path, a tulip bed between the gazebo and the cherry tree, a stump below the path
  api.decorAt?.('picnic', W * 0.62, H * 0.66);
  api.decorAt?.('birdfeeder', 58, H * 0.71);
  api.decorAt?.('tulips', W * 0.5, H * 0.3);
  api.decorAt?.('stump', W * 0.86, H - 26);
  const lx = W * 0.18;
  const ly = H - 30;
  add(lx, ly, lamp(P, lx, ly));
  api.shadowOnly.push(wd ? edgeCanopies(P, api.X1 - api.X0, api.Y1 - api.Y0, 23, { x0: api.X0, y0: api.Y0 }) : edgeCanopies(P, W, H, 23));
  api.after.push(() => stampGlow(G(lx, ly, 65), 12, [1, 0.7, 0.3], 0.3));
  if (wd) parkWorld(api, Mt, wd);
}

// ------------------------------------------------------------------------------- world
// Beyond the core: the path runs on to both sides; branch paths climb past a gazebo lawn above
// and wind down past a second, bigger pond below; groves of trees at the sides, bushes, flower
// beds, benches turned toward the middle along the paths, lamps.
function parkWorldPlan(api) {
  const { W, H, HV, X0, X1, Y0, Y1 } = api;
  const edge = pathEdge(W, H, { x0: Math.floor(X0) - 2, x1: Math.ceil(X1) + 2 });
  const on = (x) => [x, edge(x) + 13];
  const gaz = { x: 70, y: -0.44 * HV, r: 40 };
  const paths = pathField(
    api,
    [
      // up from the main path on the left to the gazebo lawn, then on across the top
      [on(-160), [-150, 0.25 * HV], [-110, -0.08 * HV], [-30, -0.3 * HV], [gaz.x, gaz.y]],
      [[gaz.x, gaz.y], [170, -0.56 * HV], [300, -0.6 * HV], [450, -0.52 * HV], [600, -0.6 * HV], [X1 + 40, -0.62 * HV]],
      [[gaz.x, gaz.y], [10, -0.62 * HV], [-60, -0.78 * HV], [-90, Y0 - 40]],
      // down from the main path on the right, past the lower pond, to the bottom
      [on(470), [445, 1.0 * HV], [380, 1.22 * HV], [240, 1.42 * HV], [130, 1.6 * HV], [140, 1.8 * HV], [190, Y1 + 40]],
      [[240, 1.42 * HV], [-20, 1.5 * HV], [-180, 1.66 * HV], [X0 - 40, 1.7 * HV]],
    ],
    [gaz],
  );
  return {
    paths,
    gaz,
    ponds: [{ x: -150, y: 1.17 * HV, rx: 78, ry: 34 }],
    beds: [
      { x: -80, y: 0.6 * HV },
      { x: 440, y: 0.4 * HV },
      { x: 170, y: 1.18 * HV },
      { x: -40, y: -0.2 * HV },
      { x: 560, y: 1.25 * HV },
      { x: 420, y: -0.3 * HV },
    ].filter((b) => api.inWorld(b.x, b.y, 30)),
    edge,
  };
}

// an open bandstand: stone floor, eight white columns, a striped tent roof with a scalloped edge
function gazebo(P, Mt, gx, gy) {
  const sh = lit(0.28, 0.48, 0.14, 0.3, 8);
  return (ord) => {
    const cz = G(gx, gy)[2];
    const ang = (wx, wz, n) => (((Math.atan2(wz - cz, wx - gx) / TAU) * n) % n + n) % n;
    const o = ord();
    raw(Mt.stone, o);
    frustum(G(gx, gy, 0), G(gx, gy, 1.6), 31, 30, lit(0.3, 0.46, 0.2));
    frustum(G(gx, gy, 1.6), G(gx, gy, 4), 27, 27, lit(0.3, 0.46, 0.2));
    raw(P.white, o);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      const x = gx + cos(a) * 23;
      const z = cz + sin(a) * 23;
      capsule3([x, 4, z], [x, 31, z], 1.3, sh);
      ball([x, 5, z], [2.2, 1, 2.2], sh);
      // a low rail between the columns, open at the front steps
      if (i !== 1) {
        const b = ((i + 1.5) / 8) * TAU;
        capsule3([x, 11, z], [gx + cos(b) * 23, 11, cz + sin(b) * 23], 0.55, sh);
      }
    }
    const r = ord();
    raw(P.red, r);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(ang(wx, wz, 16)) % 2 ? P.white : -1));
    frustum(G(gx, gy, 31), G(gx, gy, 33), 29, 28, sh);
    frustum(G(gx, gy, 33), G(gx, gy, 52), 28, 3, lit(0.34, 0.44, 0.2, 0.2, 6));
    skin3(null);
    for (let i = 0; i < 20; i++) {
      const a = ((i + 0.5) / 20) * TAU;
      raw(i % 2 ? P.white : P.red, r);
      ball([gx + cos(a) * 28.6, 30.6, cz + sin(a) * 28.6], [3.6, 2, 3.6], lit(0.34, 0.4, 0.1));
    }
    raw(P.iron, r);
    ball(G(gx, gy, 53), 2, sh);
    capsule3(G(gx, gy, 53), G(gx, gy, 58), 0.5, sh);
  };
}

const PARK_SIT = ['man', 'gran', { ...PEOPLE.commuterB, top: '#6d8f5a' }, 'commuterA', { ...PEOPLE.gran, top: '#5f7fa8', scarf: '#c0553f' }];
const PARK_STAND = ['kid', { ...PEOPLE.man, top: '#a8584a', hair: '#8a5a3a' }, { ...PEOPLE.kid, top: '#d9493f', hair: '#c9a06a' }, 'commuterB'];

function parkWorld(api, Mt, wd) {
  const { P, W, HV, X0, X1, Y0, Y1, add } = api;
  const ok = (x, y) => api.inWorld(x, y, 24);
  const glows = [];
  let nP = 0;
  let nSit = 0;
  let nStand = 0;
  const tossNext = () => nP++ % 3 === 1;
  // trees: groves at the sides, rows along the top and bottom, a few loose ones nearer the middle
  const trees = [
    [-300, -0.62], [-250, -0.5], [-312, -0.22], [-260, 0.12], [-310, 0.4], [-240, 0.72], [-312, 0.95], [-300, 1.48], [-240, 1.62], [-310, 1.82],
    [620, -0.68], [668, -0.4], [600, -0.15], [660, 0.2], [610, 0.5], [668, 0.8], [620, 1.05], [660, 1.4], [600, 1.68], [668, 1.85],
    [-150, -0.72], [200, -0.78], [340, -0.74], [520, -0.8], [-30, 1.88], [330, 1.9], [470, 1.75],
    [-70, 0.34], [430, 0.62], [-60, 1.0], [520, 0.22], [300, 1.12],
  ];
  trees.forEach(([x, f], i) => {
    const y = f * HV + (hash2(i, 5) - 0.5) * 20;
    const big = 0.9 + hash2(i, 9) * 0.3;
    if (ok(x, y) && wd.paths(x, y) > 24) add(x, y, tree(Mt, x, y, 60 + i, big * 1.2), { block: { x, y: y - 4, rx: 14 * big, ry: 9 * big } });
  });
  const bushes = [[-200, -0.4, P.white], [-210, 0.3, null], [-120, 0.82, Mt.pink], [560, -0.3, null], [540, 0.66, P.yellow], [580, 1.2, null], [100, 1.32, Mt.pink], [-230, 1.32, null], [250, -0.32, P.white], [-110, -0.5, null], [400, 1.62, Mt.pink], [-90, 1.75, null], [480, -0.66, null]];
  bushes.forEach(([x, f, fl], i) => {
    const y = f * HV;
    if (ok(x, y) && wd.paths(x, y) > 20) add(x, y, bush(Mt, x, y, 80 + i, fl), { block: { x, y: y - 4, rx: 12, ry: 7 } });
  });
  const BEDC = [[P.red, P.yellow, P.white, Mt.pink], [P.violet, P.white, Mt.pink, P.yellow], [P.yellow, P.red, P.white], [Mt.pink, P.white, P.violet]];
  wd.beds.forEach((b, i) => add(b.x, b.y, flowerBed(api, Mt, b, BEDC[i % 4], 30 + i), { flat: true, block: { x: b.x, y: b.y, rx: 25, ry: 12 } }));
  // the lower pond with its stone rim
  for (const pd of wd.ponds) add(pd.x, pd.y, pondRim(Mt, pd), { flat: true, block: { x: pd.x, y: pd.y, rx: pd.rx + 2, ry: pd.ry + 2 } });
  const g = wd.gaz;
  if (ok(g.x, g.y)) add(g.x, g.y, gazebo(P, Mt, g.x, g.y), { block: { x: g.x, y: g.y - 1, rx: 32, ry: 16 } });
  // benches by the paths, turned toward the middle
  const bench = (x, y, sit = true) => ok(x, y) && benchToward(api, x, y, sit ? PARK_SIT[nSit++ % PARK_SIT.length] : null, { toss: sit && tossNext(), P });
  bench(-185, 0.32 * HV);
  bench(-60, -0.12 * HV, false);
  bench(170, -0.36 * HV);
  bench(410, 0.92 * HV);
  bench(-100, 1.28 * HV);
  bench(330, 1.52 * HV, false);
  bench(560, 0.4 * HV);
  bench(-250, 0.6 * HV, false);
  const lampAt = (x, y) => {
    if (!ok(x, y)) return;
    add(x, y, lamp(P, x, y));
    glows.push([x, y]);
  };
  for (const [x, f] of [[-125, 0.05], [-20, -0.36], [150, -0.5], [480, 0.84], [300, 1.3], [160, 1.72], [-60, 1.42], [-260, 0.52 + 0.1], [560, -0.52], [600, 0.58]]) lampAt(x, f * HV);
  const stand = (x, y, opts = {}) => ok(x, y) && stander(api, x, y, PARK_STAND[nStand++ % PARK_STAND.length], { toss: opts.toss ?? tossNext(), ...opts });
  stand(-60, 1.1 * HV, { carry: 'popcorn', scale: 0.8, toss: false, dir: Math.PI * 0.6 });
  stand(120, -0.38 * HV);
  stand(30, -0.5 * HV, { pose: 'phone', toss: false });
  stand(500, 0.98 * HV);
  stand(-220, 1.08 * HV, { scale: 0.85, dir: Math.PI * 0.9, toss: false });
  api.after.push(() => {
    for (const [x, y] of glows) stampGlow(G(x, y, 65), 12, [1, 0.7, 0.3], 0.3);
  });
}
