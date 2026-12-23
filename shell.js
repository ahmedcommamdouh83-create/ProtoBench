/* Application shell: hash router (#/home, #/simulator, #/components/<type>, #/learn/<id>, #/projects, #/workspace),
 * top navigation state, and hand-off from the content pages into the simulator.
 * The simulator is initialised the first time it is shown and then stays mounted, so its state survives navigation. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const S = UI.S;
  const ROUTES = ['home', 'simulator', 'components', 'learn', 'projects', 'workspace'];
  const TITLES = { home: 'ProtoBench', simulator: 'Simulator', components: 'Components', learn: 'Learn', projects: 'Projects', workspace: 'My Workspace' };
  let current = null, pending = null;

  UI.isSimVisible = () => current === 'simulator';

  function parse() {
    const m = /^#\/([\w-]+)(?:\/(.+))?$/.exec(location.hash || '');
    const r = m && ROUTES.includes(m[1]) ? m[1] : 'home';
    return { route: r, arg: m && m[2] ? decodeURIComponent(m[2]) : null };
  }

  function show() {
    const { route, arg } = parse();
    const prev = current; current = route;
    ROUTES.forEach(r => document.body.classList.toggle('route-' + r, r === route));
    document.querySelectorAll('.nav-links a').forEach(a => a.classList.toggle('on', a.getAttribute('data-route') === route));
    document.title = route === 'home' ? 'ProtoBench \u2014 virtual electronics lab' : TITLES[route] + ' \u2014 ProtoBench';
    if (route === 'simulator') {
      if (!UI.App.ready) UI.App.init({ skipRestore: !!pending });
      if (pending) { const fn = pending; pending = null; fn(); }
    } else {
      if (prev === 'simulator' && UI.App.ready) { UI.Interaction.cancelModes(); }
      const root = document.getElementById('view-' + route);
      if (route === 'home') UI.Pages.home(root);
      else if (route === 'components') UI.Pages.components(root, arg);
      else if (route === 'learn') UI.Pages.learn(root, arg);
      else if (route === 'projects') UI.Pages.projectsPage(root);
      else if (route === 'workspace') UI.Pages.workspace(root);
      if (prev !== route || route === 'learn') root.scrollTop = 0;
    }
    navProject();
  }

  function navProject() {
    const pt = document.getElementById('proj-title');
    if (pt && S.project) { pt.textContent = S.project.title || 'Untitled'; if (S.dirty) pt.appendChild(UI.h('i', { text: S.wsId ? '\u2022 unsaved' : '\u2022 not saved' })); else if (S.wsId) pt.appendChild(UI.h('em', { text: '\u2022 saved' })); }
    const el = document.getElementById('nav-proj'); if (!el) return;
    el.textContent = '';
    if (!UI.App.ready || !S.project) return;
    el.appendChild(UI.h('span', { text: current === 'simulator' ? '' : 'In simulator: ' }));
    el.appendChild(UI.h('b', { text: S.project.title || 'Untitled' }));
    if (S.dirty) el.appendChild(UI.h('i', { text: S.wsId ? '  \u2022 unsaved changes' : '  \u2022 not saved' }));
    else if (S.wsId) el.appendChild(UI.h('span', { text: '  \u2022 saved' }));
  }

  /** Run fn once the simulator is visible and initialised. */
  function inSimulator(fn) {
    if (current === 'simulator' && UI.App.ready) { fn(); return; }
    pending = fn;
    if (location.hash !== '#/simulator') location.hash = '#/simulator'; else show();
  }

  UI.Shell = {
    go(route) { location.hash = '#/' + route; },
    /** Load a project into the simulator. getProject() is called only once the switch is confirmed. */
    openInSimulator(getProject, opts) {
      opts = opts || {};
      const load = () => inSimulator(() => {
        UI.App.loadProject(getProject(), { fit: true, wsId: opts.wsId || null });
        UI.toast('Opened \u201c' + (S.project.title || 'Untitled') + '\u201d', 'ok');
      });
      if (UI.App.ready && S.dirty && S.project && (S.project.parts.length > 1 || S.project.wires.length)) {
        if (S.sim) UI.SimControls.stop();
        UI.modal({ title: 'Replace the open project?', body: '\u201c' + (S.project.title || 'Untitled') + '\u201d has changes that are not saved to My Workspace.',
          buttons: [{ label: 'Cancel' }, { label: 'Discard changes', cls: 'danger', onClick: load },
            { label: 'Save, then open', cls: 'primary', onClick: () => UI.Workspace.saveCurrent(() => load()) }] });
        return;
      }
      load();
    },
    /** Go to the simulator and open the New project dialog. */
    newProject() { inSimulator(() => { const go = () => { if (document.getElementById('modal-root').classList.contains('open')) { setTimeout(go, 150); return; } UI.App.newProject(); }; go(); }); },
    placeInSimulator(type, props) {
      const arm = () => {
        // wait for the restore-session dialog (first visit) so loading a project does not cancel the placement
        if (document.getElementById('modal-root').classList.contains('open')) { setTimeout(arm, 150); return; }
        if (UI.isLocked()) { UI.toast('Stop the simulation to place parts', 'warn'); return; }
        UI.Interaction.startPlacing(type, true, props);
        UI.toast('Click on a breadboard to place ' + type + ' (R rotates, Esc cancels)', 'info');
      };
      inSimulator(arm);
    },
  };

  window.addEventListener('hashchange', show);
  window.addEventListener('DOMContentLoaded', () => {
    UI.bus.on('title', navProject); UI.bus.on('project', navProject);
    UI.bus.on('workspace', () => { navProject(); if (current === 'workspace') UI.Pages.workspace(document.getElementById('view-workspace')); });
    document.getElementById('ws-import-input').addEventListener('change', e => UI.Workspace.importFiles(e.target.files));
    show();
  });
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
