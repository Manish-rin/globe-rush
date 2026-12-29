import { COUNTRY_FACTS, isoToFlag, getTier } from '../data/countryFacts.js';
import { sound } from '../audio/synth.js';
import { progress } from '../state/progress.js';

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SurvivalRushMode {
  constructor(app) {
    this.app = app;
    this.map = app.map;
    this.daily = false;
    this.rng = Math.random;
    this.wave = 0;
    this.score = 0;
    this.lives = 3;
    this.streak = 0;
    this.timeLeft = 16;
    this.maxTime = 16;
    this.target = null;
    this.clueType = 'name';
    this.waitingNext = false;
    this.nextTimer = 0;
    this.used = new Set();
    this.results = [];
    this.dailyTotal = 10;
    this.finished = false;
    this._timers = [];
  }

  start({ daily = false } = {}) {
    this._clearTimers();
    this.daily = daily;
    this.rng = daily ? mulberry32(progress.todaySeed()) : Math.random;
    this.wave = 0;
    this.score = 0;
    this.lives = 3;
    this.streak = 0;
    this.used = new Set();
    this.results = [];
    this.waitingNext = false;
    this.reviveUsed = false;
    this.finished = false;

    this.map.clearVisualState();
    this.map.state.interactive = true;
    this.map.state.colorfulMode = true;
    this.map.resetView(false);
    this._nextWave();
  }

  _clearTimers() {
    while (this._timers?.length) clearTimeout(this._timers.pop());
  }

  cleanup() {
    this.finished = true;
    this._clearTimers();
  }

  _pickTarget() {
    const all = this.map.features.filter((f) => COUNTRY_FACTS[f.id] && !this.used.has(f.id));
    if (all.length === 0) {
      this.used.clear();
      return this._pickTarget();
    }
    const maxTier = this.wave < 3 ? 1 : this.wave < 7 ? 2 : this.wave < 12 ? 3 : 4;
    const pool = all.filter((f) => getTier(f.id) <= maxTier);
    const chosenPool = pool.length > 0 ? pool : all;
    const f = chosenPool[Math.floor(this.rng() * chosenPool.length)];
    this.used.add(f.id);
    return f;
  }

  _nextWave() {
    if (this.finished) return;
    if (this.daily && this.wave >= this.dailyTotal) {
      this._finish();
      return;
    }
    this.wave++;
    this.target = this._pickTarget();
    this.waitingNext = false;
    this.map.state.hoveredId = null;

    // Speed wave every 5th round!
    const isSpeed = this.wave % 5 === 0;
    this.isSpeed = isSpeed;
    this.maxTime = isSpeed ? 10 : Math.max(9, 17 - Math.floor(this.wave / 4));
    this.timeLeft = this.maxTime;

    // Mix clue types cleanly across waves
    const types = this.wave <= 2 ? ['name', 'flag'] : ['name', 'flag', 'capital', 'clue'];
    this.clueType = types[Math.floor(this.rng() * types.length)];

    // Tier 4 surprise: Blind Map (no borders until hover) after wave 10!
    this.map.state.hideBorders = !this.daily && this.wave >= 11 && this.wave % 2 === 1;
    if (this.map.state.hideBorders) {
      this.app.toast('🙈 Blind Map Wave! Hover to feel edges', 'info');
    }
    this.map.state.fillOverrides = {};
    this.map.state.pulseIds = new Set();
    this.map.state.labelIds = new Set();
    this.map.clearPins();
    if (this.wave > 1) this.map.resetView(false);
    this.app.hud.update();
  }

  getPromptInfo() {
    if (!this.target) return { badge: '', title: '', sub: '' };
    const fact = COUNTRY_FACTS[this.target.id] || {};
    const flag = isoToFlag(this.target.iso2);
    const prefix = this.isSpeed ? '⚡ 2× SPEED WAVE • ' : this.daily ? `DAILY #${this.wave}/${this.dailyTotal} • ` : `WAVE ${this.wave} • `;

    if (this.clueType === 'flag') {
      return { badge: prefix + 'FLAG', title: flag, sub: 'Tap the country matching this flag', isBigEmoji: true };
    }
    if (this.clueType === 'capital') {
      return { badge: prefix + 'CAPITAL', title: fact.cap || this.target.name, sub: 'Capital city clue' };
    }
    if (this.clueType === 'clue') {
      return { badge: prefix + 'RIDDLE', title: fact.clue || fact.lm, sub: 'Who am I?' };
    }
    return { badge: prefix + 'FIND IT', title: `${flag} ${this.target.name}`, sub: this.map.state.hideBorders ? 'Blind map challenge!' : 'Quick, beat the clock!' };
  }

  onClick({ feature, sx, sy }) {
    if (this.finished || this.waitingNext || !this.target) return;
    if (feature && feature.id === this.target.id) {
      this.streak++;
      const mult = (this.isSpeed ? 2 : 1) * (this.streak >= 5 ? 3 : this.streak >= 3 ? 2 : 1);
      const pts = (100 + Math.round((this.timeLeft / this.maxTime) * 100)) * mult;
      this.score += pts;
      this.results.push(this.isSpeed ? '⚡' : '🟩');
      progress.addStamp(this.target.id);
      progress.addCoins(this.isSpeed ? 10 : 5);
      progress.addXp(Math.round(pts / 4));

      this.map.state.fillOverrides[this.target.id] = progress.getTheme().correct;
      this.map.state.labelIds.add(this.target.id);
      this.map.addBurst(sx, sy, '#22c55e', 20);
      this.map.addFloat(sx, sy - 16, `+${pts}`, '#4ade80');
      sound.correct(this.streak);
      this.waitingNext = true;
      this.nextTimer = 0.9;
    } else {
      this._loseLife(feature ? `That’s ${feature.name}` : 'Missed!', sx, sy);
    }
    this.app.hud.update();
  }

  _loseLife(reason, sx, sy) {
    this.lives--;
    this.streak = 0;
    this.results.push('🟥');
    sound.wrong();
    this.map.triggerShake(8);
    if (sx !== undefined) this.map.addFloat(sx, sy - 14, '-1 ❤️', '#fb7185');
    this.map.state.fillOverrides[this.target.id] = '#f97316';
    this.map.state.pulseIds.add(this.target.id);
    this.map.state.labelIds.add(this.target.id);
    this.map.flyToCountry(this.target.id, 3.2, false);
    this.app.toast(`${reason} It was ${this.target.name}.`, 'warn');

    if (this.lives <= 0) {
      this.waitingNext = true;
      this.nextTimer = 999;
      this._timers.push(setTimeout(() => {
        if (!this.finished && this.app.activeMode === this) this._finish();
      }, 950));
    } else {
      this.waitingNext = true;
      this.nextTimer = 1.4;
    }
  }

  useRadar() {
    if (this.finished || this.waitingNext || !this.target) return;
    if (progress.data.coins < 15) {
      this.app.toast('Need 15 coins for Radar Ping!', 'warn');
      return;
    }
    progress.addCoins(-15);
    sound.radar();
    this.map.addRadarRing(this.target.lbl[0], this.target.lbl[1], 1800, '#38bdf8');
    this.map.flyTo(this.target.lbl[0], this.target.lbl[1], 70, false);
    this.app.toast(`Hint: ${this.target.cont}!`, 'info');
    this.app.hud.update();
  }

  update(dt) {
    if (this.finished) return;
    if (this.waitingNext) {
      this.nextTimer -= dt;
      if (this.nextTimer <= 0) this._nextWave();
      return;
    }
    if (!this.target) return;
    const prev = Math.ceil(this.timeLeft);
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const cur = Math.ceil(this.timeLeft);
    if (cur !== prev && cur <= 3 && cur > 0) sound.tick(cur <= 2);
    if (this.timeLeft <= 0) {
      this._loseLife('Time up!');
    }
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this.waitingNext = true;
    this._clearTimers();
    const coins = Math.round(this.score / 55 + (this.daily ? 30 : 0));
    progress.addCoins(coins);
    const isNewBest = this.daily
      ? !progress.isDailyDone()
      : progress.recordBest('survival', this.score);
    if (this.daily) progress.recordDaily(this.score);
    sound.fanfare();

    const shareText = this.daily
      ? `🌍 Globe Rush Daily (${progress.todayLabel()})\nScore: ${this.score} | ${this.results.join('')}\nStreak: ${progress.data.daily.streak} days`
      : null;

    this.app.showSummary({
      modeId: this.daily ? 'daily' : 'survival',
      boardScore: this.score,
      boardMeta: this.daily ? `${this.results.filter((x) => x !== '🟥').length}/${this.dailyTotal}` : `W${this.wave}`,
      title: this.daily ? 'Daily Challenge Done!' : 'Survival Run Over',
      score: this.score,
      subtitle: this.daily
        ? `Daily Streak: ${progress.data.daily.streak} day${progress.data.daily.streak === 1 ? '' : 's'} 🔥`
        : `Reached Wave ${this.wave} • ${this.results.filter((x) => x !== '🟥').length} hits`,
      coins,
      isNewBest,
      grid: this.results.join(' '),
      shareText,
      reviveLabel: !this.daily && !this.reviveUsed ? '❤️ +1 Life (Continue)' : null,
      onRevive: !this.daily && !this.reviveUsed
        ? () => {
            this.reviveUsed = true;
            this.finished = false;
            this.lives = 1;
            this.timeLeft = this.maxTime;
            this.waitingNext = false;
            this.app.closeModal();
            this.app.toast('Second chance! Keep the streak alive!', 'good');
            this._nextWave();
          }
        : null,
      onReplay: () => this.app.startMode(this.daily ? 'daily' : 'survival'),
    });
  }
}
