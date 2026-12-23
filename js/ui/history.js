/* Undo / redo of project snapshots (cap 100). */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  let undo = [], redo = [], present = null;
  const H = UI.History = {
    CAP: 100,
    reset(project) { undo = []; redo = []; present = JSON.stringify(project); UI.bus.emit('history'); },
    commit(project) {
      const s = JSON.stringify(project);
      if (s === present) return false;
      undo.push(present); if (undo.length > H.CAP) undo.shift();
      redo = []; present = s; UI.bus.emit('history'); return true;
    },
    canUndo() { return undo.length > 0; }, canRedo() { return redo.length > 0; },
    undo() { if (!undo.length) return null; redo.push(present); present = undo.pop(); UI.bus.emit('history'); return JSON.parse(present); },
    redo() { if (!redo.length) return null; undo.push(present); present = redo.pop(); UI.bus.emit('history'); return JSON.parse(present); },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
