/* My Workspace: several named projects kept in this browser (localStorage).
 * Index and project bodies are stored under separate keys so listing never parses large circuits.
 *   bbsim.ws.index.v1      [{id, title, created, updated, boards, parts, wires, source}]
 *   bbsim.ws.p.<id>        project JSON (bbsim-1)
 */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const IDX = 'bbsim.ws.index.v1', PK = 'bbsim.ws.p.';
  const ls = () => { try { return window.localStorage; } catch (e) { return null; } };

  function readIndex() { try { return JSON.parse(ls().getItem(IDX) || '[]'); } catch (e) { return []; } }
  function writeIndex(list) { ls().setItem(IDX, JSON.stringify(list)); UI.bus.emit('workspace'); }
  function stats(p) { return { boards: p.boards.length, parts: p.parts.filter(x => !(BB.Parts.defs[x.type] || {}).offboard).length, wires: p.wires.length }; }
  function newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  const W = UI.Workspace = {
    available() { try { const s = ls(); s.setItem('bbsim.ws.test', '1'); s.removeItem('bbsim.ws.test'); return true; } catch (e) { return false; } },
    list() { return readIndex().sort((a, b) => b.updated - a.updated); },
    meta(id) { return readIndex().find(x => x.id === id) || null; },
    /** Parsed + normalised project, or null. */
    get(id) {
      const s = ls() && ls().getItem(PK + id); if (!s) return null;
      try { return UI.Storage.parse(s); } catch (e) { return null; }
    },
    /** Create or overwrite. Returns the id. Throws when storage is full. */
    put(project, opts) {
      opts = opts || {};
      const list = readIndex(), now = Date.now();
      let id = opts.id && list.some(x => x.id === opts.id) ? opts.id : null;
      const json = UI.Compat.toJSON(project);
      if (!id) id = newId();
      ls().setItem(PK + id, json);
      const m = list.find(x => x.id === id);
      const st = stats(project);
      if (m) Object.assign(m, st, { title: project.title || m.title, updated: now });
      else list.push(Object.assign({ id, title: project.title || 'Untitled', created: now, updated: now, source: opts.source || '' }, st));
      writeIndex(list);
      return id;
    },
    rename(id, title) {
      const list = readIndex(), m = list.find(x => x.id === id); if (!m) return;
      m.title = title; m.updated = Date.now();
      const p = W.get(id); if (p) { p.title = title; ls().setItem(PK + id, UI.Compat.toJSON(p)); }
      writeIndex(list);
      if (UI.S.wsId === id && UI.S.project) { UI.S.project.title = title; if (UI.App.updateTitle) UI.App.updateTitle(); }
    },
    duplicate(id) {
      const p = W.get(id); if (!p) return null;
      p.title = (p.title || 'Untitled') + ' (copy)';
      return W.put(p, { source: (W.meta(id) || {}).source });
    },
    remove(id) {
      ls().removeItem(PK + id); writeIndex(readIndex().filter(x => x.id !== id));
      if (UI.S.wsId === id) { UI.S.wsId = null; UI.bus.emit('title'); }
    },
    /** Save the project open in the simulator. First save asks for a name. */
    saveCurrent(cb) {
      const S = UI.S; if (!S.project) return;
      if (!W.available()) { UI.toast('This browser blocks local storage, so projects cannot be saved here. Use Export instead.', 'err'); return; }
      const doSave = () => {
        try {
          const existed = !!(S.wsId && W.meta(S.wsId));
          S.wsId = W.put(S.project, { id: S.wsId });
          S.dirty = false; UI.Storage.autosave(); UI.bus.emit('title');
          UI.toast((existed ? 'Saved \u201c' : 'Added \u201c') + S.project.title + '\u201d to My Workspace', 'ok');
          if (cb) cb(S.wsId);
        } catch (e) { UI.toast('Could not save: browser storage is full. Export the project or delete old ones.', 'err'); }
      };
      if (S.wsId && W.meta(S.wsId)) { doSave(); return; }
      const inp = UI.h('input', { type: 'text', value: S.project.title && S.project.title !== 'Untitled' ? S.project.title : '' , placeholder: 'e.g. Traffic light controller' });
      UI.modal({ title: 'Save to My Workspace', body: UI.h('div', {}, UI.h('div', { text: 'Project name' }), inp),
        buttons: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onClick: () => { S.project.title = inp.value.trim() || 'Untitled'; UI.App.updateTitle(); doSave(); } }] });
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') document.querySelector('.modal-btns .btn.primary').click(); });
    },
    exportOne(id) {
      const p = W.get(id); if (!p) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([UI.Compat.toJSON(p)], { type: 'application/json' }));
      a.download = ((p.title || 'project').replace(/[^\w\-]+/g, '_') || 'project') + '.bbsim.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    importFiles(files, done) {
      let n = 0, bad = [];
      const all = Array.from(files || []);
      if (!all.length) return;
      all.forEach(f => {
        const r = new FileReader();
        r.onload = () => {
          try { const p = UI.Storage.parse(String(r.result)); if (!p.title || p.title === 'Untitled') p.title = f.name.replace(/\.bbsim\.json$|\.json$/i, ''); W.put(p, { source: 'import' }); }
          catch (e) { bad.push(f.name + ': ' + e.message); }
          if (++n === all.length) { if (bad.length) UI.toast('Could not import ' + bad.join('; '), 'err'); else UI.toast('Imported ' + n + ' project' + (n > 1 ? 's' : ''), 'ok'); if (done) done(); }
        };
        r.readAsText(f);
      });
    },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
