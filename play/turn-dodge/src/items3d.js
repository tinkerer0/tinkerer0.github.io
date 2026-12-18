// 판 위 아이템(밟으면 쓰는 것)의 3D 모양: 실제 물건처럼 읽히게(유성 = 불붙은 바위, 블랙홀 = 빛 원반을 두른 검은 구 …).
// 2026-11-24 Jinwoo "메테오는 메테오 모양, 블랙홀은 블랙홀 모양 직관적인 모양이어야겠음 지금 그냥 도형 느낌"
// → design/items-2026-11-24 시안 3안 중 B(광택 미니어처: 불투명 광택 재질, 윤곽이 가장 또렷함)를 "알아서 추천대로".
// 시안 페이지(design/items-2026-11-24/items.js)에서 옮겼다. 모두 코드로 짓는 가벼운 모양(한 번에 하나만 보임).
// 2026-11-24 새 6종(불꽃놀이·회오리·톱날·분신·도미노·황금) 추가, 확인 페이지 design/items-2026-11-24-new/.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const ITEM_COLOR = { smash: 0xff8a3c, bolt: 0xffe066, wave: 0x9fe8ff, laser: 0xff5dc8, bomb: 0xff4f4f, ball: 0xb8ff5a, hole: 0xa98bff, freeze: 0xcdeeff, meteor: 0xffb04a, shield: 0x8fd3ff,
  firework: 0x46e6ff, tornado: 0x9aa8ff, saw: 0xd0d6de, clone: 0x4fdcc0, gold: 0xffc531, dice: 0xff4d6a, domino: 0xc8874a, random: 0xff7ad8 };

// 위에서 내려다보는 카메라(앱 pitch 1.2) 쪽으로 세우는 각도. 1.2면 정면, 조금 덜 세워 두께가 보이게 한다
const FACE = 0.95;

/* ---------- 공용 그림(캔버스) ---------- */
const tex = {};
function glowTex() {
  return (tex.glow ||= canvasTexture(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }));
}
function sparkTex() {
  return (tex.spark ||= canvasTexture(128, 128, (g) => {
    g.translate(64, 64);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.95)';
    for (let k = 0; k < 8; k++) {
      const L = k % 2 ? 34 : 62, wd = k % 2 ? 4 : 6;
      g.save(); g.rotate((k * Math.PI) / 4); g.beginPath(); g.moveTo(-wd, 0); g.lineTo(0, -L); g.lineTo(wd, 0); g.lineTo(0, 6); g.closePath(); g.fill(); g.restore();
    }
  }));
}
// 강착 원반: 안쪽은 희게 타고 바깥은 보라로 식으며 소용돌이 결이 있다(RingGeometry의 평면 UV에 맞춘 원형 그림)
function diskTex() {
  return (tex.disk ||= canvasTexture(512, 512, (g) => {
    const c = 256, r0 = 0.40 * c, r1 = c;
    const gr = g.createRadialGradient(c, c, r0, c, c, r1);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,236,250,1)'); gr.addColorStop(0.3, 'rgba(214,170,255,0.95)');
    gr.addColorStop(0.6, 'rgba(150,100,255,0.55)'); gr.addColorStop(1, 'rgba(90,50,220,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, r1, 0, Math.PI * 2); g.arc(c, c, r0, 0, Math.PI * 2, true); g.fill();
    // 소용돌이 결
    g.globalCompositeOperation = 'destination-out';
    const R = rngF(5);
    for (let k = 0; k < 70; k++) {
      const a0 = R() * Math.PI * 2, rr = r0 + R() * (r1 - r0) * 0.95, len = 0.6 + R() * 1.4;
      g.strokeStyle = `rgba(0,0,0,${0.25 + R() * 0.45})`; g.lineWidth = 2 + R() * 7;
      g.beginPath();
      for (let s = 0; s <= 20; s++) { const a = a0 + (len * s) / 20, r = rr * (1 - 0.08 * s / 20); const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r; s ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
  }));
}
// 빛 고리(블랙홀 둘레의 휜 빛): 가운데가 비고 가장자리가 밝은 원
function haloTex() {
  return (tex.halo ||= canvasTexture(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.36, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(255,255,255,1)');
    gr.addColorStop(0.52, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }));
}
// 테니스공 이음매(라임 바탕 + 흰 곡선 두 줄)
function ballTex() {
  return (tex.ball ||= canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#c6ff5e'; g.fillRect(0, 0, w, h);
    const R = rngF(3);
    for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '60,110,0'},${R() * 0.12})`; g.fillRect(R() * w, R() * h, 2, 2); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 24; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i <= 200; i++) { const u = i / 200, lon = u * Math.PI * 2, lat = 0.62 * Math.sin(2 * lon); const x = u * w, y = h / 2 - (lat / Math.PI) * h; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }));
}
function rngF(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// 불꽃놀이 로켓 몸통: 하양 바탕에 비스듬한 청록 띠(원기둥 UV: u = 둘레, v = 높이)
function rocketTex() {
  return (tex.rocket ||= canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#f4fbff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#46e6ff';
    for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(k * 86, h); g.lineTo(k * 86 + 46, h); g.lineTo(k * 86 + 46 + 128, 0); g.lineTo(k * 86 + 128, 0); g.closePath(); g.fill(); }
  }));
}
// 도미노 앞면: 가운데 가로줄 + 위아래 검은 점(n1·n2개). 점은 40px에서도 보이게 크게
// 주사위 한 면: 투명 바탕에 점(1은 크고 빨갛게)
function pipTex(n) {
  return (tex['pip' + n] ||= canvasTexture(128, 128, (g, w) => {
    g.clearRect(0, 0, w, w);
    const P = { 1: [[0.5, 0.5]], 2: [[0.28, 0.28], [0.72, 0.72]], 3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]], 4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]], 5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]], 6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]] }[n];
    g.fillStyle = n === 1 ? '#e8243f' : '#1b1820';
    for (const [x, y] of P) { g.beginPath(); g.arc(x * w, y * w, n === 1 ? 22 : 12.5, 0, Math.PI * 2); g.fill(); }
  }));
}
// 주사위: 둥근 흰 큐브 + 여섯 면 점(마주 보는 면의 합 7). 면 순서 +x 3, -x 4, +y 1, -y 6, +z 2, -z 5
export const DIE_FACE = { 1: [0, 1, 0], 6: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0], 2: [0, 0, 1], 5: [0, 0, -1] };
export function makeDie(size = 0.26) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(size, size, size, 3, size * 0.18), new THREE.MeshPhysicalMaterial({ color: 0xfbf8f2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xffffff, emissiveIntensity: 0.08 })));
  const plane = new THREE.PlaneGeometry(size * 0.86, size * 0.86);
  for (const [n, [x, y, z]] of Object.entries(DIE_FACE)) {
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: pipTex(Number(n)), transparent: true, depthWrite: false }));
    m.position.set(x, y, z).multiplyScalar(size / 2 + 0.002);
    m.lookAt(x * 9, y * 9, z * 9);
    g.add(m);
  }
  return g;
}
// 도미노 패 하나: 바닥이 축인 피벗(+Y로 서 있고, 피벗 X축으로 돌리면 +Z 쪽으로 쓰러진다). 나무색 몸통 + 가운데 홈
const DOMINO_MAT = {};
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export function makeDominoTile(h = 0.8, w = 0.36, lines = true) {
  const body = (DOMINO_MAT.body ||= new THREE.MeshPhysicalMaterial({ color: 0xc8874a, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x6a3a12, emissiveIntensity: 0.25 }));
  const line = (DOMINO_MAT.line ||= new THREE.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.4, emissive: 0xffe2b0, emissiveIntensity: 0.35 }));
  const d = h * 0.17;
  const pivot = new THREE.Group();
  const tile = mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, d) * 0.22), body); tile.position.y = h / 2; pivot.add(tile);
  if (lines) for (const s of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(w * 0.72, h * 0.045, 0.004), line, false); l.position.set(0, h / 2, s * (d / 2 + 0.002)); pivot.add(l); }
  return { pivot };
}
// 톱날 윗면: 쇠를 깎은 동심원 결 + 열 식힘 홈 4개 + 이 끝 쪽 어두운 띠(평면 UV를 0~1로 맞춰 쓴다)
function sawTex() {
  return (tex.saw ||= canvasTexture(256, 256, (g, w, h) => {
    const c = 128;
    g.fillStyle = '#d6dbe2'; g.fillRect(0, 0, w, h);
    const R = rngF(9);
    for (let r = 20; r < 128; r += 2) { g.strokeStyle = `rgba(${R() < 0.5 ? '255,255,255' : '90,100,115'},${0.08 + R() * 0.14})`; g.lineWidth = 1.2; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = 'rgba(40,46,56,0.55)'; g.lineWidth = 12; g.beginPath(); g.arc(c, c, 100, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#3a404a'; g.lineWidth = 6; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; g.beginPath(); g.moveTo(c + Math.cos(a) * 58, c + Math.sin(a) * 58); g.lineTo(c + Math.cos(a) * 86, c + Math.sin(a) * 86); g.stroke(); g.beginPath(); g.arc(c + Math.cos(a) * 58, c + Math.sin(a) * 58, 6, 0, Math.PI * 2); g.fillStyle = '#3a404a'; g.fill(); }
  }));
}

/* ---------- 재질 ---------- */
const additive = (color, opacity = 1, extra = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...extra });
const sprite = (map, color, size, opacity = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); s.scale.setScalar(size); return s; };

// 역할별 재질: body = 아이템 색 부분, dark = 검은 부분(폭탄 몸통 등), metal, wood, white(흰 무늬), ice
function palette(style, kind) {
  const color = ITEM_COLOR[kind], c = new THREE.Color(color);
  if (style === 'A') {
    // 앱의 색유리 아이템(tinted)보다 속빛을 조금 더: 검은 판에서 윤곽이 서도록
    const glass = (col, emi = 0.2, trans = 0.72) => new THREE.MeshPhysicalMaterial({ color: col, transmission: trans, thickness: 0.5, attenuationColor: new THREE.Color(col), attenuationDistance: 0.7, roughness: 0.06, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.04, emissive: col, emissiveIntensity: emi, specularIntensity: 1 });
    return {
      body: glass(color),
      dark: new THREE.MeshPhysicalMaterial({ color: 0x15121a, transmission: 0.25, thickness: 0.6, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, attenuationColor: new THREE.Color(color), attenuationDistance: 0.5, emissive: color, emissiveIntensity: 0.05 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xd1a865, metalness: 1, roughness: 0.26 }),
      wood: new THREE.MeshStandardMaterial({ color: 0xd1a865, metalness: 1, roughness: 0.26 }),
      white: glass(0xffffff, 0.35, 0.4),
      ice: glass(0xdff4ff, 0.42, 0.55),
      rock: new THREE.MeshPhysicalMaterial({ color: 0x4a2c1c, transmission: 0.3, thickness: 0.6, roughness: 0.08, clearcoat: 1, attenuationColor: new THREE.Color(0x6a2a10), attenuationDistance: 0.35, emissive: 0xff5a10, emissiveIntensity: 0.06, flatShading: true }),
      ballMap: false
    };
  }
  // B·C: 불투명 광택(도자기·사탕 같은 장난감 재질). 검은 판에서 사라지지 않게 아주 약한 속빛을 준다
  const toy = (col, rough = 0.3, emi = 0.12) => new THREE.MeshPhysicalMaterial({ color: col, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.08, emissive: col, emissiveIntensity: emi });
  return {
    body: toy(color),
    dark: new THREE.MeshPhysicalMaterial({ color: 0x1a171c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, metalness: 0.1 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.22 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.6 }),
    white: toy(0xffffff, 0.35, 0.08),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xe8f7ff, roughness: 0.15, clearcoat: 1, transmission: 0.2, thickness: 0.3, emissive: 0xbfe8ff, emissiveIntensity: 0.3 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x3b2c24, roughness: 0.85, flatShading: true }),
    ballMap: true
  };
}

/* ---------- 모양 ---------- */
function mesh(geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; return m; }
// 알파가 있는 꼭짓점 색으로 끝이 사라지는 원뿔(불꽃·광선)
function fadeCone(radius, height, cTop, cBase, aBase = 1, seg = 16) {
  const g = new THREE.ConeGeometry(radius, height, seg, 6, true);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 4), a = new THREE.Color(cBase), b = new THREE.Color(cTop);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) + height / 2) / height)); // 0 바닥 → 1 끝
    const cc = a.clone().lerp(b, t);
    col.set([cc.r, cc.g, cc.b, aBase * Math.pow(1 - t, 1.6)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
function fadeTube(radius, height, cEnd, cStart, a0 = 1) {
  const g = new THREE.CylinderGeometry(radius, radius, height, 10, 6, true);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 4), a = new THREE.Color(cStart), b = new THREE.Color(cEnd);
  for (let i = 0; i < pos.count; i++) { const t = Math.min(1, Math.max(0, (pos.getY(i) + height / 2) / height)); const cc = a.clone().lerp(b, t); col.set([cc.r, cc.g, cc.b, a0 * Math.pow(1 - t, 1.4)], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
const coneMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
// 바위: 이십면체를 결정적으로 울퉁불퉁하게
function rockGeo(r, seed) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const pos = g.attributes.position, R = rngF(seed), map = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!map.has(key)) map.set(key, 0.78 + R() * 0.38);
    v.multiplyScalar(map.get(key)); pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const BUILD = {
  // 유성: 갈라진 틈으로 속불이 비치는 바위 + 뒤로 길게 끌리는 빛 꼬리(겹친 빛 덩이, 화면 위·왼쪽으로)
  meteor(M) {
    const g = new THREE.Group();
    const rock = new THREE.Group(); rock.position.set(0.12, -0.05, 0.12); g.add(rock);
    rock.add(mesh(rockGeo(0.21, 7), M.rock));
    const core = mesh(new THREE.IcosahedronGeometry(0.19, 1), new THREE.MeshBasicMaterial({ color: 0xff9a30, toneMapped: false }), false); rock.add(core);
    const dir = new THREE.Vector3(-0.5, 0.5, -0.72).normalize();
    // 꼬리: 바위 쪽은 희고 크며, 멀어질수록 주황→빨강으로 작아지고 옅어진다
    const puffs = [];
    const N = 9;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const col = new THREE.Color(0xfff2c0).lerp(new THREE.Color(0xff8a20), Math.min(1, u * 1.6)).lerp(new THREE.Color(0xd8300a), Math.max(0, u - 0.5) * 1.6);
      const s = sprite(glowTex(), col, 0.62 - 0.42 * u, 1 - 0.7 * u); g.add(s); puffs.push({ s, u });
    }
    // 가는 불줄기(꼬리의 중심선)
    const streak = mesh(fadeCone(0.13, 0.8, 0xff5a10, 0xfff0c0, 0.9, 12), coneMat(), false);
    streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); streak.position.copy(rock.position).addScaledVector(dir, 0.38); g.add(streak);
    const heat = sprite(glowTex(), 0xff9030, 0.7, 0.55); heat.position.copy(rock.position); g.add(heat);
    return { g, tick: (t) => {
      rock.rotation.set(t * 0.0013, t * 0.0009, 0);
      for (const { s, u } of puffs) {
        const w = Math.sin(t * 0.02 + u * 9) * 0.02 * u;
        s.position.copy(rock.position).addScaledVector(dir, 0.04 + u * 0.7); s.position.x += w; s.position.z -= w;
        s.material.opacity = (1 - 0.7 * u) * (0.85 + 0.15 * Math.sin(t * 0.03 + u * 20));
      }
      heat.material.opacity = 0.5 + 0.1 * Math.sin(t * 0.017);
    } };
  },
  // 블랙홀: 빛을 내지 않는 검은 구, 비스듬히 기운 빛 원반, 둘레의 휜 빛 고리
  hole(M) {
    const g = new THREE.Group();
    const core = mesh(new THREE.SphereGeometry(0.16, 32, 20), new THREE.MeshBasicMaterial({ color: 0x000000 }), true); g.add(core);
    const halo = sprite(haloTex(), 0xd9c4ff, 0.58, 1); g.add(halo);
    const glow = sprite(glowTex(), 0x8a5cff, 1.1, 0.45); g.add(glow);
    const tilt = new THREE.Group(); tilt.rotation.set(0.95, 0, -0.35); g.add(tilt); // 판보다 카메라 쪽으로 기울여 타원으로 보이게
    const disk = mesh(new THREE.RingGeometry(0.2, 0.5, 72, 1), new THREE.MeshBasicMaterial({ map: diskTex(), color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), false);
    tilt.add(disk);
    return { g, tick: (t) => { disk.rotation.z = -t * 0.0012; halo.material.opacity = 0.85 + 0.15 * Math.sin(t * 0.004); } };
  },
  // 폭탄: 둥근 몸통 + 금속 뚜껑 + 휜 심지 끝의 불꽃
  bomb(M) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.SphereGeometry(0.25, 32, 20), M.body));
    const capDir = new THREE.Vector3(0.45, 0.8, 0.35).normalize();
    const cap = mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.09, 16), M.metal);
    cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), capDir); cap.position.copy(capDir).multiplyScalar(0.25); g.add(cap);
    const p0 = capDir.clone().multiplyScalar(0.29);
    const curve = new THREE.CubicBezierCurve3(p0, p0.clone().add(new THREE.Vector3(0.06, 0.12, 0.02)), p0.clone().add(new THREE.Vector3(0.2, 0.1, 0.0)), p0.clone().add(new THREE.Vector3(0.2, 0.0, 0.04)));
    g.add(mesh(new THREE.TubeGeometry(curve, 12, 0.022, 6), M.wood));
    const tip = curve.getPoint(1);
    const spark = sprite(sparkTex(), 0xffe08a, 0.32); spark.position.copy(tip); g.add(spark);
    const sglow = sprite(glowTex(), 0xff7a20, 0.42, 0.8); sglow.position.copy(tip); g.add(sglow);
    return { g, tick: (t) => { const f = 0.75 + 0.25 * Math.sin(t * 0.05) * Math.sin(t * 0.031); spark.scale.setScalar(0.3 * f + 0.06); spark.material.rotation = t * 0.004; sglow.material.opacity = 0.6 + 0.3 * f; } };
  },
  // 번개: 두툼한 지그재그 번개(카메라 쪽으로 세움) + 뒤의 빛
  bolt(M) {
    const g = new THREE.Group();
    const sh = new THREE.Shape();
    [[0.1, 0.44], [-0.24, -0.02], [-0.03, -0.02], [-0.13, -0.44], [0.26, 0.07], [0.05, 0.07]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 2 }); geo.center();
    const face = new THREE.Group(); face.rotation.x = -FACE; g.add(face);
    const m = mesh(geo, M.body); face.add(m);
    const glow = sprite(glowTex(), 0xffd040, 0.95, 0.5); g.add(glow);
    return { g, tick: (t) => { face.rotation.y = Math.sin(t * 0.003) * 0.3; glow.material.opacity = 0.4 + 0.15 * Math.sin(t * 0.011); } };
  },
  // 부수기: 큰 쇠망치(머리 = 아이템 색, 양 끝 쇠테, 손잡이)
  smash(M) {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE; g.add(face);
    const ham = new THREE.Group(); ham.rotation.z = -0.62; face.add(ham);
    const head = mesh(new RoundedBoxGeometry(0.5, 0.24, 0.24, 3, 0.05), M.body); head.position.y = 0.16; ham.add(head);
    for (const s of [-1, 1]) { const band = mesh(new RoundedBoxGeometry(0.05, 0.27, 0.27, 2, 0.02), M.metal); band.position.set(s * 0.2, 0.16, 0); ham.add(band); }
    const handle = mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.52, 12), M.wood); handle.position.y = -0.14; ham.add(handle);
    const grip = mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.16, 12), M.dark); grip.position.y = -0.32; ham.add(grip);
    return { g, tick: (t) => { face.rotation.y = Math.sin(t * 0.003) * 0.28; } };
  },
  // 레이저: 가운데 렌즈가 빛나는 포탑 + 네 방향 포신과 짧은 광선
  laser(M) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.13, 24), M.body));
    const lens = mesh(new THREE.SphereGeometry(0.085, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd0f0, toneMapped: false })); lens.position.y = 0.065; g.add(lens);
    const lg = sprite(glowTex(), 0xff5dc8, 0.5, 0.7); lg.position.y = 0.09; g.add(lg);
    const beams = [], arms = [];
    // 여덟 방향(가로·세로·대각선)으로 쏘는 레이저라 포신도 여덟, 대각선은 조금 짧게
    for (let k = 0; k < 8; k++) {
      const arm = new THREE.Group(); arm.rotation.y = (k * Math.PI) / 4; g.add(arm);
      if (k % 2) arm.scale.setScalar(0.78);
      const barrel = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 12), M.metal); barrel.rotation.z = -Math.PI / 2; barrel.position.x = 0.2; arm.add(barrel);
      const mouth = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 12), new THREE.MeshBasicMaterial({ color: 0xffe0f6, toneMapped: false })); mouth.rotation.z = -Math.PI / 2; mouth.position.x = 0.285; arm.add(mouth);
      const beam = mesh(fadeTube(0.03, 0.3, 0xff2aa0, 0xffffff, 1), coneMat(), false); beam.rotation.z = -Math.PI / 2; beam.position.x = 0.285 + 0.15; arm.add(beam);
      const bglow = mesh(fadeTube(0.075, 0.3, 0xff2aa0, 0xff7ad8, 0.45), coneMat(), false); bglow.rotation.z = -Math.PI / 2; bglow.position.x = 0.285 + 0.15; arm.add(bglow);
      beams.push(beam, bglow); arms.push({ arm, barrel, mouth, beam, bglow, th: (k * Math.PI) / 4, len: k % 2 ? 0.78 : 1 });
    }
    // parts: 레이저 효과(2026-11-27)가 포탑을 크게 띄워 포신을 움직이고 빛을 키운다
    return { g, parts: { arms, lens, lg }, tick: (t) => { g.rotation.y = t * 0.0006; beams.forEach((b, i) => b.scale.set(1, 0.85 + 0.15 * Math.sin(t * 0.012 + (i >> 1)), 1)); } };
  },
  // 충격파: 가운데 구슬에서 바닥과 나란한 고리가 계속 퍼져 나간다
  wave(M) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.SphereGeometry(0.13, 28, 18), M.body));
    const og = sprite(glowTex(), 0x9fe8ff, 0.5, 0.6); g.add(og);
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const r = mesh(new THREE.TorusGeometry(1, 0.1, 6, 40), additive(0xbff2ff, 1), false); r.rotation.x = -Math.PI / 2; g.add(r); rings.push(r);
    }
    const solid = mesh(new THREE.TorusGeometry(0.27, 0.03, 8, 40), M.body); solid.rotation.x = -Math.PI / 2; g.add(solid);
    return { g, tick: (t) => { rings.forEach((r, i) => { const p = (t * 0.0007 + i / 3) % 1, s = 0.16 + p * 0.32; r.scale.setScalar(s); r.material.opacity = Math.pow(1 - p, 1.3) * 0.9; }); } };
  },
  // 튕기는 공: 테니스공 무늬, 통통 튀며 납작해진다
  ball(M) {
    const g = new THREE.Group();
    const mat = M.ballMap ? new THREE.MeshPhysicalMaterial({ map: ballTex(), roughness: 0.55, clearcoat: 0.3, emissive: 0x4a7a10, emissiveIntensity: 0.25 })
      : new THREE.MeshPhysicalMaterial({ map: ballTex(), transmission: 0.35, thickness: 0.5, roughness: 0.06, clearcoat: 1, ior: 1.5, attenuationColor: new THREE.Color(0xb8ff5a), attenuationDistance: 0.7, emissive: 0xb8ff5a, emissiveIntensity: 0.22 });
    const spin = new THREE.Group(); spin.rotation.x = -1.2; g.add(spin); // 극축을 시선과 수직으로: 이음매가 늘 보인다
    const b = mesh(new THREE.SphereGeometry(0.24, 32, 20), mat); spin.add(b);
    return { g, tick: (t) => {
      const p = (t * 0.0016) % 1, hop = Math.abs(Math.sin(p * Math.PI));
      spin.position.y = -0.14 + hop * 0.24; const sq = hop < 0.15 ? 1 - (0.15 - hop) * 1.4 : 1;
      spin.scale.set(2 - sq, 2 - sq, sq); b.rotation.y = t * 0.0025;
    } };
  },
  // 얼음: 육각기둥으로 만든 눈 결정(가지 둘씩) + 차가운 빛
  freeze(M) {
    const g = new THREE.Group();
    const parts = [];
    const prism = (len, r, ang, off) => { const c = new THREE.CylinderGeometry(r, r, len, 6); c.translate(0, len / 2, 0); c.rotateZ(ang); c.translate(...off); return c; };
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      parts.push(prism(0.36, 0.034, a, [0, 0, 0]));
      const tip = new THREE.ConeGeometry(0.034, 0.08, 6); tip.translate(0, 0.4, 0); tip.rotateZ(a); parts.push(tip);
      for (const [d, bl] of [[0.17, 0.12], [0.27, 0.08]]) {
        const bx = -Math.sin(a) * d, by = Math.cos(a) * d;
        for (const s of [-1, 1]) parts.push(prism(bl, 0.024, a + s * Math.PI / 3, [bx, by, 0]));
      }
    }
    const hub = new THREE.CylinderGeometry(0.075, 0.075, 0.07, 6); hub.rotateX(Math.PI / 2); parts.push(hub);
    const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()));
    const face = new THREE.Group(); face.rotation.x = -FACE; g.add(face);
    face.add(mesh(geo, M.ice));
    const glow = sprite(glowTex(), 0xbfe8ff, 0.9, 0.45); g.add(glow);
    return { g, tick: (t) => { face.rotation.z = t * 0.0008; face.rotation.y = Math.sin(t * 0.003) * 0.2; } };
  },
  // 방패: 위가 넓은 문장 방패, 바깥 쇠테 + 가운데 볼록 장식, 앞으로 살짝 휨
  shield(M) {
    const g = new THREE.Group();
    const shape = (s) => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0.36 * s); sh.quadraticCurveTo(0.18 * s, 0.29 * s, 0.32 * s, 0.29 * s); sh.quadraticCurveTo(0.33 * s, -0.12 * s, 0, -0.4 * s);
      sh.quadraticCurveTo(-0.33 * s, -0.12 * s, -0.32 * s, 0.29 * s); sh.quadraticCurveTo(-0.18 * s, 0.29 * s, 0, 0.36 * s);
      return sh;
    };
    const bend = (geo) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 1.1 * p.getX(i) * p.getX(i)); geo.computeVertexNormals(); return geo; };
    const rim = new THREE.ExtrudeGeometry(shape(1), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 12 });
    rim.translate(0, 0, -0.05);
    const front = new THREE.ExtrudeGeometry(shape(0.82), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 12 });
    front.translate(0, -0.01, 0);
    const face = new THREE.Group(); face.rotation.x = -FACE; g.add(face);
    face.add(mesh(bend(rim), M.metal), mesh(bend(front), M.body));
    const boss = mesh(new THREE.SphereGeometry(0.075, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.metal); boss.rotation.x = Math.PI / 2; boss.position.set(0, 0.0, 0.1); face.add(boss);
    return { g, tick: (t) => { face.rotation.y = Math.sin(t * 0.003) * 0.3; } };
  },
  // 불꽃놀이(2026-11-24 Jinwoo "로켓은 불꽃놀이로, 아이템 모양도 불꽃놀이로"): 가운데 흰 불씨에서 색색 불꽃 알이
  // 사방으로 줄지어 퍼진 국화 모양 불꽃 두 송이(큰 것 청록·분홍·노랑, 작은 것 분홍). 천천히 퍼졌다 모이며 반짝인다
  firework(M) {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE * 0.6; g.add(face);
    const bead = new THREE.SphereGeometry(1, 10, 8);
    const mats = {};
    const matOf = (c) => (mats[c] ||= new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    const bloom = (cx, cy, R, rays, cols, seed) => {
      const grp = new THREE.Group(); grp.position.set(cx, cy, 0); face.add(grp);
      const rnd = rngF(seed), beads = [];
      for (let i = 0; i < rays; i++) {
        // 피보나치 구로 고르게, 앞쪽(카메라 쪽) 반구를 조금 더
        const y = 1 - (i + 0.5) / rays * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996 + rnd() * 0.2;
        const d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r * 0.6 + 0.25).normalize();
        const c = cols[i % cols.length];
        for (let j = 0; j < 4; j++) { const m = mesh(bead, matOf(c), false); grp.add(m); beads.push({ m, d, u: (j + 1) / 4, s: 0.022 * (1.25 - j * 0.22) * (R / 0.3), ph: rnd() * 6 }); }
      }
      const core = mesh(bead, matOf(0xfff6d8), false); core.scale.setScalar(0.04 * (R / 0.3)); grp.add(core);
      const glow = sprite(glowTex(), cols[0], R * 2.2, 0.35); grp.add(glow);
      return { grp, beads, R, core, glow };
    };
    const big = bloom(0.04, 0.05, 0.36, 20, [0x46e6ff, 0xff7ad8, 0xffe066], 5);
    const small = bloom(-0.3, -0.24, 0.18, 10, [0xff7ad8, 0xffffff], 9);
    return { g, tick: (t) => {
      face.rotation.y = Math.sin(t * 0.002) * 0.3;
      for (const [B, off] of [[big, 0], [small, 1.7]]) {
        const p = 0.82 + 0.18 * Math.sin(t * 0.003 + off);
        for (const e of B.beads) {
          e.m.position.copy(e.d).multiplyScalar(B.R * e.u * p);
          e.m.position.y -= 0.05 * e.u * e.u * (B.R / 0.3); // 바깥 알은 살짝 처진다
          e.m.scale.setScalar(e.s * (0.75 + 0.35 * Math.max(0, Math.sin(t * 0.012 + e.ph))));
        }
        B.grp.rotation.z = t * 0.0004 * (off ? -1 : 1);
        B.glow.material.opacity = 0.25 + 0.12 * Math.sin(t * 0.004 + off);
      }
    } };
  },
  // 회오리: 아래가 좁고 위가 넓은 깔때기를 두 가닥 나선 띠가 감고 돌며, 작은 큐브 조각이 둘레를 돈다
  tornado(M) {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE; g.add(face);
    const H = 0.62, y0 = -0.3;
    const rad = (u) => 0.035 + 0.25 * Math.pow(u, 1.25);
    const bend = (u) => 0.07 * Math.sin(Math.PI * (1 - u)) * (1 - u); // 아래 꼬리가 옆으로 휜다
    const spin = new THREE.Group(); face.add(spin);
    const light = new THREE.MeshPhysicalMaterial({ color: 0xd9deff, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0xb8c2ff, emissiveIntensity: 0.18 });
    for (const [ph, mat] of [[0, M.body], [Math.PI, light]]) {
      const curve = new THREE.Curve(); curve.getPoint = (u, out = new THREE.Vector3()) => { const a = ph + u * 3.2 * Math.PI * 2, r = rad(u); return out.set(bend(u) + Math.cos(a) * r, y0 + H * u, Math.sin(a) * r); };
      const SEG = 72, RS = 6, geo = new THREE.TubeGeometry(curve, SEG, 0.036, RS, false);
      // 아래로 갈수록 가늘게
      const pos = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i <= SEG; i++) { const u = i / SEG; curve.getPointAt(u, c); for (let j = 0; j <= RS; j++) { const n = i * (RS + 1) + j; v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(0.35 + 0.65 * u).add(c); pos.setXYZ(n, v.x, v.y, v.z); } }
      geo.computeVertexNormals();
      spin.add(mesh(geo, mat));
    }
    // 깔때기 속(옅은 바람 몸통)
    const prof = []; for (let i = 0; i <= 10; i++) { const u = i / 10; prof.push(new THREE.Vector2(rad(u) * 0.8, y0 + H * u)); }
    const core = mesh(new THREE.LatheGeometry(prof, 24), new THREE.MeshPhysicalMaterial({ color: 0x9aa8ff, roughness: 0.4, transparent: true, opacity: 0.55, emissive: 0x6a78e0, emissiveIntensity: 0.3, side: THREE.DoubleSide, depthWrite: false }), false);
    face.add(core);
    const debris = [0.25, 0.55, 0.85].map((u, i) => { const d = mesh(new RoundedBoxGeometry(0.07, 0.07, 0.07, 1, 0.015), M.white); face.add(d); return { d, u, i }; });
    return { g, tick: (t) => {
      spin.rotation.y = t * 0.004; face.rotation.z = Math.sin(t * 0.002) * 0.08;
      for (const { d, u, i } of debris) { const a = t * 0.005 + i * 2.1, r = rad(u) + 0.08; d.position.set(bend(u) + Math.cos(a) * r, y0 + H * u, Math.sin(a) * r); d.rotation.set(t * 0.006 + i, t * 0.004, 0); }
    } };
  },
  // 톱날: 판과 나란히 누운 둥근 톱(굵은 이 10개 + 가운데 축), 돌면서 한쪽 이 끝에서 주황 불똥이 튄다
  saw(M) {
    const g = new THREE.Group();
    const N = 10, R0 = 0.235, R1 = 0.33, sh = new THREE.Shape();
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2, st = (Math.PI * 2) / N;
      const P = (r, ang) => [Math.cos(ang) * r, Math.sin(ang) * r];
      const pts = [P(R0, a), P(R1, a + st * 0.72), P(R0 + 0.025, a + st * 0.86)];
      pts.forEach(([x, y], i) => (k === 0 && i === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y)));
    }
    sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, 0.04, 0, Math.PI * 2, true); sh.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 16 });
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.7 + 0.5, uv.getY(i) / 0.7 + 0.5);
    geo.translate(0, 0, -0.011); geo.rotateX(-Math.PI / 2);
    const tilt = new THREE.Group(); tilt.rotation.set(0.32, 0, 0.12); g.add(tilt);
    const blade = new THREE.Group(); tilt.add(blade);
    blade.add(mesh(geo, new THREE.MeshPhysicalMaterial({ map: sawTex(), metalness: 0.75, roughness: 0.28, clearcoat: 0.6, emissive: 0x7a8494, emissiveIntensity: 0.25 })));
    const hub = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 24), M.dark); blade.add(hub);
    const nut = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.07, 6), M.metal); blade.add(nut);
    // 불똥: 오른쪽 아래 이 끝에서 튀어 나간다(톱 판과 따로 돌지 않음)
    const sparks = [0, 1, 2, 3].map((i) => { const s = sprite(sparkTex(), i % 2 ? 0xffb040 : 0xffe08a, 0.16); tilt.add(s); return { s, i }; });
    return { g, tick: (t) => {
      blade.rotation.y = -t * 0.006;
      for (const { s, i } of sparks) { const p = (t * 0.0022 + i / 4) % 1; s.position.set(0.3 + p * 0.22, 0.03 + Math.sin(p * Math.PI) * 0.08, 0.12 + p * 0.12 + (i - 1.5) * 0.05 * p); s.scale.setScalar(0.18 * (1 - p) + 0.03); s.material.opacity = 1 - p; }
    } };
  },
  // 분신: 주인공 색의 작은 큐브 + 옆에 밝은 테두리만 남은 반투명 사본(사이에 옅은 잔상)
  clone(M) {
    const g = new THREE.Group();
    const S = 0.3, geo = new RoundedBoxGeometry(S, S, S, 3, 0.05);
    const solid = mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x4fdcc0, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x0e9a84, emissiveIntensity: 0.45 }));
    solid.position.set(-0.17, -0.04, 0.04); g.add(solid);
    const ghost = new THREE.Group(); g.add(ghost);
    ghost.add(mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x4fdcc0, roughness: 0.2, transparent: true, opacity: 0.22, emissive: 0x4fdcc0, emissiveIntensity: 0.5, depthWrite: false }), false));
    // 테두리 12줄(가는 사각 막대): 사본이 "윤곽만 있는 나"로 읽히게
    const edgeMat = additive(0x8ffff0, 0.95), h = S / 2 - 0.012, e = 0.026;
    for (const ax of [0, 1, 2]) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
      const dims = [e, e, e]; dims[ax] = S - 0.02;
      const b = mesh(new THREE.BoxGeometry(...dims), edgeMat, false);
      const p = [0, 0, 0], o = [0, 1, 2].filter((q) => q !== ax); p[o[0]] = s1 * h; p[o[1]] = s2 * h; b.position.set(...p); ghost.add(b);
    }
    const gglow = sprite(glowTex(), 0x4fdcc0, 0.6, 0.45); ghost.add(gglow);
    // 잔상: 두 큐브 사이에 옅은 사본 하나
    const trail = mesh(geo, additive(0x4fdcc0, 0.18), false); g.add(trail);
    return { g, tick: (t) => {
      const k = 0.5 + 0.5 * Math.sin(t * 0.003);
      ghost.position.set(0.13 + 0.07 * k, -0.04 + 0.02 * k, -0.02 - 0.02 * k);
      trail.position.lerpVectors(solid.position, ghost.position, 0.5); trail.material.opacity = 0.08 + 0.12 * k;
      ghost.rotation.y = solid.rotation.y = Math.sin(t * 0.002) * 0.25;
      edgeMat.opacity = 0.75 + 0.25 * Math.sin(t * 0.008);
    } };
  },
  // 도미노: 점 없는 나무색 패 다섯 장이 한 줄로 서서 왼쪽부터 차례로 쓰러진다(주사위와 헷갈리지 않게 점을 뺐다, 2026-11-24)
  domino(M) {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE * 0.7; g.add(face);
    const tiles = [];
    for (let i = 0; i < 5; i++) {
      const t = makeDominoTile(0.34, 0.15);
      t.pivot.position.set(-0.36 + i * 0.16, -0.2, 0); t.pivot.rotation.order = 'YXZ'; t.pivot.rotation.y = Math.PI / 2;
      face.add(t.pivot); tiles.push({ piv: t.pivot, i });
    }
    return { g, tick: (t) => {
      face.rotation.y = Math.sin(t * 0.002) * 0.2;
      // 2.4초마다 왼쪽부터 쓰러졌다가 다시 선다
      const p = (t % 2400) / 2400;
      for (const { piv, i } of tiles) { const k = clamp01((p - i * 0.07) / 0.12), back = clamp01((p - 0.82) / 0.12); piv.rotation.x = (i === 4 ? 0.9 : 1.15) * k * k * (1 - back); }
    } };
  },
  // 주사위: 흰 주사위 두 개가 기울어 놓여 흔들린다(위에 5와 3)
  dice() {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE * 0.55; g.add(face);
    const d1 = makeDie(0.27), d2 = makeDie(0.27);
    d1.position.set(-0.15, 0.02, 0.02); d1.rotation.set(0.35, 0.5, 0.15);
    d2.position.set(0.16, -0.04, -0.02); d2.rotation.set(-0.2, -0.4, -0.3);
    face.add(d1, d2);
    const glow = sprite(glowTex(), 0xff4d6a, 0.7, 0.3); face.add(glow);
    return { g, tick: (t) => {
      d1.rotation.y = 0.5 + Math.sin(t * 0.003) * 0.25; d2.rotation.y = -0.4 + Math.sin(t * 0.003 + 1.7) * 0.25;
      d1.position.y = 0.02 + Math.abs(Math.sin(t * 0.004)) * 0.04; d2.position.y = -0.04 + Math.abs(Math.sin(t * 0.004 + 1.3)) * 0.04;
    } };
  },
  // 황금: 별을 새긴 금화. 잠시 멈췄다가 휙 뒤집히고, 가장자리에 반짝임
  gold(M) {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE; g.add(face);
    const coin = new THREE.Group(); face.add(coin);
    const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xffc531, metalness: 0.85, roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.1, emissive: 0xb07a00, emissiveIntensity: 0.35 });
    const bright = new THREE.MeshPhysicalMaterial({ color: 0xffe27a, metalness: 0.7, roughness: 0.18, clearcoat: 1, emissive: 0xffb000, emissiveIntensity: 0.4 });
    const disc = new THREE.CylinderGeometry(0.26, 0.26, 0.06, 40); disc.rotateX(Math.PI / 2);
    coin.add(mesh(disc, goldMat));
    for (const s of [-1, 1]) {
      const rim = mesh(new THREE.TorusGeometry(0.235, 0.022, 8, 40), bright); rim.position.z = s * 0.03; coin.add(rim);
      const lab = mesh(new THREE.CircleGeometry(0.205, 40), new THREE.MeshPhysicalMaterial({ map: x2Tex(), transparent: true, alphaTest: 0.05, metalness: 0.4, roughness: 0.3, emissive: 0xffd060, emissiveMap: x2Tex(), emissiveIntensity: 0.55 }), false);
      lab.position.z = s * 0.033; if (s < 0) lab.rotation.y = Math.PI; coin.add(lab);
    }
    const glint = sprite(sparkTex(), 0xffffff, 0.3); glint.position.set(-0.15, 0.17, 0.08); face.add(glint);
    const glow = sprite(glowTex(), 0xffc531, 0.85, 0.35); face.add(glow);
    return { g, tick: (t) => {
      // 2.6초마다 한 번 반 바퀴 뒤집기(옆면이 보이는 순간은 짧게)
      const p = (t * 0.00038) % 1, flip = p > 0.8 ? (p - 0.8) / 0.2 : 0, e = flip * flip * (3 - 2 * flip);
      coin.rotation.y = Math.PI * (Math.floor(t * 0.00038) + e) + Math.sin(t * 0.003) * 0.18;
      const k = Math.max(0, Math.sin(t * 0.005)); glint.scale.setScalar(0.05 + 0.28 * k * k); glint.material.rotation = t * 0.002;
    } };
  },
  // 무작위: 면마다 '?'가 새겨진 유리 상자. 색이 아이템 색들을 천천히 돌고, 둘레에 여러 아이템 색 반짝이가 돈다
  random(M) {
    const g = new THREE.Group();
    const face = new THREE.Group(); face.rotation.x = -FACE * 0.5; g.add(face);
    const box = new THREE.Group(); face.add(box);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xff7ad8, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xff7ad8, emissiveIntensity: 0.25 });
    box.add(mesh(new RoundedBoxGeometry(0.36, 0.36, 0.36, 3, 0.06), mat));
    const qm = new THREE.MeshBasicMaterial({ map: qTex(), transparent: true, alphaTest: 0.05, toneMapped: false });
    const faces = [[0, 0, 1, 0, 0], [0, 0, -1, 0, Math.PI], [1, 0, 0, 0, Math.PI / 2], [-1, 0, 0, 0, -Math.PI / 2], [0, 1, 0, -Math.PI / 2, 0], [0, -1, 0, Math.PI / 2, 0]];
    for (const [x, y, z, rx, ry] of faces) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.27), qm); q.position.set(x * 0.183, y * 0.183, z * 0.183); q.rotation.set(rx, ry, 0); box.add(q); }
    const cols = [0xffe066, 0x46e6ff, 0xff5dc8, 0xb8ff5a, 0xffb04a, 0xa98bff];
    const sparks = cols.map((c, i) => { const sp = sprite(sparkTex(), c, 0.14); face.add(sp); return { sp, i }; });
    const hues = [0xff7ad8, 0xffc531, 0x46e6ff, 0xb8ff5a, 0xa98bff].map((c) => new THREE.Color(c)), tmp = new THREE.Color();
    return { g, tick: (t) => {
      box.rotation.set(0.35 + Math.sin(t * 0.0013) * 0.15, t * 0.0016, Math.sin(t * 0.001) * 0.1); // 옆으로만 돌아 '?'가 뒤집히지 않게
      const h = (t * 0.0004) % hues.length, a = Math.floor(h), k = h - a;
      tmp.copy(hues[a]).lerp(hues[(a + 1) % hues.length], k * k * (3 - 2 * k)); mat.color.copy(tmp); mat.emissive.copy(tmp);
      for (const { sp, i } of sparks) {
        const ang = t * 0.003 + (i / sparks.length) * Math.PI * 2;
        sp.position.set(Math.cos(ang) * 0.33, Math.sin(t * 0.004 + i) * 0.12, Math.sin(ang) * 0.33);
        sp.scale.setScalar(0.08 + 0.08 * Math.max(0, Math.sin(t * 0.006 + i * 1.3)));
      }
    } };
  }
};

// 판 위 아이템 하나: { g, tick(ms) }. g는 칸 가운데(높이 0.5)에 두고 SCALE배 한다
export const ITEM_SCALE = 1.3;
export function makeItem(kind) {
  return BUILD[kind](palette('B', kind));
}

// 판 위 회오리 둘레 효과(2026-11-24 Jinwoo "빛나는 회오리 빼고 요소 회오리에 주변 효과만"):
// 깨진 유리 조각이 나선으로 감겨 올라가 위에서 흩어지고, 끝이 가늘어지는 바람 고리 세 줄이 높이별로 돈다.
// 원점 = 판 바닥의 회오리 발밑. tick(t, k = 크기 배율, fade = 사라짐)
export function makeTwisterFx() {
  const g = new THREE.Group();
  const N = 16, seeds = rngF(77), shard = [];
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xf2f4ff, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x8e9bff, emissiveIntensity: 0.12 });
  const bits = new THREE.InstancedMesh(new RoundedBoxGeometry(0.13, 0.13, 0.13, 1, 0.025), mat, N);
  bits.castShadow = false; bits.frustumCulled = false; g.add(bits);
  for (let i = 0; i < N; i++) shard.push({ ph: i / N, a0: seeds() * Math.PI * 2, s: 0.55 + seeds() * 0.6, sp: 0.85 + seeds() * 0.4, rx: seeds() * 6, ry: seeds() * 6 });
  // 바람 고리: 판과 나란히 누운 부채꼴 띠. 머리는 굵고 밝고 꼬리로 갈수록 가늘고 어두워진다(더하기 섞기라 어두움 = 투명)
  const arc = (r, w, len) => {
    const SEG = 40, pos = [], col = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, a = u * len, hw = w * (0.15 + 0.85 * (1 - u)) / 2, c = Math.pow(1 - u, 1.4);
      for (const s of [-1, 1]) { const rr = r + s * hw; pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr); col.push(c, c, c); }
      if (i < SEG) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xc9d1ff, vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.renderOrder = 4; return m;
  };
  const rings = [[0.2, 0.62, 0.11, 0.0055], [0.85, 0.86, 0.12, 0.0042], [1.55, 1.12, 0.13, 0.0034]].map(([y, r, w, sp], i) => {
    const pair = new THREE.Group(); pair.position.y = y; g.add(pair);
    for (let j = 0; j < 2; j++) { const m = arc(r, w, Math.PI * 0.95); m.rotation.y = j * Math.PI; pair.add(m); }
    return { pair, sp, i, y };
  });
  const M4 = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
  return { g, tick: (t, k = 1, fade = 1) => {
    for (let i = 0; i < N; i++) {
      const d = shard[i], u = (t * 0.00072 * d.sp + d.ph) % 1;
      const r = (0.32 + 0.95 * u) * k, a = d.a0 - t * 0.0062 * (1.25 - 0.5 * u) - u * 5.5; // 회오리 물체와 같은 방향으로 돈다
      P.set(Math.cos(a) * r, (0.06 + 2.0 * u) * k, Math.sin(a) * r);
      const sc = d.s * k * Math.min(1, u * 6) * (1 - Math.pow(u, 3)) * (0.3 + 0.7 * fade);
      Q.setFromEuler(E.set(d.rx + t * 0.007, d.ry + t * 0.005, 0)); S.setScalar(Math.max(1e-4, sc));
      bits.setMatrixAt(i, M4.compose(P, Q, S));
    }
    bits.instanceMatrix.needsUpdate = true;
    for (const R of rings) {
      R.pair.rotation.y = t * R.sp; R.pair.position.y = R.y * k + Math.sin(t * 0.003 + R.i * 1.7) * 0.05;
      R.pair.scale.setScalar(k * (1 + 0.05 * Math.sin(t * 0.004 + R.i)));
      for (const m of R.pair.children) m.material.opacity = 0.8 * fade;
    }
  } };
}

// 톱날 둘레 효과(2026-11-24 Jinwoo "톱니 원래 요소(내 양쪽에서 도는 톱 둘)로 돌리고 이펙트를 좀만"):
// 톱마다 뒤로 끌리는 쇳빛 바람 자국(머리가 굵고 꼬리로 가늘어짐) + 바깥으로 튀는 불똥. 원점 = 내 발밑
// tick(t, th = 첫 톱의 각(위에서 시계 방향), k = 크기)
export function makeSawFx(R = 2.15) {
  const g = new THREE.Group();
  const swoosh = (len, w) => {
    const SEG = 32, pos = [], col = [], idx = [];
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, phi = -u * len, hw = w * (0.2 + 0.8 * (1 - u)) / 2, c = Math.pow(1 - u, 1.6);
      for (const sd of [-1, 1]) { const r = R + sd * hw; pos.push(Math.sin(phi) * r, 0, -Math.cos(phi) * r); col.push(c, c, c); }
      if (i < SEG) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xc8d2e6, vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.renderOrder = 4; return m;
  };
  const trails = [0, 1].map(() => { const m = swoosh(1.5, 0.5); g.add(m); return m; });
  const rnd = rngF(41), sparks = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 10; i++) { const sp = sprite(sparkTex(), i % 3 ? 0xffb040 : 0xfff0b0, 0.2); g.add(sp); sparks.push({ sp, j, ph: i / 10, a: (rnd() - 0.5) * 0.8, up: 0.3 + rnd() * 0.6, out: 0.4 + rnd() * 0.7 }); }
  return { g, tick: (t, th, k = 1) => {
    trails.forEach((m, j) => { m.rotation.y = -(th + j * Math.PI); m.material.opacity = 0.55 * k; m.position.y = 0.36; });
    for (const p of sparks) {
      const u = (t * 0.003 + p.ph) % 1, ang = th + p.j * Math.PI;
      const ox = Math.sin(ang), oz = -Math.cos(ang), tx = Math.cos(ang), tz = Math.sin(ang); // 바깥, 진행 방향
      const r = R + 0.3 + u * p.out * 0.7, back = -u * 0.35 + p.a * u;
      p.sp.position.set(ox * r + tx * back, 0.3 + p.up * u * (1.1 - u), oz * r + tz * back);
      p.sp.scale.setScalar((0.24 * (1 - u) + 0.04) * k); p.sp.material.opacity = (1 - u) * k;
    }
  } };
}

// 튕기는 공(판 위): 펠트 결이 보이는 테니스공. tick(t, squash 0..1, 굴림 축·각)
export function makeTennisBall(r = 0.27) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const mat = new THREE.MeshPhysicalMaterial({ map: ballTex(), roughness: 0.7, sheen: 0.6, sheenColor: new THREE.Color(0xf4ffd0), sheenRoughness: 0.5, emissive: 0x3a6a08, emissiveIntensity: 0.12 });
  const ball = mesh(new THREE.SphereGeometry(r, 40, 24), mat); body.add(ball);
  return { g, body, ball };
}

function qTex() {
  return (tex.q ||= canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = '900 210px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = 'rgba(80,20,70,0.85)'; g.strokeText('?', w / 2, h / 2 + 10);
    g.fillStyle = '#ffffff'; g.fillText('?', w / 2, h / 2 + 10);
  }));
}
// 황금(×2): 동전 앞뒤에 굵은 '×2'를 새긴다(2026-11-24 Jinwoo "동전이 돈 주는 것 같아서 x2를 써 있게")
function x2Tex() {
  return (tex.x2 ||= canvasTexture(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = '900 150px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.fillStyle = 'rgba(90,50,0,0.9)'; g.fillText('×2', w / 2 + 6, h / 2 + 12); // 새긴 그림자
    g.lineWidth = 10; g.strokeStyle = '#7a4a00'; g.strokeText('×2', w / 2, h / 2 + 6);
    g.fillStyle = '#fff6c8'; g.fillText('×2', w / 2, h / 2 + 6);
  }));
}

// 아이템 크기 맞추기(2026-11-24 Jinwoo "번개가 많이 큰 기분, 크기 좀 맞춰"): 빛(스프라이트·더하기 섞기)은 빼고
// 단단한 몸체만 감싼 상자의 가장 긴 변을 잰다
export function solidSize(g, t = 0) {
  const it = g; it.updateMatrixWorld(true);
  const box = new THREE.Box3(), tmp = new THREE.Box3(), inv = new THREE.Matrix4().copy(it.matrixWorld).invert(), m4 = new THREE.Matrix4();
  it.traverse((o) => {
    if (!o.isMesh || o.isSprite || !o.visible) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every((m) => m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity < 0.6))) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)); box.union(tmp);
  });
  void t;
  const s = box.getSize(new THREE.Vector3());
  return Math.max(s.x, s.y, s.z);
}

// 불꽃놀이 알(판 위 효과): 하얀 불씨 + 그 색 빛. 위로 쏘아 올라가 터진다
export function makeShell(color = 0xffe9a0) {
  const g = new THREE.Group();
  const core = mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfffbe8, toneMapped: false }), false); g.add(core);
  const glow = sprite(glowTex(), color, 0.5, 0.75); g.add(glow);
  const spark = sprite(sparkTex(), 0xffffff, 0.35); g.add(spark);
  return { g, glow, tick: (t) => { spark.material.rotation = t * 0.01; spark.scale.setScalar(0.26 + 0.1 * Math.sin(t * 0.05)); } };
}
