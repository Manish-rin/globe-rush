import { WorldMapRenderer } from './map/renderer.js';
import { SNAP_PACKS, CURATED_LINKS, isoToFlag } from './data/countryFacts.js';
import { sound } from './audio/synth.js';
import { adAdapter, PLATFORM_CONFIG } from './platform/adAdapter.js';
import { progress, THEMES, PIN_STYLES } from './state/progress.js';
import { leaderboard, LB_MODES } from './state/leaderboard.js';
import { ICONS } from './ui/icons.js';
import { PinDropMode } from './modes/pinDrop.js';
import { BorderSnapMode } from './modes/borderSnap.js';
import { BorderLinkMode } from './modes/borderLink.js';
import { SurvivalRushMode } from './modes/survivalRush.js';

class GlobeRushApp {
  constructor() {
    this.canvas = document.getElementById('map-canvas');
    this.hudTop = document.getElementById('hud-top');
    this.hudPrompt = document.getElementById('hud-prompt');
    this.homeOverlay = document.getElementById('home-overlay');
    this.modalOverlay = document.getElementById('modal-overlay');
    this.toastBox = document.getElementById('toast-box');
    this.loadingOverlay = document.getElementById('loading-overlay');

    this.map = null;
    this.activeModeName = null;
    this.activeMode = null;
    this.modes = {};
    this.pausedBySdk = false;
    this.pausedByVisibility = false;
    this.lastTs = 0;
    this._toastTimers = [];

    this.hud = { update: () => this.renderHud() };
  }

  async init() {
    // Inject bespoke vector icons into static chrome
    const le = document.getElementById('loader-emblem');
    if (le) le.innerHTML = ICONS.logo;
    document.getElementById('btn-zoom-in').innerHTML = ICONS.plus;
    document.getElementById('btn-zoom-out').innerHTML = ICONS.minus;
    document.getElementById('btn-zoom-reset').innerHTML = ICONS.reset;

    // Load official world map (Survey of India POV: unified J&K, Ladakh, PoK, Aksai Chin, Arunachal)
    const res = await fetch('./data/world-official.json');
    const worldData = await res.json();

    this.map = new WorldMapRenderer(this.canvas, worldData);
    this.applyTheme();

    this.modes = {
      pinDrop: new PinDropMode(this),
      borderSnap: new BorderSnapMode(this),
      borderLink: new BorderLinkMode(this),
      survival: new SurvivalRushMode(this),
      daily: new SurvivalRushMode(this),
    };

    // Map click routing
    this.map.onCountryClick = (ev) => {
      sound.unlock();
      if (this.activeMode && typeof this.activeMode.onClick === 'function') {
        this.activeMode.onClick(ev);
      } else if (ev.feature) {
        // Playful home-screen exploration: tap any country to inspect its flag & stamp bounce!
        sound.tap();
        this.map.addRipple(ev.feature.lbl[0], ev.feature.lbl[1], progress.getTheme().accent, 65);
        this.toast(`${isoToFlag(ev.feature.iso2)} ${ev.feature.name}`, 'info');
      }
    };

    // Camera buttons
    document.getElementById('btn-zoom-in').addEventListener('click', () => {
      sound.unlock();
      sound.tap();
      this.map.zoomButton(1.38);
    });
    document.getElementById('btn-zoom-out').addEventListener('click', () => {
      sound.unlock();
      sound.tap();
      this.map.zoomButton(1 / 1.38);
    });
    document.getElementById('btn-zoom-reset').addEventListener('click', () => {
      sound.unlock();
      sound.tap();
      this.map.resetView(false);
    });

    // Apply saved mute state
    sound.setUserMuted(progress.data.muted);

    // Initialize GameMonetize / platform ad adapter
    adAdapter.init({
      onPause: () => {
        this.pausedBySdk = true;
        this._syncPauseState();
      },
      onResume: () => {
        this.pausedBySdk = false;
        this._syncPauseState();
      },
    });

    // Pause loop & mute audio cleanly when player switches tabs or minimizes iframe
    document.addEventListener('visibilitychange', () => {
      this.pausedByVisibility = document.hidden;
      this._syncPauseState();
    });

    // Unlock audio on first gesture anywhere
    window.addEventListener('pointerdown', () => sound.unlock(), { once: true });

    // Helpful desktop hotkeys (M = Mute, R = Reset View, H = Hint/Radar, Esc = Home)
    window.addEventListener('keydown', (e) => {
      if (this.pausedBySdk) return;
      const k = e.key.toLowerCase();
      if (k === 'm') {
        progress.setMuted(!progress.data.muted);
        sound.setUserMuted(progress.data.muted);
        if (!progress.data.muted) sound.tap();
      } else if (k === 'r') {
        this.map.resetView(false);
      } else if (k === 'h' && this.activeMode && this.modalOverlay.classList.contains('hidden')) {
        this.activeMode.useHint?.() || this.activeMode.useRadar?.();
      } else if (k === 'escape' && this.activeModeName) {
        if (!this.modalOverlay.classList.contains('hidden')) {
          if (this.activeMode?.finished || this.activeMode?.done || this.activeMode?.solved) {
            this.showHome();
          } else {
            this.closeModal();
          }
        } else {
          this.showHome();
        }
      }
    });

    this._hudDirty = false;
    progress.subscribe(() => {
      this.applyTheme();
      if (this._hudDirty) return;
      this._hudDirty = true;
      requestAnimationFrame(() => {
        this._hudDirty = false;
        if (!this.activeModeName) this.renderHome();
        else if (this.modalOverlay.classList.contains('hidden')) this.renderHud();
      });
    });

    // Click outside modal backdrop closes sub-pickers/Passport cleanly (not summary screens!)
    this.modalOverlay.addEventListener('click', (e) => {
      if (e.target === this.modalOverlay && !this.activeModeName) {
        this.closeModal();
      }
    });

    // Render home hub and dismiss splash smoothly
    this.showHome();
    requestAnimationFrame(() => {
      this.loadingOverlay.classList.add('fade-out');
      setTimeout(() => this.loadingOverlay.classList.add('hidden'), 380);
    });

    // Start 60fps loop
    this.lastTs = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  applyTheme() {
    const t = progress.getTheme();
    const isDark = t.id === 'arcade' || t.id === 'neon';
    this.map?.setTheme(t);
    document.body.classList.toggle('theme-dark', isDark);
    document.documentElement.style.setProperty('--bg-glass', isDark ? 'rgba(15, 23, 42, 0.86)' : t.uiBg);
    document.documentElement.style.setProperty('--text-main', t.uiText);
    document.documentElement.style.setProperty('--accent', t.accent);
    document.documentElement.style.setProperty('--text-muted', isDark ? '#94a3b8' : '#526071');
  }

  _syncPauseState() {
    const paused = this.pausedBySdk || this.pausedByVisibility;
    this.map?.setPaused(paused);
    sound.setSdkMuted(paused);
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    // Never tick game mode timers behind SDK ads, hidden tabs, OR any open modal!
    const modalOpen = !this.modalOverlay.classList.contains('hidden');
    if (!this.pausedBySdk && !this.pausedByVisibility && !modalOpen) {
      if (this.activeMode && typeof this.activeMode.update === 'function') {
        this.activeMode.update(dt);
        if (this.activeModeName === 'pinDrop' || this.activeModeName === 'survival' || this.activeModeName === 'daily') {
          this.updateTimerBar();
        }
      }
    }

    this.map.updateAndRender(dt, ts / 1000);
    requestAnimationFrame((next) => this.loop(next));
  }

  updateTimerBar() {
    const fill = document.getElementById('hud-timer-fill');
    if (!fill || !this.activeMode) return;
    const pct = Math.max(0, Math.min(100, (this.activeMode.timeLeft / this.activeMode.maxTime) * 100));
    fill.style.width = `${pct}%`;
    fill.classList.toggle('urgent', this.activeMode.timeLeft <= 4.5);
  }

  showHome() {
    if (this.activeMode && typeof this.activeMode.cleanup === 'function') {
      this.activeMode.cleanup();
    }
    this.activeModeName = null;
    this.activeMode = null;
    document.body.classList.remove('mode-snap');
    document.body.classList.add('is-home');
    this.clearToasts();
    this.modalOverlay.classList.add('hidden');
    this.hudTop.classList.add('hidden');
    this.hudPrompt.classList.add('hidden');
    this.homeOverlay.classList.remove('hidden');

    this.map.clearVisualState();
    this.map.state.interactive = true;
    this.map.state.colorfulMode = true;
    this.map.resetView(true);
    this.renderHome();
  }

  renderHome() {
    const d = progress.data;
    const stampCount = progress.getStampCount();
    const totalSnapStars = Object.values(d.best.snapStars || {}).reduce((a, b) => a + b, 0);
    const dailyDone = progress.isDailyDone();
    const rankChip = (mId) => {
      const r = leaderboard.getYourRank(mId);
      return r ? `<span class="mc-rank">#${r} Today</span>` : '';
    };

    this.homeOverlay.innerHTML = `
      <div class="home-card">
        <div class="status-rail">
          <div class="rail-left">
            <button class="stat-chip stat-player" id="btn-rename-home" type="button" title="Edit player name">
              <span class="svg-ic">${ICONS.user}</span>
              <span>${this._esc(leaderboard.playerName)}</span>
            </button>
            <span class="stat-chip" title="Coins">
              <span class="svg-ic">${ICONS.coin}</span>
              <span>${d.coins.toLocaleString()}</span>
            </span>
            <span class="stat-chip" title="Level">
              <span class="svg-ic">${ICONS.star}</span>
              <span>Lv ${progress.getLevel()}</span>
            </span>
          </div>
          <div class="rail-right">
            <button class="rail-btn rail-gold" id="btn-open-lb" type="button" title="Today’s Leaderboard">
              <span class="svg-ic">${ICONS.trophy}</span><span>Board</span>
            </button>
            <button class="rail-btn" id="btn-open-passport" type="button" title="Explorer Passport">
              <span class="svg-ic">${ICONS.passport}</span><span>${stampCount}</span>
            </button>
            <button class="rail-btn rail-icon" id="btn-open-themes" type="button" title="Themes & Pins">
              <span class="svg-ic">${ICONS.palette}</span>
            </button>
            <button class="rail-btn rail-icon" id="btn-home-mute" type="button" title="Toggle Sound">
              <span class="svg-ic">${d.muted ? ICONS.soundOff : ICONS.soundOn}</span>
            </button>
          </div>
        </div>

        <div class="hero-masthead">
          <div class="hero-brand-row">
            <div class="hero-emblem">${ICONS.logo}</div>
            <h1 class="hero-title">GLOBE <span>RUSH</span></h1>
          </div>
          <div class="hero-divider">Official World Atlas • Daily Rankings</div>
        </div>

        <div class="mode-grid">
          <button class="mode-card mc-pin" id="mode-pin" type="button">
            <div class="mc-top">
              <span class="mc-icon-wrap">${ICONS.pin}</span>
              <span class="mc-badges">${rankChip('pinDrop')}<span class="mc-best">Best ${d.best.pinDrop}</span></span>
            </div>
            <span class="mc-title">Pin Drop</span>
            <span class="mc-desc">Tap countries, flags & capitals against the clock</span>
          </button>

          <button class="mode-card mc-snap" id="mode-snap" type="button">
            <div class="mc-top">
              <span class="mc-icon-wrap">${ICONS.snap}</span>
              <span class="mc-badges">${rankChip('borderSnap')}<span class="mc-best">${totalSnapStars}/${SNAP_PACKS.length * 3} Stars</span></span>
            </div>
            <span class="mc-title">Border Snap</span>
            <span class="mc-desc">Drag & snap regional map jigsaw packs</span>
          </button>

          <button class="mode-card mc-link" id="mode-link" type="button">
            <div class="mc-top">
              <span class="mc-icon-wrap">${ICONS.link}</span>
              <span class="mc-badges">${rankChip('borderLink')}<span class="mc-best">Solved ${d.best.linksSolved || 0}</span></span>
            </div>
            <span class="mc-title">Border Link</span>
            <span class="mc-desc">Hop land borders in the fewest moves</span>
          </button>

          <button class="mode-card mc-surv" id="mode-surv" type="button">
            <div class="mc-top">
              <span class="mc-icon-wrap">${ICONS.survival}</span>
              <span class="mc-badges">${rankChip('survival')}<span class="mc-best">Best ${d.best.survival}</span></span>
            </div>
            <span class="mc-title">Survival Rush</span>
            <span class="mc-desc">3 lives, speed waves & blind-map twists</span>
          </button>
        </div>

        <button class="daily-bar" id="mode-daily" type="button">
          <span class="daily-left">
            <span class="daily-icon">${ICONS.daily}</span>
            <span class="daily-tag">${dailyDone ? 'DONE' : 'DAILY'}</span>
            <span class="daily-title">Today’s World Challenge</span>
          </span>
          <span class="daily-right">
            ${leaderboard.getYourRank('daily') ? `<span>#${leaderboard.getYourRank('daily')}</span>` : ''}
            <span style="display:inline-flex;align-items:center;gap:3px;">${ICONS.flame} ${d.daily.streak || 0}</span>
            ${ICONS.arrowRight}
          </span>
        </button>

        <div class="home-footer">
          <span>Drag to pan • Scroll or pinch to zoom • Tap any nation to explore</span>
        </div>
      </div>
    `;

    this.homeOverlay.querySelector('#mode-pin').addEventListener('click', () => this.openPinPicker());
    this.homeOverlay.querySelector('#mode-snap').addEventListener('click', () => this.openSnapPicker());
    this.homeOverlay.querySelector('#mode-link').addEventListener('click', () => this.openLinkPicker());
    this.homeOverlay.querySelector('#mode-surv').addEventListener('click', () => this.startMode('survival'));
    this.homeOverlay.querySelector('#mode-daily').addEventListener('click', () => this.startMode('daily', { daily: true }));
    this.homeOverlay.querySelector('#btn-open-lb').addEventListener('click', () => this.openLeaderboard('pinDrop'));
    this.homeOverlay.querySelector('#btn-rename-home').addEventListener('click', () => this.openLeaderboard('pinDrop'));
    this.homeOverlay.querySelector('#btn-open-passport').addEventListener('click', () => this.openPassport('passport'));
    this.homeOverlay.querySelector('#btn-open-themes').addEventListener('click', () => this.openPassport('themes'));
    this.homeOverlay.querySelector('#btn-home-mute').addEventListener('click', () => {
      progress.setMuted(!progress.data.muted);
      sound.setUserMuted(progress.data.muted);
      if (!progress.data.muted) sound.tap();
    });
  }

  _esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  _medal(rank) {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  }

  openLeaderboard(modeId = 'pinDrop', fromSummary = false) {
    sound.tap();
    const board = leaderboard.getBoard(modeId);
    const tabs = LB_MODES.map((m) => `
      <button class="lb-tab ${m.id === modeId ? 'active' : ''}" data-lb-mode="${m.id}" type="button">
        ${m.icon} ${m.label}
      </button>
    `).join('');

    // Sculpted 3-column podium (#2 left, #1 center elevated, #3 right!)
    const top3 = [board.rows[1], board.rows[0], board.rows[2]].filter(Boolean);
    const podiumHtml = top3.length === 3
      ? `<div class="podium">${top3.map((r) => `
          <div class="pod-card pod-${r.rank} ${r.isYou ? 'is-you' : ''}">
            ${r.rank === 1 ? `<div class="pod-crown">${ICONS.crown}</div>` : `<div class="pod-rank-num">#${r.rank}</div>`}
            <div class="pod-flag">${r.flag}</div>
            <div class="pod-name">${this._esc(r.name)}${r.isYou ? ' ★' : ''}</div>
            <div class="pod-score">${r.score.toLocaleString()}</div>
          </div>
        `).join('')}</div>`
      : '';

    const restRows = board.rows.slice(3);
    const rowsHtml = restRows.map((r) => `
      <div class="lb-row ${r.isYou ? 'is-you' : ''}">
        <div class="lb-left">
          <span class="lb-rank">#${r.rank}</span>
          <span class="lb-flag">${r.flag}</span>
          <span class="lb-name">${this._esc(r.name)}${r.isYou ? '<span class="lb-you-pill">YOU</span>' : ''}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${r.meta ? `<span style="font-size:11px;opacity:0.65;font-weight:700;">${this._esc(r.meta)}</span>` : ''}
          <span class="lb-score">${r.score.toLocaleString()} pts</span>
        </div>
      </div>
    `).join('');

    this.showModal(`
      <div class="modal-head">
        <h2>${ICONS.trophy}<span>Today’s Leaderboard</span></h2>
        <button class="hud-btn" id="m-close" type="button">${ICONS.close}</button>
      </div>
      <div class="lb-tabs">${tabs}</div>
      <div class="lb-meta-row">
        <span class="stat-chip"><span class="svg-ic">${ICONS.daily}</span><span>${board.date}</span></span>
        <form class="lb-name-box" id="lb-name-form">
          ${ICONS.user}
          <input id="lb-name-input" type="text" maxlength="16" value="${this._esc(leaderboard.playerName)}" aria-label="Your name" />
          <button class="lb-save-btn" type="submit">Save</button>
        </form>
      </div>
      ${podiumHtml}
      <div class="lb-list">${rowsHtml}</div>
      <div class="lb-note">
        ${board.hasYou ? `Your best today: <strong>#${board.yourRow.rank}</strong> (${board.yourRow.score.toLocaleString()} pts) • ` : 'Play this mode to claim your podium spot today • '}
        Local daily board (seeded rivals reset at midnight)
      </div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="m-done" type="button">Close</button>
        <button class="btn btn-primary" id="lb-play-mode" type="button">Play ${LB_MODES.find((m) => m.id === modeId)?.label || 'Mode'} →</button>
      </div>
    `);

    const closeLb = () => (fromSummary ? this.showHome() : this.closeModal());
    this.modalOverlay.querySelectorAll('[data-lb-mode]').forEach((btn) => {
      btn.addEventListener('click', () => this.openLeaderboard(btn.dataset.lbMode, fromSummary));
    });
    this.modalOverlay.querySelector('#lb-name-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const val = this.modalOverlay.querySelector('#lb-name-input').value;
      const saved = leaderboard.setPlayerName(val);
      sound.coin();
      this.toast(`Saved player name: ${saved}`, 'good');
      if (!this.activeModeName) this.renderHome();
      this.openLeaderboard(modeId, fromSummary);
    });
    this.modalOverlay.querySelector('#lb-play-mode').addEventListener('click', () => {
      if (modeId === 'pinDrop') this.openPinPicker();
      else if (modeId === 'borderSnap') this.openSnapPicker();
      else if (modeId === 'borderLink') this.openLinkPicker();
      else if (modeId === 'daily') this.startMode('daily', { daily: true });
      else this.startMode('survival');
    });
    this.modalOverlay.querySelector('#m-close').addEventListener('click', closeLb);
    this.modalOverlay.querySelector('#m-done').addEventListener('click', closeLb);
  }

  openPinPicker() {
    sound.tap();
    this.showModal(`
      <div class="modal-head">
        <h2>${ICONS.pin}<span>Pin Drop Difficulty</span></h2>
        <button class="hud-btn" id="m-close" type="button">${ICONS.close}</button>
      </div>
      <div class="choice-grid">
        <button class="choice-card" data-diff="kids" type="button">
          <strong>🎈 Kids & Relax (7+)</strong>
          <small>Famous countries & flags • 24s timer</small>
        </button>
        <button class="choice-card" data-diff="classic" type="button">
          <strong>🚀 Classic Ramp</strong>
          <small>Easy → tricky mix • Flags, capitals & landmarks</small>
        </button>
        <button class="choice-card" data-diff="master" type="button">
          <strong>👑 World Master</strong>
          <small>Medium & tough nations • 14s speed clock</small>
        </button>
      </div>
    `);
    this.modalOverlay.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => this.startMode('pinDrop', { difficulty: btn.dataset.diff }));
    });
    this.modalOverlay.querySelector('#m-close').addEventListener('click', () => this.closeModal());
  }

  openSnapPicker() {
    sound.tap();
    const cards = SNAP_PACKS.map((p) => {
      const s = progress.data.best.snapStars[p.id] || 0;
      return `
        <button class="choice-card" data-pack="${p.id}" type="button">
          <strong>${p.icon} ${p.name}</strong>
          <small>${p.ids.length} pieces • ${'⭐'.repeat(s)}${'☆'.repeat(3 - s)}</small>
        </button>
      `;
    }).join('');
    this.showModal(`
      <div class="modal-head">
        <h2>${ICONS.snap}<span>Choose a Jigsaw Pack</span></h2>
        <button class="hud-btn" id="m-close" type="button">${ICONS.close}</button>
      </div>
      <div class="choice-grid">${cards}</div>
    `);
    this.modalOverlay.querySelectorAll('[data-pack]').forEach((btn) => {
      btn.addEventListener('click', () => this.startMode('borderSnap', { packId: btn.dataset.pack }));
    });
    this.modalOverlay.querySelector('#m-close').addEventListener('click', () => this.closeModal());
  }

  openLinkPicker() {
    sound.tap();
    const cards = CURATED_LINKS.map((l, idx) => {
      const a = this.map.byId.get(l.from);
      const b = this.map.byId.get(l.to);
      return `
        <button class="choice-card" data-idx="${idx}" type="button">
          <strong>${l.title}</strong>
          <small>${isoToFlag(a?.iso2)} ${a?.name || l.from} → ${isoToFlag(b?.iso2)} ${b?.name || l.to} (Par ${l.par})</small>
        </button>
      `;
    }).join('');
    this.showModal(`
      <div class="modal-head">
        <h2>${ICONS.link}<span>Border Link Routes</span></h2>
        <button class="hud-btn" id="m-close" type="button">${ICONS.close}</button>
      </div>
      <div class="choice-grid">${cards}</div>
    `);
    this.modalOverlay.querySelectorAll('[data-idx]').forEach((btn) => {
      btn.addEventListener('click', () => this.startMode('borderLink', { puzzleIdx: Number(btn.dataset.idx) }));
    });
    this.modalOverlay.querySelector('#m-close').addEventListener('click', () => this.closeModal());
  }

  openPassport(tab = 'passport') {
    sound.tap();
    const d = progress.data;
    const themeCards = THEMES.map((t) => {
      const owned = d.unlockedThemes.includes(t.id);
      const active = d.themeId === t.id;
      return `
        <button class="choice-card ${active ? 'active' : ''}" data-theme="${t.id}" type="button">
          <strong>${active ? '✅ ' : ''}${t.name}</strong>
          <small>${owned ? (active ? 'Equipped' : 'Tap to equip') : `🪙 ${t.cost} coins`}</small>
        </button>
      `;
    }).join('');

    const pinCards = PIN_STYLES.map((p) => {
      const owned = d.unlockedPins.includes(p.id);
      const active = d.pinId === p.id;
      return `
        <button class="choice-card ${active ? 'active' : ''}" data-pin="${p.id}" type="button">
          <strong>${p.icon} ${p.name}</strong>
          <small>${owned ? (active ? 'Equipped' : 'Equip') : `🪙 ${p.cost}`}</small>
        </button>
      `;
    }).join('');

    const stamps = Object.entries(d.stamps).sort((a, b) => b[1] - a[1]);
    const stampHtml = stamps.length
      ? stamps.map(([id, cnt]) => {
          const f = this.map.byId.get(id);
          return `<div class="stamp-item" title="${f?.name || id}">${isoToFlag(f?.iso2)}<span>×${cnt}</span></div>`;
        }).join('')
      : `<div style="grid-column:1/-1;text-align:center;padding:18px;font-size:13px;opacity:0.7;">Play any round to collect country passport stamps!</div>`;

    this.showModal(`
      <div class="modal-head">
        <h2>${tab === 'themes' ? ICONS.palette : ICONS.passport}<span>${tab === 'themes' ? 'Themes & Pins' : 'Explorer Passport'}</span></h2>
        <button class="hud-btn" id="m-close" type="button">${ICONS.close}</button>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <span class="pill">🪙 ${d.coins} Coins</span>
        <span class="pill">⭐ Lv ${progress.getLevel()} (${d.xp} XP)</span>
        <span class="pill">🌍 ${stamps.length}/240 Stamps</span>
      </div>
      <h3 style="margin:8px 0;font-size:14px;">Map Themes</h3>
      <div class="choice-grid" style="margin-bottom:12px;">${themeCards}</div>
      <h3 style="margin:8px 0;font-size:14px;">Pin Styles</h3>
      <div class="choice-grid" style="margin-bottom:12px;grid-template-columns:repeat(3,1fr);">${pinCards}</div>
      <h3 style="margin:8px 0;font-size:14px;">Collected Stamps</h3>
      <div class="stamp-grid">${stampHtml}</div>
      <div class="btn-row">
        <button class="btn btn-secondary" id="btn-test-ad" type="button" style="font-size:12px;">📺 Test Ad Pause (SDK)</button>
        <button class="btn btn-primary" id="m-done" type="button">Done</button>
      </div>
    `);

    this.modalOverlay.querySelectorAll('[data-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        if (progress.selectOrBuyTheme(b.dataset.theme)) {
          sound.coin();
          this.openPassport('themes');
        } else {
          sound.wrong();
          this.toast('Earn more coins to unlock this theme!', 'warn');
        }
      });
    });

    this.modalOverlay.querySelectorAll('[data-pin]').forEach((b) => {
      b.addEventListener('click', () => {
        if (progress.selectOrBuyPin(b.dataset.pin)) {
          sound.coin();
          this.openPassport('themes');
        } else {
          sound.wrong();
          this.toast('Earn more coins to unlock this pin!', 'warn');
        }
      });
    });

    this.modalOverlay.querySelector('#btn-test-ad').addEventListener('click', () => {
      adAdapter.showBreakAd({ reason: 'manual-qa', force: true });
    });
    this.modalOverlay.querySelector('#m-close').addEventListener('click', () => this.closeModal());
    this.modalOverlay.querySelector('#m-done').addEventListener('click', () => this.closeModal());
  }

  startMode(name, opts = {}) {
    sound.unlock();
    sound.tap();
    if (this.activeMode && typeof this.activeMode.cleanup === 'function') {
      this.activeMode.cleanup();
    }
    this.closeModal();
    this.clearToasts();
    this.homeOverlay.classList.add('hidden');
    this.hudTop.classList.remove('hidden');
    this.hudPrompt.classList.remove('hidden');

    this.activeModeName = name;
    this.activeMode = this.modes[name];
    document.body.classList.remove('is-home');
    document.body.classList.toggle('mode-snap', name === 'borderSnap');
    this.activeMode.start(name === 'daily' ? { daily: true } : opts);
    this.renderHud();
  }

  renderHud() {
    if (!this.activeModeName || !this.activeMode) return;
    const m = this.activeMode;
    const d = progress.data;
    const muted = d.muted;

    let statusChips = '';
    let promptHtml = '';

    if (this.activeModeName === 'pinDrop') {
      const p = m.getPromptInfo();
      statusChips = `
        <span class="hud-chip">📍 ${m.round}/${m.totalRounds}</span>
        <span class="hud-chip">🏆 ${m.score}</span>
        ${m.streak >= 2 ? `<span class="hud-chip">🔥 ×${m.streak}</span>` : ''}
      `;
      promptHtml = `
        <div class="prompt-card">
          <span class="prompt-badge">${p.badge}</span>
          <div class="prompt-title ${p.isBigEmoji ? 'big-emoji' : ''}">${p.title}</div>
          <div class="prompt-sub">${p.sub}</div>
          <div class="timer-track"><div class="timer-fill" id="hud-timer-fill" style="width:${(m.timeLeft / m.maxTime) * 100}%"></div></div>
        </div>
        <div class="power-row">
          <button class="power-btn" id="pwr-radar" type="button">${ICONS.radar}<span>Radar (15)</span></button>
          <button class="power-btn" id="pwr-freeze" type="button">${ICONS.clock}<span>+8s (10)</span></button>
        </div>
      `;
    } else if (this.activeModeName === 'borderSnap') {
      statusChips = `
        <span class="hud-chip">${m.pack.icon} ${m.placed.length}/${m.pack.ids.length}</span>
        <span class="hud-chip">⏱ ${m.elapsed.toFixed(0)}s</span>
      `;
      promptHtml = `
        <div class="prompt-card" style="padding:8px 14px;">
          <span class="prompt-badge">BORDER SNAP • ${m.pack.name.toUpperCase()}</span>
          <div class="prompt-title" style="font-size:19px;">${m.done ? m.getPieceTitle() : `Place: ${m.getPieceTitle()}`}</div>
        </div>
        <div class="power-row">
          <button class="power-btn" id="pwr-hint" type="button">${ICONS.hint}<span>Flash Slot</span></button>
        </div>
      `;
    } else if (this.activeModeName === 'borderLink') {
      const h = m.getHeaderInfo();
      statusChips = `
        <span class="hud-chip">🥾 ${h.hops} hops</span>
        <span class="hud-chip">🎯 Par ${h.par}</span>
      `;
      promptHtml = `
        <div class="prompt-card" style="padding:9px 14px;">
          <span class="prompt-badge">BORDER LINK • ${h.title.toUpperCase()}</span>
          <div class="prompt-title" style="font-size:18px;">${h.from} → ${h.to}</div>
          <div class="prompt-sub">Tap highlighted neighboring countries to reach the goal!</div>
        </div>
        <div class="power-row">
          <button class="power-btn" id="pwr-undo" type="button">${ICONS.undo}<span>Undo</span></button>
          <button class="power-btn" id="pwr-hint" type="button">${ICONS.hint}<span>Hint</span></button>
        </div>
      `;
    } else {
      const p = m.getPromptInfo();
      statusChips = `
        <span class="hud-chip">${'❤️'.repeat(Math.max(0, m.lives))}</span>
        <span class="hud-chip">🏆 ${m.score}</span>
        ${m.streak >= 2 ? `<span class="hud-chip">🔥 ×${m.streak}</span>` : ''}
      `;
      promptHtml = `
        <div class="prompt-card">
          <span class="prompt-badge">${p.badge}</span>
          <div class="prompt-title ${p.isBigEmoji ? 'big-emoji' : ''}">${p.title}</div>
          <div class="prompt-sub">${p.sub}</div>
          <div class="timer-track"><div class="timer-fill" id="hud-timer-fill" style="width:${(m.timeLeft / m.maxTime) * 100}%"></div></div>
        </div>
        <div class="power-row">
          <button class="power-btn" id="pwr-radar" type="button">${ICONS.radar}<span>Radar (15)</span></button>
        </div>
      `;
    }

    this.hudTop.innerHTML = `
      <div class="hud-group">
        <button class="hud-btn" id="btn-home" type="button" title="Menu">${ICONS.home}</button>
        ${statusChips}
      </div>
      <div class="hud-group">
        <span class="hud-chip"><span class="svg-ic">${ICONS.coin}</span><span>${d.coins.toLocaleString()}</span></span>
        <button class="hud-btn" id="btn-mute" type="button" title="Sound">${muted ? ICONS.soundOff : ICONS.soundOn}</button>
      </div>
    `;
    this.hudPrompt.innerHTML = promptHtml;

    this.hudTop.querySelector('#btn-home').addEventListener('click', () => {
      sound.tap();
      adAdapter.showBreakAd({ reason: 'return-home', onDone: () => this.showHome() });
    });
    this.hudTop.querySelector('#btn-mute').addEventListener('click', () => {
      progress.setMuted(!progress.data.muted);
      sound.setUserMuted(progress.data.muted);
      if (!progress.data.muted) sound.tap();
    });

    this.hudPrompt.querySelector('#pwr-radar')?.addEventListener('click', () => m.useRadar?.());
    this.hudPrompt.querySelector('#pwr-freeze')?.addEventListener('click', () => m.useFreeze?.());
    this.hudPrompt.querySelector('#pwr-hint')?.addEventListener('click', () => m.useHint?.());
    this.hudPrompt.querySelector('#pwr-undo')?.addEventListener('click', () => m.undo?.());
  }

  showSummary({ modeId = null, boardScore = null, boardMeta = '', title, score, subtitle, coins, isNewBest, grid, shareText, reviveLabel = null, onRevive = null, primaryLabel = 'Play Again', onReplay }) {
    const shareBtn = shareText
      ? `<button class="btn btn-gold" id="sum-share" type="button">📤 Share</button>`
      : '';
    const reviveBtn = reviveLabel && onRevive
      ? `<button class="btn btn-gold" id="sum-revive" type="button">${reviveLabel}</button>`
      : '';

    let boardHtml = '';
    let rankBadge = '';
    const targetModeId = modeId || this.activeModeName;
    if (targetModeId && boardScore !== null && boardScore > 0) {
      const board = leaderboard.recordScore(targetModeId, boardScore, boardMeta);
      const modeLabel = LB_MODES.find((m) => m.id === targetModeId)?.label || '';
      if (board.yourRank) {
        rankBadge = `<div class="rank-banner">${this._medal(board.yourRank)} Ranked #${board.yourRank} Today in ${modeLabel}!${board.isNewDailyBest ? ' ✨' : ''}</div>`;
      }
      const topRows = board.rows.slice(0, 3).map((r) => `
        <div class="lb-row ${r.isYou ? 'is-you' : ''} ${r.rank === 1 ? 'rank-1' : ''}">
          <div class="lb-left">
            <span class="lb-rank">${this._medal(r.rank)}</span>
            <span class="lb-flag">${r.flag}</span>
            <span class="lb-name">${this._esc(r.name)}${r.isYou ? '<span class="lb-you-pill">YOU</span>' : ''}</span>
          </div>
          <span class="lb-score">${r.score.toLocaleString()} pts</span>
        </div>
      `).join('');
      boardHtml = `
        <div class="mini-lb">
          <div class="mini-lb-head">
            <span>🏆 Top 3 Today • ${modeLabel}</span>
            <button class="mini-lb-link" id="sum-full-lb" type="button">Full Board →</button>
          </div>
          ${topRows}
        </div>
      `;
    }

    this.showModal(`
      <div class="modal-head">
        <h2>${ICONS.trophy}<span>${title}</span></h2>
        <button class="hud-btn" id="sum-home-x" type="button">${ICONS.close}</button>
      </div>
      ${isNewBest ? `<div style="text-align:center;font-weight:900;color:#d97706;font-size:12.5px;letter-spacing:0.4px;">✨ NEW PERSONAL BEST!</div>` : ''}
      <div class="summary-score">${score}</div>
      <div style="text-align:center;font-weight:700;font-size:13.5px;opacity:0.86;">${subtitle}</div>
      ${rankBadge}
      <div class="summary-grid">${grid}</div>
      <div style="text-align:center;font-weight:800;font-size:13.5px;">+🪙 ${coins} Coins earned</div>
      ${boardHtml}
      <div class="btn-row">
        <button class="btn btn-secondary" id="sum-home" type="button">Menu</button>
        ${shareBtn}
        ${reviveBtn}
        <button class="btn btn-primary" id="sum-replay" type="button">${primaryLabel}</button>
      </div>
    `);

    const goHome = () => adAdapter.showBreakAd({ reason: 'summary-home', onDone: () => this.showHome() });
    this.modalOverlay.querySelector('#sum-home-x').addEventListener('click', goHome);
    this.modalOverlay.querySelector('#sum-home').addEventListener('click', goHome);
    this.modalOverlay.querySelector('#sum-full-lb')?.addEventListener('click', () => this.openLeaderboard(targetModeId, true));
    this.modalOverlay.querySelector('#sum-revive')?.addEventListener('click', () => {
      this.closeModal();
      if (reviveLabel.includes('Continue')) {
        adAdapter.showBreakAd({ reason: 'survival-revive', force: false, onDone: () => onRevive() });
      } else {
        onRevive();
      }
    });
    this.modalOverlay.querySelector('#sum-replay').addEventListener('click', () => {
      this.closeModal();
      adAdapter.showBreakAd({
        reason: 'round-replay',
        onDone: () => onReplay?.(),
      });
    });
    this.modalOverlay.querySelector('#sum-share')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(shareText).then(
        () => this.toast('Daily score copied! Share it anywhere 📋', 'good'),
        () => this.toast('Copy ready!', 'info')
      );
    });
  }

  showModal(html) {
    this.modalOverlay.innerHTML = `<div class="modal-card">${html}</div>`;
    this.modalOverlay.classList.remove('hidden');
  }

  closeModal() {
    this.modalOverlay.classList.add('hidden');
  }

  clearToasts() {
    while (this._toastTimers?.length) clearTimeout(this._toastTimers.pop());
    this.toastBox.innerHTML = '';
  }

  toast(msg, kind = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    this.toastBox.appendChild(el);
    while (this.toastBox.children.length > 2) this.toastBox.firstElementChild.remove();
    const id = setTimeout(() => el.remove(), 2200);
    this._toastTimers.push(id);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new GlobeRushApp();
  window.__globeRush = app;
  app.init().catch((err) => {
    console.error('Failed to boot Globe Rush:', err);
    const sub = document.querySelector('.loader-sub');
    if (sub) sub.textContent = 'Could not load map data. Please refresh.';
  });
});
