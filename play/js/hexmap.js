// A 50 x 50 pointy-top hex board drawn on a canvas, with pan, zoom, draggable tokens
// and a measuring tool. Coordinates are "odd-r" offset: x = column, y = row, and odd
// rows sit half a hex to the right.

export const COLS = 50, ROWS = 50;
const R = 40;                       // hex radius in world units
const SQ3 = Math.sqrt(3);
const HW = SQ3 * R;                 // hex width
export const WORLD_W = HW * (COLS + 0.5);
export const WORLD_H = 1.5 * R * (ROWS - 1) + 2 * R;
export const FEET_PER_HEX = 5;

export function hexCenter(x, y) {
  return { px: HW * (x + 0.5 * (y & 1)) + HW / 2, py: 1.5 * R * y + R };
}
export function hexAt(px, py) {
  const lx = px - HW / 2, ly = py - R;
  let q = (SQ3 / 3 * lx - ly / 3) / R, r = (2 / 3 * ly) / R, s = -q - r;
  let rq = Math.round(q), rr = Math.round(r), rs = Math.round(s);
  const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  return { x: rq + (rr - (rr & 1)) / 2, y: rr };
}
export function inBounds(h) { return h.x >= 0 && h.x < COLS && h.y >= 0 && h.y < ROWS; }
export function clampHex(h) { return { x: Math.max(0, Math.min(COLS - 1, h.x)), y: Math.max(0, Math.min(ROWS - 1, h.y)) }; }
export function hexDistance(a, b) {
  const aq = a.x - (a.y - (a.y & 1)) / 2, bq = b.x - (b.y - (b.y & 1)) / 2;
  const dq = aq - bq, dr = a.y - b.y;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

const KIND_RING = { character: '#e3b858', monster: '#d9534a', npc: '#6fa8dc' };

export class HexMap {
  constructor(canvas, opts) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts;               // { canMove(token), onMove(token, x, y), onSelect(token|null), onMeasure(text|null) }
    this.tokens = new Map();
    this.images = new Map();
    this.bg = null;
    this.tool = 'move';
    this.sel = null;
    this.view = { s: 0.3, ox: 0, oy: 0 };
    this.ptrs = new Map();
    this.drag = null;
    this.measure = null;
    this.gridPath = this.buildGrid();
    this.fitted = false;

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas);
    canvas.addEventListener('pointerdown', e => this.down(e));
    canvas.addEventListener('pointermove', e => this.move(e));
    canvas.addEventListener('pointerup', e => this.up(e));
    canvas.addEventListener('pointercancel', e => this.up(e, true));
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  buildGrid() {
    const p = new Path2D();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const { px, py } = hexCenter(x, y);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 180 * (60 * i - 30);
        const cx = px + R * Math.cos(a), cy = py + R * Math.sin(a);
        i ? p.lineTo(cx, cy) : p.moveTo(cx, cy);
      }
      p.closePath();
    }
    return p;
  }

  // ---------- data in ----------
  img(url) {
    if (!url) return null;
    let im = this.images.get(url);
    if (!im) {
      im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => this.draw();
      im.src = url;
      this.images.set(url, im);
    }
    return im.complete && im.naturalWidth ? im : null;
  }
  setBackground(url) { this.bgUrl = url || null; this.draw(); }
  setTokens(list) { this.tokens = new Map(list.map(t => [t.id, t])); this.draw(); }
  upsertToken(t) { if (this.drag && this.drag.t.id === t.id) this.drag.t = t; this.tokens.set(t.id, t); if (this.sel && this.sel.id === t.id) this.sel = t; this.draw(); }
  removeToken(id) { this.tokens.delete(id); if (this.sel && this.sel.id === id) this.select(null); this.draw(); }
  setTool(t) { this.tool = t; this.measure = null; this.opts.onMeasure(null); this.cv.style.cursor = t === 'measure' ? 'crosshair' : 'grab'; this.draw(); }
  select(t) { this.sel = t; this.opts.onSelect(t); this.draw(); }

  // ---------- view ----------
  resize() {
    const r = this.cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d);
    this.dpr = d;
    if (!this.fitted && r.width > 0) { this.home(); this.fitted = true; } else this.draw();
  }
  // Opening view: close enough to see tokens, centred on them; the whole board if empty.
  home() {
    const ts = [...this.tokens.values()];
    if (!ts.length) return this.fit();
    let sx = 0, sy = 0;
    for (const t of ts) { const c = hexCenter(t.x, t.y); sx += c.px; sy += c.py; }
    const s = Math.max(0.35, Math.min(0.8, Math.min(this.w, this.h) / 900));
    this.view = { s, ox: this.w / 2 - (sx / ts.length) * s, oy: this.h / 2 - (sy / ts.length) * s };
    this.draw();
  }
  fit() {
    const s = Math.min(this.w / WORLD_W, this.h / WORLD_H) * 0.96;
    this.view = { s, ox: (this.w - WORLD_W * s) / 2, oy: (this.h - WORLD_H * s) / 2 };
    this.draw();
  }
  zoomAt(sx, sy, f) {
    const v = this.view, ns = Math.max(0.08, Math.min(3, v.s * f));
    const wx = (sx - v.ox) / v.s, wy = (sy - v.oy) / v.s;
    this.view = { s: ns, ox: sx - wx * ns, oy: sy - wy * ns };
    this.draw();
  }
  zoomBy(f) { this.zoomAt(this.w / 2, this.h / 2, f); }
  centerOn(x, y) {
    const { px, py } = hexCenter(x, y), v = this.view;
    if (v.s < 0.6) v.s = 0.6;
    this.view = { s: v.s, ox: this.w / 2 - px * v.s, oy: this.h / 2 - py * v.s };
    this.draw();
  }
  viewCenterHex() { return clampHex(hexAt((this.w / 2 - this.view.ox) / this.view.s, (this.h / 2 - this.view.oy) / this.view.s)); }
  toWorld(e) { const r = this.cv.getBoundingClientRect(); const sx = e.clientX - r.left, sy = e.clientY - r.top; return { sx, sy, wx: (sx - this.view.ox) / this.view.s, wy: (sy - this.view.oy) / this.view.s }; }
  tokenAt(wx, wy) {
    let hit = null;
    for (const t of this.order()) { const c = hexCenter(t.x, t.y); if (Math.hypot(wx - c.px, wy - c.py) < R * 0.86) hit = t; }
    return hit;
  }
  order() { return [...this.tokens.values()].sort((a, b) => (a.kind === 'character') - (b.kind === 'character') || String(a.updated_at || '').localeCompare(String(b.updated_at || ''))); }

  // ---------- pointer input ----------
  down(e) {
    this.cv.setPointerCapture(e.pointerId);
    const p = this.toWorld(e);
    this.ptrs.set(e.pointerId, p);
    if (this.ptrs.size === 2) {            // second finger: switch to pinch zoom
      this.drag = null;
      const [a, b] = [...this.ptrs.values()];
      this.pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), s: this.view.s };
      return;
    }
    if (this.tool === 'measure' && e.button !== 1) {
      const h = hexAt(p.wx, p.wy);
      if (inBounds(h)) { this.measure = { a: h, b: h, live: true }; this.reportMeasure(); this.draw(); }
      return;
    }
    const t = e.button === 0 ? this.tokenAt(p.wx, p.wy) : null;
    if (t) {
      this.select(t);
      if (this.opts.canMove(t)) { this.drag = { t, wx: p.wx, wy: p.wy, moved: false }; this.cv.style.cursor = 'grabbing'; }
      else this.drag = { pan: true, sx: p.sx, sy: p.sy, ox: this.view.ox, oy: this.view.oy, moved: false };
    } else {
      this.drag = { pan: true, sx: p.sx, sy: p.sy, ox: this.view.ox, oy: this.view.oy, moved: false, clear: true };
      this.cv.style.cursor = 'grabbing';
    }
  }
  move(e) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.toWorld(e);
    this.ptrs.set(e.pointerId, p);
    if (this.pinch && this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.values()];
      const d = Math.hypot(a.sx - b.sx, a.sy - b.sy);
      this.zoomAt((a.sx + b.sx) / 2, (a.sy + b.sy) / 2, (this.pinch.s * d / this.pinch.d) / this.view.s);
      return;
    }
    if (this.measure && this.measure.live) {
      const h = clampHex(hexAt(p.wx, p.wy));
      if (h.x !== this.measure.b.x || h.y !== this.measure.b.y) { this.measure.b = h; this.reportMeasure(); this.draw(); }
      return;
    }
    const d = this.drag; if (!d) return;
    if (d.pan) {
      if (Math.abs(p.sx - d.sx) + Math.abs(p.sy - d.sy) > 3) d.moved = true;
      this.view.ox = d.ox + (p.sx - d.sx); this.view.oy = d.oy + (p.sy - d.sy);
    } else { d.wx = p.wx; d.wy = p.wy; d.moved = true; }
    this.draw();
  }
  up(e, cancel) {
    this.ptrs.delete(e.pointerId);
    if (this.ptrs.size < 2) this.pinch = null;
    if (this.measure && this.measure.live) { this.measure.live = false; this.draw(); return; }
    const d = this.drag; this.drag = null;
    this.cv.style.cursor = this.tool === 'measure' ? 'crosshair' : 'grab';
    if (!d) return;
    if (d.pan) { if (!d.moved && d.clear) this.select(null); return; }
    if (cancel || !d.moved) { this.draw(); return; }
    const h = clampHex(hexAt(d.wx, d.wy));
    if (h.x !== d.t.x || h.y !== d.t.y) {
      const moved = { ...d.t, x: h.x, y: h.y };
      this.tokens.set(moved.id, moved); this.sel = moved;
      this.opts.onMove(moved, h.x, h.y);
    }
    this.draw();
  }
  reportMeasure() {
    const m = this.measure; if (!m) return this.opts.onMeasure(null);
    const n = hexDistance(m.a, m.b);
    this.opts.onMeasure(`${n} hex${n === 1 ? '' : 'es'} · ${n * FEET_PER_HEX} ft`);
  }

  // ---------- drawing ----------
  draw() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); });
  }
  paint() {
    const c = this.ctx, v = this.view, d = this.dpr || 1;
    if (!this.w) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#0b1120'; c.fillRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(d * v.s, 0, 0, d * v.s, d * v.ox, d * v.oy);

    // board and background art (scaled to the board's width, top-aligned)
    c.fillStyle = '#17213a'; c.fillRect(0, 0, WORLD_W, WORLD_H);
    const bg = this.img(this.bgUrl);
    if (bg) c.drawImage(bg, 0, 0, WORLD_W, WORLD_W * bg.naturalHeight / bg.naturalWidth);
    c.lineWidth = Math.max(1 / v.s, 1.2);
    c.strokeStyle = bg ? 'rgba(255,255,255,.28)' : 'rgba(160,180,220,.22)';
    c.stroke(this.gridPath);

    // tokens
    for (const t of this.order()) {
      if (this.drag && this.drag.t && this.drag.t.id === t.id && this.drag.moved) continue;
      const { px, py } = hexCenter(t.x, t.y);
      this.paintToken(t, px, py, 1);
    }
    if (this.drag && this.drag.t && this.drag.moved) {
      const h = clampHex(hexAt(this.drag.wx, this.drag.wy)), hc = hexCenter(h.x, h.y);
      this.hexOutline(hc.px, hc.py, 'rgba(227,184,88,.9)', 3);
      this.paintToken(this.drag.t, this.drag.wx, this.drag.wy, 0.85);
    }

    // measuring line
    if (this.measure) {
      const a = hexCenter(this.measure.a.x, this.measure.a.y), b = hexCenter(this.measure.b.x, this.measure.b.y);
      this.hexOutline(a.px, a.py, '#7fd1ff', 3); this.hexOutline(b.px, b.py, '#7fd1ff', 3);
      c.save(); c.strokeStyle = '#7fd1ff'; c.lineWidth = 4 / v.s; c.setLineDash([12 / v.s, 8 / v.s]);
      c.beginPath(); c.moveTo(a.px, a.py); c.lineTo(b.px, b.py); c.stroke(); c.restore();
      const n = hexDistance(this.measure.a, this.measure.b);
      this.label(`${n} hex · ${n * FEET_PER_HEX} ft`, b.px, b.py - R * 1.1, '#7fd1ff', '#06121d');
    }
  }
  hexOutline(px, py, color, w) {
    const c = this.ctx; c.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); const x = px + R * Math.cos(a), y = py + R * Math.sin(a); i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.closePath(); c.strokeStyle = color; c.lineWidth = w / this.view.s; c.stroke();
  }
  paintToken(t, px, py, alpha) {
    const c = this.ctx, r = R * 0.8, im = this.img(t.image_url), ring = KIND_RING[t.kind] || '#e3b858';
    c.save(); c.globalAlpha = alpha;
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 8;
    c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fillStyle = '#2a3552'; c.fill();
    c.shadowBlur = 0;
    if (im) {
      c.save(); c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.clip();
      const k = Math.max(2 * r / im.naturalWidth, 2 * r / im.naturalHeight);
      const w = im.naturalWidth * k, h = im.naturalHeight * k;
      c.drawImage(im, px - w / 2, py - h / 2, w, h); c.restore();
    } else {
      c.fillStyle = '#e9ecf5'; c.font = `600 ${r * 0.9}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText((t.name || '?').trim().charAt(0).toUpperCase() || '?', px, py + 1);
    }
    c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2);
    c.lineWidth = this.sel && this.sel.id === t.id ? 6 : 3.5; c.strokeStyle = this.sel && this.sel.id === t.id ? '#ffffff' : ring; c.stroke();
    if (this.sel && this.sel.id === t.id) { c.beginPath(); c.arc(px, py, r + 5, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = ring; c.stroke(); }
    c.restore();
    if (t.name && this.view.s > 0.22) this.label(t.name, px, py + r + 12, '#f3efe4', 'rgba(10,16,29,.82)');
  }
  label(text, px, py, fg, bgc) {
    const c = this.ctx, s = this.view.s, fs = 13 / s;
    c.save(); c.font = `600 ${fs}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(text).width + 10 / s, h = fs + 6 / s;
    c.fillStyle = bgc; c.beginPath(); c.roundRect(px - w / 2, py - h / 2, w, h, 4 / s); c.fill();
    c.fillStyle = fg; c.fillText(text, px, py + 0.5 / s); c.restore();
  }
}
