import { SNAP_PACKS, isoToFlag } from '../data/countryFacts.js';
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

export class BorderSnapMode {
  constructor(app) {
    this.app = app;
    this.map = app.map;
    this.pack = null;
    this.remaining = [];
    this.placed = [];
    this.currentId = null;
    this.dragging = false;
    this.dragPos = { x: 0, y: 0 };
    this.elapsed = 0;
    this.streak = 0;
    this.mistakes = 0;
    this.done = false;
    this._timers = [];
  }

  start({ packId = 'south-asia' } = {}) {
    this._clearTimers();
    this.pack = SNAP_PACKS.find((p) => p.id === packId) || SNAP_PACKS[0];
    this.remaining = shuffle(this.pack.ids.filter((id) => this.map.byId.has(id)));
    this.placed = [];
    this.currentId = this.remaining[0] || null;
    this.dragging = false;
    this.elapsed = 0;
    this.streak = 0;
    this.mistakes = 0;
    this.done = false;

    this.map.clearVisualState();
    this.map.state.interactive = false;
    this.map.state.colorfulMode = false;
    this.map.state.dimIds = new Set(this.pack.ids);
    this.map.state.hiddenIds = new Set(this.remaining);
    this.map.state.ghostIds = new Set(this.remaining);

    // Frame all pieces comfortably inside the safe viewport (between prompt & bottom tray)
    this.map.flyToIdsBounds(this.pack.ids, 128, 172, 36, false);

    // Dock position for current piece (bottom-center tray)
    this._resetPiecePos();

    // Hook custom canvas pointer handlers & overlay draw
    this.map.onPointerDownCustom = (x, y) => this._onDown(x, y);
    this.map.onPointerMoveCustom = (x, y) => this._onMove(x, y);
    this.map.onPointerUpCustom = (x, y) => this._onUp(x, y);
    this.map.overlayDraw = (ctx, map) => this._drawOverlay(ctx, map);
    this.app.hud.update();
  }

  _clearTimers() {
    while (this._timers?.length) clearTimeout(this._timers.pop());
  }

  cleanup() {
    this.done = true;
    this.dragging = false;
    this._clearTimers();
    this.map.onPointerDownCustom = null;
    this.map.onPointerMoveCustom = null;
    this.map.onPointerUpCustom = null;
    this.map.overlayDraw = null;
    this.map.state.interactive = true;
    this.map.state.colorfulMode = true;
  }

  _trayPos() {
    return { x: this.map.width * 0.5, y: this.map.height - 96 };
  }

  _resetPiecePos() {
    const tp = this._trayPos();
    this.dragPos = { x: tp.x, y: tp.y };
  }

  _onDown(x, y) {
    if (this.done || !this.currentId) return false;
    const tp = this._trayPos();
    const hitTray = Math.hypot(x - this.dragPos.x, y - this.dragPos.y) < 78 || Math.hypot(x - tp.x, y - tp.y) < 78;
    if (hitTray) {
      this.dragging = true;
      this.dragPos = { x, y };
      sound.tap();
      return true;
    }
    // Also allow tapping straight onto the ghost slot for easy mobile accessibility!
    const f = this.map.byId.get(this.currentId);
    if (f) {
      const targetCenter = f._mainCenter || f._center;
      const targetScreen = this.map.worldToScreen(targetCenter.x, targetCenter.y);
      const hitW = this.map.screenToWorld(x, y);
      if (this.map.hitTestPath(f._mainPath || f._path, hitW.x, hitW.y) || Math.hypot(x - targetScreen.x, y - targetScreen.y) < 30) {
        this._placeCorrect(f, targetScreen.x, targetScreen.y);
        return true;
      }
    }
    return false;
  }

  _onMove(x, y) {
    if (!this.dragging) return false;
    this.dragPos = { x, y };
    return true;
  }

  _onUp(x, y) {
    if (!this.dragging || !this.currentId) return;
    this.dragging = false;
    if (x < -1000 || y < -1000) {
      this._resetPiecePos();
      return;
    }
    const f = this.map.byId.get(this.currentId);
    if (!f) return;
    const targetCenter = f._mainCenter || f._center;
    const mb = f._mainBbox || f._bbox;
    const targetScreen = this.map.worldToScreen(targetCenter.x, targetCenter.y);
    const dist = Math.hypot(x - targetScreen.x, y - targetScreen.y);
    const snapRadius = Math.max(44, Math.min(82, Math.hypot(
      (mb.maxX - mb.minX) * this.map.cam.zoom,
      (mb.maxY - mb.minY) * this.map.cam.zoom
    ) * 0.5));

    const hitW = this.map.screenToWorld(x, y);
    if (dist <= snapRadius || this.map.hitTestPath(f._mainPath || f._path, hitW.x, hitW.y)) {
      this._placeCorrect(f, targetScreen.x, targetScreen.y);
    } else if (y < this.map.height - 160) {
      // Dropped onto wrong spot on map
      this.streak = 0;
      this.mistakes++;
      sound.wrong();
      this.map.triggerShake(4);
      this.map.addFloat(x, y - 16, 'Not quite!', '#fb7185');
      this._resetPiecePos();
    } else {
      this._resetPiecePos();
    }
  }

  _placeCorrect(f, sx, sy) {
    this.streak++;
    this.remaining.shift();
    this.placed.push(f.id);
    this.map.state.hiddenIds.delete(f.id);
    this.map.state.ghostIds.delete(f.id);
    const t = progress.getTheme();
    this.map.state.fillOverrides[f.id] = t.palette[f._colorIdx];
    this.map.state.strokeOverrides[f.id] = t.correct;
    this.map.state.labelIds.add(f.id);

    progress.addStamp(f.id);
    progress.addCoins(5);
    progress.addXp(18);

    this.map.addRipple(f.lbl[0], f.lbl[1], '#22c55e', 95);
    this.map.addBurst(sx, sy, '#facc15', 18);
    this.map.addFloat(sx, sy - 16, `${f.name}!`, '#4ade80');
    sound.snap(this.streak);
    this._timers.push(setTimeout(() => {
      if (!this.done && this.map.state.strokeOverrides[f.id] === t.correct) {
        delete this.map.state.strokeOverrides[f.id];
      }
    }, 650));

    this.currentId = this.remaining[0] || null;
    this._resetPiecePos();

    if (!this.currentId) {
      this._finish();
    }
    this.app.hud.update();
  }

  useHint() {
    if (this.done || !this.currentId) return;
    const f = this.map.byId.get(this.currentId);
    if (!f) return;
    this.map.addRipple(f.lbl[0], f.lbl[1], '#f97316', 110);
    this.map.addRadarRing(f.lbl[0], f.lbl[1], 700, '#38bdf8');
    sound.radar();
    this.app.toast(`Look inside the glowing ring!`, 'info');
  }

  update(dt) {
    if (!this.done) this.elapsed += dt;
  }

  _drawOverlay(ctx, map) {
    if (this.done || !this.currentId) return;
    const f = map.byId.get(this.currentId);
    if (!f) return;

    const tp = this._trayPos();
    const t = progress.getTheme();

    // Subtle tray backing when piece sits in tray
    if (!this.dragging) {
      ctx.save();
      ctx.fillStyle = t.uiBg;
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 16;
      const w = 230, h = 112;
      ctx.beginPath();
      ctx.roundRect(tp.x - w / 2, tp.y - h / 2 - 4, w, h, 20);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = t.uiText;
      ctx.font = '800 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`DRAG OR TAP SLOT`, tp.x, tp.y + 42);
      ctx.restore();
    }

    // Draw ONLY the mainland piece geometry so USA/RUS/FRA/NLD are ALWAYS large, centered & crisp!
    const mb = f._mainBbox || f._bbox;
    const drawPath = f._mainPath || f._path;
    const bw = Math.max(8, mb.maxX - mb.minX);
    const bh = Math.max(8, mb.maxY - mb.minY);
    const scale = this.dragging
      ? Math.max(0.45, map.cam.zoom)
      : Math.min(138 / bw, 66 / bh);

    ctx.save();
    ctx.translate(this.dragPos.x, this.dragPos.y - (this.dragging ? 0 : 12));
    ctx.scale(scale, scale);
    ctx.translate(-(mb.minX + mb.maxX) * 0.5, -(mb.minY + mb.maxY) * 0.5);

    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.min(4, 2.2 / Math.max(0.12, scale));
    ctx.shadowColor = 'rgba(0,0,0,0.38)';
    ctx.shadowBlur = 14;
    ctx.fill(drawPath);
    ctx.stroke(drawPath);
    ctx.restore();
  }

  getPieceTitle() {
    if (this.done || !this.currentId) return 'All pieces placed! 🎉';
    const f = this.map.byId.get(this.currentId);
    return f ? `${isoToFlag(f.iso2)} ${f.name}` : '';
  }

  _finish() {
    this.done = true;
    const stars = this.mistakes <= 1 && this.elapsed < this.pack.ids.length * 6.5 ? 3
      : this.mistakes <= 4 ? 2 : 1;
    progress.recordSnapStars(this.pack.id, stars);
    const coins = Math.round(this.pack.reward * (stars / 3));
    progress.addCoins(coins);
    sound.fanfare();
    const boardScore = Math.max(
      120,
      Math.round(this.placed.length * 90 + stars * 220 + Math.max(0, 600 - this.elapsed * 12) - this.mistakes * 40)
    );
    const curIdx = SNAP_PACKS.findIndex((p) => p.id === this.pack.id);
    const nextPack = SNAP_PACKS[(curIdx + 1) % SNAP_PACKS.length];
    this.app.showSummary({
      modeId: 'borderSnap',
      boardScore,
      boardMeta: `${stars}★ ${this.elapsed.toFixed(0)}s`,
      title: `${this.pack.icon} ${this.pack.name} Built!`,
      score: `${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}`,
      subtitle: `Completed in ${this.elapsed.toFixed(1)}s • ${this.mistakes} miss${this.mistakes === 1 ? '' : 'es'} • +${boardScore} pts`,
      coins,
      isNewBest: stars === 3,
      grid: `🧩 ${this.placed.length}/${this.pack.ids.length} pieces snapped!`,
      primaryLabel: `Next: ${nextPack.name} →`,
      onReplay: () => this.app.startMode('borderSnap', { packId: nextPack.id }),
      reviveLabel: 'Replay Pack',
      onRevive: () => this.app.startMode('borderSnap', { packId: this.pack.id }),
    });
  }
}
