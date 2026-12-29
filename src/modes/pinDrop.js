import { COUNTRY_FACTS, isoToFlag, getTier } from '../data/countryFacts.js';
import { haversineKm } from '../map/renderer.js';
import { sound } from '../audio/synth.js';
import { progress } from '../state/progress.js';

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class PinDropMode {
  constructor(app) {
    this.app = app;
    this.map = app.map;
    this.totalRounds = 10;
    this.round = 0;
    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.correctCount = 0;
    this.timeLeft = 18;
    this.maxTime = 18;
    this.attempts = 0;
    this.target = null;
    this.promptType = 'name';
    this.pool = [];
    this.waitingNext = false;
    this.nextTimer = 0;
    this.radarUsed = false;
    this.freezeUsed = false;
    this.results = [];
    this._timers = [];
    this.finished = false;
  }

  start({ difficulty = 'classic' } = {}) {
    this._clearTimers();
    this.difficulty = difficulty;
    this.round = 0;
    this.score = 0;
    this.streak = 0;
    this.maxStreak = 0;
    this.correctCount = 0;
    this.results = [];
    this.waitingNext = false;
    this.finished = false;
    this.radarUsed = false;
    this.freezeUsed = false;

    const allKnown = this.map.features.filter((f) => COUNTRY_FACTS[f.id]);
    const t1 = shuffle(allKnown.filter((f) => getTier(f.id) === 1));
    const t2 = shuffle(allKnown.filter((f) => getTier(f.id) === 2));
    const t3 = shuffle(allKnown.filter((f) => getTier(f.id) === 3));

    if (difficulty === 'kids') {
      this.pool = t1.slice(0, this.totalRounds);
      this.maxTime = 24;
    } else if (difficulty === 'master') {
      this.pool = [...t2.slice(0, 4), ...t3.slice(0, 6)];
      this.maxTime = 14;
    } else {
      // Classic progressive ramp: starts easy & famous, builds up smoothly!
      this.pool = [...t1.slice(0, 4), ...t2.slice(0, 4), ...t3.slice(0, 2)];
      this.maxTime = 18;
    }

    this.map.clearVisualState();
    this.map.state.interactive = true;
    this.map.state.colorfulMode = true;
    this.map.resetView(false);
    this._nextQuestion();
  }

  _nextQuestion() {
    if (this.finished) return;
    if (this.round >= this.totalRounds) {
      this._finish();
      return;
    }
    this.target = this.pool[this.round];
    this.round++;
    this.attempts = 0;
    this.timeLeft = this.maxTime;
    this.waitingNext = false;
    this.map.clearPins();
    this.map.setLines([]);
    this.map.state.hoveredId = null;
    this.map.state.fillOverrides = {};
    this.map.state.strokeOverrides = {};
    this.map.state.pulseIds = new Set();
    this.map.state.labelIds = new Set();

    // Mix prompt style cleanly so it never feels repetitive
    const roll = Math.random();
    if (this.difficulty === 'kids') {
      this.promptType = roll < 0.72 ? 'name' : 'flag';
    } else if (this.round <= 3) {
      this.promptType = roll < 0.65 ? 'name' : 'flag';
    } else if (roll < 0.4) {
      this.promptType = 'name';
    } else if (roll < 0.65) {
      this.promptType = 'flag';
    } else if (roll < 0.85) {
      this.promptType = 'capital';
    } else {
      this.promptType = 'landmark';
    }

    // Gentle zoom out to world view for fairness
    if (this.round > 1) this.map.resetView(false);
    this.app.hud.update();
  }

  getPromptInfo() {
    if (!this.target) return { badge: '', title: '', sub: '' };
    const fact = COUNTRY_FACTS[this.target.id] || {};
    const flag = isoToFlag(this.target.iso2);
    if (this.promptType === 'flag') {
      return { badge: 'FLAG MATCH', title: `${flag}`, sub: 'Tap this country on the map', isBigEmoji: true };
    }
    if (this.promptType === 'capital') {
      return { badge: 'CAPITAL', title: fact.cap || this.target.name, sub: 'Which country owns this capital?' };
    }
    if (this.promptType === 'landmark') {
      return { badge: 'LANDMARK', title: fact.lm || fact.clue || this.target.name, sub: 'Find its country on the map!' };
    }
    return { badge: 'TAP COUNTRY', title: `${flag} ${this.target.name}`, sub: this.attempts > 0 ? 'Try again, follow the warm radar!' : 'Click or tap directly on it' };
  }

  onClick({ feature, sx, sy, lon, lat }) {
    if (this.finished || this.waitingNext || !this.target) return;
    const t = this.target;
    const distKm = haversineKm(lon, lat, t.lbl[0], t.lbl[1]);

    if (feature && feature.id === t.id) {
      // Bullseye!
      const speedBonus = Math.round((this.timeLeft / this.maxTime) * 120);
      const firstTryBonus = this.attempts === 0 ? 100 : this.attempts === 1 ? 40 : 0;
      this.streak = this.attempts === 0 ? this.streak + 1 : 1;
      this.maxStreak = Math.max(this.maxStreak, this.streak);
      const mult = this.streak >= 5 ? 3 : this.streak >= 3 ? 2 : 1;
      const pts = (100 + speedBonus + firstTryBonus) * mult;
      this.score += pts;
      this.correctCount++;
      this.results.push(this.attempts === 0 ? '🟩' : '🟨');

      progress.addStamp(t.id);
      progress.addCoins(Math.max(4, Math.round(pts / 35)));
      progress.addXp(Math.round(pts / 5));

      this.map.state.fillOverrides[t.id] = progress.getTheme().correct;
      this.map.state.labelIds.add(t.id);
      this.map.addPin(t.lbl[0], t.lbl[1], progress.getPin().icon, '#22c55e');
      this.map.addRipple(t.lbl[0], t.lbl[1], '#22c55e', 110);
      this.map.addBurst(sx, sy, '#22c55e', 22);
      this.map.addFloat(sx, sy - 16, `+${pts}${mult > 1 ? ` (×${mult})` : ''}`, '#4ade80');
      sound.correct(this.streak);
      this.app.toast(`Spot on! ${t.name} (${COUNTRY_FACTS[t.id]?.cap || ''})`, 'good');

      this.waitingNext = true;
      this.nextTimer = 1.15;
    } else {
      this.attempts++;
      this.streak = 0;
      sound.wrong();
      this.map.triggerShake(6);
      if (feature) {
        this.map.state.fillOverrides[feature.id] = progress.getTheme().wrong;
        this.map.state.labelIds.add(feature.id);
        this._schedule(() => {
          if (this.finished) return;
          if (this.map.state.fillOverrides[feature.id] === progress.getTheme().wrong) {
            delete this.map.state.fillOverrides[feature.id];
            this.map.state.labelIds.delete(feature.id);
          }
        }, 800);
      }

      // Kid-friendly hot/cold radar feedback!
      let temp = '❄️ Cold';
      if (distKm < 900) temp = '🔥 Super Hot!';
      else if (distKm < 2200) temp = '♨️ Warm!';
      else if (distKm < 4200) temp = '🌤️ Closer…';

      const msg = feature ? `That’s ${feature.name} (${temp})` : `${Math.round(distKm).toLocaleString()} km away (${temp})`;
      this.app.toast(msg, 'warn');
      this.map.addRipple(lon, lat, '#ef4444', 55);
      this.map.addFloat(sx, sy - 12, temp, '#fb7185');

      // Show guiding radar ring on 2nd miss so no player ever gets stuck!
      if (this.attempts >= 2) {
        const jLon = t.lbl[0] + (Math.random() - 0.5) * 8;
        const jLat = t.lbl[1] + (Math.random() - 0.5) * 5;
        this.map.addRadarRing(jLon, jLat, 2000, '#f97316');
        if (this.attempts >= 3) {
          this._revealAndAdvance(false);
        }
      }
    }
    this.app.hud.update();
  }

  _revealAndAdvance(timeout = true) {
    if (this.finished) return;
    const t = this.target;
    if (!t) return;
    this.streak = 0;
    this.results.push('🟥');
    this.map.state.fillOverrides[t.id] = '#f97316';
    this.map.state.pulseIds.add(t.id);
    this.map.state.labelIds.add(t.id);
    this.map.addPin(t.lbl[0], t.lbl[1], '📍', '#f97316');
    this.map.flyToCountry(t.id, 3.2, false);
    this.app.toast(`${timeout ? 'Time up!' : 'Here it is:'} ${t.name}`, 'info');
    this.waitingNext = true;
    this.nextTimer = 1.65;
  }

  useRadar() {
    if (this.finished || this.waitingNext || !this.target) return;
    if (progress.data.coins < 15) {
      this.app.toast('Need 15 coins for Radar Ping!', 'warn');
      return;
    }
    progress.addCoins(-15);
    sound.radar();
    const t = this.target;
    this.map.addRadarRing(t.lbl[0], t.lbl[1], 1800, '#38bdf8');
    this.map.flyTo(t.lbl[0], t.lbl[1], 70, false);
    this.app.toast(`Radar locked on ${t.cont}!`, 'info');
    this.app.hud.update();
  }

  useFreeze() {
    if (this.finished || this.waitingNext || !this.target) return;
    if (progress.data.coins < 10) {
      this.app.toast('Need 10 coins for +8s Freeze!', 'warn');
      return;
    }
    progress.addCoins(-10);
    this.timeLeft = Math.min(this.maxTime + 8, this.timeLeft + 8);
    sound.coin();
    this.app.toast('Clock boosted +8s!', 'good');
    this.app.hud.update();
  }

  _schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    this._timers.push(id);
    return id;
  }

  _clearTimers() {
    while (this._timers?.length) clearTimeout(this._timers.pop());
  }

  cleanup() {
    this.finished = true;
    this._clearTimers();
  }

  update(dt) {
    if (this.finished) return;
    if (this.waitingNext) {
      this.nextTimer -= dt;
      if (this.nextTimer <= 0) this._nextQuestion();
      return;
    }
    if (!this.target) return;
    const prevSec = Math.ceil(this.timeLeft);
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const curSec = Math.ceil(this.timeLeft);
    if (curSec !== prevSec && curSec <= 4 && curSec > 0) sound.tick(curSec <= 2);
    if (this.timeLeft <= 0) {
      sound.wrong();
      this._revealAndAdvance(true);
    }
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this.waitingNext = true;
    this._clearTimers();
    const isNewBest = progress.recordBest('pinDrop', this.score);
    const coinsBonus = Math.round(this.correctCount * 4 + (isNewBest ? 25 : 0));
    progress.addCoins(coinsBonus);
    sound.fanfare();
    this.app.showSummary({
      modeId: 'pinDrop',
      boardScore: this.score,
      boardMeta: `${this.correctCount}/${this.totalRounds}`,
      title: 'Pin Drop Complete!',
      score: this.score,
      subtitle: `${this.correctCount}/${this.totalRounds} found • Best streak ×${this.maxStreak}`,
      coins: coinsBonus,
      isNewBest,
      grid: this.results.join(' '),
      onReplay: () => this.app.startMode('pinDrop', { difficulty: this.difficulty }),
    });
  }
}
