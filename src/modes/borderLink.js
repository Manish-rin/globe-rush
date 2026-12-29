import { CURATED_LINKS, isoToFlag } from '../data/countryFacts.js';
import { sound } from '../audio/synth.js';
import { progress } from '../state/progress.js';

export class BorderLinkMode {
  constructor(app) {
    this.app = app;
    this.map = app.map;
    this.puzzleIdx = 0;
    this.puzzle = null;
    this.path = [];
    this.optimal = [];
    this.solved = false;
    this.elapsed = 0;
    this._timers = [];
  }

  _bfs(start, goal) {
    if (start === goal) return [start];
    const adj = this.map.adj;
    const q = [[start]];
    const seen = new Set([start]);
    while (q.length) {
      const p = q.shift();
      const last = p[p.length - 1];
      for (const n of adj[last] || []) {
        if (n === goal) return [...p, n];
        if (!seen.has(n)) {
          seen.add(n);
          q.push([...p, n]);
        }
      }
    }
    return null;
  }

  start({ puzzleIdx = 0 } = {}) {
    this._clearTimers();
    this.puzzleIdx = puzzleIdx % CURATED_LINKS.length;
    const p = CURATED_LINKS[this.puzzleIdx];
    this.puzzle = p;
    this.optimal = this._bfs(p.from, p.to) || [p.from, p.to];
    this.path = [p.from];
    this.solved = false;
    this.elapsed = 0;

    this.map.clearVisualState();
    this.map.state.interactive = true;
    this.map.state.colorfulMode = false;
    this._syncVisuals();

    // Frame the full optimal corridor comfortably between HUD and screen bottom!
    this.map.flyToIdsBounds(this.optimal, 150, 75, 48, false);
    this.app.hud.update();
  }

  _clearTimers() {
    while (this._timers?.length) clearTimeout(this._timers.pop());
  }

  cleanup() {
    this._clearTimers();
  }

  _syncVisuals() {
    const fills = {};
    const strokes = {};
    const labels = new Set();
    const pulses = new Set();
    const frontier = new Set(this.map.adj[this.path[this.path.length - 1]] || []);

    // Highlight current path
    this.path.forEach((id, i) => {
      fills[id] = i === 0 ? '#16a34a' : '#2563eb';
      strokes[id] = '#ffffff';
      labels.add(id);
    });

    // Highlight valid frontier borders softly so players immediately see what they can tap!
    if (!this.solved) {
      for (const nid of frontier) {
        if (this.path.includes(nid)) continue;
        fills[nid] = nid === this.puzzle.to ? '#f59e0b' : 'rgba(56,189,248,0.52)';
        strokes[nid] = nid === this.puzzle.to ? '#ffffff' : '#0284c7';
      }
      pulses.add(this.puzzle.to);
      if (!fills[this.puzzle.to]) fills[this.puzzle.to] = '#f59e0b';
      labels.add(this.puzzle.to);
    } else {
      fills[this.puzzle.to] = '#16a34a';
      labels.add(this.puzzle.to);
    }

    this.map.state.fillOverrides = fills;
    this.map.state.strokeOverrides = strokes;
    this.map.state.pulseIds = pulses;
    this.map.state.labelIds = labels;

    // Draw glowing trail lines between hops
    const lines = [];
    for (let i = 0; i < this.path.length - 1; i++) {
      const a = this.map.byId.get(this.path[i]);
      const b = this.map.byId.get(this.path[i + 1]);
      if (a && b) {
        lines.push({ fromLon: a.lbl[0], fromLat: a.lbl[1], toLon: b.lbl[0], toLat: b.lbl[1], color: '#facc15' });
      }
    }
    this.map.setLines(lines);
  }

  onClick({ feature, sx, sy }) {
    if (this.solved || !feature) return;
    const head = this.path[this.path.length - 1];
    if (feature.id === head) return;

    // Tapping an earlier step trims back cleanly!
    const existingIdx = this.path.indexOf(feature.id);
    if (existingIdx !== -1) {
      this.path = this.path.slice(0, existingIdx + 1);
      sound.tap();
      this._syncVisuals();
      this.app.hud.update();
      return;
    }

    const neighbors = this.map.adj[head] || [];
    if (!neighbors.includes(feature.id)) {
      sound.wrong();
      this.map.triggerShake(4);
      this.map.state.hoveredId = null;
      const curName = this.map.byId.get(head)?.name || head;
      this.app.toast(`${feature.name} doesn’t share a land border with ${curName}!`, 'warn');
      this.map.addFloat(sx, sy - 14, 'No border!', '#fb7185');
      return;
    }

    this.path.push(feature.id);
    this._syncVisuals();
    this.map.addRipple(feature.lbl[0], feature.lbl[1], '#38bdf8', 75);

    if (feature.id === this.puzzle.to) {
      this.solved = true;
      const hops = this.path.length - 1;
      const par = Math.max(1, this.optimal.length - 1);
      const bonus = hops <= par ? 65 : hops <= par + 1 ? 40 : 25;
      progress.data.best.linksSolved = (progress.data.best.linksSolved || 0) + 1;
      progress.addCoins(bonus);
      progress.addXp(bonus * 2);
      this.path.forEach((id) => progress.addStamp(id));
      sound.fanfare();
      this.map.addBurst(sx, sy, '#22c55e', 26);

      const badge = hops <= par ? '🏆 Optimal Par!' : `Nice route (${hops} hops)`;
      this._timers.push(setTimeout(() => {
        if (!this.solved || this.app.activeMode !== this) return;
        const boardScore = Math.max(
          150,
          Math.round((hops <= par ? 900 : Math.max(250, 750 - (hops - par) * 140)) + Math.max(0, 400 - this.elapsed * 8) + par * 55)
        );
        this.app.showSummary({
          modeId: 'borderLink',
          boardScore,
          boardMeta: `${hops}/${par} hops`,
          title: `${badge}`,
          score: `${hops} / ${par} hops`,
          subtitle: `${this.path.map((id) => isoToFlag(this.map.byId.get(id)?.iso2)).join(' → ')} • ${boardScore} pts`,
          coins: bonus,
          isNewBest: hops <= par,
          grid: `Route: ${this.path.map((id) => this.map.byId.get(id)?.name || id).join(' → ')}`,
          primaryLabel: 'Next Route →',
          onReplay: () => this.app.startMode('borderLink', { puzzleIdx: (this.puzzleIdx + 1) % CURATED_LINKS.length }),
        });
      }, 650));
    } else {
      sound.snap(this.path.length);
      this.app.toast(`Hop ${this.path.length - 1}: ${feature.name}`, 'good');
    }
    this.app.hud.update();
  }

  undo() {
    if (this.path.length <= 1 || this.solved) return;
    this.path.pop();
    sound.tap();
    this._syncVisuals();
    this.app.hud.update();
  }

  useHint() {
    if (this.solved) return;
    const head = this.path[this.path.length - 1];
    const opt = this._bfs(head, this.puzzle.to);
    if (!opt || opt.length < 2) return;
    const nextId = opt[1];
    const f = this.map.byId.get(nextId);
    if (!f) return;
    sound.radar();
    this.map.addRipple(f.lbl[0], f.lbl[1], '#facc15', 95);
    this.map.state.pulseIds.add(nextId);
    this.app.toast(`Try hopping toward ${f.name}!`, 'info');
  }

  update(dt) {
    if (!this.solved) this.elapsed += dt;
  }

  getHeaderInfo() {
    if (!this.puzzle) return { from: '', to: '', hops: 0, par: 1 };
    const a = this.map.byId.get(this.puzzle.from);
    const b = this.map.byId.get(this.puzzle.to);
    return {
      title: this.puzzle.title,
      from: `${isoToFlag(a?.iso2)} ${a?.name || this.puzzle.from}`,
      to: `${isoToFlag(b?.iso2)} ${b?.name || this.puzzle.to}`,
      hops: Math.max(0, this.path.length - 1),
      par: Math.max(1, this.optimal.length - 1),
    };
  }
}
