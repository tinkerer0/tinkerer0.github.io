// Coo Square — screens, rendering, input, sound. Rules live in rules.js, shop data in meta.js.
// The world (map, props, people, pigeons, train) is 3D-dot art from src/dot3d, drawn 1 dot = 1
// game unit onto a low-res canvas and scaled up without smoothing.

import { nightPixels } from './night-bake.js';
import { createRound, update, drainEvents, VERSION, TUNE, feederSpots, syncSave, setView, scatter, catchVisitor, feederStyle, setMapBlocks } from './rules.js';
import * as M from './meta.js';
import { drawPigeon as drawPigeonArt, cachePose } from './pigeon-art.js';
import { renderMap, DECOR_SHEET, AVIARY_SHEET } from './dot3d/maps.js';
import { renderPigeon } from './dot3d/pigeon3d.js';
import { renderPerson, personClip, TOSS_RELEASE, tossRelease, PEOPLE } from './dot3d/person3d.js';
import { renderCritter, critterClip } from './dot3d/critter3d.js';
import { renderTrain } from './dot3d/map-station.js';
import { renderCrumb, renderToss, FLY_FRAMES } from './dot3d/bread3d.js';
import { loadFonts, loadArt, wordmark, fitBoard } from './ui/skin.js';
import { LANG, T, fmt, fmtCost } from './text.js';
import { initSound, audio, suspendAudio, tap, coo, flutter, chime, SND, chirp, quack, rumble, haptic } from './sound.js';
import { startAds, askTracking } from './ads.js';

// release builds (tools/build-app.mjs RELEASE=1) ignore the test switches in the URL
const DEV = document.querySelector('meta[name="build"]')?.content !== 'release';
const qs = new URLSearchParams(DEV ? location.search : '');
const FAST = Math.max(1, Math.min(8, Number(qs.get('fast')) || 1));
const SEED = qs.has('seed') ? Number(qs.get('seed')) : null;
// ?new: start from nothing, nothing kept. ?rich: test with endless bread, nothing kept.
// Neither touches the real save.
const RICH = qs.has('rich');
const storage = qs.has('nosave') || qs.has('new') || RICH ? memoryStorage() : safeLocalStorage();
const RICH_CRUMBS = 999e6; // shows as 999M

// ---------- save ----------
function safeLocalStorage() {
  try {
    localStorage.setItem('__t', '1');
    localStorage.removeItem('__t');
    return localStorage;
  } catch {
    return memoryStorage();
  }
}
function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
let save = M.load(storage);
initSound(() => save.settings);
if (RICH) save.crumbs = RICH_CRUMBS;
// dev: ?map=<id> opens that map (and the ones before it), &decor puts all their decor in
if (qs.get('map') && M.MAPS.some((m) => m.id === qs.get('map'))) {
  const i = M.MAPS.findIndex((m) => m.id === qs.get('map'));
  save.maps = M.MAPS.slice(0, i + 1).map((m) => m.id);
  save.map = qs.get('map');
  if (qs.has('decor')) save.decor = M.DECOR.filter((d) => save.maps.includes(d.map)).map((d) => d.id);
  if (qs.has('rares')) for (const r of M.RARES) save.rare[r.id] = Math.max(1, save.rare[r.id] || 0);
  if (qs.has('aviary')) save.aviary = [...M.AVIARY_DECOR];
  M.applyGrowth(save);
}
const persist = () => {
  if (RICH) save.crumbs = RICH_CRUMBS;
  if (!document.hidden) save.seen = Date.now();
  return M.store(storage, save);
};

// ---------- canvas ----------
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
let VW = 360;
let VH = 640;
let SCALE = 1;
let OX = 0;
let DPR = 1;
let VHI = 640; // world canvas height (whole dots)
let ADI = 0; // bottom rows kept for the banner ad, in dots
// bottom banner ad (src/ads.js): AdMob anchored adaptive banner, iPhone portrait ≈ 56–62 pt, on the
// safe area's bottom (above the home bar). The band is kept whether or not a banner shows (no ad,
// a failed load, the web: the ground runs under it); a taller banner widens it (adHeight)
let AD_CSS = qs.has('noad') ? 0 : 62;
document.documentElement.style.setProperty('--ad', AD_CSS + 'px');
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
document.body.appendChild(safeProbe);
const wcv = document.createElement('canvas'); // the world at 1 dot per game unit
const wc = wcv.getContext('2d');
// a wide window (desktop browser) shows the game as a phone: a 390 × 844 screen as tall as the
// window, centred, with the UI scaled with it
const PHONE_W = 390;
const PHONE_H = 844;
const appEl = document.getElementById('app');
function resize() {
  DPR = Math.min(3, window.devicePixelRatio || 1);
  const iw = window.innerWidth;
  const ih = window.innerHeight;
  if (iw / ih > 0.62 && !qs.has('fill')) {
    const k = ih / PHONE_H;
    VW = 360;
    VH = (360 * PHONE_H) / PHONE_W;
    SCALE = (PHONE_W * k) / 360;
    OX = (iw - PHONE_W * k) / 2;
    VHI = Math.round(VH);
    ADI = Math.round((AD_CSS * k) / SCALE);
    cv.width = Math.round(iw * DPR);
    cv.height = Math.round(ih * DPR);
    appEl.style.cssText = `left:${OX}px;top:0;right:auto;bottom:auto;width:${PHONE_W}px;height:${PHONE_H}px;transform:scale(${k});transform-origin:0 0`;
    return;
  }
  appEl.style.cssText = '';
  SCALE = iw / 360;
  VW = 360;
  VH = ih / SCALE;
  if (VH < 560) {
    SCALE = ih / 560;
    VH = 560;
  }
  VH = Math.min(VH, 900);
  OX = (iw - VW * SCALE) / 2;
  cv.width = Math.round(iw * DPR);
  cv.height = Math.round(ih * DPR);
  VHI = Math.round(VH);
  const safeB = parseFloat(getComputedStyle(safeProbe).paddingBottom) || 0;
  const below = ih - VHI * SCALE; // screen left under the world when VH is capped
  ADI = Math.max(0, Math.round((AD_CSS + safeB - below) / SCALE));
}
let resizeT = 0;
let roundSize = ''; // screen size the current world was laid out for
window.addEventListener('resize', () => {
  resize();
  clearTimeout(resizeT);
  resizeT = setTimeout(relayout, 250);
  // the aviary is baked for the screen size: a new size bakes it again (the birds are placed again)
  if (aviaryOpen && !avReady()) ensureAviary().then(() => aviaryOpen && placeAvBirds());
});
// the screen size changed under a round: lay it out again once the world for the new size is baked
// (while paused it waits for the resume)
function relayout() {
  if (!g || roundSize === VHI + ':' + ADI || screen !== 's-play' || paused) return;
  readyArt(save.map).then(() => {
    if (!g || screen !== 's-play' || paused || roundSize === VHI + ':' + ADI) return;
    const sheet = shopOpen;
    startRound(true);
    if (sheet) shopSheet(true, sheetMode);
  });
}
resize();

// ---------- pigeons: code-drawn puppet (src/pigeon-art.js, level C) ----------
const OUT = '#2e2620';
const SQUASH = 0.5; // ground plane foreshortening (2:1 quarter view)

// old vector puppet, kept for the test hook only
function drawPigeon(c, x, y, look, o) {
  drawPigeonArt(c, x, y, look, { ...o, level: 'C' });
}

// ---------- 3D-dot sprites ----------
function toCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.w;
  c.height = img.h;
  c.getContext('2d').putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
  return c;
}
// pigeons: one sprite per look × 24 directions × pose key (pigeon-art cachePose). New sprites are
// baked a few per frame; until then the nearest one already baked stands in.
const DIRS = 24;
const pSprites = new Map();
const pStandIn = new Map();
let bakeBudget = 0;
function pigeonSprite(look, o, force) {
  const di = ((Math.round(((o.dir || 0) / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
  const ps = cachePose(o);
  const key = look + '|' + di + '|' + ps.key;
  let sp = pSprites.get(key);
  if (sp) return sp;
  if (bakeBudget <= 0 && !force) return pStandIn.get(look + '|' + di) || pStandIn.get(look) || null;
  bakeBudget--;
  const r = renderPigeon(look, { ...ps.o, dir: (di / DIRS) * Math.PI * 2 });
  sp = { cv: toCanvas(r), ox: r.ox, oy: r.oy, r };
  if (pSprites.size > 3000) for (const k of [...pSprites.keys()].slice(0, 600)) pSprites.delete(k);
  pSprites.set(key, sp);
  pStandIn.set(look + '|' + di, sp);
  pStandIn.set(look, sp);
  return sp;
}
// the same sprite without its ground shadow (UI: home bird, shop icons)
function bareSprite(sp) {
  if (!sp.bare) {
    const d = new Uint8ClampedArray(sp.r.data);
    for (let i = 3; i < d.length; i += 4) if (d[i] < 120) d[i] = 0;
    sp.bare = toCanvas({ w: sp.r.w, h: sp.r.h, data: d });
  }
  return sp.bare;
}
// people and walkers: a baked loop of frames per clip
function personFrames(p) {
  const clip = personClip(p.pose);
  const frames = [];
  for (let f = 0; f < clip.frames; f++) {
    const r = renderPerson({ ...p, t: (f / clip.frames) * clip.period });
    frames.push({ cv: toCanvas(r), ox: r.ox, oy: r.oy });
  }
  return { clip, frames };
}
// cats and dogs: frames baked on first use per look, pose and one of 8 headings
const critterCache = new Map();
const CRIT_DIRS = 8;
function critterFrame(look, pose, dir, t) {
  const di = ((Math.round((dir / (Math.PI * 2)) * CRIT_DIRS) % CRIT_DIRS) + CRIT_DIRS) % CRIT_DIRS;
  const key = `${look}|${pose}|${di}`;
  let pf = critterCache.get(key);
  if (!pf) {
    const clip = critterClip(pose);
    const frames = [];
    for (let f = 0; f < clip.frames; f++) {
      const r = renderCritter({ look, pose, dir: (di / CRIT_DIRS) * Math.PI * 2, t: (f / clip.frames) * clip.period });
      frames.push({ cv: toCanvas(r), ox: r.ox, oy: r.oy });
    }
    pf = { clip, frames };
    critterCache.set(key, pf);
  }
  return frameAt(pf, t);
}
const CAT_POSE = { walk: 'walk', stalk: 'crouch', pounce: 'pounce', sit: 'sit', flee: 'flee', leave: 'walk' };
const DOG_POSE = { walk: 'walk', zoom: 'run', sit: 'sit', flee: 'run', leave: 'walk' };
function drawCritter(c, cr, t) {
  const pose = (cr.kind === 'cat' ? CAT_POSE : DOG_POSE)[cr.state] || 'walk';
  // standing still: the sit / sniff pose; walking in place does not happen
  const f = critterFrame(cr.look, pose, cr.dir, t + cr.id * 0.37);
  c.drawImage(f.cv, Math.round(cr.x) + f.ox, Math.round(cr.y) + f.oy);
}
// one throw, THROW_FRAMES poses of pose 'toss' at k = 0..1
const THROW_FRAMES = 10;
function throwFrames(p) {
  const out = [];
  for (let f = 0; f < THROW_FRAMES; f++) {
    const r = renderPerson({ ...p, pose: 'toss', k: f / (THROW_FRAMES - 1) });
    out.push({ cv: toCanvas(r), ox: r.ox, oy: r.oy });
  }
  return out;
}
// the arm swings over most of the flight time; the bread leaves the hand at TOSS_RELEASE
const throwDurOf = (flight) => Math.min(0.5, flight * 0.8);
const frameAt = (pf, t) => pf.frames[Math.floor((((t % pf.clip.period) + pf.clip.period) % pf.clip.period / pf.clip.period) * pf.clip.frames) % pf.clip.frames];
let kidFrames = null;
// map event effects: beach foam washing in, funfair balloons rising ({ kind, x, y, t0, life, … })
let eventFx = [];
const BALLOON_C = [['#e84a4a', '#f6a0a0'], ['#4a8ad8', '#a8cef6'], ['#f0c040', '#fbe6a0'], ['#8ad06a', '#d0f0b8']];
function drawEventFx(c, t) {
  eventFx = eventFx.filter((e) => t - e.t0 < e.life);
  for (const e of eventFx) {
    const k = (t - e.t0) / e.life;
    if (e.kind === 'foam') {
      // foam blobs: in (0–0.4), then back out, thinning
      const reach = k < 0.4 ? k / 0.4 : 1 - (k - 0.4) / 0.6;
      // from the water's edge (about 46 above where the crumbs land) a little way up the wet sand, in a
      // wavy, unbroken line of overlapping blobs (QA 2026-12-14: it was a dashed line on dry sand)
      const n = 16;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n - 0.5;
        if (k > 0.4 && ((i * 7) % 16) / 16 < (k - 0.4) / 0.6) continue;
        const bx = Math.round(e.x + u * e.len);
        const by = Math.round(e.y - 46 + reach * 14 + Math.sin(i * 1.3 + e.x * 0.05) * 4 + Math.sin(i * 3.7) * 1.5);
        const w = 6 + ((i * 5) % 4) * 2;
        c.fillStyle = '#5aa2ac';
        c.fillRect(bx - w - 1, by - 2, w * 2 + 2, 5);
        c.fillStyle = '#f4fbfb';
        c.fillRect(bx - w, by - 1, w * 2, 3);
        c.fillRect(bx - w + 2, by - 2, w * 2 - 4, 1);
      }
    } else if (e.kind === 'balloon') {
      // rises from the ground to 70 above it, swaying; the string hangs under it
      const ease = 1 - (1 - k) * (1 - k);
      const bx = Math.round(e.x + Math.sin(t * 3 + e.x) * 2);
      const by = Math.round(e.y - 10 - ease * 60);
      const [col, hi] = BALLOON_C[e.hue];
      c.fillStyle = OUT;
      c.fillRect(bx, by + 8, 1, Math.max(0, Math.round(e.y - by - 8) * 0.4 + 6));
      c.fillRect(bx - 6, by - 7, 13, 14);
      c.fillRect(bx - 5, by - 8, 11, 16);
      c.fillStyle = col;
      c.fillRect(bx - 5, by - 6, 11, 12);
      c.fillRect(bx - 4, by - 7, 9, 14);
      c.fillStyle = hi;
      c.fillRect(bx - 3, by - 5, 2, 3);
      c.fillStyle = OUT;
      c.fillRect(bx - 1, by + 8, 3, 1);
    }
  }
}
const trainFrames = new Map();
function trainSprite(len, x) {
  let fr = trainFrames.get(len);
  if (!fr) {
    fr = [0, 1, 2, 3].map((f) => {
      const r = renderTrain(len, f);
      return { cv: toCanvas(r), ox: r.ox, oy: r.oy };
    });
    trainFrames.set(len, fr);
  }
  return fr[((Math.floor(x / 5) % 4) + 4) % 4];
}
// bought feeders: people standing at the sides, each its own look; sprites baked per spot
const FEEDER_LOOKS = [
  { ...PEOPLE.man, top: '#6d8f5a' },
  { ...PEOPLE.gran, top: '#5f7fa8', scarf: '#c0553f' },
  { ...PEOPLE.commuterB, top: '#7f62a8', hair: '#c9a06a' },
  { ...PEOPLE.kid, top: '#3f8f8a', scale: 0.85 },
  { ...PEOPLE.man, top: '#a8584a', hair: '#8a5a3a' },
  { ...PEOPLE.gran, top: '#7a8f4a', hair: '#cfc6b8', scarf: '#e2c36a' },
  { ...PEOPLE.commuterA, top: '#9a6a3a' },
  { ...PEOPLE.kid, top: '#d9493f', hair: '#c9a06a', scale: 0.85 },
];
const feederLook = (i) => FEEDER_LOOKS[i % FEEDER_LOOKS.length];
const feederPose = (i) => {
  const st = feederStyle(i);
  return st === 'ground' ? { pose: 'sit', seat: 1 } : st === 'phone' ? { pose: 'phone' } : st === 'bag' ? { pose: 'stand', carry: 'popcorn' } : { pose: 'stand' };
};
const feederHand = (dir, i) => tossRelease({ ...feederPose(i), dir, scale: feederLook(i).scale || 1 });
// sprites depend on the look and the facing only (a wider view moves feeders, not their frames);
// both caches are bounded: the oldest entries go
const feederCache = new Map();
const feederFramesCache = new Map();
const capMap = (m, n) => {
  while (m.size > n) m.delete(m.keys().next().value);
};
function feederPeople(spots) {
  return spots.map((f, i) => {
    const dirQ = Math.round(f.dir * 20) / 20;
    const key = i + '|' + Math.round(f.x) + '|' + Math.round(f.y) + '|' + dirQ;
    let pe = feederCache.get(key);
    if (!pe) {
      const L = feederLook(i);
      const p = { look: L, scale: L.scale || 1, ...feederPose(i), toss: true, x: f.x, y: f.y, sortY: f.y, dir: dirQ };
      const fk = (i % FEEDER_LOOKS.length) + '|' + feederStyle(i) + '|' + dirQ;
      let fr = feederFramesCache.get(fk);
      if (!fr) {
        fr = { pf: personFrames(p), tf: throwFrames(p) };
        // a pacing feeder: walking up and down the side (facing along it)
        if (feederStyle(i) === 'pace') {
          fr.up = personFrames({ ...p, pose: 'walk', dir: -Math.PI / 2 });
          fr.down = personFrames({ ...p, pose: 'walk', dir: Math.PI / 2 });
        }
        feederFramesCache.set(fk, fr);
        capMap(feederFramesCache, 48);
      }
      pe = { ...p, pf: fr.pf, tf: fr.tf, up: fr.up, down: fr.down, i, throwAt: -9, throwDur: 0.5 };
      feederCache.set(key, pe);
      capMap(feederCache, 64);
    }
    return pe;
  });
}
// feeders shown on the idle home/shop view of a map
function idleFeeders(A) {
  return feederPeople(feederSpots(A.WW, A.WH, save.up.feeders, A.blocks, A.walkTop, walkRect(A, M.spanFor(save)), A.gaps));
}

// ---------- camera ----------
// span k: the view is k screens wide (360k × VHI·k map units), centred on (cx, cy). The unlocked
// span is one screen (M.spanFor); the player can pinch / wheel between KMIN and it and pan
// inside it. Buying more pigeons eases the camera out to the new span.
const KMIN = 0.5;
const cam = { k: 1, kT: 1, cx: 0, cy: 0, auto: true, shop: 0 };
let spanU = 1;
const coreMid = (A) => [A.core.x + A.core.w / 2, A.core.y + A.core.h / 2];
// the walk / bread area at span k (the view minus HUD band, ad band and a margin)
function walkRect(A, k) {
  const [cx, cy] = coreMid(A);
  const x = cx - (VW / 2) * k;
  const y = cy - (VHI / 2) * k;
  return { x0: x + TUNE.margin, x1: x + VW * k - TUNE.margin, y0: y + TUNE.hudTop * k + TUNE.margin, y1: y + VHI * k - ADI * k - TUNE.margin };
}
const rectArea = (r) => (r.x1 - r.x0) * (r.y1 - r.y0);
function clampCam(A) {
  const [cx, cy] = coreMid(A);
  cam.k = Math.max(KMIN, Math.min(spanU, cam.k));
  const mx = (VW / 2) * (spanU - cam.k);
  const my = (VHI / 2) * (spanU - cam.k);
  cam.cx = Math.max(cx - mx, Math.min(cx + mx, cam.cx));
  cam.cy = Math.max(cy - my, Math.min(cy + my, cam.cy));
}
function resetCam(A, k) {
  cam.anchor = null;
  [cam.cx, cam.cy] = coreMid(A);
  cam.k = k;
  cam.kT = spanU;
  cam.auto = true;
}
// the flock grew: a wider view (and walk area)
function widen() {
  const s2 = M.spanFor(save);
  if (!g || !art || Math.abs(s2 - spanU) < 1e-6) return;
  if (s2 > spanU && s2 > 1.15 && !save.hints.zoom) {
    save.hints.zoom = true;
    persist();
    setTimeout(() => toast(T('zoomHint')), 1200);
  }
  spanU = s2;
  setView(g, walkRect(art, spanU));
  roundFeeders = feederPeople(g.feeders);
  cam.kT = spanU;
  cam.auto = true;
}
function updateCam(dt) {
  const A = art;
  if (!A) return;
  const e = 1 - Math.exp(-dt * 4);
  if (!gesture) {
    if (cam.anchor) {
      // ease the zoom in, keeping the tapped map point under the finger
      const a = cam.anchor;
      cam.k += (cam.kT - cam.k) * e;
      cam.cx = a.mx - (a.fx - 0.5) * VW * cam.k;
      cam.cy = a.my - (a.fy - 0.5) * VHI * cam.k - cam.shop * 0.27 * VHI * cam.k;
      if (Math.abs(cam.kT - cam.k) < 0.002) cam.anchor = null;
    } else if (cam.auto) {
      const [cx, cy] = coreMid(A);
      cam.k += (cam.kT - cam.k) * e;
      cam.cx += (cx - cam.cx) * e;
      cam.cy += (cy - cam.cy) * e;
    }
    clampCam(A);
  }
  cam.shop += ((shopOpen ? 1 : 0) - cam.shop) * (1 - Math.exp(-dt * 9));
}
// the visible map rect: the shop sheet covers the lower part, so the view slides down under it
function viewRect() {
  const k = cam.k;
  const cy = cam.cy + cam.shop * 0.27 * VHI * k;
  return { x: cam.cx - (VW / 2) * k, y: cy - (VHI / 2) * k, w: VW * k, h: VHI * k };
}
// screen (css px) → map point for the current view
function toMap(px, py, v = viewRect()) {
  return [v.x + ((px - OX) / (VW * SCALE)) * v.w, v.y + (py / (VHI * SCALE)) * v.h];
}

// pinch / wheel zoom, drag to pan, double tap: back out to the whole flock
const pts = new Map();
let gesture = null;
let lastTapT = 0;
let lastTapX = 0;
let lastTapY = 0;
function zoomAt(px, py, k) {
  cam.anchor = null;
  const v = viewRect();
  const [mx, my] = toMap(px, py, v);
  const fx = (px - OX) / (VW * SCALE);
  const fy = py / (VHI * SCALE);
  cam.k = Math.max(KMIN, Math.min(spanU, k));
  cam.kT = cam.k;
  // keep the map point under the fingers where it was
  cam.cx = mx - (fx - 0.5) * VW * cam.k;
  cam.cy = my - (fy - 0.5) * VHI * cam.k - cam.shop * 0.27 * VHI * cam.k;
  cam.auto = cam.k >= spanU - 0.01;
  if (art) clampCam(art);
}
cv.addEventListener('pointerdown', (e) => {
  if (!g || screen !== 's-play') return;
  cam.anchor = null;
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {}
  if (pts.size === 1) {
    gesture = { kind: 'pan', x: e.clientX, y: e.clientY, moved: 0 };
  } else if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    gesture = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: cam.k };
  }
});
cv.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId) || !gesture) return;
  const prev = pts.get(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture.kind === 'pan' && pts.size === 1) {
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    gesture.moved += Math.abs(dx) + Math.abs(dy);
    cam.cx -= (dx / (VW * SCALE)) * VW * cam.k;
    cam.cy -= (dy / (VHI * SCALE)) * VHI * cam.k;
    if (gesture.moved > 6) cam.auto = false;
    if (art) clampCam(art);
  } else if (gesture.kind === 'pinch' && pts.size === 2) {
    const [a, b] = [...pts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (gesture.k * gesture.d) / d);
  }
});
function endPointer(e) {
  if (!pts.has(e.pointerId)) return;
  pts.delete(e.pointerId);
  if (gesture?.kind === 'pan' && pts.size === 0 && gesture.moved < 8) {
    const now = performance.now();
    if (now - lastTapT < 280 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 28) {
      // double tap: back out to the whole flock (zooming in is only by pinch / wheel)
      cam.anchor = null;
      cam.kT = spanU;
      cam.auto = true;
      lastTapT = 0;
    } else {
      lastTapT = now;
      lastTapX = e.clientX;
      lastTapY = e.clientY;
      // a tap on a rare visitor catches it; anywhere else the birds there burst up and come back
      const [mx, my] = toMap(e.clientX, e.clientY);
      if (!catchVisitor(g, mx, my, (40 * cam.k) / SCALE)) scatter(g, mx, my, (120 * cam.k) / SCALE);
    }
  }
  if (pts.size === 0) gesture = null;
  else if (pts.size === 1) {
    const [a] = [...pts.values()];
    gesture = { kind: 'pan', x: a.x, y: a.y, moved: 99 };
  }
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener(
  'wheel',
  (e) => {
    if (!g || screen !== 's-play') return;
    e.preventDefault();
    if (e.clientX < OX || e.clientX > OX + VW * SCALE) return; // outside the phone frame
    zoomAt(e.clientX, e.clientY, cam.k * Math.exp(e.deltaY * 0.0015));
  },
  { passive: false },
);
let roundFeeders = [];
// map: ground, props (cut out for depth), people, blocks, bread throwers
let art = null;
// map worlds: baked in a worker (bake-worker.js) so the square keeps running; the sync path is
// only for the first screen (under the boot cover) or when workers are not available
// a map's art depends on the screen and on the decor bought for it
const artKey = (id) => `${id}:${VHI}:${ADI}:${(id === 'aviary' ? save.aviary : M.decorOf(save, id)).join(',')}`;
const artCache = new Map(); // key → art, the current map and up to two more
const artWait = new Map(); // key → promise
let baker = null;
try {
  baker = new Worker(new URL('./bake-worker.js', import.meta.url), { type: 'module' });
  baker.onmessage = (e) => {
    const w = artWait.get(e.data.key);
    if (w && !e.data.idle) w.done(e.data);
  };
  // the worker failed (or could not load): every bake waiting on it gives up, and the callers make the
  // art here instead (readyArt → mapArt, decor icons, the aviary)
  baker.onerror = () => {
    baker = null;
    // (not the aviary's, while its own worker bakes it)
    for (const [k, w] of [...artWait]) if (!(avBaker && k.startsWith('aviary:'))) w.done({ error: 'worker' });
  };
} catch {
  baker = null;
}
function bakeArgs(id) {
  // the aviary (island village): 2 screens wide, 1.6 tall, its own decor; looked around with the free camera
  if (id === 'aviary') return { id, WW: VW * 2, WH: Math.round(VHI * 1.6), top: TUNE.hudTop, opts: { adBottom: ADI, coreH: VHI, decor: save.aviary } };
  const WW = VW * M.WORLD_SPAN;
  const WH = VHI * M.WORLD_SPAN;
  return { id, WW, WH, top: TUNE.hudTop, opts: { adBottom: ADI, coreH: VHI, decor: M.decorOf(save, id) } };
}
function keepArt(key, a) {
  artCache.set(key, a);
  // drop the oldest maps that are not on screen
  for (const k of artCache.keys()) {
    if (artCache.size <= 3) break;
    // never the map on screen (the aviary's art is kept apart: avArt)
    if (k !== key && artCache.get(k) !== art) artCache.delete(k);
  }
  return a;
}
function buildArt(id, WW, WH, m, people) {
  const core = m.core || { x: (WW - VW) / 2, y: (WH - VHI) / 2, w: VW, h: VHI };
  const fr = (r) => ({ cv: toCanvas(r), ox: r.ox, oy: r.oy });
  return {
    id,
    h: VHI,
    ad: ADI,
    WW,
    WH,
    core,
    trainY: m.trainY ?? core.y + TUNE.hudTop + 48,
    sledY: m.sledY ?? null,
    bg: toCanvas(m.bg),
    props: m.props.map((p) => ({ decor: p.decor || null, y: p.baseY, still: { cv: toCanvas(p), x: p.x, y: p.y }, frames: p.frames ? p.frames.map((f) => ({ cv: toCanvas(f), x: f.x, y: f.y })) : null, period: p.anim?.period || 1 })),
    people: m.people.map((p, i) => ({
      ...p,
      pf: people ? { clip: people[i].clip, frames: people[i].frames.map(fr) } : personFrames(p),
      tf: people ? people[i].tf && people[i].tf.map(fr) : p.toss ? throwFrames(p) : null,
      throwAt: -9,
      throwDur: 0.5,
    })),
    blocks: m.blocks,
    walkTop: m.walkTop,
    gaps: m.gaps || [],
    decorSpots: m.decorSpots || {},
    tossers: m.tossers,
    overlay: m.overlay,
    // (the lights of bought decor are in m.lights already: the builder adds them as they are drawn)
    night: m.night ? bakeNight(WW, WH, m.night, m.lights || [], m.nightPx) : null,
    perches: m.perches || [],
    walk: m.walk || null,
  };
}
// ---------- night maps: a light map over everything drawn (pigeons too) ----------
// the pixels come from the worker with the map (m.nightPx); without a worker they are made here
function bakeNight(W, H, night, lights, px) {
  const p = px || nightPixels(W, H, night, lights);
  return { mul: toCanvas(p.mul), add: p.add ? toCanvas(p.add) : null };
}
// the light map over the view rect of the world canvas
function nightPass(c, A, v) {
  if (!A.night) return;
  const x = Math.max(0, v.x);
  const y = Math.max(0, v.y);
  const w = Math.min(A.WW, v.x + v.w) - x;
  const h = Math.min(A.WH, v.y + v.h) - y;
  if (w <= 0 || h <= 0) return;
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.drawImage(A.night.mul, x, y, w, h, x, y, w, h);
  if (A.night.add) {
    c.globalCompositeOperation = 'lighter';
    c.drawImage(A.night.add, x, y, w, h, x, y, w, h);
  }
  c.restore();
}
// start baking a map in the background (no-op if baked or under way)
function prebake(id) {
  const key = artKey(id);
  if (artCache.has(key) || artWait.has(key) || !baker) return artWait.get(key)?.p || Promise.resolve();
  const a = bakeArgs(id);
  let done;
  const p = new Promise((res) => (done = res)).then((d) => {
    artWait.delete(key);
    if (d.error) {
      console.error('bake', d.error);
      return;
    }
    if (artKey(id) === key) keepArt(key, buildArt(id, a.WW, a.WH, d.m, d.people));
  });
  artWait.set(key, { p, done });
  baker.postMessage({ key, ...a, throwFrames: THROW_FRAMES });
  return p;
}
// the map's art, ready to use: from the worker if it can, else baked here
async function readyArt(id) {
  if (!artCache.has(artKey(id))) await prebake(id);
  return mapArt(id);
}
// for drawing: the map's art if baked; while a bake is under way, keep showing what is on screen
function shownArt(id) {
  if (!art || artCache.has(artKey(id)) || !baker) return mapArt(id);
  prebake(id);
  return art;
}
function mapArt(id) {
  const key = artKey(id);
  let a = artCache.get(key);
  if (!a) {
    const { WW, WH } = bakeArgs(id);
    a = keepArt(key, buildArt(id, WW, WH, renderMap(id, WW, WH, TUNE.hudTop, bakeArgs(id).opts), null));
  }
  if (a !== art) {
    art = a;
    if (wcv.width !== a.WW || wcv.height !== a.WH) {
      wcv.width = a.WW;
      wcv.height = a.WH;
    }
  }
  return art;
}

function mulberry(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// crumb sprites (3 kinds), drawn once
const CRUMB_COLORS = [
  ['#e2b06a', '#a8692e'],
  ['#f0d29a', '#b98444'],
  ['#c98a45', '#7f4c1f'],
  ['#f6d34e', '#a87a10'], // gold
];
// crumbs: 3D dot sprites, 4 kinds (3 + gold) × 2 turns; bread in the air: 8 tumbling frames per kind
let crumbSprites = null;
function buildCrumbs() {
  crumbSprites = [0, 1, 2, 3].map((k) => [0, 1].map((v) => {
    const r = renderCrumb(k, v);
    return { cv: toCanvas(r), ox: r.ox, oy: r.oy };
  }));
}
const tossFrames = new Map();
function tossSprite(kind, k) {
  let fr = tossFrames.get(kind);
  if (!fr) {
    fr = Array.from({ length: FLY_FRAMES }, (_, f) => {
      const r = renderToss(kind, f);
      return { cv: toCanvas(r), ox: r.ox, oy: r.oy };
    });
    tossFrames.set(kind, fr);
  }
  return fr[Math.floor(k * FLY_FRAMES * 1.5) % FLY_FRAMES];
}

let peckBudget = 0;

// ---------- screens ----------
const $ = (id) => document.getElementById(id);
const screens = ['s-home', 's-play', 's-pause'];
let screen = 's-home';
function show(id, instant) {
  const go = () => {
    screens.forEach((s) => ($(s).hidden = s !== id));
    screen = id;
    if (id === 's-home') {
      shopSheet(false);
      renderHome();
    }
  };
  if (instant) return go();
  const f = $('fade');
  f.classList.add('on');
  setTimeout(() => {
    go();
    f.classList.remove('on');
  }, 170);
}
function overlay(id, on) {
  $(id).hidden = !on;
  if (id === 's-pause') screen = on ? 's-pause' : 's-play';
}

// press feedback: sink on press, cancel when dragged off
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (b && !b.disabled) {
    b.classList.add('pressed');
    SND.press();
    haptic(6);
  }
  audio();
});
document.addEventListener('pointerup', () => document.querySelectorAll('.pressed').forEach((b) => b.classList.remove('pressed')));
document.addEventListener('pointercancel', () => document.querySelectorAll('.pressed').forEach((b) => b.classList.remove('pressed')));
document.addEventListener('pointerout', (e) => {
  const b = e.target.closest?.('button');
  if (b && !b.contains(e.relatedTarget)) b.classList.remove('pressed');
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

function onTap(id, fn) {
  let busy = false;
  $(id).addEventListener('click', (e) => {
    if (busy) return;
    busy = true;
    setTimeout(() => (busy = false), 250);
    fn(e);
  });
}

// News has three fixed places (design/ui-read A, 2026-12-17 Jinwoo "추천대로"), one card each at a time,
// the rest waiting in line, so nothing lands on top of anything else:
//   top — something to do now (a rare pigeon, a cat, a pinch; a shop refusal) on a dark strip under the counter
//   low — what just happened (a kind levelled up) on a paper card at the bottom
//   mid — a new kind, the bread made away: a paper card in the middle that stays until tapped
const SLOTS = {
  top: { id: 'toast', q: [], cur: null, h: 0 },
  low: { id: 'catch', q: [], cur: null, h: 0 },
  mid: { id: 'newcatch', q: [], cur: null, h: 0 },
};
// item: { fill(el), ms, key? } — the same key again replaces the waiting (or showing) one; now: ahead of the line
function slotPush(name, item, now = false) {
  const s = SLOTS[name];
  if (item.key) s.q = s.q.filter((x) => x.key !== item.key);
  const same = item.key && s.cur && s.cur.key === item.key;
  if (now || same) {
    if (s.cur && !same && !s.cur.now) s.q.unshift(s.cur);
    item.now = now;
    s.q.unshift(item);
    clearTimeout(s.h);
    s.cur = null;
  } else s.q.push(item);
  // a long wait helps nobody: the oldest waiting ones go
  while (s.q.length > 4) s.q.splice(now ? 1 : 0, 1);
  if (!s.cur) slotNext(name);
}
function slotNext(name) {
  const s = SLOTS[name];
  const el = $(s.id);
  clearTimeout(s.h);
  // hints and level-ups wait while the shop or the aviary covers the square (what they point at is not on
  // screen, and over the shop the bottom card would sit on the refusal strip)
  const i = s.q.findIndex((x) => !((x.hint || x.wait) && (shopOpen || aviaryOpen)));
  s.cur = i < 0 ? null : s.q.splice(i, 1)[0];
  if (!s.cur) {
    el.hidden = true;
    if (s.q.length) s.h = setTimeout(() => !s.cur && slotNext(name), 1000);
    return;
  }
  el.textContent = '';
  s.cur.fill(el);
  el.hidden = false;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
  s.h = setTimeout(() => slotNext(name), s.cur.ms);
}
// star: a hint for something to do (waits its turn); without: the answer to a tap (shown at once)
// the shop or the aviary just covered the square: a waiting kind of card on screen goes back in line
function slotsPark() {
  for (const name in SLOTS) {
    const s = SLOTS[name];
    if (s.cur && (s.cur.hint || s.cur.wait)) {
      s.q.unshift(s.cur);
      s.cur = null;
      slotNext(name);
    }
  }
}
function toast(msg, star = false) {
  slotPush('top', {
    hint: star,
    ms: star ? 2600 : 1600,
    fill(t) {
      if (star) {
        const i = document.createElement('i');
        i.className = 'ico star';
        t.appendChild(i);
      }
      const sp = document.createElement('span');
      sp.textContent = msg;
      t.appendChild(sp);
    },
  }, !star);
}

function bump(el) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

// ---------- home ----------
function renderHome() {
  syncUI();
}
function drawHomeBird(t) {
  const c = $('h-bird').getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, 160, 120);
  c.imageSmoothingEnabled = false;
  const peck = (t % 2.2) > 1.9 ? 1 : 0;
  const sp = pigeonSprite('basic', { dir: 0.5, t, walking: false, peck }, true);
  const k = 3;
  c.drawImage(bareSprite(sp), 80 + sp.ox * k, 100 + sp.oy * k, sp.cv.width * k, sp.cv.height * k);
}

// ---------- round ----------
let g = null;
let paused = false;
const parts = []; // particles
const rings = []; // ability rings { x, y, r0, r1, life, max, color, kind }

let banked = 0; // g.total already added to the save
let saveT = 0;
function startRound(keepCam = false) {
  roundSize = VHI + ':' + ADI;
  if (g) bank();
  const A = mapArt(save.map);
  spanU = M.spanFor(save);
  g = createRound(save, {
    seed: SEED ?? (Date.now() & 0xffffffff),
    w: A.WW,
    h: A.WH,
    blocks: A.blocks,
    tossers: A.tossers,
    walkTop: A.walkTop,
    gaps: A.gaps,
    feederHand,
    endless: true,
    view: walkRect(A, spanU),
    baseArea: rectArea(walkRect(A, 1)),
    trainY: A.trainY,
    sledY: A.sledY,
    decorSpots: A.decorSpots,
  });
  roundFeeders = feederPeople(g.feeders);
  banked = 0;
  pops.length = 0;
  parts.length = 0;
  rings.length = 0;
  paused = false;
  if (keepCam) {
    // same view, new world (map switch, resize): no zoom jump
    const k = Math.min(cam.k, spanU);
    const auto = cam.auto;
    resetCam(A, k);
    cam.auto = auto;
    if (!auto) cam.kT = k;
  } else resetCam(A, spanU); // whole flock from the start (the fade hides the change from home)
  syncUI();
  show('s-play', screen === 's-play' || screen === 's-pause');
  SND.start();
}
// a new map from the shop: the square keeps running while it bakes, then the world swaps in
let switching = null;
function switchMap(id) {
  switching = id;
  readyArt(id).then(() => {
    if (switching !== id || !g || save.map !== id) return;
    switching = null;
    const sheet = shopOpen;
    startRound(true);
    if (sheet) shopSheet(true, sheetMode);
    cv.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  });
}
// bread eaten goes straight into the save
function bank() {
  const d = g.total - banked;
  if (d <= 0) return;
  banked = g.total;
  save.crumbs += d;
  save.earned += d;
  rateBread += d;
}
// bread per second while the square plays, in 15 s windows (for the away earnings)
let rateBread = 0;
let rateSec = 0;
function measure(dt) {
  rateSec += dt;
  if (rateSec < 15) return;
  M.measureRate(save, rateBread, rateSec);
  rateBread = 0;
  rateSec = 0;
}
// off the square with the app open (home, shop, pause, aviary): the same share as time away, so leaving
// the app open never earns less than closing it (2026-12-14 Jinwoo). Wall time, a second at most a step
// (frames are throttled off the square; a gap from a hidden tab is the away card's job)
let idleAt = 0;
let idleBank = 0;
function idleEarn(now) {
  const sec = idleAt ? Math.min(1, (now - idleAt) / 1000) : 0;
  idleAt = now;
  if (sec <= 0 || !(save.rate > 0)) return;
  idleBank += save.rate * M.AWAY_SHARE * sec;
  const n = Math.floor(idleBank);
  if (n < 1) return;
  idleBank -= n;
  save.crumbs += n;
  save.earned += n;
}
// back after a while: the bread earned away, once, with a card
function collectAway() {
  const { gain, sec } = M.awayGain(save, Date.now());
  save.seen = Date.now();
  if (gain <= 0) return;
  save.crumbs += gain;
  save.earned += gain;
  persist();
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  // at the cap: say so (time away past it earns nothing)
  const capped = sec >= M.AWAY_MAX_H * 3600;
  slotPush('mid', {
    ms: 10000,
    fill(el) {
      el.className = 'newcatch pa away';
      el.innerHTML = `<small class="rust">${T('away')}</small><b>${h ? T('awayHM', { h, m }) : T('awayM', { m })}</b><b class="gain"><i class="ico bread"></i>+${fmt(gain)}</b><small>${capped ? T('awayMax', { h: M.AWAY_MAX_H }) : ''}</small><span class="ib big ok"><i class="ico check"></i></span>`;
    },
  });
  setTimeout(() => SND.buy(), 200);
}
// Every number, buy-button state and the shop pulse are derived from the save here, once a
// frame, whatever screen is up (paused, shop open, home): nothing is refreshed by hand elsewhere.
const shownText = new Map();
function setText(id, v) {
  if (shownText.get(id) === v) return;
  shownText.set(id, v);
  $(id).textContent = v;
}
let uiKey = '';
function syncUI() {
  const c = fmt(save.crumbs);
  const f = String(M.ownedTotal(save));
  for (const id of ['p-total', 'sh-crumbs', 'h-crumbs']) setText(id, c);
  const key = `${save.crumbs}|${f}|${shopOpen}|${sheetMode}|${save.maps.length}|${save.aviary.length}|${JSON.stringify(save.breadLv)}|${JSON.stringify(save.up)}|${shopBtns.length}|${save.avNew}|${$('av-tray').hidden}`;
  if (key === uiKey) return;
  uiKey = key;
  if (shopOpen || aviaryOpen) for (const { b, check } of shopBtns) setPoor(b, !check());
  // counts on the buttons (design/ui-read A): how many decor (and the next map) can be bought now;
  // the aviary: new kinds since it was last opened, else a bead when its decor can be bought
  const nShop = M.DECOR.filter((d) => save.maps.includes(d.map) && !save.decor.includes(d.id) && M.decorCostOf(d.id) <= save.crumbs).length + ((M.nextMapCost(save) ?? Infinity) <= save.crumbs ? 1 : 0);
  const nAvDecor = M.AVIARY_DECOR.filter((id) => !save.aviary.includes(id) && M.aviaryCostOf(id) <= save.crumbs).length;
  for (const id of ['b-p-shop', 'b-shop']) badge(id, shopOpen ? 0 : nShop);
  for (const id of ['b-p-av', 'b-av']) {
    badge(id, save.avNew);
    $(id).classList.toggle('dot', !save.avNew && nAvDecor > 0);
  }
  badge('b-av-decor', $('av-tray').hidden ? nAvDecor : 0);
}
function badge(id, n) {
  const b = $(id);
  let el = b.querySelector('.badge');
  if (!n) return void el?.remove();
  if (!el) {
    el = document.createElement('b');
    el.className = 'badge';
    b.appendChild(el);
  }
  el.textContent = n > 9 ? '9+' : String(n);
}

let shopOpen = false;
let sheetMode = 'decor'; // 'decor' (maps and 광장 가꾸기: the only things bought) | 'book' (rare pigeons caught)
function shopSheet(on, mode = 'decor') {
  shopOpen = on;
  if (on) slotsPark();
  if (!on) startDrops();
  if (on) sheetMode = mode;
  uiKey = '';
  $('s-shop').hidden = !on;
  $('s-shop').classList.add('full');
  $('sh-body').classList.add('tg-on');
  if (on) {
    renderShop();
    if (mode === 'book') return void (g && syncUI());
    // a map not yet open, once it is nearly affordable, bakes in the background so buying it is instant
    const m = M.MAPS.filter((x) => !save.maps.includes(x.id)).sort((a, b) => M.mapCostOf(a.id) - M.mapCostOf(b.id))[0];
    if (g && m && save.crumbs >= M.mapCostOf(m.id) * 0.6) prebake(m.id);
  }
  if (g) syncUI();
}

let lastStartle = 0;
let lastClear = 0;
function handleEvents() {
  for (const e of drainEvents(g)) {
    if (e.type === 'eat') {
      for (const c of e.at) {
        for (let i = 0; i < 2; i++) parts.push({ x: c.x, y: c.y, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 40, life: 0.35, kind: c.gold ? 3 : c.kind });
      }
      peckBudget += e.n;
    } else if (e.type === 'land') {
      SND.land();
      for (let i = 0; i < 5; i++) parts.push({ x: e.x + (Math.random() - 0.5) * 10, y: e.y, vx: (Math.random() - 0.5) * 70, vy: -10 - Math.random() * 20, life: 0.35, dust: true });
    } else if (e.type === 'toss') {
      SND.toss();
    } else if (e.type === 'throw') {
      const pe = typeof e.who === 'string' ? roundFeeders[+e.who.slice(1)] : art && art.people[e.who];
      if (pe) {
        pe.throwAt = performance.now() / 1000;
        pe.throwDur = throwDurOf(e.flight);
      }
    } else if (e.type === 'clear') {
      // no number over the pile (2026-12-13 Jinwoo): the gold crumbs and the counter say it
      burst(e.x, e.y, 6); // gold crumbs hop out of the emptied pile
      const now = performance.now();
      if (now - lastClear > 400) {
        lastClear = now;
        SND.clear();
      }
    } else if (e.type === 'startle') {
      for (let i = 0; i < 2; i++) parts.push({ x: e.x, y: e.y - 5, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 30, life: 0.5, feather: true });
      const now = performance.now();
      if (now - lastStartle > 400) {
        lastStartle = now;
        SND.startle();
      }
    } else if (e.type === 'summon') {
      if (Math.random() < 0.35) SND.summon();
      for (let i = 0; i < 4; i++) parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 20, life: 0.4, dust: true });
    } else if (e.type === 'steal') {
      // a duck gobbles: bits of the bread fly from its bill (bread colours)
      for (let i = 0; i < 3; i++) parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 40, vy: -25 - Math.random() * 30, life: 0.4, kind: Math.floor(Math.random() * 3) });
    } else if (e.type === 'gulp') {
      SND.gulp();
      suck(e.x, e.y, e.r); // crumbs drawn into the beak
      haptic(10);
    } else if (e.type === 'shoo') {
      SND.shoo();
      if (e.duck) setTimeout(SND.quack, 60);
      for (let i = 0; i < 6; i++) parts.push({ x: e.x, y: e.y - 6, vx: (Math.random() - 0.5) * 90, vy: -30 - Math.random() * 40, life: 0.6, feather: true });
    } else if (e.type === 'call') {
      SND.call();
      notes(e.x, e.y - 16, 3);
    } else if (e.type === 'lay') {
      SND.lay();
    } else if (e.type === 'hatch') {
      SND.hatch();
      for (let i = 0; i < 6; i++) parts.push({ x: e.x, y: e.y - 3, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 30, life: 0.45, shell: true });
    } else if (e.type === 'gild') {
      const now = performance.now();
      if (now - (handleEvents.gildT || 0) > 600) {
        handleEvents.gildT = now;
        SND.gild();
      }
      sparkles(e.x, e.y, e.r, Math.min(8, 3 + e.n));
    } else if (e.type === 'train') {
      SND.train();
    } else if (e.type === 'kid') {
      SND.kid();
    } else if (e.type === 'sled') {
      SND.sled();
    } else if (e.type === 'wave') {
      SND.wave();
      eventFx.push({ kind: 'foam', x: e.x, y: e.y, len: e.len, t0: performance.now() / 1000, life: 1.3 });
    } else if (e.type === 'balloon') {
      eventFx.push({ kind: 'balloon', x: e.x, y: e.y, t0: performance.now() / 1000, life: e.rise, hue: Math.floor(Math.random() * 4) });
    } else if (e.type === 'pop') {
      SND.pop();
      haptic(12);
      for (let i = 0; i < 10; i++) parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 120, vy: -40 + (Math.random() - 0.5) * 80, life: 0.45, kind: i % 3 });
      fx.push({ kind: 'spark', x: e.x, y: e.y, t: 0, life: 0.35 });
    } else if (e.type === 'signal') {
      SND.signal();
      notes(e.x, e.y - 14, 1);
    } else if (e.type === 'shooAway') {
      SND.shoo();
      if (e.duck) setTimeout(SND.quack, 60);
      for (let i = 0; i < Math.min(12, 4 + e.n * 2); i++) parts.push({ x: e.x + (Math.random() - 0.5) * 30, y: e.y - 6, vx: (Math.random() - 0.5) * 140, vy: -40 - Math.random() * 60, life: 0.7, feather: true });
    } else if (e.type === 'scatter') {
      flutter(Math.min(0.7, 0.35 + e.n * 0.03), Math.min(0.3, 0.14 + e.n * 0.01));
      haptic(10);
      for (let i = 0; i < Math.min(10, e.n * 2); i++) parts.push({ x: e.x + (Math.random() - 0.5) * 30, y: e.y - 4, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 50, life: 0.7, feather: true });
    } else if (e.type === 'catch') {
      const r = M.catchRare(save, e.kind);
      if (r.first) save.avNew = (save.avNew || 0) + 1;
      persist();
      syncSave(g, save);
      widen();
      if (r.first) SND.newKind();
      else SND.catchRare();
      haptic(r.first ? 40 : 25);
      sparkles(e.x, e.y - 6, 22, 8);
      for (let i = 0; i < 10; i++) parts.push({ x: e.x, y: e.y - 6, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 60, life: 0.7, feather: true });
      showCatch(e.kind, r, e.tier);
      if (shopOpen && sheetMode === 'book') renderShop();
      uiKey = '';
      syncUI();
    } else if (e.type === 'critterIn') {
      if (e.kind === 'cat') SND.mew();
      else SND.woof();
      const hk = e.kind;
      if (!save.hints[hk]) {
        save.hints[hk] = true;
        persist();
        toast(T(hk + 'Hint'), true);
      }
    } else if (e.type === 'pounce') {
      SND.mew();
      if (e.n) flutter(Math.min(0.7, 0.35 + e.n * 0.03), Math.min(0.3, 0.14 + e.n * 0.01));
      for (let i = 0; i < Math.min(10, 2 + e.n); i++) parts.push({ x: e.x + (Math.random() - 0.5) * 30, y: e.y - 4, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 50, life: 0.7, feather: true });
    } else if (e.type === 'zoom') {
      SND.woof();
      setTimeout(SND.woof, 170);
    } else if (e.type === 'trample') {
      flutter(Math.min(0.6, 0.3 + e.n * 0.03), Math.min(0.28, 0.12 + e.n * 0.01));
      for (let i = 0; i < Math.min(8, 2 + e.n); i++) parts.push({ x: e.x + (Math.random() - 0.5) * 24, y: e.y - 4, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 50, life: 0.7, feather: true });
    } else if (e.type === 'critterOut') {
      if (e.kind === 'cat') SND.hiss();
      else SND.yelp();
      haptic(12);
    } else if (e.type === 'visitLand') {
      SND.rareIn(e.tier);
      if (e.tier && e.tier !== 'rare') toast(T('tierIn', { t: T('tier_' + e.tier) }), true);
      else if (!save.hints.rare) {
        save.hints.rare = true;
        persist();
        toast(T('rareHint'), true);
      }
    } else if (e.type === 'rain') {
      SND.signal();
    } else if (e.type === 'leave') {
      flutter(0.4, 0.18);
    } else if (e.type === 'arrive') {
      // new pigeons drop in: a coo or a chorus
      const n = Math.min(4, e.n);
      for (let i = 0; i < n; i++) setTimeout(() => coo(0.9 + Math.random() * 0.4, 0.16), 120 + i * 90);
    }
  }
}

// fixK: a set dot scale; the canvas is then cut to the bird and sized at 2 canvas px per CSS px
function birdIcon(look, w, h, fixK = 0) {
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  // whole-dot scale that fits the sprite's drawn pixels
  const sp = pigeonSprite(look, { dir: 0.45, t: 0 }, true);
  const { w: sw, h: sh, data } = sp.r;
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
  for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx++) if (data[(yy * sw + xx) * 4 + 3] > 120) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // an even scale: each dot is a whole number of CSS px (crisp on 2× and 3× screens)
  let k = Math.max(1, Math.floor(Math.min((w * 2) / bw, (h * 2) / bh)));
  if (k > 2) k -= k % 2;
  if (fixK) {
    k = fixK;
    c.width = bw * k;
    c.height = bh * k;
    c.style.width = (bw * k) / 2 + 'px';
    c.style.height = (bh * k) / 2 + 'px';
    const y = c.getContext('2d');
    y.imageSmoothingEnabled = false;
    y.drawImage(bareSprite(sp), x0, y0, bw, bh, 0, 0, bw * k, bh * k);
    return c;
  }
  x.drawImage(bareSprite(sp), x0, y0, bw, bh, Math.round((w * 2 - bw * k) / 2), Math.round((h * 2 - bh * k) / 2), bw * k, bh * k);
  return c;
}

// the map tab: the picked map itself (go there / open it / what it gives), then its decor (광장
// 가꾸기), each at its own fixed price
function renderDecor(body, buyBtn, result) {
  if (!decorMap || !M.MAPS.some((m) => m.id === decorMap)) decorMap = save.map;
  // one row: ◀ this map (go there / open it) ▶ — through the open maps and the next one to open
  {
    const seen = M.MAPS.filter((m, i) => save.maps.includes(m.id) || i === save.maps.length).map((m) => m.id);
    const at = seen.indexOf(decorMap);
    const row = document.createElement('div');
    row.className = 'map-row pa';
    const arrow = (dir) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip arrow' + (dir < 0 ? ' back' : '');
      b.setAttribute('aria-label', dir < 0 ? 'previous map' : 'next map');
      b.innerHTML = '<i class="ico play"></i>';
      const to = seen[at + dir];
      if (!to) b.disabled = true;
      else b.addEventListener('click', () => {
        SND.press();
        decorMap = to;
        renderShop();
      });
      return b;
    };
    const own = save.maps.includes(decorMap);
    const card = document.createElement('div');
    card.className = 'dcell mapc';
    const name = document.createElement('b');
    name.textContent = T(decorMap);
    const ev = document.createElement('div');
    ev.className = 'dbring';
    ev.textContent = T(decorMap + 'R');
    const txt = document.createElement('div');
    txt.className = 'mtxt';
    txt.append(name, ev);
    card.append(txt);
    const mc = M.mapCostOf(decorMap);
    const isHere = own && save.map === decorMap;
    if (isHere) {
      // where you are: said on the count line (design/ui-calm D), nothing to press
    } else if (own) {
      const b = buyBtn(0, () => true, () => result(M.buyMap(save, decorMap)), T('go'));
      fitBoard(b, 'plank');
      card.append(b);
    } else {
      const next = M.mapValue({ maps: [...save.maps, decorMap] }); // the value with one more map open
      // what opening it does: every crumb is worth more (its own line, bread icon, never wraps)
      const val = document.createElement('div');
      val.className = 'mval';
      val.innerHTML = `<i class="ico bread"></i>×${fmt(M.mapValue(save))} → ×${fmt(next)}`;
      txt.append(val);
      const b = buyBtn(mc, () => save.crumbs >= mc, () => result(M.buyMap(save, decorMap)));
      fitBoard(b, 'plank');
      card.append(b);
    }
    // how much of this map is decorated (its own line on the card)
    const all = M.DECOR.filter((d) => d.map === decorMap);
    const n = document.createElement('div');
    n.className = 'decor-n';
    n.textContent = T('decorN', { n: all.filter((d) => save.decor.includes(d.id)).length, m: all.length }) + (isHere ? ' · ' + T('mapHere') : '');
    txt.insertBefore(n, ev.nextSibling);
    row.append(arrow(-1), card, arrow(1));
    body.appendChild(row);
  }
  const grid = document.createElement('div');
  grid.className = 'dgrid pa';
  body.appendChild(grid);
  for (const m of M.MAPS.filter((x) => x.id === decorMap)) {
    const open = save.maps.includes(m.id);
    if (!open) {
      const head = document.createElement('div');
      head.className = 'dmap lock';
      head.innerHTML = `<i class="ico lock"></i>${T('lockedMsg', { m: T(m.id) })}`;
      grid.appendChild(head);
    }
    // cheapest first (the fixed price order): what is left to buy, then what is already here (all bought:
    // the sheet still shows the square's decor, not an empty page)
    for (const boughtPass of [false, true]) {
    if (boughtPass && save.decor.some((id) => M.DECOR.find((x) => x.id === id)?.map === m.id)) {
      const sec = document.createElement('div');
      sec.className = 'dsec';
      sec.textContent = T('decorHere');
      grid.appendChild(sec);
    }
    for (const d of M.decorOrder().map((id) => M.DECOR.find((x) => x.id === id)).filter((x) => x.map === m.id)) {
      const has = save.decor.includes(d.id);
      // bought ones after the ones left (see below)
      if (has && !boughtPass) continue;
      if (!has && boughtPass) continue;
      const cell = document.createElement('div');
      cell.className = 'dcell' + (has ? ' has' : '') + (open ? '' : ' lock');
      const ic = decorIcon(d.id, 60, 52);
      ic.classList.add('dico');
      const bring = document.createElement('div');
      bring.className = 'dbring';
      const nm = document.createElement('span');
      if (d.rare) {
        const lv = M.rareLv(save, d.rare);
        const tier = M.tierOf(d.rare);
        bring.appendChild(lv ? birdIcon(d.rare, 26, 20) : silhouette(d.rare, 26, 20));
        // what it brings, whole: "공작 비둘기 옴"; one never seen above the plain tier: "??? 비둘기 옴"
        nm.textContent = T('bringRare', { r: lv || tier.id === 'rare' ? T(d.rare) : T('unknownBird') });
        bring.classList.add('rare');
      } else {
        // small decor: one more pigeon; once the flock is full, every crumb worth a little more
        if (!has && M.growth(save).flock >= M.MAX_OWNED) {
          bring.appendChild(fitIcon(renderToss('toss', 0), 22, 18));
          nm.textContent = T('bringBonus', { p: Math.round(M.DECOR_BONUS * 100) });
        } else {
          bring.appendChild(birdIcon('basic', 26, 20));
          nm.textContent = T('bringBasic', { n: M.FLOCK_PER_DECOR });
        }
      }
      bring.appendChild(nm);
      const name = document.createElement('b');
      name.textContent = T(d.id);
      cell.append(ic, name, bring);
      if (has) {
        const ok = document.createElement('div');
        ok.className = 'dhas';
        ok.innerHTML = '<i class="ico check"></i>';
        cell.append(ok);
      } else if (open) {
        const cost = M.decorCostOf(d.id);
        cell.append(buyAtCell(cell, buyBtn(cost, () => save.crumbs >= cost, () => buyDecorNow(d.id))));
      }
      grid.appendChild(cell);
    }
    }
  }
}
// a decor bought: on this map it goes down as soon as the map is baked again with it (the
// square keeps running meanwhile), with a puff of dust; another map gets it when visited
function buyDecorNow(id) {
  const r = M.buyDecor(save, id);
  if (!r.ok) {
    SND.denied();
    return void toast(r.reason === 'crumbs' ? T('need', { n: fmtCost(r.need) }) : T(r.reason));
  }
  SND.buy();
  haptic(12);
  persist();
  renderShop();
  syncUI();
  bump($('sh-crumbs').parentElement);
  // the square grows: new pigeons fly in, a new person may step in (any map's decor)
  if (g) {
    syncSave(g, save);
    roundFeeders = feederPeople(g.feeders);
  }
  const d = M.DECOR.find((x) => x.id === id);
  if (!g || d.map !== save.map) return;
  const mapId = save.map;
  // the ground before the first of the buys still to drop (covers their patches until they land)
  if (!decorDrops.length || dropMap !== mapId) {
    decorDrops = [];
    dropBg = art && art.id === mapId ? art.bg : null;
    dropMap = mapId;
  }
  const settle = () => {
    if (!g || save.map !== mapId) return;
    const A = mapArt(mapId);
    setMapBlocks(g, A.blocks, A.decorSpots);
    roundFeeders = feederPeople(g.feeders);
    const s = A.decorSpots[id];
    if (!s) return;
    // it drops once the shop is closed (the sheet covers the square), one after another
    decorDrops.push({ id, s, t0: Infinity });
    if (!shopOpen) startDrops();
  };
  if (baker) prebake(mapId).then(settle);
  else settle();
}

// the catch book on one screen: a grid of every rare pigeon (rarest last), and the one picked
// shown below in full. The rarer tiers keep their name hidden until caught.
let decorMap = null; // the map shown in the decor sheet

// a rare not caught yet: its shape in one dark colour
// decor icons: every decor baked once on a plain floor (in the bake worker when there is one);
// the cut-out props are the icons. Icons asked for before the bake is back are filled in then.
// two sheets: the maps' decor, and the aviary's (bigger cells; baked only once its tab is seen)
const SHEETS = { decorsheet: DECOR_SHEET, aviarysheet: AVIARY_SHEET };
const decorCutsOf = {}; // sheet → { id → prop }
const decorWaiting = { decorsheet: [], aviarysheet: [] };
const sheetOf = (id) => (AVIARY_SHEET.ids.includes(id) ? 'aviarysheet' : 'decorsheet');
function loadDecorCuts(sh) {
  if (decorCutsOf[sh] || artWait.has(sh)) return;
  const S = SHEETS[sh];
  const take = (m) => {
    const cuts = (decorCutsOf[sh] = {});
    for (const p of m.props) if (p.decor) cuts[p.decor] = p;
    for (const [c, id] of decorWaiting[sh].splice(0)) paintDecor(c, id);
  };
  const args = { id: sh, WW: S.W, WH: S.H, top: 0, opts: { decor: S.ids } };
  if (!baker) return take(renderMap(args.id, args.WW, args.WH, 0, args.opts));
  let done;
  const p = new Promise((res) => (done = res)).then((d) => {
    artWait.delete(sh);
    if (!d.error) take(d.m);
    else take(renderMap(args.id, args.WW, args.WH, 0, args.opts)); // made here instead
  });
  artWait.set(sh, { p, done });
  baker.postMessage({ key: sh, ...args, throwFrames: THROW_FRAMES });
}
function paintDecor(c, id) {
  const p = (decorCutsOf[sheetOf(id)] || {})[id];
  if (!p) return;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  // every prop fills about the same share of its icon (QA 2026-12-14: whole-step scaling left many at
  // half the size of their neighbours); the canvas is 2× the css size, so uneven pixel steps don't show
  const k = Math.min(4, Math.min(c.width / p.w, c.height / p.h) * 0.9);
  const w = Math.round(p.w * k);
  const h = Math.round(p.h * k);
  x.drawImage(toCanvas(p), Math.round((c.width - w) / 2), Math.round((c.height - h) / 2), w, h);
}
function decorIcon(id, w, h) {
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const sh = sheetOf(id);
  if (decorCutsOf[sh]) paintDecor(c, id);
  else {
    decorWaiting[sh].push([c, id]);
    loadDecorCuts(sh);
  }
  return c;
}

function silhouette(look, w, h) {
  const c = birdIcon(look, w, h);
  const x = c.getContext('2d');
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#5a4a40';
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

// a kind caught again: the paper card at the bottom (its portrait, name and level, what it does);
// a kind caught for the first time: the card in the middle (tap to close) with its book count
function showNew(kind, tier) {
  const got = M.RARES.filter((x) => M.rareLv(save, x.id) > 0).length;
  slotPush('mid', {
    ms: 10000,
    fill(el) {
      el.className = 'newcatch pa t-' + tier;
      const top = document.createElement('small');
      top.className = 'rust';
      top.textContent = T('newKind');
      const row = document.createElement('div');
      row.className = 'nrow';
      const who = document.createElement('div');
      who.innerHTML = `<b></b><small class="rust"></small><small></small>`;
      who.children[0].textContent = T(kind);
      who.children[1].textContent = T('tier_' + tier);
      who.children[2].textContent = T('aviaryCount', { n: got, m: M.RARES.length });
      row.append(birdIcon(kind, 0, 0, 6), who);
      el.append(top, row, abilityLines(kind));
      const ok = document.createElement('span');
      ok.className = 'ib big ok';
      ok.innerHTML = '<i class="ico check"></i>';
      el.append(ok);
    },
  });
}
// "what it does · per level" on two lines
function abilityLines(kind) {
  const ab = document.createElement('em');
  for (const [i, part] of T(kind + 'S').split(' · ').entries()) {
    const ln = document.createElement('span');
    ln.textContent = part;
    if (i) ln.className = 'per';
    ab.append(ln);
  }
  return ab;
}
function showCatch(kind, r, tier = 'rare') {
  if (r.first) return showNew(kind, tier);
  slotPush('low', {
    key: kind,
    wait: true,
    ms: 2600,
    fill(el) {
      el.className = 'catch pa';
      const tx = document.createElement('div');
      const nm = document.createElement('b');
      nm.textContent = `${T(kind)} ${r.max ? T('max') : T('lvN', { n: r.lv })}`;
      const hd = document.createElement('small');
      hd.className = 'rust';
      hd.textContent = `${T('tier_' + tier)} · ${r.max ? T('rareMax') : T('lvUp')}`;
      const ab = document.createElement('em');
      ab.textContent = T(kind + 'S').split(' · ')[0];
      tx.append(nm, hd, ab);
      el.append(birdIcon(kind, 0, 0, 4), tx);
    },
  });
}

// a person sprite without its ground shadow, at a whole-dot scale that fits w × h
function personIcon(look, w, h) {
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const r = renderPerson({ look, pose: 'stand', dir: Math.PI * 0.62, scale: 1 });
  const d = new Uint8ClampedArray(r.data);
  for (let i = 3; i < d.length; i += 4) if (d[i] < 120) d[i] = 0;
  let x0 = r.w, y0 = r.h, x1 = -1, y1 = -1;
  for (let yy = 0; yy < r.h; yy++) for (let xx = 0; xx < r.w; xx++) if (d[(yy * r.w + xx) * 4 + 3]) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const k = Math.max(1, Math.floor(Math.min((w * 2) / bw, (h * 2) / bh)));
  x.drawImage(toCanvas({ w: r.w, h: r.h, data: d }), x0, y0, bw, bh, Math.round((w * 2 - bw * k) / 2), Math.round((h * 2 - bh * k) / 2), bw * k, bh * k);
  return c;
}
// shop icons from the dot engine, at a whole-dot scale that fits w × h (CSS px, 2 canvas px each)
function fitIcon(r, w, h) {
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const k = Math.max(1, Math.floor(Math.min((w * 2) / r.w, (h * 2) / r.h)));
  x.drawImage(toCanvas(r), Math.round((w * 2 - r.w * k) / 2), Math.round((h * 2 - r.h * k) / 2), r.w * k, r.h * k);
  return c;
}
function breadIcon(id) {
  return fitIcon(renderToss(id, id === 'baguette' ? 7 : 0), 48, 36);
}
// ---------- shop ----------
// buttons of the open shop and whether each can buy now; refreshed as bread comes in
let shopBtns = [];
let buyLock = 0;
function setPoor(b, poor) {
  if (b.classList.contains('poor') === poor) return;
  b.classList.toggle('poor', poor); // still tappable: a tap explains why not
  if (poor) b.setAttribute('aria-disabled', 'true');
  else b.removeAttribute('aria-disabled');
}
// a buy button: bread and price (or a label); greyed while it can't be afforded (shopBtns)
function buyButton(cost, can, onBuy, label) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'buy';
  // the text in its own span so it sinks with the face when pressed
  if (label) b.innerHTML = `<span>${label}</span>`;
  else b.innerHTML = `<span><i class="ico bread"></i>${fmtCost(cost)}</span>`;
  const check = typeof can === 'function' ? can : () => can;
  shopBtns.push({ b, check });
  setPoor(b, !check());
  b.addEventListener('click', () => {
    const now = performance.now();
    if (now < buyLock) return;
    buyLock = now + 160;
    onBuy();
  });
  return b;
}
// the piece itself buys too (the whole cell is the target); the price button sinks as if tapped
function buyAtCell(cell, b) {
  cell.addEventListener('click', (e) => {
    if (b.contains(e.target)) return;
    b.classList.add('pressed');
    setTimeout(() => b.classList.remove('pressed'), 120);
    b.click();
  });
  return b;
}
function renderShop() {
  shopBtns = [];
  uiKey = ''; // new buttons: judge them again on the next syncUI
  const body = $('sh-body');
  const keep = body.scrollTop;
  body.innerHTML = '';
  const sec = (k) => {
    const d = document.createElement('div');
    d.className = 'sec';
    d.textContent = T(k);
    body.appendChild(d);
  };
  // icon well | name + count, description / progress (extra) + buy button
  const card = (icon, name, sub, desc, extra, btn) => {
    const d = document.createElement('div');
    d.className = 'card';
    const ic = document.createElement('div');
    ic.className = 'cico';
    if (icon) ic.appendChild(icon);
    else d.classList.add('noic');
    const cn = document.createElement('div');
    cn.className = 'cn';
    cn.innerHTML = `<span>${name}</span>${sub ? `<small>${sub}</small>` : ''}`;
    const cs = document.createElement('div');
    cs.className = 'cs';
    if (typeof desc === 'string') cs.textContent = desc;
    else if (desc) cs.appendChild(desc);
    const cx = document.createElement('div');
    cx.className = 'cx';
    if (extra) cx.appendChild(extra);
    if (icon) d.append(ic);
    d.append(cn, cs, cx);
    if (btn) d.append(btn);
    body.appendChild(d);
    return d;
  };
  // can: true/false, or a function checked again whenever the bread changes (shopBtns)
  const buyBtn = buyButton;
  const result = (r) => {
    if (r.ok) {
      SND.buy();
      haptic(12);
      persist();
      // the purchase lands in the square right away
      if (g && g.rs.map.id !== save.map) switchMap(save.map);
      else if (g) {
        syncSave(g, save);
        roundFeeders = feederPeople(g.feeders);
        widen();
        // a new feeder steps in with a puff of dust
        for (const f of g.feeders) {
          if (!f.isNew) continue;
          f.isNew = false;
          for (let i = 0; i < 10; i++) parts.push({ x: f.x + (Math.random() - 0.5) * 14, y: f.y - Math.random() * 6, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40, life: 0.5, dust: true });
        }
      }
      renderShop();
      syncUI();
      bump($('sh-crumbs').parentElement);
    } else {
      SND.denied();
      toast(r.reason === 'crumbs' ? T('need', { n: fmtCost(r.need) }) : r.reason === 'locked' ? T('lockedMsg', { m: T(r.map) }) : T(r.reason));
    }
    if (r.ok && r.swapped) toast(T('swapped', { a: T(r.swapped) }));
    if (r.ok && r.gained && r.gained.length) {
      setTimeout(SND.trait, 160);
      for (const id of r.gained) toast(T('newTrait', { n: T(id) }), true);
    }
  };

  body.classList.add('decor');
  // nothing but maps and decor is bought (2026-12-13): the map tab is the shop
  return renderDecor(body, buyBtn, result);
}

// ---------- the aviary (새장, 2026-12-13 Jinwoo): every caught rare lives in a sky garden ----------
// the sheet's second tab: how many live there, a look at the garden (tap: open it), its decor to buy
// the aviary's card for a picked bird (design/ui-read A): portrait, name, tier and level, then one fact
// a line — what it does, per level, where it comes from, how likely
function fillRareInfo(el, id) {
  const r = M.RARES.find((x) => x.id === id);
  const lv = M.rareLv(save, r.id);
  const tier = M.tierOf(r.id);
  const dk = M.decorFor(r.id);
  el.textContent = '';
  const row = document.createElement('div');
  row.className = 'nrow';
  const who = document.createElement('div');
  who.innerHTML = '<b></b><small class="rust"></small>';
  who.children[0].textContent = T(r.id);
  who.children[1].textContent = `${T('tier_' + tier.id)} · ${T('lvN', { n: lv })}`;
  row.append(birdIcon(r.id, 0, 0, 4), who);
  const where = document.createElement('i');
  where.textContent = dk ? `${T(r.map)} · ${T('decorBrings', { d: T(dk.id) })}` : T('rareAt', { m: T(r.map) });
  el.append(row, abilityLines(r.id), where);
  if (tier.odds) {
    const odds = document.createElement('i');
    odds.textContent = T('oddsN', { p: (tier.odds * 100).toFixed(tier.odds < 0.1 ? 1 : 0).replace(/\.0$/, '') + '%' });
    el.append(odds);
  }
}
function buyAviaryNow(id) {
  const r = M.buyAviary(save, id);
  if (!r.ok) {
    SND.denied();
    return void toast(r.reason === 'crumbs' ? T('need', { n: fmtCost(r.need) }) : T(r.reason));
  }
  SND.buy();
  haptic(18);
  persist();
  // the garden with it: baked in the background, then the walkers and seats are set again
  avTray(false);
  ensureAviary().then(() => aviaryOpen && placeAvBirds());
  syncUI();
}
// ---------- the aviary's art ----------
// Baked in a worker of its own (map bakes never wait behind it), in the background once the game
// is idle, and kept between launches (bake-worker.js: IndexedDB, release builds), so opening the
// aviary finds it ready. A finished bake stays as pixels (avDone) until the aviary is drawn, so no
// canvas work lands in a round. After a purchase the art before it is shown until the new one is in.
let avBaker = null; // the aviary's worker: null not started (or closed when idle), false could not start
let avStoreOk = false; // the worker keeps its work in IndexedDB: it can be closed when idle (and the memory freed)
let avJobs = 0;
let avQuitT = 0;
let avDone = null; // { key, a, d }: a bake back from the worker, not made into canvases yet
let avArt = null; // the latest aviary art made (avArt.key: which); shown until the next is ready
const AV_IDLE_QUIT = 20000;
function avWorker() {
  if (avBaker === false) return baker; // the map worker bakes it then (as before)
  if (avBaker) return avBaker;
  if (!baker) return null;
  try {
    avBaker = new Worker(new URL('./bake-worker.js', import.meta.url), { type: 'module' });
  } catch {
    avBaker = false;
    return baker;
  }
  const me = avBaker;
  me.onmessage = (e) => {
    if (e.data.idle) {
      avJobs = Math.max(0, avJobs - 1);
      if (e.data.stored) avStoreOk = true;
      return avIdle();
    }
    const w = artWait.get(e.data.key);
    if (w) w.done(e.data);
  };
  me.onerror = () => {
    if (avBaker !== me) return;
    avBaker = false;
    avJobs = 0;
    for (const [k, w] of [...artWait]) if (k.startsWith('aviary:')) w.done({ error: 'worker' });
  };
  return avBaker;
}
// the aviary's worker, idle and with its work kept: closed a while after, unless the aviary is open
function avIdle() {
  clearTimeout(avQuitT);
  if (!avBaker || avJobs > 0 || !avStoreOk || aviaryOpen) return;
  avQuitT = setTimeout(() => {
    if (!avBaker || avJobs > 0 || aviaryOpen) return;
    avBaker.terminate();
    avBaker = null;
  }, AV_IDLE_QUIT);
}
// the bake for the aviary as it is now (save.aviary, screen size); no-op if ready or under way
function avBake() {
  const key = artKey('aviary');
  if (avReady()) return Promise.resolve({});
  if (artWait.has(key)) return artWait.get(key).p;
  const w = avWorker();
  if (!w) return Promise.resolve({ error: 'worker' });
  const a = bakeArgs('aviary');
  let done;
  const p = new Promise((res) => (done = res)).then((d) => {
    artWait.delete(key);
    if (d.error) {
      console.error('bake', d.error);
      return d;
    }
    if (artKey('aviary') === key) avDone = { key, a, d };
    return d;
  });
  artWait.set(key, { p, done });
  clearTimeout(avQuitT);
  if (w === avBaker) avJobs++;
  w.postMessage({ key, ...a, throwFrames: THROW_FRAMES, store: w === avBaker, devStore: qs.has('avstore') });
  return p;
}
// the art for the aviary as it is now is made (or back from the worker)
function avReady() {
  const key = artKey('aviary');
  return avArt?.key === key || avDone?.key === key;
}
function aviaryArt() {
  // a bake back from the worker becomes canvases when the aviary first needs it
  if (avDone) {
    const { key, a, d } = avDone;
    avDone = null;
    avArt = Object.assign(buildArt('aviary', a.WW, a.WH, d.m, d.people), { key, h: a.opts.coreH, ad: a.opts.adBottom });
  }
  if (avArt?.key === artKey('aviary')) return avArt;
  // while the next one bakes (a purchase): the one before, if made for this screen size
  return avArt && avArt.h === VHI && avArt.ad === ADI ? avArt : null;
}
// in the background, once the game has settled: the aviary is ready before it is opened
function avPrebake() {
  if (avReady() || artWait.has(artKey('aviary'))) return;
  if (document.hidden) return void setTimeout(avPrebake, 5000);
  // the map worker busy (a map or decor sheet baking): later, so the two do not crowd the phone
  if (artWait.size) return void setTimeout(avPrebake, 3000);
  avBake();
}

let aviaryOpen = false;
let avBirds = [];
let avPick = null;
let avZoom = 1;
let avCx = 0;
let avCy = 0;
const AV_TIER = { myth: 0, legend: 1, epic: 2, rare: 3 };
function openAviary() {
  // the garden takes the whole screen (the round waits); closing it goes back to where it was
  if (shopOpen) shopSheet(false);
  aviaryOpen = true;
  slotsPark();
  avTray(false);
  document.body.classList.add('av');
  if (save.avNew) {
    save.avNew = 0;
    persist();
  }
  avPick = null;
  avZoom = 1;
  avCx = null;
  $('aviary').hidden = false;
  $('av-card').hidden = true;
  avBirds = [];
  $('av-count').textContent = '…';
  clearTimeout(avQuitT);
  ensureAviary().then(() => aviaryOpen && placeAvBirds());
}
// the garden's art: from the bake worker; if the worker fails or is still not back after 15 s (a slow
// or short-of-memory phone), it is made here instead (the screen waits a moment) rather than staying sky
// While a purchase's bake runs, the art before it stays on screen: no timeout then, only a failed worker
// makes it here.
function ensureAviary() {
  if (avReady()) return Promise.resolve();
  const here = () => {
    if (avReady()) return;
    const a = bakeArgs('aviary');
    avArt = Object.assign(buildArt('aviary', a.WW, a.WH, renderMap('aviary', a.WW, a.WH, a.top, a.opts), null), { key: artKey('aviary') });
  };
  if (!baker) return Promise.resolve(here());
  const shown = !!aviaryArt();
  return Promise.race([avBake(), ...(shown ? [] : [new Promise((r) => setTimeout(r, 15000))])]).then((d) => {
    if (!avReady() && (!shown || d?.error)) here();
  });
}
// the rarest sit up on the seats (pedestals, arch tops); the rest walk the island
function placeAvBirds() {
  const A = aviaryArt();
  if (!A) return;
  const got = M.RARES.filter((r) => M.rareLv(save, r.id) > 0);
  $('av-count').textContent = T('aviaryCount', { n: got.length, m: M.RARES.length });
  if (avCx == null) {
    // start on the main island (the first walk ellipse)
    const w0 = avWalks(A)[0];
    avCx = w0.cx;
    avCy = w0.cy;
  }
  avBirds = [];
  const seats = [...A.perches];
  const kinds = [...got].sort((a, b) => AV_TIER[a.tier] - AV_TIER[b.tier]);
  kinds.forEach((r, i) => {
    const seat = r.tier !== 'rare' && seats.length ? seats.shift() : null;
    const wi = avIslandPick(A);
    const at = seat || avSpot(A, null, wi);
    avBirds.push({ id: i + 1, look: r.id, x: at.x, y: at.y, h: seat ? seat.h : 0, z: 0, home: seat, seat: !!seat, wi: seat ? 0 : wi, tx: at.x, ty: at.y, wait: Math.random() * 3, dir: Math.random() * 6.28, peck: 0, fly: null, path: null, fast: 1, glint: r.tier === 'legend' || r.tier === 'myth' });
  });
  if (!got.length) {
    $('av-card').hidden = false;
    $('av-card').innerHTML = `<em>${T('aviaryEmpty')}</em>`;
  }
}
function closeAviary() {
  aviaryOpen = false;
  avIdle();
  $('aviary').hidden = true;
  document.body.classList.remove('av');
  avTray(false);
  uiKey = '';
}
// the aviary's decor, bought inside it: unbought ones, cheapest first
function avTray(on) {
  $('av-tray').hidden = !on;
  $('b-av-decor').hidden = on;
  if (on) $('av-card').hidden = true;
  uiKey = '';
  if (!on) return;
  shopBtns = [];
  const body = $('av-tray-body');
  body.innerHTML = '';
  const left = M.AVIARY_DECOR.filter((id) => !save.aviary.includes(id));
  const bonus = save.aviary.length ? `<small>${T('aviaryBonus', { p: Math.round((M.aviaryBonus(save) - 1) * 100) })}</small>` : '';
  $('av-tray-n').innerHTML = `<b>${T('aviary')} ${save.aviary.length}/${M.AVIARY_DECOR.length}</b>${bonus}`;
  const grid = document.createElement('div');
  grid.className = 'dgrid pa';
  body.appendChild(grid);
  for (const id of left) {
    const cell = document.createElement('div');
    cell.className = 'dcell';
    const ic = decorIcon(id, 60, 52);
    ic.classList.add('dico');
    const name = document.createElement('b');
    name.textContent = T(id);
    const cost = M.aviaryCostOf(id);
    cell.append(ic, name, buyAtCell(cell, buyButton(cost, () => save.crumbs >= cost, () => buyAviaryNow(id))));
    grid.appendChild(cell);
  }
}
// a free spot to walk to: inside a walk ellipse (api.walk: one or a list), clear of the props
function avWalks(A) {
  const w = A.walk || { cx: A.WW / 2, cy: A.WH / 2, rx: A.WW * 0.4, ry: A.WH * 0.3 };
  return Array.isArray(w) ? w : [w];
}
// a random island, the bigger ones more often
function avIslandPick(A) {
  const ws = avWalks(A);
  let r = Math.random() * ws.reduce((n, w) => n + w.rx * w.ry, 0);
  for (let i = 0; i < ws.length; i++) if ((r -= ws[i].rx * ws[i].ry) <= 0) return i;
  return 0;
}
// the island (walk ellipse) a point is on, or -1
function avIslandAt(A, x, y) {
  return avWalks(A).findIndex((w) => ((x - w.cx) / w.rx) ** 2 + ((y - w.cy) / w.ry) ** 2 <= 1.05);
}
function avSpot(A, near, wi) {
  const ws = avWalks(A);
  if (wi == null) {
    const on = near ? avIslandAt(A, near.x, near.y) : -1;
    wi = on >= 0 ? on : 0;
  }
  const w = ws[wi] || ws[0];
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.92;
    const x = w.cx + Math.cos(a) * w.rx * r;
    const y = w.cy + Math.sin(a) * w.ry * r;
    if (!A.blocks.some((b) => ((x - b.x) / (b.rx + 6)) ** 2 + ((y - b.y) / (b.ry + 4)) ** 2 < 1)) return { x, y };
  }
  return { x: w.cx, y: w.cy };
}
// birds at play: amble and peck; now and then cross a bridge to the next island, fly off to another
// island or up onto a roof (landings), chase a neighbour a few steps, flutter on the spot. The prize birds
// sit on their seats, fly a round now and then and come back.
function avStep(A, b, t, dt) {
  if (b.fly) {
    const f = b.fly;
    f.k += dt / f.dur;
    const k = Math.min(1, f.k);
    b.x = f.x0 + (f.x1 - f.x0) * k;
    b.y = f.y0 + (f.y1 - f.y0) * k;
    b.h = f.h0 + (f.h1 - f.h0) * k;
    b.z = Math.sin(Math.PI * k) * f.arc;
    b.dir = Math.atan2((f.y1 - f.y0) * 2, f.x1 - f.x0);
    if (k >= 1) {
      b.fly = null;
      b.z = 0;
      b.seat = !!f.seat;
      b.wi = f.wi;
      b.wait = f.seat ? 6 + Math.random() * 14 : 0.8 + Math.random() * 2.5;
    }
    return;
  }
  if (b.hop > 0) {
    b.hop -= dt;
    b.z = Math.max(0, Math.sin((1 - b.hop / 0.5) * Math.PI) * 5);
    if (b.hop <= 0) b.z = 0;
  }
  if (b.wait > 0) {
    b.wait -= dt;
    b.peck = !b.seat && b.wait > 0.4 && Math.sin(t * 9 + b.id) > 0.6 ? 1 : 0;
    if (b.wait <= 0) avNext(A, b);
    return;
  }
  const dx = b.tx - b.x;
  const dy = b.ty - b.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    if (b.path && b.path.length) {
      const n = b.path.shift();
      b.tx = n.x;
      b.ty = n.y;
      if (n.wi != null) b.wi = n.wi;
      return;
    }
    b.path = null;
    b.fast = 1;
    b.wait = 1.2 + Math.random() * 3.5;
    return;
  }
  const sp = 22 * b.fast * dt;
  b.x += (dx / d) * Math.min(sp, d);
  b.y += (dy / d) * Math.min(sp, d);
  b.dir = Math.atan2(dy * 2, dx);
}
function avFly(A, b, to, seat, wi) {
  const dist = Math.hypot(to.x - b.x, (to.y - b.y) * 1.4);
  b.peck = 0;
  b.fly = { x0: b.x, y0: b.y, h0: b.h, x1: to.x, y1: to.y, h1: to.h || 0, k: 0, dur: 0.6 + dist / 110, arc: 14 + dist * 0.18, seat, wi };
  b.seat = false;
  b.path = null;
}
function avNext(A, b) {
  const r = Math.random();
  // a prize bird: mostly stays on its seat, sometimes flies a round and comes back
  if (b.home) {
    if (b.seat) {
      if (r < 0.35) avFly(A, b, avSpot(A, null, avIslandPick(A)), false, null);
      else b.wait = 4 + Math.random() * 10;
      return;
    }
    if (r < 0.3) return void avFly(A, b, b.home, true, 0);
  }
  const ws = avWalks(A);
  const bridges = A.bridges || [];
  const lands = A.landings || [];
  const here = b.wi ?? 0;
  if (r < 0.14 && bridges.length) {
    // walk across a bridge from this island (one end on it) to the other
    const opts = bridges.filter((g) => g.a === here || g.b === here);
    if (opts.length) {
      const g = opts[Math.floor(Math.random() * opts.length)];
      const fwd = g.a === here;
      const s = fwd ? { x: g.x0, y: g.y0 } : { x: g.x1, y: g.y1 };
      const e = fwd ? { x: g.x1, y: g.y1 } : { x: g.x0, y: g.y0 };
      const other = fwd ? g.b : g.a;
      const end = avSpot(A, null, other);
      b.tx = s.x;
      b.ty = s.y;
      b.path = [{ x: e.x, y: e.y, wi: other }, end];
      return;
    }
  }
  if (r < 0.26 && ws.length > 1) {
    // fly to another island, or up onto a roof or a landmark top
    if (lands.length && Math.random() < 0.35) {
      const l = lands[Math.floor(Math.random() * lands.length)];
      const wi = avIslandAt(A, l.x, l.y);
      return void avFly(A, b, l, false, wi >= 0 ? wi : here);
    }
    let wi = avIslandPick(A);
    if (wi === here) wi = (wi + 1) % ws.length;
    return void avFly(A, b, avSpot(A, null, wi), false, wi);
  }
  if (b.h > 0) {
    // on a roof: hop back down to the lawn of its island
    return void avFly(A, b, avSpot(A, null, here), false, here);
  }
  if (r < 0.34) {
    // chase a neighbour on the same island a few steps (it scoots off)
    const o = avBirds.find((x) => x !== b && !x.fly && !x.seat && x.wi === here && Math.hypot(x.x - b.x, x.y - b.y) < 60);
    if (o) {
      b.tx = o.x;
      b.ty = o.y;
      b.fast = 2.2;
      const away = avSpot(A, null, here);
      o.tx = away.x;
      o.ty = away.y;
      o.wait = 0;
      o.fast = 2.4;
      o.hop = 0.5;
      return;
    }
  }
  if (r < 0.42) {
    // a flutter on the spot
    b.hop = 0.5;
    b.wait = 0.8;
    return;
  }
  const to = avSpot(A, null, here);
  b.tx = to.x;
  b.ty = to.y;
}
// the aviary camera: zoom from the whole garden (fits the screen) to 4×, pan anywhere in it
const AV_ZMAX = 4;
// zoomed all the way out the whole garden is in view (sky around it)
const avZmin = (A) => Math.min(1, VW / A.WW, VHI / A.WH);
function avView(A) {
  avZoom = Math.max(avZmin(A), Math.min(AV_ZMAX, avZoom));
  const w = VW / avZoom;
  const h = VHI / avZoom;
  avCx = w >= A.WW ? A.WW / 2 : Math.max(w / 2, Math.min(A.WW - w / 2, avCx));
  avCy = h >= A.WH ? A.WH / 2 : Math.max(h / 2, Math.min(A.WH - h / 2, avCy));
  return { x: avCx - w / 2, y: avCy - h / 2, w, h };
}
// zoom to k keeping the garden point under the screen point (px, py) where it is
function avZoomAt(A, px, py, k) {
  const v = avView(A);
  const wx = v.x + ((px - OX) / (VW * SCALE)) * v.w;
  const wy = v.y + (py / (VHI * SCALE)) * v.h;
  avZoom = Math.max(avZmin(A), Math.min(AV_ZMAX, k));
  const w = VW / avZoom;
  const h = VHI / avZoom;
  avCx = wx - ((px - OX) / (VW * SCALE) - 0.5) * w;
  avCy = wy - (py / (VHI * SCALE) - 0.5) * h;
}
function renderAviary(c, t, dt) {
  const A = aviaryArt();
  if (!A) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#9cc4e8';
    ctx.fillRect(0, 0, cv.width, cv.height);
    return;
  }
  for (const b of avBirds) avStep(A, b, t, dt);
  const v = avView(A);
  const vr = { x: Math.floor(v.x), y: Math.floor(v.y), w: Math.ceil(v.w) + 1, h: Math.ceil(v.h) + 1 };
  drawScene(c, A, t, (list) => {
    for (const b of avBirds) {
      // flying ones over everything on the ground; seated / roof ones just in front of what they sit on
      list.push({ y: b.y + (b.fly && b.z > 6 ? 4000 : b.seat || b.h > 0 ? 2 : 0), draw: () => {
        const flying = b.fly ? b.z : b.hop > 0 ? b.z : 0;
        const sp = pigeonSprite(b.look, { dir: b.seat ? Math.PI / 2 + Math.sin(t * 0.4 + b.id) * 0.6 : b.dir, t, seed: (b.id * 0.618) % 1, walking: !b.seat && !b.fly && b.wait <= 0, peck: b.peck, z: b.fly ? Math.max(3, flying) : b.hop > 0 ? 3 : 0 });
        if (!sp) return;
        // the flying sprite is already 3 up (like drawBird)
        c.drawImage(sp.cv, Math.round(b.x) + sp.ox, Math.round(b.y - b.h * 0.866 - (flying > 0 ? Math.max(0, flying - 3) : 0)) + sp.oy);
        const top = b.y - b.h * 0.866 - (flying > 0 ? Math.max(0, flying - 3) : 0);
        if (b.glint && Math.sin(t * 2.4 + b.id) > 0.4) {
          const im = fxImg('spark2');
          c.drawImage(im.cv, Math.round(b.x + 7), Math.round(top - 18));
        }
        if (avPick === b) {
          const im = fxImg('arrow');
          c.drawImage(im.cv, Math.round(b.x - im.w / 2), Math.round(top - 30 - Math.abs(Math.sin(t * 4)) * 3));
        }
      } });
    }
  }, [], vr);
  // (drawScene's list items with draw(): see below)
  nightPass(c, A, vr);
  // around the garden (zoomed out past its edges): its own sky colour
  if (!A.skyFill) {
    const p = A.bg.getContext('2d').getImageData(2, 2, 1, 1).data;
    A.skyFill = `rgb(${p[0]},${p[1]},${p[2]})`;
  }
  blit(v, A.skyFill, A.WW, A.WH);
}
// touches: drag to look around, pinch (or wheel) to zoom about the fingers, double tap to zoom in / back out,
// tap a bird for its card
{
  const el = $('aviary');
  const pts = new Map();
  let start = null;
  let moved = 0;
  let lastTap = 0;
  let tapT = 0;
  const snap = () => ({ cx: avCx, cy: avCy, zoom: avZoom, pts: [...pts.values()].map((p) => ({ ...p })) });
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, .av-card, .av-tray')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
    if (pts.size === 1) moved = 0;
    start = snap();
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const A = aviaryArt();
    if (!A) return;
    const list = [...pts.values()];
    const was = start.pts;
    if (list.length >= 2 && was.length >= 2) {
      // pinch: the zoom from the finger spread, the middle point follows the fingers
      const d0 = Math.hypot(was[0].x - was[1].x, was[0].y - was[1].y);
      const d1 = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const m0 = { x: (was[0].x + was[1].x) / 2, y: (was[0].y + was[1].y) / 2 };
      const m1 = { x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2 };
      avCx = start.cx;
      avCy = start.cy;
      avZoom = start.zoom;
      if (d0 > 10) avZoomAt(A, m0.x, m0.y, (start.zoom * d1) / d0);
      const k = (VW * SCALE) / (VW / avZoom);
      avCx -= (m1.x - m0.x) / k;
      avCy -= (m1.y - m0.y) / k;
      moved = 99;
    } else if (list.length === 1 && was.length >= 1) {
      const dx = list[0].x - was[0].x;
      const dy = list[0].y - was[0].y;
      moved = Math.max(moved, Math.hypot(dx, dy));
      const k = (VW * SCALE) / (VW / avZoom);
      avCx = start.cx - dx / k;
      avCy = start.cy - dy / k;
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size) return void (start = snap());
    start = null;
    if (moved >= 8) return;
    const now = performance.now();
    const A = aviaryArt();
    if (A && now - lastTap < 300) {
      // double tap: in 2× there, or back out to the whole garden
      lastTap = 0;
      clearTimeout(tapT);
      avZoomAt(A, e.clientX, e.clientY, avZoom > 1.4 ? avZmin(A) : avZoom * 2);
      return;
    }
    lastTap = now;
    // a single tap (no second one coming): the bird's card
    const tx = e.clientX;
    const ty = e.clientY;
    clearTimeout(tapT);
    tapT = setTimeout(() => avTap(tx, ty), 280);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => {
    const A = aviaryArt();
    if (!A) return;
    e.preventDefault();
    avZoomAt(A, e.clientX, e.clientY, avZoom * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
}
function avTap(px, py) {
  const A = aviaryArt();
  if (!A || !avBirds.length) return; // nobody here yet: the 'catch rares' line stays
  const v = avView(A);
  const k = (VW * SCALE) / v.w;
  const x = v.x + (px - OX) / k;
  const y = v.y + py / k;
  let best = null;
  let bd = 22 / Math.sqrt(avZoom);
  for (const b of avBirds) {
    const d = Math.hypot(b.x - x, b.y - b.h * 0.866 - (b.fly ? b.z : 0) - 6 - y);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  avPick = best;
  $('av-card').hidden = !best;
  if (best) {
    SND.press();
    coo(1, 0.12);
    fillRareInfo($('av-card'), best.look);
  }
}
onTap('b-av-close', () => {
  SND.press();
  closeAviary();
});

// ---------- settings ----------
function syncSettings() {
  $('t-sfx').checked = save.settings.sfx;
  $('t-vib').checked = save.settings.vib;
  $('ver').textContent = 'v' + VERSION;
}
['sfx', 'vib'].forEach((k) =>
  $('t-' + k).addEventListener('change', (e) => {
    save.settings[k] = e.target.checked;
    persist();
    if (k === 'sfx' && e.target.checked) SND.press();
  }),
);
function openSettings() {
  syncSettings();
  $('m-settings').hidden = false;
}
$('m-settings').addEventListener('click', (e) => {
  if (e.target.id === 'm-settings') $('m-settings').hidden = true;
});
onTap('b-set-close', () => ($('m-settings').hidden = true));
let confirmCb = null;
function confirmBox(text, cb) {
  $('c-text').textContent = text;
  confirmCb = cb;
  $('m-confirm').hidden = false;
}
onTap('b-c-no', () => ($('m-confirm').hidden = true));
onTap('b-c-yes', () => {
  $('m-confirm').hidden = true;
  confirmCb?.();
});
$('m-confirm').addEventListener('click', (e) => {
  if (e.target.id === 'm-confirm') $('m-confirm').hidden = true;
});

// ---------- buttons ----------
onTap('b-play', () => startRound());
onTap('b-shop', () => {
  startRound();
  shopSheet(true);
});
onTap('b-settings', openSettings);
onTap('b-p-shop', () => shopSheet(!shopOpen, 'decor'));
// the aviary: its own button under the square's (play) and beside it (home)
for (const id of ['b-p-av', 'b-av']) {
  onTap(id, () => {
    SND.press();
    openAviary();
  });
}
$('b-av-decor').appendChild(decorIcon('flowerhill', 40, 40)).classList.add('di');
onTap('b-av-decor', () => {
  SND.press();
  avTray(true);
});
onTap('b-av-tray-x', () => avTray(false));
onTap('newcatch', () => slotNext('mid'));
onTap('b-shop-back', () => shopSheet(false));
onTap('b-pause', () => pause(true));
onTap('b-p-resume', () => pause(false));
onTap('b-p-settings', openSettings);
onTap('b-p-home', () => {
  // bread is banked as it is eaten: nothing to lose
  shopBeforePause = false;
  bank();
  persist();
  overlay('s-pause', false);
  paused = false;
  g = null;
  show('s-home');
});

let shopBeforePause = false;
function pause(on) {
  if (!g || g.phase !== 'play') return;
  if (on && screen !== 's-play') return;
  paused = on;
  if (on) {
    shopBeforePause = shopOpen;
    if (shopOpen) shopSheet(false);
  }
  overlay('s-pause', on);
  if (!on) relayout(); // the screen size may have changed while paused
  if (!on && shopBeforePause) {
    shopBeforePause = false;
    shopSheet(true);
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return void collectAway();
  if (document.hidden) {
    save.seen = Date.now();
    if (g) bank();
    persist();
    if (screen === 's-play') pause(true);
    suspendAudio();
  }
});
window.addEventListener('pagehide', () => screen === 's-play' && pause(true));
// the screen stays on while the square is open (an idle game is watched without touching); the
// iOS app also turns the idle timer off natively
let wake = null;
async function keepAwake() {
  if (document.hidden || wake || !navigator.wakeLock) return;
  try {
    wake = await navigator.wakeLock.request('screen');
    wake.addEventListener('release', () => (wake = null));
  } catch {}
}
document.addEventListener('visibilitychange', () => !document.hidden && keepAwake());
document.addEventListener('pointerdown', keepAwake, { once: true });
keepAwake();

// ---------- render ----------
function litShape(c, path, base, dark, light) {
  // path(): builds the shape; dark underside, base, light top-left band
  c.save();
  path();
  c.clip();
  c.fillStyle = dark;
  c.fill();
  c.translate(-0.6, -1.1);
  path();
  c.fillStyle = base;
  c.fill();
  if (light) {
    c.translate(-0.8, -1.4);
    c.globalAlpha = 0.55;
    path();
    c.clip();
    c.translate(1.4, 2.4);
    path();
    c.fillStyle = light;
    c.fill();
  }
  c.restore();
}
function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
// the map with its props and people, plus whatever `extra` adds, sorted by ground y
// v: the map rect to draw (props and people outside it are skipped)
function drawScene(c, A, t, extra, feeders = [], v = { x: 0, y: 0, w: A.WW, h: A.WH }) {
  c.fillStyle = '#2b2430';
  c.fillRect(v.x, v.y, v.w, v.h);
  const bx = Math.max(0, v.x);
  const by = Math.max(0, v.y);
  const bw = Math.min(A.WW, v.x + v.w) - bx;
  const bh = Math.min(A.WH, v.y + v.h) - by;
  if (bw > 0 && bh > 0) c.drawImage(A.bg, bx, by, bw, bh, bx, by, bw, bh);
  // a decor dropping in: the new ground has it (and its shadow) baked in, so the ground from before
  // the buy covers that patch until it lands
  for (const d of dropBg && dropMap === A.id ? decorDrops : []) {
    const pr = A.props.find((q) => q.decor === d.id);
    if (pr) {
      const f = pr.still;
      const x = Math.max(0, f.x - 40);
      const y = Math.max(0, f.y - 10);
      const w = Math.min(A.WW, f.x + f.cv.width + 60) - x;
      const h = Math.min(A.WH, f.y + f.cv.height + 24) - y;
      if (performance.now() / 1000 - d.t0 < DROP.fall) c.drawImage(dropBg, x, y, w, h, x, y, w, h);
    }
  }
  const list = [];
  const x1 = v.x + v.w;
  const y1 = v.y + v.h;
  for (const pr of A.props) {
    const f = pr.still;
    if (f.x > x1 || f.y > y1 || f.x + f.cv.width < v.x || f.y + f.cv.height < v.y) continue;
    list.push({ y: pr.y, pr });
  }
  const near = (pe) => pe.x > v.x - 40 && pe.x < x1 + 40 && pe.y > v.y - 10 && pe.y < y1 + 90;
  for (const pe of A.people) if (near(pe)) list.push({ y: pe.sortY ?? pe.y, pe });
  for (const pe of feeders) if (near(pe)) list.push({ y: pe.y, pe });
  if (extra) extra(list);
  list.sort((a, b) => a.y - b.y);
  for (const it of list) {
    if (it.pr) {
      const pr = it.pr;
      const f = pr.frames && pr.frames.length ? pr.frames[Math.floor(((t % pr.period) / pr.period) * pr.frames.length) % pr.frames.length] : pr.still;
      const d = pr.decor && dropMap === A.id ? decorDrops.find((q) => q.id === pr.decor) : null;
      if (d) drawDrop(c, f, d, performance.now() / 1000 - d.t0);
      else c.drawImage(f.cv, f.x, f.y);
    } else if (it.pe) {
      const pe = it.pe;
      const k = (t - pe.throwAt) / pe.throwDur;
      // a pacing feeder follows its spot in the round and walks while it moves
      const gf = pe.up && g && g.feeders ? g.feeders[pe.i] : null;
      if (gf) pe.y = gf.y;
      const walkPf = gf && gf.walk ? (gf.walk > 0 ? pe.down : pe.up) : null;
      const f = pe.tf && k >= 0 && k < 1 ? pe.tf[Math.min(THROW_FRAMES - 1, Math.floor(k * THROW_FRAMES))] : walkPf ? frameAt(walkPf, t) : frameAt(pe.pf, t);
      c.drawImage(f.cv, Math.round(pe.x) + f.ox, Math.round(pe.y) + f.oy);
    } else it.draw();
  }
  if (A.overlay) A.overlay(c, t);
}

// a decor just bought drops in: falls from above, squashes on landing, one small hop, settles
const DROP = { fall: 0.42, hop: 0.3, from: 90 };
// decor bought and dropping in: { id, s: its spot, t0 } (t0 Infinity: waits for the shop to close)
let decorDrops = [];
let dropBg = null;
let dropMap = null;
function startDrops() {
  const now = performance.now() / 1000;
  let i = 0;
  for (const d of decorDrops) {
    if (d.t0 !== Infinity) continue;
    d.t0 = now + 0.25 + i * 0.35;
    const mapId = dropMap;
    setTimeout(() => {
      if (!g || save.map !== mapId) return;
      SND.land();
      haptic(18);
      for (let k = 0; k < 18; k++) parts.push({ x: d.s.x + (Math.random() - 0.5) * 44, y: d.s.y - Math.random() * 6, vx: (Math.random() - 0.5) * 110, vy: -25 - Math.random() * 45, life: 0.6, dust: true });
      // the pigeons right by it hop away and come back
      scatter(g, d.s.x, d.s.y, 34);
    }, (d.t0 - now + DROP.fall) * 1000);
    i++;
  }
}
function drawDrop(c, f, d, k) {
  if (k < 0) return;
  const w = f.cv.width;
  const h = f.cv.height;
  let dy = 0;
  let sx = 1;
  let sy = 1;
  if (k < DROP.fall) {
    const u = k / DROP.fall;
    dy = -DROP.from * (1 - u * u); // gravity: slow at the top, fast at the bottom
    sy = 1.08;
    sx = 0.94;
  } else if (k < DROP.fall + DROP.hop) {
    const u = (k - DROP.fall) / DROP.hop;
    const sq = Math.max(0, 1 - u * 4); // squash right at the landing
    sx = 1 + 0.16 * sq;
    sy = 1 - 0.18 * sq;
    dy = -10 * Math.sin(Math.min(1, Math.max(0, (u - 0.2) / 0.8)) * Math.PI); // a small hop
  } else {
    decorDrops = decorDrops.filter((q) => q !== d);
    if (!decorDrops.length) dropBg = null;
  }
  const dw = Math.round(w * sx);
  const dh = Math.round(h * sy);
  c.drawImage(f.cv, Math.round(f.x + (w - dw) / 2), Math.round(f.y + h - dh + dy), dw, dh);
}

function render(dt, now) {
  const t = now / 1000;
  bakeBudget = 10;
  const c = wc;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.imageSmoothingEnabled = false;
  if (aviaryOpen) return renderAviary(c, t, dt);
  if (!g || screen === 's-home') {
    // the chosen map, idle, behind home: the core at span 1
    const A = shownArt(save.map);
    const [cx, cy] = coreMid(A);
    const v = { x: Math.round(cx - VW / 2), y: Math.round(cy - VHI / 2), w: VW, h: VHI };
    drawScene(c, A, t, null, idleFeeders(A), v);
    nightPass(c, A, v);
    blit(v);
    if (screen === 's-home') drawHomeBird(t);
    return;
  }
  // the world the round was laid out in (a resize re-lays it once the new size is baked)
  const A = art && art.id === g.rs.map.id ? art : mapArt(g.rs.map.id);
  if (!crumbSprites) buildCrumbs();
  updateCam(dt);
  const v = viewRect();
  // whole dots at span ≥ 1 keep the art crisp while panning
  const vr = { x: Math.floor(v.x), y: Math.floor(v.y), w: Math.ceil(v.w) + 1, h: Math.ceil(v.h) + 1 };
  const inView = (x, y, m = 40) => x > vr.x - m && x < vr.x + vr.w + m && y > vr.y - m && y < vr.y + vr.h + 90;
  drawScene(c, A, t, (list) => {
    // crumbs, eggs, rings and bread in flight lie on the ground: drawn before anything stands
    list.push({ y: -1e9, draw: () => drawGroundLayer(c, t, dt, inView) });
    for (const p of g.flock) if (p.delay <= 0 && inView(p.x, p.y)) list.push({ y: p.y, draw: () => drawBird(c, p, p.type, t) });
    for (const p of g.leavers) if (inView(p.x, p.y - p.z, 40)) list.push({ y: p.y + 200, draw: () => drawBird(c, p, p.type, t) });
    for (const r of g.rivals) if (inView(r.x, r.y)) list.push({ y: r.y, draw: () => drawBird(c, r, r.kind === 'duck' ? 'duck' : 'rival', t) });
    for (const cr of g.critters) if (inView(cr.x, cr.y, 60)) list.push({ y: cr.y, draw: () => drawCritter(c, cr, t) });
    const vis = g.visitor;
    if (vis && inView(vis.x, vis.y - vis.z, 60)) list.push({ y: vis.y + (vis.z > 2 ? 200 : 0), draw: () => drawVisitor(c, vis, t) });
    for (const wk of g.walkers) list.push({ y: wk.y, draw: () => drawWalker(c, wk, t) });
  }, roundFeeders, vr);
  drawFlights(c);
  drawEventFx(c, t);
  drawParticles(c, dt);
  nightPass(c, A, vr);
  blit(v);
  drawPops(ctx, dt, v);
  drawVisitorMark(ctx, g.visitor, t, v);
}
// the view rect of the map canvas → the screen (nearest when a dot is ≥ 2 device px, else smoothed)
// W, H: the world's own size when the shared world canvas is bigger than it (the aviary is shorter
// than the square: what lies below it there is scratch from the last map, not sky)
function blit(v, fill = '#2b2430', W = wcv.width, H = wcv.height) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, cv.width, cv.height);
  const dw = VW * SCALE * DPR;
  const dh = VHI * SCALE * DPR;
  const px = dw / v.w;
  ctx.imageSmoothingEnabled = px < 2;
  if (px < 2) ctx.imageSmoothingQuality = 'medium';
  // clip the source to the canvas (Safari draws nothing for a source rect outside the image)
  const sx0 = Math.max(0, v.x);
  const sy0 = Math.max(0, v.y);
  const sx1 = Math.min(W, wcv.width, v.x + v.w);
  const sy1 = Math.min(H, wcv.height, v.y + v.h);
  if (sx1 <= sx0 || sy1 <= sy0) return;
  ctx.drawImage(wcv, sx0, sy0, sx1 - sx0, sy1 - sy0, OX * DPR + (sx0 - v.x) * px, (sy0 - v.y) * px, (sx1 - sx0) * px, (sy1 - sy0) * px);
}
function drawBird(c, p, look, t) {
  const z = p.z || 0;
  const sp = pigeonSprite(look, { dir: p.dir, t, seed: (p.id * 0.618) % 1, walking: Math.hypot(p.vx, p.vy) > 8, peck: p.chew > 0 ? 1 : p.peck / 0.25, z });
  if (!sp) return;
  const lift = z > 2 ? z - 3 : 0;
  c.drawImage(sp.cv, Math.round(p.x) + sp.ox, Math.round(p.y - lift) + sp.oy);
}
// a rare visitor: the bird, and a bobbing gold spark over it while it can be caught
function drawVisitor(c, v, t) {
  // a soft gold glow on the ground under it while it can be caught (a closed shape, pulsing)
  if (v.state === 'stay') {
    const k = 0.5 + 0.5 * Math.sin(t * 4);
    // the same size on screen at any zoom (16 CSS px across)
    const vr = viewRect();
    const u = Math.max(1, vr.w / (VW * SCALE));
    c.fillStyle = `rgba(246, 211, 78, ${0.3 + 0.2 * k})`;
    c.beginPath();
    c.ellipse(Math.round(v.x), Math.round(v.y + 1), (16 + 2 * k) * u, (7 + k) * u, 0, 0, Math.PI * 2);
    c.fill();
  }
  drawBird(c, v, v.type, t);
}
// on the screen after everything else, at a fixed size (2 CSS px per dot, like the UI), so no
// bird covers it and zooming out does not shrink it: a bobbing arrow over the bird, a blinking
// glint, and for the rarer tiers glints circling it (very rare 2, legend 3, mythic 5)
function drawVisitorMark(c, v, t, vr) {
  if (!v || v.state === 'out') return;
  const px = (VW * SCALE * DPR) / vr.w; // device px per map unit
  const d = Math.max(2, Math.round(2 * DPR)); // device px per dot
  const lift = v.z > 2 ? v.z - 3 : 0;
  const sx = OX * DPR + (v.x - vr.x) * px;
  const head = (v.y - lift - vr.y) * px - 14 * px; // just above the bird's head
  const bob = Math.abs(Math.sin(t * 4)) * 4 * d;
  const blit = (name, cx, top) => {
    const im = fxImg(name);
    c.drawImage(im.cv, Math.round(cx - (im.w * d) / 2), Math.round(top), im.w * d, im.h * d);
  };
  c.imageSmoothingEnabled = false;
  const ar = fxImg('arrow');
  const top = head - ar.h * d - 2 * d - bob;
  blit('arrow', sx, top);
  if (Math.sin(t * 3) > -0.2) blit('star', sx + 8 * d, top - 7 * d);
  const n = { epic: 2, legend: 3, myth: 5 }[v.tier] || 0;
  for (let i = 0; i < n; i++) {
    const a = t * 2.2 + (i / n) * Math.PI * 2;
    blit('spark2', sx + Math.cos(a) * 12 * d, head + 4 * d + Math.sin(a) * 5 * d);
  }
}
// winter: a kid on a wooden sled, sliding across
let sledFrames = null;
function drawSled(c, x, y, dir) {
  const s = dir; // 1: to the right
  c.fillStyle = OUT;
  c.fillRect(Math.round(x - 13), Math.round(y - 1), 26, 3); // runners
  c.fillRect(Math.round(x + s * 13 - (s > 0 ? 0 : 3)), Math.round(y - 5), 3, 5); // the curled front
  c.fillStyle = '#b8402e';
  c.fillRect(Math.round(x - 12), Math.round(y - 6), 24, 5);
  c.fillStyle = '#d86a44';
  c.fillRect(Math.round(x - 11), Math.round(y - 6), 22, 2);
  c.fillStyle = OUT;
  c.fillRect(Math.round(x - 12), Math.round(y - 7), 24, 1);
}
function drawWalker(c, wk, t) {
  if (wk.kind === 'sled') {
    if (!sledFrames) sledFrames = [0, Math.PI].map((dir) => personFrames({ look: 'kid', pose: 'sit', scale: 0.8, dir, top: '#3e6aa8', scarf: '#d84a3a' }));
    const dir = wk.vx >= 0 ? 1 : -1;
    const f = sledFrames[dir > 0 ? 0 : 1].frames[0];
    // snow spray behind
    if (Math.random() < 0.5) parts.push({ x: wk.x - dir * 14, y: wk.y - 2, vx: -dir * (20 + Math.random() * 30), vy: -20 - Math.random() * 20, life: 0.35, dust: true });
    drawSled(c, wk.x, wk.y + 2, dir);
    c.drawImage(f.cv, Math.round(wk.x) + f.ox, Math.round(wk.y - 3) + f.oy);
  } else if (wk.kind === 'kid') {
    if (!kidFrames) kidFrames = [0, Math.PI].map((dir) => personFrames({ look: 'kid', pose: 'walk', carry: 'popcorn', scale: 0.8, dir }));
    const f = frameAt(kidFrames[wk.vx >= 0 ? 0 : 1], t);
    c.drawImage(f.cv, Math.round(wk.x) + f.ox, Math.round(wk.y) + f.oy);
  } else {
    const f = trainSprite(wk.len, wk.x);
    c.drawImage(f.cv, Math.round(wk.x) + f.ox, Math.round(wk.y) + f.oy);
  }
}
function drawGroundLayer(c, t, dt, inView = () => true) {
  // crumbs
  for (const cr of g.crumbs) {
    if (!inView(cr.x, cr.y, 8)) continue;
    const sp = crumbSprites[cr.gold ? 3 : cr.kind][cr.id & 1];
    c.drawImage(sp.cv, Math.round(cr.x) + sp.ox, Math.round(cr.y) + sp.oy);
  }
  // eggs
  for (const e of g.eggs) {
    const wob = e.t < 1 ? Math.sin(t * 30) * 0.25 : 0;
    c.save();
    c.translate(e.x, e.y);
    c.rotate(wob);
    c.fillStyle = 'rgba(58,44,34,0.2)';
    c.beginPath();
    c.ellipse(0, 1, 4, 1.6, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = OUT;
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(0, -3, 3.2, 4.2, 0, 0, Math.PI * 2);
    c.stroke();
    c.save();
    c.clip();
    c.fillStyle = '#dcd0b8';
    c.fill();
    c.fillStyle = '#f6efe0';
    c.beginPath();
    c.ellipse(-0.5, -3.6, 2.9, 3.8, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fffaf0';
    c.beginPath();
    c.ellipse(-1.2, -5, 0.9, 1.3, -0.3, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.restore();
  }
  // ability rings on the ground
  for (let i = rings.length - 1; i >= 0; i--) {
    const q = rings[i];
    q.life -= dt;
    if (q.life <= 0) {
      rings.splice(i, 1);
      continue;
    }
    const k = 1 - q.life / q.max;
    const r = q.r0 + (q.r1 - q.r0) * (1 - Math.pow(1 - k, 2));
    c.globalAlpha = Math.min(1, q.life / q.max * 1.6);
    c.strokeStyle = q.color;
    c.lineWidth = 2.4;
    c.beginPath();
    if (q.kind === 'arc') c.arc(q.x, q.y, r, -2.4, -0.7);
    else c.ellipse(q.x, q.y, r, r * SQUASH, 0, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
  }
}
// ---------- number pops in dot digits (cached images: no per-frame font text) ----------
const GLYPHS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  '+': '000010111010000', K: '101101110101101', M: '101111111101101', '.': '000000000000010',
};
const CREAM = '#fff4d6';
const GOLD = '#f6d34e';
const popImgs = new Map();
function popImage(text, color, s) {
  const key = text + color + s;
  let im = popImgs.get(key);
  if (im) return im;
  const gw = text.length * 4 - 1;
  const w = gw * s + 2;
  const h = 5 * s + 2;
  im = document.createElement('canvas');
  im.width = w;
  im.height = h;
  const c = im.getContext('2d');
  const cells = [];
  [...text].forEach((ch, k) => {
    const gl = GLYPHS[ch] || GLYPHS['.'];
    for (let i = 0; i < 15; i++) if (gl[i] === '1') cells.push([1 + (k * 4 + (i % 3)) * s, 1 + Math.floor(i / 3) * s]);
  });
  c.fillStyle = '#2e2620';
  for (const [x, y] of cells) c.fillRect(x - 1, y - 1, s + 2, s + 2);
  c.fillStyle = color;
  for (const [x, y] of cells) c.fillRect(x, y, s, s);
  popImgs.set(key, im);
  return im;
}
const popText = (v) => '+' + (v < 1e4 ? String(Math.round(v)) : v < 1e6 ? (v / 1e3).toFixed(v < 1e5 ? 1 : 0).replace('.0', '') + 'K' : (v / 1e6).toFixed(1).replace('.0', '') + 'M');
const pops = [];
let popFrame = 0;
// small pops merge with a fresh one close by, and when many are up they add into the nearest
function addPop(x, y, v, color, s, big) {
  if (!v) return;
  if (!big) {
    let best = null;
    let bd = 26 * 26;
    for (const p of pops) {
      if (p.big || p.color !== color) continue;
      const d = (p.x - x) ** 2 + (p.y0 - y) ** 2;
      // a pop still young (first third of its life) soaks up nearby eats
      if (d < bd && (p.life > p.max * 0.66 || pops.length >= 26)) {
        bd = d;
        best = p;
      }
    }
    if (!best && pops.length >= 26) {
      for (const p of pops) if (!p.big && p.color === color && (!best || (p.x - x) ** 2 + (p.y0 - y) ** 2 < (best.x - x) ** 2 + (best.y0 - y) ** 2)) best = p;
    }
    if (best) {
      best.v += v;
      best.life = Math.max(best.life, best.max * 0.8);
      return;
    }
  }
  // at most a few on screen: the oldest gives way
  if (pops.length >= 4) pops.shift();
  pops.push({ x, y0: y, v, color, s, big: !!big, life: big ? 0.9 : 0.7, max: big ? 0.9 : 0.7, born: popFrame });
}
function drawPops(c, dt, v) {
  popFrame++;
  const px = (VW * SCALE * DPR) / v.w;
  const u = SCALE * DPR; // one screen dot
  c.imageSmoothingEnabled = false;
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.life -= dt;
    if (p.life <= 0) {
      pops.splice(i, 1);
      continue;
    }
    const k = 1 - p.life / p.max;
    const im = popImage(popText(p.v), p.color, p.s);
    const rise = (p.big ? 10 * (1 - (1 - k) ** 3) : 12 * k) * u;
    c.globalAlpha = Math.min(1, (p.life / p.max) * 3);
    const sx = OX * DPR + (p.x - v.x) * px;
    const sy = (p.y0 - v.y) * px;
    c.drawImage(im, Math.round(sx - (im.width * u) / 2), Math.round(sy - rise - im.height * u), Math.round(im.width * u), Math.round(im.height * u));
  }
  c.globalAlpha = 1;
}
// bread in the air, drawn over everyone: from a thrower it appears when it leaves the hand
function drawFlights(c) {
  for (const sc of g.scatters) {
    if (sc.land <= 0) continue;
    const F = sc.flight || 0.7;
    let k = 1 - sc.land / F;
    const f = sc.from;
    if (f.hand) {
      const rel = (throwDurOf(F) * TOSS_RELEASE) / F;
      if (k < rel) continue;
      k = (k - rel) / (1 - rel);
    }
    const gy0 = f.gy ?? f.y; // ground under the start
    const arc = sc.arc ?? (f.hand ? 60 : 90);
    const x = f.x + (sc.x - f.x) * k;
    const y = f.y + (sc.y - f.y) * k - Math.sin(k * Math.PI) * arc;
    // a pixel shadow on the ground under it, growing as it comes down
    const rx = Math.round(3 + 4 * k);
    const sy = Math.round(gy0 + (sc.y - gy0) * k);
    c.fillStyle = 'rgba(52,40,66,0.3)';
    c.fillRect(Math.round(x) - rx, sy - 1, rx * 2, 2);
    c.fillRect(Math.round(x) - rx + 2, sy - 2, rx * 2 - 4, 4);
    const sp = tossSprite(sc.gold && sc.kind !== 'cake' ? 'cake' : sc.kind === 'toss' || sc.kind === 'wave' || !sc.kind ? 'toss' : sc.kind, k);
    c.drawImage(sp.cv, Math.round(x) + sp.ox, Math.round(y) + sp.oy + 9); // the sprite floats 9 dots up: centre it on the arc
  }
}
// ---------- effects in dots: closed pixel shapes with the art's dark outline (no thin rings) ----------
const FX_INK = '#2e2620';
const FX_PAL = { o: FX_INK, y: '#f6d34e', d: '#c98a1e', w: '#fff4d6', c: '#f4e8cf', s: '#cbbfa8' };
const FX_BITS = {
  spark1: ['.o.', 'oyo', '.o.'],
  spark2: ['..o..', '.oyo.', 'oywyo', '.oyo.', '..o..'],
  spark3: ['...o...', '...o...', '..oyo..', 'ooywyoo', '..oyo..', '...o...', '...o...'],
  // over a rare visitor: a fat gold arrow pointing down at it, and a big glint
  arrow: ['.ooooooo.', 'oyyyyyyyo', 'oywyyyydo', '.oyyyyyo.', '..oyyyo..', '...oyo...', '....o....'],
  star: ['....o....', '...oyo...', '...oyo...', '..oywyo..', 'oooywyooo', 'oyywwwyyo', 'oooywyooo', '..oywyo..', '...oyo...', '...oyo...', '....o....'],
  note: ['...oo.', '...owo', '...oowo', '...o.o', '.ooo..', 'occo..', 'occo..', '.oo...'],
};
const fxImgs = {};
function fxImg(name) {
  if (fxImgs[name]) return fxImgs[name];
  const rows = FX_BITS[name];
  const w = Math.max(...rows.map((r) => r.length));
  const cvx = document.createElement('canvas');
  cvx.width = w;
  cvx.height = rows.length;
  const x = cvx.getContext('2d');
  rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === '.') return;
    x.fillStyle = FX_PAL[ch];
    x.fillRect(i, j, 1, 1);
  }));
  return (fxImgs[name] = { cv: cvx, w, h: rows.length });
}
const fx = [];
// gild: gold glints pop over the ground around the golden pigeon, staggered
function sparkles(x, y, r, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * r;
    fx.push({ kind: 'spark', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.5 - 2, t: -i * 0.05, life: 0.45 });
  }
}
// a pile emptied: gold crumbs hop out
function burst(x, y, n) {
  for (let i = 0; i < n; i++) parts.push({ x, y: y - 2, vx: (Math.random() - 0.5) * 90, vy: -50 - Math.random() * 40, life: 0.45, kind: 3, big: true });
  fx.push({ kind: 'spark', x, y: y - 8, t: 0, life: 0.4 });
}
// gulp: crumbs from the ring slide into the beak
function suck(x, y, r) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
    fx.push({ kind: 'suck', x0: x + Math.cos(a) * r, y0: y + Math.sin(a) * r * 0.5, x, y, t: -Math.random() * 0.08, life: 0.32, k: i & 1 });
  }
}
// herald / signal: dot notes rise from the beak, fanning out
function notes(x, y, n) {
  for (let i = 0; i < n; i++) fx.push({ kind: 'note', x: x + (i - (n - 1) / 2) * 7, y, vx: (i - (n - 1) / 2) * 14, t: -i * 0.12, life: 0.8 });
}
function drawFx(c, dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.t += dt;
    if (f.t >= f.life) {
      fx.splice(i, 1);
      continue;
    }
    if (f.t < 0) continue;
    const k = f.t / f.life;
    if (f.kind === 'spark') {
      // grow, flash, shrink: three sizes, no fading
      const im = fxImg(k < 0.25 ? 'spark1' : k < 0.45 ? 'spark2' : k < 0.7 ? 'spark3' : k < 0.85 ? 'spark2' : 'spark1');
      c.drawImage(im.cv, Math.round(f.x - im.w / 2), Math.round(f.y - im.h / 2 - k * 4));
    } else if (f.kind === 'suck') {
      const e = k * k;
      const sp = crumbSprites && crumbSprites[f.k][0];
      if (sp) c.drawImage(sp.cv, Math.round(f.x0 + (f.x - f.x0) * e) + sp.ox, Math.round(f.y0 + (f.y - f.y0) * e) + sp.oy);
    } else if (f.kind === 'note') {
      const im = fxImg('note');
      if (k > 0.8 && Math.floor(f.t * 20) % 2) continue; // blinks out
      c.drawImage(im.cv, Math.round(f.x + f.vx * f.t - im.w / 2), Math.round(f.y - f.t * 26 - im.h));
    }
  }
  if (fx.length > 200) fx.splice(0, fx.length - 200);
}
function drawParticles(c, dt) {
  drawFx(c, dt);
  // particles
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i];
    q.life -= dt;
    if (q.life <= 0) {
      parts.splice(i, 1);
      continue;
    }
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += 220 * dt;
    if (q.feather) {
      c.fillStyle = '#9e9389';
      c.fillRect(q.x - 1.6, q.y - 0.8, 3.2, 1.6);
      q.vy -= 180 * dt;
    } else if (q.shell) {
      c.fillStyle = '#f6efe0';
      c.fillRect(q.x - 1.2, q.y - 1.2, 2.4, 2.4);
    } else if (q.dust) {
      c.fillStyle = `rgba(244,232,207,${q.life * 1.6})`;
      c.beginPath();
      c.arc(q.x, q.y, 2.4, 0, Math.PI * 2);
      c.fill();
    } else if (q.big && crumbSprites) {
      const sp = crumbSprites[q.kind][0];
      c.drawImage(sp.cv, Math.round(q.x) + sp.ox, Math.round(q.y) + sp.oy);
    } else {
      c.fillStyle = CRUMB_COLORS[q.kind][0];
      c.fillRect(q.x - 1.2, q.y - 1.2, 2.4, 2.4);
    }
  }
  if (parts.length > 300) parts.splice(0, parts.length - 300);
}

// ---------- loop ----------
let last = performance.now();
let hudT = 0;
let drawnAt = 0;
function frame(now) {
  // paused: 10 fps, home: 30 fps (less heat); play draws every frame
  const every = aviaryOpen ? 33 : (paused || shopOpen) && screen === 's-play' ? 100 : screen === 's-home' ? 33 : 0;
  if (every && now - drawnAt < every - 2) {
    requestAnimationFrame(frame);
    return;
  }
  drawnAt = now;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (g && screen === 's-play' && !paused && !shopOpen && !aviaryOpen && g.phase === 'play') {
    for (let i = 0; i < FAST; i++) {
      update(g, dt);
      handleEvents();
      if (g.phase !== 'play') break;
    }
    bank();
    measure(dt);
    if ((saveT += dt) > 4) {
      saveT = 0;
      persist();
    }
    // pecks: one tap sound per short window, louder when many land
    if (peckBudget > 0 && (hudT += dt) > 0.06) {
      SND.peck(peckBudget);
      peckBudget = 0;
      hudT = 0;
    }
    idleAt = now;
  } else idleEarn(now);
  syncUI();
  render(dt, now);
  requestAnimationFrame(frame);
}

// ---------- test hooks ----------
// test hook: the screen point of a seated bird in the aviary
if (DEV) window.__avPick = () => {
  const A = aviaryArt();
  const b = avBirds.find((x) => x.seat);
  if (!A || !b) return null;
  const v = avView(A);
  const k = (VW * SCALE) / v.w;
  return { x: OX + (b.x - v.x) * k, y: (b.y - b.h * 0.866 - 6 - v.y) * k };
};
if (DEV) window.__coo = {
  fx: { sparkles, suck, notes, burst }, // effect previews (dev builds only)
  toScreen(x, y) {
    const v = viewRect();
    return [OX + ((x - v.x) / v.w) * VW * SCALE, ((y - v.y) / v.h) * VHI * SCALE];
  },
  get g() {
    return g;
  },
  get screen() {
    return screen;
  },
  get save() {
    return save;
  },
  cutSizes() {
    const o = {};
    for (const sh of Object.keys(decorCutsOf)) for (const [id, p] of Object.entries(decorCutsOf[sh] || {})) o[id] = [p.w, p.h];
    return o;
  },
  get drops() {
    return { list: decorDrops.map((d) => ({ id: d.id, t0: d.t0 })), bg: !!dropBg, map: dropMap, now: performance.now() / 1000 };
  },
  start: startRound,
  switchMap(id) {
    save.map = id;
    switchMap(id);
  },
  shop: shopSheet,
  get cam() {
    return { ...cam, spanU };
  },
  zoom(k) {
    zoomAt(OX + (VW * SCALE) / 2, (VHI * SCALE) / 2, k);
  },
  drawPigeon,
  reset() {
    save = M.defaultSave();
    persist();
    renderHome();
  },
  give(n) {
    save.crumbs += n;
    persist();
  },
  // the UI's cards and screens, for captures and checks
  ui: { toast, showNew, showCatch, collectAway, confirmBox, crashed, openAviary, avTray, renderShop, renderHome },
};
// an uncaught error: a restart screen instead of a frozen one (the save is left as it is)
function crashed(msg) {
  console.error('coo-error', msg);
  if (!$('m-error').hidden) return;
  $('e-text').textContent = T('error');
  $('m-error').hidden = false;
}
window.addEventListener('error', (e) => crashed(e.message));
window.addEventListener('unhandledrejection', (e) => crashed(String(e.reason?.message || e.reason)));
$('b-e-reload').addEventListener('click', () => location.reload());

// the banner's height on screen: a band too short for it grows to fit (the world laid out again)
function adHeight(px) {
  if (AD_CSS === 0 || px <= AD_CSS) return;
  AD_CSS = Math.ceil(px);
  document.documentElement.style.setProperty('--ad', AD_CSS + 'px');
  window.dispatchEvent(new Event('resize')); // the same path as a screen size change (round, aviary)
}

// ---------- boot ----------
// iPhone app: the tracking prompt (ATT) half a second after the boot cover shows, without a tap and
// before anything else asks Google for anything (src/ads.js; App Review 5.1.2(i), Tail Mail 2026-12-15)
const tracking = AD_CSS > 0 ? askTracking() : null;
// the UI: fonts (the wordmark is drawn from them) and the baked UI images (src/ui/art) first
await Promise.all([loadFonts(), loadArt()]);
$('wm').appendChild(wordmark());
show('s-home', true);
requestAnimationFrame(frame);
// the cover lifts once the first screen is drawn (the map is made on the first frame)
requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => $('boot').classList.add('done'), 150)));
// the shop's decor pictures: baked in the worker in the background, ready before the shop opens
setTimeout(() => loadDecorCuts('decorsheet'), 400);
// the banner (iPhone app; dev builds ask for Google's test ad, release builds the real one), after
// the first screen is up and the tracking answer; regions that need it get the ad privacy row in settings
if (AD_CSS > 0) {
  const ads = startAds({ release: !DEV, tracking, onHeight: adHeight, onPrivacyOptions: () => ($('b-ad-privacy').hidden = false) });
  if (ads.available) onTap('b-ad-privacy', () => ads.privacy());
}
// the aviary: baked (or read back from the last launch) in the background once the first screen is up
setTimeout(avPrebake, 2500);
// time away: on start, and the game's last-open time kept fresh on any screen
collectAway();
setInterval(() => !document.hidden && persist(), 20000);
if (qs.has('go')) setTimeout(startRound, 300);
