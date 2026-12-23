/* BB.ProjectOps - workspace-level operations on a project (no DOM, unit-tested in Node):
 * blank projects, adding boards without overlap, removing boards with everything on them, adding parts.
 * The UI calls these so that behaviour is identical in the app and in tests. */
(function (BB) {
  'use strict';
  const G = BB.Geometry, Pt = BB.Parts, Project = BB.Project;
  const GAP_X = 30, GAP_Y = 20, COLS = 3;            // board grid: 3 boards per row, 30 mm / 20 mm apart
  const PSU_W = 52, PSU_H = 36;

  function nextBoardId(p) { const u = new Set(p.boards.map(b => b.id)); for (let i = 1; ; i++) if (!u.has('B' + i)) return 'B' + i; }
  function nextPartId(p, type) {
    const pre = (Pt.defs[type] && Pt.defs[type].ref) || 'X', used = new Set(p.parts.map(x => x.id));
    for (let i = 1; ; i++) if (!used.has(pre + i)) return pre + i;
  }

  /** Rectangles occupied in the workspace (boards and off-board parts), in mm. */
  function occupied(p) {
    const r = p.boards.map(b => ({ x: b.x, y: b.y, w: G.BOARD_W, h: G.BOARD_H }));
    for (const part of p.parts) if (Pt.defs[part.type] && Pt.defs[part.type].offboard) r.push({ x: part.x || 0, y: part.y || 0, w: PSU_W, h: PSU_H });
    return r;
  }
  const overlaps = (a, b, m) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;

  /** First free grid slot for a new board (reading order), never overlapping boards or off-board parts. */
  function freeBoardSlot(p) {
    const occ = occupied(p), stepX = G.BOARD_W + GAP_X, stepY = G.BOARD_H + GAP_Y;
    // anchor the grid on the first board so existing layouts stay aligned
    const ox = p.boards.length ? Math.min.apply(null, p.boards.map(b => b.x)) : 0, oy = p.boards.length ? Math.min.apply(null, p.boards.map(b => b.y)) : 0;
    for (let i = 0; i < 400; i++) {
      const cand = { x: ox + (i % COLS) * stepX, y: oy + Math.floor(i / COLS) * stepY, w: G.BOARD_W, h: G.BOARD_H };
      if (!occ.some(o => overlaps(cand, o, 4))) return { x: cand.x, y: cand.y };
    }
    const maxY = Math.max.apply(null, occ.map(o => o.y + o.h));
    return { x: ox, y: maxY + GAP_Y };
  }

  const Ops = BB.ProjectOps = {
    GAP_X, GAP_Y,
    /**
     * New project. opts.start: 'board-psu' (default: one MB-102 and an unwired 5 V bench supply),
     * 'board' (one MB-102, nothing else) or 'empty' (completely empty canvas). Never contains circuitry.
     */
    createBlank(opts) {
      opts = opts || {};
      const start = opts.start || 'board-psu';
      const p = { format: Project.FORMAT, title: (opts.title || '').trim() || 'Untitled project', boards: [], parts: [], wires: [], labels: [], readouts: {} };
      if (start !== 'empty') p.boards.push({ id: 'B1', x: 0, y: 0 });
      if (start === 'board-psu') p.parts.push({ id: 'PSU1', type: 'PSU5V', rot: 0, x: -62, y: 8, props: { on: true }, label: '' });
      return Project.normalize(p);
    },
    freeBoardSlot,
    nextBoardId, nextPartId,
    /** Add a board at the first free slot (or at opts.x/opts.y). Returns the new board. */
    addBoard(p, opts) {
      opts = opts || {};
      const pos = (typeof opts.x === 'number' && typeof opts.y === 'number') ? { x: opts.x, y: opts.y } : freeBoardSlot(p);
      const b = { id: nextBoardId(p), x: Math.round(pos.x), y: Math.round(pos.y) };
      if (opts.label) b.label = opts.label;
      p.boards.push(b);
      return b;
    },
    /** What removing a board would delete (for the confirmation prompt). */
    boardContents(p, id) {
      const parts = p.parts.filter(x => x.board === id).map(x => x.id), gone = new Set(parts);
      const onBoard = e => !!e && ((e.hole || '').startsWith(id + '.') || gone.has(e.part));
      const wires = p.wires.filter(w => onBoard(w.a) || onBoard(w.b)).map(w => w.id);
      return { parts, wires };
    },
    /** Remove a board, every part inserted in it, and every wire with an end on it (or on its parts). */
    removeBoard(p, id) {
      if (!p.boards.some(b => b.id === id)) return null;
      const c = Ops.boardContents(p, id), parts = new Set(c.parts), wires = new Set(c.wires);
      p.parts = p.parts.filter(x => !parts.has(x.id));
      p.wires = p.wires.filter(w => !wires.has(w.id));
      p.labels = (p.labels || []).filter(l => !(l.hole || '').startsWith(id + '.'));
      p.boards = p.boards.filter(b => b.id !== id);
      return c;
    },
    /** Do any two boards overlap? (true = bad layout) */
    boardsOverlap(p) {
      const r = p.boards.map(b => ({ x: b.x, y: b.y, w: G.BOARD_W, h: G.BOARD_H }));
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (overlaps(r[i], r[j], 0)) return true;
      return false;
    },
    /** Place a part on a board (validated against holes and occupancy). Returns {ok, part, errors}. */
    addPart(p, type, at, props) {
      const d = Pt.defs[type]; if (!d) return { ok: false, errors: ['Unknown part type ' + type] };
      const base = JSON.parse(JSON.stringify(d.props || {}));
      if (d.spanProp && base.span == null) base.span = 3;
      const part = { id: (at && at.id) || nextPartId(p, type), type, rot: (at && at.rot) || 0, props: Object.assign(base, props || {}), label: '' };
      if (d.offboard) { part.x = (at && at.x) || 0; part.y = (at && at.y) || 0; p.parts.push(part); return { ok: true, part, errors: [] }; }
      Object.assign(part, { board: at.board, px: at.px, py: at.py });
      const v = Project.validatePlacement(p, part);
      if (!v.ok) return { ok: false, part, errors: v.errors };
      p.parts.push(part);
      return { ok: true, part, errors: [] };
    },
    /** Add a wire between two ends ({hole:'B1.a5'} or {part, pin}). */
    addWire(p, a, b, color) {
      const used = new Set(p.wires.map(w => w.id)); let i = 1; while (used.has('W' + i)) i++;
      const w = { id: 'W' + i, a, b, color: color || 'green', points: [] };
      p.wires.push(w); return w;
    },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
