// 유리와 대리석 색 조합. 재질은 같고 색만 다르다(design/redesign-3d-2026-11-22/colors.html에서 비교)
export const PALETTES = [
  { key: 'ivory', name: '흰 대리석 · 호박 · 청록', desc: '지금 시안', bg: 'radial-gradient(120% 75% at 50% 32%, #f7f5f1 0%, #e6e1d8 62%, #d3ccc0 100%)',
    cellA: '#f6f4ef', cellB: '#d3cec5', vein: [78, 76, 74], veinA: [0.16, 0.5], gold: [186, 146, 88], goldP: 0.18, groove: 'rgba(70,64,56,0.28)', grooveHi: 'rgba(255,255,255,0.55)', side: 0xeae6de, brass: 0xc9a066,
    player: { color: 0xffbe5c, atten: 0xf08a12, vane: 0xd9541c, shadow: 0x7a4708, caustic: 0xffe1a0 }, cube: { color: 0xd2f5ee, atten: 0x1b9a8c, dist: 1.3, shadow: 0x0f5a52 }, ghost: [0x2f9a8f, 0x1f766d],
    ui: { ink: '#2a2723', p: ['#ffd6b4', '#ffa468', '#f2843f', '#cc5f22'], o: ['#bdf0e6', '#4fb3a6', '#2f8c82', '#1f6a62'], crown: '#e0952f' } },
  { key: 'nero', name: '검은 대리석 · 호박 · 젖빛 유리', desc: '어둡고 묵직함', dark: true, bg: 'radial-gradient(120% 75% at 50% 32%, #34343a 0%, #1d1d21 62%, #101012 100%)',
    cellA: '#26262a', cellB: '#161618', vein: [232, 228, 220], veinA: [0.12, 0.42], gold: [212, 172, 104], goldP: 0.22, groove: 'rgba(0,0,0,0.5)', grooveHi: 'rgba(255,255,255,0.08)', side: 0x1f1f22, brass: 0xd1a865,
    // 검은 광택면에 방 조명이 하얗게 비치지 않도록 윤기를 조금 무르게
    top: { rough: 0.4, coatRough: 0.35, coat: 0.6 },
    player: { color: 0x4fdcc0, atten: 0x0e9a84, vane: 0x0b6e60, shadow: 0x000000, caustic: 0x8ff0dc, trans: 0.45, attenDist: 1.0, emissive: 0x077a66, emissiveI: 0.75 }, cube: { color: 0xf4f8fa, atten: 0xc9d6de, dist: 3, trans: 0.42, rough: 0.3, shadow: 0x000000 }, ghost: [0xe8eef2, 0xffffff],
    ui: { ink: '#f2efe8', p: ['#c2f4e8', '#6ee0c9', '#2fbea4', '#1d8a77'], o: ['#ffffff', '#d9e2e8', '#a9b8c2', '#7f909c'], crown: '#e9b55a' } },
  { key: 'verde', name: '초록 대리석 · 금빛 · 젖빛 유리', desc: '진한 초록판, 밝은 바탕', bg: 'radial-gradient(120% 75% at 50% 32%, #f3f4ef 0%, #dde3dc 62%, #c6cfc6 100%)',
    cellA: '#2c5548', cellB: '#1f3f35', vein: [220, 236, 226], veinA: [0.12, 0.42], gold: [214, 180, 112], goldP: 0.12, groove: 'rgba(0,0,0,0.38)', grooveHi: 'rgba(255,255,255,0.1)', side: 0x24463b, brass: 0xc9a066,
    player: { color: 0xffc95c, atten: 0xe8900f, vane: 0xc9481a, shadow: 0x2a1a04, caustic: 0xffd47a }, cube: { color: 0xf6fbf8, atten: 0xc6dcd2, dist: 3, trans: 0.42, rough: 0.3, shadow: 0x0c1f18 }, ghost: [0xe6f5ee, 0xffffff],
    ui: { ink: '#22312b', p: ['#ffe7a8', '#f6b84a', '#dc8e22', '#b86c12'], o: ['#ffffff', '#cfe3da', '#8fb3a4', '#5d8a78'], crown: '#d9a03a' } },
  { key: 'rosa', name: '분홍 대리석 · 에메랄드 · 루비', desc: '부드럽고 화사함', bg: 'radial-gradient(120% 75% at 50% 32%, #fbf3f1 0%, #efdcd7 62%, #e0c6bf 100%)',
    cellA: '#f6e9e5', cellB: '#e8cfc8', vein: [168, 118, 112], veinA: [0.14, 0.4], gold: [196, 150, 110], goldP: 0.2, groove: 'rgba(120,70,62,0.26)', grooveHi: 'rgba(255,255,255,0.55)', side: 0xefdcd6, brass: 0xd4a088,
    player: { color: 0x7fe0b6, atten: 0x0f8a5e, vane: 0x0b6b48, shadow: 0x0b4a33, caustic: 0xc8ffe6 }, cube: { color: 0xffc4c8, atten: 0xc8243a, dist: 0.9, shadow: 0x6a1020 }, ghost: [0xd8475a, 0xa82438],
    ui: { ink: '#3a2624', p: ['#d8ffee', '#62cf9f', '#1f9a6c', '#0f6e4b'], o: ['#ffd9dc', '#f0707e', '#c83a4c', '#962333'], crown: '#c98a6a' } },
  { key: 'azure', name: '회청 대리석 · 산호 · 보라', desc: '맑고 시원함', bg: 'radial-gradient(120% 75% at 50% 32%, #f3f6f9 0%, #dfe5ec 62%, #c9d2dd 100%)',
    cellA: '#eef1f5', cellB: '#d2dae4', vein: [84, 100, 124], veinA: [0.12, 0.38], gold: [150, 160, 180], goldP: 0.15, groove: 'rgba(60,72,92,0.26)', grooveHi: 'rgba(255,255,255,0.6)', side: 0xe2e7ee, brass: 0xc5ccd6,
    player: { color: 0xffa48c, atten: 0xe8431f, vane: 0xc23016, shadow: 0x6a1a08, caustic: 0xffd0c0 }, cube: { color: 0xd8d4ff, atten: 0x5a48e0, dist: 1.1, shadow: 0x231a6a }, ghost: [0x6a5cf0, 0x4a3cc8],
    ui: { ink: '#25303d', p: ['#ffe0d6', '#ff9a7e', '#ee6040', '#c8401f'], o: ['#ecebff', '#a69cff', '#6f62e8', '#4d40c4'], crown: '#e8754f' } },
  { key: 'sand', name: '모래빛 트래버틴 · 코발트 · 호박', desc: '따뜻한 베이지', bg: 'radial-gradient(120% 75% at 50% 32%, #f8f2e8 0%, #eadcc6 62%, #d8c4a6 100%)',
    cellA: '#f2e7d4', cellB: '#e2cfb0', vein: [150, 112, 72], veinA: [0.12, 0.36], gold: [120, 90, 60], goldP: 0.25, groove: 'rgba(110,80,46,0.28)', grooveHi: 'rgba(255,255,255,0.5)', side: 0xe8dac2, brass: 0xb58a55,
    player: { color: 0x9cc0ff, atten: 0x1f55e0, vane: 0x173ea8, shadow: 0x0d2266, caustic: 0xcfe0ff }, cube: { color: 0xffd9a0, atten: 0xe07a10, dist: 0.9, shadow: 0x6a3a06 }, ghost: [0xe08a1c, 0xb8661a],
    ui: { ink: '#33281c', p: ['#dbe7ff', '#7aa2ff', '#3a6ae8', '#1f47b8'], o: ['#ffe9c4', '#f6b75a', '#de8a28', '#b8661a'], crown: '#c9862e' } }
];

// 지금 쓰는 조합. Jinwoo가 색을 고르면 이 값만 바꾼다
export const DEFAULT_PALETTE = 'nero';

export function paletteByKey(key) {
  return PALETTES.find((p) => p.key === key) || PALETTES.find((p) => p.key === DEFAULT_PALETTE);
}

// 바탕 그라데이션의 가운데 색(브라우저 막대·빈 화면 색)
export function baseColor(P) {
  const m = P.bg.match(/#[0-9a-f]{6}(?= 62%)/i);
  return m ? m[0] : '#1d1d21';
}

export function applyPalette(root, P) {
  root.style.setProperty('--bg', P.bg);
  root.style.setProperty('--base', baseColor(P));
  root.style.setProperty('--hero-img', `url("assets/ui/hero-${P.key}.png")`);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', baseColor(P));
  root.style.setProperty('--ink', P.ui.ink);
  root.style.setProperty('--crown', P.ui.crown);
  P.ui.p.forEach((c, i) => root.style.setProperty(`--p${i}`, c));
  P.ui.o.forEach((c, i) => root.style.setProperty(`--o${i}`, c));
  root.classList.toggle('dark', Boolean(P.dark));
}
