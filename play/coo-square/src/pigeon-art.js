// Coo Square — code-drawn pigeon, v2 (candidate). No DOM; draws on any 2D context.
// The bird is a small puppet of ellipsoids and tapered shapes in 3D (forward, side, up),
// projected to the 2:1 quarter view (camera ~30° above). Parts are painted back to front,
// with one outer outline, light from the top left, and no black lines inside.
// level: 'A' shape + shading, 'B' + pigeon motion (head bob, peck dip, look around),
//        'C' + feather detail (wing scallops, tail band, eye glint, neck sheen).

export const OUT = '#2e2620';
const SQ = 0.5; // ground depth on screen (sin 30°)
const UPK = 0.87; // height on screen (cos 30°)
const CAM_Y = 0.87; // toward-camera vector (0, cos30, sin30) for depth sorting
const CAM_U = 0.5;

// colour helpers
const hexCache = new Map();
function rgb(h) {
  let v = hexCache.get(h);
  if (!v) {
    const n = parseInt(h.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    hexCache.set(h, v);
  }
  return v;
}
const mixCache = new Map();
export function mix(a, b, t) {
  const k = a + b + t;
  let v = mixCache.get(k);
  if (!v) {
    const A = rgb(a);
    const B = rgb(b);
    v = '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join('');
    mixCache.set(k, v);
  }
  return v;
}
export const dark = (h, t = 0.32) => mix(h, '#3a2a26', t);
export const light = (h, t = 0.38) => mix(h, '#fff6e2', t);

// body: base, breast, wing, bar (wing bands / spots), head, neckA/neckB (iridescent),
// tail, tip (wing & tail tips), leg, eye. shape: s scale, len/wid/hgt body factors.
export const LOOKS = {
  basic: { body: '#8f98a8', breast: '#9aa1b0', wing: '#a9b1be', bar: '#3e4452', head: '#7a8394', neckA: '#5aa58a', neckB: '#8a6ab0', tail: '#5b6272', tip: '#3c414d', eye: '#e0742e', s: 1 },
  swift: { body: '#566073', breast: '#5f6a7e', wing: '#657084', bar: '#f1ede4', head: '#4a5262', neckA: '#3fa3a0', neckB: '#3f6fa8', tail: '#353b47', tip: '#2a2f3a', eye: '#e0742e', s: 0.95, len: 1.15, wid: 0.82, tailLen: 1.25 },
  gulper: { body: '#a9715a', breast: '#b98166', wing: '#c49076', bar: '#7b4734', head: '#94614e', neckA: '#7a9b55', neckB: '#a5744f', tail: '#6e4130', tip: '#5a3426', eye: '#e8b04a', s: 1.15, wid: 1.22, hgt: 1.15, headK: 1.15 },
  bully: { body: '#3a3540', breast: '#45303a', wing: '#4a4450', bar: '#8b2f2f', head: '#2e2a33', neckA: '#9b3b36', neckB: '#c4553f', tail: '#24212a', tip: '#1b181f', eye: '#e8d14a', s: 1.22, wid: 1.2, hgt: 1.05, brow: true },
  herald: { body: '#ece8df', breast: '#f4f1ea', wing: '#f8f6f1', bar: '#d6cfc0', head: '#f8f6f1', neckA: '#e3ddd0', neckB: '#c3b2dd', tail: '#4b4f5c', tip: '#4b4f5c', eye: '#d8642e', s: 1.04, crest: true },
  hen: { body: '#d6c3a0', breast: '#e2d1b0', wing: '#e8d8b8', bar: '#a9875a', head: '#cbb592', neckA: '#c6a87a', neckB: '#b48e5e', tail: '#9c7b50', tip: '#7f6240', eye: '#e0742e', s: 1.18, wid: 1.25, hgt: 1.12 },
  golden: { body: '#e0ad3c', breast: '#ebbd4e', wing: '#f3cb5c', bar: '#b47e1e', head: '#dba236', neckA: '#f5df8a', neckB: '#c9852a', tail: '#a8741c', tip: '#8a5d14', eye: '#c0392b', s: 1.06, shine: true },
  // rare pigeons (caught by tapping): each has its own shape, not only colours
  crowned: { body: '#7d93b5', breast: '#7a3e52', wing: '#8fa3c2', bar: '#5d7296', head: '#8aa0c0', neckA: '#6f86a8', neckB: '#6f86a8', tail: '#5f7598', tip: '#3f5172', eye: '#c0392b', crownC: '#e6eef9', s: 1.12, crown: true },
  fantail: { body: '#f2ece2', breast: '#f7f2ea', wing: '#faf6ef', bar: '#e3d6bf', head: '#f7f2ea', neckA: '#ece3d4', neckB: '#e2d6c2', tail: '#f4ede2', tip: '#f4ede2', eye: '#d8642e', s: 1.02, hgt: 1.08, fan: true },
  pouter: { body: '#9aa0b8', breast: '#f1edf5', wing: '#a7acc2', bar: '#565c78', head: '#9aa0b8', neckA: '#b9b2cf', neckB: '#d6cfe6', tail: '#6d7290', tip: '#4a4f68', eye: '#e0742e', s: 1.1, hgt: 1.15, pouter: true },
  featherfoot: { body: '#f1ece4', breast: '#f5f0e8', wing: '#b8714e', bar: '#8a4c32', head: '#f1ece4', neckA: '#e6ddd0', neckB: '#d8c6b4', tail: '#f1ece4', tip: '#b8714e', eye: '#e0742e', s: 1.0, muff: true },
  silver: { body: '#c4c8d0', breast: '#d0d3da', wing: '#dde0e6', bar: '#8a909c', head: '#b8bcc6', neckA: '#9fc4cc', neckB: '#b4a8d0', tail: '#9aa0ac', tip: '#6c7280', eye: '#e0742e', s: 1.02, tailLen: 1.15 },
  pink: { body: '#d8a2a0', breast: '#e4b4b0', wing: '#c98e86', bar: '#9a5a50', head: '#eadcd4', neckA: '#e0c6be', neckB: '#d4b0a8', tail: '#9a5a48', tip: '#7a4436', eye: '#e0742e', s: 0.98 },
  jacobin: { body: '#a5523e', breast: '#b0604a', wing: '#b86a52', bar: '#7c3424', head: '#f2ece4', neckA: '#a5523e', neckB: '#a5523e', tail: '#f2ece4', tip: '#e6ddd0', eye: '#e8b04a', s: 1.04, hood: true },
  flower: { body: '#f6f1ea', breast: '#fbf7f2', wing: '#fbf8f3', bar: '#efe0e4', head: '#fbf7f2', neckA: '#f2dbe2', neckB: '#e8c6d2', tail: '#f3e8ea', tip: '#e6cbd6', eye: '#d8642e', crownC: '#f07898', s: 1.04, crown: true },
  night: { body: '#2f3a66', breast: '#38457a', wing: '#3c4880', bar: '#f0d870', head: '#2a3460', neckA: '#5a6ab0', neckB: '#8a5ab0', tail: '#232c52', tip: '#1a2140', eye: '#f0d870', s: 1.06, spots: true },
  rainbow: { body: '#8a6ad0', breast: '#e86a8a', wing: '#5ab0e0', bar: '#f0d040', head: '#6ad0a0', neckA: '#f0a040', neckB: '#e05a8a', tail: '#f08a40', tip: '#e0d040', crownC: '#fff0a0', eye: '#c0392b', s: 1.12, fan: true, crown: true },
  // update 2 (2026-12-13): six kinds per map
  nun: { body: '#f4f1ea', breast: '#f8f5ef', wing: '#f6f3ec', bar: '#e2dccf', head: '#2e2b33', neckA: '#2e2b33', neckB: '#2e2b33', tail: '#2e2b33', tip: '#26232a', eye: '#e0d8c8', s: 1.0, shell: true },
  owl: { body: '#d49a52', breast: '#e0aa62', wing: '#e2b070', bar: '#a8682c', head: '#d8a058', neckA: '#e8bc78', neckB: '#d49a52', tail: '#a8682c', tip: '#86501e', eye: '#f0a020', crownC: '#fbf3e4', s: 0.9, headK: 1.3, len: 0.85, hgt: 1.08, owl: true },
  frillback: { body: '#b4a8c8', breast: '#c0b4d2', wing: '#c8bcd8', bar: '#f4f0f8', head: '#a89cbc', neckA: '#9ccab8', neckB: '#c49cc8', tail: '#8a7ea0', tip: '#6e6286', eye: '#e0742e', s: 1.06, wid: 1.1, curls: true },
  sakura: { body: '#fbf3f3', breast: '#fdf6f6', wing: '#fbf1f2', bar: '#f0a6bc', head: '#fbf3f3', neckA: '#f6d4de', neckB: '#eebccc', tail: '#f4d8e0', tip: '#ec9cb4', eye: '#d8642e', s: 1.0, spots: true },
  trumpeter: { body: '#6e5444', breast: '#7a5e4c', wing: '#86685a', bar: '#4e3a2e', head: '#6e5444', neckA: '#8a6a4e', neckB: '#9a7458', tail: '#4e3a2e', tip: '#3a2a20', eye: '#e8b04a', crownC: '#8a6a56', s: 1.08, muff: true, rosette: true },
  magpie: { body: '#f4f1ea', breast: '#f8f5ef', wing: '#2a2a34', bar: '#2a2a34', head: '#2a2a34', neckA: '#3a3a50', neckB: '#2e4a5a', tail: '#2a2a34', tip: '#1c1c24', eye: '#e8d8c0', s: 1.02, tailLen: 1.2 },
  helmet: { body: '#f5f2ec', breast: '#f8f5ef', wing: '#f3efe8', bar: '#e4ddd0', head: '#c0553f', neckA: '#f5f2ec', neckB: '#f0ebe2', tail: '#c0553f', tip: '#a0402e', eye: '#2e2620', s: 1.04 },
  swallow: { body: '#f4f1ea', breast: '#f6f3ed', wing: '#3e6aa8', bar: '#f4f1ea', head: '#3e6aa8', neckA: '#f4f1ea', neckB: '#f0ece4', tail: '#f4f1ea', tip: '#2e5088', eye: '#2e2620', s: 1.0, len: 1.08, muff: true },
  archangel: { body: '#c26a34', breast: '#d27a3e', wing: '#2c2a3a', bar: '#4a3a5a', head: '#d8823e', neckA: '#e8a050', neckB: '#a05828', tail: '#2c2a3a', tip: '#1e1c28', eye: '#f0d060', crownC: '#d8823e', s: 1.04, len: 1.1, crest: true, crestC: true },
  ice: { body: '#cfe0ea', breast: '#dbe8f0', wing: '#e2eef4', bar: '#9ab8cc', head: '#c4d8e4', neckA: '#a8d0dc', neckB: '#b8c4e4', tail: '#a8c0d0', tip: '#7c98ae', eye: '#e0742e', crownC: '#f4fbff', s: 1.06, muff: true, tailLen: 1.1, crest: true, crestC: true, shell: true },
  // maps 5–8 (2026-12-13)
  seafoam: { body: '#dfeef0', breast: '#eaf5f6', wing: '#c4e2e6', bar: '#7cc0c8', head: '#f2f8f8', neckA: '#9ad6d8', neckB: '#c8eef0', tail: '#8cc6cc', tip: '#5aa2ac', eye: '#e0742e', s: 0.98, len: 1.06, curls: true },
  sandy: { body: '#d8bf94', breast: '#e4cca2', wing: '#e6d2ac', bar: '#a8865a', head: '#ccb284', neckA: '#c4a676', neckB: '#b89a6c', tail: '#a8865a', tip: '#86663e', eye: '#e0742e', s: 1.0, spots: true },
  surfer: { body: '#3e7cc0', breast: '#5a94cc', wing: '#f4f1ea', bar: '#2a5a94', head: '#3a72b4', neckA: '#62b8d8', neckB: '#3a8ab8', tail: '#f4f1ea', tip: '#2a5a94', eye: '#f0d060', s: 1.02, len: 1.1, tailLen: 1.2 },
  coral: { body: '#f08a72', breast: '#f6a08a', wing: '#f4b0a0', bar: '#c85a48', head: '#f6e8e0', neckA: '#f6c0b0', neckB: '#e88a78', tail: '#d86a56', tip: '#b04a3a', eye: '#2e2620', crownC: '#f05a6a', s: 1.04, crest: true, crestC: true },
  pearl: { body: '#e6d6ea', breast: '#f2e6f0', wing: '#d4c0e6', bar: '#a888cc', head: '#f4ecf6', neckA: '#c8a8e0', neckB: '#a8d4e6', tail: '#c4acdc', tip: '#9878bc', eye: '#d8642e', crownC: '#fbf4ff', s: 1.0, shine: true, shell: true, crest: true, crestC: true },
  sunny: { body: '#f6c840', breast: '#fbd860', wing: '#f8e080', bar: '#e89a2a', head: '#f8d050', neckA: '#f8a040', neckB: '#f07a30', tail: '#e8a030', tip: '#c87a1e', eye: '#c0392b', crownC: '#fff4b0', s: 1.1, fan: true, crown: true, shine: true },
  snowy: { body: '#f6f8fa', breast: '#fafcfd', wing: '#f2f6f8', bar: '#c8d6e2', head: '#fafcfd', neckA: '#dce8f2', neckB: '#e6eef6', tail: '#e6eef4', tip: '#b8cada', eye: '#c0392b', s: 1.0, muff: true, spots: true },
  frost: { body: '#9eb6cc', breast: '#b0c6d8', wing: '#c0d4e4', bar: '#f4f8fb', head: '#90a8c0', neckA: '#b8d8e8', neckB: '#a8bce0', tail: '#7e96ae', tip: '#5a7088', eye: '#e0742e', s: 1.02, curls: true },
  scarf: { body: '#8f98a8', breast: '#c0392b', wing: '#a9b1be', bar: '#3e4452', head: '#7a8394', neckA: '#d84a3a', neckB: '#f0d060', tail: '#5b6272', tip: '#3c414d', eye: '#e0742e', s: 1.04, wid: 1.1, rosette: true },
  pinecone: { body: '#8a5a36', breast: '#9a6a42', wing: '#a6744a', bar: '#5a3820', head: '#7a4e2e', neckA: '#5a7a3a', neckB: '#3e6a3a', tail: '#5a3820', tip: '#3e2414', eye: '#e8b04a', s: 1.06, spots: true, scruffy: true },
  cocoa: { body: '#6a4232', breast: '#f0e6d8', wing: '#7a5040', bar: '#4a2a1e', head: '#6a4232', neckA: '#8a5a44', neckB: '#a06a50', tail: '#4a2a1e', tip: '#32180e', eye: '#e8d8c0', crownC: '#f6efe4', s: 1.08, wid: 1.15, hgt: 1.08, crown: true },
  aurora: { body: '#3a5a8a', breast: '#4a8a9a', wing: '#5ac0a8', bar: '#a070d8', head: '#3a6a9a', neckA: '#70e0b0', neckB: '#b080f0', tail: '#6a5ac0', tip: '#40e0c0', eye: '#f0f0a0', crownC: '#b0fff0', s: 1.1, tailLen: 1.2, fan: true, crest: true, crestC: true },
  clown: { body: '#f4f1ea', breast: '#e84a4a', wing: '#4a8ad8', bar: '#f0c040', head: '#f4f1ea', neckA: '#e84a4a', neckB: '#4a8ad8', tail: '#f0c040', tip: '#e84a4a', eye: '#2e2620', crownC: '#e84a4a', s: 1.04, crest: true, crestC: true, spots: true },
  confetti: { body: '#f2ede6', breast: '#f6f2ec', wing: '#f4efe8', bar: '#e86a9a', head: '#f2ede6', neckA: '#6ac0e8', neckB: '#f0c040', tail: '#f4efe8', tip: '#8ad06a', eye: '#d8642e', s: 0.98, spots: true, fan: true },
  ribbon: { body: '#f0c8d8', breast: '#f6d6e2', wing: '#f8dee8', bar: '#d85a8a', head: '#f4d2de', neckA: '#e88aac', neckB: '#f0a8c4', tail: '#e090b0', tip: '#c05a84', eye: '#2e2620', s: 1.0, rosette: true, tailLen: 1.15 },
  teacup: { body: '#f6f3ec', breast: '#faf8f2', wing: '#4a7ac8', bar: '#f6f3ec', head: '#4a7ac8', neckA: '#e8c060', neckB: '#4a7ac8', tail: '#4a7ac8', tip: '#2e5aa0', eye: '#2e2620', s: 0.92, wid: 1.2, hgt: 1.1, headK: 1.15, hood: true },
  candy: { body: '#f8c8dc', breast: '#fcd8e6', wing: '#c8e2f8', bar: '#f0a0c4', head: '#fcdcea', neckA: '#d8c0f0', neckB: '#a8d8f0', tail: '#c8e2f8', tip: '#f0a0c4', eye: '#2e2620', s: 1.12, wid: 1.25, hgt: 1.15, muff: true, curls: true },
  star: { body: '#2a2a5a', breast: '#3a3a72', wing: '#f0d060', bar: '#fff0a0', head: '#2a2a5a', neckA: '#f0d060', neckB: '#e8a030', tail: '#f0d060', tip: '#fff0a0', eye: '#fff0a0', crownC: '#fff4b0', s: 1.06, crown: true, shine: true, tailLen: 1.15 },
  lantern: { body: '#c8402e', breast: '#d8543a', wing: '#e06a44', bar: '#f0c050', head: '#b8382a', neckA: '#f09a40', neckB: '#f0c050', tail: '#a0302a', tip: '#f0c050', eye: '#fff0b0', s: 1.04, hgt: 1.08, pouter: true },
  dusk: { body: '#4a3a5e', breast: '#5a4870', wing: '#6a5680', bar: '#e8905a', head: '#3e3052', neckA: '#c06a7a', neckB: '#e8905a', tail: '#32283e', tip: '#221a2c', eye: '#f0b060', s: 1.0, len: 1.08, tailLen: 1.1 },
  dumpling: { body: '#f2ebdc', breast: '#f8f2e6', wing: '#f4eee2', bar: '#d8ccb4', head: '#f2ebdc', neckA: '#e8dcc4', neckB: '#e0d2b8', tail: '#e4d8c2', tip: '#c8b89c', eye: '#2e2620', s: 1.14, wid: 1.3, hgt: 1.12, len: 0.9, headK: 1.1 },
  goldfish: { body: '#f07a2a', breast: '#f8f0e6', wing: '#f48a3a', bar: '#f8f0e6', head: '#f07a2a', neckA: '#f8a050', neckB: '#f06a2a', tail: '#f8f0e6', tip: '#f07a2a', eye: '#2e2620', s: 1.0, fan: true, tailLen: 1.3 },
  firefly: { body: '#2e3a2e', breast: '#3a4a3a', wing: '#465a44', bar: '#e8f070', head: '#283228', neckA: '#c8f060', neckB: '#80d050', tail: '#e8f070', tip: '#fff8a0', eye: '#e8f070', s: 0.96, spots: true, shine: true },
  dragon: { body: '#b8282a', breast: '#f0c050', wing: '#c83a2e', bar: '#f0c050', head: '#a82024', neckA: '#2e9a6a', neckB: '#f0c050', tail: '#8a1a1e', tip: '#f0c050', eye: '#fff0a0', crownC: '#f0c050', s: 1.16, len: 1.15, tailLen: 1.3, crest: true, crestC: true, crown: true, shine: true },
  guest: { body: '#bdb5a6', breast: '#c8c0b1', wing: '#cec7b9', bar: '#7d7465', head: '#aaa192', neckA: '#9cb59a', neckB: '#b39cb8', tail: '#837a6c', tip: '#655d51', eye: '#e0742e', s: 0.92 },
  chick: { body: '#efd98e', breast: '#f5e4a4', wing: '#f3df98', head: '#f3df99', neckA: '#efd98e', neckB: '#efd98e', tail: '#efd98e', tip: '#efd98e', eye: '#2e2620', beak: '#e3a13a', s: 0.6, chick: true },
  // rival: rust-brown, scruffy, so it reads apart from the grey flock at a glance
  rival: { body: '#8a5232', breast: '#96603c', wing: '#a06a44', bar: '#e2c79a', head: '#6a3a22', neckA: '#9a6440', neckB: '#a8704a', tail: '#5a3220', tip: '#3e2216', eye: '#d8d0c0', s: 0.9, spots: true, scruffy: true, shadow: 'rgba(170,64,40,0.42)' },
  duck: { body: '#a08f75', breast: '#8a5a44', wing: '#b5a68c', bar: '#3c6db0', head: '#2f6b46', neckA: '#2f6b46', neckB: '#f2efe6', tail: '#3a3530', tip: '#3a3530', eye: '#1e1a17', beak: '#e3a13a', s: 1.45, duck: true, wid: 1.15, shadow: 'rgba(170,64,40,0.42)' },
};

// local (forward, side, up) -> screen, for heading (cx, sy)
export function P(cx, sy, f, sd, u) {
  const wx = cx * f - sy * sd;
  const wy = sy * f + cx * sd;
  return [wx, wy * SQ - u * UPK, wy * CAM_Y + u * CAM_U];
}

// projected ellipse of an ellipsoid: centre, semi-axes a (forward) b (side) c (up), pitch
export function projEll(cx, sy, f, sd, u, a, b, c, pitch = 0, yaw = 0) {
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // heading of this part = body heading + yaw
  const hx = cx * Math.cos(yaw) - sy * Math.sin(yaw);
  const hy = sy * Math.cos(yaw) + cx * Math.sin(yaw);
  const cols = [
    [hx * cp * a, hy * cp * a, sp * a],
    [-hy * b, hx * b, 0],
    [-hx * sp * c, -hy * sp * c, cp * c],
  ];
  let A = 0;
  let B = 0;
  let C = 0;
  for (const [x, y, z] of cols) {
    const X = x;
    const Y = y * SQ - z * UPK;
    A += X * X;
    B += X * Y;
    C += Y * Y;
  }
  const th = 0.5 * Math.atan2(2 * B, A - C);
  const m = (A + C) / 2;
  const r = Math.sqrt(((A - C) / 2) ** 2 + B * B);
  const [x, y, d] = P(cx, sy, f, sd, u);
  return { x, y, d, r1: Math.sqrt(m + r), r2: Math.sqrt(Math.max(0.01, m - r)), th };
}

export function ellPath(c, e, grow = 0) {
  c.beginPath();
  c.ellipse(e.x, e.y, e.r1 + grow, e.r2 + grow, e.th, 0, Math.PI * 2);
}

export function polyPath(c, pts) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
}

// rounded closed shape through points (quadratic through midpoints)
export function blobPath(c, pts) {
  c.beginPath();
  const n = pts.length;
  const mid = (i) => [(pts[i][0] + pts[(i + 1) % n][0]) / 2, (pts[i][1] + pts[(i + 1) % n][1]) / 2];
  const m0 = mid(n - 1);
  c.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(i);
    c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  c.closePath();
}

// shaded fill inside an ellipse: dark underside, base, soft highlight top-left
export function shadeEll(c, e, base, level, glow = 0) {
  c.save();
  ellPath(c, e);
  c.clip();
  c.fillStyle = dark(base);
  c.fill();
  const k = Math.min(e.r1, e.r2);
  c.fillStyle = base;
  c.beginPath();
  c.ellipse(e.x - k * 0.18, e.y - k * 0.3, e.r1 * 0.98, e.r2 * 0.9, e.th, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = light(base, 0.3 + glow);
  c.beginPath();
  c.ellipse(e.x - e.r1 * 0.22 * Math.cos(e.th) - k * 0.25, e.y - k * 0.5, e.r1 * 0.5, e.r2 * 0.38, e.th, 0, Math.PI * 2);
  c.fill();
  if (level === 'C' || glow) {
    c.fillStyle = light(base, 0.65 + glow * 0.3);
    c.beginPath();
    c.ellipse(e.x - e.r1 * 0.3 * Math.cos(e.th) - k * 0.3, e.y - k * 0.62, Math.max(0.6, e.r1 * 0.18), Math.max(0.4, e.r2 * 0.14), e.th, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

// Is the eye on side sd of the head turned toward the camera? Uses the head surface
// normal at the eye (head radii 2.9, 2.6, 2.7; eye at forward 1.25, side 1.55, up 0.55).
const EYE_N = [1.25 / 2.9 ** 2, 1.55 / 2.6 ** 2, 0.55 / 2.7 ** 2];
const EYE_LEN = Math.hypot(...EYE_N);
export const BEAK_AWAY = -0.9; // beyond this even the beak tip is behind the head
export const AWAY = -0.64; // sin(heading) below this = head turned away (~50° either side of straight up)
export function eyeFaces(hcx, hsy, sd) {
  const [nf, ns, nu] = EYE_N;
  const wy = hsy * nf + hcx * ns * sd;
  return (wy * CAM_Y + nu * CAM_U) / EYE_LEN > 0.02;
}

// o: { dir, t, walking, peck (0..1), z, scale, level, seed, look (-1|0|1 head turn), debug }
export function drawPigeon(c, x, y, look, o = {}) {
  const L = LOOKS[look] || LOOKS.basic;
  const level = o.level || 'B';
  const motion = level !== 'A';
  const detail = level === 'C';
  const s = (o.scale || 1) * L.s * 0.92;
  const z = o.z || 0;
  const d = o.dir ?? 0;
  const cx = Math.cos(d);
  const sy = Math.sin(d);
  const t = o.t || 0;
  const flying = z > 2;
  const walking = !!o.walking && !flying;
  const pk = Math.min(1, o.peck || 0);
  const seed = o.seed || 0;

  // ground shadow
  if (!o.noShadow) drawShadow(c, x, y, look, o.scale || 1, z, detail);
  c.save();
  c.translate(x, y - z);
  c.scale(s, s);

  // ----- pose -----
  const len = L.len || 1;
  const wid = L.wid || 1;
  const hgt = L.hgt || 1;
  const hk = L.headK || 1;
  let cyc = 0; // walk cycle 0..1
  let headF = 0; // head forward offset (pigeon bob)
  let headU = 0;
  let headS = 0; // look side to side
  let pitch = 0.12;
  let bodyU = 0;
  let tailU = 0;
  let breath = 1;
  if (walking) {
    cyc = o.cyc ?? (t * 2.6 + seed) % 1;
    if (motion) {
      // the head holds still in the world, then thrusts forward
      headF = cyc < 0.68 ? 1.7 - (cyc / 0.68) * 3.4 : -1.7 + ((cyc - 0.68) / 0.32) * 3.4;
      bodyU = Math.abs(Math.sin(cyc * Math.PI * 2)) * 0.5;
      tailU = Math.sin(cyc * Math.PI * 2) * 0.5;
    } else {
      headF = Math.max(0, Math.sin(t * 9)) * 1.2;
    }
  } else if (motion && !flying) {
    const br = o.breath ?? Math.sin(t * 2.4 + seed * 6);
    breath = 1 + br * 0.025;
    const look = Math.sin(t * 0.9 + seed * 11);
    headS = look > 0.55 ? 1.4 : look < -0.55 ? -1.4 : 0; // turns the head now and then
    if (o.look !== undefined) headS = o.look * 1.4;
    headU = br * 0.15;
  }
  if (pk > 0) {
    // peck: head dips to the ground, tail rises
    const k = motion ? Math.sin(Math.min(1, pk) * Math.PI * 0.5) : 1;
    headF += 3.2 * k;
    headU -= 9.6 * k;
    pitch -= 0.32 * k;
    tailU += 1.6 * k;
    headS = 0;
  }
  if (L.duck) headU -= 1;

  const parts = [];
  const add = (p) => parts.push(p);

  // body
  const bodyC = 6.2 + bodyU;
  const body = projEll(cx, sy, 0, 0, bodyC, 7 * len, 4.4 * wid, 4.1 * hgt * breath, pitch);
  add({ e: body, d: body.d, fill: L.body });
  // breast (front, lighter)
  if (!L.chick) {
    const br = projEll(cx, sy, 3 * len, 0, bodyC + 0.4, 3.6, 3.9 * wid, 3.8 * hgt * breath, pitch + 0.25);
    add({ e: br, d: br.d + 0.05, fill: L.breast });
  }
  // tail: tapered fan behind
  if (!L.chick) {
    const tl = (L.tailLen || 1) * (L.duck ? 0.5 : 1);
    const tw = L.duck ? 2.2 : 2.6;
    const back = -(6 * len);
    const pts = [
      P(cx, sy, back + 1.2, -tw * 0.7, bodyC + 0.6 + tailU * 0.3),
      P(cx, sy, back - 6.8 * tl, -tw * 1.2, bodyC - 2.6 + tailU),
      P(cx, sy, back - 7.4 * tl, 0, bodyC - 2.5 + tailU),
      P(cx, sy, back - 6.8 * tl, tw * 1.2, bodyC - 2.6 + tailU),
      P(cx, sy, back + 1.2, tw * 0.7, bodyC + 0.6 + tailU * 0.3),
    ];
    const band = detail && !L.duck
      ? [
          P(cx, sy, back - 5.2 * tl, -tw * 1.08, bodyC - 2 + tailU),
          P(cx, sy, back - 6.8 * tl, -tw * 1.2, bodyC - 2.6 + tailU),
          P(cx, sy, back - 7.4 * tl, 0, bodyC - 2.5 + tailU),
          P(cx, sy, back - 6.8 * tl, tw * 1.2, bodyC - 2.6 + tailU),
          P(cx, sy, back - 5.2 * tl, tw * 1.08, bodyC - 2 + tailU),
        ]
      : null;
    const dd = P(cx, sy, back - 3, 0, bodyC)[2];
    add({ poly: pts, d: dd, fill: L.tail, band, bandFill: L.tip });
  }
  // wings
  if (flying) {
    const flap = o.flap ?? Math.sin(t * 24 + seed * 5);
    for (const sd of [-1, 1]) {
      const up = bodyC + 2 + flap * 5;
      const pts = [
        P(cx, sy, 2.6, sd * 2.4, bodyC + 2),
        P(cx, sy, 2.4, sd * 8, up),
        P(cx, sy, 0, sd * 14, up),
        P(cx, sy, -5.2, sd * 13, up),
        P(cx, sy, -5, sd * 8, up),
        P(cx, sy, -3, sd * 2.4, bodyC + 1.4),
      ];
      const dd = P(cx, sy, -0.5, sd * 7, up)[2];
      add({ blob: pts, d: dd, fill: L.wing, tipFill: L.tip, flyTip: [pts[2], pts[3]] });
    }
  } else if (!L.chick) {
    for (const sd of [-1, 1]) {
      const w = projEll(cx, sy, -1.6 * len, sd * 2.5 * wid, bodyC + 1.9 * hgt, 5.8 * len, 2.1, 1.5, pitch - 0.2, sd * 0.08);
      add({ e: w, d: w.d + 0.6, fill: L.wing, wing: sd });
      // primaries: dark tapered tips crossing low over the tail, sorted by their own depth
      // so they sit behind the body when the bird faces the camera
      if (L.duck) continue;
      const tip = [
        P(cx, sy, -4.2 * len, sd * 1.7 * Math.min(wid, 1.05), bodyC + 1.8 * hgt),
        P(cx, sy, -9.4 * len, sd * 0.4, bodyC - 1.2),
        P(cx, sy, -6 * len, sd * 2.3 * Math.min(wid, 1.05), bodyC + 0.2 * hgt),
      ];
      add({ poly: tip, d: P(cx, sy, -6.5 * len, sd * 1.8, bodyC + 1.6)[2] + 0.4, fill: L.tip });
    }
  } else {
    // chick: tiny wing nubs
    for (const sd of [-1, 1]) {
      const w = projEll(cx, sy, -0.5, sd * 3.6, bodyC + 0.6, 2.6, 1.2, 1.8, 0);
      add({ e: w, d: w.d + 0.2, fill: L.wing });
    }
  }
  // neck and head
  const neckF = 4.6 * len + Math.min(headF, 1.7) * 0.4;
  const neckU = bodyC + 3 * hgt + headU * 0.45;
  let neckD = -1e9;
  const headFwd = (L.chick ? 3.2 : 5.9 * len) + headF;
  const nape = sy < -0.3 ? mix(L.neckA, L.head, 0.7) : L.neckA; // from behind the neck band would read as ears
  const nw = 2.25 * Math.min(wid, 1.05) * hk;
  if (!L.chick && pk > 0.3) {
    // pecking: the neck stretches from the shoulder down to the head as one tube
    const f0 = 3.6 * len, u0 = bodyC + 2.4 * hgt;
    const f1 = headFwd - 1.2, u1 = bodyC + 6.1 * hgt + headU + 0.6;
    for (const k of [0.2, 0.5, 0.8]) {
      const nk = projEll(cx, sy, f0 + (f1 - f0) * k, 0, u0 + (u1 - u0) * k, 2.1, nw * (1 - k * 0.2), 2.1, 0);
      add({ e: nk, d: nk.d, fill: nape, flat: true });
      neckD = Math.max(neckD, nk.d);
    }
  } else if (!L.chick) {
    const nk = projEll(cx, sy, neckF, headS * 0.2, neckU, 2.4, nw, 3.1, -0.5);
    add({ e: nk, d: nk.d, fill: nape, neck: sy >= -0.3 });
    neckD = nk.d;
  }
  const headUp = (L.chick ? bodyC + 4.8 : bodyC + 6.1 * hgt) + headU;
  const head = projEll(cx, sy, headFwd, headS * 0.5, headUp, 2.9 * hk, 2.6 * hk, 2.7 * hk, 0, headS * 0.45);
  // head yaw: beak/eye directions turn with headS
  const yaw = headS * 0.45;
  const hcx = cx * Math.cos(yaw) - sy * Math.sin(yaw);
  const hsy = sy * Math.cos(yaw) + cx * Math.sin(yaw);
  const HP = (f, sd, u) => {
    const [a, b, dd] = P(hcx, hsy, f, sd, u);
    const [ox, oy, od] = P(cx, sy, headFwd, headS * 0.5, headUp);
    const [hx0, hy0, hd0] = P(hcx, hsy, 0, 0, 0);
    return [a - hx0 + ox, b - hy0 + oy, dd - hd0 + od];
  };
  // facing us the head always sits over the neck (a pulled-back head must not be cut by it)
  add({ e: head, d: hsy >= AWAY ? Math.max(head.d + 0.1, neckD + 0.05) : head.d + 0.1, fill: L.head, head: true });
  // beak
  const bl = L.duck ? 4.2 : L.chick ? 2.8 : 2.6;
  const bw = L.duck ? 1.4 : L.chick ? 1.2 : 0.75;
  const beak = [HP(2.1 * hk, -bw, 0.2), HP(2.1 * hk + bl, -bw * 0.5, -0.5), HP(2.1 * hk + bl, bw * 0.5, -0.5), HP(2.1 * hk, bw, 0.2)];
  if (!L.duck) beak.splice(1, 2, HP(2.1 * hk + bl, 0, -0.6));
  // head turned away: back of the head only (no beak, no eyes); otherwise the beak sits on top
  const headAway = hsy < AWAY;
  if (hsy > BEAK_AWAY) add({ poly: beak, d: headAway ? head.d - 0.1 : head.d + 0.15, fill: L.beak || '#4a3c34', beak: true, cere: !L.duck && !L.chick ? HP(2.15 * hk, 0, 0.75) : null });
  // crest (herald)
  if (L.crest) {
    const cr = projEll(hcx, hsy, 0, 0, 0, 1.4, 1, 1.8, -0.6);
    const [ox, oy, od] = HP(-0.6, 0, 2.6);
    add({ e: { ...cr, x: ox, y: oy }, d: od + 0.2, fill: L.tail });
  }

  parts.sort((a, b) => a.d - b.d);

  // pass 1: one outer outline around everything
  c.fillStyle = OUT;
  c.strokeStyle = OUT;
  c.lineJoin = 'round';
  c.lineWidth = 2.1;
  if (!o.noOutline) for (const p of parts) {
    if (p.e) ellPath(c, p.e);
    else if (p.blob) blobPath(c, p.blob);
    else polyPath(c, p.poly);
    c.fill();
    c.stroke();
  }
  // legs (under the body, over the outline)
  if (!flying) {
    const lk = walking ? Math.sin(cyc * Math.PI * 2) : 0;
    c.strokeStyle = '#c95a46';
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    for (const sd of [-1, 1]) {
      const sw = motion ? lk * sd * 1.6 : lk * sd * 1.2;
      const hip = P(cx, sy, 0.6, sd * 1.9, bodyC - 3.2);
      const foot = P(cx, sy, 0.6 + sw, sd * 2.1, Math.max(0, sw * sd) * 0.6 * (walking ? 1 : 0));
      if (hip[2] < body.d - 3) continue;
      c.beginPath();
      c.moveTo(hip[0], hip[1]);
      c.lineTo(foot[0], foot[1]);
      c.stroke();
      if (detail) {
        const toe = P(cx, sy, 2 + sw, sd * 1.6, 0);
        c.beginPath();
        c.moveTo(foot[0], foot[1]);
        c.lineTo(toe[0], toe[1]);
        c.stroke();
      }
    }
    c.lineCap = 'butt';
  }
  // pass 2: shaded fills
  for (const p of parts) {
    if (p.e) {
      if (p.flat) {
        // one smooth tube: no per-sphere highlights (they would read as beads)
        c.fillStyle = p.fill;
        ellPath(c, p.e);
        c.fill();
      } else shadeEll(c, p.e, p.fill, level, L.shine && !p.wing ? 0.2 : 0);
      if (p.neck && pk < 0.5) {
        // iridescent patch, shifts with heading in C
        c.save();
        ellPath(c, p.e);
        c.clip();
        const shift = detail ? Math.sin(d * 2 + t * 0.6) * 0.8 : 0;
        c.fillStyle = L.neckB;
        c.beginPath();
        c.ellipse(p.e.x + shift, p.e.y + p.e.r2 * 0.35, p.e.r1 * 0.85, p.e.r2 * 0.55, p.e.th, 0, Math.PI * 2);
        c.fill();
        if (detail) {
          c.fillStyle = light(L.neckA, 0.35);
          c.beginPath();
          c.ellipse(p.e.x - shift - p.e.r1 * 0.3, p.e.y - p.e.r2 * 0.2, p.e.r1 * 0.35, p.e.r2 * 0.25, p.e.th, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
      if (p.wing) {
        c.save();
        ellPath(c, p.e);
        c.clip();
        const sd = p.wing;
        if (L.spots) {
          c.fillStyle = L.bar;
          for (const [f, sdd] of [[-0.6, 2.6], [-2.6, 2.3], [-4.4, 2.8], [-1.8, 3.4], [-3.6, 1.8]]) {
            const q = P(cx, sy, f * len, sd * sdd * wid, bodyC + 2.6 * hgt);
            c.beginPath();
            c.ellipse(q[0], q[1], 0.95, 0.7, 0, 0, Math.PI * 2);
            c.fill();
          }
        } else if (L.bar) {
          // two wing bands as filled closed shapes
          c.fillStyle = L.bar;
          // facing us they sit beside the head like ears; from behind paired bands read as a face
          c.globalAlpha = sy > 0.4 || (L.duck && sy < -0.3) ? 0 : sy < -0.3 ? 0.4 : 1;
          if (c.globalAlpha > 0) for (const f of [-2.2, -3.9]) {
            const e = projEll(cx, sy, f * len, sd * 3.1 * wid, bodyC + 2 * hgt, 0.5, 1.9, 1.2, pitch - 0.2, sd * 0.08);
            ellPath(c, e);
            c.fill();
          }
          c.globalAlpha = 1;
        }
        if (detail) {
          // feather scallops near the shoulder
          c.fillStyle = dark(p.fill, 0.18);
          for (let i = 0; i < 3; i++) {
            const q = P(cx, sy, (0.6 - i * 1.2) * len, sd * (2.2 + (i % 2) * 0.8) * wid, bodyC + 3 * hgt);
            c.beginPath();
            c.ellipse(q[0], q[1] + 0.3, 1.1, 0.55, 0, 0, Math.PI);
            c.fill();
          }
        }
        c.restore();
      }
      if (p.head) {
        // eye on the side facing the camera
        for (const sd of [-1, 1]) {
          if (headAway || !eyeFaces(hcx, hsy, sd) || (pk > 0.6 && hsy > 0.4)) continue;
          const ep = HP(1.25 * hk, sd * (L.chick ? 1.95 : 1.55) * hk, 0.55);
          if (o.debug) {
            c.fillStyle = '#ff00ff';
            c.beginPath();
            c.arc(ep[0], ep[1], 1.05, 0, Math.PI * 2);
            c.fill();
          } else if (detail) {
            c.fillStyle = L.eye;
            c.beginPath();
            c.arc(ep[0], ep[1], 1.05, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = OUT;
            c.beginPath();
            c.arc(ep[0] + hcx * 0.15, ep[1], 0.55, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = '#fffaf0';
            c.fillRect(ep[0] - 0.55, ep[1] - 0.65, 0.5, 0.5);
          } else {
            c.fillStyle = L.chick ? OUT : L.eye;
            c.beginPath();
            c.arc(ep[0], ep[1], L.chick ? 0.7 : 0.9, 0, Math.PI * 2);
            c.fill();
            if (!L.chick) {
              c.fillStyle = OUT;
              c.beginPath();
              c.arc(ep[0], ep[1], 0.42, 0, Math.PI * 2);
              c.fill();
            }
          }
          if (L.brow) {
            c.fillStyle = OUT;
            c.beginPath();
            c.moveTo(ep[0] - 1.4, ep[1] - 1.5);
            c.lineTo(ep[0] + 1.3 * Math.sign(hcx || 1), ep[1] - 0.9);
            c.lineTo(ep[0] - 1.2, ep[1] - 0.9);
            c.closePath();
            c.fill();
          }
        }
        if (L.scruffy && detail) {
          c.fillStyle = L.head;
          const tp = HP(-0.8, 0, 2.6);
          c.beginPath();
          c.moveTo(tp[0] - 1.6, tp[1] + 0.8);
          c.lineTo(tp[0] - 0.6, tp[1] - 1.4);
          c.lineTo(tp[0] + 0.2, tp[1] + 0.2);
          c.lineTo(tp[0] + 1.1, tp[1] - 1.1);
          c.lineTo(tp[0] + 1.6, tp[1] + 0.8);
          c.closePath();
          c.fill();
        }
      }
    } else if (p.blob) {
      c.fillStyle = p.fill;
      blobPath(c, p.blob);
      c.fill();
      c.fillStyle = p.tipFill;
      const [a, b] = p.flyTip;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.lineTo((a[0] + b[0]) / 2 + (p.blob[0][0] - a[0]) * 0.3, (a[1] + b[1]) / 2 + (p.blob[0][1] - a[1]) * 0.3);
      c.closePath();
      c.fill();
    } else {
      c.fillStyle = o.debug && p.beak ? '#00ff00' : p.fill;
      polyPath(c, p.poly);
      c.fill();
      if (p.band) {
        c.fillStyle = p.bandFill;
        polyPath(c, p.band);
        c.fill();
      }
      if (p.cere && !o.debug) {
        c.fillStyle = '#efe9de';
        c.beginPath();
        c.ellipse(p.cere[0], p.cere[1], 0.85, 0.55, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  if (L.shine && detail && !o.noSparkle) sparkle(c, cx, sy, bodyC, t, seed);
  c.restore();
}

function sparkle(c, cx, sy, bodyC, t, seed) {
  // a twinkle on the back now and then
  const k = (t * 1.3 + seed) % 1;
  if (k >= 0.3 || sy > 0.45) return; // facing us the face covers the back: no twinkle there
  const q = P(cx, sy, -2.5, 0, bodyC + 3.6);
  const r = 1.1 * Math.sin((k / 0.3) * Math.PI);
  c.fillStyle = '#fff8d6';
  c.beginPath();
  c.moveTo(q[0], q[1] - r * 1.6);
  c.lineTo(q[0] + r * 0.5, q[1]);
  c.lineTo(q[0], q[1] + r * 1.6);
  c.lineTo(q[0] - r * 0.5, q[1]);
  c.closePath();
  c.fill();
}

export function drawShadow(c, x, y, look, scale = 1, z = 0, detail = true) {
  const L = LOOKS[look] || LOOKS.basic;
  const s = scale * L.s * 0.92;
  const sh = 1 - Math.min(z, 60) / 140;
  c.fillStyle = L.shadow || 'rgba(58,44,34,0.24)';
  c.beginPath();
  c.ellipse(x, y, (L.shadow ? 8.6 : 7.2) * s * sh, (L.shadow ? 4.1 : 3.5) * s * sh, 0, 0, Math.PI * 2);
  c.fill();
  if (detail && z <= 2) {
    c.fillStyle = 'rgba(46,38,32,0.22)';
    c.beginPath();
    c.ellipse(x, y - 0.2, 3.6 * s, 1.6 * s, 0, 0, Math.PI * 2);
    c.fill();
  }
}

// Sprite cache for the game: poses are quantised (24 headings, 8 walk frames, idle look ×
// breath, 3 peck depths, 6 flap phases) and drawn once per type into small canvases at
// pixelRatio device px per unit; a frame then only blits. Least recently used sprites are
// dropped past max. Shadows and the golden sparkle stay live (cheap, and they move).
export function cachePose(o) {
  const seed = o.seed || 0;
  const t = o.t || 0;
  if ((o.z || 0) > 2) {
    const f = Math.floor((((t * 24 + seed * 5) / (Math.PI * 2)) % 1 + 1) % 1 * 6);
    return { key: 'f' + f, o: { z: 3, flap: Math.sin((f / 6) * Math.PI * 2) } };
  }
  const pk = Math.min(1, o.peck || 0);
  if (pk > 0.05) {
    const q = pk > 0.8 ? 1 : pk > 0.45 ? 0.62 : 0.3;
    return { key: 'p' + q, o: { peck: q } };
  }
  if (o.walking) {
    const f = Math.floor(((t * 2.6 + seed) % 1) * 8);
    return { key: 'w' + f, o: { walking: true, cyc: f / 8 } };
  }
  const lk = Math.sin(t * 0.9 + seed * 11);
  const look = lk > 0.55 ? 1 : lk < -0.55 ? -1 : 0;
  const br = Math.sin(t * 2.4 + seed * 6) > 0 ? 1 : -1;
  return { key: 'i' + look + br, o: { look, breath: br } };
}
export function createPigeonCache({ pixelRatio = 2, max = 1600, level = 'C', makeCanvas } = {}) {
  const DIRS = 24;
  const map = new Map();
  const mk = makeCanvas || ((w, h) => {
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    return cv;
  });
  return {
    get size() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    draw(c, x, y, look, o = {}) {
      const L = LOOKS[look] || LOOKS.basic;
      const scale = o.scale || 1;
      const z = o.z || 0;
      drawShadow(c, x, y, look, scale, z, level === 'C');
      const di = ((Math.round(((o.dir || 0) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
      const ps = cachePose(o);
      const key = look + '|' + di + '|' + ps.key + '|' + scale;
      let sp = map.get(key);
      if (sp) {
        map.delete(key);
        map.set(key, sp);
      } else {
        const unit = 44 * L.s * scale; // box in game units
        const w = Math.ceil(unit * pixelRatio);
        const cv = mk(w, w);
        const cx = cv.getContext('2d');
        cx.scale(pixelRatio, pixelRatio);
        drawPigeon(cx, unit / 2, unit * 0.68 + (ps.o.z || 0), look, { ...ps.o, dir: (di / DIRS) * Math.PI * 2, level, scale, noShadow: true, noSparkle: true, t: 0, seed: 0 });
        sp = { cv, unit };
        map.set(key, sp);
        if (map.size > max) map.delete(map.keys().next().value);
      }
      const lift = z > 2 ? z - 3 : 0;
      c.drawImage(sp.cv, x - sp.unit / 2, y - sp.unit * 0.68 - lift, sp.unit, sp.unit);
      if (L.shine && level === 'C') {
        const s = scale * L.s * 0.92;
        c.save();
        c.translate(x, y - lift);
        c.scale(s, s);
        sparkle(c, Math.cos(o.dir || 0), Math.sin(o.dir || 0), 6.2, o.t || 0, o.seed || 0);
        c.restore();
      }
    },
  };
}
