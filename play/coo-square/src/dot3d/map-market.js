// Market: rounded cobbles, two striped-awning stalls with goods and chalkboards, vendors beside
// them, fruit crate stacks, sacks and a baguette barrel. Layout (and block ellipses) follow the
// market in scene-art.js buildScene so gameplay is unchanged. Bunting strung over the square only
// casts its shadow (pennants dapple the cobbles without covering the pigeons).
import { raw, clamp } from './core.js';
import { model, ball, frustum, capsule3, box, pyramid, card3, skin3, rotY, rotX, rotZ, mm } from './core3d.js';
import { G, SUN } from './view.js';
import { hash2, hash3, fbm2, rng, lit, gridded } from './kit.js';
import { stampGlow, stander, faceTo } from './props.js';
import { PEOPLE } from './person3d.js';

// view height: ground y ↔ depth conversions use the whole screen; api.H is the play height above the banner
let HV = 0;

const { floor, max, min, abs, sin, cos, PI, hypot, sqrt } = Math;
const TAU = PI * 2;

function marketMats(M) {
  return {
    cobbleGrey: M('26243a 37344a 4b475c 625d70 7b7584 958e98 aea6ab c7bfbf', '19172a', 0.24, 0.1),
    cobble: M('2e2333 44333e 5e464b 7b5d58 987565 b28d73 c9a582 dcbc96 ecd4b0 f7e8cc', '1d1622', 0.24, 0.1),
    mortar: M('3a2e3a 4e3f4a 65525a 7c6868 937e78', '17121d', 0.3, 0.04),
    puddle: M('1b2a40 26405a 345a74 4b7890 6c99aa 97bcc4 c6dede', '111b2a', 0.34, 0.04),
    straw: M('5a3a18 85591f b58429 d9ac44 f0cf6c fae9a2', '33210f', 0.16, 0.06),
    peel: M('3d1e14 6b2f17 a2491d d06f2a ec9a45', '24120d', 0.16, 0.06),
    plank: M('241619 3a2320 573324 764629 945c32 b0753f c8925a dfb27c', '170e12', 0.2, 0.12),
    plankDark: M('1d1218 2e1b1c 45281f 5e3825 784a2d 935f38 ab784a', '120b10', 0.2, 0.12),
    canvasA: M('3a0f1c 621828 8c2230 b5303a d6483f ee6b52 fb9573', '230a12', 0.14, 0.12),
    canvasB: M('123430 1b4a43 266257 347b69 47967b 63b08f 8ccaa9', '0b201d', 0.14, 0.12),
    cream: M('48403e 6d6260 94877f b8aa9c d6c8b6 ece1cf fbf4e6', '2b2627', 0.14, 0.12),
    slate: M('121418 1b1f25 262b33 323942 404852', '0b0c10', 0.12, 0.08),
    chalk: M('8c8a94 b0adb0 d8d3cc f4eee2', '5c5a62', 0, 0),
    burlap: M('3a2a20 54402e 70573d 8c704e a88b62 c2a67a d9c196 ecdcb8', '231812', 0.3, 0.1),
    rope: M('4a3018 70491f 98692e bb8a45 d6ad66', '2a1a0e', 0.1, 0.06),
    bread: M('3a1e12 653317 93511f bb7029 d99a4e efbf78 fbe0aa', '22110a', 0.16, 0.12),
    hoop: M('12151d 1c212b 29303b 3a4350 52606a', '0a0c11', 0.14, 0.14),
    iron: M('141820 1e2430 2a323e 39434e 4d5a62 66747a', '0b0e14', 0.18, 0.1),
    red: M('2e0f1e 52162a 7d1f33 a82d3b cc4442 e8664d f88f68', '1f0a14', 0.16, 0.14),
    orange: M('3a1810 6a2a12 9c4418 c8641f e68a30 f8b04e ffd284', '22100b', 0.16, 0.14),
    yellow: M('3d2416 63391c 8f5822 bb7f2a dfa838 f5c850 ffe384', '24150d', 0.16, 0.14),
    green: M('11221a 1a3a24 25532c 356d32 4c8838 6aa346 92bf5c', '0b1611', 0.16, 0.14),
    violet: M('1f1736 2f2150 432f6c 5c428a 7a5ca8 9c7fc4 c1a7dc', '140f24', 0.16, 0.14),
    leafy: M('10201a 183526 214c30 2d6538 3f7f3e 5a9a48', '0a1410', 0.2, 0.1),
    bulb: M('6e2319 a33c1c d4661f f29a2e ffc94a ffe98a fffbd6', '3a1410', 0.06, 0.04),
    wire: M('15131a 1f1c24 2b2730', '0b0a0e', 0, 0),
  };
}

// ------------------------------------------------------------------------------- ground
// rows of rounded cobbles, irregular widths per row, mortar between, worn lighter path, a puddle
// with sky reflection, straw and peel bits, an iron drain cover
// wd (world bakes only): more puddles and drain covers, worn aisles between the stall rows
function marketGround(A, W, H, top, wd = null) {
  // bigger, calmer stones (2026-12-14 Jinwoo: small busy cobbles hurt the eyes)
  const RH = 30; // row depth in world units (15 dots)
  const rowOf = (wz) => floor(wz / RH);
  // skin and shade ask for the same dot one after the other: keep the last cobble
  let lx = NaN;
  let lz = NaN;
  let lc = null;
  const cobbleAt = (wx, wz) => {
    if (wx === lx && wz === lz) return lc;
    // world bakes: the next dot along a scanline is usually still in the same cobble (same row,
    // between its two edges): the same answer the full search gives
    if (wd && lc && rowOf(wz) === lc.r && wx >= lc.x0 && wx < lc.x1) {
      lx = wx;
      lz = wz;
      return lc;
    }
    lx = wx;
    lz = wz;
    lc = cobbleAt0(wx, wz);
    return lc;
  };
  const cobbleAt0 = (wx, wz) => {
    const r = rowOf(wz);
    const w = 24 + hash2(r, 91) * 5;
    const off = hash2(r, 17) * w;
    const edge = (i) => i * w + off + (hash2(i, r * 13 + 5) - 0.5) * 3.4;
    let i = floor((wx - off) / w);
    if (wx < edge(i)) i--;
    else if (wx >= edge(i + 1)) i++;
    const x0 = edge(i);
    const x1 = edge(i + 1);
    // the row line itself wobbles a little per cobble
    const zTop = r * RH + (hash2(i, r * 7 + 1) - 0.5) * 3.2;
    const zBot = (r + 1) * RH + (hash2(i, r * 7 + 8) - 0.5) * 3.2;
    return { i, r, x0, x1, zTop, zBot };
  };
  // puddle (game coords) bottom-centre-left, drain cover, worn path
  const pdx = W * 0.44;
  const pdy = H * 0.68;
  const pz = 2 * (pdy - HV / 2);
  const drx = W * 0.74;
  const dry = H * 0.4;
  const dz = 2 * (dry - HV / 2);
  const puddle0 = (wx, wz) => {
    const nx = (wx - pdx) / 26;
    const nz = (wz - pz) / 30;
    return nx * nx + nz * nz + (fbm2(wx * 0.08, wz * 0.06, 2) - 0.5) * 0.9;
  };
  // world: several puddles (the nearest counts; only values under 1.5 matter) and drains
  const pools = wd ? [{ x: pdx, z: pz, rx: 26, rz: 30 }, ...wd.puddles.map((p) => ({ x: p.x, z: 2 * (p.y - HV / 2), rx: p.rx, rz: p.rx * 1.15 }))] : null;
  let pool = null;
  let px0 = NaN;
  let pz0 = NaN;
  let pv = 9;
  const puddle = !wd
    ? puddle0
    : (wx, wz) => {
        // skin and shade ask for the same dot in turn
        if (wx === px0 && wz === pz0) return pv;
        px0 = wx;
        pz0 = wz;
        let best = 9;
        for (const p of pools) {
          if (abs(wx - p.x) > 1.4 * p.rx || abs(wz - p.z) > 1.4 * p.rz) continue;
          const nx = (wx - p.x) / p.rx;
          const nz = (wz - p.z) / p.rz;
          const q = nx * nx + nz * nz;
          if (q > 1.96) continue;
          const v = q + (fbm2(wx * 0.08, wz * 0.06, 2) - 0.5) * 0.9;
          if (v < best) {
            best = v;
            pool = p;
          }
        }
        pv = best;
        return best;
      };
  const drains = wd ? [{ x: drx, z: dz }, ...wd.drains.map((d) => ({ x: d.x, z: 2 * (d.y - HV / 2) }))] : null;
  let drain = null;
  const drainR = !wd
    ? (wx, wz) => hypot(wx - drx, (wz - dz) * 0.5)
    : (wx, wz) => {
        for (const d of drains) {
          if (abs(wx - d.x) > 8 || abs(wz - d.z) > 16) continue;
          drain = d;
          return sqrt((wx - d.x) ** 2 + ((wz - d.z) * 0.5) ** 2);
        }
        return 99;
      };
  const grime = wd ? gridded((x, z) => fbm2(x * 0.03, z * 0.02, 3), wd.X0, 2 * (wd.Y0 - HV / 2), wd.X1, 2 * (wd.Y1 - HV / 2), 4) : (x, z) => fbm2(x * 0.03, z * 0.02, 3);
  return {
    mat: A.cobble,
    skin: (wx, wy, wz) => {
      const pu = puddle(wx, wz);
      if (pu < 1) return A.puddle;
      const dr = drainR(wx, wz);
      if (dr < 7) return A.iron;
      // scattered older grey setts among the warm cobbles
      const c = cobbleAt(wx, wz);
      const ex = min(wx - c.x0, c.x1 - wx);
      const ez = min(wz - c.zTop, c.zBot - wz) * 0.5;
      // rounded corners: distance into the cobble's rounded rectangle
      const k = 3;
      const cx = max(0, k - ex);
      const cz = max(0, k - ez);
      if (ex < 0.55 || ez < 0.55 || (wd ? sqrt(cx * cx + cz * cz) : hypot(cx, cz)) > k - 0.35) return A.mortar;
      if (hash2(c.i * 3 + 1, c.r * 5 + 2) > 0.99) return A.cobbleGrey;
      const sp = hash2(floor(wx * 0.9), floor(wz * 0.45));
      if (sp > 0.9965) return A.straw;
      if (sp < 0.0008) return A.peel;
      return A.cobble;
    },
    shade: (wx, wz, z, m) => {
      if (m === A.puddle) {
        // sky in the water: lighter toward the far edge, a warm glint, ripples
        const pu = puddle(wx, wz);
        if (wd) {
          const far = clamp((pool.z - wz) / 60 + 0.5, 0, 1);
          const rip = sin(hypot(wx - pool.x, (wz - pool.z) * 0.8) * 0.7) * 0.06;
          return clamp(0.42 + far * 0.32 + rip + (pu > 0.82 ? -0.12 : 0) + (abs(wx - pool.x + 8) < 3 && abs(wz - pool.z + 10) < 5 ? 0.22 : 0), 0.05, 0.98);
        }
        const far = clamp((pz - wz) / 60 + 0.5, 0, 1);
        const rip = sin(hypot(wx - pdx, (wz - pz) * 0.8) * 0.7) * 0.06;
        return clamp(0.42 + far * 0.32 + rip + (pu > 0.82 ? -0.12 : 0) + (abs(wx - pdx + 8) < 3 && abs(wz - pz + 10) < 5 ? 0.22 : 0), 0.05, 0.98);
      }
      if (m === A.iron) {
        const dr = drainR(wx, wz);
        const dcx = wd ? drain.x : drx;
        if (dr > 6.2) return 0.24;
        if (dr > 5.2) return 0.62;
        const slot = abs(((wx - dcx + 20) % 3) - 1.5) < 0.6 && dr < 4.2;
        return slot ? 0.12 : 0.46 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.08;
      }
      if (m === A.straw) return 0.55 + hash2(floor(wx * 3), floor(wz)) * 0.35;
      if (m === A.peel) return 0.65;
      if (m === A.mortar) return 0.6 + (fbm2(wx * 0.1, wz * 0.1, 2) - 0.5) * 0.06; // sunk between the domes, softly
      const c = cobbleAt(wx, wz);
      const u = (wx - c.x0) / (c.x1 - c.x0); // 0 left .. 1 right
      const v = (wz - c.zTop) / (c.zBot - c.zTop); // 0 far .. 1 near
      const h = hash3(c.i, c.r, 3);
      // a dome lit by the same sun as the props (SUN: from the left, above, a little toward us): its
      // normal leans out toward the cobble's edges, so the left and near faces catch the light and the
      // right and far ones fall into shade; a worn flat top in the middle
      const dx = u - 0.5;
      const dv = v - 0.5;
      const sl = 0.7; // how steeply the stone rounds off toward its edges (gentle: calm to look at)
      const nx = 2 * sl * dx;
      const nz = 2 * sl * dv;
      const nl = sqrt(nx * nx + 1 + nz * nz);
      const lam = max(0, (nx * SUN[0] + SUN[1] + nz * SUN[2]) / nl);
      let sh = 0.62 + (lam - SUN[1]) * 0.35 + (h - 0.5) * 0.05 - (dx * dx + dv * dv) * 0.05;
      if (abs(dx) < 0.18 && abs(dv) < 0.18) sh += 0.03;
      // worn lighter path between the stalls and down the middle, grime toward the edges
      const gx = wx;
      const gy = wz / 2 + HV / 2;
      const path = (gx - W / 2) ** 2 / (W * 0.33) ** 2 + (gy - H * 0.55) ** 2 / (H * 0.4) ** 2;
      sh += max(0, 1 - path) * 0.06;
      if (wd) for (const ay of wd.aisles) sh += max(0, 1 - abs(gy - ay) / 34) * 0.05;
      sh += (grime(wx, wz) - 0.5) * 0.08;
      // wet ring darkens cobbles around the puddle
      const pu = puddle(wx, wz);
      if (pu < 1.5) sh -= (1.5 - pu) * 0.18;
      return clamp(sh, 0.06, 0.95);
    },
  };
}

// ------------------------------------------------------------------------------- props
const plankShade = (dir = 'x', w = 4) => (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
  let sh = 0.3 + 0.46 * l + 0.12 * max(0, up) + 0.06 * (1 - nv) ** 2;
  const c = dir === 'x' ? wy : wx;
  const k = c / w;
  const f = k - floor(k);
  if (f < 0.16) sh -= 0.14;
  else if (f > 0.84) sh += 0.05;
  sh += (hash2(floor(k), 3) - 0.5) * 0.08 + (fbm2(wx * 0.4, wy * 2 + wz * 0.4, 2) - 0.5) * 0.08;
  return clamp(sh, 0.04, 0.97);
};
const roundShade = lit(0.34, 0.44, 0.14, 0.35, 8);

function stall(A, gx, gy, stripe, goods, board) {
  const cz = G(gx, gy)[2];
  const L = (lx, h, lz) => [gx + lx, h, cz + lz];
  const wood = plankShade('x', 3.2);
  // awning over the back half (z -15..+3), counter with a sloped produce display in front
  const tilt = 0.32;
  const aZ = -6;
  const aH = 38;
  const aD = 9.5;
  const fz = aZ + aD * cos(tilt);
  const fh = aH - aD * sin(tilt);
  return (ord) => {
    const o = ord();
    raw(A.plankDark, o);
    for (const [lx, lz, h] of [[-25, -13, aH + 2], [25, -13, aH + 2], [-25, 2, fh], [25, 2, fh]]) frustum(L(lx, 0, lz), L(lx, h, lz), 1.5, 1.2, lit(0.26, 0.5, 0.1));
    // counter body and top board
    raw(A.plank, o);
    box(L(0, 6, 2), [24, 6, 8], wood);
    raw(A.plankDark, o);
    box(L(0, 12.6, 2.6), [26.2, 0.9, 9.4], lit(0.36, 0.44, 0.2, 0.2, 6));
    // produce trays tilted toward the street, heaped with fruit
    const R = rng(gx * 7 + gy);
    goods.forEach((g, i) => {
      const tx = -16.5 + i * 16.5;
      model(L(tx, 15, 5), rotX(0.42));
      raw(A.plank, o);
      box([0, 0, 0], [7.4, 1.2, 5.6], wood);
      raw(g, o);
      for (let k = 0; k < 12; k++) {
        const px = -5.2 + (k % 4) * 3.4 + (R() - 0.5) * 0.8;
        const pz = -3.4 + floor(k / 4) * 3.4 + (R() - 0.5) * 0.6;
        ball([px, 2.4 + R() * 0.5, pz], [2, 1.9, 2], roundShade);
      }
      model();
    });
    // awning: striped canvas sloping to the front
    const ao = ord();
    raw(stripe, ao);
    skin3((qx) => (((floor((qx + 28) / 7) % 2) + 2) % 2 ? A.cream : -1));
    box(L(0, aH, aZ), [29, 0.7, aD], (l, qx, qy, qz, nv, up) => clamp(0.44 + 0.38 * l + 0.14 * max(0, up) - (qz / aD) * 0.06, 0.05, 0.97), rotX(tilt));
    skin3(null);
    // scalloped valance: one rounded tongue per stripe hanging from the front edge
    for (let i = 0; i < 8; i++) {
      const lx = -28 + 3.5 + i * 7;
      raw(i % 2 ? A.cream : stripe, ao);
      box(L(lx, fh - 1.6, fz + 0.2), [3.5, 1.6, 0.5], lit(0.34, 0.4, 0.1));
      ball(L(lx, fh - 3.2, fz + 0.2), [3.5, 2.4, 0.55], lit(0.3, 0.4, 0.1));
    }
    // warm bulbs on a wire just under the valance
    raw(A.bulb, ao);
    for (let i = 0; i <= 6; i++) {
      const sag = 1.4 * sin((i / 6) * PI);
      ball(L(-24 + i * 8, fh - 6.6 - sag, fz + 0.9), 1.1, (l) => clamp(0.74 + 0.25 * l, 0.5, 1));
    }
    // chalkboard price sign leaning on the counter front
    const bo = ord();
    raw(A.plankDark, bo);
    model(L(board, 0, 12.4), rotX(-0.3));
    box([0, 6.2, 0], [4.4, 5, 0.6], lit(0.3, 0.46, 0.1));
    raw(A.slate, bo);
    skin3((qx, qy, qz) => {
      if (qz < 0.4) return -1;
      const a = abs(qy - 1.2) < 0.45 && qx > -3 && qx < 1.8 && sin(qx * 3) > -0.6;
      const b = abs(qy + 1.4) < 0.45 && qx > -3 && qx < 0.8;
      const c = abs(hypot(qx - 2.2, qy + 1.4) - 0.9) < 0.4;
      return a || b || c ? A.chalk : -1;
    });
    box([0, 6.2, 0.25], [3.6, 4.2, 0.5], () => 0.5);
    skin3(null);
    model();
  };
}

function crateStack(A, gx, gy, fruits, seed) {
  const cz = G(gx, gy)[2];
  const yaw = gx < 180 ? 0.4 : -0.4;
  const R = rng(seed);
  const wood = plankShade('x', 2.4);
  // [dx, dz, h0, fruit] : two crates on the ground, one on top
  const parts = [[0, 4, 0, fruits[1]], [3, -12, 0, fruits[0]], [-1, -3, 7.4, fruits[2]]];
  return (ord) => {
    const o = ord();
    for (const [dx, dz, h0, f] of parts) {
      model([gx + dx, 0, cz + dz], rotY(yaw));
      raw(A.plank, o);
      box([0, h0 + 3.5, 0], [9, 3.5, 6], wood);
      // dark gaps between the side slats
      raw(A.plankDark, o);
      box([0, h0 + 3.4, 0], [9.3, 0.5, 6.3], lit(0.2, 0.3));
      raw(f, o);
      for (let k = 0; k < 9; k++) {
        const px = -5.6 + (k % 3) * 5.6 + (R() - 0.5);
        const pz = -3.6 + floor(k / 3) * 3.6 + (R() - 0.5) * 0.6;
        ball([px, h0 + 7.6 + R() * 0.6, pz], [2.4, 2.2, 2.4], roundShade);
      }
      if (f === A.green) {
        // leafy tops for the greens
        raw(A.leafy, o);
        for (let k = 0; k < 4; k++) ball([-4 + k * 2.8, h0 + 10.2, (R() - 0.5) * 3], [1.4, 1.6, 1.4], lit(0.3, 0.46));
      }
    }
    model();
  };
}

function singleCrate(A, gx, gy, fruit, yaw, seed) {
  const cz = G(gx, gy)[2];
  const R = rng(seed);
  const wood = plankShade('x', 2.4);
  return (ord) => {
    const o = ord();
    model([gx, 0, cz], rotY(yaw));
    raw(A.plank, o);
    box([0, 3.5, 0], [9, 3.5, 6], wood);
    raw(A.plankDark, o);
    box([0, 3.4, 0], [9.3, 0.5, 6.3], lit(0.2, 0.3));
    raw(fruit, o);
    for (let k = 0; k < 9; k++) ball([-5.6 + (k % 3) * 5.6 + (R() - 0.5), 7.6 + R() * 0.6, -3.6 + floor(k / 3) * 3.6], [2.4, 2.2, 2.4], roundShade);
    model();
  };
}

function sack(A, gx, gy, seed) {
  const cz = G(gx, gy)[2];
  const R = rng(seed);
  const weave = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) =>
    clamp(0.3 + 0.46 * l + 0.12 * max(0, up) + (((floor(wx * 1.2) + floor(wy * 1.2)) & 1) ? 0.04 : -0.02) + (fbm2(wx * 0.3, wy * 0.3, 2) - 0.5) * 0.12, 0.04, 0.96);
  const lean = (R() - 0.5) * 0.3;
  return (ord) => {
    const o = ord();
    model([gx, 0, cz], rotZ(lean));
    raw(A.burlap, o);
    ball([0, 6.4, 0], [6.6, 6.6, 5.6], weave);
    ball([0, 11.6, 0], [4.6, 3.6, 4], weave);
    // tied neck with a folded-over lip
    raw(A.rope, o);
    frustum([0, 14.2, 0], [0, 15.4, 0], 2.4, 2.4, lit(0.3, 0.44));
    raw(A.burlap, o);
    frustum([0, 15.4, 0], [0, 17.4, 0], 2.2, 3.4, weave);
    model();
  };
}

function baguetteBarrel(A, gx, gy) {
  const cz = G(gx, gy)[2];
  const L = (lx, h, lz) => [gx + lx, h, cz + lz];
  const staves = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
    let sh = 0.3 + 0.46 * l + 0.1 * max(0, up);
    const a = Math.atan2(qz, qx);
    const f = ((a / TAU) * 16 + 16) % 1;
    if (f < 0.12) sh -= 0.14;
    return clamp(sh + (fbm2(wx, wy * 0.3, 2) - 0.5) * 0.08, 0.04, 0.96);
  };
  return (ord) => {
    const o = ord();
    raw(A.plank, o);
    frustum(L(0, 0, 0), L(0, 7, 0), 6.2, 7.2, staves);
    frustum(L(0, 7, 0), L(0, 14, 0), 7.2, 6.2, staves);
    raw(A.hoop, o);
    for (const h of [2.6, 11.4]) frustum(L(0, h - 0.6, 0), L(0, h + 0.6, 0), 7.05 - (h > 7 ? 0.25 : 0.35) + 0.2, 7.05 - (h > 7 ? 0.35 : 0.25) + 0.2, lit(0.28, 0.5, 0.1, 0.5, 10));
    raw(A.plankDark, o);
    frustum(L(0, 13.6, 0), L(0, 14.2, 0), 5.8, 5.8, () => 0.25);
    // baguettes standing at angles, scored crust
    raw(A.bread, o);
    const scored = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.34 + 0.46 * l + 0.14 * max(0, up) + (sin(qy * 1.4) > 0.6 ? 0.14 : 0), 0.06, 0.97);
    for (const [dx, dz, ax, az] of [[-2.6, -1, -0.32, 0.1], [1.2, -2, 0.12, -0.18], [3.2, 0.8, 0.42, 0.14], [-0.6, 1.6, -0.08, 0.3]]) {
      const top = [dx + sin(ax) * 16, 4 + cos(ax) * 16, dz + sin(az) * 10];
      capsule3(L(dx, 4, dz), L(top[0], top[1], top[2]), 1.7, scored);
    }
  };
}

// ------------------------------------------------------------------------------- build
export function buildMarket(api) {
  HV = api.HV ?? api.H;
  const { W, H, top, add } = api;
  const A = marketMats(api.M);
  const wd = api.outer ? marketWorldPlan(api) : null;
  api.ground = marketGround(A, W, H, top, wd);
  const sy = top + 58;
  add(90, sy, stall(A, 90, sy, A.canvasA, [A.red, A.yellow, A.green], 15), { block: { x: 90, y: top + 56, rx: 34, ry: 16 } });
  add(W - 90, sy, stall(A, W - 90, sy, A.canvasB, [A.orange, A.violet, A.red], -15), { block: { x: W - 90, y: top + 56, rx: 34, ry: 16 } });
  // vendors beside their stalls
  api.people.push({ look: 'vendorA', pose: 'stand', toss: true, x: 90 + 34, y: top + 62, sortY: top + 62, dir: PI * 0.7 });
  api.people.push({ look: 'vendorB', pose: 'stand', toss: true, x: W - 90 - 34, y: top + 62, sortY: top + 62, dir: PI * 0.3 });
  // crate stacks along the sides
  add(22, H * 0.44, crateStack(A, 22, H * 0.44, [A.red, A.yellow, A.green], 1), { block: { x: 22, y: H * 0.44 - 8, rx: 12, ry: 14 } });
  add(W - 22, H * 0.56, crateStack(A, W - 22, H * 0.56, [A.orange, A.violet, A.red], 4), { block: { x: W - 22, y: H * 0.56 - 8, rx: 12, ry: 14 } });
  add(W * 0.62, H - 16, singleCrate(A, W * 0.62, H - 16, A.violet, -0.3, 5), { block: { x: W * 0.62, y: H - 19, rx: 12, ry: 8 } });
  add(W * 0.3, H - 26, baguetteBarrel(A, W * 0.3, H - 26), { block: { x: W * 0.3, y: H - 28, rx: 10, ry: 7 } });
  [[22, H - 24], [36, H - 18], [W - 30, H - 26]].forEach(([x, y], i) => add(x, y, sack(A, x, y, 7 + i), { block: { x, y: y - 3, rx: 9, ry: 6 } }));
  // decor the player can buy: a fruit cart between the two stalls (the row of three); a hen
  // house with straw low on the left by the sacks and the barrel
  api.decorAt?.('fruitcart', W / 2 + 6, top + 74);
  api.decorAt?.('henhouse', W * 0.2, H * 0.76);
  // a bread stand on the right below the stalls; an old hand pump above the puddle (its spill);
  // a flower stand low on the right by the crate and the sacks
  api.decorAt?.('breadstand', W * 0.74, H * 0.37);
  api.decorAt?.('handpump', W * 0.38, H * 0.63);
  api.decorAt?.('flowerbuckets', W * 0.74, H * 0.83);
  // small decor along the sides and the bottom: baskets under the left stall, grain sacks below
  // the left crates, barrels below the right crates, a scale at the bottom between the barrel
  // of baguettes and the crate
  api.decorAt?.('baskets', 40, H * 0.3);
  api.decorAt?.('sacks', 26, H * 0.62);
  api.decorAt?.('barrels', W - 24, H * 0.7);
  api.decorAt?.('scale', W * 0.46, H - 30);
  // buildings beyond the left edge: only their shadow lands, a strip along that side
  api.shadowOnly.push(() => {
    raw(A.plank, 3);
    // tall buildings beyond the left edge shade a strip along that side
    if (!wd) box([-30, 14, 0], [24, 14, H * 1.2], 0.5);
    else {
      // the world's left edge, in short blocks (a long box rasters a huge square)
      const z0 = 2 * (api.Y0 - HV / 2) - 60;
      const z1 = 2 * (api.Y1 - HV / 2) + 60;
      for (let z = z0; z < z1; z += 80) box([api.X0 - 30, 14, z + 40], [24, 14, 40], 0.5);
    }
  });
  api.after.push(() => {
    // warm bulbs on the awnings
    for (const gx of [90, W - 90]) {
      const cz = G(gx, sy)[2];
      const fz = -6 + 9.5 * cos(0.32);
      const fh = 38 - 9.5 * sin(0.32);
      for (let i = 0; i <= 6; i += 2) stampGlow([gx - 24 + i * 8, fh - 7, cz + fz + 0.9], 6, [1, 0.72, 0.32], 0.22);
    }
  });
  if (wd) marketWorld(api, A, wd, sy);
}

// ------------------------------------------------------------------------------- world
// Beyond the core: the stall row runs on to both sides; more rows of stalls and parasol tables
// above and below with vendors, crate stacks, sacks and barrels along the aisles, puddles and
// drain covers. Rows are uneven and the sides differ; the middle columns stay open aisles.
function marketWorldPlan(api) {
  const { HV, X0, X1, Y0, Y1, top } = api;
  const sy = top + 58;
  return {
    X0,
    X1,
    Y0,
    Y1,
    rows: [sy - 0.42 * HV, sy - 0.8 * HV, HV * 1.22, HV * 1.6],
    aisles: [sy + 40, sy - 0.2 * HV, sy - 0.6 * HV, HV * 1.0, HV * 1.4, HV * 1.8],
    puddles: [
      { x: -250, y: 0.7 * HV, rx: 30 },
      { x: 520, y: 0.95 * HV, rx: 24 },
      { x: 120, y: -0.3 * HV, rx: 22 },
      { x: 260, y: 1.42 * HV, rx: 28 },
      { x: -60, y: 1.82 * HV, rx: 22 },
    ],
    drains: [
      { x: -120, y: 0.2 * HV },
      { x: 470, y: 0.62 * HV },
      { x: 60, y: 1.1 * HV },
      { x: 300, y: -0.55 * HV },
      { x: 620, y: 1.45 * HV },
    ],
  };
}

// a trestle table with baskets of produce under a big striped parasol
function parasolStand(A, gx, gy, canvas, goods, seed) {
  const wood = plankShade('x', 3);
  return (ord) => {
    const R = rng(seed);
    const cz = G(gx, gy)[2];
    const L = (lx, h, lz) => [gx + lx, h, cz + lz];
    const o = ord();
    raw(A.plankDark, o);
    for (const [lx, lz] of [[-14, -7], [14, -7], [-14, 7], [14, 7]]) frustum(L(lx, 0, lz), L(lx, 10, lz), 0.9, 0.9, lit(0.26, 0.5, 0.1));
    raw(A.plank, o);
    box(L(0, 10.6, 0), [16.5, 0.7, 9], wood);
    goods.forEach((g, i) => {
      const bx = -10.5 + i * 10.5;
      raw(A.burlap, o);
      frustum(L(bx, 11.2, 1), L(bx, 13.8, 1), 3.8, 4.6, lit(0.3, 0.46, 0.14));
      raw(g, o);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU + R();
        const r = k ? 2.4 : 0;
        ball(L(bx + cos(a) * r, 14.6 + (k ? 0 : 1.2) + R() * 0.4, 1 + sin(a) * r * 1.6), [1.9, 1.8, 1.9], roundShade);
      }
    });
    raw(A.plankDark, o);
    capsule3(L(0, 11, -3), L(0, 30, -3), 0.6, lit(0.26, 0.5, 0.1));
    const p = ord();
    raw(canvas, p);
    const ang = (wx, wz) => ((((Math.atan2(wz - cz + 3, wx - gx) / TAU) * 12) % 12) + 12) % 12;
    skin3((qx, qy, qz, wx, wy, wz) => (floor(ang(wx, wz)) % 2 ? A.cream : -1));
    // (a cone flatter than this one loses its rim in the raster: keep the slope under ~60°)
    frustum(L(0, 28, -3), L(0, 43, -3), 23, 1.6, (l, qx, qy, qz, nv, up) => clamp(0.4 + 0.4 * l + 0.14 * max(0, up), 0.05, 0.97));
    skin3(null);
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU;
      raw(i % 2 ? A.cream : canvas, p);
      ball(L(cos(a) * 23, 27.2, -3 + sin(a) * 23), [3.6, 1.8, 3.6], lit(0.3, 0.4, 0.1));
    }
    raw(A.hoop, p);
    ball(L(0, 43.6, -3), 1.2, 0.5);
  };
}

const VENDORS = ['vendorA', 'vendorB', { ...PEOPLE.vendorA, apron: '#3f6f9e', hair: '#6a4a2a' }, { ...PEOPLE.vendorB, apron: '#c08a3f', hat: '#d9a441' }, { ...PEOPLE.vendorA, top: '#e2c9a8', apron: '#7a4f8f' }];
const SHOPPERS = ['gran', { ...PEOPLE.man, top: '#6d8f5a' }, 'kid', { ...PEOPLE.commuterB, top: '#7f62a8', hair: '#c9a06a' }, 'man'];

function marketWorld(api, A, wd, sy) {
  const { W, HV, X0, X1, add, M } = api;
  const ok = (x, y) => api.inWorld(x, y, 24);
  const canv = [A.canvasA, A.canvasB, M('16243e 1f3560 2a4a86 3a62a8 5682c4 7ea6da a9c8ea', '0d1528', 0.14, 0.12), M('3d2a10 664516 966a1e c4922a e0b33d f0cc62 fae69c', '271a0c', 0.14, 0.12)];
  const potato = M('2a1d14 45301f 65472c 85613a a37c4c bc9862 d4b27e', '1b120c', 0.2, 0.12);
  const egg = M('6a5a48 8f7d68 b3a18a d2c3ab ead9c2 f8eedc', '3e3428', 0.14, 0.1);
  const GOODS = [[A.red, A.yellow, A.green], [A.orange, A.violet, A.red], [potato, A.green, A.orange], [A.bread, egg, A.yellow], [A.green, A.red, A.violet], [A.yellow, potato, A.orange]];
  const glows = [];
  let n = 0;
  let nV = 0;
  let nS = 0;
  let nP = 0;
  const tossNext = () => nP++ % 3 === 1;
  const vendor = (x, y, toss) => ok(x, y) && stander(api, x, y, VENDORS[nV++ % VENDORS.length], { toss, dir: toss ? null : PI / 2 });
  let nc = 0;
  // goods piled beside a stall: a crate stack, a pair of sacks, or a barrel and a crate
  const cluster = (x, y) => {
    const c = nc++;
    if (c % 3 === 0) crates(x, y + 4, c);
    else if (c % 3 === 1) {
      sackAt(x - 6, y + 2, c);
      sackAt(x + 7, y + 6, c + 1);
    } else {
      barrel(x - 4, y + 2);
      crate1(x + 9, y + 10, c);
    }
  };
  const stallAt = (x, y, withVendor = true) => {
    if (!ok(x, y)) return;
    const k = n++;
    add(x, y, stall(A, x, y, canv[k % 4], GOODS[k % GOODS.length], k % 2 ? 15 : -15), { block: { x, y: y - 2, rx: 34, ry: 16 } });
    glows.push([x, y]);
    const side = k % 2 ? -1 : 1;
    if (withVendor) vendor(x + side * 34, y + 4, tossNext());
    if (k % 3 !== 2) cluster(x - side * 42, y);
  };
  const standAt = (x, y, g, b) => {
    if (!ok(x, y)) return;
    const k = n++;
    add(x, y, parasolStand(A, x, y, canv[(k + 1) % 4], GOODS[k % GOODS.length], 90 + k), { block: { x, y: y - 1, rx: 20, ry: 10 } });
  };
  const crates = (x, y, k) => ok(x, y) && add(x, y, crateStack(A, x, y, GOODS[k % GOODS.length], 40 + k), { block: { x, y: y - 8, rx: 12, ry: 14 } });
  const crate1 = (x, y, k) => ok(x, y) && add(x, y, singleCrate(A, x, y, GOODS[k % GOODS.length][1], (hash2(k, 3) - 0.5) * 0.8, 60 + k), { block: { x, y: y - 3, rx: 12, ry: 8 } });
  const sackAt = (x, y, k) => ok(x, y) && add(x, y, sack(A, x, y, 70 + k), { block: { x, y: y - 3, rx: 9, ry: 6 } });
  const barrel = (x, y) => ok(x, y) && add(x, y, baguetteBarrel(A, x, y), { block: { x, y: y - 2, rx: 10, ry: 7 } });
  const shopper = (x, y, opts = {}) => ok(x, y) && stander(api, x, y, SHOPPERS[nS++ % SHOPPERS.length], { toss: opts.toss ?? tossNext(), ...opts });
  // Not a grid: each row has its own spacing and gaps, stalls sit a little up or down, and the
  // two sides differ (left: tight blocks of stalls; right: looser, parasol tables and open
  // corners with piled goods).
  let k = 0;
  // the core's stall row runs on: two stalls close together on the left, a stall and a
  // parasol corner on the right
  stallAt(-104, sy - 26);
  stallAt(-262, sy + 30, false);
  stallAt(W + 112, sy + 36);
  standAt(W + 262, sy - 18);
  crates(W + 318, sy - 6, k++);
  // rows above
  const [r1, r2, r3, r4] = wd.rows;
  stallAt(-286, r1 - 10, false);
  stallAt(-118, r1 + 6);
  standAt(64, r1 + 20);
  standAt(W - 52, r1 - 8);
  stallAt(W + 138, r1 + 10);
  sackAt(W + 262, r1 + 18, k++);
  sackAt(W + 276, r1 + 23, k++);
  barrel(W + 300, r1 + 8);
  stallAt(-214, r2 + 10, false);
  stallAt(-54, r2 - 4);
  stallAt(W / 2 + 24, r2 + 6);
  standAt(W + 70, r2 - 2);
  standAt(W + 116, r2 + 26);
  stallAt(W + 268, r2 + 4, false);
  // rows below: open in the middle near the core, fuller further down
  stallAt(-300, r3 + 8, false);
  stallAt(-150, r3 - 6);
  standAt(-34, r3 + 26);
  standAt(W / 2 + 30, r3 + 14);
  stallAt(W + 160, r3 + 4);
  crates(W + 248, r3 + 22, k++);
  standAt(-232, r4 + 22);
  stallAt(-70, r4 - 26);
  stallAt(96, r4 + 14, false);
  standAt(W - 20, r4 - 30);
  stallAt(W + 150, r4 + 28, false);
  stallAt(W + 296, r4 - 14);
  // crate stacks, sacks and barrels along the world's sides, unevenly, and a few piles out in
  // the square
  for (const f of [-0.34, 0.18, 0.4, 1.12, 1.62]) cluster(X0 + 26, f * HV);
  for (const f of [-0.12, 0.74, 1.36]) cluster(X1 - 26, f * HV);
  for (const [x, f] of [[W + 200, 0.84], [W / 2 + 40, 1.08]]) crates(x, f * HV, k++);
  // beside the core so the first zoom step is framed by the market too: a stall and a parasol
  // table on the left, a parasol table and a pile of sacks on the right
  stallAt(-165, 0.47 * HV);
  standAt(-140, 0.86 * HV);
  standAt(W + 150, 0.3 * HV);
  for (const [x, f] of [[-120, 0.7], [W + 140, 0.62], [W + 152, 0.65]]) sackAt(x, f * HV, k++);
  barrel(W + 172, 0.62 * HV);
  // shoppers browsing (facing the stalls) and a few throwing crumbs
  shopper(-90, sy + 34, { dir: -PI / 2, toss: false });
  shopper(W + 110, r1 + 34, { dir: -PI / 2 - 0.3, toss: false });
  shopper(-200, 0.55 * HV);
  shopper(W + 200, 0.85 * HV);
  shopper(W / 2 - 40, r3 + 46, { dir: -PI / 2 + 0.4, toss: false });
  shopper(20, -0.3 * HV);
  api.after.push(() => {
    for (const [gx, y] of glows) {
      const cz = G(gx, y)[2];
      const fz = -6 + 9.5 * cos(0.32);
      const fh = 38 - 9.5 * sin(0.32);
      for (let i = 0; i <= 6; i += 2) stampGlow([gx - 24 + i * 8, fh - 7, cz + fz + 0.9], 6, [1, 0.72, 0.32], 0.22);
    }
  });
}
