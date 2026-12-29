// Silky 60fps HTML5 Canvas 2D World Map Engine for Globe Rush.
// Uses Miller cylindrical projection (clean proportions, crisp mobile tapping),
// prebuilt Path2D geometries, smooth damped fly-to camera, pinch-zoom, and built-in juice FX.

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const WORLD_W = 2048; // Base projected width in logical world units
const MIN_LAT = -58;
const MAX_LAT = 82;

export function projectLonLat(lon, lat) {
  const clampedLat = Math.max(-84, Math.min(84, lat));
  const x = ((lon + 180) / 360) * WORLD_W;
  const phi = clampedLat * DEG2RAD;
  // Miller cylindrical projection
  const ym = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * phi));
  const yMax = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * MAX_LAT * DEG2RAD));
  const yMin = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * MIN_LAT * DEG2RAD));
  const worldH = WORLD_W * ((yMax - yMin) / (2 * Math.PI));
  const y = ((yMax - ym) / (yMax - yMin)) * worldH;
  return { x, y, worldH };
}

export function unprojectXY(x, y, worldH) {
  const lon = (x / WORLD_W) * 360 - 180;
  const yMax = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * MAX_LAT * DEG2RAD));
  const yMin = 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * MIN_LAT * DEG2RAD));
  const ym = yMax - (y / worldH) * (yMax - yMin);
  const phi = 2.5 * (Math.atan(Math.exp(0.8 * ym)) - Math.PI / 4);
  const lat = phi * RAD2DEG;
  return { lon, lat };
}

export function haversineKm(lon1, lat1, lon2, lat2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLon = (lon2 - lon1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function hashColorIdx(str, mod) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h) % mod;
}

const DISPLAY_NAME_OVERRIDES = {
  CHN: 'China',
  USA: 'United States',
  COD: 'DR Congo',
  COG: 'Republic of Congo',
  CAF: 'Central African Rep.',
  BIH: 'Bosnia & Herzegovina',
  CYN: 'Northern Cyprus',
  FSM: 'Micronesia',
};

export class WorldMapRenderer {
  constructor(canvas, worldData) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.features = worldData.features;
    this.adj = worldData.adj;
    this.byId = new Map();

    // Base world dimensions
    const sample = projectLonLat(0, 0);
    this.worldW = WORLD_W;
    this.worldH = sample.worldH;

    // Precompute Path2D + projected bounding boxes + mainland bbox (fixes USA/RUS/FRA/NLD jigsaw pieces!)
    this.renderOrder = this.features;
    this.hitOrder = [...this.features].sort((a, b) => {
      if (a.id === 'IND') return -1;
      if (b.id === 'IND') return 1;
      return a.area - b.area; // smaller countries/islands on top for easy clicking!
    });

    this.features.forEach((f) => {
      if (DISPLAY_NAME_OVERRIDES[f.id]) {
        f.name = DISPLAY_NAME_OVERRIDES[f.id];
      }
      const path = new Path2D();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      let mainMinX = Infinity, mainMinY = Infinity, mainMaxX = -Infinity, mainMaxY = -Infinity;
      let largestLen = -1;
      let largestRingIdx = 0;
      const projRings = [];

      // Find largest polygon ring (mainland landmass!) for accurate Border Snap piece preview/center
      for (let rIdx = 0; rIdx < f.polys.length; rIdx++) {
        const ring = f.polys[rIdx];
        if (ring.length > largestLen) {
          largestLen = ring.length;
          largestRingIdx = rIdx;
        }
      }

      const mainPath = new Path2D();
      for (let rIdx = 0; rIdx < f.polys.length; rIdx++) {
        const ring = f.polys[rIdx];
        const pr = [];
        for (let i = 0; i < ring.length; i++) {
          const p = projectLonLat(ring[i][0], ring[i][1]);
          pr.push(p);
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
          if (i === 0) path.moveTo(p.x, p.y);
          else path.lineTo(p.x, p.y);
          if (rIdx === largestRingIdx) {
            if (p.x < mainMinX) mainMinX = p.x;
            if (p.x > mainMaxX) mainMaxX = p.x;
            if (p.y < mainMinY) mainMinY = p.y;
            if (p.y > mainMaxY) mainMaxY = p.y;
            if (i === 0) mainPath.moveTo(p.x, p.y);
            else mainPath.lineTo(p.x, p.y);
          }
        }
        path.closePath();
        if (rIdx === largestRingIdx) mainPath.closePath();
        projRings.push(pr);
      }
      const lp = projectLonLat(f.lbl[0], f.lbl[1]);
      f._path = path;
      f._mainPath = mainPath;
      f._projRings = projRings;
      f._bbox = { minX, minY, maxX, maxY };
      f._mainBbox = { minX: mainMinX, minY: mainMinY, maxX: mainMaxX, maxY: mainMaxY };
      f._mainCenter = { x: (mainMinX + mainMaxX) * 0.5, y: (mainMinY + mainMaxY) * 0.5 };
      f._center = { x: lp.x, y: lp.y };
      f._colorIdx = hashColorIdx(f.id, 6);
      this.byId.set(f.id, f);
    });

    // Camera state (cx, cy in world units; zoom = screen CSS px per world unit)
    this.cam = { cx: this.worldW * 0.52, cy: this.worldH * 0.45, zoom: 0.5 };
    this.targetCam = { ...this.cam };
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.minZoom = 0.25;
    this.maxZoom = 12;

    // Theme & dynamic style hooks set by active game mode
    this.theme = null;
    this.state = {
      hoveredId: null,
      fillOverrides: {}, // { IND: '#22c55e' }
      strokeOverrides: {},
      pulseIds: new Set(),
      dimIds: null, // if Set, countries NOT in set get softly dimmed
      hiddenIds: new Set(), // hidden completely (for jigsaw drag pieces)
      ghostIds: new Set(), // dashed silhouette slot (for jigsaw targets)
      labelIds: new Set(), // show country name badge
      colorfulMode: true,
      hideBorders: false,
      interactive: true,
    };

    // Visual Juice FX
    this.ripples = [];
    this.particles = [];
    this.floats = [];
    this.pins = []; // { lon, lat, color, icon, born }
    this.lines = []; // { fromLon, fromLat, toLon, toLat, color }
    this.shake = 0;

    // Interaction state
    this.onCountryClick = null;
    this.onCountryHover = null;
    this.onPointerDownCustom = null;
    this.onPointerMoveCustom = null;
    this.onPointerUpCustom = null;
    this.overlayDraw = null;

    this._pointers = new Map();
    this._dragging = false;
    this._dragMoved = false;
    this._lastPtr = null;
    this._lastPinchDist = null;
    this._paused = false;

    this._bindEvents();
    this.resize();
    this.resetView(true);
  }

  setTheme(theme) {
    this.theme = theme;
  }

  setPaused(paused) {
    this._paused = !!paused;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(300, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    // Compute min zoom so world fits nicely without looking tiny
    const fitW = this.width / (this.worldW * 0.96);
    const fitH = this.height / (this.worldH * 0.98);
    this.minZoom = Math.max(0.18, Math.min(fitW, fitH) * 0.95);
    this.clampCamera(this.targetCam);
    this.clampCamera(this.cam);
  }

  resetView(instant = false) {
    const zoom = Math.max(this.width / (this.worldW * 0.96), this.height / (this.worldH * 1.15));
    const clamped = Math.max(this.minZoom, Math.min(this.maxZoom, zoom * 0.95));
    this.targetCam.cx = this.worldW * 0.52;
    this.targetCam.cy = this.worldH * 0.48;
    this.targetCam.zoom = clamped;
    this.clampCamera(this.targetCam);
    if (instant) this.cam = { ...this.targetCam };
  }

  flyTo(lon, lat, spanLon = 65, instant = false) {
    const p = projectLonLat(lon, lat);
    const spanWorld = (spanLon / 360) * this.worldW;
    const targetZoom = Math.max(
      this.minZoom,
      Math.min(this.maxZoom, (this.width * 0.85) / Math.max(8, spanWorld))
    );
    this.targetCam.cx = p.x;
    this.targetCam.cy = p.y;
    this.targetCam.zoom = targetZoom;
    this.clampCamera(this.targetCam);
    if (instant) this.cam = { ...this.targetCam };
  }

  flyToCountry(id, padFactor = 2.6, instant = false) {
    const f = this.byId.get(id);
    if (!f) return;
    const b = f._mainBbox || f._bbox;
    const bw = Math.max(12, b.maxX - b.minX);
    const bh = Math.max(12, b.maxY - b.minY);
    const safeH = Math.max(160, this.height - 170);
    const zx = this.width / (bw * padFactor);
    const zy = safeH / (bh * padFactor);
    this.targetCam.cx = (b.minX + b.maxX) * 0.5;
    this.targetCam.cy = (b.minY + b.maxY) * 0.5;
    this.targetCam.zoom = Math.max(this.minZoom, Math.min(this.maxZoom * 0.85, Math.min(zx, zy)));
    // Shift slightly downward on screen so top prompt card never covers revealed country
    this.targetCam.cy -= 38 / this.targetCam.zoom;
    this.clampCamera(this.targetCam);
    if (instant) this.cam = { ...this.targetCam };
  }

  flyToIdsBounds(ids, topPad = 140, bottomPad = 165, sidePad = 40, instant = false) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const id of ids) {
      const f = this.byId.get(id);
      if (!f) continue;
      const b = f._mainBbox || f._bbox;
      if (b.minX < minX) minX = b.minX;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxY > maxY) maxY = b.maxY;
    }
    if (!isFinite(minX)) {
      this.resetView(instant);
      return;
    }
    const bw = Math.max(20, maxX - minX);
    const bh = Math.max(20, maxY - minY);
    const availW = Math.max(180, this.width - sidePad * 2);
    const availH = Math.max(150, this.height - topPad - bottomPad);
    const zoom = Math.max(this.minZoom, Math.min(this.maxZoom * 0.75, Math.min(availW / bw, availH / bh)));
    const verticalOffsetPx = (topPad - bottomPad) * 0.5;
    this.targetCam.cx = (minX + maxX) * 0.5;
    this.targetCam.cy = (minY + maxY) * 0.5 - verticalOffsetPx / zoom;
    this.targetCam.zoom = zoom;
    this.clampCamera(this.targetCam);
    if (instant) this.cam = { ...this.targetCam };
  }

  clampCamera(c) {
    c.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, c.zoom));
    const halfW = this.width / (2 * c.zoom);
    const halfH = this.height / (2 * c.zoom);
    if (halfW * 2 >= this.worldW) c.cx = this.worldW * 0.5;
    else c.cx = Math.max(halfW * 0.65, Math.min(this.worldW - halfW * 0.65, c.cx));
    if (halfH * 2 >= this.worldH) c.cy = this.worldH * 0.5;
    else c.cy = Math.max(halfH * 0.55, Math.min(this.worldH - halfH * 0.55, c.cy));
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.cam.cx) * this.cam.zoom + this.width * 0.5,
      y: (wy - this.cam.cy) * this.cam.zoom + this.height * 0.5,
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width * 0.5) / this.cam.zoom + this.cam.cx,
      y: (sy - this.height * 0.5) / this.cam.zoom + this.cam.cy,
    };
  }

  lonLatToScreen(lon, lat) {
    const w = projectLonLat(lon, lat);
    return this.worldToScreen(w.x, w.y);
  }

  screenToLonLat(sx, sy) {
    const w = this.screenToWorld(sx, sy);
    return unprojectXY(w.x, w.y, this.worldH);
  }

  hitTestPath(path, wx, wy) {
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    const hit = this.ctx.isPointInPath(path, wx, wy);
    this.ctx.restore();
    return hit;
  }

  hitTest(sx, sy) {
    const w = this.screenToWorld(sx, sy);
    // Exact Path2D point-in-polygon check with identity transform (immune to DPR quirks!)
    for (const f of this.hitOrder) {
      if (this.state.hiddenIds.has(f.id)) continue;
      const b = f._bbox;
      if (w.x < b.minX - 2 || w.x > b.maxX + 2 || w.y < b.minY - 2 || w.y > b.maxY + 2) continue;
      if (this.hitTestPath(f._path, w.x, w.y)) {
        return f;
      }
    }
    // Generous touch assist for tiny island nations (<= ~14px radius on screen)
    const tolPx = 15;
    let best = null;
    let bestD = tolPx;
    for (const f of this.hitOrder) {
      if (this.state.hiddenIds.has(f.id) || f.area > 8) continue;
      const s = this.worldToScreen(f._center.x, f._center.y);
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  // === JUICE HELPERS ===
  addRipple(lon, lat, color = '#22c55e', maxRadiusPx = 90) {
    if (this.ripples.length > 24) this.ripples.shift();
    this.ripples.push({ lon, lat, color, maxRadiusPx, age: 0, dur: 0.75 });
  }

  addRadarRing(lon, lat, radiusKm, color = '#f97316') {
    if (this.ripples.length > 24) this.ripples.shift();
    this.ripples.push({ lon, lat, color, radiusKm, isGeo: true, age: 0, dur: 1.8 });
  }

  addBurst(sx, sy, color = '#facc15', count = 18) {
    const palette = [color, '#ffffff', '#fde047', '#38bdf8', '#fb7185'];
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 140) this.particles.shift();
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 3 + Math.random() * 4.5,
        color: palette[i % palette.length],
        life: 0,
        dur: 0.55 + Math.random() * 0.35,
      });
    }
  }

  addFloat(sx, sy, text, color = '#16a34a') {
    if (this.floats.length > 18) this.floats.shift();
    this.floats.push({ x: sx, y: sy, text, color, life: 0, dur: 1.05 });
  }

  addPin(lon, lat, icon = '📍', color = '#ef4444') {
    this.pins.push({ lon, lat, icon, color, age: 0 });
  }

  clearPins() {
    this.pins = [];
  }

  setLines(lines) {
    this.lines = lines || [];
  }

  triggerShake(power = 7) {
    this.shake = Math.max(this.shake, power);
  }

  clearVisualState() {
    this.state.hoveredId = null;
    this.state.fillOverrides = {};
    this.state.strokeOverrides = {};
    this.state.pulseIds = new Set();
    this.state.dimIds = null;
    this.state.hiddenIds = new Set();
    this.state.ghostIds = new Set();
    this.state.labelIds = new Set();
    this.state.hideBorders = false;
    this.pins = [];
    this.lines = [];
    this.ripples = [];
  }

  // === EVENTS ===
  _getPos(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this._paused) return;
      this.canvas.setPointerCapture(e.pointerId);
      const pos = this._getPos(e);
      this._pointers.set(e.pointerId, pos);

      if (this.onPointerDownCustom && this._pointers.size === 1) {
        const consumed = this.onPointerDownCustom(pos.x, pos.y, e);
        if (consumed) {
          this._dragging = false;
          return;
        }
      }

      if (this._pointers.size === 1) {
        this._dragging = true;
        this._dragMoved = false;
        this._lastPtr = pos;
      } else if (this._pointers.size === 2) {
        const pts = [...this._pointers.values()];
        this._lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this._paused) return;
      const pos = this._getPos(e);
      this._pointers.set(e.pointerId, pos);

      if (this.onPointerMoveCustom && this.onPointerMoveCustom(pos.x, pos.y, e)) {
        return;
      }

      if (this._pointers.size === 2) {
        const pts = [...this._pointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this._lastPinchDist) {
          const factor = dist / this._lastPinchDist;
          const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
          this._zoomAt(mid.x, mid.y, factor);
        }
        this._lastPinchDist = dist;
        this._dragMoved = true;
        return;
      }

      if (this._dragging && this._lastPtr) {
        const dx = pos.x - this._lastPtr.x;
        const dy = pos.y - this._lastPtr.y;
        if (Math.hypot(dx, dy) > 2.5) this._dragMoved = true;
        this.targetCam.cx -= dx / this.cam.zoom;
        this.targetCam.cy -= dy / this.cam.zoom;
        this.cam.cx = this.targetCam.cx;
        this.cam.cy = this.targetCam.cy;
        this.clampCamera(this.targetCam);
        this.clampCamera(this.cam);
        this._lastPtr = pos;
      } else if (this.state.interactive) {
        const hit = this.hitTest(pos.x, pos.y);
        const newId = hit ? hit.id : null;
        if (newId !== this.state.hoveredId) {
          this.state.hoveredId = newId;
          this.canvas.style.cursor = newId ? 'pointer' : 'grab';
          this.onCountryHover?.(hit);
        }
      }
    });

    const endPtr = (e) => {
      if (this._paused) return;
      const pos = this._getPos(e);
      if (this.onPointerUpCustom) this.onPointerUpCustom(pos.x, pos.y, e);
      this._pointers.delete(e.pointerId);
      if (this._pointers.size < 2) this._lastPinchDist = null;
      if (this._dragging && !this._dragMoved && this._pointers.size === 0 && this.state.interactive) {
        const hit = this.hitTest(pos.x, pos.y);
        const ll = this.screenToLonLat(pos.x, pos.y);
        this.state.hoveredId = null;
        this.onCountryClick?.({ feature: hit, sx: pos.x, sy: pos.y, lon: ll.lon, lat: ll.lat });
      }
      if (this._pointers.size === 0) this._dragging = false;
    };
    this.canvas.addEventListener('pointerup', endPtr);
    this.canvas.addEventListener('pointercancel', endPtr);
    window.addEventListener('blur', () => {
      this._pointers.clear();
      this._dragging = false;
      this._lastPinchDist = null;
      this.onPointerUpCustom?.(-9999, -9999, null);
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (this._paused) return;
      e.preventDefault();
      const pos = this._getPos(e);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      this._zoomAt(pos.x, pos.y, factor);
    }, { passive: false });

    window.addEventListener('resize', () => this.resize());
  }

  _zoomAt(sx, sy, factor) {
    const before = this.screenToWorld(sx, sy);
    this.targetCam.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.targetCam.zoom * factor));
    // Re-anchor smoothly around cursor
    this.targetCam.cx = before.x - (sx - this.width * 0.5) / this.targetCam.zoom;
    this.targetCam.cy = before.y - (sy - this.height * 0.5) / this.targetCam.zoom;
    this.clampCamera(this.targetCam);
  }

  zoomButton(factor) {
    this._zoomAt(this.width * 0.5, this.height * 0.5, factor);
  }

  // === FRAME UPDATE & RENDER ===
  updateAndRender(dt, timeSec) {
    if (!this.theme) return;
    const t = this.theme;
    const ctx = this.ctx;

    // Smooth camera interpolation
    if (!this._paused) {
      const k = 1 - Math.exp(-dt * 9.5);
      this.cam.cx += (this.targetCam.cx - this.cam.cx) * k;
      this.cam.cy += (this.targetCam.cy - this.cam.cy) * k;
      this.cam.zoom += (this.targetCam.zoom - this.cam.zoom) * k;
      this.shake = Math.max(0, this.shake - dt * 28);
    }

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Studio-lit Ocean Gradient + Soft Radial Spotlight
    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, t.ocean[0]);
    grad.addColorStop(1, t.ocean[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    const spot = ctx.createRadialGradient(
      this.width * 0.5, this.height * 0.44, this.height * 0.05,
      this.width * 0.5, this.height * 0.48, Math.max(this.width, this.height) * 0.72
    );
    const isDarkTheme = t.id === 'arcade' || t.id === 'neon';
    spot.addColorStop(0, isDarkTheme ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.22)');
    spot.addColorStop(1, isDarkTheme ? 'rgba(0,0,0,0.34)' : 'rgba(15,41,71,0.18)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, this.width, this.height);

    // Apply shake offset
    const sxOff = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const syOff = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;

    // World transform
    ctx.save();
    ctx.translate(this.width * 0.5 + sxOff, this.height * 0.5 + syOff);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.cx, -this.cam.cy);

    // 2. Subtle cartographic graticule lines
    ctx.strokeStyle = t.graticule;
    ctx.lineWidth = 0.9 / this.cam.zoom;
    ctx.beginPath();
    for (let lon = -150; lon <= 150; lon += 30) {
      const p1 = projectLonLat(lon, MIN_LAT);
      const p2 = projectLonLat(lon, MAX_LAT);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    for (let lat = -40; lat <= 70; lat += 20) {
      const p1 = projectLonLat(-180, lat);
      const p2 = projectLonLat(180, lat);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
    }
    ctx.stroke();

    // 2b. Coastal bathymetry halo + subtle continental shelf shadow (premium Atlas depth!)
    const strokeW = Math.max(0.45, Math.min(1.6, 0.9 / Math.pow(this.cam.zoom, 0.65)));
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = isDarkTheme ? 'rgba(56,189,248,0.14)' : 'rgba(255,255,255,0.34)';
    ctx.lineWidth = strokeW * 6.5;
    for (const f of this.renderOrder) {
      if (this.state.hiddenIds.has(f.id)) continue;
      ctx.stroke(f._path);
    }
    ctx.translate(0, 1.3 / this.cam.zoom);
    ctx.fillStyle = isDarkTheme ? 'rgba(0,0,0,0.32)' : 'rgba(15,41,71,0.14)';
    for (const f of this.renderOrder) {
      if (this.state.hiddenIds.has(f.id)) continue;
      ctx.fill(f._path);
    }
    ctx.restore();

    // 3. Draw countries (IND is last in renderOrder for razor-sharp official border!)
    const pulseWave = 0.5 + 0.5 * Math.sin(timeSec * 6.5);

    for (const f of this.renderOrder) {
      if (this.state.hiddenIds.has(f.id)) {
        if (this.state.ghostIds.has(f.id)) {
          ctx.save();
          ctx.fillStyle = 'rgba(15,23,42,0.14)';
          ctx.strokeStyle = t.accent;
          ctx.lineWidth = strokeW * 1.4;
          ctx.setLineDash([4 / this.cam.zoom, 4 / this.cam.zoom]);
          ctx.fill(f._path);
          ctx.stroke(f._path);
          ctx.restore();
        }
        continue;
      }

      const ov = this.state.fillOverrides[f.id];
      const isHover = f.id === this.state.hoveredId && this.state.interactive;
      const isPulse = this.state.pulseIds.has(f.id);
      const isDim = this.state.dimIds && !this.state.dimIds.has(f.id) && !ov && !isPulse;

      let fill = ov || (this.state.colorfulMode ? t.palette[f._colorIdx] : t.land);
      if (isHover && !ov) fill = t.hover;
      ctx.globalAlpha = isDim ? 0.36 : 1.0;

      ctx.fillStyle = fill;
      ctx.fill(f._path);

      if (isPulse) {
        ctx.fillStyle = `rgba(255,255,255,${0.18 + pulseWave * 0.25})`;
        ctx.fill(f._path);
      }

      if (!this.state.hideBorders || ov || isHover || isPulse) {
        ctx.strokeStyle = this.state.strokeOverrides[f.id] || (isHover ? '#0f172a' : t.stroke);
        ctx.lineWidth = (isHover || isPulse || this.state.strokeOverrides[f.id]) ? strokeW * 2.1 : strokeW;
        ctx.lineJoin = 'round';
        ctx.stroke(f._path);
      }
      ctx.globalAlpha = 1.0;
    }

    // 4. Connection lines (used in Border Link & Pin Drop miss arrow)
    for (const ln of this.lines) {
      const a = projectLonLat(ln.fromLon, ln.fromLat);
      const b = projectLonLat(ln.toLon, ln.toLat);
      ctx.save();
      ctx.strokeStyle = ln.color || '#f97316';
      ctx.lineWidth = 3 / this.cam.zoom;
      ctx.setLineDash(ln.dashed ? [7 / this.cam.zoom, 5 / this.cam.zoom] : []);
      ctx.beginPath();
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * 0.16;
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // exit world transform

    // 5. Screen-space country labels (Outfit typography!)
    if (this.state.labelIds.size > 0) {
      ctx.save();
      ctx.font = '700 12px "Outfit", system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const id of this.state.labelIds) {
        const f = this.byId.get(id);
        if (!f || this.state.hiddenIds.has(id)) continue;
        const s = this.worldToScreen(f._center.x, f._center.y);
        if (s.x < -60 || s.x > this.width + 60 || s.y < -30 || s.y > this.height + 30) continue;
        const label = f.name;
        const tw = ctx.measureText(label).width + 16;
        ctx.fillStyle = 'rgba(11,22,42,0.88)';
        roundRect(ctx, s.x - tw / 2, s.y - 11, tw, 22, 11);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, s.x, s.y + 0.5);
      }
      ctx.restore();
    }

    // 5b. Subtle collector's Compass Rose watermark (bottom-left corner)
    this._drawCompassWatermark(ctx, isDarkTheme);

    // 6. Custom overlay (Border Snap draggable jigsaw pieces!)
    if (this.overlayDraw) {
      this.overlayDraw(ctx, this);
    }

    // 7. Expanding pulse & radar ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      if (!this._paused) rp.age += dt;
      if (rp.age >= rp.dur) {
        this.ripples.splice(i, 1);
        continue;
      }
      const p = rp.age / rp.dur;
      const s = this.lonLatToScreen(rp.lon, rp.lat);
      const r = rp.isGeo
        ? Math.max(24, (rp.radiusKm / 40075) * this.worldW * this.cam.zoom) * (0.4 + 0.6 * p)
        : rp.maxRadiusPx * (0.2 + 0.8 * p);
      ctx.save();
      ctx.globalAlpha = (1 - p) * (rp.isGeo ? 0.65 : 0.85);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = rp.isGeo ? 3 : 4 * (1 - p);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Placed pins
    for (const pin of this.pins) {
      if (!this._paused) pin.age += dt;
      const bounce = pin.age < 0.3 ? Math.sin((pin.age / 0.3) * Math.PI) * 18 : 0;
      const s = this.lonLatToScreen(pin.lon, pin.lat);
      ctx.save();
      ctx.font = '24px system-ui, Apple Color Emoji, Segoe UI Emoji';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 6;
      ctx.fillText(pin.icon, s.x, s.y - bounce + 4);
      ctx.restore();
    }

    // 9. Particles (confetti bursts!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      if (!this._paused) {
        pt.life += dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 320 * dt;
      }
      if (pt.life >= pt.dur) {
        this.particles.splice(i, 1);
        continue;
      }
      const a = 1 - pt.life / pt.dur;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.5 + 0.5 * a), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 10. Floating score popups
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const fl = this.floats[i];
      if (!this._paused) {
        fl.life += dt;
        fl.y -= 42 * dt;
      }
      if (fl.life >= fl.dur) {
        this.floats.splice(i, 1);
        continue;
      }
      const a = 1 - Math.pow(fl.life / fl.dur, 1.8);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = '800 20px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15,23,42,0.85)';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawCompassWatermark(ctx, isDark) {
    if (this.width < 520) return;
    const cx = 44;
    const cy = this.height - 46;
    const r = 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = isDark ? 0.28 : 0.24;
    const col = isDark ? '#e0f2fe' : '#0f2947';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
    ctx.stroke();
    // 4-point star needle
    ctx.beginPath();
    ctx.moveTo(0, -r + 5);
    ctx.lineTo(4, -4);
    ctx.lineTo(r - 5, 0);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, r - 5);
    ctx.lineTo(-4, 4);
    ctx.lineTo(-r + 5, 0);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.font = '800 8px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('N', 0, -r - 3);
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
