// Blender에서 만든 효과 재료를 읽는다(tools/blender/fx_assets.py, shatter.py → assets/fx/).
// fx.glb: 아이템 10종·폭탄·공·블랙홀·방패·칼날·유성 결정·번개 마디·남은 턴 보석·충격파 고리
// shatter/spray/burst.json: 큐브 깨짐·유리 가루·떠 있는 물체 깨짐의 강체 기록, frost.png: 서리 무늬
// flip/*.png: 번개·레이저·충격파·폭탄 터짐·유성·블랙홀·얼음·부수기·방패 깨짐 연속 그림(tools/blender/fx_flip.py)
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';

export async function loadFxAssets() {
  const base = new URL('../assets/fx/', import.meta.url);
  const json = (name) => fetch(new URL(name, base)).then((r) => { if (!r.ok) throw new Error(name); return r.json(); });
  const tex = (name) => new THREE.TextureLoader().loadAsync(new URL(name, base).href).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    return t;
  });
  const flip = {};
  const flipJobs = ['bolt', 'beam', 'head', 'ring', 'blast', 'comet', 'vortex', 'chill', 'impact', 'pop', 'fwburst', 'glint', 'boltx', 'ray', 'rayhead', 'muzzle'].map((e) => tex(`flip/${e}.png`).then((t) => { flip[e] = t; }));
  const [gltf, shatter, spray, burst, frost] = await Promise.all([
    new GLTFLoader().loadAsync(new URL('fx.glb', base).href),
    json('shatter.json'), json('spray.json'), json('burst.json'),
    new THREE.TextureLoader().loadAsync(new URL('frost.png', base).href),
    ...flipJobs
  ]);
  return { scene: gltf.scene, shatter, spray, burst, frost, flip };
}
