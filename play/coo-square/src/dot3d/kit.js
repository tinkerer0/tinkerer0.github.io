// Shared noise, shading and palette pieces for the dot scenes.
import { clamp } from './core.js';

const { floor, max, abs, sin } = Math;

export function hash2(x, y) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
export function hash3(x, y, z) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
export function noise2(x, y) {
  const xi = floor(x);
  const yi = floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, y, oct = 3) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// standard lit shading: lambert + a little sky from above + rim + optional gloss
export const lit = (base = 0.3, k = 0.46, sky = 0.12, gloss = 0, pow = 8) => (l, qx, qy, qz, nv, up, spec) =>
  clamp(base + k * l + sky * max(0, up) + 0.08 * (1 - nv) ** 2 + (gloss ? gloss * max(0, spec) ** pow : 0), 0.03, 0.99);

// masonry blocks on a vertical wall (world coords), rows of height rh, blocks of width bw
export const masonry = (rh = 4, bw = 9, base = 0.3, k = 0.46) => (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
  let sh = base + k * l + 0.12 * max(0, up) + 0.08 * (1 - nv) ** 2;
  if (up > 0.6) return clamp(sh, 0.03, 0.99);
  const row = floor(wy / rh);
  const fy = wy / rh - row;
  const c = (abs(wx) + abs(wz)) / bw + (row & 1) * 0.5;
  const fx = c - floor(c);
  sh += (hash3(floor(c), row, 7) - 0.5) * 0.1;
  if (fy < 0.2 || fx < 0.1) sh -= 0.14;
  else if (fy > 0.8) sh += 0.05;
  return clamp(sh, 0.03, 0.99);
};

export const ripple = (base = 0.45) => (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
  const r = sin(wx * 0.55 + wz * 0.3) * sin(wx * 0.21 - wz * 0.47);
  return clamp(base + 0.2 * l + 0.3 * max(0, spec) ** 6 + r * 0.12, 0.1, 0.98);
};

export { clamp };

// fn(x, y) sampled every `step` units over [x0, x1] × [y0, y1] and read back bilinearly: smooth,
// low-frequency noise for big world bakes at ~step² fewer evaluations (outside the box it clamps)
export function gridded(fn, x0, y0, x1, y1, step) {
  const nx = Math.ceil((x1 - x0) / step) + 2;
  const ny = Math.ceil((y1 - y0) / step) + 2;
  const g = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = fn(x0 + i * step, y0 + j * step);
  const um = nx - 1.0001;
  const vm = ny - 1.0001;
  return (x, y) => {
    let u = (x - x0) / step;
    let v = (y - y0) / step;
    u = u < 0 ? 0 : u > um ? um : u;
    v = v < 0 ? 0 : v > vm ? vm : v;
    const i = u | 0;
    const j = v | 0;
    const fu = u - i;
    const fv = v - j;
    const k = j * nx + i;
    const a = g[k];
    const b = g[k + 1];
    const c = g[k + nx];
    const d = g[k + nx + 1];
    return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
  };
}
