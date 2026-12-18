// Station: ballast track bed at the top (sleepers, steel rails with glints, a second track under
// the HUD), white platform lip, yellow tactile strip, concrete slabs with joints and stains,
// green cast-iron pillars with lanterns, a station clock, a glowing vending machine, benches,
// commuters. Layout and blocks follow scene-art buildScene('station'). Also renderTrain(): the
// commuter car as a moving sprite.
import { raw, clamp, resetMats, mat, gSh } from './core.js';
import { model, ball, frustum, capsule3, box, pyramid, floor3, shadow3, light3, shadowRes, skin3, rotY, g3, I3, casting } from './core3d.js';
import { G, beginView, finishSprite, outerOutline, viewPixels } from './view.js';
import { hash2, fbm2, lit, gridded, masonry } from './kit.js';
import { bin, benchWithSitter, stampGlow, benchToward, stander, faceTo, kiosk, lamp } from './props.js';
import { PEOPLE } from './person3d.js';

// view height: ground y ↔ depth conversions use the whole screen; api.H is the play height above the banner
let HV = 0;

const { floor, max, min, abs, sin, cos, PI, hypot, atan2, sqrt, round } = Math;
const TAU = PI * 2;

// '3' painted on the platform, 5 × 7 cells
const DIGIT = [' 333 ', '3   3', '    3', '  33 ', '    3', '3   3', ' 333 '];
const DIGITS = {
  2: [' 333 ', '3   3', '    3', '   3 ', '  3  ', ' 3   ', '33333'],
  3: DIGIT,
  4: ['   3 ', '  33 ', ' 3 3 ', '3  3 ', '33333', '   3 ', '   3 '],
};

function stationMats(M) {
  return {
    concrete: M('262330 35313f 4a4553 625c68 7c7680 98918f aea89f c6c0b4 dfdacd', '1a1822', 0.26, 0.1),
    ballast: M('231e24 342c31 473c3f 5d4f4f 756460 8e7b72 a99486 c3ae9c d9c6b2', '17131a', 0.2, 0.06),
    sleeper: M('1a1316 2a1d1d 3d2a25 523a2e 694b38 815e45 9a7456', '110b0d', 0.22, 0.1),
    steel: M('14161d 222631 343a47 4a5262 667081 8d97a6 b9c1cc e6ebf1', '0c0e13', 0.12, 0.2),
    lip: M('2c2a35 403d49 5a5660 77737a 96918f b5afa6 d2cdc1 ebe7dc fbf8ef', '1c1a24', 0.2, 0.12),
    tactile: M('3a2714 664519 976a20 c4932b e0b33d f0cc62 fae69c', '271a0c', 0.16, 0.1),
    paint: M('6e6c74 8e8b90 b0aca9 cfcac2 e8e2d6 f8f4ea', '4c4a52', 0.3, 0),
    ironG: M('0e1a16 142620 1c3529 26473a 33604b 457a5e 5f9675 86b496', '09120f', 0.16, 0.16),
    brass: M('3a2412 5e3a16 8a5a1e b47f2a d6a540 ecc868 f8e6a6', '22150b', 0.14, 0.18),
    screen: M('16303e 22495a 336677 4c8a98 6fb0b8 9fd4d4 d2f0ea f6fffb', '0e1f28', 0.1, 0.04),
    vend: M('2a0f1c 4a1426 721c30 9c283a c23c43 dc5a4e ee8466 f8b18e', '1c0912', 0.16, 0.14),
    dark: M('121218 1c1c25 282834 383845 4a4a58', '0a0a0f', 0.1, 0.08),
    suitcase: M('141c33 1d2a4d 283a68 34508a 4668a8 6386c2 8eaad8', '0d1222', 0.14, 0.14),
    grate: M('101218 1c1f27 2b2f38 3e434d 565b63 72767c', '0a0b10', 0.1, 0.06),
    face: M('5a5650 7e7a72 a6a196 cbc6ba e6e1d4 f7f3e8 fffdf6', '3c3a36', 0.1, 0.04),
  };
}

// worley-ish ballast: stones on a jittered grid, crevices dark
function ballastShade(gx, gy) {
  const s = 3.4;
  const cx = floor(gx / s);
  const cy = floor(gy / s);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const px = (cx + i + 0.15 + hash2(cx + i, cy + j) * 0.7) * s;
    const py = (cy + j + 0.15 + hash2(cx + i + 71, cy + j + 13) * 0.7) * s;
    const d = hypot(gx - px, (gy - py) * 1.25);
    if (d < d1) {
      d2 = d1;
      d1 = d;
      id = hash2(cx + i + 300, cy + j + 900);
    } else if (d < d2) d2 = d;
  }
  let sh = 0.5 + (id - 0.5) * 0.2 + (fbm2(gx * 0.05, gy * 0.08, 2) - 0.5) * 0.14;
  if (d2 - d1 < 0.5) sh -= 0.22; // crevice between stones
  else if (d1 < 0.9) sh += 0.1; // the lit crown of a stone
  return sh;
}

// world bands above the main platform (wd.fEdge, wd.fTop, wd.uTop), from the camera up: the main
// track bed, the island platform's near wall, coping and tactile strip, the island, its far
// tactile strip, the upper track bed, platform A's wall, coping, tactile strip and platform A
function zoneOf(wd, edge, gy) {
  const { fEdge, fTop, uTop } = wd;
  if (gy >= fEdge + 7) return 'bed';
  if (gy >= fEdge) return 'wall';
  if (gy >= fEdge - 4) return 'cope';
  if (gy >= fEdge - 13) return 'tacN';
  if (gy >= fTop + 9) return 'island';
  if (gy >= fTop - 1) return 'tacF';
  if (gy >= uTop + 7) return 'bed2';
  if (gy >= uTop) return 'wall2';
  if (gy >= uTop - 4) return 'cope2';
  if (gy >= uTop - 13) return 'tacN2';
  return 'top';
}

function stationGround(S, P, W, H, edge, wd = null) {
  const slabRow = (gy) => floor((gy - edge - 9) / 22);
  const X0 = wd ? wd.X0 : 0;
  const X1 = wd ? wd.X1 : W;
  const slabN = wd ? gridded((x, y) => fbm2(x * 0.03, y * 0.05, 3), X0, wd.Y0, X1, wd.Y1, 4) : null;
  const stainN = wd ? gridded((x, y) => fbm2(x * 0.012 + 7, y * 0.02, 3), X0, wd.Y0, X1, wd.Y1, 6) : null;
  const stairAt = (gx, gy) => {
    if (gy < wd.stairY0 || gy > wd.stairY1) return null;
    for (const st of wd.stairs) if (abs(gx - st.x) < st.w + 2.5 && abs(gy - st.y) < st.h + 2.5) return st;
    return null;
  };
  const tactile = (gx, gy, ly) => {
    // rows of domes: a lit top dot and a shaded bottom dot
    let sh = 0.58 + (fbm2(gx * 0.1, gy * 0.2, 2) - 0.5) * 0.08;
    for (const [r0, off] of [[1, 0], [5, 2]]) {
      const lx = (((gx - 1 - off) % 4) + 4) % 4;
      if (lx < 2 && ly >= r0 && ly < r0 + 1) sh = 0.86;
      else if (lx < 2 && ly >= r0 + 1 && ly < r0 + 2) sh = 0.4;
    }
    if (ly < 0.5 || ly > 8.5) sh -= 0.14;
    return clamp(sh, 0.05, 0.98);
  };
  // the platform's edge on the track side (stains and drips gather there)
  const edgeOf = (gy) => (!wd || gy >= edge - 1 ? edge : gy >= wd.fTop - 1 ? wd.fTop : -1e9);
  return {
    mat: S.concrete,
    skin: (wx, wy, wz) => {
      const gx = wx;
      const gy = wz / 2 + HV / 2;
      if (wd && gy < edge - 1) {
        const z = zoneOf(wd, edge, gy);
        if (z === 'bed' || z === 'bed2') return S.ballast;
        if (z === 'wall' || z === 'wall2') return wd.wall;
        if (z === 'cope' || z === 'cope2') return S.lip;
        if (z === 'tacN' || z === 'tacN2' || z === 'tacF') return S.tactile;
        for (const d of wd.digits) {
          if (gx < d.x || gx >= d.x + 10 || gy < d.y || gy >= d.y + 14) continue;
          const nx = floor((gx - d.x) / 2);
          const ny = floor((gy - d.y) / 2);
          if (nx >= 0 && nx < 5 && ny >= 0 && ny < 7 && DIGITS[d.n][ny][nx] === '3') return S.paint;
        }
        return S.concrete;
      }
      if (gy < edge - 1) return S.ballast;
      if (gy < edge + 9) return S.tactile;
      if (wd) {
        const st = stairAt(gx, gy);
        if (st) return abs(gx - st.x) < st.w && abs(gy - st.y) < st.h ? wd.stair : S.lip;
        for (const d of wd.digits) {
          if (gx < d.x || gx >= d.x + 10 || gy < d.y || gy >= d.y + 14) continue;
          const nx = floor((gx - d.x) / 2);
          const ny = floor((gy - d.y) / 2);
          if (nx >= 0 && nx < 5 && ny >= 0 && ny < 7 && DIGITS[d.n][ny][nx] === '3') return S.paint;
        }
      }
      // boarding chevrons
      if (!wd || (gy >= edge + 16 && gy < edge + 42)) for (const bx of wd ? wd.chevrons : [W * 0.28, W * 0.72]) {
        const dx = gx - bx;
        if (abs(dx) > 9.6) continue;
        for (let i = 0; i < 3; i++) {
          const yy = edge + 16 + i * 7 + (9 - abs(dx)) * 0.5;
          if (gy >= yy && gy < yy + 2) return S.paint;
        }
      }
      // platform number, 2 dots per cell
      const nx = floor((gx - W * 0.12) / 2);
      const ny = floor((gy - (H - 74)) / 2);
      if (nx >= 0 && nx < 5 && ny >= 0 && ny < 7 && DIGIT[ny][nx] === '3') return S.paint;
      // drain grates on the joint line
      if (!wd || (gy > edge + 12 && gy < edge + 16)) for (const dx of wd ? wd.grates : [W * 0.4, W * 0.6]) if (abs(gx - dx) < 6 && gy > edge + 12 && gy < edge + 16) return S.grate;
      return S.concrete;
    },
    shade: (wx, wz, z, m) => {
      const gx = wx;
      const gy = wz / 2 + HV / 2;
      if (wd && gy < edge - 1) {
        if (m === S.ballast) {
          let sh = ballastShade(gx, gy);
          // each bed: in the shade of the platform lip on its near side, oily between the rails
          const top = gy < wd.fTop ? wd.fTop : edge;
          if (gy > top - 12) sh -= Math.min(0.42, (gy - (top - 12)) * 0.045);
          for (const tc of [top - 16, top - 46]) if (abs(gy - tc) < 3.4) sh -= 0.1 * (fbm2(gx * 0.08, gy * 0.3, 2) + 0.3);
          return clamp(sh, 0.03, 0.95);
        }
        if (m === wd.wall) {
          // the island's (or platform A's) wall facing us: courses of blocks, grime at the foot
          const base = gy >= wd.fEdge - 4 ? wd.fEdge : wd.uTop;
          const v = gy - base;
          const course = floor(v / 2.4);
          let sh = 0.5 - v * 0.035 + (hash2(floor((gx + course * 6) / 12), course + 40) - 0.5) * 0.08;
          if (v - course * 2.4 < 0.6 || ((gx + course * 6) % 12 + 12) % 12 < 0.8) sh -= 0.14;
          return clamp(sh, 0.05, 0.95);
        }
        if (m === S.lip) {
          const k = floor((gx + 8) / 24);
          let sh = 0.74 + (hash2(k, 3) - 0.5) * 0.08;
          if (((gx + 8) % 24 + 24) % 24 < 0.9) sh -= 0.2;
          const base = gy >= wd.fEdge - 4 ? wd.fEdge : wd.uTop;
          if (gy > base - 1) sh -= 0.12;
          return clamp(sh, 0.05, 0.95);
        }
        if (m === S.tactile) {
          const z = zoneOf(wd, edge, gy);
          const ly = z === 'tacF' ? gy - wd.fTop : gy - ((z === 'tacN' ? wd.fEdge : wd.uTop) - 12);
          return tactile(gx, gy, ly);
        }
      }
      if (wd && m === wd.stair) {
        // steps going down away from us: treads and risers, darker the deeper they go
        const st = stairAt(gx, gy);
        const k = (gy - (st.y - st.h)) / (2 * st.h);
        const f = (gy - (st.y - st.h)) / 3.2;
        let sh = 0.16 + 0.42 * k + (f - floor(f) < 0.35 ? -0.1 : 0.04);
        if (abs(gx - st.x) > st.w - 2.5) sh -= 0.12;
        return clamp(sh, 0.04, 0.9);
      }
      if (wd && m === S.lip) return 0.7 + (hash2(floor(gx / 6), floor(gy / 6)) - 0.5) * 0.08;
      if (m === S.ballast) {
        let sh = ballastShade(gx, gy);
        // the platform stands above the bed: its wall shades the ballast right under the lip, deepest
        // at the foot (the sun is behind the camera's left, so the shade falls onto the bed)
        if (gy > edge - 12) sh -= Math.min(0.42, (gy - (edge - 12)) * 0.045);
        // oil and rust darken the bed between the rails of each track
        for (const tc of [edge - 16, edge - 46]) if (abs(gy - tc) < 3.4) sh -= 0.1 * (fbm2(gx * 0.08, gy * 0.3, 2) + 0.3);
        return clamp(sh, 0.03, 0.95);
      }
      if (m === S.tactile) {
        // rows of domes: a lit top dot and a shaded bottom dot
        const ly = gy - edge;
        let sh = 0.58 + (fbm2(gx * 0.1, gy * 0.2, 2) - 0.5) * 0.08;
        for (const [r0, off] of [[1, 0], [5, 2]]) {
          const lx = (((gx - 1 - off) % 4) + 4) % 4;
          if (lx < 2 && ly >= r0 && ly < r0 + 1) sh = 0.86;
          else if (lx < 2 && ly >= r0 + 1 && ly < r0 + 2) sh = 0.4;
        }
        if (ly < 0.5 || ly > 8.5) sh -= 0.14;
        return clamp(sh, 0.05, 0.98);
      }
      if (m === S.grate) return (gy - edge - 12) < 0.6 || (gy - edge - 12) > 3.4 || abs(gx - round(gx / 6) * 6) > 5.4 ? 0.62 : (floor(gx) % 2 ? 0.12 : 0.36);
      if (m === S.paint) return 0.72 + (hash2(floor(gx), floor(gy)) - 0.5) * 0.18;
      // concrete slabs 44 × 22 in running bond, joints, bevel, stains, gum
      const row = slabRow(gy);
      const fy = gy - edge - 9 - row * 22;
      const cx = gx + (row & 1 ? 22 : 0);
      const col = floor(cx / 44);
      const fx = cx - col * 44;
      const h = hash2(col + 50, row + 50);
      let sh = 0.64 + (h - 0.5) * 0.07;
      if (h < 0.035) sh -= 0.06; // a newer, darker replacement slab
      // a hairline crack across one slab in twenty-five
      const hc = hash2(col + 90, row + 31);
      if (hc > 0.96 && fx > 4 && fx < 40) {
        const cy0 = 4 + (hc - 0.96) * 350 + sin(fx * 0.45 + hc * 30) * 1.6 + fx * (hc > 0.98 ? 0.18 : -0.1);
        if (abs(fy - cy0) < 0.5) sh -= 0.13;
      }
      if (fx < 1 || fy < 1) sh -= 0.2;
      else if (fy < 2) sh += 0.06;
      else if (fy > 21) sh -= 0.05;
      else if (fx > 43) sh -= 0.04;
      // a saw-cut control joint across each slab's middle, fainter
      else if (abs(fx - 22) < 0.5) sh -= 0.07;
      if (wd) {
        // world bakes: the smooth noise from grids, drips only near each platform's track edge
        sh += (slabN(gx, gy) - 0.5) * 0.12;
        const gk = hash2(floor(gx / 4), floor(gy / 4));
        if (gk > 0.996 && (gx % 4) < 2 && (gy % 4) < 2) sh -= 0.14;
        sh -= max(0, stainN(gx, gy) - 0.6) * 0.35;
        const pe = edgeOf(gy);
        const drip = max(0, 1 - (gy - pe - 9) / 18);
        if (drip > 0) sh -= drip * 0.05 * (fbm2(gx * 0.2, 3, 2) > 0.5 ? 1 : 0);
        sh += max(0, 1 - abs(gy - (pe + 60)) / 40) * 0.04;
        return clamp(sh, 0.05, 0.95);
      }
      sh += (fbm2(gx * 0.03, gy * 0.05, 3) - 0.5) * 0.12;
      // gum and grime dots
      const gk = hash2(floor(gx / 4), floor(gy / 4));
      if (gk > 0.996 && (gx % 4) < 2 && (gy % 4) < 2) sh -= 0.14; // gum
      // big damp stains and darker drips near the platform edge
      sh -= max(0, fbm2(gx * 0.012 + 7, gy * 0.02, 3) - 0.6) * 0.35;
      sh -= max(0, 1 - (gy - edge - 9) / 18) * 0.05 * (fbm2(gx * 0.2, 3, 2) > 0.5 ? 1 : 0);
      // footfall polish along the platform, a little lighter
      sh += max(0, 1 - abs(gy - (edge + 60)) / 40) * 0.04;
      return clamp(sh, 0.05, 0.95);
    },
  };
}

// a track: sleepers, tie plates, two rails; gy0 = centre line (ground y)
// x0: where the map starts (a world bake's left edge); sleepers and rails keep the core's spacing
function track(S, W, gy0, gauge = 8, x0 = 0) {
  const k0 = -Math.ceil(-x0 / 14);
  const j0 = -Math.ceil(-x0 / 30);
  const xEnd = x0 + W;
  const ws = lit(0.26, 0.46, 0.12);
  const rail = lit(0.3, 0.36, 0.2, 1.1, 22);
  // renderMap draws every prop into the sun's depth map(s), then for the view. The rails are
  // left out of the depth pass: their thin polished tops would self-shadow (acne).
  return (ord) => {
    const shadowPass = casting();
    const o = ord();
    raw(S.sleeper, o);
    for (let x = -6 + k0 * 14, k = k0; x < xEnd + 10; x += 14, k++) {
      const jit = (hash2(k, 7) - 0.5) * 1.2;
      box(G(x + jit, gy0, 0.8), [3.5, 0.8, 15.5], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(ws(l, qx, qy, qz, nv, up, spec) + (sin(wz * 0.9 + k) > 0.8 ? -0.08 : 0), 0.03, 0.98), rotY(jit * 0.02));
    }
    raw(S.dark, o);
    for (let x = -6 + k0 * 14; x < xEnd + 10; x += 14) for (const s of [-1, 1]) box(G(x, gy0 + s * gauge / 2, 1.9), [2.4, 0.35, 1.6], 0.42);
    if (shadowPass) return;
    raw(S.steel, ord());
    // rails in 30-long lengths (short pieces keep each raster's box small)
    for (const s of [-1, 1]) for (let x = -15 + j0 * 30; x < xEnd + 30; x += 30) {
      const c = G(x, gy0 + (s * gauge) / 2, 0);
      box([c[0], 1.9, c[2]], [15.05, 0.3, 2], rail);
      box([c[0], 3.6, c[2]], [15.05, 1.4, 1.4], (l, qx, qy, qz, nv, up, spec, wx) => {
        // polished running surface: bright, with sun glints along it; rusty brown-grey sides
        if (up < 0.5) return qy > 0.1 ? 0.84 + (hash2(floor(wx / 3), round(gy0) + s) > 0.8 ? 0.14 : 0) : clamp(0.3 + 0.3 * max(0, l), 0.05, 0.7);
        const gl = hash2(floor(wx / 3), round(gy0) + s) > 0.8 ? 0.3 : 0;
        return clamp(0.86 + 0.08 * sin(wx * 0.07 + gy0) + gl, 0.4, 0.99);
      });
    }
  };
}

function lip(S, W, edge, x0 = 0) {
  const k0 = -Math.ceil(-x0 / 24);
  return (ord) => {
    raw(S.lip, ord());
    // coping stones, 24 long, each its own block with a joint and a slightly different tone
    for (let x = -8 + k0 * 24, k = k0; x < x0 + W + 24; x += 24, k++) {
      const tone = (hash2(k, 3) - 0.5) * 0.08;
      box(G(x + 12, edge - 3, 1.3), [12, 1.3, 4.5], (l, qx, qy, qz, nv, up, spec, wx) => {
        let sh = 0.52 + 0.4 * l + 0.1 * max(0, up) + tone;
        if (abs(qx) > 11.2) sh -= 0.16;
        return clamp(sh, 0.03, 0.98);
      });
    }
  };
}

// a far platform's wall facing us (island / platform A): a thin block wall 8 high standing on the
// track bed's ground line gy, so its top meets the painted coping (7 dots up); blocks, grime at the foot
function platformWall(mat, x0, w, gy) {
  const blocks = masonry(2.8, 12, 0.2, 0.42);
  return (ord) => {
    raw(mat, ord());
    box(G(x0 + w / 2, gy - 0.4, 4), [w / 2 + 4, 4, 0.6], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      let sh = blocks(l, qx, qy, qz, nv, up, spec, wx, wy, wz);
      if (up < 0.6) sh -= max(0, 1.6 - wy) * 0.08; // grime and damp at the foot
      return clamp(sh, 0.03, 0.95);
    });
  };
}

// cap: a capital where the canopy girder rests (world bakes, where the pillar tops show)
function pillar(S, P, gx, gy, cap = false) {
  const paint = lit(0.26, 0.5, 0.14, 0.55, 10);
  const fluted = (l, qx, qy, qz, nv, up, spec) => clamp(0.24 + 0.5 * l + 0.45 * max(0, spec) ** 10 + (sin(atan2(qz, qx) * 8) > 0.55 ? 0.08 : sin(atan2(qz, qx) * 8) < -0.7 ? -0.08 : 0), 0.03, 0.99);
  const inward = gx < 180 ? 1 : -1;
  return (ord) => {
    const o = ord();
    raw(S.ironG, o);
    box(G(gx, gy, 2.2), [6.2, 2.2, 6.2], paint);
    frustum(G(gx, gy, 4.4), G(gx, gy, 6), 5.8, 5.2, paint);
    frustum(G(gx, gy, 6), G(gx, gy, 10.5), 5.2, 3.9, paint);
    ball(G(gx, gy, 10.8), [4.4, 1.2, 4.4], paint);
    frustum(G(gx, gy, 11), G(gx, gy, 110), 3.5, 3.2, fluted);
    frustum(G(gx, gy, 110), G(gx, gy, 220), 3.2, 3, fluted); // rises on under the HUD
    for (const h of [34, 70]) {
      frustum(G(gx, gy, h - 1), G(gx, gy, h + 1), 4.5, 4.5, paint);
      ball(G(gx, gy, h + 1.6), [4, 0.9, 4], paint);
    }
    if (cap) {
      frustum(G(gx, gy, 204), G(gx, gy, 212), 3.3, 5.6, paint);
      box(G(gx, gy, 213), [6.4, 1.2, 6.4], paint);
      for (const s of [-1, 1]) capsule3(G(gx, gy, 196), G(gx + s * 14, gy, 213), 0.8, paint);
    }
    // ornate bracket with a hanging lantern on the inward side
    const bx = gx + inward * 11;
    raw(S.ironG, o);
    capsule3(G(gx + inward * 2.4, gy, 72), G(bx, gy, 72), 0.8, paint);
    capsule3(G(gx + inward * 2.6, gy, 62), G(gx + inward * 7.6, gy, 71.5), 0.6, paint);
    model(G(gx + inward * 6.2, gy, 66.8));
    ball([0, 0, 0], [1.6, 1.6, 0.6], paint);
    model();
    capsule3(G(bx, gy, 72), G(bx, gy, 68.5), 0.35, paint);
    const g = ord();
    raw(S.ironG, g);
    pyramid(G(bx, gy, 69), 4.4, 1.8, 4.4, 6, paint);
    raw(P.glass, g);
    frustum(G(bx, gy, 61.2), G(bx, gy, 67.4), 3.2, 3.8, (l) => clamp(0.66 + 0.28 * l, 0.4, 1));
    raw(S.ironG, g);
    frustum(G(bx, gy, 60), G(bx, gy, 61.4), 2.2, 3.4, paint);
    ball(G(bx, gy, 59.4), 0.9, paint);
  };
}

function clock(S, P, gx, gy) {
  const ir = lit(0.26, 0.5, 0.14, 0.5, 10);
  return (ord) => {
    const o = ord();
    raw(S.ironG, o);
    box(G(gx, gy, 1.6), [4.4, 1.6, 4.4], ir);
    frustum(G(gx, gy, 3.2), G(gx, gy, 6), 3.4, 2, ir);
    frustum(G(gx, gy, 6), G(gx, gy, 45), 1.6, 1.3, ir);
    ball(G(gx, gy, 24), [2.4, 0.8, 2.4], ir);
    // case: a short drum facing the camera, brass bezel, white dial with marks and hands
    const c = G(gx, gy, 54);
    const ax = [0, sin(PI / 6), cos(PI / 6)];
    const at = (k) => [c[0] + ax[0] * k, c[1] + ax[1] * k, c[2] + ax[2] * k];
    frustum(G(gx, gy, 44), G(gx, gy, 46.5), 2.4, 2.4, ir);
    frustum(at(-2), at(1.2), 9.4, 9.4, ir);
    raw(S.brass, o);
    frustum(at(1.2), at(1.8), 9, 9, lit(0.34, 0.4, 0.2, 0.8, 8));
    raw(S.face, ord());
    frustum(at(1.8), at(2.1), 7.6, 7.6, (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      // screen-space angle on the dial for the hour marks
      const dx = wx - c[0];
      const dy = (wy - c[1]) / 0.87;
      const r = hypot(dx, dy);
      const a = atan2(dy, dx);
      const near = abs(((a / TAU) * 12 + 120) % 1 - 0.5) > 0.42;
      return r > 5.8 && near ? 0.08 : 0.86;
    });
    raw(S.dark, ord());
    // 10:40ish: minute hand to 8, hour hand near 11
    for (const [ang, len, w] of [[(8 / 12) * TAU, 6, 0.45], [(10.7 / 12) * TAU, 4, 0.6]]) {
      const ex = sin(ang) * len;
      const ey = cos(ang) * len;
      capsule3(at(2.3), [c[0] + ax[0] * 2.3 + ex, c[1] + ax[1] * 2.3 + ey * 0.87, c[2] + ax[2] * 2.3 - ey * 0.5], w, 0.3);
    }
    raw(S.brass, o);
    ball(at(2.4), 0.8, 0.6);
    raw(S.ironG, o);
    ball(G(gx, gy, 64.6), [2, 1.2, 2], ir);
    capsule3(G(gx, gy, 64.6), G(gx, gy, 67.5), 0.5, ir);
  };
}

function vending(S, P, gx, gy, yaw) {
  const c = G(gx, gy, 0);
  const T = [c[0], 0, c[2]];
  const body = lit(0.28, 0.48, 0.14, 0.4, 10);
  const prod = [P.yellow, P.green, S.vend, P.violet, P.white, S.brass];
  return (ord) => {
    const o = ord();
    model(T, rotY(yaw));
    raw(S.vend, o);
    box([0, 15, 0], [9, 15, 6], body);
    raw(S.dark, o);
    box([0, 30.6, 0], [9.4, 0.7, 6.4], body);
    box([0, 0.6, 0], [9.2, 0.6, 6.2], body);
    // lit header strip
    raw(S.screen, ord());
    box([0, 27.4, 6.05], [8, 1.5, 0.3], (l) => clamp(0.8 + 0.2 * l, 0.5, 1));
    // window with rows of drinks
    raw(S.screen, o);
    skin3((qx, qy, qz) => {
      const u = qx + 7.5;
      const v = qy - 14;
      const rowI = floor(v / 3.4);
      const fv = v - rowI * 3.4;
      const fu = u - floor(u / 2.4) * 2.4;
      if (fv > 0.6 && fv < 2.8 && fu > 0.5 && fu < 1.9 && rowI >= 0 && rowI < 3) return prod[(floor(u / 2.4) + rowI * 2) % prod.length];
      return -1;
    });
    box([-1.5, 19.4, 6.05], [6, 5.8, 0.35], (l, qx, qy) => clamp(0.62 + 0.22 * l + (qy > 23 ? 0.1 : 0), 0.3, 1));
    skin3(null);
    raw(S.dark, o);
    box([6.4, 19, 6.1], [1.6, 3.4, 0.35], 0.34);
    box([-1.5, 6.6, 6.1], [5.6, 1.7, 0.45], 0.2);
    raw(S.brass, o);
    box([6.4, 21, 6.4], [0.7, 0.4, 0.2], 0.7);
    box([6.4, 17.2, 6.4], [0.9, 0.8, 0.2], 0.6);
    model();
  };
}

function suitcase(S, P, gx, gy, yaw) {
  const c = G(gx, gy, 0);
  const T = [c[0], 0, c[2]];
  const sh = lit(0.3, 0.46, 0.14, 0.35, 8);
  return (ord) => {
    const o = ord();
    model(T, rotY(yaw));
    raw(S.suitcase, o);
    box([0, 8.4, 0], [5, 7, 3], (l, qx, qy, qz, nv, up, spec) => clamp(sh(l, qx, qy, qz, nv, up, spec) + (abs(qx) % 2.5 < 0.5 && abs(qz) > 2.8 ? -0.08 : 0), 0.03, 0.98));
    raw(S.dark, o);
    for (const s of [-1, 1]) {
      ball([s * 3.4, 1, 2], 1, 0.3);
      capsule3([s * 2, 15.4, -1.6], [s * 2, 23, -1.6], 0.45, 0.5);
    }
    capsule3([-2.2, 23, -1.6], [2.2, 23, -1.6], 0.7, 0.4);
    model();
  };
}

export function buildStation(api) {
  HV = api.HV ?? api.H;
  const { P, W, H, top, add, M } = api;
  const S = stationMats(M);
  const edge = top + 56;
  const wd = api.outer ? stationWorldPlan(api, S, edge) : null;
  api.ground = stationGround(S, P, W, H, edge, wd);
  api.walkTop = edge + 2; // the tracks lie below the platform: pigeons stay on it
  // a world bake: the island and platform A beyond the tracks are ground too; only the two track
  // beds are not (bands of map y, a little wider on the train's side so nobody stands in its sweep)
  if (wd) {
    api.walkTop = null;
    api.gaps = [[wd.uTop - 3, wd.fTop + 1], [wd.fEdge - 8, edge + 2]];
  }
  // the train sprite's origin (see renderTrain): on the main track's near ground line
  api.trainY = top + 48;
  // track bed: the main track the train runs on and a second one up under the HUD
  const tx0 = wd ? api.X0 : 0;
  const tw = wd ? api.X1 - api.X0 : W;
  add(W / 2, edge - 16, track(S, tw, edge - 16, 8, tx0), { flat: true });
  add(W / 2, edge - 46, track(S, tw, edge - 46, 8, tx0), { flat: true });
  add(W / 2, edge - 3, lip(S, tw, edge, tx0), { flat: true });
  for (const x of [60, W - 60]) add(x, edge + 26, pillar(S, P, x, edge + 26, !!wd), { block: { x, y: edge + 24, rx: 9, ry: 6 } });
  add(W / 2, edge + 26, clock(S, P, W / 2, edge + 26));
  add(W - 16, H * 0.5, vending(S, P, W - 18, H * 0.5, -0.4), { block: { x: W - 16, y: H * 0.5 - 3, rx: 13, ry: 9 } });
  benchWithSitter(api, W / 2, H - 36, PI - 0.2, 'commuterB', { side: 1, toss: false }); // faces the platform
  benchWithSitter(api, 46, H * 0.74, -0.35, null);
  add(20, H * 0.62, bin(P, 20, H * 0.62));
  add(W - 34, edge + 42, suitcase(S, P, W - 34, edge + 42, 0.3));
  // decor the player can buy: a fountain in the forecourt that the bottom bench looks at; a
  // street clock on the left above the bin and the bench
  api.decorAt?.('smallfountain', W / 2, H * 0.68);
  api.decorAt?.('streetclock', W * 0.2, H * 0.45);
  // a luggage trolley left of the clock under the platform edge; a newsstand on the right under
  // the platform; a phone booth low on the right
  api.decorAt?.('luggagecart', W * 0.32, edge + 62);
  api.decorAt?.('newsstand', W * 0.74, H * 0.34);
  api.decorAt?.('phonebooth', W * 0.84, H * 0.8);
  // small decor: a timetable on the left under the platform, suitcases by the platform edge
  // right of the middle, a route map on the right between the vending machine and the booth,
  // a coffee cart at the bottom left
  api.decorAt?.('timetable', 26, H * 0.3);
  api.decorAt?.('suitcases', W * 0.6, edge + 58);
  api.decorAt?.('routemap', W - 22, H * 0.64);
  api.decorAt?.('coffeecart', W * 0.3, H - 44);
  api.people.push({ look: 'commuterA', pose: 'phone', toss: true, x: 34, y: edge + 44, sortY: edge + 44, dir: PI * 0.35 });
  api.people.push({ look: { ...PEOPLE.commuterB, top: '#7f62a8', hair: '#c9a06a' }, pose: 'stand', x: W - 46, y: edge + 40, sortY: edge + 40, dir: PI * 0.75 });
  api.after.push(() => {
    for (const x of [60, W - 60]) stampGlow(G(x + (x < W / 2 ? 11 : -11), edge + 26, 64), 11, [1, 0.72, 0.32], 0.32);
    // vending window and header glow cool white (front face, turned toward the left)
    stampGlow(G(W - 18 - 2.4 - 1.5, H * 0.5 + 3, 20), 14, [0.55, 0.85, 1], 0.42);
  });
  if (wd) stationWorld(api, S, wd, edge);
}

// ------------------------------------------------------------------------------- world
// Beyond the core: the tracks run the whole width; above them an island platform (its wall faces
// us) with commuters, benches and its own pillars, then a second track bed and platform A under
// the HUD; lattice girders join the pillar tops. The main platform runs on sideways and down with
// pillars, benches, vending machines, bins, suitcases, a newsstand, a departures board, stairs
// down to the underpass, and commuters (decor only on the far platforms: pigeons keep to ours).
function stationWorldPlan(api, S, edge) {
  const { W, HV, X0, X1, Y0, Y1, M } = api;
  const fEdge = edge - 78;
  const fTop = Math.round(-0.42 * HV);
  const chev = [];
  for (let k = -3; k <= 4; k++) if (k !== 0 && k !== 1) chev.push(W * 0.28 + k * 158.4);
  const grates = [];
  for (let k = -4; k <= 5; k++) grates.push(W * 0.4 + k * 72);
  return {
    X0, X1, Y0, Y1, fEdge, fTop, uTop: fTop - 78,
    chevrons: [W * 0.28, W * 0.72, ...chev].filter((x) => x > X0 + 12 && x < X1 - 12),
    grates: grates.filter((x) => (x < 0 || x > W) && x > X0 + 8 && x < X1 - 8).concat([W * 0.4, W * 0.6]),
    digits: [
      { n: 3, x: -300, y: 1.48 * HV },
      { n: 3, x: W + 250, y: 0.3 * HV },
      { n: 4, x: 50, y: fEdge - 46 },
      { n: 4, x: W + 160, y: fEdge - 46 },
      { n: 2, x: -150, y: fTop - 78 - 46 },
    ],
    stairs: [
      { x: -205, y: 0.8 * HV, w: 30, h: 17 },
      { x: W + 200, y: 1.2 * HV, w: 30, h: 17 },
    ],
    stairY0: Math.min(0.8 * HV, 1.2 * HV) - 20,
    stairY1: Math.max(0.8 * HV, 1.2 * HV) + 20,
    stair: M('120f18 1c1824 2a2532 3a3543 4d4754 625c68 7c7680 98918f', '0c0a10', 0.22, 0.06),
    wall: M('1f1c26 2c2834 3c3744 4f4955 655e68 7c757c 948c8e', '141219', 0.2, 0.06),
  };
}

// a lattice girder joining pillar tops, in short pieces (long boxes raster huge squares)
function girder(S, x0, x1, gy) {
  const paint = lit(0.26, 0.5, 0.14, 0.45, 10);
  return (ord) => {
    const o = ord();
    raw(S.ironG, o);
    const z = G(0, gy)[2];
    for (let x = x0; x < x1; x += 24) {
      const w = min(24, x1 - x);
      for (const h of [214.5, 225.5]) box([x + w / 2, h, z], [w / 2, 0.9, 1.6], paint);
      capsule3([x, 215, z], [x + w / 2, 225, z], 0.5, paint);
      capsule3([x + w / 2, 225, z], [x + w, 215, z], 0.5, paint);
    }
  };
}

// railings around a stair opening: posts and two rails on the left, right and far sides
function stairRail(S, st) {
  const paint = lit(0.26, 0.5, 0.14, 0.45, 10);
  return (ord) => {
    const o = ord();
    raw(S.ironG, o);
    const x0 = st.x - st.w - 1;
    const x1 = st.x + st.w + 1;
    const y0 = st.y - st.h - 1;
    const y1 = st.y + st.h + 1;
    const run = (ax, ay, bx, by, n) => {
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n;
        const y = ay + ((by - ay) * i) / n;
        capsule3(G(x, y, 0), G(x, y, 11), 0.55, paint);
        if (i < n) {
          const xn = ax + ((bx - ax) * (i + 1)) / n;
          const yn = ay + ((by - ay) * (i + 1)) / n;
          for (const h of [5.5, 11]) capsule3(G(x, y, h), G(xn, yn, h), h > 6 ? 0.6 : 0.4, paint);
        }
      }
    };
    run(x0, y1, x0, y0, 4);
    run(x0, y0, x1, y0, 6);
    run(x1, y0, x1, y1, 4);
  };
}

// departures board on two posts: a dark panel with amber rows
function departures(S, P, gx, gy) {
  const paint = lit(0.26, 0.5, 0.14, 0.45, 10);
  return (ord) => {
    const o = ord();
    raw(S.ironG, o);
    for (const s of [-1, 1]) {
      box(G(gx + s * 15, gy, 1.2), [2.2, 1.2, 2.2], paint);
      capsule3(G(gx + s * 15, gy, 1), G(gx + s * 15, gy, 42), 0.9, paint);
    }
    box(G(gx, gy, 49), [19, 8.4, 1.6], paint);
    const b = ord();
    raw(S.dark, b);
    const z = G(gx, gy)[2] + 1.7;
    box([gx, 49, z], [17.4, 7, 0.3], 0.18);
    raw(P.glass, b);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 14; i++) {
      if (hash2(i + r * 31, 5) < 0.28) continue;
      box([gx - 15 + i * 2.3 + (i > 4 ? 1.6 : 0), 54 - r * 3.2, z + 0.3], [0.7, 0.7, 0.15], 0.55 + (r === 0 ? 0.25 : 0));
    }
  };
}

const COMMUTERS = ['commuterA', 'commuterB', { ...PEOPLE.commuterA, top: '#5a6e4a' }, { ...PEOPLE.commuterB, top: '#3f5a8a', hair: '#2a2020' }, { ...PEOPLE.man, top: '#8f5f7a' }, { ...PEOPLE.gran, top: '#4f7f9e' }, 'man'];

function stationWorld(api, S, wd, edge) {
  const { P, W, HV, X0, X1, add } = api;
  const ok = (x, y) => api.inWorld(x, y, 24);
  const glows = [];
  const vglows = [];
  let nP = 0;
  let nL = 0;
  const look = () => COMMUTERS[nL++ % COMMUTERS.length];
  const tossNext = () => nP++ % 3 === 1;
  const fRow = Math.round((wd.fTop + wd.fEdge) / 2) - 10;
  const aRow = wd.uTop - 70;
  // pillars and girders: the main platform's row runs on; the island and platform A have their own
  const pil = (x, y) => {
    if (!api.inWorld(x, y, 8)) return;
    add(x, y, pillar(S, P, x, y, true), { block: { x, y: y - 2, rx: 9, ry: 6 } });
    glows.push([x + (x < W / 2 ? 11 : -11), y]);
  };
  for (const x of [-180, W + 180]) pil(x, edge + 26);
  for (const x of [-300, -60, W / 2, W + 60, W + 300]) pil(x, fRow);
  for (const x of [-180, 60, W - 60, W + 180]) pil(x, aRow);
  for (const y of [edge + 26, fRow, aRow]) add(W / 2, y, girder(S, X0, X1, y), { flat: true });
  for (const y of [wd.fEdge + 7, wd.uTop + 7]) add(W / 2, y, platformWall(wd.wall, X0, X1 - X0, y), { flat: true });
  // a second canopy row further down the main platform: its girder stands over the pigeons, so it
  // is a cut-out prop (drawn over whatever walks behind it); its pillar tops stay below the core
  const cRow = Math.max(HV + 200, Math.round(1.3 * HV));
  for (const x of [-300, -60, W / 2, W + 60, W + 300]) pil(x, cRow);
  if (api.inWorld(W / 2, cRow, 8)) add(W / 2, cRow, girder(S, X0, X1, cRow), { noBlock: true });
  // the island platform: lip and tactile strip on its far side, track bed and platform A beyond
  const tw = X1 - X0;
  add(W / 2, wd.fTop - 16, track(S, tw, wd.fTop - 16, 8, X0), { flat: true });
  add(W / 2, wd.fTop - 46, track(S, tw, wd.fTop - 46, 8, X0), { flat: true });
  add(W / 2, wd.fTop - 3, lip(S, tw, wd.fTop, X0), { flat: true });
  // decor people and benches over there (no tossing: they stand beyond the tracks)
  const deco = (x, y, opts = {}) => ok(x, y) && stander(api, x, y, look(), { toss: false, dir: PI / 2 + (hash2(nL, 3) - 0.5) * 1.2, ...opts });
  const decoBench = (x, y, who) => ok(x, y) && benchWithSitter(api, x, y, 0, who ? look() : null, { toss: false, side: hash2(x, 1) > 0.5 ? 1 : -1 });
  decoBench(-180, fRow + 20, true);
  decoBench(180, fRow + 20, false);
  decoBench(W + 180, fRow + 20, true);
  if (ok(-60 + 24, fRow + 4)) add(-60 + 24, fRow + 4, bin(P, -60 + 24, fRow + 4));
  deco(-250, wd.fEdge - 24, { pose: 'phone' });
  deco(110, wd.fEdge - 26, { look: { ...PEOPLE.kid, top: '#3f8f8a' }, scale: 0.85 });
  deco(W + 90, wd.fEdge - 20);
  deco(W + 250, wd.fEdge - 24, { pose: 'phone' });
  add(W + 120, wd.fEdge - 24, suitcase(S, P, W + 120, wd.fEdge - 24, -0.3));
  add(-140, aRow + 30, suitcase(S, P, -140, aRow + 30, 0.4));
  decoBench(W / 2, aRow + 24, false);
  deco(-100, wd.uTop - 30);
  deco(W + 40, wd.uTop - 34, { pose: 'phone' });
  // the main platform: benches turned toward the middle, vending machines, bins, suitcases,
  // stairs down, a newsstand, a departures board, a clock, lamps and commuters
  const bench = (x, y, sit = true) => ok(x, y) && benchToward(api, x, y, sit ? look() : null, { toss: sit && tossNext() });
  bench(-130, 0.42 * HV);
  bench(W + 120, 0.55 * HV);
  bench(-290, 1.02 * HV, false);
  bench(W + 280, 0.95 * HV);
  bench(W / 2 - 70, 1.3 * HV);
  bench(W / 2 + 90, 1.62 * HV, false);
  const vend = (x, y, yaw) => {
    if (!ok(x, y)) return;
    add(x, y, vending(S, P, x, y, yaw), { block: { x, y: y - 3, rx: 13, ry: 9 } });
    const c = cos(yaw);
    const sn = sin(yaw);
    vglows.push([x + c * -1.5 + sn * 6.05, y + (-sn * -1.5 + c * 6.05) / 2]);
  };
  vend(X0 + 20, 0.42 * HV, 0.4);
  vend(X1 - 20, 1.05 * HV, -0.4);
  vend(-60, 1.45 * HV, 0);
  for (const [x, f] of [[-160, 0.47], [W + 150, 0.6], [W + 300, 0.3], [-40, 1.35], [X0 + 30, 1.6]]) if (ok(x, f * HV)) add(x, f * HV, bin(P, x, f * HV));
  for (const st of wd.stairs) if (ok(st.x, st.y)) add(st.x, st.y + st.h + 1, stairRail(S, st), { block: { x: st.x, y: st.y, rx: st.w + 6, ry: st.h + 5 } });
  if (ok(W + 60, 1.48 * HV)) add(W + 60, 1.48 * HV, kiosk(P, W + 60, 1.48 * HV, { body: S.ironG, roofA: P.green, roofB: P.white }), { block: { x: W + 60, y: 1.48 * HV - 1, rx: 20, ry: 11 } });
  if (ok(-120, 0.3 * HV)) add(-120, 0.3 * HV, departures(S, P, -120, 0.3 * HV), { block: { x: -120, y: 0.3 * HV - 1, rx: 22, ry: 5 } });
  if (ok(W + 240, 1.55 * HV)) add(W + 240, 1.55 * HV, departures(S, P, W + 240, 1.55 * HV), { block: { x: W + 240, y: 1.55 * HV - 1, rx: 22, ry: 5 } });
  if (ok(-180, 1.22 * HV)) add(-180, 1.22 * HV, clock(S, P, -180, 1.22 * HV));
  for (const [x, f] of [[-300, 0.62], [W + 300, 0.72], [-120, 1.68], [W + 120, 1.25]]) {
    const y = f * HV;
    if (!ok(x, y)) continue;
    add(x, y, lamp(P, x, y));
    glows.push([x, y]);
  }
  const bag = (x, y, yaw) => ok(x, y) && add(x, y, suitcase(S, P, x, y, yaw));
  const stand = (x, y, opts = {}) => ok(x, y) && stander(api, x, y, look(), { toss: opts.toss ?? tossNext(), ...opts });
  bag(-70, 0.9 * HV, 0.3);
  stand(-84, 0.9 * HV + 4);
  bag(W + 72, 0.32 * HV, -0.5);
  stand(W + 86, 0.32 * HV + 2, { pose: 'phone' });
  bag(W / 2 + 30, 1.16 * HV, 0.2);
  stand(W / 2 + 44, 1.16 * HV + 4);
  stand(-240, 0.3 * HV);
  stand(W + 210, 1.35 * HV, { pose: 'phone' });
  stand(W + 130, edge + 50, { toss: false, dir: -PI / 2 });
  api.after.push(() => {
    for (const [x, y] of glows) stampGlow(G(x, y, 64), 11, [1, 0.72, 0.32], 0.32);
    for (const [x, y] of vglows) stampGlow(G(x, y, 20), 14, [0.55, 0.85, 1], 0.42);
  });
}

// ------------------------------------------------------------------------------- train
// The commuter car moving right. Sprite origin (0, 0) = game (xFront, top + 48): the leading
// end, on the near-side ground line used by the old walkers; the body runs back to x = -len.
// Its near face is 3 dots behind that line, its far face 13; wheels sit on the main track's
// rails (edge − 16 ± 4). frame 0..3 turns the wheels a quarter of a spoke step.
export function renderTrain(len = 150, frame = 0) {
  const x0 = -len - 10;
  const y0 = -74;
  const w = len + 66; // the shadow falls to the right and away
  const h = 84;
  shadowRes(512);
  beginView(x0, y0, w, h);
  resetMats();
  const mk = (r, o, d = 0.18, rim = 0.12) => mat(r.split(' ').map((c) => '#' + c), '#' + o, d, rim);
  const T = {
    roof: mk('2a2c33 3e414a 575b64 737780 92969d b1b4b8 cfd1d2', '1a1b20'),
    body: mk('13241f 1b382f 25503f 336a52 448668 5ba07e 7fbb98 abd5ba', '0c1713', 0.1),
    cream: mk('3a3530 5a544b 7f786b a59d8c c8c0ac e3dccb f6f1e4 fffcf3', '27231f', 0.1),
    glass: mk('121c2a 1a2b40 253f59 345776 4b7394 6d94b0 9db9cc d6e6ee', '0b111a', 0.2, 0.04),
    dark: mk('101015 19191f 24242c 30303a 404049 52525c', '08080b', 0.1, 0.08),
    steel: mk('15171e 242833 363c4a 4d5566 667081 8d97a6 b9c1cc e6ebf1', '0c0e13', 0.12, 0.2),
    lamp: mk('6e2319 b0411c e87826 ffb83b ffeb82 ffffd6', '381312', 0.08, 0.04),
    red: mk('2e0f1e 52162a 7d1f33 a82d3b cc4442 e8664d', '1f0a14', 0.14, 0.12),
    catcher: mat(['#000000', '#101010', '#202020'], '#000000', 0, 0),
  };
  const gyN = -3; // near face (game ground y, sprite-local)
  const gyF = -13; // far face
  const gyC = (gyN + gyF) / 2;
  const zc = G(0, gyC)[2];
  const hz = (gyN - gyF); // world half depth = 2 × half screen depth
  const xc = -len / 2;
  const sh = lit(0.3, 0.46, 0.14, 0.4, 10);
  const draw = (pass) => {
    // underframe and bogies
    raw(T.dark, 40);
    box([xc, 7.6, zc], [len / 2 - 4, 1.6, hz - 4], sh);
    for (const bxk of [-0.3, 0.3]) {
      const bx = xc + bxk * len;
      raw(T.dark, 41);
      box([bx, 5.4, zc], [11, 1.6, hz - 5], sh);
      for (const wxk of [-6.5, 6.5]) {
        for (const s of [-1, 1]) {
          const wz = G(0, gyC + s * 4)[2];
          raw(T.steel, 42);
          const wheelShade = (l, qx, qy, qz, nv, up, spec, wx, wy, wz2) => {
            // a bright spoke mark that turns with the frame
            const a = atan2(wy - 4.2, wx - (bx + wxk)) + (frame / 4) * (TAU / 6);
            const m = (((a / TAU) * 6) % 1 + 1) % 1;
            const r = hypot(wy - 4.2, wx - (bx + wxk));
            if (r > 3.3) return clamp(0.5 + 0.3 * l, 0.05, 0.98); // tyre rim
            if (r < 1) return 0.8; // hub
            return m < 0.35 ? 0.62 : 0.2;
          };
          frustum([bx + wxk, 4.2, wz - 1], [bx + wxk, 4.2, wz + 1], 4.2, 4.2, wheelShade);
        }
      }
    }
    // body: lower green, cream window band, green belt and roof
    raw(T.body, 43);
    skin3((qx, qy, qz, wx, wy) => {
      if (wy > 19 && wy < 33) return T.cream;
      if (wy > 15.5 && wy < 17) return T.cream;
      return -1;
    });
    box([xc + 1, 25, zc], [len / 2 - 1, 16, hz], (l, qx, qy, qz, nv, up, spec, wx, wy) => {
      // lighter toward the roof, a polished band just under the windows
      let s0 = 0.26 + 0.46 * l + 0.12 * max(0, up) + 0.3 * max(0, spec) ** 12 + (wy - 25) * 0.006;
      if (wy > 17.4 && wy < 18.6) s0 += 0.12;
      if (abs(wy - 15) < 0.5 || abs(wy - 33.4) < 0.5) s0 -= 0.12;
      return clamp(s0, 0.03, 0.98);
    });
    skin3(null);
    // roof: a long shallow dome with vents and a pantograph
    raw(T.roof, 44);
    // stepped roof: a wide eave and a narrower crown
    box([xc + 1, 41.8, zc], [len / 2 - 0.6, 0.8, hz + 0.6], lit(0.34, 0.44, 0.2, 0.4, 8));
    box([xc + 1, 43.4, zc], [len / 2 - 4, 0.8, hz - 2.4], lit(0.38, 0.42, 0.2, 0.4, 8));
    raw(T.dark, 44);
    for (const k of [-0.36, -0.12, 0.12]) box([xc + k * len, 45, zc], [6, 0.9, hz * 0.45], 0.4);
    raw(T.steel, 45);
    const px = xc + 0.28 * len;
    capsule3([px - 7, 44.2, zc], [px, 51, zc], 0.4, 0.6);
    capsule3([px + 7, 44.2, zc], [px, 51, zc], 0.4, 0.6);
    capsule3([px - 5, 51, zc - 4], [px - 5, 51, zc + 4], 0.4, 0.7);
    capsule3([px - 5, 51, zc], [px, 51, zc], 0.4, 0.6);
    // windows and doors on the near face (local face at z = zc + hz)
    const zf = zc + hz + 0.05;
    for (let wx = -len + 8, i = 0; wx < -30; wx += 22, i++) {
      const door = i % 3 === 1;
      if (door) {
        raw(T.body, 46 + i);
        box([wx + 7, 21, zf], [7.4, 15.4, 0.3], sh);
        raw(T.glass, 46 + i);
        for (const dx of [3.6, 10.4]) box([wx + dx, 28, zf + 0.2], [2.4, 4.6, 0.25], (l, qx, qy) => clamp(0.42 + 0.3 * l + (qy > 1.5 ? 0.24 : 0), 0.1, 0.98));
        raw(T.dark, 46 + i);
        box([wx + 7, 21, zf + 0.25], [0.25, 15, 0.2], 0.3);
      } else {
        raw(T.glass, 46 + i);
        box([wx + 7, 27, zf], [7, 5, 0.3], (l, qx, qy, qz, nv, up, spec, ww) => {
          // sky streak across the glass
          const st = (qx + qy * 1.2) % 6;
          return clamp(0.38 + 0.3 * l + (abs(st) < 1.1 ? 0.3 : 0) + (qy > 3.4 ? 0.14 : 0), 0.08, 0.98);
        });
      }
    }
    // cab: windscreen on the leading end and the near-side cab window, headlight, red tail
    raw(T.glass, 60);
    box([-0.05, 28, zc], [0.3, 6, hz - 2.4], (l, qx, qy, qz) => clamp(0.48 + 0.3 * l + (abs(qz - qy * 0.6) < 1 ? 0.3 : 0), 0.08, 0.98));
    box([-12, 27, zf], [6, 5, 0.3], (l, qx, qy) => clamp(0.4 + 0.3 * l + (qy > 3 ? 0.16 : 0), 0.08, 0.98));
    raw(T.lamp, 61);
    for (const s of [-1, 1]) ball([0.3, 12.6, zc + s * (hz - 3)], [0.6, 1.3, 1.3], (l) => clamp(0.7 + 0.3 * l, 0.5, 1));
    raw(T.red, 62);
    for (const s of [-1, 1]) ball([-len + 1.4, 12.6, zc + s * (hz - 3)], [0.6, 1, 1], 0.6);
    // destination board over the cab window: dark panel with amber dots
    raw(T.dark, 64);
    box([-12, 35.6, zf], [6.4, 1.6, 0.35], 0.22);
    raw(T.lamp, 64);
    for (let k = 0; k < 6; k++) box([-16.5 + k * 1.8, 35.6, zf + 0.3], [0.5, 0.6, 0.2], 0.62 + (k % 2) * 0.2);
    // underfloor equipment boxes between the bogies
    raw(T.dark, 65);
    for (const k of [-0.62, -0.38]) box([k * len, 7.2, zc], [9, 2.2, hz - 3], sh);
    // coupler and buffer at the tail
    raw(T.dark, 63);
    box([-len - 1.6, 8.4, zc], [1.6, 1.2, 2], 0.4);
  };
  shadow3(G(-len / 2, gyC, 20), len * 0.75, () => draw('shadow'));
  raw(T.catcher, 5);
  floor3(0, 0.5);
  draw('main');
  light3({ shade: 0.28, bias: 1.6 });
  finishSprite({ gap: 3 });
  const img = viewPixels(true);
  const { data } = img;
  for (let i = 0; i < w * h; i++) {
    if (g3[i] !== 2) continue;
    const j = i * 4;
    if (gSh[i] < 0.45) {
      data[j] = 40;
      data[j + 1] = 32;
      data[j + 2] = 52;
      data[j + 3] = 96;
    } else data[j + 3] = 0;
  }
  outerOutline(data);
  return { w, h, ox: x0, oy: y0, data };
}

