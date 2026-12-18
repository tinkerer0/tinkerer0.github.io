// Dot camera: shoot a vector drawing as pixel art (1 dot = 1 game unit).
// The drawing is rendered SS× larger; each dot takes the majority colour of its SS×SS block
// (flat cel bands survive, anti-aliased edges lose). Feature markers (eye #ff00ff, beak
// #00ff00) are protected so a 1-dot eye / beak never disappears. One 1-dot outline goes
// around the outside only; no inner lines.

export const SS = 4;
const OUT = [0x2e, 0x26, 0x20];

export function makeCanvas(w, h) {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return cv;
}
const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// draw(c): vector drawing in world units. Box (ox, oy, w, h) in dots/world units.
// opts: { eye: '#rrggbb' | null, beak: '#rrggbb' | null, outline: true, min: 0.45, clean: true, raw: false }
// returns { cv, w, h, ox, oy, eyes, beaks } — cv is w×h, one pixel per dot.
export function shoot(draw, ox, oy, w, h, opts = {}) {
  const W = w * SS;
  const H = h * SS;
  const big = makeCanvas(W, H);
  const c = big.getContext('2d');
  c.setTransform(SS, 0, 0, SS, -ox * SS, -oy * SS);
  draw(c);
  const src = c.getImageData(0, 0, W, H).data;
  const n = w * h;
  const SHADOW = -4;
  const NEED = -6;
  const col = new Int32Array(n).fill(-1); // packed rgb or -1 transparent
  const alt = new Int32Array(n).fill(-1);
  const eyeN = new Uint8Array(n);
  const beakN = new Uint8Array(n);
  const keys = new Int32Array(SS * SS);
  const cnt = new Int32Array(SS * SS);
  const minOpaque = Math.ceil((opts.min ?? 0.45) * SS * SS);
  const beakOn = opts.beak !== false; // props pass beak: false (their greens are plants)
  for (let by = 0; by < h; by++) {
    for (let bx = 0; bx < w; bx++) {
      let m = 0;
      let opaque = 0;
      let e = 0;
      let g = 0;
      let sh = 0;
      for (let sy = 0; sy < SS; sy++) {
        let i = ((by * SS + sy) * W + bx * SS) * 4;
        for (let sx = 0; sx < SS; sx++, i += 4) {
          if (src[i + 3] < 128) continue;
          opaque++;
          const r = src[i];
          const gg = src[i + 1];
          const b = src[i + 2];
          // markers by hue, so anti-aliased marker edges count too (no natural colour is
          // this saturated magenta / green in the game)
          if (r === 1 && gg === 2 && b === 3) {
            sh++; // shadow key
            continue;
          }
          const mn = r < b ? r : b;
          if (mn > 50 && gg < mn * 0.62 && Math.abs(r - b) < 80) {
            e++;
            continue;
          }
          const mx = r > b ? r : b;
          if (beakOn && gg - mx > 60 && gg > mx * 1.6) {
            g++;
            continue;
          }
          const k = (r << 16) | (gg << 8) | b;
          let j = 0;
          while (j < m && keys[j] !== k) j++;
          if (j === m) {
            keys[m] = k;
            cnt[m++] = 0;
          }
          cnt[j]++;
        }
      }
      const id = by * w + bx;
      eyeN[id] = e;
      beakN[id] = g;
      if (opaque < minOpaque) continue;
      if (opaque - sh - e - g < minOpaque && sh >= e + g) {
        col[id] = SHADOW;
        continue;
      }
      let best = -1;
      let bc = 0;
      for (let j = 0; j < m; j++) if (cnt[j] > bc) {
        bc = cnt[j];
        best = keys[j];
      }
      // a colour seen once is an anti-aliased blend; near markers, let a neighbour decide
      col[id] = bc < 2 && e + g > 0 ? NEED : best;
      alt[id] = best;
    }
  }
  // eyes: one dot per local maximum of eye samples (two eyes 3 dots apart stay two)
  const eyes = [];
  const eyeSet = new Set();
  for (let i = 0; i < n; i++) {
    const v = eyeN[i];
    if (v < 3) continue;
    const x = i % w;
    const y = (i / w) | 0;
    let best = true;
    for (let dy = -1; dy <= 1 && best; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const u = eyeN[yy * w + xx];
      if (u > v || (u === v && yy * w + xx < i)) {
        best = false;
        break;
      }
    }
    if (best) {
      eyes.push(i);
      eyeSet.add(i);
    }
  }
  // beak: per 4-connected cluster its strongest block not taken by an eye, plus mostly-beak blocks
  const beaks = [];
  {
    const seen = new Uint8Array(n);
    const full = Math.ceil(SS * SS * 0.45);
    for (let i = 0; i < n; i++) {
      if (seen[i] || beakN[i] < 1) continue;
      const stack = [i];
      seen[i] = 1;
      const comp = [];
      while (stack.length) {
        const q = stack.pop();
        comp.push(q);
        const qx = q % w;
        for (const nb of [q - w, q + w, qx > 0 ? q - 1 : -1, qx < w - 1 ? q + 1 : -1]) {
          if (nb < 0 || nb >= n || seen[nb] || beakN[nb] < 1) continue;
          seen[nb] = 1;
          stack.push(nb);
        }
      }
      let bi = -1;
      let total = 0;
      for (const q of comp) {
        total += beakN[q];
        if (!eyeSet.has(q) && (bi < 0 || beakN[q] > beakN[bi])) bi = q;
      }
      if (total < 4 || bi < 0) continue; // a sliver of beak peeking past the head: not a beak
      for (const q of comp) if (!eyeSet.has(q) && (q === bi || beakN[q] >= full)) beaks.push(q);
    }
  }
  const MARK_EYE = -2;
  const MARK_BEAK = -3;
  for (const q of beaks) col[q] = MARK_BEAK;
  for (const q of eyes) col[q] = MARK_EYE;
  // blocks that were all marker but not picked: fill from a neighbour
  for (let i = 0; i < n; i++) {
    if (col[i] !== NEED && ((col[i] !== -1 && col[i] !== SHADOW) || (eyeN[i] + beakN[i]) < minOpaque)) continue;
    const x = i % w;
    for (const nb of [i - 1, i + 1, i - w, i + w]) {
      if (nb < 0 || nb >= n || (nb === i - 1 && x === 0) || (nb === i + 1 && x === w - 1)) continue;
      if (col[nb] >= 0) {
        col[i] = col[nb];
        break;
      }
    }
    if (col[i] === NEED) col[i] = alt[i];
  }
  // orphan dots: a dot whose four neighbours all share another colour takes that colour
  if (opts.clean !== false) {
    const copy = col.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = copy[i];
      if (v < 0 && v !== SHADOW) continue;
      const a = copy[i - 1];
      if ((a < 0 && a !== SHADOW) || a === v) continue;
      if (copy[i + 1] === a && copy[i - w] === a && copy[i + w] === a) col[i] = a;
    }
  }
  // write out + outer outline
  const cv = makeCanvas(w, h);
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const eyeC = opts.eye ? hex(opts.eye) : OUT;
  const beakC = typeof opts.beak === 'string' ? hex(opts.beak) : [0x4a, 0x3c, 0x34];
  const outline = opts.outline !== false;
  const solid = (j) => col[j] !== -1 && col[j] !== SHADOW;
  for (let i = 0; i < n; i++) {
    const v = col[i];
    const p = i * 4;
    if (v === -1 || v === SHADOW) {
      const x = i % w;
      const near = outline && ((x > 0 && solid(i - 1)) || (x < w - 1 && solid(i + 1)) || (i >= w && solid(i - w)) || (i + w < n && solid(i + w)));
      if (near) {
        d[p] = OUT[0];
        d[p + 1] = OUT[1];
        d[p + 2] = OUT[2];
        d[p + 3] = 255;
      } else if (v === SHADOW) {
        d[p] = 46;
        d[p + 1] = 38;
        d[p + 2] = 32;
        d[p + 3] = 66;
      }
      continue;
    }
    const rgb = v === MARK_EYE ? eyeC : v === MARK_BEAK ? beakC : [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    d[p] = rgb[0];
    d[p + 1] = rgb[1];
    d[p + 2] = rgb[2];
    d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { cv, w, h, ox, oy, eyes: eyes.length, beaks: beaks.length };
}

// find the bounding box of a drawing (world units), cheaply at 1×
export function bounds(draw, ox, oy, w, h, pad = 2) {
  const cv = makeCanvas(w, h);
  const c = cv.getContext('2d');
  c.setTransform(1, 0, 0, 1, -ox, -oy);
  draw(c);
  const d = c.getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  return { ox: ox + x0 - pad, oy: oy + y0 - pad, w: x1 - x0 + 1 + pad * 2, h: y1 - y0 + 1 + pad * 2 };
}
