// Winter park (겨울 공원): soft snow over the lawn with drifts, wind ripples, sparkle, walkers'
// footprints and a sled run straight across the square; a shovelled path of wet setts across the
// bottom. Bare trees with snow along their limbs, a snow-covered spruce, a snowy bench where a
// grandmother in a winter coat tosses crumbs, a lamp. In a world bake: more shovelled paths, a
// frozen pond, groves of bare trees and spruces, benches and lamps along the paths.
// The sled event (rules/game) crosses the core along SLED_K × H (api.sledY, core-local).
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, pyramid, model, rotY, rotX } from './core3d.js';
import { G } from './view.js';
import { hash2, fbm2, rng, lit, gridded } from './kit.js';
import { lamp, bench, stampGlow, faceTo, stander } from './props.js';
import { PEOPLE } from './person3d.js';

const { floor, max, min, abs, sin, cos, PI, hypot } = Math;
const TAU = PI * 2;
const sh = lit(0.28, 0.48, 0.14);
// snow: bright on top, blue-grey on the shaded sides, faint grain
export const snowSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.42 + 0.4 * l + 0.16 * max(0, up) + (fbm2(wx * 0.4, wz * 0.4 + wy * 0.3, 2) - 0.5) * 0.1, 0.06, 0.98);

// the sled run: core-local ground y = SLED_K × H
export const SLED_K = 0.62;

let HV = 0;

export function winterMats(api) {
  const { M } = api;
  return {
    snow: M('34405e 475676 5d6e90 7688aa 90a2c0 aabcd4 c4d4e4 dce6f0 f0f5fa fdfeff', '242c44', 0.22, 0.08),
    sett: M('221e26 302a32 403840 524850 665a60 7a6c70 908084 a69699', '16121a', 0.24, 0.08),
    bark: M('140e12 21171a 2f2124 3f2d2c 513a36 664a42', '0c0809', 0.2, 0.1),
    spruce: M('0c1a1a 112624 18332e 21423a 2c5446 3a6852 4e7e60', '081211', 0.2, 0.1),
    ice: M('1e3654 2a4a6c 3a6284 527ea0 6e9cba 90bcd2 b6d8e6 dceef4 f6fcff', '16263c', 0.2, 0.06),
    berry: M('2e0f1e 52162a 7d1f33 a82d3b cc4442 e8664d', '1f0a14', 0.12, 0.12),
  };
}

// people in winter coats, hats and scarves
const WP = {
  gran: { ...PEOPLE.gran, top: '#6a3e4e', bottom: '#3e3846', scarf: '#c0553f', hat: '#e3dccf' },
  man: { ...PEOPLE.man, top: '#3c4658', bottom: '#2c2f3a', scarf: '#d9a441', hat: '#2e3444' },
  kid: { ...PEOPLE.kid, top: '#d9493f', bottom: '#2e3a5a', scarf: '#f2e4c4', hat: '#3f6fa8' },
  coatA: { ...PEOPLE.commuterA, top: '#5a3a2e', scarf: '#4f8f6e', hat: '#c9b48a' },
  coatB: { ...PEOPLE.commuterB, top: '#2f5a4a', scarf: '#e8d8b0', hat: '#a8584a' },
  kid2: { ...PEOPLE.kid, top: '#4f8f6e', hair: '#c9a06a', bottom: '#5a3a4a', scarf: '#d9493f', hat: '#e8b04a' },
};
const SIT = [WP.gran, WP.coatA, WP.man, WP.coatB];
const STAND = [WP.kid, WP.man, WP.coatB, WP.kid2, WP.coatA];

// ------------------------------------------------------------------------------- ground plan
// shovelled paths: horizontal ones (y of the top edge at each x, 18 wide) and, in a world, two
// vertical ones beyond the core's sides (x of the left edge at each y, 18 wide)
const PW = 18;
function plan(api) {
  const { W, H, X0, X1, Y0, Y1, outer } = api;
  const hz = [(x) => H - 92 + sin(x * 0.012) * 14];
  const vt = [];
  if (outer) {
    hz.push((x) => -0.46 * HV + sin(x * 0.01 + 1) * 18);
    hz.push((x) => 1.5 * HV + sin(x * 0.011 + 2) * 16);
    vt.push((y) => -200 + sin(y * 0.009) * 16);
    vt.push((y) => W + 190 + sin(y * 0.008 + 1.5) * 16);
  }
  const sledY = Math.round(SLED_K * H);
  const pond = outer ? { x: -98, y: 1.16 * HV, rx: 74, ry: 32 } : null;
  // footprints and sled grooves: a mask over the baked area (1: a print, 2: a runner groove)
  const x0 = floor(X0);
  const y0 = floor(Y0);
  const w = Math.ceil(X1) - x0 + 1;
  const h = Math.ceil(Y1) - y0 + 1;
  const mask = new Uint8Array(w * h);
  const put = (cx, cy, rx, ry, v) => {
    for (let y = floor(cy - ry); y <= cy + ry; y++) for (let x = floor(cx - rx); x <= cx + rx; x++) {
      if (x < x0 || y < y0 || x >= x0 + w || y >= y0 + h) continue;
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) mask[(y - y0) * w + (x - x0)] = v;
    }
  };
  // a walker's trail: alternate left/right prints along a wavy line
  const trail = (ax, ay, bx, by, wob, seed) => {
    const n = Math.round(hypot(bx - ax, (by - ay) * 2) / 6.5);
    const dx = bx - ax;
    const dy = by - ay;
    const l = hypot(dx, dy) || 1;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const s = i & 1 ? 1 : -1;
      const x = ax + dx * u + sin(u * 5 + seed) * wob - (dy / l) * s * 2.2;
      const y = ay + dy * u + cos(u * 4 + seed) * wob * 0.6 + (dx / l) * s * 1.1;
      put(x, y, 1.6, 1.3, 1);
    }
  };
  trail(40, 250, 330, 520 > sledY ? sledY - 20 : 520, 26, 0);
  trail(W * 0.62, H - 96, W * 0.9, sledY + 24, 10, 2);
  if (outer) {
    trail(-300, -0.3 * HV, -40, 0.2 * HV, 30, 1);
    trail(420, -0.2 * HV, 680, 0.5 * HV, 24, 3);
    trail(-280, 0.9 * HV, -40, 1.38 * HV, 22, 4);
    trail(440, 1.1 * HV, 680, 1.6 * HV, 26, 5);
    trail(80, -0.95 * HV, 300, -0.6 * HV, 20, 6);
  }
  // the sled run (QA 2026-12-14: two thin straight grooves read as a seam in the picture): a packed,
  // shaded trough about 18 wide with bright pushed-up lips, gently waving, the runner grooves in it
  // (3: trough, 4: lip, 2: groove)
  for (let x = x0; x < x0 + w; x++) {
    const wob = sin(x * 0.012) * 2.4 + sin(x * 0.031 + 1) * 0.8;
    const half = 9 + sin(x * 0.05 + 2) * 1.2;
    for (let d = -12; d <= 12; d++) {
      const y = floor(sledY + d + wob);
      if (y < y0 || y >= y0 + h) continue;
      const i = (y - y0) * w + (x - x0);
      if (mask[i] === 1) continue; // prints stay
      const a = abs(d);
      mask[i] = a === 3 ? 2 : a <= half ? 3 : a <= half + 2 ? 4 : mask[i];
    }
  }
  const at = (gx, gy) => {
    const x = floor(gx) - x0;
    const y = floor(gy) - y0;
    return x < 0 || y < 0 || x >= w || y >= h ? 0 : mask[y * w + x];
  };
  // the path edges tabulated per whole unit (read once per ground dot, twice per dot)
  const tab = (fn, a0, a1) => {
    const t = new Float32Array(a1 - a0 + 1);
    for (let i = a0; i <= a1; i++) t[i - a0] = fn(i);
    return (v) => t[(v < a0 ? a0 : v > a1 ? a1 : Math.round(v)) - a0];
  };
  const hzT = hz.map((f) => tab(f, x0 - 2, x0 + w + 2));
  const vtT = vt.map((f) => tab(f, y0 - 2, y0 + h + 2));
  return { hz: hzT, vt: vtT, sledY, pond, at };
}

function winterGround(api, D, pl) {
  const { X0, Y0, X1, Y1, outer } = api;
  const toGame = (wx, wz) => [wx, wz / 2 + HV / 2];
  // smooth noise: exact in a one-screen bake, read from grids over a world
  const drift = outer ? gridded((x, y) => fbm2(x * 0.012, y * 0.025, 3), X0, Y0, X1, Y1, 4) : (x, y) => fbm2(x * 0.012, y * 0.025, 3);
  const slush = outer ? gridded((x, y) => fbm2(x * 0.06, y * 0.2, 2), X0, Y0, X1, Y1, 2) : (x, y) => fbm2(x * 0.06, y * 0.2, 2);
  // which path a ground point is on: { kind: 'h'|'v', f: 0..1 across }, or the distance outside
  const onPath = (gx, gy) => {
    for (const e of pl.hz) {
      const f = gy - e(gx);
      if (f > -8 && f < PW + 8) return { kind: 'h', f, e: e(gx) };
    }
    for (const e of pl.vt) {
      const f = gx - e(gy);
      if (f > -8 && f < PW + 8) return { kind: 'v', f };
    }
    return null;
  };
  const inPond = (gx, gy) => (pl.pond ? ((gx - pl.pond.x) / pl.pond.rx) ** 2 + ((gy - pl.pond.y) / pl.pond.ry) ** 2 : 9);
  const skin = (wx, wy, wz) => {
    const [gx, gy] = toGame(wx, wz);
    if (inPond(gx, gy) < 1) return D.ice;
    const p = onPath(gx, gy);
    if (p && p.f > 0 && p.f < PW && slush(gx, gy) < 0.64) return D.sett;
    return D.snow;
  };
  const shade = (wx, wz, z, m) => {
    const [gx, gy] = toGame(wx, wz);
    if (m === D.ice) {
      // frozen pond: pale streaks, a few dark cracks, snow dusting toward the rim
      const k = inPond(gx, gy);
      let s = 0.5 + sin(gx * 0.05 + gy * 0.11) * 0.06 + (fbm2(gx * 0.04, gy * 0.08, 2) - 0.5) * 0.18;
      const cr = abs(sin(gx * 0.07 + sin(gy * 0.15) * 2.2));
      if (cr < 0.025) s -= 0.2;
      if (k > 0.82) s += (k - 0.82) * 1.6;
      if (hash2(floor(gx / 2), floor(gy)) > 0.992) s = 0.95;
      return clamp(s, 0.08, 0.96);
    }
    if (m === D.sett) {
      // wet setts in running bond, slush in the joints, salt grit
      // sizes on screen: a sett is about 8 × 6 in the world, so 8 × 3 dots across a horizontal path
      // and 6 × 4 dots on a vertical one (rows run along the path)
      const p = onPath(gx, gy);
      const v = p && p.kind === 'v';
      const across = p ? p.f : 0;
      const along = v ? gy : gx;
      const RW = v ? 6 : 3; // row width across the path (dots)
      const SL = v ? 4 : 8; // stone length along it (dots)
      const r = floor(across / RW);
      const c = floor((along + (r & 1) * SL * 0.5) / SL);
      const fx = (along + (r & 1) * SL * 0.5) / SL - c;
      const fr = across - r * RW;
      let s = 0.5 + (hash2(c, r + (v ? 50 : 0)) - 0.5) * 0.16;
      // joints: the far edge of each row (light catches the stone's near top edge just after it)
      if (fr < (v ? 0.9 : 0.55) || fx < (v ? 0.14 : 0.1)) s -= 0.22;
      else if (fr < (v ? 1.8 : 1.1)) s += 0.12;
      if (hash2(floor(gx * 2), floor(gy * 2)) > 0.985) s += 0.3;
      return clamp(s, 0.05, 0.9);
    }
    // snow: soft drifts, wind ripples, sparkles; blue in the hollows
    const n = drift(gx, gy);
    let s = 0.72 + (n - 0.5) * 0.24;
    s += sin(gx * 0.08 + gy * 0.5 + n * 6) * 0.012;
    // banked snow along the shovelled paths: a bright lip, then shade at its foot
    const p = onPath(gx, gy);
    if (p) {
      const f = p.f;
      if (f > -6 && f <= 0) s += 0.14 + f * 0.03;
      if (f >= PW && f < PW + 6) s += 0.1 - (f - PW) * 0.04;
    }
    // the pond's snowy bank
    const k = inPond(gx, gy);
    if (k >= 1 && k < 1.25) s += 0.08 - (k - 1) * 0.3;
    const mk = pl.at(gx, gy);
    if (mk === 1) s -= 0.2;
    else if (mk === 2) s -= 0.13;
    else if (mk === 3) s -= 0.06; // the packed trough
    else if (mk === 4) s += 0.07; // snow pushed up along its sides
    if (hash2(floor(gx), floor(gy * 2)) > 0.996) s = 0.99;
    return clamp(s, 0.05, 0.99);
  };
  return { mat: D.snow, skin, shade };
}

// ------------------------------------------------------------------------------- props
export function bareTree(D, gx, gy, seed, big = 1) {
  const R0 = seed;
  const bark = (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.24 + 0.48 * l + (hash2(floor(wy / 3), floor(wx)) - 0.5) * 0.08, 0.03, 0.95);
  return (ord) => {
    const R = rng(R0 * 97 + 11);
    const o = ord();
    raw(D.bark, o);
    const H0 = 30 * big;
    frustum(G(gx, gy, 0), G(gx, gy, 5), 5 * big, 3.4 * big, bark);
    frustum(G(gx, gy, 4), G(gx, gy, H0), 3.4 * big, 2.2 * big, bark);
    const caps = [];
    // limbs branching twice; the upper side of each carries a line of snow
    const grow = (p, dir, len, r, depth) => {
      const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
      capsule3(p, q, r, bark);
      caps.push([p, q, r]);
      if (depth === 0) return;
      for (let k = 0; k < 2 + (depth > 1 ? 1 : 0); k++) {
        const a = R() * TAU;
        const nd = [dir[0] * 0.6 + cos(a) * 0.55, dir[1] * 0.7 + 0.25, dir[2] * 0.6 + sin(a) * 0.55];
        const l = hypot(...nd);
        grow(q, nd.map((v) => v / l), len * (0.55 + R() * 0.2), r * 0.62, depth - 1);
      }
    };
    const top = G(gx, gy, H0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + R() * 0.8;
      const d = [cos(a) * 0.6, 0.8, sin(a) * 0.6];
      const l = hypot(...d);
      grow([top[0], H0 - 6 + k * 2, top[2]], d.map((v) => v / l), 13 * big, 1.6 * big, 2);
    }
    raw(D.snow, ord());
    for (const [p, q, r] of caps) if (r > 0.5) capsule3([p[0], p[1] + r * 0.9, p[2]], [q[0], q[1] + r * 0.9, q[2]], r * 0.7, snowSh);
    ball(G(gx, gy, 0.5), [9 * big, 2.4, 7 * big], snowSh);
  };
}

// a spruce in snow: dark tiers with snow on each
export function spruce(D, gx, gy, big = 1) {
  return (ord) => {
    raw(D.bark, ord());
    frustum(G(gx, gy, 0), G(gx, gy, 8 * big), 2.6 * big, 2 * big, sh);
    const t = ord();
    for (let k = 0; k < 5; k++) {
      raw(D.spruce, t);
      pyramid(G(gx, gy, (12 + k * 9) * big), (14 - k * 2.5) * big, 8 * big, (11 - k * 2) * big, 8, lit(0.24, 0.5, 0.14));
      raw(D.snow, t);
      pyramid(G(gx, gy, (14.5 + k * 9) * big), (11 - k * 2.1) * big, 5 * big, (8.5 - k * 1.6) * big, 8, snowSh);
    }
    raw(D.snow, t);
    ball(G(gx, gy, 0.6), [12 * big, 2.6, 9 * big], snowSh);
  };
}

// a bench with snow on its backrest and the free end of the seat; a sitter maybe (tosses or not)
function snowBench(api, D, bx, by, yaw, look, { toss = true, side = bx < api.W / 2 ? -1 : 1 } = {}) {
  const { P } = api;
  const b = bench(P, bx, by, yaw, P.wood);
  const c = G(bx, by, 0);
  const T = [c[0], 0, c[2]];
  const back = (ord) => {
    b.back(ord);
    model(T, rotY(yaw));
    raw(D.snow, ord());
    ball([0, 21.6, -7.2], [22, 1.3, 1.5], snowSh, rotX(-0.18));
    model();
  };
  const seat = (ord) => {
    b.seat(ord);
    model(T, rotY(yaw));
    raw(D.snow, ord());
    // snow on the half nobody sits on (all of it when empty), and a little heap under the bench
    if (look) ball([-side * 11, 10.2, 0], [10, 1.5, 5], snowSh);
    else ball([0, 10.2, 0], [21.5, 1.7, 5.2], snowSh);
    model();
  };
  api.add(bx, by - 4.6 * cos(yaw), back, { noBlock: true });
  api.add(bx, by, seat, { block: { x: bx, y: by - 2, rx: 26, ry: 13 } });
  if (!look) return;
  const dx = side * 7;
  const cs = cos(yaw);
  const sn = sin(yaw);
  api.people.push({ look, pose: 'sit', toss, seat: 8, x: bx + dx * cs - 1.5 * sn, y: by + (-dx * sn - 1.5 * cs) / 2, sortY: by + 0.5, dir: PI / 2 - yaw + (dx < 0 ? 0.3 : -0.3) });
}

function snowLamp(D, P, gx, gy) {
  const l = lamp(P, gx, gy);
  return (ord) => {
    l(ord);
    raw(D.snow, ord());
    ball(G(gx, gy, 76.5), [6.8, 2, 6.8], snowSh);
    ball(G(gx, gy, 5.6), [6.4, 1.4, 6.4], snowSh);
  };
}

// a snow-capped litter bin
function snowBin(D, P, gx, gy) {
  return (ord) => {
    const o = ord();
    raw(P.green, o);
    frustum(G(gx, gy, 0), G(gx, gy, 15), 5.2, 6, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.26 + 0.48 * l + (sin(Math.atan2(qz, qx) * 9) > 0.55 ? 0.1 : 0) + (abs(wy - 4) < 0.8 || abs(wy - 12) < 0.8 ? -0.12 : 0), 0.03, 0.99));
    raw(D.snow, ord());
    ball(G(gx, gy, 16), [6.6, 2.6, 6.6], snowSh);
  };
}

// a round shrub buried in snow: dark twigs poking through a snow mound
function snowBush(D, gx, gy, s, seed) {
  return (ord) => {
    const R = rng(seed);
    const o = ord();
    raw(D.spruce, o);
    for (let k = 0; k < 5; k++) ball(G(gx + (R() - 0.5) * 14 * s, gy + (R() - 0.5) * 5 * s, (5 + R() * 3) * s), [5 * s, 4.4 * s, 5 * s], lit(0.22, 0.44, 0.12));
    raw(D.snow, o);
    for (let k = 0; k < 6; k++) ball(G(gx + (R() - 0.5) * 16 * s, gy + (R() - 0.5) * 5 * s, (7.5 + R() * 3) * s), [(4.6 + R() * 2) * s, 3.4 * s, (4.4 + R() * 2) * s], snowSh);
    raw(D.bark, o);
    for (let k = 0; k < 5; k++) {
      const a = R() * TAU;
      const p = G(gx + cos(a) * 5 * s, gy + sin(a) * 2 * s, 9 * s);
      capsule3(p, [p[0] + cos(a) * 5 * s, p[1] + 5 * s, p[2] + sin(a) * 3 * s], 0.45, sh);
    }
    raw(D.berry, o);
    for (let k = 0; k < 5; k++) ball(G(gx + (R() - 0.5) * 14 * s, gy + 2 + R() * 2 * s, (9 + R() * 3) * s), 1.1, lit(0.36, 0.44, 0.2, 0.4, 8));
  };
}

// a low snow drift heap (scenery, beside paths and trees)
function drift(D, gx, gy, s, seed) {
  return (ord) => {
    const R = rng(seed);
    raw(D.snow, ord());
    for (let k = 0; k < 4; k++) ball(G(gx + (R() - 0.5) * 14 * s, gy + (R() - 0.5) * 5 * s, 1), [(6 + R() * 5) * s, (2.4 + R() * 2) * s, (4 + R() * 3) * s], snowSh);
  };
}

// snow shovelled off the path, banked along both its edges: low lumpy ridges (2–3 high), drawn
// with the ground (flat: pigeons walk over them, as over the drift heaps)
function snowBanks(D, pl, a0, a1) {
  return (ord) => {
    raw(D.snow, ord());
    const R = rng(77);
    for (const e of pl.hz) {
      for (let x = a0 - 6; x < a1 + 6; x += 6) {
        for (const side of [-1, 1]) {
          const gy = side < 0 ? e(x) - 2.2 : e(x) + PW + 2.4;
          const h = 2 + R() * 1.1;
          ball(G(x + (R() - 0.5) * 2, gy + (R() - 0.5) * 0.8, 0.4), [6.2 + R() * 2, h, 3.6 + R() * 0.8], snowSh);
        }
      }
    }
    for (const e of pl.vt) {
      for (let y = a0; y < a1; y += 3) {
        for (const side of [-1, 1]) {
          const gx = side < 0 ? e(y) - 3 : e(y) + PW + 3;
          ball(G(gx + (R() - 0.5) * 0.8, y + (R() - 0.5) * 1.5, 0.4), [3.6 + R() * 0.8, 2 + R() * 1.1, 6.2 + R() * 2], snowSh);
        }
      }
    }
  };
}

// ------------------------------------------------------------------------------- the core
export function buildWinter(api) {
  HV = api.HV ?? api.H;
  const { P, W, H, top, add } = api;
  const D = winterMats(api);
  const pl = plan(api);
  api.ground = winterGround(api, D, pl);
  api.sledY = pl.sledY;
  // bare trees in the corners and at the top; a spruce on the right
  for (const [x, y, s, big] of [[28, top + 58, 3, 1.6], [W * 0.46, top + 18, 4, 1.35], [W - 26, H * 0.77, 5, 1.5], [20, H * 0.5, 6, 1.3]]) {
    add(x, y, bareTree(D, x, y, s, big), { block: { x, y: y - 2, rx: 8 * big, ry: 5 * big } });
  }
  add(W - 30, H * 0.4, spruce(D, W - 30, H * 0.4, 1.05), { block: { x: W - 30, y: H * 0.4 - 2, rx: 12, ry: 7 } });
  // snow-covered shrubs and low drifts at the edges
  for (const [x, y, s] of [[W * 0.9, H * 0.3, 1.6], [16, H * 0.41, 1.4]]) add(x, y, snowBush(D, x, y, s, floor(x + y)), { block: { x, y: y - 2, rx: 11 * s, ry: 6 * s } });
  for (const [x, y, s] of [[58, top + 104, 1], [W * 0.56, top + 34, 0.9], [W - 46, H * 0.8 + 8, 1.1], [34, H * 0.52 + 10, 0.8]]) add(x, y, drift(D, x, y, s, floor(x * 3 + y)), { flat: true, noBlock: true });
  // the snow banked along the shovelled paths (a world bake: along the whole of each)
  {
    const a0 = api.outer ? floor(Math.min(api.X0, api.Y0)) : 0;
    const a1 = api.outer ? Math.ceil(Math.max(api.X1, api.Y1)) : W;
    add(W / 2, H - 92, snowBanks(D, pl, a0, a1), { flat: true, noBlock: true });
  }
  // a snowy bench above the path where a grandmother tosses crumbs; a lamp and a bin by the path
  snowBench(api, D, W * 0.62, H - 118, PI - 0.15, WP.gran);
  const lx = W * 0.3;
  const ly = H - 112;
  add(lx, ly, snowLamp(D, P, lx, ly));
  add(W * 0.84, H - 110, snowBin(D, P, W * 0.84, H - 110));
  // people: a kid with a red coat on the left below the sled run, a man at the top, both throwing
  stander(api, 46, H * 0.7, WP.kid, { toss: true, scale: 0.8 });
  stander(api, W * 0.34, top + 74, WP.man, { toss: true });
  stander(api, W * 0.72, H * 0.31, WP.coatB, { pose: 'phone', dir: PI * 0.7 });
  // decor the player can buy (광장 가꾸기), around the edges so the middle stays open
  api.decorAt?.('igloo', 74, H * 0.33);
  api.decorAt?.('xmastree', W * 0.68, top + 66);
  api.decorAt?.('snowman', W * 0.3, H * 0.76);
  api.decorAt?.('cocoastand', W * 0.8, H * 0.55);
  api.decorAt?.('sledge', W * 0.46, H - 124);
  api.decorAt?.('snowballs', W * 0.14, H - 106);
  api.decorAt?.('skis', W * 0.58, top + 104);
  api.decorAt?.('snowshovel', W * 0.92, H - 132);
  api.after.push(() => stampGlow(G(lx, ly, 65), 12, [1, 0.72, 0.36], 0.3));
  if (api.outer) winterWorld(api, D, pl);
}

// ------------------------------------------------------------------------------- world
// Beyond the core: the shovelled paths frame the square; groves of bare trees and spruces at the
// sides and rows along the top and bottom, a frozen pond below on the left, benches turned toward
// the middle along the paths, lamps, drifts.
function winterWorld(api, D, pl) {
  const { P, W, X0, X1, Y0, Y1, add } = api;
  const ok = (x, y) => api.inWorld(x, y, 24);
  const nearPath = (x, y, m) => {
    for (const e of pl.hz) {
      const f = y - e(x);
      if (f > -m && f < PW + m) return true;
    }
    for (const e of pl.vt) {
      const f = x - e(y);
      if (f > -m && f < PW + m) return true;
    }
    if (abs(y - pl.sledY) < m + 6) return true;
    if (pl.pond && ((x - pl.pond.x) / (pl.pond.rx + m)) ** 2 + ((y - pl.pond.y) / (pl.pond.ry + m / 2)) ** 2 < 1) return true;
    return false;
  };
  const inCore = (x, y) => x > -14 && x < W + 14 && y > -10 && y < HV + 10;
  const glows = [];
  // trees: a jittered field outside the core, bare trees mostly, spruces in clumps
  const R = rng(911);
  let n = 0;
  for (let gy = Y0 + 40; gy < Y1 - 20; gy += 64) {
    for (let gx = X0 + 30; gx < X1 - 20; gx += 58) {
      const x = gx + (R() - 0.5) * 40;
      const y = gy + (R() - 0.5) * 40;
      const r = R();
      if (inCore(x, y) || !ok(x, y) || nearPath(x, y, 26)) continue;
      // open snowfields between the groves
      if (fbm2(x * 0.006 + 3, y * 0.005, 2) < 0.42) continue;
      const big = 1 + R() * 0.5;
      if (fbm2(x * 0.01 + 9, y * 0.01, 2) > 0.56) add(x, y, spruce(D, x, y, big), { block: { x, y: y - 2, rx: 12 * big, ry: 7 * big } });
      else add(x, y, bareTree(D, x, y, 20 + n, big), { block: { x, y: y - 2, rx: 8 * big, ry: 5 * big } });
      n++;
      if (r < 0.2) {
        const dx = x + 20;
        if (!inCore(dx, y + 6) && ok(dx, y + 6) && !nearPath(dx, y + 6, 14)) add(dx, y + 6, drift(D, dx, y + 6, 1, n), { flat: true, noBlock: true });
      }
    }
  }
  // the frozen pond's ring of snow-capped stones
  if (pl.pond && ok(pl.pond.x, pl.pond.y)) {
    const pd = pl.pond;
    add(pd.x, pd.y, (ord) => {
      const R2 = rng(77);
      const o = ord();
      raw(P.granite, o);
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * TAU + (R2() - 0.5) * 0.08;
        const x = pd.x + cos(a) * (pd.rx + 2);
        const y = pd.y + sin(a) * (pd.ry + 1.2);
        const s = 3.2 + R2() * 1.8;
        ball(G(x, y, 0.6), [s, 1.8 + R2() * 0.8, s * 0.9], lit(0.3, 0.48, 0.2));
      }
      raw(D.snow, o);
      for (let i = 0; i < 32; i += 2) {
        const a = (i / 32) * TAU;
        ball(G(pd.x + cos(a) * (pd.rx + 2), pd.y + sin(a) * (pd.ry + 1.2), 2.2), [3.4, 1.2, 3], snowSh);
      }
    }, { flat: true, block: { x: pd.x, y: pd.y, rx: pd.rx + 2, ry: pd.ry + 2 } });
  }
  // benches along the paths, turned toward the middle; every third sitter throws
  let nSit = 0;
  const benchAt = (x, y, sit = true) => {
    if (!ok(x, y) || inCore(x, y)) return;
    const yaw = PI / 2 - faceTo(x, y, W / 2, HV / 2);
    snowBench(api, D, x, y, yaw, sit ? SIT[nSit % SIT.length] : null, { toss: sit && nSit % 3 === 1 });
    if (sit) nSit++;
  };
  benchAt(-150, pl.hz[0](-150) - 14);
  benchAt(520, pl.hz[0](520) - 14);
  benchAt(-80, -0.46 * HV + 34, false);
  benchAt(300, -0.46 * HV - 18);
  benchAt(120, 1.5 * HV - 16);
  benchAt(560, 1.5 * HV + 34, false);
  benchAt(-250, 0.3 * HV);
  benchAt(620, 0.9 * HV);
  // lamps along the paths
  const lampAt = (x, y) => {
    if (!ok(x, y) || inCore(x, y)) return;
    add(x, y, snowLamp(D, P, x, y));
    glows.push([x, y]);
  };
  for (const x of [-260, -90, 470, 640]) lampAt(x, pl.hz[0](x) - 8);
  for (const x of [-200, 60, 260, 560]) lampAt(x, -0.46 * HV - 10);
  for (const x of [-140, 200, 480]) lampAt(x, 1.5 * HV - 8);
  // people out walking: some throw (they face the core's centre)
  let nSt = 0;
  const stand = (x, y, opts = {}) => {
    if (!ok(x, y) || inCore(x, y)) return;
    stander(api, x, y, STAND[nSt++ % STAND.length], opts);
  };
  stand(-60, pl.hz[0](-60) + 9, { toss: true });
  stand(430, pl.hz[0](430) + 9);
  stand(180, -0.46 * HV + 8, { toss: true });
  stand(-40, 1.2 * HV, { scale: 0.8 });
  stand(-210, -0.1 * HV, { pose: 'phone' });
  stand(500, 0.35 * HV, { toss: true, scale: 0.85 });
  api.after.push(() => {
    for (const [x, y] of glows) stampGlow(G(x, y, 65), 12, [1, 0.72, 0.36], 0.3);
  });
}
