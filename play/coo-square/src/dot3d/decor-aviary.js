// Aviary decor (새장 꾸미기, 하늘 정원): id → { make(P, D, gx, gy, t), block: [rx, ry], noBlock?, anim? },
// as DECOR_ART in decor3d.js. Twenty-six pieces, cheap → dear: flowerhill, tieredbath, starlamps,
// cloudswing, windmill, rainbowarch, skyfountain, skygazebo, goldstatue, waterfall, skybridge,
// hotairballoon, crystaltree, belltower, moongate, observatory, phoenixnest, skylighthouse,
// goldenloft, carousel, greenhouse, skywhale, stargarden, skytrain, airship, skycastle; the later
// ones are bigger and more worked. Props in the map style: (ord) => draws,
// G(gameX, gameY, h). Glows (lamps, crystals, the nest's fire) go to AVIARY_GLOWS, which the
// aviary map stamps after lighting (animated pieces have none: their frames are lit alone).
import { raw, clamp, MATS } from './core.js';
import { ball, frustum, capsule3, box, pyramid, model, rotY, rotX, rotZ, blob3, sdTorus, smin, sdEll, skin3, card3, liftNow, xformNow } from './core3d.js';
import { G, M } from './view.js';
import { hash2, fbm2, rng, lit, masonry } from './kit.js';

const { floor, max, min, abs, sin, cos, PI, atan2, hypot, sqrt } = Math;
const TAU = PI * 2;
export const AVIARY_GLOWS = [];
const sh = lit(0.28, 0.48, 0.14);
const gloss = lit(0.26, 0.5, 0.14, 0.5, 10);
const goldSh = lit(0.3, 0.46, 0.16, 0.7, 9);
const crySh = lit(0.42, 0.36, 0.2, 0.9, 14);
const softSh = lit(0.34, 0.44, 0.18);
const leafSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + 0.5 * l + 0.14 * max(0, up) + (fbm2(wx * 0.5 + wy * 0.3, wz * 0.5, 2) - 0.5) * 0.36, 0.04, 0.96);
const cloudSh = (l, qx, qy, qz, nv, up) => clamp(0.5 + 0.3 * l + 0.2 * max(0, up), 0.22, 0.99);
const fluted = (n = 10) => (l, qx, qy, qz) => clamp(0.34 + 0.44 * l + (sin(atan2(qz, qx) * n) > 0.5 ? 0.08 : 0), 0.06, 0.97);
const stoneSh = masonry(4, 9, 0.3, 0.46);
// a piece on a raised island (maps' opts.lift) glows where it is drawn, lifted
const glowAt = (t, p, r, rgb, k) => {
  if (t !== 0) return;
  const L = liftNow();
  const xf = xformNow();
  if (xf) AVIARY_GLOWS.push({ p: [xf.S * p[0] + xf.T[0], xf.S * p[1] + xf.T[1], xf.S * p[2] + xf.T[2]], r: r * xf.S, rgb, k });
  else AVIARY_GLOWS.push({ p: L ? [p[0], p[1] + L, p[2]] : p, r, rgb, k });
};

// materials made once per bake (a new bake resets the list, so the cache checks it is still ours);
// called inside each draw, so an animated frame (which resets the palette) gets fresh ones
let cache = null;
function A() {
  if (cache && MATS[cache.marble] === cache.ref) return cache;
  const marble = M('4a4656 645f70 7e788a 9a93a4 b6afbc d0cad2 e6e2e6 f6f4f4 fffefc', '2c2a36', 0.16, 0.14);
  cache = {
    marble,
    ref: MATS[marble],
    gold: M('3d2416 63391c 8f5822 bb7f2a dfa838 f5c850 ffe384 fff4c0', '24150d', 0.14, 0.18),
    velvet: M('2a0f1e 46152c 66203c 88304c a8445a c4606c', '1a0812', 0.14, 0.1),
    crystal: M('2a2050 3a3a80 4a5aa8 5a82c8 78a8e0 a0ccf0 c8e8fa f0fcff', '1c1640', 0.1, 0.2),
    amethyst: M('2a1240 401c5e 5a2a80 7a3ea2 9c5cc2 bc84dc dab0f0 f2dcff', '1a0a2a', 0.1, 0.2),
    cloud: M('6a7aa8 8496c0 9eb0d4 b8c8e4 d0dcf0 e4ecf8 f4f8fe ffffff', '5a6a96', 0.2, 0.06),
    whale: M('1e2c58 2a3c70 384e8a 4a64a4 6080bc 7c9cd0 9cb8e2 c0d4f0', '141e40', 0.18, 0.1),
    flame: M('5a1208 8a2410 b83a14 e05a18 f28a24 fab43c ffd860 fff2a8', '3a0c06', 0.12, 0.14),
    slate: M('1a2440 24345a 304878 3e5e96 5076b0 6890c6 86aad8', '121a30', 0.2, 0.1),
    castle: M('3a3644 4e4a5a 66627a 7e7a90 9894a8 b4b0c0 d0ccd8 ece8f0', '262430', 0.22, 0.12),
    night: M('080a1e 0e1230 161c48 20285e 2c3878 3c4c92 5466ac', '04060e', 0.3, 0.06),
    blue: M('1a3a6a 24508a 3268a8 4484c4 5ca0da 7cbce8 a4d6f2', '102446', 0.12, 0.14),
    copper: M('2a160e 4a2614 6e3a1c 925024 b46a30 d08a44 e6ac66 f6d098', '1c0e08', 0.14, 0.16),
    meadow: M('243a2e 30493a 3e5c40 4f6f45 63834b 789752 8faa60 a9bd74 c6d293', '1a2a22', 0.3, 0.08),
    rock: M('2a1a1c 3e2622 563628 6e4630 885a3a a2704a bc8a5e d4a878', '1a0f12', 0.3, 0.06),
    dark: M('0e0a10 18121a 241c26 302634', '060408', 0.1, 0.04),
    teal: M('0e2a2a 14403e 1e5a54 2a766c 3c9486 58b2a0 82d0bc', '0a1a1a', 0.14, 0.12),
    glass: M('1e3848 2a4a5c 386072 4a7888 6292a0 80aeb8 a4cad0 cce4e4 f4fcfa', '16283a', 0.14, 0.22),
    cream: M('4a3a30 66523e 86704e a68e64 c4ae80 dccaa0 eee2c4 faf4e4', '30241c', 0.18, 0.1),
    pastel: M('3a2440 54365c 6e4c7a 8a6698 a684b4 c2a6cc dcc8e2 f2e8f6', '24162a', 0.16, 0.1),
    rail: M('1a1c22 2a2e36 3e444e 565e6a 727c88 98a2ac', '101216', 0.12, 0.16),
  };
  return cache;
}
// a little gold bird (statuettes, finials): body, head, beak, a fanned tail; dir 1 faces right
function goldBird(p, s = 1, dir = 1, wings = false) {
  const [x, y, z] = p;
  ball([x, y + 2 * s, z], [3.4 * s, 2.4 * s, 2.4 * s], goldSh);
  ball([x + 2.6 * s * dir, y + 4.4 * s, z], 1.7 * s, goldSh);
  capsule3([x + 4 * s * dir, y + 4.4 * s, z], [x + 5.2 * s * dir, y + 4 * s, z], 0.5 * s, goldSh);
  for (const k of [-1, 0, 1]) capsule3([x - 2.4 * s * dir, y + 2 * s, z], [x - 5.6 * s * dir, y + 3 * s, z + k * 1.4 * s], 0.7 * s, goldSh);
  if (wings) for (const k of [-1, 1]) capsule3([x, y + 3 * s, z + k * 1.6 * s], [x - 1.6 * s * dir, y + 7.6 * s, z + k * 3.2 * s], 0.9 * s, goldSh);
}

// 꽃 언덕: a low grassy mound striped with flower beds, round stones at its foot, a stepping path
function flowerhill(P, D, gx, gy) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.meadow, o);
    ball([gx, 0, z], [24, 10, 14], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.42 + 0.4 * l + 0.12 * max(0, up) + (fbm2(wx * 0.4, wz * 0.4, 2) - 0.5) * 0.2, 0.1, 0.96));
    raw(P.granite, o);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ball([gx + cos(a) * 24.5, 0.8, z + sin(a) * 14.5], [2.2, 1.6, 1.8], sh);
    }
    const f = o;
    const R = rng(4411);
    const beds = [D.rose, P.yellow, P.violet, P.white, D.blossom];
    for (let i = 0; i < 190; i++) {
      const u = R() * 2 - 1;
      const v = R() * 2 - 1;
      const r2 = u * u + v * v;
      if (r2 > 0.92) continue;
      const band = floor((u + 1) * 2.5 + sin(v * 3) * 0.3);
      const m = beds[clamp(band, 0, 4)];
      raw(m, f);
      const h = 10 * sqrt(1 - r2);
      ball([gx + u * 23, h + 0.7, z + v * 13.5], 1.35, lit(0.44, 0.4, 0.2));
    }
    // flat stepping stones up the front
    raw(P.chalk ?? P.granite, f);
    for (const [dx, dz, h] of [[-3, 14, 1.4], [1, 9.6, 5.4], [-1, 4.6, 8.6]]) ball([gx + dx, h, z + dz], [2.4, 0.6, 1.7], sh);
  };
}

// 3단 물그릇: a fluted marble column with two water bowls, drips between them, ivy on the
// column, a little gold bird on the top
function tieredbath(P, D, gx, gy) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const at = (dx, h, dz = 0) => [gx + dx, h, z + dz];
    const o = ord();
    raw(X.marble, o);
    frustum(at(0, 0), at(0, 2.5), 9, 8.4, stoneSh);
    frustum(at(0, 2.5), at(0, 4), 6.4, 5.8, softSh);
    frustum(at(0, 4), at(0, 16), 3.2, 2.8, fluted(8));
    frustum(at(0, 16), at(0, 20.5), 3.6, 12.5, softSh);
    model(at(0, 20.6));
    blob3([0, 0, 0], 15, (x, y, w) => sdTorus(x, y, w, 12, 1.2), softSh, { steps: 40, ao: 0 });
    model();
    frustum(at(0, 20), at(0, 28), 2.2, 1.8, fluted(6));
    frustum(at(0, 28), at(0, 31), 2.2, 7.4, softSh);
    model(at(0, 31.1));
    blob3([0, 0, 0], 10, (x, y, w) => sdTorus(x, y, w, 7.2, 0.9), softSh, { steps: 40, ao: 0 });
    model();
    raw(X.gold, o);
    frustum(at(0, 15.4), at(0, 16.2), 3.6, 3.6, goldSh);
    frustum(at(0, 31.6), at(0, 33.2), 1.6, 1.2, goldSh);
    goldBird(at(0, 33), 0.8, 1, true);
    raw(P.water, o);
    const wsh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.56 + sin(hypot(wx - gx, wz - z) * 1.2) * 0.12, 0.2, 0.95);
    frustum(at(0, 20), at(0, 20.7), 11.4, 11.4, wsh);
    frustum(at(0, 30.6), at(0, 31.2), 6.6, 6.6, wsh);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      for (let k = 0; k < 3; k++) ball([gx + cos(a) * 7.6, 29 - k * 3, z + sin(a) * 7.6], [0.6, 0.9, 0.6], (l) => clamp(0.74 + 0.2 * l, 0.3, 1));
    }
    raw(P.leaf, o);
    const R = rng(91);
    for (let i = 0; i < 16; i++) {
      const h = 4 + i * 0.8;
      const a = i * 0.9;
      ball([gx + cos(a) * 3.2, h, z + sin(a) * 3.2], 1.1 + R() * 0.4, leafSh);
    }
  };
}

// 별 등불: three slim gold lamp posts with star-shaped crystal lamps and a gold chain between
function starlamps(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const posts = [[-19, 0, 28], [0, -2, 33], [19, 0, 28]];
    const o = ord();
    for (const [dx, dz, h] of posts) {
      raw(X.marble, o);
      frustum([gx + dx, 0, z + dz], [gx + dx, 3, z + dz], 3.4, 2.8, stoneSh);
      raw(X.gold, o);
      capsule3([gx + dx, 3, z + dz], [gx + dx, h - 3, z + dz], 1.25, goldSh);
      frustum([gx + dx, 3, z + dz], [gx + dx, 5, z + dz], 1.8, 1.2, goldSh);
      // curls under the lamp
      for (const s of [-1, 1]) {
        capsule3([gx + dx, h - 8, z + dz], [gx + dx + s * 3, h - 6, z + dz], 0.5, goldSh);
        ball([gx + dx + s * 3.4, h - 5.4, z + dz], 0.8, goldSh);
      }
      frustum([gx + dx, h - 3.2, z + dz], [gx + dx, h - 2.2, z + dz], 2.2, 2.2, goldSh);
      // the star: a crystal heart with five points, a gold tip on top
      raw(X.crystal, o);
      const c = [gx + dx, h + 2, z + dz + 0.6];
      ball(c, 3, crySh);
      for (let k = 0; k < 5; k++) {
        const a = PI / 2 + (k / 5) * TAU;
        capsule3(c, [c[0] + cos(a) * 6.2, c[1] + sin(a) * 6.2, c[2]], 1.3, crySh);
      }
      raw(X.gold, o);
      ball([c[0], c[1] + 7.2, c[2]], 0.8, goldSh);
      glowAt(t, c, 13, [0.7, 0.85, 1], 0.36);
    }
    // a sagging gold chain from post to post
    raw(X.gold, o);
    for (let p = 0; p < 2; p++) {
      const [ax, az, ah] = posts[p];
      const [bx, bz, bh] = posts[p + 1];
      for (let k = 1; k < 9; k++) {
        const u = k / 9;
        ball([gx + ax + (bx - ax) * u, (ah - 9) + ((bh - 9) - (ah - 9)) * u - sin(u * PI) * 5, z + az + (bz - az) * u], 0.55, goldSh);
      }
    }
  };
}

// 구름 그네: a white frame wound with roses, a swing seat with a velvet cushion on ropes,
// cloud puffs round its feet
function cloudswing(P, D, gx, gy) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.marble, o);
    for (const s of [-1, 1]) {
      frustum([gx + s * 13, 0, z], [gx + s * 13, 2, z], 3, 2.6, sh);
      capsule3([gx + s * 13, 1, z], [gx + s * 12, 40, z], 1.5, fluted(6));
    }
    capsule3([gx - 14, 40, z], [gx + 14, 40, z], 1.5, sh);
    raw(X.gold, o);
    for (const s of [-1, 1]) ball([gx + s * 14.5, 40, z], 1.8, goldSh);
    // ropes and seat
    raw(D.rope, o);
    for (const s of [-1, 1]) capsule3([gx + s * 6, 39, z], [gx + s * 6, 13, z], 0.45, sh);
    raw(P.wood, o);
    box([gx, 12.4, z], [8, 0.8, 3.2], sh);
    raw(X.velvet, o);
    ball([gx, 13.8, z], [6.6, 1.2, 2.8], softSh);
    // vines and roses on the frame
    const R = rng(311);
    raw(P.leaf, o);
    for (let i = 0; i < 30; i++) {
      const s = i % 2 ? 1 : -1;
      const h = 2 + (i / 30) * 38;
      const a = h * 0.6;
      if (i < 24) ball([gx + s * 12.6 + cos(a) * 1.8, h, z + sin(a) * 1.8], 1.4, leafSh);
      else ball([gx - 12 + R() * 24, 41 + R() * 1.4, z + (R() - 0.5) * 2], 1.6, leafSh);
    }
    raw(D.rose, o);
    for (let i = 0; i < 12; i++) {
      const s = R() < 0.5 ? -1 : 1;
      if (i < 8) ball([gx + s * 13 + (R() - 0.5) * 2, 6 + R() * 32, z + 1.6], 1.1, lit(0.4, 0.42, 0.2));
      else ball([gx - 11 + R() * 22, 41.6, z + 1.4], 1.2, lit(0.4, 0.42, 0.2));
    }
    raw(X.cloud, o);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) ball([gx + s * (13 + (k - 1.5) * 3.4), 1.6 + (k % 2) * 1.2, z + (k % 2 ? 2 : -1)], 3 - (k % 2) * 0.6, cloudSh);
  };
}

// 풍차: a round white plaster tower on a stone foot, a blue cap, four lattice sails turning,
// a door, windows with flower boxes
function windmill(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.castle, o);
    frustum([gx, 0, z], [gx, 6, z], 11, 10.4, stoneSh);
    raw(X.marble, o);
    frustum([gx, 6, z], [gx, 34, z], 10, 7.6, softSh);
    raw(X.slate, o);
    frustum([gx, 33, z], [gx, 36, z], 9.2, 8.6, sh);
    frustum([gx, 36, z], [gx, 47, z], 8.6, 1.2, (l, qx, qy, qz) => clamp(0.3 + 0.46 * l + (sin(atan2(qz, qx) * 12) > 0.6 ? -0.08 : 0), 0.05, 0.95));
    raw(X.gold, o);
    ball([gx, 48, z], 1.2, goldSh);
    raw(X.dark, o);
    box([gx, 4.5, z + 10.2], [2.4, 4.5, 0.6], () => 0.2);
    for (const [dx, h] of [[0, 18], [-4, 27], [4, 27]]) box([gx + dx, h, z + 8.6 - (h - 18) * 0.07], [1.4, 2, 0.5], () => 0.15);
    raw(P.wood, o);
    box([gx, 4.5, z + 10.5], [2.4, 4.5, 0.3], (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.34 + 0.4 * l + (sin(wx * 3) > 0.7 ? -0.1 : 0), 0.05, 0.9));
    box([gx, 15.6, z + 9.4], [2.4, 0.8, 1.2], sh);
    raw(D.rose, o);
    for (let k = -2; k <= 2; k++) ball([gx + k * 1, 16.8, z + 9.6], 0.8, lit(0.4, 0.42, 0.2));
    // sails: four turning arms, lattice cloth on each
    const hub = [gx, 38, z + 10.5];
    raw(P.wood, o);
    ball(hub, 1.8, sh);
    capsule3([gx, 38, z + 7], hub, 1, sh);
    const a0 = (t / 2) * (PI / 2) + 0.3;
    for (let k = 0; k < 4; k++) {
      const a = a0 + (k * PI) / 2;
      const d = [cos(a), sin(a)];
      const q = [-d[1], d[0]];
      raw(P.wood, o);
      capsule3(hub, [hub[0] + d[0] * 23, hub[1] + d[1] * 23, hub[2] + 0.4], 0.6, sh);
      raw(P.white, o);
      box([hub[0] + d[0] * 14 + q[0] * 3, hub[1] + d[1] * 14 + q[1] * 3, hub[2] + 0.2], [8.6, 2.8, 0.25], (l, qx, qy) => clamp(0.4 + 0.4 * l + ((floor((qx + 9) / 2.9) % 2 === 0) !== (floor((qy + 3) / 1.9) % 2 === 0) ? -0.05 : 0) + (abs(qy) > 2.4 || (abs(qx) % 2.9) < 0.35 ? -0.18 : 0), 0.05, 0.95), rotZ(a));
    }
    raw(P.leaf, o);
    const R = rng(55);
    for (let i = 0; i < 10; i++) {
      const a = 0.4 + R() * 2.4;
      ball([gx + cos(a) * 11, 1.6 + R() * 1.6, z + sin(a) * 11], 2 + R() * 0.8, leafSh);
    }
  };
}

// 무지개 아치: a rainbow in six bands, cloud puffs at both feet; pigeons walk under it
function rainbowarch(P, D, gx, gy) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    const bands = [P.red, D.orange, P.yellow, P.green, X.blue, P.violet];
    bands.forEach((m, k) => {
      raw(m, o);
      const r = 26 - k * 2.3;
      const n = 34;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * PI;
        ball([gx + cos(a) * r, sin(a) * r * 1.12 + 1, z], [1.5, 1.5, 2], lit(0.42, 0.4, 0.22, 0.3, 10));
      }
    });
    raw(X.cloud, o);
    const R = rng(29);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        const dx = s * (20 + (R() - 0.5) * 14);
        ball([gx + dx, 2 + R() * 4, z + (R() - 0.5) * 6], 3 + R() * 2.2, cloudSh);
      }
    }
  };
}

// 하늘 분수: an eight-sided marble basin with a gold rim, four gold fish spouting arcs to the
// middle, a three-tier centre with marble doves and a tall jet crowned with drops
function skyfountain(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const at = (dx, h, dz = 0) => [gx + dx, h, z + dz];
    const o = ord();
    raw(X.marble, o);
    // the eight-sided basin wall: eight panels, a coping ring on top
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + PI / 8;
      box([gx + cos(a) * 22, 3.2, z + sin(a) * 22], [9.2, 3.2, 1.6], (l, qx, qy) => clamp(0.34 + 0.42 * l + (abs(qx) < 6 && abs(qy) < 1.8 ? -0.08 : 0), 0.06, 0.96), rotY(-a + PI / 2));
    }
    model(at(0, 6.7));
    blob3([0, 0, 0], 27, (x, y, w) => sdTorus(x, y, w, 22.4, 1.5), softSh, { steps: 40, ao: 0 });
    model();
    raw(X.gold, o);
    model(at(0, 8));
    blob3([0, 0, 0], 26, (x, y, w) => sdTorus(x, y, w, 22.4, 0.6), goldSh, { steps: 40, ao: 0 });
    model();
    raw(P.water, o);
    frustum(at(0, 5.6), at(0, 6.1), 21.4, 21.4, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const r = hypot(wx - gx, wz - z);
      return clamp(0.52 + sin(r * 0.7 - t * TAU) * 0.14 + (fbm2(wx * 0.2, wz * 0.2 + t, 2) - 0.5) * 0.24, 0.08, 0.98);
    });
    // centre: three tiers
    raw(X.marble, o);
    frustum(at(0, 5), at(0, 14), 5, 4, fluted(10));
    frustum(at(0, 14), at(0, 17), 4, 11, softSh);
    frustum(at(0, 17), at(0, 25), 2.6, 2.2, fluted(8));
    frustum(at(0, 25), at(0, 27), 2.4, 6.6, softSh);
    raw(P.water, o);
    frustum(at(0, 16.6), at(0, 17.2), 10, 10, (l) => clamp(0.66 + 0.2 * l, 0.3, 0.95));
    frustum(at(0, 26.6), at(0, 27.2), 6, 6, (l) => clamp(0.68 + 0.2 * l, 0.3, 0.95));
    // two marble doves on the middle tier, back to back
    raw(X.marble, o);
    for (const s of [-1, 1]) {
      ball([gx + s * 6, 19, z + 2], [2.6, 1.8, 1.8], softSh);
      ball([gx + s * 8, 21, z + 2], 1.4, softSh);
      capsule3([gx + s * 5, 20, z + 2], [gx + s * 3, 24, z + 1], 0.9, softSh);
    }
    raw(X.gold, o);
    ball(at(0, 28.4), 1.6, goldSh);
    // four gold fish on the rim spouting arcs into the basin
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + PI / 4;
      const fx = gx + cos(a) * 21;
      const fz = z + sin(a) * 21;
      raw(X.gold, o);
      ball([fx, 9.6, fz], [2.2, 1.6, 1.6], goldSh, rotY(-a));
      ball([fx + cos(a) * 2.4, 10.6, fz + sin(a) * 2.4], [1.4, 1.8, 0.6], goldSh, rotY(-a));
      raw(P.water, o);
      for (let s = 0; s < 8; s++) {
        const u = (s + ((t * 2) % 1)) / 8;
        const r = 19.4 - u * 14;
        ball([gx + cos(a) * r, 10 + sin(u * PI) * 8 - u * 4, z + sin(a) * r], 0.8, (l) => clamp(0.74 + 0.22 * l, 0.3, 1));
      }
    }
    // the tall jet and its crown of drops
    raw(P.water, o);
    for (let k = 0; k < 9; k++) ball(at(0, 30 + k * 2.4), [1.2 - k * 0.05, 1.6, 1.2 - k * 0.05], (l) => clamp(0.72 + 0.25 * l, 0.3, 1));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      for (let k = 0; k < 5; k++) {
        const u = (k + ((t * 3) % 1)) / 5;
        ball([gx + cos(a) * (2 + u * 8), 52 - u * u * 24, z + sin(a) * (2 + u * 8)], 0.8, (l) => clamp(0.74 + 0.22 * l, 0.3, 1));
      }
    }
  };
}

// 하늘 정자: a round white gazebo on a stepped base, six columns, a blue dome with a gold eave
// and finial, climbing roses, a hanging lantern and a small round table inside
function skygazebo(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const at = (dx, h, dz = 0) => [gx + dx, h, z + dz];
    const o = ord();
    raw(X.marble, o);
    frustum(at(0, 0), at(0, 1.6), 17, 16.6, stoneSh);
    frustum(at(0, 1.6), at(0, 3.2), 15, 14.6, stoneSh);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + PI / 6;
      const c = [gx + cos(a) * 12, 0, z + sin(a) * 9];
      frustum([c[0], 3.2, c[2]], [c[0], 4.6, c[2]], 2.2, 2, sh);
      frustum([c[0], 4.6, c[2]], [c[0], 28, c[2]], 1.4, 1.2, fluted(6));
      frustum([c[0], 28, c[2]], [c[0], 29.4, c[2]], 1.6, 2.2, sh);
    }
    // inside: a small round table
    frustum(at(0, 3), at(0, 9), 0.9, 0.9, sh);
    frustum(at(0, 9), at(0, 10), 4, 4, softSh);
    raw(X.gold, o);
    frustum(at(0, 29.4), at(0, 31.2), 16, 15.4, goldSh);
    frustum(at(0, 31.2), at(0, 32), 14, 14, goldSh);
    raw(X.slate, o);
    ball(at(0, 31.6), [14.2, 13, 12], (l, qx, qy, qz) => clamp(0.32 + 0.46 * l + (sin(atan2(qz, qx) * 8) > 0.75 ? 0.1 : 0), 0.05, 0.96));
    raw(X.gold, o);
    frustum(at(0, 44), at(0, 46), 2.2, 1.2, goldSh);
    ball(at(0, 47.2), 1.4, goldSh);
    capsule3(at(0, 47.6), at(0, 52), 0.4, goldSh);
    // lantern hanging under the dome
    capsule3(at(0, 30), at(0, 25), 0.3, goldSh);
    raw(X.flame, o);
    ball(at(0, 23.6), [1.6, 2, 1.6], (l) => clamp(0.7 + 0.2 * l, 0.4, 1));
    glowAt(t, at(0, 23.6), 9, [1, 0.8, 0.45], 0.3);
    // roses climbing the two front columns
    const R = rng(73);
    for (const k of [1, 2]) {
      const a = (k / 6) * TAU + PI / 6;
      const cx = gx + cos(a) * 12;
      const cz = z + sin(a) * 9;
      raw(P.leaf, o);
      for (let i = 0; i < 12; i++) ball([cx + cos(i * 1.4) * 1.6, 4 + i * 2.1, cz + sin(i * 1.4) * 1.6 + 0.8], 1.3, leafSh);
      raw(D.rose, o);
      for (let i = 0; i < 6; i++) ball([cx + (R() - 0.5) * 3, 6 + R() * 22, cz + 1.8], 1, lit(0.4, 0.42, 0.2));
    }
  };
}

// 황금 비둘기상: a stepped marble plinth with gold bands and a plaque, a big gold pigeon on it
// with its wings raised, a laurel wreath round the plinth
function goldstatue(P, D, gx, gy) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.marble, o);
    box([gx, 1.4, z], [11, 1.4, 8], stoneSh);
    box([gx, 4, z], [9, 1.2, 6.6], sh);
    box([gx, 12.6, z], [6.6, 7.4, 5], (l, qx, qy) => clamp(0.34 + 0.44 * l + (abs(qy) > 6.6 ? 0.06 : 0), 0.05, 0.96));
    box([gx, 20.8, z], [8, 1, 6.2], sh);
    raw(X.gold, o);
    box([gx, 5.4, z], [9.2, 0.3, 6.8], goldSh);
    box([gx, 19.6, z], [7, 0.3, 5.4], goldSh);
    box([gx, 12, z + 5.1], [4, 2.6, 0.3], (l, qx, qy) => clamp(0.4 + 0.4 * l + (abs(qy) < 0.5 && abs(qx) < 3 ? -0.2 : 0), 0.05, 0.98));
    // the pigeon: plump body, puffed chest, head turned, raised wings, fanned tail
    const b = [gx, 22, z];
    ball([b[0], b[1] + 6, b[2]], [8.4, 6, 5.6], goldSh);
    ball([b[0] + 4.6, b[1] + 9, b[2]], [4.6, 5, 4.4], goldSh);
    ball([b[0] + 6.4, b[1] + 15.4, b[2] + 0.6], [3.4, 3.2, 3], goldSh);
    capsule3([b[0] + 9.4, b[1] + 15.2, b[2] + 0.8], [b[0] + 11.6, b[1] + 14.4, b[2] + 0.8], 0.8, goldSh);
    for (const s of [-1, 1]) {
      // wing: a shoulder and three long primaries up and back
      ball([b[0] - 1, b[1] + 10, b[2] + s * 4.6], [3.6, 2.4, 1.6], goldSh, rotZ(0.7));
      for (let k = 0; k < 4; k++) capsule3([b[0] - 1, b[1] + 10, b[2] + s * 4.8], [b[0] - 5 - k * 2.4, b[1] + 22 - k * 2.6, b[2] + s * (6.4 + k * 0.4)], 1.2 - k * 0.12, goldSh);
    }
    for (let k = -2; k <= 2; k++) capsule3([b[0] - 6, b[1] + 5, b[2]], [b[0] - 13, b[1] + 3 + abs(k) * 0.4, b[2] + k * 2], 1, goldSh);
    for (const s of [-1, 1]) capsule3([b[0] + 1, b[1] + 1, b[2] + s * 2], [b[0] + 1.6, b[1] - 1, b[2] + s * 2], 0.6, goldSh);
    // laurel wreath on the plinth front
    raw(P.leaf, o);
    for (let i = 0; i < 14; i++) {
      const a = PI * 0.15 + (i / 13) * PI * 0.7;
      ball([gx + cos(a) * 5.8, 12.6 - sin(a) * 5.4 + 4, z + 5.6], [1.2, 0.7, 0.5], leafSh, rotZ(a));
    }
  };
}

// 폭포: a rocky spring at the island's edge, a stream over the lip, falling down the cliff face
// into a cloud of mist; ferns and wet stones round it
function waterfall(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    // the spring pool just behind the lip, ringed with stones
    raw(P.granite, o);
    const R = rng(17);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      if (sin(a) > 0.6) continue;
      ball([gx + cos(a) * 10, 0.6 + R() * 0.8, z - 12 + sin(a) * 6], [2.6, 1.4, 2.2], sh);
    }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) ball([gx + s * (7.4 + k * 1.6), 0.8 + k * 0.4, z - 4 + k * 3], [2.6, 1.6, 2.4], sh);
    const wsh = (sp) => (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.6 + sin((wz - t * sp) * 0.5 + wx * 0.8) * 0.16 + (hash2(floor(wx), floor((wz - t * sp) / 2)) > 0.8 ? 0.2 : 0), 0.2, 0.99);
    raw(P.water, o);
    frustum([gx, 0.6, z - 12], [gx, 1.2, z - 12], 7.4, 7.4, wsh(4));
    // the stream to the lip, then the fall down the face (lying on the cliff, as the map draws it)
    for (let k = 0; k < 6; k++) ball([gx, 1, z - 7 + k * 1.6], [4.6, 0.6, 1.6], wsh(10));
    for (let k = 0; k < 30; k++) {
      const u = k / 30;
      ball([gx + sin(u * 7) * 0.6, 1.2, z + 2 + u * 80], [4.8 + u * 1.8, 0.8, 2.2], wsh(40));
    }
    // mist where it meets the clouds
    raw(X.cloud, o);
    for (let i = 0; i < 9; i++) ball([gx + (R() - 0.5) * 22, 2 + R() * 4, z + 82 + (R() - 0.5) * 8], 3.6 + R() * 2.4, cloudSh);
    // ferns
    raw(P.leaf, o);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const a = PI / 2 + s * (0.4 + k * 0.3);
      capsule3([gx + s * 13, 2, z - 6], [gx + s * 13 + cos(a) * 7, 6 + sin(k) * 1.5, z - 6 + 2], 0.9, leafSh);
    }
  };
}

// 구름 다리: a rope bridge from the island's edge over the clouds to a small floating islet with
// a stone lantern and a flowering tree on it
function skybridge(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const ex = gx + 64;
    const ez = z + 2 * 44;
    const eh = 16;
    const o = ord();
    // the islet: earth body tapering down into the clouds, grass cap, a few hanging roots
    raw(X.rock, o);
    frustum([ex, eh - 1, ez], [ex, 2, ez], 15, 4, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.42 * l + sin(wy * 1.2) * 0.08, 0.05, 0.9));
    for (let k = 0; k < 4; k++) ball([ex + (k - 1.5) * 6, eh - 5 - k, ez + 6], [4, 3, 3], sh);
    raw(X.meadow, o);
    ball([ex, eh, ez], [16, 2.6, 13], leafSh);
    raw(P.granite, o);
    frustum([ex + 5, eh + 1, ez - 3], [ex + 5, eh + 3, ez - 3], 2.6, 2.4, sh);
    frustum([ex + 5, eh + 3, ez - 3], [ex + 5, eh + 9, ez - 3], 1.2, 1.2, sh);
    pyramid([ex + 5, eh + 12, ez - 3], 4, 2.4, 4, 4, sh);
    raw(X.flame, o);
    box([ex + 5, eh + 10.4, ez - 3], [1.6, 1.2, 1.6], () => 0.8);
    glowAt(t, [ex + 5, eh + 10.4, ez - 1], 8, [1, 0.75, 0.4], 0.32);
    raw(D.bark, o);
    capsule3([ex - 5, eh, ez - 4], [ex - 6, eh + 12, ez - 4], 1, sh);
    raw(D.blossom, o);
    const R = rng(233);
    for (let i = 0; i < 12; i++) ball([ex - 6 + (R() - 0.5) * 10, eh + 13 + R() * 6, ez - 4 + (R() - 0.5) * 6], 2.4, leafSh);
    // the bridge: planks on a sagging line, rope rails on posts
    const span = (u) => [gx + (ex - 10 - gx) * u, 1.2 + (eh - 1.2) * u - sin(u * PI) * 3, z + 2 + (ez - z - 2) * u];
    const ang = atan2(ez - z - 2, ex - 10 - gx);
    raw(P.wood, o);
    for (let k = 0; k <= 16; k++) {
      const p = span(k / 16);
      box(p, [1.1, 0.6, 4.4], (l) => clamp(0.42 + 0.42 * l + (hash2(k, 3) - 0.5) * 0.14, 0.05, 0.95), rotY(-ang));
    }
    const side = [-sin(ang), cos(ang)];
    for (const k of [0, 8, 16]) {
      const p = span(k / 16);
      for (const s of [-1, 1]) capsule3([p[0] + side[0] * 4 * s, p[1], p[2] + side[1] * 4 * s], [p[0] + side[0] * 4 * s, p[1] + 8, p[2] + side[1] * 4 * s], 0.7, sh);
    }
    raw(D.rope, o);
    for (const s of [-1, 1]) for (let k = 0; k < 16; k++) {
      const a = span(k / 16);
      const b = span((k + 1) / 16);
      const sa = sin((k / 16) * PI) * 1.5;
      const sb = sin(((k + 1) / 16) * PI) * 1.5;
      capsule3([a[0] + side[0] * 4 * s, a[1] + 7.4 - sa, a[2] + side[1] * 4 * s], [b[0] + side[0] * 4 * s, b[1] + 7.4 - sb, b[2] + side[1] * 4 * s], 0.5, sh);
    }
  };
}

// 열기구: a big striped balloon moored at the island's edge: gores in red and cream, a gold
// crown band, ropes to a wicker basket with sandbags, a burner glow, a mooring line to a stake
function hotairballoon(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const bx = gx + 8;
    const bz = z - 4;
    const o = ord();
    // mooring stake and line
    raw(P.wood, o);
    capsule3([gx - 8, 0, z + 2], [gx - 8, 6, z + 2], 1, sh);
    raw(D.rope, o);
    for (let k = 0; k < 10; k++) {
      const u0 = k / 10;
      const u1 = (k + 1) / 10;
      const p = (u) => [gx - 8 + (bx - 3 - gx + 8) * u, 5 + (30 - 5) * u - sin(u * PI) * 4, z + 2 + (bz - z - 2) * u];
      capsule3(p(u0), p(u1), 0.35, sh);
    }
    // basket
    raw(D.wicker, o);
    box([bx, 33, bz], [5.6, 4.4, 5], (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.44 * l + ((floor(wy * 1.2) + floor((wx + qz) * 0.8)) % 2 ? -0.08 : 0), 0.05, 0.92));
    raw(P.wood, o);
    box([bx, 37.6, bz], [6, 0.6, 5.4], sh);
    raw(D.burlap, o);
    for (const s of [-1, 1]) ball([bx + s * 6.4, 32, bz + 3], [1.6, 2, 1.6], sh);
    // ropes up to the envelope
    raw(D.rope, o);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) capsule3([bx + sx * 5, 38, bz + sz * 4.4], [bx + sx * 8, 50, bz + sz * 7], 0.3, sh);
    raw(X.flame, o);
    ball([bx, 44, bz], [1.6, 2.6, 1.6], (l) => clamp(0.74 + 0.2 * l, 0.4, 1));
    // the envelope: striped gores (skin by angle round the balloon)
    raw(P.red, o);
    const ex = bx;
    const eh = 70;
    skin3((qx, qy, qz, wx, wy, wz) => (floor(((atan2(wz - bz, wx - ex) + TAU) / TAU) * 12) % 2 ? X.marble : P.red));
    ball([ex, eh, bz], [19, 21, 19], (l, qx, qy, qz, nv, up) => clamp(0.32 + 0.48 * l + 0.1 * max(0, up), 0.05, 0.97));
    frustum([ex, 46, bz], [ex, 56, bz], 5, 13, softSh);
    skin3(null);
    raw(X.gold, o);
    model([ex, eh + 4, bz]);
    blob3([0, 0, 0], 24, (x, y, w) => sdTorus(x, y, w, 18.6, 0.9), goldSh, { steps: 40, ao: 0 });
    model();
    frustum([ex, 46, bz], [ex, 47.4, bz], 5.4, 5.4, goldSh);
    ball([ex, eh + 21.2, bz], [5, 1.2, 5], goldSh);
    // pennant on top
    capsule3([ex, eh + 21, bz], [ex, eh + 28, bz], 0.4, goldSh);
    raw(P.yellow, o);
    box([ex + 3, eh + 26.6, bz], [3, 1.2, 0.2], sh, rotZ(-0.1));
  };
}

// 수정 나무: a tree of crystal: a cluster of rock-crystals at the root, a glassy trunk branching
// three times, clusters of cyan and violet crystal points at the tips, hanging gem drops, glints
function crystaltree(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    const R = rng(907);
    const point = (c, len, r, dir, m) => {
      raw(m, o);
      const e = [c[0] + dir[0] * len, c[1] + dir[1] * len, c[2] + dir[2] * len];
      capsule3(c, [c[0] + dir[0] * len * 0.7, c[1] + dir[1] * len * 0.7, c[2] + dir[2] * len * 0.7], r, crySh);
      frustum([c[0] + dir[0] * len * 0.7, c[1] + dir[1] * len * 0.7, c[2] + dir[2] * len * 0.7], e, r, 0.2, crySh);
      return e;
    };
    // the root cluster
    raw(X.castle, o);
    ball([gx, 0, z], [11, 3, 8], stoneSh);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + R();
      const d = [cos(a) * 0.6, 0.8, sin(a) * 0.5];
      point([gx + cos(a) * 7, 1, z + sin(a) * 5], 4 + R() * 4, 1.4, d, i % 2 ? X.amethyst : X.crystal);
    }
    // trunk and branches
    const tips = [];
    const grow = (p, d, len, r, depth) => {
      raw(X.crystal, o);
      const e = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];
      capsule3(p, e, r, crySh);
      if (depth === 0) {
        tips.push(e);
        return;
      }
      const n = depth === 3 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + R() * 1.2;
        const spread = 0.5 + R() * 0.3;
        const nd = [d[0] * 0.6 + cos(a) * spread, d[1] * 0.8 + 0.2, d[2] * 0.6 + sin(a) * spread * 0.6];
        const l = hypot(...nd);
        grow(e, nd.map((v) => v / l), len * 0.72, r * 0.68, depth - 1);
      }
    };
    grow([gx, 1, z], [0, 1, 0], 18, 2.8, 3);
    tips.forEach((e, i) => {
      const m = i % 3 === 0 ? X.amethyst : X.crystal;
      for (let k = 0; k < 4; k++) {
        const a = R() * TAU;
        const d = [cos(a) * 0.7, 0.5 + R() * 0.6, sin(a) * 0.5];
        const l = hypot(...d);
        point(e, 4 + R() * 3, 1.1, d.map((v) => v / l), m);
      }
      raw(m, o);
      ball(e, 1.8, crySh);
      if (i % 2 === 0) {
        raw(X.gold, o);
        capsule3(e, [e[0], e[1] - 4, e[2] + 0.5], 0.2, goldSh);
        raw(X.amethyst, o);
        ball([e[0], e[1] - 5, e[2] + 0.5], [0.9, 1.3, 0.9], crySh);
      }
      glowAt(t, e, 10, i % 3 === 0 ? [0.8, 0.55, 1] : [0.5, 0.85, 1], 0.3);
    });
    glowAt(t, [gx, 6, z + 4], 16, [0.55, 0.8, 1], 0.22);
  };
}

// 종탑: a slim stone bell tower: a plinth, a shaft with corner pilasters, arched windows and a
// clock, an open belfry on four columns with a golden bell, a slate spire with a gold weathervane
// pigeon; ivy and a flower box at the foot
function belltower(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.castle, o);
    box([gx, 3, z], [9.6, 3, 8], stoneSh);
    box([gx, 30, z], [7, 24, 6], masonry(3.2, 7, 0.3, 0.46));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([gx + sx * 7, 30, z + sz * 6], [1.4, 24, 1.4], sh);
    box([gx, 54.6, z], [8.4, 1.2, 7.4], sh);
    // belfry columns and its roof slab
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) frustum([gx + sx * 6, 55.6, z + sz * 5], [gx + sx * 6, 70, z + sz * 5], 1.3, 1.1, fluted(6));
    box([gx, 71, z], [8.4, 1.2, 7.4], sh);
    for (const sx of [-1, 1]) {
      capsule3([gx + sx * 6, 66, z + 5], [gx, 69.4, z + 5], 1, sh);
    }
    raw(X.slate, o);
    pyramid([gx, 84, z], 8.6, 12, 7.6, 4, (l, qx, qy) => clamp(0.3 + 0.46 * l + (floor(qy * 0.8) % 2 ? -0.06 : 0), 0.05, 0.95));
    // the bell
    raw(X.gold, o);
    capsule3([gx, 70, z], [gx, 67, z], 0.5, goldSh);
    frustum([gx, 66.6, z], [gx, 59.6, z], 2.6, 5, goldSh);
    ball([gx, 66.6, z], [2.6, 1.4, 2.6], goldSh);
    frustum([gx, 59.6, z], [gx, 59, z], 5.4, 5.4, goldSh);
    ball([gx, 58.4, z], 0.9, goldSh);
    // spire tip and weathervane pigeon
    capsule3([gx, 95, z], [gx, 102, z], 0.4, goldSh);
    ball([gx, 96.5, z], 1, goldSh);
    goldBird([gx, 102, z], 0.7, 1);
    // windows and the clock
    raw(X.dark, o);
    for (const h of [18, 34]) {
      box([gx, h, z + 6.1], [1.6, 3, 0.4], () => 0.12);
      ball([gx, h + 3, z + 6.1], [1.6, 1.6, 0.4], () => 0.12);
    }
    raw(X.marble, o);
    frustum([gx, 45, z + 6], [gx, 45, z + 6.7], 4.4, 4.4, softSh);
    raw(X.gold, o);
    model([gx, 45, z + 6.7]);
    blob3([0, 0, 0], 6, (x, y, w) => sdTorus(x, w, y, 4.4, 0.5), goldSh, { steps: 30, ao: 0 });
    model();
    raw(X.dark, o);
    capsule3([gx, 45, z + 7], [gx, 48, z + 7], 0.35, () => 0.1);
    capsule3([gx, 45, z + 7], [gx + 2, 45.8, z + 7], 0.35, () => 0.1);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      ball([gx + cos(a) * 3.6, 45 + sin(a) * 3.6, z + 6.8], 0.3, () => 0.1);
    }
    // door, ivy, flower box
    raw(P.wood, o);
    box([gx, 4, z + 8.1], [2.6, 4, 0.4], (l, qx, qy, qz, nv, up, spec, wx) => clamp(0.34 + 0.4 * l + (sin(wx * 3) > 0.7 ? -0.1 : 0), 0.05, 0.9));
    raw(P.leaf, o);
    const R = rng(808);
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1;
      ball([gx + s * (7.6 - R() * 2), 2 + R() * (20 - i * 0.3), z + 7.6], 1.3 + R() * 0.4, leafSh);
    }
    raw(D.rose, o);
    for (let i = 0; i < 6; i++) ball([gx + (i - 2.5) * 1.6, 15.2, z + 7.8], 0.9, lit(0.4, 0.42, 0.2));
    glowAt(t, [gx, 61, z + 2], 12, [1, 0.85, 0.5], 0.24);
  };
}

// 달 문: a round marble moon gate on a stepped plinth with a gold inlay ring; through it a night
// sky with a gold crescent and stars; two small stone lanterns at its feet
function moongate(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const ch = 30;
    const o = ord();
    raw(X.marble, o);
    box([gx, 1.4, z], [22, 1.4, 7], stoneSh);
    box([gx, 3.6, z], [18, 1, 5.6], sh);
    // the ring standing up, facing us
    model([gx, ch, z]);
    blob3([0, 0, 0], 30, (x, y, w) => {
      const r = hypot(x, y);
      return hypot(r - 22, w * 0.9) - 4.4;
    }, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.34 + 0.44 * l + (sin(atan2(wy - ch, wx - gx) * 18) > 0.85 ? -0.06 : 0), 0.05, 0.97), { steps: 48, ao: 0.2 });
    model();
    raw(X.gold, o);
    model([gx, ch, z + 3.6]);
    blob3([0, 0, 0], 28, (x, y, w) => hypot(hypot(x, y) - 22, w) - 0.7, goldSh, { steps: 40, ao: 0 });
    model();
    // keystone and two cloud-scroll bases
    raw(X.gold, o);
    ball([gx, ch + 26.6, z + 1], [2.4, 3, 2], goldSh);
    raw(X.marble, o);
    for (const s of [-1, 1]) ball([gx + s * 17, 7.4, z + 1], [5, 3.6, 4.4], softSh);
    // the night through the gate
    raw(X.night, o);
    frustum([gx, ch, z - 0.6], [gx, ch, z + 0.6], 18.6, 18.6, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + (wy - ch + 18) / 36 * 0.4 + (fbm2(wx * 0.15, wy * 0.15, 2) - 0.5) * 0.2, 0.02, 0.9));
    raw(X.gold, o);
    const mc = [gx - 6, ch + 7, z + 0.9];
    card3(mc, [5.4, 0, 0], [0, 5.4, 0], (a, b) => a * a + b * b < 1 && (a - 0.45) ** 2 + (b - 0.2) ** 2 > 0.62, 0.86);
    raw(P.white, o);
    const R = rng(515);
    for (let i = 0; i < 16; i++) {
      const a = R() * TAU;
      const r = 4 + R() * 13;
      const sx = gx + cos(a) * r;
      const sy = ch + sin(a) * r;
      if (hypot(sx - mc[0], sy - mc[1]) < 6.4) continue;
      const big = i < 4;
      if (big) {
        raw(X.gold, o);
        card3([sx, sy, z + 0.9], [1.6, 0, 0], [0, 1.6, 0], (a2, b2) => abs(a2) * abs(b2) < 0.06 || abs(a2) + abs(b2) < 0.5, 0.9);
        raw(P.white, o);
      } else ball([sx, sy, z + 0.8], 0.45, () => 0.95);
    }
    // stone lanterns
    for (const s of [-1, 1]) {
      const lx = gx + s * 27;
      raw(P.granite, o);
      frustum([lx, 0, z + 3], [lx, 2, z + 3], 3, 2.6, sh);
      frustum([lx, 2, z + 3], [lx, 9, z + 3], 1.2, 1.2, sh);
      box([lx, 11, z + 3], [2.6, 2, 2.6], sh);
      pyramid([lx, 14.4, z + 3], 4.4, 1.8, 4.4, 4, sh);
      raw(X.flame, o);
      box([lx, 11, z + 5.7], [1.4, 1.2, 0.2], () => 0.82);
      glowAt(t, [lx, 11, z + 6], 8, [1, 0.75, 0.42], 0.3);
    }
    glowAt(t, [gx, ch, z + 2], 22, [0.45, 0.55, 1], 0.18);
    glowAt(t, [mc[0], mc[1], z + 2], 10, [1, 0.9, 0.5], 0.3);
  };
}

// 별 관측소: on its own floating rock in the sky: a round stone tower with a balcony, a white dome
// with an open slit and a brass telescope pointing at the sky, lit windows, a star-map flag
function observatory(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const b = 20;
    const o = ord();
    // the rock: strata body to a point, grass top, roots
    raw(X.rock, o);
    frustum([gx, b - 1, z], [gx, b - 10, z], 20, 15, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.34 + 0.42 * l + sin(wy * 1.3) * 0.08, 0.05, 0.9));
    frustum([gx, b - 10, z], [gx, 1, z], 15, 2.5, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.28 + 0.42 * l + sin(wy * 1.3) * 0.08, 0.05, 0.9));
    raw(X.castle, o);
    const R = rng(66);
    for (let i = 0; i < 6; i++) {
      const a = 0.3 + (i / 6) * 2.6;
      ball([gx + cos(a) * 16, b - 4 - R() * 6, z + sin(a) * 12], [3.6, 2.8, 3], sh);
    }
    raw(X.meadow, o);
    ball([gx, b, z], [21, 2.8, 16], leafSh);
    raw(D.bark, o);
    for (let i = 0; i < 5; i++) {
      const rx = gx - 10 + i * 5;
      capsule3([rx, b - 10 - (i % 2) * 3, z + 12], [rx + (R() - 0.5) * 3, b - 18 - R() * 4, z + 12], 0.4, () => 0.3);
    }
    // tower
    raw(X.castle, o);
    frustum([gx, b, z], [gx, b + 26, z], 11, 10, masonry(3.4, 7, 0.3, 0.46));
    frustum([gx, b + 26, z], [gx, b + 28, z], 13, 13, sh);
    raw(X.gold, o);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU;
      capsule3([gx + cos(a) * 12.6, b + 28, z + sin(a) * 12.6], [gx + cos(a) * 12.6, b + 31, z + sin(a) * 12.6], 0.3, goldSh);
    }
    model([gx, b + 31, z]);
    blob3([0, 0, 0], 16, (x, y, w) => sdTorus(x, y, w, 12.6, 0.4), goldSh, { steps: 30, ao: 0 });
    model();
    // dome with its slit
    raw(X.marble, o);
    frustum([gx, b + 28, z], [gx, b + 30, z], 10, 10, sh);
    ball([gx, b + 30, z], [10, 10, 10], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.34 + 0.46 * l + (sin(atan2(wz - z, wx - gx) * 10) > 0.85 ? -0.06 : 0), 0.05, 0.98));
    raw(X.dark, o);
    box([gx + 3, b + 36, z + 6.4], [2, 5, 1.6], () => 0.1, rotZ(-0.55));
    raw(X.copper, o);
    frustum([gx + 1, b + 33, z + 7], [gx + 15, b + 45, z + 8], 1.8, 2.6, gloss);
    frustum([gx + 15, b + 45, z + 8], [gx + 16, b + 45.9, z + 8], 2.9, 2.9, gloss);
    raw(X.gold, o);
    frustum([gx + 6, b + 37.3, z + 7.4], [gx + 7, b + 38.2, z + 7.4], 2.2, 2.2, goldSh);
    ball([gx, b + 40.4, z], 1.2, goldSh);
    // lit windows and a door
    raw(X.flame, o);
    for (const [dx, h] of [[-4, 10], [4, 17]]) {
      box([gx + dx, b + h, z + 10 - abs(dx) * 0.2], [1.3, 2, 0.4], () => 0.82);
      glowAt(t, [gx + dx, b + h, z + 11], 7, [1, 0.8, 0.45], 0.3);
    }
    raw(P.wood, o);
    box([gx, b + 3.6, z + 11], [2.4, 3.6, 0.4], sh);
    // flag with a star
    raw(X.gold, o);
    capsule3([gx - 8, b + 30, z], [gx - 8, b + 44, z], 0.4, goldSh);
    raw(X.navy ?? X.slate, o);
    box([gx - 4.6, b + 41.6, z], [3.4, 2.2, 0.2], sh);
    raw(X.gold, o);
    ball([gx - 4.6, b + 41.6, z + 0.4], 0.8, () => 0.9);
  };
}

// 불새 둥지: a tall fluted marble pillar with gold capitals rising from red flowers, carrying a
// big woven gold nest; inside, three glowing eggs; flame feathers fan up round it like a crown
function phoenixnest(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const ph = 34;
    const o = ord();
    raw(X.marble, o);
    frustum([gx, 0, z], [gx, 2.4, z], 8.4, 8, stoneSh);
    frustum([gx, 2.4, z], [gx, 5, z], 6, 5.4, softSh);
    frustum([gx, 5, z], [gx, ph - 3, z], 3.8, 3.4, fluted(10));
    frustum([gx, ph - 3, z], [gx, ph, z], 3.6, 8, softSh);
    raw(X.gold, o);
    frustum([gx, 5, z], [gx, 6, z], 4.6, 4.6, goldSh);
    frustum([gx, ph - 4, z], [gx, ph - 3, z], 4.4, 4.4, goldSh);
    // a gold vine spiralling up the pillar
    for (let i = 0; i < 26; i++) {
      const h = 6 + i;
      const a = h * 0.55;
      ball([gx + cos(a) * 3.8, h, z + sin(a) * 3.8], 0.6, goldSh);
      if (i % 5 === 2) ball([gx + cos(a) * 4.4, h + 0.4, z + sin(a) * 4.4], [1.2, 0.6, 0.6], goldSh, rotY(-a));
    }
    // the nest: a deep bowl of woven twigs (brown, with gold strands) flaring out over the capital,
    // loose twig ends sticking out of the rim
    const R = rng(1303);
    const nh = ph;
    const bowl = (h) => 5 + (h / 9) ** 0.8 * 7.6;
    raw(D.bark, o);
    frustum([gx, nh, z], [gx, nh + 9, z], bowl(0), bowl(9), (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const a = atan2(wz - z, wx - gx);
      return clamp(0.3 + 0.44 * l + (sin(a * 22 + wy * 1.6) > 0.4 ? 0.1 : -0.04) + (sin(a * 22 - wy * 1.6) > 0.7 ? -0.1 : 0), 0.04, 0.95);
    });
    for (let i = 0; i < 70; i++) {
      const h = R() * 9;
      const a = R() * TAU;
      const r = bowl(h) + 0.4;
      const a1 = a + 0.5 + R() * 0.4;
      const h1 = clamp(h + (R() - 0.5) * 3, 0, 9.4);
      raw(i % 4 === 0 ? X.gold : i % 2 ? D.bark : D.wicker, o);
      capsule3([gx + cos(a) * r, nh + h, z + sin(a) * r * 0.96], [gx + cos(a1) * bowl(h1), nh + h1, z + sin(a1) * bowl(h1) * 0.96], 0.55, i % 4 === 0 ? goldSh : sh);
    }
    raw(D.wicker, o);
    model([gx, nh + 9, z]);
    blob3([0, 0, 0], 18, (x, y, w) => sdTorus(x, y, w, 12.4, 1.6), (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.34 + 0.44 * l + (sin(atan2(wz - z, wx - gx) * 30) > 0.3 ? 0.08 : -0.06), 0.04, 0.95), { steps: 40, ao: 0.2 });
    model();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + R() * 0.3;
      const out = 4 + R() * 4;
      raw(i % 3 ? D.bark : X.gold, o);
      capsule3([gx + cos(a) * 12, nh + 9 + (R() - 0.5), z + sin(a) * 12], [gx + cos(a) * (12 + out), nh + 9 + (R() - 0.3) * 4, z + sin(a) * (12 + out)], 0.45, sh);
    }
    // the nest's hollow, dark, three glowing eggs in it
    raw(D.bark, o);
    frustum([gx, nh + 9.2, z], [gx, nh + 9.6, z], 11, 11, () => 0.14);
    for (const [dx, dz, s] of [[-3, 1.4, 1], [3, 0.6, 0.95], [0, 4, 0.9]]) {
      raw(X.flame, o);
      ball([gx + dx, nh + 10 + 1.4 * s, z + dz], [2.6 * s, 3.2 * s, 2.6 * s], (l, qx, qy, qz, nv, up) => clamp(0.62 + 0.26 * l + 0.1 * max(0, up), 0.4, 1));
    }
    // plumes of flame rising from the back of the nest, curling apart at the tops
    for (let k = 0; k < 5; k++) {
      const sx = (k - 2) * 3.4;
      const L = 16 + (2 - abs(k - 2)) * 6;
      const base = [gx + sx * 0.8, nh + 9, z - 4];
      let p = base;
      for (let s = 1; s <= 7; s++) {
        const u = s / 7;
        const q = [base[0] + sx * u * u * 0.9 + sin(u * 4 + k) * 1.2, base[1] + L * u, base[2] - u * 2];
        raw(u < 0.3 ? P.red : X.flame, o);
        frustum(p, q, 2.6 * (1 - u * 0.5) + 0.2, 2.6 * (1 - u * 0.8) + 0.15, (l) => clamp(0.44 + 0.28 * l + u * 0.32, 0.2, 1));
        p = q;
      }
      raw(X.gold, o);
      ball(p, 0.7, goldSh);
    }
    // embers rising
    raw(X.flame, o);
    for (let i = 0; i < 8; i++) ball([gx + (R() - 0.5) * 20, nh + 24 + R() * 16, z + (R() - 0.5) * 6], 0.7, () => 0.95);
    // red flowers round the foot
    raw(P.leaf, o);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      ball([gx + cos(a) * 9.4, 1.6, z + sin(a) * 7], 2, leafSh);
    }
    raw(P.red, o);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.2;
      ball([gx + cos(a) * 9.6, 3.2, z + sin(a) * 7.2], 1, lit(0.42, 0.4, 0.2));
    }
    glowAt(t, [gx, nh + 12, z + 2], 16, [1, 0.55, 0.2], 0.26);
    glowAt(t, [gx, nh + 22, z - 4], 14, [1, 0.7, 0.3], 0.18);
  };
}

// 황금 비둘기장: a gilded dovecote palace on marble steps: a round two-tier white hall banded
// in gold, rows of round doorways with gold perches, a gold onion dome with a spire, four
// turrets with gold caps and pennants, a balcony rail, gems set in the walls
function goldenloft(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const o = ord();
    raw(X.marble, o);
    box([gx, 1.2, z], [30, 1.2, 15], stoneSh);
    box([gx, 3.4, z], [27, 1, 13], stoneSh);
    box([gx, 5.2, z + 13.6], [8, 0.8, 1.4], sh);
    // tier one
    frustum([gx, 4.4, z], [gx, 28, z], 18, 17, softSh);
    raw(X.gold, o);
    for (const h of [5, 16, 27.4]) frustum([gx, h - 0.6, z], [gx, h + 0.6, z], 18.4 - h * 0.04, 18.4 - h * 0.04, goldSh);
    frustum([gx, 28, z], [gx, 30.4, z], 20, 19, goldSh);
    // doorways round the front of tier one, two rows, gold perch under each
    const doors = (h, r, n, from, to, s) => {
      for (let k = 0; k < n; k++) {
        const a = from + (k / (n - 1)) * (to - from);
        const c = [gx + cos(a) * r, h, z + sin(a) * r];
        raw(X.dark, o);
        ball(c, [1.6 * s, 2 * s, 0.6], () => 0.08, rotY(-a + PI / 2));
        raw(X.gold, o);
        model(c, rotY(-a + PI / 2));
        blob3([0, 0, 0], 3.4 * s, (x, y, w) => hypot(hypot(x / 1.6, y / 2) * 1.8 - 3.6 * s, w) - 0.45, goldSh, { steps: 30, ao: 0 });
        model();
        capsule3([c[0] + cos(a) * 1.2, h - 2.6 * s, c[2] + sin(a) * 1.2], [c[0] + cos(a) * 3, h - 2.6 * s, c[2] + sin(a) * 3], 0.4, goldSh);
      }
    };
    doors(11, 17.6, 7, PI * 0.12, PI * 0.88, 1);
    doors(22, 17.2, 7, PI * 0.12, PI * 0.88, 1);
    // the big front door
    raw(X.velvet, o);
    box([gx, 9, z + 17.6], [3, 4, 0.6], softSh);
    ball([gx, 13, z + 17.6], [3, 3, 0.6], softSh);
    raw(X.gold, o);
    box([gx, 9, z + 18.2], [0.3, 4, 0.2], goldSh);
    // tier two
    raw(X.marble, o);
    frustum([gx, 30.4, z], [gx, 46, z], 12.4, 11.6, softSh);
    raw(X.gold, o);
    frustum([gx, 45.6, z], [gx, 47.6, z], 14, 13.4, goldSh);
    doors(38.6, 12.2, 5, PI * 0.18, PI * 0.82, 0.9);
    // balcony rail on tier one's roof
    for (let k = 0; k < 22; k++) {
      const a = PI * 0.02 + (k / 21) * PI * 0.96;
      capsule3([gx + cos(a) * 18.6, 30.4, z + sin(a) * 18.6], [gx + cos(a) * 18.6, 33.4, z + sin(a) * 18.6], 0.35, goldSh);
    }
    model([gx, 33.6, z]);
    blob3([0, 0, 0], 22, (x, y, w) => sdTorus(x, y, w, 18.6, 0.5), goldSh, { steps: 30, ao: 0 });
    model();
    // onion dome and spire
    ball([gx, 53, z], [11, 9, 11], (l, qx, qy, qz) => clamp(0.32 + 0.48 * l + (sin(atan2(qz, qx) * 8) > 0.8 ? -0.08 : 0), 0.05, 0.98));
    frustum([gx, 59, z], [gx, 66, z], 6, 0.8, goldSh);
    ball([gx, 67, z], 1.4, goldSh);
    capsule3([gx, 67, z], [gx, 72, z], 0.4, goldSh);
    goldBird([gx, 72, z], 0.8, 1, true);
    // gems in tier two
    for (let k = 0; k < 4; k++) {
      const a = PI * 0.25 + (k / 3) * PI * 0.5;
      raw(k % 2 ? X.velvet : X.teal, o);
      ball([gx + cos(a) * 12.4, 43, z + sin(a) * 12.4], 0.9, gloss);
    }
    // four turrets
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const tx = gx + sx * 24;
      const tz = z + sz * 10;
      raw(X.marble, o);
      frustum([tx, 4.4, tz], [tx, 34, tz], 4.4, 4, softSh);
      raw(X.gold, o);
      frustum([tx, 33.6, tz], [tx, 35, tz], 5, 5, goldSh);
      frustum([tx, 35, tz], [tx, 46, tz], 5, 0.4, goldSh);
      capsule3([tx, 46, tz], [tx, 51, tz], 0.3, goldSh);
      raw(sx < 0 ? P.red : X.slate, o);
      box([tx + 2.6, 49.8, tz], [2.4, 1.1, 0.2], sh, rotZ(-0.12));
      raw(X.dark, o);
      for (const h of [14, 24]) ball([tx, h, tz + 4.2], [1.1, 1.6, 0.4], () => 0.08);
    }
    glowAt(t, [gx, 53, z + 6], 20, [1, 0.85, 0.5], 0.16);
  };
}

// 구름 고래: a sky-blue whale with a pale belly, floating beside the island with clouds on its
// back, a little garden of flowers riding there, a blowhole spout of cloud; it bobs and waves its
// tail
function skywhale(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const ph = (t / 3) * TAU;
    const h = 40 + sin(ph) * 1.2;
    const tailA = sin(ph) * 0.18;
    const o = ord();
    raw(X.whale, o);
    // body: head to the right, smooth union of ellipsoids down to the tail stock
    model([gx, h, z]);
    blob3([0, 0, 0], 46, (x, y, w) => {
      let d = sdEll(x - 6, y, w, 24, 11.5, 12);
      d = smin(d, sdEll(x - 18, y + 1, w, 13, 10, 11), 4);
      d = smin(d, sdEll(x + 14, y + 1, w, 16, 7.6, 8), 5);
      d = smin(d, sdEll(x + 28, y + 2.4, w, 10, 3.6, 4), 4);
      return d;
    }, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const ly = wy - h;
      const belly = ly < -3 ? 0.18 + (sin(wz * 1.6) > 0.5 ? -0.06 : 0) : 0;
      return clamp(0.3 + 0.44 * l + belly + 0.1 * max(0, up), 0.05, 0.98);
    }, { steps: 56, ao: 0.25 });
    model();
    // the tail flukes
    model([gx - 38, h + 4, z], rotZ(tailA));
    ball([0, 0, -5], [4.6, 1.4, 6.4], softSh, rotY(0.5));
    ball([0, 0, 5], [4.6, 1.4, 6.4], softSh, rotY(-0.5));
    model();
    // pectoral fin, eye, mouth
    ball([gx + 10, h - 7, z + 10], [6, 1.6, 3], softSh, rotZ(-0.5));
    raw(X.dark, o);
    ball([gx + 20, h + 1, z + 9.6], [1.4, 1.6, 0.6], () => 0.1);
    raw(P.white, o);
    ball([gx + 20.4, h + 1.6, z + 10.1], 0.45, () => 0.95);
    raw(X.dark, o);
    for (let k = 0; k < 8; k++) ball([gx + 30 - k * 2.4, h - 3.4 - k * 0.3, z + 8.8 - k * 0.2], 0.35, () => 0.18);
    // cheek blush
    raw(D.blossom, o);
    ball([gx + 23, h - 2.6, z + 9], [2, 1, 0.4], () => 0.66);
    // cloud mantle on the back, a garden riding in it
    raw(X.cloud, o);
    const R = rng(4441);
    for (let i = 0; i < 16; i++) {
      const dx = -20 + i * 2.8;
      const top = 10 - abs(dx - 4) * 0.22;
      ball([gx + dx, h + top + R() * 1.6, z + (R() - 0.5) * 8], 3.4 + R() * 1.8, cloudSh);
    }
    raw(X.meadow, o);
    ball([gx + 2, h + 13, z], [8, 1.4, 5], leafSh);
    raw(D.bark, o);
    capsule3([gx, h + 13, z - 1], [gx - 0.6, h + 21, z - 1], 0.6, sh);
    raw(D.blossom, o);
    for (let i = 0; i < 6; i++) ball([gx - 0.6 + (R() - 0.5) * 6, h + 22 + R() * 3, z - 1 + (R() - 0.5) * 4], 2, leafSh);
    for (const [m, dx] of [[P.yellow, 5], [D.rose, 7], [P.white, 3.6], [P.violet, 8.4]]) {
      raw(m, o);
      ball([gx + dx, h + 14.6, z + 2.4], 0.9, lit(0.4, 0.42, 0.2));
    }
    // the spout: a fountain of cloud drops from the blowhole
    raw(X.cloud, o);
    for (let k = 0; k < 6; k++) ball([gx + 14, h + 13 + k * 2.4, z], 1.4 + k * 0.1, cloudSh);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      const u = k / 3;
      ball([gx + 14 + s * (2 + u * 6), h + 27 - u * u * 6, z], 1.8 - u * 0.6, cloudSh);
    }
  };
}

// 하늘 성: the crown of the aviary: a castle on its own floating rock: rock in strata tapering into
// the clouds, hanging roots and a thin fall off its side; curtain walls with crenellations and a
// gate, a tall keep with a slate roof, three round towers with blue cones, red banners, gold
// finials, lit windows
function skycastle(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const b = 28;
    const o = ord();
    const R = rng(7007);
    // the rock
    raw(X.rock, o);
    const strata = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.42 * l + sin((wy + fbm2(wx * 0.1, 1, 2) * 5) * 1.1) * 0.08, 0.04, 0.9);
    frustum([gx, b - 1, z], [gx, b - 12, z], 36, 28, strata);
    frustum([gx, b - 12, z], [gx, b - 22, z], 28, 15, strata);
    frustum([gx, b - 22, z], [gx, 1, z], 15, 2, strata);
    raw(X.castle, o);
    for (let i = 0; i < 10; i++) {
      const a = 0.2 + (i / 10) * 2.8;
      ball([gx + cos(a) * (30 - (i % 3) * 6), b - 6 - (i % 3) * 7, z + sin(a) * (20 - (i % 3) * 4)], [4.6, 3.4, 3.6], sh);
    }
    raw(X.meadow, o);
    ball([gx, b, z], [37, 3, 24], leafSh);
    raw(D.bark, o);
    for (let i = 0; i < 9; i++) {
      const rx = gx - 24 + i * 6;
      const top = b - 12 - (i % 3) * 4;
      capsule3([rx, top, z + 18], [rx + (R() - 0.5) * 4, top - 6 - R() * 8, z + 18], 0.45, () => 0.3);
    }
    raw(P.leaf, o);
    for (let i = 0; i < 14; i++) {
      const rx = gx - 30 + R() * 60;
      ball([rx, b - 2 - R() * 8, z + 20 + R() * 2], 1.4, leafSh);
    }
    // a thin fall off the right side
    raw(P.water, o);
    for (let k = 0; k < 14; k++) ball([gx + 33 + k * 0.1, b - 1 - k * 2.2, z + 6], [1.4, 1.6, 1], (l) => clamp(0.74 + 0.2 * l, 0.3, 1));
    raw(X.cloud, o);
    for (let k = 0; k < 4; k++) ball([gx + 33 + (k - 1.5) * 2.6, 2 + (k % 2) * 2, z + 6], 3, cloudSh);
    // curtain wall: four sides with crenellations
    raw(X.castle, o);
    const wall = (x0, z0, x1, z1, hgt) => {
      const len = hypot(x1 - x0, z1 - z0);
      const a = atan2(z1 - z0, x1 - x0);
      box([(x0 + x1) / 2, b + hgt / 2, (z0 + z1) / 2], [len / 2, hgt / 2, 2], masonry(3, 6, 0.3, 0.46), rotY(-a));
      const n = floor(len / 4);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        box([x0 + (x1 - x0) * u, b + hgt + 1.2, z0 + (z1 - z0) * u], [1.2, 1.2, 2.1], sh, rotY(-a));
      }
    };
    wall(gx - 26, z - 12, gx + 26, z - 12, 14);
    wall(gx - 26, z - 12, gx - 26, z + 14, 12);
    wall(gx + 26, z - 12, gx + 26, z + 14, 12);
    wall(gx - 26, z + 14, gx - 7, z + 14, 12);
    wall(gx + 7, z + 14, gx + 26, z + 14, 12);
    // gatehouse
    box([gx, b + 9, z + 15], [7, 9, 3], masonry(3, 6, 0.3, 0.46));
    for (const s of [-1, 1]) box([gx + s * 5.2, b + 19.4, z + 15], [1.6, 1.4, 3], sh);
    raw(X.dark, o);
    box([gx, b + 4.4, z + 18.2], [3.4, 4.4, 0.3], (l, qx, qy) => (abs(qx % 1.4) < 0.3 || abs(qy % 1.4) < 0.3 ? 0.3 : 0.06));
    ball([gx, b + 8.8, z + 18.2], [3.4, 3.4, 0.3], () => 0.06);
    // keep
    raw(X.marble, o);
    box([gx - 3, b + 24, z - 2], [11, 24, 8], masonry(3.4, 7, 0.32, 0.44));
    for (const sx of [-1, 1]) for (const k of [0, 1, 2]) box([gx - 3 + sx * 11 + (sx < 0 ? -0.4 : 0.4), b + 30 - k * 0.0, z - 2 - 6 + k * 6], [0.5, 1.2, 0.5], sh);
    raw(X.slate, o);
    pyramid([gx - 3, b + 58, z - 2], 13, 10, 10, 4, (l, qx, qy) => clamp(0.3 + 0.46 * l + (floor(qy * 0.9) % 2 ? -0.06 : 0), 0.05, 0.95));
    raw(X.gold, o);
    capsule3([gx - 3, b + 67, z - 2], [gx - 3, b + 76, z - 2], 0.5, goldSh);
    ball([gx - 3, b + 69, z - 2], 1.2, goldSh);
    raw(P.red, o);
    box([gx + 1.6, b + 73.6, z - 2], [4.4, 2, 0.25], sh, rotZ(-0.08));
    raw(X.gold, o);
    ball([gx + 1, b + 73.6, z - 1.6], 0.8, () => 0.9);
    // keep windows (lit), a balcony
    for (const [dx, h] of [[-8, 30], [2, 30], [-3, 40], [-8, 14], [2, 14]]) {
      raw(X.dark, o);
      box([gx - 3 + dx, b + h, z + 6.2], [1.6, 2.6, 0.3], () => 0.1);
      ball([gx - 3 + dx, b + h + 2.6, z + 6.2], [1.6, 1.6, 0.3], () => 0.1);
      raw(X.flame, o);
      box([gx - 3 + dx, b + h - 0.6, z + 6.4], [1, 1.6, 0.2], () => 0.78);
      glowAt(t, [gx - 3 + dx, b + h, z + 7], 6, [1, 0.8, 0.45], 0.26);
    }
    // three round towers
    for (const [tx, tz, th, r] of [[gx - 26, z - 12, 44, 6.4], [gx + 26, z - 12, 38, 5.6], [gx + 24, z + 13, 30, 5.2], [gx - 24, z + 13, 26, 4.6]]) {
      raw(X.castle, o);
      frustum([tx, b, tz], [tx, b + th, tz], r, r - 0.5, masonry(3, 7, 0.3, 0.46));
      frustum([tx, b + th, tz], [tx, b + th + 2, tz], r + 1.2, r + 1.2, sh);
      raw(X.blue, o);
      frustum([tx, b + th + 2, tz], [tx, b + th + 2 + r * 2.4, tz], r + 1.6, 0.4, (l, qx, qy, qz) => clamp(0.32 + 0.46 * l + (sin(atan2(qz, qx) * 10) > 0.7 ? -0.07 : 0), 0.05, 0.96));
      raw(X.gold, o);
      ball([tx, b + th + 2 + r * 2.4, tz], 0.9, goldSh);
      capsule3([tx, b + th + 2 + r * 2.4, tz], [tx, b + th + 8 + r * 2.4, tz], 0.35, goldSh);
      raw(P.red, o);
      box([tx + 2.4, b + th + 6.6 + r * 2.4, tz], [2.4, 1, 0.2], sh, rotZ(-0.12));
      raw(X.dark, o);
      ball([tx, b + th * 0.6, tz + r - 0.2], [1, 1.8, 0.4], () => 0.08);
    }
    // hanging banners on the front wall
    for (const s of [-1, 1]) {
      raw(P.red, o);
      box([gx + s * 15, b + 8, z + 16.3], [2.6, 5.4, 0.2], (l, qx, qy) => clamp(0.36 + 0.4 * l + (abs(qx) < 0.6 ? 0.1 : 0), 0.05, 0.95));
      raw(X.gold, o);
      ball([gx + s * 15, b + 8, z + 16.6], 1, goldSh);
      box([gx + s * 15, b + 13.4, z + 16.5], [2.9, 0.3, 0.3], goldSh);
    }
    // little trees inside the walls' corners and a gold dove over the gate
    raw(P.leaf, o);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) ball([gx + s * 19 + (R() - 0.5) * 5, b + 3 + R() * 3, z + 8 + (R() - 0.5) * 4], 2.4, leafSh);
    raw(X.gold, o);
    goldBird([gx, b + 21, z + 16], 0.8, 1, true);
  };
}

// a floating islet: an earth body in strata tapering down into the clouds, rocks on its sides,
// a grass top at height h, roots hanging under it
function floatIslet(X, P, D, o, x, z, h, r, seed) {
  const R = rng(seed);
  const strata = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.32 + 0.42 * l + sin((wy + fbm2(wx * 0.1, 1, 2) * 4) * 1.2) * 0.08, 0.04, 0.9);
  raw(X.rock, o);
  frustum([x, h - 1, z], [x, h * 0.5, z], r, r * 0.72, strata);
  frustum([x, h * 0.5, z], [x, 1, z], r * 0.72, 2, strata);
  raw(X.castle, o);
  for (let i = 0; i < 6; i++) {
    const a = 0.2 + (i / 6) * 2.8;
    ball([x + cos(a) * r * 0.8, h * (0.55 + R() * 0.3), z + sin(a) * r * 0.6], [r * 0.16, r * 0.12, r * 0.14], sh);
  }
  raw(X.meadow, o);
  ball([x, h, z], [r * 1.04, 2.6, r * 0.82], leafSh);
  raw(D.bark, o);
  for (let i = 0; i < 5; i++) {
    const rx = x - r * 0.5 + i * r * 0.25;
    const top = h * 0.4 - (i % 2) * 2;
    capsule3([rx, top, z + r * 0.4], [rx + (R() - 0.5) * 3, top - 4 - R() * 5, z + r * 0.4], 0.4, () => 0.3);
  }
}
const starMask = (a, b) => {
  const r = hypot(a, b);
  const th = atan2(b, a);
  return r < 0.42 + 0.58 * (0.5 + 0.5 * cos(5 * th - PI / 2)) ** 3;
};

// 하늘 등대: a slim red-and-white lighthouse on its own rock islet: a stone foot, a gallery with
// a gold rail, a glass lantern room with a bright lamp, a red cap and vane; a keeper's cottage
function skylighthouse(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const b = 14;
    const lx = gx + 2;
    const o = ord();
    floatIslet(X, P, D, o, gx, z, b, 16, 51);
    // keeper's cottage behind, to the left
    raw(X.marble, o);
    box([gx - 9, b + 4, z - 5], [4.6, 4, 3.6], softSh);
    raw(P.red, o);
    pyramid([gx - 9, b + 10.2, z - 5], 6, 2.4, 5, 4, sh);
    raw(X.dark, o);
    box([gx - 9, b + 3, z - 1.3], [1.2, 2.4, 0.2], () => 0.12);
    raw(X.flame, o);
    box([gx - 12, b + 5, z - 1.3], [1, 1, 0.2], () => 0.8);
    // the tower, banded red and white
    raw(X.castle, o);
    frustum([lx, b, z], [lx, b + 3.4, z], 7.6, 7.2, stoneSh);
    raw(X.marble, o);
    skin3((qx, qy, qz, wx, wy) => (floor((wy - b - 3.4) / 7.4) % 2 ? P.red : undefined));
    frustum([lx, b + 3.4, z], [lx, b + 46, z], 6, 4.2, (l, qx, qy, qz, nv, up, spec) => clamp(0.32 + 0.48 * l + 0.2 * max(0, spec) ** 8, 0.05, 0.98));
    skin3(null);
    raw(X.dark, o);
    for (const h of [12, 24, 36]) box([lx, b + h, z + 5.6 - h * 0.035], [0.9, 1.5, 0.3], () => 0.1);
    raw(P.wood, o);
    box([lx, b + 6, z + 6.7], [1.6, 2.6, 0.3], sh);
    // gallery and rail
    raw(X.castle, o);
    frustum([lx, b + 45.6, z], [lx, b + 47.4, z], 4.4, 7, sh);
    raw(X.gold, o);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU;
      capsule3([lx + cos(a) * 6.6, b + 47.4, z + sin(a) * 6.6], [lx + cos(a) * 6.6, b + 50, z + sin(a) * 6.6], 0.3, goldSh);
    }
    model([lx, b + 50.2, z]);
    blob3([0, 0, 0], 9, (x, y, w) => sdTorus(x, y, w, 6.6, 0.35), goldSh, { steps: 30, ao: 0 });
    model();
    // lantern room: glass, gold mullions, the lamp inside showing through the front
    raw(X.glass, o);
    frustum([lx, b + 47.4, z], [lx, b + 55, z], 3.8, 3.8, crySh);
    raw(X.flame, o);
    ball([lx, b + 51.2, z + 2.6], [2.2, 2.6, 1.4], () => 0.98);
    raw(X.gold, o);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.3;
      capsule3([lx + cos(a) * 3.9, b + 47.4, z + sin(a) * 3.9], [lx + cos(a) * 3.9, b + 55, z + sin(a) * 3.9], 0.35, goldSh);
    }
    raw(P.red, o);
    frustum([lx, b + 55, z], [lx, b + 56.2, z], 5, 5, sh);
    ball([lx, b + 56.2, z], [4.4, 3.6, 4.4], gloss);
    raw(X.gold, o);
    ball([lx, b + 60, z], 0.9, goldSh);
    capsule3([lx, b + 60, z], [lx, b + 64.6, z], 0.3, goldSh);
    goldBird([lx, b + 64.4, z], 0.55, 1);
    // flowers on the islet
    const R = rng(61);
    for (let i = 0; i < 10; i++) {
      raw([D.rose, P.yellow, P.white][i % 3], o);
      ball([gx + (R() - 0.5) * 24, b + 1.6, z + 4 + R() * 6], 1, lit(0.42, 0.4, 0.2));
    }
    glowAt(t, [lx, b + 51.2, z + 4], 24, [1, 0.88, 0.55], 0.42);
    for (let k = 1; k <= 3; k++) glowAt(t, [lx + k * 8, b + 51.2 + k * 0.6, z + 4], 9 - k * 1.6, [1, 0.92, 0.65], 0.28 - k * 0.05);
  };
}

// 구름 회전목마: a small merry-go-round on a cloud: a marble deck with a gold rim, a cream centre
// column, a striped pink canopy with a scalloped valance and a pennant, six gold poles carrying
// pigeon and cloud mounts at two heights; it turns slowly
function carousel(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const b = 12;
    const rot = (t / 4) * (TAU / 6);
    const o = ord();
    // the cloud it floats on
    raw(X.cloud, o);
    const R = rng(808);
    ball([gx, b - 6, z], [16, 5, 13], cloudSh);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ball([gx + cos(a) * 17, b - 3.4 + (i % 2) * 1.4, z + sin(a) * 14], 4.4 + R() * 1.6, cloudSh);
    }
    for (let i = 0; i < 5; i++) ball([gx + (i - 2) * 6, b - 10 - (i % 2) * 2, z + 4], 3.2, cloudSh);
    // deck and centre
    raw(X.marble, o);
    frustum([gx, b - 1.6, z], [gx, b + 1.6, z], 18, 18, stoneSh);
    raw(X.gold, o);
    frustum([gx, b + 1.6, z], [gx, b + 2.4, z], 18.4, 18.4, goldSh);
    raw(X.cream, o);
    frustum([gx, b + 2.4, z], [gx, b + 32, z], 4.2, 3.6, fluted(8));
    raw(X.gold, o);
    for (const h of [b + 3, b + 17, b + 31]) frustum([gx, h, z], [gx, h + 0.8, z], 4.4, 4.4, goldSh);
    // canopy, striped, turning
    raw(D.blossom, o);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(((((atan2(wz - z, wx - gx) - rot) % TAU) + TAU) % TAU) / TAU * 16) % 2 ? X.marble : undefined));
    frustum([gx, b + 31.2, z], [gx, b + 33, z], 20, 20, softSh);
    frustum([gx, b + 33, z], [gx, b + 44, z], 20, 1.6, (l, qx, qy, qz, nv, up) => clamp(0.34 + 0.44 * l + 0.1 * max(0, up), 0.05, 0.97));
    skin3(null);
    for (let k = 0; k < 24; k++) {
      const a = rot + (k / 24) * TAU;
      raw(k % 2 ? X.gold : D.blossom, o);
      ball([gx + cos(a) * 20, b + 30.6, z + sin(a) * 20], 1.7, k % 2 ? goldSh : softSh);
    }
    raw(X.gold, o);
    ball([gx, b + 44.4, z], 1.4, goldSh);
    capsule3([gx, b + 44.4, z], [gx, b + 51, z], 0.35, goldSh);
    raw(P.red, o);
    box([gx + 2.4, b + 49.6, z], [2.4, 1, 0.2], sh, rotZ(-0.1));
    // poles and mounts
    for (let k = 0; k < 6; k++) {
      const a = rot + (k / 6) * TAU;
      const px = gx + cos(a) * 12.6;
      const pz = z + sin(a) * 12.6;
      raw(X.gold, o);
      capsule3([px, b + 2.4, pz], [px, b + 30.6, pz], 0.45, goldSh);
      const hm = b + 11 + (k % 2) * 4;
      model([px, hm, pz], rotY(-(a + PI / 2)));
      if (k % 2 === 0) {
        raw(k === 2 ? X.pastel : k === 4 ? X.cloud : X.marble, o);
        ball([0, 0, 0], [4.6, 3, 2.6], softSh);
        ball([2.8, 1.8, 0], [2.4, 2.8, 2.2], softSh);
        ball([4.4, 5, 0], 2, softSh);
        for (const s of [-1, 1]) ball([-0.6, 1.8, s * 2.4], [3.4, 1.6, 0.8], softSh, rotZ(0.3));
        for (const s of [-1, 0, 1]) capsule3([-3.6, 1, 0], [-7.6, 2.8, s * 1.4], 0.8, softSh);
        raw(X.gold, o);
        capsule3([6.2, 5, 0], [7.6, 4.6, 0], 0.55, goldSh);
        raw(X.velvet, o);
        ball([0, 2.8, 0], [2.4, 0.9, 2.7], softSh);
        raw(X.dark, o);
        for (const s of [-1, 1]) ball([5.2, 5.6, s * 1.6], 0.45, () => 0.1);
      } else {
        raw(X.cloud, o);
        for (let i = -1; i <= 1; i++) ball([i * 3, (i === 0) * 1.2, 0], 3 - abs(i) * 0.4, cloudSh);
        raw(P.yellow, o);
        card3([4.8, 2, 0], [0, 0, 1.8], [0, 1.8, 0], starMask, 0.86);
      }
      model();
    }
  };
}

// 하늘 온실: a glass dome greenhouse on its own islet: a marble base wall, a dome of glass panes
// in white frames with green plants and flowers showing through, a cupola with a gold bird, a
// glass porch at the front, potted palms by the door and flower beds round it
function greenhouse(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const b = 14;
    const o = ord();
    floatIslet(X, P, D, o, gx, z, b, 27, 71);
    raw(X.marble, o);
    frustum([gx, b, z], [gx, b + 3.4, z], 18.8, 18.4, stoneSh);
    raw(X.gold, o);
    frustum([gx, b + 3.4, z], [gx, b + 4.2, z], 18.6, 18.6, goldSh);
    const base = b + 4.2;
    const panes = (wx, wy, wz, cxx, czz, b0) => {
      const a = atan2(wz - czz, wx - cxx);
      const hh = wy - b0;
      const mer = (((a / TAU) * 18) % 1 + 1) % 1;
      if (mer < 0.06 || hh % 5 < 0.45) return X.marble;
      if (hh < 13 - fbm2(wx * 0.2, wz * 0.2, 2) * 4 && fbm2(wx * 0.35, wz * 0.2 + wy * 0.25, 2) > 0.36) return hash2(floor(wx * 1.3), floor(wy * 1.3)) > 0.84 ? (hash2(floor(wx), 7) > 0.5 ? D.rose : P.yellow) : P.leaf;
      return undefined;
    };
    raw(X.glass, o);
    skin3((qx, qy, qz, wx, wy, wz) => panes(wx, wy, wz, gx, z, base));
    ball([gx, base, z], [17.6, 18, 17.6], lit(0.36, 0.34, 0.16, 0.9, 18));
    // the porch: a glass box with a pitched glass roof
    skin3((qx, qy, qz, wx, wy, wz) => (abs(wx - gx) > 4.6 || abs((wy - base) % 4.4) < 0.5 ? X.marble : (wy - base) < 4 && hash2(floor(wx), floor(wy)) > 0.6 ? P.leaf : undefined));
    box([gx, base + 3, z + 17.4], [5.2, 6, 3.2], lit(0.36, 0.34, 0.16, 0.9, 18));
    skin3(null);
    raw(X.marble, o);
    box([gx, base + 9.4, z + 17.4], [5.8, 0.6, 3.6], sh);
    raw(X.glass, o);
    pyramid([gx, base + 11.6, z + 17.4], 6, 1.8, 3.8, 4, crySh);
    raw(X.dark, o);
    box([gx, base + 2.6, z + 20.7], [2, 3.4, 0.2], () => 0.12);
    raw(X.gold, o);
    ball([gx + 1.2, base + 2.6, z + 20.9], 0.35, goldSh);
    // cupola
    raw(X.marble, o);
    frustum([gx, base + 17.2, z], [gx, base + 18.6, z], 4.4, 4.2, sh);
    raw(X.glass, o);
    skin3((qx, qy, qz, wx, wy, wz) => ((((atan2(wz - z, wx - gx) / TAU) * 8) % 1 + 1) % 1 < 0.14 ? X.marble : undefined));
    frustum([gx, base + 18.6, z], [gx, base + 22.6, z], 3.2, 3.2, crySh);
    skin3(null);
    raw(X.gold, o);
    ball([gx, base + 22.6, z], [3.6, 2.2, 3.6], goldSh);
    capsule3([gx, base + 24, z], [gx, base + 27, z], 0.3, goldSh);
    goldBird([gx, base + 26.8, z], 0.55, 1, true);
    // potted palms at the door
    for (const s of [-1, 1]) {
      const px = gx + s * 10;
      const pz = z + 20;
      raw(P.terra, o);
      frustum([px, b, pz], [px, b + 4, pz], 2, 2.6, sh);
      raw(D.bark, o);
      capsule3([px, b + 4, pz], [px + s * 0.6, b + 10, pz], 0.6, sh);
      raw(P.leaf, o);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        capsule3([px + s * 0.6, b + 10, pz], [px + s * 0.6 + cos(a) * 5, b + 8.4, pz + sin(a) * 3.4], 0.7, leafSh);
      }
    }
    // flower beds on the islet round the house
    const R = rng(717);
    for (let i = 0; i < 22; i++) {
      const a = PI * 0.08 + (i / 21) * PI * 0.84;
      const r = 21 + R() * 3;
      raw(P.leaf, o);
      ball([gx + cos(a) * r, b + 1.4, z + sin(a) * r * 0.8], 1.8, leafSh);
      raw([D.rose, P.yellow, P.violet, P.white][i % 4], o);
      ball([gx + cos(a) * r, b + 2.8, z + sin(a) * r * 0.8 + 0.6], 0.9, lit(0.42, 0.4, 0.2));
    }
    glowAt(t, [gx, base + 6, z + 8], 20, [0.85, 1, 0.8], 0.14);
  };
}

// 별자리 정원: a round raised terrace on a floating rock: a marble retaining wall with a gold band,
// a lawn of star-shaped flowers, seven star lamps tracing a constellation joined by gold lines, a
// gold armillary sphere with a crystal heart in the middle, steps down at the front
function stargarden(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const b = 10;
    const top = b + 5;
    const o = ord();
    floatIslet(X, P, D, o, gx, z, b, 25, 93);
    raw(X.marble, o);
    frustum([gx, b - 0.5, z], [gx, top - 0.6, z], 21, 20.4, masonry(2.4, 8, 0.32, 0.46));
    raw(X.gold, o);
    frustum([gx, top - 0.8, z], [gx, top, z], 20.8, 20.8, goldSh);
    raw(X.meadow, o);
    frustum([gx, top - 0.2, z], [gx, top + 0.2, z], 19.8, 19.8, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.4 + (fbm2(wx * 0.2, wz * 0.2, 2) - 0.5) * 0.3 + (hash2(floor(wx * 1.5), floor(wz * 1.5)) > 0.95 ? 0.2 : 0), 0.05, 0.98));
    // steps at the front
    raw(X.marble, o);
    for (let k = 0; k < 3; k++) box([gx, b + 1 + k * 1.4, z + 22.4 - k * 1.6], [5, 0.7, 1.2], stoneSh);
    // star flowers on short green stems, tilted to face us
    const R = rng(4747);
    const cols = [P.yellow, P.white, X.pastel, X.crystal, P.yellow];
    for (let i = 0; i < 40; i++) {
      const a = R() * TAU;
      const r = 4.5 + sqrt(R()) * 13.6;
      const fx = gx + cos(a) * r;
      const fz = z + sin(a) * r;
      raw(P.leaf, o);
      ball([fx, top + 0.8, fz], 1.1, leafSh);
      raw(cols[i % cols.length], o);
      const s = 1.8 + R() * 0.6;
      card3([fx, top + 2.8, fz + 0.3], [s, 0, 0], [0, s * 0.6, s * 0.8], starMask, 0.84);
    }
    // the constellation: seven lamps joined by gold lines on the ground
    const pts = [[-15, -4], [-9, -7], [-3, -5], [2, -1], [3, 7], [11, 8], [13, 0]];
    raw(X.gold, o);
    for (let k = 0; k < pts.length - 1; k++) capsule3([gx + pts[k][0], top + 0.5, z + pts[k][1]], [gx + pts[k + 1][0], top + 0.5, z + pts[k + 1][1]], 0.35, goldSh);
    capsule3([gx + pts[3][0], top + 0.5, z + pts[3][1]], [gx + pts[6][0], top + 0.5, z + pts[6][1]], 0.35, goldSh);
    pts.forEach(([dx, dz], k) => {
      const hl = 9 + (k % 3) * 2;
      raw(X.gold, o);
      frustum([gx + dx, top, z + dz], [gx + dx, top + 1, z + dz], 1.4, 1, goldSh);
      capsule3([gx + dx, top + 1, z + dz], [gx + dx, top + hl, z + dz], 0.45, goldSh);
      raw(X.crystal, o);
      const c = [gx + dx, top + hl + 2, z + dz + 0.4];
      card3(c, [2.4, 0, 0], [0, 2.4, 0], starMask, 0.92);
      ball(c, 1, crySh);
      glowAt(t, c, 9, [0.75, 0.85, 1], 0.3);
    });
    // armillary sphere in the middle
    raw(X.marble, o);
    frustum([gx, top, z - 1], [gx, top + 2, z - 1], 3.4, 3, sh);
    frustum([gx, top + 2, z - 1], [gx, top + 10, z - 1], 1.6, 1.3, fluted(6));
    raw(X.gold, o);
    model([gx, top + 16, z - 1]);
    blob3([0, 0, 0], 8, (x, y, w) => {
      const r1 = sdTorus(x, y, w, 5.6, 0.45);
      const r2 = sdTorus(x, w, y, 5.6, 0.45);
      const c = cos(0.5);
      const sn = sin(0.5);
      const r3 = sdTorus(x * c - y * sn, x * sn + y * c, w, 5.6, 0.45);
      return min(r1, r2, r3);
    }, goldSh, { steps: 40, ao: 0 });
    model();
    capsule3([gx - 4.4, top + 12, z - 1], [gx + 4.4, top + 20, z - 1], 0.3, goldSh);
    raw(X.crystal, o);
    ball([gx, top + 16, z - 1], 2, crySh);
    glowAt(t, [gx, top + 16, z + 1], 14, [0.6, 0.8, 1], 0.3);
  };
}

// 하늘 기차: a little steam train on a curved track laid on a cloud bank: a red engine with a gold
// dome, black chimney and puffs of steam, a cream-and-blue coach with pigeons at the windows, an
// open wagon full of flowers
function skytrain(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const th = 8.4;
    const curve = (u) => [gx + (u - 0.5) * 112, z + ((u - 0.5) ** 2) * 4 * 16 - 6];
    const head = (u) => {
      const a = curve(u - 0.01);
      const b = curve(u + 0.01);
      return atan2(b[1] - a[1], b[0] - a[0]);
    };
    const o = ord();
    // the cloud bank
    raw(X.cloud, o);
    const R = rng(3131);
    for (let i = 0; i <= 26; i++) {
      const u = i / 26;
      const [x, zz] = curve(u);
      const taper = 1 - abs(u - 0.5) * 0.9;
      ball([x, 3 + R() * 1.4, zz + (R() - 0.5) * 3], 4.4 + taper * 2.4 + R(), (l, qx, qy, qz, nv, up) => clamp(0.4 + 0.34 * l + 0.14 * max(0, up), 0.18, 0.94));
      if (i % 2 === 0) ball([x + (R() - 0.5) * 4, 0.6, zz + 4], 3 + taper * 1.4, cloudSh);
    }
    // sleepers and rails
    for (let k = 0; k <= 34; k++) {
      const u = 0.02 + (k / 34) * 0.96;
      const [x, zz] = curve(u);
      raw(P.wood, o);
      box([x, th - 0.6, zz], [0.9, 0.5, 5.4], sh, rotY(-head(u)));
    }
    raw(X.rail, o);
    for (const s of [-1, 1]) for (let k = 0; k < 24; k++) {
      const u0 = 0.02 + (k / 24) * 0.96;
      const u1 = 0.02 + ((k + 1) / 24) * 0.96;
      const p0 = curve(u0);
      const p1 = curve(u1);
      const n0 = head(u0);
      const n1 = head(u1);
      capsule3([p0[0] - sin(n0) * 4.1 * s, th, p0[1] + cos(n0) * 4.1 * s], [p1[0] - sin(n1) * 4.1 * s, th, p1[1] + cos(n1) * 4.1 * s], 0.45, gloss);
    }
    // vehicles: build each in its own frame (x forward along the track)
    const at = (u, fn) => {
      const [x, zz] = curve(u);
      model([x, th + 0.4, zz], rotY(-head(u)), 1.45);
      fn();
      model();
    };
    const wheels = (xs, r, m) => {
      for (const wx of xs) for (const s of [-1, 1]) {
        raw(m, o);
        frustum([wx, r, s * 2.6], [wx, r, s * 3.2], r, r, sh);
        raw(X.gold, o);
        ball([wx, r, s * 3.3], r * 0.3, goldSh);
      }
    };
    // engine
    at(0.745, () => {
      raw(X.rail, o);
      box([0, 2.2, 0], [8.4, 0.8, 2.6], sh);
      wheels([-5.4, -1.2, 3], 2.2, P.red);
      raw(X.gold, o);
      for (const s of [-1, 1]) capsule3([-5.4, 2.2, s * 3.5], [3, 2.2, s * 3.5], 0.3, goldSh);
      raw(P.red, o);
      frustum([-2, 6, 0], [7.2, 6, 0], 3.2, 3.2, gloss);
      raw(X.gold, o);
      for (const x of [0, 3.4, 6.6]) frustum([x, 6, 0], [x + 0.6, 6, 0], 3.35, 3.35, goldSh);
      raw(X.dark, o);
      frustum([7.2, 6, 0], [8.6, 6, 0], 3.3, 3.3, gloss);
      raw(X.gold, o);
      frustum([8.6, 6, 0], [8.9, 6, 0], 2.2, 2.2, goldSh);
      raw(X.dark, o);
      frustum([5.6, 9, 0], [5.6, 12.4, 0], 1.2, 2.2, gloss);
      raw(X.gold, o);
      frustum([5.6, 12.4, 0], [5.6, 13, 0], 2.3, 2.3, goldSh);
      ball([1.8, 9.2, 0], [1.6, 1.5, 1.6], goldSh);
      frustum([9, 2, 0], [11, 1.2, 0], 2.6, 0.8, goldSh);
      raw(P.red, o);
      box([-5.2, 7.4, 0], [3, 4.6, 3.2], gloss);
      raw(X.rail, o);
      box([-5.2, 12.4, 0], [3.8, 0.5, 3.8], sh);
      raw(X.dark, o);
      for (const s of [-1, 1]) box([-5.2, 9, s * 3.25], [1.6, 1.4, 0.1], () => 0.1);
      raw(X.flame, o);
      ball([8.9, 7.6, 0], 0.9, () => 0.95);
      raw(X.cloud, o);
      for (let k = 0; k < 6; k++) ball([5.6 - k * 3.4, 14.6 + k * 2.2, -k * 0.6], 1.8 + k * 0.7, cloudSh);
    });
    // coach
    at(0.53, () => {
      raw(X.rail, o);
      box([0, 2, 0], [6, 0.6, 2.6], sh);
      wheels([-3.6, 3.6], 1.7, X.rail);
      raw(X.cream, o);
      box([0, 6.4, 0], [5.6, 3.8, 3], softSh);
      raw(X.blue, o);
      box([0, 4.2, 0], [5.7, 0.7, 3.06], sh);
      raw(X.slate, o);
      ball([0, 10.4, 0], [6.4, 1.3, 3.6], gloss);
      for (const s of [-1, 1]) for (const wx of [-3, 0, 3]) {
        raw(X.dark, o);
        box([wx, 7.4, s * 3.05], [1.1, 1.3, 0.1], () => 0.12);
        raw(wx === 0 ? X.pastel : X.marble, o);
        ball([wx, 7.4, s * 3.1], 0.9, softSh);
      }
      raw(X.gold, o);
      capsule3([6, 2.4, 0], [7.4, 2.4, 0], 0.4, goldSh);
    });
    // flower wagon
    at(0.33, () => {
      raw(X.rail, o);
      box([0, 2, 0], [5, 0.6, 2.6], sh);
      wheels([-3, 3], 1.7, X.rail);
      raw(P.wood, o);
      box([0, 4.4, 0], [4.8, 1.8, 2.8], (l, qx, qy) => clamp(0.34 + 0.42 * l + (abs(qy % 1.2) < 0.2 ? -0.1 : 0), 0.05, 0.9));
      const Rf = rng(99);
      for (let i = 0; i < 18; i++) {
        raw(i % 3 ? P.leaf : [D.rose, P.yellow, P.violet, P.white][i % 4], o);
        ball([(Rf() - 0.5) * 8.4, 6.6 + Rf() * 1.4, (Rf() - 0.5) * 4.4], i % 3 ? 1.5 : 1.1, leafSh);
      }
      raw(X.gold, o);
      capsule3([5, 2.4, 0], [6.6, 2.4, 0], 0.4, goldSh);
    });
  };
}

// 하늘 비행선: a big airship beside the island: a long envelope in cream and blue panels with gold
// bands, a gold nose cap, red tail fins, a gold pigeon emblem on its side; a wooden gondola with a
// cream cabin and lit windows on rigging below, three propellers turning; it bobs gently
function airship(P, D, gx, gy, t = 0) {
  return (ord) => {
    const X = A();
    const z = G(gx, gy)[2];
    const ph = (t / 3) * TAU;
    const h = 50 + sin(ph) * 1.2;
    const L = 46;
    const o = ord();
    // the envelope
    raw(X.cream, o);
    skin3((qx, qy, qz, wx, wy, wz) => {
      const lx = wx - gx;
      if (abs(lx - 20) < 0.9 || abs(lx + 2) < 0.9 || abs(lx + 24) < 0.9) return X.gold;
      return floor(((atan2(wz - z, wy - h) + TAU) / TAU) * 14) % 2 ? X.blue : undefined;
    });
    ball([gx, h, z], [L, 13, 13], (l, qx, qy, qz, nv, up, spec) => clamp(0.3 + 0.48 * l + 0.1 * max(0, up) + 0.18 * max(0, spec) ** 10, 0.05, 0.98));
    skin3(null);
    raw(X.gold, o);
    ball([gx + L - 1.2, h, z], [2.4, 3.6, 3.6], goldSh);
    goldBird([gx + 6, h - 3, z + 13.2], 1.3, 1, true);
    // tail fins
    raw(P.red, o);
    box([gx - 35, h + 11, z], [6.4, 4.6, 0.6], sh, rotZ(0.32));
    box([gx - 35, h - 11, z], [6.4, 4.6, 0.6], sh, rotZ(-0.32));
    for (const s of [-1, 1]) box([gx - 35, h, z + s * 11], [6.4, 0.6, 4.6], sh, rotY(s * 0.32));
    raw(X.gold, o);
    for (const s of [-1, 1]) capsule3([gx - 41, h + s * 15.4, z], [gx - 30, h + s * 12, z], 0.4, goldSh);
    // rigging
    raw(D.rope, o);
    for (const x of [-12, -2, 8, 16]) for (const s of [-1, 1]) capsule3([gx + x, h - 11.6, z + s * 5], [gx + x * 0.7 + 2, h - 17, z + s * 3.6], 0.3, sh);
    // gondola: a wooden boat hull, a cream cabin, a slate roof, lit windows, a gold rail
    raw(P.wood, o);
    ball([gx + 2, h - 21, z], [15, 3.6, 4.6], (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.34 + 0.42 * l + (abs((wy - h) % 1.4) < 0.25 ? -0.1 : 0), 0.05, 0.92));
    raw(X.cream, o);
    box([gx + 2, h - 18, z], [10.4, 2.8, 3.8], softSh);
    raw(X.slate, o);
    box([gx + 2, h - 14.8, z], [11.2, 0.5, 4.4], sh);
    raw(X.flame, o);
    for (const x of [-6, -2, 2, 6, 10]) box([gx + x, h - 17.6, z + 3.85], [1, 1.2, 0.1], () => 0.82);
    raw(X.gold, o);
    for (let k = 0; k < 10; k++) capsule3([gx - 11 + k * 2.6, h - 18, z + 4.6], [gx - 11 + k * 2.6, h - 15.4, z + 4.6], 0.22, goldSh);
    capsule3([gx - 11, h - 15.4, z + 4.6], [gx + 13, h - 15.4, z + 4.6], 0.25, goldSh);
    // propellers: one at the stern, one each side on short struts
    const prop = (c, r) => {
      raw(X.gold, o);
      ball(c, 0.9, goldSh);
      model(c, rotX(ph / 3));
      raw(P.wood, o);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * TAU;
        box([0, cos(a) * r * 0.5, sin(a) * r * 0.5], [0.3, r * 0.5, 0.8], sh, rotX(-a));
      }
      model();
    };
    raw(X.rail, o);
    capsule3([gx - 12, h - 20, z], [gx - 16, h - 20, z], 0.5, sh);
    prop([gx - 16.6, h - 20, z], 4.4);
    for (const s of [-1, 1]) {
      raw(X.rail, o);
      capsule3([gx - 4, h - 18, z + s * 4], [gx - 4, h - 16, z + s * 9], 0.45, sh);
      raw(X.cream, o);
      ball([gx - 4, h - 16, z + s * 9.6], [2.6, 1.4, 1.4], softSh);
      prop([gx - 7, h - 16, z + s * 9.6], 3.4);
    }
    // a long pennant from the top fin
    raw(X.velvet, o);
    for (let k = 0; k < 5; k++) box([gx - 42 - k * 2.6, h + 15.6 - k * 0.6 + sin(ph + k) * 0.4, z], [1.4, 1 - k * 0.15, 0.15], sh);
  };
}

export const AVIARY_DECOR = {
  flowerhill: { make: flowerhill, block: [24, 12] },
  tieredbath: { make: tieredbath, block: [10, 6] },
  starlamps: { make: starlamps, block: [22, 4] },
  cloudswing: { make: cloudswing, block: [16, 5] },
  windmill: { make: windmill, block: [11, 7], anim: { period: 2, frames: 8 } },
  rainbowarch: { make: rainbowarch, block: [26, 5], noBlock: true },
  skyfountain: { make: skyfountain, block: [24, 12], anim: { period: 1, frames: 6 } },
  skygazebo: { make: skygazebo, block: [17, 9] },
  goldstatue: { make: goldstatue, block: [11, 7] },
  waterfall: { make: waterfall, block: [14, 7], anim: { period: 1, frames: 6 } },
  skybridge: { make: skybridge, block: [6, 4] },
  hotairballoon: { make: hotairballoon, block: [8, 5] },
  crystaltree: { make: crystaltree, block: [11, 7] },
  belltower: { make: belltower, block: [10, 8] },
  moongate: { make: moongate, block: [24, 7] },
  observatory: { make: observatory, noBlock: true, block: [0, 0] },
  phoenixnest: { make: phoenixnest, block: [9, 6] },
  goldenloft: { make: goldenloft, block: [30, 15] },
  skywhale: { make: skywhale, noBlock: true, block: [0, 0], anim: { period: 3, frames: 6 } },
  skylighthouse: { make: skylighthouse, noBlock: true, block: [0, 0] },
  carousel: { make: carousel, noBlock: true, block: [0, 0], anim: { period: 4, frames: 8 } },
  greenhouse: { make: greenhouse, noBlock: true, block: [0, 0] },
  stargarden: { make: stargarden, noBlock: true, block: [0, 0] },
  skytrain: { make: skytrain, noBlock: true, block: [0, 0] },
  airship: { make: airship, noBlock: true, block: [0, 0], anim: { period: 3, frames: 6 } },
  skycastle: { make: skycastle, noBlock: true, block: [0, 0] },
};
export const AVIARY_DECOR_IDS = Object.keys(AVIARY_DECOR);
