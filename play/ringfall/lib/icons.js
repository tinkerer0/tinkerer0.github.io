// 글자 대신 쓰는 작은 그림 단추. 모두 (x, y)를 가운데로 크기 z 안에 그린다.
const TAU = Math.PI * 2;
const line = (ctx, color, wd) => { ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };

export function play(ctx, x, y, z, color) { // 세모
  line(ctx, color, z * .12);
  ctx.beginPath(); ctx.moveTo(x - z * .3, y - z * .42); ctx.lineTo(x + z * .46, y); ctx.lineTo(x - z * .3, y + z * .42); ctx.closePath(); ctx.fill(); ctx.stroke();
}
export function palette(ctx, x, y, z, color) { // 물감판: 다른 단추와 같은 한 색 선
  line(ctx, color, z * .1);
  const R = z * .46, hx = x + z * .2, hy = y + z * .2, hr = z * .13; // 오른쪽 아래의 엄지 구멍
  ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.stroke();
  for (const a of [Math.PI * 1.08, Math.PI * 1.42, Math.PI * 1.76]) { ctx.beginPath(); ctx.arc(x + Math.cos(a) * R * .56, y + Math.sin(a) * R * .56, z * .065, 0, TAU); ctx.fill(); }
}
export function home(ctx, x, y, z, color) { // 집
  line(ctx, color, z * .1);
  ctx.beginPath(); ctx.moveTo(x - z * .48, y - z * .02); ctx.lineTo(x, y - z * .46); ctx.lineTo(x + z * .48, y - z * .02); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - z * .34, y - z * .08); ctx.lineTo(x - z * .34, y + z * .42); ctx.lineTo(x + z * .34, y + z * .42); ctx.lineTo(x + z * .34, y - z * .08); ctx.stroke();
}
export function retry(ctx, x, y, z, color) { // 되돌이 화살
  line(ctx, color, z * .11);
  const r = z * .38, a0 = -Math.PI * .05, a1 = Math.PI * 1.55, hx = x + Math.cos(a1) * r, hy = y + Math.sin(a1) * r, d = a1 + Math.PI / 2, L = z * .26;
  ctx.beginPath(); ctx.arc(x, y, r, a0, a1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx - Math.cos(d - .7) * L, hy - Math.sin(d - .7) * L); ctx.lineTo(hx, hy); ctx.lineTo(hx - Math.cos(d + .7) * L, hy - Math.sin(d + .7) * L); ctx.stroke();
}
export function close(ctx, x, y, z, color) { // 가위표
  line(ctx, color, z * .11);
  ctx.beginPath(); ctx.moveTo(x - z * .32, y - z * .32); ctx.lineTo(x + z * .32, y + z * .32); ctx.moveTo(x + z * .32, y - z * .32); ctx.lineTo(x - z * .32, y + z * .32); ctx.stroke();
}
export function check(ctx, x, y, z, color) { // 체크
  line(ctx, color, z * .13);
  ctx.beginPath(); ctx.moveTo(x - z * .38, y + z * .02); ctx.lineTo(x - z * .1, y + z * .3); ctx.lineTo(x + z * .4, y - z * .28); ctx.stroke();
}
export function question(ctx, x, y, z, color) { // 물음표
  line(ctx, color, z * .11);
  ctx.beginPath(); ctx.arc(x, y - z * .2, z * .22, Math.PI, Math.PI * 2.35); ctx.quadraticCurveTo(x, y + z * .04, x, y + z * .16); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y + z * .4, z * .065, 0, TAU); ctx.fill();
}
export function heart(ctx, x, y, z, color, hollow = false) { // 하트(hollow면 속이 빈 선)
  line(ctx, color, hollow ? z * .1 : z * .06);
  ctx.beginPath(); ctx.moveTo(x, y + z * .4);
  ctx.bezierCurveTo(x - z * .7, y - z * .05, x - z * .32, y - z * .56, x, y - z * .2);
  ctx.bezierCurveTo(x + z * .32, y - z * .56, x + z * .7, y - z * .05, x, y + z * .4); ctx[hollow ? 'stroke' : 'fill']();
}
export function video(ctx, x, y, z, color) { // 광고 영상: 화면 안의 세모
  line(ctx, color, z * .1);
  const w = z * .96, h = z * .7, r = z * .14;
  ctx.beginPath(); ctx.moveTo(x - w / 2 + r, y - h / 2); ctx.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r); ctx.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r);
  ctx.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r); ctx.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - z * .12, y - z * .18); ctx.lineTo(x + z * .2, y); ctx.lineTo(x - z * .12, y + z * .18); ctx.closePath(); ctx.fill();
}

export function ring(ctx, x, y, r, color, fill = 'rgba(0,0,0,.28)') { // 둥근 단추 테(일시정지 단추와 같은 모양)
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
}
export function sparkle(ctx, x, y, z, color) { // 네 갈래 반짝임: 스킨(공 모양·효과)
  ctx.fillStyle = color;
  const star = (cx, cy, R) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? R * .26 : R, a = i * TAU / 8 - Math.PI / 2; ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); };
  star(x - z * .08, y + z * .06, z * .44); star(x + z * .32, y - z * .3, z * .2);
}
export function gear(ctx, x, y, z, color) { // 톱니: 설정
  ctx.fillStyle = color; ctx.beginPath();
  for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + TAU / 32, R = z * (i % 2 ? .5 : .37); ctx.lineTo(x + Math.cos(a - .1) * R, y + Math.sin(a - .1) * R); ctx.lineTo(x + Math.cos(a + .1) * R, y + Math.sin(a + .1) * R); }
  ctx.closePath(); ctx.moveTo(x + z * .15, y); ctx.arc(x, y, z * .15, 0, TAU, true); ctx.fill('evenodd');
}
export function speaker(ctx, x, y, z, color, on = true) { // 소리
  line(ctx, color, z * .1);
  ctx.beginPath(); ctx.moveTo(x - z * .46, y - z * .14); ctx.lineTo(x - z * .24, y - z * .14); ctx.lineTo(x + z * .02, y - z * .38); ctx.lineTo(x + z * .02, y + z * .38); ctx.lineTo(x - z * .24, y + z * .14); ctx.lineTo(x - z * .46, y + z * .14); ctx.closePath(); ctx.fill(); ctx.stroke();
  if (on) for (const r of [.2, .4]) { ctx.beginPath(); ctx.arc(x + z * .08, y, z * r, -.8, .8); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(x + z * .18, y - z * .16); ctx.lineTo(x + z * .46, y + z * .16); ctx.moveTo(x + z * .46, y - z * .16); ctx.lineTo(x + z * .18, y + z * .16); ctx.stroke(); }
}
export function buzz(ctx, x, y, z, color, on = true) { // 진동: 폰과 양옆 떨림
  line(ctx, color, z * .1);
  const w = z * .36, h = z * .66, r = z * .08;
  ctx.beginPath(); ctx.moveTo(x - w / 2 + r, y - h / 2); ctx.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r); ctx.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r);
  ctx.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r); ctx.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r); ctx.closePath(); ctx.fill();
  if (on) for (const sg of [-1, 1]) for (const [d, hh] of [[.32, .2], [.46, .11]]) { ctx.beginPath(); ctx.moveTo(x + sg * z * d, y - z * hh); ctx.lineTo(x + sg * z * d, y + z * hh); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(x - z * .44, y + z * .4); ctx.lineTo(x + z * .44, y - z * .4); ctx.stroke(); }
}
export function toggle(ctx, x, y, z, on, s = 1) { // 켜고 끄는 스위치
  const w = z * 1.7, h = z, r = h / 2, k = on ? 1 : 0;
  ctx.beginPath(); ctx.arc(x - w / 2 + r, y, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(x + w / 2 - r, y, r, -Math.PI / 2, Math.PI / 2); ctx.closePath();
  ctx.fillStyle = on ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.14)'; ctx.fill();
  if (!on) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = s; ctx.stroke(); }
  ctx.beginPath(); ctx.arc(x - w / 2 + r + (w - h) * k, y, r * .72, 0, TAU); ctx.fillStyle = on ? 'rgba(8,10,18,1)' : 'rgba(255,255,255,.8)'; ctx.fill();
}

// 재화(깬 고리 수): 굵은 금 고리에 빛 한 줄. 어느 화면에서나 같은 모양·금색(2026-11-17). 지름은 z * .98 쯤.
export function coin(ctx, x, y, z, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = z * .3; ctx.beginPath(); ctx.arc(x, y, z * .34, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff1c2'; ctx.lineWidth = z * .09; ctx.beginPath(); ctx.arc(x, y, z * .34, Math.PI * 1.1, Math.PI * 1.55); ctx.stroke();
  ctx.restore();
}
