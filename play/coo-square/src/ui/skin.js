// UI direction 2 "땅 위에" (design/ui-hq d2, lettering B in design/ui-font, 2026-12-15 Jinwoo): the
// buttons, signposts, the shop's terrace and the tray's meadow are images baked ahead by the game's
// dot engine (tools/bake-ui.mjs → src/ui/art/, placed by src/ui/art/art.css); the lettering is
// the Mulmaru pixel font (style.css). Here: the fonts and images ready before the cover lifts, the
// wordmark (Galmuri11 letters in blocks), and the signpost lengths for a word.
import { Pix, hx, ramp, qc, tmask, upMask, drawMask } from './pix.js';
import { ART } from './art/list.js';

const D = 2; // CSS px per dot (the wordmark)
const U = 6; // image px per dot in the wordmark canvas (crisp up to 3× screens)
export const NUM = '700 12px Galmuri11';
export const BIG = '400 24px Mulmaru';
export const SMALL = '400 12px Mulmaru';

// every image art.css uses (src/ui/art/, listed by tools/bake-ui.mjs), loaded before the first screen
// shows — the pressed frames too, so a first press never shows a blank
export async function loadArt() {
  const base = new URL('./art/', import.meta.url);
  await Promise.race([
    Promise.all(ART.map((n) => {
      const im = new Image();
      im.src = new URL(n + '.png', base).href;
      return im.decode().catch(() => {});
    })),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
}

export async function loadFonts() {
  if (!document.fonts) return;
  const want = [NUM, BIG, SMALL];
  try {
    await Promise.race([Promise.all(want.map((f) => document.fonts.load(f, '0123456789KMB빵비둘기COOSQUARE'))), new Promise((r) => setTimeout(r, 2500))]);
  } catch {}
}

// ---------- the signposts: the shortest board whose face takes the word ----------
// (faces from art.css: --sign-faces / --plank-faces). maxW: the most room the whole sign may take
// (CSS px). Returns true if the word fits at 24 px; otherwise it goes on at 12 px (.k1) on the
// shortest board that takes it in the room (or the shortest of all).
const mc = document.createElement('canvas').getContext('2d');
const faces = {};
export function textWidth(str, font = BIG) {
  mc.font = font;
  return Math.ceil(mc.measureText(str).width);
}
export function fitBoard(btn, kind, maxW = Infinity) {
  const span = btn.querySelector('span');
  if (!faces[kind]) faces[kind] = getComputedStyle(document.documentElement).getPropertyValue(`--${kind}-faces`).trim().split(/\s+/).map(Number);
  const f = faces[kind];
  const icon = span.querySelector('.ico') ? 19 : 0;
  const pad = 6;
  const fit = (w) => {
    for (let i = 0; i < f.length; i++) {
      if (f[i] < w + pad) continue;
      btn.classList.add(kind, 'w' + (i + 1));
      if (btn.offsetWidth <= maxW) return true;
      btn.classList.remove('w' + (i + 1));
      return false; // the longer ones are wider still
    }
    return false;
  };
  for (let i = 1; i <= 4; i++) btn.classList.remove('w' + i);
  span.classList.remove('k1');
  if (fit(textWidth(span.textContent) + icon)) return true;
  span.classList.add('k1');
  if (!fit(textWidth(span.textContent, SMALL) + icon)) btn.classList.add(kind, 'w1');
  return false;
}

// ---------- wordmark ----------
export function wordmark() {
  const cream = ramp('#efdfbb');
  const lines = ['COO', 'SQUARE'].map((s) => upMask(tmask(s, NUM), 3));
  const W = Math.max(...lines.map((m) => m.w));
  const ex = 4;
  const gap = 4;
  const H = lines.reduce((a, m) => a + m.h + ex, 0) + gap;
  const P = new Pix(W + 4, H + 6);
  const side = ramp('#b8692e');
  let oy = 1;
  for (const m of lines) {
    const ox = 1 + Math.floor((W - m.w) / 2);
    for (let e = ex; e >= 1; e--) drawMask(P, m, ox, oy + e, (x, y) => qc(side, 0.5 - e * 0.07, x, y + e));
    drawMask(P, m, ox, oy, (x, y) => {
      const top = !(y > 0 && m.m[(y - 1) * m.w + x]);
      const lft = !(x > 0 && m.m[y * m.w + x - 1]);
      return qc(cream, (top ? 0.95 : lft ? 0.8 : 0.68) - 0.1 * ((y % 24) / 24), x, y, 0.3);
    });
    oy += m.h + ex + gap;
  }
  P.outline(hx('#4a3328'));
  P.shadow(2, 3);
  const c = P.canvas(U);
  c.style.width = P.w * D + 'px';
  c.style.height = P.h * D + 'px';
  c.className = 'wmc';
  return c;
}
