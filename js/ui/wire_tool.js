/* Wire drawing tool: click hole/pin to start, click empty space for bend points, click hole/pin to finish. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, S = UI.S, el = UI.el;
  const WT = UI.WireTool = { active: null };

  function target(w) {
    const op = UI.Interaction.hitOffPin(w);
    if (op) return { end: { part: op.part, pin: op.pin }, xy: { x: op.x, y: op.y }, offboard: true };
    const h = UI.Interaction.hitHole(w);
    if (h) return { end: { hole: h.ref }, xy: UI.WireRender.endXY(S.project, { hole: h.ref }), hit: h };
    return null;
  }
  function suggest(end) {
    if (end.hole) {
      const r = G.parseRef(end.hole), h = r && G.parseHole(r.hole);
      if (h && h.rail) return G.RAIL_INFO[h.row].polarity === '+' ? 'red' : 'black';
    } else if (end.part) {
      const p = S.project.parts.find(x => x.id === end.part), d = p && BB.Parts.defs[p.type], pin = d && d.pins.find(x => x.n === end.pin);
      if (pin && pin.dir === 'pwr') return 'red'; if (pin && pin.dir === 'gnd') return 'black';
    }
    return null;
  }
  function setColor(c) { S.wireColor = c; UI.bus.emit('wirecolor'); }
  function occupied(t) {
    if (t.offboard) return null;
    return UI.Compat.occupancy(S.project).get(t.end.hole) || null;
  }
  function draw(cursor) {
    const L = UI.L.rubber; L.textContent = '';
    const a = WT.active; if (!a) return;
    const pts = [a.xy].concat(a.points, cursor ? [cursor] : []);
    const col = UI.WIRE_COLORS[S.wireColor];
    el('path', { d: 'M' + pts.map(p => p.x.toFixed(2) + ' ' + p.y.toFixed(2)).join('L'), fill: 'none', stroke: col, 'stroke-width': 0.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.85, 'stroke-dasharray': '1.6 0.8' }, L);
    el('circle', { cx: a.xy.x, cy: a.xy.y, r: 1.1, fill: 'none', stroke: '#37e07a', 'stroke-width': 0.35 }, L);
    a.points.forEach(p => el('circle', { cx: p.x, cy: p.y, r: 0.55, fill: col, stroke: '#fff', 'stroke-width': 0.15 }, L));
  }

  WT.move = function (w, hit) {
    if (!WT.active) return;
    let cur = w;
    const t = target(w);
    if (t && !occupied(t)) cur = t.xy;
    draw(cur);
  };
  WT.click = function (w) {
    const t = target(w);
    if (!WT.active) {
      if (!t) return;
      const occ = occupied(t);
      if (occ) { UI.toast('Hole ' + t.end.hole + ' is already occupied by ' + (occ.part ? occ.part + ' pin ' + occ.pin : 'wire ' + occ.wire) + ' \u2014 one lead per hole', 'warn'); return; }
      WT.active = { a: t.end, xy: t.xy, points: [] };
      const sg = suggest(t.end); if (sg && !S.wireColorPicked) setColor(sg);
      draw(t.xy); return;
    }
    if (t) {
      if (JSON.stringify(t.end) === JSON.stringify(WT.active.a)) { UI.toast('Wire end must differ from the start', 'warn'); return; }
      const occ = occupied(t);
      if (occ) { UI.toast('Hole ' + t.end.hole + ' is already occupied \u2014 one lead per hole', 'warn'); return; }
      const a = WT.active, sg = suggest(t.end) || suggest(a.a);
      let color = S.wireColor;
      if (!S.wireColorPicked) { const s1 = suggest(a.a) || suggest(t.end); if (s1) color = s1; }
      void sg;
      const wire = { id: UI.Compat.nextWireId(S.project), a: a.a, b: t.end, color, points: a.points.map(p => ({ x: p.x, y: p.y })) };
      S.project.wires.push(wire);
      WT.active = null; UI.L.rubber.textContent = ''; S.wireColorPicked = false; setColor(color);
      UI.App.commit('Add wire'); UI.App.select({ kind: 'wire', id: wire.id });
      return;
    }
    WT.active.points.push({ x: +w.x.toFixed(2), y: +w.y.toFixed(2) });
    draw(w);
  };
  WT.backspace = function () { if (WT.active && WT.active.points.length) { WT.active.points.pop(); draw(null); } else WT.cancel(); };
  WT.cancel = function () { if (WT.active) { WT.active = null; UI.L.rubber.textContent = ''; } };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
