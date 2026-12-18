// Motion Lab 그림 도구: 이징·스프링·입자·빛 번짐(bloom)·배경 질감.
// 모든 좌표는 stage 좌표(CSS px, 세로 폰 화면). 무작위는 반드시 S.rand()를 넘겨받아 씀(정지 화면 재현용).

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const TAU = Math.PI * 2;

export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outQuint: (t) => 1 - Math.pow(1 - t, 5),
  inCubic: (t) => t * t * t,
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

// 감쇠 스프링(반암시적 오일러). k=강성, c=감쇠
export class Spring {
  constructor(x = 0, k = 220, c = 14) { this.x = x; this.v = 0; this.target = x; this.k = k; this.c = c; }
  step(dt) {
    const a = this.k * (this.target - this.x) - this.c * this.v;
    this.v += a * dt; this.x += this.v * dt;
    return this.x;
  }
  kick(v) { this.v += v; }
}

// 색: hsl 문자열, 16진수 섞기
export const hsl = (h, s, l, a = 1) => `hsla(${((h % 360) + 360) % 360},${s}%,${l}%,${a})`;
export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(hexA, hexB, t, a = 1) {
  const A = hexToRgb(hexA), B = hexToRgb(hexB);
  return `rgba(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))},${a})`;
}

// 입자 묶음. emit({x,y,vx,vy,life,size,color,drag,grav,shrink})
export class Particles {
  constructor(max = 700) { this.p = []; this.max = max; }
  emit(o) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push({
      x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, life: o.life || 1, age: 0,
      size: o.size || 2, color: o.color || '#fff', drag: o.drag ?? 1.5, grav: o.grav || 0,
      shrink: o.shrink ?? true, spin: o.spin || 0, rot: o.rot || 0, shape: o.shape || 'dot', sway: o.sway || 0,
    });
  }
  update(dt) {
    for (const q of this.p) {
      q.age += dt;
      const d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vy = q.vy * d + q.grav * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.spin * dt;
      if (q.sway) q.x += Math.sin(q.age * 7 + q.rot) * q.sway * dt; // 잎: 좌우로 흔들리며 떨어진다
    }
    if (this.p.length && this.p.some((q) => q.age >= q.life)) this.p = this.p.filter((q) => q.age < q.life);
  }
  draw(ctx, { additive = false, alpha = 1, sizeMul = 1 } = {}) {
    ctx.save();
    if (additive) ctx.globalCompositeOperation = 'lighter';
    for (const q of this.p) {
      const k = 1 - q.age / q.life;
      ctx.globalAlpha = alpha * Math.min(1, k * 1.6);
      ctx.fillStyle = q.color;
      const r = q.size * sizeMul * (q.shrink ? 0.35 + 0.65 * k : 1);
      if (q.shape === 'dot') { ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); }
      else if (q.shape === 'petal') { ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 1.8, r * .8, q.rot, 0, TAU); ctx.fill(); }
      else if (q.shape === 'heart') { ctx.beginPath(); ctx.moveTo(q.x, q.y + r * .9); ctx.bezierCurveTo(q.x - r * 1.4, q.y - r * .1, q.x - r * .7, q.y - r * 1.1, q.x, q.y - r * .4); ctx.bezierCurveTo(q.x + r * .7, q.y - r * 1.1, q.x + r * 1.4, q.y - r * .1, q.x, q.y + r * .9); ctx.fill(); }
      else if (q.shape === 'hex') { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = q.rot + i * Math.PI / 3; ctx[i ? 'lineTo' : 'moveTo'](q.x + Math.cos(a) * r * 1.2, q.y + Math.sin(a) * r * 1.2); } ctx.closePath(); ctx.fill(); }
      else if (q.shape === 'cross') { ctx.strokeStyle = q.color; ctx.lineWidth = r * .7; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(q.x - r * 1.3, q.y); ctx.lineTo(q.x + r * 1.3, q.y); ctx.moveTo(q.x, q.y - r * 1.3); ctx.lineTo(q.x, q.y + r * 1.3); ctx.stroke(); }
      else if (q.shape === 'glint') { const R = r * 2.2; ctx.beginPath(); ctx.moveTo(q.x, q.y - R); ctx.quadraticCurveTo(q.x, q.y, q.x + R, q.y); ctx.quadraticCurveTo(q.x, q.y, q.x, q.y + R); ctx.quadraticCurveTo(q.x, q.y, q.x - R, q.y); ctx.quadraticCurveTo(q.x, q.y, q.x, q.y - R); ctx.fill(); }
      else if (q.shape === 'line') {
        ctx.strokeStyle = q.color; ctx.lineWidth = r; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); ctx.stroke();
      } else { // 'shard' 삼각 조각
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
        ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(-r * 0.8, r * 0.7); ctx.lineTo(-r * 0.6, -r * 0.9); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }
}

// 빛 번짐: 작은 캔버스 두 장에 빛나는 것만 그려 크게 늘려 더함(ctx.filter 없이 동작 — 사파리 포함).
// 쓰는 법: const g = bloom.begin(); g에 빛나는 모양 그리기 …; bloom.end(S.ctx)
export class Bloom {
  constructor(S, { scale = 0.25, strength = 0.9, wide = 0.7 } = {}) {
    this.S = S; this.scale = scale; this.strength = strength; this.wide = wide;
    this.a = document.createElement('canvas'); this.b = document.createElement('canvas'); this.c = document.createElement('canvas');
    this.w = 0; this.h = 0;
  }
  _fit() {
    const { w, h } = this.S;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.a.width = Math.max(1, Math.round(w * this.scale)); this.a.height = Math.max(1, Math.round(h * this.scale));
    this.b.width = Math.max(1, Math.round(this.a.width / 3)); this.b.height = Math.max(1, Math.round(this.a.height / 3));
    this.c.width = Math.max(1, Math.round(this.b.width / 3)); this.c.height = Math.max(1, Math.round(this.b.height / 3));
    this.ca = this.a.getContext('2d'); this.cb = this.b.getContext('2d'); this.cc = this.c.getContext('2d');
  }
  begin() {
    this._fit();
    const g = this.ca;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.clearRect(0, 0, this.a.width, this.a.height);
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.globalCompositeOperation = 'lighter';
    return g;
  }
  end(ctx) {
    const { w, h } = this.S;
    for (const [src, dst, cx] of [[this.a, this.b, this.cb], [this.b, this.c, this.cc]]) {
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, dst.width, dst.height);
      cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      cx.drawImage(src, 0, 0, dst.width, dst.height);
    }
    // 넓은 번짐 둘(b, c)을 작은 캔버스 a에 먼저 더하고 화면에는 한 번만 늘려 올린다.
    // 전에는 화면 크기로 세 번 더해 칠했다(2026-11-14 발열 줄이기, 보이는 모양은 거의 같다).
    const ga = this.ca;
    ga.setTransform(1, 0, 0, 1, 0, 0); ga.globalCompositeOperation = 'lighter';
    ga.imageSmoothingEnabled = true; ga.imageSmoothingQuality = 'high';
    ga.globalAlpha = 0.8 / 0.85; ga.drawImage(this.b, 0, 0, this.a.width, this.a.height);
    ga.globalAlpha = Math.min(1, this.wide / 0.85); ga.drawImage(this.c, 0, 0, this.a.width, this.a.height);
    ga.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = this.strength * 0.85; ctx.drawImage(this.a, 0, 0, w, h);
    ctx.restore();
  }
}

// 가장자리를 어둡게
export function vignette(ctx, w, h, strength = 0.55, rgb = '0,0,0') {
  const g = ctx.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.62);
  g.addColorStop(0, `rgba(${rgb},0)`);
  g.addColorStop(1, `rgba(${rgb},${strength})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

// 필름 입자 질감(아주 옅게). rand는 S.rand
export class Grain {
  constructor(rand, { size = 160, alpha = 0.045 } = {}) {
    this.alpha = alpha;
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = size;
    const g = this.cv.getContext('2d');
    const img = g.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rand() * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.pattern = null;
  }
  draw(ctx, w, h, t) {
    if (!this.pattern) this.pattern = ctx.createPattern(this.cv, 'repeat');
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.globalCompositeOperation = 'overlay';
    const ox = Math.floor((t * 977) % 160), oy = Math.floor((t * 613) % 160);
    ctx.translate(-ox, -oy);
    ctx.fillStyle = this.pattern; ctx.fillRect(0, 0, w + 160, h + 160);
    ctx.restore();
  }
}

// 세로 그라데이션 배경
export function gradientBg(ctx, w, h, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
