// Cats and dogs as 3D dot sprites, built like person3d: ellipsoids and capsules under the map's
// sun and ramps, outline outside the silhouette, eyes as single dots where the face shows.
// Body space: x forward, y up, z to the animal's right. Sizes are in the pigeons' units
// (a pigeon is about 20 long): a cat about 1.6 pigeons long, a dog about 2.2.
import { raw, gSh, gOrd } from './core.js';
import { model, ball, capsule3, frustum, pyramid, floor3, shadow3, light3, shadowRes, gZ, g3, rotZ, rotX, proj3f, v3, mm } from './core3d.js';
import { beginView, finishSprite, outerOutline, viewPixels, G, resetMats, mat } from './view.js';
import { rampOf } from './pigeon3d.js';

const { cos, sin, max, abs, PI, round, floor } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ink = (h) => '#' + hex(h).map((v) => Math.round(v * 0.28 + 0x1b * 0.72).toString(16).padStart(2, '0')).join('');
const matOf = (h, d = 0.18) => mat(rampOf(h), ink(h), d, 0.12);
const sh = (base = 0.34, k = 0.42) => (l, qx, qy, qz, nv, up) => clamp(base + k * l + 0.12 * max(0, up) + 0.06 * (1 - nv) ** 2, 0.04, 0.98);

// coat: main colour, belly/muzzle/paws, patches or stripes, ears inside, nose
export const CRITTERS = {
  // cats
  ginger: { kind: 'cat', coat: '#d9893e', light: '#f3dcb6', mark: '#a85a24', stripes: true, nose: '#d9776e', eye: '#3a4a1e' },
  tuxedo: { kind: 'cat', coat: '#2f2b2e', light: '#f2eee6', mark: null, nose: '#d9776e', eye: '#c9b63a', bib: true },
  grey: { kind: 'cat', coat: '#8d8f98', light: '#dfe0e4', mark: '#5f616b', stripes: true, nose: '#c98a86', eye: '#3a4a1e' },
  // dogs
  shiba: { kind: 'dog', coat: '#d4873f', light: '#f6e6cc', mark: null, nose: '#2a2220', eye: '#2a2220', curl: true, prick: true, collar: '#c0453a' },
  spotty: { kind: 'dog', coat: '#f1ebe0', light: '#f8f4ec', mark: '#5a3a28', spots: true, nose: '#2a2220', eye: '#2a2220', collar: '#3c6db0' },
  blackdog: { kind: 'dog', coat: '#34302f', light: '#7a6a5e', mark: null, nose: '#1a1616', eye: '#e0c06a', collar: '#d9a441' },
};

// o: { look, dir, pose, t, scale }
// cat poses: walk | sit | crouch (stalking, low) | pounce (stretched in a leap) | flee (running)
// dog poses: walk | sit | sniff (head down) | run
export function renderCritter(o) {
  const L = typeof o.look === 'string' ? CRITTERS[o.look] : o.look;
  const dog = L.kind === 'dog';
  const s = o.scale || 1;
  const d = o.dir ?? 0;
  const t = o.t || 0;
  const pose = o.pose || 'walk';
  const U = Math.ceil(64 * s);
  const x0 = -floor(U / 2);
  const y0 = -U + 10;
  shadowRes(256);
  beginView(x0, y0, U + 8, U);
  resetMats();
  const Mt = {
    coat: matOf(L.coat),
    light: matOf(L.light),
    mark: matOf(L.mark || L.coat),
    nose: matOf(L.nose, 0.05),
    collar: matOf(L.collar || '#c0453a', 0.05),
    tag: matOf('#e8c45a', 0.05),
    pink: matOf(dog ? '#e07a86' : '#eba7a0', 0.05),
    catcher: mat(['#000000', '#101010', '#202020'], '#000000', 0, 0),
  };
  const fw = [cos(d), 0, sin(d)];
  const sd = [-sin(d), 0, cos(d)];
  const T = G(0, 0, 0);
  const R = [fw, [0, 1, 0], sd];
  const S = sh();
  // one part for all the fur: no line where a leg, the tail or the neck joins the body (a line
  // only where one part lies well in front of another, e.g. a far leg behind the belly)
  const FUR = 30;
  const ITEM = 36;
  let face = null;
  let head = null; // [centre, radii] for the eyes

  // a leg: hip → knee (→ hock) → paw, the paw lighter
  const leg = (pts, r, paw) => {
    raw(Mt.coat, FUR);
    for (let i = 0; i + 1 < pts.length; i++) capsule3(pts[i], pts[i + 1], r * (1 - i * 0.08), S);
    raw(paw || Mt.light, FUR);
    const f = pts[pts.length - 1];
    ball([f[0] + 0.5, f[1], f[2]], [r * 1.35, r * 0.75, r * 1.1], S);
  };
  // a tail: a chain from the rump, each joint turning by the next angle (0 = straight back,
  // PI/2 = straight up, more = curling forward); side: sway to the side over its length
  const tail = (from, angles, seg, r0, r1, side = 0, ring = null) => {
    let p = from;
    angles.forEach((a, i) => {
      const u = (i + 1) / angles.length;
      const q = [p[0] - cos(a) * seg, p[1] + sin(a) * seg, from[2] + side * u * u];
      raw(ring && ring(i) ? Mt.mark : Mt.coat, FUR);
      capsule3(p, q, r0 + (r1 - r0) * u, S);
      p = q;
    });
    return p;
  };
  const ramp = (n, a0, a1, curl = 0) => Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1);
    return a0 + (a1 - a0) * u + curl * u * u * u;
  });
  // walking legs: diagonal pairs move together; running: front pair, then back pair
  const step = (front, k, run) => {
    const ph = run ? t * 14 + (front ? 0 : PI) + k * 0.35 : t * 8 + (front ? 0 : PI) + (k > 0 ? PI : 0);
    return { dx: sin(ph) * (run ? 4.5 : 2.6), up: max(0, cos(ph)) * (run ? 2.4 : 1.3) };
  };
  const moving = pose === 'walk' || pose === 'run' || pose === 'flee';
  const run = pose === 'run' || pose === 'flee';
  const bob = moving ? abs(sin(t * (run ? 14 : 8))) * (run ? 1.6 : 0.5) : 0;

  const drawCat = () => {
    if (pose === 'sit') {
      // sitting upright: wide haunches on the ground, chest up, straight front legs, the tail
      // wrapped round the front paws along the ground
      raw(Mt.coat, FUR);
      ball([-1.5, 4.2, 0], [4.6, 4.2, 4.2], S);
      ball([1.4, 9, 0], [3.2, 5.2, 3.4], S, rotZ(-0.25));
      raw(Mt.light, FUR);
      ball([3.4, 8.6, 0], [1.6, 3.6, 2.6], S, rotZ(-0.25));
      for (const k of [-1, 1]) {
        leg([[2.8, 8, k * 1.5], [3.3, 0.9, k * 1.5]], 1.05);
        raw(Mt.light, FUR);
        ball([1.8, 0.9, k * 3.6], [1.6, 0.8, 1.1], S); // back paw peeking out
      }
      // tail round the feet
      raw(Mt.coat, FUR);
      let p = [-5.6, 1.6, 0.6];
      for (let i = 1; i <= 9; i++) {
        const a = PI + (i / 9) * PI * 0.85;
        const q = [-0.6 + cos(a) * 5.4, 1.3, -sin(a) * 5.2];
        raw(L.stripes && i % 3 === 0 ? Mt.mark : i === 9 && L.bib ? Mt.light : Mt.coat, FUR);
        capsule3(p, q, 1.05, S);
        p = q;
      }
      head = [[3.2, 15.6, 0], [3.9, 3.5, 4.1]];
      if (L.stripes) {
        raw(Mt.mark, FUR);
        for (const y of [6, 9, 12]) ball([-0.8, y, 0], [0.7, 0.5, 3.3], S, rotZ(-0.25));
      }
    } else {
      // standing / walking / crouching / leaping / running
      const low = pose === 'crouch' ? 4 : 0;
      const leap = pose === 'pounce' ? 5 : 0;
      const st = pose === 'pounce' ? 1.3 : run ? 1.15 : 1;
      const y = 9.5 - low + leap + bob;
      const Rb = rotZ(pose === 'pounce' ? 0.12 : pose === 'crouch' ? -0.05 : 0);
      // legs first (far ones end up behind the body by depth)
      for (const k of [-1, 1]) for (const front of [true, false]) {
        const hx = (front ? 5.4 : -5.6) * st;
        const hy = y - 1.5;
        const z = k * 2.1;
        let pts;
        if (pose === 'crouch') {
          pts = front ? [[hx, hy, z], [hx + 2.8, 2.4, z], [hx + 3.6, 0.9, z]] : [[hx, hy, z], [hx + 3, 3.4, z], [hx - 1.5, 1.4, z], [hx - 0.5, 0.9, z]];
        } else if (pose === 'pounce') {
          pts = front ? [[hx, hy, z], [hx + 4, hy - 2.5, z], [hx + 7.5, hy - 3.6, z]] : [[hx, hy, z], [hx - 3.5, hy - 3, z], [hx - 7.5, hy - 4.6, z]];
        } else {
          const g = step(front, k, run);
          const fy = 0.9 + g.up;
          pts = front ? [[hx, hy, z], [hx + g.dx * 0.5, (hy + fy) / 2, z], [hx + g.dx, fy, z]]
            : [[hx, hy, z], [hx + 1.6 + g.dx * 0.3, hy - 3.6, z], [hx - 1.2 + g.dx * 0.8, 2.8 + g.up, z], [hx - 0.4 + g.dx, fy, z]];
        }
        leg(pts, 1.05);
      }
      // body: slim, chest and haunch a little rounder, belly light
      raw(Mt.coat, FUR);
      ball([0, y, 0], [8.6 * st, 3.5, 3.2], S, Rb);
      ball([5 * st, y - 0.2, 0], [3.5, 3.7, 3.3], S, Rb);
      ball([-5.2 * st, y + 0.2, 0], [3.6, 3.8, 3.4], S, Rb);
      raw(Mt.light, FUR);
      ball([3.5 * st, y - 2, 0], [4, 1.8, 2.6], S, Rb);
      if (L.stripes) {
        raw(Mt.mark, FUR);
        for (let i = -3; i <= 3; i++) ball([i * 2.4 * st, y + 3, 0], [0.7, 0.6, 2.9], S, Rb);
      }
      // tail: up in a question mark when walking, low and twitching when stalking, out behind
      // when leaping or running
      const rump = [-8.8 * st, y + 1, 0];
      let angs;
      if (pose === 'crouch') angs = ramp(11, 0.05, 0.1, 0.9 + sin(t * 6) * 0.5);
      else if (pose === 'pounce' || run) angs = ramp(11, 0.35, 0.15, 0.4);
      else angs = ramp(11, 0.7, PI / 2 + 0.2, 0.9);
      tail(rump, angs, 1.45, 1.15, 0.95, sin(t * 2) * 1.2, L.stripes ? (i) => i % 3 === 2 : null);
      const hy = pose === 'crouch' ? y + 1.6 : pose === 'pounce' ? y + 2.5 : y + 3.6;
      const hx = pose === 'crouch' ? 11.6 : 10.6 * st;
      head = [[hx, hy + bob * 0.3, 0], [3.9, 3.5, 4.1]];
      raw(Mt.coat, FUR);
      capsule3([6.5 * st, y + 0.5, 0], head[0], 2.6, S); // a short neck
    }
    // head: round and a little wide, fuller cheeks, small light muzzle, pink nose
    const [hc, hr] = head;
    raw(Mt.coat, FUR);
    ball(hc, hr, S);
    ball([hc[0] + 0.5, hc[1] - 1.2, 0], [3, 2.3, 4.2], S);
    raw(Mt.light, FUR);
    ball([hc[0] + 3.1, hc[1] - 1.3, 0], [1.3, 1.1, 1.9], S);
    if (L.bib) ball([hc[0] + 1.6, hc[1] - 2.6, 0], [2, 1.4, 2.6], S);
    raw(Mt.nose, FUR);
    ball([hc[0] + 4.1, hc[1] - 0.6, 0], [0.5, 0.5, 0.7], S);
    if (L.stripes) {
      raw(Mt.mark, FUR);
      ball([hc[0] - 0.3, hc[1] + 3, 0], [1.6, 0.6, 0.6], S);
    }
    // ears: big upright triangles, pink inside; laid back when stalking or running
    const back = pose === 'crouch' || run ? 0.55 : pose === 'pounce' ? 0.35 : 0;
    for (const k of [-1, 1]) {
      const ec = [hc[0] - 0.6, hc[1] + 3.5, k * 2.4];
      const Re = mm(rotX(-k * 0.32), rotZ(0.12 + back));
      raw(Mt.coat, FUR);
      pyramid(ec, 1.9, 1.9, 1.05, 3, S, Re);
      raw(Mt.pink, FUR);
      pyramid([ec[0] + 0.75, ec[1] - 0.3, ec[2]], 1.05, 1.25, 0.45, 3, S, Re);
    }
  };

  const drawDog = () => {
    const curl = !!L.curl;
    if (pose === 'sit') {
      // sitting: haunches on the ground, chest up, straight front legs, head high
      raw(Mt.coat, FUR);
      ball([-2.4, 5.4, 0], [5.4, 5, 4.8], S);
      ball([2.4, 11.5, 0], [4.2, 6.8, 4.5], S, rotZ(-0.35));
      raw(Mt.light, FUR);
      ball([5, 12, 0], [1.8, 4.6, 3], S, rotZ(-0.35));
      if (L.spots) {
        raw(Mt.mark, FUR);
        ball([-3.5, 7.5, 2.5], [3, 2.4, 2.4], S);
      }
      for (const k of [-1, 1]) {
        leg([[4.6, 10, k * 2.3], [5.4, 1.2, k * 2.3]], 1.6);
        raw(Mt.light, FUR);
        ball([2.6, 1.1, k * 4.7], [2, 1, 1.4], S);
      }
      // tail: curled on the back (shiba) or out on the ground behind
      if (curl) tail([-6.2, 7.5, 0], ramp(8, 1.3, PI + 1.6), 1.4, 2, 1.7);
      else tail([-7.2, 2.5, 0], ramp(7, -0.05, 0.2), 1.6, 1.5, 0.9, sin(t * 9) * 2);
      head = [[5.4, 20.5, 0], [3.9, 3.7, 3.7]];
      raw(Mt.coat, FUR);
      capsule3([3.4, 15, 0], head[0], 3.2, S);
    } else {
      const sniff = pose === 'sniff';
      const st = run ? 1.12 : 1;
      const y = 12.6 + bob;
      for (const k of [-1, 1]) for (const front of [true, false]) {
        const hx = (front ? 6.6 : -6.8) * st;
        const hy = y - 2;
        const z = k * 2.7;
        const g = moving ? step(front, k, run) : { dx: 0, up: 0 };
        const fy = 1.2 + g.up;
        const pts = front ? [[hx, hy, z], [hx + g.dx * 0.45, (hy + fy) / 2, z], [hx + g.dx, fy, z]]
          : [[hx, hy, z], [hx + 1.8 + g.dx * 0.3, hy - 4.6, z], [hx - 1.4 + g.dx * 0.8, 3.4 + g.up, z], [hx - 0.4 + g.dx, fy, z]];
        leg(pts, 1.7, L.spots && !front && k > 0 ? Mt.mark : null);
      }
      // body: deep chest, tucked waist, round rump
      raw(Mt.coat, FUR);
      ball([0, y + 0.4, 0], [8 * st, 3.9, 3.8], S);
      ball([6.2 * st, y, 0], [4.8, 5, 4.4], S);
      ball([-6.6 * st, y + 0.4, 0], [4.2, 4.3, 4.1], S);
      raw(Mt.light, FUR);
      ball([7.8 * st, y - 1.2, 0], [2.8, 3.6, 3.2], S);
      if (L.spots) {
        raw(Mt.mark, FUR);
        ball([-4.5, y + 3, 1.8], [3.6, 2.2, 2.8], S);
        ball([2.5, y + 3.2, -1.6], [2.6, 1.8, 2.4], S);
      }
      // tail: a curl over the back (shiba) or up and wagging
      const rump = [-10.2 * st, y + 2.2, 0];
      const wag = sin(t * (sniff ? 16 : 10)) * (sniff ? 3 : 2);
      if (curl) tail(rump, ramp(8, 1.2, PI + 1.7), 1.45, 2.1, 1.7, wag * 0.3);
      else tail(rump, ramp(7, run ? 0.4 : 0.85, run ? 0.3 : 1.15), 1.6, 1.5, 0.8, wag);
      const hx = sniff ? 13.2 : 11.6 * st;
      const hy = sniff ? 7.2 : y + 5.2;
      head = [[hx, hy + bob * 0.4, 0], [3.9, 3.7, 3.7]];
      raw(Mt.coat, FUR);
      capsule3([7 * st, y + 1.5, 0], head[0], 3.2, S); // a short, thick neck
    }
    // head: a skull, a clear long snout (light), a big dark nose, a pink tongue when moving
    const [hc, hr] = head;
    const down = pose === 'sniff' ? -0.9 : 0; // the snout tips down when sniffing
    raw(Mt.coat, FUR);
    ball(hc, hr, S);
    raw(Mt.light, FUR);
    const sn = [hc[0] + 3.7, hc[1] - 1.3 + down, 0];
    ball(sn, [3.1, 1.9, 2.1], S, rotZ(down * 0.3));
    if (L.light !== L.coat) ball([hc[0] + 0.8, hc[1] - 2.2, 0], [2.4, 1.6, 3], S); // cheeks
    raw(Mt.nose, FUR);
    ball([sn[0] + 2.9, sn[1] + 0.6, 0], [0.95, 0.85, 1.15], S);
    if (moving || pose === 'sniff' || pose === 'sit') { // panting
      raw(Mt.pink, FUR);
      ball([sn[0] + 0.6, sn[1] - 2, 0.3], [1.1, 1.2, 0.8], S);
    }
    if (L.spots) {
      raw(Mt.mark, FUR);
      ball([hc[0] + 1, hc[1] + 0.8, 2], [1.8, 1.6, 1.4], S); // a patch round one eye
    }
    // ears: shiba big pointed triangles; the others soft flaps hanging down the sides
    for (const k of [-1, 1]) {
      if (L.prick) {
        const ec = [hc[0] - 1, hc[1] + 3.4, k * 2.2];
        raw(Mt.coat, FUR);
        pyramid(ec, 2, 1.9, 1.2, 3, S, mm(rotX(-k * 0.22), rotZ(run ? 0.45 : 0.15)));
      } else {
        raw(L.spots ? Mt.mark : Mt.coat, FUR);
        ball([hc[0] - 1.2, hc[1] - 0.2, k * (hr[2] + 0.5)], [2, 3.6, 1], S, mm(rotX(k * 0.2), rotZ(run ? 0.6 : 0.1)));
      }
    }
    // collar with a tag
    raw(Mt.collar, ITEM);
    ball([hc[0] - 2.4, hc[1] - 3.4, 0], [1.6, 1.1, 3.3], S, rotZ(0.6));
    raw(Mt.tag, ITEM);
    ball([hc[0] - 1.2, hc[1] - 4.6, 0], [0.7, 0.7, 0.5], S);
  };

  const draw = (pass) => {
    model(T, R, s);
    if (dog) drawDog();
    else drawCat();
    if (pass === 'main') {
      const [hc, hr] = head;
      face = [];
      for (const k of [-1, 1]) {
        const loc = [hc[0] + hr[0] * 0.72, hc[1] + 0.7, k * (dog ? 1.8 : 1.7)];
        const nn = v3.norm([cos(d) * 0.9 - sin(d) * k * 0.4, 0.1, sin(d) * 0.9 + cos(d) * k * 0.4]);
        face.push({ w: v3.add([fw[0] * loc[0] * s + sd[0] * loc[2] * s, loc[1] * s, fw[2] * loc[0] * s + sd[2] * loc[2] * s], T), n: nn });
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
  // eyes: one dot each where the head is the visible surface
  const cam = v3.norm([0, sin(PI / 6), cos(PI / 6)]);
  const eye = hex(L.eye);
  for (const e of face) {
    if (v3.dot(e.n, cam) < 0.1) continue;
    const q = proj3f(e.w);
    if (!q) continue;
    const px = round(q[0] - 0.5);
    const py = round(q[1] - 0.5);
    if (px < 0 || py < 0 || px >= w || py >= h) continue;
    const i = py * w + px;
    if (gOrd[i] !== 30 || q[2] - gZ[i] > 2.5) continue;
    data[i * 4] = eye[0];
    data[i * 4 + 1] = eye[1];
    data[i * 4 + 2] = eye[2];
    data[i * 4 + 3] = 255;
  }
  return { w, h, ox: x0, oy: y0, data };
}

// animation clip per pose (period seconds, frames)
export function critterClip(pose) {
  if (pose === 'walk') return { period: (2 * PI) / 8, frames: 8 };
  if (pose === 'run' || pose === 'flee') return { period: (2 * PI) / 14, frames: 6 };
  if (pose === 'crouch' || pose === 'sniff') return { period: (2 * PI) / 6, frames: 6 };
  return { period: PI, frames: 2 };
}
