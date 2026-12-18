// Beach decor (광장 가꾸기): id → { make(P, D, gx, gy, t), block: [rx, ry], noBlock?, anim? }, as
// DECOR_ART in decor3d.js. Rare-linked: lifeguard tower, sandcastle, beach hut, ice cream cart;
// small: surfboards, a shell pile, a sand bucket, a deck chair. Props in the map style:
// (ord) => draws, G(gameX, gameY, h).
import { raw, clamp } from './core.js';
import { model, ball, frustum, capsule3, box, pyramid, card3, skin3, convex, rotX, rotY, rotZ, I3 } from './core3d.js';
import { G, M as viewM } from './view.js';
import { hash2, rng, lit } from './kit.js';

const { floor, max, abs, sin, cos, PI, atan2, hypot } = Math;
const TAU = PI * 2;
const sh = lit(0.28, 0.48, 0.14);
const wood = lit(0.3, 0.48, 0.14, 0.12, 6);
const plankY = (base = 0.3) => (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(base + 0.46 * l + 0.1 * max(0, up) + ((wy * 0.42) % 1 < 0.14 ? -0.1 : 0), 0.03, 0.97);

// the beach's own materials. The map makes them first through api.M (so animated props rebuild the
// same palette) and keeps them on P; the decor icon sheet makes them here on first use.
export function beachDecorMats(M) {
  return {
    sand: M('4a3424 6a4c30 8c6a40 ad8a52 c8a466 dcbb7c ead09a f4e2b8', '2e2016', 0.24, 0.1),
    shell: M('6a4440 905e56 b87e72 d8a294 eec4b4 fae2d6 fff6ee', '442a28', 0.16, 0.12),
    mint: M('12302a 1c4a3e 2a6656 3e8672 5ca88e 82c6aa ace0c6 d6f2e2', '0c201c', 0.16, 0.12),
    pink: M('3a1424 5e2038 8a3050 b44a6a d66c88 ee96aa fbc4d0 fff0f2', '240c16', 0.16, 0.12),
    cream: M('5a4636 806a52 a8906e cab28e e4d0ae f6e8cc fffaee', '3a2c22', 0.14, 0.1),
    sky: M('0e2a44 15405e 1e5a7c 2c789a 4296b6 64b4ce 92d0e0 c4eaf0', '0a1c30', 0.16, 0.12),
    coral: M('3a120c 621e14 8e2e1c b84426 dc6232 f2864a fcae72', '240a06', 0.16, 0.12),
    canvas: M('3a3640 5a5560 7e7a80 a6a2a2 cbc6bf e8e2d6 fbf6ea', '24222c', 0.18, 0.1),
  };
}
const mats = (P) => (P.__beachDecor ??= beachDecorMats(viewM));

// a many-sided cone whose raster bound holds its whole base (pyramid bounds itself by its height,
// which clips wide, flat umbrella tops)
export function cone(c, r, hy, sides, s) {
  const planes = [[0, -1, 0, hy], [0, 1, 0, 4 * (r + hy)]];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU + PI / sides;
    planes.push([(2 * hy * cos(a)) / r, 1, (2 * hy * sin(a)) / r, hy]);
  }
  convex(c, planes, s, I3, hypot(r, hy));
}

// 감시탑: a pastel lifeguard hut up on stilts, a ramp down the front, a red flag and a life ring
function lifeguard(P, D, gx, gy) {
  return (ord) => {
    const B = mats(P);
    const z = G(gx, gy, 0)[2];
    const o = ord();
    // stilts with cross braces
    raw(P.white, o);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3([gx + sx * 10, 0, z + sz * 7], [gx + sx * 9, 24, z + sz * 6], 1, wood);
    for (const sz of [-1, 1]) {
      capsule3([gx - 10, 2, z + sz * 7], [gx + 9, 22, z + sz * 6], 0.6, wood);
      capsule3([gx + 10, 2, z + sz * 7], [gx - 9, 22, z + sz * 6], 0.6, wood);
    }
    raw(P.wood, o);
    box([gx, 25, z], [14, 1.1, 10], plankY(0.3));
    // railing on the deck's front
    raw(P.white, o);
    for (let k = -3; k <= 3; k++) capsule3([gx + k * 4.4, 26, z + 9.6], [gx + k * 4.4, 31, z + 9.6], 0.45, wood);
    capsule3([gx - 13.6, 31, z + 9.6], [gx + 13.6, 31, z + 9.6], 0.6, wood);
    // the cabin: mint walls with a white stripe band, a dark window toward the sea, a coral roof
    const c = ord();
    raw(B.mint, c);
    skin3((qx, qy, qz, wx, wy) => (abs(wy - 36) < 1.4 ? P.white : -1));
    box([gx - 1, 36, z - 2.4], [10, 9.5, 6.4], plankY(0.32));
    skin3(null);
    raw(P.iron, c);
    box([gx - 1, 38.5, z + 4.1], [6, 3.4, 0.3], () => 0.14);
    raw(P.white, c);
    box([gx - 1, 34.6, z + 4.3], [6.6, 0.5, 0.6], sh);
    const r = ord();
    raw(B.coral, r);
    box([gx - 1, 47.4, z - 2], [13, 1, 9.6], lit(0.32, 0.48, 0.16), rotX(-0.22));
    raw(P.white, r);
    box([gx - 1, 45.4, z + 7.2], [13.2, 0.6, 0.6], sh);
    // ramp down to the sand
    const p = ord();
    raw(P.wood, p);
    box([gx + 6, 12.4, z + 16], [3.6, 0.7, 10.5], plankY(0.3), rotX(-0.98));
    raw(P.white, p);
    for (const s of [-1, 1]) capsule3([gx + 6 + s * 3.8, 3, z + 25], [gx + 6 + s * 3.8, 27, z + 10], 0.45, wood);
    // flag pole on the corner and the red flag
    const f = ord();
    raw(P.iron, f);
    capsule3([gx - 13, 25, z - 8], [gx - 13, 64, z - 8], 0.55, lit(0.3, 0.5, 0.14, 0.5, 10));
    raw(P.red, f);
    card3([gx - 7.6, 60, z - 8], [5.4, 0, 0], [0, 3.4, 0], (a, b) => abs(b) < 1 - max(0, a) * 0.15, 0.62);
    // a life ring hung on the railing
    const lr = ord();
    raw(P.red, lr);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(((atan2(wy - 29, wx - (gx - 8)) + PI) / TAU) * 8) % 2 ? P.white : -1));
    model([gx - 8, 29, z + 10.2], rotX(PI / 2));
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU;
      ball([cos(a) * 3.6, sin(a) * 3.6, 0], 1.2, lit(0.34, 0.46, 0.16));
    }
    model();
    skin3(null);
  };
}

// 모래성: a moat ring, four round towers with crenels, a keep with a cone roof and a red flag,
// a bucket and spade beside it
function sandcastle(P, D, gx, gy) {
  return (ord) => {
    const B = mats(P);
    const z = G(gx, gy, 0)[2];
    const sd = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.32 + 0.48 * l + 0.14 * max(0, up) + (hash2(floor(wx * 1.5), floor(wy * 2 + wz)) - 0.5) * 0.14 + (abs(sin(wy * 0.8)) < 0.12 ? -0.08 : 0), 0.03, 0.97);
    const o = ord();
    // dark wet moat ring around the base
    raw(B.sand, o);
    model([gx, 0.3, z], I3, 1);
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * TAU;
      ball([cos(a) * 25, 0, sin(a) * 14], [4, 1.1, 3], (l) => clamp(0.22 + 0.2 * l, 0.03, 0.6));
    }
    model();
    model([gx, 0, z], I3, 1.3);
    raw(B.sand, o);
    frustum([0, 0, 0], [0, 4, 0], 17, 15, sd);
    box([0, 8, 0], [11, 4, 8], sd);
    for (const [dx, dz] of [[-11, -8], [11, -8], [-11, 8], [11, 8]]) {
      frustum([dx, 0, dz], [dx, 14, dz], 4.2, 3.6, sd);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        ball([dx + cos(a) * 3.1, 15, dz + sin(a) * 3.1], [1.3, 1.6, 1.3], sd);
      }
    }
    // wall crenels between the towers
    for (let i = -2; i <= 2; i++) ball([i * 4, 12.6, 8.2], [1.3, 1.4, 1], sd);
    frustum([0, 12, 0], [0, 22, 0], 6, 5, sd);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ball([cos(a) * 4.4, 22.6, sin(a) * 4.4], [1.2, 1.4, 1.2], sd);
    }
    // gate and shell windows toward the camera
    raw(B.sand, o);
    box([0, 4.6, 8.4], [2.6, 3.4, 0.4], 0.12);
    raw(B.shell, o);
    for (const dx of [-11, 11]) ball([dx, 9, 12.4], [1.1, 1.1, 0.5], lit(0.42, 0.4, 0.2));
    // the keep's flag
    raw(P.iron, o);
    capsule3([0, 22, 0], [0, 32, 0], 0.35, 0.6);
    raw(P.red, o);
    card3([2.4, 30.4, 0], [2.4, 0, 0], [0, 1.6, 0], (a, b) => abs(b) < 1 - (a + 1) / 2.2, 0.62);
    model();
    // a blue bucket and a yellow spade
    const b = ord();
    raw(B.sky, b);
    frustum([gx + 30, 0, z + 12], [gx + 30, 8, z + 12], 4, 5.2, lit(0.32, 0.5, 0.16, 0.4, 8));
    raw(P.white, b);
    capsule3([gx + 25.2, 8, z + 12], [gx + 30, 12, z + 12], 0.4, 0.5);
    capsule3([gx + 30, 12, z + 12], [gx + 34.8, 8, z + 12], 0.4, 0.5);
    raw(P.yellow, b);
    capsule3([gx + 26, 0.6, z + 26], [gx + 36, 0.6, z + 22], 0.7, 0.55);
    ball([gx + 25, 0.8, z + 26.5], [3, 0.7, 2.6], 0.6);
  };
}

// 비치 오두막: a striped wooden bathing hut on a little deck, a pitched roof, a door and a towel on
// the rail. Drawn in local units (S) scaled up by k.
function beachhut(P, D, gx, gy) {
  const k = 1.3;
  return (ord) => {
    const B = mats(P);
    const z0 = G(gx, gy, 0)[2];
    const S = (x, y, z) => [gx + x * k, y * k, z0 + z * k];
    const V = (x, y, z) => [x * k, y * k, z * k];
    const o = ord();
    raw(P.wood, o);
    box(S(0, 2, 3), V(17, 1.6, 12), plankY(0.3));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3(S(sx * 15, 0, 3 + sz * 10), S(sx * 15, 2, 3 + sz * 10), 0.9 * k, wood);
    // walls: vertical boards in blue and white stripes
    raw(B.sky, o);
    const stripe = (wx) => (((wx - gx) / k + 40) / 3.4);
    skin3((qx, qy, qz, wx) => (floor(stripe(wx)) & 1 ? P.white : -1));
    box(S(0, 16, -2), V(13, 12.5, 8), (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.3 + 0.48 * l + (stripe(wx) % 1 < 0.12 ? -0.1 : 0), 0.03, 0.97));
    skin3(null);
    // door: a coral panel with a round window and a brass knob
    raw(B.coral, o);
    box(S(0, 12.5, 6.2), V(4.6, 9, 0.5), plankY(0.3));
    raw(P.white, o);
    ball(S(0, 18, 6.8), V(1.8, 1.8, 0.4), lit(0.44, 0.4, 0.2));
    raw(P.yellow, o);
    ball(S(3, 12, 7), 0.7 * k, 0.8);
    // pitched roof: two slabs, ridge and gable front
    const r = ord();
    raw(B.coral, r);
    for (const s2 of [-1, 1]) box(S(s2 * 7.6, 33, -2), V(9, 0.9, 10.5), lit(0.3, 0.5, 0.16), rotZ(-s2 * 0.6));
    raw(P.white, r);
    capsule3(S(0, 38.2, -12.6), S(0, 38.2, 8.6), 0.9 * k, sh);
    model(S(0, 31, 6.2), rotX(PI / 2), k);
    pyramid([0, 0, 0], 12.6, 0.6, 7, 3, lit(0.38, 0.42, 0.16), rotY(PI / 2));
    model();
    // a striped towel over the deck rail on the side
    const t = ord();
    raw(P.white, t);
    capsule3(S(15, 2, 13), S(15, 9, 13), 0.5 * k, wood);
    capsule3(S(15, 9, 13), S(15, 9, 3), 0.5 * k, wood);
    raw(P.yellow, t);
    skin3((qx, qy, qz, wx, wy) => (floor(wy / (1.6 * k)) % 2 ? P.red : -1));
    box(S(15.6, 6.4, 8), V(0.3, 3.2, 3.4), 0.6);
    skin3(null);
  };
}

// 아이스크림 수레: a mint cart on two big wheels, tubs of ice cream under a glass lid, a pink and
// white striped umbrella, a giant cone on top
function icecream(P, D, gx, gy) {
  return (ord) => {
    const B = mats(P);
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    for (const s of [-1, 1]) {
      model([gx - 3, 6, z + s * 8], rotX(PI / 2));
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        ball([cos(a) * 5.4, sin(a) * 5.4, 0], 0.9, lit(0.26, 0.48, 0.12));
      }
      model();
      capsule3([gx - 3, 6, z + s * 8], [gx - 3, 6, z + s * 6], 0.6, sh);
    }
    capsule3([gx + 9, 0, z], [gx + 9, 7, z], 0.7, sh);
    raw(B.mint, o);
    box([gx, 12, z], [12, 5.5, 6.6], lit(0.32, 0.48, 0.16));
    raw(P.white, o);
    box([gx, 12.4, z + 6.7], [10, 0.8, 0.2], () => 0.86);
    box([gx, 18, z], [12.8, 0.7, 7.4], sh);
    // push bar
    raw(P.iron, o);
    for (const s of [-1, 1]) capsule3([gx - 12, 15, z + s * 5.6], [gx - 18, 19, z + s * 5.6], 0.55, sh);
    capsule3([gx - 18, 19, z - 5.6], [gx - 18, 19, z + 5.6], 0.65, sh);
    // tubs: strawberry, mint, vanilla under a glass lid
    const t = ord();
    for (const [dx, m] of [[-7, B.pink], [0, B.mint], [7, B.cream]]) {
      raw(m, t);
      ball([gx + dx, 19.6, z], [3, 1.8, 3.4], lit(0.42, 0.42, 0.2));
    }
    // umbrella on a pole, pink and white panels
    const u = ord();
    raw(P.white, u);
    capsule3([gx + 6, 18, z - 4], [gx + 6, 42, z - 4], 0.5, sh);
    raw(B.pink, u);
    const cz = z - 4;
    skin3((qx, qy, qz, wx, wy, wz) => (floor(((atan2(wz - cz, wx - (gx + 6)) + PI) / TAU) * 10 + 0.5) % 2 ? P.white : -1));
    cone([gx + 6, 40, cz], 17, 5, 10, lit(0.34, 0.48, 0.16, 0.15, 6));
    frustum([gx + 6, 33.6, cz], [gx + 6, 35.4, cz], 16.4, 17, lit(0.3, 0.46, 0.1));
    skin3(null);
    raw(P.white, u);
    ball([gx + 6, 45.6, cz], 1.2, 0.7);
    // the sign: a giant cone with a pink scoop beside the umbrella pole
    const s = ord();
    raw(D.corn, s);
    frustum([gx - 7, 19, z - 3], [gx - 7, 28, z - 3], 0.6, 3.2, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.34 + 0.44 * l + ((wy + wx) % 2.4 < 0.5 ? -0.12 : 0), 0.03, 0.97));
    raw(B.pink, s);
    ball([gx - 7, 30, z - 3], [3.8, 3.4, 3.8], lit(0.42, 0.42, 0.2));
    raw(P.red, s);
    ball([gx - 7, 34, z - 3], 1.1, 0.7);
  };
}

// 서핑보드: three surfboards stuck upright in the sand, leaning, each with its own stripes
function surfboards(P, D, gx, gy) {
  const k = 1.25;
  return (ord) => {
    const B = mats(P);
    const z = G(gx, gy, 0)[2];
    const boards = [[-8, 0, -0.18, B.coral, P.white], [0, -2, 0.02, B.sky, P.yellow], [8, 0.5, 0.22, P.yellow, B.coral]];
    for (const [dx, dz, lean, a, b] of boards) {
      const o = ord();
      raw(a, o);
      skin3((qx, qy, qz, wx, wy) => (abs(wy - 15 * k) < 1.6 * k || abs(wy - 18.4 * k) < 0.8 * k ? b : -1));
      model([gx + dx * k, 0, z + dz * k], rotZ(lean), k);
      ball([0, 15, 0], [3.8, 15.5, 1], lit(0.32, 0.5, 0.18, 0.5, 10));
      model();
      skin3(null);
    }
    // a mound of sand around their tails
    const s = ord();
    raw(B.sand, s);
    ball([gx, 0, z + 1], [14, 2.6, 5], (l) => clamp(0.34 + 0.4 * l, 0.03, 0.9));
  };
}

// 조개 더미: a big conch, scallop shells and a starfish on a little sand heap, drawn larger than life
function shells(P, D, gx, gy) {
  const k = 1.6;
  return (ord) => {
    const B = mats(P);
    const z0 = G(gx, gy, 0)[2];
    const S = (x, y, z) => [gx + x * k, y * k, z0 + z * k];
    const o = ord();
    raw(B.sand, o);
    ball(S(0, 0, 0), [12 * k, 2.4 * k, 6 * k], (l) => clamp(0.34 + 0.4 * l, 0.03, 0.9));
    // conch: a twisted cone lying on its side, a pink mouth toward the camera
    const c = ord();
    raw(B.cream, c);
    model(S(-3, 4.6, -1), rotZ(PI / 2 - 0.25), k);
    frustum([0, -6, 0], [0, 6, 0], 4.4, 0.6, (l, qx, qy) => clamp(0.32 + 0.46 * l + (abs(sin(qy * 1.6)) < 0.2 ? -0.12 : 0), 0.03, 0.97));
    for (let i = 0; i < 5; i++) ball([0, -4 + i * 2.4, 0], [3.8 - i * 0.6, 0.9, 3.8 - i * 0.6], lit(0.36, 0.44, 0.16));
    model();
    raw(B.pink, c);
    ball(S(-9, 4, 1.6), [1.8 * k, 3 * k, 1.4 * k], lit(0.44, 0.4, 0.2));
    // scallop shells: fans with ribs
    for (const [dx, dz, m, yaw] of [[6, -2, B.shell, 0.3], [9, 4, P.white, -0.4], [-1, 5, B.coral, 0.1]]) {
      const s2 = ord();
      raw(m, s2);
      model(S(dx, 1.4, dz), rotY(yaw), k);
      for (let i = -3; i <= 3; i++) capsule3([0, 0, 0], [i * 0.9, 0.8, 3.4 - abs(i) * 0.2], 0.75, lit(0.36, 0.46, 0.16));
      model();
    }
    // a starfish
    const f = ord();
    raw(B.coral, f);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.3;
      capsule3(S(3, 1.3, 9), S(3 + cos(a) * 5, 1, 9 + sin(a) * 4.4), 1 * k, lit(0.36, 0.46, 0.16));
    }
    ball(S(3, 1.6, 9), 1.5 * k, lit(0.38, 0.44, 0.16));
  };
}

// 모래 양동이: a big yellow bucket with a blue spade stuck in, a turned-out sand tower beside it
function sandbucket(P, D, gx, gy) {
  const k = 1.6;
  return (ord) => {
    const B = mats(P);
    const z0 = G(gx, gy, 0)[2];
    const S = (x, y, z) => [gx + x * k, y * k, z0 + z * k];
    const o = ord();
    raw(P.yellow, o);
    frustum(S(-3, 0, 0), S(-3, 11, 0), 5 * k, 6.6 * k, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.48 * l + 0.3 * max(0, spec) ** 8 + (abs(wy - 9.4 * k) < 0.6 * k ? 0.1 : 0), 0.03, 0.97));
    raw(B.sand, o);
    frustum(S(-3, 10, 0), S(-3, 10.6, 0), 6 * k, 6 * k, 0.55);
    raw(P.red, o);
    capsule3(S(-9.4, 11, 0), S(-3, 16, 0), 0.45 * k, 0.5);
    capsule3(S(-3, 16, 0), S(3.4, 11, 0), 0.45 * k, 0.5);
    // the spade stuck in the sand in the bucket
    const s2 = ord();
    raw(B.sky, s2);
    capsule3(S(-1, 10.6, 1), S(2, 22, 2), 0.7 * k, lit(0.32, 0.5, 0.16));
    box(S(2.4, 23.6, 2), [2.2 * k, 1.2 * k, 0.5 * k], lit(0.32, 0.5, 0.16));
    // a sand tower turned out of the bucket
    const t = ord();
    raw(B.sand, t);
    const sd = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.48 * l + 0.12 * max(0, up) + (abs(sin(wy * 1.2 / k)) < 0.15 ? -0.08 : 0), 0.03, 0.97);
    frustum(S(10, 0, 3), S(10, 9, 3), 5.6 * k, 4.2 * k, sd);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      ball(S(10 + cos(a) * 3.4, 9.6, 3 + sin(a) * 3.4), [1.2 * k, 1.4 * k, 1.2 * k], sd);
    }
  };
}

// 접이식 의자: a wooden deck chair with a striped canvas sling and a straw hat on the arm
function deckchair(P, D, gx, gy) {
  const k = 1.4;
  return (ord) => {
    const B = mats(P);
    const z0 = G(gx, gy, 0)[2];
    const S = (x, y, z) => [gx + x * k, y * k, z0 + z * k];
    const o = ord();
    raw(P.wood, o);
    // two side frames: back legs leaning, front legs, arm rails
    for (const s2 of [-1, 1]) {
      const x = s2 * 7;
      capsule3(S(x, 0, -8), S(x, 18, 1), 0.75 * k, wood);
      capsule3(S(x, 0, 7), S(x, 9, -3), 0.75 * k, wood);
      capsule3(S(x, 9, 6), S(x, 9, -4), 0.6 * k, wood);
    }
    capsule3(S(-7, 18, 1), S(7, 18, 1), 0.7 * k, wood);
    capsule3(S(-7, 6, 4), S(7, 6, 4), 0.6 * k, wood);
    // the sling: canvas in red and white stripes, sagging from the top bar to the front bar
    const c = ord();
    raw(B.canvas, c);
    skin3((qx, qy, qz, wx) => (floor(((wx - gx) / k + 40) / 2.4) % 2 ? P.red : -1));
    box(S(0, 12.4, 0.6), [6.4 * k, 0.4 * k, 7 * k], lit(0.34, 0.46, 0.18), rotX(0.88));
    skin3(null);
    // a straw hat left on the arm
    const h = ord();
    raw(D.hay, h);
    frustum(S(7, 9.6, 2), S(7, 10.1, 2), 4 * k, 4 * k, lit(0.36, 0.44, 0.16));
    ball(S(7, 10.4, 2), [2.3 * k, 1.7 * k, 2.3 * k], lit(0.38, 0.44, 0.16));
    raw(P.red, h);
    frustum(S(7, 10.1, 2), S(7, 10.9, 2), 2.4 * k, 2.4 * k, 0.6);
  };
}

export const BEACH_DECOR = {
  lifeguard: { make: lifeguard, block: [14, 9] },
  sandcastle: { make: sandcastle, block: [24, 12] },
  beachhut: { make: beachhut, block: [22, 13] },
  icecream: { make: icecream, block: [16, 8] },
  surfboards: { make: surfboards, block: [14, 5] },
  shells: { make: shells, block: [16, 8] },
  sandbucket: { make: sandbucket, block: [16, 8] },
  deckchair: { make: deckchair, block: [12, 9] },
};
