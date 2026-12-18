// 홈 화면 시범 판을 두는 봇: 한 수 앞의 안전과 두 턴 뒤 위험도를 본다
import { ACTIONS, DodgeSim } from './sim.js';

function cloneSim(sim) {
  const t = new DodgeSim(sim.width, sim.height, () => 0.999);
  t.playerX = sim.playerX; t.playerY = sim.playerY; t.turn = sim.turn; t.over = false;
  t.obstacles = sim.obstacles.map((o) => ({ ...o }));
  t.smash = sim.smash || 0;
  t.freeze = sim.freeze || 0; // 얼음이면 큐브가 안 움직인다(방패는 일부러 빼서 조심스럽게 둔다)
  t.tuning = { ...t.tuning, items: false };
  return t;
}

function danger(sim, x, y) {
  let d = 0;
  for (const o of sim.obstacles) {
    for (let k = 1; k <= 2; k += 1) {
      const dist = Math.abs(o.x + o.dx * k - x) + Math.abs(o.y + o.dy * k - y);
      if (dist === 0) d += k === 1 ? 50 : 6;
      else if (dist === 1) d += k === 1 ? 2 : 1;
    }
  }
  return d;
}

// 이번 수 뒤에도 살 길이 남는 수들(2026-11-27 Jinwoo "자동조종이 아이템 먹어도 안 죽는데 안 가는 경우도 있더라"):
// 예전엔 두 턴 안에 큐브가 지나갈 칸이면 모두 버리고, 그러면 아이템을 잊고 가운데로만 갔다.
// 이제는 지금 큐브만으로 끝까지 살 수 있는지(survival)로 고른다. 그런 수가 없으면 가장 오래 버티는 수들
function safeMoves(sim) {
  const list = [];
  for (const action of Object.keys(ACTIONS)) {
    const t = cloneSim(sim);
    t.step(action);
    if (t.over) continue;
    list.push({ action, t, live: sim.smash > 0 || sim.freeze > 0 ? Infinity : t.survival() });
  }
  const top = Math.max(-1, ...list.map((m) => m.live));
  return list.filter((m) => m.live === top);
}

export function botAction(sim, rng = Math.random) {
  let best = null;
  let bestScore = -Infinity;
  const cx = (sim.width - 1) / 2;
  const cy = (sim.height - 1) / 2;
  for (const { action, t } of safeMoves(sim)) {
    const score = -danger(t, t.playerX, t.playerY) - 0.25 * (Math.abs(t.playerX - cx) + Math.abs(t.playerY - cy)) + rng() * 1.2;
    if (score > bestScore) { bestScore = score; best = action; }
  }
  return best || 'up';
}

// 시범 판·자동 조종: 살 길이 남는 수 중에서 보석에 가장 가까워지는 수, 무적이면 가까운 큐브를 들이받는다.
// 회오리·톱날·분신·도미노·황금은 저절로 돌아가므로 따로 몰지 않고 피하기와 보석 줍기를 이어간다
// (분신·톱날은 부딪힘을 막아 주지 않아서 무적일 때처럼 큐브로 다가가면 안 된다)
export function itemBotAction(sim, rng = Math.random) {
  let target = null;
  if (sim.smash > 0 && sim.obstacles.length) {
    let nd = Infinity;
    for (const o of sim.obstacles) {
      const d = Math.abs(o.x + o.dx - sim.playerX) + Math.abs(o.y + o.dy - sim.playerY);
      if (d < nd) { nd = d; target = { x: o.x + o.dx, y: o.y + o.dy }; }
    }
  } else if (sim.item) {
    target = sim.item;
  }
  if (target) {
    let best = null;
    let bestScore = -Infinity;
    for (const { action, t } of safeMoves(sim)) {
      // 거리가 같으면 덜 붐비는 칸으로
      const score = -(Math.abs(t.playerX - target.x) + Math.abs(t.playerY - target.y)) - 0.02 * danger(t, t.playerX, t.playerY) + rng() * 0.4;
      if (score > bestScore) { bestScore = score; best = action; }
    }
    if (best) return best;
  }
  return botAction(sim, rng);
}
