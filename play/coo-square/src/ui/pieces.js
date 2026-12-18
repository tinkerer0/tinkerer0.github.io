// Direction 2 "땅 위에" (design/ui-hq d2, lettering B from design/ui-font) with the buttons of
// design/ui-btn B (2026-12-15 Jinwoo "나무판 좋고"): no panels; whatever can be pressed is a board of
// crust wood like the start signpost — a plinth with the name (or a symbol) on its face, the thing
// standing on top, prices on boards of their own. The shop is a paved terrace with a round of setts
// under each piece; the aviary tray is a sky island's meadow.
// Pieces return { dots, ax, ay } (the image and where it stands) or { dots, m } (marks in it).
import { bake, Dots, loaf3, boards, plain, glossy, metal, K, TAU, model, ball, box, frustum, convex, blob3, sdTorus, raw, lit, clamp, fbm2, hash2, rotZ, rotY, I3, setLift, DECOR_ART, skin3, masonry, G, inked, glyphMask, pigeonIcon } from './kit3d.js';
import { M } from '../dot3d/view.js';

const { floor, max, min, sin, cos, PI, hypot, round, atan2 } = Math;
const GROUND = { h: 0 };
// trim an image and move its anchor with it
const anchored = (img, ax, ay) => {
  const t = Dots.of(img).trim();
  return { dots: t.dots, ax: round(ax - t.x), ay: round(ay - t.y) };
};

// ---------- the button stone: a low drum of pale stone on a granite step, a brass ring in its top ----------
export const STONE_H = 7;
function buttonStone(X, gx, gy, r) {
  const { P, U } = X;
  const o = X.ord();
  raw(P.granite, o);
  frustum(G(gx, gy, 0), G(gx, gy, 2.2), r + 3, r + 3, masonry(2.2, 9, 0.3, 0.46));
  raw(P.white, o);
  frustum(G(gx, gy, 2.2), G(gx, gy, STONE_H - 1.2), r, r, masonry(2.4, 11, 0.32, 0.44));
  model(G(gx, gy, STONE_H - 1.2));
  blob3([0, 0, 0], r + 2, (x, y, z) => sdTorus(x, y, z, r - 0.6, 1.3), lit(0.38, 0.42, 0.2), { steps: 32, ao: 0 });
  model();
  frustum(G(gx, gy, STONE_H - 2), G(gx, gy, STONE_H - 0.6), r - 1.2, r - 1.2, lit(0.4, 0.4, 0.2));
  raw(U.brass, X.ord());
  model(G(gx, gy, STONE_H - 0.5));
  blob3([0, 0, 0], r, (x, y, z) => sdTorus(x, y, z, r - 4.2, 0.7), lit(0.32, 0.46, 0.16, 0.6, 9), { steps: 24, ao: 0 });
  model();
}
// the stone alone; anchor: the middle of its top
export function stone(r = 17) {
  const W = r * 2 + 24;
  const H = r + 26;
  const gx = W / 2;
  const gy = H - r / 2 - 8;
  const img = bake(W, H, (X) => {
    buttonStone(X, gx, gy, r);
    X.mark('top', G(gx, gy, STONE_H));
  }, { ground: GROUND });
  const m = img.marks.top;
  return anchored(img, m[0], m[1]);
}

// ---------- the things that stand on the stones ----------
// baked alone on a shadow-catching floor (the stone's top); the cast is kept on the stone's top
// (an ellipse of radius rc round the base: G(gx, gy, 0) shows at view dot (gx, gy)). anchor: the base.
function thingBake(W, H, gx, gy, rc, draw) {
  const img = bake(W, H, draw, { ground: GROUND, clip: (x, y) => ((x - gx) / rc) ** 2 + ((y - gy) / (rc / 2)) ** 2 <= 1 });
  return anchored(img, gx, gy);
}

export function thing(name, { s = 1, rc = 15 } = {}) {
  const W = round(60 * s);
  const H = round(64 * s);
  const gx = W / 2;
  const gy = H - 12 * s;
  return thingBake(W, H, gx, gy, rc * s, (X) => {
    // a decor piece (the square's own), scaled
    if (s !== 1) setLift(0, s, G(gx, gy, 0));
    DECOR_ART[name].make(X.P, X.D, gx, gy, 0)(() => X.ord());
    setLift(0);
  });
}
// a pigeon standing (no cast: the sprite has its own feet)
export function bird(look = 'crowned', s = 1.3) {
  const d = pigeonIcon(look, s, -0.4);
  return { dots: d, ax: round(d.w / 2), ay: d.h - 3 };
}

// ---------- the signpost (start / go / open a map): an arrow board, the word painted on it ----------
// w: the board's length; post: true = on a tall post (home), false = on two short stakes (the shop's
// map). The word is the page's text, set on the board (board: its face box in the image).
export function sign(w, { post = true, h = 34, sink = 0 } = {}) {
  const PH = post ? 40 : 5;
  const W = w + 64;
  const H = h + PH + 46;
  const gx = 30; // the board's left end
  const gy = H - 14;
  const img = bake(W, H, (X) => {
    const { U, P } = X;
    const o = X.ord();
    const cy = PH / K + h / 2 / K - sink / K;
    const hx = w / 2;
    const hy = h / 2 / K;
    const c = G(gx + hx, gy, cy);
    c[2] += 3.4;
    const posts = post ? [gx + 20] : [gx + 14, gx + w - hy - 12];
    for (const px of posts) {
      raw(P.granite, o);
      if (post) frustum(G(px, gy, 0), G(px, gy, 3), 7, 6, masonry(3, 8, 0.3, 0.46));
      raw(U.oakDark, o);
      const top = cy + hy * 0.6;
      box(G(px, gy, top / 2 + (post ? 1 : 0)), [2.6, top / 2, 2.6], boards(6, 0.28, 0.46, 3));
    }
    // the arrow board: a box with a pointed right end (shading by row only, no grain along it)
    raw(U.crust, X.ord());
    const tip = hy;
    const l = hypot(1, tip / hy);
    convex(c, [[-1, 0, 0, hx], [0, 1, 0, hy], [0, -1, 0, hy], [0, 0, 1, 1.8], [0, 0, -1, 1.8], [1 / l, tip / hy / l, 0, hx / l], [1 / l, -(tip / hy) / l, 0, hx / l]], (l2, qx, qy, qz, nv, up) => clamp(0.34 + 0.46 * l2 + 0.12 * max(0, up) + (fbm2(qx * 0.05, qy * 0.9, 2) - 0.5) * 0.08, 0.03, 0.97), I3, hx + hy, [hx, hy, 1.8]);
    raw(P.iron, X.ord());
    for (const px of posts) for (const k of [0.5, -0.5]) ball([px, c[1] + hy * k, c[2] + 2], 0.9, metal);
    X.mark('a', [gx, c[1] + hy, c[2] + 1.8]);
    X.mark('b', [gx + w - tip, c[1] - hy, c[2] + 1.8]);
  }, { ground: GROUND });
  const a = img.marks.a;
  const b = img.marks.b;
  const t = Dots.of(img).trim();
  // the face where the word goes (left/top/width/height in the trimmed image)
  return { dots: t.dots, face: [round(a[0] - t.x), round(a[1] - t.y), round(b[0] - a[0]), round(b[1] - a[1])] };
}

// ---------- the button board: a plinth of crust wood on a granite step ----------
// w wide, d deep, h high (pressed: 5 lower, its face with it); tone: crust, ash (can't pay), the
// name or a symbol goes on its front face. marks: foot (the middle of its foot on the ground),
// top (where a thing stands), a / b (the front face box, top left / bottom right)
const woodSh = (l2, qx, qy, qz, nv, up) => clamp(0.34 + 0.46 * l2 + 0.12 * max(0, up) + (fbm2(qx * 0.05, qy * 0.9, 2) - 0.5) * 0.08, 0.03, 0.97);
export const PLINTH_DROP = 5;
export function plinth(w, { h = 26, d = 16, pressed = false, tone = 'crust' } = {}) {
  const HH = pressed ? h - PLINTH_DROP : h;
  const W = w + 26;
  const H = HH + d / 2 + 30;
  const gx = W / 2;
  const gy = H - d / 4 - 10;
  const img = bake(W, H, (X) => {
    const { U, P } = X;
    if (!X.ash) X.ash = M('2a2420 3e342c 564a3e 6e6050 867864 9e9078 b6a88e', '1a1410', 0.2, 0.1);
    raw(P.granite, X.ord());
    box(G(gx, gy, 1), [w / 2 + 3, 1, d / 2 + 3], masonry(2, 9, 0.3, 0.46));
    raw(tone === 'ash' ? X.ash : U.crust, X.ord());
    const c = G(gx, gy, HH / 2 + 1);
    box(c, [w / 2, HH / 2 - 1, d / 2], woodSh);
    // a seam under the top rail, nails at the corners
    raw(U.crustD, X.ord());
    box([c[0], HH - 1.2, c[2] + d / 2 + 0.25], [w / 2 - 1, 0.5, 0.3], () => 0.2);
    raw(P.iron, X.ord());
    for (const k of [-1, 1]) ball([gx + k * (w / 2 - 3), HH - 4, c[2] + d / 2 + 0.6], 0.9, lit(0.3, 0.5, 0.2, 0.6, 10));
    X.mark('foot', G(gx, gy, 0));
    X.mark('top', G(gx, gy, HH));
    X.mark('a', [gx - w / 2 + 3, HH - 1.6, c[2] + d / 2]);
    X.mark('b', [gx + w / 2 - 3, 2.4, c[2] + d / 2]);
  }, { ground: GROUND });
  const t = Dots.of(img).trim();
  const m = {};
  for (const [k, v] of Object.entries(img.marks)) m[k] = [round(v[0] - t.x), round(v[1] - t.y)];
  return { dots: t.dots, m };
}

// ---------- the shop's terrace: grey slabs (a seamless tile), a granite kerb, rounds of setts ----------
// slabs 30 × 30 (30 × 15 dots), joints a dot; everything repeats every 120 × 60 dots
const SLAB = 30;
const TW = 120;
const TH = 60;
const per = (v, p) => ((v % p) + p) % p;
const slabShade = (wx, wz) => {
  const X = per(wx, TW);
  const Z = per(wz, TH * 2);
  const row = floor(Z / SLAB);
  const c = X / SLAB + (row & 1) * 0.5;
  const col = floor(c);
  let v = 0.6 + (hash2(col % 4, row) - 0.5) * 0.09;
  // grime: a fine speckle (no patches that would show the tile repeating)
  v += (hash2(floor(X / 2) + 40, floor(Z / 2) + 9) - 0.5) * 0.035;
  if (Z / SLAB - row < 0.07 || c - col < 0.04) v -= 0.16;
  return clamp(v, 0.05, 0.95);
};
export function floorTile() {
  const img = bake(TW, TH, (X) => {
    raw(X.P.paveCool, X.ord());
    box([TW / 2, -1, 0], [TW, 1, TH * 2], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => slabShade(wx, wz));
  }, { shadow: false, outline: false });
  return { dots: Dots.of(img) };
}
// the kerb along the terrace's far edge (repeats every 120 dots across); the slabs below it
export function kerbStrip() {
  const H = 30;
  const img = bake(TW, H, (X) => {
    const { P } = X;
    raw(P.paveCool, X.ord());
    box([TW / 2, -1, 0], [TW, 1, 200], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => slabShade(wx, wz));
    raw(P.granite, X.ord());
    const z0 = 2 * (6 - H / 2); // the kerb's far face meets the view's top at row ~4
    box([TW / 2, 3.5, z0 + 6], [TW, 3.5, 6], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const X2 = per(wx, TW);
      const b = floor(X2 / 24);
      let s = up > 0.6 ? 0.66 : 0.4 + 0.36 * l;
      s += (hash2(b, 7) - 0.5) * 0.08 + (hash2(floor(X2 / 3), floor(wy * 2 + wz)) - 0.5) * 0.04;
      if (X2 / 24 - b < 0.05) s -= 0.18;
      return clamp(s, 0.05, 0.95);
    });
  }, { shadow: false, outline: false });
  // the view's top rows above the kerb: transparent, with the kerb's outline
  const d = Dots.of(img);
  return { dots: d };
}
// a round of setts under a piece, a granite edge round it (flush with the slabs: no outline)
export function settSpot(r = 34) {
  const W = r * 2 + 8;
  const H = r + 8;
  const gx = W / 2;
  const gy = H / 2;
  const img = bake(W, H, (X) => {
    const { P } = X;
    const c = G(gx, gy, 0);
    const R0 = r - 3;
    const sh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
      const rr = hypot(wx - c[0], wz - c[2]);
      if (rr > R0) return clamp(0.62 + (rr > R0 + 2.4 ? -0.16 : rr < R0 + 0.8 ? 0.08 : 0), 0.05, 0.95);
      const ring = floor(rr / 6);
      const fr = rr / 6 - ring;
      const circ = (TAU * (ring * 6 + 3)) / 7;
      const aa = ((atan2(wz - c[2], wx - c[0]) + PI) / TAU) * circ + (ring & 1) * 0.5;
      const fa = aa - floor(aa);
      let v = 0.52 + (hash2(floor(aa) + ring * 31, ring) - 0.5) * 0.12;
      if (fr < 0.16 || fa < 0.1) v -= 0.18;
      return clamp(v, 0.05, 0.95);
    };
    raw(P.sett, X.ord());
    skin3((qx, qy, qz, wx, wy, wz) => (hypot(wx - c[0], wz - c[2]) > R0 ? P.granite : -1));
    frustum([c[0], -1, c[2]], [c[0], 0, c[2]], r, r, sh);
    skin3(null);
  }, { shadow: false, outline: false });
  return anchored(img, gx, gy);
}

// ---------- the aviary tray: a meadow (seamless tile) and its rim against the sky ----------
const meadowShade = (wx, wz) => {
  const X = per(wx, TW);
  const Z = per(wz, TH * 2);
  let v = 0.56 + (hash2(floor(X / 4), floor(Z / 6)) - 0.5) * 0.1 + (hash2(floor(X / 13) + 3, floor(Z / 20) + 5) - 0.5) * 0.12;
  // little clumps
  if (hash2(floor(X / 3) + 11, floor(Z / 4) + 2) > 0.93) v += 0.2;
  return clamp(v, 0.05, 0.95);
};
export function meadowTile() {
  const img = bake(TW, TH, (X) => {
    raw(X.U.grass, X.ord());
    box([TW / 2, -1, 0], [TW, 1, TH * 2], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => meadowShade(wx, wz));
  }, { shadow: false, outline: false });
  return { dots: Dots.of(img) };
}
// the meadow as the top of a sky island (the aviary tray): its far rim an arc, wider than any phone
// (W, a whole number of tiles, so the meadow tile below carries on in step), tufts along the rim.
// Rows: the grass reaches the bottom row everywhere, so the tile takes over from there.
export function meadowRim({ W = 480, D = 90, top = 10 } = {}) {
  const A = W / 2 + 24;
  const arcY = (x) => top + D * (1 - Math.sqrt(max(0, 1 - ((x - W / 2) / A) ** 2)));
  const H = 2 * Math.ceil((arcY(0) + 4) / 2);
  let grassOrd = -1;
  const img = bake(W, H, (X) => {
    const { U } = X;
    grassOrd = X.ord();
    raw(U.grass, grassOrd);
    box(G(W / 2, H, -1), [W, 1, 2 * H + 40], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => meadowShade(wx, wz));
    raw(U.leaf, X.ord());
    for (let i = 0; i < W / 10; i++) {
      const x = 4 + i * 10 + (hash2(i, 3) - 0.5) * 5;
      const hh = 3 + hash2(i, 5) * 4;
      const c = G(x, arcY(x) + 2 + hash2(i, 8) * 1.5, hh / 2);
      for (const k of [-1, 0, 1]) box([c[0] + k * 1.6, c[1], c[2]], [0.7, (hh / 2) * (k ? 0.7 : 1), 0.7], lit(0.36, 0.46, 0.16), rotZ(k * 0.3));
    }
  }, { shadow: false, cut: (x, y, o) => o === grassOrd && y < arcY(x) });
  return { dots: Dots.of(img), H };
}

// ---------- settings switch: a granite slot, a brass knob (on: to the right, the slot lit green) ----------
export function toggle(on) {
  const W = 84;
  const H = 44;
  const gx = W / 2;
  const gy = H / 2 + 4;
  const img = bake(W, H, (X) => {
    const { P, U } = X;
    raw(P.granite, X.ord());
    box(G(gx, gy, 2), [30, 2, 11], masonry(4, 80, 0.32, 0.46));
    raw(on ? U.grass : X.D.tin, X.ord());
    box(G(gx, gy, 4.3), [24, 0.5, 4.4], (l) => (on ? 0.72 : 0.2));
    raw(U.brass, X.ord());
    ball(G(gx + (on ? 15 : -15), gy, 8), 8, glossy);
  }, { ground: GROUND });
  return { dots: Dots.of(img).trim().dots };
}

// a red enamel bead (something to buy)
export function bead(r = 4.5) {
  const n = round(r * 2 + 6);
  const img = bake(n, n, (X) => {
    raw(X.U.enamel, X.ord());
    ball(X.S(n / 2, n / 2), r, glossy);
  }, { shadow: false });
  return { dots: Dots.of(img).trim().dots };
}

// ---------- glyph icons in the lettering's style ----------
export const GLYPHS = {
  sound: ['....##.......', '...###...#...', '..####....#..', '######.#..#..', '######..#..#.', '######..#..#.', '######..#..#.', '######.#..#..', '..####....#..', '...###...#...', '....##.......'],
  vib: ['...#######...', '...##...##...', '#..##...##..#', '#..##...##..#', '#..##...##..#', '#..##...##..#', '#..##...##..#', '...##...##...', '...#######...', '...#######...'],
  lock: ['..#####..', '.##...##.', '.##...##.', '.##...##.', '#########', '#########', '####.####', '####.####', '#########', '#########'],
  check: ['.........##', '........###', '.......###.', '##....###..', '###..###...', '.######....', '..####.....', '...##......'],
  star: ['....#....', '....#....', '...###...', '..#####..', '#########', '..#####..', '...###...', '....#....', '....#....'],
};
// symbols painted on the boards, at the lettering's scale (a font pixel = 2 dots)
export const SYMBOLS = {
  gear: ['....#....', '.#.###.#.', '..#####..', '.###.###.', '###...###', '.###.###.', '..#####..', '.#.###.#.', '....#....'],
  pause: ['###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###'],
  close: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
  home: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '.##...##.', '.##...##.', '.##...##.'],
  check: GLYPHS.check,
  right: ['....#...', '....##..', '#######.', '########', '#######.', '....##..', '....#...'],
  left: ['...#....', '..##....', '.#######', '########', '.#######', '..##....', '...#....'],
  // the home start button's go (2026-12-17 Jinwoo: a shape, not the map's name), the biggest symbol
  play: ['#............', '###..........', '#####........', '#######......', '#########....', '###########..', '#############', '###########..', '#########....', '#######......', '#####........', '###..........', '#............'],
};
const up2 = (rows) => rows.flatMap((r) => {
  const w = [...r].map((c) => c + c).join('');
  return [w, w];
});
// cut into a stone button (design/ui-calm D, 2026-12-17 "추천대로"): dark ink, a pale lip below
export function symbol(name) {
  return { dots: inked(glyphMask(up2(SYMBOLS[name])), { fill: '#4a3628', top: '#5e4836', low: '#3a2a22', out: '#3a2a22', shadow: [0, 1, [236, 226, 210], 150] }) };
}
// a placed decor: a big green tick on the ground (no board: nothing more to press)
export function bigCheck() {
  return { dots: inked(glyphMask(up2(GLYPHS.check)), { fill: '#9ed870', top: '#d8f6b0', low: '#6aa848', out: '#1e3a1a' }) };
}
export function glyph(name, style = {}) {
  return { dots: inked(glyphMask(GLYPHS[name]), style) };
}
export { loaf3 };

// ---------- notice cards (design/ui-read A, 2026-12-17 Jinwoo "추천대로") ----------
// parchment set into a standing crust-wood frame; the bars stand in front of the paper, so the sun
// (top left) casts their shadow on it. Baked for a CSS 9-slice: the corners (frame + 4 dots) stay,
// the edges and the paper repeat. paper 'oakDark': the dark strip for hints.
const paperSh = (l2, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.6 + 0.18 * l2 + (hash2(floor(wx / 2), floor(wy / 2)) - 0.5) * 0.035, 0.05, 0.95);
export function card({ W = 96, FH = 80, fr = 7, d = 8, paper = 'awnCream', frame = 'crust' } = {}) {
  const VW = W + 8;
  const VH = FH + d / 2 + 8;
  const gx = VW / 2;
  const gy = VH - 4;
  const Hh = FH / K;
  const frH = fr / K;
  const img = bake(VW, VH, (X) => {
    const { U } = X;
    const back = G(gx, gy, Hh / 2);
    raw(U[paper], X.ord());
    box([back[0], back[1], back[2] - 1], [W / 2 - 1, Hh / 2 - 1, d / 2 - 1], paperSh);
    raw(U[frame], X.ord());
    const zf = back[2] - 0.5;
    box([back[0], Hh - frH / 2, zf], [W / 2, frH / 2, d / 2], woodSh);
    box([back[0], frH / 2, zf], [W / 2, frH / 2, d / 2], woodSh);
    box([back[0] - W / 2 + fr / 2, Hh / 2, zf], [fr / 2, Hh / 2 - frH, d / 2], woodSh);
    box([back[0] + W / 2 - fr / 2, Hh / 2, zf], [fr / 2, Hh / 2 - frH, d / 2], woodSh);
  }, { shade: 0.3 });
  return Dots.of(img).trim().dots;
}
