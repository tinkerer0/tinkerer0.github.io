// Rewarded ads through the native AdMob plugin (@capacitor-community/admob), iOS app only.
// Tracking prompt (ATT, 1.2.3): right after launch, once the first screen is drawn, the app asks with no tap needed.
// Order: ATT answer -> Google consent (UMP, a form only where the law asks, e.g. EEA/UK) -> SDK start -> first ad request.
// Ads are personalised only when tracking is allowed; otherwise every request is non-personalised (npa=1).
// 1.2.0-1.2.2 had no ATT and npa=1 only; Tail Mail 1.0.0 with that setup was rejected under 5.1.2(i) because Apple read
// Google's GDPR consent form as a tracking notice (2026-12-15), so ATT now comes first.
// Development builds skip ATT and UMP (simulator tests: once the tracking text is in Info.plist, UMP without ATT shows
// Google's IDFA explainer over the game) unless built with ATT=1. Release and recording builds always ask.
// The provider plugs into Ads (ads.js): ready() and showRewarded(placement) -> earned.

// Ad unit IDs. The app ID lives in ios/App/App/Info.plist (GADApplicationIdentifier).
// Development builds always use Google's test unit; only the release build requests real ads.
export const AD_UNITS = Object.freeze({
  revive: 'ca-app-pub-6152195213210818/9957322930', // rewarded_revive
  double: 'ca-app-pub-6152195213210818/1724830884', // rewarded_double
});
const TEST_UNIT = '';

const cap = () => window.Capacitor;
const call = (method, options = {}) => cap().nativePromise('AdMob', method, options);
export const nativeAdsAvailable = () => !!(cap()?.isNativePlatform?.() && typeof cap().nativePromise === 'function' && cap().isPluginAvailable?.('AdMob'));

// When the page may show the tracking prompt: first after the first screen is drawn (+0.5 s), then again when the app
// comes back to the front. iOS skips the prompt (status stays notDetermined) if the app is not active at that moment.
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const pageMoments = {
  async first() {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await sleep(500);
    await this.visible();
  },
  visible() {
    if (document.visibilityState === 'visible') return Promise.resolve();
    return new Promise(resolve => {
      const back = () => { if (document.visibilityState !== 'visible') return; document.removeEventListener('visibilitychange', back); resolve(); };
      document.addEventListener('visibilitychange', back);
    });
  },
  // The next chance after a skipped prompt: the app returning to the front, or a short wait (an inactive moment such as a
  // pulled-down Control Center gives no event when it ends).
  async next(tries) {
    await new Promise(resolve => {
      let done = false;
      const go = () => { if (done) return; done = true; document.removeEventListener('resume', go); document.removeEventListener('visibilitychange', go); resolve(); };
      document.addEventListener('resume', go); document.addEventListener('visibilitychange', go);
      if (tries < 10) setTimeout(go, 2000);
    });
    await this.visible(); await sleep(500);
  },
};

export class AdMobProvider {
  // release: real ad units. ask: tracking prompt and consent form (release and recording builds; dev builds only with ATT=1).
  constructor({ release, ask = release, onAdStart, onAdEnd, moments = pageMoments }) {
    this.release = release; this.ask = ask; this.onAdStart = onAdStart; this.onAdEnd = onAdEnd; this.moments = moments;
    this.loaded = {}; this.loading = {}; this.started = false; this.privacyOptions = false; this.tracking = 'notAsked';
  }
  // A status iOS cannot report counts as an answer (not allowed), so the ads never wait on it.
  async trackingStatus() { try { return (await call('trackingAuthorizationStatus'))?.status || 'unknown'; } catch { return 'unknown'; } }
  // Asks until iOS has an answer. The prompt does not depend on taps, the network or consent.
  async askTracking() {
    let status = await this.trackingStatus();
    for (let tries = 0; status === 'notDetermined'; tries++) {
      await (tries === 0 ? this.moments.first() : this.moments.next(tries));
      try { await call('requestTrackingAuthorization'); } catch {}
      status = await this.trackingStatus();
    }
    return (this.tracking = status);
  }
  // Personalised ads only after the player allowed tracking.
  npa() { return this.tracking !== 'authorized'; }
  unit(placement) { const id = AD_UNITS[placement]; return this.release && id ? id : TEST_UNIT; }
  testing(placement) { return !(this.release && AD_UNITS[placement]); }
  async start() {
    if (this.started) return; this.started = true;
    if (this.ask) {
      await this.askTracking();
      try {
        const info = await call('requestConsentInfo', {});
        if (info?.isConsentFormAvailable && info.status === 'REQUIRED') await call('showConsentForm');
        const after = await call('requestConsentInfo', {});
        this.privacyOptions = after?.privacyOptionsRequirementStatus === 'REQUIRED';
        // Obtained or not required: ads may be requested. Denied consent still allows limited ads.
      } catch { /* No consent service (offline): carry on; Google serves limited ads if any. */ }
    }
    try { await call('initialize', { initializeForTesting: !this.release }); } catch { return; }
    for (const placement of Object.keys(AD_UNITS)) this.prepare(placement);
  }
  // Loaded ads are kept per ad unit: the plugin holds one prepared ad per unit, and test builds
  // point both placements at the same test unit.
  async prepare(placement) {
    const unit = this.unit(placement);
    if (this.loaded[unit] || this.loading[unit]) return;
    this.loading[unit] = true;
    try { await call('prepareRewardVideoAd', { adId: unit, isTesting: this.testing(placement), npa: this.npa() }); this.loaded[unit] = true; }
    catch { this.loaded[unit] = false; setTimeout(() => this.prepare(placement), 30000); }
    finally { this.loading[unit] = false; }
  }
  ready(placement) { return placement ? !!this.loaded[this.unit(placement)] : Object.values(this.loaded).some(Boolean); }
  async showRewarded(placement) {
    const unit = this.unit(placement);
    if (!this.loaded[unit]) return false;
    this.loaded[unit] = false; this.onAdStart?.();
    let dismissed; const closed = new Promise(resolve => { dismissed = resolve; });
    const handles = [];
    for (const event of ['onRewardedVideoAdDismissed', 'onRewardedVideoAdFailedToShow']) {
      try { handles.push(await cap().addListener('AdMob', event, () => dismissed())); } catch {}
    }
    let earned = false;
    try { await call('showRewardVideoAd', { adId: unit }); earned = true; } catch { dismissed(); }
    // The reward arrives while the ad is still on screen; carry on only once it is closed.
    await Promise.race([closed, new Promise(resolve => setTimeout(resolve, 90000))]);
    for (const h of handles) try { (await h)?.remove?.(); } catch {}
    this.onAdEnd?.();
    this.prepare(placement);
    return earned;
  }
  async showPrivacyOptions() { try { await call('showPrivacyOptionsForm'); } catch {} }
}
