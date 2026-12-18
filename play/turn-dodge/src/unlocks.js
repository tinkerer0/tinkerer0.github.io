// 아이템 해금: 지금까지 깬 큐브 수(모든 판 합)가 기준을 넘을 때마다 하나씩 열린다.
// 첫 해금은 첫 판이나 둘째 판 안에 오게, 뒤로 갈수록 간격을 넓혔다. 처음 열 가지의 마지막은 판의 큐브를 모두 얼려 깨는 얼음
// (2026-11-24 얼음이 풀릴 때 판 전체가 깨지게 바뀌어 가장 큰 보상이 되어 블랙홀과 차례를 바꿨다).
export const START_KINDS = Object.freeze(['bolt', 'wave', 'smash']);
export const UNLOCKS = Object.freeze([
  { kind: 'laser', at: 20 },
  { kind: 'ball', at: 50 },
  { kind: 'bomb', at: 100 },
  { kind: 'meteor', at: 170 },
  { kind: 'shield', at: 260 },
  { kind: 'hole', at: 380 },
  { kind: 'freeze', at: 540 },
  // 2026-11-24 새 아이템은 얼음 뒤에 간격을 계속 넓혀 붙였다. 처음 기준(마지막 3300)은 봇 기준 전부 여는 데 4~6시간이라
  // 뒤쪽 하나에 30분~1시간이 걸려, 얼음 뒤 간격을 약 0.65배로 줄였다(Jinwoo 동의). 간격은 계속 커지게 둔다.
  { kind: 'firework', at: 710 },
  { kind: 'tornado', at: 890 },
  { kind: 'saw', at: 1090 },
  { kind: 'clone', at: 1300 },
  { kind: 'dice', at: 1530 }, // 2026-11-24 도미노 자리를 주사위로 바꿈
  { kind: 'gold', at: 1780 },
  { kind: 'domino', at: 2050 }, // 2026-11-24 주사위와 함께 17번째로 되돌림(황금 뒤)
  { kind: 'random', at: 2340 } // 2026-11-24 무작위(열린 아이템 중 하나가 발동)
]);
export const ALL_KINDS = Object.freeze([...START_KINDS, ...UNLOCKS.map((u) => u.kind)]);

export function unlockedKinds(total) {
  return [...START_KINDS, ...UNLOCKS.filter((u) => total >= u.at).map((u) => u.kind)];
}
export function nextUnlock(total) {
  return UNLOCKS.find((u) => total < u.at) || null;
}
// 다음 해금까지 진행도(0~1)와 앞 기준
export function unlockProgress(total) {
  const next = nextUnlock(total);
  if (!next) return null;
  const i = UNLOCKS.indexOf(next), from = i === 0 ? 0 : UNLOCKS[i - 1].at;
  return { next, from, frac: Math.max(0, Math.min(1, (total - from) / (next.at - from))) };
}
export function newlyUnlocked(before, after) {
  return UNLOCKS.filter((u) => before < u.at && after >= u.at).map((u) => u.kind);
}
