/* Realistic part visuals at true physical scale (mm). Local frame: origin = pin 1 (on-board) or part x,y (off-board),
 * rotated clockwise by part.rot about the origin. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, Pt = BB.Parts, el = UI.el, txt = UI.txt;
  const P = G.PITCH;
  const PR = UI.PartRender = {};
  const PSU_PINS = { 1: [15, 27], 2: [37, 27] };
  const PSU_W = 52, PSU_H = 36;

  /* ---------- 7-segment glyph geometry (shared with readout panel) ---------- */
  UI.Seg7 = {
    shapes(W, H, t) {
      const hw = W / 2, hh = H / 2;
      const hs = (cx, cy, len) => 'M' + [[cx - len / 2, cy], [cx - len / 2 + t / 2, cy - t / 2], [cx + len / 2 - t / 2, cy - t / 2], [cx + len / 2, cy], [cx + len / 2 - t / 2, cy + t / 2], [cx - len / 2 + t / 2, cy + t / 2]].map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'z';
      const vs = (cx, cy, len) => 'M' + [[cx, cy - len / 2], [cx + t / 2, cy - len / 2 + t / 2], [cx + t / 2, cy + len / 2 - t / 2], [cx, cy + len / 2], [cx - t / 2, cy + len / 2 - t / 2], [cx - t / 2, cy - len / 2 + t / 2]].map(p => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'z';
      const hl = W - t - 0.35, vl = hh - t * 0.5 - 0.15 - 0.1, vc = (hh - t / 2) / 2, vx = hw - t / 2;
      return { a: hs(0, -(hh - t / 2), hl), g: hs(0, 0, hl), d: hs(0, hh - t / 2, hl),
        b: vs(vx, -vc, vl * 1.0), c: vs(vx, vc, vl), e: vs(-vx, vc, vl), f: vs(-vx, -vc, vl),
        dp: { x: hw + 0.9, y: hh - 0.35, r: t * 0.45 } };
    },
    /** char -> set of segment letters */
    CHARS: { '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg', '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', 'A': 'abcefg', 'P': 'abefg', ' ': '', '-': 'g' },
    decode(lit) {
      if (!lit) return '?';
      const on = 'abcdefg'.split('').filter(s => lit[s]).join('');
      if (on === '') return ' ';
      const M = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', cdefg: '6', acdefg: '6', abc: '7', abcf: '7', abcdefg: '8', abcfg: '9', abcdfg: '9', abcefg: 'A', abefg: 'P' };
      return M[on] || '?';
    },
  };

  /* ---------- gradient defs ---------- */
  PR.buildDefs = function (defs) {
    const lg = (id, stops, x2, y2) => { const g = el('linearGradient', { id, x1: 0, y1: 0, x2: x2 || 0, y2: y2 == null ? 1 : y2 }, defs); stops.forEach(s => el('stop', { offset: s[0], 'stop-color': s[1] }, g)); };
    lg('epoxy', [[0, '#46464b'], [0.18, '#2c2c30'], [1, '#141416']]);
    lg('epoxyRed', [[0, '#e05050'], [0.2, '#c02a2a'], [1, '#8d1717']]);
    lg('resBody', [[0, '#ecd9b0'], [0.45, '#d6bf8c'], [1, '#a98f5c']]);
    lg('metal', [[0, '#e6e9ee'], [1, '#8d939c']]);
    lg('capYel', [[0, '#f3cc57'], [1, '#c58f1e']], 1, 1);
    lg('capBlue', [[0, '#6aa0e6'], [1, '#2f5da8']], 1, 1);
    lg('canBlue', [[0, '#3b64b8'], [1, '#162a58']], 1, 1);
    lg('potBlue', [[0, '#3f78d0'], [1, '#1f4a9a']], 1, 1);
    lg('brass', [[0, '#f3de8f'], [1, '#a68a2c']], 1, 1);
    lg('psuBody', [[0, '#3b4350'], [1, '#222831']]);
    lg('btnCap', [[0, '#6a6e78'], [1, '#2e3138']], 1, 1);
    for (const k in UI.LED_COLORS) {
      const r = el('radialGradient', { id: 'glow_' + k }, defs);
      el('stop', { offset: 0, 'stop-color': UI.LED_COLORS[k], 'stop-opacity': 0.95 }, r);
      el('stop', { offset: 0.35, 'stop-color': UI.LED_COLORS[k], 'stop-opacity': 0.45 }, r);
      el('stop', { offset: 1, 'stop-color': UI.LED_COLORS[k], 'stop-opacity': 0 }, r);
    }
  };

  /* ---------- geometry helpers ---------- */
  PR.pinLocal = function (part, n) {
    const def = Pt.defs[part.type];
    if (def.offboard) return PSU_PINS[n] || null;
    const fp = Pt.footprint(part.type, part.props); if (!fp || !fp[n]) return null;
    return [fp[n][0] * P, fp[n][1] * P];
  };
  PR.origin = function (project, part) {
    if (part._origin) return part._origin;
    const def = Pt.defs[part.type];
    if (def.offboard) return { x: part.x || 0, y: part.y || 0 };
    const b = project.boards.find(b => b.id === part.board); if (!b) return null;
    const g = G.gridXY(part.px, part.py); return { x: b.x + g.x, y: b.y + g.y };
  };
  PR.pinWorld = function (project, part, n) {
    const o = PR.origin(project, part); if (!o) return null;
    const l = PR.pinLocal(part, n); if (!l) return null;
    const r = Pt.rotate(l[0], l[1], part.rot || 0); return { x: o.x + r[0], y: o.y + r[1] };
  };
  PR.worldToLocal = function (project, part, wx, wy) {
    const o = PR.origin(project, part); if (!o) return null;
    const r = Pt.rotate(wx - o.x, wy - o.y, -(part.rot || 0)); return { x: r[0], y: r[1] };
  };

  /* ---------- small drawing helpers ---------- */
  function legs(g, list, w) { // list of [x1,y1,x2,y2]
    const d = list.map(l => 'M' + l[0] + ' ' + l[1] + 'L' + l[2] + ' ' + l[3]).join('');
    el('path', { d, stroke: '#5b5f66', 'stroke-width': (w || 0.5) + 0.35, 'stroke-linecap': 'round', fill: 'none' }, g);
    el('path', { d, stroke: '#cfd3da', 'stroke-width': w || 0.5, 'stroke-linecap': 'round', fill: 'none' }, g);
  }
  function upright(g, rot, cx, cy) { return rot === 180 ? el('g', { transform: 'rotate(180 ' + cx + ' ' + cy + ')' }, g) : g; }
  const SANS = { 'font-family': 'Segoe UI, Arial, Helvetica, sans-serif' };
  function T(parent, s, x, y, size, fill, extra) { return txt(parent, s, x, y, size, fill, Object.assign({}, SANS, extra || {})); }
  PR.bandColors = function (v) {
    if (!(v > 0)) return [UI.BAND_DIGIT[0], UI.BAND_DIGIT[0], UI.BAND_DIGIT[0]];
    let e = Math.floor(Math.log10(v)) - 1, m = Math.round(v / Math.pow(10, e));
    if (m >= 100) { m = Math.round(m / 10); e++; }
    const mc = e === -1 ? UI.BAND_GOLD : e === -2 ? UI.BAND_SILVER : UI.BAND_DIGIT[Math.max(0, Math.min(9, e))];
    return [UI.BAND_DIGIT[Math.floor(m / 10)], UI.BAND_DIGIT[m % 10], mc];
  };

  /* ---------- renderers: (g, part, def, ctx) -> {update(view)} ---------- */
  const R = {};

  function dipBase(g, part, def, fillId, rot) {
    const n = def.pins.length, h = n / 2, L = (h - 1) * P;
    const x0 = -2.0, x1 = L + 2.0, yT = -7.62 + 0.64, yB = -0.64;
    const ls = [];
    for (let k = 1; k <= n; k++) { const f = def.fp[k], x = f[0] * P; if (f[1] === 0) ls.push([x, yB + 0.2, x, 0.3]); else ls.push([x, yT - 0.2, x, -7.62 - 0.3]); }
    legs(g, ls, 0.7);
    el('rect', { x: x0, y: yT, width: x1 - x0, height: yB - yT, rx: 0.7, fill: 'url(#' + fillId + ')', stroke: '#0a0a0b', 'stroke-width': 0.2 }, g);
    el('rect', { x: x0 + 0.3, y: yT + 0.25, width: x1 - x0 - 0.6, height: 0.35, rx: 0.17, fill: 'rgba(255,255,255,.10)' }, g);
    const cy = (yT + yB) / 2;
    el('path', { d: 'M' + x0 + ' ' + (cy - 1.1) + 'A1.1 1.1 0 0 1 ' + x0 + ' ' + (cy + 1.1), fill: '#09090a', stroke: '#000', 'stroke-width': 0.15 }, g);
    el('circle', { cx: 0.1, cy: yB - 1.15, r: 0.5, fill: '#1a1a1c', stroke: '#6e6e74', 'stroke-width': 0.15 }, g);
    return { cx: L / 2 + 0.5, cy, L, yT, yB, x0, x1 };
  }
  R.dip = function (g, part, def, ctx) {
    const b = dipBase(g, part, def, 'epoxy', ctx.rot);
    const tg = upright(g, ctx.rot, b.cx, b.cy);
    if (part.label) T(tg, part.label, b.cx, b.cy - 1.75, 1.35, '#f0cf6a', { 'font-weight': 600 });
    T(tg, def.name, b.cx, b.cy + 0.2, 1.95, '#d9dade', { 'font-weight': 600 });
    T(tg, part.id, b.cx, b.cy + 2.1, 1.45, '#9aa0aa');
    return { update() { } };
  };
  R.dipsw = function (g, part, def, ctx) {
    const b = dipBase(g, part, def, 'epoxyRed', ctx.rot);
    const tg = upright(g, ctx.rot, b.cx, b.cy);
    const knobs = [], nsw = def.pins.length / 2;
    for (let k = 0; k < nsw; k++) {
      const x = k * P;
      el('rect', { x: x - 0.95, y: -5.5, width: 1.9, height: 3.9, rx: 0.4, fill: '#5e0f0f' }, g);
      knobs.push(el('rect', { x: x - 0.75, y: -3.3, width: 1.5, height: 1.5, rx: 0.3, fill: '#f4f4f4', stroke: '#999', 'stroke-width': 0.12 }, g));
    }
    T(tg, 'ON', (nsw - 1) / 2 * P, -5.95, 0.95, '#fff', { 'font-weight': 700 });
    T(tg, part.id + (part.label ? ' ' + part.label : ''), (nsw - 1) / 2 * P, -0.95, 0.95, '#ffd0d0');
    return { update() {
      const on = part.props.on || [];
      knobs.forEach((k, i) => k.setAttribute('y', on[i] ? -5.3 : -3.3));
    } };
  };
  R.seg7 = function (g, part, def, ctx) {
    const bx = -1.27, by = -17.12, bw = 12.7, bh = 19.0;
    legs(g, [[0, 0, 0, 0.9], [P, 0, P, 0.9], [2 * P, 0, 2 * P, 0.9], [3 * P, 0, 3 * P, 0.9], [4 * P, 0, 4 * P, 0.9],
      [0, -15.24, 0, -16.1], [P, -15.24, P, -16.1], [2 * P, -15.24, 2 * P, -16.1], [3 * P, -15.24, 3 * P, -16.1], [4 * P, -15.24, 4 * P, -16.1]], 0.6);
    el('rect', { x: bx, y: by, width: bw, height: bh, rx: 0.9, fill: 'url(#epoxy)', stroke: '#050505', 'stroke-width': 0.2 }, g);
    el('rect', { x: bx + 0.9, y: by + 1.0, width: bw - 1.8, height: 14.8, rx: 0.6, fill: '#0b0b0c', stroke: '#2e2e32', 'stroke-width': 0.15 }, g);
    const col = UI.LED_COLORS[part.props.color] || UI.LED_COLORS.red;
    const sh = UI.Seg7.shapes(6.6, 11.2, 1.45);
    const sg = el('g', { transform: 'translate(' + (2 * P) + ' -9.0)' }, g);
    const body = el('g', { transform: 'skewX(-6)' }, sg);
    const segs = {};
    'abcdefg'.split('').forEach(s => { segs[s] = el('path', { d: sh[s], fill: col, opacity: 0.16 }, body); });
    segs.dp = el('circle', { cx: sh.dp.x, cy: sh.dp.y, r: sh.dp.r, fill: col, opacity: 0.16 }, sg);
    el('circle', { cx: 0.3, cy: 1.0 - 17.12 + 14.8 + 1.0, r: 0.3, fill: '#aaa' }, g);
    const tg = upright(g, ctx.rot, 2 * P, 0.2);
    T(tg, part.id + (part.label ? ' ' + part.label : ''), 2 * P, 0.95, 1.25, '#9aa0aa');
    let last = '';
    return { update(view) {
      const lit = view && view.lit ? view.lit : null;
      const key = lit ? JSON.stringify(lit) : '-';
      if (key === last) return; last = key;
      for (const s in segs) { const on = lit && lit[s]; segs[s].setAttribute('opacity', on ? 1 : 0.16); }
    } };
  };
  R.resistor = function (g, part) {
    const span = (part.props && part.props.span) || 3, D = span * P;
    const bl = Math.min(6.4, D - 1.3), bx = (D - bl) / 2;
    legs(g, [[0, 0, bx + 0.3, 0], [bx + bl - 0.3, 0, D, 0]], 0.5);
    el('path', { d: 'M' + bx + ' -0.9 q-0.7 0.1 -0.7 0.9 q0 0.8 0.7 0.9 h' + bl + ' q0.7 -0.1 0.7 -0.9 q0 -0.8 -0.7 -0.9z', fill: 'url(#resBody)', stroke: '#8a7348', 'stroke-width': 0.12, transform: 'translate(0 0.0)' }, g);
    el('path', { d: 'M' + (bx + 0.2) + ' -0.55 h' + (bl - 0.4), stroke: 'rgba(255,255,255,.45)', 'stroke-width': 0.25, 'stroke-linecap': 'round' }, g);
    const bands = PR.bandColors(+part.props.value), pos = [0.17, 0.31, 0.45, 0.8];
    const cols = bands.concat([UI.BAND_GOLD]);
    cols.forEach((c, i) => el('rect', { x: bx + pos[i] * bl - 0.3, y: -0.9, width: 0.6, height: 1.8, fill: c }, g));
    return { update() { } };
  };
  R.cap_ceramic = function (g, part) {
    legs(g, [[0, 0, 0.2, -2.0], [P, 0, P - 0.2, -2.0]], 0.5);
    const blue = +part.props.value >= 1e-6;
    el('path', { d: 'M-1.3 -2.4 Q-1.9 -6.5 1.27 -6.6 Q4.4 -6.5 3.8 -2.4z', fill: 'url(#' + (blue ? 'capBlue' : 'capYel') + ')', stroke: blue ? '#244a85' : '#8d6616', 'stroke-width': 0.15 }, g);
    const tg = g;
    T(tg, UI.Compat.fmtShort(+part.props.value), 1.27, -3.7, 1.25, '#3a2a05', { 'font-weight': 700 });
    return { update() { } };
  };
  R.cap_elec = function (g, part) {
    const cx = P / 2, cy = -3.7, r = 2.7;
    legs(g, [[0, 0, 0, -1.6], [P, 0, P, -1.6]], 0.5);
    el('circle', { cx, cy, r, fill: 'url(#canBlue)', stroke: '#0e1b3a', 'stroke-width': 0.18 }, g);
    const xc = cx + 0.7, hc = Math.sqrt(r * r - 0.7 * 0.7);
    el('path', { d: 'M' + xc + ' ' + (cy - hc) + 'A' + r + ' ' + r + ' 0 0 1 ' + xc + ' ' + (cy + hc) + 'z', fill: '#cfd6e6', opacity: 0.9 }, g);
    for (let i = -1; i <= 1; i++) T(g, '\u2212', cx + 1.55, cy + i * 1.2 + 0.4, 1.0, '#223', { 'font-weight': 700 });
    T(g, '+', cx - 1.5, cy - 1.7, 1.2, '#cfd6e6', { 'font-weight': 700 });
    T(g, UI.Compat.fmtShort(+part.props.value) + 'F', cx - 0.6, cy + 0.5, 0.9, '#e6ebf5', { 'font-weight': 600 });
    return { update() { } };
  };
  R.led = function (g, part, def, ctx) {
    const cx = P / 2, cy = -3.4, ck = part.props.color || 'red', col = UI.LED_COLORS[ck] || UI.LED_COLORS.red;
    legs(g, [[0, 0, 0, -1.4], [P, 0, P, -1.4]], 0.5);
    const glow = el('circle', { cx, cy, r: 8, fill: 'url(#glow_' + (UI.LED_COLORS[ck] ? ck : 'red') + ')', opacity: 0, 'pointer-events': 'none' }, g);
    el('path', { d: 'M' + (cx + 2.75) + ' ' + (cy - 2.0) + 'L' + (cx + 2.75) + ' ' + (cy + 2.0) + 'A3.1 3.1 0 1 1 ' + (cx + 2.75) + ' ' + (cy - 2.0) + 'z', fill: 'rgba(230,230,230,.35)', stroke: '#8d8d8d', 'stroke-width': 0.18 }, g);
    const dome = el('circle', { cx, cy, r: 2.35, fill: col, opacity: 0.38, stroke: 'rgba(0,0,0,.35)', 'stroke-width': 0.12 }, g);
    el('ellipse', { cx: cx - 0.7, cy: cy - 0.9, rx: 0.8, ry: 0.5, fill: 'rgba(255,255,255,.55)' }, g);
    let last = null;
    return { update(view) {
      const lit = !!(view && view.lit);
      if (lit === last) return; last = lit;
      dome.setAttribute('opacity', lit ? 1 : 0.38); glow.setAttribute('opacity', lit ? 1 : 0);
    } };
  };
  R.diode = function (g, part, def) {
    const span = (part.props && part.props.span) || 4, D = span * P, look = def && def.look;
    const bl = look === 'rectifier' ? 5.0 : 4.2, bx = (D - bl) / 2, hh = look === 'rectifier' ? 1.3 : 0.95;
    const body = look === 'rectifier' ? '#1c1c1e' : look === 'zener' ? '#c9562d' : '#e08a2a', band = look === 'rectifier' ? '#cfd3da' : '#161616';
    legs(g, [[0, 0, bx, 0], [bx + bl, 0, D, 0]], 0.5);
    el('rect', { x: bx, y: -hh, width: bl, height: 2 * hh, rx: 0.5, fill: body, opacity: look === 'rectifier' ? 1 : 0.88, stroke: '#7b4a10', 'stroke-width': 0.12 }, g);
    el('rect', { x: bx + bl - 1.0, y: -hh, width: 0.55, height: 2 * hh, fill: band }, g);
    el('rect', { x: bx + 0.4, y: -0.6, width: bl - 2.0, height: 0.28, rx: 0.14, fill: 'rgba(255,255,255,.5)' }, g);
    return { update() { } };
  };
  R.button = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -1.0], [2 * P, 0, 2 * P, -1.0], [0, -3 * P, 0, -3 * P + 1.0], [2 * P, -3 * P, 2 * P, -3 * P + 1.0]], 0.7);
    const cx = P, cy = -3 * P / 2;
    el('rect', { x: cx - 3.1, y: cy - 3.1, width: 6.2, height: 6.2, rx: 0.5, fill: '#cdd1d8', stroke: '#6f747c', 'stroke-width': 0.18 }, g);
    el('rect', { x: cx - 2.55, y: cy - 2.55, width: 5.1, height: 5.1, rx: 0.4, fill: '#2a2c31' }, g);
    [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]].forEach(o => el('circle', { cx: cx + o[0], cy: cy + o[1], r: 0.35, fill: '#9aa0a8' }, g));
    const cap = el('circle', { cx, cy, r: 1.95, fill: 'url(#btnCap)', stroke: '#15161a', 'stroke-width': 0.2 }, g);
    const hi = el('circle', { cx: cx - 0.5, cy: cy - 0.5, r: 0.6, fill: 'rgba(255,255,255,.28)' }, g);
    if (part.props.label) T(upright(g, ctx.rot, cx, cy), part.props.label, cx, cy - 4.6, 1.3, '#7a5200', { 'font-weight': 700 });
    let last = null;
    return { update() {
      const p = !!part.props.pressed; if (p === last) return; last = p;
      cap.setAttribute('r', p ? 1.75 : 1.95); cap.setAttribute('fill', p ? '#1e2024' : 'url(#btnCap)'); cap.setAttribute('transform', p ? 'translate(0.12 0.12)' : '');
      hi.setAttribute('opacity', p ? 0 : 1);
    } };
  };
  R.spdt = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -1.2], [P, 0, P, -1.2], [2 * P, 0, 2 * P, -1.2]], 0.6);
    const x0 = -1.9, w = 2 * P + 3.8;
    el('rect', { x: x0, y: -5.2, width: w, height: 4.0, rx: 0.5, fill: '#b9bec6', stroke: '#6a6f77', 'stroke-width': 0.2 }, g);
    el('rect', { x: x0 + 0.6, y: -4.0, width: w - 1.2, height: 1.6, rx: 0.4, fill: '#1c1d20' }, g);
    const lever = el('rect', { x: 0, y: -4.9, width: 2.3, height: 3.4, rx: 0.4, fill: '#2d3036', stroke: '#0c0c0e', 'stroke-width': 0.15 }, g);
    const ridge = el('path', { d: '', stroke: '#7b808a', 'stroke-width': 0.2 }, g);
    T(upright(g, ctx.rot, P, -3), part.props.label || '', P, -6.0, 1.3, '#7a5200', { 'font-weight': 700 });
    let last = null;
    return { update() {
      const pos = part.props.pos ? 1 : 0; if (pos === last) return; last = pos;
      const lx = pos ? P * 1.5 - 0.0 : P * 0.5 - 0.0;
      lever.setAttribute('x', lx - 0.2 + (pos ? 0.0 : 0)); ridge.setAttribute('d', 'M' + (lx + 0.3) + ' -4.3v2.2M' + (lx + 1.1) + ' -4.3v2.2M' + (lx + 1.9) + ' -4.3v2.2');
    } };
  };
  R.pot = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -1.3], [P, 0, P, -1.3], [2 * P, 0, 2 * P, -1.3]], 0.6);
    el('rect', { x: -2.3, y: -10.9, width: 9.7, height: 9.7, rx: 0.9, fill: 'url(#potBlue)', stroke: '#15356e', 'stroke-width': 0.2 }, g);
    const cx = P, cy = -6.05;
    el('circle', { cx, cy, r: 3.5, fill: '#1a3c78', opacity: 0.55 }, g);
    el('circle', { cx, cy, r: 3.0, fill: 'url(#brass)', stroke: '#6d5a1c', 'stroke-width': 0.2 }, g);
    const slot = el('rect', { x: -3.0, y: -0.32, width: 6.0, height: 0.64, rx: 0.2, fill: '#2b2411' }, el('g', { transform: 'translate(' + cx + ' ' + cy + ')' }, g));
    const sg = slot.parentNode;
    const tg = upright(g, ctx.rot, cx, cy);
    T(tg, UI.Compat.fmtShort(+part.props.value), cx, -1.7, 1.15, '#dfe9ff', { 'font-weight': 700 });
    let last = null;
    return { update() {
      const pos = +part.props.pos; if (pos === last) return; last = pos;
      sg.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(' + (-135 + pos * 270 - 90).toFixed(1) + ')');
    } };
  };
  R.to92 = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -1.4], [P, 0, P, -1.4], [2 * P, 0, 2 * P, -1.4]], 0.5);
    const cx = P;
    el('path', { d: 'M' + (cx - 2.5) + ' -1.2 L' + (cx + 2.5) + ' -1.2 L' + (cx + 2.5) + ' -3 A2.5 2.9 0 0 0 ' + (cx - 2.5) + ' -3z', fill: 'url(#epoxy)', stroke: '#050505', 'stroke-width': 0.2 }, g);
    el('path', { d: 'M' + (cx - 2.2) + ' -1.35h4.4', stroke: 'rgba(255,255,255,.2)', 'stroke-width': 0.3 }, g);
    const tg = upright(g, ctx.rot, cx, -3);
    T(tg, def.name.split(' ')[1] || def.name, cx, -2.55, 1.1, '#d9dade', { 'font-weight': 600 });
    T(tg, part.id, cx, -3.85, 1.05, '#9aa0aa');
    return { update() { } };
  };
  R.buzzer = function (g, part, def, ctx) {
    const cx = 1.5 * P, cy = -3.6;
    legs(g, [[0, 0, 0, -1], [3 * P, 0, 3 * P, -1]], 0.6);
    const rings = [];
    for (let i = 0; i < 3; i++) rings.push(el('circle', { cx, cy, r: 6 + i * 2.2, fill: 'none', stroke: '#ffcc33', 'stroke-width': 0.4, opacity: 0, class: 'buzz-ring r' + i }, g));
    el('circle', { cx, cy, r: 6.1, fill: '#0b0b0c', stroke: '#2b2b2f', 'stroke-width': 0.3 }, g);
    el('circle', { cx, cy, r: 5.4, fill: 'url(#epoxy)' }, g);
    el('circle', { cx, cy, r: 1.0, fill: '#050505', stroke: '#444', 'stroke-width': 0.15 }, g);
    const tg = upright(g, ctx.rot, cx, cy);
    T(tg, '+', cx - 3.3, cy - 2.8, 2.0, '#ff5a4a', { 'font-weight': 800 });
    T(tg, 'BUZZER', cx, cy + 3.8, 1.1, '#8c919b'); T(tg, part.id, cx, cy + 2.3, 1.1, '#6d727c');
    let last = null;
    return { update(view) {
      const on = !!(view && view.on); if (on === last) return; last = on;
      rings.forEach(r => r.setAttribute('class', 'buzz-ring r' + rings.indexOf(r) + (on ? ' on' : '')));
      if (!on) rings.forEach(r => r.setAttribute('opacity', 0));
    } };
  };
  R.sip = function (g, part, def, ctx) {
    const L = 8 * P;
    legs(g, def.pins.map((p, i) => [i * P, -0.3, i * P, 0.3]).concat(def.pins.map((p, i) => [i * P, -0.8, i * P, 0.3])), 0.6);
    el('rect', { x: -1.27, y: -3.4, width: L + 2.54, height: 2.6, rx: 0.4, fill: 'url(#epoxy)', stroke: '#050505', 'stroke-width': 0.15 }, g);
    el('circle', { cx: 0, cy: -1.5, r: 0.45, fill: '#d9dade' }, g);
    const tg = upright(g, ctx.rot, L / 2, -2.1);
    T(tg, 'RN 9-pin  ' + UI.Compat.fmtShort(+part.props.value), L / 2, -1.7, 1.1, '#d9dade', { 'font-weight': 600 });
    return { update() { } };
  };
  R.psu = function (g, part, def, ctx) {
    el('rect', { x: 1, y: 2, width: PSU_W, height: PSU_H, rx: 3, fill: 'rgba(0,0,0,.3)' }, g);
    el('rect', { x: 0, y: 0, width: PSU_W, height: PSU_H, rx: 3, fill: 'url(#psuBody)', stroke: '#0d1015', 'stroke-width': 0.4 }, g);
    el('rect', { x: 1.2, y: 1.2, width: PSU_W - 2.4, height: 1, fill: 'rgba(255,255,255,.12)' }, g);
    const tg = upright(g, ctx.rot, PSU_W / 2, PSU_H / 2);
    T(tg, 'DC SUPPLY  5 V / 2 A', PSU_W / 2, 6.5, 2.7, '#d6dbe4', { 'font-weight': 700 });
    T(tg, part.id, PSU_W / 2, 10.6, 1.9, '#8a93a1');
    el('rect', { x: 32, y: 12.5, width: 14, height: 6.5, rx: 1.2, fill: '#15181d', stroke: '#566', 'stroke-width': 0.2, class: 'psu-sw', 'data-act': 'psu' }, g);
    const knob = el('rect', { x: 33, y: 13.5, width: 6, height: 4.5, rx: 1, fill: '#bbb', class: 'psu-sw', 'data-act': 'psu' }, g);
    const led = el('circle', { cx: 8, cy: 15.8, r: 1.9, fill: '#16d04a', opacity: 0.25 }, g);
    const ledGlow = el('circle', { cx: 8, cy: 15.8, r: 5, fill: 'url(#glow_green)', opacity: 0 }, g);
    T(tg, 'ON', 14.5, 16.7, 1.8, '#9fe0b0', { 'text-anchor': 'start', 'font-weight': 700 });
    [[PSU_PINS[1], '#d8362e', '+5V'], [PSU_PINS[2], '#25282d', 'GND']].forEach(([p, c, name]) => {
      el('circle', { cx: p[0], cy: p[1], r: 4.1, fill: '#1a1d22', stroke: '#6a717c', 'stroke-width': 0.25 }, g);
      el('circle', { cx: p[0], cy: p[1], r: 3.1, fill: c, stroke: 'rgba(255,255,255,.35)', 'stroke-width': 0.2 }, g);
      el('circle', { cx: p[0], cy: p[1], r: 1.2, fill: '#0a0a0a' }, g);
      T(tg, name, p[0], p[1] - 5.6, 2.0, '#dfe3ea', { 'font-weight': 700 });
    });
    let last = null;
    return { update() {
      const on = part.props.on !== false; if (on === last) return; last = on;
      led.setAttribute('opacity', on ? 1 : 0.2); ledGlow.setAttribute('opacity', on ? 1 : 0);
      knob.setAttribute('x', on ? 39 : 33); knob.setAttribute('fill', on ? '#e8e8e8' : '#777');
    } };
  };

  /* ---------- catalog v2 renderers (true scale, mm; origin = pin 1) ---------- */
  const fmtF = f => f >= 1e6 ? +(f / 1e6).toPrecision(4) + 'MHz' : f >= 1e3 ? +(f / 1e3).toPrecision(4) + 'kHz' : f + 'Hz';
  R.to220 = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -3.2], [P, 0, P, -3.2], [2 * P, 0, 2 * P, -3.2]], 0.7);
    const cx = P;
    el('rect', { x: cx - 5.1, y: -18.5, width: 10.2, height: 7.2, rx: 0.4, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.2 }, g);
    el('circle', { cx, cy: -15.2, r: 1.8, fill: '#3c4047', stroke: '#9aa0a8', 'stroke-width': 0.2 }, g);
    el('rect', { x: cx - 5.1, y: -11.6, width: 10.2, height: 8.6, rx: 0.5, fill: 'url(#epoxy)', stroke: '#050505', 'stroke-width': 0.2 }, g);
    const tg = upright(g, ctx.rot, cx, -7);
    T(tg, def.label || part.type, cx, -7.6, 1.5, '#d9dade', { 'font-weight': 700 });
    T(tg, part.id, cx, -5.2, 1.2, '#9aa0aa');
    return { update() { } };
  };
  R.inductor = function (g, part) {
    const span = (part.props && part.props.span) || 4, D = span * P, bl = Math.min(7, D - 1.4), bx = (D - bl) / 2;
    legs(g, [[0, 0, bx + 0.3, 0], [bx + bl - 0.3, 0, D, 0]], 0.5);
    el('rect', { x: bx, y: -1.1, width: bl, height: 2.2, rx: 1.0, fill: '#5f8f5a', stroke: '#2f4d2c', 'stroke-width': 0.12 }, g);
    const bands = PR.bandColors(+part.props.value * 1e6);
    bands.concat([UI.BAND_SILVER]).forEach((c, i) => el('rect', { x: bx + [0.2, 0.34, 0.48, 0.8][i] * bl - 0.3, y: -1.1, width: 0.6, height: 2.2, fill: c }, g));
    el('path', { d: 'M' + (bx + 0.4) + ' -0.7h' + (bl - 0.8), stroke: 'rgba(255,255,255,.35)', 'stroke-width': 0.25, 'stroke-linecap': 'round' }, g);
    return { update() { } };
  };
  R.potpanel = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -2.4], [2 * P, 0, 2 * P, -2.4], [4 * P, 0, 4 * P, -2.4]], 0.7);
    const cx = 2 * P, cy = -10.5;
    el('rect', { x: cx - 8, y: cy - 8, width: 16, height: 8.5, rx: 0.6, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.2 }, g);
    el('rect', { x: cx - 8, y: cy - 0.5, width: 16, height: 8.2, rx: 0.8, fill: '#2d5a3a', stroke: '#173321', 'stroke-width': 0.2 }, g);
    el('circle', { cx, cy, r: 5.2, fill: '#20232a', stroke: '#0b0c0e', 'stroke-width': 0.3 }, g);
    el('circle', { cx, cy, r: 3.6, fill: '#3a3e47' }, g);
    const sg = el('g', {}, g);
    el('rect', { x: -0.4, y: -4.6, width: 0.8, height: 3.2, rx: 0.3, fill: '#F5EFE5' }, sg);
    T(upright(g, ctx.rot, cx, cy + 6), UI.Compat.fmtShort(+part.props.value), cx, cy + 6.2, 1.3, '#d7e6da', { 'font-weight': 700 });
    let last = null;
    return { update() {
      const pos = +part.props.pos; if (pos === last) return; last = pos;
      sg.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(' + (-135 + pos * 270).toFixed(1) + ')');
    } };
  };
  R.toggle = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -1.6], [2 * P, 0, 2 * P, -1.6], [4 * P, 0, 4 * P, -1.6]], 0.7);
    const cx = 2 * P;
    el('rect', { x: cx - 6.5, y: -9.4, width: 13, height: 7.8, rx: 0.6, fill: '#1d1e22', stroke: '#050505', 'stroke-width': 0.2 }, g);
    el('circle', { cx, cy: -5.5, r: 3.0, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.2 }, g);
    const lever = el('path', { d: '', stroke: '#d6dbe2', 'stroke-width': 1.4, 'stroke-linecap': 'round' }, g);
    const tip = el('circle', { r: 1.1, fill: '#eef1f5', stroke: '#8a9099', 'stroke-width': 0.15 }, g);
    T(upright(g, ctx.rot, cx, -10.6), part.props.label || '', cx, -10.6, 1.3, '#7a5200', { 'font-weight': 700 });
    let last = null;
    return { update() {
      const pos = part.props.pos ? 1 : 0; if (pos === last) return; last = pos;
      const ex = cx + (pos ? 3.2 : -3.2); lever.setAttribute('d', 'M' + cx + ' -5.5L' + ex + ' -10'); tip.setAttribute('cx', ex); tip.setAttribute('cy', -10);
    } };
  };
  R.keypad = function (g, part, def, ctx) {
    const n = 8, W = 30, x0 = (n - 1) * P / 2 - W / 2, y0 = -33;
    legs(g, def.pins.map((p, i) => [i * P, 0, i * P, -2.6]), 0.6);
    el('rect', { x: -1.3, y: -3.4, width: (n - 1) * P + 2.6, height: 2.2, rx: 0.3, fill: '#151517' }, g);
    el('rect', { x: x0, y: y0, width: W, height: 29.5, rx: 1.2, fill: '#1f2633', stroke: '#0c1016', 'stroke-width': 0.3 }, g);
    const keys = {}, K = def.keys;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const k = K[r][c], kx = x0 + 1.6 + c * 6.9, ky = y0 + 1.6 + r * 6.9;
      const isLetter = /[A-D]/.test(k);
      keys[k] = el('rect', { x: kx, y: ky, width: 5.8, height: 5.8, rx: 0.9, fill: isLetter ? '#8e2c3f' : '#e9e4da', stroke: '#0c1016', 'stroke-width': 0.2, 'data-key': k, class: 'kp-key' }, g);
      const t = T(g, k, kx + 2.9, ky + 3.9, 2.6, isLetter ? '#F5EFE5' : '#292326', { 'font-weight': 700 }); t.setAttribute('pointer-events', 'none');
    }
    let last = null;
    return { update(view) {
      const k = (view && view.key) || part.props.key || ''; if (k === last) return;
      if (last && keys[last]) keys[last].setAttribute('transform', ''); if (last && keys[last]) keys[last].setAttribute('opacity', 1);
      if (k && keys[k]) { keys[k].setAttribute('opacity', 0.55); }
      last = k;
    } };
  };
  R.lcd = function (g, part, def, ctx) {
    legs(g, def.pins.map((p, i) => [i * P, 0, i * P, -2.4]), 0.6);
    const x0 = -8, w = 80, y0 = -38.5, h = 36;
    el('rect', { x: x0, y: y0, width: w, height: h, rx: 1, fill: '#1d6b45', stroke: '#0f3d27', 'stroke-width': 0.3 }, g);
    for (let i = 0; i < 16; i++) el('circle', { cx: i * P, cy: -4.2, r: 0.75, fill: '#d9b866', stroke: '#8c6f2a', 'stroke-width': 0.15 }, g);
    el('rect', { x: x0 + 4, y: y0 + 6, width: w - 8, height: 22, rx: 0.8, fill: '#151515' }, g);
    el('rect', { x: x0 + 7, y: y0 + 9.5, width: w - 14, height: 15, fill: '#9fb73a' }, g);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) el('rect', { x: x0 + 8.2 + c * 4.0, y: y0 + 10.8 + r * 6.6, width: 3.2, height: 5.4, fill: '#8fa632' }, g);
    const tg = upright(g, ctx.rot, x0 + w / 2, y0 + h / 2);
    T(tg, 'LCD 16\u00d72  HD44780', x0 + w / 2, y0 + 4.2, 2.0, '#e9f1e4', { 'font-weight': 700 });
    T(tg, part.id + ' \u00b7 placement only (not simulated)', x0 + w / 2, y0 + 31.6, 1.6, '#cfe3d5');
    return { update() { } };
  };
  R.speaker = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -2.2], [4 * P, 0, 4 * P, -2.2]], 0.7);
    const cx = 2 * P, cy = -16.5;
    el('circle', { cx, cy, r: 14, fill: '#2a2d33', stroke: '#0b0c0e', 'stroke-width': 0.4 }, g);
    el('circle', { cx, cy, r: 11.5, fill: '#16181c' }, g);
    for (let i = 0; i < 4; i++) el('circle', { cx, cy, r: 3 + i * 2.2, fill: 'none', stroke: '#2c3037', 'stroke-width': 0.5 }, g);
    const tg = upright(g, ctx.rot, cx, cy);
    T(tg, '8\u03a9 0.5W', cx, cy + 0.6, 2.0, '#9aa0aa', { 'font-weight': 700 }); T(tg, part.id, cx, cy + 3.2, 1.4, '#6d727c');
    return { update() { } };
  };
  R.motor = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -2.2], [4 * P, 0, 4 * P, -2.2]], 0.7);
    const cx = 2 * P;
    el('rect', { x: cx - 10, y: -18, width: 20, height: 15.5, rx: 2.5, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.25 }, g);
    el('rect', { x: cx - 10, y: -5.5, width: 20, height: 3, fill: '#2a2d33' }, g);
    el('rect', { x: cx - 0.6, y: -23, width: 1.2, height: 5.2, fill: '#c9ced6' }, g);
    const fan = el('g', { transform: 'translate(' + cx + ' -24)' }, g);
    el('path', { d: 'M-5 -0.9h10v1.8h-10z', fill: '#A65C70' }, fan);
    el('circle', { r: 1.2, fill: '#5B172F' }, fan);
    T(upright(g, ctx.rot, cx, -11), part.id, cx, -10.4, 1.8, '#3b3f46', { 'font-weight': 700 });
    let last = null;
    return { update(view) { const on = !!(view && view.on); if (on === last) return; last = on; fan.setAttribute('class', on ? 'spin' : ''); } };
  };
  R.battery = function (g, part, def, ctx) {
    el('rect', { x: 1.5, y: 9.5, width: 49, height: 25, rx: 2.5, fill: 'rgba(0,0,0,.3)' }, g);
    el('rect', { x: 0, y: 8, width: 49, height: 25, rx: 2.5, fill: '#1e1f24', stroke: '#050505', 'stroke-width': 0.3 }, g);
    el('rect', { x: 0, y: 8, width: 18, height: 25, rx: 2.5, fill: '#A65C70' }, g);
    const tg = upright(g, ctx.rot, 26, 18);
    T(tg, '9V', 9, 23, 6, '#F5EFE5', { 'font-weight': 800 }); T(tg, 'PP3  ' + part.id, 33, 15.5, 2.2, '#c5c8cf', { 'font-weight': 700 });
    T(tg, 'not simulated', 33, 19, 1.7, '#9aa0aa');
    [[PSU_PINS[1], '#d8362e', '+'], [PSU_PINS[2], '#25282d', '\u2212']].forEach(([p, c, s]) => {
      el('circle', { cx: p[0], cy: p[1], r: 2.8, fill: c, stroke: '#9aa0aa', 'stroke-width': 0.3 }, g);
      T(tg, s, p[0], p[1] + 1.1, 3, '#fff', { 'font-weight': 800 });
    });
    return { update() { } };
  };
  R.term1 = function (g, part, def, ctx) {
    const vcc = def.source === 'vcc', col = vcc ? '#d8362e' : '#25282d';
    legs(g, [[0, 0, 0, -1.8]], 0.8);
    el('circle', { cx: 0, cy: -4.4, r: 3.0, fill: col, stroke: '#0c0c0e', 'stroke-width': 0.25 }, g);
    el('circle', { cx: 0, cy: -4.4, r: 1.3, fill: '#c9ced6', stroke: '#6d737c', 'stroke-width': 0.15 }, g);
    const tg = upright(g, ctx.rot, 0, -9); T(tg, vcc ? '+5V' : 'GND', 0, -8.3, 1.7, vcc ? '#b3231b' : '#292326', { 'font-weight': 800 });
    return { update() { } };
  };
  R.xtal = function (g, part, def, ctx) {
    legs(g, [[0, 0, 0, -1.6], [2 * P, 0, 2 * P, -1.6]], 0.5);
    el('rect', { x: P - 5.5, y: -5.9, width: 11, height: 4.3, rx: 2.1, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.2 }, g);
    T(upright(g, ctx.rot, P, -3.7), fmtF(+part.props.freq), P, -3.2, 1.5, '#3b3f46', { 'font-weight': 700 });
    return { update() { } };
  };
  R.osc = function (g, part, def, ctx) {
    el('rect', { x: -1.9, y: -9.5, width: 11.4, height: 11.4, rx: 1.2, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.25 }, g);
    el('rect', { x: -1.2, y: -8.8, width: 10, height: 10, rx: 0.9, fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 0.2 }, g);
    el('path', { d: 'M-1.9 -9.5 l2.6 0 l-2.6 2.6z', fill: '#3b3f46' }, g);
    const tg = upright(g, ctx.rot, 1.5 * P, -1.5 * P);
    const ft = T(tg, '', 1.5 * P, -3.6, 1.7, '#292326', { 'font-weight': 800 });
    T(tg, 'CLOCK  ' + part.id, 1.5 * P, -5.8, 1.2, '#4c5058', { 'font-weight': 700 });
    return { update() { ft.textContent = fmtF(+part.props.freq || 1); } };
  };
  R.termblock = function (g, part, def, ctx) {
    el('rect', { x: -2.6, y: -8.5, width: 2 * P + 5.2, height: 7.8, rx: 0.5, fill: '#2c6db5', stroke: '#173d66', 'stroke-width': 0.25 }, g);
    [0, 2 * P].forEach(x => { el('circle', { cx: x, cy: -4.6, r: 1.7, fill: 'url(#metal)', stroke: '#6d737c', 'stroke-width': 0.2 }, g); el('path', { d: 'M' + (x - 1.2) + ' -4.6h2.4', stroke: '#3b3f46', 'stroke-width': 0.4 }, g); });
    return { update() { } };
  };
  R.header = function (g, part, def, ctx) {
    const n = def.pins.length;
    el('rect', { x: -1.27, y: -1.27, width: n * P, height: 2.54, fill: '#151517', stroke: '#050505', 'stroke-width': 0.15 }, g);
    for (let i = 0; i < n; i++) el('rect', { x: i * P - 0.32, y: -0.32, width: 0.64, height: 0.64, fill: '#d9b866' }, g);
    T(upright(g, ctx.rot, (n - 1) * P / 2, -2.2), part.id, (n - 1) * P / 2, -2.0, 1.2, '#cfd3da');
    return { update() { } };
  };
  R.ldr = function (g, part) {
    legs(g, [[0, 0, 0, -1.6], [2 * P, 0, 2 * P, -1.6]], 0.45);
    el('circle', { cx: P, cy: -4.4, r: 2.6, fill: '#d6b878', stroke: '#8c6f2a', 'stroke-width': 0.2 }, g);
    el('path', { d: 'M' + (P - 1.6) + ' -5.6h3.2v0.6h-3.2v0.6h3.2v0.6h-3.2v0.6h3.2', fill: 'none', stroke: '#b2362e', 'stroke-width': 0.3 }, g);
    return { update() { } };
  };

  /** Create the SVG group of a part (or ghost). Returns {g, update(view), setSelected(b), type}. */
  PR.create = function (project, part) {
    const def = Pt.defs[part.type]; if (!def) return null;
    const o = PR.origin(project, part); if (!o) return null;
    const g = el('g', { class: 'part p-' + def.render, 'data-pid': part.id, transform: 'translate(' + o.x + ' ' + o.y + ') rotate(' + (part.rot || 0) + ')' });
    el('title', null, g).textContent = part.id + ' \u2014 ' + def.name + (part.label ? ' (' + part.label + ')' : '');
    const inner = el('g', null, g);
    const inst = R[def.render](inner, part, def, { rot: part.rot || 0 });
    if (def.support === 'visual') g.setAttribute('class', g.getAttribute('class') + ' visual-only');
    let selBox = null, lastKey = null;
    return {
      g, id: part.id, part,
      update(view) {
        const key = JSON.stringify([view || null, part.props, part.label]);
        if (key === lastKey) return; lastKey = key; inst.update(view);
      },
      setSelected(on) {
        if (on && !selBox) {
          const bb = inner.getBBox();
          selBox = el('rect', { x: bb.x - 0.9, y: bb.y - 0.9, width: bb.width + 1.8, height: bb.height + 1.8, rx: 1, fill: 'none', stroke: '#C08A99', 'stroke-width': 0.45, 'stroke-dasharray': '1.2 0.8', 'pointer-events': 'none' }, g);
        }
        if (selBox) selBox.style.display = on ? '' : 'none';
      },
    };
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
