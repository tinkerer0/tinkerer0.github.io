// Bread as 3D dot sprites in the same light, ramps and outline as the pigeons and people:
// crumbs on the ground (three shapes + gold), and what flies through the air (a torn chunk of
// bread, a paper bag, a baguette, a slice of cake, market seeds), each in 8 tumbling frames.
import { raw, gSh } from './core.js';
import { model, ball, capsule3, frustum, box, floor3, shadow3, light3, shadowRes, g3, rotX, rotZ, mm, I3 } from './core3d.js';
import { beginView, finishSprite, outerOutline, viewPixels, G, resetMats, mat } from './view.js';
import { rampOf } from './pigeon3d.js';

const { cos, sin, PI, max } = Math;

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ink = (h) => {
  const c = hex(h);
  return '#' + c.map((v) => Math.round(v * 0.3 + 0x1b * 0.7).toString(16).padStart(2, '0')).join('');
};
const matOf = (h, d = 0.18) => mat(rampOf(h), ink(h), d, 0.12);

const C = {
  crust: '#c3803d',
  crustD: '#9a5a26',
  crumb: '#f2c47a',
  pale: '#e9b45c',
  paper: '#e9dcc0',
  paperD: '#c9b48c',
  sponge: '#f3d77a',
  cream: '#fbf3e2',
  berry: '#d9493f',
  gold: '#f2c53d',
  seed: '#e0bd5c',
};

// render one sprite: draw(M) builds the model around the origin (ground point 0,0); box U × U
function bake(U, lift, draw, { shadow = true } = {}) {
  shadowRes(128);
  const x0 = -Math.floor(U / 2);
  const y0 = -U + 6;
  beginView(x0, y0, U, U);
  resetMats();
  const M = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, matOf(v)]));
  const catcher = mat(['#000000', '#101010', '#202020'], '#000000', 0, 0);
  const run = () => draw(M, lift);
  if (shadow) shadow3(G(0, 0, 10), U, run);
  raw(catcher, 5);
  floor3(0, 0.5);
  run();
  light3({ shade: 0.3, bias: 0.4 });
  finishSprite({ gap: 2 });
  const img = viewPixels(true);
  const { w, h, data } = img;
  for (let i = 0; i < w * h; i++) {
    if (g3[i] !== 2) continue;
    const j = i * 4;
    if (shadow && gSh[i] < 0.45) {
      data[j] = 52;
      data[j + 1] = 40;
      data[j + 2] = 66;
      data[j + 3] = 80;
    } else data[j + 3] = 0;
  }
  outerOutline(data);
  // trim to the drawn pixels
  let ax = w, ay = h, bx = -1, by = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) {
    if (x < ax) ax = x;
    if (x > bx) bx = x;
    if (y < ay) ay = y;
    if (y > by) by = y;
  }
  if (bx < 0) return { w: 1, h: 1, ox: 0, oy: 0, data: new Uint8ClampedArray(4) };
  const tw = bx - ax + 1;
  const th = by - ay + 1;
  const out = new Uint8ClampedArray(tw * th * 4);
  for (let y = 0; y < th; y++) out.set(data.subarray(((y + ay) * w + ax) * 4, ((y + ay) * w + ax + tw) * 4), y * tw * 4);
  return { w: tw, h: th, ox: x0 + ax, oy: y0 + ay, data: out };
}

// a crumb lying on the ground: kind 0 torn crust, 1 pale crumb, 2 dark crust corner, 3 gold
export function renderCrumb(kind, variant = 0) {
  const yaw = variant * 1.9 + kind * 0.7;
  const R = [[cos(yaw), 0, sin(yaw)], [0, 1, 0], [-sin(yaw), 0, cos(yaw)]];
  return bake(14, 0, (M) => {
    model(G(0, 0, 0), R, 1);
    if (kind === 3) {
      raw(M.gold, 20);
      ball([0, 1.3, 0], [2.6, 1.4, 2]);
      raw(M.cream, 21);
      ball([-0.6, 2.3, -0.2], [1.1, 0.6, 0.9]);
    } else if (kind === 1) {
      raw(M.crumb, 20);
      ball([0, 1.2, 0], [2.2, 1.3, 1.8]);
      raw(M.pale, 21);
      ball([1.2, 1, 0.6], [1.2, 0.9, 1]);
    } else if (kind === 2) {
      raw(M.crustD, 20);
      ball([0, 1.1, 0], [2.6, 1.1, 1.5]);
      raw(M.crumb, 21);
      ball([0.4, 1.6, 0.6], [1.6, 0.7, 0.9]);
    } else {
      raw(M.crust, 20);
      ball([0, 1.2, 0], [2.8, 1.3, 1.7]);
      raw(M.crumb, 21);
      ball([0.3, 1.9, 0.3], [1.9, 0.7, 1.1]);
    }
    model();
  });
}

// what flies: frame f of 8 tumbles it once around
export const FLY_FRAMES = 8;
export function renderToss(kind, f = 0) {
  const a = (f / FLY_FRAMES) * PI * 2;
  const R = mm(rotZ(a), rotX(a * 0.5));
  const big = kind === 'baguette' ? 46 : kind === 'bag' ? 30 : 26;
  return bake(big, 0, (M) => {
    // floating: the model sits above the ground so it casts no contact
    model(G(0, 0, 10), R, 1);
    if (kind === 'bag') {
      raw(M.paper, 20);
      box([0, 0, 0], [5.5, 7, 3.6]);
      raw(M.paperD, 21);
      box([0, 7.4, 0], [5.6, 0.9, 3.7]);
      raw(M.crust, 22);
      ball([1.6, 8.6, 0], [2.6, 1.8, 2.2]);
    } else if (kind === 'baguette') {
      raw(M.crust, 20);
      capsule3([-13, 0, 0], [13, 0, 0], 3.2);
      raw(M.crumb, 21);
      // slanted score marks across the top
      for (const x of [-9, -3, 3, 9]) ball([x, 2.7, 0], [2.4, 0.9, 1.1], 0.52, [[cos(0.6), 0, sin(0.6)], [0, 1, 0], [-sin(0.6), 0, cos(0.6)]]);
    } else if (kind === 'cake') {
      raw(M.sponge, 20);
      frustum([0, -2.6, 0], [0, 1.6, 0], 5.2, 5.2);
      raw(M.cream, 21);
      frustum([0, 1.6, 0], [0, 3.2, 0], 5.4, 5);
      raw(M.berry, 22);
      ball([0, 4.6, 0], 1.7);
    } else if (kind === 'popcorn') {
      // a red paper tub with a white band, heaped with popcorn
      raw(M.berry, 20);
      frustum([0, -4, 0], [0, 1.2, 0], 3.4, 4.2);
      raw(M.cream, 22);
      frustum([0, 1.2, 0], [0, 2.6, 0], 4.25, 4.4);
      raw(M.cream, 21);
      for (const [x, y, z] of [[-2, 3.6, 0], [1.6, 4, 1], [0, 5.2, -0.6], [2.4, 3.2, -1.4], [-1.2, 4.6, 1.6]]) ball([x, y, z], 1.6);
    } else if (kind === 'stall') {
      raw(M.seed, 20);
      for (const [x, y, z] of [[-3, 0, 0], [0, 1.6, 1], [3, -0.4, -0.6], [0.6, -1.8, 0.4], [-1.6, 2, -1]]) ball([x, y, z], [1.3, 0.9, 0.9]);
    } else {
      // a torn chunk of bread: crust round the back, soft crumb on the torn face
      raw(M.crust, 20);
      ball([0, 0, 0], [5.4, 3.8, 4]);
      raw(M.crumb, 21);
      ball([1.6, 0.8, 1.2], [3.6, 2.6, 3]);
    }
    model();
  }, { shadow: false });
}
