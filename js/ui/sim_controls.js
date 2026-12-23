/* Simulation lifecycle, animation loop, top-bar sim readouts. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const S = UI.S;
  const SC = UI.SimControls = {};
  let lastT = 0, lastStat = 0, lastPanel = 0, dirty = true;

  function fmtTime(ns) {
    const s = ns / 1e9;
    if (s < 1e-6) return (ns).toFixed(0) + ' ns';
    if (s < 1e-3) return (s * 1e6).toFixed(2) + ' \u00b5s';
    if (s < 1) return (s * 1e3).toFixed(2) + ' ms';
    if (s < 60) return s.toFixed(3) + ' s';
    const m = Math.floor(s / 60), sec = s - m * 60;
    if (m < 60) return m + ' m ' + sec.toFixed(1).padStart(4, '0') + ' s';
    const hh = Math.floor(m / 60); return hh + ' h ' + (m % 60) + ' m ' + Math.floor(sec) + ' s';
  }
  SC.fmtTime = fmtTime;

  function diagsOf(sim) { return (sim.diagnostics && sim.diagnostics()) || []; }
  function begin(force) {
    const sim = S.sim;
    if (force) sim.start(true); else sim.start();
    return sim.state === 'running';
  }
  SC.start = function () {
    if (!BB.Sim || !BB.Sim.Simulator) { UI.toast('Simulation engine (BB.Sim) is not loaded', 'err'); return; }
    if (S.sim && S.sim.state === 'paused') { SC.resume(); return; }
    if (S.sim && S.sim.state === 'running') return;
    UI.Interaction.cancelModes();
    UI.Audio.unlock();
    S.sim = new BB.Sim.Simulator(S.project);
    S.sim.timeScale = S.timeScale;
    if (S.sim.onChange) S.sim.onChange(() => { dirty = true; });
    if (begin(false)) { SC.afterState(); return; }
    // refused: show diagnostics
    const errs = diagsOf(S.sim).filter(d => d.level === 'error');
    UI.Panels.refreshDiag(true); document.getElementById('sec-diag').classList.remove('collapsed');
    const list = UI.h('div', { class: 'modal-diags' });
    (errs.length ? errs : diagsOf(S.sim)).slice(0, 12).forEach(d => list.appendChild(UI.h('div', { class: 'diag ' + d.level }, UI.h('i', { class: 'lv' }), UI.h('span', { text: d.msg }))));
    const keep = S.sim;
    S.sim = null; // not running yet
    UI.modal({ title: errs.length + ' error(s) found in the circuit', body: UI.h('div', {}, UI.h('p', { text: 'The simulator found electrical errors. You can fix them first, or run anyway (the result may be meaningless).' }), list),
      buttons: [{ label: 'Fix first', cls: 'primary', onClick: () => { UI.Panels.refreshDiag(true); } },
        { label: 'Run anyway', cls: 'danger', onClick: () => { S.sim = keep; S.sim.start(true); SC.afterState(); } }] });
    SC.afterState();
  };
  SC.pause = function () { if (S.sim && S.sim.state === 'running') { S.sim.pause(); SC.afterState(); } };
  SC.resume = function () { if (S.sim && S.sim.state === 'paused') { S.sim.resume(); SC.afterState(); } };
  SC.togglePause = function () { if (!S.sim) return; if (S.sim.state === 'running') SC.pause(); else SC.resume(); };
  SC.stop = function () {
    if (!S.sim) return;
    S.sim.stop(); S.sim = null; UI.Audio.setOn(false);
    SC.afterState(); UI.App.refreshDynamic(); UI.Panels.refreshDiag(true);
  };
  SC.reset = function () {
    if (!S.sim || S.sim.state === 'stopped') { UI.toast('Start the simulation first', 'info'); return; }
    S.sim.reset(); S.sim.timeScale = S.timeScale; SC.afterState();
  };
  SC.setScale = function (v) { S.timeScale = v; if (S.sim) S.sim.timeScale = v; };
  SC.afterState = function () {
    const st = S.sim ? S.sim.state : 'stopped', lock = st !== 'stopped';
    document.body.classList.toggle('locked', lock);
    document.body.classList.toggle('simrun', st === 'running');
    const q = id => document.getElementById(id);
    if (q('btn-start')) { q('btn-start').disabled = st === 'running'; q('btn-pause').disabled = st === 'stopped'; q('btn-stop').disabled = st === 'stopped'; q('btn-reset').disabled = st === 'stopped'; }
    if (q('btn-pause')) q('btn-pause').innerHTML = UI.icon(st === 'paused' ? 'play' : 'pause') + '<span>' + (st === 'paused' ? 'Resume' : 'Pause') + '</span>';
    const sb = q('sim-state'); if (sb) { sb.textContent = st.toUpperCase(); sb.className = 'pill ' + st; }
    UI.bus.emit('simstate', st);
    UI.Panels.renderProps(); UI.Panels.tick();
    UI.App.refreshDynamic();
  };

  function frame(t) {
    const dt = Math.min(100, t - lastT || 16); lastT = t;
    const sim = S.sim;
    if (sim) {
      if (sim.state === 'running') sim.advanceRealTime(dt);
      UI.App.refreshDynamic();
      if (t - lastStat > 250) {
        lastStat = t;
        const st = sim.stats ? sim.stats() : null;
        document.getElementById('sim-time').textContent = fmtTime(sim.now || 0);
        document.getElementById('sim-eps').textContent = st ? Math.round(st.eventsPerSec || 0).toLocaleString() + ' ev/s' : '';
        document.getElementById('sim-lag').className = 'pill lag' + (st && st.lagging ? ' on' : '');
      }
      if (t - lastPanel > 120) { lastPanel = t; UI.Panels.tick(); }
    }
    requestAnimationFrame(frame);
  }
  SC.init = function () {
    requestAnimationFrame(frame);
    SC.afterState();
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
