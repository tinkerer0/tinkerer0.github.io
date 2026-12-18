// Funfair decor (광장 가꾸기): id → { make(P, D, gx, gy, t), block: [rx, ry], noBlock?, anim? }, as
// DECOR_ART in decor3d.js. Rare-linked: balloon stall, teacup ride, cotton candy cart, ring toss;
// small: ticket booth, gift boxes, flag pole, striped lamp. Only the base palette (P) and the decor
// materials (D) are used, so each also draws on the icon sheet.
import { raw, clamp } from './core.js';
import { ball, frustum, capsule3, box, pyramid, card3, skin3, model, blob3, sdTorus, rotX, rotY, rotZ, convex, I3 } from './core3d.js';
import { G } from './view.js';
import { fbm2, rng, lit } from './kit.js';

const { floor, abs, sin, cos, atan2, PI, max, hypot } = Math;
const TAU = PI * 2;
const sh = lit(0.28, 0.48, 0.14);
const gl = lit(0.3, 0.48, 0.16, 0.5, 10);
const soft = lit(0.32, 0.46, 0.16, 0.15, 6);
const glow = (l) => clamp(0.74 + 0.22 * l, 0.5, 1);

// a many-sided cone whose raster bound holds its whole base (wide flat roofs; see map-funfair.js)
function cone(c, r, hy, sides, s) {
  const planes = [[0, -1, 0, hy], [0, 1, 0, 4 * (r + hy)]];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU + PI / sides;
    planes.push([(2 * hy * cos(a)) / r, 1, (2 * hy * sin(a)) / r, hy]);
  }
  convex(c, planes, s, I3, hypot(r, hy));
}
const stripesX = (gx, w, a, b) => (qx, qy, qz, wx) => (floor((wx - gx + 300) / w) % 2 ? b : -1);
const stripesAng = (gx, z, n, b) => (qx, qy, qz, wx, wy, wz) => (floor(((atan2(wz - z, wx - gx) + PI) / TAU) * n) % 2 ? b : -1);

// 풍선 가게: a little striped stand with an awning, a big bunch of balloons tied to it
export function balloonstall(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(D.pane, o);
    skin3(stripesX(gx, 3.4, D.pane, P.white));
    box([gx, 9, z], [12, 9, 7], soft);
    skin3(null);
    raw(P.white, o);
    box([gx, 18.6, z], [13, 0.8, 8], sh);
    // counter front: a pink board, a few balloons laid out
    raw(D.blossom, o);
    box([gx, 10, z + 7.4], [11, 4, 0.5], soft);
    raw(P.iron, o);
    for (const s of [-1, 1]) capsule3([gx + s * 11, 18.6, z + 7], [gx + s * 11, 30, z + 9], 0.6, sh);
    const r = ord();
    raw(P.red, r);
    skin3(stripesX(gx, 4, P.red, P.white));
    box([gx, 30.5, z + 4], [14, 0.8, 8], sh, rotX(-0.35));
    skin3(null);
    for (let i = 0; i < 8; i++) {
      raw(i % 2 ? P.white : P.red, r);
      ball([gx - 12.25 + i * 3.5, 26.8, z + 11.6], [1.8, 1.6, 0.8], soft);
    }
    // the bunch: strings from the stand's corner, balloons in a loose dome above
    const b = ord();
    const COL = [P.red, P.yellow, D.pane, D.lime, D.blossom, P.violet, D.orange, P.red, P.yellow, D.blossom, D.pane, D.lime];
    const hx = gx - 10;
    const hz = z + 2;
    const R = rng(931);
    for (let i = 0; i < COL.length; i++) {
      const a = i * 2.4;
      const rr = 3 + (i % 4) * 3.2;
      const p = [hx + cos(a) * rr, 44 + (i % 3) * 6 + R() * 4, hz + sin(a) * rr * 0.8];
      raw(P.white, b);
      capsule3([hx, 19, hz], [p[0], p[1] - 5.6, p[2]], 0.2, 0.7);
      raw(COL[i], b);
      ball(p, [5, 6, 5], lit(0.34, 0.48, 0.16, 0.6, 12));
      ball([p[0], p[1] - 6.2, p[2]], 0.9, soft);
    }
  };
}

// 찻잔 놀이기구: a round pastel platform with a gold rim, three big teacups on saucers round a
// teapot on the hub (drawn at K × the base size: the biggest funfair decor)
export function teacups(P, D, gx, gy) {
  const K = 1.3;
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    // local (x, h, z) round the ride's centre → world
    const w = (x, h, dz) => [gx + x * K, h * K, z + dz * K];
    const o = ord();
    raw(P.white, o);
    frustum(w(0, 0, 0), w(0, 3, 0), 30 * K, 30 * K, soft);
    raw(P.yellow, o);
    frustum(w(0, 3, 0), w(0, 4, 0), 30.6 * K, 30.6 * K, gl);
    raw(D.blossom, o);
    skin3(stripesAng(gx, z, 16, P.white));
    frustum(w(0, 4, 0), w(0, 4.6, 0), 28 * K, 28 * K, 0.62);
    skin3(null);
    // hub: a teapot (body, lid, spout, handle)
    const h = ord();
    raw(D.teal, h);
    frustum(w(0, 4.6, 0), w(0, 10, 0), 6 * K, 6 * K, soft);
    raw(P.white, h);
    ball(w(0, 16, 0), [7 * K, 6.4 * K, 7 * K], gl);
    raw(D.teal, h);
    ball(w(0, 22.2, 0), [3.6 * K, 1.6 * K, 3.6 * K], gl);
    ball(w(0, 24.2, 0), 1.2 * K, gl);
    capsule3(w(6, 14, 0), w(11, 20, 0), 1.2 * K, gl);
    model(w(-7, 16, 0), rotX(PI / 2), K);
    blob3([0, 0, 0], 5, (x, y, z2) => sdTorus(x, y, z2, 3, 0.9), gl, { steps: 24, ao: 0 });
    model();
    raw(P.yellow, h);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ball(w(cos(a) * 6.6, 12, sin(a) * 6.6), K, () => 0.85);
    }
    // three cups round the hub, each on its saucer, a handle pointing out
    const COL = [[D.pane, P.white], [D.blossom, P.white], [P.yellow, D.orange]];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      const cx = cos(a) * 18;
      const cz = sin(a) * 18;
      const c = ord();
      raw(P.white, c);
      frustum(w(cx, 4.6, cz), w(cx, 6, cz), 9.4 * K, 9.4 * K, gl);
      raw(COL[i][0], c);
      skin3((qx, qy, qz, wx, wy) => (abs(wy - 11 * K) < 1.4 * K ? COL[i][1] : -1));
      frustum(w(cx, 6, cz), w(cx, 16, cz), 4.6 * K, 8 * K, lit(0.32, 0.5, 0.16, 0.5, 10));
      skin3(null);
      raw(P.white, c);
      frustum(w(cx, 15.4, cz), w(cx, 16.2, cz), 8.4 * K, 8.4 * K, gl);
      raw(P.wood, c);
      frustum(w(cx, 14.6, cz), w(cx, 15.2, cz), 7.2 * K, 7.2 * K, 0.4);
      raw(COL[i][0], c);
      capsule3(w(cx + cos(a) * 7.6, 14, cz + sin(a) * 7.6), w(cx + cos(a) * 11, 12.4, cz + sin(a) * 11), K, gl);
      capsule3(w(cx + cos(a) * 11, 12.4, cz + sin(a) * 11), w(cx + cos(a) * 7.2, 8.4, cz + sin(a) * 7.2), K, gl);
    }
  };
}

// 솜사탕 수레: a pink cart with a steel bowl machine, a rack of cotton candy clouds on sticks and
// a striped parasol
export function cottoncandy(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(D.blossom, o);
    skin3(stripesX(gx, 3, D.blossom, P.white));
    box([gx, 12, z], [11, 5, 7], soft);
    skin3(null);
    raw(P.white, o);
    box([gx, 17.6, z], [12, 0.8, 8], sh);
    raw(P.iron, o);
    for (const s of [-1, 1]) {
      model([gx - 4, 6, z + s * 7.6], rotX(PI / 2));
      blob3([0, 0, 0], 8, (x, y, z2) => sdTorus(x, y, z2, 5, 1), lit(0.22, 0.46, 0.1), { steps: 28, ao: 0 });
      model();
    }
    capsule3([gx + 7, 0, z], [gx + 7, 7, z], 0.8, sh);
    // the spinning bowl with a cloud of floss in it
    const m = ord();
    raw(D.tin, m);
    frustum([gx - 4, 18.4, z], [gx - 4, 23, z], 4, 7, gl);
    raw(D.blossom, m);
    ball([gx - 4, 24, z], [6, 3.4, 6], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.6 + 0.3 * l + (fbm2(wx * 0.8, wz * 0.8 + wy, 2) - 0.5) * 0.3, 0.3, 1));
    // rack with candy floss on sticks: pink, blue, white
    raw(P.wood, m);
    box([gx + 6, 24, z], [3, 6, 1.4], sh);
    const CL = [D.blossom, D.pane, P.white, D.blossom, D.pane];
    for (let i = 0; i < 5; i++) {
      const px = gx + 4 + (i % 2) * 4;
      const py = 30 + floor(i / 2) * 5 - (i % 2) * 2;
      raw(P.white, m);
      capsule3([px, py - 6, z + 1.4], [px, py - 2, z + 1.4], 0.35, 0.7);
      raw(CL[i], m);
      ball([px, py, z + 1.6], [2.8, 3, 2.6], (l, qx, qy, qz, nv, up, spec, wx, wy, wz) => clamp(0.6 + 0.3 * l + (fbm2(wx * 1.2, wy * 1.2, 2) - 0.5) * 0.3, 0.3, 1));
    }
    // parasol
    const r = ord();
    raw(P.white, r);
    capsule3([gx - 10, 17, z - 6], [gx - 10, 48, z - 6], 0.6, sh);
    raw(D.blossom, r);
    skin3(stripesAng(gx - 10, z - 6, 12, P.white));
    cone([gx - 10, 50, z - 6], 18, 6, 12, lit(0.32, 0.46, 0.18));
    skin3(null);
    raw(P.yellow, r);
    ball([gx - 10, 56.6, z - 6], 1.2, gl);
  };
}

// 고리 던지기: a striped booth with an awning, a stepped shelf of bottles, rings on a peg, prizes
export function ringtoss(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    // back wall and two side walls
    raw(D.teal, o);
    skin3(stripesX(gx, 4, D.teal, P.white));
    box([gx, 15, z - 7], [18, 15, 1], soft);
    skin3(null);
    raw(P.white, o);
    for (const s of [-1, 1]) box([gx + s * 18, 15, z - 1], [1, 15, 7], soft);
    // counter
    raw(P.red, o);
    skin3(stripesX(gx, 4, P.red, P.white));
    box([gx, 5, z + 6], [18, 5, 1.6], soft);
    skin3(null);
    raw(P.wood, o);
    box([gx, 10.6, z + 6], [19, 0.7, 2.4], sh);
    // stepped shelf with bottles
    const b = ord();
    raw(P.wood, b);
    for (let k = 0; k < 3; k++) box([gx, 2 + k * 4, z - 4 + k * -0.8], [15 - k * 2, 2 + k * 2, 2], sh);
    const BC = [D.lime, D.pane, D.orange, D.lime, D.pane];
    for (let k = 0; k < 3; k++) {
      const n = 6 - k;
      for (let i = 0; i < n; i++) {
        const px = gx - (n - 1) * 2.4 + i * 4.8;
        const py = 4 + k * 8;
        raw(BC[(i + k) % BC.length], b);
        frustum([px, py, z - 3 - k * 0.8], [px, py + 4.2, z - 3 - k * 0.8], 1.4, 1.4, gl);
        capsule3([px, py + 4.2, z - 3 - k * 0.8], [px, py + 6.4, z - 3 - k * 0.8], 0.6, gl);
      }
    }
    // rings hanging on the right post, a teddy prize on the left
    raw(P.yellow, b);
    for (let i = 0; i < 3; i++) {
      model([gx + 18.4, 22 - i * 2.4, z + 3], rotZ(PI / 2 - 0.2));
      blob3([0, 0, 0], 4, (x, y, z2) => sdTorus(x, y, z2, 2.4, 0.5), gl, { steps: 20, ao: 0 });
      model();
    }
    raw(D.crust, b);
    ball([gx - 14, 24, z - 4], [3, 3.2, 2.4], soft);
    ball([gx - 14, 28.6, z - 4], 2.4, soft);
    for (const s of [-1, 1]) ball([gx - 14 + s * 1.8, 30.6, z - 4], 0.9, soft);
    // awning with a scalloped edge and a sign
    const r = ord();
    raw(P.red, r);
    skin3(stripesX(gx, 4, P.red, P.white));
    box([gx, 31.5, z - 0.6], [20, 0.8, 8], sh, rotX(-0.3));
    skin3(null);
    for (let i = 0; i < 10; i++) {
      raw(i % 2 ? P.white : P.red, r);
      ball([gx - 18 + i * 4, 28.6, z + 7.2], [2, 1.6, 0.8], soft);
    }
    raw(P.yellow, r);
    box([gx, 37, z - 7], [10, 3, 0.6], gl);
    raw(P.glass, r);
    for (let k = 0; k < 5; k++) ball([gx - 8 + k * 4, 37, z - 6.2], 0.8, glow);
  };
}

// 매표소: a striped booth with a dark window and counter, a pointed roof and a lit sign
export function ticketbooth(P, D, gx, gy) {
  return (ord) => {
    const c0 = G(gx, gy, 0);
    model([c0[0], 0, c0[2]], I3, 1.1);
    const o = ord();
    raw(P.white, o);
    skin3((qx, qy, qz, wx, wy) => (wy > 3 && floor((wx + 300) / 3.4) % 2 ? D.blossom : -1));
    box([0, 15, 0], [11, 15, 9], soft);
    skin3(null);
    raw(D.navy, o);
    box([0, 19, 9.2], [6.4, 5, 0.4], 0.22);
    raw(P.yellow, o);
    box([0, 13, 10.6], [8, 0.8, 2], gl);
    const r = ord();
    raw(D.teal, r);
    box([0, 31, 0], [13, 1, 11], soft);
    pyramid([0, 39, 0], 13, 7, 11, 4, lit(0.32, 0.5, 0.16, 0.2, 6), rotY(PI / 4));
    raw(P.yellow, r);
    ball([0, 47, 0], 1.8, gl);
    raw(P.red, r);
    box([0, 28, 10.4], [9, 3, 0.6], soft);
    raw(P.glass, r);
    for (let k = 0; k < 6; k++) ball([-7.5 + k * 3, 28, 11.2], 0.9, glow);
    model();
  };
}

// 선물 상자: a heap of wrapped boxes with ribbons and bows
export function giftboxes(P, D, gx, gy) {
  const BOX = [
    [-5, 0, 3, 6, 5, 5, P.red, P.yellow, 0.2],
    [5, 1, -1, 5, 4.4, 4.6, D.pane, P.white, -0.3],
    [-1, 5, -4, 4, 3.6, 4, D.lime, D.blossom, 0.5],
    [-4, 10.4, 2, 3.6, 3, 3.6, D.blossom, P.white, -0.2],
    [8, 0, 5, 3.4, 3, 3.4, P.yellow, P.red, 0.1],
  ];
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    for (const [dx, y0, dz, w, h, d, c, rb, yaw] of BOX) {
      const o = ord();
      const cx = gx + dx;
      const cz = z + dz;
      model([cx, y0 + h, cz], rotY(yaw));
      raw(c, o);
      skin3((qx, qy, qz) => (abs(qx) < 0.9 || abs(qz) < 0.9 ? rb : -1));
      box([0, 0, 0], [w, h, d], lit(0.3, 0.5, 0.16, 0.3, 8));
      skin3(null);
      raw(rb, o);
      for (const s of [-1, 1]) ball([s * 1.6, h + 0.8, 0], [1.6, 1, 1], gl, rotZ(s * 0.5));
      ball([0, h + 0.6, 0], 0.8, gl);
      model();
    }
  };
}

// 깃발: a tall white mast on a pastel plinth, a big striped banner and a gold finial
export function flagpole(P, D, gx, gy) {
  return (ord) => {
    const z = G(gx, gy, 0)[2];
    const o = ord();
    raw(D.blossom, o);
    box([gx, 3, z], [5, 3, 5], soft);
    raw(P.white, o);
    box([gx, 6.4, z], [5.6, 0.6, 5.6], sh);
    capsule3([gx, 6, z], [gx, 84, z], 1, gl);
    raw(P.yellow, o);
    ball([gx, 85.6, z], 2, gl);
    // the banner: red and white bands, swallowtail, gently waved
    const f = ord();
    raw(P.red, f);
    // card3 hands skin and shade the card's own (a, b) coordinates
    skin3((a, b) => (floor((b + 1) * 2.5) % 2 ? P.white : -1));
    card3([gx + 12, 74, z], [11, 0, 0], [0, 8, 0], (a, b) => !(a > 0.6 && abs(b) < (a - 0.6) * 1.6), (l, a) => clamp(0.62 + 0.2 * abs(l) + 0.12 * sin(a * 6), 0.3, 0.95));
    skin3(null);
    // a little string of bunting down to the plinth
    const PEN = [P.yellow, D.pane, D.lime, D.blossom];
    let prev = [gx, 60, z];
    for (let k = 1; k <= 5; k++) {
      const p = [gx - k * 3.6, 60 - k * 10.6, z + k * 1.2];
      raw(P.iron, f);
      capsule3(prev, p, 0.25, 0.3);
      if (k < 5) {
        raw(PEN[k % PEN.length], f);
        card3([p[0], p[1] - 2.4, p[2]], [1.8, 0, 0], [0, 2.4, 0], (u, v) => abs(u) < (v + 1) / 2, 0.62);
      }
      prev = p;
    }
  };
}

// 줄무늬 가로등: a candy-striped post with a gold collar and a glowing round globe
export function stripelamp(P, D, gx, gy) {
  return (ord) => {
    const c = G(gx, gy, 0);
    const o = ord();
    raw(P.red, o);
    skin3((qx, qy, qz, wx, wy, wz) => (floor(wy / 3 + atan2(wz - c[2], wx - c[0]) * 0.6) % 2 ? P.white : -1));
    frustum([c[0], 0, c[2]], [c[0], 50, c[2]], 1.8, 1.4, gl);
    skin3(null);
    raw(P.yellow, o);
    frustum([c[0], 0, c[2]], [c[0], 4, c[2]], 3.6, 2.6, gl);
    frustum([c[0], 50, c[2]], [c[0], 52, c[2]], 2, 3.2, gl);
    // a little arm with a hanging star sign
    capsule3([c[0], 42, c[2]], [c[0] + 8, 42, c[2]], 0.5, gl);
    capsule3([c[0] + 7, 42, c[2]], [c[0] + 7, 39, c[2]], 0.25, 0.5);
    card3([c[0] + 7, 36, c[2]], [3, 0, 0], [0, 3, 0], (u, v) => {
      const a = atan2(v, u);
      const r = hypot(u, v);
      return r < 0.55 + 0.45 * abs(cos(a * 2.5));
    }, 0.7);
    raw(P.glass, ord());
    ball([c[0], 56.5, c[2]], 4.6, glow);
  };
}

export const FUNFAIR_DECOR = {
  balloonstall: { make: balloonstall, block: [14, 8] },
  teacups: { make: teacups, block: [39, 19] },
  cottoncandy: { make: cottoncandy, block: [14, 8] },
  ringtoss: { make: ringtoss, block: [20, 9] },
  ticketbooth: { make: ticketbooth, block: [13, 8] },
  giftboxes: { make: giftboxes, block: [11, 6] },
  flagpole: { make: flagpole, block: [6, 4] },
  stripelamp: { make: stripelamp, block: [4, 3] },
};
