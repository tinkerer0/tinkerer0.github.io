// 링폴의 공 스킨. 스킨마다 공 모양, 꼬리(길이·굵기·흘리는 입자), 자동 관통 때의 색과 터지는 모양이 다르다.
// 값은 깬 고리 수(재화)로 치른다. 색은 [r,g,b].
const TAU = Math.PI * 2;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const WHITE = [255, 250, 245];
export function hue(h) { // 0~1 → 선명한 색
  const f = n => { const k = (n + h * 6) % 6; return Math.round(255 * (1 - .75 * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}

// base(t): 평소의 [색, 밝은 색](없으면 테마의 공 색). hot(t, n): 관통 중의 색. n은 이번 관통에서 깬 겹 수.
export const SKINS = [
  { id: 'core', name: { ko: '기본', en: 'Core' }, price: 0, trail: [1, 1], hot: () => [[255, 179, 65], [255, 235, 172]] },
  { id: 'comet', base: () => [[120, 215, 255], [232, 248, 255]], name: { ko: '혜성', en: 'Comet' }, price: 300, trail: [3.2, .9], hot: () => [[120, 200, 255], [236, 248, 255]] },
  { id: 'star', base: () => [[255, 208, 70], [255, 244, 184]], name: { ko: '별', en: 'Star' }, price: 600, trail: [1.2, .8], hot: () => [[255, 226, 110], [255, 252, 220]] },
  { id: 'cube', base: () => [[60, 230, 140], [196, 255, 222]], name: { ko: '큐브', en: 'Cube' }, price: 900, trail: [.9, 1.5], hot: () => [[80, 255, 160], [214, 255, 232]] },
  { id: 'halo', base: () => [[184, 132, 255], [238, 222, 255]], name: { ko: '고리', en: 'Halo' }, price: 1500, trail: [1.4, .6], hot: () => [[200, 160, 255], [246, 236, 255]] },
  { id: 'bolt', base: () => [[255, 84, 214], [255, 208, 244]], name: { ko: '번개', en: 'Bolt' }, price: 2500, trail: [2, .55], hot: () => [[255, 120, 226], [255, 236, 252]] },
  { id: 'ember', base: () => [[255, 104, 36], [255, 206, 112]], name: { ko: '불씨', en: 'Ember' }, price: 4000, trail: [1.6, 1.3], hot: () => [[255, 120, 30], [255, 226, 130]] },
  { id: 'prism', base: t => { const c = hue((t * .25) % 1); return [c, c.map(v => Math.round(v + (255 - v) * .55))]; }, name: { ko: '프리즘', en: 'Prism' }, price: 8000, trail: [1.8, 1], hot: (t, n = 0) => { const c = hue((t * .9 + n * .05) % 1); return [c, c.map(v => Math.round(v + (255 - v) * .6))]; } },
  // 2026-11-13 추가: 모양은 아래 emblem의 문양을 그대로 공으로 쓴다. 2026-11-16부터 스킨마다 제 입자·꼬리 무늬를 가진다(전에는 fx·tr로 다른 스킨 것을 빌려 와 닮았다). 색도 서로 멀리 둔다.
  { id: 'leaf', base: () => [[170, 230, 70], [235, 255, 180]], name: { ko: '잎', en: 'Leaf' }, price: 1200, trail: [1.5, .9], hot: () => [[200, 255, 90], [245, 255, 200]] },
  { id: 'heart', base: () => [[255, 120, 175], [255, 215, 235]], name: { ko: '하트', en: 'Heart' }, price: 2000, trail: [1.2, 1.3], hot: () => [[255, 150, 195], [255, 230, 242]] },
  { id: 'hex', base: () => [[70, 130, 255], [200, 220, 255]], name: { ko: '육각', en: 'Hex' }, price: 3200, trail: [1, 1.2], hot: () => [[100, 160, 255], [220, 235, 255]] },
  { id: 'moon', base: () => [[236, 226, 160], [255, 252, 226]], name: { ko: '초승달', en: 'Crescent' }, price: 5000, trail: [2.2, .6], hot: () => [[255, 246, 190], [255, 255, 240]] },
  { id: 'plus', base: () => [[90, 236, 214], [206, 255, 246]], name: { ko: '십자', en: 'Plus' }, price: 6500, trail: [1.1, 1.2], hot: () => [[130, 255, 232], [226, 255, 250]] },
  { id: 'gem', base: () => [[215, 225, 245], [255, 255, 255]], name: { ko: '보석', en: 'Gem' }, price: 10000, trail: [1.7, .9], hot: () => [[210, 230, 255], [255, 255, 255]] },
  { id: 'ghost', base: () => [[190, 240, 220], [240, 255, 248]], name: { ko: '유령', en: 'Ghost' }, price: 13000, trail: [2.8, 1.5], hot: () => [[210, 255, 235], [255, 255, 255]] },
  { id: 'blade', base: () => [[230, 50, 60], [255, 190, 190]], name: { ko: '칼날', en: 'Blade' }, price: 16000, trail: [1.6, .7], hot: () => [[255, 80, 80], [255, 215, 215]] },
].sort((a, b) => a.price - b.price);
export const skinById = id => SKINS.find(k => k.id === id) || SKINS[0];

// 꼬리 모양: 별은 점선, 큐브는 토막, 번개는 흐르는 끊긴 선. 그린 뒤에는 trailReset으로 되돌린다. 돌려주는 값은 빛 번짐 세기.
export function trailStyle(ctx, skin, r, dist = 0) { // dist: 공이 지나온 거리. 무늬가 공을 따라 미끄러지지 않고 자리에 남는다.
  ctx.lineDashOffset = -dist;
  switch (skin.tr || skin.id) {
    case 'star': ctx.lineCap = 'round'; ctx.setLineDash([.01, r * 2.4]); return .35;
    case 'cube': ctx.lineCap = 'round'; ctx.setLineDash([r * 1.1, r * 2]); return .4;
    case 'bolt': ctx.lineCap = 'round'; ctx.setLineDash([r * 3.2, r * 1.6, r * .4, r * 1.6]); return .45;
    case 'halo': return .5;
    case 'heart': ctx.lineCap = 'round'; ctx.setLineDash([.01, r * 3.6]); return .35; // 성긴 굵은 점
    case 'hex': ctx.lineCap = 'butt'; ctx.setLineDash([r * .45, r * .55]); return .4; // 잔 점선
    case 'plus': ctx.lineCap = 'butt'; ctx.setLineDash([r * 2.2, r * .6, r * .6, r * .6]); return .4; // 긴 줄 뒤 짧은 점
    case 'blade': ctx.lineCap = 'butt'; ctx.setLineDash([r * 5.5, r * 2.8]); return .45; // 길고 가는 베기
    case 'leaf': ctx.lineCap = 'round'; ctx.setLineDash([r * 3.2, r * 1.1]); return .4;
    default: return skin.id === 'core' ? 1 : .6;
  }
}
export function trailReset(ctx) { ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineCap = 'round'; }
// 꼬리 겹(i: 0이 가장 긴 겹)의 색. 프리즘은 겹마다 색이 다르다.
export const trailColor = (skin, i, t, col) => (skin.id === 'prism' ? hue((t * .6 + i * .19) % 1) : col);

function poly(ctx, x, y, pts) { ctx.beginPath(); pts.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](x + px, y + py)); ctx.closePath(); }
const rot = (px, py, a) => [px * Math.cos(a) - py * Math.sin(a), px * Math.sin(a) + py * Math.cos(a)];

// 공 그리기. o = { x, y, r, ang(가는 방향), t, lo, hi, al, hot }
export function drawBall(ctx, skin, o) {
  const { x, y, r, t, lo, hi, al } = o, a = o.ang || 0;
  // crisp: 빛 번짐 위에 다시 그리는 또렷한 겹. 어두운 바탕을 깔아 모양이 빛에 묻히지 않게 한다.
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * (o.crisp ? 2 : 1.6));
  if (o.crisp) { glow.addColorStop(0, `rgba(0,0,0,${.42 * al})`); glow.addColorStop(.6, `rgba(0,0,0,${.24 * al})`); glow.addColorStop(1, 'rgba(0,0,0,0)'); }
  else { glow.addColorStop(0, rgba(hi, .55 * al)); glow.addColorStop(.5, rgba(lo, .5 * al)); glow.addColorStop(1, rgba(lo, 0)); }
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * (o.crisp ? 2 : 1.6), 0, TAU); ctx.fill();
  ctx.save(); ctx.lineJoin = 'round';
  ctx.fillStyle = rgba(o.crisp ? hi : WHITE, al); ctx.strokeStyle = rgba(o.crisp ? WHITE : hi, al); ctx.lineWidth = r * .22;
  switch (skin.id) {
    case 'comet': { // 바늘: 가던 쪽으로 가늘고 긴 꼬리를 끄는 밝은 머리
      const g = ctx.createLinearGradient(x + Math.cos(a) * r, y + Math.sin(a) * r, x - Math.cos(a) * r * 3.4, y - Math.sin(a) * r * 3.4);
      g.addColorStop(0, rgba(WHITE, al)); g.addColorStop(.3, rgba(hi, al)); g.addColorStop(1, rgba(lo, 0));
      ctx.fillStyle = g;
      poly(ctx, x, y, [[1, 0], [.1, .5], [-3.4, 0], [.1, -.5]].map(([px, py]) => rot(px * r, py * r, a))); ctx.fill();
      ctx.fillStyle = rgba(WHITE, al); ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * .2, y + Math.sin(a) * r * .2, r * .55, 0, TAU); ctx.fill();
      break;
    }
    case 'star': {
      const pts = []; for (let i = 0; i < 10; i++) pts.push(rot(i % 2 ? r * .58 : r * 1.35, 0, t * 3 + i * TAU / 10));
      poly(ctx, x, y, pts); ctx.fill(); ctx.stroke();
      break;
    }
    case 'cube': {
      const q = r * .95; poly(ctx, x, y, [[-q, -q], [q, -q], [q, q], [-q, q]].map(([px, py]) => rot(px, py, t * 2.6)));
      ctx.fillStyle = rgba(hi, al); ctx.fill(); ctx.strokeStyle = rgba(WHITE, al); ctx.stroke();
      ctx.fillStyle = rgba(WHITE, al); const c = r * .38; poly(ctx, x, y, [[-c, -c], [c, -c], [c, c], [-c, c]].map(([px, py]) => rot(px, py, t * 2.6))); ctx.fill();
      break;
    }
    case 'halo': {
      ctx.strokeStyle = rgba(o.crisp ? lo : WHITE, al); ctx.lineWidth = r * .34; ctx.beginPath(); ctx.arc(x, y, r * 1.02, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba(hi, .8 * al); ctx.lineWidth = r * .14; ctx.beginPath(); ctx.arc(x, y, r * (1.5 + .12 * Math.sin(t * 9)), 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r * .3, 0, TAU); ctx.fill();
      break;
    }
    case 'bolt': {
      const j = .08 * Math.sin(t * 11);
      poly(ctx, x, y, [[1.7, 0], [.15, .5 + j], [.5, .12], [-1.5, .62], [-.2, -.1 - j], [-.55, -.5]].map(([px, py]) => rot(px * r, py * r, a))); ctx.fill(); ctx.stroke();
      break;
    }
    case 'ember': { // 불꽃: 위가 뾰족하게 서서 일렁인다(방향을 따라가지 않음)
      const f = .12 * Math.sin(t * 9) + .07 * Math.sin(t * 14), sway = .12 * Math.sin(t * 5);
      const g = ctx.createRadialGradient(x, y + r * .2, 0, x, y, r * 1.5);
      g.addColorStop(0, rgba(WHITE, al)); g.addColorStop(.45, rgba(hi, al)); g.addColorStop(1, rgba(lo, .9 * al));
      ctx.fillStyle = g; ctx.translate(x, y); ctx.rotate(sway); ctx.scale(1 + f * .6, 1 + f);
      emblem(ctx, 'ember', r * 1.15); ctx.fill();
      break;
    }
    case 'prism': {
      const pts = [0, 1, 2].map(i => rot(r * 1.45, 0, t * 2.2 + i * TAU / 3));
      poly(ctx, x, y, pts); ctx.fillStyle = rgba(WHITE, .92 * al); ctx.fill();
      pts.forEach((p, i) => { const q = pts[(i + 1) % 3]; ctx.strokeStyle = rgba(hue((t * .4 + i / 3) % 1), al); ctx.lineWidth = r * .3; ctx.beginPath(); ctx.moveTo(x + p[0], y + p[1]); ctx.lineTo(x + q[0], y + q[1]); ctx.stroke(); });
      break;
    }
    case 'leaf': case 'heart': case 'hex': case 'moon': case 'plus': case 'gem': case 'ghost': case 'blade': {
      ctx.translate(x, y); ctx.rotate(markAngle(skin.id, a, 0, t * 2.4));
      emblem(ctx, skin.id, r * 1.25); ctx.fillStyle = rgba(hi, al); ctx.fill(); ctx.strokeStyle = rgba(WHITE, al); ctx.lineWidth = r * .2; ctx.stroke();
      if (skin.id === 'ghost') { ctx.fillStyle = rgba([40, 30, 80], al); for (const ex of [-.32, .32]) { ctx.beginPath(); ctx.arc(ex * r, -r * .25, r * .16, 0, TAU); ctx.fill(); } }
      if (skin.id === 'gem') { ctx.strokeStyle = rgba(WHITE, .7 * al); ctx.lineWidth = r * .1; ctx.beginPath(); ctx.moveTo(-r * .75, -r * .2); ctx.lineTo(r * .75, -r * .2); ctx.moveTo(-r * .3, -r * .2); ctx.lineTo(0, r * 1.2); ctx.lineTo(r * .3, -r * .2); ctx.stroke(); }
      break;
    }
    default: {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.5);
      g.addColorStop(0, rgba(WHITE, al)); g.addColorStop(.3, rgba(hi, al)); g.addColorStop(.62, rgba(lo, .95 * al)); g.addColorStop(1, rgba(lo, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// 날아가는 동안 흘리는 것. o = { x, y, vx, vy, lo, hi, t, dt, rnd(a,b), emit(p), ring(x,y), acc(누적값 보관 객체) }
export function shed(skin, o) {
  const st = o.acc; st.n = (st.n || 0) + o.dt * ({ comet: 16, star: 34, cube: 22, halo: 9, bolt: 46, ember: 44, prism: 40, leaf: 18, heart: 10, hex: 14, moon: 14, plus: 16, gem: 20, ghost: 8, blade: 12 }[skin.fx || skin.id] || 0) * (o.hot ? 3 : 1);
  while (st.n >= 1) {
    st.n -= 1;
    const { x, y, rnd } = o, sp0 = Math.hypot(o.vx, o.vy) || 1, ux = o.vx / sp0, uy = o.vy / sp0, sg = rnd(0, 1) < .5 ? 1 : -1; // u: 가는 쪽, sg: 좌우
    switch (skin.fx || skin.id) {
      case 'comet': o.emit({ x: x + rnd(-2, 2), y: y + rnd(-2, 2), vx: -o.vx * .5, vy: -o.vy * .5, life: rnd(.12, .22), size: rnd(.8, 1.2), color: rgba(o.hi, .9), drag: 3, shape: 'line' }); break; // 속도선
      case 'star': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-18, 18), vy: rnd(-18, 18), life: rnd(.35, .7), size: rnd(.7, 1.5), color: rgba(rnd(0, 1) < .5 ? o.hi : WHITE, 1), drag: 2 }); break;
      case 'cube': o.emit({ x, y, vx: 0, vy: 0, life: .34, size: 3.4, color: rgba(o.lo, .55), drag: 0, shape: 'shard', rot: o.t * 2.6, spin: 2.6 }); break;
      case 'halo': o.ring(x, y); break;
      case 'leaf': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-14, 14), vy: rnd(-6, 10), grav: 28, life: rnd(.5, .9), size: rnd(1.2, 1.9), color: rgba(rnd(0, 1) < .5 ? o.hi : o.lo, .9), drag: 1.6, shape: 'petal', rot: rnd(0, TAU), spin: rnd(-5, 5), sway: 24 }); break; // 흔들리며 떨어지는 잎
      case 'heart': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-10, 10), vy: rnd(-22, -8), grav: -30, life: rnd(.6, 1), size: rnd(1.3, 2), color: rgba(rnd(0, 1) < .5 ? o.hi : o.lo, .95), drag: 1.2, shape: 'heart' }); break; // 떠오르는 작은 하트
      case 'hex': o.emit({ x, y, vx: -uy * sg * 24, vy: ux * sg * 24, life: .55, size: 2.4, color: rgba(o.hi, .6), drag: 1.6, shape: 'hex', rot: o.t * 2, spin: 0 }); break; // 길 양옆으로 벌집 조각이 번져 나간다
      case 'moon': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-8, 8), vy: rnd(-8, 8), life: rnd(.7, 1.3), size: rnd(1.6, 3), color: rgba(o.hi, .38), drag: 1.2 }); break; // 달빛 먼지: 크고 흐리고 느리다
      case 'plus': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-20, 20), vy: rnd(-20, 20), life: rnd(.3, .5), size: rnd(1.4, 2.2), color: rgba(o.hi, 1), drag: 3, shape: 'cross' }); break; // 톡 터지는 십자
      case 'gem': o.emit({ x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: 0, vy: 0, life: rnd(.15, .3), size: rnd(1.2, 2.2), color: rgba(WHITE, 1), drag: 0, shape: 'glint', shrink: false }); break; // 제자리에서 번쩍이는 광택
      case 'ghost': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-6, 6), vy: rnd(-14, -4), life: rnd(.5, .85), size: rnd(3, 5), color: rgba(o.hi, .2), drag: 1.5 }); break; // 크고 투명한 숨결
      case 'blade': o.emit({ x, y, vx: -uy * sg * 420, vy: ux * sg * 420, life: .2, size: 1.1, color: rgba(o.hi, 1), drag: 7, shape: 'line' }); break; // 길을 가로지르는 베기
      case 'bolt': { const a = Math.atan2(o.vy, o.vx) + (rnd(0, 1) < .5 ? 1 : -1) * rnd(1, 2.1), sp = rnd(160, 420); o.emit({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(.08, .2), size: rnd(.8, 1.4), color: rgba(o.hi, 1), drag: 6, shape: 'line' }); break; }
      case 'ember': o.emit({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-25, 25) - o.vx * .06, vy: rnd(-25, 25) - o.vy * .06, life: rnd(.35, .75), size: rnd(.9, 2), color: rgba(rnd(0, 1) < .4 ? o.hi : o.lo, 1), drag: 1.5, grav: -90 }); break;
      case 'prism': o.emit({ x: x + rnd(-2, 2), y: y + rnd(-2, 2), vx: rnd(-30, 30), vy: rnd(-30, 30), life: rnd(.4, .8), size: rnd(.9, 1.7), color: rgba(hue((o.t * .9 + rnd(0, .2)) % 1), 1), drag: 2.4 }); break;
    }
  }
}

// 관통 중 한 겹을 깰 때마다 덧붙는 것. o = { x, y, vx, vy, lo, hi, t, n(이번 관통에서 깬 수), rnd, emit, ring }
export function pierceBurst(skin, o) {
  const { x, y, rnd } = o, dir = Math.atan2(o.vy, o.vx);
  const fan = (count, spread, lo, hiV, mk) => { count = Math.round(count * 1.6); for (let i = 0; i < count; i++) { const a = dir + rnd(-spread, spread), sp = rnd(lo, hiV); o.emit(mk(Math.cos(a) * sp, Math.sin(a) * sp, i)); } };
  switch (skin.fx || skin.id) {
    case 'comet': fan(9, .35, -520, -180, (vx, vy) => ({ x, y, vx, vy, life: rnd(.25, .5), size: rnd(1.2, 2.2), color: rgba(o.hi, 1), drag: 2, shape: 'line' })); break;
    case 'star': fan(8, Math.PI, 160, 380, (vx, vy) => ({ x, y, vx, vy, life: rnd(.4, .8), size: rnd(2, 3.4), color: rgba(rnd(0, 1) < .5 ? o.hi : WHITE, 1), drag: 3, shape: 'shard', spin: rnd(-12, 12), rot: rnd(0, TAU) })); break;
    case 'cube': fan(10, Math.PI, 120, 340, (vx, vy) => ({ x, y, vx, vy, life: rnd(.4, .75), size: rnd(2.4, 4), color: rgba(o.lo, 1), drag: 3.2, shape: 'shard', spin: rnd(-4, 4), rot: rnd(0, TAU), shrink: false })); break;
    case 'halo': o.ring(x, y); if (o.n % 2 === 0) o.ring(x - Math.cos(dir) * 10, y - Math.sin(dir) * 10); break;
    case 'bolt': fan(6, Math.PI, 500, 900, (vx, vy) => ({ x, y, vx, vy, life: rnd(.07, .16), size: rnd(1.4, 2.4), color: rgba(WHITE, 1), drag: 9, shape: 'line' })); break;
    case 'ember': fan(12, 1.2, 80, 300, (vx, vy) => ({ x, y, vx, vy, life: rnd(.4, .9), size: rnd(1.2, 2.6), color: rgba(rnd(0, 1) < .5 ? o.hi : o.lo, 1), drag: 2, grav: -160 })); break;
    case 'prism': fan(10, Math.PI, 140, 360, (vx, vy, i) => ({ x, y, vx, vy, life: rnd(.4, .8), size: rnd(1.3, 2.4), color: rgba(hue(((o.n * .07) + i / 10) % 1), 1), drag: 2.6 })); break;
    case 'leaf': fan(6, Math.PI, 60, 220, (vx, vy) => ({ x, y, vx, vy, grav: 40, life: rnd(.7, 1.3), size: rnd(1.6, 2.6), color: rgba(rnd(0, 1) < .5 ? o.hi : o.lo, .95), drag: 2, shape: 'petal', rot: rnd(0, TAU), spin: rnd(-6, 6), sway: 40 })); break; // 잎이 휘날린다
    case 'heart': fan(5, Math.PI, 60, 200, (vx, vy) => ({ x, y, vx, vy, grav: -90, life: rnd(.7, 1.1), size: rnd(2, 3.2), color: rgba(rnd(0, 1) < .5 ? o.hi : o.lo, 1), drag: 2, shape: 'heart' })); break; // 하트가 떠오른다
    case 'hex': fan(6, Math.PI, 100, 260, (vx, vy) => ({ x, y, vx, vy, life: rnd(.5, .8), size: rnd(2.4, 3.6), color: rgba(rnd(0, 1) < .5 ? o.hi : o.lo, .9), drag: 3, shape: 'hex', rot: rnd(0, TAU), spin: rnd(-3, 3) })); break; // 벌집 조각이 퍼진다
    case 'moon': fan(6, Math.PI, 40, 160, (vx, vy) => ({ x, y, vx, vy, life: rnd(.9, 1.4), size: rnd(3, 5), color: rgba(o.hi, .4), drag: 1.6, shrink: false })); break; // 달빛 먼지가 느리게 번진다
    case 'plus': fan(6, Math.PI, 140, 360, (vx, vy) => ({ x, y, vx, vy, life: rnd(.35, .6), size: rnd(2, 3.2), color: rgba(o.hi, 1), drag: 3.4, shape: 'cross' })); break; // 십자가 튄다
    case 'gem': fan(7, Math.PI, 40, 260, (vx, vy) => ({ x, y, vx, vy, life: rnd(.25, .5), size: rnd(1.8, 3.2), color: rgba(WHITE, 1), drag: 4, shape: 'glint', shrink: false })); break; // 광택이 번쩍인다
    case 'ghost': fan(5, Math.PI, 30, 140, (vx, vy) => ({ x, y, vx, vy, grav: -50, life: rnd(.7, 1.2), size: rnd(4, 6.5), color: rgba(o.hi, .22), drag: 1.8, shrink: false })); break; // 투명한 숨결이 올라간다
    case 'blade': for (let i = 0; i < 9; i++) { const a = dir + (i % 2 ? 1 : -1) * Math.PI / 2 + rnd(-.5, .5), sp = rnd(500, 900); o.emit({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(.15, .3), size: rnd(1.6, 2.6), color: rgba(rnd(0, 1) < .5 ? o.hi : WHITE, 1), drag: 7, shape: 'line' }); } break; // 길을 가로지르는 베기
    default: fan(6, Math.PI, 140, 360, (vx, vy) => ({ x, y, vx, vy, life: rnd(.3, .6), size: rnd(1.2, 2.2), color: rgba(o.hi, 1), drag: 3 })); break;
  }
}

// ── 벽을 빠져나갈 때의 빛과 관통의 기운 ─────────────────────────────
// 모두 빛처럼 겹쳐 그린다(굵고 옅은 겹 위에 가는 밝은 겹). 갑자기 나타나거나 깜박이지 않고, 부풀며 스르르 사라진다.
const MARK_LIFE = { core: .8, comet: .9, star: 1.05, cube: 1.05, halo: 1.2, bolt: .7, ember: 1, prism: 1.1 }; // 잔상이 눈에 남도록 길게(2026-11-12)
// o = { x, y, vx, vy, lo, hi, n, scale } → 자국 하나. 공이 가던 쪽으로 조금 밀려가다 멎는다.
export function pierceMark(skin, o) {
  return { id: skin.id, x: o.x, y: o.y, vx: o.vx * .22, vy: o.vy * .22, dir: Math.atan2(o.vy, o.vx), n: o.n || 0, lo: o.lo, hi: o.hi, age: 0, scale: o.scale || 1, life: MARK_LIFE[skin.id] || .45, seed: (o.n || 0) * 7.3 + o.x * .13 };
}
function glow(ctx, col, al, wd) { // 지금 길을 빛나는 선으로
  ctx.strokeStyle = rgba(col, .22 * al); ctx.lineWidth = wd * 3.4; ctx.stroke();
  ctx.strokeStyle = rgba(col, .9 * al); ctx.lineWidth = wd; ctx.stroke();
}
const BOLT = [[.3, -1], [-.6, .14], [-.06, .14], [-.34, 1], [.6, -.22], [.08, -.22]];
// 스킨의 문양(닫힌 도형)을 원점에 반지름 R로 놓는다. 별·큐브처럼 모든 스킨이 제 모양의 문양을 가진다.
function emblem(ctx, id, R) {
  ctx.beginPath();
  switch (id) {
    case 'star': for (let i = 0; i < 10; i++) { const q = i % 2 ? R * .45 : R, b = i * TAU / 10 - Math.PI / 2; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(b) * q, Math.sin(b) * q); } break;
    case 'cube': ctx.rect(-R * .8, -R * .8, R * 1.6, R * 1.6); return;
    case 'comet': [[1.8, 0], [.16, .16], [0, .55], [-.16, .16], [-1.8, 0], [-.16, -.16], [0, -.55], [.16, -.16]].forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * R, py * R)); break; // 가로로 긴 네 갈래 별빛(앞이 +x). 불꽃 물방울과 달라 보이게(2026-11-16)
    case 'bolt': BOLT.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px * R, py * R)); break;
    case 'ember': // 불꽃(위가 뾰족)
      ctx.moveTo(0, -R * 1.25); ctx.bezierCurveTo(R * .15, -R * .55, R * .95, -R * .1, R * .62, R * .55); ctx.bezierCurveTo(R * .45, R * .95, -R * .45, R * .95, -R * .62, R * .55);
      ctx.bezierCurveTo(-R * .95, -R * .1, -R * .3, -R * .35, 0, -R * 1.25); return;
    case 'prism': for (let i = 0; i < 3; i++) { const b = i * TAU / 3 - Math.PI / 2; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(b) * R, Math.sin(b) * R); } break;
    case 'leaf': ctx.moveTo(R * 1.2, 0); ctx.quadraticCurveTo(0, R * .95, -R * 1.2, 0); ctx.quadraticCurveTo(0, -R * .95, R * 1.2, 0); return; // 앞이 +x
    case 'heart': ctx.moveTo(0, R * .95); ctx.bezierCurveTo(-R * 1.5, -R * .1, -R * .7, -R * 1.2, 0, -R * .42); ctx.bezierCurveTo(R * .7, -R * 1.2, R * 1.5, -R * .1, 0, R * .95); return;
    case 'hex': for (let i = 0; i < 6; i++) { const b = i * TAU / 6; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(b) * R, Math.sin(b) * R); } break;
    case 'moon': ctx.arc(0, 0, R, 1, TAU - 1); ctx.quadraticCurveTo(-R * .35, 0, R * Math.cos(1), R * Math.sin(1)); return; // 초승달(오른쪽이 파임)
    case 'plus': { const q = R * .36; [[q, -R], [q, -q], [R, -q], [R, q], [q, q], [q, R], [-q, R], [-q, q], [-R, q], [-R, -q], [-q, -q], [-q, -R]].forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py)); break; }
    case 'gem': [[-R * .5, -R * .75], [R * .5, -R * .75], [R * .95, -R * .2], [0, R * 1.2], [-R * .95, -R * .2]].forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py)); break;
    case 'ghost': ctx.moveTo(-R * .85, R); ctx.lineTo(-R * .85, -R * .15); ctx.arc(0, -R * .15, R * .85, Math.PI, 0); ctx.lineTo(R * .85, R); ctx.lineTo(R * .42, R * .62); ctx.lineTo(0, R); ctx.lineTo(-R * .42, R * .62); break;
    case 'blade': for (let i = 0; i < 8; i++) { const q = i % 2 ? R * .34 : R * 1.25, b = i * TAU / 8 + (i % 2 ? .28 : 0); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(b) * q, Math.sin(b) * q); } break; // 네 날 표창
    default: ctx.arc(0, 0, R * .9, 0, TAU); return;
  }
  ctx.closePath();
}
// 문양 하나를 (x, y)에 각도 a로 빛나게 그린다. 프리즘은 변마다 색이 다르고, 고리는 틈이 난 고리다.
function stamp(ctx, id, x, y, R, a, lo, hi, al, wd, tint = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  if (id === 'prism') {
    for (let i = 0; i < 3; i++) { const b0 = i * TAU / 3 - Math.PI / 2, b1 = b0 + TAU / 3; ctx.beginPath(); ctx.moveTo(Math.cos(b0) * R, Math.sin(b0) * R); ctx.lineTo(Math.cos(b1) * R, Math.sin(b1) * R); glow(ctx, hue((i / 3 + tint) % 1), al, wd); }
  } else if (id === 'halo') {
    ctx.beginPath(); ctx.arc(0, 0, R * .9, .35, TAU - .35); glow(ctx, hi, al, wd);
    ctx.beginPath(); ctx.arc(0, 0, R * .62, Math.PI + .5, Math.PI - .5 + TAU); glow(ctx, hi, al * .7, wd * .8);
  } else {
    emblem(ctx, id, R); ctx.fillStyle = rgba(lo, .1 * al); ctx.fill(); glow(ctx, hi, al, wd);
  }
  ctx.restore();
}
// 문양이 놓이는 각도: 별·큐브·프리즘·고리는 돌고, 혜성·번개는 가던 쪽을 향하고, 불꽃은 서서 일렁인다.
function markAngle(id, dir, seed, turn) {
  switch (id) {
    case 'comet': case 'leaf': return dir;
    case 'bolt': return dir + Math.PI / 2 + turn * .25;
    case 'ember': case 'heart': case 'ghost': case 'gem': return Math.sin(seed + turn * 4) * .18;
    case 'moon': return seed + turn * .4;
    case 'blade': return seed + turn * 3;
    default: return seed + turn;
  }
}
export function drawMarks(ctx, marks, unit, alpha = 1) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
  for (const m of marks) {
    const u = unit * m.scale, q = Math.min(1, m.age / m.life), e = 1 - Math.pow(1 - q, 4); // 빨리 퍼진 뒤 그 자리에 머물며 옅어진다
    const al = Math.min(1, m.age / .04) * Math.pow(1 - q, 1.25) * alpha, wd = u * .22 * (1 - q * .5);
    const k = (1 - Math.exp(-5 * m.age)) / 5, x = m.x + m.vx * k, y = m.y + m.vy * k;
    // 큰 문양 하나와 반대로 도는 작은 문양 하나
    for (const [f, sp] of [[1, .9], [.6, -1.2]]) stamp(ctx, m.id, x, y, u * (1.4 + 10 * e) * f, markAngle(m.id, m.dir, m.seed, q * sp), m.lo, m.hi, al * (f === 1 ? 1 : .7), wd, m.n * .05 + q * .3);
  }
  ctx.restore();
}
// 관통하는 동안 공을 두르는 기운: 공 둘레를 도는 작은 문양 넷과 느리게 도는 큰 문양 테. o = { x, y, r, ang, t, lo, hi, al }
export function drawAura(ctx, skin, o) {
  const { x, y, r, t, lo, hi, al } = o, a = o.ang || 0, wd = r * .2, id = skin.id;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
  stamp(ctx, id, x, y, r * 3.6, markAngle(id, a, 0, t * 1.4), lo, hi, al * .7, wd, t * .2);
  for (let i = 0; i < 4; i++) {
    const b = t * 4 + i * TAU / 4, px = x + Math.cos(b) * r * 3, py = y + Math.sin(b) * r * 3;
    stamp(ctx, id, px, py, r * .8, id === 'comet' ? b + Math.PI / 2 : markAngle(id, a, i, -t * 3), lo, hi, al, wd * .8, i / 4 + t * .2);
  }
  ctx.restore();
}
