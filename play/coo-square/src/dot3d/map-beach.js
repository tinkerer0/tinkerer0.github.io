// Beach (해변): the sea along the top (no walking), a foam line on a wavy shore, wet then dry
// rippled sand, a wooden boardwalk across the bottom. Striped parasols with loungers (a sunbather
// on one tosses crumbs), a towel and a beach ball, buoys bobbing offshore. Beyond the core (world
// bakes): more sea with a pier and sailboats, the beach and boardwalk running on both ways with
// more parasols, loungers, snack kiosks and lamps, dunes with beach grass, fences and palms below.
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, card3, skin3, model, rotY, rotZ, rotX, I3 } from './core3d.js';
import { G } from './view.js';
import { stampGlow, stander, lamp, kiosk } from './props.js';
import { PEOPLE } from './person3d.js';
import { hash2, fbm2, rng, lit, gridded } from './kit.js';
import { beachDecorMats, cone } from './decor-beach.js';

let HV = 0;
const { floor, abs, sin, cos, atan2, PI, max, min, exp } = Math;
const TAU = PI * 2;

function beachMats(M) {
  return {
    sand: M('4a3424 6a4c30 8c6a40 ad8a52 c8a466 dcbb7c ead09a f4e2b8 fbf0d4', '2e2016', 0.3, 0.08),
    wet: M('2e2a2c 44392f 5e4c38 7a6244 937650 aa8c62 c0a278', '1e1a1a', 0.3, 0.06),
    sea: M('0b2a44 0f3c5a 145070 1a6886 25809a 3a9aac 5cb4bc 8acec8 bce6d8', '081c30', 0.32, 0.04),
    shallow: M('1a5a6a 22707a 2e8a8a 44a29a 62baa8 86d0b8 b0e4cc dcf4e2', '103e4a', 0.32, 0.04),
    foam: M('7aa6b0 a2c6c8 c8e2de e6f4ee fbfffa', '5a8690', 0.3, 0),
    board: M('2a2224 3e3332 54473f 6c5c4f 857160 9d8873 b5a08a cdb9a2 e2d2bc', '1a1416', 0.22, 0.1),
    shell: M('8a6a6a b08c86 d0b0a4 ead2c4 fbeee4', '5a4444', 0.2, 0),
    pole: M('3b3a4a 5c5a68 817e88 a8a3a8 ccc6c2 ebe4da fffaf0', '24232e', 0.16, 0.12),
    teal: M('10262a 163a3e 1e5054 2a686a 3c8482 58a29c 82c2b8', '0a1a1c', 0.16, 0.12),
    blue: M('121a30 1a2a4e 223c6e 2e5292 3e6cb0 5a8ccc 86b0e2', '0c1020', 0.16, 0.12),
    trunk: M('2a1c16 3e2a1e 563a26 6e4c30 88603c a07650 b88c66', '1a110c', 0.22, 0.1),
    frond: M('0f2a1c 163c24 1f522c 2a6a34 3a843c 52a046 74b858', '0a1a12', 0.24, 0.1),
  };
}

// people in beach clothes: bare feet (shoes = skin), shorts and bright tops
const BEACH_PEOPLE = [
  { skin: '#e3b48a', hair: '#3b2a22', top: '#e8664d', bottom: '#3e6cb0', shoes: '#e3b48a' },
  { skin: '#f1cfa6', hair: '#c9a06a', top: '#f5c850', bottom: '#f2e4c4', shoes: '#f1cfa6', hat: '#e9d9b4' },
  { skin: '#d9a982', hair: '#1f1b1a', top: '#58a29c', bottom: '#2c3140', shoes: '#d9a982' },
  { ...PEOPLE.gran, top: '#f2e4c4', bottom: '#5a8ccc', shoes: '#f0c9a0', hat: '#e9d9b4' },
  { ...PEOPLE.kid, top: '#e05a6a', bottom: '#f5c850', shoes: '#f1cfa6' },
  { skin: '#c99670', hair: '#4a3324', top: '#ffffff', bottom: '#d9493f', shoes: '#c99670' },
];

export function buildBeach(api) {
  HV = api.HV ?? api.H;
  const { P, W, H, top, add, M, X0, X1, Y0, Y1 } = api;
  const B = beachMats(M);
  // the decor's own materials through api.M (animated props rebuild the same palette)
  P.__beachDecor = beachDecorMats(M);
  const outer = !!api.outer;
  // the shore: wavy across the core; beyond it a slower bay curve that only ever pulls the sea
  // back (up), so nothing outside the core reaches lower than the core's own shore
  const shore = (x) => {
    let s = top + 64 + 6 * sin(x * 0.035) + 4 * sin(x * 0.09 + 1);
    if (x < 0 || x > W) {
      const u = x < 0 ? -x : x - W;
      s -= (1 - exp(-u / 90)) * (22 + 18 * sin(u * 0.008 + (x < 0 ? 0.5 : 2.1)));
    }
    return s;
  };
  const bw0 = H - 132;
  const bw1 = H - 92;
  const gyOf = (wz) => wz / 2 + HV / 2;
  // a pier into the sea out on the left (world only): its boards are ground
  const pier = { x: -230, w: 16, y0: -430 };
  const onPier = (x, gy) => outer && abs(x - pier.x) < pier.w && gy > pier.y0 && gy < shore(x) + 4;
  api.walkTop = top + 82;
  // noise: exact over the core's one-screen bake, read from grids over a world
  const nz = (fn, step) => (outer ? gridded(fn, X0, 2 * (Y0 - HV / 2), X1, 2 * (Y1 - HV / 2), step) : fn);
  const foamN = nz((x, z) => fbm2(x * 0.06, z * 0.03, 2), 2);
  const swellN = nz((x, z) => fbm2(x * 0.02, z * 0.004, 2), 4);
  const seaN = nz((x, z) => fbm2(x * 0.05, z * 0.05, 2), 3);
  const duneN = nz((x, z) => fbm2(x * 0.012, z * 0.012, 3), 4);
  const ripN = nz((x, z) => fbm2(x * 0.03, z * 0.03, 2), 3);
  api.ground = {
    mat: B.sand,
    skin: (wx, wy, wz) => {
      const gy = gyOf(wz);
      if (onPier(wx, gy)) return B.board;
      const s = shore(wx);
      const fo = (foamN(wx, wz) - 0.5) * 6;
      if (gy < s - 14 + fo * 0.5) return gy < s - 40 ? B.sea : B.shallow;
      if (gy < s - 7 + fo) return B.foam;
      if (gy < s + 12 + fo) return B.wet;
      if (gy > bw0 && gy < bw1) return B.board;
      if (hash2(floor(wx / 2), floor(wz / 3)) > 0.9975) return B.shell;
      return B.sand;
    },
    shade: (wx, wz, z, m) => {
      const gy = gyOf(wz);
      const s = shore(wx);
      if (m === B.sea || m === B.shallow) {
        // swell lines parallel to the shore, sparkles, darker with depth (a pier's shadow on it)
        const d = s - gy;
        const sw = sin(d * 0.42 - swellN(wx, wz) * 4);
        const sp = hash2(floor(wx / 2), floor(wz / 2)) > 0.985 ? 0.3 : 0;
        let sh = 0.62 - min(d, 300) * 0.0015 - (d > 40 ? 0.08 : 0) + (sw > 0.75 ? 0.14 : sw < -0.6 ? -0.08 : 0) + sp + (seaN(wx, wz) - 0.5) * 0.18;
        if (outer && wx > pier.x + pier.w && wx < pier.x + pier.w + 7 && gy > pier.y0 && gy < s) sh -= 0.2;
        return clamp(sh, 0.05, 0.98);
      }
      if (m === B.foam) return clamp(0.6 + (fbm2(wx * 0.3, wz * 0.3, 1) - 0.5) * 0.5, 0.05, 0.98);
      if (m === B.wet) {
        const d = gy - s;
        return clamp(0.5 + d * 0.01 + (hash2(floor(wx), floor(wz)) - 0.5) * 0.08 + (abs(sin(wx * 0.05 + d * 0.5)) < 0.05 ? 0.2 : 0), 0.05, 0.95);
      }
      if (m === B.board) {
        if (onPier(wx, gy)) {
          // pier: boards across, a seam every 6 along its length
          const k = floor(gy / 3);
          let sh = 0.58 + (hash2(k, 7) - 0.5) * 0.14;
          if (gy - k * 3 < 0.5) sh -= 0.22;
          if (abs(wx - pier.x) > pier.w - 1.6) sh -= 0.18;
          return clamp(sh, 0.05, 0.95);
        }
        // boardwalk: boards laid across the walk, a seam every 8, grain, dark beam edges, nails
        const k = floor(wx / 8);
        const fx = wx / 8 - k;
        let sh = 0.6 + (hash2(k, 3) - 0.5) * 0.16 + sin(wz * 0.9 + k * 3) * 0.03;
        if (fx < 0.12) sh -= 0.24;
        else if (fx > 0.86) sh += 0.06;
        if (gy < bw0 + 3) sh -= 0.18;
        if (gy > bw1 - 2) sh -= 0.26;
        if (hash2(k, floor(wz / 9)) > 0.93 && abs(fx - 0.5) < 0.08) sh -= 0.16;
        return clamp(sh, 0.05, 0.95);
      }
      if (m === B.shell) return 0.7;
      // dry sand: wind ripples, grain, soft dunes; a dark lip just under the boardwalk
      const r = sin(wz * 0.32 + wx * 0.05 + ripN(wx, wz) * 7);
      let sh = 0.62 + (duneN(wx, wz) - 0.5) * (gy > bw1 + 60 ? 0.34 : 0.18) + (hash2(floor(wx), floor(wz)) - 0.5) * 0.1;
      if (r > 0.8) sh += 0.06;
      else if (r < -0.85) sh -= 0.06;
      if (gy > bw1 && gy < bw1 + 3) sh -= 0.2 - (gy - bw1) * 0.05; // the deck's contact shade on the sand
      return clamp(sh, 0.05, 0.95);
    },
  };

  // ------------------------------------------------------------------ props
  const parasol = (x, y, ca, cb, lean = 0) => (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(B.pole, o);
    const tip = [x + lean * 6, 52, c[2]];
    capsule3([x, 0, c[2]], tip, 0.9, lit(0.3, 0.5, 0.14, 0.4, 8));
    const r = ord();
    raw(ca, r);
    const seg = (wx, wz) => floor(((atan2(wz - c[2], wx - tip[0]) + PI) / TAU) * 12 + 0.5) % 12;
    skin3((qx, qy, qz, wx, wy, wz) => (seg(wx, wz) % 2 ? cb : -1));
    cone([tip[0], 46, c[2]], 28, 6, 12, lit(0.32, 0.5, 0.16, 0.15, 6));
    frustum([tip[0], 37.5, c[2]], [tip[0], 40, c[2]], 27, 27.6, lit(0.3, 0.46, 0.1));
    skin3(null);
    raw(B.pole, r);
    ball(tip, 1.6, lit(0.3, 0.5, 0.14));
  };
  // yaw 0: backrest at +x; the sunbather faces the other way
  const lounger = (x, y, cush, yaw = 0) => (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    const wd = lit(0.3, 0.46, 0.14, 0.12, 6);
    raw(P.wood, o);
    const T = (dx, h, dz) => [c[0] + dx * cos(yaw) + dz * sin(yaw), h, c[2] - dx * sin(yaw) + dz * cos(yaw)];
    for (const dx of [-12, 8]) for (const dz of [-5, 5]) capsule3(T(dx, 0, dz), T(dx, 5, dz), 0.7, wd);
    box(T(-2, 5.5, 0), [15, 0.9, 6], wd, rotY(yaw));
    raw(cush, o);
    skin3((qx, qy, qz, wx) => (floor((wx - c[0] + 40) / 3) % 2 ? B.pole : -1));
    box(T(-4, 7.2, 0), [11, 1.1, 5.4], lit(0.34, 0.46, 0.18), rotY(yaw));
    box(T(10, 11, 0), [6, 1, 5.4], lit(0.34, 0.46, 0.18), rotZ(cos(yaw) > 0 ? 0.75 : -0.75));
    skin3(null);
  };
  const beachBall = (x, y) => (ord) => {
    const c = G(x, y, 7);
    const o = ord();
    const cols = [P.red, P.yellow, P.white, B.blue, P.red, P.white];
    raw(P.white, o);
    skin3((qx, qy, qz, wx, wy, wz) => (wy > 12.8 ? P.white : cols[floor(((atan2(wz - c[2], wx - c[0]) + PI) / TAU) * 6) % 6]));
    ball(c, 7, lit(0.34, 0.5, 0.16, 0.5, 10));
    skin3(null);
  };
  const towel = (x, y, a = P.red, b = P.white, yaw = 0.25) => (ord) => {
    const c = G(x, y, 0.3);
    const o = ord();
    raw(a, o);
    skin3((qx, qy, qz, wx, wy, wz) => (floor((wz - c[2] + 40) / 5) % 2 ? b : -1));
    box(c, [10, 0.3, 17], 0.62, rotY(yaw));
    skin3(null);
  };
  const buoy = (x, y, col = P.red) => (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(col, o);
    skin3((qx, qy, qz, wx, wy) => (wy > 3 && wy < 6 ? P.white : -1));
    ball([c[0], 3, c[2]], [5, 5, 5], lit(0.34, 0.5, 0.16, 0.4, 8));
    skin3(null);
    raw(P.iron, o);
    capsule3([c[0], 7, c[2]], [c[0], 14, c[2]], 0.6, 0.5);
    raw(P.yellow, o);
    ball([c[0], 15, c[2]], 1.5, 0.7);
  };
  // the boardwalk: a plank deck 2 high over the sand (its top hides the painted boards), a fascia
  // board along its front with the plank ends, posts every 48 sunk in the sand, edge beams on top.
  // Flat (drawn with the ground): pigeons and people walk over it; 2 high is 1.7 dots, so feet sit on it
  const bx0 = outer ? X0 : 0;
  const bwW = outer ? X1 - X0 : W;
  const DH = 2; // deck height
  const deckSh = (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => {
    // top: boards laid across the walk (seams every 8), grain, nails; front: the fascia, plank ends
    const k = floor(wx / 8);
    const fx = wx / 8 - k;
    if (up > 0.5) {
      let sh = 0.38 + 0.4 * l + 0.1 + (hash2(k, 3) - 0.5) * 0.16 + sin(wz * 0.9 + k * 3) * 0.03;
      if (fx < 0.12) sh -= 0.24;
      else if (fx > 0.86) sh += 0.06;
      if (hash2(k, floor(wz / 9)) > 0.93 && abs(fx - 0.5) < 0.08) sh -= 0.16;
      return clamp(sh, 0.05, 0.95);
    }
    // the fascia: a darker board than the deck, plank ends as faint seams
    let sh = 0.16 + 0.36 * l + (hash2(floor(wx / 24), 7) - 0.5) * 0.08;
    if (wy < 0.6) sh -= 0.1; // grit and shade where it meets the sand
    if (fx < 0.1) sh -= 0.07;
    return clamp(sh, 0.03, 0.9);
  };
  add(W / 2, bw1, (ord) => {
    raw(B.board, ord());
    box(G(bx0 + bwW / 2, (bw0 + bw1) / 2, DH / 2), [bwW / 2 + 4, DH / 2, bw1 - bw0], deckSh);
    // edge beams on the deck, front and back
    box(G(bx0 + bwW / 2, bw1 - 1, DH + 0.5), [bwW / 2 + 4, 0.5, 2], lit(0.28, 0.5, 0.12));
    box(G(bx0 + bwW / 2, bw0 + 1, DH + 0.5), [bwW / 2 + 4, 0.5, 2], lit(0.28, 0.5, 0.12));
    // posts at the front, a little proud of the fascia
    for (let x = Math.ceil(bx0 / 48) * 48 + 20; x < bx0 + bwW; x += 48) box(G(x, bw1 + 1, DH / 2 + 0.6), [2, DH / 2 + 0.6, 2], lit(0.12, 0.5, 0.1));
  }, { flat: true });
  const sit = (x, y, look, dir, toss, seat = 8) => api.people.push({ look, pose: 'sit', toss, seat, x, y, sortY: y + 0.5, dir });
  // left: a red parasol over a lounger turned to face the middle, a sunbather who tosses crumbs
  const L = { x: 70, y: H * 0.42 };
  add(L.x, L.y, parasol(L.x, L.y, P.red, P.white, 0.4), { block: { x: L.x, y: L.y - 1, rx: 4, ry: 3 } });
  add(L.x + 26, L.y + 12, lounger(L.x + 26, L.y + 12, B.teal, PI), { block: { x: L.x + 26, y: L.y + 11, rx: 17, ry: 7 } });
  sit(L.x + 22, L.y + 12, BEACH_PEOPLE[1], 0.1, true);
  // right: a blue parasol and an empty lounger, a towel spread beside it
  const R = { x: W - 72, y: H * 0.62 };
  add(R.x, R.y, parasol(R.x, R.y, B.blue, P.yellow, -0.4), { block: { x: R.x, y: R.y - 1, rx: 4, ry: 3 } });
  add(R.x - 30, R.y + 12, lounger(R.x - 30, R.y + 12, P.red, 0), { block: { x: R.x - 30, y: R.y + 11, rx: 17, ry: 7 } });
  add(W * 0.58, H * 0.5, towel(W * 0.58, H * 0.5), { flat: true });
  add(W * 0.5, H * 0.33, beachBall(W * 0.5, H * 0.33));
  // buoys offshore
  add(56, top + 26, buoy(56, top + 26), { noBlock: true });
  add(W * 0.52, top + 14, buoy(W * 0.52, top + 14, P.yellow), { noBlock: true });
  // someone on the boardwalk looking at their phone
  stander(api, W * 0.16, H - 110, BEACH_PEOPLE[2], { pose: 'phone', dir: PI * 0.4 });
  // decor the player can buy: a bathing hut up on the left above the parasol, a lifeguard tower on
  // the right, an ice cream cart on the boardwalk, a sandcastle low on the left
  api.decorAt?.('beachhut', 46, H * 0.29);
  api.decorAt?.('lifeguard', W - 44, H * 0.37);
  api.decorAt?.('icecream', W * 0.7, H - 110);
  api.decorAt?.('sandcastle', W * 0.27, H * 0.7);
  // small decor: shells near the waterline, surfboards on the right edge, a bucket on the left,
  // a deck chair below the boardwalk
  api.decorAt?.('shells', W * 0.4, top + 104);
  api.decorAt?.('surfboards', W - 24, H * 0.5);
  api.decorAt?.('sandbucket', 34, H * 0.58);
  api.decorAt?.('deckchair', W * 0.5, H - 44);
  if (outer) beachWorld(api, B, { shore, bw0, bw1, pier, parasol, lounger, towel, buoy, beachBall, sit });
}

// ------------------------------------------------------------------------------- world
function beachWorld(api, B, k) {
  const { P, W, H, X0, X1, Y0, Y1, add } = api;
  const { shore, bw0, bw1, pier, parasol, lounger, towel, buoy, beachBall, sit } = k;
  const ok = (x, y, m = 24) => api.inWorld(x, y, m);
  const inCore = (x, y, m = 0) => x > -m && x < W + m && y > -m && y < HV + m;
  const R = rng(41);
  const glows = [];
  let nLook = 0;
  const look = () => BEACH_PEOPLE[nLook++ % BEACH_PEOPLE.length];
  const cols = [[P.red, P.white], [B.blue, P.yellow], [B.teal, P.white], [P.yellow, P.red], [P.violet, P.white], [P.green, P.yellow]];
  // the pier: posts along both edges, a rail, a bench at the end
  add(pier.x, shore(pier.x), (ord) => {
    const o = ord();
    raw(P.wood, o);
    for (let y = pier.y0 + 6; y < shore(pier.x); y += 24) for (const s of [-1, 1]) {
      const c = G(pier.x + s * (pier.w + 1), y, 0);
      capsule3([c[0], -4, c[2]], [c[0], 7, c[2]], 1.3, lit(0.3, 0.48, 0.14));
    }
    for (const s of [-1, 1]) capsule3(G(pier.x + s * (pier.w + 1), pier.y0 + 6, 7), G(pier.x + s * (pier.w + 1), shore(pier.x) - 4, 7), 0.6, lit(0.3, 0.48, 0.14));
  }, { flat: true });
  // sailboats and buoys out at sea
  const sailboat = (x, y, sail, yaw) => (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(P.white, o);
    model([c[0], 2, c[2]], rotY(yaw));
    ball([0, 0, 0], [16, 4, 6], lit(0.32, 0.5, 0.16));
    raw(B.blue, o);
    box([0, 0.6, 0], [15, 0.8, 5.4], 0.4);
    raw(B.pole, o);
    capsule3([2, 2, 0], [2, 40, 0], 0.6, 0.6);
    raw(P.white, o);
    card3([2, 21, 0.2], [0, 18, 0], [-14, 0, 0], (a, b) => b > -1 + (a + 1) * 0.9 && b < 1 && a > -1, 0.66);
    raw(sail, o);
    card3([3, 18, 0.2], [0, 15, 0], [10, 0, 0], (a, b) => b > -1 && b < 1 - (a + 1) * 0.9, 0.6);
    model();
  };
  for (const [x, y, s, yaw] of [[-120, -260, P.red, 0.2], [520, -180, B.blue, -0.3], [260, -520, P.yellow, 0.4], [-300, -620, B.teal, -0.2], [640, -560, P.red, 0.1]]) {
    if (ok(x, y, 40)) add(x, y, sailboat(x, y, s, yaw), { noBlock: true });
  }
  for (let i = 0; i < 9; i++) {
    const x = X0 + 60 + i * ((X1 - X0 - 120) / 8);
    const y = -40 - (i % 3) * 30;
    if (!inCore(x, y, 30) && ok(x, y)) add(x, y, buoy(x, y, i % 2 ? P.yellow : P.red), { noBlock: true });
  }
  // the beach either side of the core: parasols with loungers, towels, balls; people on them
  const spots = [];
  for (let x = X0 + 50; x < X1 - 40; x += 92) for (const f of [0.3, 0.55]) {
    const y = H * f + (hash2(x, f * 10) - 0.5) * 60;
    if (inCore(x, y, 70)) continue;
    spots.push([x + (hash2(x, 3) - 0.5) * 30, y]);
  }
  let nToss = 0;
  spots.forEach(([x, y], i) => {
    if (!ok(x, y, 30) || y < shore(x) + 30) return;
    const [a, b] = cols[i % cols.length];
    const kind = i % 4;
    if (kind === 3) {
      add(x, y, towel(x, y, a, b, (hash2(i, 9) - 0.5) * 1.2), { flat: true });
      if (hash2(i, 4) > 0.5) add(x + 18, y - 10, beachBall(x + 18, y - 10));
      return;
    }
    add(x, y, parasol(x, y, a, b, (hash2(i, 5) - 0.5)), { block: { x, y: y - 1, rx: 4, ry: 3 } });
    const right = x > W / 2;
    const lx = x + (right ? -28 : 26);
    add(lx, y + 12, lounger(lx, y + 12, cols[(i + 2) % cols.length][0], right ? 0 : PI), { block: { x: lx, y: y + 11, rx: 17, ry: 7 } });
    if (kind !== 1) {
      const toss = nToss < 3 && kind === 0;
      if (toss) nToss++;
      sit(lx + (right ? 4 : -4), y + 12, look(), right ? PI - 0.1 : 0.1, toss);
    }
  });
  // the boardwalk runs on: snack kiosks, lamps, benches facing the sea, strollers
  for (let x = X0 + 80; x < X1 - 60; x += 140) {
    if (inCore(x, bw0, 30)) continue;
    const y = bw0 + 2;
    if (!ok(x, y)) continue;
    if (floor((x - X0) / 140) % 2) {
      add(x, y, kiosk(P, x, y, { body: B.teal, roofA: P.red, roofB: P.white }), { block: { x, y: y - 2, rx: 16, ry: 9 } });
    } else {
      add(x, y - 4, lamp(P, x, y - 4));
      glows.push([x, y - 4]);
    }
  }
  for (const [x, f, pose] of [[-150, 0, 'walk'], [520, 0, 'stand'], [-300, 1, 'phone'], [650, 1, 'stand']]) {
    const y = bw0 + 8 + f * 18;
    if (ok(x, y)) stander(api, x, y, look(), { pose, toss: false, dir: PI / 2 + (hash2(x, 2) - 0.5) });
  }
  // dunes below: beach grass clumps, slat fences, palms; a few towels and kids at the top of it
  const grass = (x, y, s) => (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(B.frond, o);
    const r2 = rng(floor(x * 7 + y));
    for (let i = 0; i < 9; i++) {
      const a = r2() * TAU;
      const h = (8 + r2() * 8) * s;
      capsule3([c[0] + cos(a) * 2 * s, 0, c[2] + sin(a) * 2 * s], [c[0] + cos(a) * 6 * s, h, c[2] + sin(a) * 5 * s], 0.5, lit(0.3, 0.5, 0.16));
    }
  };
  // a sand fence of leaning slats on two wires, from (x0, y0) to (x1, y1)
  const fence = (x0, y0, x1, y1) => (ord) => {
    const o = ord();
    raw(P.wood, o);
    const n = Math.max(2, floor(Math.hypot(x1 - x0, (y1 - y0) * 2) / 4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const c = G(x, y, 0);
      capsule3([c[0], 0, c[2]], [c[0] + (hash2(x, y) - 0.5) * 1.2, 8 + hash2(x, 1) * 3 - abs(sin(t * 9)) * 1.5, c[2]], 0.6, lit(0.3, 0.48, 0.14));
    }
    for (const h of [3, 7]) capsule3(G(x0, y0, h), G(x1, y1, h), 0.35, 0.4);
  };
  const palm = (x, y, s) => (ord) => {
    const c = G(x, y, 0);
    const o = ord();
    raw(B.trunk, o);
    const lean = (hash2(x, y) - 0.5) * 14;
    let px = c[0];
    let py = 0;
    for (let i = 0; i < 9; i++) {
      const nx = c[0] + lean * ((i + 1) / 9) ** 1.6;
      frustum([px, py, c[2]], [nx, py + 7 * s, c[2]], (3.2 - i * 0.15) * s, (2.8 - i * 0.15) * s, (l, qx, qy, qz, nv, up, spec, wx, wy) => clamp(0.3 + 0.46 * l + ((wy % (7 * s)) < 1.2 ? -0.12 : 0), 0.03, 0.97));
      px = nx;
      py += 7 * s;
    }
    const f = ord();
    raw(B.frond, f);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      for (let j = 1; j <= 5; j++) {
        const t = j / 5;
        ball([px + cos(a) * 22 * t * s, py + 3 * s - 10 * t * t * s, c[2] + sin(a) * 20 * t * s], [5 * s * (1 - t * 0.5), 1.6 * s, 3 * s * (1 - t * 0.5)], lit(0.3, 0.5, 0.18), rotY(-a));
      }
    }
    raw(B.trunk, f);
    for (let i = 0; i < 4; i++) ball([px + (i - 1.5) * 2, py - 1.5, c[2] + (i % 2) * 2], 1.8 * s, lit(0.3, 0.46, 0.14));
  };
  // grass in clumps around dune crests, a few loose tufts
  const crest = [];
  for (let i = 0; i < 26; i++) crest.push([X0 + 20 + R() * (X1 - X0 - 40), bw1 + 50 + R() * (Y1 - bw1 - 80)]);
  for (const [cx, cy] of crest) {
    const n = 3 + floor(R() * 6);
    for (let j = 0; j < n; j++) {
      const x = cx + (R() - 0.5) * 60;
      const y = cy + (R() - 0.5) * 26;
      if (inCore(x, y, 10) || !ok(x, y, 12)) continue;
      add(x, y, grass(x, y, 0.8 + R() * 0.7), { flat: true });
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = X0 + 20 + R() * (X1 - X0 - 40);
    const y = bw1 + 40 + R() * (Y1 - bw1 - 60);
    if (!inCore(x, y, 10) && ok(x, y, 12)) add(x, y, grass(x, y, 0.6 + R() * 0.4), { flat: true });
  }
  // sand fences: short runs at odd angles, following the dunes
  for (let i = 0; i < 16; i++) {
    const x0 = X0 + 30 + R() * (X1 - X0 - 180);
    const y0 = bw1 + 90 + R() * (Y1 - bw1 - 160);
    const len = 50 + R() * 110;
    const a = (R() - 0.5) * 0.9;
    const x1 = x0 + cos(a) * len;
    const y1 = y0 + sin(a) * len * 0.5;
    if (inCore(x0, y0, 10) || inCore(x1, y1, 10) || !ok(x1, y1, 12)) continue;
    add((x0 + x1) / 2, max(y0, y1), fence(x0, y0, x1, y1), { flat: true });
  }
  for (const [x, y, s] of [[-80, bw1 + 120, 1.1], [-300, bw1 + 80, 1], [450, bw1 + 110, 1.15], [660, bw1 + 260, 1], [-200, bw1 + 380, 1.2], [160, bw1 + 420, 1.1], [560, bw1 + 560, 1.2], [-60, bw1 + 640, 1], [300, bw1 + 760, 1.1], [-320, bw1 + 820, 1.05]]) {
    if (ok(x, y, 30) && !inCore(x, y, 20)) add(x, y, palm(x, y, s), { block: { x, y: y - 1, rx: 6, ry: 4 } });
  }
  // a few spread towels and a kid with a ball on the dunes
  for (const [x, y, i] of [[60, bw1 + 200, 0], [300, bw1 + 260, 2], [-180, bw1 + 230, 4], [520, bw1 + 330, 1]]) {
    if (!ok(x, y) || inCore(x, y, 10)) continue;
    const [a, b] = cols[i % cols.length];
    add(x, y, towel(x, y, a, b, (hash2(i, 2) - 0.5) * 1.4), { flat: true });
    sit(x, y + 2, look(), PI / 2, false, 1);
  }
  api.after.push(() => {
    for (const [x, y] of glows) stampGlow(G(x, y, 65), 12, [1, 0.7, 0.3], 0.3);
  });
}
