// The bottom banner ad (AdMob through @capacitor-community/admob), iPhone app only; the web and
// dev pages have no ads (nothing native to call) and keep the band empty.
// Order on a new install: the tracking prompt (App Tracking Transparency) about half a second after
// the boot cover shows, no tap needed, whatever the network or consent → Google's consent form (UMP)
// in regions that require it (EEA, UK, ...) → SDK start → banner. Ads are personalised only when
// tracking is allowed; otherwise every request asks for non-personalised ads (npa=1).
// Why: Tail Mail 1.0.0 (2026-12-15) was rejected under App Review 5.1.2(i) with no ATT + npa=1 +
// UMP: the reviewer saw the UMP form (which mentions personalised ads) and Apple wants ATT first.
// The prompt is a system alert over the WebView, so the boot cover cannot hide it. If the app is
// not active when it is asked (iOS then shows nothing and the status stays notDetermined), it is
// asked again a second later while the page is visible, and on the next return to the app.
// In regions that need it, settings show "광고 개인정보 설정" (privacyOptions).
// The band the banner goes in is the game's own (game.js AD_CSS + the safe area: the world is laid
// out above it and the ground runs under it), so a banner that fails to load leaves plain ground.

// The app ID is in ios/App/App/Info.plist (GADApplicationIdentifier). Dev builds always ask for
// Google's test banner; only the release build (tools/build-app.mjs RELEASE=1 → meta build=release)
// asks for the real unit (a tap on a real ad in development is invalid traffic).
export const AD_UNITS = Object.freeze({
  banner: 'ca-app-pub-6152195213210818/7681848071', // banner_bottom
});
const TEST_BANNER = '';
const RETRY_MS = 60000;
const ATT_DELAY_MS = 500; // after the boot cover shows: the first screen is up and the app active
const ATT_RETRY_MS = 1000; // the prompt was not shown (app not active): ask again while visible
const ATT_RETRIES = 30; // then wait for the next return to the app (resume / visible)

const cap = () => globalThis.Capacitor;
const call = (method, options = {}) => cap().nativePromise('AdMob', method, options);
export const nativeAds = () => Boolean(cap()?.isNativePlatform?.() && typeof cap().nativePromise === 'function' && cap().isPluginAvailable?.('AdMob'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = () => globalThis.document?.visibilityState !== 'hidden';

// ---------- tracking prompt (ATT) ----------
// 'authorized' | 'denied' | 'restricted' | 'notDetermined', or null when it cannot be read
async function trackingStatus() {
  try {
    return (await call('trackingAuthorizationStatus'))?.status ?? null;
  } catch {
    return null;
  }
}

let asking = null; // the running ask: one prompt at a time, everyone waits for the same answer
let watching = false;

// Asks once per install, only while iOS has no answer (notDetermined). Resolves with the status once
// answered (or once it gives up for now; the next return to the app asks again). Web: nothing.
export function askTracking({ delayMs = ATT_DELAY_MS, retryMs = ATT_RETRY_MS, retries = ATT_RETRIES } = {}) {
  if (!nativeAds()) return Promise.resolve(null);
  if (!watching) {
    watching = true;
    // back in the app with no answer yet (it was in the background or not active when asked)
    const again = () => visible() && askTracking({ delayMs, retryMs, retries });
    globalThis.document?.addEventListener?.('resume', again);
    globalThis.document?.addEventListener?.('visibilitychange', again);
  }
  if (asking) return asking;
  asking = (async () => {
    let status = await trackingStatus();
    if (status !== 'notDetermined') return status;
    await wait(delayMs);
    for (let i = 0; i <= retries && status === 'notDetermined'; i++) {
      if (i > 0) await wait(retryMs);
      if (!visible()) break; // in the background: asked on the next return
      try {
        await call('requestTrackingAuthorization');
      } catch {
        break;
      }
      // read it again: the request does not report it, and iOS shows nothing while not active
      status = await trackingStatus();
    }
    return status;
  })().finally(() => {
    asking = null;
  });
  return asking;
}

// release: real units; onHeight(px): the banner's height on screen (0 while none shows), for a band
// that is too short for it; onPrivacyOptions(): the region needs the "ad privacy" row in settings;
// tracking: the launch-time askTracking() (asked here if not given), waited for before anything else
export function startAds({ release = false, onHeight = () => {}, onPrivacyOptions = () => {}, tracking = null } = {}) {
  if (!nativeAds()) return { privacy() {}, available: false };
  const unit = release ? AD_UNITS.banner : TEST_BANNER;
  let retry = 0;
  const show = async () => {
    clearTimeout(retry);
    try {
      // personalised only when tracking is allowed (read each time: it can change in iOS Settings)
      const npa = (await trackingStatus()) !== 'authorized';
      await call('showBanner', { adId: unit, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !release, npa });
    } catch {
      retry = setTimeout(show, RETRY_MS);
    }
  };
  (async () => {
    // the tracking answer first: nothing is asked of Google (consent, SDK, ads) before it
    await (tracking || askTracking()).catch(() => {});
    try {
      const info = await call('requestConsentInfo', {});
      if (info?.isConsentFormAvailable && info.status === 'REQUIRED') await call('showConsentForm');
      const after = await call('requestConsentInfo', {});
      if (after?.privacyOptionsRequirementStatus === 'REQUIRED') onPrivacyOptions();
      // obtained or not required: ads may be asked for (denied consent still allows limited ads)
    } catch { /* no consent service (offline): carry on, Google serves limited ads if any */ }
    try {
      await cap().addListener('AdMob', 'bannerAdSizeChanged', (s) => onHeight(Math.max(0, Number(s?.height) || 0)));
      // a failed load takes the banner away (the band shows the ground); ask again a minute later
      await cap().addListener('AdMob', 'bannerAdFailedToLoad', () => {
        clearTimeout(retry);
        retry = setTimeout(show, RETRY_MS);
      });
      await call('initialize', { initializeForTesting: !release, maxAdContentRating: 'General' });
    } catch {
      return;
    }
    show();
  })();
  return {
    available: true,
    privacy() {
      call('showPrivacyOptionsForm').catch(() => {});
    },
  };
}
