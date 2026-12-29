// Persistent local progression: Passport stamps, coins, XP, themes, pin styles, daily streak.

const STORAGE_KEY = 'globe_rush_save_v1';

export const THEMES = [
  {
    id: 'atlas',
    name: 'Atlas Pastel',
    cost: 0,
    ocean: ['#b8e0f7', '#89c4e8'],
    graticule: 'rgba(255,255,255,0.28)',
    land: '#f6f0de',
    landAlt: '#e9e2cc',
    stroke: '#64748b',
    hover: '#fde047',
    indiaTint: '#f6f0de',
    correct: '#22c55e',
    wrong: '#ef4444',
    accent: '#2563eb',
    target: '#f97316',
    uiBg: 'rgba(255,255,255,0.9)',
    uiText: '#0f172a',
    palette: ['#f5d7b0', '#cde8c9', '#f7c6c7', '#d8d4f2', '#fce79c', '#bfe4e4'],
  },
  {
    id: 'arcade',
    name: 'Vibrant Arcade',
    cost: 120,
    ocean: ['#0f2947', '#08172b'],
    graticule: 'rgba(56,189,248,0.14)',
    land: '#1e3a5f',
    landAlt: '#244775',
    stroke: '#38bdf8',
    hover: '#facc15',
    indiaTint: '#264d7e',
    correct: '#34d399',
    wrong: '#fb7185',
    accent: '#38bdf8',
    target: '#f472b6',
    uiBg: 'rgba(15,23,42,0.88)',
    uiText: '#f8fafc',
    palette: ['#2563eb', '#0d9488', '#7c3aed', '#0284c7', '#4f46e5', '#059669'],
  },
  {
    id: 'parchment',
    name: 'Treasure Map',
    cost: 220,
    ocean: ['#d9c7a3', '#bfa67a'],
    graticule: 'rgba(92,64,34,0.18)',
    land: '#f3e5c3',
    landAlt: '#e5d1a6',
    stroke: '#6b4f35',
    hover: '#d97706',
    indiaTint: '#f3e5c3',
    correct: '#15803d',
    wrong: '#b91c1c',
    accent: '#b45309',
    target: '#9a3412',
    uiBg: 'rgba(250,240,218,0.92)',
    uiText: '#3e2716',
    palette: ['#e9d2a6', '#d8c298', '#e6c596', '#d5cb9b', '#e2d7b4', '#c9b88c'],
  },
  {
    id: 'neon',
    name: 'Midnight Neon',
    cost: 350,
    ocean: ['#090616', '#160c2e'],
    graticule: 'rgba(168,85,247,0.16)',
    land: '#1c1538',
    landAlt: '#241a4a',
    stroke: '#a855f7',
    hover: '#22d3ee',
    indiaTint: '#2b1d56',
    correct: '#4ade80',
    wrong: '#f43f5e',
    accent: '#c084fc',
    target: '#22d3ee',
    uiBg: 'rgba(22,12,46,0.9)',
    uiText: '#f5f3ff',
    palette: ['#3b0764', '#1e1b4b', '#4c1d95', '#312e81', '#581c87', '#0f172a'],
  },
];

export const PIN_STYLES = [
  { id: 'pin', name: 'Classic Pin', icon: '📍', cost: 0 },
  { id: 'compass', name: 'Compass', icon: '🧭', cost: 100 },
  { id: 'plane', name: 'Jet', icon: '✈️', cost: 180 },
  { id: 'rocket', name: 'Rocket', icon: '🚀', cost: 280 },
  { id: 'crown', name: 'Crown', icon: '👑', cost: 400 },
];

const DEFAULT_SAVE = {
  coins: 80,
  xp: 0,
  muted: false,
  themeId: 'atlas',
  unlockedThemes: ['atlas'],
  pinId: 'pin',
  unlockedPins: ['pin'],
  stamps: {}, // { IND: 3, FRA: 1, ... }
  best: {
    pinDrop: 0,
    survival: 0,
    linksSolved: 0,
    snapStars: {}, // { 'south-asia': 3 }
  },
  daily: {
    lastDate: '',
    lastScore: 0,
    streak: 0,
  },
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

class ProgressStore {
  constructor() {
    this.data = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return structuredClone(DEFAULT_SAVE);
      }
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        unlockedThemes: Array.isArray(parsed.unlockedThemes) && parsed.unlockedThemes.length ? parsed.unlockedThemes : ['atlas'],
        unlockedPins: Array.isArray(parsed.unlockedPins) && parsed.unlockedPins.length ? parsed.unlockedPins : ['pin'],
        best: { ...DEFAULT_SAVE.best, ...(parsed.best || {}), snapStars: parsed.best?.snapStars || {} },
        daily: { ...DEFAULT_SAVE.daily, ...(parsed.daily || {}) },
        stamps: parsed.stamps && typeof parsed.stamps === 'object' ? parsed.stamps : {},
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {}
    this.listeners.forEach((fn) => fn(this.data));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getTheme() {
    return THEMES.find((t) => t.id === this.data.themeId) || THEMES[0];
  }

  getPin() {
    return PIN_STYLES.find((p) => p.id === this.data.pinId) || PIN_STYLES[0];
  }

  getLevel() {
    return Math.floor(Math.sqrt(this.data.xp / 120)) + 1;
  }

  getStampCount() {
    return Object.keys(this.data.stamps).length;
  }

  addCoins(n) {
    this.data.coins = Math.max(0, Math.round(this.data.coins + n));
    this.save();
  }

  addXp(n) {
    this.data.xp = Math.max(0, Math.round(this.data.xp + n));
    this.save();
  }

  addStamp(code) {
    this.data.stamps[code] = (this.data.stamps[code] || 0) + 1;
    this.save();
  }

  setMuted(m) {
    this.data.muted = !!m;
    this.save();
  }

  selectOrBuyTheme(id) {
    const t = THEMES.find((x) => x.id === id);
    if (!t) return false;
    if (this.data.unlockedThemes.includes(id)) {
      this.data.themeId = id;
      this.save();
      return true;
    }
    if (this.data.coins >= t.cost) {
      this.data.coins -= t.cost;
      this.data.unlockedThemes.push(id);
      this.data.themeId = id;
      this.save();
      return true;
    }
    return false;
  }

  selectOrBuyPin(id) {
    const p = PIN_STYLES.find((x) => x.id === id);
    if (!p) return false;
    if (this.data.unlockedPins.includes(id)) {
      this.data.pinId = id;
      this.save();
      return true;
    }
    if (this.data.coins >= p.cost) {
      this.data.coins -= p.cost;
      this.data.unlockedPins.push(id);
      this.data.pinId = id;
      this.save();
      return true;
    }
    return false;
  }

  recordBest(key, value) {
    if (value > (this.data.best[key] || 0)) {
      this.data.best[key] = value;
      this.save();
      return true;
    }
    return false;
  }

  recordSnapStars(packId, stars) {
    const prev = this.data.best.snapStars[packId] || 0;
    if (stars > prev) {
      this.data.best.snapStars[packId] = stars;
      this.save();
    }
  }

  recordDaily(score) {
    const today = todayKey();
    if (this.data.daily.lastDate !== today) {
      const yesterday = new Date(Date.now() - 86400000);
      const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      this.data.daily.streak = this.data.daily.lastDate === yKey ? this.data.daily.streak + 1 : 1;
      this.data.daily.lastDate = today;
    }
    this.data.daily.lastScore = Math.max(this.data.daily.lastScore || 0, score);
    this.save();
  }

  isDailyDone() {
    return this.data.daily.lastDate === todayKey();
  }

  todaySeed() {
    const k = todayKey();
    let h = 2166136261;
    for (let i = 0; i < k.length; i++) {
      h ^= k.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  todayLabel() {
    return todayKey();
  }
}

export const progress = new ProgressStore();
