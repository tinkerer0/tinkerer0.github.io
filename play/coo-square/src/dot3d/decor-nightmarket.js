// Night market decor (광장 가꾸기): id → { make(P, D, gx, gy, t), block: [rx, ry], noBlock?, anim? },
// as DECOR_ART in decor3d.js. Their lamps for the game's night light map are in NIGHTMARKET_LIGHTS.
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, skin3, rotX, rotY, model, blob3, sdTorus } from './core3d.js';
import { G, M } from './view.js';
import { rng, lit } from './kit.js';

const { floor, abs, sin, cos, PI, max, atan2 } = Math;
const TAU = PI * 2;
const sh = lit(0.28, 0.48, 0.14);
const dim = lit(0.24, 0.42, 0.08, 0.2, 8);
const bright = (l) => clamp(0.74 + 0.2 * l, 0.5, 1);
const glossy = lit(0.3, 0.46, 0.14, 0.6, 12);

// materials these need beyond decorMats (made once per bake: D is new for every bake)
function nm(D) {
  return (D._night ??= {
    red: M('2a0c14 4a1220 701a28 98242e c23636 e0503e f47458', '1a0610', 0.16, 0.12),
    gold: M('3a2408 5e3a0c 8a5a14 b47e1e d8a42e f0c850 fde68a', '241604', 0.14, 0.14),
    lantern: M('5a1410 8a2014 b8341a e05224 f47a34 ffa450 ffd088 fff0c8', '2e0a08', 0.08, 0.04),
    paperW: M('6a4a30 9a7450 c8a478 e8cc9c f8e6c0 fff6e0', '3a2818', 0.08, 0.04),
    paperY: M('6a4410 9a6a14 c89a1e ecc236 fadc6a fff0b0', '3a2408', 0.08, 0.04),
    coal: M('1a0a06 3a1208 6a1e0a a8340c e05a14 ff8a2a ffc060 fff0b0', '100604', 0.1, 0.02),
    steam: M('5a5a66 7a7a86 9a9aa4 bcbcc4 dcdce2 f4f4f8', '3a3a44', 0.3, 0),
    bamboo: M('3a2a12 5a4018 7c5a22 9e7830 bc9644 d6b462 ecd08a', '24180a', 0.2, 0.1),
    meat: M('2e0c06 501a0a 7a2c10 a04418 c46424 de8a3a', '1c0804', 0.16, 0.12),
    water: M('0c2440 10345a 164872 1e5e8a 2c78a2 4294ba 66b2d0 9ad2e4', '081a2e', 0.2, 0.06),
    fish: M('5a1a06 8a2c08 bc4a0c e46a14 f8902a ffb85a', '300e04', 0.1, 0.1),
    blueTub: M('0c1e3a 132c52 1c3e6c 285488 3a6ca2 5486bc', '08142a', 0.16, 0.14),
    neonP: M('5a0e3a 8a1a5a c02a80 e84aa4 fa7ac4 ffb4e0 fff0fa', '300620', 0.04, 0.02),
    neonC: M('0a3a4a 0e5a6e 168a9e 28b8c8 5ae0e8 a8f8f8 f0ffff', '062430', 0.04, 0.02),
    green: M('0e2a1a 143e26 1c5634 287040 3a8c50 58aa66 86c88a', '08180e', 0.16, 0.14),
    yellowC: M('3a2a06 5e440a 86620e b08414 d6a826 eecb4a', '241a04', 0.16, 0.14),
    bottle: M('1a2a10 2c4414 466018 64801e 86a02a aac040', '10180a', 0.1, 0.16),
    wood: M('1e1418 2e1e20 422a28 583a30 6e4c3a 886048 a2785a', '140c10', 0.2, 0.1),
    cream: M('3a3230 544a46 706460 8e807a ac9e94 c8bcae e2d6c6 f4ecde', '241e1e', 0.16, 0.12),
    metal: M('121418 1c2026 2a3038 3a424c 505a64 6c7880 909ca0', '0a0c10', 0.14, 0.16),
    plastic: M('2a0810 4a0c18 701420 982028 c0302e e04c3c f87058', '1a0408', 0.14, 0.14),
  });
}

// a paper lantern hanging at q (its centre), size s, in ord o: caps top and bottom, ribs, a tassel
function lanternAt(N, o, q, s = 1, m = N.lantern) {
  raw(N.wood, o);
  frustum([q[0], q[1] + 5 * s, q[2]], [q[0], q[1] + 6 * s, q[2]], 2.4 * s, 2.4 * s, 0.4);
  frustum([q[0], q[1] - 6 * s, q[2]], [q[0], q[1] - 5 * s, q[2]], 2.4 * s, 2.4 * s, 0.4);
  raw(m, o);
  ball(q, [5 * s, 5.6 * s, 5 * s], (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.64 + 0.22 * l + (abs(sin((wy - q[1]) * 1.4 / s)) < 0.2 ? -0.12 : 0), 0.3, 1));
  capsule3([q[0], q[1] - 6 * s, q[2]], [q[0], q[1] - 9 * s, q[2]], 0.5 * s, 0.8);
}

// 꼬치 노점 (the grandest): a wide red stall, a charcoal grill trough glowing orange with rows of
// skewers, smoke, a gold-trimmed red awning with lanterns at its corners, a big gold sign board
export function skewerstall(P, D, gx, gy) {
  const N = nm(D);
  const R = rng(731);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    // posts and the counter
    raw(N.wood, o);
    for (const s of [-1, 1]) {
      capsule3([gx + s * 33, 0, z - 13], [gx + s * 33, 52, z - 13], 1.4, dim);
      capsule3([gx + s * 33, 0, z + 7], [gx + s * 33, 40, z + 7], 1.4, dim);
    }
    raw(N.red, o);
    box([gx, 8, z - 2], [31, 8, 7.5], lit(0.3, 0.46, 0.14));
    raw(N.gold, o);
    box([gx, 15.6, z + 5.6], [31.4, 0.8, 0.6], glossy);
    box([gx, 1, z + 5.6], [31.4, 0.8, 0.6], glossy);
    // the grill trough: dark iron box with glowing coals, skewers lying across it
    const g = ord();
    raw(N.metal, g);
    box([gx, 17.6, z - 1], [26, 1.6, 5.4], lit(0.2, 0.46, 0.08, 0.5, 10));
    raw(N.coal, g);
    for (let i = 0; i < 26; i++) ball([gx - 24 + (i % 13) * 4 + R() * 1.4, 19, z - 3 + floor(i / 13) * 4 + R()], [1.8, 0.8, 1.6], () => 0.7 + R() * 0.28);
    for (let i = 0; i < 12; i++) {
      const sx = gx - 22 + i * 4;
      raw(P.wood, g);
      capsule3([sx, 20.6, z + 6], [sx, 20.6, z - 7], 0.3, 0.5);
      raw(i % 3 === 2 ? P.yellow : N.meat, g);
      for (let k = 0; k < 4; k++) ball([sx, 21.4, z + 3 - k * 2.6], [1.5, 1.2, 1.2], lit(0.34, 0.48, 0.2, 0.5, 8));
    }
    raw(N.steam, g);
    for (let k = 0; k < 5; k++) ball([gx - 12 + k * 6 + sin(k * 2.3) * 2, 27 + k * 2.4 + (k % 2) * 3, z - 3], [3.6 - k * 0.3, 2.4, 3.2], 0.58);
    // awning: red and cream stripes, gold scallops, a lantern hanging at each front corner
    const a = ord();
    raw(N.red, a);
    skin3((qx, qy, qz, wx) => (floor((wx - gx + 60) / 6) % 2 ? N.cream : -1));
    box([gx, 44, z - 2], [37, 0.9, 14], (l) => clamp(0.52 + 0.2 * l, 0.2, 0.9), rotX(0.4));
    skin3(null);
    for (let i = 0; i < 13; i++) {
      raw(i % 2 ? N.gold : N.red, a);
      ball([gx - 36 + i * 6, 39, z + 8.6], [3, 1.6, 1], sh);
    }
    for (const s of [-1, 1]) {
      raw(P.iron, a);
      capsule3([gx + s * 35, 39, z + 8], [gx + s * 35, 35, z + 8], 0.25, 0.3);
      lanternAt(N, a, [gx + s * 35, 29, z + 8], 0.8);
    }
    // the sign board: gold frame, glowing red-orange face with dark marks
    const s = ord();
    raw(N.wood, s);
    for (const k of [-1, 1]) capsule3([gx + k * 20, 52, z - 13], [gx + k * 20, 58, z - 13], 0.8, dim);
    raw(N.gold, s);
    box([gx, 63, z - 13.4], [26, 7.4, 0.8], glossy);
    raw(P.glass, s);
    box([gx, 63, z - 12.4], [24, 5.8, 0.6], bright);
    raw(N.red, s);
    for (let i = 0; i < 5; i++) box([gx - 16 + i * 8, 63, z - 11.7], [2.6, 3, 0.3], 0.3);
    raw(N.gold, s);
    ball([gx, 72, z - 13.4], [3, 2, 1], glossy);
  };
}

// 만두 찜통: a small cart with a tower of three bamboo steamer baskets over a pot on a glowing
// burner, big puffs of steam, a bulb on a pole and a cloth sign
export function dumplingstall(P, D, gx, gy) {
  const N = nm(D);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(N.wood, o);
    box([gx, 10, z], [15, 1, 8], sh);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([gx + sx * 13.5, 5, z + sz * 6.5], [1, 5, 1], dim);
    raw(N.cream, o);
    box([gx, 6, z + 7.4], [14, 3.4, 0.4], sh);
    // burner, pot, steamers
    const s = ord();
    raw(N.metal, s);
    frustum([gx - 3, 11, z], [gx - 3, 14, z], 6, 6, dim);
    raw(N.coal, s);
    ball([gx - 3, 12.6, z + 5.4], [3.4, 1.2, 0.6], () => 0.86);
    raw(N.metal, s);
    frustum([gx - 3, 14, z], [gx - 3, 19, z], 7.4, 8, glossy);
    const wick = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.34 + 0.44 * l + ((floor(wy * 1.2) + floor(atan2(wz - z, wx - gx + 3) * 10)) & 1 ? -0.06 : 0.04), 0.03, 0.97);
    for (let k = 0; k < 3; k++) {
      raw(N.bamboo, s);
      frustum([gx - 3, 19 + k * 5, z], [gx - 3, 23.6 + k * 5, z], 8.4, 8.4, wick);
      raw(N.wood, s);
      frustum([gx - 3, 23.4 + k * 5, z], [gx - 3, 24 + k * 5, z], 8.8, 8.8, dim);
    }
    raw(N.bamboo, s);
    ball([gx - 3, 34, z], [8.4, 2.6, 8.4], wick);
    // a plate of dumplings beside
    raw(P.white, s);
    frustum([gx + 9, 11, z + 2], [gx + 9, 11.8, z + 2], 4.6, 5, sh);
    for (let i = 0; i < 5; i++) ball([gx + 7.6 + (i % 3) * 1.6, 12.8, z + 1 + floor(i / 3) * 2.4], [1.4, 1.1, 1.2], lit(0.44, 0.4, 0.2));
    // steam
    raw(N.steam, s);
    for (let k = 0; k < 5; k++) ball([gx - 3 + sin(k * 1.9) * 3, 40 + k * 4, z - 1], [4.6 - k * 0.6, 3, 4.2 - k * 0.5], 0.6);
    // bulb on a pole behind, a cloth sign
    const b = ord();
    raw(N.wood, b);
    capsule3([gx + 12, 10, z - 7], [gx + 12, 42, z - 7], 0.7, dim);
    capsule3([gx + 12, 42, z - 7], [gx + 6, 42, z - 7], 0.5, dim);
    raw(P.iron, b);
    capsule3([gx + 6, 42, z - 7], [gx + 6, 38, z - 7], 0.2, 0.3);
    raw(P.glass, b);
    ball([gx + 6, 36.6, z - 7], 1.7, bright);
    raw(N.cream, b);
    box([gx + 16, 30, z - 7], [3, 8, 0.4], sh);
    raw(N.red, b);
    for (let i = 0; i < 3; i++) box([gx + 16, 34.5 - i * 4.5, z - 6.5], [1.6, 1.4, 0.3], 0.3);
  };
}

// 금붕어 건지기: a wide shallow blue tub of water with orange goldfish, a low stool, a rack of
// paper scoops, a bulb on a bent pole above
export function fishscoop(P, D, gx, gy) {
  const N = nm(D);
  const R = rng(613);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(N.blueTub, o);
    box([gx, 4, z], [17, 4, 9], glossy);
    raw(N.water, o);
    box([gx, 7.6, z], [15.6, 0.5, 7.6], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.5 + 0.18 * sin(wx * 0.9 + wz * 0.5) * sin(wx * 0.3 - wz * 0.8) + 0.25 * max(0, spec) ** 6, 0.2, 0.96));
    raw(N.fish, o);
    for (let i = 0; i < 8; i++) {
      const fx = gx - 12 + R() * 24;
      const fz = z - 5 + R() * 10;
      const a = R() * TAU;
      ball([fx, 8.1, fz], [1.6, 0.6, 1], lit(0.5, 0.4, 0.2), rotY(a));
      ball([fx - cos(a) * 1.9, 8.1, fz + sin(a) * 1.9], [0.9, 0.4, 0.9], lit(0.5, 0.4, 0.2));
    }
    // a little stool and the scoop rack
    const s = ord();
    raw(N.plastic, s);
    frustum([gx - 24, 0, z + 2], [gx - 24, 7, z + 2], 3.6, 3, lit(0.26, 0.46, 0.12, 0.4, 8));
    raw(N.wood, s);
    box([gx + 22, 9, z - 4], [3, 9, 1.6], sh);
    for (let i = 0; i < 4; i++) {
      raw(P.white, s);
      model([gx + 20.6 + (i % 2) * 2.8, 13.6 - floor(i / 2) * 5, z - 2.2], rotX(PI / 2));
      blob3([0, 0, 0], 4, (x, y, z2) => sdTorus(x, y, z2, 1.6, 0.35), lit(0.4, 0.4, 0.2), { steps: 20, ao: 0 });
      model();
      raw(N.paperW, s);
      ball([gx + 20.6 + (i % 2) * 2.8, 13.6 - floor(i / 2) * 5, z - 2.1], [1.4, 1.4, 0.15], 0.8);
    }
    // a bent pole with a bulb over the tub
    const b = ord();
    raw(P.iron, b);
    capsule3([gx - 16, 0, z - 9], [gx - 16, 34, z - 9], 0.7, dim);
    capsule3([gx - 16, 34, z - 9], [gx - 6, 34, z - 4], 0.5, dim);
    capsule3([gx - 6, 34, z - 4], [gx - 6, 31, z - 4], 0.2, 0.3);
    raw(P.glass, b);
    ball([gx - 6, 29.8, z - 4], 1.7, bright);
  };
}

// 등불 문: two red posts on stone feet, a curved top beam with upturned ends, a gold plaque in the
// middle, five red lanterns hanging under the beam. Pigeons walk under it.
export function lanterngate(P, D, gx, gy) {
  const N = nm(D);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    for (const s of [-1, 1]) {
      raw(P.granite, o);
      box([gx + s * 30, 2, z], [3.6, 2, 3.6], sh);
      raw(N.red, o);
      capsule3([gx + s * 30, 4, z], [gx + s * 30, 58, z], 2, lit(0.3, 0.48, 0.14, 0.3, 8));
    }
    // the beams: a straight lower one, the curved top with upturned ends (segments), gold trim
    raw(N.red, o);
    box([gx, 52, z], [31, 1.6, 1.8], sh);
    let prev = null;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12 - 0.5;
      const p = [gx + t * 80, 62 + 6 * (abs(t) * 2) ** 3 - 1.5 * (1 - (2 * t) ** 2), z];
      if (prev) {
        raw(N.red, o);
        capsule3(prev, p, 2.2, lit(0.32, 0.48, 0.16, 0.3, 8));
        raw(N.gold, o);
        capsule3([prev[0], prev[1] + 2.2, prev[2]], [p[0], p[1] + 2.2, p[2]], 0.6, glossy);
      }
      prev = p;
    }
    raw(N.gold, o);
    box([gx, 57, z + 1], [8, 3.4, 0.6], glossy);
    raw(N.red, o);
    for (let i = 0; i < 3; i++) box([gx - 4.6 + i * 4.6, 57, z + 1.7], [1.4, 1.8, 0.3], 0.3);
    // lanterns under the beam
    const l = ord();
    for (const [dx, k] of [[-21, 0], [-11, 1], [11, 1], [21, 0]]) {
      raw(P.iron, l);
      capsule3([gx + dx, 51, z + 1], [gx + dx, 46.5, z + 1], 0.2, 0.3);
      lanternAt(N, l, [gx + dx, 40.6 - k * 1.4, z + 1], 0.85 + k * 0.1);
    }
  };
}

// 플라스틱 의자: a low folding table with three red plastic stools and two drink bottles
export function stools(P, D, gx, gy) {
  const N = nm(D);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(N.cream, o);
    box([gx, 9, z], [8, 0.6, 5.6], sh);
    raw(N.metal, o);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3([gx + sx * 7, 0, z + sz * 4.6], [gx + sx * 7, 8.6, z + sz * 4.6], 0.35, dim);
    raw(N.bottle, o);
    for (const dx of [-2, 2.4]) {
      frustum([gx + dx, 9.6, z - 1], [gx + dx, 14, z - 1], 1, 1, glossy);
      frustum([gx + dx, 14, z - 1], [gx + dx, 16, z - 1], 0.9, 0.4, glossy);
    }
    for (const [dx, dz] of [[-13, 2], [12, 4], [1, 10]]) {
      const s = ord();
      raw(N.plastic, s);
      frustum([gx + dx, 0, z + dz], [gx + dx, 6.6, z + dz], 4, 3.2, lit(0.28, 0.46, 0.14, 0.4, 8));
      frustum([gx + dx, 6.6, z + dz], [gx + dx, 7.4, z + dz], 3.6, 3.6, lit(0.34, 0.44, 0.16, 0.4, 8));
    }
  };
}

// 네온 간판: a black board on two legs; the neon is painted on its face (a pink border, a bowl
// with three wavy steam lines, cyan chopsticks), lit from inside
export function neonsign(P, D, gx, gy) {
  const N = nm(D);
  const seg = (u, v, a, b, c, d) => {
    const dx = c - a;
    const dy = d - b;
    const t = clamp(((u - a) * dx + (v - b) * dy) / (dx * dx + dy * dy));
    return Math.hypot(u - a - t * dx, v - b - t * dy);
  };
  // which neon a point of the face shows: 1 pink, 2 cyan, 0 none (u, v from the board's centre)
  const neon = (u, v) => {
    if (abs(u) > 10.4 || abs(v) > 9.4) return 1;
    if (v <= -0.6 && v >= -8 && abs((u / 7) ** 2 + ((v + 0.6) / 6.4) ** 2 - 1) < 0.22) return 1;
    if (abs(v + 0.6) < 0.7 && abs(u) < 7.6) return 1;
    for (const x of [-3.4, 0, 3.4]) if (v > 1.2 && v < 7.6 && abs(u - x - sin(v * 1.1) * 0.9) < 0.75) return 1;
    if (seg(u, v, 2.6, -2.4, 9, 6.8) < 0.7 || seg(u, v, 4.8, -2.8, 10.2, 5.4) < 0.7) return 2;
    return 0;
  };
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(N.metal, o);
    for (const s of [-1, 1]) capsule3([gx + s * 10, 0, z], [gx + s * 10, 16, z], 0.7, dim);
    const n = ord();
    raw(N.metal, n);
    skin3((qx, qy, qz, wx, wy, wz) => (wz > z + 0.2 ? [-1, N.neonP, N.neonC][neon(wx - gx, wy - 27)] : -1));
    box([gx, 27, z - 0.6], [11.6, 10.6, 0.9], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => (wz > z + 0.2 && neon(wx - gx, wy - 27) ? 0.9 : clamp(0.14 + 0.24 * l, 0.05, 0.5)));
    skin3(null);
  };
}

// 음료 상자: two stacks of plastic crates (green, yellow) with bottles standing in the top ones
export function drinkcrates(P, D, gx, gy) {
  const N = nm(D);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    for (const [dx, n, m] of [[-5.6, 2, N.green], [5.6, 1, N.yellowC]]) {
      const o = ord();
      raw(m, o);
      const slat = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.46 * l + ((((wy * 0.5) % 1) + 1) % 1 < 0.3 ? -0.1 : 0.03), 0.03, 0.97);
      for (let k = 0; k < n; k++) box([gx + dx, 3.2 + k * 6.6, z], [5.2, 3.2, 4.2], slat);
      raw(N.bottle, o);
      const top = 6.4 + (n - 1) * 6.6;
      for (let i = 0; i < 6; i++) {
        const bx = gx + dx - 3.4 + (i % 3) * 3.4;
        const bz = z - 2 + floor(i / 3) * 4;
        frustum([bx, top, bz], [bx, top + 3.4, bz], 1, 1, glossy);
        frustum([bx, top + 3.4, bz], [bx, top + 5, bz], 0.9, 0.4, glossy);
      }
    }
  };
}

// 종이 등불: a wooden post with a cross arm and three paper lanterns (red, cream, yellow)
export function paperlanterns(P, D, gx, gy) {
  const N = nm(D);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(N.wood, o);
    capsule3([gx, 0, z], [gx, 46, z], 1, dim);
    frustum([gx, 0, z], [gx, 3, z], 3.4, 2.4, dim);
    capsule3([gx - 12, 44, z], [gx + 12, 44, z], 0.7, dim);
    const l = ord();
    for (const [dx, h, m, s] of [[-10, 34, N.lantern, 0.85], [0, 30, N.paperW, 0.95], [10, 35, N.paperY, 0.8]]) {
      raw(P.iron, l);
      capsule3([gx + dx, 44, z + 0.5], [gx + dx, h + 6 * s, z + 0.5], 0.2, 0.3);
      lanternAt(N, l, [gx + dx, h, z + 0.5], s, m);
    }
  };
}

export const NIGHTMARKET_DECOR = {
  skewerstall: { make: skewerstall, block: [34, 12] },
  dumplingstall: { make: dumplingstall, block: [16, 9] },
  fishscoop: { make: fishscoop, block: [20, 10] },
  lanterngate: { make: lanterngate, block: [4, 3], noBlock: true },
  stools: { make: stools, block: [14, 6] },
  neonsign: { make: neonsign, block: [10, 3] },
  drinkcrates: { make: drinkcrates, block: [11, 5] },
  paperlanterns: { make: paperlanterns, block: [4, 3] },
};

// Lamps of the bought decor for the game's night light map: id → (x, y) → [light, …], with (x, y)
// the decor's ground point (as given to api.decorAt, or its decorSpots entry: the lights come back
// in the same coordinates). A light: { x, y (ground point under the lamp), h (lamp height, game
// units), r (radius of its warm pool on the ground, an ellipse r × r/2), rgb, k (pool colour and
// strength), core (radius of the lamp's own added glow, 0: none), coreRgb }.
const L = (x, y, h, r, k, core, rgb = [1, 0.7, 0.42], coreRgb = [1, 0.6, 0.28]) => ({ x, y, h, r, rgb, k, core, coreRgb });
export const NIGHTMARKET_LIGHTS = {
  skewerstall: (x, y) => [
    L(x, y + 10, 20, 84, 1.05, 16, [1, 0.62, 0.34], [1, 0.45, 0.15]),
    L(x, y - 6, 63, 40, 0.4, 24, [1, 0.72, 0.42], [1, 0.62, 0.24]),
    L(x - 35, y + 4, 29, 30, 0.35, 8),
    L(x + 35, y + 4, 29, 30, 0.35, 8),
  ],
  dumplingstall: (x, y) => [L(x + 6, y - 3, 37, 52, 0.75, 9, [1, 0.76, 0.48], [1, 0.8, 0.45]), L(x - 3, y + 3, 12, 0, 0, 5, [1, 0.6, 0.3], [1, 0.45, 0.15])],
  fishscoop: (x, y) => [L(x - 6, y - 2, 30, 50, 0.7, 9, [1, 0.76, 0.5], [1, 0.8, 0.45])],
  lanterngate: (x, y) => [L(x - 21, y, 41, 40, 0.5, 9), L(x - 11, y, 39, 40, 0.5, 9), L(x + 11, y, 39, 40, 0.5, 9), L(x + 21, y, 41, 40, 0.5, 9)],
  neonsign: (x, y) => [L(x, y + 4, 27, 40, 0.6, 16, [1, 0.5, 0.82], [0.95, 0.35, 0.7])],
  paperlanterns: (x, y) => [L(x - 10, y, 34, 30, 0.35, 8), L(x, y, 30, 34, 0.4, 9, [1, 0.86, 0.6], [1, 0.8, 0.5]), L(x + 10, y, 35, 30, 0.35, 8, [1, 0.82, 0.5], [1, 0.75, 0.3])],
  stools: () => [],
  drinkcrates: () => [],
};
