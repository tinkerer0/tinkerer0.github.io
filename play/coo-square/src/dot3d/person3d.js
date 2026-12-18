// People as 3D dot sprites (sizes and poses from scene-art drawPerson): capsules and ellipsoids,
// same sun and ramps as the maps, outline outside the silhouette, eyes as single dots where the
// face is the visible surface.
import { raw, gSh, gOrd } from './core.js';
import { model, ball, capsule3, frustum, box, floor3, shadow3, light3, shadowRes, gZ, g3, rotZ, rotX, proj3f, v3 } from './core3d.js';
import { beginView, finishSprite, outerOutline, viewPixels, G, resetMats, mat } from './view.js';
import { rampOf } from './pigeon3d.js';

const { cos, sin, max, abs, PI, round, floor, hypot } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ink = (h) => {
  const c = hex(h);
  return '#' + c.map((v) => Math.round(v * 0.28 + 0x1b * 0.72).toString(16).padStart(2, '0')).join('');
};
const matOf = (h, d = 0.18) => mat(rampOf(h), ink(h), d, 0.12);
const sh = (base = 0.34, k = 0.42) => (l, qx, qy, qz, nv, up) => clamp(base + k * l + 0.12 * max(0, up) + 0.06 * (1 - nv) ** 2, 0.04, 0.98);

export const PEOPLE = {
  gran: { skin: '#f0c9a0', hair: '#e8e2d6', top: '#8f5f7a', bottom: '#5b5266', shoes: '#3b2f2b', scarf: '#d9a441' },
  man: { skin: '#e3b48a', hair: '#3b2a22', top: '#4f7f9e', bottom: '#3f4556', shoes: '#2f2a28' },
  kid: { skin: '#f1cfa6', hair: '#4a3324', top: '#e2a33c', bottom: '#3f5a8a', shoes: '#d9493f' },
  vendorA: { skin: '#dcae84', hair: '#2e2420', top: '#d9e2c9', bottom: '#5a4e44', shoes: '#2f2a28', apron: '#c0553f' },
  vendorB: { skin: '#f0c9a0', hair: '#7a4a2c', top: '#f2e4c4', bottom: '#4b5a6e', shoes: '#2f2a28', apron: '#4f8f6e', hat: '#e9d9b4' },
  commuterA: { skin: '#e8bf98', hair: '#1f1b1a', top: '#3f4a63', bottom: '#2c3140', shoes: '#1d1a19' },
  commuterB: { skin: '#d9a982', hair: '#5b3a28', top: '#b6705a', bottom: '#40382f', shoes: '#2a2420' },
};

// one underarm throw of the right hand, k 0..1: wind back low, swing up and forward (the bread
// leaves the hand at TOSS_RELEASE), follow through, settle. Hand in body space (forward, up, side).
export const TOSS_RELEASE = 0.42;
function restHand(sit, hipU, shU) {
  return sit ? [6, hipU + 4, 6.5] : [0, shU - 13, 8.4];
}
function tossHand(k, sit, hipU, shU) {
  // standing: the arm also fans out sideways, so a throw toward the camera still reads
  const keys = sit
    ? [[0, restHand(sit, hipU, shU)], [0.26, [-6, shU - 8, 8.6]], [TOSS_RELEASE, [9, shU + 8, 9]], [0.62, [12, shU + 3, 7.5]], [1, restHand(sit, hipU, shU)]]
    : [[0, restHand(sit, hipU, shU)], [0.26, [-4, shU - 10, 9.6]], [TOSS_RELEASE, [5, shU + 10, 12]], [0.62, [8, shU + 4, 11]], [1, restHand(sit, hipU, shU)]];
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
  const [ka, a] = keys[i];
  const [kb, b] = keys[i + 1];
  let u = Math.min(1, Math.max(0, (k - ka) / (kb - ka)));
  u = u * u * (3 - 2 * u);
  return a.map((v, j) => v + (b[j] - v) * u);
}
// throw with the arm on the screen side the person faces, so the swing shows (+1 = their right)
const throwSide = (d) => (-sin(d) * cos(d) >= 0 ? 1 : -1);
const hipOf = (o) => (o.pose === 'sit' || o.seat ? (o.seat || 8) + 3.2 : 19);
// where the bread leaves the hand, as a game-space offset from the person's feet
export function tossRelease(o) {
  const s = o.scale || 1;
  const d = o.dir ?? PI / 2;
  const hipU = hipOf(o);
  const L = tossHand(TOSS_RELEASE, o.pose === 'sit' || !!o.seat, hipU, hipU + 13);
  L[2] *= throwSide(d);
  const wx = (cos(d) * L[0] - sin(d) * L[2]) * s;
  const wz = (sin(d) * L[0] + cos(d) * L[2]) * s;
  return { dx: wx, dy: wz / 2 - L[1] * s * Math.cos(PI / 6) };
}

// o: { look, dir, pose: stand|walk|sit|toss|phone, t, seat, carry: 'popcorn', scale, k }
// pose 'toss' with k given draws that moment of one throw; without k it loops
export function renderPerson(o) {
  const L = typeof o.look === 'string' ? PEOPLE[o.look] : o.look;
  const s = o.scale || 1;
  const d = o.dir ?? PI / 2;
  const t = o.t || 0;
  const pose = o.pose || 'stand';
  const U = Math.ceil(72 * s);
  const x0 = -floor(U / 2);
  const y0 = -U + 8;
  shadowRes(256);
  beginView(x0, y0, U + 10, U);
  resetMats();
  const Mt = {
    skin: matOf(L.skin),
    hair: matOf(L.hair),
    top: matOf(L.top),
    bottom: matOf(L.bottom),
    shoes: matOf(L.shoes),
    apron: matOf(L.apron || L.top),
    hat: matOf(L.hat || L.hair),
    scarf: matOf(L.scarf || L.top),
    red: matOf('#d9493f'),
    corn: matOf('#f6ecd0'),
    phone: matOf('#3b3f4a'),
    catcher: mat(['#000000', '#101010', '#202020'], '#000000', 0, 0),
  };
  const fw = [cos(d), 0, sin(d)];
  const sd = [-sin(d), 0, cos(d)];
  const T = G(0, 0, 0);
  const R = [fw, [0, 1, 0], sd];
  const walk = pose === 'walk' ? sin(t * 9) : 0;
  const sit = pose === 'sit' || !!o.seat;
  const hipU = sit ? (o.seat || 8) + 3.2 : 19 + abs(walk) * 0.6;
  const shU = hipU + 13;
  const breathe = sin(t * 2) * 0.3;
  const headU = shU + 6.5 + breathe * 0.5;
  const S = sh();
  const OR = { body: 30, head: 31, hair: 32, legs: 33, arm: 34, item: 35 };
  let face = null;
  const draw = (pass) => {
    model(T, R, s);
    // legs + shoes
    raw(Mt.bottom, OR.legs);
    for (const k of [-1, 1]) {
      const sw = walk * k * 6;
      const hip = [0, hipU, k * 2.8];
      if (sit) {
        const knee = [10, hipU + 0.5, k * 3.2];
        const foot = [12, 1.6, k * 3.4];
        capsule3(hip, knee, 2.5, S);
        capsule3(knee, foot, 2.2, S);
        raw(Mt.shoes, OR.legs);
        ball([13.2, 1.2, k * 3.4], [2.8, 1.4, 1.9], S);
        raw(Mt.bottom, OR.legs);
      } else {
        const foot = [sw, max(0, -walk * k) * 1.6 + 1.6, k * 3];
        capsule3(hip, foot, 2.4, S);
        raw(Mt.shoes, OR.legs);
        ball([sw + 1.2, 1.2 + max(0, -walk * k) * 1.6, k * 3], [2.8, 1.4, 1.9], S);
        raw(Mt.bottom, OR.legs);
      }
    }
    // torso: a soft barrel, hips a little wider
    raw(Mt.top, OR.body);
    ball([0, hipU + 7 + breathe, 0], [4.2, 8.2, 6.4], S);
    raw(Mt.bottom, OR.body);
    ball([0, hipU + 1, 0], [3.9, 3.2, 5.8], S);
    if (L.scarf) {
      raw(Mt.scarf, OR.body);
      ball([0.4, shU + 1.2, 0], [3.8, 1.8, 5], S);
    }
    if (L.apron) {
      raw(Mt.apron, OR.body);
      box([4.3, hipU - 1.5, 0], [0.5, 6.5, 3.8], S);
      box([4.1, hipU + 7.5, 0], [0.5, 3.2, 3], S);
    }
    // arms
    const tossK = pose === 'toss' ? (sin(t * 3) + 1) / 2 : 0;
    for (const k of [-1, 1]) {
      const shp = [0, shU - 1, k * 6.6];
      let hand;
      if (pose === 'toss' && o.k !== undefined && k === throwSide(d)) {
        hand = tossHand(o.k, sit, hipU, shU);
        hand[2] *= k;
      } else if (pose === 'toss' && o.k !== undefined) hand = sit ? [6, hipU + 4, k * 6.5] : [0, shU - 13, k * 8.4];
      else if (pose === 'toss' && k === 1) hand = [4 + tossK * 6, shU - 12 + tossK * 16, k * 8];
      else if (pose === 'phone' && k === 1) hand = [6, shU - 4, k * 3];
      else if (o.carry && k === 1) hand = [7, shU - 9, k * 4.5];
      else if (sit) hand = [6, hipU + 4, k * 6.5];
      else hand = [-walk * k * 5, shU - 13, k * 8.4];
      raw(Mt.top, OR.arm + (k > 0 ? 1 : 0));
      capsule3(shp, hand, 1.8, S);
      raw(Mt.skin, OR.arm + (k > 0 ? 1 : 0));
      ball(hand, 1.7, S);
      if (o.carry === 'popcorn' && k === 1) {
        raw(Mt.red, OR.item);
        frustum([hand[0] + 1, hand[1] - 6, hand[2]], [hand[0] + 1, hand[1] + 3, hand[2]], 2.8, 3.8, sh(0.36, 0.44));
        raw(Mt.corn, OR.item);
        for (const [a, b, c] of [[-1.6, 4.4, 0], [0.6, 5.2, 1.2], [2.2, 4.4, -0.8], [0, 4.8, -1.6], [1.4, 5.6, 0]]) ball([hand[0] + 1 + a, hand[1] + b, hand[2] + c], 1.6, sh(0.5, 0.4));
      }
      if (pose === 'phone' && k === 1) {
        raw(Mt.phone, OR.item);
        box([6.8, shU - 3, 2.4], [0.4, 2.4, 1.5], sh(0.3, 0.3));
      }
    }
    // head, hair, crown
    raw(Mt.skin, OR.head);
    ball([0.6, headU, 0], [4.8, 5, 4.6], S);
    raw(Mt.hair, OR.hair);
    ball([-1.3, headU + 1.8, 0], [4.9, 4.2, 4.9], sh(0.36, 0.44));
    ball([-0.2, headU + 2.6, 0], [4.4, 3, 4.7], sh(0.36, 0.44));
    if (L.hat) {
      raw(Mt.hat, OR.hair);
      frustum([-0.4, headU + 3.6, 0], [-0.4, headU + 4.4, 0], 6.2, 6.2, sh(0.36, 0.44));
      ball([-0.6, headU + 5, 0], [4.4, 2.6, 4.4], sh(0.36, 0.44));
    }
    if (pass === 'main') {
      face = [];
      for (const k of [-1, 1]) {
        const loc = [0.6 + 4.6, headU + 0.2, k * 1.8];
        const n = v3.norm([cos(d) * 0.9 - sin(d) * k * 0.35, 0.05, sin(d) * 0.9 + cos(d) * k * 0.35]);
        face.push({ w: v3.add(v3.add([fw[0] * loc[0] * s + sd[0] * loc[2] * s, loc[1] * s, fw[2] * loc[0] * s + sd[2] * loc[2] * s], [0, 0, 0]), T), n });
      }
    }
    model();
  };
  shadow3(G(0, 0, 20), U * 0.9, () => draw('shadow'));
  raw(Mt.catcher, 5);
  floor3(0, 0.5);
  draw('main');
  light3({ shade: 0.3, bias: 0.4 });
  finishSprite({ gap: 3 });
  const img = viewPixels(true);
  const { w, h, data } = img;
  for (let i = 0; i < w * h; i++) {
    if (g3[i] !== 2) continue;
    const j = i * 4;
    if (gSh[i] < 0.45) {
      data[j] = 52;
      data[j + 1] = 40;
      data[j + 2] = 66;
      data[j + 3] = 92;
    } else data[j + 3] = 0;
  }
  outerOutline(data);
  const cam = v3.norm([0, sin(PI / 6), cos(PI / 6)]);
  for (const e of face) {
    if (v3.dot(e.n, cam) < 0.15) continue;
    const q = proj3f(e.w);
    if (!q) continue;
    const px = round(q[0] - 0.5);
    const py = round(q[1] - 0.5);
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const i = py * w + px;
    if (gOrd[i] !== OR.head || q[2] - gZ[i] > 2) continue;
    data[i * 4] = 0x2e;
    data[i * 4 + 1] = 0x26;
    data[i * 4 + 2] = 0x20;
    data[i * 4 + 3] = 255;
  }
  return { w, h, ox: x0, oy: y0, data };
}

// animation clip spec per pose (period seconds, frames)
export function personClip(pose) {
  if (pose === 'walk') return { period: (2 * PI) / 9, frames: 8 };
  if (pose === 'toss') return { period: (2 * PI) / 3, frames: 8 };
  return { period: PI, frames: 2 };
}
