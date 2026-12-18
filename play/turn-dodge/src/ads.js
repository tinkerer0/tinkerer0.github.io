// 광고(AdMob, @capacitor-community/admob). 아이폰 앱에서만 실제 광고, 웹/PWA에는 광고가 없다.
// - 배너: 판·홈·결과 화면 아래에 계속(2026-11-24 Jinwoo "아래 계속 두는 걸로"). 실제 높이를 --ad로 알려 화면 아래 단추·판이 그만큼 올라간다.
// - 보상형: 결과 창 '해금 수치 2배'(이번 판 깬 수만큼 더, 같은 날 Jinwoo)와 '이어하기'(한 판에 한 번).
// - 추적 허용 창(ATT, 1.0.3부터): 첫 실행 때 첫 화면이 그려지고 0.5초 뒤 탭·네트워크·동의 결과와 무관하게 묻는다.
//   앱이 다시 앞으로 올 때 아직 답이 없으면(창을 못 띄웠으면) 다시 묻는다. 광고 준비 순서는 ATT 답 → Google 동의 창(UMP,
//   유럽 등 Google이 요구하는 곳만) → SDK 시작 → 첫 광고 요청. 허용하지 않았으면 모든 요청을 비맞춤(npa=1)으로 한다.
//   1.0.2까지는 ATT 없이 npa만 썼는데, 같은 구성인 Tail Mail 1.0.0이 심사 기기에 UMP 동의 창이 뜨자 5.1.2(i)로
//   반려됐다(2026-12-15, Apple은 그 창을 추적 고지로 보고 ATT 허락을 먼저 받으라 함).
// ?dev=1 웹에서는 보상형을 흉내(0.6초 뒤 보상)로 확인한다.
const dev = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev');

// ATT·UMP를 묻는지. 원본은 false: 개발 빌드(npm run app, 시뮬레이터 시험)는 둘 다 건너뛰고 Google 시험 광고를 비맞춤으로만.
// 출시·녹화 빌드(RELEASE=1, AUTOPLAY=1 RELEASE=1)는 tools/build-app.mjs가 www/ 사본만 true로 바꾼다(녹화 빌드도 반드시 묻는다).
// 개발 빌드에서 묻는 흐름을 보려면 ADS_PROMPTS=1 npm run app
const PROMPTS = false;
const ATT_DELAY_MS = 500;

// 원본은 늘 false. 출시 빌드는 RELEASE=1 npm run app 이 www/ 사본만 true로 바꾼다(개발 중 실제 광고를 누르면 무효 트래픽)
const RELEASE = false;
// 실제 광고 단위(AdMob 앱 'Turn Dodge' iOS, 2026-11-25 만듦, 스토어 미연결 — 출시 뒤 App Store에 연결). 비어 있으면 출시 빌드도 시험 단위를 쓴다.
// 앱 ID ca-app-pub-6152195213210818~1325281143 은 ios/App/App/Info.plist의 GADApplicationIdentifier
export const AD_UNITS = Object.freeze({
  banner: 'ca-app-pub-6152195213210818/8732997879', // Bottom banner
  double: 'ca-app-pub-6152195213210818/6841331700', // rewarded_double
  revive: 'ca-app-pub-6152195213210818/6443671066' // rewarded_revive
});
const TEST = Object.freeze({ banner: 'ca-app-pub-3940256099942544/2435281174', rewarded: 'ca-app-pub-3940256099942544/1712485313' });

const cap = () => globalThis.Capacitor;
const call = (method, options = {}) => cap().nativePromise('AdMob', method, options);
const native = () => Boolean(cap()?.isNativePlatform?.() && typeof cap().nativePromise === 'function' && cap().isPluginAvailable?.('AdMob'));
const unit = (placement) => (RELEASE && AD_UNITS[placement]) || (placement === 'banner' ? TEST.banner : TEST.rewarded);
const testing = (placement) => !(RELEASE && AD_UNITS[placement]);

let started = null, ready = false, bannerWant = false, bannerMade = false, privacyOptions = false;
const loaded = {}, loading = {};
let hooks = {};
// 추적 허용 답: 'authorized' | 'denied' | 'restricted' | 'notDetermined'. 'authorized'일 때만 맞춤 광고(npa 없음)
let trackingStatus = 'notDetermined', tracking = null;
const npa = () => trackingStatus !== 'authorized';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
const painted = () => new Promise((resolve) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => resolve()) : setTimeout(resolve, 16)));

async function readTracking() {
  try { return (await call('trackingAuthorizationStatus'))?.status || 'notDetermined'; }
  catch (error) { console.warn('[ads] tracking status', error?.message || error); return 'unknown'; }
}

// 추적 허용 창. 답(허용·거부·제한)이 나오면 끝난다. 앱이 활성이 아니어서 창을 못 띄웠으면(답이 그대로 notDetermined)
// 다음에 앱이 앞으로 오거나(visibilitychange) 다시 활성이 될 때(focus) 또 묻고, 그때까지 광고 준비는 기다린다.
function askTracking() {
  if (tracking) return tracking;
  tracking = new Promise((resolve) => {
    let busy = false, done = false;
    const attempt = async () => {
      if (busy || !visible()) return;
      if (done) { readTracking().then((s) => { if (s !== 'unknown') trackingStatus = s; }); return; } // 설정에서 바꿨을 수 있다
      busy = true;
      try {
        let status = await readTracking();
        if (status === 'notDetermined') {
          await painted();
          await sleep(ATT_DELAY_MS); // 첫 화면이 그려진 뒤에
          if (visible()) {
            try { await call('requestTrackingAuthorization'); } catch (error) { console.warn('[ads] tracking', error?.message || error); }
            status = await readTracking();
          }
        }
        if (status !== 'notDetermined') {
          done = true;
          trackingStatus = status === 'unknown' ? 'denied' : status;
          resolve(trackingStatus);
        }
      } finally { busy = false; }
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', attempt);
    if (typeof window !== 'undefined') window.addEventListener('focus', attempt);
    attempt();
  });
  return tracking;
}

function setBannerHeight(px) {
  document.documentElement.style.setProperty('--ad', `${Math.max(0, Math.ceil(px))}px`);
  hooks.onLayout?.();
}

async function prepare(placement) {
  const id = unit(placement);
  if (loaded[id] || loading[id]) return;
  loading[id] = true;
  try { await call('prepareRewardVideoAd', { adId: id, isTesting: testing(placement), npa: npa() }); loaded[id] = true; }
  catch (error) { loaded[id] = false; setTimeout(() => prepare(placement), 30000); }
  finally { loading[id] = false; }
}

// Google 동의 창(UMP). 유럽 등 Google이 요구하는 곳에서만 창이 뜬다
async function consent() {
  try {
    const info = await call('requestConsentInfo', {});
    if (info?.isConsentFormAvailable && info.status === 'REQUIRED') await call('showConsentForm');
    // 유럽 등 Google이 요구하는 곳에서는 설정에 '광고 개인정보 설정'을 보인다
    const after = await call('requestConsentInfo', {});
    privacyOptions = after?.privacyOptionsRequirementStatus === 'REQUIRED';
    if (privacyOptions) hooks.onPrivacyOptions?.();
  } catch (error) { /* 동의 서비스에 못 닿음(오프라인): 그대로 진행, Google이 제한 광고만 준다 */ }
}

async function bannerOn() {
  if (!ready) return;
  try {
    if (bannerMade) await call('resumeBanner');
    else {
      bannerMade = true;
      await call('showBanner', { adId: unit('banner'), adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing('banner'), npa: npa() });
    }
  } catch (error) { bannerMade = false; console.warn('[ads] banner', error?.message || error); }
}

export const ads = {
  // onLayout: 배너 높이가 바뀌면 판 배치를 다시, onAdStart/onAdEnd: 보상형 광고가 화면을 덮는 동안 소리·판 멈춤
  start(options = {}) {
    hooks = options;
    if (!native() || started) return started;
    started = (async () => {
      // 개발 빌드(PROMPTS=false)는 ATT·UMP를 건너뛴다: 추적 허용 문구가 있는 앱에서 ATT 없이 UMP를 부르면
      // Google의 'IDFA 안내' 창이 시험을 막는다(Tail Mail 2026-12-16). 그래도 요청은 늘 비맞춤(npa)
      if (PROMPTS) {
        await askTracking();
        await consent();
      }
      try {
        await cap().addListener('AdMob', 'bannerAdSizeChanged', (size) => { if (size?.height) setBannerHeight(size.height); });
        await call('initialize', { initializeForTesting: !RELEASE, maxAdContentRating: 'General' });
      } catch (error) { console.warn('[ads] init', error?.message || error); return; }
      ready = true;
      if (bannerWant) bannerOn();
      prepare('double'); prepare('revive');
    })();
    return started;
  },
  banner(on) {
    bannerWant = Boolean(on);
    if (!native() || !ready) return;
    if (bannerWant) bannerOn();
    else if (bannerMade) { call('hideBanner').catch(() => {}); setBannerHeight(0); }
  },
  showPrivacyOptions() { if (native()) call('showPrivacyOptionsForm').catch(() => {}); },
  available() {
    return native() || dev;
  },
  // 보상을 받았으면 true. 준비 안 됐거나 실패하면 false(부른 쪽이 알림을 띄운다)
  async showRewarded(placement = 'revive') {
    if (native()) {
      const id = unit(placement);
      if (!ready || !loaded[id]) { prepare(placement); return false; }
      loaded[id] = false;
      hooks.onAdStart?.();
      let dismissed; const closed = new Promise((resolve) => { dismissed = resolve; });
      const handles = [];
      for (const event of ['onRewardedVideoAdDismissed', 'onRewardedVideoAdFailedToShow']) {
        try { handles.push(await cap().addListener('AdMob', event, () => dismissed())); } catch (error) {}
      }
      let earned = false;
      try { await call('showRewardVideoAd', { adId: id }); earned = true; } catch (error) { dismissed(); }
      // 보상은 광고가 떠 있는 동안 오므로 닫힌 뒤에 이어 간다
      await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 90000))]);
      for (const h of handles) try { await h?.remove?.(); } catch (error) {}
      hooks.onAdEnd?.();
      prepare(placement);
      return earned;
    }
    if (dev) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return true;
    }
    return false;
  }
};
