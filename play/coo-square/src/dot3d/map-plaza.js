// Plaza: paving slabs around a two-tier fountain with a bronze pigeon, lamps, benches, planters.
import { raw, addGlow, clamp } from './core.js';
import { model, ball, frustum, capsule3, box, pyramid, blob3, card3, floor3, skin3, sdTorus, rotY, rotX, rotZ, mm, I3 } from './core3d.js';
import { G, toScreen, resetMats, M } from './view.js';
import { hash2, hash3, fbm2, noise2, rng, lit, masonry, ripple, gridded } from './kit.js';

const { floor, max, min, abs, sin, cos, PI, hypot, atan2, sqrt } = Math;
const TAU = PI * 2;
import { fountain, lamp, planter, bin, benchWithSitter, edgeCanopies, stampGlow, benchToward, stander, kiosk, monument } from './props.js';
import { parkMats, tree, bush } from './map-park.js';
import { PEOPLE } from './person3d.js';

// view height: ground y ↔ depth conversions use the whole screen; api.H is the play height above the banner
let HV = 0;

const RING0 = 60;
const RING1 = 100;
// wd (world bakes only): world edges X0/X1, gravel avenues under the tree rows, the monument's
// sett ring. The granite border and the promenade follow the world's edges.
function plazaGround(P, W, H, fx, fy, wd = null) {
  const fz = 2 * (fy - HV / 2);
  const X0 = wd ? wd.X0 : 0;
  const X1 = wd ? wd.X1 : W;
  const mz = wd ? 2 * (wd.mon.y - HV / 2) : 0;
  // world bakes: a plain square root for distances, the slab grime read from a grid
  const dist = wd ? (a, b) => sqrt(a * a + b * b) : hypot;
  const grime = wd ? gridded((x, z) => fbm2(x * 0.025, z * 0.02, 3), X0, 2 * (wd.Y0 - HV / 2), X1, 2 * (wd.Y1 - HV / 2), 4) : (x, z) => fbm2(x * 0.025, z * 0.02, 3);
  const onAvenue = (wx) => {
    for (const ax of wd.avenues) if (abs(wx - ax) < 19) return wx - ax;
    return null;
  };
  const SL = 30; // slab size (world): 30 × 15 dots on screen
  const slab = (wx, wz) => {
    const row = floor(wz / SL);
    const col = floor(wx / SL);
    return { row, col, ex: wx - col * SL, ez: wz - row * SL };
  };
  return {
    skin: (wx, wy, wz) => {
      const r = dist(wx - fx, wz - fz);
      if (r < RING1) return P.sett;
      if (r < RING1 + 5) return P.granite;
      if (wx < X0 + 9 || wx > X1 - 9) return P.granite;
      if (wd) {
        const rm = dist(wx - wd.mon.x, wz - mz);
        if (rm < 64) return P.sett;
        if (rm < 69) return P.granite;
        const a = onAvenue(wx);
        if (a !== null) return abs(a) > 16.5 ? P.granite : wd.gravel;
        for (const is of wd.islands) {
          const ri = dist(wx - is.x, wz - is.z);
          if (ri < is.r) return wd.gravel;
          if (ri < is.r + 3.5) return P.granite;
        }
      }
      const { row, col } = slab(wx, wz);
      if (hash2(floor(wx / 4), floor(wz / 6)) > 0.9988) return P.leafFall;
      // a promenade border of darker slabs 2 slabs in from each side, and the odd darker slab
      if (wx < X0 + 39 || wx > X1 - 39) return P.paveCool;
      if (hash2(col * 5 + 3, row * 11 + 1) > 0.95) return P.paveCool;
      return P.pave;
    },
    shade: (wx, wz, z, m) => {
      let r = dist(wx - fx, wz - fz);
      let sh = 0.58;
      if (m === P.leafFall) return 0.5 + hash2(floor(wx), floor(wz)) * 0.3;
      if (wd) {
        if (m === wd.gravel) {
          // raked fine gravel: grain, soft patches, darker by the kerbs
          const a = abs(onAvenue(wx) ?? 0);
          return clamp(0.56 + (hash2(floor(wx * 1.3), floor(wz * 0.7)) - 0.5) * 0.22 + (fbm2(wx * 0.05, wz * 0.03, 2) - 0.5) * 0.16 - (a > 14 ? 0.1 : 0), 0.05, 0.95);
        }
        const rm = dist(wx - wd.mon.x, wz - mz);
        if (rm < 69) {
          // the monument's ring of setts: same pattern as the fountain's, smaller
          if (rm >= 64) return clamp(0.52 + (rm > 67.5 ? -0.16 : rm < 65.5 ? 0.08 : 0), 0.05, 0.95);
          const ring = floor(rm / 8);
          const fr = rm / 8 - ring;
          const circ = (TAU * (ring * 8 + 4)) / 9;
          const aa = ((atan2(wz - mz, wx - wd.mon.x) + PI) / TAU) * circ + (ring & 1) * 0.5;
          const fa = aa - floor(aa);
          sh = 0.58 + (hash3(floor(aa), ring, 5) - 0.5) * 0.12;
          if (fr < 0.13 || fa < 0.1) sh -= 0.2;
          else if (fr > 0.8) sh += 0.07;
          return clamp(sh, 0.05, 0.95);
        }
      }
      if (r < RING1) {
        // concentric rings of setts fanning around the fountain
        const ring = floor((r - RING0) / 8);
        const fr = (r - RING0) / 8 - ring;
        const circ = (TAU * (RING0 + ring * 8 + 4)) / 9;
        const a = ((atan2(wz - fz, wx - fx) + PI) / TAU) * circ + (ring & 1) * 0.5;
        const fa = a - floor(a);
        sh = 0.58 + (hash3(floor(a), ring, 3) - 0.5) * 0.12;
        if (fr < 0.13 || fa < 0.1) sh -= 0.2;
        else if (fr > 0.8) sh += 0.07;
        return clamp(sh + (fbm2(wx * 0.05, wz * 0.05, 2) - 0.5) * 0.1, 0.05, 0.95);
      }
      if (r < RING1 + 5) return clamp(0.52 + (r > RING1 + 3.5 ? -0.16 : r < RING1 + 1.5 ? 0.08 : 0) + (hash2(floor(atan2(wz - fz, wx - fx) * 24), 9) - 0.5) * 0.08, 0.05, 0.95);
      if (wd && m === P.granite && wx >= X0 + 9 && wx <= X1 - 9) {
        // kerb stones along a gravel avenue
        const rr = floor(wz / 16);
        return clamp(0.5 + (hash2(rr, floor(wx)) - 0.5) * 0.08 + (wz / 16 - rr < 0.12 ? -0.2 : 0), 0.05, 0.95);
      }
      if (wx < X0 + 9 || wx > X1 - 9) {
        const rr = floor(wz / 16);
        const f = wz / 16 - rr;
        sh = 0.48 + (hash2(rr, wx < X0 + 9 ? 1 : 2) - 0.5) * 0.1;
        if (f < 0.12 || (wx > X0 + 7.6 && wx < X0 + 9) || (wx > X1 - 9 && wx < X1 - 7.6)) sh -= 0.2;
        else if (f < 0.3) sh += 0.06;
        return clamp(sh, 0.05, 0.95);
      }
      const { row, col, ex, ez } = slab(wx, wz);
      const h = hash2(col, row);
      sh = 0.67 + (h - 0.5) * 0.08;
      if (ex < 1.1 || ez < 2.1) sh -= 0.2; // joint
      else if (ez < 4.1) sh += 0.06; // far edge catches the light
      else if (ez > SL - 2.1) sh -= 0.05;
      else if (ex < 2.2) sh += 0.03;
      else if (ex > SL - 1.2) sh -= 0.04;
      // grime gathers in big soft patches; a crack on the odd slab
      sh += (grime(wx, wz) - 0.5) * 0.1;
      if (h > 0.97) {
        // a crack running corner to corner
        const cl = abs(ex * (SL / SL) - ez - sin(ex * 0.4) * 2);
        if (cl < 1.1 && ex > 4 && ex < SL - 4) sh -= 0.14;
      }
      return clamp(sh, 0.05, 0.95);
    },
  };
}

export function buildPlaza(api) {
  HV = api.HV ?? api.H;
  const { P, W, H, top, t, add } = api;
  const fx = W / 2;
  const fy = top + 40;
  const wd = api.outer ? plazaWorldGround(api) : null;
  api.ground = plazaGround(P, W, H, fx, fy, wd);
  add(fx, fy, fountain(P, fx, fy, t), { block: { x: fx, y: fy + 1, rx: 57, ry: 30 }, anim: { period: 2, frames: 8, make: (tt) => fountain(P, fx, fy, tt) } });
  // not a mirror: a lamp top left and one low on the right, a planter left, a pair of planters
  // higher up on the right, the old lady's bench low left, the man's bench further up right
  const lamps = [[26, top + 70], [W - 22, H * 0.66]];
  for (const [x, y] of lamps) add(x, y, lamp(P, x, y));
  // benches face the plaza: the sitters throw toward the pigeons (seen from behind)
  benchWithSitter(api, 40, H - 40, PI - 0.45, 'gran');
  benchWithSitter(api, W - 44, H - 118, PI + 0.5, 'man');
  const pl = (x, y, fl, seed) => add(x, y, planter(P, x, y, fl, seed), { block: { x, y: y - 3, rx: 16, ry: 10 } });
  pl(18, H * 0.54, [P.red, P.white, P.yellow], 3);
  pl(W - 18, H * 0.34, [P.violet, P.white, P.red], 4);
  pl(W - 30, H * 0.34 + 18, [P.yellow, P.red, P.white], 5);
  add(78, H - 22, bin(P, 78, H - 22));
  // decor the player can buy: a bird bath in the garden strip between the lamp and the planter
  // on the left; a dovecote by the man's bench under the right lamp
  api.decorAt?.('birdbath', 46, H * 0.4);
  api.decorAt?.('dovecote', W - 26, H * 0.75);
  // a wishing well in the open left of the middle, below the planter; a popcorn cart at the
  // bottom between the two benches, facing the square
  api.decorAt?.('wishingwell', 76, H * 0.68);
  api.decorAt?.('popcorncart', W * 0.6, H - 34);
  // small decor: pots of flowers on the right between the planter pair and the lamp, a signpost
  // on the upper left lawn strip, a bike rack under the man's bench, a postbox by the bin
  api.decorAt?.('flowerpots', W - 24, H * 0.5);
  api.decorAt?.('signpost', 84, H * 0.25);
  api.decorAt?.('bikerack', W - 40, H - 56);
  api.decorAt?.('mailbox', W * 0.38, H - 26);
  api.shadowOnly.push(wd ? edgeCanopies(P, api.X1 - api.X0, api.Y1 - api.Y0, 11, { x0: api.X0, y0: api.Y0 }) : edgeCanopies(P, W, H, 11));
  api.after.push(() => {
    for (const [x, y] of lamps) stampGlow(G(x, y, 65), 12, [1, 0.7, 0.3], 0.3);
  });
  if (wd) plazaWorld(api, wd);
}

// ------------------------------------------------------------------------------- world
// Beyond the core, not a mirror: on the left a formal avenue of plane trees in a gravel strip with
// a lamp row; on the right round gravel islands with tree groups and benches. Kiosks, a bronze
// pigeon monument below, planters in pairs and gaps, bins along the promenades.
// Rows sit at the edges of successive zoom steps so each zoomed-out view is framed.
function plazaWorldGround(api) {
  const { W, HV, X0, X1 } = api;
  return {
    X0,
    X1,
    Y0: api.Y0,
    Y1: api.Y1,
    // left: a formal avenue of plane trees; right: round gravel islands, each with a few trees
    avenues: [-155],
    islands: [
      { x: W + 168, y: -0.64 * HV, r: 44 },
      { x: W + 150, y: 0.2 * HV, r: 56 },
      { x: W + 182, y: 0.98 * HV, r: 38 },
      { x: W + 146, y: 1.62 * HV, r: 50 },
    ].map((i) => ({ ...i, z: 2 * (i.y - HV / 2) })),
    mon: { x: W / 2, y: HV * 1.45 },
    gravel: api.M('2e2621 463a31 5f5042 7a6854 948168 ad9a7e c4b295 d9c9ad ebdfc6', '1e1814', 0.3, 0.06),
  };
}

const SITTERS = ['gran', 'man', 'commuterB', 'commuterA', { ...PEOPLE.gran, top: '#5f7fa8', scarf: '#c0553f' }, { ...PEOPLE.man, top: '#a8584a', hair: '#8a5a3a' }];
const STANDERS = [{ ...PEOPLE.man, top: '#6d8f5a' }, 'kid', { ...PEOPLE.commuterB, top: '#7f62a8', hair: '#c9a06a' }, 'commuterA', { ...PEOPLE.kid, top: '#3f8f8a' }];

function plazaWorld(api, wd) {
  const { P, W, HV, X0, X1, add } = api;
  const Mt = parkMats(api);
  const ok = (x, y) => api.inWorld(x, y, 22);
  const glows = [];
  let nSit = 0;
  let nStand = 0;
  let nPeople = 0;
  // about one person in three throws bread
  const tossNext = () => nPeople++ % 3 === 1;
  const lampAt = (x, y) => {
    if (!ok(x, y)) return;
    add(x, y, lamp(P, x, y));
    glows.push([x, y]);
  };
  const treeAt = (x, y, seed, big) => ok(x, y) && add(x, y, tree(Mt, x, y, seed, big * 1.2), { block: { x, y: y - 4, rx: 14 * big, ry: 9 * big } });
  const FL = [[P.red, P.white, P.yellow], [P.violet, P.white, P.red], [P.yellow, P.red, P.white], [P.white, P.violet, P.yellow]];
  let nPl = 0;
  const planterAt = (x, y) => {
    if (!ok(x, y)) return;
    add(x, y, planter(P, x, y, FL[nPl % 4], 20 + nPl), { block: { x, y: y - 3, rx: 16, ry: 10 } });
    nPl++;
  };
  const binAt = (x, y) => ok(x, y) && add(x, y, bin(P, x, y));
  const benchAt = (x, y, sit = true) => {
    if (!ok(x, y)) return;
    benchToward(api, x, y, sit ? SITTERS[nSit++ % SITTERS.length] : null, { toss: sit && tossNext() });
  };
  const standAt = (x, y, opts = {}) => {
    if (!ok(x, y)) return;
    const toss = opts.toss ?? tossNext();
    stander(api, x, y, STANDERS[nStand++ % STANDERS.length], { ...opts, toss });
  };
  // LEFT: a formal avenue of plane trees (a little irregular), a lamp row inside it, benches
  // with bins at even steps, planters at even steps along the edge promenade
  {
    const ax = wd.avenues[0];
    let i = 0;
    for (let y = -0.86 * HV; y < 1.95 * HV; y += 0.235 * HV, i++) treeAt(ax + (hash2(i, 0) - 0.5) * 6, y + (hash2(0, i) - 0.5) * 16, 40 + i, 0.9 + hash2(i + 7, 0) * 0.25);
  }
  for (let y = -0.55 * HV; y < 1.95 * HV; y += 0.4 * HV) lampAt(-72, y);
  for (let y = -0.62 * HV; y < 1.95 * HV; y += 0.52 * HV) lampAt(X0 + 26, y);
  for (const [i, f] of [-0.42, 0.5, 1.42].entries()) {
    benchAt(-112, f * HV, i !== 1);
    binAt(-112 + (i === 1 ? -34 : 34), f * HV + 6);
  }
  for (const f of [-0.05, 0.52, 1.08, 1.62]) planterAt(X0 + 18, f * HV);
  for (const [i, f] of [0.05, 1.3].entries()) benchAt(X0 + 72, f * HV, i === 0);

  // RIGHT: gravel islands with two or three trees (one has a single big tree), benches turned
  // toward them here and there, lamps where the islands leave room, a looser edge
  const ISL = [
    [[-16, -5, 1.0], [17, 6, 0.85]],
    [[-22, -8, 1.05], [20, -5, 0.9], [-2, 11, 0.8]],
    [[0, 0, 1.3]],
    [[-17, 3, 0.95], [15, -7, 1.0]],
  ];
  wd.islands.forEach((is, j) => ISL[j].forEach(([dx, dy, big], t) => treeAt(is.x + dx, is.y + dy, 70 + j * 7 + t, big)));
  // and a couple of loose trees between them
  treeAt(X1 - 56, 0.72 * HV, 91, 0.95);
  treeAt(W + 116, 1.28 * HV, 92, 0.85);
  const [i0, i1, i2, i3] = wd.islands;
  benchAt(i1.x - i1.r - 22, i1.y + 10);
  binAt(i1.x - i1.r - 4, i1.y + 22);
  benchAt(i2.x - 40, i2.y + 34, false);
  benchAt(i3.x + 8, i3.y - 46);
  standAt(i0.x - i0.r - 18, i0.y + 12, { pose: 'phone' });
  for (const [x, f] of [[W + 70, -0.18], [W + 92, 0.62], [W + 46, 1.4], [X1 - 26, 0.44], [X1 - 30, 1.5]]) lampAt(x, f * HV);
  planterAt(X1 - 18, 0.28 * HV);
  planterAt(X1 - 22, 0.28 * HV + 22);
  planterAt(X1 - 18, 1.22 * HV);
  benchAt(X1 - 72, -0.3 * HV, true);
  binAt(X1 - 40, -0.3 * HV + 8);

  // above the core: a bench and a bin on the left, a planter off-centre, a kiosk on the left and
  // a pair of planters on the right; then a broken row of planters (pairs and gaps)
  benchAt(82, -0.15 * HV);
  binAt(46, -0.14 * HV);
  planterAt(W / 2 + 36, -0.19 * HV);
  standAt(W - 70, -0.1 * HV, { carry: 'popcorn', scale: 0.8 });
  {
    const x = 36;
    const y = -0.42 * HV;
    if (ok(x, y)) {
      add(x, y, kiosk(P, x, y, {}), { block: { x, y: y - 1, rx: 20, ry: 11 } });
      standAt(x + 30, y + 14, { dir: Math.PI * 0.9 + 0.2, toss: false });
    }
  }
  planterAt(W - 44, -0.47 * HV);
  planterAt(W - 14, -0.445 * HV);
  for (const [x, f] of [[-80, -0.66], [-46, -0.66], [116, -0.69], [250, -0.64], [284, -0.64], [430, -0.68]]) planterAt(x, f * HV);

  // below the core: a bench, an off-centre planter, someone standing on the right
  benchAt(95, 1.13 * HV);
  planterAt(W / 2 - 46, 1.12 * HV);
  binAt(W - 110, 1.15 * HV);
  standAt(W - 64, 1.1 * HV);
  // the monument in its sett ring with four lamps (a landmark, kept formal)
  const m = wd.mon;
  if (ok(m.x, m.y)) add(m.x, m.y, monument(P, m.x, m.y, 0.6), { block: { x: m.x, y: m.y - 1, rx: 24, ry: 13 } });
  for (const [dx, dy] of [[-48, -24], [48, -24], [-48, 26], [48, 26]]) lampAt(m.x + dx, m.y + dy);
  standAt(m.x - 70, m.y + 6, { pose: 'phone' });
  standAt(m.x + 66, m.y - 10, { carry: 'popcorn', scale: 0.8 });
  // the bottom edge: a bench and bin, a pair of planters, an empty bench, one planter
  benchAt(-40, 1.76 * HV);
  binAt(-6, 1.77 * HV);
  planterAt(140, 1.72 * HV);
  planterAt(172, 1.745 * HV);
  benchAt(300, 1.79 * HV, false);
  planterAt(440, 1.73 * HV);

  // a kiosk in each outer strip, at different heights and colours
  for (const [x, y, i] of [[X0 + 118, 0.55 * HV, 0], [X1 - 118, 1.12 * HV, 1]]) {
    if (!ok(x, y)) continue;
    add(x, y, kiosk(P, x, y, i ? { body: P.violet, roofA: P.yellow } : { body: P.green, roofA: P.white, roofB: P.green }), { block: { x, y: y - 1, rx: 20, ry: 11 } });
    standAt(x + (i ? -28 : 28), y + 16);
  }
  api.after.push(() => {
    for (const [x, y] of glows) stampGlow(G(x, y, 65), 12, [1, 0.7, 0.3], 0.3);
  });
}
