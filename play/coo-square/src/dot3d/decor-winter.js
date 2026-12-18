// Winter park decor (광장 가꾸기): id → { make(P, D, gx, gy, t), block: [rx, ry], noBlock?, anim? },
// as DECOR_ART in decor3d.js. Rare-linked: snowman, holiday tree, cocoa stand, igloo; small: sled,
// snowballs, skis, snow shovel. Props in the map style: (ord) => draws, G(gameX, gameY, h).
import { raw, clamp, MATS } from './core.js';
import { ball, frustum, capsule3, box, pyramid, model, rotY, rotX, rotZ } from './core3d.js';
import { G, M } from './view.js';
import { hash2, fbm2, rng, lit } from './kit.js';

const { floor, max, abs, sin, cos, PI, atan2 } = Math;
const TAU = PI * 2;
const sh = lit(0.28, 0.48, 0.14);
const gloss = lit(0.26, 0.5, 0.14, 0.5, 10);
const snowSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.42 + 0.4 * l + 0.16 * max(0, up) + (fbm2(wx * 0.4, wz * 0.4 + wy * 0.3, 2) - 0.5) * 0.1, 0.06, 0.98);

// winter materials the decor needs beyond the shared ones: made once per bake (a new bake resets
// the material list, so the cache checks its first entry is still the one it made)
let cache = null;
function W() {
  if (cache && MATS[cache.snow] === cache.ref) return cache;
  const snow = M('34405e 475676 5d6e90 7688aa 90a2c0 aabcd4 c4d4e4 dce6f0 f0f5fa fdfeff', '242c44', 0.22, 0.08);
  cache = {
    snow,
    ref: MATS[snow],
    spruce: M('0c1a1a 112624 18332e 21423a 2c5446 3a6852 4e7e60 6a9672', '081211', 0.2, 0.1),
    coal: M('08080c 101016 1a1a22 262632 383846 545466', '040406', 0.1, 0.1),
    cocoa: M('1e0e0a 32180e 4a2414 643420 7e4630 9a5c40', '140806', 0.16, 0.1),
  };
  return cache;
}

// 눈사람: three snowballs, a black top hat with a red band, coal eyes and buttons, a carrot
// nose, a knitted red scarf with a hanging end, twig arms (one waving), a broom leaning on it
function snowman(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.snow, o);
    ball(G(gx, gy, 1), [15, 2.4, 11], snowSh);
    ball(G(gx, gy, 11), [13, 11.5, 12.5], snowSh);
    ball(G(gx, gy, 28), [9.6, 8.8, 9.4], snowSh);
    ball(G(gx, gy, 41.5), [7, 6.6, 7], snowSh);
    const f = ord();
    raw(X.coal, f);
    for (const dx of [-2.6, 2.6]) ball([gx + dx, 43.6, z + 6], [1.1, 1.2, 0.8], gloss);
    for (const h of [24, 29, 34]) ball([gx, h, z + 9.2 - abs(h - 29) * 0.25], 1.3, gloss);
    for (let k = -2; k <= 2; k++) ball([gx + k * 1.5, 38.8 + abs(k) * 0.5, z + 6.4], 0.6, gloss);
    // top hat with a red band
    frustum([gx, 47.2, z], [gx, 48.4, z], 8.6, 8.6, gloss);
    frustum([gx, 48.4, z], [gx, 58, z], 5.6, 5.8, gloss);
    raw(P.red, f);
    frustum([gx, 49, z], [gx, 51, z], 5.9, 5.9, sh);
    raw(D.orange, f);
    capsule3([gx, 41.6, z + 6.2], [gx + 1.6, 40.6, z + 13], 1.1, sh);
    // red knitted scarf: a ring and one end hanging down the front
    raw(P.red, f);
    ball([gx, 35.4, z], [8.6, 2.2, 8.4], (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.32 + 0.48 * l + (sin(wx * 2.5) > 0.6 ? -0.08 : 0), 0.03, 0.97));
    box([gx + 4.4, 29.6, z + 7.6], [1.9, 5.6, 0.7], (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.46 * l + (floor(wy) % 3 === 0 ? -0.12 : 0), 0.03, 0.97), rotZ(-0.22));
    // twig arms: one out to the side, one raised and waving
    raw(D.bark, f);
    capsule3([gx - 8.6, 30, z], [gx - 20, 36, z + 1], 0.75, sh);
    capsule3([gx - 16, 34, z + 0.6], [gx - 18, 39, z + 0.6], 0.5, sh);
    capsule3([gx + 8.6, 30, z], [gx + 18, 42, z - 1], 0.75, sh);
    capsule3([gx + 16, 39.4, z - 0.8], [gx + 21, 41, z - 0.8], 0.5, sh);
    // a broom leaning on its side
    raw(P.wood, f);
    capsule3([gx + 12, 1, z + 6], [gx + 17, 30, z + 2], 0.7, sh);
    raw(D.hay, f);
    frustum([gx + 11.6, 0.5, z + 6.2], [gx + 12.6, 7, z + 5.6], 3.6, 1.2, (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.32 + 0.46 * l + (sin(wx * 4) > 0.5 ? -0.1 : 0), 0.03, 0.97));
  };
}

// 장식 트리: a tall spruce with snow on each tier, coloured baubles, a garland of lights, a gold
// star on top and two wrapped presents at its foot
function xmastree(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    const R = rng(613);
    const z = G(gx, gy)[2];
    raw(D.bark, ord());
    frustum(G(gx, gy, 0), G(gx, gy, 9), 3, 2.4, sh);
    const t = ord();
    const tiers = 6;
    for (let k = 0; k < tiers; k++) {
      raw(X.spruce, t);
      pyramid(G(gx, gy, 13 + k * 9), 18 - k * 2.7, 9, 14 - k * 2.1, 9, lit(0.24, 0.5, 0.14));
      raw(X.snow, t);
      pyramid(G(gx, gy, 15.6 + k * 9), 14 - k * 2.3, 5.4, 11 - k * 1.8, 9, snowSh);
    }
    // baubles on the tiers' rims, in front and to the sides
    const cols = [P.red, P.yellow, D.teal, P.violet, P.red, P.white];
    for (let k = 0; k < tiers - 1; k++) {
      const rr = 17 - k * 2.7;
      const n = 6 - floor(k / 2);
      for (let i = 0; i < n; i++) {
        const a = PI * 0.12 + (i / n) * PI * 0.92 + R() * 0.2;
        raw(cols[(i + k) % cols.length], t);
        ball([gx + cos(a) * rr * 0.86, 5.6 + k * 9, z + sin(a) * rr * 0.68], 1.7, gloss);
      }
    }
    // a garland of tiny warm lights spiralling down
    raw(P.glass, t);
    for (let i = 0; i < 26; i++) {
      const u = i / 26;
      const a = PI * 0.15 + u * TAU * 1.3;
      if (sin(a) < -0.1) continue;
      const h = 58 - u * 50;
      const rr = (h - 4) > 0 ? 3 + (58 - h) * 0.27 : 3;
      ball([gx + cos(a) * rr, h, z + sin(a) * rr * 0.8], 0.9, () => 0.96);
    }
    // the star: two crossed flat points
    const s = ord();
    raw(P.yellow, s);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - PI / 2;
      capsule3([gx, 67, z + 1], [gx + cos(a) * 5, 67 - sin(a) * 5, z + 1], 1.1, () => 0.95);
    }
    ball([gx, 67, z + 1], 1.8, () => 0.98);
    // presents at the foot
    const g = ord();
    raw(P.red, g);
    box([gx - 11, 3, z + 10], [4, 3, 3.4], lit(0.32, 0.46, 0.16), rotY(0.3));
    raw(D.teal, g);
    box([gx + 10, 2.6, z + 11], [3.4, 2.6, 3], lit(0.32, 0.46, 0.16), rotY(-0.4));
    raw(P.yellow, g);
    box([gx - 11, 3, z + 10], [4.3, 3.3, 0.7], sh, rotY(0.3));
    box([gx + 10, 2.6, z + 11], [0.7, 2.9, 3.3], sh, rotY(-0.4));
  };
}

// 코코아 가판대: a little wooden stall with a striped roof under snow, a steaming copper pot of
// cocoa, white mugs on the counter, a cocoa-mug sign on top
function cocoastand(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    const z = G(gx, gy)[2];
    const o = ord();
    raw(P.wood, o);
    const plank = (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.3 + 0.46 * l + ((((wx - gx) * 0.25) % 1 + 1) % 1 < 0.12 ? -0.1 : 0), 0.03, 0.97);
    // the booth: a counter box, posts, a back wall
    box([gx, 7, z + 2], [17, 7, 6], plank);
    box([gx, 14.6, z + 3], [18.4, 0.8, 7.6], sh);
    box([gx, 20, z - 5], [17, 13, 1.2], plank);
    for (const s of [-1, 1]) box([gx + s * 16.6, 20, z + 7], [0.9, 13, 0.9], sh);
    // red and white striped awning sloping to the front, snow on top
    const r = ord();
    raw(P.red, r);
    const stripe = (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.32 + 0.46 * l + 0.1 * max(0, up), 0.03, 0.97);
    for (let k = -4; k <= 4; k++) {
      raw(k & 1 ? P.white : P.red, r);
      box([gx + k * 4.1, 34.6, z + 2], [2.05, 0.8, 10], stripe, rotX(0.32));
    }
    raw(X.snow, r);
    ball([gx, 37.2, z + 1], [19, 2.4, 9.6], snowSh, rotX(0.32));
    // front valance scallops
    for (let k = -4; k <= 4; k++) {
      raw(k & 1 ? P.white : P.red, r);
      ball([gx + k * 4.1, 30.6, z + 11.8], [2, 1.6, 0.6], stripe);
    }
    // the pot of cocoa with steam, mugs on the counter
    const p = ord();
    raw(D.orange, p);
    frustum([gx - 8, 15.4, z + 3], [gx - 8, 21, z + 3], 4.6, 4.8, gloss);
    raw(X.cocoa, p);
    frustum([gx - 8, 21, z + 3], [gx - 8, 21.5, z + 3], 4.2, 4.2, 0.6);
    raw(P.white, p);
    for (const [mx, mz] of [[0, 6], [4.6, 5], [9, 6.4], [13, 4.8]]) {
      frustum([gx + mx, 15.4, z + mz], [gx + mx, 19.4, z + mz], 1.7, 1.8, sh);
      capsule3([gx + mx + 1.9, 18.6, z + mz], [gx + mx + 2.3, 16.6, z + mz], 0.5, sh);
    }
    raw(X.cocoa, p);
    for (const [mx, mz] of [[0, 6], [4.6, 5], [9, 6.4], [13, 4.8]]) ball([gx + mx, 19.4, z + mz], [1.4, 0.3, 1.4], 0.6);
    raw(X.snow, p);
    for (let k = 0; k < 4; k++) ball([gx - 9 + k * 1.2, 25 + k * 3.2, z + 3 - k * 0.4], [2.6 - k * 0.3, 2, 2.6 - k * 0.3], () => 0.9);
    // sign on top: a round board with a mug
    const sg = ord();
    raw(P.wood, sg);
    capsule3([gx, 38, z], [gx, 44, z], 0.7, sh);
    raw(D.paint, sg);
    frustum([gx, 47.5, z - 0.5], [gx, 47.5, z + 0.5], 6, 6, sh);
    raw(X.cocoa, sg);
    box([gx - 0.6, 47.2, z + 1.2], [2.4, 2.8, 0.4], () => 0.4);
    capsule3([gx + 2.2, 48.6, z + 1.2], [gx + 2.2, 46, z + 1.2], 0.6, () => 0.4);
  };
}

// 이글루: a dome of snow blocks (staggered courses), an entrance tunnel with a dark doorway,
// drifts around the base
function igloo(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    const z = G(gx, gy)[2];
    const blocks = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      // courses by height; joints along each course offset by row
      const row = floor(wy / 4.2);
      const a = atan2(wz - z, wx - gx);
      const n = max(4, floor(14 * cos((min1(wy / 26) * PI) / 2)));
      const u = ((a / TAU) * n + (row & 1) * 0.5) % 1;
      let s = 0.44 + 0.38 * l + 0.14 * max(0, up);
      if (wy - row * 4.2 < 0.55) s -= 0.16;
      else if (abs(u) < 0.06 || abs(u) > 0.94) s -= 0.12;
      s += (hash2(row, floor((a / TAU) * n + (row & 1) * 0.5)) - 0.5) * 0.06;
      return clamp(s, 0.06, 0.98);
    };
    const o = ord();
    raw(X.snow, o);
    ball(G(gx, gy, 0), [24, 26, 22], blocks);
    // entrance tunnel toward the camera (half cylinder) with a dark doorway
    model([gx + 3, 0, z + 22], rotX(PI / 2));
    frustum([0, -10, 0], [0, 8, 0], 11, 11, blocks);
    model();
    raw(X.coal, o);
    model([gx + 3, 0, z + 32.3], rotX(PI / 2));
    frustum([0, -0.4, 0], [0, 0.4, 0], 7.4, 7.4, () => 0.12);
    model();
    raw(X.snow, o);
    // drifts around the base and a little ridge on the tunnel
    const R = rng(301);
    for (let k = 0; k < 7; k++) {
      const a = PI * 0.1 + (k / 6) * PI * 0.8 + (R() - 0.5) * 0.3;
      if (abs(a - PI / 2) < 0.6) continue;
      ball([gx + cos(a) * 23, 1, z + sin(a) * 20], [7 + R() * 3, 3 + R() * 1.6, 5], snowSh);
    }
    // a pair of fish on a little rack by the door (a hint of life)
    raw(P.wood, ord());
    for (const s of [-1, 1]) capsule3([gx + 21 + s * 3, 0, z + 24], [gx + 21 + s * 3, 12, z + 24], 0.55, sh);
    capsule3([gx + 17.4, 11.6, z + 24], [gx + 24.6, 11.6, z + 24], 0.5, sh);
    raw(P.white, ord());
    for (const dx of [19.4, 22.6]) ball([gx + dx, 8.4, z + 24.4], [1, 2.8, 0.6], gloss);
  };
}
const min1 = (v) => (v > 1 ? 1 : v < 0 ? 0 : v);

// 썰매: a red wooden sled with curled runners, slatted seat, a pull rope lying in the snow
function sledge(P, D, gx, gy) {
  return (ord) => {
    const c = G(gx, gy, 0);
    model([c[0], 0, c[2]], rotY(0.45));
    const o = ord();
    raw(P.red, o);
    for (const s of [-1, 1]) {
      capsule3([-15, 1, s * 6.6], [13, 1, s * 6.6], 0.9, gloss);
      capsule3([13, 1, s * 6.6], [17.4, 5, s * 6.6], 0.9, gloss);
      capsule3([17.4, 5, s * 6.6], [15, 7.6, s * 6.6], 0.9, gloss);
      for (const x of [-10, 6]) capsule3([x, 1, s * 6.6], [x, 6.4, s * 6], 0.7, gloss);
    }
    raw(P.wood, o);
    for (let k = -2; k <= 2; k++) box([-1.6, 6.8, k * 2.7], [12.4, 0.7, 1.15], sh);
    capsule3([15, 7.6, -6.6], [15, 7.6, 6.6], 0.6, sh);
    // a rope from the front to the snow
    raw(D.hay, o);
    capsule3([15, 7.6, 0], [22, 1, 3], 0.5, sh);
    capsule3([22, 1, 3], [28, 0.6, -1], 0.5, sh);
    model();
  };
}

// 눈뭉치: a stacked pyramid of snowballs on a little heap
function snowballs(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    raw(X.snow, ord());
    ball(G(gx, gy, 0.5), [18, 2.8, 11], snowSh);
    const pts = [[-10.5, 0, 5], [0, 0.5, 5], [10.5, 0, 5], [-5.2, -3.6, 5], [5.2, -3.6, 5], [-5.2, 1.2, 14], [5.2, 1.2, 14], [0, -2.4, 14], [0, -0.6, 22.5]];
    for (const [dx, dy, h] of pts) ball(G(gx + dx, gy + dy, h), 5.4, snowSh);
  };
}

// 스키: a red and a yellow pair of skis with poles, stuck upright in a snow mound
function skis(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    const z = G(gx, gy)[2];
    const o = ord();
    for (const [dx, col, lean] of [[-7, P.red, -0.14], [-3, P.red, -0.05], [3, P.yellow, 0.05], [7, P.yellow, 0.14]]) {
      raw(col, o);
      const top = [gx + dx + lean * 44, 44, z - 1];
      box([(gx + dx + top[0]) / 2, 22, z], [2.1, 22.5, 0.6], gloss, rotZ(-lean));
      // curled tips
      capsule3(top, [top[0] + 0.4, top[1] + 3, z + 2], 2, gloss);
    }
    raw(P.iron, o);
    for (const [dx, lean] of [[-12, -0.3], [12, 0.32]]) {
      capsule3([gx + dx * 0.6, 0, z + 2], [gx + dx + lean * 4, 36, z + 2], 0.6, gloss);
      raw(P.white, o);
      frustum([gx + dx * 0.6 + lean * 2, 6, z + 2], [gx + dx * 0.6 + lean * 2, 6.6, z + 2], 2.4, 2.4, sh);
      raw(P.iron, o);
    }
    raw(X.snow, ord());
    ball(G(gx, gy, 0.5), [15, 6, 9], snowSh);
  };
}

// 눈삽: a red snow shovel stuck in a heap of shovelled snow
function snowshovel(P, D, gx, gy) {
  const X = W();
  return (ord) => {
    const z = G(gx, gy)[2];
    const o = ord();
    raw(P.wood, o);
    capsule3([gx - 2, 10, z], [gx + 8, 40, z - 2], 1.1, sh);
    // a D handle on top
    raw(P.iron, o);
    capsule3([gx + 8, 40, z - 2], [gx + 11, 45, z - 2.4], 0.75, gloss);
    capsule3([gx + 5, 44, z - 2], [gx + 11, 45, z - 2.4], 0.75, gloss);
    // the blade, tilted into the heap
    raw(P.red, o);
    box([gx - 4, 9, z + 1.4], [7.4, 7, 0.6], gloss, rotZ(0.3));
    box([gx - 4, 2.8, z + 2.8], [7.4, 0.6, 1.6], gloss, rotZ(0.3));
    raw(X.snow, ord());
    ball(G(gx, gy, 0.5), [14, 6.4, 9], snowSh);
    ball(G(gx - 6, gy + 1, 4.6), [6, 4, 5], snowSh);
    ball(G(gx + 6, gy - 1, 3.4), [5, 3.6, 4.6], snowSh);
  };
}

export const WINTER_DECOR = {
  snowman: { make: snowman, block: [13, 7] },
  xmastree: { make: xmastree, block: [15, 8] },
  cocoastand: { make: cocoastand, block: [19, 9] },
  igloo: { make: igloo, block: [25, 13] },
  sledge: { make: sledge, block: [14, 6] },
  snowballs: { make: snowballs, block: [15, 7] },
  skis: { make: skis, block: [12, 6] },
  snowshovel: { make: snowshovel, block: [11, 6] },
};
