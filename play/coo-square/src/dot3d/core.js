// Dot engine 2D core: pixel buffers and palette quantizer.
// From media-motion/asset-library/sky_citadel_360/engine (our own engine; black_dragon_360 lineage),
// changed for Coo Square: resizable buffers (setSize2D), transparent empty pixels in resolveRGBA.
export let W = 768, H = 432;
export let N = W * H;
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export const MATS = [];
export function resetMats() {
  MATS.length = 0;
  return mat(['#090a18', '#0d1024', '#121733', '#182042', '#1f2a54'], '#04050c', 0.7, 0);
}
export function mat(ramp, outline, dither = 0.3, rim = 0.12) {
  if (MATS.length >= 255) throw new Error('Material limit exceeded (max 255)');
  MATS.push({ ramp: ramp.map(hex), outline: hex(outline), dither, rim, n: ramp.length });
  return MATS.length - 1;
}
// Index 0 placeholder material for empty buffer pixels
export const BG = mat(['#090a18', '#0d1024', '#121733', '#182042', '#1f2a54'], '#04050c', 0.7, 0);

export let gMat = new Uint8Array(N), gSh = new Float32Array(N), gOrd = new Uint16Array(N), gFl = new Uint8Array(N);
export let glow = new Float32Array(N * 3);
export let oMask = new Uint8Array(N);
export function setSize2D(w, h) {
  if (w === W && h === H) return false;
  W = w; H = h; N = w * h;
  gMat = new Uint8Array(N); gSh = new Float32Array(N); gOrd = new Uint16Array(N); gFl = new Uint8Array(N);
  glow = new Float32Array(N * 3); oMask = new Uint8Array(N);
  return true;
}
export const F_OUT = 1, F_RIM = 2, F_EDGE = 64;
export const F_DX = 2, F_DY = 4;
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

let cMat = 0, cOrd = 0, cFl = 0;
export const curMat = () => cMat, curOrd = () => cOrd, curFl = () => cFl;
export function raw(m, ord, fl = 0) { cMat = m; cOrd = ord; cFl = fl; }

export function clearBuffers() {
  gMat.fill(0);
  gSh.fill(0);
  gOrd.fill(0);
  gFl.fill(0);
  glow.fill(0);
  oMask.fill(0);
}

export function addGlow(x, y, r, g, b) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const j = (y * W + x) * 3;
  glow[j] += r;
  glow[j + 1] += g;
  glow[j + 2] += b;
}

export function quant(s, n, d, x, y) {
  if (s <= 0) return 0;
  if (s >= 1) return n - 1;
  const f = s * (n - 1), lo = Math.floor(f), fr = f - lo;
  if (d <= 0) return fr < 0.5 ? lo : lo + 1;
  const a = 0.5 - d / 2;
  if (fr <= a) return lo;
  if (fr >= a + d) return lo + 1;
  return (fr - a) / d > BAYER[(y & 3) * 4 + (x & 3)] ? lo + 1 : lo;
}

// Resolve buffers into RGBA (length W * H * 4). With cover, pixels where cover[i] is 0 come out transparent.
export function resolveRGBA(dst, cover = null) {
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    let m = 0;
    if (gFl[i] & F_OUT) {
      const o = gOrd[i];
      if ((x > 0 && gOrd[i - 1] < o) || (x < W - 1 && gOrd[i + 1] < o) || (y > 0 && gOrd[i - W] < o) || (y < H - 1 && gOrd[i + W] < o)) m = 1;
    }
    if (gFl[i] & F_EDGE) m = 1;
    oMask[i] = m;
  }
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const M = MATS[gMat[i]];
    let c;
    if (oMask[i]) c = M.outline;
    else {
      let s = gSh[i];
      if (gFl[i] & F_RIM) {
        const o = gOrd[i];
        if (y > 0 && oMask[i - W] && gOrd[i - W] === o) s += M.rim;
        else if (x > 0 && oMask[i - 1] && gOrd[i - 1] === o) s += M.rim * 0.6;
        if (y < H - 1 && oMask[i + W] && gOrd[i + W] === o) s -= M.rim * 0.8;
        else if (x < W - 1 && oMask[i + 1] && gOrd[i + 1] === o) s -= M.rim * 0.5;
      }
      const fl = gFl[i];
      c = M.ramp[quant(s, M.n, M.dither, x - ((fl >> F_DX) & 3), y - ((fl >> F_DY) & 3))];
    }
    const j3 = i * 3, j4 = i * 4, th = BAYER[(y & 3) * 4 + (x & 3)];
    let r = c[0], g = c[1], b = c[2];
    const gr = glow[j3], gg = glow[j3 + 1], gb = glow[j3 + 2];
    if (gr > 0 || gg > 0 || gb > 0) {
      r += 44 * Math.floor(gr * 5.2 + th);
      g += 44 * Math.floor(gg * 5.2 + th);
      b += 44 * Math.floor(gb * 5.2 + th);
    }
    dst[j4] = r > 255 ? 255 : r < 0 ? 0 : r;
    dst[j4 + 1] = g > 255 ? 255 : g < 0 ? 0 : g;
    dst[j4 + 2] = b > 255 ? 255 : b < 0 ? 0 : b;
    dst[j4 + 3] = cover && !cover[i] ? 0 : 255;
  }
}
