// Map floors painted dot by dot (1 dot = 1 game unit). No anti-aliasing, no gradients:
// every dot is one palette colour. Stone floors use cell ids: a dot whose cell differs from
// the one left/above is a joint, the row under a joint is the lit edge, and dots before the
// next joint (right/below) are the shade edge — so every stone gets a bevel for free.
// Shadows lean cool (toward violet-grey), lights lean warm, the usual hue shift.

const SQ = 0.5;

function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, scale, s) {
  const gx = x / scale;
  const gy = y / scale;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0, s);
  const b = hash(x0 + 1, y0, s);
  const c = hash(x0, y0 + 1, s);
  const d = hash(x0 + 1, y0 + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mixA = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round);
const COOL = rgb('#5e5470');
const WARM = rgb('#fff1cc');
const shade = (c, t = 0.22) => mixA(c, COOL, t);
const lite = (c, t = 0.22) => mixA(c, WARM, t);

function canvas(w, h) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return cv;
}

// a small image buffer with dot helpers
function buf(W, H) {
  const d = new Uint8ClampedArray(W * H * 4);
  const set = (x, y, c) => {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const p = (y * W + x) * 4;
    d[p] = c[0];
    d[p + 1] = c[1];
    d[p + 2] = c[2];
    d[p + 3] = 255;
  };
  const get = (x, y) => {
    const p = (y * W + x) * 4;
    return [d[p], d[p + 1], d[p + 2]];
  };
  const blend = (x, y, c, t) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    set(x, y, mixA(get(x, y), c, t));
  };
  // closed dot ellipse (filled)
  const ellipse = (cx, cy, rx, ry, c) => {
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) {
      const dy = (y - cy) / ry;
      const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy)));
      for (let x = Math.round(cx) - half; x <= Math.round(cx) + half; x++) set(x, y, c);
    }
  };
  // stamp a small pattern: rows of chars, map char -> colour (space = skip)
  const stamp = (x, y, rows, pal) => {
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const ch = rows[j][i];
      if (ch !== ' ' && pal[ch]) set(x + i, y + j, pal[ch]);
    }
  };
  const done = () => {
    const cv = canvas(W, H);
    const ctx = cv.getContext('2d');
    ctx.putImageData(new ImageData(d, W, H), 0, 0);
    return cv;
  };
  return { set, get, blend, ellipse, stamp, done, W, H };
}

// paint a cell-patterned stone floor. cell(x, y) -> id (or -1 = mortar), tone(id) -> rgb
function stones(B, x0, y0, x1, y1, cell, tone, mortar, { mask, bevel = 1, speck = 0.03, seed = 1, k = 1 } = {}) {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (mask && !mask(x, y)) continue;
      const id = cell(x, y);
      if (id === -1 || id !== cell(x - 1, y) || id !== cell(x, y - 1)) {
        let m = mortar;
        if (hash(x, y, seed + 7) < 0.06) m = shade(mortar, 0.12);
        B.set(x, y, m);
        continue;
      }
      let c = tone(id);
      const right = cell(x + 1, y) !== id;
      const below = cell(x, y + 1) !== id;
      const lit = cell(x, y - 2) !== id || cell(x - 2, y) !== id;
      if (bevel && (right || below)) c = shade(c, 0.16 * k);
      else if (bevel && lit) c = lite(c, 0.18 * k);
      else {
        const r = hash(x, y, seed);
        if (r < speck) c = shade(c, 0.1);
        else if (r > 1 - speck) c = lite(c, 0.12);
      }
      B.set(x, y, c);
    }
  }
}
const pickTone = (tones, id, s = 3) => tones[Math.floor(hash(id, id * 7, s) * tones.length)];

// worn patches, chips and cracks on top of a stone floor
function wear(B, cellAt, x0, y0, x1, y1, seed, base) {
  for (let i = 0; i < (x1 - x0) * (y1 - y0) * 0.0009; i++) {
    // a hairline crack: 3–6 dots wandering diagonally
    let x = x0 + Math.floor(hash(i, 1, seed) * (x1 - x0));
    let y = y0 + Math.floor(hash(i, 2, seed) * (y1 - y0));
    const id = cellAt(x, y);
    const len = 3 + Math.floor(hash(i, 3, seed) * 4);
    const dx = hash(i, 4, seed) < 0.5 ? 1 : -1;
    for (let k = 0; k < len; k++) {
      if (cellAt(x, y) !== id) break;
      B.set(x, y, shade(B.get(x, y), 0.3));
      if (hash(i, k, seed + 9) < 0.6) x += dx;
      y += 1;
    }
  }
  // stains: low-frequency blotches, posterised to one darker step
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const n = vnoise(x, y, 22, seed + 3) * 0.7 + vnoise(x, y, 6, seed + 4) * 0.3;
    if (n > 0.74) B.set(x, y, shade(B.get(x, y), 0.1));
    else if (n < 0.2) B.set(x, y, lite(B.get(x, y), 0.06));
  }
  void base;
}

function leaves(B, n, seed, x0, y0, x1, y1, cols) {
  const shapes = [['ab', ' b'], ['ab'], ['a', 'b'], [' a', 'ab']];
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.floor(hash(i, 11, seed) * (x1 - x0));
    const y = y0 + Math.floor(hash(i, 12, seed) * (y1 - y0));
    const c = cols[i % cols.length];
    B.stamp(x, y, shapes[i % shapes.length], { a: c, b: shade(c, 0.25) });
  }
}
function pebble(B, x, y, c) {
  B.set(x, y, lite(c, 0.25));
  B.set(x + 1, y, c);
  B.set(x, y + 1, shade(c, 0.2));
  B.set(x + 1, y + 1, shade(c, 0.35));
}

// ---------------------------------------------------------------- plaza
function plaza(W, H, top) {
  const B = buf(W, H);
  const fx = Math.round(W / 2);
  const fy = top + 42;
  const RX = 94;
  const RY = 47;
  const tones = ['#d1c3a7', '#cabb9e', '#d6c9b0', '#c6b699', '#cfc0a2'].map(rgb);
  const ringTones = ['#c2b294', '#cbbc9f', '#bcac8e'].map(rgb);
  const mortar = rgb('#a5967b');
  const inRing = (x, y) => ((x - fx) / RX) ** 2 + ((y - fy) / RY) ** 2 < 1;
  // a band of darker kerb stones down both sides
  const kerb = (x) => x < 10 || x >= W - 10;
  const slab = (x, y) => {
    if (inRing(x, y)) return -2;
    if (kerb(x)) return 900000 + Math.floor(y / 9) * 2 + (x < 10 ? 0 : 1);
    const row = Math.floor(y / 9);
    const off = row % 2 ? 9 : 0;
    const col = Math.floor((x + off) / 18);
    // every so often a slab is split into two small setts
    const id = row * 1000 + col;
    if (hash(col, row, 5) < 0.14) return id * 2 + (((x + off) % 18) < 9 ? 0 : 1);
    return id * 2;
  };
  const ring = (x, y) => {
    if (!inRing(x, y)) return -3;
    const dx = (x - fx) / RX;
    const dy = (y - fy) / RY;
    const r = Math.hypot(dx, dy);
    const ri = Math.min(5, Math.floor(r * 6));
    const n = 8 + ri * 7;
    const a = (Math.atan2(dy, dx) / (Math.PI * 2) + 0.5 + ri * 0.13) % 1;
    return 500000 + ri * 100 + Math.floor(a * n);
  };
  const cellAt = (x, y) => (inRing(x, y) ? ring(x, y) : slab(x, y));
  stones(B, 0, 0, W, H, cellAt, (id) => (id >= 900000 ? shade(pickTone(tones, id), 0.12) : id >= 500000 ? pickTone(ringTones, id) : pickTone(tones, id)), mortar, { seed: 11 });
  wear(B, cellAt, 0, top - 20, W, H, 21);
  // worn walking line: from the bottom centre up to the fountain, slightly lighter
  for (let y = fy + RY; y < H; y++) for (let x = 0; x < W; x++) {
    const cx = fx + Math.sin(y * 0.018) * 14;
    const d = Math.abs(x - cx) / (26 + vnoise(x, y, 14, 4) * 14);
    if (d < 1 && hash(x, y, 31) > d * 0.8) B.set(x, y, lite(B.get(x, y), 0.07));
  }
  // drain grate
  const gx = Math.round(W * 0.7);
  const gy = Math.round(H * 0.62);
  B.stamp(gx, gy, ['oooooooooooo', 'o.o.o.o.o.oo', 'o.o.o.o.o.oo', 'o.o.o.o.o.oo', 'oooooooooooo'], { o: rgb('#4f4840'), '.': rgb('#2e2620') });
  // chalk hopscotch
  const hx = Math.round(W * 0.16);
  const hy = Math.round(H * 0.7);
  const chalk = rgb('#f3eee2');
  const box = (x, y) => {
    for (let i = 0; i < 9; i++) {
      B.blend(x + i, y, chalk, 0.75);
      B.blend(x + i, y + 6, chalk, 0.75);
    }
    for (let j = 0; j < 7; j++) {
      B.blend(x, y + j, chalk, 0.75);
      B.blend(x + 8, y + j, chalk, 0.75);
    }
  };
  box(hx, hy);
  box(hx, hy - 6);
  box(hx - 4, hy - 12);
  box(hx + 4, hy - 12);
  box(hx, hy - 18);
  B.stamp(hx + 3, hy - 16, ['ccc', 'c c', 'ccc'], { c: rgb('#e3c2c9') });
  // a few gum spots, pebbles, leaves
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(hash(i, 1, 41) * W);
    const y = top + Math.floor(hash(i, 2, 41) * (H - top));
    if (inRing(x, y)) continue;
    B.stamp(x, y, ['gg', 'gs'], { g: rgb('#b7aa90'), s: rgb('#a89a80') });
  }
  for (let i = 0; i < 18; i++) pebble(B, Math.floor(hash(i, 3, 42) * W), top + Math.floor(hash(i, 4, 42) * (H - top)), rgb('#9d8f78'));
  leaves(B, 26, 43, 0, top, W, H, ['#c98a45', '#b5a24a', '#a8692e'].map(rgb));
  return B.done();
}

// ---------------------------------------------------------------- park
function bezier(p0, p1, p2, p3, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return pts;
}
function park(W, H, top) {
  const B = buf(W, H);
  const G = ['#8fae5c', '#9ab866', '#a6c171', '#b2ca7c'].map(rgb);
  // grass: posterised two-scale noise -> organic clusters, plus mowing stripes
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = vnoise(x, y, 18, 2) * 0.55 + vnoise(x, y, 5, 3) * 0.3 + hash(x, y, 4) * 0.15;
    const stripe = Math.floor((x + y * 0.45) / 30) % 2 ? 0.06 : -0.02;
    const k = Math.max(0, Math.min(3, Math.floor((n + stripe) * 4.4 - 0.6)));
    B.set(x, y, G[k]);
  }
  // pond (top right), drawn into the floor
  const px = W - 46;
  const py = top + 46;
  const PR = 60;
  const PRY = 28;
  B.ellipse(px, py + 1, PR + 2, PRY + 2, rgb('#6f8a4e'));
  // rim stones around the water
  for (let y = py - PRY - 1; y <= py + PRY + 1; y++) for (let x = px - PR - 1; x <= px + PR + 1; x++) {
    const r = Math.hypot((x - px) / PR, (y - py) / PRY);
    if (r > 1 || r < 0.86) continue;
    const a = Math.floor(((Math.atan2(y - py, x - px) / (Math.PI * 2)) + 0.5) * 34);
    const edge = Math.floor(((Math.atan2(y - py, x + 1 - px) / (Math.PI * 2)) + 0.5) * 34) !== a;
    const c = rgb(['#b9b2a2', '#aca596', '#c4bdad'][a % 3]);
    B.set(x, y, edge ? rgb('#7d7666') : y < py ? lite(c, 0.12) : c);
  }
  for (let y = py - PRY; y <= py + PRY; y++) for (let x = px - PR; x <= px + PR; x++) {
    const r = Math.hypot((x - px) / (PR * 0.86), (y - py) / (PRY * 0.86));
    if (r >= 1) continue;
    let c = rgb('#5b97ad');
    if (r > 0.86 && y < py) c = rgb('#4a7f97'); // shade under the far rim
    else if (vnoise(x, y, 9, 5) > 0.68) c = rgb('#6aa6bb');
    B.set(x, y, c);
  }
  // highlight dashes on the water
  for (let i = 0; i < 16; i++) {
    const x = px - 40 + Math.floor(hash(i, 1, 51) * 70);
    const y = py - 14 + Math.floor(hash(i, 2, 51) * 24);
    if (Math.hypot((x - px) / (PR * 0.8), (y - py) / (PRY * 0.8)) > 1) continue;
    const len = 2 + Math.floor(hash(i, 3, 51) * 4);
    for (let k = 0; k < len; k++) B.set(x + k, y, rgb('#a7d3df'));
  }
  // lily pads: little notched discs
  for (const [lx, ly] of [[px - 30, py + 6], [px - 18, py + 12], [px + 8, py + 9], [px + 24, py - 2], [px - 6, py - 8]]) {
    B.stamp(lx - 3, ly - 1, [' llll ', 'lLLl.L', 'lLLLLL', ' dddd '], { l: rgb('#7fae5a'), L: rgb('#689a48'), d: rgb('#4f7c3a'), '.': rgb('#5b97ad') });
  }
  B.stamp(px - 17, py + 10, ['p', 'P'], { p: rgb('#f3c9d6'), P: rgb('#e9a4b9') });
  // dirt path across the lower third
  const path = bezier([-12, H * 0.78], [W * 0.3, H * 0.66], [W * 0.6, H * 0.92], [W + 12, H * 0.8], 80);
  const dirt = ['#c19a6b', '#b88f60', '#caa678'].map(rgb);
  const y0 = Math.floor(H * 0.6);
  for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) {
    let dmin = 1e9;
    for (const [qx, qy] of path) {
      const d = (qx - x) ** 2 + (qy - y) ** 2;
      if (d < dmin) dmin = d;
    }
    const d = Math.sqrt(dmin);
    const w = 11 + (vnoise(x, y, 7, 6) - 0.5) * 4;
    if (d < w) {
      const n = vnoise(x, y, 6, 7) * 0.7 + hash(x, y, 8) * 0.3;
      let c = dirt[n < 0.38 ? 1 : n > 0.66 ? 2 : 0];
      if (d > w - 1.2) c = rgb('#9c7a52'); // trodden edge
      B.set(x, y, c);
      if (hash(x, y, 9) < 0.012) pebble(B, x, y, rgb('#a5917a'));
    } else if (d < w + 1.4) {
      B.set(x, y, shade(B.get(x, y), 0.18)); // grass lip
    }
  }
  // flower beds
  for (const [bx, by] of [[40, Math.round(H * 0.4)], [W - 52, Math.round(H * 0.55)]]) {
    B.ellipse(bx, by + 1, 23, 10, rgb('#6e5138'));
    B.ellipse(bx, by, 22, 9, rgb('#86654a'));
    for (let i = 0; i < 26; i++) {
      const a = hash(i, 1, bx) * Math.PI * 2;
      const rr = Math.sqrt(hash(i, 2, bx));
      const x = Math.round(bx + Math.cos(a) * rr * 18);
      const y = Math.round(by + Math.sin(a) * rr * 7);
      const fc = rgb(['#e05a4a', '#f2d06b', '#b79ce0', '#f6f1e4'][i % 4]);
      B.stamp(x - 1, y - 1, [' f ', 'fcf', 'gfg', ' g '], { f: fc, c: rgb('#f7e7a0'), g: rgb('#5f8a46') });
    }
  }
  // grass tufts + a few daisies
  const tuftA = [' l l', 'dldl', 'dddd'];
  const tuftB = ['l  l', 'dl d', 'ddd'];
  for (let i = 0; i < 420; i++) {
    const x = Math.floor(hash(i, 1, 61) * W);
    const y = Math.floor(hash(i, 2, 61) * H);
    const c = B.get(x, y);
    if (c[2] > c[1] || c[0] > c[1]) continue; // only on grass
    B.stamp(x, y, i % 3 ? tuftA : tuftB, { l: rgb('#c3d68e'), d: rgb('#7a9a4c') });
  }
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(hash(i, 3, 62) * W);
    const y = top + Math.floor(hash(i, 4, 62) * (H - top));
    const c = B.get(x, y);
    if (c[2] > c[1] || c[0] > c[1]) continue;
    B.stamp(x, y, [' w ', 'wyw', ' w '], { w: rgb('#f6f1e4'), y: rgb('#f2d06b') });
  }
  return B.done();
}

// ---------------------------------------------------------------- market
function market(W, H, top) {
  const B = buf(W, H);
  const tones = ['#d3a67b', '#cc9d71', '#d9b088', '#c89769', '#d6aa80'].map(rgb);
  const mortar = rgb('#b38a63');
  // cobbles: rows of 5, each row its own random start and stone widths 6–9, cut corners
  const rows = [];
  for (let r = 0; r * 5 < H + 5; r++) {
    const xs = [];
    let x = -Math.floor(hash(r, 0, 74) * 9);
    while (x < W + 10) {
      xs.push(x);
      x += 6 + Math.floor(hash(r, xs.length, 75) * 4);
    }
    rows.push(xs);
  }
  const cell = (x, y) => {
    if (y < 0) y = 0;
    const row = Math.floor(y / 5);
    const xs = rows[Math.min(row, rows.length - 1)];
    let col = 0;
    while (col + 1 < xs.length && xs[col + 1] <= x) col++;
    const lx = x - xs[col];
    const wdt = (xs[col + 1] ?? xs[col] + 8) - xs[col];
    const ly = y % 5;
    if ((lx === 1 || lx === wdt - 1) && (ly === 1 || ly === 4)) return -1;
    return row * 1000 + col;
  };
  stones(B, 0, 0, W, H, cell, (id) => pickTone(tones, id), mortar, { seed: 71, speck: 0.015, k: 0.6 });
  // damp shade under the stalls and a dry worn middle
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const n = vnoise(x, y, 30, 72);
    if (n > 0.72) B.set(x, y, shade(B.get(x, y), 0.08));
  }
  // straw, peel bits, a dropped lettuce leaf
  const bits = [['ss'], ['s', ' s'], ['pp'], ['g', 'g']];
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(hash(i, 1, 73) * W);
    const y = top + Math.floor(hash(i, 2, 73) * (H - top));
    B.stamp(x, y, bits[i % 4], { s: rgb('#ead08a'), p: rgb('#e8913c'), g: rgb('#7fae5a') });
  }
  B.stamp(Math.round(W * 0.42), Math.round(H * 0.47), [' ggg ', 'gGGGg', ' gGg '], { g: rgb('#8cbd62'), G: rgb('#6c9e48') });
  // a few stones gone: packed earth with grass in the cracks
  for (const [cx, cy, rx, ry] of [[W * 0.16, H * 0.62, 9, 4], [W * 0.82, H * 0.34, 7, 3], [W * 0.58, H * 0.8, 6, 3]]) {
    for (let y = Math.round(cy - ry); y <= cy + ry; y++) for (let x = Math.round(cx - rx); x <= cx + rx; x++) {
      const r = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + (vnoise(x, y, 3, 76) - 0.5) * 0.5;
      if (r > 1) continue;
      B.set(x, y, r > 0.75 ? rgb('#8a6446') : hash(x, y, 77) < 0.12 ? rgb('#86ad5a') : rgb(hash(x, y, 78) < 0.5 ? '#9d7652' : '#a98260'));
    }
  }
  // puddle by the drain: still water reflecting the sky
  {
    const cx = Math.round(W * 0.34);
    const cy = Math.round(H * 0.42);
    B.ellipse(cx, cy, 17, 5, rgb('#8b6a4e'));
    B.ellipse(cx, cy, 16, 4, rgb('#9fb8c0'));
    for (let k = -9; k < 4; k++) B.set(cx + k, cy - 2, rgb('#c9dde0'));
    for (let k = 2; k < 8; k++) B.set(cx + k, cy + 1, rgb('#c9dde0'));
    for (let k = -14; k < 14; k++) B.set(cx + k, cy + 4, rgb('#7c9aa5'));
  }
  // round iron drain cover
  {
    const cx = Math.round(W * 0.5);
    const cy = Math.round(H * 0.66);
    B.ellipse(cx, cy + 1, 9, 5, rgb('#2e2620'));
    B.ellipse(cx, cy, 8, 4, rgb('#5c5650'));
    for (let k = -6; k <= 6; k += 3) for (let j = -2; j <= 2; j++) B.set(cx + k, cy + j, rgb('#47423d'));
    for (let k = -6; k < 5; k++) B.set(cx + k, cy - 3, rgb('#78716a'));
  }
  return B.done();
}

// ---------------------------------------------------------------- station
function station(W, H, top) {
  const B = buf(W, H);
  const edge = top + 56;
  // gravel bed
  for (let y = 0; y < edge - 4; y++) for (let x = 0; x < W; x++) {
    const n = hash(x >> 1, y >> 1, 81) * 0.6 + hash(x, y, 82) * 0.4;
    B.set(x, y, rgb(n < 0.3 ? '#7e776d' : n < 0.7 ? '#8c857a' : '#9c958a'));
  }
  for (let i = 0; i < 260; i++) pebble(B, Math.floor(hash(i, 1, 83) * W), Math.floor(hash(i, 2, 83) * (edge - 6)), rgb(hash(i, 3, 83) < 0.5 ? '#a49d91' : '#8a8378'));
  // sleepers
  for (let x = -4; x < W + 8; x += 14) {
    for (let y = edge - 26; y < edge - 4; y++) for (let k = 0; k < 8; k++) {
      let c = rgb('#7b5a3e');
      if (k === 0 || y === edge - 26) c = rgb('#2e2620');
      else if (k === 7 || y === edge - 5) c = rgb('#5a3f2c');
      else if (y === edge - 25) c = rgb('#9a7552');
      else if ((y + x) % 5 === 0 && k > 1 && k < 6) c = rgb('#6c4d35'); // grain
      B.set(x + k, y, c);
    }
  }
  // rails
  for (const ry of [edge - 21, edge - 9]) {
    for (let x = 0; x < W; x++) {
      B.set(x, ry - 1, rgb('#2e2620'));
      B.set(x, ry, rgb('#d6dae0'));
      B.set(x, ry + 1, rgb('#8d96a3'));
      B.set(x, ry + 2, rgb('#2e2620'));
      if (x % 14 === 3) {
        B.set(x, ry + 3, rgb('#4f565f'));
        B.set(x + 1, ry + 3, rgb('#4f565f'));
      }
    }
  }
  // platform lip + tactile strip
  for (let x = 0; x < W; x++) {
    B.set(x, edge - 4, rgb('#2e2620'));
    B.set(x, edge - 3, rgb('#e1ddd4'));
    B.set(x, edge - 2, rgb('#d2cec5'));
    B.set(x, edge - 1, rgb('#b9b5ac'));
    for (let y = edge; y < edge + 9; y++) B.set(x, y, rgb('#e2b73b'));
  }
  for (let x = 1; x < W; x += 4) for (const dy of [1, 5]) {
    const ox = dy === 5 ? 2 : 0;
    B.set(x + ox, edge + dy, rgb('#f2d06b'));
    B.set(x + ox + 1, edge + dy, rgb('#f2d06b'));
    B.set(x + ox, edge + dy + 1, rgb('#c3961f'));
    B.set(x + ox + 1, edge + dy + 1, rgb('#c3961f'));
  }
  // concrete slabs
  const tones = ['#bcb8af', '#b6b2a9', '#c2beb5'].map(rgb);
  const cell = (x, y) => {
    if (y < edge + 9) return -5;
    const row = Math.floor((y - edge - 9) / 22);
    const col = Math.floor((x + (row % 2 ? 22 : 0)) / 44);
    return row * 100 + col;
  };
  stones(B, 0, edge + 9, W, H, cell, (id) => pickTone(tones, id), rgb('#a29e95'), { seed: 84, speck: 0.05 });
  wear(B, cell, 0, edge + 10, W, H, 85);
  // boarding marks (painted chevrons)
  const paint = rgb('#eeeae0');
  for (const bx of [Math.round(W * 0.28), Math.round(W * 0.72)]) {
    for (let i = 0; i < 3; i++) {
      const by = edge + 16 + i * 7;
      for (let k = -9; k <= 9; k++) {
        const yy = by + Math.round((9 - Math.abs(k)) * 0.5);
        B.blend(bx + k, yy, paint, 0.85);
        B.blend(bx + k, yy + 1, paint, 0.85);
      }
    }
  }
  // platform number
  const nx = Math.round(W * 0.12);
  const ny = H - 70;
  B.stamp(nx, ny, [' 333 ', '3   3', '    3', '  33 ', '    3', '3   3', ' 333 '].map((r) => r.replace(/3/g, 'n')), { n: paint });
  // gum + stains
  for (let i = 0; i < 50; i++) {
    const x = Math.floor(hash(i, 1, 86) * W);
    const y = edge + 12 + Math.floor(hash(i, 2, 86) * (H - edge - 12));
    B.stamp(x, y, ['gg', 'gs'], { g: rgb('#a8a49b'), s: rgb('#98948b') });
  }
  return B.done();
}

export function buildDotGround(mapId, W, H, top = 74) {
  if (mapId === 'park') return park(W, H, top);
  if (mapId === 'market') return market(W, H, top);
  if (mapId === 'station') return station(W, H, top);
  return plaza(W, H, top);
}
export { SQ };
