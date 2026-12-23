/* Lightweight SVG thumbnails of a project (boards, chips, parts, wires) for cards and lists.
 * Pure data -> markup; no simulator and no DOM measurement, so it is cheap enough for long lists. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, Pt = BB.Parts, Pr = BB.Project;
  const PSU_W = 40, PSU_H = 30;

  function holeW(p, ref) {
    const r = G.parseRef(ref); if (!r) return null;
    const b = p.boards.find(x => x.id === r.board); const xy = G.holeXY(r.hole); if (!b || !xy) return null;
    return { x: b.x + xy.x, y: b.y + xy.y };
  }
  function endW(p, e, pinCache) {
    if (e.hole) return holeW(p, e.hole);
    if (e.part) {
      const part = p.parts.find(x => x.id === e.part); if (!part) return null;
      if (Pt.defs[part.type] && Pt.defs[part.type].offboard) return { x: (part.x || 0) + PSU_W, y: (part.y || 0) + (e.pin === 1 ? 9 : 21) };
      const pins = pinCache(part); const h = pins[e.pin]; return h ? holeW(p, h.hole) : null;
    }
    return null;
  }
  const f = v => Math.round(v * 10) / 10;

  UI.Thumb = {
    /** SVG markup string. opts: {pad, detail:true|false, psu:false (default) crops to the boards} */
    svg(p, opts) {
      opts = opts || {};
      const pad = opts.pad == null ? 8 : opts.pad;
      const cache = new Map(), pinCache = part => { if (!cache.has(part.id)) cache.set(part.id, Pr.partPins(p, part)); return cache.get(part.id); };
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const grow = (x, y, w, h) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
      p.boards.forEach(b => grow(b.x, b.y, G.BOARD_W, G.BOARD_H));
      const psu = !!opts.psu;
      if (psu) p.parts.forEach(pt => { if (Pt.defs[pt.type] && Pt.defs[pt.type].offboard) grow(pt.x || 0, pt.y || 0, PSU_W, PSU_H); });
      if (x0 > x1) { x0 = 0; y0 = 0; x1 = G.BOARD_W; y1 = G.BOARD_H; }
      const vb = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map(f).join(' ');
      const out = [];
      // boards
      for (const b of p.boards) {
        const W = G.BOARD_W, H = G.BOARD_H, gy = G.Y0 + 8.5 * G.PITCH;
        out.push(`<g transform="translate(${b.x} ${b.y})"><rect width="${W}" height="${H}" rx="1.8" fill="#EDE6D8"/>`);
        out.push(`<rect x="1.2" y="${f(gy - 1.3)}" width="${W - 2.4}" height="2.6" fill="#CFC5B2"/>`);
        for (const [row, col] of [['TP', '#C2554C'], ['TN', '#4F6E9F'], ['BP', '#C2554C'], ['BN', '#4F6E9F']]) {
          const yy = G.Y0 + G.ROW_PY[row] * G.PITCH + (row.endsWith('P') ? -1.5 : 1.5);
          out.push(`<path d="M${G.X0 - 1} ${f(yy)}H${f(G.X0 + 62 * G.PITCH + 1)}" stroke="${col}" stroke-width=".35" opacity=".7"/>`);
        }
        if (opts.detail !== false) {
          let dots = '';
          for (const r of G.TERM_ROWS) { const yy = G.Y0 + G.ROW_PY[r] * G.PITCH; dots += `M${G.X0} ${f(yy)}H${f(G.X0 + 62 * G.PITCH)}`; }
          out.push(`<path d="${dots}" stroke="#B9AE9A" stroke-width=".9" stroke-dasharray=".9 1.64" opacity=".85"/>`);
        }
        out.push('</g>');
      }
      // parts
      for (const part of p.parts) {
        const d = Pt.defs[part.type]; if (!d) continue;
        if (d.offboard) {
          if (!psu) continue;
          out.push(`<rect x="${part.x || 0}" y="${part.y || 0}" width="${PSU_W}" height="${PSU_H}" rx="2" fill="#1A1517" stroke="#3B3336" stroke-width=".5"/>`);
          out.push(`<circle cx="${(part.x || 0) + PSU_W - 6}" cy="${(part.y || 0) + 9}" r="2.4" fill="#C2554C"/><circle cx="${(part.x || 0) + PSU_W - 6}" cy="${(part.y || 0) + 21}" r="2.4" fill="#0E0B0C"/>`);
          continue;
        }
        const pins = pinCache(part), pts = Object.values(pins).filter(Boolean).map(h => holeW(p, h.hole)).filter(Boolean);
        if (!pts.length) continue;
        let a = 1e9, bb = 1e9, c = -1e9, e = -1e9; pts.forEach(q => { a = Math.min(a, q.x); bb = Math.min(bb, q.y); c = Math.max(c, q.x); e = Math.max(e, q.y); });
        const k = d.render;
        if (k === 'dip' || k === 'dipsw') out.push(`<rect x="${f(a - 1.3)}" y="${f(bb + 0.9)}" width="${f(c - a + 2.6)}" height="${f(e - bb - 1.8)}" rx=".6" fill="${k === 'dip' ? '#1E1A1C' : '#B8433C'}"/>`);
        else if (k === 'seg7') out.push(`<rect x="${f(a - 1.6)}" y="${f(bb + 0.6)}" width="${f(c - a + 3.2)}" height="${f(e - bb - 1.2)}" rx=".6" fill="#151213"/><text x="${f((a + c) / 2)}" y="${f((bb + e) / 2 + 3.4)}" font-size="10" text-anchor="middle" fill="#C2554C" font-family="monospace" font-weight="700">8</text>`);
        else if (k === 'led') { const col = (UI.LED_COLORS || {})[part.props.color] || '#ff4040'; out.push(`<circle cx="${f((a + c) / 2)}" cy="${f((bb + e) / 2)}" r="2.3" fill="${col}" opacity=".9"/>`); }
        else if (k === 'button') out.push(`<rect x="${f(a - 0.8)}" y="${f(bb + 0.6)}" width="${f(c - a + 1.6)}" height="${f(e - bb - 1.2)}" rx=".5" fill="#2F2A2D"/><circle cx="${f((a + c) / 2)}" cy="${f((bb + e) / 2)}" r="1.6" fill="#6C6266"/>`);
        else if (k === 'spdt') out.push(`<rect x="${f(a - 1)}" y="${f(bb - 3.6)}" width="${f(c - a + 2)}" height="3" rx=".4" fill="#B9B2A6"/>`);
        else if (k === 'pot') out.push(`<rect x="${f(a - 1.5)}" y="${f(bb - 8)}" width="${f(c - a + 3)}" height="8" rx=".6" fill="#3E5F98"/>`);
        else if (k === 'to92' || k === 'buzzer') out.push(`<circle cx="${f((a + c) / 2)}" cy="${f((bb + e) / 2 - 1.5)}" r="${k === 'buzzer' ? 4.5 : 2}" fill="#1E1A1C"/>`);
        else {
          const col = k === 'resistor' ? '#D2B886' : k === 'cap_elec' ? '#35508F' : k === 'cap_ceramic' ? '#D9A93C' : k === 'diode' ? '#D98633' : '#8C8083';
          out.push(`<path d="M${f(a)} ${f(bb)}L${f(c)} ${f(e)}" stroke="#9A9387" stroke-width=".5"/><path d="M${f(a + (c - a) * .25)} ${f(bb + (e - bb) * .25)}L${f(a + (c - a) * .75)} ${f(bb + (e - bb) * .75)}" stroke="${col}" stroke-width="1.7" stroke-linecap="round"/>`);
        }
      }
      // wires on top
      for (const w of p.wires) {
        if (!psu && (w.a.part || w.b.part) && !(w.a.hole && w.b.hole)) { const pa = p.parts.find(x => x.id === (w.a.part || w.b.part)); if (pa && Pt.defs[pa.type] && Pt.defs[pa.type].offboard) continue; }
        const A = endW(p, w.a, pinCache), B = endW(p, w.b, pinCache); if (!A || !B) continue;
        const pts = [A].concat(w.points || [], [B]);
        const col = (UI.WIRE_COLORS || {})[w.color] || '#888';
        out.push(`<path d="M${pts.map(q => f(q.x) + ' ' + f(q.y)).join('L')}" fill="none" stroke="${col}" stroke-width=".75" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>`);
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${(p.title || 'Circuit').replace(/"/g, '')} preview">${out.join('')}</svg>`;
    },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
