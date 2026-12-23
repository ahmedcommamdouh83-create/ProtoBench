/* BB.Project - project file format helpers (SPEC section 1). No DOM, no dependencies except Geometry/Parts. */
(function (BB) {
  'use strict';
  const G = BB.Geometry;
  const defs = BB.Parts.defs;
  const FORMAT = 'bbsim-1';
  const WIRE_COLORS = ['red', 'black', 'yellow', 'green', 'blue', 'orange', 'white', 'purple', 'gray', 'brown'];

  /** Default props of the part type merged with the instance props (shallow copy, safe to read). */
  function propsOf(part) {
    const d = defs[part.type];
    return Object.assign({}, d && d.props ? d.props : {}, part.props || {});
  }
  /** One property with the type default as fallback. */
  function prop(part, key) {
    if (part.props && part.props[key] !== undefined) return part.props[key];
    const d = defs[part.type];
    return d && d.props ? d.props[key] : undefined;
  }

  /** Empty project: one board B1 at (0,0) and a 5 V PSU off-board. */
  function create() {
    return normalize({
      format: FORMAT, title: 'Untitled',
      boards: [{ id: 'B1', x: 0, y: 0 }],
      parts: [{ id: 'PSU1', type: 'PSU5V', rot: 0, x: -60, y: 10, props: { on: true } }],
      wires: [], labels: [], readouts: {},
    });
  }

  /** Fill defaults in place; returns p. */
  function normalize(p) {
    p.format = p.format || FORMAT;
    if (typeof p.title !== 'string') p.title = 'Untitled';
    if (!Array.isArray(p.boards)) p.boards = [];
    if (!Array.isArray(p.parts)) p.parts = [];
    if (!Array.isArray(p.wires)) p.wires = [];
    if (!Array.isArray(p.labels)) p.labels = [];
    if (!p.readouts || typeof p.readouts !== 'object') p.readouts = {};
    for (const b of p.boards) { if (typeof b.x !== 'number') b.x = 0; if (typeof b.y !== 'number') b.y = 0; }
    for (const part of p.parts) {
      if (!part.props || typeof part.props !== 'object') part.props = {};
      if (typeof part.rot !== 'number') part.rot = 0;
      const d = defs[part.type];
      if (d && d.offboard) { if (typeof part.x !== 'number') part.x = 0; if (typeof part.y !== 'number') part.y = 0; }
    }
    for (const w of p.wires) {
      if (!w.color) w.color = 'green';
      if (!Array.isArray(w.points)) w.points = [];
    }
    return p;
  }

  /** Holes occupied by each pin of `part`: { [n]: {hole:'B1.e12'} | null }. */
  function partPins(p, part) {
    const out = {};
    const d = defs[part.type];
    if (!d) return out;
    for (const pin of d.pins) out[pin.n] = null;
    if (!part.board || !d.fp) return out;
    const grid = BB.Parts.pinGrid(part.type, propsOf(part), part.px, part.py, part.rot || 0);
    if (!grid) return out;
    for (const n in grid) {
      const h = G.holeAt(grid[n][0], grid[n][1]);
      out[n] = h ? { hole: part.board + '.' + h } : null;
    }
    return out;
  }

  /** Scan all leads. Returns { map: Map hole->occupant, conflicts: [{hole,a,b}] }. */
  function scanOccupancy(p) {
    const map = new Map(), conflicts = [];
    const put = (hole, occ) => {
      const prev = map.get(hole);
      if (prev) conflicts.push({ hole, a: prev, b: occ }); else map.set(hole, occ);
    };
    for (const part of p.parts) {
      const pins = partPins(p, part);
      for (const n in pins) if (pins[n]) put(pins[n].hole, { part: part.id, pin: +n });
    }
    for (const w of p.wires) {
      if (w.a && w.a.hole) put(w.a.hole, { wire: w.id, end: 'a' });
      if (w.b && w.b.hole) put(w.b.hole, { wire: w.id, end: 'b' });
    }
    return { map, conflicts };
  }
  function holeOccupant(p) { return scanOccupancy(p).map; }

  function occText(o) { return o.part ? `${o.part} pin ${o.pin}` : `wire ${o.wire} end ${o.end}`; }

  /** Check that a part-like object {id?, type, board, px, py, rot, props} can be placed. */
  function validatePlacement(p, partLike) {
    const errors = [];
    const d = defs[partLike.type];
    if (!d) return { ok: false, errors: ['Unknown part type "' + partLike.type + '"'] };
    if (d.offboard || !d.fp) return { ok: true, errors };
    if (!partLike.board || !p.boards.some(b => b.id === partLike.board)) {
      errors.push('Board "' + partLike.board + '" does not exist');
      return { ok: false, errors };
    }
    const grid = BB.Parts.pinGrid(partLike.type, propsOf(partLike), partLike.px, partLike.py, partLike.rot || 0);
    const occ = scanOccupancy(p).map;
    const seen = new Map();
    for (const pin of d.pins) {
      const g = grid[pin.n];
      const h = g ? G.holeAt(g[0], g[1]) : null;
      if (!h) { errors.push(`pin ${pin.n} (${pin.name}) is not over a breadboard hole (grid ${g ? g[0] + ',' + g[1] : '?'})`); continue; }
      const ref = partLike.board + '.' + h;
      const o = occ.get(ref);
      if (o && !(o.part && o.part === partLike.id)) errors.push(`pin ${pin.n} (${pin.name}) at hole ${ref} is already occupied by ${occText(o)}`);
      if (seen.has(ref)) errors.push(`pins ${seen.get(ref)} and ${pin.n} would share hole ${ref}`); else seen.set(ref, pin.n);
    }
    return { ok: errors.length === 0, errors };
  }

  function toJSON(p) { return JSON.stringify(p, null, 1); }

  /** Parse and validate a project file; throws Error with a helpful message. */
  function fromJSON(str) {
    let p;
    try { p = JSON.parse(str); } catch (e) { throw new Error('Not a valid project file (invalid JSON: ' + e.message + ')'); }
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('Not a valid project file (top level must be an object)');
    if (p.format !== FORMAT) throw new Error('Unsupported project format "' + p.format + '" (expected "' + FORMAT + '")');
    for (const k of ['boards', 'parts', 'wires']) {
      if (p[k] !== undefined && !Array.isArray(p[k])) throw new Error('Invalid project: "' + k + '" must be an array');
    }
    normalize(p);
    const ids = new Set();
    for (const b of p.boards) { if (!b.id) throw new Error('Invalid project: a board has no id'); }
    for (const part of p.parts) {
      if (!part.id) throw new Error('Invalid project: a part has no id');
      if (ids.has(part.id)) throw new Error('Invalid project: duplicate part id "' + part.id + '"');
      ids.add(part.id);
      if (!defs[part.type]) throw new Error('Invalid project: part "' + part.id + '" has unknown type "' + part.type + '"');
    }
    const wids = new Set();
    for (const w of p.wires) {
      if (!w.id) throw new Error('Invalid project: a wire has no id');
      if (wids.has(w.id)) throw new Error('Invalid project: duplicate wire id "' + w.id + '"');
      wids.add(w.id);
      if (!w.a || !w.b) throw new Error('Invalid project: wire "' + w.id + '" needs both ends a and b');
    }
    return p;
  }

  BB.Project = { FORMAT, WIRE_COLORS, create, normalize, propsOf, prop, partPins, scanOccupancy, holeOccupant, validatePlacement, toJSON, fromJSON };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
