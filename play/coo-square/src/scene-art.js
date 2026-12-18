// Coo Square — maps drawn in the pigeons' style (no DOM): ground materials, structures,
// people and small moving things. Same quarter view as the pigeons (camera from the south,
// ~30° above: ground depth ×0.5, height ×0.87), one outer outline per object, light from the
// top left, closed shapes only.
//
// buildScene(mapId, W, H, top) -> {
//   ground(c)            static floor, drawn once into a cache
//   props[]              { x, y (sort line), draw(c, t), still (no animation), block? }
//   tossers[]            { x, y } where bread is thrown from (people)
//   overlay(c, t)        small things on top (falling leaves, steam)
// }

import { OUT, mix, dark, light, P, projEll, ellPath, polyPath, shadeEll } from './pigeon-art.js';

const SQ = 0.5;
const UPK = 0.87;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- drawing kit ----------
// shapes: [{ p: () => path, f: fill colour or (c) => custom fill, after?: (c) => details }]
// pass 1 draws one outline around all of them, pass 2 fills, pass 3 details.
let VEC_OUTLINE = true; // the dot camera draws its own 1-dot outline
let MARKERS = false; // eyes in the marker colour, so the dot camera keeps them
export function setVectorOutline(v) {
  VEC_OUTLINE = v;
  MARKERS = !v;
}
function ink(c, shapes, lw = 2) {
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.fillStyle = OUT;
  c.strokeStyle = OUT;
  c.lineWidth = lw;
  for (const s of shapes) {
    if (s.noOutline || !VEC_OUTLINE) continue;
    s.p();
    c.fill();
    c.stroke();
  }
  for (const s of shapes) {
    s.p();
    if (typeof s.f === 'function') s.f(c);
    else {
      c.fillStyle = s.f;
      c.fill();
    }
    if (s.after) s.after(c);
  }
  c.restore();
}
const poly = (c, pts) => () => {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
};
const ell = (c, x, y, rx, ry) => () => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
};
// screen point of a ground-anchored local point (lx right, ly toward camera, u up), yawed
function at(x, y, yaw, lx, ly, u) {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  return [x + cs * lx - sn * ly, y + (sn * lx + cs * ly) * SQ - u * UPK];
}
// draw in a vertical face's own plane: local x along the face, y downward (= -height)
function onFace(c, x, y, yaw, ly, fn) {
  const o = at(x, y, yaw, 0, ly, 0);
  c.save();
  c.transform(Math.cos(yaw), Math.sin(yaw) * SQ, 0, UPK, o[0], o[1]);
  fn(c);
  c.restore();
}
function shadow(c, x, y, rx, ry, a = 0.22) {
  c.fillStyle = VEC_OUTLINE ? `rgba(46,38,32,${a})` : '#010203'; // dot camera: shadow key
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
// a box: footprint half-sizes w (x) and d (depth), height h, raised z0, yawed. Returns shapes.
function boxShapes(c, x, y, w, d, h, col, { yaw = 0, z0 = 0, top, edge = true } = {}) {
  const k = [[-w, -d], [w, -d], [w, d], [-w, d]];
  const lo = k.map(([a, b]) => at(x, y, yaw, a, b, z0));
  const hi = k.map(([a, b]) => at(x, y, yaw, a, b, z0 + h));
  const shapes = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    // outward normal of edge i->j in world
    const [ax, ay] = k[i];
    const [bx, by] = k[j];
    let nx = by - ay;
    let ny = -(bx - ax);
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const wx = cs * nx - sn * ny;
    const wy = sn * nx + cs * ny;
    const L = Math.hypot(wx, wy);
    if (wy / L <= 0.02) continue; // faces away from the camera
    const lit = -wx / L; // light from the left
    const fill = lit > 0.2 ? mix(col, '#fff6e2', 0.1 * lit) : mix(col, '#3a2a26', 0.12 + 0.16 * Math.max(0, -lit));
    shapes.push({ p: poly(c, [lo[i], lo[j], hi[j], hi[i]]), f: fill });
  }
  shapes.push({ p: poly(c, hi), f: top || light(col, 0.22) });
  if (edge) {
    // a light rim along the top front edge
    shapes.push({ p: () => {}, f: () => {}, noOutline: true, after: (cc) => {
      cc.strokeStyle = light(top || col, 0.4);
      cc.lineWidth = 0.8;
      cc.beginPath();
      cc.moveTo(hi[3][0], hi[3][1] - 0.3);
      cc.lineTo(hi[2][0], hi[2][1] - 0.3);
      cc.stroke();
    } });
  }
  return shapes;
}
// upright cylinder: centre (x, y), radius r, height h, raised z0
function cylShapes(c, x, y, r, h, col, { z0 = 0, top } = {}) {
  const yb = y - z0 * UPK;
  const yt = y - (z0 + h) * UPK;
  const ry = r * SQ;
  return [
    {
      p: () => {
        c.beginPath();
        c.ellipse(x, yb, r, ry, 0, 0, Math.PI);
        c.lineTo(x - r, yt);
        c.ellipse(x, yt, r, ry, 0, Math.PI, 0, true);
        c.closePath();
      },
      f: (cc) => {
        const g = cc.createLinearGradient(x - r, 0, x + r, 0);
        g.addColorStop(0, light(col, 0.18));
        g.addColorStop(0.32, light(col, 0.18));
        g.addColorStop(0.33, col);
        g.addColorStop(0.7, col);
        g.addColorStop(0.71, dark(col, 0.22));
        g.addColorStop(1, dark(col, 0.22));
        cc.fillStyle = g;
        cc.fill();
      },
    },
    { p: ell(c, x, yt, r, ry), f: top || light(col, 0.28) },
  ];
}
// leafy canopy: spheres [dx, dy(ground), u, r]
function canopy(c, x, y, balls, col, seed) {
  const R = rng(seed);
  const sorted = balls.slice().sort((a, b) => a[1] * CAMY + a[2] * 0.5 - (b[1] * CAMY + b[2] * 0.5));
  const shapes = sorted.map(([dx, dy, u, r]) => {
    const cx = x + dx;
    const cy = y + dy * SQ - u * UPK;
    return {
      p: ell(c, cx, cy, r, r * 0.92),
      f: (cc) => {
        cc.save();
        cc.clip();
        cc.fillStyle = dark(col, 0.28);
        cc.fill();
        cc.fillStyle = col;
        cc.beginPath();
        cc.ellipse(cx - r * 0.2, cy - r * 0.25, r * 0.92, r * 0.82, 0, 0, Math.PI * 2);
        cc.fill();
        // leaf clumps: small scalloped bumps on the lit side
        cc.fillStyle = light(col, 0.22);
        for (let i = 0; i < 5; i++) {
          const a = -2.4 + R() * 1.6;
          const rr = r * (0.35 + R() * 0.4);
          cc.beginPath();
          cc.ellipse(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.9, r * 0.22, r * 0.16, a, 0, Math.PI * 2);
          cc.fill();
        }
        cc.restore();
      },
    };
  });
  return shapes;
}
const CAMY = 0.87;

// ---------- people ----------
// o: { dir (0 = right, π/2 = toward us), pose: stand | walk | sit | toss | phone, t, look, scale }
// look: { skin, hair, top, bottom, shoes, hat?, apron?, bag? }
export function drawPerson(c, x, y, o) {
  const L = o.look;
  const s = o.scale || 1;
  const d = o.dir ?? Math.PI / 2;
  const cx = Math.cos(d);
  const sy = Math.sin(d);
  const t = o.t || 0;
  const pose = o.pose || 'stand';
  shadow(c, x, y, 9 * s, 3.6 * s, 0.24);
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const walk = pose === 'walk' ? Math.sin(t * 9) : 0;
  const sit = pose === 'sit' || !!o.seat;
  const hipU = sit ? (o.seat || 8) + 3.2 : 19 + Math.abs(walk) * 0.6;
  const shU = hipU + 13;
  const breathe = Math.sin(t * 2) * 0.3;
  const parts = [];
  const tube = (a, b, w, col, depthBias = 0) => parts.push({ tube: [a, b], w, col, d: (a[2] + b[2]) / 2 + depthBias });
  const pt = (f, sd, u) => P(cx, sy, f, sd, u);
  // legs
  for (const sd of [-1, 1]) {
    const sw = walk * sd * 6;
    const hip = pt(0, sd * 2.8, hipU);
    if (sit) {
      const knee = pt(10, sd * 3.2, hipU + 0.5);
      const foot = pt(12, sd * 3.4, 0.5);
      tube(hip, knee, 5, L.bottom);
      tube(knee, foot, 4.4, L.bottom);
      parts.push({ e: projEll(cx, sy, 13.2, sd * 3.4, 1, 2.6, 1.8, 1.2), f: L.shoes, d: foot[2] + 0.2 });
    } else {
      const foot = pt(sw, sd * 3, Math.max(0, -walk * sd) * 1.6);
      tube(hip, foot, 4.8, L.bottom);
      parts.push({ e: projEll(cx, sy, sw + 1.2, sd * 3, 1, 2.6, 1.8, 1.2), f: L.shoes, d: foot[2] + 0.2 });
    }
  }
  // torso
  const torso = projEll(cx, sy, 0, 0, hipU + 7 + breathe, 4.2, 6.4, 8.2);
  parts.push({ e: torso, f: L.top, d: torso.d, torso: true });
  // arms
  const tossK = pose === 'toss' ? (Math.sin(t * 3) + 1) / 2 : 0;
  for (const sd of [-1, 1]) {
    const sh = pt(0, sd * 7.2, shU - 1);
    let hand;
    if (pose === 'toss' && sd === 1) hand = pt(4 + tossK * 6, sd * 8, shU - 12 + tossK * 16);
    else if (pose === 'phone' && sd === 1) hand = pt(6, sd * 3, shU - 4);
    else if (o.carry && sd === 1) hand = pt(7, sd * 4.5, shU - 9);
    else if (sit) hand = pt(6, sd * 6.5, hipU + 4);
    else hand = pt(-walk * sd * 5, sd * 8.4, shU - 13);
    tube(sh, hand, 3.6, L.top, 0.3);
    parts.push({ e: projEll(cx, sy, 0, 0, 0, 1.7, 1.7, 1.7), at: hand, f: L.skin, d: hand[2] + 0.4 });
    if (o.carry && sd === 1) parts.push({ carry: o.carry, at: hand, d: hand[2] + 0.5 });
    if (pose === 'phone' && sd === 1) parts.push({ e: projEll(cx, sy, 0, 0, 0, 0.6, 1.6, 2.4), at: pt(6.8, sd * 2.4, shU - 3), f: '#3b3f4a', d: hand[2] + 0.6 });
  }
  // head + hair
  const headU = shU + 6.5 + breathe * 0.5;
  const head = projEll(cx, sy, 0.6, 0, headU, 4.8, 4.6, 5);
  parts.push({ e: head, f: L.skin, d: head.d + 0.2, head: true });
  const hair = projEll(cx, sy, -1.3, 0, headU + 1.8, 4.9, 4.9, 4.2);
  parts.push({ e: hair, f: L.hair, d: hair.d });
  // crown + fringe over the top of the head, so the head reads from above
  const crown = projEll(cx, sy, -0.2, 0, headU + 2.6, 4.4, 4.7, 3);
  parts.push({ e: crown, f: L.hair, d: head.d + 0.3 });
  if (L.hat) {
    const hat = projEll(cx, sy, -0.4, 0, headU + 4, 5.6, 5.6, 2.2);
    parts.push({ e: hat, f: L.hat, d: head.d + 1 });
  }
  if (L.apron && sy > -0.25) {
    // a flat apron hanging from the waist on the front of the body
    const q = [pt(4.4, -3.4, hipU + 4.5), pt(4.4, 3.4, hipU + 4.5), pt(5, 3.9, hipU - 7), pt(5, -3.9, hipU - 7)];
    parts.push({ poly: q, f: L.apron, d: torso.d + 0.5 });
  }
  parts.sort((a, b) => a.d - b.d);
  // outline pass
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const p of parts) {
    if (p.carry || !VEC_OUTLINE) continue;
    c.strokeStyle = OUT;
    c.fillStyle = OUT;
    if (p.tube) {
      c.lineWidth = p.w + 2.2;
      c.beginPath();
      c.moveTo(p.tube[0][0], p.tube[0][1]);
      c.lineTo(p.tube[1][0], p.tube[1][1]);
      c.stroke();
    } else if (p.poly) {
      c.lineWidth = 2.1;
      polyPath(c, p.poly);
      c.fill();
      c.stroke();
    } else {
      const e = p.at ? { ...p.e, x: p.at[0], y: p.at[1] } : p.e;
      c.lineWidth = 2.1;
      ellPath(c, e);
      c.fill();
      c.stroke();
    }
  }
  // fills
  for (const p of parts) {
    if (p.carry) {
      popcornBox(c, p.at[0], p.at[1] + 2);
      continue;
    }
    if (p.poly) {
      polyPath(c, p.poly);
      c.fillStyle = p.f;
      c.fill();
      c.fillStyle = dark(p.f, 0.2);
      polyPath(c, [p.poly[0], p.poly[1], [p.poly[1][0], p.poly[1][1] + 1.4], [p.poly[0][0], p.poly[0][1] + 1.4]]);
      c.fill();
      continue;
    }
    if (p.tube) {
      c.strokeStyle = dark(p.col, 0.18);
      c.lineWidth = p.w;
      c.beginPath();
      c.moveTo(p.tube[0][0], p.tube[0][1]);
      c.lineTo(p.tube[1][0], p.tube[1][1]);
      c.stroke();
      c.strokeStyle = p.col;
      c.lineWidth = p.w * 0.6;
      c.beginPath();
      c.moveTo(p.tube[0][0] - 0.5, p.tube[0][1] - 0.6);
      c.lineTo(p.tube[1][0] - 0.5, p.tube[1][1] - 0.6);
      c.stroke();
    } else {
      const e = p.at ? { ...p.e, x: p.at[0], y: p.at[1] } : p.e;
      shadeEll(c, e, p.f, 'C');
      if (p.head) {
        // face toward us: eyes and a cheek
        const fwd = sy * CAMY;
        if (fwd > -0.2) {
          for (const sd of [-1, 1]) {
            const ex = P(cx, sy, 4.2, sd * 1.8, headU + 0.4);
            const vis = sy * 0.9 + cx * sd * 0.6;
            if (vis < -0.1) continue;
            c.fillStyle = MARKERS ? '#ff00ff' : OUT;
            c.beginPath();
            c.ellipse(ex[0], ex[1], MARKERS ? 1 : 0.75, 1, 0, 0, Math.PI * 2);
            c.fill();
          }
          const ch = P(cx, sy, 4, (cx >= 0 ? 1 : -1) * 2.6, headU - 1.4);
          c.fillStyle = MARKERS ? mix(L.skin, '#e0745a', 0.35) : 'rgba(224,116,90,0.35)';
          c.beginPath();
          c.ellipse(ch[0], ch[1], 1.3, 0.8, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }
  c.restore();
}

function popcornBox(c, x, y) {
  ink(c, [
    { p: poly(c, [[x - 4, y - 8], [x + 4, y - 8], [x + 3, y + 2], [x - 3, y + 2]]), f: '#d9493f', after: (cc) => {
      cc.fillStyle = '#f6f1e4';
      cc.fillRect(x - 1, y - 8, 2, 10);
    } },
    { p: () => {
      c.beginPath();
      for (const [a, b] of [[-2.4, -9], [0.4, -10.6], [2.6, -9.2], [-0.8, -8.4]]) {
        c.moveTo(x + a + 2.1, y + b);
        c.arc(x + a, y + b, 2.1, 0, Math.PI * 2);
      }
    }, f: '#fbf3d9' },
  ], 1.6);
}
const PEOPLE = {
  gran: { skin: '#f0c9a0', hair: '#e8e2d6', top: '#8f5f7a', bottom: '#5b5266', shoes: '#3b2f2b', hat: null },
  man: { skin: '#e3b48a', hair: '#3b2a22', top: '#4f7f9e', bottom: '#3f4556', shoes: '#2f2a28' },
  kid: { skin: '#f1cfa6', hair: '#4a3324', top: '#e2a33c', bottom: '#3f5a8a', shoes: '#d9493f' },
  vendorA: { skin: '#dcae84', hair: '#2e2420', top: '#d9e2c9', bottom: '#5a4e44', shoes: '#2f2a28', apron: '#c0553f' },
  vendorB: { skin: '#f0c9a0', hair: '#7a4a2c', top: '#f2e4c4', bottom: '#4b5a6e', shoes: '#2f2a28', apron: '#4f8f6e', hat: '#e9d9b4' },
  commuterA: { skin: '#e8bf98', hair: '#1f1b1a', top: '#3f4a63', bottom: '#2c3140', shoes: '#1d1a19' },
  commuterB: { skin: '#d9a982', hair: '#5b3a28', top: '#b6705a', bottom: '#40382f', shoes: '#2a2420' },
};
export const KID_LOOK = PEOPLE.kid;

// ---------- furniture ----------
function benchBack(c, x, y, { wood = '#a8714a', iron = '#3f4552', yaw = 0 } = {}) {
  const sh = [];
  for (const lx of [-15, 15]) sh.push(...boxShapes(c, ...at(x, y, yaw, lx, -3, 0), 1.2, 1, 19, iron, { yaw, edge: false }));
  for (const z0 of [11, 15.6]) sh.push(...boxShapes(c, ...at(x, y, yaw, 0, -3, 0), 19, 0.9, 3.2, wood, { yaw, z0 }));
  return sh;
}
function benchSeat(c, x, y, { wood = '#a8714a', iron = '#3f4552', yaw = 0 } = {}) {
  const sh = [];
  for (const lx of [-15, 15]) for (const ly of [-2.4, 2.4]) sh.push(...boxShapes(c, ...at(x, y, yaw, lx, ly, 0), 1, 0.9, 8, iron, { yaw, edge: false }));
  sh.push(...boxShapes(c, x, y, 19, 4.4, 1.8, wood, { yaw, z0: 8 }));
  return sh;
}
function lamp(c, x, y, glow) {
  const sh = [...cylShapes(c, x, y, 2.6, 2, '#3f4552'), ...cylShapes(c, x, y, 1.2, 34, '#4a5160', { z0: 2 })];
  const hy = y - 38 * UPK;
  sh.push({ p: poly(c, [[x - 5, hy + 2], [x + 5, hy + 2], [x + 3.4, hy - 6], [x - 3.4, hy - 6]]), f: glow ? '#ffe9a8' : '#f2e4c4' });
  sh.push({ p: poly(c, [[x - 6, hy - 6], [x + 6, hy - 6], [x, hy - 10]]), f: '#3f4552' });
  return sh;
}
function planter(c, x, y, flowers, seed, yaw = 0) {
  const R = rng(seed);
  const sh = boxShapes(c, x, y, 13, 7, 8, '#a99c86', { yaw, top: '#6e5440' });
  sh.push({
    p: () => {},
    f: () => {},
    noOutline: true,
    after: (cc) => {
      for (let i = 0; i < 16; i++) {
        const [fx, fy] = at(x, y, yaw, -10 + R() * 20, -5 + R() * 10, 8.5);
        cc.fillStyle = '#5f8a46';
        cc.beginPath();
        cc.ellipse(fx, fy + 0.6, 2.2, 1.4, 0, 0, Math.PI * 2);
        cc.fill();
        cc.fillStyle = flowers[i % flowers.length];
        cc.strokeStyle = OUT;
        cc.lineWidth = 0.8;
        cc.beginPath();
        cc.arc(fx, fy - 1.6, 1.5, 0, Math.PI * 2);
        cc.fill();
        cc.stroke();
      }
    },
  });
  return sh;
}
function bin(c, x, y) {
  return [...cylShapes(c, x, y, 5, 11, '#5f7d6a', { top: '#2f3a34' })];
}
function crate(c, x, y, fruit, seed, yaw = 0) {
  const R = rng(seed);
  const sh = boxShapes(c, x, y, 9, 6, 7, '#c29360', { yaw, top: '#7b5233' });
  sh.push({
    p: () => {},
    f: () => {},
    noOutline: true,
    after: (cc) => {
      // slats on the front face
      onFace(cc, x, y, yaw, 6, (fc) => {
        fc.fillStyle = 'rgba(80,50,30,0.35)';
        fc.fillRect(-8.4, -4, 16.8, 0.9);
        fc.fillStyle = 'rgba(255,240,210,0.25)';
        fc.fillRect(-8.4, -6.6, 16.8, 0.7);
      });
      const pts = [];
      for (let i = 0; i < 9; i++) pts.push(at(x, y, yaw, -5.6 + (i % 3) * 5.6 + (R() - 0.5), -3.6 + Math.floor(i / 3) * 3.6, 7.4));
      pts.sort((a, b) => a[1] - b[1]);
      for (const [fx, fy] of pts) {
        cc.fillStyle = OUT;
        cc.beginPath();
        cc.arc(fx, fy - 1.2, 2.9, 0, Math.PI * 2);
        cc.fill();
        cc.fillStyle = fruit;
        cc.beginPath();
        cc.arc(fx, fy - 1.2, 2.2, 0, Math.PI * 2);
        cc.fill();
        cc.fillStyle = light(fruit, 0.5);
        cc.beginPath();
        cc.arc(fx - 0.8, fy - 2, 0.7, 0, Math.PI * 2);
        cc.fill();
      }
    },
  });
  return sh;
}
function sack(c, x, y, col) {
  return [
    {
      p: () => {
        c.beginPath();
        c.moveTo(x - 7, y);
        c.quadraticCurveTo(x - 9, y - 8, x - 4, y - 13);
        c.lineTo(x - 2, y - 16);
        c.lineTo(x + 2, y - 16);
        c.lineTo(x + 4, y - 13);
        c.quadraticCurveTo(x + 9, y - 8, x + 7, y);
        c.quadraticCurveTo(x, y + 2.5, x - 7, y);
        c.closePath();
      },
      f: (cc) => {
        cc.save();
        cc.clip();
        cc.fillStyle = dark(col, 0.25);
        cc.fill();
        cc.fillStyle = col;
        cc.beginPath();
        cc.ellipse(x - 1.2, y - 8, 7, 8, 0, 0, Math.PI * 2);
        cc.fill();
        cc.fillStyle = light(col, 0.3);
        cc.beginPath();
        cc.ellipse(x - 3, y - 10, 2.4, 3.4, -0.3, 0, Math.PI * 2);
        cc.fill();
        cc.fillStyle = '#8f5c39';
        cc.fillRect(x - 3.6, y - 14, 7.2, 1.8);
        cc.fillStyle = 'rgba(120,80,50,0.45)';
        cc.beginPath();
        cc.arc(x, y - 6, 2.4, 0, Math.PI * 2);
        cc.fill();
        cc.restore();
      },
    },
  ];
}
function stall(c, x, y, stripeA, stripeB, goods) {
  // counter + four posts + striped awning; goods on the counter
  const sh = [];
  for (const [lx, ly] of [[-24, -10], [24, -10]]) sh.push(...cylShapes(c, ...at(x, y, 0, lx, ly, 0), 1.3, 30, '#7b5233'));
  sh.push(...boxShapes(c, x, y, 25, 9, 11, '#b07a4c', { top: '#d9b07c' }));
  for (const [lx, ly] of [[-24, 10], [24, 10]]) sh.push(...cylShapes(c, ...at(x, y, 0, lx, ly, 0), 1.3, 30, '#7b5233'));
  const R = rng(x * 7 + y);
  sh.push({
    p: () => {},
    f: () => {},
    noOutline: true,
    after: (cc) => {
      goods.forEach((col, i) => {
        for (let k = 0; k < 6; k++) {
          const gx = x - 19 + i * 13 + (k % 3) * 3.6 + (R() - 0.5);
          const gy = y - 11 * UPK - 4 + Math.floor(k / 3) * 3;
          cc.fillStyle = OUT;
          cc.beginPath();
          cc.arc(gx, gy, 2.6, 0, Math.PI * 2);
          cc.fill();
          cc.fillStyle = col;
          cc.beginPath();
          cc.arc(gx, gy, 1.9, 0, Math.PI * 2);
          cc.fill();
          cc.fillStyle = light(col, 0.5);
          cc.fillRect(gx - 1, gy - 1, 0.9, 0.9);
        }
      });
    },
  });
  // awning: sloped roof of stripes with scalloped front edge
  const y0 = y - 30 * UPK;
  const back = y0 - 13;
  const front = y0 + 4;
  const n = 8;
  const w = 56 / n;
  const scal = [];
  for (let i = 0; i < n; i++) {
    const xa = x - 28 + i * w;
    const col = i % 2 ? stripeA : stripeB;
    scal.push({ p: poly(c, [[xa, back], [xa + w, back], [xa + w, front], [xa, front]]), f: col });
    scal.push({
      p: () => {
        c.beginPath();
        c.moveTo(xa, front);
        c.quadraticCurveTo(xa + w / 2, front + 6, xa + w, front);
        c.closePath();
      },
      f: dark(col, 0.12),
    });
  }
  sh.push(...scal);
  sh.push({ p: () => {}, f: () => {}, noOutline: true, after: (cc) => {
    cc.fillStyle = 'rgba(255,246,226,0.35)';
    cc.fillRect(x - 28, back + 1, 56, 3);
  } });
  return sh;
}
function barrel(c, x, y, col = '#9c6b3c') {
  const sh = cylShapes(c, x, y, 7, 14, col, { top: '#7b5233' });
  sh.push({ p: () => {}, f: () => {}, noOutline: true, after: (cc) => {
    for (const u of [3, 11]) {
      cc.strokeStyle = '#3f4552';
      cc.lineWidth = 1.4;
      cc.beginPath();
      cc.ellipse(x, y - u * UPK, 7, 3.5, 0, 0.05, Math.PI - 0.05);
      cc.stroke();
    }
    // baguettes poking out
    for (const [dx, a] of [[-2.5, -0.35], [1.5, 0.15], [3.5, 0.45]]) {
      cc.save();
      cc.translate(x + dx, y - 14 * UPK - 1);
      cc.rotate(a);
      cc.fillStyle = OUT;
      cc.beginPath();
      cc.ellipse(0, -6, 2.6, 8, 0, 0, Math.PI * 2);
      cc.fill();
      cc.fillStyle = '#d99a4e';
      cc.beginPath();
      cc.ellipse(0, -6, 1.8, 7.2, 0, 0, Math.PI * 2);
      cc.fill();
      cc.fillStyle = '#f2c98a';
      cc.fillRect(-0.6, -11, 1.2, 1.4);
      cc.fillRect(-0.6, -7, 1.2, 1.4);
      cc.fillRect(-0.6, -3, 1.2, 1.4);
      cc.restore();
    }
  } });
  return sh;
}
function pillar(c, x, y, h, col) {
  return [...boxShapes(c, x, y, 5, 4, h, col, { top: light(col, 0.3) })];
}
function vending(c, x, y, yaw = 0) {
  const sh = boxShapes(c, x, y, 9, 6, 30, '#d9493f', { yaw, top: '#e86a5c' });
  sh.push({ p: () => {}, f: () => {}, noOutline: true, after: (cc) => onFace(cc, x, y, yaw, 6, (fc) => {
    fc.fillStyle = OUT;
    fc.fillRect(-7, -27, 10, 14);
    fc.fillStyle = '#bfe0ea';
    fc.fillRect(-6.2, -26.2, 8.4, 12.4);
    const cols = ['#f2d39b', '#4f9e86', '#e2a33c', '#7f62a8'];
    for (let i = 0; i < 8; i++) {
      fc.fillStyle = cols[i % 4];
      fc.fillRect(-5.4 + (i % 4) * 2, -25 + Math.floor(i / 4) * 5.6, 1.4, 3.6);
    }
    fc.fillStyle = OUT;
    fc.fillRect(4.2, -21, 2.2, 4.6);
    fc.fillRect(-6, -9.6, 10.4, 3.4);
    fc.fillStyle = '#f6efe0';
    fc.fillRect(4.6, -20.4, 1.4, 1.6);
  }) });
  return sh;
}
function clockSign(c, x, y, t) {
  const cy = y - 50 * UPK;
  const sh = [...cylShapes(c, x, y, 1.4, 50, '#4a5160')];
  sh.push({ p: ell(c, x, cy, 8, 8), f: '#f6efe0', after: (cc) => {
    const m = (t / 60) * Math.PI * 2;
    const h = (t / 720) * Math.PI * 2;
    cc.strokeStyle = OUT;
    cc.lineWidth = 1.2;
    cc.beginPath();
    cc.moveTo(x, cy);
    cc.lineTo(x + Math.sin(m) * 5.5, cy - Math.cos(m) * 5.5);
    cc.moveTo(x, cy);
    cc.lineTo(x + Math.sin(h + 2) * 3.6, cy - Math.cos(h + 2) * 3.6);
    cc.stroke();
  } });
  return sh;
}

// ---------- train ----------
// xFront: the leading end (moving right), y: near-side ground line, len: body length
export function drawTrain(c, xFront, y, len, t) {
  const x = xFront - len / 2;
  const d = 9;
  shadow(c, x, y - 2, len / 2 + 6, 6, 0.28);
  const wheels = [];
  for (const k of [-0.36, -0.24, 0.24, 0.36]) {
    const wx = x + k * len;
    wheels.push({ p: ell(c, wx, y - 3, 5, 5), f: '#3f4552', after: (cc) => {
      cc.fillStyle = '#8b93a1';
      cc.beginPath();
      cc.arc(wx, y - 3, 1.6, 0, Math.PI * 2);
      cc.fill();
      const a = t * 18;
      cc.fillStyle = '#59606b';
      cc.fillRect(wx + Math.cos(a) * 2.6 - 0.8, y - 3 + Math.sin(a) * 2.6 - 0.8, 1.6, 1.6);
    } });
  }
  const body = boxShapes(c, x, y - 2, len / 2, d, 44, '#4f9e86', { z0: 6, top: '#d9e8df' });
  // roof hump and a light stripe, windows and doors on the near face
  body.push({ p: () => {}, f: () => {}, noOutline: true, after: (cc) => {
    const roofY = y - 2 - d * SQ - 50 * UPK;
    cc.fillStyle = '#c3d6cb';
    cc.beginPath();
    cc.roundRect(x - len / 2 + 6, roofY - 3, len - 18, 5, 2.5);
    cc.fill();
    onFace(cc, x, y - 2, 0, d, (fc) => {
      fc.translate(0, -6);
      fc.fillStyle = '#f6efe0';
      fc.fillRect(-len / 2, -12, len, 3.4);
      fc.fillStyle = '#3b7b68';
      fc.fillRect(-len / 2, -8.6, len, 1.2);
      for (let wx = -len / 2 + 8; wx < len / 2 - 30; wx += 22) {
        const door = Math.round((wx + len / 2) / 22) % 3 === 1;
        fc.fillStyle = OUT;
        fc.beginPath();
        fc.roundRect(wx - 1, -40, 16, door ? 39 : 20, 2.4);
        fc.fill();
        fc.fillStyle = door ? '#3b7b68' : '#9fc7d6';
        fc.beginPath();
        fc.roundRect(wx, -39, 14, door ? 37 : 18, 2);
        fc.fill();
        if (door) {
          fc.fillStyle = '#9fc7d6';
          fc.fillRect(wx + 1.6, -36.5, 4.6, 13);
          fc.fillRect(wx + 7.8, -36.5, 4.6, 13);
        } else {
          fc.fillStyle = '#d9eef5';
          fc.beginPath();
          fc.moveTo(wx + 1.5, -22.5);
          fc.lineTo(wx + 7, -38.5);
          fc.lineTo(wx + 10.4, -38.5);
          fc.lineTo(wx + 4.9, -22.5);
          fc.closePath();
          fc.fill();
        }
      }
      // cab windscreen + headlight at the leading end
      fc.fillStyle = OUT;
      fc.beginPath();
      fc.roundRect(len / 2 - 21, -41, 19, 20, 2.4);
      fc.fill();
      fc.fillStyle = '#9fc7d6';
      fc.beginPath();
      fc.roundRect(len / 2 - 20, -40, 17, 18, 2);
      fc.fill();
      fc.fillStyle = '#d9eef5';
      fc.fillRect(len / 2 - 18, -38, 3, 14);
      fc.fillStyle = '#ffe9a8';
      fc.beginPath();
      fc.arc(len / 2 - 5, -4, 2.6, 0, Math.PI * 2);
      fc.fill();
    });
  } });
  ink(c, [...wheels, ...body]);
}

// ---------- fountain ----------
function fountain(c, x, y, t) {
  const sh = [];
  // outer basin wall
  const R0 = 46;
  sh.push(...cylShapes(c, x, y, R0, 7, '#b9ab92', { top: '#d6c9b1' }));
  // water surface inside the rim
  sh.push({ p: ell(c, x, y - 7 * UPK, R0 - 5, (R0 - 5) * SQ), f: (cc) => {
    cc.fillStyle = '#6fa9bd';
    cc.fill();
    cc.save();
    cc.clip();
    cc.fillStyle = '#8fc3d3';
    cc.beginPath();
    cc.ellipse(x - 10, y - 9, 28, 9, 0, 0, Math.PI * 2);
    cc.fill();
    // ripples: closed light crescents moving outward
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.5 + i / 3) % 1); // loops every 2 s
      const r = 10 + k * 30;
      cc.fillStyle = `rgba(222,242,247,${0.55 * (1 - k)})`;
      cc.beginPath();
      cc.ellipse(x, y - 7 * UPK - 2, r, r * SQ, 0, Math.PI * 1.05, Math.PI * 1.95);
      cc.ellipse(x, y - 7 * UPK - 2.6, r - 1.6, (r - 1.6) * SQ, 0, Math.PI * 1.95, Math.PI * 1.05, true);
      cc.closePath();
      cc.fill();
    }
    cc.restore();
  } });
  // centre column + upper bowl
  sh.push(...cylShapes(c, x, y - 4, 4, 16, '#c9bba2', { z0: 3 }));
  sh.push(...cylShapes(c, x, y - 4, 15, 3, '#b9ab92', { z0: 19, top: '#8fc3d3' }));
  sh.push(...cylShapes(c, x, y - 4, 2.4, 6, '#c9bba2', { z0: 22 }));
  // jet and falling water (closed drops)
  sh.push({ p: () => {}, f: () => {}, noOutline: true, after: (cc) => {
    const topY = y - 4 - 34 * UPK;
    cc.fillStyle = '#d6eef5';
    cc.beginPath();
    cc.ellipse(x, topY + 4, 1.6, 5, 0, 0, Math.PI * 2);
    cc.fill();
    for (let i = 0; i < 14; i++) {
      const k = ((t + i / 14) % 1);
      const side = i % 2 ? 1 : -1;
      const ang = (i / 14) * Math.PI;
      const dx = Math.cos(ang) * 14 * k * side;
      const px = x + dx;
      const py = topY + 2 + k * k * 18 - Math.sin(k * Math.PI) * 6;
      cc.fillStyle = `rgba(214,238,245,${1 - k * 0.6})`;
      cc.beginPath();
      cc.ellipse(px, py, 1.1, 1.6, 0, 0, Math.PI * 2);
      cc.fill();
    }
    // bowl overflow sheets
    cc.fillStyle = 'rgba(214,238,245,0.7)';
    for (const sd of [-1, 1]) {
      const bx = x + sd * 13;
      const by = y - 4 - 21 * UPK;
      const k = (t * 2) % 1;
      cc.beginPath();
      cc.ellipse(bx, by + 6 + k * 2, 1.4, 6, 0, 0, Math.PI * 2);
      cc.fill();
    }
  } });
  return sh;
}

// ---------- trees ----------
function tree(c, x, y, seed, col = '#6f9a4a', big = 1) {
  const R = rng(seed);
  const sh = [...cylShapes(c, x, y, 3.4 * big, 18 * big, '#7b5233')];
  const balls = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + R();
    balls.push([Math.cos(a) * 10 * big, Math.sin(a) * 9 * big, (26 + R() * 8) * big, (9 + R() * 4) * big]);
  }
  balls.push([0, -2, 36 * big, 11 * big]);
  sh.push(...canopy(c, x, y, balls, col, seed));
  return sh;
}
function bushC(c, x, y, seed, col = '#6f9a4a') {
  const R = rng(seed);
  const balls = [];
  for (let i = 0; i < 4; i++) balls.push([(R() - 0.5) * 14, (R() - 0.5) * 8, 5 + R() * 3, 6 + R() * 3]);
  return canopy(c, x, y, balls, col, seed);
}

// ---------- ground materials ----------
function paving(c, W, H, top, R, tones, joint, { ring } = {}) {
  c.fillStyle = joint;
  c.fillRect(0, 0, W, H);
  const sw = 30;
  const sh = 15;
  for (let row = 0; row * sh < H + sh; row++) {
    for (let col = 0; col * sw < W + sw; col++) {
      const x = col * sw - 3;
      const y = row * sh;
      if (ring && Math.hypot((x + sw / 2 - ring.x) / ring.rx, (y + sh / 2 - ring.y) / ring.ry) < 1) continue;
      const base = tones[Math.floor(R() * tones.length)];
      if (R() < 0.16) {
        // a slab split into four small setts
        for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) stone(c, x + 0.6 + (qx * sw) / 2, y + 0.6 + (qy * sh) / 2, sw / 2 - 1.2, sh / 2 - 1.2, mix(base, tones[Math.floor(R() * tones.length)], 0.5), R, 0.6);
      } else stone(c, x + 0.6, y + 0.6, sw - 1.2, sh - 1.2, base, R, 1);
    }
  }
  if (ring) {
    // circular paving around the fountain: rings of curved stones
    const rings = 5;
    for (let i = rings - 1; i >= 0; i--) {
      const r1 = ring.rx * ((i + 1) / rings);
      const r0 = ring.rx * (i / rings);
      const n = 10 + i * 6;
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2 + i * 0.2;
        const a1 = ((k + 1) / n) * Math.PI * 2 + i * 0.2 - 0.03;
        const col = tones[Math.floor(R() * tones.length)];
        const ky = ring.ry / ring.rx;
        c.fillStyle = joint;
        c.beginPath();
        c.ellipse(ring.x, ring.y, r1, r1 * ky, 0, a0, a1);
        c.ellipse(ring.x, ring.y, Math.max(0.1, r0), Math.max(0.1, r0) * ky, 0, a1, a0, true);
        c.closePath();
        c.fill();
        c.fillStyle = i === rings - 1 ? dark(col, 0.12) : col;
        c.beginPath();
        c.ellipse(ring.x, ring.y, r1 - 0.7, (r1 - 0.7) * ky, 0, a0 + 0.01, a1 - 0.01);
        c.ellipse(ring.x, ring.y, Math.max(0.1, r0 + 0.7), Math.max(0.1, r0 + 0.7) * ky, 0, a1 - 0.01, a0 + 0.01, true);
        c.closePath();
        c.fill();
      }
    }
  }
}
function stone(c, x, y, w, h, col, R, bevel = 1) {
  c.fillStyle = dark(col, 0.1);
  c.beginPath();
  c.roundRect(x, y, w, h, 1.6);
  c.fill();
  c.fillStyle = col;
  c.beginPath();
  c.roundRect(x, y, w - 0.8, h - 1.1, 1.6);
  c.fill();
  c.fillStyle = light(col, 0.1 * bevel);
  c.beginPath();
  c.roundRect(x + 1.2, y + 1, w * 0.55, h * 0.35, 1.2);
  c.fill();
  if (R() < 0.18) {
    c.fillStyle = 'rgba(58,44,34,0.08)';
    c.beginPath();
    c.ellipse(x + w * R(), y + h * 0.5, 3 + R() * 3, 1.6, 0, 0, Math.PI * 2);
    c.fill();
  }
}
function cobbles(c, W, H, R, tones, joint) {
  c.fillStyle = joint;
  c.fillRect(0, 0, W, H);
  const sw = 13;
  const sh = 7.5;
  for (let row = 0; row * sh < H + sh; row++) {
    const off = row % 2 ? sw / 2 : 0;
    for (let col = -1; col * sw < W + sw; col++) {
      const x = col * sw + off + (R() - 0.5) * 1.4;
      const y = row * sh + (R() - 0.5) * 0.8;
      const colr = tones[Math.floor(R() * tones.length)];
      c.fillStyle = dark(colr, 0.1);
      c.beginPath();
      c.ellipse(x + sw / 2, y + sh / 2 + 0.4, sw / 2 - 0.5, sh / 2 - 0.3, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = colr;
      c.beginPath();
      c.ellipse(x + sw / 2 - 0.3, y + sh / 2 - 0.2, sw / 2 - 1, sh / 2 - 0.9, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = light(colr, 0.12);
      c.beginPath();
      c.ellipse(x + sw / 2 - 1.4, y + sh / 2 - 1, 1.8, 0.8, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
}
function grass(c, W, H, R) {
  c.fillStyle = '#a3bd72';
  c.fillRect(0, 0, W, H);
  // mowing stripes
  for (let i = -4; i < 14; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,250,220,0.07)' : 'rgba(40,60,20,0.05)';
    c.beginPath();
    c.moveTo(i * 44, 0);
    c.lineTo(i * 44 + 44, 0);
    c.lineTo(i * 44 + 44 - H * 0.35, H);
    c.lineTo(i * 44 - H * 0.35, H);
    c.closePath();
    c.fill();
  }
  // soft colour patches
  for (let i = 0; i < 40; i++) {
    c.fillStyle = R() < 0.5 ? 'rgba(120,150,70,0.18)' : 'rgba(190,210,140,0.16)';
    c.beginPath();
    c.ellipse(R() * W, R() * H, 14 + R() * 30, 6 + R() * 12, 0, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 260; i++) tuft(c, R() * W, R() * H, 0.7 + R() * 0.6, R() < 0.5 ? '#86a05a' : '#7c9752', '#c1d494');
}
function tuft(c, x, y, k, col, hi) {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - 3 * k, y);
  c.lineTo(x - 2 * k, y - 3.4 * k);
  c.lineTo(x - 0.6 * k, y - 1.2 * k);
  c.lineTo(x + 0.4 * k, y - 4.4 * k);
  c.lineTo(x + 1.4 * k, y - 1.2 * k);
  c.lineTo(x + 2.8 * k, y - 3 * k);
  c.lineTo(x + 3 * k, y);
  c.closePath();
  c.fill();
  c.fillStyle = hi;
  c.beginPath();
  c.moveTo(x - 0.4 * k, y - 0.4 * k);
  c.lineTo(x + 0.4 * k, y - 3.6 * k);
  c.lineTo(x + 1 * k, y - 0.4 * k);
  c.closePath();
  c.fill();
}
function pebbles(c, W, H, R, n, col, y0 = 0) {
  for (let i = 0; i < n; i++) {
    const x = R() * W;
    const y = y0 + R() * (H - y0);
    const r = 0.8 + R() * 1.2;
    c.fillStyle = 'rgba(46,38,32,0.25)';
    c.beginPath();
    c.ellipse(x + 0.4, y + 0.6, r * 1.1, r * 0.55, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, r * 0.65, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = light(col, 0.4);
    c.beginPath();
    c.ellipse(x - r * 0.3, y - r * 0.25, r * 0.4, r * 0.25, 0, 0, Math.PI * 2);
    c.fill();
  }
}
function leaves(c, W, H, R, n, cols) {
  for (let i = 0; i < n; i++) {
    const x = R() * W;
    const y = R() * H;
    const a = R() * Math.PI;
    c.fillStyle = cols[i % cols.length];
    c.beginPath();
    c.ellipse(x, y, 2.2, 1.1, a, 0, Math.PI * 2);
    c.fill();
  }
}

// loop length and frame count for a person pose (the dot camera bakes these)
export function personAnim(pose) {
  if (pose === 'walk') return { period: (Math.PI * 2) / 9, frames: 8 };
  if (pose === 'toss') return { period: (Math.PI * 2) / 3, frames: 8 };
  return { period: Math.PI, frames: 2 };
}

// ---------- scenes ----------
export function buildScene(mapId, W, H, top = 74) {
  const R = rng(mapId.length * 97 + 13);
  const props = [];
  const tossers = [];
  const add = (x, y, draw, { still = true, block, anim } = {}) => props.push({ x, y, draw, still, block, anim: anim || (still ? null : { period: 1, frames: 1 }) });
  const shapesProp = (x, y, mk, opts) => add(x, y, (c, t) => ink(c, mk(c, t)), opts);
  const person = (x, y, look, o, opts = {}) => {
    add(x, y, (c, t) => drawPerson(c, x, y, { ...o, look, t }), { still: false, anim: personAnim(o.pose), ...opts });
    if (opts.tosser) tossers.push({ x, y: y - 24 });
  };
  let ground;
  let overlay = null;
  const benchWith = (x, y, opts, sitter) => {
    const yaw = opts.yaw || 0;
    shapesProp(x, y - 4.6, (c) => benchBack(c, x, y, opts));
    shapesProp(x, y, (c) => benchSeat(c, x, y, opts), { block: { x, y: y - 2, rx: 26, ry: 13 } });
    if (sitter) {
      const [look, dx, tosser] = sitter;
      const [px, py] = at(x, y, yaw, dx, -0.8, 0);
      add(px, y + 0.5, (c, t) => drawPerson(c, px, py, { pose: tosser ? 'toss' : 'sit', dir: Math.PI * 0.5 + yaw + (dx < 0 ? 0.35 : -0.35), look, t, seat: 8 }), { still: false, anim: personAnim(tosser ? 'toss' : 'sit') });
      if (tosser) tossers.push({ x: px, y: py - 24 });
    }
  };

  if (mapId === 'plaza') {
    const fx = W / 2;
    const fy = top + 40;
    ground = (c) => {
      paving(c, W, H, top, R, ['#cdbfa6', '#c6b79c', '#d4c7ae', '#c2b397', '#d8ccb6'], '#a89a80', { ring: { x: fx, y: fy + 2, rx: 92, ry: 46 } });
      // border band of darker stones down both sides
      for (const bx of [0, W - 14]) for (let y = 0; y < H; y += 10) stone(c, bx + 0.6, y + 0.6, 12.8, 8.8, '#b3a487', R);
      pebbles(c, W, H, R, 26, '#9d8f78', top);
      leaves(c, W, H, R, 18, ['#c98a45', '#b5a24a', '#a8692e']);
      // a drain grate and a chalk hopscotch near the bottom
      c.fillStyle = OUT;
      c.beginPath();
      c.roundRect(W * 0.7, H * 0.62, 16, 8, 2);
      c.fill();
      c.fillStyle = '#6b6152';
      for (let i = 0; i < 5; i++) c.fillRect(W * 0.7 + 2 + i * 2.8, H * 0.62 + 1.5, 1.4, 5);
      c.fillStyle = 'rgba(250,246,236,0.55)';
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.roundRect(W * 0.18 + (i % 2) * 11, H * 0.7 - i * 7, 10, 6, 1);
        c.fill();
      }
    };
    shapesProp(fx, fy, (c, t) => fountain(c, fx, fy, t), { still: false, anim: { period: 2, frames: 16 }, block: { x: fx, y: fy, rx: 52, ry: 28 } });
    shapesProp(26, top + 70, (c) => lamp(c, 26, top + 70));
    shapesProp(W - 26, top + 70, (c) => lamp(c, W - 26, top + 70));
    benchWith(40, H - 40, { yaw: 0.3 }, [PEOPLE.gran, -7, true]);
    benchWith(W - 40, H - 40, { yaw: -0.3 }, [PEOPLE.man, 7, true]);
    shapesProp(18, H * 0.48, (c) => planter(c, 18, H * 0.48, ['#d9493f', '#f2d39b', '#e8b04a'], 3, 0.35), { block: { x: 18, y: H * 0.48 - 3, rx: 16, ry: 10 } });
    shapesProp(W - 18, H * 0.48, (c) => planter(c, W - 18, H * 0.48, ['#b39cd6', '#f6efe0', '#d9493f'], 4, -0.35), { block: { x: W - 18, y: H * 0.48 - 3, rx: 16, ry: 10 } });
    shapesProp(W - 70, H - 24, (c) => bin(c, W - 70, H - 24));
  } else if (mapId === 'park') {
    ground = (c) => {
      grass(c, W, H, R);
      // dirt path curving across the bottom third
      c.fillStyle = '#a0784e';
      c.beginPath();
      c.moveTo(-10, H * 0.78);
      c.bezierCurveTo(W * 0.3, H * 0.66, W * 0.6, H * 0.92, W + 10, H * 0.8);
      c.lineTo(W + 10, H * 0.8 + 26);
      c.bezierCurveTo(W * 0.6, H * 0.92 + 26, W * 0.3, H * 0.66 + 26, -10, H * 0.78 + 26);
      c.closePath();
      c.fill();
      c.fillStyle = '#c49a6a';
      c.beginPath();
      c.moveTo(-10, H * 0.78 + 3);
      c.bezierCurveTo(W * 0.3, H * 0.66 + 3, W * 0.6, H * 0.92 + 3, W + 10, H * 0.8 + 3);
      c.lineTo(W + 10, H * 0.8 + 22);
      c.bezierCurveTo(W * 0.6, H * 0.92 + 22, W * 0.3, H * 0.66 + 22, -10, H * 0.78 + 22);
      c.closePath();
      c.fill();
      const R2 = rng(5);
      for (let i = 0; i < 60; i++) {
        const k = R2();
        const bx = -10 + k * (W + 20);
        const by = (1 - k) ** 3 * H * 0.78 + 3 * (1 - k) ** 2 * k * H * 0.66 + 3 * (1 - k) * k * k * H * 0.92 + k ** 3 * H * 0.8 + 6 + R2() * 14;
        c.fillStyle = R2() < 0.5 ? '#8d6a45' : '#d9b48a';
        c.beginPath();
        c.ellipse(bx, by, 1.2 + R2(), 0.8, 0, 0, Math.PI * 2);
        c.fill();
      }
      // pond in the top-right corner
      const px = W - 40;
      const py = top + 40;
      c.fillStyle = '#7f9a5a';
      c.beginPath();
      c.ellipse(px, py, 62, 30, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#5f9db3';
      c.beginPath();
      c.ellipse(px, py + 1, 56, 26, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#7fb8c8';
      c.beginPath();
      c.ellipse(px - 12, py - 6, 30, 9, 0, 0, Math.PI * 2);
      c.fill();
      for (let i = 0; i < 5; i++) {
        const lx = px - 30 + i * 12;
        const ly = py + 6 + (i % 2) * 5;
        c.fillStyle = '#5f8a46';
        c.beginPath();
        c.ellipse(lx, ly, 4, 2, 0, 0.3, Math.PI * 2);
        c.lineTo(lx, ly);
        c.closePath();
        c.fill();
      }
      // flower bed patches
      for (const [bx, by] of [[40, H * 0.4], [W - 50, H * 0.55]]) {
        c.fillStyle = '#7a5a3c';
        c.beginPath();
        c.ellipse(bx, by, 22, 10, 0, 0, Math.PI * 2);
        c.fill();
        for (let i = 0; i < 18; i++) {
          const a = R() * Math.PI * 2;
          const rr = Math.sqrt(R());
          const x = bx + Math.cos(a) * rr * 18;
          const y = by + Math.sin(a) * rr * 7;
          c.fillStyle = '#5f8a46';
          c.beginPath();
          c.ellipse(x, y + 1, 2.4, 1.4, 0, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = ['#d9493f', '#f2d39b', '#b39cd6', '#f6efe0'][i % 4];
          c.strokeStyle = OUT;
          c.lineWidth = 0.7;
          c.beginPath();
          c.arc(x, y - 0.6, 1.4, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
      }
    };
    for (const [x, y, s, big] of [[22, top + 40, 11, 1.1], [W * 0.42, top + 20, 12, 0.9], [16, H * 0.6, 13, 1], [W - 18, H * 0.72, 14, 1.15]]) {
      add(x, y, (c) => {
        shadow(c, x + 10, y + 4, 34 * big, 13 * big, 0.16);
        ink(c, tree(c, x, y, s, '#6f9a4a', big));
      }, { block: { x, y: y - 4, rx: 14 * big, ry: 9 * big } });
    }
    for (const [x, y, s] of [[W * 0.3, H - 14, 21], [W * 0.75, top + 76, 22], [W - 14, H * 0.36, 23]]) shapesProp(x, y, (c) => bushC(c, x, y, s), { block: { x, y: y - 4, rx: 12, ry: 7 } });
    benchWith(W * 0.55, H * 0.83 - 18, { wood: '#8f5c39', yaw: -0.18 }, [PEOPLE.gran, -7, true]);
    shapesProp(W * 0.18, H - 30, (c) => lamp(c, W * 0.18, H - 30));
    overlay = (c, t) => {
      // a few leaves drifting down
      for (let i = 0; i < 6; i++) {
        const k = ((t * 0.08 + i / 6) % 1);
        const x = ((i * 67) % W) + Math.sin(t * 1.5 + i) * 10;
        const y = top + k * (H - top);
        c.fillStyle = i % 2 ? '#c98a45' : '#b5a24a';
        c.beginPath();
        c.ellipse(x, y, 2.4, 1.2, Math.sin(t * 3 + i) * 1.2, 0, Math.PI * 2);
        c.fill();
      }
    };
  } else if (mapId === 'market') {
    ground = (c) => {
      cobbles(c, W, H, R, ['#d6a77c', '#d1a175', '#dbb088', '#cf9c70', '#d8ab80'], '#b4865f');
      // straw and peel bits
      leaves(c, W, H, R, 40, ['#e8c76a', '#cf9b4a', '#7a9b55']);
      // worn path where people walk between the stalls
      c.fillStyle = 'rgba(255,240,210,0.08)';
      c.beginPath();
      c.ellipse(W / 2, H * 0.55, W * 0.32, H * 0.38, 0, 0, Math.PI * 2);
      c.fill();
    };
    shapesProp(90, top + 58, (c) => stall(c, 90, top + 58, '#d9493f', '#f6efe0', ['#d9493f', '#e8b04a', '#7a9b55']), { block: { x: 90, y: top + 56, rx: 34, ry: 16 } });
    shapesProp(W - 90, top + 58, (c) => stall(c, W - 90, top + 58, '#4f9e86', '#f6efe0', ['#e2a33c', '#b39cd6', '#d9493f']), { block: { x: W - 90, y: top + 56, rx: 34, ry: 16 } });
    person(90 + 34, top + 62, PEOPLE.vendorA, { pose: 'toss', dir: Math.PI * 0.7 }, { tosser: true });
    person(W - 90 - 34, top + 62, PEOPLE.vendorB, { pose: 'stand', dir: Math.PI * 0.3 }, { tosser: true });
    // crate stacks along the sides: two on the ground, one on top
    for (const [x, y, fa, fb, fc, s] of [[22, H * 0.44, '#d9493f', '#e8b04a', '#7a9b55', 1], [W - 22, H * 0.56, '#e2a33c', '#b39cd6', '#d9493f', 4]]) {
      add(x, y, (c) => {
        const yw = x < W / 2 ? 0.4 : -0.4;
        ink(c, crate(c, x + 2, y - 13, fa, s, yw));
        ink(c, crate(c, x, y, fb, s + 1, yw));
        ink(c, crate(c, x - 1, y - 7.5, fc, s + 2, yw));
      }, { block: { x, y: y - 8, rx: 12, ry: 14 } });
    }
    shapesProp(W * 0.62, H - 16, (c) => crate(c, W * 0.62, H - 16, '#b39cd6', 5, -0.3), { block: { x: W * 0.62, y: H - 19, rx: 12, ry: 8 } });
    // bakery barrel of baguettes by the sacks
    shapesProp(W * 0.3, H - 26, (c) => barrel(c, W * 0.3, H - 26), { block: { x: W * 0.3, y: H - 28, rx: 10, ry: 7 } });
    for (const [x, y, col] of [[22, H - 24, '#d9c7a6'], [36, H - 18, '#cdb894'], [W - 30, H - 26, '#d9c7a6']]) shapesProp(x, y, (c) => sack(c, x, y, col), { block: { x, y: y - 3, rx: 9, ry: 6 } });
  } else {
    // station: track bed at the top, platform below
    const edge = top + 56; // platform edge line; the train's near side runs at top + 48
    ground = (c) => {
      // platform concrete slabs
      c.fillStyle = '#a9a59c';
      c.fillRect(0, 0, W, H);
      for (let row = 0; edge + 8 + row * 22 < H; row++) {
        for (let col = 0; col * 44 < W + 44; col++) {
          const x = col * 44 + (row % 2 ? 22 : 0) - 22;
          const y = edge + 8 + row * 22;
          stone(c, x + 0.8, y + 0.8, 42.4, 20.4, ['#bdb9b0', '#b6b2a9', '#c3bfb7'][Math.floor(R() * 3)], R);
        }
      }
      // stains
      for (let i = 0; i < 10; i++) {
        c.fillStyle = 'rgba(58,52,46,0.08)';
        c.beginPath();
        c.ellipse(R() * W, edge + 20 + R() * (H - edge), 8 + R() * 14, 3 + R() * 5, 0, 0, Math.PI * 2);
        c.fill();
      }
      // track bed: gravel, sleepers, rails
      c.fillStyle = '#8c857a';
      c.fillRect(0, 0, W, edge - 4);
      pebbles(c, W, edge - 6, R, 220, '#9d968a');
      for (let x = -6; x < W + 10; x += 14) {
        c.fillStyle = OUT;
        c.fillRect(x - 1, edge - 26, 9, 22);
        c.fillStyle = '#7b5a3e';
        c.fillRect(x, edge - 25, 7, 20);
        c.fillStyle = '#956f4f';
        c.fillRect(x, edge - 25, 7, 3);
      }
      for (const ry of [edge - 21, edge - 9]) {
        c.fillStyle = OUT;
        c.fillRect(0, ry - 1.4, W, 3.8);
        c.fillStyle = '#c9ccd2';
        c.fillRect(0, ry - 0.6, W, 1.4);
        c.fillStyle = '#7d8693';
        c.fillRect(0, ry + 0.8, W, 1.2);
      }
      // platform edge: lip + tactile yellow strip with dots
      c.fillStyle = OUT;
      c.fillRect(0, edge - 5, W, 3);
      c.fillStyle = '#d8d4cb';
      c.fillRect(0, edge - 3, W, 5);
      c.fillStyle = '#e1b83c';
      c.fillRect(0, edge + 2, W, 8);
      c.fillStyle = '#c99f28';
      for (let x = 2; x < W; x += 4) for (const dy of [3.6, 7.2]) {
        c.beginPath();
        c.arc(x + (dy > 4 ? 2 : 0), edge + dy, 0.9, 0, Math.PI * 2);
        c.fill();
      }
      // boarding marks painted on the platform
      for (const bx of [W * 0.28, W * 0.72]) {
        c.fillStyle = 'rgba(250,246,236,0.75)';
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.moveTo(bx - 10, edge + 16 + i * 7);
          c.lineTo(bx, edge + 21 + i * 7);
          c.lineTo(bx + 10, edge + 16 + i * 7);
          c.lineTo(bx + 10, edge + 19 + i * 7);
          c.lineTo(bx, edge + 24 + i * 7);
          c.lineTo(bx - 10, edge + 19 + i * 7);
          c.closePath();
          c.fill();
        }
      }
      // platform number painted near the bottom
      c.fillStyle = 'rgba(250,246,236,0.6)';
      c.beginPath();
      c.roundRect(W * 0.12, H - 70, 18, 22, 3);
      c.fill();
      c.fillStyle = 'rgba(169,165,156,1)';
      c.fillRect(W * 0.12 + 8, H - 66, 3, 14);
    };
    for (const x of [60, W - 60]) shapesProp(x, edge + 26, (c) => pillar(c, x, edge + 26, 220, '#d6d2c9'), { block: { x, y: edge + 24, rx: 9, ry: 6 } });
    shapesProp(W / 2, edge + 26, (c) => clockSign(c, W / 2, edge + 26, 640));
    shapesProp(W - 16, H * 0.5, (c) => vending(c, W - 18, H * 0.5, -0.4), { block: { x: W - 16, y: H * 0.5 - 3, rx: 13, ry: 9 } });
    benchWith(W / 2, H - 36, { wood: '#8f5c39', iron: '#59606b', yaw: 0.2 }, [PEOPLE.commuterB, 7, true]);
    person(34, edge + 44, PEOPLE.commuterA, { pose: 'phone', dir: Math.PI * 0.35 }, { tosser: true });
    person(W - 46, edge + 40, { ...PEOPLE.commuterB, top: '#7f62a8', hair: '#c9a06a' }, { pose: 'stand', dir: Math.PI * 0.75 });
    shapesProp(W - 34, edge + 42, (c) => ([...boxShapes(c, W - 34, edge + 42, 5, 3, 14, '#4f6fa8', { yaw: -0.3, top: '#6d8cc4' }), ...cylShapes(c, W - 34, edge + 42 - 2, 0.7, 10, '#3f4552', { z0: 14 })]));
    benchWith(46, H * 0.74, { wood: '#8f5c39', iron: '#59606b', yaw: 0.35 });
    shapesProp(20, H * 0.62, (c) => bin(c, 20, H * 0.62));
  }
  return { ground, props, tossers, overlay };
}
