// Night maps' light layers as pixels (pure math, no DOM): baked in the worker (bake-worker.js) with the
// map, or on the page when there is no worker.
// ---------- night maps: a light map over everything drawn (pigeons too) ----------
// Baked once per map: a multiply layer (cool ambient + warm pools on the ground and round the
// lamps) and an add layer (each lamp's own glow), in a few steps with a 4×4 Bayer threshold so the
// light falls off in dot bands like the art. lights: { x, y (ground under it), h, r, rgb, k, core,
// coreRgb }
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export function nightPixels(W, H, night, lights) {
  const n = W * H;
  const amb = night.ambient || [0.46, 0.5, 0.74];
  const L = [new Float32Array(n).fill(amb[0]), new Float32Array(n).fill(amb[1]), new Float32Array(n).fill(amb[2])];
  const A = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  // f(d²) added inside an ellipse (rx, ry) round (cx, cy)
  const pool = (T, cx, cy, rx, ry, k, rgb, pw) => {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(W - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(H - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / ry;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const f = k * Math.pow(1 - Math.sqrt(d2), pw);
        const i = y * W + x;
        T[0][i] += f * rgb[0];
        T[1][i] += f * rgb[1];
        T[2][i] += f * rgb[2];
      }
    }
  };
  for (const l of lights) {
    const warm = l.rgb || [1, 0.72, 0.42];
    if (l.r > 0) pool(L, l.x, l.y, l.r, l.r / 2, l.k ?? 0.8, warm, 1.6);
    const ly = l.y - (l.h || 0) * 0.866;
    if (l.h > 0 && l.r > 0) pool(L, l.x, ly + 4, l.r * 0.45, l.r * 0.45, (l.k ?? 0.8) * 0.8, [1, 0.84, 0.62], 1.6);
    if (l.core > 0) pool(A, l.x, ly, l.core, l.core, 0.42, l.coreRgb || warm, 2);
  }
  const mk = (T) => {
    const d = new Uint8ClampedArray(W * H * 4);
    const STEP = 1 / 7;
    for (let y = 0, i = 0; y < H; y++) {
      for (let x = 0; x < W; x++, i++) {
        const t = BAYER4[(y & 3) * 4 + (x & 3)];
        const o = i * 4;
        for (let ch = 0; ch < 3; ch++) d[o + ch] = Math.min(1, Math.floor(T[ch][i] / STEP + t) * STEP) * 255;
        d[o + 3] = 255;
      }
    }
    return { w: W, h: H, data: d };
  };
  return { mul: mk(L), add: lights.some((l) => l.core > 0) ? mk(A) : null };
}
