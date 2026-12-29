// Daily Per-Mode Leaderboard for Globe Rush.
// Tracks highest scores for TODAY (auto-resets at midnight) separately for each mode:
//   'pinDrop' | 'borderSnap' | 'borderLink' | 'survival' | 'daily'
//
// Designed for zero-backend HTML5 portals (GameMonetize / static ZIP):
// - Real player scores persist in localStorage per date & mode.
// - Deterministic daily benchmark rivals (clearly marked as local Daily Rivals)
//   give players exciting targets to climb on Day 1 without a server.
// - Includes a clean optional hook (`setRemoteSync`) to plug in Supabase/Firebase later.

import { progress } from './progress.js';

const LB_KEY = 'globe_rush_leaderboard_v1';
const NAME_KEY = 'globe_rush_player_name_v1';

export const LB_MODES = [
  { id: 'pinDrop', label: 'Pin Drop', icon: '📍', unit: 'pts', higherIsBetter: true },
  { id: 'borderSnap', label: 'Border Snap', icon: '🧩', unit: 'pts', higherIsBetter: true },
  { id: 'borderLink', label: 'Border Link', icon: '🔗', unit: 'pts', higherIsBetter: true },
  { id: 'survival', label: 'Survival', icon: '🔥', unit: 'pts', higherIsBetter: true },
  { id: 'daily', label: 'Daily', icon: '📅', unit: 'pts', higherIsBetter: true },
];

const RIVAL_POOL = [
  { name: 'Aarav', flag: '🇮🇳' },
  { name: 'Maya', flag: '🇺🇸' },
  { name: 'Kenji', flag: '🇯🇵' },
  { name: 'Sofia', flag: '🇪🇸' },
  { name: 'Liam', flag: '🇬🇧' },
  { name: 'Diya', flag: '🇮🇳' },
  { name: 'Lucas', flag: '🇧🇷' },
  { name: 'Noor', flag: '🇦🇪' },
  { name: 'Elena', flag: '🇩🇪' },
  { name: 'Kabir', flag: '🇮🇳' },
  { name: 'Chloe', flag: '🇫🇷' },
  { name: 'Minho', flag: '🇰🇷' },
  { name: 'Zara', flag: '🇨🇦' },
  { name: 'Mateo', flag: '🇦🇷' },
  { name: 'Ananya', flag: '🇮🇳' },
  { name: 'Noah', flag: '🇦🇺' },
];

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

class LeaderboardStore {
  constructor() {
    this.remoteSync = null;
    this.data = this._load();
    this.playerName = this._loadName();
  }

  setRemoteSync(fn) {
    this.remoteSync = fn;
  }

  _today() {
    return progress.todayLabel();
  }

  _loadName() {
    try {
      const n = localStorage.getItem(NAME_KEY);
      if (n && n.trim()) return n.trim().slice(0, 16);
    } catch {}
    return 'Explorer';
  }

  setPlayerName(name) {
    const clean = (name || '').trim().replace(/\s+/g, ' ').slice(0, 16) || 'Explorer';
    this.playerName = clean;
    try {
      localStorage.setItem(NAME_KEY, clean);
    } catch {}
    // Keep today's saved player label in sync across all modes
    const today = this._today();
    if (this.data[today]) {
      for (const m of Object.keys(this.data[today])) {
        if (this.data[today][m]?.you) {
          this.data[today][m].you.name = clean;
        }
      }
      this._save();
    }
    return clean;
  }

  _load() {
    try {
      const raw = localStorage.getItem(LB_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  _save() {
    // Prune older days cleanly (keep last 7 days)
    const keys = Object.keys(this.data).sort();
    while (keys.length > 7) {
      delete this.data[keys.shift()];
    }
    try {
      localStorage.setItem(LB_KEY, JSON.stringify(this.data));
    } catch {}
  }

  _dailyRivals(dateKey, modeId) {
    const rng = mulberry32(hashStr(`${dateKey}::${modeId}`));
    const shuffled = [...RIVAL_POOL].sort(() => rng() - 0.5).slice(0, 7);

    // Tuned score bands so kids and pros can both climb into top 3!
    const bands = {
      pinDrop: [1450, 5200],
      borderSnap: [680, 1950],
      borderLink: [450, 1480],
      survival: [900, 4800],
      daily: [1200, 4900],
    };
    const [lo, hi] = bands[modeId] || [500, 3000];

    return shuffled.map((p, idx) => {
      const frac = 1 - idx / 7.5 + (rng() - 0.5) * 0.14;
      const score = Math.max(lo, Math.round((lo + (hi - lo) * Math.max(0.08, Math.min(1, frac))) / 10) * 10);
      return {
        name: p.name,
        flag: p.flag,
        score,
        meta: modeId === 'borderSnap' ? '3★' : modeId === 'borderLink' ? 'Par' : '',
        isYou: false,
        isRival: true,
      };
    });
  }

  /**
   * Records a player's score for today's leaderboard in `modeId`.
   * Keeps the player's highest score of the day for that very mode!
   */
  recordScore(modeId, score, meta = '') {
    const numeric = Math.max(0, Math.round(Number(score) || 0));
    if (numeric <= 0) return this.getBoard(modeId);

    const today = this._today();
    if (!this.data[today]) this.data[today] = {};
    if (!this.data[today][modeId]) this.data[today][modeId] = {};

    const prev = this.data[today][modeId].you;
    const isNewDailyBest = !prev || numeric > prev.score;
    if (isNewDailyBest) {
      this.data[today][modeId].you = {
        name: this.playerName,
        flag: '🌟',
        score: numeric,
        meta,
        at: Date.now(),
        isYou: true,
        isRival: false,
      };
      this._save();
      this.remoteSync?.({ date: today, modeId, name: this.playerName, score: numeric, meta });
    }

    const board = this.getBoard(modeId);
    const youRow = board.rows.find((r) => r.isYou);
    return {
      ...board,
      isNewDailyBest,
      yourRank: youRow ? youRow.rank : null,
      yourBest: this.data[today][modeId].you?.score || numeric,
    };
  }

  getYourRank(modeId) {
    const today = this._today();
    if (!this.data[today]?.[modeId]?.you) return null;
    const board = this.getBoard(modeId);
    const row = board.rows.find((r) => r.isYou);
    return row ? row.rank : null;
  }

  getBoard(modeId, dateKey = this._today()) {
    const rivals = this._dailyRivals(dateKey, modeId);
    const savedYou = this.data[dateKey]?.[modeId]?.you;
    const all = savedYou ? [...rivals, { ...savedYou, name: this.playerName, isYou: true }] : rivals;
    all.sort((a, b) => b.score - a.score || (a.isYou ? -1 : 1));
    const rows = all.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
    return {
      date: dateKey,
      modeId,
      rows,
      hasYou: !!savedYou,
      yourRow: rows.find((r) => r.isYou) || null,
    };
  }
}

export const leaderboard = new LeaderboardStore();
