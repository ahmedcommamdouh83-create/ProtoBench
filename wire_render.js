/* Wire geometry + rendering. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, el = UI.el;
  const WR = UI.WireRender = {};

  /** workspace mm position of a wire end ({hole} or {part,pin}) */
  WR.endXY = function (project, end) {
    if (!end) return null;
    if (end.hole) {
      const r = G.parseRef(end.hole); if (!r) return null;
      const b = project.boards.find(b => b.id === r.board); const l = G.holeXY(r.hole);
      return b && l ? { x: b.x + l.x, y: b.y + l.y } : null;
    }
    const p = project.parts.find(p => p.id === end.part);
    return p ? UI.PartRender.pinWorld(project, p, end.pin) : null;
  };
  /** polyline vertices [A, ...points, B] */
  WR.vertices = function (project, w) {
    const a = WR.endXY(project, w.a), b = WR.endXY(project, w.b);
    if (!a || !b) return null;
    return [a].concat(w.points || [], [b]);
  };
  WR.pathD = function (verts, hasBends) {
    if (!verts) return '';
    if (hasBends) return 'M' + verts.map(v => v.x.toFixed(2) + ' ' + v.y.toFixed(2)).join('L');
    const a = verts[0], b = verts[verts.length - 1], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 0.6) return 'M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y;
    let nx = -dy / len, ny = dx / len; if (ny > 0 || (Math.abs(ny) < 1e-6 && nx < 0)) { nx = -nx; ny = -ny; }
    const sag = Math.min(0.16 * len + 0.25, 20) * 2 * 0.5 * 1.0;
    const cx = (a.x + b.x) / 2 + nx * sag * 1.0, cy = (a.y + b.y) / 2 + ny * sag * 1.0;
    return 'M' + a.x.toFixed(2) + ' ' + a.y.toFixed(2) + 'Q' + cx.toFixed(2) + ' ' + cy.toFixed(2) + ' ' + b.x.toFixed(2) + ' ' + b.y.toFixed(2);
  };
  /** sample the displayed curve (for hit-testing / bend insertion) */
  WR.sample = function (verts, hasBends) {
    if (hasBends || verts.length > 2) return verts;
    const a = verts[0], b = verts[1], d = WR.pathD(verts, false), m = /Q([-\d.]+) ([-\d.]+)/.exec(d);
    if (!m) return verts;
    const cx = +m[1], cy = +m[2], out = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16, u = 1 - t; out.push({ x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y }); }
    return out;
  };

  WR.render = function (layer, project, selId) {
    layer.textContent = '';
    for (const w of project.wires) {
      const verts = WR.vertices(project, w); if (!verts) continue;
      const bends = (w.points || []).length > 0, d = WR.pathD(verts, bends);
      const col = UI.WIRE_COLORS[w.color] || '#888';
      const g = el('g', { class: 'wire' + (selId === w.id ? ' sel' : ''), 'data-wid': w.id }, layer);
      el('title', null, g).textContent = w.id + ' (' + w.color + ')';
      el('path', { d, class: 'wire-hit', fill: 'none', stroke: 'none', 'pointer-events': 'stroke', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
      if (selId === w.id) el('path', { d, fill: 'none', stroke: '#C08A99', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.75 }, g);
      el('path', { d, fill: 'none', class: 'ws', stroke: 'rgba(0,0,0,.32)', 'stroke-width': 0.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(0.3 0.45)', 'pointer-events': 'none' }, g);
      el('path', { d, fill: 'none', stroke: col, 'stroke-width': 0.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' }, g);
      if (w.color === 'black') el('path', { class: 'wh', d, fill: 'none', stroke: '#555a62', 'stroke-width': 0.14, 'stroke-linecap': 'round', transform: 'translate(-0.12 -0.15)', 'pointer-events': 'none' }, g);
      else el('path', { class: 'wh', d, fill: 'none', stroke: 'rgba(255,255,255,.42)', 'stroke-width': 0.16, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(-0.13 -0.17)', 'pointer-events': 'none' }, g);
      [verts[0], verts[verts.length - 1]].forEach(p => {
        el('circle', { class: 'wc', cx: p.x, cy: p.y, r: 0.62, fill: col, stroke: 'rgba(0,0,0,.55)', 'stroke-width': 0.14, 'pointer-events': 'none' }, g);
        el('circle', { class: 'wc', cx: p.x, cy: p.y, r: 0.26, fill: '#cfd3da', 'pointer-events': 'none' }, g);
      });
    }
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
