// Night market (야시장): grey-blue stone pavers under strings of red paper lanterns, food stalls
// with striped awnings and glowing sign boards, a tteokbokki cart. It is night: the game lays a
// light map over everything drawn (api.night ambient, warm pools from api.lights), so the
// materials here keep their lit, moderate tones and the light map makes the dark. In a world bake
// more market rows run above and below the square and down its sides, each with its own lanterns.
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, skin3, rotX } from './core3d.js';
import { G } from './view.js';
import { hash2, fbm2, lit, gridded, rng } from './kit.js';
import { stampGlow, benchToward, stander } from './props.js';
import { PEOPLE } from './person3d.js';
import { NIGHTMARKET_LIGHTS } from './decor-nightmarket.js';

// view height: ground y ↔ depth conversions use the whole screen; api.H is the play height above the banner
let HV = 0;

const { floor, abs, sin, cos, PI, max } = Math;
const TAU = PI * 2;

export function nightMats(api) {
  const { M } = api;
  return {
    // stone pavers: grey-blue stone, the upper steps warm where the lamps light it (the light map
    // only darkens: the warmth under a lamp has to be in the ground itself)
    pave: M('1a1c28 23263a 2e3248 3a3e56 484c64 5a5a6c 6e6870 86766c a08668 bc9a68 d4b47a', '12131c', 0.28, 0.08),
    wood: M('1e1418 2e1e20 422a28 583a30 6e4c3a 886048 a2785a', '140c10', 0.2, 0.1),
    red: M('2a0c14 4a1220 701a28 98242e c23636 e0503e f47458', '1a0610', 0.16, 0.12),
    teal: M('0c2024 12303a 1a4450 24585e 307070 448a84 62a69c', '08161a', 0.16, 0.12),
    navy: M('121a30 1a2646 24345e 324678 445a92 5e74aa 7e92c2', '0c1020', 0.16, 0.12),
    cream: M('3a3230 544a46 706460 8e807a ac9e94 c8bcae e2d6c6 f4ecde', '241e1e', 0.16, 0.12),
    // sign boards and bulbs: emissive ramps (lit from inside: their shade stays high)
    sign: M('6e2319 a33c1c d4661f f29a2e ffc94a ffe98a fffbd6', '3a1410', 0.06, 0.04),
    signB: M('0e4a4a 167070 22988e 3cbcaa 64dcc4 9cf0dc d8fff4', '083030', 0.06, 0.04),
    lantern: M('5a1410 8a2014 b8341a e05224 f47a34 ffa450 ffd088 fff0c8', '2e0a08', 0.08, 0.04),
    plastic: M('2a0810 4a0c18 701420 982028 c0302e e04c3c f87058', '1a0408', 0.14, 0.14),
    steam: M('5a5a66 7a7a86 9a9aa4 bcbcc4 dcdce2 f4f4f8', '3a3a44', 0.3, 0),
    sauce: M('3a0806 640e0a 901a10 bc2c18 dc4a24 f4723a', '220404', 0.16, 0.12),
    metal: M('121418 1c2026 2a3038 3a424c 505a64 6c7880 909ca0', '0a0c10', 0.14, 0.16),
    corn: M('4a3010 6e4a14 9a6a1a c4901e e2b42a f4d24a fbe88a', '2a1a08', 0.16, 0.12),
    crust: M('3a1c0c 5e2e12 874518 ad6020 cc8034 e2a456 f2c884', '231008', 0.2, 0.12),
    bottle: M('0e2a1a 143e26 1c5634 287040 3a8c50 58aa66 86c88a', '08180e', 0.1, 0.16),
  };
}

const dim = lit(0.24, 0.42, 0.08, 0.2, 8);
const soft = lit(0.32, 0.42, 0.1);
const bright = (l) => clamp(0.74 + 0.2 * l, 0.5, 1);

// --- lights -------------------------------------------------------------------------------
// A lamp for the game's light map: (x, y) the ground point under it (core-local game coords), h
// its height (game units), r the radius of its warm pool on the ground (an ellipse r × r/2), rgb
// and k the pool's colour and strength, core the radius of the lamp's own added glow (0: none).
const WARM = [1, 0.7, 0.42];
const lightOf = (x, y, h, r, k, core = 0, rgb = WARM, coreRgb = [1, 0.62, 0.3]) => ({ x, y, h, r, rgb, k, core, coreRgb });

// --- props -------------------------------------------------------------------------------
// a stall: a back frame, a counter with goods, a striped awning sloping to the front, a glowing
// sign board on top. kind: hotteok (pancakes on a griddle), drink (bottles in ice), corn (grilled
// cobs), toy (masks and pinwheels). Returns the draw; lights and glows go to the lists given.
function stall(P, N, x, y, kind, awn, signM, seed) {
  const R = rng(seed);
  return (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(N.wood, o);
    for (const s of [-1, 1]) {
      capsule3([c[0] + s * 26, 0, c[2] - 12], [c[0] + s * 26, 44, c[2] - 12], 1.2, dim);
      capsule3([c[0] + s * 26, 0, c[2] + 6], [c[0] + s * 26, 34, c[2] + 6], 1.2, dim);
    }
    box([c[0], 8, c[2] - 2], [25, 8, 7], soft);
    raw(N.cream, o);
    box([c[0], 16.6, c[2] - 1], [27, 0.8, 9], soft);
    raw(N.metal, o);
    box([c[0], 30, c[2] - 13], [25, 14, 0.6], 0.25);
    const g = ord();
    if (kind === 'hotteok') {
      raw(N.metal, g);
      box([c[0], 17.8, c[2] - 1], [20, 0.6, 6.5], lit(0.2, 0.5, 0.08, 0.7, 12));
      raw(N.crust, g);
      for (let i = 0; i < 8; i++) ball([c[0] - 15 + (i % 4) * 10, 18.8, c[2] + 2.5 - floor(i / 4) * 7], [3.6, 0.9, 3.2], lit(0.34, 0.48, 0.2, 0.4, 8));
      raw(N.steam, g);
      for (let k = 0; k < 3; k++) ball([c[0] - 6 + k * 6, 23 + k * 2.6, c[2] - 2], [2.4, 1.8, 2.4], 0.6);
    } else if (kind === 'drink') {
      raw(N.teal, g);
      box([c[0], 19.4, c[2] - 1], [18, 2.2, 6.5], soft);
      raw(P.white, g);
      for (let i = 0; i < 10; i++) ball([c[0] - 15 + i * 3.4, 21.6, c[2] - 1 + (i % 2) * 2], [1.6, 0.8, 1.6], 0.86);
      for (let i = 0; i < 9; i++) {
        raw([N.bottle, P.yellow, N.sauce][i % 3], g);
        const bx = c[0] - 14 + i * 3.6;
        const bz = c[2] - 2 + ((i * 7) % 3);
        frustum([bx, 20, bz], [bx, 26, bz], 1.2, 1.2, lit(0.3, 0.46, 0.14, 0.6, 12));
        frustum([bx, 26, bz], [bx, 28.4, bz], 1.1, 0.5, lit(0.3, 0.46, 0.14, 0.6, 12));
      }
    } else if (kind === 'corn') {
      raw(N.metal, g);
      box([c[0], 18, c[2] - 1], [20, 1, 6], dim);
      for (let i = 0; i < 7; i++) {
        const gx = c[0] - 15 + i * 5;
        raw(N.corn, g);
        capsule3([gx, 20.2, c[2] + 3], [gx + 0.6, 20.2, c[2] - 5], 1.7, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.4 + 0.4 * l + ((floor(wz * 1.6) + floor(wx * 2)) & 1 ? -0.08 : 0.04), 0.05, 0.97));
        raw(P.wood, g);
        capsule3([gx + 0.6, 20.2, c[2] - 5], [gx + 0.8, 20.2, c[2] - 9], 0.35, 0.5);
      }
    } else {
      // toy stall: masks on the back board, pinwheels standing on the counter
      for (let i = 0; i < 5; i++) {
        raw([P.white, P.yellow, N.red, P.violet, N.teal][i], g);
        ball([c[0] - 18 + i * 9, 32, c[2] - 12], [3.4, 4, 1.2], lit(0.36, 0.44, 0.16));
        raw(N.navy, g);
        for (const s of [-1, 1]) ball([c[0] - 18 + i * 9 + s * 1.4, 33, c[2] - 10.9], [0.7, 0.6, 0.3], 0.2);
      }
      for (let i = 0; i < 6; i++) {
        const gx = c[0] - 16 + i * 6.4;
        const gz = c[2] + 1 - (i % 2) * 4;
        raw(P.wood, g);
        capsule3([gx, 17, gz], [gx, 27, gz], 0.3, 0.5);
        for (let k = 0; k < 4; k++) {
          raw([N.red, P.yellow, N.teal, P.white][(k + i) % 4], g);
          const a = (k / 4) * TAU + R();
          ball([gx + cos(a) * 1.8, 28 + sin(a) * 1.8, gz + 0.6], [1.6, 1.6, 0.4], lit(0.4, 0.4, 0.2));
        }
      }
    }
    // awning: stripes across, scalloped front edge
    const a = ord();
    raw(awn, a);
    skin3((qx, qy, qz, wx) => (floor((wx - c[0] + 60) / 6) % 2 ? N.cream : -1));
    box([c[0], 38, c[2] - 2], [30, 0.8, 13], (l) => clamp(0.5 + 0.2 * l, 0.2, 0.9), rotX(0.4));
    skin3(null);
    for (let i = 0; i < 10; i++) {
      raw(i % 2 ? N.cream : awn, a);
      ball([c[0] - 27 + i * 6, 33.4, c[2] + 7.8], [3, 1.6, 1], soft);
    }
    // glowing sign board on top; a bare bulb under the awning
    const s = ord();
    raw(signM, s);
    box([c[0], 50, c[2] - 12], [20, 5, 1], bright);
    raw(N.wood, s);
    box([c[0], 50, c[2] - 13.4], [21.4, 6.2, 0.6], dim);
    // a few dark marks on the sign (the stall's name)
    raw(signM === N.sign ? N.red : N.navy, s);
    for (let i = 0; i < 4; i++) box([c[0] - 11 + i * 7.3, 50, c[2] - 10.9], [2.2, 2.4, 0.3], 0.3);
    raw(N.sign, s);
    capsule3([c[0], 37, c[2] + 2], [c[0], 32, c[2] + 2], 0.2, 0.3);
    ball([c[0], 30.6, c[2] + 2], 1.6, bright);
  };
}
// the lights and glows of a stall at (x, y)
function stallLights(x, y, signM, N, lights, glows) {
  const c = G(x, y, 0);
  const teal = signM !== N.sign;
  lights.push(lightOf(x, y + 10, 31, 70, 0.95, 8, WARM, [1, 0.8, 0.45]));
  lights.push(lightOf(x, y - 6, 50, 40, 0.4, 20, teal ? [0.7, 1, 0.95] : WARM, teal ? [0.3, 0.9, 0.8] : [1, 0.66, 0.26]));
  glows.push([[c[0], 50, c[2] - 10.6], 20, teal ? [0.3, 0.9, 0.8] : [1, 0.66, 0.26], 0.36]);
  glows.push([[c[0], 30.6, c[2] + 2], 9, [1, 0.8, 0.45], 0.4]);
}

// a food cart with a big shallow pan of red rice cakes, steam and a hanging bulb
function cart(P, N, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(N.metal, o);
    box([c[0], 12, c[2]], [16, 7, 9], lit(0.2, 0.44, 0.08, 0.5, 10));
    for (const s of [-1, 1]) ball([c[0] + s * 11, 5, c[2] + 9.4], [4.6, 4.6, 1.2], dim);
    raw(N.wood, o);
    for (const s of [-1, 1]) capsule3([c[0] + s * 15, 19, c[2] - 8], [c[0] + s * 15, 40, c[2] - 8], 0.8, dim);
    box([c[0], 41, c[2] - 6], [18, 0.8, 8], soft);
    const p = ord();
    raw(N.metal, p);
    frustum([c[0], 19, c[2]], [c[0], 21.6, c[2]], 11, 13, lit(0.2, 0.5, 0.08, 0.7, 12));
    raw(N.sauce, p);
    frustum([c[0], 21, c[2]], [c[0], 21.8, c[2]], 12, 12, 0.6);
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4;
      const r = 2 + (i % 5) * 2;
      raw(i % 4 ? N.sauce : P.white, p);
      capsule3([c[0] + cos(a) * r - 1.2, 22.4, c[2] + sin(a) * r], [c[0] + cos(a) * r + 1.2, 22.4, c[2] + sin(a) * r + 0.6], 0.9, lit(0.3, 0.5, 0.1, 0.6, 8));
    }
    raw(N.steam, p);
    for (let k = 0; k < 4; k++) ball([c[0] - 4 + k * 3, 27 + k * 3, c[2] - 1], [3 - k * 0.4, 2.2, 3 - k * 0.4], 0.62);
    raw(N.sign, p);
    capsule3([c[0], 41, c[2] - 2], [c[0], 36, c[2] - 2], 0.2, 0.3);
    ball([c[0], 35, c[2] - 2], 1.6, bright);
  };
}

// a lantern string: a pole at each end and a sagging wire with red paper lanterns hanging from it
// (every other one; lit ones every `litEvery`). Returns the string's lanterns (world points).
function lanternsOf(x0, y0, x1, y1, n) {
  const out = [];
  const z0 = 2 * (y0 - HV / 2);
  const z1 = 2 * (y1 - HV / 2);
  for (let k = 1; k < n; k++) {
    const t = k / n;
    out.push({ k, t, p: [x0 + (x1 - x0) * t, 64 - sin(t * PI) * 10, z0 + (z1 - z0) * t] });
  }
  return out;
}
function pole(N, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    raw(N.wood, ord());
    capsule3([c[0], 0, c[2]], [c[0], 66, c[2]], 1.2, dim);
    frustum([c[0], 0, c[2]], [c[0], 3, c[2]], 3.6, 2.6, dim);
  };
}
function lanternString(api, P, N, x0, y0, x1, y1, n, lights, glows, { poles = [true, true] } = {}) {
  const { add } = api;
  if (poles[0]) add(x0, y0, pole(N, x0, y0), { block: { x: x0, y: y0 - 1, rx: 5, ry: 3 } });
  if (poles[1]) add(x1, y1, pole(N, x1, y1), { block: { x: x1, y: y1 - 1, rx: 5, ry: 3 } });
  const L = lanternsOf(x0, y0, x1, y1, n);
  const hung = L.filter(({ k }) => k % 2 === 0);
  // sorted with the far pole: pigeons in the square walk under the wire
  add(x0, max(y0, y1), (ord) => {
    const s = ord();
    let prev = [x0, 64, 2 * (y0 - HV / 2)];
    for (const { k, p } of L) {
      raw(P.iron, s);
      capsule3(prev, p, 0.3, 0.3);
      prev = p;
      if (k % 2) continue;
      const q = [p[0], p[1] - 9, p[2]];
      capsule3(p, [q[0], q[1] + 5.6, q[2]], 0.2, 0.3);
      raw(N.wood, s);
      frustum([q[0], q[1] + 5, q[2]], [q[0], q[1] + 6, q[2]], 2.4, 2.4, 0.4);
      frustum([q[0], q[1] - 6, q[2]], [q[0], q[1] - 5, q[2]], 2.4, 2.4, 0.4);
      raw(N.lantern, s);
      ball(q, [5, 5.6, 5], (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.62 + 0.24 * l + (abs(sin((wx - q[0]) * 1.1)) < 0.22 ? -0.14 : 0), 0.3, 1));
      capsule3([q[0], q[1] - 6, q[2]], [q[0], q[1] - 9, q[2]], 0.5, 0.8);
    }
    raw(P.iron, s);
    capsule3(prev, [x1, 64, 2 * (y1 - HV / 2)], 0.3, 0.3);
  }, { noBlock: true });
  for (const { p } of hung) {
    const gy = p[2] / 2 + HV / 2;
    lights.push(lightOf(p[0], gy, p[1] - 9, 44, 0.55, 9, [1, 0.66, 0.36], [1, 0.5, 0.2]));
    glows.push([[p[0], p[1] - 9, p[2]], 11, [1, 0.5, 0.2], 0.34]);
  }
}

// a round plastic table with red stools (in the world; the core's stool set is a decor)
function table(N, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(N.cream, o);
    capsule3([c[0], 0, c[2]], [c[0], 13, c[2]], 1, soft);
    frustum([c[0], 13, c[2]], [c[0], 14.4, c[2]], 11, 11, lit(0.24, 0.46, 0.1, 0.4, 8));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.5;
      raw(N.plastic, o);
      frustum([c[0] + cos(a) * 18, 0, c[2] + sin(a) * 18], [c[0] + cos(a) * 18, 8, c[2] + sin(a) * 18], 4.6, 3.8, lit(0.24, 0.46, 0.1, 0.4, 8));
    }
  };
}

// --- ground ------------------------------------------------------------------------------
// how much lamp light falls on each ground dot: the lights' pools stamped into a grid (step 2)
// once all lights are known (the floor is shaded after the builder has run)
function poolField(api) {
  const { X0, Y0, X1, Y1 } = api;
  const S = 2;
  const w = Math.ceil((X1 - X0) / S) + 1;
  const h = Math.ceil((Y1 - Y0) / S) + 1;
  const f = new Float32Array(w * h);
  for (const l of api.lights) {
    if (!(l.r > 0)) continue;
    const rx = l.r * 0.9;
    const ry = l.r * 0.45;
    for (let j = max(0, floor((l.y - ry - Y0) / S)); j <= Math.min(h - 1, Math.ceil((l.y + ry - Y0) / S)); j++) {
      for (let i = max(0, floor((l.x - rx - X0) / S)); i <= Math.min(w - 1, Math.ceil((l.x + rx - X0) / S)); i++) {
        const d = Math.hypot((X0 + i * S - l.x) / rx, (Y0 + j * S - l.y) / ry);
        if (d < 1) f[j * w + i] += l.k * (1 - d) ** 2;
      }
    }
  }
  return (gx, gy) => {
    const i = Math.round((gx - X0) / S);
    const j = Math.round((gy - Y0) / S);
    return i < 0 || j < 0 || i >= w || j >= h ? 0 : f[j * w + i];
  };
}
function nightGround(api, N) {
  const { X0, Y0, X1, Y1, outer } = api;
  // big soft variation (wet patches), read from a grid in a world bake
  const wet = outer ? gridded((x, y) => fbm2(x * 0.02, y * 0.035, 3), X0, Y0, X1, Y1, 4) : (x, y) => fbm2(x * 0.02, y * 0.035, 3);
  let lightAt = null;
  return {
    mat: N.pave,
    shade: (wx, wz) => {
      lightAt ??= poolField(api);
      const gy = wz / 2 + HV / 2;
      // square pavers 16 × 16 world units (16 × 8 on screen), joints dark, each stone its own tone
      const c = floor(wx / 16);
      const r = floor(wz / 16);
      const fx = wx / 16 - c;
      const fz = wz / 16 - r;
      const w = wet(wx, gy);
      const li = Math.min(1, lightAt(wx, gy));
      let sh = 0.42 + li * 0.5 + (hash2(c, r) - 0.5) * 0.1 + (w - 0.5) * 0.14;
      if (fx < 0.08 || fz < 0.12) sh -= 0.14 + li * 0.12;
      else if (fz < 0.24) sh += 0.04;
      // wet sheen: a few stones catch a highlight
      if (w > 0.62 && hash2(c + 7, r) > 0.7) sh += 0.08;
      return clamp(sh, 0.04, 0.96);
    },
  };
}

const SHOPPERS = [
  { ...PEOPLE.man, top: '#3f4a63' },
  { ...PEOPLE.kid, top: '#c0553f', hair: '#2e2420' },
  'commuterB',
  { ...PEOPLE.gran, top: '#4f6f8f' },
  'commuterA',
  { ...PEOPLE.kid, top: '#6a9a5a', hair: '#7a4a2c' },
];

export function buildNightmarket(api) {
  HV = api.HV ?? api.H;
  const { P, W, H, top, add } = api;
  const N = nightMats(api);
  api.night = { ambient: [0.46, 0.5, 0.74] };
  api.ground = nightGround(api, N);
  const lights = api.lights;
  const glows = [];
  // stalls along the top of the square (hotteok on the left, drinks in the middle; the right
  // stays clear for the buttons), a tteokbokki cart on the left lower down
  const stalls = [
    [72, top + 62, 'hotteok', N.red, N.sign, 7],
    [192, top + 62, 'drink', N.teal, N.signB, 8],
  ];
  for (const [x, y, kind, awn, sign, seed] of stalls) {
    add(x, y, stall(P, N, x, y, kind, awn, sign, seed), { block: { x, y: y - 2, rx: 30, ry: 12 } });
    stallLights(x, y, sign, N, lights, glows);
  }
  const CART = [52, H * 0.7];
  add(CART[0], CART[1], cart(P, N, CART[0], CART[1]), { block: { x: CART[0], y: CART[1] - 1, rx: 20, ry: 10 } });
  lights.push(lightOf(CART[0], CART[1] + 4, 35, 56, 0.8, 10, WARM, [1, 0.78, 0.42]));
  glows.push([G(CART[0], CART[1], 35).map((v, i) => (i === 2 ? v - 2 : v)), 10, [1, 0.78, 0.42], 0.42]);
  // two lantern strings across the square
  lanternString(api, P, N, 18, top + 122, W - 18, top + 214, 16, lights, glows);
  lanternString(api, P, N, 18, H * 0.58, W - 18, H * 0.68, 16, lights, glows);
  // shoppers: one eating a bun by the stalls tosses bits, one by the cart, one on the bench
  // below the middle
  stander(api, 120, top + 112, SHOPPERS[1], { toss: true, scale: 0.85 });
  stander(api, 92, H * 0.74, SHOPPERS[0], { toss: true, dir: PI * 0.1 });
  stander(api, W * 0.62, H * 0.56, SHOPPERS[2], { pose: 'phone' });
  benchToward(api, W * 0.5, H - 26, 'gran', { toss: true, P });

  // decor the player can buy (광장 가꾸기), around the edges so the middle stays open:
  // the skewer stall (the grandest) on the right under the first string, the lantern gate at the
  // bottom left, the dumpling steamer on the left above the cart, the goldfish scoop on the right
  // below the second string, drink crates by the drink stall, paper lanterns on the right below
  // the skewer stall, a neon sign on the right edge low down, plastic stools at the bottom right
  // A bought decor is drawn through api.add: its lamps join api.lights then (so they also warm
  // the ground and come back in the map's lights; the game needn't add NIGHTMARKET_LIGHTS again)
  const decorAt = (id, x, y) => {
    if (!api.decorAt) return;
    const add0 = api.add;
    let bought = false;
    api.add = (...a) => {
      bought = true;
      return add0(...a);
    };
    api.decorAt(id, x, y);
    api.add = add0;
    if (bought) lights.push(...(NIGHTMARKET_LIGHTS[id]?.(x, y) || []));
  };
  decorAt('skewerstall', W - 62, H * 0.44);
  decorAt('lanterngate', W * 0.27, H * 0.9);
  decorAt('dumplingstall', 46, H * 0.46);
  decorAt('fishscoop', W * 0.68, H * 0.8);
  decorAt('drinkcrates', 244, top + 84);
  decorAt('paperlanterns', W - 34, H * 0.54);
  decorAt('neonsign', W - 28, H * 0.77);
  decorAt('stools', W * 0.82, H * 0.93);

  if (api.outer) nightWorld(api, N, lights, glows);
  api.after.push(() => {
    for (const [p, r, rgb, k] of glows) stampGlow(p, r, rgb, k);
  });
}

// the world beyond the square: market rows above and below (stalls facing down the lane in front
// of them, a lantern string along each lane), and stall columns down both sides
function nightWorld(api, N, lights, glows) {
  const { P, W, X0, X1, add } = api;
  const ok = (x, y, m = 30) => api.inWorld(x, y, m);
  // the core's own area (no world props there)
  const inCore = (x, y, m = 36) => x > -m && x < W + m && y > -m && y < HV + m;
  const KINDS = [
    ['corn', N.red, N.sign],
    ['toy', N.teal, N.signB],
    ['hotteok', N.navy, N.sign],
    ['drink', N.red, N.signB],
  ];
  let ks = 0;
  let nP = 0;
  const putStall = (x, y) => {
    if (!ok(x, y, 40) || inCore(x, y, 44)) return false;
    const [kind, awn, sign] = KINDS[ks++ % KINDS.length];
    add(x, y, stall(P, N, x, y, kind, awn, sign, 100 + ks), { block: { x, y: y - 2, rx: 30, ry: 12 } });
    stallLights(x, y, sign, N, lights, glows);
    return true;
  };
  const shopper = (x, y, opts = {}) => {
    if (!ok(x, y) || inCore(x, y, 20)) return;
    stander(api, x, y, SHOPPERS[nP % SHOPPERS.length], { toss: nP % 4 === 1, ...opts });
    nP++;
  };
  // rows: stalls every 76 along y, a lantern string 70 in front across the row
  const rows = [-0.78 * HV, -0.36 * HV, 1.28 * HV, 1.7 * HV];
  rows.forEach((ry, j) => {
    const off = j % 2 ? 38 : 0;
    for (let x = X0 + 60 + off; x < X1 - 40; x += 92) putStall(x, ry + (hash2(floor(x), j) - 0.5) * 6);
    // the string in segments between poles 240 apart
    const sy = ry + 74;
    for (let x = X0 + 24; x + 240 <= X1 - 20; x += 240) {
      if (inCore(x, sy, 10) || inCore(x + 240, sy, 10)) continue;
      lanternString(api, P, N, x, sy, x + 240, sy + (j % 2 ? 10 : -10), 14, lights, glows, { poles: [true, true] });
    }
    // shoppers in the lane
    for (let x = X0 + 150 + j * 50; x < X1 - 60; x += 340) shopper(x + (hash2(j, floor(x)) - 0.5) * 30, sy + 40 + (hash2(floor(x), j + 9) - 0.5) * 30);
  });
  // side columns beside the square: stalls in two rows each side, strings in front, tables
  for (const [x0, dir] of [[-300, 1], [W + 70, 1]]) {
    for (const fy of [0.18, 0.56]) {
      for (let k = 0; k < 3; k++) putStall(x0 + k * 86, fy * HV);
      const sy = fy * HV + 74;
      lanternString(api, P, N, x0 - 36, sy, x0 + 210, sy + 8, 18, lights, glows);
      shopper(x0 + (fy < 0.3 ? 60 : 170), sy + 40, { pose: nP % 2 ? 'phone' : 'stand' });
    }
    for (const fy of [0.95]) {
      const tx = x0 + 100;
      const ty = fy * HV;
      if (ok(tx, ty) && !inCore(tx, ty)) add(tx, ty, table(N, tx, ty), { block: { x: tx, y: ty, rx: 22, ry: 11 } });
    }
  }
  // a couple of carts in the lanes, benches with tossing sitters
  for (const [x, y] of [[-150, -0.08 * HV], [560, 1.05 * HV], [-200, 1.08 * HV], [600, -0.1 * HV]]) {
    if (!ok(x, y) || inCore(x, y)) continue;
    add(x, y, cart(P, N, x, y), { block: { x, y: y - 1, rx: 20, ry: 10 } });
    lights.push(lightOf(x, y + 4, 35, 56, 0.8, 10, WARM, [1, 0.78, 0.42]));
    glows.push([G(x, y, 35).map((v, i) => (i === 2 ? v - 2 : v)), 10, [1, 0.78, 0.42], 0.42]);
  }
  for (const [x, y] of [[-90, 0.82 * HV], [180, 1.1 * HV]]) {
    if (ok(x, y) && !inCore(x, y, 10)) benchToward(api, x, y, SHOPPERS[(nP++ + 3) % SHOPPERS.length], { toss: true, P });
  }
}
