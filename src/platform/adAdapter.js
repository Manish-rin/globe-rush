// Thin swappable Ad & Lifecycle Adapter.
// Configured for GameMonetize out of the box (replace GAME_ID with your dashboard Game ID).
// Easily swap to GameDistribution / CrazyGames / Poki without touching core game code.

export const PLATFORM_CONFIG = {
  provider: 'gamemonetize', // 'gamemonetize' | 'mock'
  adCooldownMs: 65000, // Friendly cooldown (65s) so players never get spammed
  enableDevMock: true, // Simulates SDK_GAME_PAUSE / SDK_GAME_START locally when SDK isn't loaded
};

function getConfiguredGameId() {
  return (window.SDK_OPTIONS && typeof window.SDK_OPTIONS.gameId === 'string')
    ? window.SDK_OPTIONS.gameId.trim()
    : '';
}

class AdAdapter {
  constructor() {
    this.sdkReady = false;
    this.lastAdAt = 0;
    this.onPause = null;
    this.onResume = null;
    this.showing = false;
    this.adsShown = 0;
  }

  init({ onPause, onResume }) {
    this.onPause = onPause;
    this.onResume = onResume;

    // Hook into window.SDK_OPTIONS events dispatched by index.html GameMonetize snippet
    window.__GLOBE_RUSH_SDK_EVENT = (eventName) => {
      if (eventName === 'SDK_READY') {
        this.sdkReady = true;
      } else if (eventName === 'SDK_GAME_PAUSE') {
        this.showing = true;
        this.onPause?.();
      } else if (eventName === 'SDK_GAME_START') {
        this.showing = false;
        this.onResume?.();
      }
    };

    if (window.__GLOBE_RUSH_SDK_READY) {
      this.sdkReady = true;
    }
  }

  /**
   * Requests an interstitial ad at a natural game break (round complete, retry, mode switch).
   * Always resolves safely via `onDone` even if ads are blocked or on cooldown.
   */
  showBreakAd({ reason = 'break', force = false, onDone = null } = {}) {
    const now = Date.now();
    const cooldownOk = force || now - this.lastAdAt >= PLATFORM_CONFIG.adCooldownMs;

    if (!cooldownOk) {
      onDone?.({ shown: false, reason: 'cooldown' });
      return;
    }

    // Real GameMonetize SDK available? Reads single source of truth from index.html window.SDK_OPTIONS.gameId
    const gameId = getConfiguredGameId();
    const hasRealSdk =
      PLATFORM_CONFIG.provider === 'gamemonetize' &&
      gameId.length > 0 &&
      gameId !== 'REPLACE_WITH_YOUR_GAMEMONETIZE_GAME_ID' &&
      typeof window.sdk !== 'undefined' &&
      typeof window.sdk.showBanner === 'function';

    if (hasRealSdk) {
      this.lastAdAt = now;
      this.adsShown++;
      const prevResume = this.onResume;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.onResume = prevResume;
        this.showing = false;
        prevResume?.();
        onDone?.({ shown: true, provider: 'gamemonetize' });
      };
      this.onResume = finish;
      try {
        window.sdk.showBanner();
        // Safety fallback if SDK never fires SDK_GAME_START
        setTimeout(finish, 8000);
      } catch {
        finish();
      }
      return;
    }

    // Optional local mock ad preview (only when explicitly triggered from the dev button or force=true)
    if (PLATFORM_CONFIG.enableDevMock && force) {
      this._showMockOverlay(reason, onDone);
      return;
    }

    onDone?.({ shown: false, reason: 'sdk-not-configured' });
  }

  _showMockOverlay(reason, onDone) {
    this.lastAdAt = Date.now();
    this.adsShown++;
    window.__GLOBE_RUSH_SDK_EVENT?.('SDK_GAME_PAUSE');

    const el = document.createElement('div');
    el.className = 'mock-ad-overlay';
    el.innerHTML = `
      <div class="mock-ad-card">
        <div class="mock-ad-badge">SDK PAUSE / AD TEST (${reason})</div>
        <h2>GameMonetize Interstitial Simulation</h2>
        <p>Loop paused & audio muted via <code>SDK_GAME_PAUSE</code>.</p>
        <div class="mock-ad-timer">Resuming in <strong id="mock-ad-sec">3</strong>s…</div>
        <button class="btn btn-primary" id="mock-ad-skip" type="button">Resume Now (SDK_GAME_START)</button>
      </div>
    `;
    document.body.appendChild(el);

    let sec = 3;
    const secEl = el.querySelector('#mock-ad-sec');
    const close = () => {
      clearInterval(timer);
      el.remove();
      window.__GLOBE_RUSH_SDK_EVENT?.('SDK_GAME_START');
      onDone?.({ shown: true, provider: 'mock' });
    };
    const timer = setInterval(() => {
      sec--;
      if (sec <= 0) close();
      else if (secEl) secEl.textContent = String(sec);
    }, 1000);
    el.querySelector('#mock-ad-skip').addEventListener('click', close);
  }
}

export const adAdapter = new AdAdapter();
