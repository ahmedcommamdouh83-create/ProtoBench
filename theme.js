/* UI theme, shared state, event bus and inline SVG icons. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};

  UI.WIRE_COLORS = {
    red: '#d8362e', black: '#25282d', yellow: '#e9c41d', green: '#2fa84f', blue: '#2f6fd8',
    orange: '#ef8a1c', white: '#ecebe6', purple: '#8e4fc7', gray: '#8c929b', brown: '#7b4a27',
  };
  UI.WIRE_ORDER = ['red', 'black', 'yellow', 'green', 'blue', 'orange', 'white', 'purple', 'gray', 'brown'];
  UI.LED_COLORS = { red: '#ff2b2b', green: '#2bff5e', yellow: '#ffe62b', blue: '#2b7dff', white: '#f2f4ff', orange: '#ff8a1e' };
  UI.BAND_DIGIT = ['#111111', '#7b4a1a', '#d32f2f', '#f57c00', '#fbc02d', '#2e9b3e', '#1976d2', '#8e24aa', '#7a7a7a', '#fafafa'];
  UI.BAND_GOLD = '#c9a227'; UI.BAND_SILVER = '#b8bcc4';

  /* ---- event bus ---- */
  const handlers = {};
  UI.bus = {
    on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    emit(ev, d) { const l = handlers[ev]; if (l) for (const f of l.slice()) f(d); },
  };

  /* ---- shared mutable UI state ---- */
  UI.S = {
    project: null, sim: null,
    selection: null,            // {kind:'part'|'wire'|'board', id}
    tool: 'select',             // 'select' | 'wire' | 'probe'
    hover: null,                // {ref, board, hole}
    placing: null,              // {type, rot, armed}
    wireColor: 'red', wireColorPicked: false,
    muted: false, timeScale: 1,
  };
  UI.isLocked = function () { const s = UI.S.sim; return !!(s && s.state && s.state !== 'stopped'); };

  /* ---- icons (24x24 stroke icons) ---- */
  const P = {
    new: 'M6 3h8l4 4v14H6z M14 3v4h4', save: 'M12 4v10 M8 10l4 4 4-4 M5 19h14', open: 'M3 7h6l2 2h10v10H3z',
    undo: 'M9 8L4 13l5 5 M4 13h11a5 5 0 0 0 0-10h-3', redo: 'M15 8l5 5-5 5 M20 13H9a5 5 0 0 1 0-10h3',
    trash: 'M5 7h14 M9 7V4h6v3 M7 7l1 13h8l1-13', cursor: 'M5 3l14 8-6 2-2 6z',
    wire: 'M4 19L9 19L12 7L17 7L20 15', probe: 'M15 3l6 6-4 4-6-6z M11 11l-7 8 M4 19l2 1',
    play: 'M7 4l13 8-13 8z', pause: 'M7 4h3v16H7z M14 4h3v16h-3z', stop: 'M6 6h12v12H6z',
    reset: 'M5 12a7 7 0 1 0 2-5 M5 3v5h5', plus: 'M12 5v14 M5 12h14', minus: 'M5 12h14',
    fit: 'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5', board: 'M3 6h18v12H3z M3 12h18 M7 9h1 M11 9h1 M15 9h1 M7 15h1 M11 15h1 M15 15h1',
    rotate: 'M20 12a8 8 0 1 1-3-6 M20 3v5h-5', copy: 'M8 8h11v12H8z M5 16V4h11',
    sound: 'M4 9h4l5-4v14l-5-4H4z M16 9a4 4 0 0 1 0 6', mute: 'M4 9h4l5-4v14l-5-4H4z M17 9l5 6 M22 9l-5 6',
    lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', clear: 'M4 4l16 16 M20 4L4 20',
    chev: 'M8 10l4 4 4-4', arrow: 'M5 12h14 M13 6l6 6-6 6', download: 'M12 4v11 M7 10l5 5 5-5 M5 20h14', upload: 'M12 20V9 M7 13l5-5 5 5 M5 4h14',
    edit: 'M4 20h4L19 9l-4-4L4 16z M13 7l4 4', dup: 'M8 8h11v12H8z M5 16V4h11', disk: 'M5 4h11l3 3v13H5z M8 4v5h7V4 M8 14h8v6H8z',
    book: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z M4 20a2 2 0 0 0 2 1h13', chip: 'M7 7h10v10H7z M10 3v4 M14 3v4 M10 17v4 M14 17v4 M3 10h4 M3 14h4 M17 10h4 M17 14h4',
    folder: 'M3 6h6l2 2h10v11H3z', layers: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5', gauge: 'M4 18a8 8 0 1 1 16 0 M12 14l4-5', check: 'M5 12l5 5 9-10',
    grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z', wave: 'M3 15h4V8h5v8h5V9h4', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
    cursor2: 'M5 3l14 8-6 2-2 6z', ext: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6', search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M15 15l5 5', warn: 'M12 3l10 18H2z M12 10v5 M12 17v1',
  };
  const FILLED = { play: 1, stop: 1, pause: 1, bolt: 1 };
  UI.icon = function (name, size) {
    size = size || 16;
    const d = P[name] || '';
    return '<svg class="ic" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="' + (FILLED[name] ? 'currentColor' : 'none') +
      '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
