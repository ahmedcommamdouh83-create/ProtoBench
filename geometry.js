/* MB-102 830-tie-point breadboard geometry (authoritative; designed by lead engineer).
 *
 * Physical: 165 x 55 mm, pitch 2.54 mm.
 * Grid coordinates are in pitch units: px = 0..62 (column number = px+1), py rows:
 *   TP (top +, red)   py=0      TN (top -, blue)  py=1
 *   a b c d e         py=3..7   (upper terminal strip)
 *   -- central DIP channel (0.3" = 3 pitches between e and f) --
 *   f g h i j         py=10..14 (lower terminal strip)
 *   BP (bottom +, red) py=16    BN (bottom -, blue) py=17
 * Terminal holes: 63 columns x 10 rows = 630. Rail holes: 4 rails x 50 = 200. Total 830.
 * Rail holes are in 10 groups of 5; hole k (1..50): g=floor((k-1)/5), i=(k-1)%5, px = 2 + 6g + i.
 *
 * Electrical (static) connectivity inside one board:
 *   column c, rows a-e  -> strip  "<board>:U<c>"
 *   column c, rows f-j  -> strip  "<board>:L<c>"
 *   each rail row is continuous over all 50 holes -> "<board>:TP" / ":TN" / ":BP" / ":BN"
 *   Rails are NOT connected to each other on the board; the user wires them.
 */
(function (BB) {
  const PITCH = 2.54;
  const BOARD_W = 165, BOARD_H = 55, BOARD_D = 8.5;
  const X0 = (BOARD_W - 62 * PITCH) / 2;          // x of column 1
  const Y0 = (BOARD_H - 17 * PITCH) / 2;          // y of TP row
  const ROW_PY = { TP: 0, TN: 1, a: 3, b: 4, c: 5, d: 6, e: 7, f: 10, g: 11, h: 12, i: 13, j: 14, BP: 16, BN: 17 };
  const TERM_ROWS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const RAILS = ['TP', 'TN', 'BP', 'BN'];
  const RAIL_INFO = {
    TP: { polarity: '+', color: 'red', side: 'top' },
    TN: { polarity: '-', color: 'blue', side: 'top' },
    BP: { polarity: '+', color: 'red', side: 'bottom' },
    BN: { polarity: '-', color: 'blue', side: 'bottom' },
  };
  const PY_ROW = {}; for (const k in ROW_PY) PY_ROW[ROW_PY[k]] = k;

  function railPx(k) { const g = Math.floor((k - 1) / 5), i = (k - 1) % 5; return 2 + 6 * g + i; }
  const RAIL_K_BY_PX = {}; for (let k = 1; k <= 50; k++) RAIL_K_BY_PX[railPx(k)] = k;

  /** Hole name at grid (px,py) or null if no hole there. */
  function holeAt(px, py) {
    if (!Number.isInteger(px) || !Number.isInteger(py)) return null;
    const row = PY_ROW[py];
    if (!row) return null;
    if (RAILS.includes(row)) { const k = RAIL_K_BY_PX[px]; return k ? row + k : null; }
    if (px < 0 || px > 62) return null;
    return row + (px + 1);
  }

  /** Parse a hole name -> {row, col|k, px, py, rail:boolean} or null. */
  function parseHole(name) {
    let m = /^(TP|TN|BP|BN)(\d+)$/.exec(name);
    if (m) { const k = +m[2]; if (k < 1 || k > 50) return null; return { row: m[1], k, px: railPx(k), py: ROW_PY[m[1]], rail: true }; }
    m = /^([a-j])(\d+)$/.exec(name);
    if (m) { const col = +m[2]; if (col < 1 || col > 63) return null; return { row: m[1], col, px: col - 1, py: ROW_PY[m[1]], rail: false }; }
    return null;
  }

  /** Board-local mm position of a hole center. */
  function holeXY(name) { const h = parseHole(name); if (!h) return null; return { x: X0 + h.px * PITCH, y: Y0 + h.py * PITCH }; }
  function gridXY(px, py) { return { x: X0 + px * PITCH, y: Y0 + py * PITCH }; }

  /** Static connectivity key of a hole within its board (without board prefix). */
  function stripOf(name) {
    const h = parseHole(name); if (!h) return null;
    if (h.rail) return h.row;
    return (TERM_ROWS.indexOf(h.row) < 5 ? 'U' : 'L') + h.col;
  }

  let _all = null;
  /** All 830 hole names of a board. */
  function allHoles() {
    if (_all) return _all;
    const out = [];
    for (const r of RAILS) for (let k = 1; k <= 50; k++) out.push(r + k);
    for (const r of TERM_ROWS) for (let c = 1; c <= 63; c++) out.push(r + c);
    _all = out; return out;
  }

  /** Nearest hole to a board-local mm point (for snapping); returns {name, dist}. */
  function nearestHole(x, y) {
    const px = Math.round((x - X0) / PITCH), py = Math.round((y - Y0) / PITCH);
    let best = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const n = holeAt(px + dx, py + dy); if (!n) continue;
      const p = holeXY(n); const d = Math.hypot(p.x - x, p.y - y);
      if (!best || d < best.dist) best = { name: n, dist: d };
    }
    return best;
  }

  /** Global hole reference string "B3.e12" helpers. */
  function ref(board, hole) { return board + '.' + hole; }
  function parseRef(r) { const i = r.indexOf('.'); if (i < 0) return null; return { board: r.slice(0, i), hole: r.slice(i + 1) }; }

  BB.Geometry = {
    PITCH, BOARD_W, BOARD_H, BOARD_D, X0, Y0, ROW_PY, PY_ROW, TERM_ROWS, RAILS, RAIL_INFO,
    railPx, holeAt, parseHole, holeXY, gridXY, stripOf, allHoles, nearestHole, ref, parseRef,
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
