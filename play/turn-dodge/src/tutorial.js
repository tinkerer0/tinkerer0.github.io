// 첫 판 안내(app_game_polish.md 12절): 판 위에서 보여 주고 한 줄 설명을 곁들이며, 한 번 해 보면 다음으로 넘어간다.
// ① 조작: 손가락이 화면 여러 곳(판 밖 포함)에서 쓸고, 같은 순간 내 큐브 그림자가 그 방향 칸으로 미끄러진다
//    + "아무 곳이나 스와이프"(2026-11-27 Jinwoo: 큐브 위 손가락은 아무 데나 쓸어도 된다는 게 안 느껴짐)
// ?tut=A  단계 시범: ① + 네 방향 화살표 → ② 가까운 큐브가 표시된 칸으로 오는 길 → ③ 아이템을 가리킴
// ?tut=B  가볍게: ① → 첫 수 뒤 모든 큐브의 다음 칸이 한 번 깜빡임 → ③ 아이템을 가리킴
// ?tut=now 예전 글 카드(비교용)
// 첫 수는 반드시 살게(내 옆 칸으로 오는 큐브를 빼고 시작), 아이템은 두 번째 수 뒤 바로 나온다.
// 첫 아이템을 쓰거나 판이 끝나면 끝(다음 판부터 안 뜸). 도움말(설정 → 하는 법)에서 글로 다시 볼 수 있다.
const SVG = 'http://www.w3.org/2000/svg';
// 손가락: 닫힌 흰 도형 + 어두운 테두리(게임 큐브와 같은 흰 재질)
const FINGER = '<svg viewBox="0 0 48 60" width="46" height="58"><path d="M17 4.5c0-2.5 2-4.5 4.5-4.5S26 2 26 4.5V25l2-.6c2.2-.6 4.3.5 5 2.4l.3.9 1.3-.4c2.2-.6 4.4.6 5 2.6l.2.8.8-.2c2.3-.5 4.4 1 4.7 3.3l.6 5.6c.6 6.2-1.3 11.4-5.3 15.4l-1.4 1.4c-1 1-2.4 1.6-3.8 1.6H20.6c-1.7 0-3.3-.8-4.3-2.2L4.4 40.4c-1.5-2-1.2-4.8.7-6.4 1.8-1.5 4.4-1.4 6.1.2L17 39.6V4.5z" fill="#fff" stroke="#1d1d21" stroke-width="2.4" stroke-linejoin="round"/></svg>';

export function tutorialVariant() {
  const v = new URLSearchParams(globalThis.location?.search || '').get('tut');
  return v === 'B' || v === 'now' || v === 'A' ? v : 'A';
}

// 첫 수가 반드시 살도록: 내 칸이나 옆 네 칸으로 다음 턴에 들어오는 큐브를 뺀다
export function makeFirstMoveSafe(sim) {
  const px = sim.playerX, py = sim.playerY;
  const near = new Set([`${px},${py}`, `${px + 1},${py}`, `${px - 1},${py}`, `${px},${py + 1}`, `${px},${py - 1}`]);
  sim.obstacles = sim.obstacles.filter((o) => !near.has(`${o.x + o.dx},${o.y + o.dy}`));
}

export class Tutorial {
  constructor({ board, scoreEl, reducedMotion = false, onDone, t = (k) => k }) {
    this.board = board; this.scoreEl = scoreEl; this.reduced = reducedMotion; this.onDone = onDone; this.t = t;
    this.variant = tutorialVariant();
    this.layer = document.createElement('div');
    this.layer.className = 'tut-layer'; this.layer.setAttribute('aria-hidden', 'true'); this.layer.hidden = true;
    this.layer.innerHTML = `<svg class="tut-lines" xmlns="${SVG}"><defs><marker id="tut-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="#ff5a4a"/></marker></defs><path class="tut-path" marker-end="url(#tut-head)"/></svg>`
      + '<i class="tut-arrow" data-d="r"></i><i class="tut-arrow" data-d="l"></i><i class="tut-arrow" data-d="u"></i><i class="tut-arrow" data-d="d"></i>'
      + '<i class="tut-ring tut-from"></i><i class="tut-ring tut-to"></i><i class="tut-ring tut-item"></i>'
      + '<i class="tut-ghost"></i><i class="tut-trail"></i>'
      + `<div class="tut-finger">${FINGER}</div><div class="tut-point">${FINGER}</div><div class="tut-cap"></div>`;
    document.body.appendChild(this.layer);
    this.q = (s) => this.layer.querySelector(s);
    this.active = false; this.step = 0; this.raf = 0; this.flash = []; this.blinkUntil = 0; this.capKey = null;
    this.tick = this.tick.bind(this);
  }

  start(sim) {
    if (this.variant === 'now') return;
    this.sim = sim; this.active = true; this.step = 0; this.t0 = performance.now(); this.capKey = null; this.blinkUntil = 0;
    makeFirstMoveSafe(sim);
    sim.nextItemTurn = 2;
    this.layer.hidden = false; this.layer.dataset.step = '0';
    cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.tick);
  }

  stop(done = true) {
    if (!this.active) return;
    this.active = false; this.layer.hidden = true;
    cancelAnimationFrame(this.raf);
    for (const el of this.flash) el.remove();
    this.flash = [];
    if (done) this.onDone?.();
  }

  // 한 수 둔 뒤(main.js performAction에서)
  afterStep(result) {
    if (!this.active) return;
    if (result.collided) { this.stop(); return; }
    if (result.picked) {
      this.pulseScore();
      this.stop();
      return;
    }
    if (this.step === 0) {
      this.burst(this.sim.playerX, this.sim.playerY, 'ok');
      this.step = this.variant === 'A' ? 1 : 2;
      if (this.variant === 'B') this.blinkMarks();
    } else if (this.step === 1) this.step = 2;
    this.layer.dataset.step = String(this.step);
    this.t0 = performance.now();
  }

  // 화면 좌표(px): 바닥 칸 가운데(h=0) 또는 큐브 가운데(h=0.32)
  at(x, y, h = 0) { const b = this.board; return b.screenOf(b.wx(x), h, b.wz(y)); }
  tilePx(x, y) { const a = this.at(x, y), c = this.at(x + 1, y); return Math.hypot(c.x - a.x, c.y - a.y) || 30; }
  // 자리는 left/top으로(맥박·퍼짐 애니메이션의 scale이 자리까지 늘이지 않게), size가 있으면 그 가운데가 p
  place(el, p, size = 0) {
    el.style.left = (p.x - size / 2) + 'px'; el.style.top = (p.y - size / 2) + 'px';
    if (size) { el.style.width = size + 'px'; el.style.height = size + 'px'; }
  }

  // 위험 단계에서 보여 줄 큐브: 다음 칸이 내 옆(또는 가까운) 큐브 중 가장 가까운 것
  threat() {
    const s = this.sim; let best = null, bd = 1e9;
    for (const o of s.obstacles) {
      const tx = o.x + o.dx, ty = o.y + o.dy;
      if (!s.inBounds(tx, ty)) continue;
      const d = Math.max(Math.abs(tx - s.playerX), Math.abs(ty - s.playerY)) * 10 + Math.max(Math.abs(o.x - s.playerX), Math.abs(o.y - s.playerY));
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  tick(now) {
    if (!this.active) return;
    this.raf = requestAnimationFrame(this.tick);
    const s = this.sim, step = this.step, px = s.playerX, py = s.playerY, tile = this.tilePx(px, py);
    const hero = this.at(px, py, 0.32);
    // ① 손가락: 화면 여러 곳에서 한 방향으로 쓸고(1.5초마다 자리·방향이 바뀜), 같은 순간 내 큐브 그림자가 그 방향 칸으로
    const finger = this.q('.tut-finger'), trail = this.q('.tut-trail'), ghost = this.q('.tut-ghost');
    finger.style.display = trail.style.display = ghost.style.display = step === 0 ? '' : 'none';
    for (const a of this.layer.querySelectorAll('.tut-arrow')) a.style.display = step === 0 && this.variant === 'A' ? '' : 'none';
    if (step === 0) {
      const W = innerWidth, cyc = Math.max(0, now - this.t0) / 1500, n = Math.floor(cyc) % 4, f = cyc % 1;
      // 오른쪽(판 아래쪽) → 위(판 오른쪽) → 왼쪽(판 위쪽) → 아래(판 왼쪽): 판 위 칸 기준이라 아래 설명 줄·광고와 안 겹치고,
      // 처음 내 큐브 자리(가운데)와도 떨어져 있다(2026-11-28 폰 녹화에서 화면 비율 자리가 설명 줄·배너에 겹침)
      const spot = [[1.5, 10.5, 1, 0], [7.4, 8.5, 0, -1], [6.2, 1.6, -1, 0], [0.9, 3.2, 0, 1]][n];
      const k = this.reduced ? 0.6 : Math.min(1, Math.max(0, (f - 0.12) / 0.45)), ease = k * k * (3 - 2 * k);
      const len = Math.min(110, W * 0.28), sp = this.at(spot[0], spot[1], 0.32), sx = sp.x, sy = sp.y;
      const fx = sx + spot[2] * len * ease, fy = sy + spot[3] * len * ease;
      const alpha = f < 0.08 ? f / 0.08 : f > 0.78 ? Math.max(0, (1 - f) / 0.22) : 1;
      finger.style.opacity = String(alpha);
      this.place(finger, { x: fx - 20, y: fy - 2 });
      // 손끝이 지나간 자국
      const tl = len * ease;
      trail.style.opacity = String(alpha * 0.8);
      trail.style.width = tl + 'px';
      trail.style.left = sx + 'px'; trail.style.top = (sy - 5) + 'px';
      trail.style.transform = `rotate(${Math.atan2(spot[3], spot[2])}rad)`;
      // 내 큐브 그림자: 손가락과 같은 때 같은 방향으로 한 칸
      const nb = this.at(px + spot[2], py + spot[3], 0.32), gs = tile * 0.78;
      ghost.style.opacity = String(ease > 0.02 ? alpha * 0.7 : 0);
      this.place(ghost, { x: hero.x + (nb.x - hero.x) * ease, y: hero.y + (nb.y - hero.y) * ease }, gs);
      if (this.variant === 'A') {
        for (const a of this.layer.querySelectorAll('.tut-arrow')) {
          const d = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] }[a.dataset.d];
          this.place(a, this.at(px + d[0], py + d[1], 0)); a.style.setProperty('--sz', Math.round(tile * 0.42) + 'px');
          a.classList.toggle('on', d[0] === spot[2] && d[1] === spot[3] && ease > 0.05);
        }
      }
    }
    this.caption(step === 0 ? 'tutSwipe' : step === 1 || now < this.blinkUntil ? 'tutorialMark' : s.item && !s.over ? 'tutItem' : '');
    // ② 위험(A만): 가까운 큐브 → 그 큐브가 올 칸(붉은 테)
    const from = this.q('.tut-from'), to = this.q('.tut-to'), path = this.q('.tut-path');
    const o = step === 1 ? this.threat() : null;
    from.style.display = to.style.display = path.style.display = o ? '' : 'none';
    if (o) {
      const a = this.at(o.x, o.y, 0.32), b = this.at(o.x + o.dx, o.y + o.dy, 0);
      this.place(from, a, tile * 1.15); this.place(to, b, tile * 1.15);
      const m = Math.max(0, now - this.t0) % 1400 / 1400, len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, r = tile * 0.5;
      path.setAttribute('d', `M${a.x + ux * r} ${a.y + uy * r}L${b.x - ux * r * 0.9} ${b.y - uy * r * 0.9}`);
      path.style.opacity = String(0.55 + 0.45 * Math.sin(m * Math.PI * 2));
    }
    // ③ 아이템: 위에서 손가락이 콕콕 가리키고 둘레가 맥박친다
    const ring = this.q('.tut-item'), point = this.q('.tut-point');
    const it = step === 2 && s.item && !s.over ? s.item : null;
    ring.style.display = point.style.display = it ? '' : 'none';
    if (it) {
      const p = this.at(it.x, it.y, 0.32);
      this.place(ring, this.at(it.x, it.y, 0), tile * 1.3);
      const bob = this.reduced ? 0 : Math.abs(Math.sin(now / 260)) * 10;
      point.style.transform = `translate(${p.x}px, ${p.y - tile * 0.55 - bob}px) translate(-30%, -100%) rotate(180deg)`;
    }
  }

  // 아래 한 줄 설명(바뀔 때만 고침)
  caption(key) {
    if (key === this.capKey) return;
    this.capKey = key;
    const el = this.q('.tut-cap');
    el.textContent = key ? this.t(key) : '';
    el.classList.toggle('on', Boolean(key));
  }

  // 첫 수 성공: 내 큐브에서 청록 고리가 퍼짐
  burst(x, y, cls) {
    const p = this.at(x, y, 0), el = document.createElement('i');
    el.className = 'tut-burst ' + cls; this.place(el, p, this.tilePx(x, y) * 1.1);
    this.layer.appendChild(el); this.flash.push(el);
    setTimeout(() => { el.remove(); this.flash = this.flash.filter((e) => e !== el); }, 700);
  }

  // B: 모든 큐브의 다음 칸이 한 번 붉게 깜빡임
  blinkMarks() {
    this.blinkUntil = performance.now() + 1900;
    for (const o of this.sim.obstacles) {
      const tx = o.x + o.dx, ty = o.y + o.dy;
      if (!this.sim.inBounds(tx, ty)) continue;
      const el = document.createElement('i');
      el.className = 'tut-blink'; this.place(el, this.at(tx, ty, 0), this.tilePx(tx, ty) * 1.05);
      this.layer.appendChild(el); this.flash.push(el);
      setTimeout(() => { el.remove(); this.flash = this.flash.filter((e) => e !== el); }, 1700);
    }
  }

  pulseScore() {
    if (!this.scoreEl?.animate || this.reduced) return;
    this.scoreEl.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)', color: '#4fdcc0' }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out', delay: 250 });
  }
}
