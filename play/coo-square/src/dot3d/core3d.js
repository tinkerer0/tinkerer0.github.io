// 3D SDF projection, shading, and rasterization helpers (adapted from black_dragon_360)
import { W, H, N, gMat, gSh, gOrd, gFl, F_RIM, F_EDGE, BAYER, curMat, curOrd, setSize2D } from './core.js';

export let gZ = new Float32Array(N);
// depth in float64 for world bakes: their eye is pushed far away (near-orthographic), where float32
// steps get coarse. One-screen views keep float32 (their look is tuned on it).
let Z64 = false;
export function depth64(on) {
  if (on === Z64) return;
  Z64 = on;
  gZ = on ? new Float64Array(N) : new Float32Array(N);
}
export let g3 = new Uint8Array(N);
let gP = new Uint8Array(N);
let gL = new Float32Array(N);
let gW = new Uint8Array(N);
// shadow map: its own square buffer (SM × SM) so shadows stay sharp on any view size
let SM = 1024, RW = W;
let sZ = new Float32Array(SM * SM);
export function shadowRes(n) { if (n !== SM) { SM = n; sZ = new Float32Array(n * n); } }
// a new shadow buffer even at the same size (the previous one stays with its shadow3 result)
export function shadowFresh(n) { SM = n; sZ = new Float32Array(n * n); }
// true while shadow3 is drawing the casters (depth only)
export const casting = () => DEPTH !== null;
// resize every buffer (2D and 3D); no-op when the size is unchanged
export function setSize(w, h) {
  if (!setSize2D(w, h)) return;
  gZ = Z64 ? new Float64Array(N) : new Float32Array(N); g3 = new Uint8Array(N); gP = new Uint8Array(N); gL = new Float32Array(N); gW = new Uint8Array(N); RW = W;
}

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u],
};
export const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, s], [0, -s, c]]; };
export const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, -s], [0, 1, 0], [s, 0, c]]; };
export const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, s, 0], [-s, c, 0], [0, 0, 1]]; };
const mv = (M, v) => [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];
export const mm = (A, B) => [mv(A, B[0]), mv(A, B[1]), mv(A, B[2])];
export const aim3 = (d) => frameY(d);
function frameY(d) {
  const y = v3.norm(d), t = Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0], x = v3.norm(v3.cross(t, y)), z = v3.cross(x, y);
  return [x, y, z];
}

let E = [0, 0, 10], Rv = [1, 0, 0], Uv = [0, 1, 0], Fv = [0, 0, -1], FL = 400, SX = W / 2, SY = H / 2, Lw = [0, 1, 0];
let MR = I3, MT = [0, 0, 0], MS = 1;
let CUT = null;
let CAPM = null, CAPS = null, CAPP = 0;
let DEPTH = null, LC = null;
let SKIN = null, EDGE = 1;
const cNX = new Float64Array(8), cNY = new Float64Array(8), cNZ = new Float64Array(8), cD = new Float64Array(8), cL = new Float64Array(8);
let KX0 = 0, KY0 = 0, KX1 = W, KY1 = H;
const NEAR = 0.05;

export function getCamState() { return { E, Rv, Uv, Fv, FL, SX, SY, Lw }; }

export function cam3({ eye, at, up = [0, 1, 0], fov = 40, sx = W / 2, sy = H / 2, light = [-0.6, 0.8, 0.45], lightWorld = null }) {
  E = eye; Fv = v3.norm(v3.sub(at, eye)); Rv = v3.norm(v3.cross(Fv, up)); Uv = v3.cross(Rv, Fv);
  FL = H / 2 / Math.tan((fov * Math.PI) / 360); SX = sx; SY = sy;
  Lw = lightWorld ? v3.norm(lightWorld)
    : v3.norm([Rv[0] * light[0] + Uv[0] * light[1] - Fv[0] * light[2], Rv[1] * light[0] + Uv[1] * light[1] - Fv[1] * light[2], Rv[2] * light[0] + Uv[2] * light[1] - Fv[2] * light[2]]);
}
export function begin3D(o) {
  cam3(o);
  gZ.fill(Infinity); g3.fill(0); gP.fill(0); gW.fill(0);
  MR = I3; MT = [0, 0, 0]; MS = 1; CUT = null; CAPM = null; CAPS = null; CAPP = 0; SKIN = null; EDGE = 1; DEPTH = null; LC = null; RW = W;
  const clip = o.clip;
  [KX0, KY0, KX1, KY1] = clip ? [Math.max(0, clip[0]), Math.max(0, clip[1]), Math.min(W, clip[2]), Math.min(H, clip[3])] : [0, 0, W, H];
}
// LIFT raises everything drawn by h (a piece standing on a sky island at height h): model()
// transforms and plain primitives alike. setLift(0) ends it. Off (null) by default.
// setLift(h, S, c) also scales everything by S about the ground point c (a piece drawn bigger
// than its own size): p → S·p + (c·(1 − S) + [0, h, 0]). S = 1 is the plain lift.
let LIFT = null, XS = 1, XT = null;
export function setLift(h = 0, S = 1, c = null) {
  LIFT = h ? h : null;
  XS = S;
  XT = S !== 1 && c ? [c[0] * (1 - S), (h || 0) + c[1] * (1 - S), c[2] * (1 - S)] : null;
  MT = XT ? XT.slice() : LIFT ? [0, LIFT, 0] : [0, 0, 0]; MR = I3; MS = XT ? S : 1;
}
export const liftNow = () => LIFT || 0;
export const xformNow = () => (XT ? { S: XS, T: XT } : null);
export function model(T = [0, 0, 0], R = I3, S = 1) {
  if (XT) { MT = [XS * T[0] + XT[0], XS * T[1] + XT[1], XS * T[2] + XT[2]]; MR = R; MS = S * XS; return; }
  MT = LIFT ? [T[0], T[1] + LIFT, T[2]] : T; MR = R; MS = S;
}
export const toWorld = (p) => v3.add(mv(MR, v3.mul(p, MS)), MT);
export function cut3(planes = null, mat = null, shade = 0.6) { CUT = planes ? { planes: planes.map(([p, n]) => ({ p, n: v3.norm(n) })), mat, shade } : null; }
export function cap3(mat = null, shade = null, pri = 0) { CAPM = mat; CAPS = shade; CAPP = pri; }
export function skin3(f = null) { SKIN = f; }
export function edge3(on = true) { EDGE = on ? 1 : 2; }
export const dir3 = (d) => { const x = v3.dot(d, Rv), y = -v3.dot(d, Uv), l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
export function proj3(p) {
  const d = v3.sub(p, E), z = v3.dot(d, Fv);
  if (z <= NEAR) return null;
  return [Math.round(SX + (FL * v3.dot(d, Rv)) / z), Math.round(SY - (FL * v3.dot(d, Uv)) / z), z];
}
export function proj3f(p) {
  const d = v3.sub(p, E), z = v3.dot(d, Fv);
  if (z <= NEAR) return null;
  return [SX + (FL * v3.dot(d, Rv)) / z, SY - (FL * v3.dot(d, Uv)) / z, z];
}
export const px3 = (r, z) => (FL * r) / z;

let T0 = 0, T1 = 0, NX = 0, NY = 0, NZ = 0;
// corners: points that hold the shape (a box's eight corners); when given and all in front of
// the eye, the dots tested shrink to their projected box (same result, less work)
function raster(c, B, R, hit, s, corners = null) {
  const ec = v3.sub(c, E), zc = v3.dot(ec, Fv);
  if (zc + R <= NEAR) return;
  let x0 = KX0, x1 = KX1, y0 = KY0, y1 = KY1;
  if (zc - R > NEAR) {
    const k = FL / (zc - R), cxs = SX + (FL * v3.dot(ec, Rv)) / zc, cys = SY - (FL * v3.dot(ec, Uv)) / zc, rr = R * k * 1.08 + 2;
    x0 = Math.max(KX0, Math.floor(cxs - rr)); x1 = Math.min(KX1, Math.ceil(cxs + rr)); y0 = Math.max(KY0, Math.floor(cys - rr)); y1 = Math.min(KY1, Math.ceil(cys + rr));
    if (corners) {
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const p of corners) {
        const d0 = p[0] - E[0], d1 = p[1] - E[1], d2 = p[2] - E[2], z = d0 * Fv[0] + d1 * Fv[1] + d2 * Fv[2];
        const xs = SX + (FL * (d0 * Rv[0] + d1 * Rv[1] + d2 * Rv[2])) / z, ys = SY - (FL * (d0 * Uv[0] + d1 * Uv[1] + d2 * Uv[2])) / z;
        if (xs < a0) a0 = xs; if (xs > a1) a1 = xs; if (ys < b0) b0 = ys; if (ys > b1) b1 = ys;
      }
      x0 = Math.max(x0, Math.floor(a0) - 1); x1 = Math.min(x1, Math.ceil(a1) + 1); y0 = Math.max(y0, Math.floor(b0) - 1); y1 = Math.min(y1, Math.ceil(b1) + 1);
    }
  }
  if (x0 >= x1 || y0 >= y1) return;
  const [b0, b1, b2] = B, oc = v3.sub(E, c);
  const ox = v3.dot(b0, oc), oy = v3.dot(b1, oc), oz = v3.dot(b2, oc);
  const fx = v3.dot(b0, Fv) * FL, fy = v3.dot(b1, Fv) * FL, fz = v3.dot(b2, Fv) * FL;
  const rx = v3.dot(b0, Rv), ry = v3.dot(b1, Rv), rz = v3.dot(b2, Rv), ux = v3.dot(b0, Uv), uy = v3.dot(b1, Uv), uz = v3.dot(b2, Uv);
  const lx = v3.dot(b0, Lw), ly = v3.dot(b1, Lw), lz = v3.dot(b2, Lw);
  const nc = CUT ? CUT.planes.length : 0;
  for (let k = 0; k < nc; k++) { const { p, n } = CUT.planes[k]; cNX[k] = v3.dot(b0, n); cNY[k] = v3.dot(b1, n); cNZ[k] = v3.dot(b2, n); cD[k] = v3.dot(n, v3.sub(p, c)); cL[k] = v3.dot(n, Lw); }
  const m = curMat(), ord = curOrd(), num = typeof s === 'number', base = num ? s : 0.52, cm = CAPM ?? (CUT && CUT.mat) ?? m, cs = CAPS ?? (CUT && CUT.shade), skin = SKIN, eg = EDGE, pri = CAPP;
  for (let y = y0; y < y1; y++) {
    const ay = y + 0.5 - SY;
    for (let x = x0; x < x1; x++) {
      const ax = x + 0.5 - SX, dx = fx + ax * rx - ay * ux, dy = fy + ax * ry - ay * uy, dz = fz + ax * rz - ay * uz;
      if (!hit(ox, oy, oz, dx, dy, dz)) continue;
      let t = T0, cap = -1;
      if (nc) {
        let w0 = -Infinity, w1 = Infinity, kx = -1;
        for (let k = 0; k < nc; k++) {
          const nd = cNX[k] * dx + cNY[k] * dy + cNZ[k] * dz, no = cNX[k] * ox + cNY[k] * oy + cNZ[k] * oz;
          if (nd > 1e-9) { const tp = (cD[k] - no) / nd; if (tp > w0) w0 = tp; }
          else if (nd < -1e-9) { const tp = (cD[k] - no) / nd; if (tp < w1) { w1 = tp; kx = k; } }
          else if (no <= cD[k]) { w0 = Infinity; break; }
        }
        if (w0 < w1 && T0 >= w0 && T0 < w1) {
          if (w1 >= T1) continue;
          t = w1; cap = kx;
        }
      }
      if (t <= NEAR / FL) continue;
      const z = t * FL, i = y * RW + x;
      if (DEPTH) { if (z < DEPTH[i]) DEPTH[i] = z; continue; }
      if (cap >= 0) { const dzc = z - gZ[i]; if (dzc > 2e-3 || (dzc > -2e-3 && gP[i] > pri)) continue; }
      else if (z >= gZ[i]) continue;
      const qx = ox + dx * t, qy = oy + dy * t, qz = oz + dz * t;
      const wx = c[0] + b0[0] * qx + b1[0] * qy + b2[0] * qz;
      const wy = c[1] + b0[1] * qx + b1[1] * qy + b2[1] * qz;
      const wz = c[2] + b0[2] * qx + b1[2] * qy + b2[2] * qz;
      let sh, mat = m, l = 1;
      if (cap >= 0) {
        mat = cm;
        sh = typeof cs === 'number' ? cs + 0.2 * cL[cap] : cs(wx, wy, wz, cap);
      } else {
        const nl = Math.hypot(NX, NY, NZ) || 1;
        l = (NX * lx + NY * ly + NZ * lz) / nl;
        if (num) sh = base + 0.42 * l;
        else {
          const dl = Math.hypot(dx, dy, dz), nv = -(NX * dx + NY * dy + NZ * dz) / (nl * dl), lv = -(lx * dx + ly * dy + lz * dz) / dl;
          sh = s(l, qx, qy, qz, nv, (NX * b0[1] + NY * b1[1] + NZ * b2[1]) / nl, (l + nv) / Math.sqrt(Math.max(1e-6, 2 + 2 * lv)), wx, wy, wz);
        }
        if (skin) { const mk = skin(qx, qy, qz, wx, wy, wz); if (mk !== undefined && mk >= 0) mat = mk; }
      }
      gZ[i] = z; g3[i] = eg; gMat[i] = mat; gSh[i] = sh; gOrd[i] = ord; gFl[i] = eg === 1 ? F_RIM : 0;
      gP[i] = cap >= 0 ? pri + 1 : 0; gL[i] = l; gW[i] = cap >= 0 ? 0 : 1;
    }
  }
}

export function ball(c, r, s = 0.52, R = I3) {
  const rad = typeof r === 'number' ? [r, r, r] : r, a = rad[0] * MS, b = rad[1] * MS, d = rad[2] * MS;
  raster(toWorld(c), mm(MR, R), Math.max(a, b, d), (ox, oy, oz, dx, dy, dz) => {
    const px = ox / a, py = oy / b, pz = oz / d, qx = dx / a, qy = dy / b, qz = dz / d;
    const A = qx * qx + qy * qy + qz * qz, Bq = px * qx + py * qy + pz * qz, C = px * px + py * py + pz * pz - 1, D = Bq * Bq - A * C;
    if (D < 0) return false;
    const sq = Math.sqrt(D);
    T0 = (-Bq - sq) / A; T1 = (-Bq + sq) / A;
    NX = (ox + dx * T0) / (a * a); NY = (oy + dy * T0) / (b * b); NZ = (oz + dz * T0) / (d * d);
    return true;
  }, s);
}

export function capsule3(p0, p1, r, s = 0.52) {
  const A = toWorld(p0), Bw = toWorld(p1), h = v3.len(v3.sub(Bw, A)) / 2, rr = r * MS;
  raster(v3.lerp(A, Bw, 0.5), frameY(v3.sub(Bw, A)), h + rr, (ox, oy, oz, dx, dy, dz) => {
    let t0 = Infinity, t1 = -Infinity;
    const a = dx * dx + dz * dz, bq = ox * dx + oz * dz, cc = ox * ox + oz * oz - rr * rr;
    if (a > 1e-12) {
      const D = bq * bq - a * cc;
      if (D >= 0) {
        const sq = Math.sqrt(D); let ta = (-bq - sq) / a, tb = (-bq + sq) / a;
        if (Math.abs(dy) > 1e-12) { const s0 = (-h - oy) / dy, s1 = (h - oy) / dy; ta = Math.max(ta, Math.min(s0, s1)); tb = Math.min(tb, Math.max(s0, s1)); } else if (Math.abs(oy) > h) ta = Infinity;
        if (ta <= tb) { t0 = ta; t1 = tb; }
      }
    } else if (cc <= 0 && Math.abs(dy) > 1e-12) { const s0 = (-h - oy) / dy, s1 = (h - oy) / dy; t0 = Math.min(s0, s1); t1 = Math.max(s0, s1); }
    for (const e of [-h, h]) {
      const py = oy - e, A2 = a + dy * dy, B2 = bq + py * dy, C2 = ox * ox + py * py + oz * oz - rr * rr, D = B2 * B2 - A2 * C2;
      if (D >= 0) { const sq = Math.sqrt(D); t0 = Math.min(t0, (-B2 - sq) / A2); t1 = Math.max(t1, (-B2 + sq) / A2); }
    }
    if (t0 > t1) return false;
    T0 = t0; T1 = t1;
    const qy = oy + dy * t0, ey = qy < -h ? -h : qy > h ? h : qy;
    NX = ox + dx * t0; NY = qy - ey; NZ = oz + dz * t0;
    return true;
  }, s);
}

export function frustum(p0, p1, r0, r1 = r0, s = 0.52) {
  const A = toWorld(p0), Bw = toWorld(p1), h = v3.len(v3.sub(Bw, A)) / 2, a0 = r0 * MS, a1 = r1 * MS, m = (a0 + a1) / 2, k = (a1 - a0) / (2 * h || 1);
  raster(v3.lerp(A, Bw, 0.5), frameY(v3.sub(Bw, A)), Math.hypot(h, Math.max(a0, a1)), (ox, oy, oz, dx, dy, dz) => {
    let lo = -Infinity, hi = Infinity, side = true;
    if (Math.abs(dy) > 1e-12) { const s0 = (-h - oy) / dy, s1 = (h - oy) / dy; lo = Math.min(s0, s1); hi = Math.max(s0, s1); } else if (Math.abs(oy) > h) return false;
    const ro = m + k * oy, a = dx * dx + dz * dz - k * k * dy * dy, bq = ox * dx + oz * dz - k * ro * dy, cc = ox * ox + oz * oz - ro * ro;
    let ta, tb;
    if (Math.abs(a) < 1e-12) { if (Math.abs(bq) < 1e-12) { if (cc > 0) return false; ta = -Infinity; tb = Infinity; } else { const t = -cc / (2 * bq); if (bq > 0) { ta = -Infinity; tb = t; } else { ta = t; tb = Infinity; } } }
    else {
      const D = bq * bq - a * cc;
      if (D < 0) { if (a > 0) return false; ta = -Infinity; tb = Infinity; }
      else { const sq = Math.sqrt(D), u0 = (-bq - sq) / a, u1 = (-bq + sq) / a, t0 = Math.min(u0, u1), t1 = Math.max(u0, u1);
        if (a > 0) { ta = t0; tb = t1; }
        else { const mid = (Math.max(lo, -1e9) + Math.min(hi, 1e9)) / 2; if (mid <= t0) { ta = -Infinity; tb = t0; } else if (mid >= t1) { ta = t1; tb = Infinity; } else return false; } }
    }
    if (ta > lo) lo = ta; else side = false;
    if (tb < hi) hi = tb;
    if (lo > hi || !isFinite(lo)) return false;
    T0 = lo; T1 = hi;
    if (side) { const qy = oy + dy * lo; NX = ox + dx * lo; NZ = oz + dz * lo; NY = -k * (m + k * qy); }
    else { NX = 0; NZ = 0; NY = dy > 0 ? -1 : 1; }
    return true;
  }, s);
}

// bound: radius of a sphere around c that holds the shape (unscaled), when the caller knows one;
// it only narrows the dots tested, the result is the same
export function convex(c, planes, s = 0.52, R = I3, bound = 0, half = null) {
  const P = planes.map(([nx, ny, nz, d]) => { const l = Math.hypot(nx, ny, nz); return [nx / l, ny / l, nz / l, (d * MS) / l]; });
  let rad = 0; for (const p of P) rad = Math.max(rad, Math.abs(p[3]));
  const cw = toWorld(c), BR = mm(MR, R);
  let corners = null;
  if (half) {
    // the box's corners in world space (a hair outside, for rounding)
    corners = [];
    const hx = half[0] * MS * 1.001 + 0.01, hy = half[1] * MS * 1.001 + 0.01, hz = half[2] * MS * 1.001 + 0.01;
    for (const sx of [-hx, hx]) for (const sy of [-hy, hy]) for (const sz of [-hz, hz]) corners.push([cw[0] + BR[0][0] * sx + BR[1][0] * sy + BR[2][0] * sz, cw[1] + BR[0][1] * sx + BR[1][1] * sy + BR[2][1] * sz, cw[2] + BR[0][2] * sx + BR[1][2] * sy + BR[2][2] * sz]);
  }
  raster(cw, BR, bound > 0 ? Math.min(bound * MS * 1.001 + 0.01, rad * 2.2) : rad * 2.2, (ox, oy, oz, dx, dy, dz) => {
    let lo = -Infinity, hi = Infinity, k = -1;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], nd = p[0] * dx + p[1] * dy + p[2] * dz, no = p[0] * ox + p[1] * oy + p[2] * oz;
      if (Math.abs(nd) < 1e-12) { if (no > p[3]) return false; continue; }
      const t = (p[3] - no) / nd;
      if (nd < 0) { if (t > lo) { lo = t; k = i; } } else if (t < hi) hi = t;
      if (lo > hi) return false;
    }
    if (k < 0) return false;
    T0 = lo; T1 = hi; NX = P[k][0]; NY = P[k][1]; NZ = P[k][2];
    return true;
  }, s, corners);
}
export const box = (c, h, s = 0.52, R = I3) => convex(c, [[1, 0, 0, h[0]], [-1, 0, 0, h[0]], [0, 1, 0, h[1]], [0, -1, 0, h[1]], [0, 0, 1, h[2]], [0, 0, -1, h[2]]], s, R, Math.hypot(h[0], h[1], h[2]), h);
export function limb(p0, p1, r0, r1 = r0, s = 0.52) { frustum(p0, p1, r0, r1, s); ball(p0, r0, s); ball(p1, r1, s); }

// Gable roof prism along X or Z axis
export function roofPrism(c, hx, hy, hz, alongZ = true, s = 0.52, R = I3) {
  const planes = alongZ
    ? [
        [0, -1, 0, hy],
        [0, 0, 1, hz],
        [0, 0, -1, hz],
        [2 * hy, hx, 0, hy * hx],
        [-2 * hy, hx, 0, hy * hx],
      ]
    : [
        [0, -1, 0, hy],
        [1, 0, 0, hx],
        [-1, 0, 0, hx],
        [0, hz, 2 * hy, hy * hz],
        [0, hz, -2 * hy, hy * hz],
      ];
  // Scale plane d correctly because convex normalizes [nx, ny, nz]
  // For [2*hy, hx, 0], at (0, hy, 0) dot = hx*hy; at (hx, -hy, 0) dot = 2*hy*hx - hx*hy = hx*hy. Exact!
  convex(c, planes, s, R);
}

// Pyramid / spire (4-sided or 8-sided)
export function pyramid(c, rx, hy, rz, sides = 4, s = 0.52, R = I3) {
  const planes = [[0, -1, 0, hy]];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const cx = Math.cos(a), sz = Math.sin(a);
    // Point on base at angle a: (rx*cx, -hy, rz*sz), apex: (0, hy, 0)
    // Normal perpendicular to slope: (2*hy*cx/rx, 1, 2*hy*sz/rz)
    const nx = (2 * hy * cx) / rx, ny = 1, nz = (2 * hy * sz) / rz;
    planes.push([nx, ny, nz, hy]);
  }
  convex(c, planes, s, R);
}

// receive = false: the floor takes no cast shadows (a sky plane far below)
export function floor3(y0, s, receive = true) {
  if (DEPTH) return;
  const m = curMat(), ord = curOrd();
  for (let y = KY0; y < KY1; y++) {
    const ay = y + 0.5 - SY;
    for (let x = KX0; x < KX1; x++) {
      const ax = x + 0.5 - SX, dy = Fv[1] * FL + ax * Rv[1] - ay * Uv[1];
      if (Math.abs(dy) < 1e-9) continue;
      const t = (y0 - E[1]) / dy;
      if (t <= 0) continue;
      const z = t * FL, i = y * RW + x;
      if (z >= gZ[i]) continue;
      const wx = E[0] + (Fv[0] * FL + ax * Rv[0] - ay * Uv[0]) * t, wz = E[2] + (Fv[2] * FL + ax * Rv[2] - ay * Uv[2]) * t;
      let fm = m;
      if (SKIN) { const mk = SKIN(wx, 0, wz, wx, 0, wz); if (mk !== undefined && mk >= 0) fm = mk; }
      gZ[i] = z; g3[i] = 2; gMat[i] = fm; gSh[i] = typeof s === 'number' ? s : s(wx, wz, z, fm); gOrd[i] = ord; gFl[i] = 0; gP[i] = 0; gL[i] = 1; gW[i] = receive ? 1 : 0;
    }
  }
}

// the whole 3D buffer state (depth, coverage, material, shade, ord, flags, lighting): a bake keeps
// what does not change between bakes (sky islands) and restores it instead of drawing it again
export function snap3() {
  return { gZ: gZ.slice(), g3: g3.slice(), gP: gP.slice(), gL: gL.slice(), gW: gW.slice(), gMat: gMat.slice(), gSh: gSh.slice(), gOrd: gOrd.slice(), gFl: gFl.slice() };
}
export function restore3(s) {
  gZ.set(s.gZ); g3.set(s.g3); gP.set(s.gP); gL.set(s.gL); gW.set(s.gW); gMat.set(s.gMat); gSh.set(s.gSh); gOrd.set(s.gOrd); gFl.set(s.gFl);
}

export function card3(c, u, v, mask, s = 0.55) {
  const C0 = toWorld(c), U = mv(MR, v3.mul(u, MS)), V = mv(MR, v3.mul(v, MS)), n = v3.norm(v3.cross(U, V)), uu = v3.dot(U, U), vv = v3.dot(V, V);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < 4; k++) {
    const sa = k === 0 || k === 3 ? -1 : 1, sb = k < 2 ? -1 : 1, q = [C0[0] + sa * U[0] + sb * V[0] - E[0], C0[1] + sa * U[1] + sb * V[1] - E[1], C0[2] + sa * U[2] + sb * V[2] - E[2]], z = v3.dot(q, Fv);
    if (z <= NEAR) { x0 = KX0; x1 = KX1; y0 = KY0; y1 = KY1; break; }
    const xs = SX + (FL * v3.dot(q, Rv)) / z, ys = SY - (FL * v3.dot(q, Uv)) / z;
    if (xs < x0) x0 = xs; if (xs > x1) x1 = xs; if (ys < y0) y0 = ys; if (ys > y1) y1 = ys;
  }
  x0 = Math.max(KX0, Math.floor(x0)); x1 = Math.min(KX1, Math.ceil(x1) + 1); y0 = Math.max(KY0, Math.floor(y0)); y1 = Math.min(KY1, Math.ceil(y1) + 1);
  if (x0 >= x1 || y0 >= y1) return;
  const ec = v3.sub(C0, E), nE = v3.dot(n, ec), nF = v3.dot(n, Fv) * FL, nR = v3.dot(n, Rv), nU = v3.dot(n, Uv);
  const uF = v3.dot(U, Fv) * FL, uR = v3.dot(U, Rv), uU = v3.dot(U, Uv), uE = v3.dot(U, ec), vF = v3.dot(V, Fv) * FL, vR = v3.dot(V, Rv), vU = v3.dot(V, Uv), vE = v3.dot(V, ec);
  const ln = v3.dot(n, Lw), m = curMat(), ord = curOrd(), num = typeof s === 'number', skin = SKIN, eg = EDGE;
  for (let y = y0; y < y1; y++) {
    const ay = y + 0.5 - SY;
    for (let x = x0; x < x1; x++) {
      const ax = x + 0.5 - SX, nd = nF + ax * nR - ay * nU;
      if (nd > -1e-9 && nd < 1e-9) continue;
      const t = nE / nd;
      if (t <= NEAR / FL) continue;
      const z = t * FL, i = y * RW + x;
      if (DEPTH ? z >= DEPTH[i] : z >= gZ[i]) continue;
      const a = (t * (uF + ax * uR - ay * uU) - uE) / uu;
      if (a < -1 || a > 1) continue;
      const b = (t * (vF + ax * vR - ay * vU) - vE) / vv;
      if (b < -1 || b > 1 || !mask(a, b)) continue;
      if (DEPTH) { DEPTH[i] = z; continue; }
      const l = nd < 0 ? ln : -ln;
      let mat = m;
      if (skin) { const mk = skin(a, b, 0); if (mk !== undefined && mk >= 0) mat = mk; }
      gZ[i] = z; g3[i] = eg; gMat[i] = mat; gSh[i] = num ? s + 0.3 * Math.abs(l) : s(l, a, b); gOrd[i] = ord; gFl[i] = eg === 1 ? F_RIM : 0;
      gP[i] = 0; gL[i] = Math.max(l, 0.5); gW[i] = 1;
    }
  }
}

export const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h <= 0 ? (a < b ? a : b) : (a < b ? a : b) - (h * h) / (4 * k); };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sdEll = (x, y, z, a, b, c) => { const k0 = Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), k1 = Math.sqrt((x / (a * a)) ** 2 + (y / (b * b)) ** 2 + (z / (c * c)) ** 2); return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; };
export const sdTorus = (x, y, z, R, r) => Math.hypot(Math.hypot(x, z) - R, y) - r;
export const sdBox = (x, y, z, bx, by, bz) => {
  const qx = Math.abs(x) - bx, qy = Math.abs(y) - by, qz = Math.abs(z) - bz;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
};
export const sdSeg = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const ex = bx - ax, ey = by - ay, ez = bz - az, px = x - ax, py = y - ay, pz = z - az, h = Math.max(0, Math.min(1, (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)));
  return Math.hypot(px - ex * h, py - ey * h, pz - ez * h) - (ra + (rb - ra) * h);
};

export function blob3(bc, br, dist, s = 0.52, { steps = 64, ao = 0.3 } = {}) {
  // under setLift's scale (a piece drawn bigger): march in the scaled frame, the field and the
  // painters in the piece's own. (A model() scale alone is not applied to fields, as before.)
  let skinS = SKIN;
  if (XT && XS !== 1) {
    const S = XS, d0 = dist, s0 = s, k0 = SKIN;
    dist = (x, y, z) => S * d0(x / S, y / S, z / S);
    bc = [bc[0] * S, bc[1] * S, bc[2] * S];
    br *= S;
    if (typeof s0 === 'function') s = (l, px, py, pz, ...r) => s0(l, px / S, py / S, pz / S, ...r);
    if (k0) skinS = (px, py, pz, ...r) => k0(px / S, py / S, pz / S, ...r);
  }
  const c = v3.add(mv(MR, bc), MT), ec = v3.sub(c, E), zc = v3.dot(ec, Fv);
  if (zc + br <= NEAR) return;
  let x0 = KX0, x1 = KX1, y0 = KY0, y1 = KY1;
  if (zc - br > NEAR) {
    const k = FL / (zc - br), cxs = SX + (FL * v3.dot(ec, Rv)) / zc, cys = SY - (FL * v3.dot(ec, Uv)) / zc, rr = br * k * 1.08 + 2;
    x0 = Math.max(KX0, Math.floor(cxs - rr)); x1 = Math.min(KX1, Math.ceil(cxs + rr)); y0 = Math.max(KY0, Math.floor(cys - rr)); y1 = Math.min(KY1, Math.ceil(cys + rr));
  }
  if (x0 >= x1 || y0 >= y1) return;
  const [b0, b1, b2] = MR, oc = v3.sub(E, MT);
  const ox = v3.dot(b0, oc), oy = v3.dot(b1, oc), oz = v3.dot(b2, oc);
  const fx = v3.dot(b0, Fv) * FL, fy = v3.dot(b1, Fv) * FL, fz = v3.dot(b2, Fv) * FL;
  const rx = v3.dot(b0, Rv), ry = v3.dot(b1, Rv), rz = v3.dot(b2, Rv), ux = v3.dot(b0, Uv), uy = v3.dot(b1, Uv), uz = v3.dot(b2, Uv);
  const lx = v3.dot(b0, Lw), ly = v3.dot(b1, Lw), lz = v3.dot(b2, Lw);
  const nc = CUT && !DEPTH ? CUT.planes.length : 0;
  for (let k = 0; k < nc; k++) { const { p, n } = CUT.planes[k]; cNX[k] = v3.dot(b0, n); cNY[k] = v3.dot(b1, n); cNZ[k] = v3.dot(b2, n); cD[k] = v3.dot(n, v3.sub(p, MT)); cL[k] = v3.dot(n, Lw); }
  const m = curMat(), ord = curOrd(), num = typeof s === 'number', base = num ? s : 0.52, cm = CAPM ?? (CUT && CUT.mat) ?? m, cs = CAPS ?? (CUT && CUT.shade), skin = skinS, eg = EDGE, pri = CAPP;
  const qx0 = ox - bc[0], qy0 = oy - bc[1], qz0 = oz - bc[2], cc = qx0 * qx0 + qy0 * qy0 + qz0 * qz0 - br * br;
  for (let y = y0; y < y1; y++) {
    const ay = y + 0.5 - SY;
    for (let x = x0; x < x1; x++) {
      const ax = x + 0.5 - SX;
      let dx = fx + ax * rx - ay * ux, dy = fy + ax * ry - ay * uy, dz = fz + ax * rz - ay * uz;
      const dl = Math.hypot(dx, dy, dz), zk = FL / dl;
      dx /= dl; dy /= dl; dz /= dl;
      const bq = qx0 * dx + qy0 * dy + qz0 * dz, disc = bq * bq - cc;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc), tB = -bq + sq;
      if (tB <= 0) continue;
      let t = Math.max(-bq - sq, NEAR);
      const i = y * RW + x, zLim = DEPTH ? DEPTH[i] : gZ[i] + 2e-3;
      if (t * zk >= zLim) continue;
      let hitK = -2, px = 0, py = 0, pz = 0;
      for (let k = 0; k < steps; k++) {
        px = ox + dx * t; py = oy + dy * t; pz = oz + dz * t;
        let d = dist(px, py, pz), kc = -1;
        if (nc) {
          let mh = Infinity;
          for (let j = 0; j < nc; j++) { const h = cNX[j] * px + cNY[j] * py + cNZ[j] * pz - cD[j]; if (h < mh) { mh = h; kc = j; } }
          if (mh > d) d = mh; else kc = -1;
        }
        if (d < (0.25 * t) / FL + 0.003) { hitK = kc; break; } // a quarter dot at this depth
        t += d;
        if (t > tB || t * zk >= zLim) break;
      }
      if (hitK === -2) continue;
      if (hitK >= 0) {
        const nd = cNX[hitK] * dx + cNY[hitK] * dy + cNZ[hitK] * dz;
        if (nd > -1e-9 && nd < 1e-9) continue;
        t = (cD[hitK] - (cNX[hitK] * ox + cNY[hitK] * oy + cNZ[hitK] * oz)) / nd;
        px = ox + dx * t; py = oy + dy * t; pz = oz + dz * t;
      }
      const z = t * zk;
      if (DEPTH) { if (z < DEPTH[i]) DEPTH[i] = z; continue; }
      if (hitK >= 0) { const dzc = z - gZ[i]; if (dzc > 2e-3 || (dzc > -2e-3 && gP[i] > pri)) continue; }
      else if (z >= gZ[i]) continue;
      const wx = MT[0] + b0[0] * px + b1[0] * py + b2[0] * pz;
      const wy = MT[1] + b0[1] * px + b1[1] * py + b2[1] * pz;
      const wz = MT[2] + b0[2] * px + b1[2] * py + b2[2] * pz;
      let sh, mat = m, l = 1;
      if (hitK >= 0) {
        mat = cm;
        sh = typeof cs === 'number' ? cs + 0.2 * cL[hitK] : cs(wx, wy, wz, hitK);
      } else {
        const h = Math.max(0.02, (0.9 * t) / FL);
        const d1 = dist(px + h, py - h, pz - h), d2 = dist(px - h, py - h, pz + h), d3 = dist(px - h, py + h, pz - h), d4 = dist(px + h, py + h, pz + h);
        let nx = d1 - d2 - d3 + d4, ny = -d1 - d2 + d3 + d4, nz = -d1 + d2 - d3 + d4;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        l = nx * lx + ny * ly + nz * lz;
        const up = nx * b0[1] + ny * b1[1] + nz * b2[1];
        if (num) sh = base + 0.42 * l;
        else {
          const nv = -(nx * dx + ny * dy + nz * dz), lv = -(lx * dx + ly * dy + lz * dz);
          sh = s(l, px, py, pz, nv, up, (l + nv) / Math.sqrt(Math.max(1e-6, 2 + 2 * lv)), wx, wy, wz);
        }
        if (ao > 0) {
          const a1 = dist(px + nx * 0.35, py + ny * 0.35, pz + nz * 0.35), a2 = dist(px + nx * 0.9, py + ny * 0.9, pz + nz * 0.9);
          sh -= ao * (0.55 * Math.max(0, 1 - a1 / 0.35) + 0.45 * Math.max(0, 1 - a2 / 0.9));
        }
        if (skin) { const mk = skin(px, py, pz, wx, wy, wz, up); if (mk !== undefined && mk >= 0) mat = mk; }
      }
      gZ[i] = z; g3[i] = eg; gMat[i] = mat; gSh[i] = sh; gOrd[i] = ord; gFl[i] = eg === 1 ? F_RIM : 0;
      gP[i] = hitK >= 0 ? pri + 1 : 0; gL[i] = l; gW[i] = hitK >= 0 ? 0 : 1;
    }
  }
}

function lightBasis() { const F = v3.mul(Lw, -1), up = Math.abs(Lw[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], R = v3.norm(v3.cross(F, up)); return { F, R, U: v3.cross(R, F) }; }
export function shadow3(center, half, draw) {
  const sv = [E, Rv, Uv, Fv, FL, SX, SY, KX0, KY0, KX1, KY1, MR, MT, MS, CUT, CAPM, CAPS, CAPP, SKIN, EDGE];
  const D = Math.max(400, half * 6), { F, R, U } = lightBasis();
  E = v3.add(center, v3.mul(Lw, D)); Fv = F; Rv = R; Uv = U; FL = ((SM / 2) * D) / half; SX = SM / 2; SY = SM / 2; KX0 = 0; KY0 = 0; KX1 = SM; KY1 = SM; RW = SM;
  MR = I3; MT = [0, 0, 0]; MS = 1; CUT = null; SKIN = null;
  sZ.fill(Infinity); DEPTH = sZ;
  draw();
  DEPTH = null; LC = { E, FL, sZ, SM, half }; RW = W;
  [E, Rv, Uv, Fv, FL, SX, SY, KX0, KY0, KX1, KY1, MR, MT, MS, CUT, CAPM, CAPS, CAPP, SKIN, EDGE] = sv;
  return LC;
}

export function light3({ shade = 0.24, bias = 0.45, dapple = null, maps = null } = {}) {
  if (maps) return light3Maps(shade, bias, maps);
  const { F, R, U } = lightBasis(), le = LC ? LC.E : v3.mul(Lw, 400), lf = LC ? LC.FL : 0;
  for (let y = 0, i = 0; y < H; y++) {
    const ay = y + 0.5 - SY;
    for (let x = 0; x < W; x++, i++) {
      if (!gW[i]) continue;
      gW[i] = 0;
      const l = gL[i];
      if (l <= 0) continue;
      const k = l > 0.33 ? 1 : l * 3, ax = x + 0.5 - SX, t = gZ[i] / FL;
      const qx = E[0] + (Fv[0] * FL + ax * Rv[0] - ay * Uv[0]) * t - le[0], qy = E[1] + (Fv[1] * FL + ax * Rv[1] - ay * Uv[1]) * t - le[1], qz = E[2] + (Fv[2] * FL + ax * Rv[2] - ay * Uv[2]) * t - le[2];
      const zl = qx * F[0] + qy * F[1] + qz * F[2], u = qx * R[0] + qy * R[1] + qz * R[2], v = qx * U[0] + qy * U[1] + qz * U[2];
      if (LC) {
        const xs = Math.floor(SM / 2 + (lf * u) / zl), ys = Math.floor(SM / 2 - (lf * v) / zl);
        if (xs >= 0 && xs < SM && ys >= 0 && ys < SM && zl > sZ[ys * SM + xs] + bias) { gSh[i] -= shade * k; continue; }
      }
      if (dapple) gSh[i] += dapple(u, v) * k;
    }
  }
}

// several shadow maps (shadow3 results, finest first): each lit dot uses the first map it falls
// inside; the bias grows with the map's texel size
function light3Maps(shade, bias, maps) {
  const { F, R, U } = lightBasis();
  const ms = maps.map((m) => ({ ...m, b: bias * ((m.half / m.SM) / (maps[0].half / maps[0].SM)), lo: 2, hi: m.SM - 2 }));
  for (let y = 0, i = 0; y < H; y++) {
    const ay = y + 0.5 - SY;
    for (let x = 0; x < W; x++, i++) {
      if (!gW[i]) continue;
      gW[i] = 0;
      const l = gL[i];
      if (l <= 0) continue;
      const k = l > 0.33 ? 1 : l * 3, ax = x + 0.5 - SX, t = gZ[i] / FL;
      const px = E[0] + (Fv[0] * FL + ax * Rv[0] - ay * Uv[0]) * t, py = E[1] + (Fv[1] * FL + ax * Rv[1] - ay * Uv[1]) * t, pz = E[2] + (Fv[2] * FL + ax * Rv[2] - ay * Uv[2]) * t;
      for (let j = 0; j < ms.length; j++) {
        const m = ms[j], qx = px - m.E[0], qy = py - m.E[1], qz = pz - m.E[2];
        const zl = qx * F[0] + qy * F[1] + qz * F[2], u = qx * R[0] + qy * R[1] + qz * R[2], v = qx * U[0] + qy * U[1] + qz * U[2];
        const xs = Math.floor(m.SM / 2 + (m.FL * u) / zl), ys = Math.floor(m.SM / 2 - (m.FL * v) / zl);
        if (xs < m.lo || xs >= m.hi || ys < m.lo || ys >= m.hi) continue;
        if (zl > m.sZ[ys * m.SM + xs] + m.b) gSh[i] -= shade * k;
        break;
      }
    }
  }
}

export function fog3(mat, z0, z1, maxP = 0.8, sh = (s) => 0.3 + 0.4 * s) {
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    if (!g3[i]) continue;
    const z = gZ[i];
    if (z <= z0) continue;
    if (Math.min(1, (z - z0) / (z1 - z0)) * maxP > BAYER[(y & 3) * 4 + (x & 3)]) { gMat[i] = mat; gSh[i] = sh(gSh[i]); }
  }
}

export function end3D(gapRel = 0.04, gapAbs = 0.35) {
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    if (g3[i] !== 1) continue;
    const z = gZ[i], o = gOrd[i], gap = gapAbs + gapRel * z;
    let e = false;
    for (let k = 0; k < 4 && !e; k++) {
      const j = k === 0 ? (x > 0 ? i - 1 : -1) : k === 1 ? (x < W - 1 ? i + 1 : -1) : k === 2 ? (y > 0 ? i - W : -1) : (y < H - 1 ? i + W : -1);
      if (j < 0) continue;
      if (g3[j] !== 1) e = z < gZ[j];
      else if (gOrd[j] !== o) e = z < gZ[j] - 1e-6 || (Math.abs(z - gZ[j]) <= 1e-6 && o > gOrd[j]);
      else e = gZ[j] - z > gap;
    }
    if (e) gFl[i] |= F_EDGE;
  }
}
