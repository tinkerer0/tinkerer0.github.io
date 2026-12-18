// UI pieces baked with the game's own dot engine (from design/ui-hq, direction 2 "땅 위에"): the
// same sun, ramps, shading, cast shadows and 1-dot coloured outline as the props, at the world's
// dot size (1 dot = 1 CSS px). Run by tools/bake-ui.mjs (Node) into src/ui/art/; the game only
// loads the images, so none of this runs on the phone.
import { raw, mat, clamp, gSh, gOrd } from '../dot3d/core.js';
import { model, ball, box, frustum, convex, blob3, sdTorus, skin3, shadow3, light3, shadowRes, floor3, rotX, rotY, rotZ, I3, setLift, g3, proj3f } from '../dot3d/core3d.js';
import { beginView, finishSprite, outerOutline, viewPixels, G, M } from '../dot3d/view.js';
import { palette } from '../dot3d/props.js';
import { decorMats, DECOR_ART } from '../dot3d/decor3d.js';
import { lit, fbm2, hash2, masonry } from '../dot3d/kit.js';
import { renderPigeon } from '../dot3d/pigeon3d.js';

export { DECOR_ART, model, ball, box, frustum, convex, blob3, sdTorus, skin3, rotX, rotY, rotZ, I3, setLift, raw, lit, fbm2, hash2, masonry, clamp, G };
const { floor, max, sin, cos, PI, round } = Math;
export const TAU = PI * 2;
export const K = cos(PI / 6); // a height of 1 shows 0.87 dots high (camera 30° above the ground)

// ---------- materials (made after palette() in every bake, same order each time) ----------
export function uiMats() {
  return {
    oakDark: M('1e120e 2e1c14 422818 58361e 6e4626 86582e 9c6c3a', '140a08', 0.2, 0.1),
    brass: M('3d2416 63391c 8f5822 bb7f2a dfa838 f5c850 ffe384 fff4c0', '24150d', 0.14, 0.18),
    awnRed: M('2e0f14 52161e 7d1f26 a82d30 c8423a e0604a f08a64', '1f0a0e', 0.16, 0.1),
    awnCream: M('5a4a3c 86725a ac987a cab894 e2d4b2 f2e8cc fcf6e4', '3a2e24', 0.16, 0.1),
    enamel: M('3a0a10 64121a 921c22 c02a2a e0463a f2704e', '24060a', 0.12, 0.2),
    crust: M('3a1c0c 5e2e12 874518 ad6020 cc8034 e2a456 f2c884', '231008', 0.2, 0.12),
    crustD: M('2a140a 46220e 683214 8a4418 a85a22', '1a0c06', 0.18, 0.1),
    crumb: M('6a4418 94622a bc843c dca456 f2c47a fbe0a8', '3a240c', 0.16, 0.1),
    grass: M('1a2a1e 24391f 30492a 3e5c30 517338 678a40 82a24c a2ba62', '101a12', 0.3, 0.08),
    leaf: M('16301e 1f4426 2a5a2e 3a7436 4f8e3e 6aa848 8cc25a', '0e2014', 0.2, 0.1),
    earth: M('2a1a1c 3e2622 563628 6e4630 885a3a a2704a bc8a5e d4a878', '1a0f12', 0.3, 0.06),
    catcher: mat(['#000000', '#101010', '#202020'], '#000000', 0, 0),
  };
}

// ---------- baking ----------
// bake(w, h, draw): a view w × h dots; draw(X) builds the piece; X.S(sx, sy, d) = the world point
// that shows at view dot (sx, sy) when d = 0. ground: a shadow-catching floor at height ground.h
// (the sun's shadow of the piece on the ground, in the game's shadow colour); clip(x, y): keep the
// cast only where it returns true. outline: the 1-dot outline round the outside. Returns
// { w, h, data, marks }: marks are view positions recorded with X.mark(name, worldPoint).
// cut(x, y, ord): true takes that dot away before the outline (ord: the draw order that made it)
export function bake(w, h, draw, { ground = null, clip = null, cut = null, shadow = true, outline = true, shade = 0.24, bias = 0.6, sm = 1024 } = {}) {
  shadowRes(sm);
  beginView(0, 0, w, h);
  const P = palette();
  const D = decorMats({ M });
  const U = uiMats();
  let ord = 10;
  const marks = {};
  const X = {
    P, D, U, w, h, M,
    ord: () => ++ord,
    S: (sx, sy, d = 0) => [sx, (h / 2 - sy) / K, d],
    mark: (name, p) => {
      const q = proj3f(p);
      if (q) marks[name] = [q[0], q[1]];
    },
    pass: 0,
  };
  const run = () => {
    ord = 10;
    draw(X);
    model();
    setLift(0);
    skin3(null);
  };
  if (shadow) {
    X.pass = 0;
    shadow3(X.S(w / 2, h / 2, 0), max(w, h) * 0.8, run);
  }
  if (ground) {
    raw(U.catcher, 5);
    floor3(ground.h || 0, 0.5);
  }
  X.pass = 1;
  run();
  light3({ shade, bias });
  finishSprite({ gap: 2 });
  const img = viewPixels(true);
  if (cut) for (let i = 0; i < w * h; i++) {
    if (g3[i] !== 1 || !cut(i % w, floor(i / w), gOrd[i])) continue;
    g3[i] = 0;
    img.data[i * 4 + 3] = 0;
  }
  for (let i = 0; i < w * h; i++) {
    if (g3[i] !== 2) continue;
    const j = i * 4;
    if (ground && gSh[i] < 0.45 && (!clip || clip(i % w, floor(i / w)))) {
      img.data[j] = 52;
      img.data[j + 1] = 40;
      img.data[j + 2] = 66;
      img.data[j + 3] = 84;
    } else img.data[j + 3] = 0;
  }
  if (outline) outerOutline(img.data);
  return { w, h, data: img.data, marks };
}

// ---------- a dot image (RGBA) ----------
export class Dots {
  constructor(w, h, data = null) {
    this.w = w;
    this.h = h;
    this.d = data ? new Uint8ClampedArray(data) : new Uint8ClampedArray(w * h * 4);
  }
  static of(img) {
    return new Dots(img.w, img.h, img.data);
  }
  put(x, y, c, a = 255) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const j = (y * this.w + x) * 4;
    if (a >= 255) {
      this.d[j] = c[0];
      this.d[j + 1] = c[1];
      this.d[j + 2] = c[2];
      this.d[j + 3] = 255;
      return;
    }
    const k = a / 255;
    const da = this.d[j + 3] / 255;
    const oa = k + da * (1 - k);
    for (let q = 0; q < 3; q++) this.d[j + q] = (c[q] * k + this.d[j + q] * da * (1 - k)) / (oa || 1);
    this.d[j + 3] = oa * 255;
  }
  alpha(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[(y * this.w + x) * 4 + 3];
  }
  // another image over this one at (ox, oy); opaque dots replace, translucent blend
  draw(src, ox, oy) {
    const s = src.d || src.data;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const j = (y * src.w + x) * 4;
      const a = s[j + 3];
      if (!a) continue;
      this.put(ox + x, oy + y, [s[j], s[j + 1], s[j + 2]], a);
    }
  }
  // a part of this image (x, y, w, h)
  crop(x, y, w, h) {
    const o = new Dots(w, h);
    for (let yy = 0; yy < h; yy++) o.d.set(this.d.subarray(((yy + y) * this.w + x) * 4, ((yy + y) * this.w + x + w) * 4), yy * w * 4);
    return o;
  }
  // trimmed to what is drawn: { dots, x, y } (x, y: where the trimmed image was in this one)
  trim() {
    let ax = this.w;
    let ay = this.h;
    let bx = -1;
    let by = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[(y * this.w + x) * 4 + 3]) {
      if (x < ax) ax = x;
      if (x > bx) bx = x;
      if (y < ay) ay = y;
      if (y > by) by = y;
    }
    if (bx < 0) return { dots: new Dots(1, 1), x: 0, y: 0 };
    return { dots: this.crop(ax, ay, bx - ax + 1, by - ay + 1), x: ax, y: ay };
  }
  // the same image in greys (a price that can't be paid)
  grey(k = 0.85) {
    const o = new Dots(this.w, this.h, this.d);
    for (let i = 0; i < o.d.length; i += 4) {
      const l = (0.2126 * o.d[i] + 0.7152 * o.d[i + 1] + 0.0722 * o.d[i + 2]) / 255;
      o.d[i] = o.d[i] * (1 - k) + l * 222 * k;
      o.d[i + 1] = o.d[i + 1] * (1 - k) + l * 214 * k;
      o.d[i + 2] = o.d[i + 2] * (1 - k) + l * 204 * k;
    }
    return o;
  }
}

export const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// ---------- glyph icons, lettered like the text (cream, a warm brown ring, the world's shadow) ----------
const mAt = (mk, x, y) => x >= 0 && y >= 0 && x < mk.w && y < mk.h && mk.m[y * mk.w + x] === 1;
export const glyphMask = (rows) => {
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const m = new Uint8Array(w * h);
  rows.forEach((r, y) => [...r.padEnd(w, '.')].forEach((ch, x) => (m[y * w + x] = ch === '#' ? 1 : 0)));
  return { w, h, m };
};
export function inked(mk, { fill = '#fff4de', top = '#ffffff', low = '#ecd2a6', out = '#3c2418', shadow = [1, 2, [52, 40, 66], 120] } = {}) {
  const d = new Dots(mk.w + 2 + shadow[0], mk.h + 2 + shadow[1]);
  const ring = new Uint8Array(d.w * d.h);
  for (let y = -1; y <= mk.h; y++) for (let x = -1; x <= mk.w; x++) {
    if (mAt(mk, x, y) || mAt(mk, x - 1, y) || mAt(mk, x + 1, y) || mAt(mk, x, y - 1) || mAt(mk, x, y + 1)) ring[(y + 1) * d.w + x + 1] = 1;
  }
  const [sx, sy, C, A] = shadow;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    if (!ring[y * d.w + x]) continue;
    for (let s = 1; s <= sy; s++) {
      const X = x + round((sx * s) / sy);
      const Y = y + s;
      if (X < d.w && Y < d.h && !ring[Y * d.w + X] && !d.alpha(X, Y)) d.put(X, Y, C, A);
    }
  }
  const O = hx(out);
  const F = hx(fill);
  const T = top ? hx(top) : F;
  const L = low ? hx(low) : F;
  for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
    if (!ring[y * d.w + x]) continue;
    const mx = x - 1;
    const my = y - 1;
    if (!mAt(mk, mx, my)) d.put(x, y, O);
    else d.put(x, y, !mAt(mk, mx, my - 1) ? T : !mAt(mk, mx, my + 1) ? L : F);
  }
  return d;
}

// ---------- shared 3D parts ----------
// a loaf like the game's bread icon: crust, a darker base, three pale slashes
export function loaf3(X, c, s = 1, o = X.ord()) {
  const yaw = (a) => [[cos(a), 0, sin(a)], [0, 1, 0], [-sin(a), 0, cos(a)]];
  model(c, I3, s);
  raw(X.U.crustD, o);
  ball([0, 1.6, 0], [7.4, 2, 5.4], lit(0.3, 0.48, 0.14, 0.3, 8));
  raw(X.U.crust, o);
  ball([0, 3.4, 0], [7, 4.2, 5], lit(0.3, 0.48, 0.14, 0.3, 8));
  raw(X.U.crumb, o);
  for (const x of [-3.6, 0, 3.6]) ball([x, 7.1, 0.4], [0.95, 0.55, 3.2], 0.62, yaw(-0.45));
  model();
}
// vertical boards of width bw (world x)
export const boards = (bw = 12, base = 0.26, k = 0.44, seed = 0) => (l, qx, qy, qz, nv, up, spec, wx, wy) => {
  let s = base + k * l + 0.1 * max(0, up);
  if (up > 0.6) return clamp(s, 0.03, 0.97);
  const col = floor(wx / bw);
  const f = wx / bw - col;
  s += (hash2(col, seed + 3) - 0.5) * 0.12;
  s += (fbm2(wx * 0.7, wy * 0.05 + col * 3.1, 2) - 0.5) * 0.14;
  if (f < 0.08) s -= 0.18;
  else if (f > 0.92) s += 0.05;
  return clamp(s, 0.03, 0.97);
};
export const plain = lit(0.3, 0.48, 0.14);
export const glossy = lit(0.3, 0.46, 0.16, 0.55, 10);
export const metal = (l, qx, qy, qz, nv, up, spec) => clamp(0.24 + 0.5 * l + 0.45 * max(0, spec) ** 10, 0.03, 0.99);

// ---------- small images ----------
export function loafIcon(s = 1) {
  const n = Math.ceil(22 * s) + 6;
  const img = bake(n, n, (X) => loaf3(X, X.S(n / 2, n / 2 + 2 * s, 0), s), { shadow: false });
  return Dots.of(img).trim().dots;
}
export function pigeonIcon(look = 'basic', s = 0.6, dir = -0.3) {
  const r = renderPigeon(look, { dir, breath: 0 }, s);
  const d = new Dots(r.w, r.h, r.data);
  for (let i = 3; i < d.d.length; i += 4) if (d.d[i] < 200) d.d[i] = 0;
  return d.trim().dots;
}
