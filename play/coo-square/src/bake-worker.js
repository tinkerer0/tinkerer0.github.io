// Bakes a map world off the main thread: the 3D dot ground, props and the people's frames are
// pure pixel math (no DOM), so the square keeps running while the next map is drawn. Pixels come
// back as transferred buffers; the page only turns them into canvases.
//
// The aviary (its own worker, see game.js) is also kept between app launches (jobs with store):
// the last finished bake (the page's pixels, by its art key) and the islands' static layer
// (maps.js STATIC: what a bake after a purchase restores instead of drawing again), each tagged
// with BAKE_TAG so that nothing baked by older code is ever shown. One entry each, overwritten.
// Any IndexedDB trouble just means baking as before.
import { renderMap, staticLayer, setStaticLayer } from './dot3d/maps.js';
import { renderPerson, personClip } from './dot3d/person3d.js';
import { nightPixels } from './night-bake.js';
import { shadowRes } from './dot3d/core3d.js';

// the code's version: tools/build-app.mjs writes a hash of src/ here; 'dev' (the dev server)
// keeps nothing unless the page asks for it (devStore: ?avstore)
const BAKE_TAG = 'fdb6380f48791270';

let dbP = null;
const db = () =>
  (dbP ??= new Promise((res) => {
    try {
      const r = indexedDB.open('coo-bake', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
      r.onblocked = () => res(null);
    } catch {
      res(null);
    }
  }));
const idbGet = (d, k) =>
  new Promise((res) => {
    try {
      const q = d.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result ?? null);
      q.onerror = () => res(null);
    } catch {
      res(null);
    }
  });

// every pixel buffer of a bake (sent as transfers)
function buffersOf(m, people) {
  const list = [m.bg.data.buffer];
  if (m.nightPx) {
    list.push(m.nightPx.mul.data.buffer);
    if (m.nightPx.add) list.push(m.nightPx.add.data.buffer);
  }
  for (const p of m.props) {
    list.push(p.data.buffer);
    if (p.frames) for (const f of p.frames) list.push(f.data.buffer);
  }
  for (const p of people) {
    for (const f of p.frames) list.push(f.data.buffer);
    if (p.tf) for (const f of p.tf) list.push(f.data.buffer);
  }
  return list;
}

function bake({ id, WW, WH, top, opts, throwFrames }) {
  const m = renderMap(id, WW, WH, top, opts);
  // night maps: the light layers too (the heaviest part left on the page before)
  if (m.night) m.nightPx = nightPixels(WW, WH, m.night, m.lights || []);
  const people = m.people.map((p) => {
    const clip = personClip(p.pose);
    const frames = [];
    for (let f = 0; f < clip.frames; f++) frames.push(renderPerson({ ...p, t: (f / clip.frames) * clip.period }));
    let tf = null;
    if (p.toss) {
      tf = [];
      for (let f = 0; f < throwFrames; f++) tf.push(renderPerson({ ...p, pose: 'toss', k: f / (throwFrames - 1) }));
    }
    return { clip, frames, tf };
  });
  return { m, people };
}

// jobs one at a time (a stored one waits on IndexedDB between its steps)
let queue = Promise.resolve();
self.onmessage = (e) => {
  queue = queue.then(() => run(e.data));
};

async function run(job) {
  const { key, store } = job;
  const d = store && (BAKE_TAG !== 'dev' || job.devStore) ? await db() : null;
  try {
    if (d) {
      const hit = await idbGet(d, 'art');
      if (hit && hit.tag === BAKE_TAG && hit.key === key) {
        self.postMessage({ key, m: hit.m, people: hit.people, stored: true }, buffersOf(hit.m, hit.people));
        self.postMessage({ key, idle: true, stored: true });
        return;
      }
      if (!staticLayer()) {
        const s = await idbGet(d, 'static');
        if (s && s.tag === BAKE_TAG && !staticLayer()) setStaticLayer(s.layer);
      }
    }
    const before = staticLayer();
    const { m, people } = bake(job);
    // the aviary's worker idles between purchases: let its 4096² shadow map go (each bake makes its own)
    if (store) shadowRes(16);
    let saved = null;
    if (d) {
      // put() copies the values now, before the buffers are handed to the page
      saved = new Promise((res) => {
        try {
          const tx = d.transaction('kv', 'readwrite');
          const st = tx.objectStore('kv');
          st.put({ tag: BAKE_TAG, key, m, people }, 'art');
          const s = staticLayer();
          if (s && s !== before) st.put({ tag: BAKE_TAG, layer: s }, 'static');
          tx.oncomplete = () => res(true);
          tx.onerror = () => res(false);
          tx.onabort = () => res(false);
        } catch {
          res(false);
        }
      });
    }
    self.postMessage({ key, m, people }, buffersOf(m, people));
    // a stored job's last word: done (and kept, or not); the page may close an idle worker after it
    if (store) self.postMessage({ key, idle: true, stored: saved ? await saved : false });
  } catch (err) {
    self.postMessage({ key, error: String((err && err.stack) || err) });
    if (store) self.postMessage({ key, idle: true, stored: false });
  }
}
