// Sky islands as true 3D solids for the aviary (새장, 섬 마을): each island is one signed distance
// field ray-marched by blob3 — a flat grass top at the island's height with a rounded lip, an earth
// slab, a long rock root tapering to a point with side roots and faceted rock lumps — skinned by
// height (the top's own painting, a soil band, strata, rock) and lit by the same sun, through the
// same camera, as the pieces standing on it. Root strands hang under the slab's rim, vines down its
// face. Also: soft cloud heaps (smooth unions of spheres) and plank bridges between two world points.
// Everything here is in world coordinates (x, height, z = 2 × (game y − HV / 2)): see view.js G.
import { raw, clamp } from './core.js';
import { blob3, capsule3, ball, box, frustum, rotY, model, smin, smax, sdBox, skin3 } from './core3d.js';
import { hash2, fbm2, rng } from './kit.js';

const { floor, abs, sin, cos, PI, hypot, max, min, atan2, pow } = Math;
const TAU = PI * 2;
const sh = (l, qx, qy, qz, nv, up) => clamp(0.28 + 0.48 * l + 0.14 * max(0, up), 0.03, 0.97);
const goldSh = (l, qx, qy, qz, nv, up, spec) => clamp(0.3 + 0.46 * l + 0.16 * max(0, up) + 0.7 * max(0, spec) ** 9, 0.03, 0.99);
const rootSh = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.46 + 0.42 * l + 0.08 * max(0, up) + (sin(wy * 1.3 + wx) > 0.6 ? 0.08 : 0), 0.14, 0.97);
const vineSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.3 + 0.44 * l + (hash2(floor(wx * 2 + wz), floor(wy * 2)) - 0.5) * 0.2, 0.06, 0.92);

// q: { x, y (top height), z, r, T (slab), C (root), seed, lobes: [[angle, dist (× r), size]],
//      top(wx, wz) → { m, s } | null (the top's own painting: paths, fields; null = grass) }
// X: the aviary's materials (aviary-kit mats: Mt, cliff, rock, root…)
// Returns { draw, shadow }: the solid with its strands, and a cheap stand-in for the sun's passes.
// the rim's wobble round an island (the same for its solid and its top layer)
function wobble(seed) {
  const NT = 128;
  const wob = new Float32Array(NT);
  for (let i = 0; i < NT; i++) {
    const a = (i / NT) * TAU;
    wob[i] = 1 + (fbm2(cos(a) * 1.6 + 3 + seed, sin(a) * 1.6 + 5, 3) - 0.5) * 0.12;
  }
  return (a) => {
    const f = ((a / TAU) * NT + NT) % NT;
    const i = floor(f);
    const t = f - i;
    return wob[i] * (1 - t) + wob[(i + 1) % NT] * t;
  };
}
// q.cover: the top is drawn over by islandTop (so the solid paints plain grass there, and leaves
// the moss and the vines to the top layer, which grows them with the island's life)
export function islandSolid(X, q) {
  const { Mt } = X;
  const wAt = wobble(q.seed);
  const { r, T, C } = q;
  const R = rng(q.seed * 7 + 3);
  const lobes = (q.lobes ?? []).map(([a, d, s]) => ({ x: cos(a) * d * r, z: sin(a) * d * r, rt: r * 0.34 * s, len: C * 0.55 * s }));
  // faceted rocks bulging from the root: boxes turned every way, joined with a small blend
  const rootR = (y) => r * 0.8 * pow(clamp((y + T + C) / (C + 6), 0, 1), 1.05);
  const lumps = [];
  const nl = Math.round(10 + r / 9);
  for (let i = 0; i < nl; i++) {
    // rock ledges: wide, low blocks set into the root, their faces turned outward (a little askew)
    const a = R() * TAU;
    const y = -T - 4 - R() * C * 0.8;
    const rad = rootR(y) * 0.94 + 2;
    const s = (0.6 + R() * 0.7) * min(1, 0.45 + r / 160);
    const ya = -a + PI / 2 + (R() - 0.5) * 0.7;
    const ta = (R() - 0.5) * 0.5;
    lumps.push({ x: cos(a) * rad, y, z: sin(a) * rad, a: (7 + R() * 6) * s, b: (3 + R() * 3) * s, c: (4 + R() * 3) * s, cy: cos(ya), sy: sin(ya), ct: cos(ta), st: sin(ta) });
  }
  const dist = (x, y, z) => {
    const rr = hypot(x, z);
    const w = wAt(atan2(z, x));
    // the slab: flat top at 0, the rim rounded into a lip, sides leaning in a little
    const side = rr - r * w * (1 + 0.05 * (y / T));
    let d = smax(smax(side, y, 3.2), -T - 6 - y, 4);
    // the root: a cone sagging to a point, only under the slab
    if (y < -T + 8) d = smin(d, max((rr - rootR(y) * w) * 0.62, -T - C - y, y + T - 8), 10);
    for (const L of lobes) {
      if (y > -T + 8 || y < -T - L.len - 2) continue;
      const kk = (y + T + L.len) / (L.len + 6);
      const rl = hypot(x - L.x, z - L.z);
      d = smin(d, max((rl - L.rt * pow(clamp(kk, 0, 1), 0.8)) * 0.6, -T - L.len - y, y + T - 8), 8);
    }
    // far from the root, the ledges (which stand at most ~14 out of it) need not be looked at
    if (d > 30) return d - 16;
    for (const L of lumps) {
      const dx = x - L.x;
      const dy = y - L.y;
      const dz = z - L.z;
      const reach = max(0, d) + 18;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      // yaw, then tilt
      const ux = dx * L.cy - dz * L.sy;
      const uz = dx * L.sy + dz * L.cy;
      const vy = dy * L.ct - uz * L.st;
      const vz = dy * L.st + uz * L.ct;
      d = smin(d, sdBox(ux, vy, vz, L.a, L.b, L.c) - 0.8, 3.2);
    }
    return d;
  };
  // which part a point is (y relative to the top, the normal's up, world x/z)
  const part = (py, up, wx, wz) => {
    if (py > -1.2 && up > 0.55) return (!q.cover && q.top && q.top(wx, wz)) || GRASS;
    if (py > -2.6) return LIP;
    if (py > -6) return SOIL;
    if (py > -T - 2) {
      const a = atan2(wz - q.z, wx - q.x);
      const v = floor((a * r) / 2.2);
      if (!q.cover && hash2(v, 17 + q.seed) > 0.88 && -py < T * (0.35 + hash2(v, 23) * 0.8)) return MOSS;
      return EARTH;
    }
    return ROCK;
  };
  const GRASS = { m: Mt.grass, s: null, top: 1 };
  const LIP = { m: Mt.grass, s: 0.44 };
  const SOIL = { m: X.cliff, s: 0.16 };
  const MOSS = { m: Mt.canopy, s: null, moss: 1 };
  const EARTH = { m: X.cliff, s: null, earth: 1 };
  const ROCK = { m: X.rock, s: null, rock: 1 };
  const shade = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
    const py = wy - q.y;
    const p = part(py, up, wx, wz);
    if (p.s != null) return clamp(p.s + 0.08 * l, 0.03, 0.97);
    if (py > -1.2 && up > 0.55) {
      // grass: soft mowing stripes and patches (the whole top faces the sun alike)
      const stripe = floor((wx + 400) / 14) % 2 ? 0.03 : -0.03;
      return clamp(0.5 + 0.12 * l + stripe + (fbm2(wx * 0.05, wz * 0.045, 3) - 0.5) * 0.24 + (hash2(floor(wx / 3), floor(wz / 2)) > 0.93 ? 0.1 : 0), 0.08, 0.96);
    }
    if (p.moss) return clamp(0.3 + 0.4 * l + (hash2(floor(wx), floor(wy)) - 0.5) * 0.2, 0.06, 0.9);
    if (p.earth) {
      const band = sin((py + fbm2(wx * 0.04, wz * 0.04, 2) * 10) * 0.75);
      const peb = hash2(floor((wx + wz) / 3), floor(py / 2)) > 0.9 ? 0.1 : 0;
      return clamp(0.26 + 0.44 * l + band * 0.08 + peb + (py > -10 ? (py + 10) * -0.015 : 0), 0.03, 0.92);
    }
    // rock: the facets' own light, faint cracks, darker toward the point
    const row = floor(-py / 6);
    const a = atan2(wz - q.z, wx - q.x) * r;
    const crack = hash2(floor((a + (row & 1) * 4) / 8), row + q.seed * 17) > 0.7 && (-py % 6) < 0.8;
    return clamp(0.24 + 0.5 * l - clamp((-py - T) / C, 0, 1) * 0.12 + (hash2(floor(a / 5), row) - 0.5) * 0.08 - (crack ? 0.1 : 0), 0.03, 0.92);
  };
  const skin = (px, py, pz, wx, wy, wz, up) => part(wy - q.y, up, wx, wz).m;
  const bc = [0, -(T + C) / 2 + 3, 0];
  const br = hypot(r * 1.12, (T + C) / 2 + 10);
  // root strands under the rim and vines down the slab: fixed once
  const RR = rng(q.seed * 11 + 5);
  const strands = [];
  for (let i = 0, n = Math.round(r / 3.2); i < n; i++) {
    // mostly on the side facing the eye (+z), where they show under the rim
    const a = 0.15 + RR() * (PI - 0.3) + (RR() < 0.25 ? PI : 0);
    const rad = r * (0.86 + RR() * 0.12);
    const len = (14 + RR() * 34) * min(1.2, r / 130 + 0.35);
    const pts = [[q.x + cos(a) * rad, q.y - T + 2, q.z + sin(a) * rad]];
    for (let k = 1; k <= 5; k++) {
      const p = pts[k - 1];
      const out = k === 1 ? 1.6 : 0.4;
      pts.push([p[0] + (RR() - 0.5) * 3.4 + cos(a) * out, p[1] - len / 5, p[2] + (RR() - 0.5) * 3.4 + sin(a) * out]);
    }
    strands.push({ pts, w: 2 + RR() * 0.9 });
  }
  const vines = [];
  for (let i = 0, n = q.cover ? 0 : Math.round(r / 6); i < n; i++) {
    const a = RR() * TAU;
    const len = 5 + RR() * T * 0.6;
    vines.push([a, len]);
  }
  const draw = (ord) => {
    const o = ord();
    raw(X.cliff, o);
    model([q.x, q.y, q.z]);
    skin3(skin);
    blob3(bc, br, dist, shade, { steps: 96, ao: 0.25 });
    skin3(null);
    model();
    // root strands: thick and lit at the top, thinning down
    raw(X.root, o);
    for (const S of strands) {
      for (let k = 0; k < 5; k++) capsule3(S.pts[k], S.pts[k + 1], S.w * (1 - k * 0.17), rootSh);
    }
    raw(Mt.canopy, o);
    for (const [a, len] of vines) {
      const rad = r * wAt(a) + 0.6;
      const p0 = [q.x + cos(a) * rad, q.y - 1.5, q.z + sin(a) * rad];
      const p1 = [q.x + cos(a) * (rad + 0.8), q.y - 1.5 - len, q.z + sin(a) * (rad + 0.8)];
      capsule3(p0, p1, 0.9, vineSh);
      ball(p1, 1.5, vineSh);
    }
  };
  // the sun's passes: slab and root as two frustums (the top a little under the real one, so the
  // grass does not shade itself)
  const shadow = (ord) => {
    ord();
    frustum([q.x, q.y - T - 4, q.z], [q.x, q.y - 2.5, q.z], r * 0.95, r * 0.99, 0.5);
    frustum([q.x, q.y - T - C, q.z], [q.x, q.y - T - 2, q.z], 0.5, r * 0.8, 0.5);
  };
  return { draw, shadow };
}

// The top of an island as its own thin layer over the solid (islandSolid with q.cover): the solid's
// top and lip, 0.3 proud of it, painted by q.top(wx, wz) → { m, s } | null (null: grass, or dry
// earth when q.dry(wx, wz)); its lip green or bare with life (0..1), vines down the face in number
// with life. Drawn each bake, so a top can change with what was bought while the solid is kept.
export function islandTop(X, q, life = 1) {
  const { Mt } = X;
  const wAt = wobble(q.seed);
  const { r, T } = q;
  const dist = (x, y, z) => {
    const rr = hypot(x, z);
    const side = rr - r * wAt(atan2(z, x)) * (1 + 0.05 * (y / T)) - 0.3;
    return smax(smax(side, y - 0.3, 3.2), -3.4 - y, 1);
  };
  const GRASS = { m: Mt.grass, s: null };
  const look = q.look || {};
  const DRY = { m: look.m || X.dry, s: null, dry: 1 };
  const LIPG = { m: Mt.grass, s: 0.44 };
  const LIPD = { m: look.m || X.dry, s: look.lip ?? 0.3 };
  const lipAlive = (wx, wz) => life >= 1 || (life > 0 && fbm2(wx * 0.03 + q.seed, wz * 0.03, 2) < 0.2 + life * 0.7);
  const part = (py, up, wx, wz) => {
    if (py > -0.9 && up > 0.55) return (q.top && q.top(wx, wz)) || (q.dry && q.dry(wx, wz) ? DRY : GRASS);
    return lipAlive(wx, wz) ? LIPG : LIPD;
  };
  const shade = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
    const p = part(wy - q.y, up, wx, wz);
    if (p.s != null) return clamp(p.s + 0.08 * l, 0.03, 0.97);
    if (p.dry && look.shade) return look.shade(l, wx, wz);
    if (p.dry) {
      // bare earth: dull, cracked a little, pebbles
      const crack = abs(fbm2(wx * 0.11, wz * 0.08, 2) - 0.5) < 0.018;
      return clamp(0.46 + 0.08 * l + (fbm2(wx * 0.04 + 7, wz * 0.04, 3) - 0.5) * 0.22 + (hash2(floor(wx / 2), floor(wz / 3)) > 0.95 ? -0.12 : 0) - (crack ? 0.14 : 0), 0.12, 0.8);
    }
    const stripe = floor((wx + 400) / 14) % 2 ? 0.03 : -0.03;
    return clamp(0.5 + 0.12 * l + stripe + (fbm2(wx * 0.05, wz * 0.045, 3) - 0.5) * 0.24 + (hash2(floor(wx / 3), floor(wz / 2)) > 0.93 ? 0.1 : 0), 0.08, 0.96);
  };
  const skin = (px, py, pz, wx, wy, wz, up) => part(wy - q.y, up, wx, wz).m;
  const RR = rng(q.seed * 13 + 9);
  const vines = [];
  for (let i = 0, n = Math.round((r / 5) * life); i < n; i++) vines.push([RR() * TAU, 5 + RR() * T * 0.6]);
  return (ord) => {
    const o = ord();
    raw(Mt.grass, o);
    model([q.x, q.y, q.z]);
    skin3(skin);
    blob3([0, -1.5, 0], r * 1.1 + 3, dist, shade, { steps: 40, ao: 0 });
    skin3(null);
    model();
    raw(Mt.canopy, o);
    for (const [a, len] of vines) {
      const rad = r * wAt(a) + 0.9;
      const p0 = [q.x + cos(a) * rad, q.y - 1.5, q.z + sin(a) * rad];
      const p1 = [q.x + cos(a) * (rad + 0.8), q.y - 1.5 - len, q.z + sin(a) * (rad + 0.8)];
      capsule3(p0, p1, 0.9, vineSh);
      ball(p1, 1.5, vineSh);
    }
  };
}

// a soft cloud heap round world point c: a smooth union of spheres, flat-ish underneath
const cloudSh = (l, qx, qy, qz, nv, up) => clamp(0.52 + 0.28 * l + 0.16 * max(0, up) - 0.12 * max(0, -up), 0.24, 0.99);
export function cloudHeap(X, c, w = 60, h = 26, seed = 1) {
  const R = rng(seed);
  const S = [];
  const n = Math.round(8 + w / 9);
  for (let i = 0; i < n; i++) {
    const a = R() - 0.5;
    const u = R();
    const rad = (8 + R() * 8) * (1 - abs(a) * 0.6) * (0.7 + w / 160) + u * 4;
    S.push([a * w * 1.7, (1 - abs(a) * 1.4) * u * h, (R() - 0.5) * w * 0.55, rad]);
  }
  let bx = 0;
  for (const s of S) bx = max(bx, hypot(s[0], s[1], s[2]) + s[3]);
  const dist = (x, y, z) => {
    let d = 1e9;
    for (const [sx, sy, sz, sr] of S) d = smin(d, hypot(x - sx, y - sy, z - sz) - sr, 6);
    return smax(d, -y - 6, 3);
  };
  return (ord) => {
    const o = ord();
    raw(X.cloud, o);
    model(c);
    blob3([0, 0, 0], bx + 2, dist, cloudSh, { steps: 64, ao: 0.12 });
    model();
  };
}

// a plank bridge between world points A and B (decks 1.4 above them): on a slope the planks become
// steps; posts every ~22 with gold caps; rope rails sagging between the posts
const plankSh = (l, qx, qy, qz, nv, up) => clamp(0.34 + 0.4 * l + 0.14 * max(0, up), 0.06, 0.94);
export function bridgeW(X, A, B, w = 10) {
  return (ord) => {
    const o = ord();
    const dx = B[0] - A[0];
    const dz = B[2] - A[2];
    const L = hypot(dx, dz);
    const ux = dx / L;
    const uz = dz / L;
    const px = uz;
    const pz = -ux;
    const Rm = rotY(atan2(ux, uz));
    const rise = min(4, L * 0.02);
    const deck = (u) => A[1] + (B[1] - A[1]) * u + 1.4 + sin(u * PI) * rise;
    const at = (u, s, h) => [A[0] + dx * u + px * s, h, A[2] + dz * u + pz * s];
    raw(X.plank, o);
    const n = max(3, floor(L / 2.4));
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) capsule3(at(i / n, s * (w / 2 - 1), deck(i / n) - 1.1), at((i + 1) / n, s * (w / 2 - 1), deck((i + 1) / n) - 1.1), 0.8, sh);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      box(at(u, 0, deck(u)), [w / 2, 0.45, 0.95], (l, qx, qy, qz, nv, up) => clamp(plankSh(l, qx, qy, qz, nv, up) + (hash2(i, 3) - 0.5) * 0.1, 0.06, 0.94), Rm);
    }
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
        tops[si].push(t);
      });
    }
    raw(X.rope, o);
    for (const side of tops) {
      for (let j = 0; j < side.length - 1; j++) {
        const p = side[j];
        const qq = side[j + 1];
        let prev = p;
        for (let k = 1; k <= 6; k++) {
          const t = k / 6;
          const cur = [p[0] + (qq[0] - p[0]) * t, p[1] + (qq[1] - p[1]) * t - sin(t * PI) * 2.2, p[2] + (qq[2] - p[2]) * t];
          capsule3(prev, cur, 0.32, sh);
          prev = cur;
        }
      }
    }
  };
}
