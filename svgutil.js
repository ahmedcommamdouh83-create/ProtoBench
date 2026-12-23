/* SVG / HTML element helpers, toast, modal. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  const NS = 'http://www.w3.org/2000/svg';

  UI.el = function (tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  UI.txt = function (parent, str, x, y, size, fill, attrs) {
    const t = UI.el('text', Object.assign({ x, y, 'font-size': size, fill: fill || '#ddd', 'text-anchor': 'middle' }, attrs || {}), parent);
    t.textContent = str; return t;
  };
  /** HTML builder: h('div', {class:'x', onclick:fn, text:'..'}, child, child...) */
  UI.h = function (tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else if (k === 'checked') e.checked = !!v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) {
      const c = arguments[i]; if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach(x => x && e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x));
      else e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return e;
  };
  UI.$ = (sel, root) => (root || document).querySelector(sel);

  /* ---- toast ---- */
  UI.toast = function (msg, kind) {
    const box = document.getElementById('toasts'); if (!box) return;
    const t = UI.h('div', { class: 'toast ' + (kind || 'info'), text: msg });
    box.appendChild(t);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3200);
  };

  /* ---- modal ---- */
  UI.modal = function (opts) {
    const root = document.getElementById('modal-root');
    const close = () => { root.innerHTML = ''; root.classList.remove('open'); };
    const body = UI.h('div', { class: 'modal-body' });
    if (typeof opts.body === 'string') body.textContent = opts.body; else if (opts.body) body.appendChild(opts.body);
    const btns = UI.h('div', { class: 'modal-btns' });
    (opts.buttons || [{ label: 'OK' }]).forEach(b => {
      btns.appendChild(UI.h('button', { class: 'btn ' + (b.cls || ''), text: b.label, onclick: () => { close(); if (b.onClick) b.onClick(); } }));
    });
    root.innerHTML = '';
    root.appendChild(UI.h('div', { class: 'modal' }, UI.h('div', { class: 'modal-title', text: opts.title || '' }), body, btns));
    root.classList.add('open');
    return close;
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
