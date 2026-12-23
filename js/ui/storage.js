/* Save (JSON download), load (file input) and localStorage autosave. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const KEY = 'bbsim.autosave.v1';
  const St = UI.Storage = {
    /** Serialise current project to a JSON string. */
    serialize() { return UI.Compat.toJSON(UI.S.project); },
    /** Parse + normalise a JSON string into a project (throws on error). */
    parse(str) { return UI.Compat.normalize(UI.Compat.fromJSON(str)); },
    save() {
      const str = St.serialize();
      const blob = new Blob([str], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = ((UI.S.project.title || 'bbsim').replace(/[^\w\-]+/g, '_') || 'bbsim') + '.bbsim.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      UI.toast('Project saved as ' + a.download, 'ok');
    },
    openFileDialog() { const i = document.getElementById('file-input'); i.value = ''; i.click(); },
    onFile(file) {
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        let p;
        try { p = St.parse(String(r.result)); } catch (err) { UI.toast('Could not load: ' + err.message, 'err'); return; }
        UI.App.loadProject(p, { fit: true }); UI.toast('Loaded ' + file.name, 'ok');
      };
      r.readAsText(file);
    },
    autosave() {
      try { localStorage.setItem(KEY, St.serialize()); localStorage.setItem(KEY + '.wsid', UI.S.wsId || ''); } catch (e) { /* storage unavailable or full */ }
    },
    readAutosaveWsId() { try { return localStorage.getItem(KEY + '.wsid') || null; } catch (e) { return null; } },
    readAutosave() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    clearAutosave() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
