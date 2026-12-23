/* Thin compatibility layer: prefers BB.Project when present, otherwise tiny local fallbacks. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, Pt = BB.Parts;
  const C = UI.Compat = {};

  C.deepCopy = o => JSON.parse(JSON.stringify(o));

  C.createProject = function () { if (BB.ProjectOps) return BB.ProjectOps.createBlank({});
    if (BB.Project && BB.Project.create) return BB.Project.create();
    return { format: 'bbsim-1', title: 'Untitled', boards: [{ id: 'B1', x: 0, y: 0 }],
      parts: [{ id: 'PSU1', type: 'PSU5V', x: -62, y: 8, rot: 0, props: { on: true } }], wires: [], labels: [] };
  };
  C.normalize = function (p) {
    if (BB.Project && BB.Project.normalize) p = BB.Project.normalize(p);
    p.boards = p.boards || []; p.parts = p.parts || []; p.wires = p.wires || []; p.labels = p.labels || [];
    p.format = p.format || 'bbsim-1'; p.title = p.title || 'Untitled';
    for (const part of p.parts) {
      const d = Pt.defs[part.type]; part.rot = part.rot || 0;
      part.props = Object.assign({}, d ? C.deepCopy(d.props || {}) : {}, part.props || {});
    }
    for (const w of p.wires) { w.points = w.points || []; w.color = w.color || 'green'; }
    return p;
  };
  C.toJSON = function (p) {
    if (BB.Project && BB.Project.toJSON) return BB.Project.toJSON(p);
    return JSON.stringify(p, null, 1);
  };
  C.fromJSON = function (str) {
    if (BB.Project && BB.Project.fromJSON) return BB.Project.fromJSON(str);
    const p = JSON.parse(str);
    if (p.format !== 'bbsim-1') throw new Error('Not a bbsim-1 project file');
    return p;
  };

  /** pin n -> 'B1.e12' | null */
  C.pinRefs = function (project, part) {
    const def = Pt.defs[part.type], out = {};
    if (!def) return out;
    if (!def.fp || part.board == null) { def.pins.forEach(p => { out[p.n] = null; }); return out; }
    const grid = Pt.pinGrid(part.type, part.props, part.px, part.py, part.rot || 0);
    for (const n in grid) { const h = G.holeAt(grid[n][0], grid[n][1]); out[n] = h ? part.board + '.' + h : null; }
    return out;
  };
  /** Map holeRef -> {part,pin} | {wire,end} */
  C.occupancy = function (project, exclPart, exclWire) {
    const m = new Map();
    for (const part of project.parts) {
      if (part.id === exclPart) continue;
      const refs = C.pinRefs(project, part);
      for (const n in refs) if (refs[n]) m.set(refs[n], { part: part.id, pin: +n });
    }
    for (const w of project.wires) {
      if (w.id === exclWire) continue;
      if (w.a && w.a.hole) m.set(w.a.hole, { wire: w.id, end: 'a' });
      if (w.b && w.b.hole) m.set(w.b.hole, { wire: w.id, end: 'b' });
    }
    return m;
  };
  C.validate = function (project, partLike, exclId) {
    const errors = [], def = Pt.defs[partLike.type];
    if (!def) return { ok: false, errors: ['unknown part type'] };
    if (def.offboard) return { ok: true, errors };
    const b = project.boards.find(x => x.id === partLike.board);
    if (!b) return { ok: false, errors: ['not over a breadboard'] };
    const ex = exclId || partLike.id;
    const grid = Pt.pinGrid(partLike.type, partLike.props, partLike.px, partLike.py, partLike.rot || 0);
    const occ = C.occupancy(project, ex);
    for (const n in grid) {
      const h = G.holeAt(grid[n][0], grid[n][1]);
      if (!h) errors.push('pin ' + n + ' is not over a hole');
      else if (occ.has(partLike.board + '.' + h)) errors.push('hole ' + partLike.board + '.' + h + ' is occupied');
    }
    if (!errors.length && BB.Project && BB.Project.validatePlacement) {
      const p2 = Object.assign({}, project, { parts: project.parts.filter(p => p.id !== ex) });
      const r = BB.Project.validatePlacement(p2, partLike);
      if (r && !r.ok) errors.push.apply(errors, r.errors || ['invalid placement']);
    }
    return { ok: errors.length === 0, errors };
  };

  /* ---- number formatting ---- */
  C.fmtSI = function (v, unit) {
    if (v == null || isNaN(v)) return '?';
    const a = Math.abs(v);
    const t = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, '\u00b5'], [1e-9, 'n'], [1e-12, 'p']];
    if (a === 0) return '0 ' + unit;
    for (const [m, s] of t) if (a >= m * 0.9999) return (+(v / m).toPrecision(3)) + ' ' + s + unit;
    return v + ' ' + unit;
  };
  C.fmtShort = function (v) { return C.fmtSI(v, '').replace(' ', ''); };
  C.parseSI = function (s) {
    s = String(s).trim().replace(/\u03a9|ohm|f$/i, '').replace(/\u00b5|\u03bc/g, 'u').replace(/\s+/g, '');
    const m = /^([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)([pnumkKMG]?)$/.exec(s);
    if (!m) return NaN;
    const mult = { p: 1e-12, n: 1e-9, u: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9 }[m[2]];
    return parseFloat(m[1]) * mult;
  };
  C.E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
  C.E24 = [1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];
  C.eSeriesList = function () {
    const out = [];
    for (let dec = 0; dec <= 6; dec++) for (const m of C.E24) { const v = +(m * Math.pow(10, dec)).toPrecision(3); if (v <= 10e6) out.push(v); }
    out.push(10e6); return Array.from(new Set(out)).sort((a, b) => a - b);
  };

  const PREFIX = (def) => {
    if (def.ref) return def.ref;
    const t = def.type, cat = def.category || '';
    if (t === 'RES') return 'R'; if (t === 'CAP_CER' || t === 'CAP_ELEC') return 'C'; if (t === 'DIODE') return 'D';
    if (t === 'LED') return 'LED'; if (t === 'BUTTON') return 'BTN'; if (t === 'DIPSW4' || t === 'SPDT') return 'SW';
    if (def.render === 'seg7') return 'DS'; if (t === 'NPN' || t === 'PNP') return 'Q'; if (t === 'BUZZER') return 'BZ';
    if (t === 'SIP9') return 'RN'; if (t === 'PSU5V') return 'PSU'; if (t === 'POT') return 'POT';
    if (cat.indexOf('IC') === 0) return 'U'; return 'X';
  };
  C.nextId = function (project, type) {
    const pre = PREFIX(Pt.defs[type]); const used = new Set(project.parts.map(p => p.id));
    for (let i = 1; ; i++) if (!used.has(pre + i)) return pre + i;
  };
  C.nextWireId = function (project) { const u = new Set(project.wires.map(w => w.id)); for (let i = 1; ; i++) if (!u.has('W' + i)) return 'W' + i; };
  C.nextBoardId = function (project) { const u = new Set(project.boards.map(w => w.id)); for (let i = 1; ; i++) if (!u.has('B' + i)) return 'B' + i; };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
