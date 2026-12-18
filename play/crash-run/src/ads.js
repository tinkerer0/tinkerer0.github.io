// Rewarded ads only: the player chooses to watch one for a second chance or
// double parts. No ad is ever shown without that choice.
// Until an ad network is wired in, nothing is offered. A development build can
// switch on a stand-in ("광고 자리 보기") that pays out after a short cover.
import {UI} from './i18n.js';
export class Ads {
  constructor(isTest) { this.isTest = isTest; this.provider = null; }
  // A real provider is an object with `ready(placement)` and `showRewarded(placement) -> Promise<boolean>`.
  use(provider) { this.provider = provider; }
  available(placement) { return !!(this.provider?.ready?.(placement) || this.isTest()); }
  // Resolves true only when the reward was earned.
  async showRewarded(placement) {
    if (this.provider?.ready?.(placement)) { try { return !!(await this.provider.showRewarded(placement)); } catch { return false; } }
    if (!this.isTest()) return false;
    const cover = document.createElement('div'); cover.className = 'ad-standin'; cover.textContent = UI.adStandin;
    document.body.append(cover); await new Promise(resolve => setTimeout(resolve, 1200)); cover.remove(); return true;
  }
}
