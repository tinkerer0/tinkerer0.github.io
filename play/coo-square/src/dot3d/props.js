// Shared palette and props for the 3D dot maps. A prop is a function (ord) => void that draws
// its parts; call ord() for each separately outlined piece. World coordinates come from
// G(gameX, gameGroundY, height); 1 world unit = 1 dot, depth is twice the ground y.
import { raw, addGlow, clamp } from './core.js';
import { model, ball, frustum, capsule3, box, pyramid, blob3, card3, floor3, skin3, sdTorus, rotY, rotX, rotZ, mm, I3, proj3f } from './core3d.js';
import { G, toScreen, resetMats, M } from './view.js';
import { hash2, hash3, fbm2, noise2, rng, lit, masonry, ripple } from './kit.js';

const { floor, max, min, abs, sin, cos, PI, hypot, atan2, sqrt } = Math;
const TAU = PI * 2;

export function palette() {
  resetMats();
  return {
    pave: M('2a2335 3b3143 524452 6d5b60 8c766f a99180 c4ad94 dcc8ab efe2c6', '1c1726', 0.28, 0.1),
    paveCool: M('242236 332f45 474257 5f5868 7c7378 9a8f88 b8ab9a d3c6b0', '191726', 0.28, 0.1),
    sett: M('211f31 2e2b42 403c55 56506a 6e677c 8a8290 a9a0a6 c8bfba', '15141f', 0.26, 0.1),
    granite: M('1d1d2e 2a2a3e 3c3b51 524f66 6b677b 878193 a59eab c5bec4 e3ddd8', '12121e', 0.22, 0.14),
    water: M('13263d 183a57 1f5170 2a6c88 3c8aa0 58a8b6 82c6c8 b6e2d8 eafaf0', '0c1a2c', 0.3, 0.06),
    bronze: M('17201f 1f302c 2b4339 3a5a46 4f7554 6c9264 93b07a c4d29c', '0e1514', 0.18, 0.16),
    iron: M('121520 1a1f2c 242b39 303a47 404c56 566265 748070', '0a0c13', 0.16, 0.14),
    wood: M('24161c 3a2224 563129 74442f 935a38 b17646 cb945a e2b578', '170e14', 0.2, 0.12),
    terra: M('2a171e 452226 66302d 8a4135 a8573f c27350 d99668 ecbb8d', '1b0e14', 0.22, 0.12),
    leaf: M('11201d 17302a 1f4232 2c5636 3e6c3a 55843f 72a046 97ba57 c3d474', '0b1513', 0.3, 0.1),
    red: M('2e0f1e 52162a 7d1f33 a82d3b cc4442 e8664d f88f68', '1f0a14', 0.16, 0.12),
    yellow: M('3d2416 63391c 8f5822 bb7f2a df a838 f5c850 ffe384'.replace('df a838', 'dfa838'), '24150d', 0.16, 0.12),
    violet: M('1f1736 2f2150 432f6c 5c428a 7a5ca8 9c7fc4 c1a7dc', '140f24', 0.16, 0.12),
    white: M('3b3a4a 5c5a68 817e88 a8a3a8 ccc6c2 ebe4da fffaf0', '24232e', 0.16, 0.12),
    glass: M('6e2319 a33c1c d4661f f29a2e ffc94a ffe98a fffbd6', '3a1410', 0.1, 0.04),
    green: M('10201c 172f28 203f33 2b5240 39674d 4b7d5b 669a6c', '0a1411', 0.18, 0.12),
    chalk: M('8c8a94 a8a5aa c4c0bf ded8d0 f2ece0', '6c6a74', 0.4, 0),
    leafFall: M('4a2414 6e3519 96501e bd6d26 d98f35 eab155', '2b150d', 0.2, 0.08),
    moss: M('1a2a1e 233a26 2f4c2c 3f6031 54763a 6f8c44', '101a13', 0.3, 0.06),
  };
}

export function fountain(P, gx, gy, t, statue = true) {
  const sh = lit(0.28, 0.46, 0.14);
  const wall = masonry(3.2, 10, 0.28, 0.46);
  return (ord) => {
    const o = ord();
    // stepped plinth
    raw(P.granite, o);
    frustum(G(gx, gy, 0), G(gx, gy, 2.4), 60, 60, wall);
    frustum(G(gx, gy, 2.4), G(gx, gy, 3.6), 57, 57, sh);
    // basin wall + coping
    frustum(G(gx, gy, 3.6), G(gx, gy, 10.4), 54, 54, wall);
    model(G(gx, gy, 12.4));
    blob3([0, 0, 0], 60, (x, y, z) => sdTorus(x, y, z, 52.5, 2.6), lit(0.34, 0.44, 0.2), { steps: 48, ao: 0 });
    model();
    // water surface
    raw(P.water, ord());
    frustum(G(gx, gy, 10.4), G(gx, gy, 10.9), 50.5, 50.5, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const r = hypot(wx - gx, wz - G(gx, gy)[2]);
      const ring = sin(r * 0.55 - t * TAU) * 0.5 + 0.5;
      const sp = fbm2(wx * 0.18, wz * 0.18 + t, 2);
      return clamp(0.5 + ring * 0.14 + (sp - 0.5) * 0.26 + (r < 24 ? 0.12 : 0), 0.08, 0.98);
    });
    // centre pedestal, lower collar, upper bowl
    const o2 = ord();
    raw(P.granite, o2);
    frustum(G(gx, gy, 11.6), G(gx, gy, 15), 12, 11, sh);
    frustum(G(gx, gy, 15), G(gx, gy, 31), 7.4, 6, masonry(3, 6, 0.28, 0.46));
    frustum(G(gx, gy, 23), G(gx, gy, 24.4), 8.6, 8.6, sh);
    frustum(G(gx, gy, 31), G(gx, gy, 35), 7, 22, lit(0.24, 0.5, 0.1));
    model(G(gx, gy, 36.2));
    blob3([0, 0, 0], 26, (x, y, z) => sdTorus(x, y, z, 21.5, 1.6), lit(0.36, 0.44, 0.2), { steps: 40, ao: 0 });
    model();
    raw(P.water, o2);
    frustum(G(gx, gy, 35), G(gx, gy, 35.7), 20.5, 20.5, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const r = hypot(wx - gx, wz - G(gx, gy)[2]);
      return clamp(0.5 + sin(r * 0.9 - t * TAU * 2) * 0.12, 0.1, 0.98);
    });
    // falling curtain: eight streams from the bowl lip arcing into the basin
    raw(P.water, o2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + PI / 8;
      const ca = cos(a);
      const sa = sin(a);
      const ph = (t * 2 + i / 8) % 1;
      for (let k = 0; k < 9; k++) {
        const u = k / 8;
        const rr = 22.5 + u * 10;
        const hh = 36 - u * u * 24.5;
        const p = [gx + ca * rr, hh, G(gx, gy)[2] + sa * rr];
        const lump = 1.25 + 0.45 * sin((u - ph) * TAU);
        ball(p, [lump, 1.9, lump], (l) => clamp(0.62 + 0.3 * l + (abs(u - ph) < 0.14 ? 0.22 : 0), 0.2, 1));
      }
    }
    // splash rings where the streams land
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + PI / 8;
      const p = [gx + cos(a) * 32, 11.8, G(gx, gy)[2] + sin(a) * 32];
      ball(p, [2.6, 0.7, 2.6], () => 0.88);
    }
    // finial column and the bronze pigeon on top
    raw(P.granite, o2);
    frustum(G(gx, gy, 36), G(gx, gy, 44), 4.2, 3.2, sh);
    ball(G(gx, gy, 45.5), [5, 2.4, 5], sh);
    if (statue) {
      const s = ord();
      raw(P.bronze, s);
      const bz = lit(0.26, 0.5, 0.16, 0.45, 6);
      const c = G(gx, gy, 0);
      const T = [c[0], 0, c[2]];
      const yaw = -0.5;
      model(T, rotY(yaw));
      ball([0, 52.5, 0], [6.2, 4.6, 4.2], bz, rotZ(-0.15));
      ball([3.4, 54.2, 0], [3.6, 3.8, 3.8], bz);
      ball([6.6, 58.6, 0], [2.9, 2.8, 2.7], bz);
      capsule3([-4, 52.4, 0], [-10.5, 50.2, 0], 1.8, bz);
      ball([-10.5, 50.2, 0], [2.4, 0.9, 2.6], bz);
      raw(P.yellow, s);
      pyramid([9.6, 58.4, 0], 0.9, 1.2, 0.8, 4, lit(0.4, 0.4), rotZ(-PI / 2));
      raw(P.bronze, s);
      // wings folded, a little raised
      ball([-1, 54.4, 3.4], [5.2, 1.6, 1.4], bz, rotX(0.3));
      ball([-1, 54.4, -3.4], [5.2, 1.6, 1.4], bz, rotX(-0.3));
      capsule3([1, 47, 1.6], [1, 51, 1.6], 0.7, bz);
      capsule3([1, 47, -1.6], [1, 51, -1.6], 0.7, bz);
      model();
    }
  };
}

export function lamp(P, gx, gy) {
  const sh = lit(0.26, 0.5, 0.14, 0.5, 10);
  return (ord) => {
    const o = ord();
    raw(P.granite, o);
    box(G(gx, gy, 2.5), [5.5, 2.5, 5.5], masonry(5, 11));
    raw(P.iron, o);
    frustum(G(gx, gy, 5), G(gx, gy, 9), 4.2, 2.6, sh);
    frustum(G(gx, gy, 9), G(gx, gy, 58), 1.9, 1.4, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + 0.5 * l + 0.4 * max(0, spec) ** 10 + (sin(atan2(qz, qx) * 6) > 0.7 ? -0.1 : 0), 0.03, 0.99));
    for (const h of [10, 30, 50]) ball(G(gx, gy, h), [2.8, 1.2, 2.8], sh);
    // scroll arms holding the lantern
    for (const s of [-1, 1]) capsule3(G(gx + s * 4.2, gy, 60), G(gx, gy, 56), 0.7, sh);
    frustum(G(gx, gy, 58), G(gx, gy, 60.5), 3.6, 5.4, sh);
    const g = ord();
    raw(P.glass, g);
    frustum(G(gx, gy, 60.5), G(gx, gy, 70), 4.4, 5.4, (l) => clamp(0.66 + 0.28 * l, 0.4, 1));
    raw(P.iron, g);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + PI / 4;
      capsule3([gx + cos(a) * 5, 60.5, G(gx, gy)[2] + sin(a) * 5], [gx + cos(a) * 5.6, 70, G(gx, gy)[2] + sin(a) * 5.6], 0.5, sh);
    }
    pyramid(G(gx, gy, 73), 7.4, 3.2, 7.4, 8, sh);
    ball(G(gx, gy, 77), 1.4, sh);
    capsule3(G(gx, gy, 77), G(gx, gy, 80), 0.4, sh);
  };
}

export function bench(P, gx, gy, yaw, wood = P.wood) {
  const c = G(gx, gy, 0);
  const T = [c[0], 0, c[2]];
  const wd = lit(0.3, 0.46, 0.14, 0.12, 6);
  const ir = lit(0.24, 0.5, 0.12, 0.5, 10);
  return {
    back: (ord) => {
      const o = ord();
      model(T, rotY(yaw));
      raw(P.iron, o);
      for (const s of [-1, 1]) capsule3([s * 20, 8.5, -5.2], [s * 20.5, 22, -7], 1, ir);
      raw(wood, o);
      for (const [h, d] of [[13.5, -5.8], [19, -6.6]]) box([0, h, d], [23.5, 2, 0.9], wd, rotX(-0.18));
      model();
    },
    seat: (ord) => {
      const o = ord();
      model(T, rotY(yaw));
      raw(P.iron, o);
      for (const s of [-1, 1]) {
        capsule3([s * 20, 0.6, -4.6], [s * 20, 8, -4], 1, ir);
        capsule3([s * 20, 0.6, 4.6], [s * 20, 8, 4], 1, ir);
        capsule3([s * 20, 8, -4], [s * 20, 8, 4], 0.9, ir);
        // armrest curl
        capsule3([s * 21, 9, 4.4], [s * 21, 12.6, 0], 0.9, ir);
        capsule3([s * 21, 12.6, 0], [s * 21, 13, -4.8], 0.9, ir);
      }
      raw(wood, o);
      for (let k = 0; k < 4; k++) box([0, 8.8, -4.2 + k * 2.8], [23.5, 0.9, 1.15], wd);
      model();
    },
  };
}

export function planter(P, gx, gy, flowers, seed) {
  const R = rng(seed);
  return (ord) => {
    const o = ord();
    raw(P.terra, o);
    box(G(gx, gy, 5), [13, 5, 9], masonry(10, 26, 0.3, 0.46));
    box(G(gx, gy, 10.6), [14.2, 0.9, 10], lit(0.34, 0.44, 0.2));
    raw(P.leaf, o);
    const lf = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + 0.48 * l + 0.14 * max(0, up) + (fbm2(wx * 0.7 + wy * 0.4, wz * 0.7, 2) - 0.5) * 0.36, 0.04, 0.96);
    for (let i = 0; i < 9; i++) {
      const px = gx - 9 + (i % 3) * 9 + (R() - 0.5) * 3;
      const pz = gy - 3 + floor(i / 3) * 3 + (R() - 0.5);
      ball(G(px, pz, 13 + R() * 2), [5 + R(), 4 + R(), 5 + R()], lf);
    }
    for (let i = 0; i < 12; i++) {
      raw(flowers[i % flowers.length], o);
      const px = gx - 11 + R() * 22;
      const pz = gy - 4 + R() * 8;
      ball(G(px, pz, 16.5 + R() * 2.5), [1.6, 1.4, 1.6], lit(0.4, 0.42, 0.2));
    }
  };
}

export function bin(P, gx, gy) {
  const sh = lit(0.26, 0.48, 0.14, 0.3, 8);
  return (ord) => {
    const o = ord();
    raw(P.green, o);
    frustum(G(gx, gy, 0), G(gx, gy, 15), 5.2, 6, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.26 + 0.48 * l + (sin(atan2(qz, qx) * 9) > 0.55 ? 0.1 : 0) + (abs(wy - 4) < 0.8 || abs(wy - 12) < 0.8 ? -0.12 : 0), 0.03, 0.99));
    raw(P.iron, o);
    frustum(G(gx, gy, 15), G(gx, gy, 16.4), 6.6, 6.6, sh);
    ball(G(gx, gy, 16.4), [6.2, 2.4, 6.2], sh);
  };
}

// ----------------------------------------------------------------------------- grounds
// a bench with someone sitting on it, tossing crumbs (or not): adds the bench parts and the person
export function benchWithSitter(api, bx, by, yaw, look, { toss = true, side = bx < api.W / 2 ? -1 : 1, P = api.P, wood } = {}) {
  const b = bench(P, bx, by, yaw, wood);
  // the backrest sorts by where it stands: behind the sitter, or in front when the bench faces away
  api.add(bx, by - 4.6 * cos(yaw), b.back, { noBlock: true });
  api.add(bx, by, b.seat, { block: { x: bx, y: by - 2, rx: 26, ry: 13 } });
  if (!look) return;
  const dx = side * 7;
  const c = cos(yaw);
  const sn = sin(yaw);
  const px = bx + dx * c + -1.5 * sn;
  const py = by + (-dx * sn + -1.5 * c) / 2;
  api.people.push({ look, pose: 'sit', toss, seat: 8, x: px, y: py, sortY: by + 0.5, dir: PI / 2 - yaw + (dx < 0 ? 0.3 : -0.3) });
}

// canopies just outside the map: only their shadows fall in (dappled light at the edges).
// x0, y0: the map's top-left (a world bake's edge lies beyond the core)
export function edgeCanopies(P, W, H, seed, { x0 = 0, y0 = 0 } = {}) {
  const n = x0 === 0 && y0 === 0 ? 9 : Math.max(9, Math.round(H / 85));
  const step = n === 9 ? 0.115 : 0.92 / (n - 1);
  return () => {
    const R = rng(seed);
    raw(P.leaf, 2);
    // left: trees beyond the edge; light from the left throws their leaf shadows across the stones
    for (let i = 0; i < n; i++) {
      const gy = y0 + H * (0.08 + i * step) + (R() - 0.5) * 30;
      const x = x0 - 54 - R() * 16;
      for (let k = 0; k < 14; k++) ball(G(x + (R() - 0.5) * 40, gy + (R() - 0.5) * 34, 64 + R() * 26), [4 + R() * 6, 4 + R() * 4, 4 + R() * 6], 0.5);
    }
    // right: a tall building wall far up the street shades the top right corner
    box(G(x0 + W + 60, y0 - 40, 60), [50, 60, 60], 0.5);
  };
}

// ----------------------------------------------------------------------------- world helpers
// facing (person dir, world angle) from game (x, y) toward (tx, ty): ground y counts double in depth
export const faceTo = (x, y, tx, ty) => atan2(2 * (ty - y), tx - x);
// a bench turned toward a spot (default: the core's centre), with an optional sitter
export function benchToward(api, bx, by, look, { tx = api.W / 2, ty = api.HV / 2, ...opts } = {}) {
  benchWithSitter(api, bx, by, PI / 2 - faceTo(bx, by, tx, ty), look, opts);
}
// a person standing at (x, y); throwers face the core's centre so their bread lands in the open
export function stander(api, x, y, look, { toss = false, pose = 'stand', dir = null, tx = api.W / 2, ty = api.HV / 2, ...rest } = {}) {
  api.people.push({ look, pose, toss, x, y, sortY: y, dir: dir ?? faceTo(x, y, tx, ty), ...rest });
}

// a round kiosk (newsstand / snack booth): stone step, panelled drum with posters, a serving
// window toward the camera, a scalloped striped roof and a finial
export function kiosk(P, gx, gy, { body = P.green, roofA = P.red, roofB = P.white, posters = [P.yellow, P.white, P.violet, P.red] } = {}) {
  const sh = lit(0.28, 0.48, 0.14, 0.35, 8);
  return (ord) => {
    const cz = G(gx, gy)[2];
    const ang = (wx, wz, n) => (((atan2(wz - cz, wx - gx) / TAU) * n) % n + n) % n;
    const o = ord();
    raw(P.granite, o);
    frustum(G(gx, gy, 0), G(gx, gy, 2.4), 16, 16, masonry(2.4, 8, 0.3, 0.46));
    raw(body, o);
    skin3((qx, qy, qz, wx, wy, wz) => {
      const a = ang(wx, wz, 10);
      const f = a - floor(a);
      return wy > 6 && wy < 19.5 && f > 0.16 && f < 0.84 && floor(a) !== 2 ? posters[floor(a) % posters.length] : -1;
    });
    frustum(G(gx, gy, 2.4), G(gx, gy, 24), 12.5, 12.5, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const a = ang(wx, wz, 10);
      const f = a - floor(a);
      return clamp(0.28 + 0.48 * l + 0.1 * max(0, up) + (f < 0.08 || f > 0.92 ? -0.12 : 0) + (abs(wy - 5) < 0.6 ? -0.1 : 0), 0.03, 0.98);
    });
    skin3(null);
    // serving window and counter toward the camera
    raw(P.iron, o);
    box([gx, 15.4, cz + 11.6], [6.2, 3.6, 1.2], 0.18);
    raw(P.wood, o);
    box([gx, 11.4, cz + 13], [7.2, 0.6, 1.8], lit(0.36, 0.44, 0.2));
    raw(P.iron, o);
    frustum(G(gx, gy, 24), G(gx, gy, 26), 13.8, 13.8, sh);
    // striped roof: eave, cone, scalloped valance, finial
    const r = ord();
    raw(roofA, r);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(ang(wx, wz, 16)) % 2 ? roofB : -1));
    frustum(G(gx, gy, 26), G(gx, gy, 27.6), 17.5, 16.8, sh);
    frustum(G(gx, gy, 27.6), G(gx, gy, 39), 16.8, 2.2, lit(0.34, 0.44, 0.2, 0.2, 6));
    skin3(null);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      raw(i % 2 ? roofB : roofA, r);
      ball([gx + cos(a) * 17.2, 25.4, cz + sin(a) * 17.2], [3.2, 1.9, 3.2], lit(0.34, 0.4, 0.1));
    }
    raw(P.iron, r);
    ball(G(gx, gy, 40), 2, sh);
    capsule3(G(gx, gy, 40), G(gx, gy, 45), 0.5, sh);
    ball(G(gx, gy, 45.6), 0.9, sh);
  };
}

// a bronze pigeon on a stepped granite pedestal (the fountain's statue, bigger), with a plaque
export function monument(P, gx, gy, yaw = 0.5) {
  const sh = lit(0.28, 0.46, 0.14);
  const wall = masonry(3.2, 10, 0.28, 0.46);
  const bz = lit(0.26, 0.5, 0.16, 0.45, 6);
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    raw(P.granite, o);
    box(G(gx, gy, 1.4), [21, 1.4, 21], wall);
    box(G(gx, gy, 3.6), [17, 0.8, 17], sh);
    box(G(gx, gy, 15), [11, 10.6, 11], wall);
    box(G(gx, gy, 26.4), [13, 1, 13], sh);
    box(G(gx, gy, 28.2), [10, 0.8, 10], sh);
    raw(P.bronze, o);
    box([gx, 15, c[2] + 11.1], [6, 4, 0.4], lit(0.3, 0.5, 0.1, 0.6, 8));
    // the pigeon: fountain statue proportions × 1.5, its feet (y 47) on the pedestal top
    const s = ord();
    raw(P.bronze, s);
    model([c[0], 29 - 47 * 1.5, c[2]], rotY(yaw), 1.5);
    ball([0, 52.5, 0], [6.2, 4.6, 4.2], bz, rotZ(-0.15));
    ball([3.4, 54.2, 0], [3.6, 3.8, 3.8], bz);
    ball([6.6, 58.6, 0], [2.9, 2.8, 2.7], bz);
    capsule3([-4, 52.4, 0], [-10.5, 50.2, 0], 1.8, bz);
    ball([-10.5, 50.2, 0], [2.4, 0.9, 2.6], bz);
    raw(P.yellow, s);
    pyramid([9.6, 58.4, 0], 0.9, 1.2, 0.8, 4, lit(0.4, 0.4), rotZ(-PI / 2));
    raw(P.bronze, s);
    ball([-1, 54.4, 3.4], [5.2, 1.6, 1.4], bz, rotX(0.3));
    ball([-1, 54.4, -3.4], [5.2, 1.6, 1.4], bz, rotX(-0.3));
    capsule3([1, 47, 1.6], [1, 51, 1.6], 0.7, bz);
    capsule3([1, 47, -1.6], [1, 51, -1.6], 0.7, bz);
    model();
  };
}

export function stampGlow(p, r, rgb, k) {
  // view dots (not game coordinates): the view may start away from (0, 0) in a world bake
  const s = proj3f(p);
  if (!s) return;
  const [cx, cy] = s;
  for (let y = floor(cy - r); y <= cy + r; y++) for (let x = floor(cx - r); x <= cx + r; x++) {
    const d = hypot(x - cx, (y - cy) * 1.1) / r;
    if (d >= 1) continue;
    const f = (1 - d) ** 2 * k;
    addGlow(x, y, rgb[0] * f, rgb[1] * f, rgb[2] * f);
  }
}
