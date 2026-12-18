// Funfair (놀이공원 입구): glazed harlequin tiles in soft candy colours, a big carousel at the top
// with horses on brass poles under a striped roof, pennant strings out to two flag poles, ornate
// lamps, a bench where a mother tosses crumbs. In a world bake: a ferris wheel up on the left, a
// swing ride on the right, bumper cars, food kiosks, the entrance gate at the bottom, railings,
// topiary planters, benches and families along the promenades.
// The balloon stall, teacup ride, cotton candy cart, ring toss, ticket booth, gift boxes, flag pole
// and striped lamp are decor the player buys (decor-funfair.js).
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, pyramid, card3, skin3, model, rotY, rotZ, convex, I3 } from './core3d.js';
import { G } from './view.js';
import { hash2, fbm2, lit, rng, gridded } from './kit.js';
import { lamp, stampGlow, benchToward, stander, kiosk } from './props.js';
import { PEOPLE } from './person3d.js';

const { floor, abs, sin, cos, atan2, PI, max, min, hypot, sqrt } = Math;
const TAU = PI * 2;

// a many-sided cone with a raster bound that holds its whole base: core3d's pyramid bounds itself
// by its height, which clips wide, flat roofs (the far plane only widens convex's own bound)
export function cone(c, r, hy, sides, s) {
  const planes = [[0, -1, 0, hy], [0, 1, 0, 4 * (r + hy)]];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU + PI / sides;
    planes.push([(2 * hy * cos(a)) / r, 1, (2 * hy * sin(a)) / r, hy]);
  }
  convex(c, planes, s, I3, hypot(r, hy));
}

export function funfairMats(M) {
  return {
    // tiles: a little greyer than pure candy so the square doesn't shout
    pink: M('4a2c36 6a3e4c 8c5464 ac6e7c c88c98 dcaab2 ecc8cc f8e4e2', '30202a', 0.2, 0.08),
    mint: M('22403a 305a50 427464 5a8e7a 78a892 9cc2ac c2dccb e4f0e4', '172c28', 0.2, 0.08),
    butter: M('4a3c26 685636 8a7448 aa9260 c8ae7c ddc89c eedebe faf0dc', '30261a', 0.2, 0.08),
    sky: M('1e3a5a 2a527a 3c6e9a 5a8eb8 7eaed2 a8cce6 d2e8f6', '122640', 0.22, 0.1),
    cream: M('48403e 6d6260 94877f b8aa9c d6c8b6 ece1cf fbf4e6', '2b2627', 0.2, 0.12),
    gold: M('3d2416 63391c 8f5822 bb7f2a dfa838 f5c850 ffe384 fff4c0', '24150d', 0.14, 0.16),
    mirror: M('2a3a48 3e5466 56707e 7690a0 9cb4c0 c4d8de e6f2f2', '1c2a36', 0.12, 0.06),
    bulb: M('6e2319 a33c1c d4661f f29a2e ffc94a ffe98a fffbd6', '3a1410', 0.06, 0.04),
    teal: M('10262a 163a3e 1e5054 2a686a 3c8482 58a29c 82c2b8', '0a1a1c', 0.16, 0.12),
    lilac: M('2e2440 443460 5e4a80 7a66a0 9a86bc baa8d4 dccce8', '1e1830', 0.18, 0.1),
    topiary: M('0f1f1c 152c26 1d3c2e 284e33 356236 467838 5c8f3c 78a842 9cc052', '0a1614', 0.3, 0.08),
    dark: M('141420 1e1e2e 2a2a3e 383850 4a4a64', '0c0c14', 0.2, 0.06),
    // the promenades beyond the entrance square: warm cream stone; lawns with flowers
    pave: M('3a3230 554a44 74665c 94847a b4a496 cec0ae e4d8c6 f4ecdc', '28221f', 0.24, 0.1),
    grass: M('243a2e 30493a 3e5c40 4f6f45 63834b 789752 8faa60 a9bd74 c6d293', '1a2a22', 0.3, 0.08),
  };
}

// ground: diamond tiles on the entrance square (the core, a gold trim round it), cream sett rings
// (gold rimmed) round the rides; in a world bake, cream stone promenades with flower lawns beyond
function funfairGround(api, A, rings, wd) {
  const S = 46;
  const { HV, W } = api;
  const lawns = wd ? wd.lawns.map((l) => ({ x0: l.x0, x1: l.x1, z0: 2 * (l.y0 - HV / 2), z1: 2 * (l.y1 - HV / 2) })) : [];
  const SQ = { x0: -14, x1: W + 14, z0: 2 * (-14 - HV / 2), z1: 2 * (HV + 14 - HV / 2) };
  // which part of the ground: 0 square, 1 square trim, 2 promenade, 3 lawn, 4 lawn kerb
  const part = (wx, wz) => {
    if (!wd) return 0;
    if (wx > SQ.x0 && wx < SQ.x1 && wz > SQ.z0 && wz < SQ.z1) return wx < SQ.x0 + 4 || wx > SQ.x1 - 4 || wz < SQ.z0 + 8 || wz > SQ.z1 - 8 ? 1 : 0;
    for (const l of lawns) {
      if (wx < l.x0 || wx > l.x1 || wz < l.z0 || wz > l.z1) continue;
      return wx < l.x0 + 3 || wx > l.x1 - 3 || wz < l.z0 + 6 || wz > l.z1 - 6 ? 4 : 3;
    }
    return 2;
  };
  const FL = [api.P.red, api.P.yellow, api.P.white, A.pink, A.lilac];
  const zOf = (gy) => 2 * (gy - HV / 2);
  const R = rings.map((r) => ({ x: r.x, z: zOf(r.y), r: r.r }));
  const near = (wx, wz) => {
    for (const r of R) {
      const dx = wx - r.x;
      const dz = wz - r.z;
      if (abs(dx) > r.r + 8 || abs(dz) > r.r + 8) continue;
      const d = sqrt(dx * dx + dz * dz);
      if (d < r.r + 7) return [r, d];
    }
    return null;
  };
  const grime = wd ? gridded((x, z) => fbm2(x * 0.02, z * 0.02, 2), api.X0, zOf(api.Y0), api.X1, zOf(api.Y1), 4) : (x, z) => fbm2(x * 0.02, z * 0.02, 2);
  return {
    mat: A.cream,
    skin: (wx, wy, wz) => {
      const n = near(wx, wz);
      if (n) return n[1] < n[0].r ? A.cream : A.gold;
      const pt = part(wx, wz);
      if (pt === 1) return A.gold;
      if (pt === 2) return A.pave;
      if (pt === 4) return A.cream;
      if (pt === 3) {
        const h = hash2(floor(wx / 3), floor(wz / 3));
        return h > 0.965 ? FL[floor(h * 997) % FL.length] : A.grass;
      }
      const u = (wx + wz) / S;
      const v = (wx - wz) / S;
      const fu = u - floor(u);
      const fv = v - floor(v);
      if (fu < 0.045 || fv < 0.045) return A.cream;
      const a = floor(u);
      const b = floor(v);
      return (a + b) & 1 ? A.pink : ((a - b) & 3) === 0 ? A.mint : A.butter;
    },
    shade: (wx, wz, z, m) => {
      const n = near(wx, wz);
      if (n) {
        const [r, d] = n;
        if (m === A.gold) return 0.56 + (d > r.r + 4.5 ? -0.14 : d < r.r + 1.5 ? 0.1 : 0);
        // cream setts in rings, rays every 15°
        const a = ((atan2(wz - r.z, wx - r.x) + PI) / TAU) * 24;
        const fa = a - floor(a);
        const ring = (d / 9) % 1;
        return clamp(0.64 + (hash2(floor(a), floor(d / 9)) - 0.5) * 0.08 + (fa < 0.07 || ring < 0.1 ? -0.16 : 0), 0.05, 0.95);
      }
      if (m === A.cream) return 0.6;
      if (m === A.gold) return 0.58;
      if (m === A.grass) return clamp(0.5 + (grime(wx, wz) - 0.5) * 0.4 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.12, 0.1, 0.9);
      if (m !== A.pink && m !== A.mint && m !== A.butter) {
        if (m !== A.pave) return 0.66;
        // promenade: running-bond stone blocks 14 × 7 (screen), worn in the middle of the walks
        const row = floor(wz / 14);
        const bx = wx / 14 + (row & 1) * 0.5;
        const fx = bx - floor(bx);
        const fz = wz / 14 - row;
        let sh = 0.62 + (hash2(floor(bx), row) - 0.5) * 0.1 + (grime(wx, wz) - 0.5) * 0.05;
        if (fx < 0.08 || fz < 0.12) sh -= 0.12;
        else if (fz < 0.24) sh += 0.04;
        return clamp(sh, 0.05, 0.95);
      }
      const u = (wx + wz) / S;
      const v = (wx - wz) / S;
      const fu = u - floor(u);
      const fv = v - floor(v);
      let sh = 0.62 + (hash2(floor(u), floor(v)) - 0.5) * 0.06 + (grime(wx, wz) - 0.5) * 0.1;
      // glazed tiles: the far edges catch the light
      if (fu < 0.1 || fv < 0.1) sh += 0.06;
      else if (fu > 0.94 || fv > 0.94) sh -= 0.05;
      return clamp(sh, 0.05, 0.95);
    },
  };
}

const gl = lit(0.3, 0.48, 0.16, 0.5, 10);
const soft = lit(0.32, 0.46, 0.16, 0.15, 6);
const leafSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.24 + 0.48 * l + 0.14 * max(0, up) + (fbm2(wx * 0.6 + wy * 0.4, wz * 0.6, 2) - 0.5) * 0.34, 0.04, 0.96);

// the carousel: a cream deck with a gold trim, a mirrored drum, ten horses on brass poles, a
// striped roof with a scalloped, bulb-lit valance, a finial with a flag
function carousel(P, A, fx, fy, R = 1) {
  return (ord) => {
    const cz = G(fx, fy)[2];
    const ang = (wx, wz, n) => floor(((atan2(wz - cz, wx - fx) + PI) / TAU) * n + 0.5) % n;
    const o = ord();
    raw(A.cream, o);
    frustum([fx, 0, cz], [fx, 4, cz], 56 * R, 56 * R, soft);
    raw(A.gold, o);
    frustum([fx, 4, cz], [fx, 5.4, cz], 57 * R, 57 * R, gl);
    raw(A.cream, o);
    frustum([fx, 5.4, cz], [fx, 6, cz], 54 * R, 54 * R, 0.6);
    raw(A.mirror, o);
    skin3((qx, qy, qz, wx, wy, wz) => (ang(wx, wz, 12) % 2 ? A.pink : -1));
    frustum([fx, 6, cz], [fx, 44 * R, cz], 12 * R, 12 * R, gl);
    skin3(null);
    raw(A.gold, o);
    for (const h of [8, 24, 42]) frustum([fx, h * R - 1, cz], [fx, h * R + 1, cz], 13 * R, 13 * R, gl);
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.2;
      const px = fx + cos(a) * 42 * R;
      const pz = cz + sin(a) * 42 * R;
      const h = (i % 2 ? 15 : 19) * R;
      const hp = ord();
      raw(A.gold, hp);
      capsule3([px, 6, pz], [px, 46 * R, pz], 0.8, gl);
      raw(i % 3 === 0 ? A.butter : i % 3 === 1 ? A.cream : A.sky, hp);
      model([px, h, pz], rotY(-a), R);
      ball([0, 0, 0], [3.6, 4, 8.4], soft);
      capsule3([0, 2, 6], [0, 8, 9], 2.3, soft);
      ball([0, 8.6, 11.4], [2, 2.2, 3.6], soft);
      for (const s of [-1, 1]) {
        capsule3([s * 2.2, -2, 5.4], [s * 2.2, -5.8, 8.2], 1, soft);
        capsule3([s * 2.2, -2, -5.4], [s * 2.2, -6.6, -5.8], 1, soft);
      }
      raw(P.red, hp);
      ball([0, 3.6, -0.6], [3.9, 1.2, 3.6], soft);
      raw(A.gold, hp);
      capsule3([0, 2.6, -8], [0, -3, -10.4], 1.1, gl);
      model();
    }
    const r = ord();
    raw(P.red, r);
    skin3((qx, qy, qz, wx, wy, wz) => (ang(wx, wz, 16) % 2 ? A.cream : -1));
    frustum([fx, 44 * R, cz], [fx, 50 * R, cz], 58 * R, 58 * R, soft);
    cone([fx, 60 * R, cz], 60 * R, 10 * R, 16, lit(0.32, 0.5, 0.16, 0.2, 6));
    skin3(null);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + PI / 16 - PI;
      raw(i % 2 ? A.cream : P.red, r);
      ball([fx + cos(a) * 57 * R, 43 * R, cz + sin(a) * 57 * R], [5.8 * R, 3.2 * R, 5.8 * R], soft);
      raw(A.bulb, r);
      ball([fx + cos(a + PI / 16) * 58.4 * R, 47 * R, cz + sin(a + PI / 16) * 58.4 * R], 1.3, () => 0.9);
    }
    raw(A.gold, r);
    ball([fx, 71 * R, cz], 3, gl);
    capsule3([fx, 71 * R, cz], [fx, 82 * R, cz], 0.5, gl);
    raw(A.teal, r);
    card3([fx + 5, 79.6 * R, cz], [5, 0, 0], [0, 2.6, 0], (a, b) => abs(b) < 1 - (a + 1) / 2.3, 0.62);
  };
}

// a gold flag pole on a cream base with a little red pennant
function pole(P, A, x, y, h = 66) {
  return (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(A.cream, o);
    frustum([c[0], 0, c[2]], [c[0], 3, c[2]], 4.6, 4, soft);
    raw(A.gold, o);
    capsule3([c[0], 3, c[2]], [c[0], h, c[2]], 0.9, gl);
    ball([c[0], h + 1, c[2]], 1.8, gl);
    raw(P.red, o);
    card3([c[0] + 6.4, h - 5, c[2]], [6, 0, 0], [0, 3.6, 0], (a, b) => abs(b) < 1 - (a + 1) / 2.3, 0.62);
  };
}

// pennant strings from a ride's rim (centre c, radius r, height h0) out to poles
function pennants(P, A, cx, cy, r, h0, poles, HV) {
  const PEN = [P.red, A.butter, A.sky, A.mint, A.pink];
  return (ord) => {
    const s = ord();
    const fz = G(cx, cy)[2];
    for (const [x, y, ph = 64] of poles) {
      const bz = G(x, y)[2];
      const d = hypot(x - cx, bz - fz);
      const a = [cx + ((x - cx) / d) * r, h0, fz + ((bz - fz) / d) * r];
      const b = [x, ph, bz];
      const n = max(6, Math.round(hypot(b[0] - a[0], b[2] - a[2]) / 12));
      let prev = a;
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sin(t * PI) * 12, a[2] + (b[2] - a[2]) * t];
        raw(P.iron, s);
        capsule3(prev, p, 0.3, 0.3);
        if (k < n) {
          raw(PEN[k % PEN.length], s);
          card3([p[0], p[1] - 3.2, p[2]], [2.4, 0, 0], [0, 3, 0], (u, v) => abs(u) < (v + 1) / 2, 0.62);
        }
        prev = p;
      }
    }
  };
}

// a round topiary in a cream planter
function topiary(A, x, y, seed, big = 1) {
  return (ord) => {
    const R = rng(seed);
    const c = G(x, y, 0);
    const o = ord();
    raw(A.cream, o);
    frustum([c[0], 0, c[2]], [c[0], 9 * big, c[2]], 6.4 * big, 7.6 * big, soft);
    raw(A.gold, o);
    frustum([c[0], 9 * big, c[2]], [c[0], 10.2 * big, c[2]], 8 * big, 8 * big, gl);
    raw(A.topiary, o);
    ball([c[0], 19 * big, c[2]], [9 * big, 9.6 * big, 9 * big], leafSh);
    for (let i = 0; i < 5; i++) ball([c[0] + (R() - 0.5) * 9 * big, 17 * big + R() * 8 * big, c[2] + (R() - 0.5) * 8 * big], 3.6 * big, leafSh);
  };
}

// a round lawn tree: a short trunk, a clipped ball canopy
function lawnTree(P, A, x, y, seed, big = 1) {
  return (ord) => {
    const R = rng(seed);
    const c = G(x, y, 0);
    const o = ord();
    raw(P.wood, o);
    capsule3([c[0], 0, c[2]], [c[0], 22 * big, c[2]], 1.8 * big, soft);
    raw(A.topiary, o);
    ball([c[0], 32 * big, c[2]], [14 * big, 13 * big, 14 * big], leafSh);
    for (let i = 0; i < 7; i++) ball([c[0] + (R() - 0.5) * 18 * big, 26 * big + R() * 14 * big, c[2] + (R() - 0.5) * 14 * big], (5 + R() * 2) * big, leafSh);
  };
}

// a low white railing along a line (pigeons walk under / around its posts: noBlock)
function railing(P, A, pts, h = 9) {
  return (ord) => {
    const o = ord();
    raw(P.white, o);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = G(pts[i][0], pts[i][1]);
      const b = G(pts[i + 1][0], pts[i + 1][1]);
      const n = max(1, Math.round(hypot(b[0] - a[0], (b[2] - a[2]) / 2) / 14));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const p = [a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t];
        capsule3(p, [p[0], h, p[2]], 0.8, soft);
        ball([p[0], h + 0.6, p[2]], 1.2, soft);
      }
      capsule3([a[0], h, a[2]], [b[0], h, b[2]], 0.6, soft);
      capsule3([a[0], h * 0.5, a[2]], [b[0], h * 0.5, b[2]], 0.5, soft);
    }
  };
}

const FAIR_SIT = [
  { ...PEOPLE.gran, top: '#e07a8a', scarf: '#f0c040' },
  { ...PEOPLE.man, top: '#5aa08a' },
  { ...PEOPLE.commuterB, top: '#e0a040' },
  { ...PEOPLE.gran, top: '#7a8ad0', hair: '#4a3324', scarf: '#e86a9a' },
  { ...PEOPLE.commuterA, top: '#c05a7a' },
];
const FAIR_STAND = [
  { ...PEOPLE.kid, top: '#e86a9a', hair: '#c9a06a' },
  { ...PEOPLE.man, top: '#4a8ad8', hair: '#8a5a3a' },
  { ...PEOPLE.kid, top: '#6ac0a0', bottom: '#e0a040' },
  { ...PEOPLE.commuterB, top: '#a070d8' },
  { ...PEOPLE.kid, top: '#f0c040', shoes: '#4a8ad8' },
];

export function buildFunfair(api) {
  const { P, W, H, top, add, M } = api;
  const HV = api.HV ?? H;
  const A = funfairMats(M);
  // the carousel, top middle
  const fx = W / 2;
  const fy = top + 50;
  const wd = api.outer ? funfairWorldPlan(api) : null;
  api.ground = funfairGround(api, A, [{ x: fx, y: fy, r: 76 }, ...(wd ? wd.rings : [])], wd);
  add(fx, fy, carousel(P, A, fx, fy), { block: { x: fx, y: fy + 1, rx: 60, ry: 31 } });
  // pennant strings from the roof out to two flag poles
  const poles = [[22, top + 132], [W - 24, top + 196]];
  for (const [x, y] of poles) add(x, y, pole(P, A, x, y), { block: { x, y: y - 1, rx: 6, ry: 4 } });
  add(fx, fy + 2, pennants(P, A, fx, fy, 58, 46, poles, HV), { noBlock: true });
  // planters by the carousel steps
  add(fx - 78, fy + 30, topiary(A, fx - 78, fy + 30, 11), { block: { x: fx - 78, y: fy + 29, rx: 9, ry: 5 } });
  add(fx + 78, fy + 30, topiary(A, fx + 78, fy + 30, 12), { block: { x: fx + 78, y: fy + 29, rx: 9, ry: 5 } });
  // two lamps, a bench where a mother tosses crumbs, a father and a kid with popcorn
  const lamps = [[W * 0.09, H * 0.56], [W * 0.92, H * 0.76]];
  for (const [x, y] of lamps) add(x, y, lamp(P, x, y));
  benchToward(api, W * 0.64, H * 0.93, FAIR_SIT[0], { toss: true, P, wood: A.teal });
  stander(api, W * 0.15, H * 0.82, FAIR_STAND[1], { toss: true });
  stander(api, W * 0.23, H * 0.85, FAIR_STAND[0], { carry: 'popcorn', scale: 0.8, toss: false });
  // decor the player can buy (광장 가꾸기): the rides and stalls round the edges, the middle open
  api.decorAt?.('balloonstall', 50, H * 0.45);
  api.decorAt?.('cottoncandy', W - 54, H * 0.45);
  api.decorAt?.('ringtoss', W - 58, H * 0.62);
  api.decorAt?.('teacups', W * 0.4, H * 0.8);
  // (the booth stands below the left pennant string; the low gift boxes go under the right one)
  api.decorAt?.('ticketbooth', W * 0.2, H * 0.3);
  api.decorAt?.('giftboxes', W * 0.84, H * 0.3);
  api.decorAt?.('stripelamp', W * 0.11, H * 0.66);
  api.decorAt?.('flagpole', W * 0.9, H * 0.9);
  const glows = lamps.map(([x, y]) => [x, y, 65]);
  if (wd) funfairWorld(api, A, wd, glows);
  api.after.push(() => {
    for (const [x, y, h] of glows) stampGlow(G(x, y, h), 12, [1, 0.78, 0.4], 0.3);
  });
}

// ------------------------------------------------------------------------------- world
// The rides around the entrance square: a ferris wheel up on the left, a swing ride up on the
// right, bumper cars down on the right, a second carousel down on the left, kiosks, the gate at the
// bottom; railings and planters line the promenades.
function funfairWorldPlan(api) {
  const { HV } = api;
  const plan = {
    wheel: { x: -190, y: -0.5 * HV },
    swing: { x: 560, y: -0.42 * HV },
    bumper: { x: 560, y: 1.28 * HV },
    carousel2: { x: -170, y: 1.22 * HV },
    gate: { x: 180, y: 1.72 * HV },
  };
  plan.lawns = [
    { x0: -320, x1: -150, y0: 0.35 * HV, y1: 0.85 * HV },
    { x0: 520, x1: 700, y0: 0.35 * HV, y1: 0.66 * HV },
    { x0: 40, x1: 320, y0: -0.86 * HV, y1: -0.62 * HV },
    { x0: 40, x1: 320, y0: 1.2 * HV, y1: 1.42 * HV },
    { x0: -340, x1: -200, y0: -0.98 * HV, y1: -0.76 * HV },
    { x0: 430, x1: 690, y0: -1.0 * HV, y1: -0.76 * HV },
  ];
  plan.rings = [
    { x: plan.wheel.x, y: plan.wheel.y + 30, r: 80 },
    { x: plan.swing.x, y: plan.swing.y, r: 72 },
    { x: plan.carousel2.x, y: plan.carousel2.y, r: 62 },
  ].filter((r) => api.inWorld(r.x, r.y, -40));
  return plan;
}

// a ferris wheel: two A-frame legs, a wheel of capsule rims and spokes, coloured gondolas
function ferrisWheel(P, A, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    const R = 74;
    const hy = R + 16;
    const o = ord();
    raw(A.cream, o);
    box([c[0], 2, c[2]], [44, 2, 16], soft);
    raw(P.white, o);
    for (const s of [-1, 1]) {
      capsule3([c[0] - 30, 3, c[2] + s * 10], [c[0], hy, c[2] + s * 6], 2, gl);
      capsule3([c[0] + 30, 3, c[2] + s * 10], [c[0], hy, c[2] + s * 6], 2, gl);
    }
    capsule3([c[0], hy, c[2] - 7], [c[0], hy, c[2] + 7], 2.4, gl);
    const w = ord();
    const N = 28;
    for (const dz of [-4, 4]) {
      raw(P.white, w);
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * TAU;
        const a1 = ((i + 1) / N) * TAU;
        capsule3([c[0] + cos(a0) * R, hy + sin(a0) * R, c[2] + dz], [c[0] + cos(a1) * R, hy + sin(a1) * R, c[2] + dz], 1.2, gl);
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        capsule3([c[0], hy, c[2] + dz], [c[0] + cos(a) * R, hy + sin(a) * R, c[2] + dz], 0.6, gl);
      }
    }
    raw(A.bulb, w);
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) / 14) * TAU;
      ball([c[0] + cos(a) * R, hy + sin(a) * R, c[2] + 5.4], 1.2, () => 0.9);
    }
    const COL = [P.red, A.sky, A.butter, A.mint, A.pink, A.lilac];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.13;
      const gx = c[0] + cos(a) * R;
      const gyy = hy + sin(a) * R - 8;
      const g = ord();
      raw(P.iron, g);
      capsule3([gx, gyy + 8, c[2]], [gx, gyy + 3, c[2]], 0.5, gl);
      raw(COL[i % COL.length], g);
      box([gx, gyy, c[2]], [5, 3.6, 4.6], soft);
      raw(A.cream, g);
      box([gx, gyy + 4.2, c[2]], [5.6, 0.8, 5.2], soft);
    }
  };
}

// a swing ride: a striped tower, a tilted canopy, chairs splayed out on chains
function swingRide(P, A, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    const ang = (wx, wz, n) => floor(((atan2(wz - c[2], wx - c[0]) + PI) / TAU) * n + 0.5) % n;
    const o = ord();
    raw(A.cream, o);
    frustum([c[0], 0, c[2]], [c[0], 3, c[2]], 22, 20, soft);
    raw(A.sky, o);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(wy / 6) % 2 ? A.cream : -1));
    frustum([c[0], 3, c[2]], [c[0], 74, c[2]], 6, 4.4, gl);
    skin3(null);
    const r = ord();
    raw(A.lilac, r);
    skin3((qx, qy, qz, wx, wy, wz) => (ang(wx, wz, 12) % 2 ? A.cream : -1));
    frustum([c[0], 70, c[2]], [c[0], 74, c[2]], 34, 34, soft);
    cone([c[0], 84, c[2]], 36, 10, 12, lit(0.32, 0.5, 0.16, 0.2, 6));
    skin3(null);
    raw(A.gold, r);
    ball([c[0], 95, c[2]], 2.4, gl);
    const COL = [P.red, A.butter, A.mint, A.pink, A.sky, A.lilac];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.26;
      const top = [c[0] + cos(a) * 30, 70, c[2] + sin(a) * 30];
      const seat = [c[0] + cos(a) * 46, 34, c[2] + sin(a) * 46];
      const s = ord();
      raw(P.iron, s);
      capsule3(top, [seat[0], seat[1] + 4, seat[2]], 0.3, 0.3);
      raw(COL[i % COL.length], s);
      box(seat, [2.8, 1.4, 2.8], soft, rotY(-a));
    }
  };
}

// bumper cars: an open pavilion (striped roof on posts) over a dark floor with little cars
function bumperCars(P, A, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(A.dark, o);
    box([c[0], 1, c[2]], [66, 1, 40], lit(0.3, 0.4, 0.1, 0.5, 10));
    raw(A.gold, o);
    box([c[0], 2.6, c[2] + 40], [66, 0.8, 1], gl);
    const COL = [P.red, A.sky, A.butter, A.mint, A.pink];
    for (let i = 0; i < 6; i++) {
      const R = rng(40 + i);
      const px = c[0] - 48 + (i % 3) * 46 + (R() - 0.5) * 12;
      const pz = c[2] - 18 + floor(i / 3) * 34 + (R() - 0.5) * 8;
      const k = ord();
      raw(COL[i % COL.length], k);
      ball([px, 5, pz], [7, 4, 9], soft, rotY(R() * TAU));
      raw(P.iron, k);
      capsule3([px, 8, pz - 4], [px, 56, pz - 4], 0.4, gl);
    }
    const r = ord();
    raw(P.white, r);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) capsule3([c[0] + sx * 64, 2, c[2] + sz * 38], [c[0] + sx * 64, 56, c[2] + sz * 38], 1.4, gl);
    raw(P.red, r);
    skin3((qx, qy, qz, wx) => (floor((wx - c[0] + 300) / 11) % 2 ? A.cream : -1));
    box([c[0], 58, c[2]], [70, 2.2, 44], soft);
    skin3(null);
    raw(A.bulb, r);
    for (let k = 0; k < 13; k++) ball([c[0] - 66 + k * 11, 55, c[2] + 44.6], 1, () => 0.9);
  };
}

// the entrance gate: two towers with striped cone roofs (gateTower), an arch of bulbs and a sign
function gateTower(P, A, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    {
      const tx = c[0];
      const o = ord();
      raw(A.cream, o);
      skin3((qx, qy, qz, wx, wy, wz) => (wy > 8 && floor(wy / 7) % 2 ? A.pink : -1));
      frustum([tx, 0, c[2]], [tx, 58, c[2]], 12, 11, gl);
      skin3(null);
      raw(A.gold, o);
      frustum([tx, 58, c[2]], [tx, 61, c[2]], 13.4, 13.4, gl);
      raw(A.teal, o);
      skin3((qx, qy, qz, wx, wy, wz) => (floor(((atan2(wz - c[2], wx - tx) + PI) / TAU) * 12) % 2 ? A.cream : -1));
      cone([tx, 82, c[2]], 15, 21, 12, lit(0.32, 0.5, 0.16, 0.2, 6));
      skin3(null);
      raw(A.gold, o);
      ball([tx, 84, c[2]], 2, gl);
    }
  };
}
function gateArch(P, A, x, y) {
  return (ord) => {
    const c = G(x, y, 0);
    const a = ord();
    raw(A.gold, a);
    const N = 18;
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const p = [c[0] - 48 + 96 * t, 50 + sin(t * PI) * 18, c[2]];
      if (prev) capsule3(prev, p, 1.6, gl);
      prev = p;
    }
    raw(A.bulb, a);
    for (let i = 1; i < N; i++) {
      const t = i / N;
      ball([c[0] - 48 + 96 * t, 52.6 + sin(t * PI) * 18, c[2] + 1.6], 1.1, () => 0.92);
    }
    raw(P.red, a);
    box([c[0], 58, c[2] + 1], [26, 6, 1], soft);
    raw(A.cream, a);
    box([c[0], 58, c[2] + 2.2], [22, 3.6, 0.3], lit(0.4, 0.4, 0.2));
  };
}

function funfairWorld(api, A, wd, glows) {
  const { P, W, HV, X0, X1, Y0, Y1, add } = api;
  const ok = (x, y, m = 24) => api.inWorld(x, y, m);
  let nP = 0;
  let nSit = 0;
  let nStand = 0;
  const tossNext = () => nP++ % 3 === 1;
  const { wheel, swing, bumper, carousel2, gate: gt } = wd;
  if (ok(wheel.x, wheel.y)) add(wheel.x, wheel.y, ferrisWheel(P, A, wheel.x, wheel.y), { block: { x: wheel.x, y: wheel.y, rx: 48, ry: 14 } });
  if (ok(swing.x, swing.y)) add(swing.x, swing.y, swingRide(P, A, swing.x, swing.y), { block: { x: swing.x, y: swing.y, rx: 24, ry: 12 } });
  if (ok(bumper.x, bumper.y)) add(bumper.x, bumper.y + 20, bumperCars(P, A, bumper.x, bumper.y), { block: { x: bumper.x, y: bumper.y, rx: 72, ry: 24 } });
  if (ok(carousel2.x, carousel2.y)) add(carousel2.x, carousel2.y, carousel(P, A, carousel2.x, carousel2.y, 0.8), { block: { x: carousel2.x, y: carousel2.y + 1, rx: 48, ry: 25 } });
  if (ok(gt.x, gt.y, 10)) {
    add(gt.x, gt.y, gateArch(P, A, gt.x, gt.y), { noBlock: true });
    for (const s of [-1, 1]) add(gt.x + s * 60, gt.y, gateTower(P, A, gt.x + s * 60, gt.y), { block: { x: gt.x + s * 60, y: gt.y - 1, rx: 14, ry: 7 } });
  }
  // pennants between the swing ride and poles, and from the second carousel
  const swingPoles = [[swing.x - 120, swing.y + 70], [swing.x + 20, swing.y + 140]].filter(([x, y]) => ok(x, y));
  for (const [x, y] of swingPoles) add(x, y, pole(P, A, x, y, 70), { block: { x, y: y - 1, rx: 6, ry: 4 } });
  if (swingPoles.length) add(swing.x, swing.y + 2, pennants(P, A, swing.x, swing.y, 34, 72, swingPoles.map(([x, y]) => [x, y, 68]), HV), { noBlock: true });
  // food kiosks along the promenades
  const KIO = [
    [-120, 0.2 * HV, { body: A.pink, roofA: P.red, roofB: P.white }],
    [480, 0.25 * HV, { body: A.mint, roofA: A.lilac, roofB: P.white }],
    [-60, -0.95 * HV, { body: A.butter, roofA: A.teal, roofB: P.white }],
    [600, 0.75 * HV, { body: A.sky, roofA: P.red, roofB: A.butter, posters: [A.pink, P.white, A.butter, A.mint] }],
    [360, -0.85 * HV, { body: A.lilac, roofA: A.butter, roofB: P.white }],
    [30, 1.45 * HV, { body: A.mint, roofA: P.red, roofB: P.white }],
  ];
  for (const [x, y, o] of KIO) if (ok(x, y)) add(x, y, kiosk(P, x, y, o), { block: { x, y: y - 1, rx: 18, ry: 9 } });
  // railings around the rides (rails are low: pigeons hop the gaps, no block)
  const ringRail = (cx, cy, r, gapA) => {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const a = gapA + 0.5 + (i / 20) * (TAU - 1);
      pts.push([cx + cos(a) * r, cy + sin(a) * r * 0.5]);
    }
    if (pts.every(([x, y]) => ok(x, y, 4))) add(cx, cy + r * 0.5, railing(P, A, pts), { noBlock: true });
  };
  ringRail(swing.x, swing.y, 66, PI / 2);
  ringRail(carousel2.x, carousel2.y, 58, PI / 2);
  // topiary planters and lamps along the promenades
  const tops = [[-40, 0.1 * HV], [400, 0.05 * HV], [-250, 0.62 * HV], [620, 0.45 * HV], [-30, 0.98 * HV], [400, 1.0 * HV], [100, -0.3 * HV], [260, -0.36 * HV], [-280, -0.15 * HV], [660, -0.1 * HV], [80, 1.62 * HV], [280, 1.62 * HV], [-300, 1.5 * HV], [460, 1.6 * HV], [-100, -0.7 * HV], [470, -0.68 * HV]];
  tops.forEach(([x, y], i) => ok(x, y) && add(x, y, topiary(A, x, y, 60 + i, 1 + hash2(i, 3) * 0.3), { block: { x, y: y - 1, rx: 9, ry: 5 } }));
  for (const [x, y] of [[-70, 0.42 * HV], [430, 0.5 * HV], [-200, -0.05 * HV], [560, 0.05 * HV], [30, -0.55 * HV], [330, -0.55 * HV], [-30, 1.25 * HV], [400, 1.4 * HV], [100, 1.7 * HV], [260, 1.7 * HV], [-260, 0.95 * HV], [660, 1.0 * HV]]) {
    if (!ok(x, y)) continue;
    add(x, y, lamp(P, x, y));
    glows.push([x, y, 65]);
  }
  // trees on the lawns
  wd.lawns.forEach((l, li) => {
    const n = max(2, Math.round(((l.x1 - l.x0) * (l.y1 - l.y0)) / 9000));
    const R = rng(200 + li);
    for (let i = 0; i < n; i++) {
      const x = l.x0 + 22 + R() * (l.x1 - l.x0 - 44);
      const y = l.y0 + 24 + R() * (l.y1 - l.y0 - 34);
      const big = 0.85 + R() * 0.35;
      if (ok(x, y)) add(x, y, lawnTree(P, A, x, y, 300 + li * 10 + i, big), { block: { x, y: y - 2, rx: 10 * big, ry: 6 * big } });
    }
  });
  // benches along the promenades turned toward the square, families standing about
  const bench = (x, y, sit = true) => ok(x, y) && benchToward(api, x, y, sit ? FAIR_SIT[nSit++ % FAIR_SIT.length] : null, { toss: sit && tossNext(), P, wood: A.teal });
  bench(-120, 0.55 * HV);
  bench(500, 0.55 * HV);
  bench(-20, -0.4 * HV, false);
  bench(380, -0.42 * HV);
  bench(-80, 1.05 * HV);
  bench(450, 1.08 * HV);
  bench(-270, 0.3 * HV, false);
  bench(640, 0.3 * HV);
  const stand = (x, y, opts = {}) => ok(x, y) && stander(api, x, y, FAIR_STAND[nStand++ % FAIR_STAND.length], { toss: opts.toss ?? tossNext(), ...opts });
  stand(-40, 0.75 * HV);
  stand(420, 0.78 * HV, { carry: 'popcorn', scale: 0.8, toss: false });
  stand(160, -0.25 * HV);
  stand(220, -0.28 * HV, { scale: 0.8, toss: false });
  stand(130, 1.5 * HV);
  stand(240, 1.55 * HV, { pose: 'phone', toss: false });
  stand(-200, 1.45 * HV, { scale: 0.8, toss: false, dir: PI * 0.6 });
}
