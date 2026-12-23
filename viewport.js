/* Pan / zoom viewport. World units are millimetres; k = screen pixels per mm. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const V = UI.Viewport = {
    k: 4, tx: 60, ty: 60, svg: null, world: null, grid: null,
    init(svg, world, gridPattern) {
      this.svg = svg; this.world = world; this.grid = gridPattern; this.apply();
      // A fit requested while the canvas has no size (e.g. its page is hidden) is applied as soon as it gets one.
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (this.pendingFit && this.rect().width >= 10) { const p = this.pendingFit; this.pendingFit = null; this.fit(p.bb, p.margin); } }).observe(svg);
    },
    rect() { return this.svg.getBoundingClientRect(); },
    clientToWorld(cx, cy) { const r = this.rect(); return { x: (cx - r.left - this.tx) / this.k, y: (cy - r.top - this.ty) / this.k }; },
    worldToClient(x, y) { const r = this.rect(); return { x: x * this.k + this.tx + r.left, y: y * this.k + this.ty + r.top }; },
    apply() {
      this.world.setAttribute('transform', 'translate(' + this.tx + ' ' + this.ty + ') scale(' + this.k + ')');
      if (this.grid) this.grid.setAttribute('patternTransform', 'translate(' + this.tx + ' ' + this.ty + ') scale(' + this.k + ')');
      const lod = this.k < 1.6 ? 'lod2' : this.k < 3.2 ? 'lod1' : '';
      if (lod !== this.lod) { this.lod = lod; this.svg.setAttribute('data-lod', lod); }
      UI.bus.emit('view');
    },
    zoomAt(cx, cy, f) {
      const r = this.rect(), sx = cx - r.left, sy = cy - r.top;
      const nk = Math.max(0.25, Math.min(60, this.k * f)); f = nk / this.k;
      this.tx = sx - (sx - this.tx) * f; this.ty = sy - (sy - this.ty) * f; this.k = nk; this.apply();
    },
    zoomCenter(f) { const r = this.rect(); this.zoomAt(r.left + r.width / 2, r.top + r.height / 2, f); },
    panBy(dx, dy) { this.tx += dx; this.ty += dy; this.apply(); },
    fit(bb, margin) {
      const r = this.rect(); margin = margin == null ? 30 : margin;
      if (!bb) return;
      if (r.width < 10) { this.pendingFit = { bb, margin }; return; }
      this.pendingFit = null;
      const w = Math.max(bb.w, 10), h = Math.max(bb.h, 10);
      this.k = Math.max(0.25, Math.min(40, Math.min((r.width - 2 * margin) / w, (r.height - 2 * margin) / h)));
      this.tx = (r.width - w * this.k) / 2 - bb.x * this.k; this.ty = (r.height - h * this.k) / 2 - bb.y * this.k; this.apply();
    },
    centerOn(x, y, minK) {
      const r = this.rect(); if (minK && this.k < minK) this.k = minK;
      this.tx = r.width / 2 - x * this.k; this.ty = r.height / 2 - y * this.k; this.apply();
    },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
