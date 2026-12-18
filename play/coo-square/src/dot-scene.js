// A map in dots: floor painted dot by dot, props / people / train / kid shot through the
// dot camera (looping clips baked once). Everything draws into a 1:1 world canvas.

import { buildScene, setVectorOutline, drawPerson, drawTrain, personAnim, KID_LOOK } from './scene-art.js';
import { buildDotGround } from './dot-ground.js';
import { shoot, bounds } from './dot.js';

function bake(draw, anim, box) {
  const a = anim || { period: 1, frames: 1 };
  const frames = [];
  setVectorOutline(false);
  try {
    for (let f = 0; f < a.frames; f++) {
      const t = (f / a.frames) * a.period;
      const d = (c) => draw(c, t);
      const b = bounds(d, box.ox, box.oy, box.w, box.h);
      if (b) frames.push(shoot(d, b.ox, b.oy, b.w, b.h, { eye: '#2e2620', beak: false }));
    }
  } finally {
    setVectorOutline(true);
  }
  return { frames, fps: a.frames / a.period };
}
export function frameAt(clip, t) {
  const n = clip.frames.length;
  return clip.frames[((Math.floor(t * clip.fps) % n) + n) % n];
}
export function blit(c, fr, x = 0, y = 0) {
  c.drawImage(fr.cv, Math.round(x) + fr.ox, Math.round(y) + fr.oy);
}

export function buildDotScene(mapId, W, H, top = 74) {
  const sc = buildScene(mapId, W, H, top);
  const box = { ox: 0, oy: 0, w: W, h: H };
  const props = sc.props.map((p) => ({ y: p.y, x: p.x, block: p.block, clip: bake(p.draw, p.anim, box) }));
  for (const p of props) if (!p.clip.frames.length) console.warn('empty prop', mapId, p.x, p.y);
  return { ground: buildDotGround(mapId, W, H, top), props: props.filter((p) => p.clip.frames.length), tossers: sc.tossers, overlay: sc.overlay };
}

// walkers: popcorn kid (2 directions) and the train (wheel frames), drawn around (0, 0)
export function buildDotWalkers() {
  const local = { ox: -60, oy: -70, w: 120, h: 90 };
  const kid = {};
  for (const [k, dir] of [['r', 0.35], ['l', Math.PI - 0.35]]) {
    kid[k] = bake((c, t) => drawPerson(c, 0, 0, { look: KID_LOOK, pose: 'walk', dir, t, scale: 0.8, carry: 'popcorn' }), personAnim('walk'), local);
  }
  const len = 150;
  const train = bake((c, t) => drawTrain(c, 0, 0, len, t), { period: (Math.PI * 2) / 18, frames: 4 }, { ox: -len - 20, oy: -80, w: len + 40, h: 100 });
  return { kid, train, trainLen: len };
}
