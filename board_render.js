/* MB-102 board rendering: static graphics are built once as <g id="mb102"> in <defs> and <use>d per board. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, el = UI.el, txt = UI.txt;
  const P = G.PITCH, W = G.BOARD_W, H = G.BOARD_H;
  const BR = UI.BoardRender = {};

  function grad(defs, id, x2, y2, stops) {
    const g = el('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, defs);
    stops.forEach(s => el('stop', { offset: s[0], 'stop-color': s[1] }, g));
  }

  BR.buildDefs = function (defs) {
    grad(defs, 'bbBody', 0, 1, [[0, '#f4f1e6'], [0.5, '#ebe7d9'], [1, '#d9d4c2']]);
    grad(defs, 'bbGroove', 0, 1, [[0, '#6f6b5d'], [0.35, '#9d9886'], [1, '#c4bfab']]);
    const g = el('g', { id: 'mb102' }, defs);
    // shadow
    el('rect', { x: 1.4, y: 2.2, width: W, height: H, rx: 2.2, fill: 'rgba(0,0,0,.20)' }, g);
    el('rect', { x: 0.7, y: 1.1, width: W, height: H, rx: 2.0, fill: 'rgba(0,0,0,.22)' }, g);
    // body + bevel
    el('rect', { x: 0, y: 0, width: W, height: H, rx: 1.8, fill: 'url(#bbBody)', stroke: '#b9b39d', 'stroke-width': 0.3 }, g);
    el('path', { d: 'M1.8 0.35H' + (W - 1.8) + ' M0.35 1.8V' + (H - 1.8), stroke: 'rgba(255,255,255,.85)', 'stroke-width': 0.5, fill: 'none', 'stroke-linecap': 'round' }, g);
    el('path', { d: 'M1.8 ' + (H - 0.35) + 'H' + (W - 1.8) + ' M' + (W - 0.35) + ' 1.8V' + (H - 1.8), stroke: 'rgba(120,110,80,.55)', 'stroke-width': 0.5, fill: 'none', 'stroke-linecap': 'round' }, g);
    // central channel groove
    const gy = G.Y0 + 8.5 * P;
    el('rect', { x: 1.2, y: gy - 1.35, width: W - 2.4, height: 2.7, rx: 0.5, fill: 'url(#bbGroove)', stroke: '#8d8977', 'stroke-width': 0.2 }, g);
    el('rect', { x: 1.8, y: gy - 0.55, width: W - 3.6, height: 1.1, fill: '#5d5a4e', opacity: 0.8 }, g);
    // rail colour lines (per group of 5)
    const lines = { TP: ['#d8362e', -1.75], TN: ['#2f67d0', 1.75], BP: ['#d8362e', -1.75], BN: ['#2f67d0', 1.75] };
    for (const r of G.RAILS) {
      const y = G.Y0 + G.ROW_PY[r] * P + lines[r][1];
      let d = '';
      for (let gI = 0; gI < 10; gI++) {
        const x1 = G.X0 + (2 + 6 * gI) * P - 1.1, x2 = G.X0 + (2 + 6 * gI + 4) * P + 1.1;
        d += 'M' + x1.toFixed(2) + ' ' + y.toFixed(2) + 'H' + x2.toFixed(2);
      }
      el('path', { d, stroke: lines[r][0], 'stroke-width': 0.38, fill: 'none', 'stroke-linecap': 'round' }, g);
      const pol = G.RAIL_INFO[r].polarity === '+' ? '+' : '\u2212', col = lines[r][0], yy = G.Y0 + G.ROW_PY[r] * P + 0.55;
      txt(g, pol, G.X0 + 0.55 * P, yy, 2.0, col, { 'font-weight': 700 });
      txt(g, pol, G.X0 + 61.45 * P, yy, 2.0, col, { 'font-weight': 700 });
    }
    // column numbers + row letters
    const numFill = '#8b8672';
    const cols = [1]; for (let c = 5; c <= 60; c += 5) cols.push(c);
    cols.forEach(c => {
      const x = G.X0 + (c - 1) * P;
      txt(g, c, x, G.Y0 + 2.3 * P + 0.6, 1.5, numFill);
      txt(g, c, x, G.Y0 + 14.95 * P + 0.5, 1.5, numFill);
    });
    G.TERM_ROWS.forEach(r => {
      const y = G.Y0 + G.ROW_PY[r] * P + 0.55;
      txt(g, r, 1.35, y, 1.5, numFill); txt(g, r, W - 1.35, y, 1.5, numFill);
    });
    // holes: raised socket frame + dark square cavity (two paths for the whole board)
    let outer = '', inner = '';
    for (const name of G.allHoles()) {
      const p = G.holeXY(name), x = p.x, y = p.y;
      outer += 'M' + (x - 0.8).toFixed(2) + ' ' + (y - 0.8).toFixed(2) + 'h1.6v1.6h-1.6z';
      inner += 'M' + (x - 0.52).toFixed(2) + ' ' + (y - 0.52).toFixed(2) + 'h1.04v1.04h-1.04z';
    }
    el('path', { d: outer, fill: '#bdb8a3' }, g);
    el('path', { d: inner, fill: '#1d1b17' }, g);
  };

  /** Draw all boards into layer. */
  BR.render = function (layer, project, selId) {
    layer.textContent = '';
    for (const b of project.boards) {
      const g = el('g', { class: 'board' + (selId === b.id ? ' sel' : ''), 'data-bid': b.id, transform: 'translate(' + b.x + ' ' + b.y + ')' }, layer);
      el('use', { href: '#mb102' }, g);
      txt(g, b.id + (b.label ? '  \u2022  ' + b.label : ''), 4, 3.0, 2.2, '#5f5a4a', { 'text-anchor': 'start', 'font-weight': 700, 'letter-spacing': '0.04em' });
      txt(g, 'MB-102  830 tie-points', W - 4, 3.0, 1.6, '#8b8672', { 'text-anchor': 'end' });
      if (selId === b.id) el('rect', { x: -0.6, y: -0.6, width: W + 1.2, height: H + 1.2, rx: 2.2, fill: 'none', stroke: '#A65C70', 'stroke-width': 0.7, 'stroke-dasharray': '2 1' }, g);
    }
  };

  BR.boardAt = function (project, wx, wy, margin) {
    margin = margin || 0;
    for (let i = project.boards.length - 1; i >= 0; i--) {
      const b = project.boards[i];
      if (wx >= b.x - margin && wx <= b.x + W + margin && wy >= b.y - margin && wy <= b.y + H + margin) return b;
    }
    return null;
  };
  /** Is this board-local point in the drag/title margin zone? */
  BR.inDragZone = function (lx, ly) { return ly < 3.7 || ly > H - 3.7 || lx < 2.3 || lx > W - 2.3; };

  /** Highlight rect (board local) of the strip that contains hole name. */
  BR.stripRect = function (hole) {
    const s = G.stripOf(hole), h = G.parseHole(hole);
    if (!s) return null;
    if (h.rail) {
      const a = G.holeXY(h.row + 1), b = G.holeXY(h.row + 50);
      return { x: a.x - 1.35, y: a.y - 1.35, w: b.x - a.x + 2.7, h: 2.7 };
    }
    const rows = G.TERM_ROWS.indexOf(h.row) < 5 ? ['a', 'e'] : ['f', 'j'];
    const a = G.holeXY(rows[0] + h.col), b = G.holeXY(rows[1] + h.col);
    return { x: a.x - 1.35, y: a.y - 1.35, w: 2.7, h: b.y - a.y + 2.7 };
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
