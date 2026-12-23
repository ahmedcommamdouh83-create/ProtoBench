/* Side panels: library, properties, diagnostics, signals, readouts. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const G = BB.Geometry, Pt = BB.Parts, S = UI.S, h = UI.h, el = UI.el;
  const Pn = UI.Panels = {};
  const C = () => UI.Compat;
  const CAT_ORDER = ['Power', 'IC - Logic', 'IC - Flip-flop', 'IC - Counter', 'IC - Decoder', 'IC - Multiplexer', 'IC - Timer', 'Display', 'Output', 'Input', 'Passive', 'Transistor'];

  /* ======================= library ======================= */
  function miniIcon(def) {
    const k = def.render, n = def.pins.length;
    let body = '';
    if (k === 'dip' || k === 'dipsw') {
      const col = k === 'dip' ? '#222' : '#c02a2a'; let pins = '';
      for (let i = 0; i < 6; i++) pins += '<rect x="' + (4 + i * 4) + '" y="2" width="1.6" height="4" fill="#bbb"/><rect x="' + (4 + i * 4) + '" y="18" width="1.6" height="4" fill="#bbb"/>';
      body = pins + '<rect x="2" y="5" width="28" height="14" rx="2" fill="' + col + '"/><circle cx="2.5" cy="12" r="2" fill="#000"/><circle cx="6" cy="16" r="1" fill="#777"/>';
    } else if (k === 'seg7') body = '<rect x="6" y="1" width="20" height="22" rx="2" fill="#1b1b1d"/><text x="16" y="19" font-size="16" text-anchor="middle" fill="#ff3030" font-family="monospace" font-weight="700">8</text>';
    else if (k === 'resistor') body = '<path d="M1 12H8M24 12h7" stroke="#bbb" stroke-width="1.5"/><rect x="8" y="8" width="16" height="8" rx="3" fill="#d6bf8c"/><rect x="11" y="8" width="2" height="8" fill="#d32f2f"/><rect x="15" y="8" width="2" height="8" fill="#7b4a1a"/><rect x="19" y="8" width="2" height="8" fill="#f57c00"/>';
    else if (k === 'cap_ceramic') body = '<circle cx="16" cy="10" r="7" fill="#e3b23c"/><path d="M12 16v6M20 16v6" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'cap_elec') body = '<rect x="9" y="3" width="14" height="15" rx="2" fill="#2d4c9a"/><rect x="18" y="3" width="3" height="15" fill="#ccd"/><path d="M12 18v5M20 18v5" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'led') body = '<circle cx="16" cy="10" r="7" fill="#ff4040" opacity=".85"/><path d="M12 17v6M20 17v6" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'diode') body = '<path d="M1 12h7M24 12h7" stroke="#bbb" stroke-width="1.5"/><rect x="8" y="8" width="16" height="8" rx="3" fill="#e08a2a"/><rect x="20" y="8" width="2.5" height="8" fill="#111"/>';
    else if (k === 'button') body = '<rect x="7" y="2" width="18" height="18" rx="2" fill="#2a2c31"/><circle cx="16" cy="11" r="5.5" fill="#666b75"/>';
    else if (k === 'spdt') body = '<rect x="4" y="6" width="24" height="12" rx="2" fill="#b9bec6"/><rect x="8" y="8" width="8" height="8" fill="#2d3036"/>';
    else if (k === 'pot') body = '<rect x="5" y="2" width="22" height="20" rx="2" fill="#2f66bf"/><circle cx="16" cy="12" r="6" fill="#d6bb55"/><rect x="9" y="11" width="14" height="2" fill="#2b2411" transform="rotate(-40 16 12)"/>';
    else if (k === 'to92') body = '<path d="M7 20V10a9 9 0 0 1 18 0v10z" fill="#222"/><path d="M10 20v3M16 20v3M22 20v3" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'buzzer') body = '<circle cx="16" cy="12" r="10" fill="#1a1a1c" stroke="#444"/><circle cx="16" cy="12" r="2" fill="#000"/><text x="9" y="9" font-size="7" fill="#f55">+</text>';
    else if (k === 'sip') body = '<rect x="1" y="9" width="30" height="7" rx="1" fill="#222"/><circle cx="4" cy="12.5" r="1.2" fill="#ccc"/>';
    else if (k === 'to220') body = '<rect x="10" y="1" width="12" height="7" fill="#b9bec6"/><circle cx="16" cy="4.5" r="1.8" fill="#555"/><rect x="10" y="8" width="12" height="9" fill="#222"/><path d="M12 17v6M16 17v6M20 17v6" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'inductor') body = '<path d="M1 12H8M24 12h7" stroke="#bbb" stroke-width="1.5"/><rect x="8" y="8" width="16" height="8" rx="4" fill="#5f8f5a"/><rect x="11" y="8" width="2" height="8" fill="#7b4a1a"/><rect x="15" y="8" width="2" height="8" fill="#111"/>';
    else if (k === 'potpanel') body = '<rect x="6" y="9" width="20" height="10" fill="#2d5a3a"/><circle cx="16" cy="9" r="7" fill="#20232a"/><rect x="15.3" y="3" width="1.4" height="5" fill="#F5EFE5"/><path d="M8 19v4M16 19v4M24 19v4" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'toggle') body = '<rect x="6" y="10" width="20" height="10" rx="1" fill="#1d1e22"/><circle cx="16" cy="14" r="3" fill="#b9bec6"/><path d="M16 14L21 3" stroke="#ddd" stroke-width="2" stroke-linecap="round"/>';
    else if (k === 'keypad') { body = '<rect x="4" y="1" width="24" height="22" rx="2" fill="#1f2633"/>'; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) body += '<rect x="' + (6 + c * 5.2) + '" y="' + (3 + r * 4.9) + '" width="4" height="3.8" rx=".6" fill="' + (c === 3 ? '#8e2c3f' : '#e9e4da') + '"/>'; }
    else if (k === 'lcd') body = '<rect x="1" y="3" width="30" height="18" rx="1" fill="#1d6b45"/><rect x="3" y="6" width="26" height="11" fill="#151515"/><rect x="4.5" y="7.5" width="23" height="8" fill="#9fb73a"/>';
    else if (k === 'speaker') body = '<circle cx="16" cy="12" r="10.5" fill="#2a2d33"/><circle cx="16" cy="12" r="6" fill="none" stroke="#3d424a"/><circle cx="16" cy="12" r="3" fill="#16181c"/>';
    else if (k === 'motor') body = '<rect x="7" y="7" width="18" height="14" rx="2.5" fill="#b9bec6"/><rect x="15.4" y="2" width="1.2" height="5" fill="#c9ced6"/><path d="M11 3h10" stroke="#A65C70" stroke-width="2"/>';
    else if (k === 'battery') body = '<rect x="2" y="6" width="28" height="14" rx="2" fill="#1e1f24"/><rect x="2" y="6" width="10" height="14" rx="2" fill="#A65C70"/><text x="7" y="16" font-size="7" fill="#fff" text-anchor="middle" font-weight="700">9V</text>';
    else if (k === 'term1') body = '<circle cx="16" cy="10" r="6" fill="#d8362e"/><circle cx="16" cy="10" r="2.5" fill="#c9ced6"/><path d="M16 16v7" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'xtal') body = '<rect x="5" y="6" width="22" height="9" rx="4.5" fill="#c9ced6" stroke="#8d939c"/><path d="M11 15v8M21 15v8" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'osc') body = '<rect x="6" y="2" width="20" height="20" rx="2" fill="#c9ced6" stroke="#8d939c"/><path d="M10 14h3v-5h3v5h3v-5h3" fill="none" stroke="#5B172F" stroke-width="1.3"/>';
    else if (k === 'termblock') body = '<rect x="4" y="5" width="24" height="14" rx="1" fill="#2c6db5"/><circle cx="11" cy="12" r="3" fill="#c9ced6"/><circle cx="21" cy="12" r="3" fill="#c9ced6"/>';
    else if (k === 'header') { body = '<rect x="1" y="9" width="30" height="6" fill="#151517"/>'; for (let i = 0; i < 8; i++) body += '<rect x="' + (2.5 + i * 3.7) + '" y="11" width="1.4" height="1.4" fill="#d9b866"/>'; }
    else if (k === 'ldr') body = '<circle cx="16" cy="10" r="7" fill="#d6b878"/><path d="M12 8h8v1.4h-8v1.4h8v1.4h-8" fill="none" stroke="#b2362e" stroke-width=".8"/><path d="M12 17v6M20 17v6" stroke="#bbb" stroke-width="1.5"/>';
    else if (k === 'psu') body = '<rect x="2" y="3" width="28" height="18" rx="2" fill="#39414d"/><circle cx="10" cy="15" r="3" fill="#d8362e"/><circle cx="22" cy="15" r="3" fill="#222"/>';
    return '<svg viewBox="0 0 32 24" width="32" height="24">' + body + '</svg>';
  }
  const SUP = { full: ['sim', 'Simulated'], partial: ['part', 'Simplified model'], visual: ['vis', 'Visual only'] };
  Pn.supportBadge = function (d, long) {
    const s = SUP[d.support] || SUP.full;
    return h('span', { class: 'sup sup-' + s[0], title: (Pt.SUPPORT[d.support] || {}).long + (d.supportNote ? ': ' + d.supportNote : ''), text: long ? s[1] : s[1].split(' ')[0] });
  };
  /** Text that the library and the components page search in. */
  Pn.searchText = d => (d.name + ' ' + d.type + ' ' + d.category + ' ' + d.group + ' ' + (d.family || '') + ' ' + (d.desc || '') + ' ' + (d.support === 'visual' ? 'visual only' : 'simulated')).toLowerCase();
  const openGroups = {};
  Pn.buildLibrary = function () {
    const root = document.getElementById('lib-list'), q = (document.getElementById('lib-search').value || '').trim().toLowerCase();
    root.textContent = '';
    // tools first: the jumper wire is the Wire tool
    if (!q || 'jumper wire wire tool connect'.includes(q)) root.appendChild(h('div', { class: 'lib-item lib-tool', 'data-type': '__wire', title: 'Jumper wire: use the Wire tool (W) to connect holes, terminals and boards',
      onclick: () => UI.App.setTool('wire') }, h('div', { class: 'lib-ico', html: '<svg viewBox="0 0 32 24" width="32" height="24"><path d="M4 18C8 4 24 4 28 18" fill="none" stroke="#2f6fd8" stroke-width="2.2" stroke-linecap="round"/><rect x="2.5" y="17" width="3" height="5" fill="#bbb"/><rect x="26.5" y="17" width="3" height="5" fill="#bbb"/></svg>' }),
      h('div', { class: 'lib-txt' }, h('b', { text: 'Jumper wire' }), h('small', { text: 'Wire tool \u00b7 press W' }))));
    let any = false;
    for (const grp of Pt.GROUPS) {
      const items = [];
      for (const cat of grp.cats) for (const t in Pt.defs) { const d = Pt.defs[t]; if (d.category === cat && (!q || Pn.searchText(d).includes(q))) items.push(d); }
      if (!items.length) continue; any = true;
      const sec = h('div', { class: 'lib-cat' + (!q && openGroups[grp.name] === false ? ' collapsed' : '') });
      sec.appendChild(h('div', { class: 'lib-cat-h', html: UI.icon('chev', 12) + '<span>' + grp.name + '</span><em>' + items.length + '</em>',
        onclick: () => { sec.classList.toggle('collapsed'); openGroups[grp.name] = !sec.classList.contains('collapsed'); } }));
      items.forEach(d => {
        const it = h('div', { class: 'lib-item', title: d.desc || d.name, 'data-type': d.type,
          onpointerdown: e => { if (e.button !== 0 || e.target.closest('.lib-vbtn, .lib-var')) return; e.preventDefault(); UI.Interaction.beginLibDrag(d.type, e); } },
          h('div', { class: 'lib-ico', html: miniIcon(d) }),
          h('div', { class: 'lib-txt' }, h('b', { text: d.name }), h('small', {}, (d.family ? d.family + ' \u00b7 ' : '') + d.pins.length + (d.offboard ? ' terminals' : d.pins.length === 1 ? ' pin' : ' pins') + ' ', Pn.supportBadge(d))),
          d.variants ? h('button', { class: 'lib-vbtn', title: 'Common values', html: UI.icon('chev', 12), onclick: e => { e.stopPropagation(); it.classList.toggle('open'); } }) : null);
        sec.appendChild(it);
        if (d.variants) sec.appendChild(h('div', { class: 'lib-vars' }, d.variants.map(v => h('span', { class: 'lib-var', text: v.label, title: 'Drag onto a breadboard (' + d.name + ', ' + v.label + ')',
          onpointerdown: e => { if (e.button !== 0) return; e.preventDefault(); UI.Interaction.beginLibDrag(d.type, e, v.props); } }))));
      });
      root.appendChild(sec);
    }
    if (!any) root.appendChild(h('div', { class: 'empty', text: 'No parts match "' + q + '"' }));
  };

  /* ======================= properties ======================= */
  const DIR_CLASS = { in: 'in', out: 'out', pwr: 'pwr', gnd: 'gnd', pas: 'pas', nc: 'nc' };
  function field(label, ctrl) { return h('div', { class: 'frow' }, h('label', { text: label }), ctrl); }
  Pn.PIN_COLORS = { pwr: '#B23A32', gnd: '#3F5F8A', out: '#3E6E4B', in: '#292326', nc: '#A49A9C', pas: '#7A6A4F', io: '#A65C70' };
  function pinoutSvg(def) {
    const n = def.pins.length, hh = n / 2, rowH = 15, W = 230, H = hh * rowH + 26;
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', class: 'pinout-svg' });
    el('rect', { x: 78, y: 14, width: 74, height: hh * rowH + 2, rx: 3, fill: '#292326', stroke: '#1A1517' }, svg);
    el('path', { d: 'M105 14a10 10 0 0 0 20 0', fill: '#F5EFE5', stroke: '#1A1517' }, svg);
    def.pins.forEach(p => {
      const left = p.n <= hh, row = left ? p.n - 1 : n - p.n, y = 22 + row * rowH + 6;
      const col = Pn.PIN_COLORS[p.dir] || Pn.PIN_COLORS.in;
      el('rect', { x: left ? 70 : 152, y: y - 3, width: 8, height: 4, fill: '#B9B2A6' }, svg);
      const t1 = el('text', { x: left ? 66 : 164, y: y + 2.5, 'text-anchor': left ? 'end' : 'start', 'font-size': 10, fill: col, 'font-family': 'monospace' }, svg); t1.textContent = p.name;
      const t2 = el('text', { x: left ? 84 : 146, y: y + 3, 'text-anchor': left ? 'start' : 'end', 'font-size': 8, fill: '#C9B79E' }, svg); t2.textContent = p.n;
    });
    return svg;
  }
  Pn.pinoutSvg = pinoutSvg; Pn.miniIcon = miniIcon;
  const SWATCH = (cur, onPick) => {
    const box = h('div', { class: 'swatches' });
    UI.WIRE_ORDER.forEach(c => box.appendChild(h('button', { class: 'sw' + (c === cur ? ' on' : ''), title: c, style: { background: UI.WIRE_COLORS[c] }, onclick: () => onPick(c) })));
    return box;
  };
  Pn.SWATCH = SWATCH;

  function applyEdit(part, label, mutate, revalidate) {
    const backup = C().deepCopy(part);
    mutate(part);
    if (revalidate && Pt.defs[part.type].fp) {
      const v = C().validate(S.project, part, part.id);
      if (!v.ok) { Object.keys(part).forEach(k => delete part[k]); Object.assign(part, backup); UI.toast('Not possible: ' + v.errors[0], 'warn'); Pn.renderProps(); return; }
    }
    UI.App.commit(label);
  }
  function renamePart(part, nid) {
    nid = nid.trim();
    if (!nid || nid === part.id) { Pn.renderProps(); return; }
    if (S.project.parts.some(p => p.id === nid)) { UI.toast('Id ' + nid + ' is already used', 'warn'); Pn.renderProps(); return; }
    const old = part.id, p = S.project;
    p.wires.forEach(w => { if (w.a.part === old) w.a.part = nid; if (w.b.part === old) w.b.part = nid; });
    if (p.readouts) for (const k in p.readouts) { const v = p.readouts[k]; if (Array.isArray(v)) p.readouts[k] = v.map(x => x === old ? nid : x); }
    part.id = nid; S.selection = { kind: 'part', id: nid };
    UI.App.commit('Rename ' + old);
  }

  Pn.renderProps = function () {
    if (!S.project) return;
    const box = document.getElementById('props-body'); box.textContent = '';
    const sel = S.selection, p = S.project, locked = UI.isLocked();
    if (!sel) {
      box.appendChild(h('div', { class: 'hint' }, h('b', { text: 'Nothing selected' }), h('p', { text: 'Click a part, wire or board edge. Drag a part from the library onto a breadboard (pin 1 snaps to the nearest hole).' }),
        field('Project', h('input', { type: 'text', value: p.title || '', disabled: locked, onchange: e => { p.title = e.target.value; UI.App.commit('Rename project'); } })),
        h('div', { class: 'kv' }, h('span', { text: 'Boards' }), h('b', { text: p.boards.length }), h('span', { text: 'Parts' }), h('b', { text: p.parts.length }), h('span', { text: 'Wires' }), h('b', { text: p.wires.length }))));
      return;
    }
    if (sel.kind === 'board') {
      const b = p.boards.find(x => x.id === sel.id); if (!b) return;
      box.appendChild(h('div', { class: 'ph' }, h('b', { text: 'Breadboard ' + b.id }), h('span', { class: 'tag', text: 'MB-102 \u2022 830 holes' })));
      box.appendChild(field('Label', h('input', { type: 'text', value: b.label || '', disabled: locked, onchange: e => { b.label = e.target.value; UI.App.commit('Label board'); } })));
      box.appendChild(h('div', { class: 'kv' }, h('span', { text: 'x / y (mm)' }), h('b', { text: b.x + ' / ' + b.y }),
        h('span', { text: 'Parts' }), h('b', { text: p.parts.filter(x => x.board === b.id).length })));
      box.appendChild(h('div', { class: 'btns' }, h('button', { class: 'btn danger', html: UI.icon('trash', 14) + ' Remove board', disabled: locked, onclick: () => UI.Interaction.removeBoard(b.id) })));
      box.appendChild(h('p', { class: 'hint small', text: 'Drag the board by its outer edge / title strip to move it.' }));
      return;
    }
    if (sel.kind === 'wire') {
      const w = p.wires.find(x => x.id === sel.id); if (!w) return;
      const ds = e => e.hole ? e.hole : e.part + ' pin ' + e.pin;
      box.appendChild(h('div', { class: 'ph' }, h('b', { text: 'Wire ' + w.id }), h('span', { class: 'tag', text: w.color })));
      box.appendChild(h('div', { class: 'kv' }, h('span', { text: 'From' }), h('b', { text: ds(w.a) }), h('span', { text: 'To' }), h('b', { text: ds(w.b) }), h('span', { text: 'Bends' }), h('b', { text: (w.points || []).length })));
      box.appendChild(field('Colour', SWATCH(w.color, c => { if (locked) return; w.color = c; UI.App.commit('Wire colour'); })));
      box.appendChild(h('div', { class: 'btns' },
        h('button', { class: 'btn', text: 'Clear bends', disabled: locked || !(w.points || []).length, onclick: () => { w.points = []; UI.App.commit('Clear bends'); } }),
        h('button', { class: 'btn danger', html: UI.icon('trash', 14) + ' Delete', disabled: locked, onclick: () => UI.Interaction.deleteSelection() })));
      box.appendChild(h('p', { class: 'hint small', text: 'Double-click the wire to add a bend point; drag the round handles to reshape; double-click a bend handle to remove it.' }));
      return;
    }
    const part = p.parts.find(x => x.id === sel.id); if (!part) return;
    const def = Pt.defs[part.type];
    box.appendChild(h('div', { class: 'ph' }, h('b', { text: part.id }), h('span', { class: 'tag', text: def.name })));
    box.appendChild(field('Id', h('input', { type: 'text', value: part.id, disabled: locked, onchange: e => renamePart(part, e.target.value) })));
    box.appendChild(field('Type', h('input', { type: 'text', value: part.type, disabled: true })));
    box.appendChild(field('Label', h('input', { type: 'text', value: part.label || '', placeholder: 'optional text on part', disabled: locked, onchange: e => applyEdit(part, 'Label', x => { x.label = e.target.value; }) })));
    box.appendChild(h('p', { class: 'desc', text: def.desc || '' }));
    if (def.support !== 'full') box.appendChild(h('div', { class: 'supnote sup-' + (def.support === 'visual' ? 'vis' : 'part') }, Pn.supportBadge(def, true), h('span', { text: def.supportNote })));

    // editable props
    const pr = part.props, k = def.render, T = Pt.simType(def);
    const valInput = (unit, key) => h('input', { type: 'text', value: C().fmtShort(+pr[key]), disabled: locked, title: 'e.g. 4.7k, 100n, 10u',
      onchange: e => { const v = C().parseSI(e.target.value); if (!(v > 0)) { UI.toast('Invalid value', 'warn'); Pn.renderProps(); return; } applyEdit(part, 'Edit value', x => { x.props[key] = v; }); } });
    if (T === 'RES') {
      const list = C().eSeriesList(), cur = +pr.value, sel2 = h('select', { disabled: locked, onchange: e => { const v = +e.target.value; if (v) applyEdit(part, 'Resistor value', x => { x.props.value = v; }); } });
      if (!list.includes(cur)) sel2.appendChild(h('option', { value: cur, text: C().fmtSI(cur, '\u03a9') + ' (custom)' }));
      list.forEach(v => sel2.appendChild(h('option', { value: v, text: C().fmtSI(v, '\u03a9') })));
      sel2.value = String(cur);
      box.appendChild(field('Value (E24)', sel2)); box.appendChild(field('Value (type)', valInput('\u03a9', 'value')));
      box.appendChild(field('Span (pitches)', h('input', { type: 'number', min: 1, max: 20, step: 1, value: pr.span || 3, disabled: locked, onchange: e => { const s = Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 3)); applyEdit(part, 'Resistor span', x => { x.props.span = s; }, true); } })));
      box.appendChild(h('div', { class: 'bands' }, h('small', { text: 'Colour code:' }), ...UI.PartRender.bandColors(cur).concat([UI.BAND_GOLD]).map(c => h('i', { style: { background: c } }))));
    } else if (T === 'CAP_CER' || T === 'CAP_ELEC') box.appendChild(field('Capacitance (F)', valInput('F', 'value')));
    else if (T === 'SIP9') box.appendChild(field('Resistance (\u03a9)', valInput('\u03a9', 'value')));
    else if (T === 'POT') {
      box.appendChild(field('Resistance (\u03a9)', valInput('\u03a9', 'value')));
      const out = h('b', { text: Math.round(pr.pos * 100) + '%' });
      const sl = h('input', { type: 'range', min: 0, max: 1, step: 0.005, value: pr.pos, id: 'pot-slider',
        oninput: e => { out.textContent = Math.round(e.target.value * 100) + '%'; if (locked) UI.Interaction.setProp(part, 'pos', +e.target.value); else { part.props.pos = +e.target.value; UI.App.refreshDynamic(); } },
        onchange: e => { if (!locked) UI.App.commit('Pot position'); } });
      box.appendChild(field('Position', h('div', { class: 'slrow' }, sl, out)));
    } else if (k === 'led' || k === 'seg7') {
      const s = h('select', { disabled: locked, onchange: e => applyEdit(part, 'Colour', x => { x.props.color = e.target.value; }) });
      Object.keys(UI.LED_COLORS).forEach(c => s.appendChild(h('option', { value: c, text: c })));
      s.value = pr.color || 'red'; box.appendChild(field('Colour', s));
    } else if (T === 'BUTTON') {
      box.appendChild(field('Caption', h('input', { type: 'text', value: pr.label || '', disabled: locked, onchange: e => applyEdit(part, 'Button label', x => { x.props.label = e.target.value; }) })));
    } else if (T === 'SPDT') {
      box.appendChild(field('Caption', h('input', { type: 'text', value: pr.label || '', disabled: locked, onchange: e => applyEdit(part, 'Switch label', x => { x.props.label = e.target.value; }) })));
      const s = h('select', { onchange: e => { if (locked) UI.Interaction.setProp(part, 'pos', +e.target.value); else applyEdit(part, 'Switch position', x => { x.props.pos = +e.target.value; }); } },
        h('option', { value: 0, text: '0  (COM \u2192 T1, pin 1)' }), h('option', { value: 1, text: '1  (COM \u2192 T2, pin 3)' }));
      s.value = pr.pos ? 1 : 0; box.appendChild(field('Position', s));
    } else if (def.contact === 'dip') {
      const row = h('div', { class: 'chk4' }), nsw = def.pins.length / 2;
      for (let i = 0; i < nsw; i++) row.appendChild(h('label', {}, h('input', { type: 'checkbox', checked: !!(pr.on || [])[i], onchange: e => { const on = (pr.on || new Array(nsw).fill(false)).slice(); on[i] = e.target.checked; if (locked) UI.Interaction.setProp(part, 'on', on); else applyEdit(part, 'DIP switch', x => { x.props.on = on; }); } }), ' ' + (i + 1)));
      box.appendChild(field('Switches ON', row));
    } else if (T === 'INDUCTOR') box.appendChild(field('Inductance (H)', valInput('H', 'value')));
    else if (T === 'OSC_CLK' || T === 'XTAL') {
      const s = h('select', { onchange: e => { const v = +e.target.value; if (locked) UI.Interaction.setProp(part, 'freq', v); else applyEdit(part, 'Frequency', x => { x.props.freq = v; }); } });
      def.variants.forEach(v => s.appendChild(h('option', { value: v.props.freq, text: v.label })));
      s.value = String(pr.freq); box.appendChild(field('Frequency', s));
    } else if (T === 'KEYPAD4X4') box.appendChild(h('p', { class: 'hint small', text: 'While simulating, click a key to press it (shift-click latches it). Pressed key: ' + (pr.key || 'none') }));
    else if (T === 'PSU5V') {
      box.appendChild(field('Power', h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: pr.on !== false, onchange: e => { if (locked) UI.Interaction.setProp(part, 'on', e.target.checked); else applyEdit(part, 'PSU power', x => { x.props.on = e.target.checked; }); } }), ' Output ON')));
    }
    box.appendChild(h('div', { class: 'btns' },
      h('button', { class: 'btn', html: UI.icon('rotate', 14) + ' Rotate (R)', disabled: locked, onclick: () => UI.Interaction.rotateSelection() }),
      h('button', { class: 'btn', html: UI.icon('copy', 14) + ' Duplicate', disabled: locked, onclick: () => UI.Interaction.duplicateSelection() }),
      h('button', { class: 'btn danger', html: UI.icon('trash', 14) + ' Delete', disabled: locked, onclick: () => UI.Interaction.deleteSelection() })));

    // pinout table
    const refs = C().pinRefs(p, part);
    const tb = h('table', { class: 'pintable' }, h('thead', {}, h('tr', {}, h('th', { text: 'n' }), h('th', { text: 'name' }), h('th', { text: 'dir' }), h('th', { text: 'hole' }), h('th', { text: 'value' }))));
    const tbody = h('tbody'); tb.appendChild(tbody);
    def.pins.forEach(pin => tbody.appendChild(h('tr', { 'data-pin': pin.n }, h('td', { text: pin.n }), h('td', { class: 'pn', text: pin.name }), h('td', { class: 'dir ' + DIR_CLASS[pin.dir], text: pin.dir }),
      h('td', { class: 'mono', text: refs[pin.n] || (def.offboard ? 'terminal' : '\u2014') }), h('td', { class: 'pv' }))));
    box.appendChild(h('div', { class: 'sub', text: 'Pinout' })); box.appendChild(tb);
    if ((def.render === 'dip' || def.render === 'dipsw') && def.pins.length % 2 === 0 && def.fp && def.fp[def.pins.length]) { box.appendChild(h('div', { class: 'sub', text: 'Pin diagram (notch / pin 1 at left, top view)' })); const d = h('div', { class: 'pdiag' }); d.appendChild(pinoutSvg(def)); box.appendChild(d); }
    Pn.tickProps();
  };
  const badge = v => v === 1 ? ['H', 'hi'] : v === 0 ? ['L', 'lo'] : v === 'Z' ? ['Z', 'z'] : v === 'X' ? ['X', 'x'] : ['', ''];
  Pn.tickProps = function () {
    if (!S.project) return;
    const sel = S.selection; if (!sel || sel.kind !== 'part') return;
    const rows = document.querySelectorAll('#props-body .pintable tbody tr');
    const running = S.sim && S.sim.state !== 'stopped';
    rows.forEach(tr => {
      const td = tr.querySelector('.pv'); if (!td) return;
      if (!running || !S.sim.pinValue) { td.textContent = ''; td.className = 'pv'; return; }
      const v = S.sim.pinValue(sel.id, +tr.getAttribute('data-pin')), b = badge(v && typeof v === 'object' ? v.v : v);
      td.textContent = b[0]; td.className = 'pv sig ' + b[1];
    });
    const sl = document.getElementById('pot-slider'), part = S.project.parts.find(p => p.id === sel.id);
    if (sl && part && document.activeElement !== sl) sl.value = part.props.pos;
  };

  /* ======================= diagnostics ======================= */
  let diagSig = '';
  Pn.getDiagnostics = function () {
    if (!S.project) return [];
    if (S.sim && S.sim.state !== 'stopped' && S.sim.diagnostics) return S.sim.diagnostics() || [];
    if (BB.Netlist && BB.Netlist.build) return BB.Netlist.build(S.project).staticErrors || [];
    return [];
  };
  Pn.refreshDiag = function (force) {
    const list = Pn.getDiagnostics();
    const sig = JSON.stringify(list); if (!force && sig === diagSig) return; diagSig = sig;
    const box = document.getElementById('diag-body'); box.textContent = '';
    const cnt = { error: 0, warning: 0, info: 0 }; list.forEach(d => { cnt[d.level] = (cnt[d.level] || 0) + 1; });
    document.getElementById('diag-count').innerHTML = '<span class="cnt e">' + cnt.error + '</span><span class="cnt w">' + cnt.warning + '</span><span class="cnt i">' + cnt.info + '</span>';
    if (!list.length) { box.appendChild(h('div', { class: 'empty ok', text: BB.Netlist ? 'No problems found.' : 'Netlist engine not loaded \u2014 no checks available.' })); return; }
    const order = { error: 0, warning: 1, info: 2 };
    list.slice().sort((a, b) => order[a.level] - order[b.level]).forEach(d => {
      box.appendChild(h('div', { class: 'diag ' + d.level, title: d.code || '', onclick: () => Pn.focusDiag(d) }, h('i', { class: 'lv' }), h('span', { text: d.msg })));
    });
  };
  Pn.flash = function (x, y) {
    const L = UI.L.flash; L.textContent = '';
    el('circle', { cx: x, cy: y, r: 4, class: 'flash-ring' }, L);
    clearTimeout(Pn._ft); Pn._ft = setTimeout(() => { L.textContent = ''; }, 3500);
  };
  Pn.focusDiag = function (d) {
    const p = S.project; let pos = null;
    if (d.part) {
      const part = p.parts.find(x => x.id === d.part);
      if (part) {
        UI.App.select({ kind: 'part', id: part.id });
        pos = d.pin != null ? UI.PartRender.pinWorld(p, part, d.pin) : null;
        if (!pos) { const o = UI.PartRender.origin(p, part); pos = o; }
      }
    } else if (d.hole) pos = UI.WireRender.endXY(p, { hole: d.hole });
    if (pos) { UI.Viewport.centerOn(pos.x, pos.y, 6); Pn.flash(pos.x, pos.y); }
  };

  /* ======================= signals ======================= */
  let sigNames = '';
  Pn.refreshSignals = function () {
    if (!S.project) return;
    const box = document.getElementById('sig-body'), labels = S.project.labels || [];
    const running = S.sim && S.sim.state !== 'stopped' && S.sim.namedSignals;
    const sigs = running ? (S.sim.namedSignals() || []) : labels.map(l => ({ name: l.name, v: null }));
    const names = sigs.map(s => s.name).join('|');
    if (names !== sigNames) {
      sigNames = names; box.textContent = '';
      if (!sigs.length) { box.appendChild(h('div', { class: 'empty', text: 'No named signals (project.labels is empty).' })); return; }
      const t = h('table', { class: 'sigtable' }); box.appendChild(t);
      sigs.forEach(s => { const lb = labels.find(l => l.name === s.name); t.appendChild(h('tr', { 'data-name': s.name, onclick: () => { if (lb) { const pp = UI.WireRender.endXY(S.project, { hole: lb.hole }); if (pp) { UI.Viewport.centerOn(pp.x, pp.y, 6); Pn.flash(pp.x, pp.y); } } } }, h('td', { class: 'sn', text: s.name }), h('td', { class: 'sb' }, h('span', { class: 'sig' })))); });
    }
    box.querySelectorAll('tr').forEach((tr, i) => {
      const s = sigs[i]; const sp = tr.querySelector('.sig'); if (!s) return;
      const b = s.v == null ? ['\u2014', ''] : s.v === 1 ? ['HIGH', 'hi'] : s.v === 0 ? ['LOW', 'lo'] : s.v === 'Z' ? ['Z', 'z'] : ['X', 'x'];
      if (sp.textContent !== b[0]) { sp.textContent = b[0]; sp.className = 'sig ' + b[1]; }
    });
  };

  /* ======================= readouts ======================= */
  function makeLcd(chars, scale) {
    const W = 7.6, Hh = 12.6, gap = 2.2;
    const sh = UI.Seg7.shapes(W - 1.4, Hh - 1.6, 1.5);
    const slots = []; let x = 0; const svg = el('svg', { class: 'lcd', height: 54 * (scale || 1) });
    for (const ch of chars) {
      if (ch === ':') { el('circle', { cx: x + 1, cy: Hh * 0.33, r: 0.85, fill: '#F5EFE5' }, svg); el('circle', { cx: x + 1, cy: Hh * 0.67, r: 0.85, fill: '#F5EFE5' }, svg); x += 3; slots.push(null); continue; }
      const g = el('g', { transform: 'translate(' + (x + W / 2) + ' ' + (Hh / 2) + ') skewX(-5)' }, svg), s = {};
      'abcdefg'.split('').forEach(k => { s[k] = el('path', { d: sh[k], fill: '#F5EFE5', opacity: 0.09 }, g); });
      slots.push(s); x += W + gap;
    }
    svg.setAttribute('viewBox', '-1 -1 ' + (x + 0.5) + ' ' + (Hh + 2)); svg.setAttribute('width', (x + 1.5) * 54 * (scale || 1) / (Hh + 2));
    return { svg, set(str) {
      for (let i = 0; i < slots.length; i++) { const s = slots[i]; if (!s) continue; const c = str[i] || ' ', on = c === '-' ? 'g' : (UI.Seg7.CHARS[c] || ''); for (const k in s) s[k].setAttribute('opacity', on.indexOf(k) >= 0 ? 1 : 0.09); }
    } };
  }
  const RO = {};
  Pn.buildReadouts = function () {
    const sec = document.getElementById('sec-readouts'), box = document.getElementById('ro-body'); box.textContent = '';
    const r = S.project.readouts; Object.keys(RO).forEach(k => delete RO[k]);
    if (!r || !Object.keys(r).length) { sec.style.display = 'none'; return; }
    sec.style.display = '';
    const row = (title, lcd, extra) => { const d = h('div', { class: 'ro' }, h('div', { class: 'ro-t', text: title }), h('div', { class: 'ro-v' }, lcd.svg, extra || null)); box.appendChild(d); return lcd; };
    if (r.clock24) {
      RO.c24 = row('Digital clock (24 h)', makeLcd('88:88:88'));
      if (r.clock12) { RO.ampm = h('b', { class: 'ampm', text: '--' }); RO.c12 = row('Digital clock (12 h)', makeLcd('88:88:88'), RO.ampm); }
    }
    if (r.countdown) RO.cd = row(r.shared ? 'Countdown (same counters, stopwatch mode)' : 'Countdown', makeLcd('88:88:88'));
    if (r.displays) { RO.dsp = h('div', { class: 'dsp', text: '' }); box.appendChild(h('div', { class: 'ro' }, h('div', { class: 'ro-t', text: 'Displays show (decoded from lit segments)' }), RO.dsp)); }
  };
  function digits(ids, sim) {
    const v = ids.map(id => { const pv = sim.partView(id); return pv && typeof pv.q === 'number' ? pv.q : null; });
    return v;
  }
  const two = (a, b) => (a == null || b == null || a > 9 || b > 9) ? null : a * 10 + b;
  const f2 = n => n == null ? '--' : (n < 10 ? '0' : '') + n;
  Pn.tickReadouts = function () {
    if (!S.project) return;
    const r = S.project.readouts; if (!r || (!RO.c24 && !RO.cd && !RO.dsp)) return;
    const sim = S.sim, run = sim && sim.state !== 'stopped' && sim.partView;
    if (!run) { ['c24', 'c12', 'cd'].forEach(k => RO[k] && RO[k].set('--:--:--')); if (RO.dsp) RO.dsp.textContent = ''; if (RO.ampm) RO.ampm.textContent = '--'; return; }
    let mm = null, ss = null;
    // shared counters (7-board design): the six counters hold the clock in CLOCK mode and the countdown in STOPWATCH mode
    let mode = null;
    if (r.shared && sim.namedSignals) { const m = (sim.namedSignals() || []).find(x => x.name === r.shared.label); mode = m ? m.v : null; }
    if (RO.c24 && r.clock24) {
      const q = digits(r.clock24, sim); mm = two(q[2], q[3]); ss = two(q[4], q[5]);
      RO.c24.set(f2(two(q[0], q[1])) + ':' + f2(mm) + ':' + f2(ss));
    }
    if (RO.c12 && r.clock12) {
      const q = digits(r.clock12, sim); let hh = two(q[0], q[1]);
      if (hh === 0 && r.clock12ZeroIs != null) hh = r.clock12ZeroIs;   // mod-12 counter: 00 is displayed as 12 by the circuit
      RO.c12.set(f2(hh) + ':' + f2(mm) + ':' + f2(ss));
      if (r.ampm && sim.namedSignals) { const s = (sim.namedSignals() || []).find(x => x.name === r.ampm.label); RO.ampm.textContent = !s ? '--' : s.v === 1 ? 'PM' : s.v === 0 ? 'AM' : '--'; }
    }
    if (RO.cd && r.countdown) { const q = digits(r.countdown, sim); RO.cd.set(f2(two(q[0], q[1])) + ':' + f2(two(q[2], q[3])) + ':' + f2(two(q[4], q[5]))); }
    if (r.shared && mode === 1) { if (RO.c24) RO.c24.set('--:--:--'); if (RO.c12) RO.c12.set('--:--:--'); if (RO.ampm) RO.ampm.textContent = '--'; }
    if (r.shared && mode === 0 && RO.cd) RO.cd.set('--:--:--');
    if (RO.dsp && r.displays) RO.dsp.textContent = r.displays.map(id => { const pv = sim.partView(id); return UI.Seg7.decode(pv && pv.lit); }).map(c => c === ' ' ? '\u00b7' : c).join(' ');
  };

  Pn.tick = function () { Pn.tickProps(); Pn.refreshSignals(); Pn.tickReadouts(); if (S.sim && S.sim.state !== 'stopped') Pn.refreshDiag(); };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
