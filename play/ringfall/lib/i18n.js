// 글자: 기기 언어가 한국어면 한국어, 아니면 영어. game.html?lang=en|ko 로 바꿔 볼 수 있다.
// 브라우저 밖(검사)에서는 한국어다. 게임 문구는 사실만 짧게 적는다.
function detect() {
  if (!globalThis.window) return 'ko';
  const forced = new URLSearchParams(globalThis.location?.search || '').get('lang');
  const tag = forced || globalThis.navigator?.languages?.[0] || globalThis.navigator?.language || 'en';
  return /^ko/i.test(tag) ? 'ko' : 'en';
}
export const LANG = detect();

const STR = {
  privacy: { ko: '광고는 직접 누를 때만 나옴', en: 'Ads play only when you tap' }, // 1.2.0부터 보상형 광고(Google AdMob)가 있어 '수집 안 함·인터넷 없음'을 뺐다
  adPrivacy: { ko: '광고 개인정보 설정', en: 'Ad privacy settings' },
  feedback: { ko: '의견 보내기', en: 'Send feedback' },
  feedbackNote: { ko: '보내 주신 의견은 읽고 반영하겠습니다', en: 'We read every message and will use it in updates' },
  rateNote: { ko: '개발자에게 별점은 큰 힘이 됩니다', en: 'Ratings mean a lot to the developer' },
  rate: { ko: '평가하기', en: 'Rate Ringfall' },
  copied: { ko: '메일 주소를 복사했습니다', en: 'Email address copied' },
  privacyLink: { ko: '개인정보 처리방침', en: 'Privacy Policy' },
  monochrome: { ko: '모노톤', en: 'Monochrome' },
  title: { ko: '링폴', en: 'Ringfall' },
  start: { ko: '시작', en: 'Play' },
  help: { ko: '조작법', en: 'How to play' },
  paused: { ko: '일시정지', en: 'Paused' },
  resume: { ko: '계속', en: 'Resume' },
  home: { ko: '메인으로', en: 'Main menu' },
  cancel: { ko: '취소', en: 'Cancel' },
  tapStart: { ko: '탭해서 시작', en: 'Tap to start' },
  tapRetry: { ko: '탭해서 다시', en: 'Tap to retry' },
  skins: { ko: '스킨', en: 'Skins' },
  use: { ko: '사용', en: 'Use' },
  inUse: { ko: '사용 중', en: 'In use' },
  close: { ko: '닫기', en: 'Close' },
  pierce: { ko: '관통', en: 'Pierce' },
  revive: { ko: '광고 보고 이어하기', en: 'Watch an ad to continue' },
  tutFire: { ko: ['벽의 틈으로 공을 통과시키기', '화면을 당겼다 놓으면 반대쪽으로 발사'], en: ['Send the ball through the gap', 'Pull back and release to fire the opposite way'] },
  tutFireKey: { ko: ['벽의 틈으로 공을 통과시키기', '←→ 로 겨냥, 떼면 발사'], en: ['Send the ball through the gap', '←→ to aim, release to fire'] },
  tutTurn: { ko: ['누르고 있으면 느려짐', '당겼다 놓아 다음 틈 쪽으로 꺾기'], en: ['Hold to slow time', 'Pull and release to turn toward the next gap'] },
  tutTurnKey: { ko: ['←→ 를 누르는 동안 느려짐', '떼면 다음 틈 쪽으로 꺾임'], en: ['Hold ←→ to slow time', 'Release to turn toward the next gap'] },
  tutCombo: { ko: ['벽을 연달아 깨면 콤보', '이 막대는 콤보가 끊기기까지 남은 시간', '다 줄기 전에 다음 벽을 깨면 다시 참'], en: ['Break walls in a row for a combo', 'This bar is the time left before the combo breaks', 'Break the next wall in time and it refills'] },
  tutPierce: { ko: ['이 금빛 막대가 다 차면 관통', '원래는 콤보를 끊지 않고 60겹을 깨야 참', '지금은 거의 채워 둠 · 벽을 몇 개 더 깨기'], en: ['When this gold bar fills, the ball pierces', 'Normally it takes 60 walls without breaking the combo', 'It is almost full now · break a few more walls'] },
  tutDanger: { ko: ['벽이 붉은 선까지 조이면 끝'], en: ['It ends when the walls reach the red line'] },
  tutPierceMono: { ko: ['아래 막대가 다 차면 관통', '원래는 콤보를 끊지 않고 60겹을 깨야 참', '지금은 거의 채워 둠 · 벽을 몇 개 더 깨기'], en: ['When the lower bar fills, the ball pierces', 'Normally it takes 60 walls without breaking the combo', 'It is almost full now · break a few more walls'] },
  tutDangerMono: { ko: ['벽이 가운데 위험선까지 조이면 끝'], en: ['It ends when the walls reach the inner limit'] },
};
export const tr = key => STR[key]?.[LANG] ?? STR[key]?.ko ?? key;
