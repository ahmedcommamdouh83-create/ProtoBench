/* Non-simulator pages: Home, Components, Learn, Projects, My Workspace. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const h = UI.h, Pt = BB.Parts;
  const Pages = UI.Pages = {};
  const TOPICS = ['LED circuits', '555 timer', 'Logic gates', 'Counters & displays', 'Complete projects'];
  const catName = c => c.replace(/^IC - /, '');
  const icon = (n, s) => h('span', { class: 'ici', html: UI.icon(n, s || 18) });
  const go = r => { location.hash = '#/' + r; };

  /* ------------------------------------------------------------ data helpers */
  Pages.projects = function () {
    const ex = (BB.Circuits && BB.Circuits.examples) || [];
    const list = ex.map(e => Object.assign({}, e));
    const clock = BB.Circuits && BB.Circuits.digitalClock;
    if (clock) list.push({ id: 'clock', topic: 'Complete projects', title: 'Digital clock + countdown stopwatch', level: 'Advanced', minutes: 45,
      concepts: ['24 h / 12 h', 'Up/down counters', 'Multiplexing'], learn: 'digital-clock', project: clock,
      summary: 'The complete CSE236N final project: 7 MB-102 boards, 37 TTL chips and 458 wires. It keeps time in 24 h or 12 h and counts down from a preset value.',
      steps: ['Press Start. The clock counts up from 00:00:00.', 'Set SPEED to F and Speed to \u00d71000 to watch minutes and hours roll over.', 'Switch CLK|STOPW to STOPW, press RESET, set a value in SET mode, then START.', 'Read the Readouts panel: values come straight from the simulated counters.'] });
    return list;
  };
  Pages.project = id => Pages.projects().find(p => p.id === id) || null;
  function partsCount(p) { return p.parts.filter(x => !(Pt.defs[x.type] || {}).offboard).length; }
  const thumb = (p, cls, onClick, badge) => {
    const d = h('div', { class: cls || 'card-thumb', html: UI.Thumb.svg(p), onclick: onClick, title: 'Open in simulator' });
    if (badge) d.appendChild(badge); return d;
  };

  /** Open an example project in the simulator (asks first if there are unsaved edits). */
  Pages.openExample = function (id) {
    const e = Pages.project(id); if (!e) return;
    UI.Shell.openInSimulator(() => UI.Compat.deepCopy(e.project), {});
  };

  /* ------------------------------------------------------------ home */
  Pages.home = function (root) {
    if (root.dataset.built) return; root.dataset.built = '1';
    const projs = Pages.projects(), defs = Object.values(Pt.defs);
    const nSim = defs.filter(d => d.support !== 'visual').length;
    const showcase = projs.find(p => p.id === 'countdown-timer') || projs[0];
    const hero = h('div', { class: 'wrap hero' },
      h('div', {},
        h('p', { class: 'eyebrow', text: 'Virtual electronics laboratory' }),
        h('h1', { html: 'Start from an empty board.<br><em>Build</em> anything.' }),
        h('p', { class: 'lead', text: 'A breadboard workbench for designing, wiring and testing circuits before you build them. Add as many MB-102 boards as you need, place parts from a datasheet-accurate library, connect them hole to hole, validate the wiring and run an event-driven logic simulation.' }),
        h('div', { class: 'hero-cta' },
          h('button', { class: 'btn lg primary', html: UI.icon('plus', 14) + '<span>New project</span>', onclick: () => UI.Shell.newProject() }),
          h('a', { class: 'btn lg outline', href: '#/projects', text: 'Open an example' })),
        h('div', { class: 'hero-stats' },
          h('div', {}, h('b', { text: String(defs.length) }), h('span', { text: 'components in the library' })),
          h('div', {}, h('b', { text: String(nSim) }), h('span', { text: 'with a simulation model' })),
          h('div', {}, h('b', { text: '\u221e' }), h('span', { text: 'breadboards per project' })),
          h('div', {}, h('b', { text: '0' }), h('span', { text: 'installs \u2014 runs offline' })))),
      h('div', { class: 'hero-shot' },
        h('div', { class: 'hero-shot-bar' }, h('i'), h('i'), h('i'), h('span', { text: showcase.title + ' \u2014 example' })),
        h('div', { html: UI.Thumb.svg(showcase.project, { pad: 10 }), style: { cursor: 'pointer' }, onclick: () => Pages.openExample(showcase.id) })));

    const steps = [['plus', 'Create', 'New projects always start blank: one empty breadboard, or an empty canvas.'], ['board', 'Lay out', 'Add more MB-102 boards; they are placed without overlapping.'],
      ['chip', 'Place', 'Drag parts from the library. Pin 1 snaps to a hole; collisions are refused.'], ['wire', 'Connect', 'Jumper wires go hole to hole, across boards and to supply terminals.'],
      ['shield', 'Validate', 'Shorts, missing power, reversed chips and floating inputs are caught before running.'], ['play', 'Simulate', 'Run, flip switches, press keys and probe any hole. Save to your workspace.']];
    const flow = h('div', { class: 'flow' }, steps.map(([ic, t, d], i) => h('div', { class: 'flow-step' }, h('div', { class: 'flow-n', text: String(i + 1) }), h('div', { class: 'fi', html: UI.icon(ic, 16) }), h('b', { text: t }), h('p', { text: d }))));

    const feats = h('div', { class: 'grid3' }, UI.Content.features.map(([ic, t, d]) => h('div', { class: 'feat' }, h('div', { class: 'fi', html: UI.icon(ic, 18) }), h('div', { class: 'h3', text: t }), h('p', { text: d }))));

    const catStrip = h('div', { class: 'cat-strip' }, Pt.GROUPS.filter(g => g.name !== 'Power').map(g => {
      const list = defs.filter(d => d.group === g.name), first = list.find(d => d.render !== 'psu') || list[0];
      return h('a', { class: 'cat-tile', href: '#/components/' + encodeURIComponent(first.type) },
        h('div', { class: 'ci', html: UI.Panels.miniIcon(first).replace('width="32" height="24"', 'width="48" height="36"') }),
        h('b', { text: g.name }), h('small', { text: list.length + ' parts \u00b7 ' + list.filter(d => d.support !== 'visual').length + ' simulated' }));
    }));

    const res = h('div', { class: 'res-list' }, UI.Content.articles.slice(0, 6).map((a, i) => h('a', { class: 'res-item', href: '#/learn/' + a.id },
      h('span', { class: 'num', text: String(i + 1).padStart(2, '0') }), h('div', {}, h('b', { text: a.title }), h('span', { text: a.summary })))));

    const cards = h('div', { class: 'cards' }, ['led-chaser', 'half-adder', 'countdown-timer'].map(id => projs.find(p => p.id === id)).filter(Boolean).map(projectCard));

    const sec = (eyebrow, title, desc, link, body) => h('section', { class: 'sec' }, h('div', { class: 'wrap' },
      h('div', { class: 'sec-head' }, h('div', {}, h('p', { class: 'eyebrow', text: eyebrow }), h('h2', { class: 'h2', text: title }), h('p', { text: desc })), link), body));

    root.append(hero,
      sec('Workflow', 'From an empty board to a working circuit', 'The same steps you follow on the bench, with the mistakes caught on screen.', null, flow),
      sec('Features', 'An engineering workbench, not a toy', 'Everything is modelled on the parts and boards you use in the lab, and it says plainly what it does not simulate.', null, feats),
      sec('Components', 'A growing, honest component library', 'Every part shows its pinout, specifications and whether it has a full, simplified or no simulation model.', h('a', { class: 'textlink', href: '#/components', text: 'All components \u2192' }), catStrip),
      sec('Examples', 'Optional starting points', 'Verified example circuits open as separate projects. New projects always start blank.', h('a', { class: 'textlink', href: '#/projects', text: 'All examples \u2192' }), cards),
      sec('Learn', 'Educational resources', 'Short engineering notes, each paired with a guided experiment.', h('a', { class: 'textlink', href: '#/learn', text: 'Open Learn \u2192' }), res),
      h('div', { class: 'wrap' }, h('div', { class: 'cta-band' }, h('div', {}, h('h3', { text: 'Your bench is ready' }), h('p', { text: 'Name a project, start from one empty breadboard, and add parts as you go.' })),
        h('button', { class: 'btn lg', text: 'New project', onclick: () => UI.Shell.newProject() }))),
      h('footer', { class: 'wrap foot' }, h('span', { text: 'ProtoBench \u00b7 virtual electronics lab' }), h('span', { class: 'flex' }), h('span', { text: 'MIT licensed \u00b7 runs entirely in your browser' })));
  };

  /* ------------------------------------------------------------ project card */
  function projectCard(e) {
    const p = e.project;
    return h('article', { class: 'card' },
      thumb(p, 'card-thumb', () => Pages.openExample(e.id), h('span', { class: 'badge l-' + e.level, text: e.level + (p.boards.length > 1 ? ' · ' + p.boards.length + ' boards' : '') })),
      h('div', { class: 'card-body' }, h('h4', { text: e.title }), h('p', { text: e.summary }),
        h('div', { class: 'card-meta' }, (e.concepts || []).map(c => h('span', { class: 'chip', text: c })))),
      h('div', { class: 'card-foot' },
        h('span', { class: 'muted', style: { fontSize: '11.5px' }, text: partsCount(p) + ' parts \u00b7 ' + p.wires.length + ' wires \u00b7 ~' + e.minutes + ' min' }),
        h('span', { class: 'flex' }),
        e.learn ? h('a', { class: 'btn sm', href: '#/learn/' + e.learn, text: 'Guide' }) : null,
        h('button', { class: 'btn sm primary', html: UI.icon('play', 11) + '<span>Open</span>', onclick: () => Pages.openExample(e.id) })));
  }

  /* ------------------------------------------------------------ projects */
  let projFilter = 'All';
  Pages.projectsPage = function (root) {
    root.textContent = '';
    const projs = Pages.projects(), topics = ['All'].concat(TOPICS.filter(t => projs.some(e => e.topic === t)));
    const body = h('div');
    const draw = () => {
      body.textContent = '';
      for (const t of TOPICS) {
        const list = projs.filter(e => e.topic === t && (projFilter === 'All' || projFilter === t)); if (!list.length) continue;
        body.appendChild(h('h3', { class: 'topic-h', text: t }));
        body.appendChild(h('div', { class: 'cards' }, list.map(projectCard)));
      }
    };
    const chips = h('div', { class: 'filters' }, topics.map(l => {
      const n = l === 'All' ? projs.length : projs.filter(e => e.topic === l).length;
      const b = h('button', { class: 'fchip' + (l === projFilter ? ' on' : ''), html: l + '<em>' + n + '</em>', onclick: () => { projFilter = l; chips.querySelectorAll('.fchip').forEach(x => x.classList.toggle('on', x === b)); draw(); } });
      return b;
    }));
    root.append(h('div', { class: 'wrap' },
      h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow', text: 'Example projects' }), h('h1', { class: 'ph1', text: 'Optional starting points' }),
        h('p', { class: 'lead', text: 'Verified circuits that run as soon as they open. Each opens as its own project, so take it apart, change values and save your version to My Workspace. A new project always starts blank.' })),
        h('button', { class: 'btn primary', html: UI.icon('plus', 14) + '<span>New blank project</span>', onclick: () => UI.Shell.newProject() })),
      h('div', { style: { marginBottom: '18px' } }, chips), body, h('div', { style: { height: '48px' } })));
    draw();
  };

  /* ------------------------------------------------------------ components */
  let compSel = null, compQ = '', compSup = 'all';
  const DIRN = { in: 'Input', out: 'Output', pwr: 'Supply', gnd: 'Ground', pas: 'Passive', nc: 'No connection', io: 'In/out' };
  function fmtSI(v, unit) { return (UI.Compat.fmtShort ? UI.Compat.fmtShort(v) : v) + (unit || ''); }
  const isStdDip = d => (d.render === 'dip' || d.render === 'dipsw') && d.fp && d.pins.length % 2 === 0 && d.pins.every((p, i) => p.n === i + 1);
  /** Single-row pinout (headers, TO-92/220, axial and radial parts). */
  function rowPinout(d) {
    const n = d.pins.length, step = 30, W = Math.max(220, n * step + 30), x0 = (W - (n - 1) * step) / 2;
    const svg = UI.el('svg', { viewBox: '0 0 ' + W + ' 86', width: '100%', class: 'pinout-svg' });
    UI.el('rect', { x: x0 - 18, y: 8, width: (n - 1) * step + 36, height: 26, rx: 3, fill: '#292326' }, svg);
    const t = UI.el('text', { x: W / 2, y: 25, 'text-anchor': 'middle', 'font-size': 10, fill: '#F5EFE5', 'font-weight': 700 }, svg); t.textContent = d.name.length > 30 ? d.type : d.name;
    d.pins.forEach((p, i) => {
      const x = x0 + i * step, col = UI.Panels.PIN_COLORS[p.dir] || UI.Panels.PIN_COLORS.in;
      UI.el('rect', { x: x - 1.5, y: 34, width: 3, height: 14, fill: '#B9B2A6' }, svg);
      const a = UI.el('text', { x, y: 60, 'text-anchor': 'middle', 'font-size': 9, fill: '#8C8083' }, svg); a.textContent = p.n;
      const b = UI.el('text', { x, y: 74, 'text-anchor': 'middle', 'font-size': 10, fill: col, 'font-family': 'monospace' }, svg); b.textContent = p.name;
    });
    return svg;
  }
  Pages.components = function (root, arg) {
    if (arg && Pt.defs[arg]) compSel = arg;
    if (!compSel) compSel = '74LS00';
    root.textContent = '';
    const list = h('div', { class: 'comp-items' }), detail = h('div', { class: 'comp-detail' });
    const search = h('input', { type: 'search', placeholder: 'Search name, number, family, function', value: compQ, style: { width: '100%' } });
    const supChips = h('div', { class: 'filters comp-sup' }, [['all', 'All'], ['sim', 'Simulated'], ['visual', 'Visual only']].map(([k, l]) => h('button', { class: 'fchip' + (compSup === k ? ' on' : ''), text: l,
      onclick: e => { compSup = k; supChips.querySelectorAll('.fchip').forEach(x => x.classList.toggle('on', x === e.currentTarget)); drawList(); } })));
    const drawList = () => {
      list.textContent = ''; const q = compQ.trim().toLowerCase(); let any = false;
      for (const g of Pt.GROUPS) {
        const items = [];
        for (const c of g.cats) for (const t in Pt.defs) { const d = Pt.defs[t]; if (d.category !== c) continue; if (q && !UI.Panels.searchText(d).includes(q)) continue;
          if (compSup === 'sim' && d.support === 'visual') continue; if (compSup === 'visual' && d.support !== 'visual') continue; items.push(d); }
        if (!items.length) continue; any = true;
        list.appendChild(h('div', { class: 'comp-cat', text: g.name + ' \u00b7 ' + items.length }));
        items.forEach(d => list.appendChild(h('div', { class: 'comp-it' + (d.type === compSel ? ' on' : ''), 'data-type': d.type, onclick: () => { history.replaceState(null, '', '#/components/' + encodeURIComponent(d.type)); compSel = d.type; drawList(); drawDetail(); } },
          h('div', { class: 'lib-ico', html: UI.Panels.miniIcon(d) }), h('div', {}, h('b', { text: d.name }), h('small', {}, (d.family ? d.family + ' \u00b7 ' : '') + d.pins.length + (d.offboard ? ' terminals ' : ' pins '), UI.Panels.supportBadge(d))))));
      }
      if (!any) list.appendChild(h('div', { class: 'empty', text: 'No parts match' }));
    };
    const drawDetail = () => {
      detail.textContent = ''; const d = Pt.defs[compSel]; if (!d) return;
      const pkg = d.render === 'dip' || d.render === 'dipsw' ? 'DIP-' + (d.fp ? Math.max.apply(null, d.pins.map(p => p.n)) : d.pins.length) + ' (0.3")' : d.render === 'osc' ? 'DIP-8 metal can (4 pins)' : d.offboard ? 'Off-board (wired to the board)' : d.render === 'seg7' ? '10-pin, 0.6" rows'
        : d.render === 'to92' ? 'TO-92' : d.render === 'to220' ? 'TO-220' : d.pins.length + (d.pins.length > 1 ? ' leads' : ' lead');
      const specs = [['Part number', d.type], ['Group', d.group + (catName(d.category) !== d.group ? ' \u203a ' + catName(d.category) : '')], ['Package', pkg]];
      if (d.family) specs.push(['Family', d.family]);
      if (d.logic) specs.push(['Logic family', d.logic === 'TTL' ? 'TTL \u2014 floating input reads HIGH' : 'CMOS \u2014 floating input undefined']);
      if (d.tpd) specs.push(['Propagation delay (model)', d.tpd + ' ns']);
      const pwr = d.pins.filter(p => p.dir === 'pwr').map(p => p.name + ' ' + p.n), gnd = d.pins.filter(p => p.dir === 'gnd').map(p => p.name + ' ' + p.n);
      if (pwr.length && gnd.length && !d.offboard && !d.source) specs.push(['Supply pins', pwr.join(', ') + ' \u00b7 ' + gnd.join(', ')]);
      if (d.props) for (const k in d.props) {
        const v = d.props[k]; if (k === 'label' || typeof v === 'object' || k === 'key') continue;
        specs.push(['Default ' + k, k === 'value' ? fmtSI(v, d.render === 'inductor' ? 'H' : /resistor|pot/.test(d.render) || Pt.simType(d) === 'POT' ? ' \u03a9' : 'F') : k === 'freq' ? fmtSI(v, 'Hz') : String(v)]);
      }
      if (d.spanProp) specs.push(['Lead spacing', 'Adjustable (bent leads)']);
      specs.push(['Reference designator', d.ref + '1, ' + d.ref + '2 \u2026']);
      const st = Pt.simType(d), kind = BB.Models.kindOf(d);
      const model = d.support === 'visual' ? 'none (placement only)' : (BB.Models.modelOf(d) ? BB.Models.modelOf(d) + ' logic model' : kind === 'transistor' ? 'ideal switch' : kind === 'psu' ? 'ideal supply source'
        : d.contact ? 'switch contacts' : /^(LED|SEG7|BUZZER)/.test(st) ? 'indicator (reads net levels)' : /^(RES|POT|SIP9)$/.test(st) ? 'resistive link' : st === 'DIODE' ? 'one-way link' : d.internal ? 'DC link' : /^CAP/.test(st) ? 'RC power-on hold' : 'netlist element') + (d.simAs ? ' (behaves as ' + d.simAs + ')' : '');
      specs.push(['Simulation model', model]);
      const std = isStdDip(d);
      const legend = h('div', { class: 'legend' }, Object.entries({ pwr: 'Supply', gnd: 'Ground', in: 'Input', out: 'Output', io: 'In/out', pas: 'Passive', nc: 'N/C' })
        .filter(([k]) => d.pins.some(p => p.dir === k)).map(([k, l]) => h('span', {}, h('i', { style: { background: UI.Panels.PIN_COLORS[k] } }), l)));
      const pinView = h('div', { class: 'pinout-wrap' }, std ? UI.Panels.pinoutSvg(d) : rowPinout(d), legend);
      const table = h('table', { class: 'pintable' }, h('tr', {}, h('th', { text: 'Pin' }), h('th', { text: 'Name' }), h('th', { text: 'Type' })),
        d.pins.map(p => h('tr', {}, h('td', { class: 'pn', text: p.n }), h('td', { class: 'pn', text: p.name }), h('td', { class: 'dir ' + p.dir, text: DIRN[p.dir] || p.dir }))));
      const uses = Pages.projects().filter(e => e.project.parts.some(x => x.type === d.type));
      const variants = d.variants ? h('div', {}, h('div', { class: 'sub', text: 'Available values and variants' }),
        h('div', { class: 'var-grid' }, d.variants.map(v => h('button', { class: 'var-btn', title: 'Place ' + d.name + ' (' + v.label + ') in the simulator', onclick: () => UI.Shell.placeInSimulator(d.type, v.props) },
          h('span', { text: v.label }), h('i', { html: UI.icon('plus', 12) }))))) : null;
      const supBox = h('div', { class: 'supnote sup-' + (d.support === 'visual' ? 'vis' : d.support === 'partial' ? 'part' : 'sim') }, UI.Panels.supportBadge(d, true),
        h('span', { text: d.support !== 'full' ? d.supportNote : kind === 'ic' ? 'Complete logic-level model: pin states, propagation delay and diagnostics behave like the real part at 5 V.'
          : 'Fully simulated: its connections and state take part in the simulation and the diagnostics.' }));
      detail.append(
        h('div', { class: 'cd-head' }, h('div', { class: 'big-ico', html: UI.Panels.miniIcon(d) }),
          h('div', { style: { flex: 1 } }, h('p', { class: 'eyebrow', text: d.group + (catName(d.category) !== d.group ? ' \u00b7 ' + catName(d.category) : '') }), h('h2', { text: d.name }), h('p', { text: d.type !== d.name ? d.type : (d.pins.length + ' pins') })),
          h('button', { class: 'btn primary', html: UI.icon('plus', 14) + '<span>Place in simulator</span>', onclick: () => UI.Shell.placeInSimulator(d.type) })),
        supBox,
        h('p', { class: 'cd-desc', text: d.desc || '' }),
        h('div', { class: 'cd-grid' },
          h('div', {}, h('div', { class: 'sub', text: 'Specifications' }), h('table', { class: 'spec' }, specs.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { text: v })))),
            variants,
            uses.length ? h('div', {}, h('div', { class: 'sub', text: 'Used in examples' }), h('div', { class: 'card-meta' }, uses.map(e => h('a', { class: 'chip', href: '#/projects', text: e.title, onclick: ev => { ev.preventDefault(); Pages.openExample(e.id); }, style: { textDecoration: 'none', cursor: 'pointer' } })))) : null),
          h('div', {}, h('div', { class: 'sub', text: std ? 'Pinout (top view, notch up)' : 'Pinout' }), pinView, h('div', { style: { marginTop: '14px' } }, table))));
    };
    search.addEventListener('input', () => { compQ = search.value; drawList(); });
    const nAll = Object.keys(Pt.defs).length, nVis = Object.values(Pt.defs).filter(d => d.support === 'visual').length;
    root.append(h('div', { class: 'wrap' },
      h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow', text: 'Components library' }), h('h1', { class: 'ph1', text: 'Parts, pinouts and simulation support' }),
        h('p', { class: 'lead', text: nAll + ' components with the pin numbering used on the board. ' + (nAll - nVis) + ' have a simulation model; ' + nVis + ' are visual only and are clearly marked, so nothing pretends to be simulated when it is not.' }))),
      h('div', { class: 'comp-layout' }, h('div', { class: 'comp-list' }, h('div', { class: 'searchbox' }, search, supChips), list), detail)));
    drawList(); drawDetail();
    const on = list.querySelector('.comp-it.on'); if (on) on.scrollIntoView({ block: 'center' });
  };

  /* ------------------------------------------------------------ learn */
  Pages.learn = function (root, arg) {
    const C = UI.Content, a = C.article(arg) || C.articles[0];
    root.textContent = '';
    const toc = h('nav', { class: 'toc' }, C.tracks.map(t => [h('h5', { text: t }), C.articles.filter(x => x.track === t).map(x => h('a', { href: '#/learn/' + x.id, class: x.id === a.id ? 'on' : '', text: x.title }))]).flat(2));
    const i = C.articles.indexOf(a), prev = C.articles[i - 1], next = C.articles[i + 1];
    const body = h('article', { class: 'article' }, h('p', { class: 'eyebrow', text: a.track }), h('h2', { text: a.title }), h('div', { html: a.html }));
    const ex = a.example && Pages.project(a.example);
    if (ex) body.appendChild(h('div', { class: 'experiment' },
      h('div', { class: 'experiment-h' }, h('span', { html: UI.icon('bolt', 16) }), h('b', { text: 'Guided experiment \u2014 ' + ex.title }), h('button', { class: 'btn sm primary', html: UI.icon('play', 11) + '<span>Open in simulator</span>', onclick: () => Pages.openExample(ex.id) })),
      h('div', { class: 'experiment-b' }, thumb(ex.project, 'card-thumb', () => Pages.openExample(ex.id)), h('ol', {}, (ex.steps || []).map(s => h('li', { text: s }))))));
    body.appendChild(h('div', { class: 'art-nav' },
      prev ? h('a', { class: 'textlink', href: '#/learn/' + prev.id, text: '\u2190 ' + prev.title }) : h('span'),
      next ? h('a', { class: 'textlink', href: '#/learn/' + next.id, text: next.title + ' \u2192' }) : h('span')));
    root.append(h('div', { class: 'wrap' },
      h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow', text: 'Learn' }), h('h1', { class: 'ph1', text: 'Notes and guided experiments' }),
        h('p', { class: 'lead', text: 'Short, practical explanations of the circuits you will build in the lab, each paired with a working example.' }))),
      h('div', { class: 'learn-layout' }, toc, body)));
    root.scrollTop = 0;
  };

  /* ------------------------------------------------------------ workspace */
  let wsQ = '';
  const ago = t => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
  Pages.workspace = function (root) {
    const W = UI.Workspace; root.textContent = '';
    const items = W.list(), q = wsQ.trim().toLowerCase(), shown = items.filter(m => !q || m.title.toLowerCase().includes(q));
    const redraw = () => Pages.workspace(root);
    const importBtn = h('button', { class: 'btn outline', html: UI.icon('upload', 14) + '<span>Import</span>', onclick: () => { const i = document.getElementById('ws-import-input'); i.value = ''; i.click(); } });
    const head = h('div', { class: 'page-head' }, h('div', {}, h('p', { class: 'eyebrow', text: 'My Workspace' }), h('h1', { class: 'ph1', text: 'Your saved projects' }),
      h('p', { class: 'lead', text: 'Projects are stored in this browser. Export a project to keep a file copy or to move it to another computer.' })),
      h('div', { class: 'ws-toolbar', style: { marginBottom: 0 } }, importBtn,
        h('button', { class: 'btn primary', html: UI.icon('plus', 14) + '<span>New project</span>', onclick: () => UI.Shell.openInSimulator(() => UI.Compat.createProject(), {}) })));
    const wrap = h('div', { class: 'wrap' }, head);
    if (!W.available()) wrap.appendChild(h('div', { class: 'ws-empty' }, h('h3', { text: 'Storage is unavailable' }), h('p', { text: 'This browser blocks local storage (for example in a private window), so projects cannot be kept here. Use Export in the simulator to save files.' })));
    else if (!items.length) wrap.appendChild(h('div', { class: 'ws-empty' }, h('h3', { text: 'No saved projects yet' }),
      h('p', { text: 'Open the simulator, build or modify a circuit, and press Save. Your projects appear here, ready to reopen.' }),
      h('div', { class: 'hero-cta', style: { justifyContent: 'center' } }, h('a', { class: 'btn primary', href: '#/simulator', text: 'Open the simulator' }), h('a', { class: 'btn outline', href: '#/projects', text: 'Start from an example' }))));
    else {
      const search = h('input', { type: 'search', placeholder: 'Filter projects', value: wsQ });
      search.addEventListener('input', () => { wsQ = search.value; redraw(); const s = root.querySelector('.ws-toolbar input'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } });
      wrap.appendChild(h('div', { class: 'ws-toolbar' }, search, h('span', { class: 'flex' }), h('span', { class: 'muted', text: items.length + ' project' + (items.length > 1 ? 's' : '') })));
      const open = m => { const p = W.get(m.id); if (!p) { UI.toast('This project could not be read', 'err'); return; } UI.Shell.openInSimulator(() => p, { wsId: m.id }); };
      const rename = m => {
        const inp = h('input', { type: 'text', value: m.title });
        UI.modal({ title: 'Rename project', body: h('div', {}, h('div', { text: 'Project name' }), inp), buttons: [{ label: 'Cancel' }, { label: 'Rename', cls: 'primary', onClick: () => { const t = inp.value.trim(); if (t) { W.rename(m.id, t); redraw(); } } }] });
        setTimeout(() => { inp.focus(); inp.select(); }, 30);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') document.querySelector('.modal-btns .btn.primary').click(); });
      };
      const del = m => UI.modal({ title: 'Delete \u201c' + m.title + '\u201d?', body: 'The project is removed from this browser and cannot be recovered. Export it first if you want to keep a copy.',
        buttons: [{ label: 'Cancel' }, { label: 'Delete project', cls: 'danger', onClick: () => { W.remove(m.id); redraw(); UI.toast('Deleted \u201c' + m.title + '\u201d', 'ok'); } }] });
      const act = (ic, title, fn) => h('button', { class: 'btn sm', title, html: UI.icon(ic, 14), onclick: fn });
      const table = h('table', { class: 'ws-table' }, h('tr', {}, h('th', { style: { width: '130px' }, text: 'Preview' }), h('th', { text: 'Name' }), h('th', { text: 'Boards' }), h('th', { text: 'Parts' }), h('th', { text: 'Wires' }), h('th', { text: 'Modified' }), h('th', {})));
      shown.forEach(m => {
        const p = W.get(m.id), cur = UI.S.wsId === m.id;
        table.appendChild(h('tr', { class: cur ? 'current' : '' },
          h('td', {}, h('div', { class: 'ws-thumb', html: p ? UI.Thumb.svg(p, { detail: false }) : '', onclick: () => open(m) })),
          h('td', { class: 'ws-name' }, h('b', { onclick: () => open(m) }, cur ? h('span', { class: 'cur-dot', title: 'Open in the simulator' }) : null, m.title),
            h('small', { text: cur ? 'Open in the simulator' + (UI.S.dirty ? ' \u00b7 unsaved changes' : '') : 'Created ' + ago(m.created) })),
          h('td', { class: 'num', text: m.boards }), h('td', { class: 'num', text: m.parts }), h('td', { class: 'num', text: m.wires }), h('td', { class: 'num', text: ago(m.updated) }),
          h('td', {}, h('div', { class: 'ws-actions' },
            h('button', { class: 'btn sm primary', text: 'Open', onclick: () => open(m) }),
            act('edit', 'Rename', () => rename(m)), act('dup', 'Duplicate', () => { W.duplicate(m.id); redraw(); }),
            act('download', 'Export JSON', () => W.exportOne(m.id)), act('trash', 'Delete', () => del(m))))));
      });
      if (!shown.length) table.appendChild(h('tr', {}, h('td', { colspan: 7, class: 'empty', text: 'No projects match \u201c' + wsQ + '\u201d' })));
      wrap.appendChild(table);
    }
    root.appendChild(wrap);
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
