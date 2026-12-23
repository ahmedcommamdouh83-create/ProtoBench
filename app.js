/* Application wiring: DOM construction, layers, project lifecycle, toolbar. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, Pt = BB.Parts, S = UI.S, el = UI.el, h = UI.h;
  const App = UI.App = {};
  UI.L = {}; UI.partR = {};
  let autosaveTimer = null, diagTimer = null;
  const DYN = { seg7: 1, led: 1, buzzer: 1, motor: 1, keypad: 1 };

  /* ---------------- rendering ---------------- */
  App.renderAll = function () {
    const p = S.project, sel = S.selection;
    UI.BoardRender.render(UI.L.boards, p, sel && sel.kind === 'board' ? sel.id : null);
    UI.L.parts.textContent = ''; UI.partR = {};
    const ordered = p.parts.slice().sort((a, b) => (Pt.defs[a.type].offboard ? 0 : 1) - (Pt.defs[b.type].offboard ? 0 : 1));
    for (const part of ordered) {
      if (!Pt.defs[part.type]) continue;
      const r = UI.PartRender.create(p, part); if (!r) continue;
      UI.L.parts.appendChild(r.g); UI.partR[part.id] = r;
      if (sel && sel.kind === 'part' && sel.id === part.id) r.setSelected(true);
    }
    App.redrawWires(); App.refreshDynamic(true);
  };
  App.redrawWires = function () {
    const sel = S.selection;
    UI.WireRender.render(UI.L.wires, S.project, sel && sel.kind === 'wire' ? sel.id : null);
    renderHandles();
  };
  function renderHandles() {
    const L = UI.L.handles; L.textContent = '';
    const sel = S.selection; if (!sel || sel.kind !== 'wire' || UI.isLocked()) return;
    const w = S.project.wires.find(x => x.id === sel.id); if (!w) return;
    const a = UI.WireRender.endXY(S.project, w.a), b = UI.WireRender.endXY(S.project, w.b);
    (w.points || []).forEach((p, i) => el('circle', { cx: p.x, cy: p.y, r: 0.95, class: 'handle bend', 'data-handle': 'bend', 'data-wid': w.id, 'data-i': i }, L));
    if (a) el('circle', { cx: a.x, cy: a.y, r: 1.15, class: 'handle end', 'data-handle': 'end-a', 'data-wid': w.id }, L);
    if (b) el('circle', { cx: b.x, cy: b.y, r: 1.15, class: 'handle end', 'data-handle': 'end-b', 'data-wid': w.id }, L);
  }
  App.refreshDynamic = function (force) {
    if (!S.project) return;
    const sim = S.sim && S.sim.state !== 'stopped' && S.sim.partView ? S.sim : null;
    let buzz = false;
    for (const id in UI.partR) {
      const r = UI.partR[id], kind = Pt.defs[r.part.type].render;
      let view = null;
      if (sim && DYN[kind]) { view = sim.partView(id); if (view && view.on && kind === 'buzzer') buzz = true; }
      r.update(view);
    }
    UI.Audio.setOn(buzz);
  };

  /* ---------------- selection ---------------- */
  App.select = function (sel) {
    const old = S.selection; S.selection = sel;
    if (old && old.kind === 'part' && UI.partR[old.id]) UI.partR[old.id].setSelected(false);
    if (sel && sel.kind === 'part' && UI.partR[sel.id]) UI.partR[sel.id].setSelected(true);
    if ((old && old.kind === 'wire') || (sel && sel.kind === 'wire')) App.redrawWires();
    if ((old && old.kind === 'board') || (sel && sel.kind === 'board')) UI.BoardRender.render(UI.L.boards, S.project, sel && sel.kind === 'board' ? sel.id : null);
    UI.Panels.renderProps(); UI.bus.emit('selection', sel);
    const sw = document.getElementById('btn-del'); if (sw) sw.disabled = !sel;
  };

  /* ---------------- project lifecycle ---------------- */
  function selectionValid() {
    const s = S.selection; if (!s) return;
    const p = S.project, ok = s.kind === 'part' ? p.parts.some(x => x.id === s.id) : s.kind === 'wire' ? p.wires.some(x => x.id === s.id) : p.boards.some(x => x.id === s.id);
    if (!ok) S.selection = null;
  }
  App.scheduleAutosave = function () { clearTimeout(autosaveTimer); autosaveTimer = setTimeout(UI.Storage.autosave, 700); };
  function scheduleDiag() { clearTimeout(diagTimer); diagTimer = setTimeout(() => { if (!UI.isLocked()) UI.Panels.refreshDiag(); }, 350); }
  App.commit = function (label) {
    UI.History.commit(S.project); selectionValid();
    App.renderAll(); UI.Panels.renderProps(); UI.Panels.buildReadouts(); UI.Panels.refreshSignals(); scheduleDiag(); App.scheduleAutosave();
    const btn = document.getElementById('btn-del'); if (btn) btn.disabled = !S.selection;
    S.dirty = true; UI.bus.emit('project', label);
  };
  function restore(p) {
    S.project = UI.Compat.normalize(p); selectionValid();
    App.renderAll(); UI.Panels.renderProps(); UI.Panels.buildReadouts(); UI.Panels.refreshSignals(); scheduleDiag(); App.scheduleAutosave();
    S.dirty = true; UI.bus.emit('project', 'history');
  }
  App.undo = function () { if (UI.isLocked()) { UI.toast('Stop the simulation to edit', 'warn'); return; } const p = UI.History.undo(); if (p) restore(p); };
  App.redo = function () { if (UI.isLocked()) { UI.toast('Stop the simulation to edit', 'warn'); return; } const p = UI.History.redo(); if (p) restore(p); };
  App.loadProject = function (p, opts) {
    opts = opts || {};
    if (S.sim) UI.SimControls.stop();
    S.project = UI.Compat.normalize(p); S.selection = null;
    S.wsId = opts.wsId || null; S.dirty = false;
    UI.Interaction.cancelModes();
    UI.History.reset(S.project);
    App.renderAll(); UI.Panels.renderProps(); UI.Panels.buildReadouts(); UI.Panels.refreshSignals(); UI.Panels.refreshDiag(true);
    if (opts.fit !== false) App.fitAll();
    App.scheduleAutosave();
    App.updateTitle();
  };
  App.fitAll = function () {
    const p = S.project; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const add = (x, y, w, hh) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + hh); };
    p.boards.forEach(b => add(b.x, b.y, G.BOARD_W, G.BOARD_H));
    p.parts.forEach(pt => { if (Pt.defs[pt.type] && Pt.defs[pt.type].offboard) add(pt.x || 0, pt.y || 0, 52, 36); });
    if (x0 > x1) { x0 = 0; y0 = 0; x1 = G.BOARD_W; y1 = G.BOARD_H; }
    UI.Viewport.fit({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, 24);
  };
  function modified() { return UI.History.canUndo(); }
  /** New project dialog: always blank. Name + starting point (board + supply / board only / empty canvas). */
  App.newProject = function () {
    const name = h('input', { type: 'text', value: '', placeholder: 'e.g. Traffic light controller', id: 'np-name' });
    const opts = [['board-psu', 'One breadboard and a 5 V bench supply', 'An empty MB-102 board and an unwired supply. Recommended.'],
      ['board', 'One breadboard only', 'Add the supply or power terminals yourself from the library.'],
      ['empty', 'Empty canvas', 'No boards at all. Add breadboards when you need them.']];
    const list = h('div', { class: 'np-opts' }, opts.map(([v, t, d], i) => h('label', { class: 'np-opt' },
      h('input', { type: 'radio', name: 'np-start', value: v, checked: i === 0 }), h('span', {}, h('b', { text: t }), h('small', { text: d })))));
    const warn = S.dirty && S.project && (S.project.parts.length > 1 || S.project.wires.length)
      ? h('p', { class: 'np-warn', text: 'The project open now has unsaved changes. They stay in the autosave until the new project replaces it; save it to My Workspace first if you want to keep it.' }) : null;
    const body = h('div', { class: 'np' }, h('div', { class: 'np-l', text: 'Project name' }), name, h('div', { class: 'np-l', text: 'Start with' }), list, warn);
    UI.modal({ title: 'New project', body, buttons: [{ label: 'Cancel' }, { label: 'Create project', cls: 'primary', onClick: () => {
      const start = (list.querySelector('input[name=np-start]:checked') || {}).value || 'board-psu';     // read from the dialog's own nodes: it is already closed here
      App.createProject({ title: name.value, start });
    } }] });
    setTimeout(() => name.focus(), 30);
    name.addEventListener('keydown', e => { if (e.key === 'Enter') document.querySelector('.modal-btns .btn.primary').click(); });
  };
  /** Create and open a blank project without asking (used by the dialog, the shell and tests). */
  App.createProject = function (opts) {
    if (S.sim) UI.SimControls.stop();
    App.loadProject(BB.ProjectOps.createBlank(opts || {}), { fit: true });
    if (!S.project.boards.length) UI.Viewport.fit({ x: -20, y: -20, w: 200, h: 100 }, 40);
    UI.toast('New project \u201c' + S.project.title + '\u201d', 'ok');
  };
  /** Open an example from BB.Circuits (examples are optional starting points, never defaults). */
  App.loadExample = function (id) {
    const e = UI.Pages && UI.Pages.project(id); if (!e) { UI.toast('Example "' + id + '" is not available', 'warn'); return; }
    App.loadProject(UI.Compat.deepCopy(e.project));
  };
  /** Kept for compatibility: opens the Digital Clock example. */
  App.loadCircuit = function () {
    if (!BB.Circuits || !BB.Circuits.digitalClock) { UI.toast('The Digital Clock example is not available', 'warn'); return; }
    App.loadProject(UI.Compat.deepCopy(BB.Circuits.digitalClock));
  };
  /** Examples menu inside the simulator. */
  App.showExamples = function () {
    const list = UI.Pages.projects();
    const body = h('div', { class: 'exlist' }, list.map(e => h('button', { class: 'ex-item', 'data-ex': e.id, onclick: () => {
      document.getElementById('modal-root').classList.remove('open'); document.getElementById('modal-root').innerHTML = '';
      UI.Shell.openInSimulator(() => UI.Compat.deepCopy(e.project), {});
    } }, h('div', { class: 'ex-thumb', html: UI.Thumb.svg(e.project, { detail: false }) }),
      h('div', { class: 'ex-txt' }, h('b', { text: e.title }), h('small', { text: e.topic + ' \u00b7 ' + e.level })))));
    UI.modal({ title: 'Open an example', body: h('div', {}, h('p', { class: 'hint', text: 'Examples are optional starting points. They open as a separate project; New project always starts blank.' }), body), buttons: [{ label: 'Close' }] });
    document.querySelector('#modal-root .modal').classList.add('wide');
  };
  App.clearAll = function () {
    if (UI.isLocked()) { UI.toast('Stop the simulation first', 'warn'); return; }
    if (!confirm('Remove ALL parts and wires from every board?')) return;
    S.project.parts = S.project.parts.filter(p => Pt.defs[p.type].offboard); S.project.wires = []; S.project.labels = [];
    App.select(null); App.commit('Clear workspace');
  };
  App.addBoard = function () {
    if (UI.isLocked()) { UI.toast('Stop the simulation first', 'warn'); return; }
    const b = BB.ProjectOps.addBoard(S.project);          // first free slot, never overlapping
    App.select({ kind: 'board', id: b.id }); App.commit('Add board ' + b.id);
    App.fitAll();
    UI.toast('Added breadboard ' + b.id + ' (drag its edge to move it)', 'ok');
  };
  App.setTool = function (t) {
    if (UI.isLocked() && t === 'wire') { UI.toast('Wiring is locked while simulating', 'warn'); return; }
    S.tool = t; UI.Interaction.cancelModes(); document.getElementById('probe-tip').className = '';
    document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.getAttribute('data-tool') === t));
    document.getElementById('stage').setAttribute('class', 'tool-' + t);
    document.getElementById('status-hint').textContent = t === 'wire' ? 'Wire: click a hole / terminal to start, click empty space for bends, click a hole to finish. Esc cancels.' : t === 'probe' ? 'Probe: hover a hole while the simulation runs to read its logic level.' : 'Select: click parts/wires. Drag a part to move it. R rotates, Del deletes. Drag empty space to pan.';
  };

  /* ---------------- toolbar ---------------- */
  function btn(id, icon, label, fn, extra) {
    return h('button', Object.assign({ id, class: 'btn tb', title: (extra && extra.title) || label, html: UI.icon(icon) + (label ? '<span>' + label + '</span>' : ''), onclick: fn }, extra || {}));
  }
  function cbtn(id, icon, label, fn, extra) { return btn(id, icon, label, fn, Object.assign({ class: 'btn tb cmp' }, extra || {})); }
  const sep = () => h('span', { class: 'sep' });
  const grp = (label, ...items) => h('span', { class: 'tgroup' }, label ? h('span', { class: 'tgroup-l', text: label }) : null, ...items);
  function buildToolbar() {
    const r1 = document.getElementById('tb1'), r2 = document.getElementById('tb2');
    const WS = () => UI.Workspace;
    [grp('Project',
        cbtn('btn-new', 'new', 'New', App.newProject, { title: 'New empty project' }),
        cbtn('btn-ws-save', 'disk', 'Save', () => WS().saveCurrent(), { title: 'Save to My Workspace (Ctrl+S)' }),
        cbtn('btn-load', 'open', 'Open file', () => UI.Storage.openFileDialog(), { title: 'Open a .bbsim.json project file' }),
        cbtn('btn-save', 'download', 'Export', () => UI.Storage.save(), { title: 'Download project JSON (Ctrl+Shift+S)' })), sep(),
      grp('Circuit',
        btn('btn-board', 'board', 'Add breadboard', App.addBoard, { title: 'Add an MB-102 breadboard (placed automatically, no overlap)' }),
        cbtn('btn-clear', 'trash', 'Clear', App.clearAll, { title: 'Remove all parts and wires' }),
        cbtn('btn-examples', 'layers', 'Examples', () => App.showExamples(), { title: 'Open an example project (optional starting points)' })), sep(),
      grp('',
        btn('btn-undo', 'undo', '', () => App.undo(), { title: 'Undo (Ctrl+Z)' }), btn('btn-redo', 'redo', '', () => App.redo(), { title: 'Redo (Ctrl+Y)' })), sep(),
      grp('Tool', h('span', { class: 'seg' },
        btn('btn-sel', 'cursor', 'Select', () => App.setTool('select'), { 'data-tool': 'select', title: 'Select / move (V)' }),
        btn('btn-wire', 'wire', 'Wire', () => App.setTool('wire'), { 'data-tool': 'wire', title: 'Wire tool (W)' }),
        btn('btn-probe', 'probe', 'Probe', () => App.setTool('probe'), { 'data-tool': 'probe', title: 'Probe tool (P)' }))),
      grp('',
        cbtn('btn-rot', 'rotate', 'Rotate', () => UI.Interaction.rotateSelection(), { title: 'Rotate selected part (R)' }),
        cbtn('btn-del', 'trash', 'Delete', () => UI.Interaction.deleteSelection(), { title: 'Delete selection (Del)', disabled: true })), sep(),
      grp('View',
        btn('btn-zout', 'minus', '', () => UI.Viewport.zoomCenter(1 / 1.25), { title: 'Zoom out (-)' }), btn('btn-zin', 'plus', '', () => UI.Viewport.zoomCenter(1.25), { title: 'Zoom in (+)' }),
        cbtn('btn-fit', 'fit', 'Fit', () => App.fitAll(), { title: 'Fit all (F)' }))].forEach(x => r1.appendChild(x));
    r1.appendChild(h('span', { class: 'flex' }));
    r1.appendChild(h('span', { id: 'proj-title', class: 'projtitle', title: 'Click to rename the project', onclick: () => App.renameProject() }));

    const SC = UI.SimControls;
    r2.appendChild(h('span', { class: 'tgroup-l', text: 'Simulation' }));
    [btn('btn-start', 'play', 'Start', () => SC.start(), { class: 'btn tb go' }), btn('btn-pause', 'pause', 'Pause', () => SC.togglePause(), { disabled: true }),
      btn('btn-stop', 'stop', 'Stop', () => SC.stop(), { disabled: true, class: 'btn tb stop' }), btn('btn-reset', 'reset', 'Reset', () => SC.reset(), { disabled: true, title: 'Power-cycle: all registers to 0' })].forEach(x => r2.appendChild(x));
    const sc = h('select', { id: 'sim-scale', title: 'Time scale', onchange: e => SC.setScale(+e.target.value) });
    [0.1, 1, 10, 100, 1000].forEach(v => sc.appendChild(h('option', { value: v, text: '\u00d7' + v })));
    sc.value = '1';
    r2.appendChild(h('label', { class: 'scale' }, h('span', { text: 'Speed' }), sc));
    r2.appendChild(h('span', { id: 'sim-state', class: 'pill stopped', text: 'STOPPED' }));
    r2.appendChild(h('span', { class: 'simtime', title: 'Simulated time' }, h('small', { text: 't =' }), h('b', { id: 'sim-time', text: '0 ns' })));
    r2.appendChild(h('span', { id: 'sim-eps', class: 'eps', title: 'Simulation events per second' }));
    r2.appendChild(h('span', { id: 'sim-lag', class: 'pill lag', text: 'LAGGING', title: 'The simulation cannot keep up with this time scale' }));
    r2.appendChild(h('span', { class: 'flex' }));
    r2.appendChild(h('span', { class: 'lbl', text: 'Wire colour' }));
    const sw = h('span', { id: 'wire-colors', class: 'swatches' }); r2.appendChild(sw);
    UI.WIRE_ORDER.forEach(c => sw.appendChild(h('button', { class: 'sw', 'data-c': c, title: c, style: { background: UI.WIRE_COLORS[c] }, onclick: () => {
      S.wireColor = c; S.wireColorPicked = true; UI.bus.emit('wirecolor');
      const sel = S.selection;
      if (sel && sel.kind === 'wire' && !UI.isLocked()) { const w = S.project.wires.find(x => x.id === sel.id); if (w) { w.color = c; App.commit('Wire colour'); } }
    } })));
    r2.appendChild(sep());
    r2.appendChild(btn('btn-mute', 'sound', 'Sound', () => { S.muted = !S.muted; UI.Audio.unlock(); updateMute(); if (S.muted) UI.Audio.setOn(false); }, { title: 'Mute / unmute buzzer' }));
    UI.bus.on('wirecolor', () => sw.querySelectorAll('.sw').forEach(b => b.classList.toggle('on', b.getAttribute('data-c') === S.wireColor)));
    UI.bus.emit('wirecolor');
  }
  App.renameProject = function () {
    const inp = h('input', { type: 'text', value: S.project.title || '' });
    const body = h('div', {}, h('div', { text: 'Project name' }), inp);
    UI.modal({ title: 'Rename project', body, buttons: [{ label: 'Cancel' }, { label: 'Rename', cls: 'primary', onClick: () => {
      const t = inp.value.trim(); if (!t || t === S.project.title) return;
      S.project.title = t; App.commit('Rename project'); App.updateTitle();
      if (UI.Workspace && S.wsId) UI.Workspace.rename(S.wsId, t);
    } }] });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') document.querySelector('.modal-btns .btn.primary').click(); });
  };
  App.updateTitle = function () {
    const t = document.getElementById('proj-title'); if (t) t.textContent = S.project ? (S.project.title || 'Untitled') : '';
    UI.bus.emit('title');
  };
  function updateMute() { const b = document.getElementById('btn-mute'); b.innerHTML = UI.icon(S.muted ? 'mute' : 'sound') + '<span>' + (S.muted ? 'Muted' : 'Sound') + '</span>'; b.classList.toggle('active', S.muted); }

  /* ---------------- stage ---------------- */
  function buildStage() {
    const ws = document.getElementById('workspace');
    const svg = el('svg', { id: 'stage', class: 'tool-select', tabindex: 0, xmlns: 'http://www.w3.org/2000/svg' });
    const defs = el('defs', null, svg);
    const pat = el('pattern', { id: 'mat', width: 10, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M10 0H0V10', fill: 'none', stroke: 'rgba(245,239,229,.07)', 'stroke-width': 0.12 }, pat);
    el('path', { d: 'M2.54 0V10M5.08 0V10M7.62 0V10M0 2.54H10M0 5.08H10M0 7.62H10', fill: 'none', stroke: 'rgba(245,239,229,.028)', 'stroke-width': 0.08 }, pat);
    UI.BoardRender.buildDefs(defs); UI.PartRender.buildDefs(defs);
    el('rect', { x: 0, y: 0, width: '100%', height: '100%', fill: 'url(#mat)', id: 'matrect' }, svg);
    const world = el('g', { id: 'world' }, svg);
    ['boards', 'parts', 'wires', 'handles', 'hover', 'ghost', 'rubber', 'flash'].forEach(n => { UI.L[n] = el('g', { id: 'L-' + n, class: 'layer ' + n }, world); });
    ws.insertBefore(svg, ws.firstChild);
    UI.Viewport.init(svg, world, pat);
    UI.Interaction.init(svg);
    return svg;
  }

  /* ---------------- init ---------------- */
  /** Initialise the simulator once (called by the shell the first time the simulator page is shown).
   *  opts.skipRestore: the caller is about to load a specific project, so do not offer the autosave. */
  App.ready = false;
  App.init = function (opts) {
    if (App.ready) return; App.ready = true; opts = opts || {};
    buildToolbar(); updateMute();
    buildStage();
    document.getElementById('lib-search').addEventListener('input', UI.Panels.buildLibrary);
    UI.Panels.buildLibrary();
    document.querySelectorAll('.panel > h3').forEach(hd => hd.addEventListener('click', () => hd.parentNode.classList.toggle('collapsed')));
    document.getElementById('file-input').addEventListener('change', e => UI.Storage.onFile(e.target.files[0]));
    UI.bus.on('hover', d => {
      const t = document.getElementById('status-hole');
      t.textContent = d.hit ? UI.Interaction.holeInfo(d.hit) : (d.w ? 'x ' + d.w.x.toFixed(1) + '  y ' + d.w.y.toFixed(1) + ' mm' : '');
    });
    UI.bus.on('view', () => { document.getElementById('status-zoom').textContent = Math.round(UI.Viewport.k / 4 * 100) + '%'; });
    UI.bus.on('history', () => { document.getElementById('btn-undo').disabled = !UI.History.canUndo(); document.getElementById('btn-redo').disabled = !UI.History.canRedo(); });
    UI.bus.on('placing', () => document.getElementById('stage').classList.toggle('placing', !!S.placing));
    UI.SimControls.init();
    App.setTool('select');

    const saved = UI.Storage.readAutosave();
    const loadDefault = () => App.loadProject(BB.ProjectOps.createBlank({}));          // always blank: examples are opt-in
    let restorable = null;
    if (saved) { try { restorable = UI.Storage.parse(saved); } catch (e) { restorable = null; } }
    if (opts.skipRestore) { loadDefault(); return; }
    if (restorable && (restorable.parts.length > 1 || restorable.wires.length)) {
      loadDefault();
      UI.modal({ title: 'Restore previous session?', body: 'An autosaved workspace (' + restorable.parts.length + ' parts, ' + restorable.wires.length + ' wires) was found in this browser.',
        buttons: [{ label: 'Start a new project', onClick: () => { S.wsId = null; UI.bus.emit('title'); } }, { label: 'Restore autosave', cls: 'primary', onClick: () => { App.loadProject(restorable); S.wsId = UI.Storage.readAutosaveWsId(); UI.bus.emit('title'); } }] });
    } else loadDefault();
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
