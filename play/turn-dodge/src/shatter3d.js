// Blender에서 만든 큐브 깨짐을 재생한다(tools/blender/shatter.py → assets/fx/shatter.json).
// Blender가 게임과 같은 둥근 큐브를 보로노이로 쪼개고 강체 물리로 터뜨린 움직임을 프레임마다 기록했다.
// 여기서는 그 기록을 셰이더에서 읽어 조각을 옮길 뿐이다(강체 VAT: 조각마다 위치·회전을 텍스처에서 읽음).
// 변형 하나 = InstancedMesh 하나(깨진 큐브 하나 = 인스턴스 하나), 그리기 2번(겉면·자른 면).
import * as THREE from 'three';

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

const HEAD = /* glsl */ `
uniform sampler2D uVat; uniform float uTime; uniform float uFrames; uniform float uFps; uniform float uShrink;
attribute float aPiece; attribute float aStart;
vec3 vatRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
// 조각 i의 f프레임: (f, 2i) = 위치, (f, 2i+1) = 회전(사원수)
const SAMPLE = /* glsl */ `
float vatT = max(0.0, uTime - aStart) * uFps;
float vatF0 = min(floor(vatT), uFrames - 1.0);
float vatF1 = min(vatF0 + 1.0, uFrames - 1.0);
float vatFr = clamp(vatT - vatF0, 0.0, 1.0);
int vatRow = int(aPiece + 0.5) * 2;
vec3 vatP = mix(texelFetch(uVat, ivec2(int(vatF0), vatRow), 0).xyz, texelFetch(uVat, ivec2(int(vatF1), vatRow), 0).xyz, vatFr);
vec4 vatQ0 = texelFetch(uVat, ivec2(int(vatF0), vatRow + 1), 0);
vec4 vatQ1 = texelFetch(uVat, ivec2(int(vatF1), vatRow + 1), 0);
if (dot(vatQ0, vatQ1) < 0.0) vatQ1 = -vatQ1;
vec4 vatQ = normalize(mix(vatQ0, vatQ1, vatFr));
float vatS = 1.0 - uShrink * smoothstep(0.72, 1.0, vatT / (uFrames - 1.0));
`;

function inject(mat, uniforms, withNormal) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD);
    if (withNormal) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <beginnormal_vertex>', SAMPLE + '\nvec3 objectNormal = vatRot(vatQ, vec3(normal));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif')
        .replace('#include <begin_vertex>', 'vec3 transformed = vatRot(vatQ, vec3(position) * vatS) + vatP;');
    } else {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', SAMPLE + '\nvec3 transformed = vatRot(vatQ, vec3(position) * vatS) + vatP;');
    }
  };
  mat.customProgramCacheKey = () => 'td-vat-' + (withNormal ? 'n' : 'd');
}

export class BakedShatter {
  // mats: { outer, cut } = 깨지기 전 큐브와 같은 재질(복사해서 씀)
  // keep: 끝난 뒤에도 조각이 판에 남는다(내 큐브가 깨져 끝난 판)
  constructor(scene, data, mats, { perVariant = 40, keep = false, variants = null } = {}) {
    this.keep = keep;
    this.fps = data.fps; this.frames = data.frames;
    this.life = (data.frames - 1) / data.fps * 1000;
    this.time = { value: 0 };
    this.variants = (variants ? data.variants.slice(0, variants) : data.variants).map((v) => {
      const pos = new Float32Array(b64(v.position)), nor = new Float32Array(b64(v.normal)), pid = new Uint8Array(b64(v.piece));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('aPiece', new THREE.BufferAttribute(Float32Array.from(pid), 1));
      const start = new THREE.InstancedBufferAttribute(new Float32Array(perVariant), 1);
      start.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aStart', start);
      g.addGroup(0, v.groups[0], 0);
      g.addGroup(v.groups[0], v.groups[1], 1);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
      // VAT: 가로 = 프레임, 세로 = 조각×2
      const raw = new Float32Array(b64(v.vat)), P = v.pieces, F = data.frames;
      const tex = new Float32Array(F * P * 2 * 4);
      for (let f = 0; f < F; f++) for (let p = 0; p < P; p++) {
        const s = (f * P + p) * 7, r0 = ((2 * p) * F + f) * 4, r1 = ((2 * p + 1) * F + f) * 4;
        tex[r0] = raw[s]; tex[r0 + 1] = raw[s + 1]; tex[r0 + 2] = raw[s + 2]; tex[r0 + 3] = 1;
        tex[r1] = raw[s + 3]; tex[r1 + 1] = raw[s + 4]; tex[r1 + 2] = raw[s + 5]; tex[r1 + 3] = raw[s + 6];
      }
      const vat = new THREE.DataTexture(tex, F, P * 2, THREE.RGBAFormat, THREE.FloatType);
      vat.minFilter = vat.magFilter = THREE.NearestFilter; vat.needsUpdate = true;
      const uniforms = { uVat: { value: vat }, uTime: this.time, uFrames: { value: F }, uFps: { value: data.fps }, uShrink: { value: keep ? 0 : 1 } };
      const outer = mats.outer.clone(), cut = mats.cut.clone();
      inject(outer, uniforms, true); inject(cut, uniforms, true);
      const mesh = new THREE.InstancedMesh(g, [outer, cut], perVariant);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      inject(depth, uniforms, false);
      mesh.customDepthMaterial = depth;
      const white = new THREE.Color(0xffffff);
      for (let i = 0; i < perVariant; i++) mesh.setColorAt(i, white); // 인스턴스 색(색유리 조각)
      mesh.count = 0; mesh.visible = false;
      scene.add(mesh);
      return { mesh, start, live: [], cap: perVariant };
    });
    this.next = 0;
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.col = new THREE.Color();
  }

  // (x, y, z) = 큐브 가운데, dirX·dirZ = 밀려나는 방향(없으면 아무 쪽). 큐브 모양이 맞게 90° 단위로만 돌린다
  // scale: 크기, color: 조각 유리색(재질 색에 곱함)
  spawn(x, y, z, dirX, dirZ, now, { scale = 1, color = 0xffffff, snap = true } = {}) {
    const v = this.variants[this.next]; this.next = (this.next + 1) % this.variants.length;
    let yaw;
    if (dirX || dirZ) { yaw = Math.atan2(-dirZ, dirX); if (snap) yaw = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2); }
    else yaw = snap ? Math.floor(Math.random() * 4) * (Math.PI / 2) : Math.random() * Math.PI * 2;
    if (v.live.length >= v.cap) v.live.shift();
    v.live.push({ x, y, z, yaw, t0: now, scale, color });
  }

  update(now) {
    this.time.value = now / 1000;
    for (const v of this.variants) {
      while (!this.keep && v.live.length && now - v.live[0].t0 > this.life) v.live.shift();
      const n = v.live.length;
      v.mesh.count = n; v.mesh.visible = n > 0;
      if (!n) continue;
      for (let i = 0; i < n; i++) {
        const e = v.live[i];
        this.q.setFromAxisAngle(this.up, e.yaw); this.p.set(e.x, e.y, e.z); this.sc.setScalar(e.scale);
        this.m4.compose(this.p, this.q, this.sc);
        v.mesh.setMatrixAt(i, this.m4);
        v.mesh.setColorAt(i, this.col.setHex(e.color));
        v.start.array[i] = e.t0 / 1000;
      }
      v.mesh.instanceMatrix.needsUpdate = true; v.mesh.instanceColor.needsUpdate = true;
      v.start.needsUpdate = true;
    }
  }

  clear() { for (const v of this.variants) { v.live.length = 0; v.mesh.count = 0; v.mesh.visible = false; } }
}
