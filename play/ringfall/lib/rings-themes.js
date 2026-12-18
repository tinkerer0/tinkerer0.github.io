// 링폴의 테마 스물네 곳(2026-11-13에 열두 곳을 더함: 100콤보마다 바뀌어 금방 한 바퀴를 돌았다). 테마마다 색·벽 장식·배경 그림이 한 벌이다.
// 색: [벽, 벽 밝은 쪽, 공, 공 밝은 쪽, 바탕]. 금빛·붉은색은 조작 벽·위험 표시라 벽 색으로 쓰지 않는다.
// 벽 장식(deco)은 선 바깥에 덧그리는 것이라 틈처럼 보이는 끊김을 만들지 않는다.
// 배경(paint)은 화면 좌표에 벽·공보다 훨씬 옅게 그린다. C = { lo, hi, acc, cx, cy }, al은 전환 중의 진하기(0~1).
const TAU = Math.PI * 2;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const hash = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

function stars(ctx, w, h, t, s, al, col, n) {
  for (let i = 0; i < n; i++) {
    const tw = .5 + .5 * Math.sin(t * (.6 + 1.6 * hash(i, 3)) + i), r = (.6 + 1 * hash(i, 4)) * s;
    ctx.fillStyle = rgba(col, al * (.1 + .4 * tw));
    ctx.fillRect(hash(i, 1) * w - r, hash(i, 2) * h - r, r * 2, r * 2);
  }
}

// ── 테마마다 한눈에 다른 큰 그림(2026-11-13): 전에는 옅은 점·선뿐이라 서로 비슷해 보였다. ──
// 하늘빛(wash)과 큰 윤곽(hero)을 장면 밑에 깔고, 장면 전체를 BOOST만큼 진하게 그린다.
const BOOST = 2.1;
function glowBand(ctx, w, h, al, col, y0, y1, a) { // y0에서 진하고 y1로 가며 사라지는 빛
  const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgba(col, al * a)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0));
}
function orb(ctx, x, y, r, al, col, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, al * a)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
function ridge(ctx, w, h, al, col, base, amp, seed, a, jag = 0, top = false) { // 능선 윤곽(아래 또는 위)
  ctx.fillStyle = rgba(col, al * a); ctx.beginPath(); ctx.moveTo(0, top ? 0 : h);
  for (let i = 0; i <= 24; i++) {
    const x = w * i / 24, y = amp * (.5 + .5 * Math.sin(i * .7 + seed) * .6 + .4 * Math.sin(i * 1.9 + seed * 2.3)) + jag * amp * (hash(i, seed) - .5);
    ctx.lineTo(x, top ? base + y : h - base - y);
  }
  ctx.lineTo(w, top ? 0 : h); ctx.closePath(); ctx.fill();
}
function puffs(ctx, w, y, r, al, col, a, seed, t = 0) { // 뭉게 덩어리 한 줄(구름·나뭇잎)
  ctx.fillStyle = rgba(col, al * a);
  for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(w * i / 8 + 12 * Math.sin(t * .1 + i + seed), y + r * .5 * (hash(i, seed) - .5), r * (.7 + .6 * hash(i, seed + 1)), 0, TAU); ctx.fill(); }
}
function pines(ctx, w, h, s, al, col, a, base, seed) {
  ctx.fillStyle = rgba(col, al * a);
  for (let i = 0; i < 11; i++) { const x = w * (i + hash(i, seed)) / 11, hh = (40 + 60 * hash(i, seed + 1)) * s, ww = hh * .32; ctx.beginPath(); ctx.moveTo(x, h - base - hh); ctx.lineTo(x + ww, h - base); ctx.lineTo(x - ww, h - base); ctx.closePath(); ctx.fill(); }
}
const HERO = {
  abyss(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .55, .16); ridge(ctx, w, h, al, C.lo, 0, 70 * s, 3, .16, .5); ridge(ctx, w, h, al, C.hi, 0, 34 * s, 9, .07, .8); },
  aurora(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .4, .12); ridge(ctx, w, h, al, C.hi, 10 * s, 120 * s, 5, .07, .9); ridge(ctx, w, h, al, C.lo, 0, 70 * s, 2, .1, .7); },
  neon(ctx, w, h, t, s, al, C) { // 지평선의 줄무늬 해
    const y = h * .8, r = 92 * s; glowBand(ctx, w, h, al, C.acc, y, y - 220 * s, .16);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, y); ctx.clip();
    const g = ctx.createLinearGradient(0, y - r, 0, y); g.addColorStop(0, rgba(C.acc, al * .34)); g.addColorStop(1, rgba(C.lo, al * .34));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C.cx, y - 8 * s, r, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
    for (let i = 0; i < 5; i++) ctx.fillRect(C.cx - r, y - 14 * s - i * 15 * s, r * 2, (5 - i * .7) * s);
    ctx.restore();
  },
  blossom(ctx, w, h, t, s, al, C) { // 왼쪽 위에서 뻗는 가지와 꽃 뭉치
    glowBand(ctx, w, h, al, C.lo, 0, h * .5, .1);
    ctx.strokeStyle = rgba(C.hi, al * .13); ctx.lineCap = 'round';
    const br = [[0, 40, 190, 120, 7], [120, 92, 250, 60, 4], [150, 104, 300, 190, 4], [60, 66, 120, 210, 3], [220, 150, 350, 250, 3]];
    for (const [x0, y0, x1, y1, lw] of br) { ctx.lineWidth = lw * s; ctx.beginPath(); ctx.moveTo(x0 * s, y0 * s); ctx.quadraticCurveTo((x0 + x1) / 2 * s, (y0 + y1) / 2 * s - 22 * s, x1 * s, y1 * s); ctx.stroke(); }
    for (let i = 0; i < 26; i++) { const b = br[i % 5], k = .35 + .65 * hash(i, 2), x = (b[0] + (b[2] - b[0]) * k) * s + (hash(i, 3) - .5) * 44 * s, y = (b[1] + (b[3] - b[1]) * k) * s + (hash(i, 4) - .5) * 40 * s; orb(ctx, x, y, (16 + 14 * hash(i, 5)) * s, al, i % 3 ? C.lo : C.hi, .2); }
  },
  firefly(ctx, w, h, t, s, al, C) { // 아래의 풀숲
    glowBand(ctx, w, h, al, C.lo, h, h * .55, .13); ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = w * hash(i, 1), hh = (50 + 130 * hash(i, 2)) * s, lean = (hash(i, 3) - .5) * 60 * s + 6 * s * Math.sin(t * .7 + i); ctx.strokeStyle = rgba(C.lo, al * (.08 + .1 * hash(i, 4))); ctx.lineWidth = (1.5 + 2 * hash(i, 5)) * s; ctx.beginPath(); ctx.moveTo(x, h); ctx.quadraticCurveTo(x, h - hh * .6, x + lean, h - hh); ctx.stroke(); }
  },
  glacier(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .45, .12); glowBand(ctx, w, h, al, C.lo, h, h * .6, .1); },
  moon(ctx, w, h, t, s, al, C) { orb(ctx, w * .77, h * .15, 230 * s, al, C.lo, .13); ridge(ctx, w, h, al, C.lo, 0, 90 * s, 4, .08, .2); ridge(ctx, w, h, al, C.hi, 0, 46 * s, 8, .05, .2); },
  galaxy(ctx, w, h, t, s, al, C) { // 밝은 중심과 비스듬한 먼지 띠
    orb(ctx, C.cx, C.cy, 260 * s, al, C.lo, .12); orb(ctx, C.cx, C.cy - 250 * s, 120 * s, al, C.hi, .1);
    ctx.save(); ctx.translate(C.cx, C.cy); ctx.rotate(-.5 + t * .01); ctx.scale(1, .22); orb(ctx, 0, 0, 420 * s, al, C.acc, .1); ctx.restore();
  },
  circuit(ctx, w, h, t, s, al, C) { // 칩과 핀
    for (let i = 0; i < 5; i++) {
      const x = w * (.12 + .76 * hash(i, 11)), y = h * (.08 + .84 * hash(i, 12)), z = (26 + 22 * hash(i, 13)) * s;
      ctx.fillStyle = rgba(C.lo, al * .08); ctx.strokeStyle = rgba(C.hi, al * .2); ctx.lineWidth = s; ctx.fillRect(x - z, y - z, z * 2, z * 2); ctx.strokeRect(x - z, y - z, z * 2, z * 2);
      ctx.beginPath(); for (let k = -2; k <= 2; k++) { ctx.moveTo(x + k * z * .36, y - z); ctx.lineTo(x + k * z * .36, y - z - 9 * s); ctx.moveTo(x + k * z * .36, y + z); ctx.lineTo(x + k * z * .36, y + z + 9 * s); ctx.moveTo(x - z, y + k * z * .36); ctx.lineTo(x - z - 9 * s, y + k * z * .36); ctx.moveTo(x + z, y + k * z * .36); ctx.lineTo(x + z + 9 * s, y + k * z * .36); } ctx.stroke();
    }
  },
  storm(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .5, .12); puffs(ctx, w, 20 * s, 62 * s, al, C.lo, .13, 1, t); puffs(ctx, w, 70 * s, 48 * s, al, C.hi, .06, 5, t * 1.4); },
  crystal(ctx, w, h, t, s, al, C) { // 모서리에서 솟은 큰 결정
    for (const [x, y, dir] of [[0, h, -1], [w, h, 1], [w, 0, 1], [0, 0, -1]]) for (let i = 0; i < 4; i++) {
      const up = y ? -1 : 1, L = (120 + 110 * hash(i, x + y + 1)) * s, a = (y ? -Math.PI / 2 : Math.PI / 2) - dir * up * (.25 + .28 * i), ww = (16 + 12 * hash(i, 7)) * s, ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
      ctx.fillStyle = rgba(i % 2 ? C.lo : C.hi, al * .1); ctx.strokeStyle = rgba(C.hi, al * .2); ctx.lineWidth = s;
      ctx.beginPath(); ctx.moveTo(x - Math.sin(a) * ww, y + Math.cos(a) * ww); ctx.lineTo(ex, ey); ctx.lineTo(x + Math.sin(a) * ww, y - Math.cos(a) * ww); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  },
  signal(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .35, .1); for (let y = 0; y < h; y += 5 * s) { ctx.fillStyle = rgba(C.lo, al * .03); ctx.fillRect(0, y, w, 1.5 * s); } const y = (t * 90 * s) % h; glowBand(ctx, w, h, al, C.hi, y, y - 70 * s, .08); },
  reef(ctx, w, h, t, s, al, C) { // 바닥의 산호
    glowBand(ctx, w, h, al, C.lo, 0, h * .5, .12); ridge(ctx, w, h, al, C.lo, 0, 46 * s, 6, .14, .4);
    for (let i = 0; i < 7; i++) { const x = w * (i + .5) / 7, y = h - 30 * s; ctx.strokeStyle = rgba(i % 2 ? C.acc : C.hi, al * .16); ctx.lineWidth = 3 * s; ctx.lineCap = 'round'; for (let k = -3; k <= 3; k++) { const a = -Math.PI / 2 + k * .22, L = (50 + 40 * hash(i, k + 5)) * s; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); ctx.stroke(); } }
  },
  nebula(ctx, w, h, t, s, al, C) { orb(ctx, w * .2, h * .12, 260 * s, al, C.lo, .16); orb(ctx, w * .85, h * .88, 280 * s, al, C.acc, .12); },
  snow(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, h, h * .5, .12); pines(ctx, w, h, s, al, C.lo, .12, 44 * s, 3); ridge(ctx, w, h, al, C.hi, 0, 56 * s, 2, .16); },
  dusk(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.acc, h * .86, h * .3, .16); glowBand(ctx, w, h, al, C.lo, 0, h * .4, .12); ridge(ctx, w, h, al, C.lo, h * .1, 30 * s, 7, .1, .3); },
  forest(ctx, w, h, t, s, al, C) { puffs(ctx, w, 10 * s, 70 * s, al, C.lo, .13, 2, t); puffs(ctx, w, 66 * s, 50 * s, al, C.hi, .05, 8, t); glowBand(ctx, w, h, al, C.hi, h, h * .7, .08); },
  city(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, h, h * .45, .16); orb(ctx, w * .2, h * .12, 150 * s, al, C.acc, .08); },
  meteor(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .6, .1); ridge(ctx, w, h, al, C.lo, 0, 60 * s, 5, .12, .6); },
  radar(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, h, h * .6, .1); },
  jelly(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .6, .12); glowBand(ctx, w, h, al, C.acc, h, h * .75, .07); },
  lantern(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.acc, h, h * .5, .1); ridge(ctx, w, h, al, C.lo, 0, 40 * s, 3, .12, .2); },
  tide(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, h, h * .3, .16); orb(ctx, w * .75, h * .1, 170 * s, al, C.hi, .09); },
  kaleido(ctx, w, h, t, s, al, C) { glowBand(ctx, w, h, al, C.lo, 0, h * .35, .1); glowBand(ctx, w, h, al, C.acc, h, h * .7, .07); },
};

const SCENES = {
  // 심해: 위에서 비스듬히 내려오는 빛줄기와 떠오르는 물방울
  abyss(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 5; i++) {
      const x = w * (.05 + .22 * i) + 18 * s * Math.sin(t * .2 + i * 2), ww = (26 + 22 * hash(i, 1)) * s;
      const g = ctx.createLinearGradient(0, 0, 0, h * .8);
      g.addColorStop(0, rgba(C.hi, al * (.07 + .04 * Math.sin(t * .5 + i)))); g.addColorStop(1, rgba(C.hi, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + ww, 0); ctx.lineTo(x + ww + h * .22, h * .8); ctx.lineTo(x + h * .22 - ww * .6, h * .8); ctx.closePath(); ctx.fill();
    }
    ctx.lineWidth = s;
    for (let i = 0; i < 26; i++) {
      const sp = (12 + 26 * hash(i, 3)) * s, y = h + 20 * s - ((hash(i, 2) * h + t * sp) % (h + 40 * s));
      ctx.strokeStyle = rgba(C.hi, al * (.1 + .16 * hash(i, 5)));
      ctx.beginPath(); ctx.arc(hash(i, 1) * w + 8 * s * Math.sin(t * .8 + i), y, (1.5 + 3.5 * hash(i, 4)) * s, 0, TAU); ctx.stroke();
    }
  },
  // 오로라: 위쪽에서 일렁이는 빛의 장막 두 겹, 그 뒤의 별
  aurora(ctx, w, h, t, s, al, C) {
    stars(ctx, w, h, t, s, al * .7, C.hi, 40);
    const n = 30, sw = w / n;
    for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
      const x = i * sw, ph = i * .33 + t * (.25 + .1 * k) + k * 2.1;
      const top = h * (.05 + .1 * k) + h * .045 * Math.sin(ph) + h * .02 * Math.sin(ph * 2.3), len = h * (.22 + .06 * Math.sin(ph * .7 + 1));
      const g = ctx.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, rgba(k ? C.acc : C.hi, 0)); g.addColorStop(.25, rgba(k ? C.acc : C.hi, al * (.1 + .05 * Math.sin(ph * 1.7)))); g.addColorStop(1, rgba(C.lo, 0));
      ctx.fillStyle = g; ctx.fillRect(x, top, sw + 1, len);
    }
  },
  // 네온: 아래로 펼쳐져 다가오는 격자 바닥과 지평선의 빛
  neon(ctx, w, h, t, s, al, C) {
    const hor = h * .8, g = ctx.createLinearGradient(0, hor - 60 * s, 0, hor);
    g.addColorStop(0, rgba(C.acc, 0)); g.addColorStop(1, rgba(C.acc, al * .1));
    ctx.fillStyle = g; ctx.fillRect(0, hor - 60 * s, w, 60 * s);
    ctx.strokeStyle = rgba(C.hi, al * .16); ctx.lineWidth = s; ctx.beginPath();
    for (let i = 0; i < 9; i++) { const u = (i + (t * .3) % 1) / 9, y = hor + (h - hor) * u * u; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    for (let i = -9; i <= 9; i++) { ctx.moveTo(C.cx + i * 8 * s, hor); ctx.lineTo(C.cx + i * 70 * s, h); }
    ctx.stroke();
    stars(ctx, w, hor * .5, t, s, al * .6, C.hi, 24);
  },
  // 벚꽃: 바람에 비스듬히 흩날리는 꽃잎
  blossom(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 30; i++) {
      const sp = (16 + 26 * hash(i, 3)) * s, y = ((hash(i, 2) * h + t * sp) % (h + 30 * s)) - 15 * s;
      const x = ((hash(i, 1) * w + t * sp * .45 + 16 * s * Math.sin(t * .9 + i)) % (w + 30 * s)) - 15 * s;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (.6 + hash(i, 4)) + i);
      ctx.fillStyle = rgba(i % 4 ? C.hi : C.acc, al * (.12 + .16 * hash(i, 5)));
      ctx.beginPath(); ctx.ellipse(0, 0, (3 + 3 * hash(i, 6)) * s, (1.4 + 1.2 * hash(i, 6)) * s, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  },
  // 반딧불: 느리게 떠돌며 깜빡이는 불빛
  firefly(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 22; i++) {
      const x = hash(i, 1) * w + 30 * s * Math.sin(t * (.2 + .2 * hash(i, 3)) + i * 1.7), y = hash(i, 2) * h + 24 * s * Math.cos(t * (.17 + .2 * hash(i, 4)) + i);
      const on = Math.pow(.5 + .5 * Math.sin(t * (.7 + hash(i, 5)) + i * 3), 3), r = (5 + 5 * hash(i, 6)) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(C.hi, al * .55 * on)); g.addColorStop(.3, rgba(C.lo, al * .22 * on)); g.addColorStop(1, rgba(C.lo, 0));
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  },
  // 빙하: 위아래의 얼음 봉우리와 천천히 내리는 눈
  glacier(ctx, w, h, t, s, al, C) {
    for (const top of [true, false]) {
      ctx.fillStyle = rgba(C.hi, al * .055); ctx.strokeStyle = rgba(C.hi, al * .13); ctx.lineWidth = s;
      ctx.beginPath(); ctx.moveTo(0, top ? 0 : h);
      for (let i = 0; i <= 9; i++) {
        const x = w * i / 9, peak = (30 + 70 * hash(i, top ? 7 : 8)) * s;
        ctx.lineTo(x - w / 18, top ? 6 * s : h - 6 * s); ctx.lineTo(x, top ? peak : h - peak);
      }
      ctx.lineTo(w, top ? 0 : h); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    for (let i = 0; i < 46; i++) {
      const sp = (8 + 16 * hash(i, 3)) * s, y = (hash(i, 2) * h + t * sp) % h, r = (.8 + 1.2 * hash(i, 4)) * s;
      ctx.fillStyle = rgba(C.hi, al * (.14 + .22 * hash(i, 5)));
      ctx.beginPath(); ctx.arc(hash(i, 1) * w + 10 * s * Math.sin(t * .6 + i), y, r, 0, TAU); ctx.fill();
    }
  },
  // 달: 오른쪽 위의 큰 달과 별
  moon(ctx, w, h, t, s, al, C) {
    stars(ctx, w, h, t, s, al, C.hi, 60);
    const x = w * .77, y = h * .15, r = 50 * s, g = ctx.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r);
    g.addColorStop(0, rgba(C.hi, al * .26)); g.addColorStop(1, rgba(C.lo, al * .1));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    const halo = ctx.createRadialGradient(x, y, r, x, y, r * 2.4);
    halo.addColorStop(0, rgba(C.hi, al * .09)); halo.addColorStop(1, rgba(C.hi, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba([0, 0, 0], al * .1);
    for (const [dx, dy, k] of [[-.3, -.1, .2], [.25, .3, .14], [.15, -.42, .1], [-.2, .45, .09]]) { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, k * r, 0, TAU); ctx.fill(); }
  },
  // 은하: 가운데를 축으로 천천히 도는 나선 팔
  galaxy(ctx, w, h, t, s, al, C) {
    const R = Math.hypot(w, h) * .62;
    for (let i = 0; i < 170; i++) {
      const u = hash(i, 1), r = (60 * s + (R - 60 * s) * u), a = (i % 3) * TAU / 3 + u * 5.2 + t * .025 + (hash(i, 2) - .5) * .5;
      const z = (.7 + 1.3 * hash(i, 3)) * s, tw = .6 + .4 * Math.sin(t * (.5 + hash(i, 4)) + i);
      ctx.fillStyle = rgba(i % 5 ? C.hi : C.acc, al * (.1 + .3 * hash(i, 5)) * tw);
      ctx.fillRect(C.cx + Math.cos(a) * r - z, C.cy + Math.sin(a) * r * .86 - z, z * 2, z * 2);
    }
  },
  // 회로: 꺾인 배선과 그 위를 달리는 신호
  circuit(ctx, w, h, t, s, al, C) {
    ctx.lineWidth = s; ctx.strokeStyle = rgba(C.hi, al * .09);
    for (let i = 0; i < 16; i++) {
      const x0 = hash(i, 1) * w, y0 = hash(i, 2) * h, x1 = x0 + (hash(i, 3) - .5) * w * .7, y1 = y0 + (hash(i, 4) - .5) * h * .4;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.fillStyle = rgba(C.hi, al * .14);
      ctx.fillRect(x0 - 2 * s, y0 - 2 * s, 4 * s, 4 * s); ctx.fillRect(x1 - 2 * s, y1 - 2 * s, 4 * s, 4 * s);
      const a = Math.abs(x1 - x0), b = Math.abs(y1 - y0), d = ((t * (.12 + .1 * hash(i, 5)) + hash(i, 6)) % 1) * (a + b);
      const px = d < a ? x0 + Math.sign(x1 - x0) * d : x1, py = d < a ? y0 : y0 + Math.sign(y1 - y0) * (d - a);
      ctx.fillStyle = rgba(C.acc, al * .5); ctx.beginPath(); ctx.arc(px, py, 1.8 * s, 0, TAU); ctx.fill();
    }
  },
  // 폭풍: 비스듬한 빗줄기와 이따금 치는 번개
  storm(ctx, w, h, t, s, al, C) {
    ctx.strokeStyle = rgba(C.hi, al * .14); ctx.lineWidth = s; ctx.beginPath();
    for (let i = 0; i < 56; i++) {
      const sp = (420 + 260 * hash(i, 3)) * s, y = (hash(i, 2) * h + t * sp) % (h + 40 * s) - 20 * s, x = (hash(i, 1) * (w + 80 * s) - t * sp * .22) % (w + 80 * s);
      const xx = x < 0 ? x + w + 80 * s : x, L = (10 + 12 * hash(i, 4)) * s;
      ctx.moveTo(xx, y); ctx.lineTo(xx - L * .22, y + L);
    }
    ctx.stroke();
    const cyc = t / 6.5, n = Math.floor(cyc), u = (cyc - n) * 6.5;
    if (u < .5) {
      const k = Math.pow(1 - u / .5, 2) * (u > .08 && u < .14 ? .3 : 1);
      ctx.fillStyle = rgba(C.hi, al * .07 * k); ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = rgba(C.hi, al * .5 * k); ctx.lineWidth = 1.4 * s; ctx.beginPath();
      let x = w * (.15 + .7 * hash(n, 1)), y = 0; ctx.moveTo(x, y);
      for (let j = 0; j < 7; j++) { x += (hash(n * 9 + j, 2) - .5) * 60 * s; y += h * .045 * (.6 + hash(n * 9 + j, 3)); ctx.lineTo(x, y); }
      ctx.stroke();
    }
  },
  // 수정: 벌집 결정과 번갈아 빛나는 칸
  crystal(ctx, w, h, t, s, al, C) {
    const r = 26 * s, dx = r * Math.sqrt(3), dy = r * 1.5;
    ctx.strokeStyle = rgba(C.hi, al * .07); ctx.lineWidth = s;
    let n = 0;
    for (let row = -1, y = -r; y < h + r; row++, y += dy) for (let x = (row & 1 ? dx / 2 : 0) - dx; x < w + dx; x += dx, n++) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = TAU * k / 6 + TAU / 12; ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
      ctx.closePath(); ctx.stroke();
      const on = Math.pow(Math.max(0, Math.sin(t * (.3 + .5 * hash(n, 1)) + n * 1.9)), 6);
      if (on > .02) { ctx.fillStyle = rgba(n % 3 ? C.hi : C.acc, al * .1 * on); ctx.fill(); }
    }
  },
  // 신호: 줄지어 떨어지는 점의 기둥
  signal(ctx, w, h, t, s, al, C) {
    const cols = 15, gap = w / cols, step = 15 * s;
    for (let i = 0; i < cols; i++) {
      const sp = (60 + 90 * hash(i, 1)) * s, head = (hash(i, 2) * h * 1.6 + t * sp) % (h * 1.6);
      for (let k = 0; k < 12; k++) {
        const y = Math.floor((head - k * step) / step) * step;
        if (y < 0 || y > h) continue;
        ctx.fillStyle = rgba(k ? C.hi : C.acc, al * (k ? .2 * (1 - k / 12) : .5));
        ctx.fillRect(i * gap + gap / 2 - 1.5 * s, y, 3 * s, 6 * s);
      }
    }
  },
  // ── 2026-11-13 추가 ──
  // 산호초: 바닥에서 흔들리는 해초와 떠오르는 물방울
  reef(ctx, w, h, t, s, al, C) {
    ctx.lineWidth = 3 * s;
    for (let i = 0; i < 14; i++) {
      const x0 = w * (i + .5) / 14 + (hash(i, 1) - .5) * 14 * s, len = h * (.1 + .16 * hash(i, 2));
      ctx.strokeStyle = rgba(i % 3 ? C.lo : C.acc, al * (.1 + .08 * hash(i, 3))); ctx.beginPath(); ctx.moveTo(x0, h);
      for (let k = 1; k <= 6; k++) ctx.lineTo(x0 + Math.sin(t * .9 + i + k * .7) * 7 * s * k / 3, h - len * k / 6);
      ctx.stroke();
    }
    ctx.lineWidth = s;
    for (let i = 0; i < 18; i++) {
      const sp = (14 + 22 * hash(i, 4)) * s, y = h - ((hash(i, 5) * h + t * sp) % h);
      ctx.strokeStyle = rgba(C.hi, al * .2); ctx.beginPath(); ctx.arc(hash(i, 6) * w + 6 * s * Math.sin(t + i), y, (1.5 + 2.5 * hash(i, 7)) * s, 0, TAU); ctx.stroke();
    }
  },
  // 성운: 천천히 떠다니는 큰 빛 구름과 별
  nebula(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 6; i++) {
      const x = w * hash(i, 1) + 40 * s * Math.sin(t * .07 + i * 2), y = h * hash(i, 2) + 30 * s * Math.cos(t * .06 + i), r = (110 + 90 * hash(i, 3)) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r), c = i % 2 ? C.acc : C.lo;
      g.addColorStop(0, rgba(c, al * .1)); g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    stars(ctx, w, h, t, s, al, C.hi, 70);
  },
  // 설원: 느리게 내리는 여섯 갈래 눈송이
  snow(ctx, w, h, t, s, al, C) {
    ctx.lineWidth = s;
    for (let i = 0; i < 26; i++) {
      const sp = (10 + 18 * hash(i, 3)) * s, y = (hash(i, 2) * h + t * sp) % (h + 20 * s) - 10 * s, x = hash(i, 1) * w + 14 * s * Math.sin(t * .5 + i), r = (3 + 5 * hash(i, 4)) * s, a0 = t * (.2 + .3 * hash(i, 5)) + i;
      ctx.strokeStyle = rgba(C.hi, al * (.12 + .2 * hash(i, 6))); ctx.beginPath();
      for (let k = 0; k < 3; k++) { const a = a0 + k * Math.PI / 3; ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
      ctx.stroke();
    }
  },
  // 노을: 아래쪽에 반쯤 잠긴 해와 물에 비친 띠
  dusk(ctx, w, h, t, s, al, C) {
    const y0 = h * .86, r = 90 * s, g = ctx.createRadialGradient(C.cx, y0, r * .2, C.cx, y0, r * 2.6);
    g.addColorStop(0, rgba(C.acc, al * .16)); g.addColorStop(1, rgba(C.acc, 0));
    ctx.fillStyle = g; ctx.fillRect(0, y0 - r * 2.6, w, r * 2.6);
    ctx.fillStyle = rgba(C.acc, al * .2); ctx.beginPath(); ctx.arc(C.cx, y0, r, Math.PI, 0); ctx.fill();
    for (let i = 0; i < 7; i++) { const y = y0 + (6 + i * 15) * s, ww = (r * 1.7 - i * 16 * s) * (.9 + .1 * Math.sin(t * 1.2 + i)); ctx.fillStyle = rgba(C.acc, al * (.16 - i * .018)); ctx.fillRect(C.cx - ww / 2, y, ww, 3 * s); }
    stars(ctx, w, h * .45, t, s, al * .6, C.hi, 26);
  },
  // 숲: 곧게 선 나무 줄기와 떨어지는 잎
  forest(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 9; i++) { const x = w * (i + .5) / 9 + (hash(i, 1) - .5) * 26 * s, ww = (6 + 12 * hash(i, 2)) * s; ctx.fillStyle = rgba(C.lo, al * (.04 + .05 * hash(i, 3))); ctx.fillRect(x - ww / 2, 0, ww, h); }
    for (let i = 0; i < 20; i++) {
      const sp = (20 + 22 * hash(i, 4)) * s, y = (hash(i, 5) * h + t * sp) % (h + 20 * s) - 10 * s, x = hash(i, 6) * w + 22 * s * Math.sin(t * .8 + i * 1.3);
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.1 + i) * 1.1);
      ctx.fillStyle = rgba(i % 3 ? C.hi : C.acc, al * (.14 + .14 * hash(i, 7)));
      ctx.beginPath(); ctx.moveTo(5 * s, 0); ctx.quadraticCurveTo(0, 3.4 * s, -5 * s, 0); ctx.quadraticCurveTo(0, -3.4 * s, 5 * s, 0); ctx.fill(); ctx.restore();
    }
  },
  // 도시: 아래쪽 건물 윤곽과 깜박이는 창
  city(ctx, w, h, t, s, al, C) {
    let x = 0, i = 0;
    while (x < w) {
      const bw = (22 + 26 * hash(i, 1)) * s, bh = (50 + 130 * hash(i, 2)) * s;
      ctx.fillStyle = rgba(C.lo, al * .07); ctx.fillRect(x, h - bh, bw - 2 * s, bh);
      for (let r = 0; r * 12 * s < bh - 10 * s; r++) for (let c = 0; c * 8 * s < bw - 8 * s; c++) {
        const on = hash(i * 31 + r, c) > .55 && Math.sin(t * (.2 + hash(i + r, c + 9)) + i + r * c) > -.4;
        if (on) { ctx.fillStyle = rgba(hash(i + r, c + 3) > .8 ? C.acc : C.hi, al * .2); ctx.fillRect(x + (3 + c * 8) * s, h - bh + (5 + r * 12) * s, 3 * s, 5 * s); }
      }
      x += bw; i++;
    }
    stars(ctx, w, h * .5, t, s, al * .5, C.hi, 22);
  },
  // 유성우: 비스듬히 떨어지는 별똥별
  meteor(ctx, w, h, t, s, al, C) {
    stars(ctx, w, h, t, s, al * .8, C.hi, 46);
    for (let i = 0; i < 7; i++) {
      const per = 2.6 + 3 * hash(i, 1), u = ((t + hash(i, 2) * per) % per) / per, n = Math.floor((t + hash(i, 2) * per) / per);
      if (u > .32) continue;
      const k = u / .32, x0 = w * (.2 + .9 * hash(i * 7 + n, 3)), y0 = h * .6 * hash(i * 7 + n, 4), x = x0 - k * 260 * s, y = y0 + k * 190 * s, L = 70 * s;
      const g = ctx.createLinearGradient(x, y, x + L, y - L * .73);
      g.addColorStop(0, rgba(C.hi, al * .6 * Math.sin(k * Math.PI))); g.addColorStop(1, rgba(C.hi, 0));
      ctx.strokeStyle = g; ctx.lineWidth = 1.6 * s; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L, y - L * .73); ctx.stroke();
    }
  },
  // 레이더: 도는 탐지선과 잠깐 켜지는 점
  radar(ctx, w, h, t, s, al, C) {
    const R = Math.hypot(w, h) * .6, a = t * .7;
    ctx.strokeStyle = rgba(C.hi, al * .06); ctx.lineWidth = s;
    for (let i = 1; i <= 5; i++) { ctx.beginPath(); ctx.arc(C.cx, C.cy, R * i / 5, 0, TAU); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(C.cx - R, C.cy); ctx.lineTo(C.cx + R, C.cy); ctx.moveTo(C.cx, C.cy - R); ctx.lineTo(C.cx, C.cy + R); ctx.stroke();
    for (let i = 0; i < 14; i++) { ctx.fillStyle = rgba(C.hi, al * .05 * (1 - i / 14)); ctx.beginPath(); ctx.moveTo(C.cx, C.cy); ctx.arc(C.cx, C.cy, R, a - (i + 1) * .05, a - i * .05); ctx.closePath(); ctx.fill(); }
    for (let i = 0; i < 12; i++) {
      const ba = hash(i, 1) * TAU, br = R * (.2 + .7 * hash(i, 2)), since = ((a - ba) % TAU + TAU) % TAU, on = Math.max(0, 1 - since / 2.2);
      if (on > 0) { ctx.fillStyle = rgba(C.acc, al * .5 * on); ctx.beginPath(); ctx.arc(C.cx + Math.cos(ba) * br, C.cy + Math.sin(ba) * br, 2.4 * s, 0, TAU); ctx.fill(); }
    }
  },
  // 해파리: 맥박치며 떠오르는 갓과 늘어진 촉수
  jelly(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 8; i++) {
      const sp = (8 + 10 * hash(i, 1)) * s, y = h + 60 * s - ((hash(i, 2) * (h + 120 * s) + t * sp) % (h + 120 * s)), x = hash(i, 3) * w + 14 * s * Math.sin(t * .4 + i);
      const r = (14 + 14 * hash(i, 4)) * s, pulse = 1 + .12 * Math.sin(t * 1.6 + i * 2), c = i % 3 ? C.hi : C.acc;
      ctx.fillStyle = rgba(c, al * .1); ctx.strokeStyle = rgba(c, al * .22); ctx.lineWidth = s;
      ctx.beginPath(); ctx.ellipse(x, y, r * pulse, r * .7 / pulse, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * r * .36, y); for (let j = 1; j <= 5; j++) ctx.lineTo(x + k * r * .36 + Math.sin(t * 1.4 + i + j * .9 + k) * 3 * s, y + j * r * .34); ctx.stroke(); }
    }
  },
  // 등불: 흔들리며 떠오르는 등
  lantern(ctx, w, h, t, s, al, C) {
    for (let i = 0; i < 16; i++) {
      const sp = (9 + 12 * hash(i, 1)) * s, y = h + 30 * s - ((hash(i, 2) * (h + 60 * s) + t * sp) % (h + 60 * s)), x = hash(i, 3) * w + 10 * s * Math.sin(t * .5 + i * 1.9), z = (.6 + .8 * hash(i, 4)) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 26 * z), fl = .8 + .2 * Math.sin(t * 5 + i * 3);
      g.addColorStop(0, rgba(C.acc, al * .22 * fl)); g.addColorStop(1, rgba(C.acc, 0));
      ctx.fillStyle = g; ctx.fillRect(x - 26 * z, y - 26 * z, 52 * z, 52 * z);
      ctx.fillStyle = rgba(C.acc, al * .3 * fl); ctx.beginPath(); ctx.moveTo(x - 5 * z, y - 7 * z); ctx.lineTo(x + 5 * z, y - 7 * z); ctx.lineTo(x + 6.5 * z, y + 6 * z); ctx.lineTo(x - 6.5 * z, y + 6 * z); ctx.closePath(); ctx.fill();
    }
  },
  // 파도: 겹겹이 밀려오는 물결선
  tide(ctx, w, h, t, s, al, C) {
    ctx.lineWidth = 1.4 * s;
    for (let i = 0; i < 9; i++) {
      const y0 = h * (.12 + .1 * i), amp = (8 + 6 * hash(i, 1)) * s, sp = (.5 + .5 * hash(i, 2)) * (i % 2 ? 1 : -1);
      ctx.strokeStyle = rgba(i % 3 ? C.hi : C.lo, al * (.08 + .05 * hash(i, 3))); ctx.beginPath();
      for (let x = 0; x <= w; x += 12 * s) { const y = y0 + Math.sin(x / (46 * s) + t * sp + i) * amp + Math.sin(x / (19 * s) - t * sp * 1.7) * amp * .3; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
  },
  // 만화경: 가운데를 축으로 맞물려 도는 여섯 겹 무늬
  kaleido(ctx, w, h, t, s, al, C) {
    ctx.lineWidth = s;
    for (let ring = 0; ring < 4; ring++) {
      const R = (150 + ring * 95) * s, n = 6 + ring * 2, a0 = t * (.05 + .02 * ring) * (ring % 2 ? -1 : 1), r = (26 + ring * 9) * s;
      for (let i = 0; i < n; i++) {
        const a = a0 + i * TAU / n, x = C.cx + Math.cos(a) * R, y = C.cy + Math.sin(a) * R;
        ctx.strokeStyle = rgba(i % 2 ? C.hi : C.acc, al * .12); ctx.beginPath();
        for (let k = 0; k < 3; k++) { const b = a * 2 + t * .2 + k * TAU / 3; ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(b) * r, y + Math.sin(b) * r); }
        ctx.closePath(); ctx.stroke();
      }
    }
  },
};

export const THEMES = [
  { id: 'abyss', name: { ko: '심해', en: 'Abyss' }, deco: 'line', colors: [[46,116,255], [168,212,255], [255,70,26], [255,202,170], [2,3,10]] },
  { id: 'aurora', name: { ko: '오로라', en: 'Aurora' }, deco: 'wave', colors: [[30,211,156], [176,255,225], [255,116,71], [255,223,183], [2,10,12]] },
  { id: 'neon', name: { ko: '네온', en: 'Neon' }, deco: 'thick', colors: [[164,93,255], [226,196,255], [70,226,255], [202,248,255], [10,3,19]] },
  { id: 'blossom', name: { ko: '벚꽃', en: 'Blossom' }, deco: 'beads', colors: [[247,86,155], [255,195,226], [107,232,255], [218,252,255], [18,3,12]] },
  { id: 'firefly', name: { ko: '반딧불', en: 'Firefly' }, deco: 'dash', colors: [[160,218,61], [227,255,174], [180,125,255], [235,221,255], [5,11,3]] },
  { id: 'glacier', name: { ko: '빙하', en: 'Glacier' }, deco: 'saw', colors: [[67,191,244], [195,243,255], [246,125,215], [255,218,246], [3,10,18]] },
  { id: 'moon', name: { ko: '달', en: 'Moon' }, deco: 'double', colors: [[196,206,226], [255,255,255], [255,64,150], [255,196,224], [7,8,12]] },
  { id: 'galaxy', name: { ko: '은하', en: 'Galaxy' }, deco: 'triple', colors: [[96,104,255], [200,206,255], [178,255,84], [232,255,190], [5,5,28]] },
  { id: 'circuit', name: { ko: '회로', en: 'Circuit' }, deco: 'rail', colors: [[98,244,206], [214,255,244], [198,110,255], [236,206,255], [0,18,22]] },
  { id: 'storm', name: { ko: '폭풍', en: 'Storm' }, deco: 'slant', colors: [[30,224,238], [190,250,255], [150,130,255], [222,214,255], [0,10,16]] },
  { id: 'crystal', name: { ko: '수정', en: 'Crystal' }, deco: 'thorn', colors: [[222,84,255], [246,200,255], [190,255,96], [234,255,196], [22,4,30]] },
  { id: 'signal', name: { ko: '신호', en: 'Signal' }, deco: 'blocks', colors: [[78,206,104], [196,255,206], [255,110,190], [255,212,236], [3,16,6]] },
  { id: 'reef', name: { ko: '산호초', en: 'Reef' }, deco: 'fins', colors: [[38,214,196], [190,255,244], [255,128,96], [255,220,204], [1,12,16]] },
  { id: 'nebula', name: { ko: '성운', en: 'Nebula' }, deco: 'band', colors: [[200,110,230], [240,206,255], [90,230,255], [210,248,255], [12,4,22]] },
  { id: 'snow', name: { ko: '설원', en: 'Snowfield' }, deco: 'frost', colors: [[170,226,240], [236,252,255], [255,96,132], [255,212,222], [6,12,18]] },
  { id: 'dusk', name: { ko: '노을', en: 'Dusk' }, deco: 'thick', colors: [[150,110,255], [222,206,255], [255,150,70], [255,226,190], [18,6,18]] },
  { id: 'forest', name: { ko: '숲', en: 'Forest' }, deco: 'thorn', colors: [[40,196,120], [186,255,214], [255,170,220], [255,230,246], [2,12,7]] },
  { id: 'city', name: { ko: '도시', en: 'City' }, deco: 'blocks', colors: [[90,160,255], [206,226,255], [255,96,160], [255,208,228], [4,6,20]] },
  { id: 'meteor', name: { ko: '유성우', en: 'Meteor' }, deco: 'dash', colors: [[120,190,255], [222,240,255], [255,140,90], [255,222,200], [3,5,16]] },
  { id: 'radar', name: { ko: '레이더', en: 'Radar' }, deco: 'ticks', colors: [[80,240,140], [200,255,220], [255,104,104], [255,214,214], [1,14,8]] },
  { id: 'jelly', name: { ko: '해파리', en: 'Jellyfish' }, deco: 'ripple', colors: [[236,120,226], [255,214,250], [110,255,214], [214,255,242], [10,3,20]] },
  { id: 'lantern', name: { ko: '등불', en: 'Lantern' }, deco: 'pearls', colors: [[110,136,255], [208,216,255], [255,168,90], [255,230,196], [6,5,18]] },
  { id: 'tide', name: { ko: '파도', en: 'Tide' }, deco: 'wave', colors: [[0,196,220], [180,246,255], [255,120,170], [255,216,232], [0,9,15]] },
  { id: 'kaleido', name: { ko: '만화경', en: 'Kaleidoscope' }, deco: 'saw', colors: [[176,236,96], [234,255,196], [255,96,200], [255,208,238], [8,12,3]] },
];

export function paintScene(S, ctx, index, al, C) {
  if (al <= .01) return;
  ctx.save(); ctx.lineCap = 'round';
  const id = THEMES[index].id;
  HERO[id]?.(ctx, S.w, S.h, S.t, S.s, al, C);
  SCENES[id](ctx, S.w, S.h, S.t, S.s, al * BOOST, C);
  // 벽과 공이 있는 가운데는 바탕색으로 덮어 맑게 둔다. 큰 빛 번짐이 가운데에 깔리면 화면 전체가 뿌옇게 보였다(2026-11-13).
  const back = THEMES[index].colors[4], R = 300 * S.s, g = ctx.createRadialGradient(C.cx, C.cy, 0, C.cx, C.cy, R);
  g.addColorStop(0, rgba(back, .78 * al)); g.addColorStop(.55, rgba(back, .6 * al)); g.addColorStop(1, rgba(back, 0));
  ctx.fillStyle = g; ctx.fillRect(C.cx - R, C.cy - R, R * 2, R * 2);
  ctx.restore();
}
