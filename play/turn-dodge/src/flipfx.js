// Blender에서 구운 연속 그림(플립북)으로 순간 효과를 그린다(tools/blender/fx_flip.py → assets/fx/flip).
// 번개·레이저·충격파·폭탄 터짐·유성은 판 위 물체가 아니라 잠깐 번쩍이고 사라지는 효과라, 물체 대신 그림을 쓴다(2026-11-23 Jinwoo).
// 그림 한 장 = 4×4칸 16프레임, 검은 바탕에 빛만 있어 더하기로 섞는다.
// ribbon: 길이 방향 축을 따라 카메라 쪽으로 세운 띠(축 고정 빌보드). 꼭짓점마다 프레임 번호를 주어 띠 안에서도 나이가 이어진다
// (레이저 몸통은 머리가 지나간 순서대로 사라짐). sprite: 카메라를 보는 네모. flat: 판에 눕힌 네모(충격파·폭탄).
import * as THREE from 'three';

const VERT = /* glsl */ `
attribute vec2 aUv; attribute float aFrame; attribute float aFade;
varying vec2 vUv; varying float vFrame; varying float vFade;
void main() { vUv = aUv; vFrame = aFrame; vFade = aFade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

const FRAG = /* glsl */ `
uniform sampler2D uMap; uniform float uWrap; uniform float uLoop; uniform float uGain; uniform vec3 uTint; uniform float uTinted;
varying vec2 vUv; varying float vFrame; varying float vFade;
vec2 tileUv(float f, vec2 uv) { float c = mod(f, 4.0), r = floor(f / 4.0); return vec2((c + uv.x) / 4.0, 1.0 - (r + 1.0 - uv.y) / 4.0); }
void main() {
  if (vFade <= 0.0 || vFrame < 0.0 || (uLoop < 0.5 && vFrame >= 15.999)) discard;
  float u = uWrap > 0.5 ? fract(vUv.x) : vUv.x;
  vec2 uv = vec2(clamp(u, 0.003, 0.997), clamp(vUv.y, 0.003, 0.997));
  // 칸이 바뀌는 곳에서도 밉맵이 튀지 않게 이어진 좌표로 기울기를 준다
  vec2 gx = dFdx(vUv) * 0.25, gy = dFdy(vUv) * 0.25;
  float f = uLoop > 0.5 ? mod(vFrame, 16.0) : vFrame;
  float f0 = floor(f), k = f - f0, f1 = uLoop > 0.5 ? mod(f0 + 1.0, 16.0) : min(f0 + 1.0, 15.0);
  vec2 a = tileUv(f0, uv), b = tileUv(f1, uv);
  vec3 e = mix(textureGrad(uMap, a, gx, gy).rgb, textureGrad(uMap, b, gx, gy).rgb, k);
  // 물들이기: 밝기만 남기고 색을 입힌다(블랙홀 닫힘 고리를 보라로)
  if (uTinted > 0.5) e = vec3(max(e.r, max(e.g, e.b))) * uTint;
  gl_FragColor = vec4(e * uGain * vFade, 1.0);
  #include <colorspace_fragment>
}`;

export class FlipLayer {
  // map: 연속 그림, wrap: 길이 방향으로 이어 붙임(레이저 몸통), loop: 프레임 반복(레이저 머리·유성)
  constructor(scene, map, { max = 64, wrap = false, loop = false, gain = 1, tint = null } = {}) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(max * 8), 2).setUsage(THREE.DynamicDrawUsage);
    this.frame = new THREE.BufferAttribute(new Float32Array(max * 4), 1).setUsage(THREE.DynamicDrawUsage);
    this.fade = new THREE.BufferAttribute(new Float32Array(max * 4), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aUv', this.uv); g.setAttribute('aFrame', this.frame); g.setAttribute('aFade', this.fade);
    const idx = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uMap: { value: map }, uWrap: { value: wrap ? 1 : 0 }, uLoop: { value: loop ? 1 : 0 }, uGain: { value: gain }, uTint: { value: new THREE.Color(tint ?? 0xffffff) }, uTinted: { value: tint == null ? 0 : 1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, // 띠·네모를 어느 쪽에서 봐도
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.cam = new THREE.Vector3(); this._d = new THREE.Vector3(); this._s = new THREE.Vector3(); this._m = new THREE.Vector3(); this._c = new THREE.Vector3();
  }

  begin(camera) { this.n = 0; camera.getWorldPosition(this.cam); }

  put(i, k, p, u, v, f, a) {
    const o = (i * 4 + k);
    this.pos.setXYZ(o, p.x, p.y, p.z); this.uv.setXY(o, u, v); this.frame.setX(o, f); this.fade.setX(o, a);
  }

  // a→b 띠(폭 w). u0→u1: 그림 가로 좌표, fa→fb: 양 끝 프레임 번호, flip: 위아래 뒤집기
  ribbon(a, b, w, u0, u1, fa, fb, alpha = 1, flip = false) {
    if (this.n >= this.max) return;
    const d = this._d.subVectors(b, a), m = this._m.addVectors(a, b).multiplyScalar(0.5);
    const s = this._s.crossVectors(d, this._c.subVectors(this.cam, m)).normalize().multiplyScalar(w / 2);
    const v0 = flip ? 1 : 0, v1 = 1 - v0, i = this.n++;
    this.put(i, 0, this._c.copy(a).sub(s), u0, v0, fa, alpha);
    this.put(i, 1, this._c.copy(a).add(s), u0, v1, fa, alpha);
    this.put(i, 2, this._c.copy(b).add(s), u1, v1, fb, alpha);
    this.put(i, 3, this._c.copy(b).sub(s), u1, v0, fb, alpha);
  }

  // 카메라를 보는 네모. dir(세계 방향)이 그림의 +X. 그림 가로 x0..x1, 세로 ±h(크기 배율 size)
  sprite(c, dir, size, f, { x0 = -0.75, x1 = 0.25, h = 0.5, alpha = 1 } = {}) {
    if (this.n >= this.max) return;
    const toCam = this._m.subVectors(this.cam, c).normalize();
    const r = this._d.copy(dir).addScaledVector(toCam, -dir.dot(toCam)).normalize();
    const up = this._s.crossVectors(toCam, r).normalize();
    const i = this.n++, P = this._c;
    const corner = (k, x, y, u, v) => { P.copy(c).addScaledVector(r, x * size).addScaledVector(up, y * size); this.put(i, k, P, u, v, f, alpha); };
    corner(0, x0, -h, 0, 0); corner(1, x0, h, 0, 1); corner(2, x1, h, 1, 1); corner(3, x1, -h, 1, 0);
  }

  // 판에 눕힌 네모(가운데 c, 반폭 half). 그림의 위쪽 = 판의 먼 쪽(-z)
  flat(c, half, f, alpha = 1) {
    if (this.n >= this.max) return;
    const i = this.n++, P = this._c;
    const corner = (k, sx, sz, u, v) => { P.set(c.x + sx * half, c.y, c.z + sz * half); this.put(i, k, P, u, v, f, alpha); };
    corner(0, -1, 1, 0, 0); corner(1, -1, -1, 0, 1); corner(2, 1, -1, 1, 1); corner(3, 1, 1, 1, 0);
  }

  end() {
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.geometry.setDrawRange(0, this.n * 6);
    for (const at of [this.pos, this.uv, this.frame, this.fade]) { at.needsUpdate = true; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * 4 * at.itemSize); }
  }

  clear() { this.n = 0; this.mesh.visible = false; }
}
