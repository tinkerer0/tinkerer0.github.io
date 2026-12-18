// 판 위 효과: 대리석에 비치는 순간 빛. 충격파 고리 등 순간 효과 그림은 flipfx.js(Blender 연속 그림)로 옮겼다.
// 유리 조각·가루는 Blender 강체 기록(shatter3d.js)으로 옮겼다(2026-11-23 Jinwoo "코드로 만든것 다 바꿔줘").
// 2026-11-22 Jinwoo "효과가 게임 그림체랑 안어울리는 느낌" → 빛 점·네온 고리·빛 덩어리를 모두 버리고
// 판과 큐브와 같은 재질(유리·황동·빛 반사)로만 만든다.
// 모두 미리 만들어 두고 재사용한다(판 도중에 재질·빛 개수가 바뀌어 셰이더를 다시 만들지 않게).
import * as THREE from 'three';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class Fx {
  constructor(scene, bounds = { x: 4.85, z: 6.85 }) {
    this.scene = scene;
    this.bounds = bounds;
    // 순간 조명(대리석 광택에 비친다). 개수를 고정해 두고 세기만 바꾼다
    this.lights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 5.5, 2);
      l.position.set(0, -20, 0); scene.add(l);
      this.lights.push({ l, t0: -1e9, life: 1, peak: 0 });
    }
    this.lightNext = 0;
  }

  light(x, z, { color = 0xfff4e6, intensity = 5, life = 240, y = 0.9 } = {}, now) {
    const L = this.lights[this.lightNext]; this.lightNext = (this.lightNext + 1) % this.lights.length;
    L.l.color.set(color); L.l.position.set(x, y, z);
    Object.assign(L, { t0: now, life, peak: intensity });
  }

  update(now, dt) {
    for (const L of this.lights) {
      const T = clamp01((now - L.t0) / L.life);
      L.l.intensity = T >= 1 ? 0 : L.peak * Math.pow(1 - T, 2);
    }
  }

  clear() {
    for (const L of this.lights) { L.l.intensity = 0; L.peak = 0; }
  }
}
