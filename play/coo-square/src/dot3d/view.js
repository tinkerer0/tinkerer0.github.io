// Coo Square view on top of the dot engine: the game's quarter view (camera 30° above the
// ground, orthographic in practice: a very distant eye with a narrow lens) at 1 world unit = 1 dot.
// World: x = game x, y = height, z = 2 × (game ground y − screen centre) so that a ground point at
// game (gx, gy) lands on dot (gx, gy) and a height h rises 0.87 h dots, like pigeon-art's projection.
import { setSize, begin3D, end3D, light3, proj3f, gZ, g3, v3 } from './core3d.js';
import { resetMats, mat, clearBuffers, resolveRGBA, gOrd, gFl, gMat, MATS, F_EDGE, W as BW, H as BH } from './core.js';

export const CAM_D = 200000;
export const ELEV = Math.PI / 6;
// light from the upper left of the screen, a little toward the camera so the faces we see are lit
export const SUN = v3.norm([-0.62, 0.7, 0.36]);

let VW = 0;
let VH = 0;
let VX = 0;
let VY = 0;

// view of the box [x0, x0 + w) × [y0, y0 + h) of game ground coordinates
// camD: eye distance; a big world view pushes the eye further so it stays orthographic in practice
export function beginView(x0, y0, w, h, { light = SUN, camD = CAM_D } = {}) {
  setSize(w, h);
  VW = w;
  VH = h;
  VX = x0;
  VY = y0;
  clearBuffers();
  const at = [x0 + w / 2, 0, 0];
  const eye = [at[0], camD * Math.sin(ELEV), camD * Math.cos(ELEV)];
  const fov = (2 * Math.atan(h / 2 / camD) * 180) / Math.PI;
  begin3D({ eye, at, fov, sx: w / 2, sy: h / 2, lightWorld: light });
  // eye far away: depth along the view ray never matters for scale
}

// game ground (gx, gy) + height h -> world point for the current view
export const G = (gx, gy, h = 0) => [gx, h, 2 * (gy - VY - VH / 2)];
// world → game screen (x, y)
export function toScreen(p) {
  const q = proj3f(p);
  return q ? [q[0] + VX, q[1] + VY] : null;
}

export function finishView({ outline = 4 } = {}) {
  // a ground-facing surface steps 1.73 in depth per dot row at 30°: gaps below ~4 are the same surface
  end3D(0, outline);
}

// pixels of the view as RGBA; transparent where nothing was drawn when cover is true
export function viewPixels(cover = false) {
  const out = new Uint8ClampedArray(VW * VH * 4);
  resolveRGBA(out, cover ? g3 : null);
  return { w: VW, h: VH, x: VX, y: VY, data: out };
}

// pick the pixels of some ords into their own transparent image (for depth-sorted props);
// box (view dots { x0, y0, x1, y1 }, inclusive) limits the search when the caller knows it
export function cutout(ords, rgba, box = null) {
  const set = ords instanceof Set ? ords : new Set(ords);
  let x0 = VW;
  let y0 = VH;
  let x1 = -1;
  let y1 = -1;
  const bx0 = box ? Math.max(0, box.x0) : 0;
  const bx1 = box ? Math.min(VW - 1, box.x1) : VW - 1;
  const by0 = box ? Math.max(0, box.y0) : 0;
  const by1 = box ? Math.min(VH - 1, box.y1) : VH - 1;
  for (let y = by0; y <= by1; y++) for (let x = bx0, i = y * VW + bx0; x <= bx1; x++, i++) {
    if (!g3[i] || g3[i] === 2 || !set.has(gOrd[i])) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const i = y * VW + x;
    if (!g3[i] || g3[i] === 2 || !set.has(gOrd[i])) continue;
    const s = i * 4;
    const d = ((y - y0) * w + (x - x0)) * 4;
    data[d] = rgba[s];
    data[d + 1] = rgba[s + 1];
    data[d + 2] = rgba[s + 2];
    data[d + 3] = 255;
  }
  return { w, h, x: x0 + VX, y: y0 + VY, data };
}

export { resetMats, mat, gZ, g3, gOrd, gFl, F_EDGE, BW, BH };

// palette helper: 'aa bb cc' hex list → material
export const M = (ramp, out, dither = 0.22, rim = 0.12) => mat(ramp.split(' ').map((c) => '#' + c), '#' + out, dither, rim);

// small sprites: inner lines only between different parts (no silhouette edge inside the
// shape), then a 1-dot outline outside the silhouette in the outline colour of the part it hugs
export function finishSprite({ gap = 3 } = {}) {
  for (let y = 0, i = 0; y < VH; y++) for (let x = 0; x < VW; x++, i++) {
    if (g3[i] !== 1) continue;
    const z = gZ[i];
    const o = gOrd[i];
    let e = false;
    for (let k = 0; k < 4 && !e; k++) {
      const j = k === 0 ? (x > 0 ? i - 1 : -1) : k === 1 ? (x < VW - 1 ? i + 1 : -1) : k === 2 ? (y > 0 ? i - VW : -1) : y < VH - 1 ? i + VW : -1;
      if (j < 0 || g3[j] !== 1) continue;
      if (gOrd[j] !== o) e = z < gZ[j] - 1e-6;
      else e = gZ[j] - z > gap;
    }
    if (e) gFl[i] |= F_EDGE;
  }
}
export function outerOutline(data) {
  const mark = new Int32Array(VW * VH).fill(-1);
  for (let y = 0, i = 0; y < VH; y++) for (let x = 0; x < VW; x++, i++) {
    if (g3[i] === 1) continue;
    let best = -1;
    for (const j of [y > 0 ? i - VW : -1, x > 0 ? i - 1 : -1, x < VW - 1 ? i + 1 : -1, y < VH - 1 ? i + VW : -1]) {
      if (j >= 0 && g3[j] === 1 && (best < 0 || gZ[j] < gZ[best])) best = j;
    }
    mark[i] = best;
  }
  for (let i = 0; i < VW * VH; i++) {
    if (mark[i] < 0) continue;
    const c = MATS[gMat[mark[i]]].outline;
    data[i * 4] = c[0];
    data[i * 4 + 1] = c[1];
    data[i * 4 + 2] = c[2];
    data[i * 4 + 3] = 255;
  }
}
