/* Pointer / keyboard interaction: select, drag, place, rotate, delete, pan/zoom, hole hit-testing, run-mode controls. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, Pt = BB.Parts, S = UI.S, el = UI.el;
  const I = UI.Interaction = {};
  let svg, drag = null, lastDown = { t: 0, x: 0, y: 0 }, space = false, last = { cx: 0, cy: 0 }, hoverKey = '';
  const V = () => UI.Viewport, C = () => UI.Compat;
  const world = e => V().clientToWorld(e.clientX, e.clientY);

  /* ------------------ hit testing (geometry math, no per-hole listeners) ------------------ */
  I.hitHole = function (w, maxDist) {
    const project = S.project; maxDist = maxDist || 1.6;
    for (let i = project.boards.length - 1; i >= 0; i--) {
      const b = project.boards[i], lx = w.x - b.x, ly = w.y - b.y;
      if (lx < -2 || ly < -2 || lx > G.BOARD_W + 2 || ly > G.BOARD_H + 2) continue;
      const nh = G.nearestHole(lx, ly);
      if (nh && nh.dist <= maxDist) return { ref: b.id + '.' + nh.name, board: b, hole: nh.name, dist: nh.dist };
    }
    return null;
  };
  I.hitOffPin = function (w) {
    for (const p of S.project.parts) {
      const d = Pt.defs[p.type]; if (!d.offboard) continue;
      for (const pin of d.pins) {
        const q = UI.PartRender.pinWorld(S.project, p, pin.n);
        if (q && Math.hypot(q.x - w.x, q.y - w.y) <= 3.4) return { part: p.id, pin: pin.n, x: q.x, y: q.y };
      }
    }
    return null;
  };
  I.netNamesOf = function (hit) {
    const key = G.stripOf(hit.hole), out = [];
    for (const l of S.project.labels || []) {
      const r = G.parseRef(l.hole); if (r && r.board === hit.board.id && G.stripOf(r.hole) === key) out.push(l.name);
    }
    return out;
  };
  const vtxt = v => v === 1 ? '1 (HIGH)' : v === 0 ? '0 (LOW)' : v === 'Z' ? 'Z (floating)' : v === 'X' ? 'X (conflict)' : String(v);
  I.holeInfo = function (hit) {
    const strip = G.stripOf(hit.hole);
    let s = hit.ref + ' \u2014 strip ' + hit.board.id + ':' + strip;
    const nets = I.netNamesOf(hit);
    if (nets.length) s += ', net ' + nets.join('/');
    const occ = C().occupancy(S.project).get(hit.ref);
    if (occ) {
      if (occ.part) { const pp = S.project.parts.find(p => p.id === occ.part), pd = Pt.defs[pp.type], pin = pd.pins.find(x => x.n === occ.pin); s += ' [' + occ.part + ' pin ' + occ.pin + (pin ? ' ' + pin.name : '') + ']'; }
      else s += ' [wire ' + occ.wire + ']';
    }
    if (S.sim && S.sim.state !== 'stopped' && S.sim.groupValueAtHole) {
      const gv = S.sim.groupValueAtHole(hit.ref); if (gv) s += ' = ' + vtxt(gv.v);
    }
    return s;
  };

  /* ------------------ hover highlight ------------------ */
  function setHover(hit, w, e) {
    const key = hit ? hit.ref : '';
    S.hover = hit;
    if (key !== hoverKey) {
      hoverKey = key; const L = UI.L.hover; L.textContent = '';
      if (hit) {
        const g = el('g', { transform: 'translate(' + hit.board.x + ' ' + hit.board.y + ')', 'pointer-events': 'none' }, L);
        const r = UI.BoardRender.stripRect(hit.hole);
        if (r) el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: 0.8, fill: 'rgba(40,190,255,.22)', stroke: 'rgba(40,190,255,.85)', 'stroke-width': 0.22 }, g);
        const p = G.holeXY(hit.hole);
        el('rect', { x: p.x - 0.95, y: p.y - 0.95, width: 1.9, height: 1.9, fill: 'none', stroke: '#fff', 'stroke-width': 0.28 }, g);
      }
    }
    UI.bus.emit('hover', { hit, w });
    const tip = document.getElementById('probe-tip');
    if (tip) {
      if (hit && S.tool === 'probe' && S.sim && S.sim.state !== 'stopped' && e) {
        const gv = S.sim.groupValueAtHole(hit.ref); const nets = I.netNamesOf(hit);
        tip.textContent = hit.ref + (nets.length ? '  (' + nets.join('/') + ')' : '') + '  \u2192  ' + (gv ? vtxt(gv.v) : '?');
        tip.className = 'show v' + (gv ? gv.v : 'x'); tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
      } else tip.className = '';
    }
  }

  /* ------------------ ghosts / placement ------------------ */
  function clearGhost() { UI.L.ghost.textContent = ''; I.ghost = null; }
  function showGhost(partLike, ok) {
    const L = UI.L.ghost; L.textContent = '';
    const r = UI.PartRender.create(S.project, partLike); if (!r) return;
    r.g.setAttribute('opacity', 0.82); r.g.setAttribute('pointer-events', 'none'); L.appendChild(r.g);
    r.update(null);
    const def = Pt.defs[partLike.type];
    for (const pin of def.pins) {
      const q = UI.PartRender.pinWorld(S.project, partLike, pin.n); if (!q) continue;
      el('circle', { cx: q.x, cy: q.y, r: 1.15, fill: 'none', stroke: ok ? '#37e07a' : '#ff4b4b', 'stroke-width': 0.35 }, L);
    }
    if (partLike._origin || def.offboard) { /* nothing extra */ }
    I.ghost = { partLike, ok };
  }
  /** Compute snapped partLike for desired pin-1 world position. */
  I.snapPart = function (base, target, exclId) {
    const def = Pt.defs[base.type], project = S.project;
    const pl = { id: base.id, type: base.type, rot: base.rot || 0, props: base.props, label: base.label };
    if (def.offboard) { pl.x = Math.round(target.x); pl.y = Math.round(target.y); return { partLike: pl, ok: true, errors: [] }; }
    const b = UI.BoardRender.boardAt(project, target.x, target.y, 6);
    if (b) {
      const nh = G.nearestHole(target.x - b.x, target.y - b.y);
      if (nh && nh.dist <= 3.6) {
        const h = G.parseHole(nh.name);
        Object.assign(pl, { board: b.id, px: h.px, py: h.py });
        const v = C().validate(project, pl, exclId);
        return { partLike: pl, ok: v.ok, errors: v.errors };
      }
    }
    pl.board = '__free'; pl._origin = { x: target.x, y: target.y };
    return { partLike: pl, ok: false, errors: ['not over a breadboard hole'] };
  };
  function newPartFromType(type, rot, extra) {
    const d = Pt.defs[type], props = Object.assign(C().deepCopy(d.props || {}), C().deepCopy(extra || {}));
    if (d.spanProp && props.span == null) props.span = 3;
    return { id: C().nextId(S.project, type), type, rot: rot || 0, props, label: '' };
  }
  function updatePlaceGhost(w) {
    const pl = S.placing; if (!pl) return;
    if (!pl.base) pl.base = newPartFromType(pl.type, pl.rot, pl.props);
    pl.base.rot = pl.rot;
    const r = I.snapPart(pl.base, w, null);
    showGhost(r.partLike, r.ok);
  }
  I.startPlacing = function (type, armed, props) {
    if (UI.isLocked()) { UI.toast('Stop the simulation to edit the circuit', 'warn'); return; }
    I.cancelModes(); S.placing = { type, rot: 0, armed: !!armed, props: props || null };
    UI.bus.emit('placing');
  };
  I.cancelModes = function () {
    if (S.placing) { S.placing = null; clearGhost(); UI.bus.emit('placing'); }
    if (UI.WireTool) UI.WireTool.cancel();
  };
  function commitPlace() {
    const g = I.ghost; if (!g) return false;
    if (!g.ok) { UI.toast('Cannot place here: ' + (I.lastErr || 'invalid position'), 'warn'); return false; }
    const pl = g.partLike, part = { id: pl.id, type: pl.type, rot: pl.rot, props: pl.props, label: pl.label || '' };
    if (pl.board) { part.board = pl.board; part.px = pl.px; part.py = pl.py; } else { part.x = pl.x; part.y = pl.y; }
    S.project.parts.push(part);
    UI.App.commit('Place ' + part.id); UI.App.select({ kind: 'part', id: part.id });
    return true;
  }
  /** Library drag support (called by the library panel). */
  I.beginLibDrag = function (type, e, props) {
    if (UI.isLocked()) { UI.toast('Stop the simulation to edit the circuit', 'warn'); return; }
    const sx = e.clientX, sy = e.clientY; let moved = false;
    I.cancelModes(); S.placing = { type, rot: 0, armed: false, props: props || null };
    const overSvg = ev => { const r = svg.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
    const mv = ev => {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 5) moved = true;
      if (moved && overSvg(ev)) { last = { cx: ev.clientX, cy: ev.clientY }; updatePlaceGhost(V().clientToWorld(ev.clientX, ev.clientY)); } else if (moved) clearGhost();
    };
    const up = ev => {
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
      if (!moved) { S.placing.armed = true; UI.bus.emit('placing'); UI.toast('Click on a breadboard to place ' + type + ' (R rotates, Esc cancels)', 'info'); return; }
      if (overSvg(ev) && I.ghost && I.ghost.ok) { commitPlace(); } else if (overSvg(ev) && I.ghost) UI.toast('Cannot place here', 'warn');
      S.placing = null; clearGhost(); UI.bus.emit('placing');
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
  };

  /* ------------------ editing commands ------------------ */
  I.deleteSelection = function () {
    const sel = S.selection; if (!sel) return;
    if (UI.isLocked()) { UI.toast('Editing is locked while simulating', 'warn'); return; }
    const p = S.project;
    if (sel.kind === 'part') {
      p.parts = p.parts.filter(x => x.id !== sel.id);
      p.wires = p.wires.filter(w => !((w.a && w.a.part === sel.id) || (w.b && w.b.part === sel.id)));
      UI.App.select(null); UI.App.commit('Delete ' + sel.id);
    } else if (sel.kind === 'wire') {
      p.wires = p.wires.filter(w => w.id !== sel.id); UI.App.select(null); UI.App.commit('Delete wire');
    } else if (sel.kind === 'board') I.removeBoard(sel.id);
  };
  I.removeBoard = function (id) {
    if (UI.isLocked()) return;
    const p = S.project;
    const nParts = p.parts.filter(x => x.board === id).length, nWires = p.wires.filter(w => (w.a.hole || '').startsWith(id + '.') || (w.b.hole || '').startsWith(id + '.')).length;
    const doIt = () => { BB.ProjectOps.removeBoard(p, id); UI.App.select(null); UI.App.commit('Remove board ' + id); UI.toast('Removed breadboard ' + id, 'ok'); };
    if (!nParts && !nWires) { doIt(); return; }
    UI.modal({ title: 'Remove breadboard ' + id + '?', body: 'This also removes the ' + nParts + ' part(s) inserted in it and ' + nWires + ' wire(s) connected to it. You can undo with Ctrl+Z.',
      buttons: [{ label: 'Cancel' }, { label: 'Remove board', cls: 'danger', onClick: doIt }] });
  };
  I.rotateSelection = function () {
    if (S.placing) { S.placing.rot = (S.placing.rot + 90) % 360; if (S.placing.base) S.placing.base.rot = S.placing.rot; updatePlaceGhost(V().clientToWorld(last.cx, last.cy)); return; }
    if (drag && drag.type === 'part' && drag.moved) { drag.rot = (drag.rot + 90) % 360; moveGhostForDrag(); return; }
    const sel = S.selection; if (!sel || sel.kind !== 'part') return;
    if (UI.isLocked()) { UI.toast('Editing is locked while simulating', 'warn'); return; }
    const part = S.project.parts.find(p => p.id === sel.id); if (!part) return;
    const nr = ((part.rot || 0) + 90) % 360;
    const trial = Object.assign({}, part, { rot: nr });
    const v = C().validate(S.project, trial, part.id);
    if (!v.ok) { UI.toast('Cannot rotate here: ' + v.errors[0], 'warn'); return; }
    part.rot = nr; UI.App.commit('Rotate ' + part.id);
  };
  I.duplicateSelection = function () {
    const sel = S.selection; if (!sel || sel.kind !== 'part') return;
    if (UI.isLocked()) { UI.toast('Editing is locked while simulating', 'warn'); return; }
    const src = S.project.parts.find(p => p.id === sel.id), def = Pt.defs[src.type];
    const np = C().deepCopy(src); np.id = C().nextId(S.project, src.type);
    if (def.offboard) { np.x += 10; np.y += 10; S.project.parts.push(np); UI.App.commit('Duplicate'); UI.App.select({ kind: 'part', id: np.id }); return; }
    for (let r = 1; r < 63; r++) for (const dir of [1, -1]) for (const dy of [0, 1, -1, 2, -2]) {
      np.px = src.px + r * dir; np.py = src.py + dy;
      if (C().validate(S.project, np, '__none').ok) { S.project.parts.push(np); UI.App.commit('Duplicate ' + src.id); UI.App.select({ kind: 'part', id: np.id }); return; }
    }
    UI.toast('No free space to duplicate on this board', 'warn');
  };
  I.insertBend = function (w, pt) {
    const verts = UI.WireRender.vertices(S.project, w); if (!verts) return;
    let idx = 0;
    if ((w.points || []).length) {
      let best = 1e9;
      for (let i = 0; i < verts.length - 1; i++) { const d = distSeg(pt, verts[i], verts[i + 1]); if (d < best) { best = d; idx = i; } }
    }
    w.points = (w.points || []).slice(); w.points.splice(idx, 0, { x: +pt.x.toFixed(2), y: +pt.y.toFixed(2) });
    UI.App.commit('Add bend'); UI.App.select({ kind: 'wire', id: w.id });
  };
  function distSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  /* ------------------ pointer handling ------------------ */
  function partOfTarget(t) { const g = t.closest && t.closest('[data-pid]'); return g ? S.project.parts.find(p => p.id === g.getAttribute('data-pid')) : null; }
  function wireOfTarget(t) { const g = t.closest && t.closest('[data-wid]'); return g ? S.project.wires.find(w => w.id === g.getAttribute('data-wid')) : null; }

  function onDown(e) {
    last = { cx: e.clientX, cy: e.clientY };
    UI.Audio.unlock();
    svg.setPointerCapture(e.pointerId);
    if (e.button === 2) { if (UI.WireTool.active) UI.WireTool.cancel(); else if (S.placing) I.cancelModes(); return; }
    const w = world(e);
    if (e.button === 1 || (e.button === 0 && space)) { drag = { type: 'pan', x: e.clientX, y: e.clientY, moved: true }; svg.classList.add('panning'); e.preventDefault(); return; }
    if (e.button !== 0) return;
    const now = performance.now(), dbl = !UI.isLocked() && S.tool !== 'wire' && (now - lastDown.t < 400 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 5);
    lastDown = { t: dbl ? 0 : now, x: e.clientX, y: e.clientY };
    if (dbl && !S.placing) { onDbl(e); if (!(e.target.closest && e.target.closest('[data-handle]'))) return; }
    if (S.placing && S.placing.armed) { updatePlaceGhost(w); if (commitPlace()) { if (!e.shiftKey) { S.placing = null; clearGhost(); UI.bus.emit('placing'); } else { S.placing.base = null; } } return; }
    if (UI.isLocked()) { runDown(e, w); return; }
    if (S.tool === 'wire') { drag = { type: 'wireclick', x: e.clientX, y: e.clientY, moved: false }; return; }
    const t = e.target;
    const handle = t.closest && t.closest('[data-handle]');
    if (handle) {
      const w2 = S.project.wires.find(x => x.id === handle.getAttribute('data-wid')), kind = handle.getAttribute('data-handle');
      if (dbl && kind === 'bend') { w2.points.splice(+handle.getAttribute('data-i'), 1); UI.App.commit('Remove bend'); return; }
      drag = { type: kind === 'bend' ? 'bend' : 'wend', w: w2, i: +handle.getAttribute('data-i'), end: kind === 'end-a' ? 'a' : 'b', orig: C().deepCopy(w2), moved: false, x: e.clientX, y: e.clientY };
      return;
    }
    const part = partOfTarget(t);
    if (part) {
      UI.App.select({ kind: 'part', id: part.id });
      const o = UI.PartRender.origin(S.project, part), pin1 = Pt.defs[part.type].offboard ? o : UI.PartRender.pinWorld(S.project, part, 1);
      drag = { type: 'part', part, off: { x: w.x - pin1.x, y: w.y - pin1.y }, x: e.clientX, y: e.clientY, moved: false, rot: part.rot || 0 };
      return;
    }
    const wire = wireOfTarget(t);
    if (wire) { UI.App.select({ kind: 'wire', id: wire.id }); return; }
    const b = UI.BoardRender.boardAt(S.project, w.x, w.y, 0);
    if (b && UI.BoardRender.inDragZone(w.x - b.x, w.y - b.y)) {
      UI.App.select({ kind: 'board', id: b.id });
      drag = { type: 'board', b, sx: w.x, sy: w.y, ox: b.x, oy: b.y, moved: false, x: e.clientX, y: e.clientY };
      return;
    }
    drag = { type: 'pan', x: e.clientX, y: e.clientY, moved: false, clear: true, sx: e.clientX, sy: e.clientY };
  }

  function moveGhostForDrag() {
    const d = drag, w = V().clientToWorld(last.cx, last.cy);
    const base = Object.assign({}, d.part, { rot: d.rot });
    const r = I.snapPart(base, { x: w.x - d.off.x, y: w.y - d.off.y }, d.part.id);
    d.cand = r; I.lastErr = r.errors[0]; showGhost(r.partLike, r.ok);
  }

  function onMove(e) {
    last = { cx: e.clientX, cy: e.clientY };
    const w = world(e);
    if (!drag) {
      const hit = I.hitHole(w);
      setHover(hit, w, e);
      if (S.placing && S.placing.armed) updatePlaceGhost(w);
      if (UI.WireTool.active) UI.WireTool.move(w, hit);
      return;
    }
    const d = drag;
    if (d.type === 'pan') {
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 4) return;
      d.moved = true; V().panBy(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY;
    } else if (d.type === 'wireclick') {
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) { d.moved = true; d.pan = true; }
      if (d.pan) { V().panBy(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; }
      else { const hit = I.hitHole(w); setHover(hit, w, e); if (UI.WireTool.active) UI.WireTool.move(w, hit); }
    } else if (d.type === 'part') {
      if (!d.moved) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return; d.moved = true; const r = UI.partR[d.part.id]; if (r) r.g.style.opacity = 0.25; }
      moveGhostForDrag();
    } else if (d.type === 'board') {
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return; d.moved = true;
      const nx = Math.round(d.ox + w.x - d.sx), ny = Math.round(d.oy + w.y - d.sy), dx = nx - d.b.x, dy = ny - d.b.y;
      if (dx || dy) {
        for (const wr of S.project.wires) {
          const ins = end => end.hole && end.hole.startsWith(d.b.id + '.');
          if (ins(wr.a) && ins(wr.b) && wr.points) wr.points.forEach(p => { p.x += dx; p.y += dy; });
        }
        d.b.x = nx; d.b.y = ny; UI.App.renderAll();
      }
    } else if (d.type === 'bend') {
      d.moved = true; d.w.points[d.i] = { x: +w.x.toFixed(2), y: +w.y.toFixed(2) }; UI.App.redrawWires();
    } else if (d.type === 'wend') {
      d.moved = true;
      const hit = I.hitOffPin(w) || I.hitHole(w);
      const L = UI.L.rubber; L.textContent = '';
      let cand = null;
      if (hit) {
        const end = hit.ref ? { hole: hit.ref } : { part: hit.part, pin: hit.pin };
        const occ = C().occupancy(S.project, null, d.w.id).get(hit.ref || '');
        const ok = !occ; cand = ok ? end : null; d.cand = cand;
        const pos = hit.ref ? UI.WireRender.endXY(S.project, end) : { x: hit.x, y: hit.y };
        el('circle', { cx: pos.x, cy: pos.y, r: 1.4, fill: 'none', stroke: ok ? '#37e07a' : '#ff4b4b', 'stroke-width': 0.35 }, L);
      } else d.cand = null;
      d.w[d.end] = d.cand || d.orig[d.end]; UI.App.redrawWires();
    } else if (d.type === 'pot') {
      const pos = Math.max(0, Math.min(1, d.start + ((e.clientX - d.cx) - (e.clientY - d.cy)) / 160));
      setProp(d.part, 'pos', +pos.toFixed(3));
    }
  }

  function onUp(e) {
    const d = drag; drag = null;
    svg.classList.remove('panning');
    if (!d) return;
    const w = world(e);
    if (d.type === 'pan') { if (!d.moved && d.clear) UI.App.select(null); }
    else if (d.type === 'wireclick') { if (!d.moved) UI.WireTool.click(w, e); }
    else if (d.type === 'part') {
      const r = UI.partR[d.part.id]; if (r) r.g.style.opacity = '';
      if (d.moved) {
        clearGhost();
        const c = d.cand;
        if (c && c.ok) {
          const pl = c.partLike, p = d.part;
          if (pl.board) { p.board = pl.board; p.px = pl.px; p.py = pl.py; delete p.x; delete p.y; } else { p.x = pl.x; p.y = pl.y; }
          p.rot = pl.rot; UI.App.commit('Move ' + p.id);
        } else { UI.toast('Cannot place here: ' + ((c && c.errors[0]) || 'invalid position'), 'warn'); UI.App.renderAll(); }
      }
    } else if (d.type === 'board') { if (d.moved) UI.App.commit('Move board ' + d.b.id); }
    else if (d.type === 'bend') { UI.App.commit('Move bend'); }
    else if (d.type === 'wend') {
      UI.L.rubber.textContent = '';
      if (d.cand) UI.App.commit('Move wire end');
      else { d.w[d.end] = d.orig[d.end]; UI.toast('Wire end must land on a free hole', 'warn'); UI.App.renderAll(); }
    } else if (d.type === 'button') {
      if (!d.latched) setProp(d.part, 'pressed', false);
    } else if (d.type === 'keypad') setProp(d.part, 'key', '');
  }

  /* ------------------ run-mode interaction ------------------ */
  function setProp(part, key, val) {
    part.props[key] = val;
    if (S.sim && S.sim.setPartProp) S.sim.setPartProp(part.id, key, val);
    UI.App.refreshDynamic(); UI.App.scheduleAutosave(); UI.bus.emit('propchange', part);
  }
  I.setProp = setProp;
  function runDown(e, w) {
    const part = partOfTarget(e.target);
    if (!part) { drag = { type: 'pan', x: e.clientX, y: e.clientY, moved: false, sx: e.clientX, sy: e.clientY }; return; }
    const def = Pt.defs[part.type], ct = def.contact;
    if (ct === 'keypad') {
      const key = e.target.getAttribute && e.target.getAttribute('data-key');
      if (key) { if (e.shiftKey) setProp(part, 'key', part.props.key === key ? '' : key); else { setProp(part, 'key', key); drag = { type: 'keypad', part }; } }
    } else if (ct === 'button') {
      if (e.shiftKey) { setProp(part, 'pressed', !part.props.pressed); }
      else { setProp(part, 'pressed', true); drag = { type: 'button', part, latched: false }; }
    } else if (ct === 'spdt') setProp(part, 'pos', part.props.pos ? 0 : 1);
    else if (ct === 'dip') {
      const n = def.pins.length / 2, l = UI.PartRender.worldToLocal(S.project, part, w.x, w.y), k = Math.max(0, Math.min(n - 1, Math.round(l.x / G.PITCH)));
      const on = (part.props.on || new Array(n).fill(false)).slice(); on[k] = !on[k]; setProp(part, 'on', on);
    } else if (Pt.simType(def) === 'POT') drag = { type: 'pot', part, start: +part.props.pos, cx: e.clientX, cy: e.clientY };
    else if (def.render === 'psu') { if (e.target.getAttribute('data-act') === 'psu') setProp(part, 'on', part.props.on === false); }
    UI.App.select({ kind: 'part', id: part.id });
  }

  function onWheel(e) {
    e.preventDefault();
    if (UI.isLocked()) {
      const part = partOfTarget(e.target);
      if (part && Pt.simType(Pt.defs[part.type]) === 'POT') {
        const step = (e.shiftKey ? 0.005 : 0.02) * (e.deltaY < 0 ? 1 : -1);
        setProp(part, 'pos', +Math.max(0, Math.min(1, (+part.props.pos) + step)).toFixed(3)); return;
      }
    }
    V().zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }
  function onDbl(e) {
    if (UI.isLocked() || S.tool === 'wire') return;
    if (e.target.closest && e.target.closest('[data-handle]')) return;
    const w = world(e), tol = Math.max(1.2, 7 / V().k);
    let best = null, bd = tol;
    for (const wr of S.project.wires) {
      const verts = UI.WireRender.vertices(S.project, wr); if (!verts) continue;
      const pts = UI.WireRender.sample(verts, (wr.points || []).length > 0);
      for (let i = 0; i < pts.length - 1; i++) { const d = distSeg(w, pts[i], pts[i + 1]); if (d < bd) { bd = d; best = wr; } }
    }
    if (best) I.insertBend(best, w);
  }

  /* ------------------ keyboard ------------------ */
  function onKey(e) {
    const tg = e.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT');
    if (e.type === 'keyup') { if (e.code === 'Space') space = false; return; }
    if (typing) { if (e.key === 'Escape') tg.blur(); return; }
    if (UI.isSimVisible && !UI.isSimVisible()) { space = false; return; }
    if (document.getElementById('modal-root').classList.contains('open')) return;
    if (e.code === 'Space') { space = true; e.preventDefault(); return; }
    const k = e.key, ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) UI.App.redo(); else UI.App.undo(); return; }
    if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); UI.App.redo(); return; }
    if (ctrl && (k === 'd' || k === 'D')) { e.preventDefault(); I.duplicateSelection(); return; }
    if (ctrl && (k === 's' || k === 'S')) { e.preventDefault(); if (e.shiftKey || !UI.Workspace) UI.Storage.save(); else UI.Workspace.saveCurrent(); return; }
    if (ctrl) return;
    if (k === 'Escape') { I.cancelModes(); return; }
    if (k === 'Delete' || k === 'Backspace') {
      if (UI.WireTool.active) { UI.WireTool.backspace(); e.preventDefault(); return; }
      if (S.selection) { e.preventDefault(); I.deleteSelection(); } return;
    }
    if (k === 'r' || k === 'R') { I.rotateSelection(); return; }
    if (k === 'w' || k === 'W') { UI.App.setTool('wire'); return; }
    if (k === 'v' || k === 'V') { UI.App.setTool('select'); return; }
    if (k === 'p' || k === 'P') { UI.App.setTool(S.tool === 'probe' ? 'select' : 'probe'); return; }
    if (k === 'f' || k === 'F') { UI.App.fitAll(); return; }
    if (k === '+' || k === '=') { V().zoomCenter(1.25); return; }
    if (k === '-' || k === '_') { V().zoomCenter(1 / 1.25); return; }
  }

  I.init = function (svgEl) {
    svg = svgEl;
    svg.addEventListener('pointerdown', onDown); svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp); svg.addEventListener('pointercancel', onUp);
    svg.addEventListener('wheel', onWheel, { passive: false }); 
    svg.addEventListener('contextmenu', e => e.preventDefault());
    svg.addEventListener('pointerleave', () => { if (!drag) setHover(null); });
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  };
  I.cursorHint = function () { return space; };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
