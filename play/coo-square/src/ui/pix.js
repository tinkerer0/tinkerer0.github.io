// Pixel-UI primitives (from design/ui-candidates, look A): a small RGBA dot buffer, the engine's
// Bayer quantiser, stepped corners, 1-dot outlines, drop shadows in the game's shadow colour,
// pixel-font masks and hand-placed glyphs, all at dot resolution.
import { rampOf } from '../dot3d/pigeon3d.js';

export const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const ramp = (h) => rampOf(h).map(hx);
export const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bay = (x, y) => BAY[(y & 3) * 4 + (x & 3)];
export function hash(x, y, s = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
// the engine's quantiser: shade s (0..1) → a ramp colour, Bayer-dithered inside a band of width d
export function qc(rp, s, x, y, d = 0.3) {
  const n = rp.length;
  if (s <= 0) return rp[0];
  if (s >= 1) return rp[n - 1];
  const f = s * (n - 1), lo = Math.floor(f), fr = f - lo, a = 0.5 - d / 2;
  if (fr <= a) return rp[lo];
  if (fr >= a + d) return rp[lo + 1];
  return (fr - a) / d > bay(x, y) ? rp[lo + 1] : rp[lo];
}

// stepped corner insets per radius
const CORNER = [[], [1], [2, 1], [3, 1, 1], [4, 2, 1, 1], [5, 3, 2, 1, 1], [6, 4, 3, 2, 1, 1]];
export function inset(y, h, r, top = true, bottom = true) {
  const c = CORNER[r] || [];
  if (top && y < c.length) return c[y];
  const yb = h - 1 - y;
  if (bottom && yb >= 0 && yb < c.length) return c[yb];
  return 0;
}

// dot buffer: k[i] 0 empty, 1 solid, 2 shadow / translucent
export class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); this.k = new Uint8Array(w * h); }
  ok(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  put(x, y, c, kind = 1) {
    if (!this.ok(x, y)) return;
    const i = y * this.w + x, j = i * 4;
    this.d[j] = c[0]; this.d[j + 1] = c[1]; this.d[j + 2] = c[2]; this.d[j + 3] = 255; this.k[i] = kind;
  }
  blend(x, y, c, a, kind = 2) {
    if (!this.ok(x, y)) return;
    const i = y * this.w + x, j = i * 4, da = this.d[j + 3] / 255, oa = a + da * (1 - a);
    if (oa <= 0) return;
    for (let q = 0; q < 3; q++) this.d[j + q] = (c[q] * a + this.d[j + q] * da * (1 - a)) / oa;
    this.d[j + 3] = oa * 255;
    if (!this.k[i]) this.k[i] = kind;
  }
  solid(x, y) { return this.ok(x, y) && this.k[y * this.w + x] === 1; }
  col(x, y) { const j = (y * this.w + x) * 4; return [this.d[j], this.d[j + 1], this.d[j + 2]]; }
  // engine RGBA image: opaque dots become solid, translucent ones (ground shadow) blend as shadow
  img(src, ox, oy) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const j = (y * src.w + x) * 4, a = src.data[j + 3];
      if (!a) continue;
      const c = [src.data[j], src.data[j + 1], src.data[j + 2]];
      if (a >= 250) this.put(ox + x, oy + y, c);
      else if (!this.solid(ox + x, oy + y)) this.blend(ox + x, oy + y, c, a / 255);
    }
  }
  pix(src, ox, oy) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const i = y * src.w + x;
      if (!src.k[i]) continue;
      const j = i * 4, c = [src.d[j], src.d[j + 1], src.d[j + 2]];
      if (src.k[i] === 1) this.put(ox + x, oy + y, c);
      else if (!this.solid(ox + x, oy + y)) this.blend(ox + x, oy + y, c, src.d[j + 3] / 255);
    }
  }
  // 1-dot outline outside every solid dot (4-neighbours), colour c or fn(x, y, neighbour colour)
  outline(c) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.solid(x, y)) continue;
      let n = null;
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) if (this.solid(x + dx, y + dy)) { n = [x + dx, y + dy]; break; }
      if (n) add.push([x, y, typeof c === 'function' ? c(x, y, this.col(n[0], n[1])) : c]);
    }
    for (const [x, y, cc] of add) this.put(x, y, cc);
  }
  // drop shadow of the solid shape, offset (dx, dy), in the game's shadow colour
  shadow(dx = 1, dy = 2, a = 0.36, c = [52, 40, 66]) {
    const mk = new Uint8Array(this.w * this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!this.solid(x, y)) continue;
      for (let sy = 1; sy <= dy; sy++) for (let sx = 0; sx <= dx; sx++) {
        const X = x + sx, Y = y + sy;
        if (this.ok(X, Y) && !this.k[Y * this.w + X]) mk[Y * this.w + X] = 1;
      }
    }
    for (let i = 0; i < mk.length; i++) if (mk[i]) this.blend(i % this.w, (i / this.w) | 0, c, a);
  }
  // the buffer scaled up by k (whole pixels) as a canvas
  canvas(k = 1) {
    const c = document.createElement('canvas');
    c.width = this.w * k;
    c.height = this.h * k;
    const x = c.getContext('2d');
    const o = document.createElement('canvas');
    o.width = this.w;
    o.height = this.h;
    o.getContext('2d').putImageData(new ImageData(this.d, this.w, this.h), 0, 0);
    x.imageSmoothingEnabled = false;
    x.drawImage(o, 0, 0, c.width, c.height);
    return c;
  }
}

// ---------- pixel-font text ----------
const SS = 8; // supersampling: the font is drawn 8× and read back at the centre of each design pixel
const tc = document.createElement('canvas');
tc.width = 2400; tc.height = 240;
const tx = tc.getContext('2d', { willReadFrequently: true });
// 1-bit mask of a string in a pixel font at its native size (e.g. '700 12px Galmuri11'); trimmed to ink
export function tmask(str, font = '700 12px Galmuri11') {
  tx.font = font.replace(/(\d+)px/, (_, n) => Number(n) * SS + 'px');
  const w = Math.min(tc.width, Math.ceil(tx.measureText(str).width) + 4 * SS), H = 200, B = 150;
  tx.clearRect(0, 0, tc.width, tc.height);
  tx.fillStyle = '#000';
  tx.textBaseline = 'alphabetic';
  tx.fillText(str, 2 * SS, B);
  const id = tx.getImageData(0, 0, w, H).data;
  let x0 = w, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) if (id[(y * w + x) * 4 + 3] >= 128) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return { w: 1, h: 1, m: new Uint8Array(1), top: 0 };
  const mw = Math.round((x1 - x0 + 1) / SS), mh = Math.round((y1 - y0 + 1) / SS), m = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const sx = Math.floor(x0 + (x + 0.5) * SS), sy = Math.floor(y0 + (y + 0.5) * SS);
    m[y * mw + x] = id[(sy * w + sx) * 4 + 3] >= 128 ? 1 : 0;
  }
  return { w: mw, h: mh, m, top: Math.round((B - y0) / SS) };
}
// scale a mask by an integer factor
export function upMask(mk, k) {
  const w = mk.w * k, h = mk.h * k, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = mk.m[((y / k) | 0) * mk.w + ((x / k) | 0)];
  return { w, h, m, top: mk.top * k };
}
export const mAt = (mk, x, y) => x >= 0 && y >= 0 && x < mk.w && y < mk.h && mk.m[y * mk.w + x] === 1;
// draw a mask: fill(x, y) → colour or null; ring: outline colour (4-neighbours) or null; shadow: [dx, dy, colour]
export function drawMask(P, mk, ox, oy, fill, { ring = null, ring8 = false, shadow = null } = {}) {
  if (shadow) {
    const [dx, dy, c] = shadow;
    for (let y = 0; y < mk.h; y++) for (let x = 0; x < mk.w; x++) if (mk.m[y * mk.w + x] && !mAt(mk, x + dx, y + dy)) P.put(ox + x + dx, oy + y + dy, c);
  }
  if (ring) {
    const N = ring8 ? [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, -1], [-1, 0], [1, 0], [0, 1]];
    for (let y = -1; y <= mk.h; y++) for (let x = -1; x <= mk.w; x++) {
      if (mAt(mk, x, y)) continue;
      if (N.some(([dx, dy]) => mAt(mk, x + dx, y + dy))) P.put(ox + x, oy + y, ring);
    }
  }
  for (let y = 0; y < mk.h; y++) for (let x = 0; x < mk.w; x++) {
    if (!mk.m[y * mk.w + x]) continue;
    const c = typeof fill === 'function' ? fill(x, y) : fill;
    if (c) P.put(ox + x, oy + y, c);
  }
}

// ---------- glyphs (closed shapes, '#' = filled) ----------
const G = (rows) => {
  const h = rows.length, w = rows[0].length, m = new Uint8Array(w * h);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { m[y * w + x] = ch === '#' ? 1 : 0; }));
  return { w, h, m, top: h };
};
export const GLYPH = {
  pause: G([
    '###..###',
    '###..###',
    '###..###',
    '###..###',
    '###..###',
    '###..###',
    '###..###',
    '###..###',
    '###..###',
    '###..###',
  ]),
  play: G([
    '##.......',
    '###......',
    '#####....',
    '######...',
    '########.',
    '#########',
    '########.',
    '######...',
    '#####....',
    '###......',
    '##.......',
  ]),
  close: G([
    '##......##',
    '###....###',
    '.###..###.',
    '..######..',
    '...####...',
    '...####...',
    '..######..',
    '.###..###.',
    '###....###',
    '##......##',
  ]),
  home: G([
    '......#......',
    '.....###.....',
    '....#####....',
    '...#######...',
    '..#########..',
    '.###########.',
    '#############',
    '.###########.',
    '.####...####.',
    '.####...####.',
    '.####...####.',
    '.####...####.',
  ]),
  gear: G([
    '.....###.....',
    '.##..###..##.',
    '.###########.',
    '..#########..',
    '..###...###..',
    '####.....####',
    '####.....####',
    '####.....####',
    '..###...###..',
    '..#########..',
    '.###########.',
    '.##..###..##.',
    '.....###.....',
  ]),
  star: G([
    '....#....',
    '....#....',
    '...###...',
    '..#####..',
    '#########',
    '..#####..',
    '...###...',
    '....#....',
    '....#....',
  ]),
};

// the shop: a little market stall (striped awning, scalloped edge, posts, counter with loaves)
export function stallIcon({ a = '#cf4b3f', b = '#f3e6cc', wood = '#a4673a', loaf = '#d08a3c', out = null } = {}) {
  const w = 17, h = 16, P = new Pix(w + 2, h + 2);
  const ra = ramp(a), rb = ramp(b), rw = ramp(wood), rl = ramp(loaf);
  for (let y = 0; y < 6; y++) for (let x = y < 1 ? 1 : 0; x < (y < 1 ? w - 1 : w); x++) {
    const stripe = Math.floor(x / 3) % 2 === 0;
    if (y === 5 && x % 3 === 2) continue; // scallop gaps
    const s = 0.62 - y * 0.05 + (y === 0 ? 0.22 : 0) - (y === 5 ? 0.12 : 0);
    P.put(x + 1, y + 1, qc(stripe ? ra : rb, s, x, y, 0.3));
  }
  for (let y = 6; y < 11; y++) for (const x of [1, 2, w - 3, w - 2]) P.put(x + 1, y + 1, qc(rw, x < 3 ? 0.55 : 0.35, x, y));
  for (let y = 11; y < h; y++) for (let x = 0; x < w; x++) P.put(x + 1, y + 1, qc(rw, y === 11 ? 0.78 : 0.48 - (y - 12) * 0.06, x, y, 0.3));
  for (const lx of [4, 8, 12]) { // loaves on the counter
    P.put(lx + 1, 10 + 1, qc(rl, 0.7, lx, 10)); P.put(lx + 2, 10 + 1, qc(rl, 0.55, lx + 1, 10));
    P.put(lx + 1, 9 + 1, qc(rl, 0.85, lx, 9));
  }
  P.outline(out ? hx(out) : (x, y, n) => mix(n, [27, 20, 34], 0.72).map(Math.round));
  return P;
}

// the engine images as solid Pix
export function fromImg(img) { const P = new Pix(img.w, img.h); P.img(img, 0, 0); return P; }

