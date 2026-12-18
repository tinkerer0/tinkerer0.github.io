// Pigeons as 3D dot sprites: the C puppet's parts (pigeon-art.js sizes and poses) rebuilt as
// ellipsoids and cones in the dot engine, lit by the same sun as the maps, with hue-shifted
// colour ramps and coloured outlines. Eyes are not rasterised: each eye is one dot, placed only
// when its point on the head is the surface the camera actually sees there.
import { LOOKS, AWAY, BEAK_AWAY } from '../pigeon-art.js';
import { raw, clamp } from './core.js';
import { model, ball, capsule3, frustum, pyramid, floor3, shadow3, light3, shadowRes, skin3, gZ, g3, rotZ, rotX, proj3f, v3, mm } from './core3d.js';
import { beginView, finishSprite, outerOutline, viewPixels, G, resetMats, mat } from './view.js';
import { gSh, gOrd, gMat, gFl } from './core.js';

const { cos, sin, max, min, PI, round, floor, ceil } = Math;

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const SHADE = hex('#2a2140');
const LIGHT = hex('#fff2d2');
const INK = hex('#1b1422');

// a 7-step ramp around a base colour: cool purple shadows, warm light; base sits at step 4
export function rampOf(h, { lo = 0.78, hi = 0.55 } = {}) {
  const b = hex(h);
  const r = [];
  for (let i = 0; i < 7; i++) {
    if (i < 4) r.push(toHex(mixc(SHADE, b, 0.22 + (i / 4) * 0.78 * (1 / lo) * lo)));
    else r.push(toHex(mixc(b, LIGHT, ((i - 4) / 3) * hi)));
  }
  r[4] = h;
  return r;
}
const outlineOf = (h) => toHex(mixc(hex(h), INK, 0.72));
const matOf = (h, dither = 0.18, rim = 0.12) => mat(rampOf(h), outlineOf(h), dither, rim);

const lum = (h) => {
  const [r, g, b] = hex(h);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};
export const eyeColour = (L) => (lum(L.head) < 0.36 ? L.eye : '#2e2620');

const shade = (base = 0.34, k = 0.42) => (l, qx, qy, qz, nv, up) => clamp(base + k * l + 0.12 * max(0, up) + 0.06 * (1 - nv) ** 2, 0.04, 0.98);

// pose from options, as in drawPigeon
function poseOf(L, o) {
  const len = L.len || 1;
  const wid = L.wid || 1;
  const hgt = L.hgt || 1;
  const hk = L.headK || 1;
  const z = o.z || 0;
  const flying = z > 2;
  const walking = !!o.walking && !flying;
  const pk = min(1, o.peck || 0);
  let cyc = 0;
  let headF = 0;
  let headU = 0;
  let headS = 0;
  let pitch = 0.12;
  let bodyU = 0;
  let tailU = 0;
  let breath = 1;
  if (walking) {
    cyc = o.cyc ?? 0;
    headF = cyc < 0.68 ? 1.7 - (cyc / 0.68) * 3.4 : -1.7 + ((cyc - 0.68) / 0.32) * 3.4;
    bodyU = Math.abs(sin(cyc * PI * 2)) * 0.5;
    tailU = sin(cyc * PI * 2) * 0.5;
  } else if (!flying) {
    const br = o.breath ?? 0;
    breath = 1 + br * 0.025;
    if (o.look !== undefined) headS = o.look * 1.4;
    headU = br * 0.15;
  }
  if (pk > 0) {
    const k = sin(min(1, pk) * PI * 0.5);
    headF += 3.2 * k;
    headU -= 9.6 * k;
    pitch -= 0.32 * k;
    tailU += 1.6 * k;
    headS = 0;
  }
  if (L.duck) headU -= 1;
  return { len, wid, hgt, hk, z, flying, walking, pk, cyc, headF, headU, headS, pitch, bodyU, tailU, breath };
}

// render one pose. o: { dir, walking, cyc, peck, look, breath, z, flap }. marks: { eye, beak } to
// paint the eye dots and beak in marker colours (audit)
export function renderPigeon(look, o = {}, scale = 1, marks = null) {
  const L = LOOKS[look] || LOOKS.basic;
  const s = scale * L.s * 0.92;
  const p = poseOf(L, o);
  const U = ceil(44 * L.s * scale) + 2;
  const lift = p.flying ? 3 : 0;
  const x0 = -floor(U / 2);
  const y0 = -round(U * 0.7) - lift;
  shadowRes(256);
  beginView(x0, y0, U + 6, U + 2);
  resetMats();
  const Mt = {
    body: matOf(L.body),
    breast: matOf(L.breast),
    wing: matOf(L.wing),
    bar: matOf(L.bar || L.wing),
    head: matOf(L.head),
    neckA: matOf(L.neckA),
    neckB: matOf(L.neckB),
    tail: matOf(L.tail),
    tip: matOf(L.tip),
    beak: matOf(marks ? marks.beak : L.beak || '#4a3c34', 0, 0),
    leg: matOf('#c95a46', 0, 0),
    crown: matOf(L.crownC || L.head),
    catcher: mat(['#000000', '#101010', '#202020'], '#000000', 0, 0),
  };
  const d = o.dir ?? 0;
  const fw = [cos(d), 0, sin(d)];
  const sd = [-sin(d), 0, cos(d)];
  const up = [0, 1, 0];
  // local (forward, up, side) → world, pigeon standing at game (0, 0), lifted when flying
  const T = G(0, 0, lift);
  const R = [fw, up, sd];
  const { len, wid, hgt, hk, pitch, breath } = p;
  const bodyC = 6.2 + p.bodyU;
  const sh = shade();
  const ORD = { body: 20, head: 20, wingL: 20, wingR: 20, tail: 24, beak: 20, leg: 26 };
  let headInfo = null;
  const draw = (pass) => {
    model(T, R, s);
    // legs
    if (!p.flying) {
      const lk = p.walking ? sin(p.cyc * PI * 2) : 0;
      raw(Mt.leg, ORD.leg);
      for (const sdn of [-1, 1]) {
        const sw = lk * sdn * 1.6;
        capsule3([0.6, bodyC - 3.2, sdn * 1.9], [0.6 + sw, max(0, sw * sdn) * 0.6 * (p.walking ? 1 : 0) + 0.4, sdn * 2.1], 0.62, 0.5);
        capsule3([0.6 + sw, 0.4, sdn * 2.1], [2 + sw, 0.4, sdn * 1.6], 0.5, 0.5);
      }
      // feathered feet: a puff of white over each foot
      if (L.muff) {
        raw(Mt.body, ORD.leg);
        for (const sdn of [-1, 1]) ball([1.3 + lk * sdn * 1.6, 1.0, sdn * 2.5], [2.5, 1.1, 1.6], sh);
      }
    }
    // body + breast
    raw(Mt.body, ORD.body);
    ball([0, bodyC, 0], [7 * len, 4.1 * hgt * breath, 4.4 * wid], sh, rotZ(pitch));
    if (!L.chick) {
      raw(Mt.breast, ORD.body);
      ball([3 * len, bodyC + 0.4, 0], [3.6, 3.8 * hgt * breath, 3.9 * wid], sh, rotZ(pitch + 0.25));
    }
    // pouter: a big round crop puffed up under the head
    if (L.pouter) {
      raw(Mt.breast, ORD.body);
      ball([3.4 * len, bodyC + 3.6 * hgt, 0], [4.4, 5.2 * breath, 4.9], sh);
    }
    // tail fan: a flat tapered blade behind, dark band at the tip
    if (L.fan) {
      // fantail: a broad fan held upright behind the back
      raw(Mt.tail, ORD.tail);
      ball([-(6 * len) - 0.6, bodyC + 3.8, 0], [1.3, 5.6, 6.6], sh, rotZ(0.3));
    } else if (!L.chick) {
      const tl = (L.tailLen || 1) * (L.duck ? 0.5 : 1);
      const tw = L.duck ? 2.2 : 2.6;
      raw(Mt.tail, ORD.tail);
      const back = -(6 * len);
      const tp = -0.36 + p.tailU * 0.05;
      ball([back - 3.2 * tl, bodyC - 1.2 + p.tailU * 0.7, 0], [4.4 * tl, 0.8, tw * 1.1], sh, rotZ(tp));
      if (!L.duck) {
        raw(Mt.tip, ORD.tail);
        ball([back - 6.4 * tl, bodyC - 2.4 + p.tailU, 0], [1.4 * tl, 0.75, tw * 1.05], sh, rotZ(tp));
      }
    }
    // wings
    if (p.flying) {
      const flap = o.flap ?? 0;
      for (const sdn of [-1, 1]) {
        raw(Mt.wing, sdn < 0 ? ORD.wingL : ORD.wingR);
        const upw = 2 + flap * 5;
        const ang = Math.atan2(upw, 9) * sdn;
        // one long blade rooted in the shoulder (overlaps the body so the bird stays one piece),
        // swept back a little, dark primaries on its outer third
        skin3((qx, qy, qz) => (Math.abs(qz) / s > 5 ? Mt.tip : -1));
        const sweep = [[cos(0.25 * sdn), 0, sin(0.25 * sdn)], [0, 1, 0], [-sin(0.25 * sdn), 0, cos(0.25 * sdn)]];
        ball([-1.6, bodyC + 0.8 + upw * 0.45, sdn * 7.2], [3.6, 1.1, 9.4], sh, mm(rotX(ang), sweep));
        skin3(null);
      }
    } else if (!L.chick) {
      for (const sdn of [-1, 1]) {
        raw(Mt.wing, sdn < 0 ? ORD.wingL : ORD.wingR);
        // two dark bars across the folded wing (spots for the rival); facing us they would read as ears
        const fwdK = sin(d);
        if (L.bar && !(fwdK > 0.4) && !L.duck) {
          skin3((qx, qy, qz) => {
            const f = qx / (s * len);
            if (L.spots) return (Math.abs(((f + 6) % 1.7) - 0.85) < 0.36 && Math.abs((qz / s) % 1.4) < 0.5 && qy > 0) ? Mt.bar : -1;
            return Math.abs(f + 0.6) < 0.42 || Math.abs(f + 2.3) < 0.42 ? Mt.bar : -1;
          });
        }
        ball([-1.6 * len, bodyC + 1.9 * hgt, sdn * 2.5 * wid], [5.8 * len, 1.5, 2.1], sh, mm(rotZ(pitch - 0.2), [[cos(sdn * 0.08), 0, -sin(sdn * 0.08)], [0, 1, 0], [sin(sdn * 0.08), 0, cos(sdn * 0.08)]]));
        skin3(null);
        if (!L.duck) {
          raw(Mt.tip, sdn < 0 ? ORD.wingL : ORD.wingR);
          capsule3([-4.2 * len, bodyC + 1.6 * hgt, sdn * 1.9 * min(wid, 1.05)], [-9 * len, bodyC - 0.8, sdn * 0.5], 0.85, sh);
        }
      }
    } else {
      for (const sdn of [-1, 1]) {
        raw(Mt.wing, ORD.body);
        ball([-0.5, bodyC + 0.6, sdn * 3.6], [2.6, 1.8, 1.2], sh);
      }
    }
    // frillback: curled feathers standing up over the folded wings, pale tips
    if (L.curls && !p.flying) {
      // rows of curls over both wings: pale curled tips on the coloured feathers
      for (let i = 0; i < 14; i++) {
        const sdn = i % 2 ? 1 : -1;
        const k = floor(i / 2);
        raw(Mt.wing, sdn < 0 ? ORD.wingL : ORD.wingR);
        const c = [-0.2 - k * 1.25 * len, bodyC + 3.9 * hgt - k * 0.2, sdn * (2.2 + (k % 2) * 0.8) * wid];
        ball(c, [1.2, 1.2, 1.1], sh);
        raw(Mt.bar, sdn < 0 ? ORD.wingL : ORD.wingR);
        ball([c[0] - 0.5, c[1] + 1.1, c[2] + sdn * 0.4], [0.9, 0.8, 0.9], sh);
      }
    }
    // owl: a frill of feathers down the front of the breast
    if (L.owl && !L.chick) {
      raw(Mt.crown, ORD.body);
      ball([6.2 * len, bodyC + 2.4 * hgt, 0], [1.5, 3.2, 2.4], sh, rotZ(-0.35));
      ball([5.9 * len, bodyC + 0.2 * hgt, 0], [1.3, 2, 2], sh, rotZ(-0.2));
    }
    // neck
    const headFwd = (L.chick ? 3.2 : 5.9 * len) + p.headF;
    const headUp = (L.chick ? bodyC + 4.8 : bodyC + 6.1 * hgt) + p.headU;
    const nw = 2.25 * min(wid, 1.05) * hk;
    const neckMat = sin(d) < -0.3 ? Mt.head : Mt.neckA;
    if (!L.chick && p.pk > 0.3) {
      const f0 = 3.6 * len;
      const u0 = bodyC + 2.4 * hgt;
      const f1 = headFwd - 1.2;
      const u1 = headUp + 0.6;
      raw(neckMat, ORD.body);
      capsule3([f0, u0, 0], [f1, u1, 0], 2.1, sh);
    } else if (!L.chick) {
      const neckF = 4.6 * len + min(p.headF, 1.7) * 0.4;
      const neckU = bodyC + 3 * hgt + p.headU * 0.45;
      raw(neckMat, ORD.body);
      // iridescent band low on the neck: the second sheen colour on the lower front
      const nb = Mt.neckB;
      ball([neckF, neckU, p.headS * 0.2], [2.4, 3.1, nw], (l, qx, qy, qz, nv, upn) => sh(l, qx, qy, qz, nv, upn), rotZ(-0.5));
      if (p.pk < 0.5 && sin(d) >= -0.3) {
        raw(nb, ORD.body);
        ball([neckF + 0.5, neckU - 1, p.headS * 0.2], [2.1, 1.6, nw * 0.98], sh, rotZ(-0.5));
      }
    }
    // head (with yaw for looking aside)
    const yaw = p.headS * 0.45;
    const Ry = [[cos(yaw), 0, sin(yaw)], [0, 1, 0], [-sin(yaw), 0, cos(yaw)]];
    const hc = [headFwd, headUp, p.headS * 0.5];
    raw(Mt.head, ORD.head);
    ball(hc, [2.9 * hk, 2.7 * hk, 2.6 * hk], sh, Ry);
    if (L.shell) {
      // nun: a white shell crest standing round the back of the head
      raw(Mt.body, ORD.head);
      ball(v3.add(hc, mvl(Ry, [-1.9, 1.2, 0])), [1.1, 2.6, 3.3], sh, mm(Ry, rotZ(-0.35)));
    }
    if (L.rosette) {
      // trumpeter: a round rosette of feathers on the forehead
      raw(Mt.crown, ORD.head);
      ball(v3.add(hc, mvl(Ry, [1.1, 2.2, 0])), [1.5, 1.3, 1.7], sh, Ry);
    }
    if (L.crest) {
      raw(L.crestC ? Mt.crown : Mt.tail, ORD.head);
      const cp = v3.add(hc, mvl(Ry, [-0.6, 2.6, 0]));
      ball(cp, [1.4, 1.8, 1], sh, mm(Ry, rotZ(-0.6)));
    }
    if (L.hood) {
      // jacobin: a ruff of feathers standing round the back of the head
      raw(Mt.body, ORD.head);
      ball(v3.add(hc, mvl(Ry, [-1.5, 0.2, 0])), [2.6, 3.6, 3.7], sh, Ry);
    }
    if (L.crown) {
      // crowned pigeon: a lacy fan of plumes standing on the head, pale tips
      for (let k = -2; k <= 2; k++) {
        const up = 3.6 + (2 - Math.abs(k)) * 0.7;
        raw(Mt.head, ORD.head);
        ball(v3.add(hc, mvl(Ry, [k * 1.1 - 0.3, up - 0.8, 0])), [0.55, 1.9, 1.1], sh, Ry);
        raw(Mt.crown, ORD.head);
        ball(v3.add(hc, mvl(Ry, [k * 1.3 - 0.3, up + 1.1, 0])), [1.0, 1.0, 1.2], sh, Ry);
      }
    }
    if (L.scruffy) {
      raw(Mt.head, ORD.head);
      const cp = v3.add(hc, mvl(Ry, [-0.8, 2.4, 0]));
      ball(cp, [1.6, 1.4, 1.2], sh, mm(Ry, rotZ(0.5)));
    }
    // beak: a cone forward and a little down from the face (the owl's is a stub)
    const bl = L.duck ? 4.2 : L.chick ? 3.4 : L.owl ? 1.3 : 2.6;
    const bw = L.duck ? 1.4 : L.chick ? 1.2 : 0.75;
    const b0 = v3.add(hc, mvl(Ry, [2.1 * hk, 0.1, 0]));
    const b1 = v3.add(hc, mvl(Ry, [2.1 * hk + bl, -0.55, 0]));
    const hsy = sin(d) * cos(yaw) + cos(d) * sin(yaw);
    if (hsy > BEAK_AWAY) {
      raw(Mt.beak, ORD.beak);
      frustum(b0, b1, bw, L.duck ? bw * 0.7 : 0.15, 0.34);
    }
    if (pass === 'main') {
      // eye points on the head surface (head-local (1.25, 0.55, ±1.55) pushed out to the shell)
      const eyes = [];
      for (const sdn of [-1, 1]) {
        const ex = 1.25 * hk;
        const ey = 0.55;
        const ez = sdn * (L.chick ? 1.95 : 1.55) * hk;
        const k = 1 / Math.hypot(ex / (2.9 * hk), ey / (2.7 * hk), ez / (2.6 * hk));
        const loc = v3.add(hc, mvl(Ry, [ex * k, ey * k, ez * k]));
        const nrm = mvl(Ry, [ex / (2.9 * hk) ** 2, ey / (2.7 * hk) ** 2, ez / (2.6 * hk) ** 2]);
        eyes.push({ w: toW(T, R, s, loc), n: v3.norm(mvl(R, nrm)) });
      }
      headInfo = { eyes, hsy, beak: hsy > BEAK_AWAY ? [toW(T, R, s, b1), toW(T, R, s, v3.lerp(b0, b1, 0.8)), toW(T, R, s, v3.lerp(b0, b1, 0.55))] : [] };
    }
    model();
  };
  // cast shadow on a catcher floor, depth from the sun
  shadow3(G(0, 0, 4), U * 0.9, () => draw('shadow'));
  raw(Mt.catcher, 5);
  floor3(0, 0.5);
  draw('main');
  light3({ shade: 0.3, bias: 0.35 });
  // beak: thinner than a dot at this size, so its visible points become dots of their own
  const W0 = U + 6;
  const H0 = U + 2;
  for (const bp of headInfo.beak) {
    const q = proj3f(bp);
    if (!q) continue;
    const px = round(q[0] - 0.5);
    const py = round(q[1] - 0.5);
    if (px < 0 || py < 0 || px >= W0 || py >= H0) continue;
    const i = py * W0 + px;
    if (g3[i] === 1 && gMat[i] === Mt.beak) continue;
    if (g3[i] === 1 && q[2] - gZ[i] > 1.2) continue; // something in front of it
    g3[i] = 1;
    gZ[i] = q[2];
    gMat[i] = Mt.beak;
    gSh[i] = 0.5;
    gOrd[i] = ORD.beak + 100;
    gFl[i] = 0;
  }
  finishSprite({ gap: 3 });
  const img = viewPixels(true);
  const { w, h, data } = img;
  // floor: shadowed → translucent shadow dot, else transparent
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
  // eye dots: only where the eye's point is the visible head surface
  const eyesOut = [];
  const camDir = v3.norm([0, sin(PI / 6), cos(PI / 6)]);
  const eyeCol = hex(marks ? marks.eye : eyeColour(L));
  const used = new Set();
  // an eye never shows without its beak (except while pecking, beak in the ground)
  let beakSeen = p.pk > 0.3;
  for (let i = 0; i < w * h && !beakSeen; i++) if (g3[i] === 1 && gMat[i] === Mt.beak) beakSeen = true;
  for (const e of headInfo.eyes) {
    if (!beakSeen) break;
    if (headInfo.hsy < AWAY || v3.dot(e.n, camDir) < 0.02) continue;
    const q = proj3f(e.w);
    if (!q) continue;
    const px = round(q[0] - 0.5);
    const py = round(q[1] - 0.5);
    // the eye's dot: its own pixel, or a neighbour on the bird if it fell just past the rim
    let i = -1;
    for (const [dx, dy] of [[0, 0], [0, 1], [q[0] > w / 2 ? -1 : 1, 0], [q[0] > w / 2 ? 1 : -1, 0], [0, -1]]) {
      const x = px + dx;
      const y = py + dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const k = y * w + x;
      if (g3[k] === 1 && gMat[k] !== Mt.beak && q[2] - gZ[k] <= 2.4) {
        i = k;
        break;
      }
    }
    if (i < 0) continue;
    if (used.has(i)) {
      // both eyes on one dot (face-on, small heads): move this one a dot toward its own side
      const j = i + (q[0] > (proj3f(headInfo.eyes[0].w) || q)[0] ? 1 : -1);
      if (used.has(j) || g3[j] !== 1) continue;
      used.add(j);
      data[j * 4] = eyeCol[0];
      data[j * 4 + 1] = eyeCol[1];
      data[j * 4 + 2] = eyeCol[2];
      eyesOut.push(j);
      continue;
    }
    used.add(i);
    data[i * 4] = eyeCol[0];
    data[i * 4 + 1] = eyeCol[1];
    data[i * 4 + 2] = eyeCol[2];
    data[i * 4 + 3] = 255;
    eyesOut.push(i);
  }
  // audit facts: eye dots (x), beak dots, body dots
  let beak = 0;
  let area = 0;
  for (let i = 0; i < w * h; i++) {
    if (g3[i] !== 1) continue;
    area++;
    if (gMat[i] === Mt.beak && !used.has(i)) beak++;
  }
  return { w, h, ox: x0, oy: y0, data, eyes: eyesOut.map((i) => i % w), beak, area };
}

function wingSkinShade(L, Mt, sdn, len, wid, bodyC, hgt, sh) {
  return sh;
}
function mvl(M, v) {
  return [M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2], M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2], M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2]];
}
const toW = (T, R, s, p) => v3.add(mvl(R, v3.mul(p, s)), T);
