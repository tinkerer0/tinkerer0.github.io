// Things the player buys to put on a map (광장 가꾸기). Each one brings a rare pigeon that only
// visits a map with it (meta.js DECOR). Props in the map style: (ord) => draws, G(gameX, gameY, h).
import { raw, clamp } from './core.js';
import { model, ball, frustum, capsule3, box, pyramid, blob3, sdTorus, skin3, rotY, rotX, rotZ } from './core3d.js';
import { G } from './view.js';
import { fbm2, rng, lit, masonry } from './kit.js';
import { BEACH_DECOR } from './decor-beach.js';
import { WINTER_DECOR } from './decor-winter.js';
import { FUNFAIR_DECOR } from './decor-funfair.js';
import { NIGHTMARKET_DECOR } from './decor-nightmarket.js';
import { AVIARY_DECOR } from './decor-aviary.js';

const { floor, max, abs, sin, cos, PI, hypot, atan2 } = Math;
const TAU = PI * 2;
const sh = lit(0.28, 0.48, 0.14);
const leafSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + 0.48 * l + 0.14 * max(0, up) + (fbm2(wx * 0.7 + wy * 0.4, wz * 0.7, 2) - 0.5) * 0.36, 0.04, 0.96);

// extra materials the decor needs (made once per bake, after the map palette)
export function decorMats(api) {
  return {
    paint: api.M('3a3640 5a5560 7e7a80 a6a2a2 cbc6bf e8e2d6 fbf6ea', '24222c', 0.16, 0.12),
    roof: api.M('2a1418 4a1e20 6e2a26 92382c b44c34 d06a44', '1a0c10', 0.18, 0.12),
    hay: api.M('3a2a14 5c4318 81601e a67f28 c9a23a e3c25a f4dc86', '241a0c', 0.26, 0.1),
    rose: api.M('3a0f22 621733 8e2444 b8395a d85878 ee86a0 fbb8c8', '24091a', 0.16, 0.12),
    orange: api.M('3d1a0c 66290f 913c12 bb5616 dd7620 f39a3a ffc26a', '240f08', 0.16, 0.12),
    apple: api.M('2e0c10 52131a 7d1c22 a8272a cc3a32 e85a44', '1f080c', 0.16, 0.14),
    lime: api.M('1a2410 2b3c14 3f5618 577220 739028 93ae3c b6cc60', '10180a', 0.16, 0.12),
    clock: api.M('2a2a33 4a4a52 6e6c70 9a9694 c8c2b8 ece6d8 fffbf0', '1a1a22', 0.12, 0.1),
    crust: api.M('3a1c0c 5e2e12 874518 ad6020 cc8034 e2a456 f2c884', '231008', 0.2, 0.12),
    corn: api.M('5a4220 8a6a34 b8964e dcbc72 f2daa0 fff2cc', '3a2a14', 0.24, 0.1),
    tin: api.M('22262e 343a44 4c5360 68707c 8a929c aeb4bc d2d6da f0f2f2', '161a20', 0.14, 0.16),
    teal: api.M('10262a 163a3e 1e5054 2a686a 3c8482 58a29c 82c2b8', '0a1a1c', 0.16, 0.12),
    pane: api.M('2a3a48 3e5466 56707e 7690a0 9cb4c0 c4d8de e6f2f2', '1c2a36', 0.12, 0.06),
    blossom: api.M('5a2a3a 7e3a52 a8566e cc7a90 e6a0b2 f6c6d2 ffe6ee', '3c1a28', 0.2, 0.08),
    bark: api.M('1e1416 30201e 46302a 5c4034 765242 8e6650', '140c0e', 0.2, 0.1),
    navy: api.M('121a30 1a2646 24345e 324678 445a92 5e74aa', '0c1020', 0.16, 0.12),
    wicker: api.M('3a2412 5a3818 7c5222 9e6e30 bc8c44 d6ac62', '24160a', 0.26, 0.1),
    burlap: api.M('3a2a20 54402e 70573d 8c704e a88b62 c2a67a d9c196 ecdcb8', '231812', 0.3, 0.1),
    rope: api.M('4a3018 70491f 98692e bb8a45 d6ad66', '2a1a0e', 0.1, 0.06),
    mush: api.M('3a1a14 6a2a1e 9a3a26 c4523a e07a5a f2a684', '24100c', 0.16, 0.12),
  };
}

// 비둘기집: a white dovecote on a post, red roof, two rows of round doors with perches
export function dovecote(P, D, gx, gy) {
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    raw(P.granite, o);
    frustum(G(gx, gy, 0), G(gx, gy, 3), 6, 5.4, masonry(3, 8, 0.3, 0.46));
    raw(P.wood, o);
    box(G(gx, gy, 20), [1.8, 17, 1.8], lit(0.28, 0.5, 0.12));
    for (const s of [-1, 1]) capsule3([gx + s * 7, 33, c[2]], [gx, 27, c[2]], 0.8, sh);
    const h = ord();
    raw(D.paint, h);
    box([gx, 43, c[2]], [12, 9, 9], lit(0.32, 0.46, 0.16));
    raw(P.wood, h);
    box([gx, 34.2, c[2]], [13.5, 0.9, 10.5], sh);
    box([gx, 43.6, c[2]], [13, 0.7, 9.8], sh);
    // round doors, dark inside, with a little perch under each
    for (const row of [0, 1]) for (const k of [-1, 0, 1]) {
      const x = gx + k * 7;
      const y = row ? 47.6 : 38.4;
      raw(P.iron, h);
      ball([x, y, c[2] + 9], [2.2, 2.5, 0.7], () => 0.08);
      raw(P.wood, h);
      box([x, y - 3.4, c[2] + 10], [2.4, 0.4, 1.2], sh);
    }
    // gable roof: two slabs and a ridge, eaves over the front
    const r = ord();
    raw(D.roof, r);
    for (const s of [-1, 1]) box([gx + s * 7, 56, c[2]], [8.6, 0.9, 11.5], lit(0.3, 0.5, 0.16), rotZ(-s * 0.62));
    raw(P.wood, r);
    capsule3([gx, 61, c[2] - 11.5], [gx, 61, c[2] + 11.5], 0.9, sh);
    raw(D.paint, r);
    for (const s of [-1, 1]) {
      // gable ends: triangles under the roof
      model([gx, 52, c[2] + s * 9], rotX(PI / 2));
      pyramid([0, 0, 0], 11, 0.6, 7, 3, lit(0.34, 0.44, 0.16), rotY(PI / 2));
      model();
    }
  };
}

// 새 물놀이대: a stone bird bath, a shallow bowl of water on a fluted pedestal
export function birdbath(P, D, gx, gy) {
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    raw(P.granite, o);
    frustum(G(gx, gy, 0), G(gx, gy, 3), 10, 9, masonry(3, 8, 0.3, 0.46));
    frustum(G(gx, gy, 3), G(gx, gy, 6), 6.5, 4.4, sh);
    frustum(G(gx, gy, 6), G(gx, gy, 20), 3.4, 3, (l, qx, qy, qz) => clamp(0.3 + 0.46 * l + (sin(atan2(qz, qx) * 8) > 0.5 ? 0.08 : -0.04), 0.03, 0.98));
    frustum(G(gx, gy, 20), G(gx, gy, 24), 4, 15, lit(0.26, 0.5, 0.12));
    model(G(gx, gy, 25));
    blob3([0, 0, 0], 20, (x, y, z) => sdTorus(x, y, z, 15, 1.6), lit(0.36, 0.44, 0.2), { steps: 36, ao: 0 });
    model();
    raw(P.water, o);
    frustum(G(gx, gy, 24.2), G(gx, gy, 24.8), 14, 14, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const r = hypot(wx - gx, wz - c[2]);
      return clamp(0.56 + sin(r * 1.1) * 0.12 + (fbm2(wx * 0.3, wz * 0.3, 2) - 0.5) * 0.2, 0.1, 0.98);
    });
  };
}

// 꽃밭: a round raised bed of roses, kerb of stones
export function flowerbed(P, D, gx, gy) {
  const R = rng(91);
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    raw(P.granite, o);
    model(G(gx, gy, 2.4));
    blob3([0, 0, 0], 30, (x, y, z) => sdTorus(x, y, z, 24, 2.6), lit(0.3, 0.46, 0.16), { steps: 40, ao: 0 });
    model();
    raw(P.moss, o);
    frustum(G(gx, gy, 0), G(gx, gy, 3.4), 23, 22, 0.4);
    raw(P.leaf, o);
    for (let i = 0; i < 26; i++) {
      const a = R() * TAU;
      const rr = Math.sqrt(R()) * 18;
      ball([gx + cos(a) * rr, 6 + R() * 3 + (18 - rr) * 0.25, c[2] + sin(a) * rr], [4.2 + R(), 3.4 + R(), 4.2 + R()], leafSh);
    }
    const cols = [D.rose, D.rose, P.white, P.red];
    for (let i = 0; i < 34; i++) {
      const a = R() * TAU;
      const rr = Math.sqrt(R()) * 19;
      raw(cols[i % cols.length], o);
      ball([gx + cos(a) * rr, 9.5 + R() * 2.5 + (19 - rr) * 0.25, c[2] + sin(a) * rr], [1.8, 1.5, 1.8], lit(0.4, 0.44, 0.2));
    }
  };
}

// 장미 아치: an iron arch grown over with leaves and roses
export function rosearch(P, D, gx, gy) {
  const R = rng(57);
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    const ir = lit(0.24, 0.5, 0.12, 0.5, 10);
    raw(P.iron, o);
    for (const s of [-1, 1]) {
      box(G(gx + s * 26, gy, 1), [2.6, 1, 2.6], sh);
      capsule3([gx + s * 26, 0, c[2]], [gx + s * 26, 34, c[2]], 1, ir);
    }
    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * PI;
      const a1 = ((i + 1) / 16) * PI;
      capsule3([gx + cos(a0) * 26, 34 + sin(a0) * 14, c[2]], [gx + cos(a1) * 26, 34 + sin(a1) * 14, c[2]], 1, ir);
    }
    raw(P.leaf, o);
    for (let i = 0; i < 40; i++) {
      const u = R();
      let x, y;
      if (u < 0.55) {
        const a = R() * PI;
        x = gx + cos(a) * 26;
        y = 34 + sin(a) * 14;
      } else {
        const s = R() < 0.5 ? -1 : 1;
        x = gx + s * 26;
        y = 4 + R() * 30;
      }
      ball([x + (R() - 0.5) * 3, y + (R() - 0.5) * 3, c[2] + (R() - 0.5) * 5], [3.4 + R() * 1.4, 3 + R(), 3.4 + R()], leafSh);
    }
    for (let i = 0; i < 22; i++) {
      raw(i % 4 ? D.rose : P.white, o);
      const a = R() * PI;
      const side = i % 3 === 0;
      const s = R() < 0.5 ? -1 : 1;
      const x = side ? gx + s * 27 : gx + cos(a) * 26.5;
      const y = side ? 8 + R() * 24 : 34 + sin(a) * 14.5;
      ball([x + (R() - 0.5) * 3, y + (R() - 0.5) * 2, c[2] + 3 + R() * 2], [1.7, 1.5, 1.4], lit(0.4, 0.44, 0.2));
    }
  };
}

// 닭장: a little wooden hen house on legs with a ramp, and two bales of straw
export function henhouse(P, D, gx, gy) {
  return (ord) => {
    const c = G(gx, gy, 0);
    const z = c[2];
    const o = ord();
    raw(P.wood, o);
    const wd = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.28 + 0.48 * l + (((wy * 0.8) % 1) < 0.18 ? -0.1 : 0), 0.03, 0.98);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3([gx - 4 + sx * 11, 0, z + sz * 8], [gx - 4 + sx * 11, 7, z + sz * 8], 1, sh);
    box([gx - 4, 15, z], [13, 8, 9.5], wd);
    // a round door and a nest-box window
    raw(P.iron, o);
    ball([gx - 8, 15, z + 9.6], [2.6, 3.2, 0.5], () => 0.08);
    box([gx + 2, 17, z + 9.6], [3, 2.4, 0.4], () => 0.14);
    const r = ord();
    raw(D.roof, r);
    for (const s of [-1, 1]) box([gx - 4 + s * 7.5, 27, z], [9, 0.9, 11.5], lit(0.3, 0.5, 0.16), rotZ(-s * 0.6));
    raw(P.wood, r);
    capsule3([gx - 4, 32, z - 11.5], [gx - 4, 32, z + 11.5], 0.9, sh);
    // straw bales beside it
    const b = ord();
    raw(D.hay, b);
    const straw = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.32 + 0.46 * l + (fbm2(wx * 0.9, wy * 1.6 + wz * 0.3, 2) - 0.5) * 0.3, 0.05, 0.97);
    box([gx + 18, 4, z + 6], [7, 4, 5], straw, rotY(0.2));
    box([gx + 16, 4, z - 6], [7, 4, 5], straw, rotY(-0.15));
    box([gx + 17, 11.5, z], [6.5, 3.6, 4.6], straw, rotY(0.05));
    raw(P.wood, b);
    for (const [dx, dz, y] of [[18, 6, 4], [16, -6, 4], [17, 0, 11.5]]) box([gx + dx, y, z + dz + 5.1], [7, 0.4, 0.3], () => 0.22);
  };
}

// 과일 수레: a two-wheeled wooden cart with crates of fruit under a striped awning
export function fruitcart(P, D, gx, gy) {
  const R = rng(23);
  return (ord) => {
    const c = G(gx, gy, 0);
    const z = c[2];
    const o = ord();
    raw(P.wood, o);
    box([gx, 13, z], [20, 1.2, 10], lit(0.3, 0.48, 0.14));
    for (const s of [-1, 1]) box([gx, 16, z + s * 10], [20, 3, 0.8], sh);
    for (const s of [-1, 1]) box([gx + s * 20, 16, z], [0.8, 3, 10], sh);
    // handles to the left, a prop leg
    for (const s of [-1, 1]) capsule3([gx - 20, 13, z + s * 7], [gx - 34, 9, z + s * 7], 0.8, sh);
    capsule3([gx + 16, 0, z], [gx + 16, 12, z], 0.9, sh);
    // wheels
    raw(P.wood, o);
    for (const s of [-1, 1]) {
      model([gx - 4, 9, z + s * 11.5], rotX(PI / 2));
      blob3([0, 0, 0], 11, (x, y, z2) => sdTorus(x, y, z2, 8, 1.1), lit(0.22, 0.42, 0.1), { steps: 32, ao: 0 });
      model();
      capsule3([gx - 4 - 7, 9, z + s * 11.5], [gx - 4 + 7, 9, z + s * 11.5], 0.6, sh);
      capsule3([gx - 4, 2, z + s * 11.5], [gx - 4, 16, z + s * 11.5], 0.6, sh);
    }
    // fruit heaped in three crates
    const fruit = [D.apple, D.orange, D.lime];
    for (let k = 0; k < 3; k++) {
      raw(P.wood, o);
      const x0 = gx - 13 + k * 13;
      box([x0, 17, z], [5.8, 2.6, 8.6], sh);
      raw(fruit[k], o);
      for (let i = 0; i < 9; i++) ball([x0 - 3.6 + (i % 3) * 3.6 + (R() - 0.5), 20.6 + R() * 1.4, z - 5 + floor(i / 3) * 4.4 + (R() - 0.5)], 2, lit(0.34, 0.48, 0.18, 0.4, 10));
    }
    // awning on two poles
    raw(P.iron, o);
    for (const s of [-1, 1]) capsule3([gx + s * 18, 14, z - 9], [gx + s * 18, 40, z - 9], 0.7, sh);
    // a sloping striped canopy (high at the back, over the fruit) with a scalloped front edge
    const a = ord();
    for (let i = 0; i < 8; i++) {
      raw(i % 2 ? P.white : P.yellow, a);
      const x = gx - 21 + 5.25 * (i + 0.5);
      box([x, 38, z - 1], [2.63, 0.8, 12], lit(0.34, 0.46, 0.2), rotX(0.42));
      ball([x, 32.4, z + 10.6], [2.6, 1.8, 1.2], lit(0.34, 0.4, 0.1));
    }
  };
}

// 시계탑: a street clock, iron post with a two-faced round clock on top
export function streetclock(P, D, gx, gy) {
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    const ir = (l, qx, qy, qz, nv, up, spec) => clamp(0.24 + 0.5 * l + 0.4 * max(0, spec) ** 10, 0.03, 0.99);
    raw(P.granite, o);
    box(G(gx, gy, 2.5), [6.5, 2.5, 6.5], masonry(5, 11));
    raw(P.green, o);
    frustum(G(gx, gy, 5), G(gx, gy, 12), 5, 3, sh);
    frustum(G(gx, gy, 12), G(gx, gy, 62), 2.2, 1.8, ir);
    for (const h of [12, 36, 60]) ball(G(gx, gy, h), [3.2, 1.3, 3.2], sh);
    // the clock: a drum with a face front and back
    const k = ord();
    raw(P.green, k);
    model([gx, 74, c[2]], rotX(PI / 2));
    frustum([0, -3.6, 0], [0, 3.6, 0], 11, 11, sh);
    model();
    raw(D.clock, k);
    for (const s of [-1, 1]) {
      model([gx, 74, c[2] + s * 3.8], rotX(PI / 2));
      frustum([0, -0.3, 0], [0, 0.3, 0], 9.2, 9.2, () => 0.92);
      model();
    }
    raw(P.iron, k);
    // hour marks and hands on the front face (ten past ten)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ball([gx + cos(a) * 7.6, 74 + sin(a) * 7.6, c[2] + 4.3], [0.6, 0.6, 0.3], () => 0.1);
    }
    capsule3([gx, 74, c[2] + 4.4], [gx - 3.6, 76.8, c[2] + 4.4], 0.55, () => 0.08);
    capsule3([gx, 74, c[2] + 4.4], [gx + 5.4, 77.4, c[2] + 4.4], 0.45, () => 0.08);
    raw(P.green, k);
    ball([gx, 86, c[2]], [3, 2.2, 3], sh);
    raw(P.yellow, k);
    ball([gx, 89.6, c[2]], 1.4, lit(0.4, 0.4, 0.2, 0.6, 8));
  };
}

// 작은 분수: a low round basin with a single jet and its spray
export function smallfountain(P, D, gx, gy, t = 0) {
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    raw(P.granite, o);
    frustum(G(gx, gy, 0), G(gx, gy, 6), 26, 26, masonry(3, 9, 0.28, 0.46));
    model(G(gx, gy, 7));
    blob3([0, 0, 0], 30, (x, y, z) => sdTorus(x, y, z, 24.5, 1.8), lit(0.34, 0.44, 0.2), { steps: 40, ao: 0 });
    model();
    raw(P.water, o);
    frustum(G(gx, gy, 6), G(gx, gy, 6.5), 23.5, 23.5, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const r = hypot(wx - gx, wz - c[2]);
      return clamp(0.52 + sin(r * 0.7 - t * TAU) * 0.14 + (fbm2(wx * 0.2, wz * 0.2 + t, 2) - 0.5) * 0.24, 0.08, 0.98);
    });
    raw(P.granite, o);
    frustum(G(gx, gy, 6), G(gx, gy, 12), 4, 3, sh);
    // the jet up, falling back as a crown of drops
    raw(P.water, o);
    for (let k = 0; k < 10; k++) ball(G(gx, gy, 13 + k * 2.4), [1.3 - k * 0.04, 1.6, 1.3 - k * 0.04], (l) => clamp(0.7 + 0.25 * l, 0.3, 1));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      for (let k = 0; k < 5; k++) {
        const u = (k + ((t * 3) % 1)) / 5;
        const rr = 2 + u * 14;
        const hh = 37 - u * u * 30;
        ball([gx + cos(a) * rr, hh, c[2] + sin(a) * rr], 0.9, (l) => clamp(0.74 + 0.22 * l, 0.3, 1));
      }
    }
  };
}

// 팝콘 수레: a red-and-white cart, a glass box heaped with popcorn, a striped little roof
export function popcorncart(P, D, gx, gy) {
  const R = rng(311);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    // cart body: red with white vertical stripes
    raw(P.red, o);
    skin3((qx, qy, qz, wx) => (floor((wx - gx + 40) / 3) % 2 ? P.white : -1));
    box([gx, 13, z], [11, 5.5, 7], lit(0.3, 0.48, 0.16));
    skin3(null);
    raw(P.white, o);
    box([gx, 19, z], [12, 0.8, 8], sh);
    // wheels and a push bar
    raw(P.iron, o);
    for (const s of [-1, 1]) {
      model([gx - 4, 6.5, z + s * 8], rotX(PI / 2));
      blob3([0, 0, 0], 8, (x, y, z2) => sdTorus(x, y, z2, 5.6, 1), lit(0.22, 0.46, 0.1), { steps: 28, ao: 0 });
      model();
      capsule3([gx - 4, 6.5, z + s * 8], [gx - 4, 6.5, z + s * 6.5], 0.7, sh);
    }
    capsule3([gx + 7, 0, z], [gx + 7, 8, z], 0.8, sh);
    for (const s of [-1, 1]) capsule3([gx + 11, 17, z + s * 6], [gx + 18, 21, z + s * 6], 0.6, sh);
    capsule3([gx + 18, 21, z - 6], [gx + 18, 21, z + 6], 0.7, sh);
    // glass box: corner posts, popcorn heaped inside up to the top, a pale pane in front
    const g = ord();
    raw(P.red, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3([gx + sx * 8, 19.8, z + sz * 5.4], [gx + sx * 8, 33, z + sz * 5.4], 0.6, sh);
    box([gx, 33.4, z], [8.6, 0.6, 6], sh);
    raw(D.corn, g);
    for (let i = 0; i < 46; i++) {
      const px = gx + (R() - 0.5) * 15;
      const pz = z + (R() - 0.5) * 9.4;
      ball([px, 21 + R() * 9.5, pz], 1.5 + R() * 0.5, lit(0.4, 0.44, 0.22));
    }
    // a little striped peaked roof on thin poles
    const r = ord();
    raw(P.red, r);
    for (const sx of [-1, 1]) capsule3([gx + sx * 6, 34, z], [gx + sx * 6, 40, z], 0.5, sh);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(((atan2(wz - z, wx - gx) + PI) / TAU) * 12) % 2 ? P.white : -1));
    pyramid([gx, 43.5, z], 11, 3.6, 8, 12, lit(0.32, 0.46, 0.18));
    skin3(null);
    raw(P.yellow, r);
    ball([gx, 47.8, z], 1.2, lit(0.4, 0.4, 0.2, 0.5, 8));
  };
}

// 소원 우물: a round stone well, a wooden frame with a little roof, a bucket on a rope
export function wishingwell(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.granite, o);
    frustum(G(gx, gy, 0), G(gx, gy, 11), 13, 12.4, masonry(3.2, 7, 0.28, 0.46));
    model(G(gx, gy, 11.6));
    blob3([0, 0, 0], 16, (x, y, z2) => sdTorus(x, y, z2, 11.6, 1.6), lit(0.34, 0.44, 0.2), { steps: 34, ao: 0 });
    model();
    raw(P.water, o);
    frustum(G(gx, gy, 8.6), G(gx, gy, 9.2), 10, 10, (l) => clamp(0.3 + 0.1 * l, 0.1, 0.6));
    // posts, crossbar with a crank, a gable roof: the frame turned a little so the roof's
    // slope and gable end both show
    model([gx, 0, z], rotY(0.55));
    raw(P.wood, o);
    for (const s of [-1, 1]) box([s * 12, 21, 0], [1.4, 11, 1.4], lit(0.28, 0.5, 0.12));
    capsule3([-13, 26, 0], [15, 26, 0], 0.9, sh);
    capsule3([15, 26, 0], [15, 22.5, 2], 0.6, sh);
    const r = ord();
    raw(D.roof, r);
    for (const s of [-1, 1]) box([0, 37.5, s * 4.6], [15.5, 0.8, 6], (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.3 + 0.5 * l + 0.14 * max(0, up) + (abs(((wx * 0.5) % 1)) < 0.12 ? -0.08 : 0), 0.03, 0.97), rotX(s * 0.95));
    raw(P.wood, r);
    capsule3([-15.5, 42.4, 0], [15.5, 42.4, 0], 0.8, sh);
    for (const s of [-1, 1]) capsule3([s * 12, 32, 0], [s * 12, 42.4, 0], 0.8, sh);
    model();
    // rope and a wooden bucket just above the rim
    const b = ord();
    raw(D.wicker, b);
    capsule3([gx, 25.6, z], [gx, 17.5, z], 0.35, () => 0.4);
    raw(P.wood, b);
    frustum([gx, 13, z], [gx, 17.5, z], 2.2, 2.8, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.46 * l + (abs(wy - 14) < 0.5 || abs(wy - 16.6) < 0.5 ? -0.14 : 0), 0.03, 0.97));
  };
}

// 벚나무: a cherry tree in full blossom, petals fallen on the ground under it
export function cherrytree(P, D, gx, gy) {
  const R = rng(733);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    // petals on the ground: a few soft pink patches under the crown
    const f = ord();
    raw(D.blossom, f);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + R() * 0.6;
      const rr = 12 + R() * 12;
      ball([gx + cos(a) * rr, 0.2, z + sin(a) * rr * 0.8], [3.4 + R() * 2, 0.25, 2.6 + R() * 1.4], () => 0.8);
    }
    const o = ord();
    raw(D.bark, o);
    const bark = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.28 + 0.5 * l + (sin(wy * 0.9) > 0.75 ? -0.1 : 0), 0.03, 0.95);
    frustum([gx, 0, z], [gx, 4, z], 4.6, 3.2, bark);
    frustum([gx, 3, z], [gx + 1, 24, z], 3.2, 2.4, bark);
    // a leaning, forked trunk: limbs out to the sides
    for (const [dx, dz, h] of [[-13, 2, 36], [12, -3, 38], [3, 6, 42], [-4, -6, 40]]) capsule3([gx + 1, 22, z], [gx + dx, h, z + dz], 1.5, bark);
    const c = ord();
    raw(D.blossom, c);
    const pink = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.3 + 0.44 * l + 0.14 * max(0, up) + (fbm2(wx * 0.6 + wy * 0.3, wz * 0.6, 2) - 0.5) * 0.4, 0.06, 0.98);
    ball([gx, 44, z], [19, 11, 16], pink);
    for (let i = 0; i < 30; i++) {
      const a = R() * TAU;
      const r = Math.sqrt(R());
      const s = 5.5 + R() * 4.5;
      ball([gx + cos(a) * r * 22, 42 + (R() - 0.3) * 12 + (1 - r) * 5, z + sin(a) * r * 17], [s, s * 0.82, s], pink);
    }
    // a few white blossoms catching the light
    raw(P.white, c);
    for (let i = 0; i < 14; i++) {
      const a = R() * TAU;
      const r = 0.5 + R() * 0.5;
      ball([gx + cos(a) * r * 20, 47 + R() * 8, z + sin(a) * r * 14 + 3], 1.3, lit(0.5, 0.4, 0.2));
    }
  };
}

// 정자: a small wooden gazebo, eight posts on a low deck, a rail round the sides, an eight-sided roof
export function gazebo(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.granite, o);
    frustum([gx, 0, z], [gx, 2, z], 25, 25, masonry(2, 9, 0.3, 0.46));
    raw(P.wood, o);
    frustum([gx, 2, z], [gx, 3.6, z], 24, 24, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.34 + 0.4 * l + ((((wx - gx) * 0.5) % 1 + 1) % 1 < 0.14 ? -0.08 : 0), 0.05, 0.95));
    const post = lit(0.28, 0.5, 0.14);
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + PI / 8;
      pts.push([gx + cos(a) * 21, z + sin(a) * 21]);
    }
    for (const [x, zz] of pts) capsule3([x, 3.6, zz], [x, 30, zz], 1.1, post);
    // a rail between the posts, open at the front (toward the camera)
    for (let i = 0; i < 8; i++) {
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[(i + 1) % 8];
      if (z0 > z + 10 && z1 > z + 10) continue;
      capsule3([x0, 12, z0], [x1, 12, z1], 0.7, post);
      capsule3([x0, 6.5, z0], [x1, 6.5, z1], 0.5, post);
      for (let k = 1; k < 3; k++) {
        const u = k / 3;
        capsule3([x0 + (x1 - x0) * u, 3.6, z0 + (z1 - z0) * u], [x0 + (x1 - x0) * u, 12, z0 + (z1 - z0) * u], 0.45, post);
      }
    }
    // roof: an eave ring, the eight-sided cone, a finial
    const r = ord();
    raw(P.wood, r);
    frustum([gx, 29.4, z], [gx, 31, z], 24, 24, sh);
    raw(P.green, r);
    pyramid([gx, 37.4, z], 30, 7, 30, 8, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const a = ((atan2(wz - z, wx - gx) + PI) / TAU) * 8;
      const f = a - floor(a);
      return clamp(0.3 + 0.48 * l + 0.1 * max(0, up) + (f < 0.06 || f > 0.94 ? 0.12 : 0) + (abs(((hypot(wx - gx, wz - z) * 0.35) % 1) - 0.5) < 0.08 ? -0.06 : 0), 0.03, 0.97);
    }, rotY(PI / 8));
    raw(P.wood, r);
    ball([gx, 44.6, z], [2, 1.4, 2], sh);
    capsule3([gx, 45, z], [gx, 49, z], 0.5, sh);
    ball([gx, 49.6, z], 1, sh);
  };
}

// 빵 가판대: a wooden table with baskets of baguettes and round loaves, a painted sign on two posts
export function breadstand(P, D, gx, gy) {
  const R = rng(417);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.wood, o);
    const plank = (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.3 + 0.46 * l + ((((wx - gx) * 0.25) % 1 + 1) % 1 < 0.12 ? -0.1 : 0), 0.03, 0.97);
    box([gx, 12, z], [17, 1, 8], plank);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([gx + sx * 15, 5.5, z + sz * 6.5], [1, 5.5, 1], sh);
    box([gx, 5, z + 6.5], [15, 4.4, 0.5], plank);
    // baskets: wicker tubs, baguettes standing in the back two, round loaves heaped in front
    const b = ord();
    for (const [bx, bz, tall] of [[-9, -3, true], [9, -3, true], [0, 3.5, false]]) {
      raw(D.wicker, b);
      const wick = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.3 + 0.44 * l + (((floor(wy * 1.4) + floor(atan2(wz - z, wx - gx) * 9)) & 1) ? -0.07 : 0.03), 0.03, 0.97);
      frustum([gx + bx, 13, z + bz], [gx + bx, 17.5, z + bz], tall ? 4.4 : 6.4, tall ? 5 : 7, wick);
      raw(D.crust, b);
      if (tall) for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + R();
        const lean = 0.18 + R() * 0.12;
        const x0 = gx + bx + cos(a) * 2;
        const z0 = z + bz + sin(a) * 2;
        capsule3([x0, 15, z0], [x0 + cos(a) * lean * 12, 30 + R() * 4, z0 + sin(a) * lean * 10], 1.25, lit(0.34, 0.48, 0.2, 0.3, 8));
      }
      else for (let k = 0; k < 6; k++) ball([gx + bx + (k % 3 - 1) * 3.6 + (R() - 0.5), 18.8 + (k > 2 ? 1.6 : 0), z + bz + (k > 2 ? -1.6 : 1.6)], [2.4, 1.8, 2.2], lit(0.34, 0.48, 0.2, 0.3, 8));
    }
    // two loaves lying on the table at the ends
    for (const s of [-1, 1]) ball([gx + s * 14.5, 14.6, z + 4.5], [3.4, 2, 2.6], lit(0.34, 0.48, 0.2, 0.3, 8));
    // the sign: a cream board on two posts behind, a loaf painted on it
    const sg = ord();
    raw(P.wood, sg);
    for (const s of [-1, 1]) capsule3([gx + s * 13, 12, z - 8], [gx + s * 13, 40, z - 8], 0.8, sh);
    raw(D.paint, sg);
    box([gx, 37, z - 8], [14, 4.4, 0.6], lit(0.36, 0.44, 0.16));
    raw(D.crust, sg);
    ball([gx, 37, z - 7.2], [7, 2.4, 0.6], lit(0.4, 0.4, 0.2));
    raw(P.wood, sg);
    for (let k = -1; k <= 1; k++) capsule3([gx + k * 3 - 1, 36, z - 6.6], [gx + k * 3 + 1, 38.4, z - 6.6], 0.35, () => 0.2);
  };
}

// 꽃 양동이 가게: three wooden steps with tin buckets of flower bunches
export function flowerbuckets(P, D, gx, gy) {
  const R = rng(523);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.wood, o);
    const plank = (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.3 + 0.46 * l + ((((wx - gx) * 0.22) % 1 + 1) % 1 < 0.1 ? -0.1 : 0), 0.03, 0.97);
    // three low steps rising toward the back
    box([gx, 2, z + 7], [17, 2, 4], plank);
    box([gx, 4, z], [17, 4, 4], plank);
    box([gx, 6, z - 7], [17, 6, 4], plank);
    const cols = [P.red, P.yellow, D.rose, P.violet, P.white, D.orange, D.rose, P.yellow];
    let ci = 0;
    for (const [h, dz, xs] of [[4, 7, [-11, 0, 11]], [8, 0, [-5.5, 5.5]], [12, -7, [-11, 0, 11]]]) for (const dx of xs) {
      const bx = gx + dx;
      const bz = z + dz;
      const b = ord();
      raw(D.tin, b);
      frustum([bx, h, bz], [bx, h + 4.2, bz], 3, 3.7, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.44 * l + 0.4 * max(0, spec) ** 8 + (abs(wy - h - 3.4) < 0.4 ? -0.12 : 0), 0.03, 0.99));
      raw(P.leaf, b);
      for (let k = 0; k < 4; k++) ball([bx + (R() - 0.5) * 4, h + 5 + R() * 1.5, bz + (R() - 0.5) * 3], [2.2, 2, 2.2], leafSh);
      raw(cols[ci++ % cols.length], b);
      for (let k = 0; k < 8; k++) ball([bx + (R() - 0.5) * 6.4, h + 6.4 + R() * 2.6, bz + (R() - 0.3) * 4], 1.4, lit(0.42, 0.42, 0.2));
    }
  };
}

// 손 펌프: an old green cast-iron hand pump on a stone basin
export function handpump(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.granite, o);
    box([gx, 3.4, z + 2], [11, 3.4, 7.5], masonry(3, 7, 0.28, 0.46));
    box([gx, 7.2, z + 2], [11.6, 0.6, 8.1], lit(0.34, 0.44, 0.2));
    raw(P.water, o);
    box([gx, 7.4, z + 3.4], [9.4, 0.3, 5.4], (l) => clamp(0.5 + 0.2 * l, 0.2, 0.9));
    const p = ord();
    raw(P.green, p);
    const ir = (l, qx, qy, qz, nv, up, spec) => clamp(0.24 + 0.5 * l + 0.4 * max(0, spec) ** 10, 0.03, 0.99);
    const px = gx - 5;
    const pz = z - 1;
    frustum([px, 7, pz], [px, 10, pz], 4.4, 3.6, ir);
    frustum([px, 10, pz], [px, 24, pz], 3.4, 3, ir);
    for (const h of [11, 23]) ball([px, h, pz], [4, 1.3, 4], ir);
    ball([px, 26, pz], [3.8, 2.8, 3.8], ir);
    ball([px, 29.4, pz], 1.3, ir);
    // spout out to the right over the basin, the handle up to the left
    capsule3([px + 2, 20, pz], [px + 9, 18.6, pz + 1], 1.5, ir);
    capsule3([px + 9, 18.6, pz + 1], [px + 10, 16.4, pz + 1], 1.2, ir);
    capsule3([px - 2, 25, pz], [px - 12, 32, pz], 1, ir);
    ball([px - 12.4, 32.4, pz], 1.5, ir);
    // a drop just leaving the spout
    raw(P.water, p);
    ball([px + 10, 13, pz + 1], [0.9, 1.3, 0.9], () => 0.9);
  };
}

// 신문 가판대: a narrow cream booth with a red sign band and a slanted rack of papers in front
export function newsstand(P, D, gx, gy) {
  const R = rng(611);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.granite, o);
    box([gx, 1, z], [15, 1, 9], sh);
    raw(D.paint, o);
    box([gx, 15, z - 2], [13, 13, 6], lit(0.32, 0.46, 0.16));
    raw(P.iron, o);
    box([gx, 17, z + 4.1], [8.5, 3.6, 0.4], () => 0.12);
    raw(P.wood, o);
    box([gx, 13, z + 4.6], [9.4, 0.5, 1.2], sh);
    // red sign band and a flat roof with an overhang
    const r = ord();
    raw(P.red, r);
    box([gx, 30.5, z - 1], [14, 2.6, 7.2], lit(0.32, 0.46, 0.16));
    raw(P.white, r);
    for (let k = -2; k <= 2; k++) box([gx + k * 4.6, 30.5, z + 6.3], [1.4, 1.2, 0.3], () => 0.86);
    raw(P.iron, r);
    box([gx, 33.6, z - 1], [15, 0.6, 8.2], sh);
    // the rack: three slanted shelves of papers and magazines across the front
    const k = ord();
    raw(P.wood, k);
    for (const s of [-1, 1]) capsule3([gx + s * 12, 0, z + 9], [gx + s * 12, 11, z + 6], 0.6, sh);
    const papers = [P.white, P.yellow, P.red, P.white, D.navy, P.violet, P.white, D.teal, P.yellow];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
      raw(papers[(row * 4 + i + floor(R() * 2)) % papers.length], k);
      box([gx - 8.4 + i * 5.6, 2.6 + row * 3.6, z + 8.6 - row * 1], [2.4, 1.7, 0.4], lit(0.4, 0.4, 0.2), rotX(-0.35));
    }
  };
}

// 수하물 카트: a luggage trolley with a stack of suitcases
export function luggagecart(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    const ir = lit(0.26, 0.5, 0.14, 0.5, 10);
    box([gx, 3.6, z], [15, 0.6, 7.6], ir);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      capsule3([gx + sx * 12, 3, z + sz * 6.4], [gx + sx * 12, 1.8, z + sz * 6.4], 0.5, ir);
      ball([gx + sx * 12, 1.4, z + sz * 6.4], [1.4, 1.4, 0.8], () => 0.14);
    }
    // the handle frame at the back end
    for (const sz of [-1, 1]) capsule3([gx - 15, 4, z + sz * 6.4], [gx - 16.5, 22, z + sz * 6.4], 0.7, ir);
    capsule3([gx - 16.5, 22, z - 6.8], [gx - 16.5, 22, z + 6.8], 0.8, ir);
    // suitcases: a big brown one lying, a navy one on it, a small red one standing at the front
    const s = ord();
    const case_ = (mat, c, h, R) => {
      raw(mat, s);
      box(c, h, lit(0.3, 0.48, 0.16), R);
    };
    case_(P.wood, [gx - 1, 7.6, z], [11.5, 3.4, 6.6]);
    raw(P.iron, s);
    for (const dx of [-6, 4]) box([gx - 1 + dx, 7.6, z + 6.7], [0.7, 3.5, 0.2], () => 0.18);
    case_(D.navy, [gx - 2, 13.8, z - 0.5], [8.5, 2.8, 5.4], rotY(0.12));
    raw(P.iron, s);
    capsule3([gx - 4, 17, z - 0.5], [gx, 17, z - 0.5], 0.5, () => 0.2);
    case_(P.red, [gx + 11, 11, z + 1], [2.4, 6.6, 5], rotY(-0.1));
    raw(P.iron, s);
    capsule3([gx + 11, 18, z - 1], [gx + 11, 18, z + 3], 0.5, () => 0.2);
  };
}

// 공중전화 부스: a teal phone booth with glass panes, a cream sign band and a rounded top
export function phonebooth(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.granite, o);
    box([gx, 0.8, z], [9, 0.8, 9], sh);
    // glass on every side, the frame and glazing bars over it
    raw(D.pane, o);
    skin3((qx, qy, qz, wx, wy, wz) => {
      const u = abs(wz - z) > 6.2 ? wx - gx : wz - z;
      const fu = abs(u) > 5.2 || abs(u) < 0.5;
      const fy = wy < 6 || wy > 40 || abs(wy - 18) < 0.6 || abs(wy - 29) < 0.6;
      return fu || fy ? D.teal : -1;
    });
    box([gx, 23, z], [7, 21.4, 7], (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.44 * l + (wy > 6 && wy < 40 ? 0.08 + 0.3 * max(0, spec) ** 6 : 0), 0.03, 0.99));
    skin3(null);
    raw(D.teal, o);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([gx + sx * 7, 23, z + sz * 7], [1, 21.6, 1], lit(0.26, 0.5, 0.14));
    // the phone inside, seen through the front glass
    raw(P.iron, o);
    box([gx, 26, z - 5.6], [2, 3, 0.8], () => 0.16);
    // sign band, rounded roof, a small lamp on top
    const r = ord();
    raw(D.paint, r);
    box([gx, 46, z], [7.6, 1.8, 7.6], lit(0.36, 0.44, 0.16));
    raw(D.teal, r);
    box([gx, 48.4, z], [8, 0.7, 8], sh);
    ball([gx, 49, z], [7.6, 3.4, 7.6], lit(0.3, 0.48, 0.18));
    raw(D.paint, r);
    ball([gx, 53.2, z], [1.6, 1.4, 1.6], lit(0.44, 0.4, 0.2));
  };
}

// ---------- small decor (no rare): more to buy, every one adds pigeons ----------
const wood = lit(0.28, 0.5, 0.14);
const plankX = (gx, f = 0.25) => (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.3 + 0.46 * l + ((((wx - gx) * f) % 1 + 1) % 1 < 0.12 ? -0.1 : 0), 0.03, 0.97);
const metal = (l, qx, qy, qz, nv, up, spec) => clamp(0.26 + 0.5 * l + 0.4 * max(0, spec) ** 10, 0.03, 0.99);

// 꽃 화분: three terracotta pots of flowers, a tall one at the back
export function flowerpots(P, D, gx, gy) {
  const R = rng(311);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    for (const [dx, dz, r, h, col] of [[-4, -4, 5, 9, P.red], [6, -2, 4, 7, P.yellow], [-1, 5, 3.6, 6, D.rose]]) {
      const o = ord();
      raw(P.terra, o);
      const x = gx + dx;
      const zz = z + dz;
      frustum([x, 0, zz], [x, h, zz], r * 0.75, r, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.46 * l + (wy > h - 1.4 ? 0.1 : 0), 0.03, 0.97));
      frustum([x, h - 1.4, zz], [x, h, zz], r + 0.6, r + 0.6, lit(0.34, 0.44, 0.16));
      raw(P.leaf, o);
      for (let k = 0; k < 4; k++) ball([x + (R() - 0.5) * r, h + 2 + R() * 1.6, zz + (R() - 0.5) * r * 0.8], [r * 0.6, r * 0.5, r * 0.6], leafSh);
      raw(col, o);
      for (let k = 0; k < 6; k++) ball([x + (R() - 0.5) * r * 1.4, h + 3.6 + R() * 1.6, zz + (R() - 0.3) * r], 1.3, lit(0.42, 0.42, 0.2));
    }
  };
}

// 자전거 거치대: a row of three iron hoops with a red bicycle parked side-on in front
export function bikerack(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    const hz = z - 3;
    for (const dx of [-10, 0, 10]) {
      const x = gx + dx;
      for (const s of [-1, 1]) capsule3([x + s * 3.2, 0, hz], [x + s * 3.2, 7, hz], 0.65, metal);
      for (let k = 0; k < 6; k++) {
        const a0 = (k / 6) * PI;
        const a1 = ((k + 1) / 6) * PI;
        capsule3([x + cos(a0) * 3.2, 7 + sin(a0) * 3.2, hz], [x + cos(a1) * 3.2, 7 + sin(a1) * 3.2, hz], 0.65, metal);
      }
    }
    // the bicycle, side-on: wheels as rings of short segments, a red frame, seat and bars
    const b = ord();
    const bz = z + 2;
    const wr = 4.6;
    raw(P.iron, b);
    for (const wx of [gx - 7, gx + 7]) {
      for (let k = 0; k < 14; k++) {
        const a0 = (k / 14) * TAU;
        const a1 = ((k + 1) / 14) * TAU;
        capsule3([wx + cos(a0) * wr, wr + 0.4 + sin(a0) * wr, bz], [wx + cos(a1) * wr, wr + 0.4 + sin(a1) * wr, bz], 0.7, metal);
      }
      ball([wx, wr + 0.4, bz], 0.7, metal);
    }
    raw(P.red, b);
    const fr = lit(0.3, 0.48, 0.16, 0.4, 10);
    const h = wr + 0.4;
    capsule3([gx - 7, h, bz], [gx - 1, h, bz], 0.7, fr);
    capsule3([gx - 1, h, bz], [gx - 3, h + 6, bz], 0.7, fr);
    capsule3([gx - 7, h, bz], [gx - 3, h + 6, bz], 0.6, fr);
    capsule3([gx - 3, h + 6, bz], [gx + 5, h + 6.4, bz], 0.7, fr);
    capsule3([gx - 1, h, bz], [gx + 5, h + 6.4, bz], 0.7, fr);
    capsule3([gx + 5, h + 6.4, bz], [gx + 7, h, bz], 0.6, fr);
    raw(P.iron, b);
    capsule3([gx - 3, h + 6, bz], [gx - 3.6, h + 8, bz], 0.45, metal);
    ball([gx - 3.8, h + 8.4, bz], [2.2, 0.7, 1.1], () => 0.14);
    capsule3([gx + 5, h + 6.4, bz], [gx + 5.6, h + 9, bz], 0.45, metal);
    capsule3([gx + 5.6, h + 9, bz - 2.6], [gx + 5.6, h + 9, bz + 2.6], 0.5, metal);
  };
}

// 이정표: a wooden post on a stone foot with three painted arrow boards
export function signpost(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.granite, o);
    frustum([gx, 0, z], [gx, 2.4, z], 4.4, 3.6, masonry(2, 6, 0.3, 0.46));
    raw(P.wood, o);
    box([gx, 17, z], [1.3, 15, 1.3], wood);
    ball([gx, 32.6, z], [1.8, 1.2, 1.8], wood);
    const a = ord();
    for (const [h, ang, mat] of [[28, 0.35, D.paint], [23.5, -0.5, P.yellow], [19, 2.6, D.paint]]) {
      model([gx, h, z], rotY(ang));
      raw(mat, a);
      box([5.4, 0, 1.6], [5, 1.6, 0.45], lit(0.36, 0.44, 0.16));
      pyramid([11.2, 0, 1.6], 1.6, 1, 0.45, 4, lit(0.36, 0.44, 0.16), rotZ(-PI / 2));
      raw(P.iron, a);
      for (let k = 0; k < 3; k++) box([2.6 + k * 2.6, 0, 2.1], [0.8, 0.3, 0.1], () => 0.2);
      model();
    }
  };
}

// 우체통: a red postbox on a short leg, a rounded top and a dark slot
export function mailbox(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    box([gx, 3, z], [2, 3, 2], metal);
    box([gx, 0.5, z], [4, 0.5, 3.6], sh);
    raw(P.red, o);
    const red = lit(0.3, 0.48, 0.16, 0.35, 10);
    box([gx, 12.5, z], [5.6, 6.5, 4.4], red);
    model([gx, 19, z], rotX(PI / 2));
    frustum([0, -4.4, 0], [0, 4.4, 0], 5.6, 5.6, red);
    model();
    raw(P.iron, o);
    box([gx, 15.4, z + 4.5], [3.4, 0.5, 0.2], () => 0.08);
    raw(P.white, o);
    box([gx, 10.4, z + 4.5], [2.6, 1.6, 0.15], () => 0.82);
  };
}

// 피크닉 돗자리: a red-and-white checked rug with a wicker basket and two apples (walked over)
export function picnic(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.red, o);
    skin3((qx, qy, qz, wx, wy, wz) => (((floor((wx - gx) / 3.2) + floor((wz - z) / 3.2)) & 1) ? P.white : -1));
    box([gx, 0.25, z], [16, 0.25, 11], (l) => clamp(0.5 + 0.2 * l, 0.1, 0.9), rotY(0.12));
    skin3(null);
    const b = ord();
    raw(D.wicker, b);
    const wick = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.44 * l + ((floor(wy * 1.4) & 1) ? -0.06 : 0.03), 0.03, 0.97);
    box([gx + 6, 4, z - 3], [5, 3.6, 3.6], wick);
    box([gx + 6, 7.8, z - 3], [5.4, 0.5, 4], lit(0.34, 0.44, 0.2));
    model([gx + 6, 8, z - 3]);
    blob3([0, 0, 0], 6, (x, y, zz) => {
      const d = Math.hypot(Math.hypot(x, max(0, y)) - 4, zz);
      return (y < 0 ? 9 : d) - 0.5;
    }, lit(0.3, 0.46, 0.14), { steps: 20, ao: 0 });
    model();
    raw(D.apple, b);
    for (const [ax, az] of [[-5, 2], [-2.5, 4]]) ball([gx + ax, 1.8, z + az], 1.8, lit(0.36, 0.46, 0.2, 0.4, 10));
  };
}

// 모이통: a little roofed seed tray on a wooden post
export function birdfeeder(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.wood, o);
    box([gx, 11, z], [1.1, 11, 1.1], wood);
    box([gx, 22.6, z], [6, 0.6, 5], plankX(gx, 0.4));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3([gx + sx * 5, 23, z + sz * 4], [gx + sx * 5, 29, z + sz * 4], 0.45, wood);
    raw(D.hay, o);
    for (let k = 0; k < 10; k++) ball([gx + ((k * 37) % 9) - 4, 23.6, z + ((k * 23) % 7) - 3], [1, 0.6, 1], lit(0.4, 0.4, 0.2));
    const r = ord();
    raw(D.roof, r);
    for (const s of [-1, 1]) box([gx + s * 3.6, 31.4, z], [4.6, 0.5, 6], lit(0.3, 0.5, 0.16), rotZ(-s * 0.6));
    raw(P.wood, r);
    capsule3([gx, 34, z - 6], [gx, 34, z + 6], 0.6, wood);
  };
}

// 튤립 화단: a small oval bed in a wooden kerb, rows of red, yellow and pink tulips (walked round)
export function tulips(P, D, gx, gy) {
  const R = rng(271);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.wood, o);
    model([gx, 1.4, z]);
    blob3([0, 0, 0], 18, (x, y, zz) => sdTorus(x, y, zz * 1.6, 14, 1.4), lit(0.36, 0.48, 0.16), { steps: 30, ao: 0 });
    model();
    raw(P.terra, o);
    ball([gx, 0.6, z], [13, 1.8, 8.2], 0.3);
    const cols = [P.red, P.yellow, D.rose];
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
      const x = gx - 10 + i * 4 + (row & 1) * 2 + (R() - 0.5);
      const zz = z - 5 + row * 5;
      if (Math.hypot((x - gx) / 13, (zz - z) / 8) > 1) continue;
      raw(P.leaf, o);
      capsule3([x, 2, zz], [x, 7.4, zz], 0.4, leafSh);
      ball([x + 0.8, 4, zz], [0.6, 2.2, 0.8], leafSh);
      raw(cols[(row + i) % 3], o);
      ball([x, 8.6, zz], [1.8, 2.2, 1.8], lit(0.46, 0.42, 0.22));
    }
  };
}

// 나무 그루터기: a cut tree stump with rings on top and two red mushrooms at its foot
export function stump(P, D, gx, gy) {
  const k = 1.4;
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(D.bark, o);
    const bark = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.3 + 0.5 * l + (sin(atan2(wz - z, wx - gx) * 9) > 0.6 ? -0.1 : 0), 0.03, 0.95);
    frustum([gx, 0, z], [gx, 2.4 * k, z], 8.4 * k, 6.4 * k, bark);
    frustum([gx, 2 * k, z], [gx, 7.6 * k, z], 6.4 * k, 6 * k, bark);
    for (const a of [0.4, 2.4, 4.2]) capsule3([gx + cos(a) * 5 * k, 1.4 * k, z + sin(a) * 5 * k], [gx + cos(a) * 9.4 * k, 0.4 * k, z + sin(a) * 8 * k], 1.4 * k, bark);
    raw(P.wood, o);
    frustum([gx, 7.4 * k, z], [gx, 7.9 * k, z], 5.6 * k, 5.6 * k, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.6 + (sin(Math.hypot(wx - gx, wz - z) * 1.6) > 0.4 ? -0.14 : 0.04), 0.1, 0.95));
    const m = ord();
    for (const [dx, dz, s] of [[6.6, 4.6, 1], [8.6, 2, 0.75]]) {
      const x = gx + dx * k;
      const zz = z + dz * k;
      const q = s * k;
      raw(P.white, m);
      capsule3([x, 0, zz], [x, 2.6 * q, zz], 0.7 * q, lit(0.4, 0.4, 0.2));
      raw(D.mush, m);
      ball([x, 3 * q, zz], [2.2 * q, 1.4 * q, 2.2 * q], lit(0.34, 0.46, 0.2, 0.3, 8));
      raw(P.white, m);
      ball([x + 0.6 * q, 4 * q, zz + 0.8 * q], 0.5, () => 0.9);
    }
  };
}

// 곡식 자루: three burlap sacks leaning together, one open with grain heaped at the top
export function sacks(P, D, gx, gy) {
  const weave = (l, qx, qy, qz, nv, up, spec, wx, wy) =>
    clamp(0.3 + 0.46 * l + 0.12 * max(0, up) + (((floor(wx * 1.2) + floor(wy * 1.2)) & 1) ? 0.04 : -0.02) + (fbm2(wx * 0.3, wy * 0.3, 2) - 0.5) * 0.12, 0.04, 0.96);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    for (const [dx, dz, lean, open] of [[-6, -2, 0.18, false], [6, -3, -0.15, false], [0, 4, 0.04, true]]) {
      const o = ord();
      model([gx + dx, 0, z + dz], rotZ(lean));
      raw(D.burlap, o);
      ball([0, 6, 0], [6, 6.2, 5.2], weave);
      if (open) {
        frustum([0, 10, 0], [0, 12.6, 0], 4.6, 5.2, weave);
        raw(D.corn, o);
        ball([0, 12.8, 0], [4.6, 1.8, 4.2], lit(0.4, 0.42, 0.2));
      } else {
        ball([0, 11, 0], [4.2, 3.2, 3.8], weave);
        raw(D.rope, o);
        frustum([0, 13.4, 0], [0, 14.4, 0], 2.2, 2.2, lit(0.3, 0.44));
        raw(D.burlap, o);
        frustum([0, 14.4, 0], [0, 16.2, 0], 2, 3, weave);
      }
      model();
    }
    // a little spilled grain in front
    const g = ord();
    raw(D.corn, g);
    for (let k = 0; k < 7; k++) ball([gx - 3 + k * 1.3, 0.4, z + 9 + (k % 2)], [0.8, 0.4, 0.8], () => 0.7);
  };
}

// 나무통: two upright barrels with iron hoops, a third lying in front
export function barrels(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const stave = (cx, cz) => (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.3 + 0.46 * l + (sin(atan2(wz - cz, wx - cx) * 9) > 0.8 ? -0.1 : 0), 0.03, 0.97);
    const barrel = (o, cx, cy, cz, h, r) => {
      raw(P.wood, o);
      frustum([cx, cy, cz], [cx, cy + h / 2, cz], r * 0.86, r, stave(cx, cz));
      frustum([cx, cy + h / 2, cz], [cx, cy + h, cz], r, r * 0.86, stave(cx, cz));
      raw(P.iron, o);
      for (const f of [0.14, 0.86]) frustum([cx, cy + h * f - 0.6, cz], [cx, cy + h * f + 0.6, cz], r * 0.92 + 0.3, r * 0.92 + 0.3, metal);
      raw(P.wood, o);
      frustum([cx, cy + h - 0.1, cz], [cx, cy + h + 0.2, cz], r * 0.8, r * 0.8, lit(0.4, 0.4, 0.2));
    };
    barrel(ord(), gx - 5, 0, z - 3, 13, 5);
    barrel(ord(), gx + 5.5, 0, z - 4, 11, 4.4);
    // the lying one, rolled toward the camera
    const o = ord();
    model([gx + 1, 4.2, z + 5], rotZ(PI / 2));
    barrel(o, 0, -6, 0, 12, 4.2);
    model();
  };
}

// 바구니: stacked wicker baskets of apples, oranges and limes
export function baskets(P, D, gx, gy) {
  const R = rng(733);
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const wick = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.3 + 0.44 * l + (((floor(wy * 1.4) + floor(wx * 0.9 + wz * 0.9)) & 1) ? -0.06 : 0.03), 0.03, 0.97);
    for (const [dx, dy, dz, r, fruit] of [[-5.5, 0, -2, 5, D.apple], [5.5, 0, -2, 5, D.orange], [0, 0, 5, 4.6, D.lime], [-0.5, 6, -2.5, 4.4, D.apple]]) {
      const o = ord();
      raw(D.wicker, o);
      frustum([gx + dx, dy, z + dz], [gx + dx, dy + 5.4, z + dz], r * 0.8, r, wick);
      raw(fruit, o);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU + R();
        ball([gx + dx + cos(a) * r * 0.5, dy + 6.2 + R() * 0.8, z + dz + sin(a) * r * 0.45], 1.7, lit(0.36, 0.46, 0.2, 0.4, 10));
      }
      ball([gx + dx, dy + 7.4, z + dz], 1.7, lit(0.36, 0.46, 0.2, 0.4, 10));
    }
  };
}

// 저울: an old balance scale on a wooden stand, a pan of apples against a brass weight
export function scale(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.wood, o);
    box([gx, 7, z], [8, 1, 5], plankX(gx));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([gx + sx * 7, 3, z + sz * 4], [0.8, 3, 0.8], sh);
    raw(P.bronze, o);
    const br = lit(0.3, 0.48, 0.16, 0.6, 12);
    frustum([gx, 8, z], [gx, 9.2, z], 2.6, 2.2, br);
    capsule3([gx, 9, z], [gx, 22, z], 0.8, br);
    ball([gx, 22.6, z], 1.4, br);
    capsule3([gx - 8, 21.4, z], [gx + 8, 22.4, z], 0.6, br);
    const p = ord();
    for (const [sx, y, load] of [[-8, 13.4, D.apple], [8, 14.6, null]]) {
      raw(P.bronze, p);
      for (const s of [-1, 1]) capsule3([gx + sx, 21.6, z], [gx + sx + s * 3, y + 0.6, z], 0.25, () => 0.5);
      frustum([gx + sx, y - 0.8, z], [gx + sx, y + 0.4, z], 2, 3.4, br);
      if (load) {
        raw(load, p);
        for (const [ax, az] of [[-1, 0], [1.2, 0.4], [0, 1.4]]) ball([gx + sx + ax, y + 1.6, z + az], 1.5, lit(0.36, 0.46, 0.2, 0.4, 10));
      } else {
        raw(P.iron, p);
        frustum([gx + sx, y + 0.4, z], [gx + sx, y + 2.6, z], 1.4, 1.1, metal);
      }
    }
  };
}

// 시간표판: a navy timetable board on two posts, a yellow header and rows of white lines
export function timetable(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    for (const s of [-1, 1]) {
      capsule3([gx + s * 8, 0, z], [gx + s * 8, 28, z], 0.8, metal);
      box([gx + s * 8, 0.4, z], [2, 0.4, 2], sh);
    }
    raw(D.navy, o);
    skin3((qx, qy, qz, wx, wy, wz) => {
      if (wz < z + 0.6) return -1;
      if (wy > 24) return P.yellow;
      const r = (wy - 11) / 2.6;
      if (wy > 11 && wy < 23 && r - floor(r) < 0.34 && abs(wx - gx) < 6) return (abs(wx - gx + 1) < 1.2 ? -1 : P.white);
      return -1;
    });
    box([gx, 19, z], [7.4, 8, 0.8], lit(0.3, 0.46, 0.16));
    skin3(null);
    raw(P.iron, o);
    box([gx, 27.6, z], [7.8, 0.6, 1], metal);
  };
}

// 여행 가방: a stack of suitcases, a big brown one lying, a green one on it, a small red one standing
export function suitcases(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const s = ord();
    const cs = lit(0.3, 0.48, 0.16);
    raw(P.wood, s);
    box([gx - 1, 3, z], [8, 3, 5], cs);
    raw(P.iron, s);
    for (const dx of [-5, 3]) box([gx - 1 + dx, 3, z + 5.05], [0.6, 3.1, 0.15], () => 0.18);
    raw(D.teal, s);
    box([gx - 2, 8.2, z - 0.4], [6, 2.2, 4], cs, rotY(0.18));
    raw(P.iron, s);
    capsule3([gx - 4, 10.8, z - 0.4], [gx, 10.8, z - 0.4], 0.45, () => 0.2);
    raw(P.red, s);
    box([gx + 9.4, 5, z + 1.4], [2, 5, 3.6], cs, rotY(-0.2));
    raw(P.iron, s);
    capsule3([gx + 9.4, 10.6, z], [gx + 9.4, 10.6, z + 2.8], 0.45, () => 0.2);
    raw(P.white, s);
    box([gx + 9.4, 6, z + 5.05], [1.2, 0.9, 0.12], () => 0.85, rotY(-0.2));
  };
}

// 커피 수레: a small brown cart with a striped canopy, a coffee machine and cups, one big wheel
export function coffeecart(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    model([gx - 6, 4.6, z + 6.6], rotX(PI / 2));
    blob3([0, 0, 0], 6, (x, y, zz) => sdTorus(x, y, zz, 4, 0.8), metal, { steps: 20, ao: 0 });
    model();
    raw(D.crust, o);
    box([gx, 11, z], [10, 5, 5.6], plankX(gx, 0.3));
    raw(D.paint, o);
    box([gx, 16.4, z], [10.6, 0.5, 6.2], lit(0.36, 0.44, 0.16));
    raw(P.iron, o);
    for (const s of [-1, 1]) capsule3([gx + 10.6, 9, z + s * 4], [gx + 15, 12, z + s * 4], 0.5, metal);
    box([gx - 10, 4, z], [0.8, 4, 4], metal);
    // the machine and cups on top
    const m = ord();
    raw(D.tin, m);
    box([gx - 4, 20.4, z - 1.6], [3, 4, 2.6], lit(0.3, 0.48, 0.16, 0.5, 12));
    raw(P.white, m);
    for (const dx of [2, 5, 8]) frustum([gx + dx, 17, z + 2], [gx + dx, 19.6, z + 2], 0.9, 1.2, lit(0.44, 0.4, 0.2));
    // striped canopy on two posts
    const c = ord();
    raw(P.iron, c);
    for (const s of [-1, 1]) capsule3([gx + s * 9, 17, z - 5], [gx + s * 9, 31, z - 5], 0.5, metal);
    raw(D.paint, c);
    skin3((qx, qy, qz, wx) => ((((wx - gx) / 3.4 + 20) | 0) & 1 ? P.red : -1));
    box([gx, 31.6, z - 1.6], [11.4, 0.6, 5.6], lit(0.34, 0.46, 0.16), rotX(0.32));
    skin3(null);
  };
}

// 노선도: a standing board with a white map and three coloured lines with stops
export function routemap(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(P.iron, o);
    for (const s of [-1, 1]) {
      capsule3([gx + s * 7.6, 0, z], [gx + s * 7.6, 26, z], 0.8, metal);
      box([gx + s * 7.6, 0.4, z], [2, 0.4, 2], sh);
    }
    raw(D.paint, o);
    const fz = z + 0.6;
    skin3((qx, qy, qz, wx, wy, wz) => {
      if (wz < fz) return -1;
      const u = wx - gx;
      if (abs(wy - (19 + u * 0.35)) < 0.7) return P.red;
      if (abs(wy - 15.4) < 0.7 && u > -5.5) return D.teal;
      if (abs(u - (1 - (wy - 14) * 0.5)) < 0.7 && wy > 11 && wy < 23) return P.yellow;
      if (wy > 23.6) return D.navy;
      return -1;
    });
    box([gx, 17.4, z], [6.8, 7.4, 0.8], lit(0.36, 0.44, 0.16));
    skin3(null);
    raw(P.white, o);
    for (const [u, y] of [[-4, 17.6], [3, 20], [-2, 15.4], [4, 15.4], [1, 18.5]]) ball([gx + u, y, fz + 0.4], [0.9, 0.9, 0.3], () => 0.95);
  };
}

// id → { make, block (rx, ry), animated }
export const DECOR_ART = {
  dovecote: { make: dovecote, block: [9, 5] },
  birdbath: { make: birdbath, block: [11, 6] },
  flowerbed: { make: flowerbed, block: [26, 14] },
  rosearch: { make: rosearch, block: [4, 3], noBlock: true },
  henhouse: { make: henhouse, block: [28, 11] },
  fruitcart: { make: fruitcart, block: [30, 11] },
  streetclock: { make: streetclock, block: [8, 5] },
  smallfountain: { make: smallfountain, block: [28, 15], anim: { period: 1, frames: 6 } },
  popcorncart: { make: popcorncart, block: [16, 8] },
  wishingwell: { make: wishingwell, block: [15, 8] },
  cherrytree: { make: cherrytree, block: [8, 5] },
  gazebo: { make: gazebo, block: [27, 14] },
  breadstand: { make: breadstand, block: [19, 9] },
  flowerbuckets: { make: flowerbuckets, block: [18, 10] },
  handpump: { make: handpump, block: [12, 8] },
  newsstand: { make: newsstand, block: [16, 9] },
  luggagecart: { make: luggagecart, block: [18, 8] },
  phonebooth: { make: phonebooth, block: [9, 6] },
  flowerpots: { make: flowerpots, block: [11, 6] },
  bikerack: { make: bikerack, block: [14, 5] },
  signpost: { make: signpost, block: [4, 3] },
  mailbox: { make: mailbox, block: [5, 4] },
  picnic: { make: picnic, block: [4, 3], noBlock: true },
  birdfeeder: { make: birdfeeder, block: [4, 3] },
  tulips: { make: tulips, block: [4, 3], noBlock: true },
  stump: { make: stump, block: [11, 6] },
  sacks: { make: sacks, block: [12, 6] },
  barrels: { make: barrels, block: [11, 7] },
  baskets: { make: baskets, block: [11, 7] },
  scale: { make: scale, block: [9, 5] },
  timetable: { make: timetable, block: [9, 3] },
  suitcases: { make: suitcases, block: [11, 6] },
  coffeecart: { make: coffeecart, block: [12, 7] },
  routemap: { make: routemap, block: [9, 3] },
  // maps 5–8: each map's decor in its own file (same shape: { make, block, noBlock?, anim? })
  ...BEACH_DECOR,
  ...WINTER_DECOR,
  ...FUNFAIR_DECOR,
  ...NIGHTMARKET_DECOR,
  ...AVIARY_DECOR,
};

// one decor at (x, y) (core-local game coordinates); D: decorMats(api), made once per bake
export function addDecor(api, D, id, x, y) {
  const a = DECOR_ART[id];
  if (!a) return;
  // an arch over a bench: the bench's block holds; pigeons walk under the arch
  const opts = a.noBlock ? { noBlock: true, decor: id } : { block: { x, y: y - 1, rx: a.block[0], ry: a.block[1] }, decor: id };
  if (a.anim) opts.anim = { ...a.anim, make: (tt) => a.make(api.P, D, x, y, tt) };
  api.add(x, y, a.make(api.P, D, x, y, 0), opts);
}
