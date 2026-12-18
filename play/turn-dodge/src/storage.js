import { BOARD_HEIGHT, BOARD_WIDTH, DodgeSim, ITEMS } from './sim.js';

export const SAVE_KEY = 'turn-dodge.save.v1';
export const SAVE_VERSION = 1;
export const MAX_BEST = 10000000;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    best: 0,
    // 점수(깬 큐브 수) 최고 기록. best는 예전 점수(버틴 턴 수) 기록이라 남겨만 둔다(2026-11-22)
    bestBroken: 0,
    // 모든 판에서 깬 큐브 수 합(아이템 해금 기준)과, 새로 연 아이템을 다음 판 첫 아이템으로 줄지
    totalBroken: 0,
    nextFirstItem: null,
    settings: {
      sfx: true,
      music: true,
      haptics: true,
      // 화면 흔들림·당김(2026-11-26: 기기 '동작 줄이기'와 상관없이 연출은 켜고, 흔들림만 여기서 끈다)
      shake: true,
      // 테스트용: 아이템을 모두 연다. 출시 빌드(TEST_BUILD=false)에서는 칸도 숨기고 무시한다
      test: true,
      // 테스트용: 판을 봇이 대신 둔다(아이템을 노림), 판이 끝나면 새 판
      auto: false
    },
    tutorialSeen: false,
    run: null,
    // 저장된 판에서 광고 이어하기를 이미 썼는지(한 판에 한 번)
    runRevived: false
  };
}

function sanitizeSettings(raw, save, markRepaired) {
  if (!raw || typeof raw !== 'object') {
    if (raw !== undefined) markRepaired();
    return;
  }
  for (const key of ['sfx', 'music', 'haptics', 'shake', 'test', 'auto']) {
    if (typeof raw[key] === 'boolean') {
      save.settings[key] = raw[key];
    } else if (raw[key] !== undefined) {
      markRepaired();
    }
  }
}

export function sanitizeRun(raw) {
  if (!raw || typeof raw !== 'object') return null;
  try {
    const sim = DodgeSim.fromSnapshot(raw);
    if (sim.width !== BOARD_WIDTH || sim.height !== BOARD_HEIGHT) return null;
    return sim.snapshot();
  } catch (error) {
    return null;
  }
}

export function loadSave(storage) {
  const target = storage ?? globalThis.localStorage;
  const fallback = createDefaultSave();
  let raw = null;
  try {
    raw = target.getItem(SAVE_KEY);
  } catch (error) {
    return { save: fallback, repaired: false, available: false };
  }
  if (!raw) return { save: fallback, repaired: false, available: true };

  let data = null;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    return { save: fallback, repaired: true, available: true };
  }
  if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) {
    return { save: fallback, repaired: true, available: true };
  }

  const save = createDefaultSave();
  let repaired = false;
  const markRepaired = () => { repaired = true; };

  if (Number.isInteger(data.best) && data.best >= 0 && data.best <= MAX_BEST) {
    save.best = data.best;
  } else if (data.best !== undefined) {
    markRepaired();
  }

  if (Number.isInteger(data.bestBroken) && data.bestBroken >= 0 && data.bestBroken <= MAX_BEST) {
    save.bestBroken = data.bestBroken;
  } else if (data.bestBroken !== undefined) {
    markRepaired();
  }

  if (Number.isInteger(data.totalBroken) && data.totalBroken >= 0 && data.totalBroken <= MAX_BEST) {
    save.totalBroken = data.totalBroken;
  } else if (data.totalBroken !== undefined) {
    markRepaired();
  }
  if (data.nextFirstItem === null || (typeof data.nextFirstItem === 'string' && ITEMS.kinds.includes(data.nextFirstItem))) {
    save.nextFirstItem = data.nextFirstItem;
  } else if (data.nextFirstItem !== undefined) {
    markRepaired();
  }

  sanitizeSettings(data.settings, save, markRepaired);

  if (typeof data.tutorialSeen === 'boolean') {
    save.tutorialSeen = data.tutorialSeen;
  } else if (data.tutorialSeen !== undefined) {
    markRepaired();
  }

  if (data.run !== null && data.run !== undefined) {
    const run = sanitizeRun(data.run);
    if (run) {
      save.run = run;
    } else {
      markRepaired();
    }
  }

  if (typeof data.runRevived === 'boolean') {
    save.runRevived = save.run ? data.runRevived : false;
  } else if (data.runRevived !== undefined) {
    markRepaired();
  }

  return { save, repaired, available: true };
}

export function persistSave(save, storage) {
  const target = storage ?? globalThis.localStorage;
  try {
    target.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch (error) {
    return false;
  }
}
