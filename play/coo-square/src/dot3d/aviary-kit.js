// The aviary's kit (새장, 섬 마을): a ground painter for one or more
// grass islands over a sea of clouds (cliff strata, vines, roots, the islands' shadows on the
// clouds), with optional raised tiers (a retaining wall band, stairs, falls) and painted plank
// bridges between islands; and the props every candidate shares, in one palette (cream stone,
// sage grass, gold trim, rose): terraced drums and rock knolls for the pieces that float on their
// own base, pedestals and rose arches for the prize birds, lamps, hedges, flower beds, cloud puffs,
// plank bridges with posts and sagging rope rails, a docking mast, a cloud bank, the islets' own
// plants (cypress, pine, hay bale, boulder, bunting). Builders work in core-local game coordinates.
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, rotY } from './core3d.js';
import { G } from './view.js';
import { hash2, fbm2, lit, masonry, rng } from './kit.js';
import { parkMats, tree, bush } from './map-park.js';
import { stampGlow } from './props.js';
import { AVIARY_GLOWS } from './decor-aviary.js';

export { tree, bush };
const { floor, abs, sin, cos, PI, hypot, max, min, sqrt, atan2 } = Math;
const TAU = PI * 2;
export const sh = lit(0.28, 0.48, 0.14);
export const gloss = lit(0.3, 0.46, 0.16, 0.5, 12);
export const goldSh = lit(0.3, 0.46, 0.16, 0.7, 9);
export const leafSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + 0.5 * l + 0.14 * max(0, up) + (fbm2(wx * 0.5 + wy * 0.3, wz * 0.5, 2) - 0.5) * 0.36, 0.04, 0.96);
const cloudSh = (l, qx, qy, qz, nv, up) => clamp(0.5 + 0.3 * l + 0.2 * max(0, up), 0.22, 0.99);
const strata = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.42 * l + sin((wy + fbm2(wx * 0.1, 1, 2) * 5) * 1.1) * 0.08, 0.04, 0.9);
export const gyOf = (api) => (wz) => wz / 2 + (api.HV ?? api.H) / 2;

// the one palette: park grass (the pieces' meadow caps use the same ramp), the pieces' rock,
// marble and gold, a warm cream stone for paths, walls and drums
export function mats(api) {
  const { M } = api;
  const Mt = parkMats(api);
  return {
    Mt,
    sky: M('4a6aa8 5878b4 6888c2 7a9ace 8eaed8 a4c0e2 bcd2ec d4e2f4 eaf2fa fafdff', '30467a', 0.3, 0.04),
    cliff: M('2a1a1c 3e2622 563628 6e4630 885a3a a2704a bc8a5e d4a878', '1a0f12', 0.3, 0.06),
    rock: M('2e2c3a 423e4e 585264 706a7c 8a8496 a6a0ae c2bcc8', '1e1c28', 0.22, 0.1),
    cream: M('4a3a30 66523e 86704e a68e64 c4ae80 dccaa0 eee2c4 faf4e4', '30241c', 0.18, 0.1),
    marble: M('4a4656 645f70 7e788a 9a93a4 b6afbc d0cad2 e6e2e6 f6f4f4 fffefc', '2c2a36', 0.16, 0.14),
    gold: M('3d2416 63391c 8f5822 bb7f2a dfa838 f5c850 ffe384 fff4c0', '24150d', 0.14, 0.18),
    velvet: M('2a0f1e 46152c 66203c 88304c a8445a c4606c', '1a0812', 0.14, 0.1),
    cloud: M('6a7aa8 8496c0 9eb0d4 b8c8e4 d0dcf0 e4ecf8 f4f8fe ffffff', '5a6a96', 0.2, 0.06),
    plank: M('2a1a12 3e281a 563822 6e4a2c 885e38 a27446 ba8c58', '1a0f0a', 0.24, 0.08),
    rope: M('4a3018 70491f 98692e bb8a45 d6ad66', '2a1a0e', 0.1, 0.06),
    hedge: M('0c1a16 12261e 1a3426 22442c 2e5632 3c6a38 4e7e3e 66943e', '08120e', 0.28, 0.08),
    wheat: M('3a2a14 5c4318 81601e a67f28 c9a23a e3c25a f4dc86', '241a0c', 0.26, 0.1),
    pine: M('0a1a1a 0f2624 15342e 1c4436 26543c 326444', '06100f', 0.26, 0.08),
    blue: M('1a3a6a 24508a 3268a8 4484c4 5ca0da 7cbce8 a4d6f2', '102446', 0.12, 0.14),
    root: M('2e1c10 4a3018 664424 845a32 a07444 ba8e5a d2aa78', '1e120a', 0.16, 0.12),
    // dry, bare earth (an islet before anything stands on it): dusty, greyish brown
    dry: M('342c28 4a403a 615449 786a5c 8e7f70 a49584 bcae9c', '201a18', 0.18, 0.08),
    // a sleeping islet's other looks (design/aviary-look.html): young spring grass, warm sand
    sprout: M('2c3a26 3e5232 546c3e 6e874c 8aa25c a6ba72 c2d08e dce4ac eef2cc', '1e2a1a', 0.26, 0.08),
    sand: M('4a3426 6a4c34 8c6a48 ae8a60 c8a87a dcc296 ecd8b2 f8ecd2', '30221a', 0.2, 0.08),
    water: Mt.pond,
  };
}

// ---------------- the ground ----------------
// cfg.islands: [{ cx, cy, rx, ry, seed, depth (cliff depth at the middle), wob }]
// cfg.tiers: [{ isl, cx, cy, rx, ry, wall, stairs: [[x0, x1]], falls: [[x0, x1]] }], upper first: a
//   raised level (inside its ellipse and the island) with a retaining wall face of `wall` rows under
//   its front edge, steps where `stairs` cross it, water where `falls` do
// cfg.bridges: [{ x0, y0, x1, y1, w }]: painted plank bridges (over sky, between islands)
// cfg.top(x, y, isl, level) → a material for special ground (paths, beds) or null; cfg.topShade(x, y, m) → a shade or null
export function islandGround(api, X, cfg) {
  const { Mt } = X;
  const gy = gyOf(api);
  const X0 = floor(api.X0 ?? 0);
  const X1 = Math.ceil(api.X1 ?? api.W);
  const NC = X1 - X0 + 1;
  const isl = cfg.islands.map((I, n) => {
    const NT = 256;
    const rt = new Float32Array(NT);
    for (let i = 0; i < NT; i++) {
      const a = (i / NT) * TAU;
      rt[i] = 1 + (fbm2(cos(a) * 1.6 + 3 + I.seed, sin(a) * 1.6 + 5, 3) - 0.5) * (I.wob ?? 0.11);
    }
    const rAt = (a) => rt[((floor(((a + TAU) % TAU) / TAU * NT)) + NT) % NT];
    const edge = (x, y) => {
      const u = (x - I.cx) / I.rx;
      const v = (y - I.cy) / I.ry;
      return hypot(u, v) - rAt(atan2(v, u));
    };
    const bot = new Float32Array(NC).fill(-1);
    const cd = new Float32Array(NC);
    for (let x = X0; x <= X1; x++) {
      if (abs(x - I.cx) > I.rx * 1.1) continue;
      let yb = -1;
      for (let y = I.cy; y < I.cy + I.ry * 1.15; y += 0.5) if (edge(x, y) < 0) yb = y;
      if (yb < 0) continue;
      const k = x - X0;
      bot[k] = yb;
      const across = sqrt(max(0, 1 - ((x - I.cx) / (I.rx * 1.04)) ** 2));
      const D = I.depth ?? 40;
      cd[k] = (D * 0.4 + D * 0.6 * across) * (0.8 + 0.4 * fbm2(x * 0.06 + n, 3.3, 2)) + (hash2(floor(x / 3), 9 + n) - 0.5) * 3;
    }
    return { ...I, edge, bot, cd, n };
  });
  // tiers: their front edge (lowest row inside) per column
  const tiers = (cfg.tiers || []).map((T) => {
    const I = isl[T.isl];
    const inE = (x, y) => ((x - T.cx) / T.rx) ** 2 + ((y - T.cy) / T.ry) ** 2 < 1 && I.edge(x, y) < -0.02;
    const tb = new Float32Array(NC).fill(-1);
    for (let x = X0; x <= X1; x++) {
      if (abs(x - T.cx) > T.rx) continue;
      let yb = -1;
      for (let y = T.cy; y < T.cy + T.ry; y += 0.5) if (inE(x, y)) yb = y;
      tb[x - X0] = yb;
    }
    return { ...T, inE, tb };
  });
  const col = (x) => {
    const k = floor(x) - X0;
    return k >= 0 && k < NC ? k : -1;
  };
  const inRange = (x, list) => (list || []).some(([a, b]) => x >= a && x <= b);
  // bridges: distance along / across each
  const bridges = (cfg.bridges || []).map((B) => {
    const dx = B.x1 - B.x0;
    const dy = B.y1 - B.y0;
    const L = hypot(dx, dy);
    return { ...B, ux: dx / L, uy: dy / L, L };
  });
  const onBridge = (x, y) => {
    for (const B of bridges) {
      const px = x - B.x0;
      const py = y - B.y0;
      const a = px * B.ux + py * B.uy;
      const c = -px * B.uy + py * B.ux;
      if (a >= -2 && a <= B.L + 2 && abs(c) <= B.w / 2) return [B, a, c];
    }
    return null;
  };
  // under a bridge (its shadow on the clouds, its hanging rope)
  const underBridge = (x, y) => {
    for (const B of bridges) {
      const px = x - B.x0;
      const py = y - (B.y0 + 10);
      const a = px * B.ux + py * B.uy;
      const c = -px * B.uy + py * B.ux;
      if (a >= 0 && a <= B.L && abs(c) <= B.w / 2 + 2) return true;
    }
    return false;
  };
  // zone: [kind, island, a, b]
  // kinds: 0 sky · 1 top (a = level) · 2 wall (a = tier, b = depth 0..1) · 3 cliff (b = depth 0..1)
  //        4 vine · 5 root · 6 bridge (a = along, b = across)
  let lastX = NaN;
  let lastY = NaN;
  let last = null;
  const zone = (x, y) => {
    if (x === lastX && y === lastY) return last;
    lastX = x;
    lastY = y;
    // island tops, front first
    let best = null;
    for (const I of isl) if (I.edge(x, y) < 0 && (!best || I.cy > best.cy)) best = I;
    if (best) {
      // tiers on it
      let level = 0;
      const tl = tiers.filter((T) => T.isl === best.n);
      const k = col(x);
      for (let t = 0; t < tl.length; t++) {
        const T = tl[t];
        if (T.inE(x, y)) {
          level = tl.length - t;
          break;
        }
        const tb = k >= 0 ? T.tb[k] : -1;
        if (tb > 0 && y > tb && y <= tb + T.wall) return (last = [2, best, t, (y - tb) / T.wall, T]);
      }
      return (last = [1, best, level]);
    }
    const br = onBridge(x, y);
    if (br) return (last = [6, null, br[1], br[2], br[0]]);
    // cliffs: the nearest (front-most) wins
    const k = col(x);
    let cl = null;
    if (k >= 0) {
      for (const I of isl) {
        if (I.bot[k] < 0 || y < I.bot[k]) continue;
        const d = y - I.bot[k];
        const cd = I.cd[k];
        let z = null;
        if (d < cd) {
          const vc = floor(x / 2);
          if (hash2(vc, 17 + I.n) > 0.82 && d < cd * (0.3 + hash2(vc, 23) * 0.6) && (floor(x) & 1) === 0) z = [4, I, d / cd];
          else z = [3, I, 0, d / cd];
        } else {
          const rc = floor(x / 3);
          if (hash2(rc, 31 + I.n) > 0.8 && (floor(x) % 3) === 0 && d < cd + 4 + hash2(rc, 37) * 16) z = [5, I, (d - cd) / 20];
        }
        if (z && (!cl || I.cy > cl[1].cy)) cl = z;
      }
    }
    if (cl) return (last = cl);
    return (last = [0, null]);
  };
  api.ground = {
    mat: Mt.grass,
    skin: (wx, wy, wz) => {
      const y = gy(wz);
      const z = zone(wx, y);
      switch (z[0]) {
        case 0:
          return X.sky;
        case 2: {
          const T = z[4];
          if (inRange(wx, T.falls)) return X.water;
          return X.cream;
        }
        case 3:
          return X.cliff;
        case 4:
          return Mt.canopy;
        case 5:
          return Mt.bark;
        case 6: {
          const c = z[3];
          const B = z[4];
          return abs(c) > B.w / 2 - 1.4 ? X.rope : X.plank;
        }
        default: {
          const I = z[1];
          const e = I.edge(wx, y);
          if (e > -0.012) return y > I.cy ? Mt.grass : X.rock;
          const m = cfg.top ? cfg.top(wx, y, I.n, z[2]) : null;
          if (m) return m;
          const p = fbm2(wx * 0.035 + 11, y * 0.05 + 4, 3);
          if (p > 0.68 && hash2(floor(wx / 2), floor(y / 2)) > 0.94) return Mt.daisy;
          if (p < 0.4) return Mt.clover;
          return Mt.grass;
        }
      }
    },
    shade: (wx, wz, zz, m) => {
      const y = gy(wz);
      const z = zone(wx, y);
      if (z[0] === 0) {
        const n = fbm2(wx * 0.011 + 2, y * 0.019, 4);
        const n2 = fbm2(wx * 0.011 + 2, (y - 5) * 0.019, 4);
        const bill = clamp((n - 0.4) * 4, 0, 1);
        let s = 0.24 + bill * 0.56 + clamp((n - n2) * 9, -0.1, 0.18) * bill + (fbm2(wx * 0.05, y * 0.07, 2) - 0.5) * 0.1;
        // the islands' shadows on the clouds below their cliffs, and the bridges'
        const k = col(wx);
        if (k >= 0) {
          for (const I of isl) {
            if (I.bot[k] < 0 || y < I.bot[k]) continue;
            const d = y - I.bot[k] - I.cd[k];
            if (d > 0 && d < 60) s -= clamp(1 - d / 60, 0, 1) * 0.3;
          }
        }
        if (underBridge(wx, y)) s -= 0.16;
        return clamp(s, 0.04, 0.98);
      }
      if (z[0] === 2) {
        const T = z[4];
        const u = z[3];
        const k = col(wx);
        const d = k >= 0 ? y - T.tb[k] : 0;
        if (m === X.water) {
          // falls: bright streaks, foam at the foot
          const st = sin(wx * 1.7 + floor(d / 2) * 0.3) * 0.12;
          return clamp(0.62 + st + (u > 0.8 ? 0.28 : 0) + (hash2(floor(wx), floor(d / 2)) > 0.86 ? 0.16 : 0), 0.2, 0.99);
        }
        if (inRange(wx, T.stairs)) {
          // steps: a lit tread over a shaded riser
          return clamp((d % 4) < 1.6 ? 0.76 : 0.46, 0.1, 0.9);
        }
        // a retaining wall: a lit coping row, courses of blocks, a dark foot
        if (d < 2) return 0.8;
        if (u > 0.9) return 0.22;
        const row = floor((d - 2) / 4);
        const jx = (wx + (row & 1) * 5) % 10;
        const joint = jx < 1 || (d - 2) % 4 < 0.9;
        return clamp(0.56 - u * 0.18 + (hash2(floor((wx + (row & 1) * 5) / 10), row) - 0.5) * 0.12 - (joint ? 0.16 : 0), 0.1, 0.9);
      }
      if (z[0] === 3) {
        const I = z[1];
        const k = col(wx);
        const d = k >= 0 ? y - I.bot[k] : 0;
        if (d < 2) return 0.62;
        const band = sin((d + fbm2(wx * 0.05, 1.7, 2) * 9) * 0.9);
        const rock = hash2(floor(wx / 4), floor(d / 3)) > 0.86 ? 0.14 : 0;
        const side = abs(wx - I.cx) / I.rx;
        return clamp(0.58 - z[3] * 0.34 + band * 0.08 + rock - side * 0.16 + (hash2(floor(wx), floor(d)) - 0.5) * 0.08, 0.04, 0.9);
      }
      if (z[0] === 4) return clamp(0.56 - z[2] * 0.3 + (hash2(floor(wx), floor(y)) - 0.5) * 0.2, 0.08, 0.9);
      if (z[0] === 5) return clamp(0.36 - (y % 3) * 0.04, 0.05, 0.6);
      if (z[0] === 6) {
        const a = z[2];
        if (m === X.rope) return 0.5 + (floor(a / 3) % 2) * 0.12;
        // planks across the bridge, a dark gap between each
        return clamp(0.6 + (hash2(floor(a / 3), 5) - 0.5) * 0.16 - (a % 3 < 0.8 ? 0.22 : 0), 0.1, 0.9);
      }
      // island tops
      const I = z[1];
      const e = I.edge(wx, y);
      if (e > -0.012) return y > I.cy ? 0.42 : 0.7;
      if (cfg.topShade) {
        const s = cfg.topShade(wx, y, m, I.n, z[2]);
        if (s != null) return s;
      }
      if (m === Mt.daisy) return clamp(0.62 + (hash2(floor(wx), floor(y)) - 0.5) * 0.3, 0.2, 0.95);
      // grass: soft mowing stripes; darker in the strip under a wall (its shade)
      const stripe = floor((wx + 400) / 14) % 2 ? 0.035 : -0.035;
      let s = 0.56 + stripe + (fbm2(wx * 0.05, y * 0.06, 3) - 0.5) * 0.26 + sin((wx + y * 0.6) * 0.08) * 0.04 + (hash2(floor(wx / 3), floor(y / 2)) > 0.93 ? 0.12 : 0) + (e > -0.05 ? 0.06 : 0);
      const k = col(wx);
      for (const T of tiers) {
        if (T.isl !== I.n || k < 0 || T.tb[k] < 0) continue;
        const d = y - T.tb[k] - T.wall;
        if (d >= 0 && d < 6) s -= (1 - d / 6) * 0.16;
      }
      return clamp(s, 0.08, 0.96);
    },
  };
  // for builders: which island/level a point is on, and the lip row at a column
  return {
    zone: (x, y) => {
      const z = zone(x, y);
      lastX = NaN;
      return z[0] === 1 ? { isl: z[1].n, level: z[2] } : z[0] === 6 ? { bridge: true } : null;
    },
    lip: (n, x) => {
      const k = col(x);
      return k >= 0 ? isl[n].bot[k] : -1;
    },
    edge: (n, x, y) => isl[n].edge(x, y),
    tierFront: (t, x) => {
      const k = col(x);
      return k >= 0 ? tiers[t].tb[k] : -1;
    },
  };
}

// flagstones: a shade for a path material at a point
export function flagstone(wx, y) {
  const row = floor(y / 5);
  const col = floor((wx + (row & 1) * 4) / 8);
  const jx = (wx + (row & 1) * 4) % 8;
  const jy = y % 5;
  const joint = jx < 0.9 || jy < 0.8;
  return clamp(0.68 + (hash2(col, row) - 0.5) * 0.14 - (joint ? 0.17 : 0), 0.2, 0.95);
}

// ---------------- props ----------------
// a decor at a spot; tells whether it is bought (drawn)
export function place(api, id, x, y) {
  const add = api.add;
  let got = false;
  api.add = (...a) => {
    got = true;
    return add(...a);
  };
  api.decorAt(id, x, y);
  api.add = add;
  return got;
}

// a terraced drum of cream stone the height of a piece's own floating base: masonry courses, a gold
// band under the lip, a lawn top, steps up its front. r: its radius, h: its height
export function drum(X, x, y, r, h, { steps = true, lawn = true, stone = 'cream' } = {}) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const S = X[stone];
    raw(S, o);
    frustum([x, 0, z], [x, 1.6, z], r + 3.4, r + 3, sh);
    frustum([x, 1.6, z], [x, h - 1.6, z], r + 2, r + 1.4, masonry(3, Math.max(14, r * 1.4), 0.3, 0.46));
    raw(X.gold, o);
    frustum([x, h - 1.6, z], [x, h - 0.8, z], r + 2.2, r + 2.2, goldSh);
    raw(S, o);
    frustum([x, h - 0.8, z], [x, h, z], r + 2.6, r + 2.6, sh);
    if (lawn) {
      raw(X.Mt.grass, o);
      ball([x, h, z], [r + 0.4, 1.2, r + 0.4], leafSh);
    }
    if (steps) {
      raw(S, o);
      const n = max(2, Math.round(h / 3));
      const s = h / n;
      for (let k = 0; k < n; k++) {
        const top = (k + 1) * s;
        const front = z + r + 2.4 + (n - 1 - k) * 2.2 + 2.2;
        const back = z + r - 3;
        box([x, top / 2, (front + back) / 2], [6, top / 2, (front - back) / 2], (l, qx, qy, qz, nv, up) => clamp(0.36 + 0.4 * l + 0.16 * max(0, up), 0.08, 0.96));
      }
      raw(X.gold, o);
      for (const sx of [-1, 1]) capsule3([x + sx * 6.6, 0, z + r + n * 2.2 + 3], [x + sx * 6.6, 3.4, z + r + n * 2.2 + 3], 0.7, goldSh);
    }
  };
}
// a rock knoll for a piece's own floating base (archipelago): strata body, boulders, grass cap
export function knoll(X, x, y, r, h, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.cliff, o);
    frustum([x, 0, z], [x, h * 0.5, z], r + 5, r + 2, strata);
    frustum([x, h * 0.5, z], [x, h - 0.4, z], r + 2, r + 0.8, strata);
    raw(X.rock, o);
    for (let i = 0; i < 7; i++) {
      const a = 0.25 + (i / 7) * 2.7;
      ball([x + cos(a) * (r + 4), 1 + R() * h * 0.4, z + sin(a) * (r + 4)], [3 + R() * 2, 2.4 + R() * 1.6, 2.6 + R() * 1.4], sh);
    }
    raw(X.Mt.grass, o);
    ball([x, h - 0.4, z], [r + 1.6, 1.6, r + 1.6], leafSh);
    raw(X.Mt.canopy, o);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + R() * 0.3;
      ball([x + cos(a) * (r + 1.8), h - 1.4 - R() * 3, z + sin(a) * (r + 1.8)], 1.6 + R(), leafSh);
    }
  };
}
// what stands on a drum or knoll before its piece is bought: a clipped round topiary in a ring
// of flowers (the spot looks planned, not bare)
export function padGarden(X, x, y, h, r, seed = 3) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.cream, o);
    frustum([x, h, z], [x, h + 2.4, z], 4.4, 4, sh);
    raw(X.hedge, o);
    ball([x, h + 7, z], [5.4, 5.4, 5.4], leafSh);
    ball([x, h + 13.6, z], [3.4, 3.4, 3.4], leafSh);
    const n = max(8, floor(r * 0.9));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      raw([X.Mt.pink, X.Mt.daisy, X.gold][i % 3], o);
      ball([x + cos(a) * r * 0.62, h + 1.2, z + sin(a) * r * 0.62], 1.2 + R() * 0.4, lit(0.42, 0.4, 0.2));
    }
  };
}
// a marble column with a gold top plate and a velvet cushion (h: height of the top)
export function pedestal(X, gx, gy, h = 24, r = 6) {
  return (ord) => {
    const o = ord();
    raw(X.marble, o);
    frustum(G(gx, gy, 0), G(gx, gy, 3), r + 3, r + 2.6, masonry(3, 30, 0.3, 0.46));
    frustum(G(gx, gy, 3), G(gx, gy, h - 3), r, r - 0.6, (l, qx, qy, qz) => clamp(0.34 + 0.44 * l + (sin(atan2(qz, qx) * 10) > 0.5 ? 0.08 : 0), 0.06, 0.97));
    raw(X.gold, o);
    frustum(G(gx, gy, h - 3), G(gx, gy, h - 2), r + 1.6, r + 1.6, gloss);
    frustum(G(gx, gy, 3), G(gx, gy, 4), r + 0.4, r + 0.4, gloss);
    raw(X.velvet, o);
    frustum(G(gx, gy, h - 2), G(gx, gy, h), r + 1.2, r + 1, lit(0.34, 0.44, 0.2));
  };
}
// a rose arch (marble posts and arc under climbing roses); a bird sits on top at 47
export function roseArch(X, x, y, w = 15) {
  return (ord) => {
    const o = ord();
    const Mt = X.Mt;
    raw(X.marble, o);
    const z = G(x, y)[2];
    for (const s of [-1, 1]) {
      frustum([x + s * w, 0, z], [x + s * w, 3, z], 4.4, 4, sh);
      frustum([x + s * w, 3, z], [x + s * w, 32, z], 3.2, 2.8, masonry(4, 20, 0.3, 0.46));
    }
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * PI;
      ball([x + cos(a) * w, 32 + sin(a) * 13, z], 3, sh);
    }
    raw(Mt.canopy, o);
    const R = rng(x * 7 + y);
    for (let i = 0; i < 18; i++) {
      const a = R() * PI;
      const s = R() < 0.5 ? -1 : 1;
      if (i < 12) ball([x + cos(a) * w + (R() - 0.5) * 4, 32 + sin(a) * 13 + 2 + R() * 2, z + (R() - 0.5) * 5], 2.4, leafSh);
      else ball([x + s * w + (R() - 0.5) * 3, 6 + R() * 24, z + 2.6], 2, leafSh);
    }
    raw(Mt.pink, o);
    for (let i = 0; i < 16; i++) {
      const a = R() * PI;
      const s = R() < 0.5 ? -1 : 1;
      if (i < 10) ball([x + cos(a) * (w + 1), 34 + sin(a) * 14, z + 2.4], 1.2, lit(0.4, 0.42, 0.2));
      else ball([x + s * (w + 1), 8 + R() * 22, z + 3.6], 1.1, lit(0.4, 0.42, 0.2));
    }
  };
}
// a garden lamp: cream post on a foot, a gold lantern with a warm light (glows: a list the
// builder stamps after lighting)
export function lamp(X, x, y, glows, h = 20) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.cream, o);
    frustum([x, 0, z], [x, 2, z], 2.4, 2, sh);
    capsule3([x, 2, z], [x, h, z], 0.7, sh);
    raw(X.gold, o);
    frustum([x, h, z], [x, h + 0.8, z], 2, 2, goldSh);
    raw(X.Mt.daisy, o);
    box([x, h + 2.6, z], [1.4, 1.8, 1.4], () => 0.96);
    raw(X.gold, o);
    frustum([x, h + 4.4, z], [x, h + 6.2, z], 2.4, 0.4, goldSh);
    glows.push({ p: [x, h + 2.6, z + 1.6], r: 10, rgb: [1, 0.86, 0.55], k: 0.3 });
  };
}
// a row of clipped hedge balls between two points
export function hedgeRow(X, x0, y0, x1, y1, r = 3.2) {
  const n = max(2, Math.round(hypot(x1 - x0, y1 - y0) / (r * 1.5)));
  return (ord) => {
    const o = ord();
    raw(X.hedge, o);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const [x, , z] = G(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
      ball([x, r * 0.9, z], [r, r, r], leafSh);
    }
  };
}
// a round flower bed: a low clipped hedge ring, flowers mounded inside (closed shapes only)
export function flowerBed(X, x, y, r, seed = 1, colors = null) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    const cs = colors || [X.Mt.pink, X.Mt.daisy, X.gold];
    raw(X.hedge, o);
    const n = max(10, floor(r * 2.2));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ball([x + cos(a) * r, 1.8, z + sin(a) * r * 1.4], 2, leafSh);
    }
    raw(X.Mt.canopy, o);
    ball([x, 1, z], [r - 1, 2.4, (r - 1) * 1.4], leafSh);
    for (let i = 0; i < r * 3; i++) {
      const a = R() * TAU;
      const d = sqrt(R()) * (r - 1.6);
      raw(cs[i % cs.length], o);
      ball([x + cos(a) * d, 2.6 + R() * 1.2, z + sin(a) * d * 1.4], 1.1 + R() * 0.4, lit(0.42, 0.4, 0.2));
    }
  };
}
// a cloud puff low in the sky (weaving between islands); s: size
export function cloudPuff(X, x, y, s = 1, seed = 1, h = 2) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.cloud, o);
    for (let i = 0; i < 7; i++) ball([x + (R() - 0.5) * 26 * s, h + R() * 4 * s, z + (R() - 0.5) * 10 * s], (5 + R() * 4) * s, cloudSh);
  };
}
// a mooring mast (for the airship): a slim cream tower with gold rings and a cone
export function mast(X, x, y, h = 34) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.cream, o);
    frustum([x, 0, z], [x, 3, z], 5.6, 5, masonry(3, 16, 0.3, 0.46));
    frustum([x, 3, z], [x, h, z], 2.6, 1.6, sh);
    raw(X.gold, o);
    for (const k of [0.35, 0.7]) frustum([x, 3 + (h - 3) * k, z], [x, 3.8 + (h - 3) * k, z], 2.8, 2.8, goldSh);
    frustum([x, h, z], [x, h + 4, z], 2.6, 0.4, goldSh);
    ball([x, h + 4.6, z], 0.9, goldSh);
  };
}
// a little wooden post (bridge ends), rope over the top
export function post(X, x, y, h = 7) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.plank, o);
    capsule3([x, 0, z], [x, h, z], 0.9, sh);
    raw(X.gold, o);
    ball([x, h + 0.6, z], 1, goldSh);
  };
}
// glow stamping after lighting: the pieces' (AVIARY_GLOWS, once each) and the builder's own
export function stampGlows(api, glows) {
  AVIARY_GLOWS.length = 0;
  api.after.push(() => {
    const seen = new Set();
    for (const g of [...AVIARY_GLOWS, ...glows]) {
      const key = g.p.map((v) => Math.round(v)).join(',') + ':' + g.r;
      if (seen.has(key)) continue;
      seen.add(key);
      stampGlow(g.p, g.r, g.rgb, g.k);
    }
  });
}

// the bases the floating pieces stand on (radius, height of their own base); others stand on the ground
export const BASES = {
  skycastle: { r: 36, h: 28 },
  observatory: { r: 20, h: 20 },
  skylighthouse: { r: 16, h: 14 },
  greenhouse: { r: 27, h: 14 },
  stargarden: { r: 25, h: 10 },
};
// a piece on its base: the base (drum or knoll) always, a garden on it until the piece is bought
export function based(api, X, id, x, y, kind = 'drum', seed = 1) {
  const B = BASES[id];
  const r = B.r;
  const block = { x, y: y - 1, rx: r + 4, ry: (r + 4) * 0.5 };
  if (kind === 'knoll') api.add(x, y, knoll(X, x, y, r, B.h, seed), { block });
  else api.add(x, y, drum(X, x, y, r, B.h), { block });
  const got = place(api, id, x, y);
  if (!got) api.add(x, y - 0.5, padGarden(X, x, y, B.h, r, seed), { noBlock: true });
  return got;
}

// ---------------- bridges, mast, clouds, the islets' plants ----------------
const plankSh = (l, qx, qy, qz, nv, up) => clamp(0.34 + 0.4 * l + 0.14 * max(0, up), 0.06, 0.94);
// a plank bridge from (x0, y0) to (x1, y1), w wide (game units): two stringers under a deck of
// planks rising a little mid-span, posts along both sides, rope rails sagging between the posts
export function bridge3d(X, x0, y0, x1, y1, w = 10) {
  return (ord) => {
    const o = ord();
    const [ax, , az] = G(x0, y0);
    const [bx, , bz] = G(x1, y1);
    const dx = bx - ax;
    const dz = bz - az;
    const L = hypot(dx, dz);
    const ux = dx / L;
    const uz = dz / L;
    const px = uz;
    const pz = -ux;
    const R = rotY(atan2(ux, uz));
    const rise = min(4, L * 0.025);
    const deck = (u) => 1.4 + sin(u * PI) * rise;
    const at = (u, s, h) => [ax + dx * u + px * s, h, az + dz * u + pz * s];
    raw(X.plank, o);
    const n = max(3, floor(L / 2.4));
    // stringers
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) capsule3(at(i / n, s * (w / 2 - 1), deck(i / n) - 1.1), at((i + 1) / n, s * (w / 2 - 1), deck((i + 1) / n) - 1.1), 0.8, sh);
    }
    // the deck
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const c = at(u, 0, deck(u));
      box(c, [w / 2, 0.45, 0.95], (l, qx, qy, qz, nv, up) => clamp(plankSh(l, qx, qy, qz, nv, up) + (hash2(i, 3) - 0.5) * 0.1, 0.06, 0.94), R);
    }
    // posts and rails
    const np = max(1, Math.round(L / 22));
    const tops = [[], []];
    for (let j = 0; j <= np; j++) {
      const u = j / np;
      [-1, 1].forEach((s, si) => {
        const b = at(u, s * (w / 2 + 0.4), deck(u) - 1);
        const t = at(u, s * (w / 2 + 0.4), deck(u) + 6.4);
        raw(X.plank, o);
        capsule3(b, t, 0.75, sh);
        raw(X.gold, o);
        ball([t[0], t[1] + 0.6, t[2]], 0.9, goldSh);
        tops[si].push([u, t]);
      });
    }
    raw(X.rope, o);
    for (const side of tops) {
      for (let j = 0; j < side.length - 1; j++) {
        const [, p] = side[j];
        const [, q] = side[j + 1];
        const m = 6;
        let prev = p;
        for (let k = 1; k <= m; k++) {
          const t = k / m;
          const cur = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sin(t * PI) * 2.2, p[2] + (q[2] - p[2]) * t];
          capsule3(prev, cur, 0.32, sh);
          prev = cur;
        }
      }
    }
  };
}
// a docking mast for the airship: stone foot, a slim lattice-like cream shaft with gold rings, a gold
// cup at the top (h: the cup, where the airship's nose rests)
export function dockMast(X, x, y, h = 49) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.cream, o);
    frustum([x, 0, z], [x, 3.4, z], 6.4, 5.6, masonry(3, 16, 0.3, 0.46));
    for (const a of [0, 2.1, 4.2]) capsule3([x + cos(a) * 4.6, 3, z + sin(a) * 4.6], [x + cos(a) * 1.2, h - 4, z + sin(a) * 1.2], 0.55, sh);
    capsule3([x, 3, z], [x, h - 2, z], 0.8, sh);
    raw(X.gold, o);
    for (const k of [0.3, 0.55, 0.78]) {
      const hh = 3 + (h - 7) * k;
      const r = 4.6 - 3.4 * k;
      frustum([x, hh, z], [x, hh + 0.7, z], r + 0.5, r + 0.5, goldSh);
    }
    frustum([x, h - 2, z], [x, h - 0.6, z], 1.2, 3.2, goldSh);
    frustum([x, h - 0.6, z], [x, h, z], 3.2, 3.2, goldSh);
  };
}
// a cloud bank (the whale swims in it): billows from low to top, wider at the bottom
export function cloudBank(X, x, y, w = 56, top = 34, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.cloud, o);
    // a low wide base, then billows climbing to the top round the middle (in front most of all)
    for (let i = 0; i < 14; i++) ball([x + (R() - 0.5) * w * 2, 6 + R() * 8, z + (R() - 0.5) * 22], 6 + R() * 5, cloudSh);
    for (let i = 0; i < 22; i++) {
      const u = R();
      ball([x + (R() - 0.5) * w * (1.5 - u * 0.6), 14 + u * (top - 14), z + 2 + R() * 12], 5 + R() * 4, cloudSh);
    }
  };
}
// a cypress: a short trunk, a tall narrow column of dark leaves
export function cypress(X, x, y, h = 24) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.Mt.bark, o);
    capsule3([x, 0, z], [x, 3, z], 0.8, sh);
    raw(X.hedge, o);
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      ball([x, 4 + u * (h - 6), z], [3.6 - u * 2.2, 3.2, 3.6 - u * 2.2], leafSh);
    }
  };
}
// a pine: three stacked cones of dark needles
export function pine(X, x, y, h = 26) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.Mt.bark, o);
    capsule3([x, 0, z], [x, 5, z], 1, sh);
    raw(X.pine, o);
    for (let i = 0; i < 3; i++) {
      const b = 4 + i * (h - 6) * 0.3;
      frustum([x, b, z], [x, b + (h - 6) * 0.42, z], 8 - i * 2.2, 0.4, leafSh);
    }
  };
}
// a round hay bale lying on its side
export function hayBale(X, x, y, a = 0) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    raw(X.wheat, o);
    const ca = cos(a) * 4;
    const sa = sin(a) * 4;
    frustum([x - ca, 3.4, z - sa], [x + ca, 3.4, z + sa], 3.6, 3.6, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.36 + 0.42 * l + (fbm2(wx * 0.8, wz * 0.8 + wy, 2) - 0.5) * 0.2, 0.08, 0.95));
  };
}
// a few rocks together
export function boulder(X, x, y, s = 1, seed = 1) {
  return (ord) => {
    const o = ord();
    const z = G(x, y)[2];
    const R = rng(seed);
    raw(X.rock, o);
    for (let i = 0; i < 3; i++) ball([x + (R() - 0.5) * 8 * s, (1.4 + R() * 1.4) * s, z + (R() - 0.5) * 6 * s], [(3 + R() * 2) * s, (2.4 + R() * 1.4) * s, (2.8 + R() * 1.4) * s], sh);
  };
}
// a low clump of flowers (mats: the flower colours)
export function clump(X, x, y, mats, seed = 1, s = 1) {
  return (ord) => {
    const o = ord();
    const R = rng(seed);
    raw(X.Mt.canopy, o);
    for (let k = 0; k < 7; k++) ball(G(x + (R() - 0.5) * 10 * s, y + (R() - 0.5) * 3.4 * s, (1.4 + R() * 1.4) * s), (2 + R() * 0.8) * s, leafSh);
    for (let k = 0; k < 10; k++) {
      raw(mats[k % mats.length], o);
      ball(G(x + (R() - 0.5) * 11 * s, y + (R() - 0.5) * 3.6 * s, (3.4 + R() * 1.6) * s), 1.2, lit(0.42, 0.4, 0.2));
    }
  };
}
// bunting: two striped poles and a sagging line of little flags between them
export function bunting(X, x0, y0, x1, y1, h = 16, colors = null) {
  return (ord) => {
    const o = ord();
    const a = G(x0, y0);
    const b = G(x1, y1);
    const cs = colors || [X.Mt.pink, X.gold, X.blue, X.cream];
    for (const p of [a, b]) {
      raw(X.cream, o);
      capsule3([p[0], 0, p[2]], [p[0], h, p[2]], 0.6, sh);
      raw(X.gold, o);
      ball([p[0], h + 0.8, p[2]], 1, goldSh);
    }
    const n = 12;
    let prev = [a[0], h - 0.6, a[2]];
    raw(X.rope, o);
    const pts = [];
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const cur = [a[0] + (b[0] - a[0]) * t, h - 0.6 - sin(t * PI) * 4, a[2] + (b[2] - a[2]) * t];
      capsule3(prev, cur, 0.25, sh);
      pts.push([(prev[0] + cur[0]) / 2, (prev[1] + cur[1]) / 2, (prev[2] + cur[2]) / 2]);
      prev = cur;
    }
    const R = rotY(atan2(b[0] - a[0], b[2] - a[2]));
    pts.forEach((p, i) => {
      raw(cs[i % cs.length], o);
      box([p[0], p[1] - 1.5, p[2]], [0.2, 1.3, 0.9], () => 0.7, R);
      ball([p[0], p[1] - 3, p[2]], [0.3, 0.6, 0.4], () => 0.66);
    });
  };
}
