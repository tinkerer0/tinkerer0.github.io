// 기기 언어를 따른다: 한국어 기기는 한국어, 그 밖은 영어
const STRINGS = {
  ko: {
    title: '턴 닷지',
    start: '시작', resume: '이어하기', newGame: '새로 시작', settings: '설정', pause: '일시정지', home: '홈',
    again: '다시', continueAd: '광고 보고 이어하기', doubleAd: '광고 보고 이번 판 해금 수치 2배', close: '닫기', best: '최고 기록',
    sfx: '효과음', music: '음악', haptics: '진동', shake: '화면 흔들림', testMode: '테스트용 · 아이템 모두 열기', autoPlay: '테스트용 · 자동 플레이',
    hapticsOk: '진동은 지원되는 기기에서만 동작합니다.', hapticsNo: '이 기기는 진동을 지원하지 않습니다.',
    clearBest: '최고 기록 지우기', privacy: '기록은 이 기기에만 저장합니다.', privacyPolicy: '개인정보 처리방침', adPrivacy: '광고 개인정보 설정',
    confirmNewTitle: '새로 시작할까요?', confirmNewCopy: (n) => `저장된 판(${n}턴)을 버립니다.`,
    confirmClearTitle: '기록을 지울까요?', confirmClearCopy: (n) => `최고 기록 ${n}을 지웁니다. 되돌릴 수 없습니다.`,
    clear: '지우기', cancel: '취소',
    saveFailed: '기록을 저장하지 못했습니다', loadFailed: '저장된 판을 불러오지 못했습니다',
    nothingToClear: '지울 기록이 없습니다', cleared: '기록을 지웠습니다', noStorage: '이 브라우저는 기록 저장을 지원하지 않습니다',
    adFailed: '광고를 불러오지 못했습니다',
    tutSwipe: '아무 곳이나 스와이프', tutItem: '아이템을 밟으면 큐브가 깨집니다',
    tutorialMove: '스와이프하면 한 칸', tutorialMark: '표시된 칸으로 큐브가 옵니다', tutorialCharge: '큐브 옆을 지나면 차오르고, 다 차면 주변이 깨집니다', tutorialItems: '아이템을 밟으면 큐브를 깹니다 · 깬 수가 점수', turnsLabel: '버틴 턴', item_smash: '무적', item_bolt: '번개', item_wave: '충격파', item_laser: '레이저', item_bomb: '폭탄', item_ball: '튕기는 공', item_hole: '블랙홀', item_freeze: '얼음', item_meteor: '유성우', item_shield: '방패', desc_smash: '5턴 동안 부딪히는 큐브를 깸', desc_bolt: '가까운 큐브부터 이어서 깸', desc_wave: '주변 3칸과 붙은 큐브를 깸', desc_laser: '여덟 방향 줄을 모두 깸', desc_ball: '벽에 튕기며 닿는 큐브를 깸', desc_bomb: '2턴 뒤 주변 7×7을 깸', desc_meteor: '판 곳곳 큐브 10개에 떨어짐', desc_shield: '한 번 버티고 둘레 큐브를 깸', desc_freeze: '3턴 멈췄다가 풀릴 때 모두 깨짐', desc_hole: '가장 붐비는 곳을 빨아들임', item_firework: '불꽃놀이', item_tornado: '회오리', item_saw: '톱날', item_clone: '분신', item_dice: '주사위', item_domino: '도미노', item_gold: '황금', desc_firework: '큐브가 많은 곳 위에서 폭죽이 터짐', desc_tornado: '판을 돌아다니며 큐브를 휩쓸어 감', desc_saw: '몇 턴 동안 내 둘레 2칸을 자름', desc_clone: '반대편 분신이 따라 움직이며 깸', desc_dice: '주사위 두 개를 굴려 나온 수만큼 깸', desc_domino: '붙은 큐브가 줄줄이 넘어짐', desc_gold: '몇 턴 동안 깬 큐브가 2점', item_random: '무작위', desc_random: '열린 아이템 중 하나가 무작위로 발동',
    help: '하는 법', rotate: '세로 화면 전용',
    fatal: '문제가 생겼습니다', reload: '다시 불러오기'
  },
  en: {
    title: 'Turn Dodge',
    start: 'Start', resume: 'Resume', newGame: 'New game', settings: 'Settings', pause: 'Pause', home: 'Home',
    again: 'Play again', continueAd: 'Watch an ad to continue', doubleAd: 'Watch an ad to double this run toward unlocks', close: 'Close', best: 'Best',
    sfx: 'Sound effects', music: 'Music', haptics: 'Vibration', shake: 'Screen shake', testMode: 'Test · all items open', autoPlay: 'Test · auto play',
    hapticsOk: 'Vibration works on supported devices only.', hapticsNo: 'This device does not support vibration.',
    clearBest: 'Clear best', privacy: 'Records stay on this device.', privacyPolicy: 'Privacy Policy', adPrivacy: 'Ad privacy settings',
    confirmNewTitle: 'Start a new game?', confirmNewCopy: (n) => `The saved game (${n} turns) will be discarded.`,
    confirmClearTitle: 'Clear your best?', confirmClearCopy: (n) => `Best ${n} will be cleared. This can't be undone.`,
    clear: 'Clear', cancel: 'Cancel',
    saveFailed: 'Could not save', loadFailed: 'Could not load the saved game',
    nothingToClear: 'No best to clear', cleared: 'Best cleared', noStorage: 'This browser cannot save records',
    adFailed: 'Ad not available',
    tutSwipe: 'Swipe anywhere', tutItem: 'Step on an item to break cubes',
    tutorialMove: 'Swipe to move one tile', tutorialMark: 'Cubes move to the marked tiles', tutorialCharge: 'Pass next to cubes to charge. When full, nearby cubes shatter', tutorialItems: 'Step on an item to break cubes · Cubes broken = score', turnsLabel: 'Turns survived', item_smash: 'Smash', item_bolt: 'Bolt', item_wave: 'Shockwave', item_laser: 'Laser', item_bomb: 'Bomb', item_ball: 'Ball', item_hole: 'Black hole', item_freeze: 'Freeze', item_meteor: 'Meteors', item_shield: 'Shield', desc_smash: 'Smash cubes you touch for 5 turns', desc_bolt: 'Chains through nearby cubes', desc_wave: 'Breaks cubes within 3 tiles and those touching them', desc_laser: 'Breaks every cube on your eight lines', desc_ball: 'Bounces off walls, breaking cubes it hits', desc_bomb: 'Blows up a 7×7 area after 2 turns', desc_meteor: 'Hits 10 cubes across the board', desc_shield: 'Survive one hit and break cubes around you', desc_freeze: 'Cubes stop for 3 turns, then all shatter', desc_hole: 'Swallows the most crowded spot', item_firework: 'Fireworks', item_tornado: 'Tornado', item_saw: 'Saw', item_clone: 'Clone', item_dice: 'Dice', item_domino: 'Domino', item_gold: 'Gold', desc_firework: 'Shells burst over the most crowded spots', desc_tornado: 'Roams the board, sweeping up cubes', desc_saw: 'Cuts a ring 2 tiles around you for a few turns', desc_clone: 'A mirror copy breaks cubes as it follows you', desc_dice: 'Roll two dice, break that many cubes', desc_domino: 'Touching cubes topple one after another', desc_gold: 'Cubes are worth 2 points for a few turns', item_random: 'Random', desc_random: 'Triggers one of your unlocked items at random',
    help: 'How to play', rotate: 'Portrait only',
    fatal: 'Something went wrong', reload: 'Reload'
  }
};

export function detectLang(list = (typeof navigator !== 'undefined' ? (navigator.languages || [navigator.language]) : [])) {
  const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null;
  if (forced === 'ko' || forced === 'en') return forced;
  const first = String(list.find(Boolean) || 'en').toLowerCase();
  return first.startsWith('ko') ? 'ko' : 'en';
}

export const LANG = detectLang();
export const T = STRINGS[LANG];
export function t(key, ...args) {
  const v = T[key] ?? STRINGS.en[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}

// data-t="key" → 글, data-t-label="key" → aria-label
export function applyStrings(root = document) {
  document.documentElement.lang = LANG;
  document.title = T.title;
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel));
}
