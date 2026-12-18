// 링폴의 벽 모양. 테마마다 벽 자체가 다르게 생겼다(전에는 가는 선에 옅은 장식만 달라 서로 비슷해 보였다, 2026-11-13).
// 틈처럼 보이는 끊김은 만들지 않는다: 본선은 늘 이어져 있고, 무늬는 그 위나 바깥에 얹는다. 충돌은 반지름 G.R의 원 그대로다.
// G = { R, s0, arc }(고리 중심이 원점), px = 화면 1픽셀의 세계 길이.
const TAU = Math.PI * 2;
export const WALLS = ['line', 'thick', 'double', 'triple', 'band', 'wave', 'ripple', 'saw', 'dash', 'beads', 'pearls', 'ticks', 'frost', 'slant', 'rail', 'blocks', 'thorn', 'fins'];
// 본선의 굵기 배수
export const wallWidth = kind => (kind === 'thick' ? 2.8 : kind === 'band' ? 1.3 : 1);
// 본선의 길: 물결·톱니는 바깥쪽으로만 솟는다.
export function wallPath(ctx, kind, G, px) {
  ctx.beginPath();
  const shape = { wave: [3.2, 22, 0], ripple: [1.8, 11, 0], saw: [4, 14, 1] }[kind];
  if (!shape || G.arc <= 0) { ctx.arc(0, 0, G.R, G.s0, G.s0 + G.arc); return; }
  const [amp, len, tri] = shape, n = Math.max(6, Math.round(G.R / px * TAU / len)), steps = Math.max(8, Math.ceil(G.arc / TAU * n * (tri ? 2 : 8)));
  for (let i = 0; i <= steps; i++) {
    const a = G.s0 + G.arc * i / steps, u = a * n / TAU, k = tri ? Math.abs((((u % 1) + 1) % 1) * 2 - 1) : .5 + .5 * Math.sin(u * TAU);
    const r = G.R + amp * px * k;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
}
// 본선 위·바깥에 얹는 무늬. col은 벽 색(불투명도 포함).
export function wallDeco(ctx, kind, G, px, col) {
  if (G.arc <= 0) return;
  const arc = (r, al, lw) => { ctx.globalAlpha = al; ctx.lineWidth = lw * px; ctx.beginPath(); ctx.arc(0, 0, r, G.s0, G.s0 + G.arc); ctx.stroke(); };
  const each = (gapPx, fn) => { const n = Math.max(6, Math.round(G.R / px * TAU / gapPx)), step = TAU / n; for (let a = Math.ceil(G.s0 / step) * step + step / 2; a < G.s0 + G.arc - step * .3; a += step) fn(Math.cos(a), Math.sin(a), a); };
  ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  switch (kind) {
    case 'double': arc(G.R + 4 * px, .6, 1); break;
    case 'triple': arc(G.R + 3.2 * px, .5, .8); arc(G.R + 6.2 * px, .25, .8); break;
    case 'band': arc(G.R + 2.4 * px, .2, 4); break; // 넓으면 겹겹이 이어져 화면이 뿌예진다
    case 'thick': ctx.strokeStyle = 'rgba(255,255,255,.9)'; arc(G.R, .5, .7); break; // 굵은 관 속의 밝은 심
    case 'dash': ctx.setLineDash([9 * px, 9 * px]); ctx.lineDashOffset = -G.s0 * G.R; arc(G.R, .95, 3); break; // 이어진 선 위의 굵은 토막
    case 'beads': ctx.globalAlpha = .95; ctx.beginPath(); each(13, (c, s) => { ctx.moveTo(c * G.R + 1.9 * px, s * G.R); ctx.arc(c * G.R, s * G.R, 1.9 * px, 0, TAU); }); ctx.fill(); break;
    case 'pearls': ctx.globalAlpha = .9; ctx.beginPath(); each(26, (c, s) => { const R = G.R + 3 * px; ctx.moveTo(c * R + 2.8 * px, s * R); ctx.arc(c * R, s * R, 2.8 * px, 0, TAU); }); ctx.fill(); break;
    case 'ticks': ctx.globalAlpha = .7; ctx.lineWidth = 1.1 * px; ctx.beginPath(); each(11, (c, s) => { ctx.moveTo(c * G.R, s * G.R); ctx.lineTo(c * (G.R + 6 * px), s * (G.R + 6 * px)); }); ctx.stroke(); break;
    case 'frost': ctx.globalAlpha = .75; ctx.lineWidth = px; ctx.beginPath(); each(24, (c, s, a) => { // 작은 서리 결정
      const R = G.R + 4 * px, x = c * R, y = s * R; for (let k = 0; k < 3; k++) { const b = a + k * Math.PI / 3; ctx.moveTo(x - Math.cos(b) * 3 * px, y - Math.sin(b) * 3 * px); ctx.lineTo(x + Math.cos(b) * 3 * px, y + Math.sin(b) * 3 * px); } }); ctx.stroke(); break;
    case 'slant': ctx.globalAlpha = .7; ctx.lineWidth = 1.1 * px; ctx.beginPath(); each(9, (c, s, a) => { const b = a + .9; ctx.moveTo(c * G.R, s * G.R); ctx.lineTo(c * G.R + Math.cos(b) * 7 * px, s * G.R + Math.sin(b) * 7 * px); }); ctx.stroke(); break; // 빗줄기처럼 기운 살
    case 'rail': arc(G.R + 5 * px, .6, 1); ctx.globalAlpha = .5; ctx.lineWidth = px; ctx.beginPath(); each(12, (c, s) => { ctx.moveTo(c * G.R, s * G.R); ctx.lineTo(c * (G.R + 5 * px), s * (G.R + 5 * px)); }); ctx.stroke(); break;
    case 'blocks': ctx.globalAlpha = .8; ctx.beginPath(); each(15, (c, s) => { const tx = -s * 3 * px, ty = c * 3 * px, ox = c * 4.5 * px, oy = s * 4.5 * px, x = c * G.R, y = s * G.R; ctx.moveTo(x - tx, y - ty); ctx.lineTo(x + tx, y + ty); ctx.lineTo(x + tx + ox, y + ty + oy); ctx.lineTo(x - tx + ox, y - ty + oy); ctx.closePath(); }); ctx.fill(); break; // 성벽의 총안(한 번에 채운다)
    case 'thorn': ctx.globalAlpha = .75; ctx.beginPath(); each(14, (c, s, a) => { const d = 3.2 * px / G.R; ctx.moveTo(Math.cos(a - d) * G.R, Math.sin(a - d) * G.R); ctx.lineTo(c * (G.R + 7 * px), s * (G.R + 7 * px)); ctx.lineTo(Math.cos(a + d) * G.R, Math.sin(a + d) * G.R); }); ctx.fill(); break;
    case 'fins': ctx.globalAlpha = .6; ctx.beginPath(); each(20, (c, s, a) => { const d = 8 * px / G.R; ctx.moveTo(Math.cos(a - d) * G.R, Math.sin(a - d) * G.R); ctx.quadraticCurveTo(c * (G.R + 9 * px), s * (G.R + 9 * px), Math.cos(a + d * .2) * (G.R + 5 * px), Math.sin(a + d * .2) * (G.R + 5 * px)); ctx.lineTo(Math.cos(a + d) * G.R, Math.sin(a + d) * G.R); }); ctx.fill(); break; // 지느러미·잎
    default: break;
  }
  ctx.restore();
}
