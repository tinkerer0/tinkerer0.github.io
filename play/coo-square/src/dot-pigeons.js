// Pigeons through the dot camera: the C puppet (same poses as the vector cache) shot at
// 1 dot = 1 game unit with protected eye/beak markers. Draw into a 1:1 world canvas.

import { LOOKS, drawPigeon, cachePose } from './pigeon-art.js';
import { shoot, makeCanvas } from './dot.js';

export const DIRS = 24;
const lum = (h) => {
  const n = parseInt(h.slice(1), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
export function eyeColour(L) {
  return lum(L.head) < 0.36 ? L.eye : '#2e2620';
}

const shadowCache = new Map();
// a hard-edged dot ellipse, filled with an rgba colour
export function dotEllipse(rx, ry, rgba) {
  const key = rx.toFixed(1) + ',' + ry.toFixed(1) + rgba;
  let s = shadowCache.get(key);
  if (s) return s;
  const w = Math.ceil(rx) * 2 + 1;
  const h = Math.ceil(ry) * 2 + 1;
  const cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  c.fillStyle = rgba;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    const dy = (y - cy) / (ry + 0.35);
    if (Math.abs(dy) > 1) continue;
    const half = Math.round((rx + 0.35) * Math.sqrt(1 - dy * dy) - 0.3);
    c.fillRect(Math.round(cx - half), y, half * 2 + 1, 1);
  }
  s = { cv, ox: -Math.floor(w / 2), oy: -Math.floor(h / 2) };
  shadowCache.set(key, s);
  return s;
}

// one pigeon pose through the dot camera; marks: { eye, beak } colours for the dots
export function shootPigeon(look, dir, poseO, scale = 1, marks) {
  const L = LOOKS[look] || LOOKS.basic;
  const U = Math.ceil(44 * L.s * scale) + 2;
  const ox = -Math.floor(U / 2);
  const oy = -Math.round(U * 0.7) - (poseO.z || 0);
  return shoot(
    (c) => drawPigeon(c, 0, 0, look, { ...poseO, dir, level: 'C', scale, noShadow: true, noSparkle: true, noOutline: true, debug: true, t: poseO.t || 0, seed: 0 }),
    ox,
    oy,
    U,
    U,
    marks || { eye: eyeColour(L), beak: L.beak || '#4a3c34' },
  );
}

export function createDotPigeonCache({ max = 2400 } = {}) {
  const map = new Map();
  const sprite = (look, di, ps, scale) => shootPigeon(look, (di / DIRS) * Math.PI * 2, ps.o, scale);
  return {
    get size() {
      return map.size;
    },
    sprite(look, o = {}) {
      const di = ((Math.round(((o.dir || 0) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
      const ps = cachePose(o);
      const scale = o.scale || 1;
      const key = look + '|' + di + '|' + ps.key + '|' + scale;
      let sp = map.get(key);
      if (sp) {
        map.delete(key);
        map.set(key, sp);
      } else {
        sp = sprite(look, di, ps, scale);
        map.set(key, sp);
        if (map.size > max) map.delete(map.keys().next().value);
      }
      return sp;
    },
    // c: world canvas at 1 unit = 1 px
    draw(c, x, y, look, o = {}) {
      const L = LOOKS[look] || LOOKS.basic;
      const z = o.z || 0;
      const s = (o.scale || 1) * L.s * 0.92;
      const X = Math.round(x);
      const Y = Math.round(y);
      const sh = 1 - Math.min(z, 60) / 140;
      const a = dotEllipse((L.shadow ? 8 : 6.6) * s * sh, (L.shadow ? 3.4 : 2.8) * s * sh, L.shadow || 'rgba(58,44,34,0.26)');
      c.drawImage(a.cv, X + a.ox, Y + a.oy);
      const sp = this.sprite(look, o);
      const lift = z > 2 ? Math.round(z - 3) : 0;
      c.drawImage(sp.cv, X + sp.ox, Y + sp.oy - lift);
      if (L.shine) {
        // a 1-dot twinkle on the back that grows into a small cross now and then
        const k = ((o.t || 0) * 0.7 + (o.seed || 0)) % 1;
        if (k < 0.18) {
          const bx = X - Math.round(Math.cos(o.dir || 0) * 2);
          const by = Y - Math.round(9 * s) - lift;
          c.fillStyle = '#fff6d8';
          c.fillRect(bx, by, 1, 1);
          if (k > 0.05 && k < 0.13) {
            c.fillRect(bx - 1, by, 3, 1);
            c.fillRect(bx, by - 1, 1, 3);
          }
        }
      }
    },
  };
}
