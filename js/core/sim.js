/* BB.Sim.Simulator - event-driven digital simulation kernel (SPEC section 3).
 *
 * Data layout (all index based, no per-event allocation):
 *   nodes   static union-find nodes from BB.Netlist
 *   pins    every part pin (plus one pseudo "hold" pin per capacitor lead), arrays pinNode/pinInst/dv/ds/dt
 *   groups  dynamic nets = nodes joined by currently closed contacts (buttons, switches, ON transistors)
 *   values  0, 1, 2 (= X), 3 (= Z); strength 0 (none) .. 3 (supply). External API converts 2/3 to 'X'/'Z'.
 *
 * Resolution of a group: strongest driver wins (equal strength, different value -> X + contention
 * diagnostic). Groups without driver can receive WEAK values (strength 1) across resistors / diodes from
 * groups with strength >= 2, and chain them on into other driver-less groups (max 8 passes).
 * Resistor-connected groups form "components"; when a group of a component changes the component is
 * re-resolved. Events are transport-delay driver changes, 555 timer toggles and power-on hold releases.
 */
(function (BB) {
  'use strict';
  const Netlist = BB.Netlist, Models = BB.Models, Project = BB.Project, G = BB.Geometry;
  const EXT = [0, 1, 'X', 'Z'];
  const EV_DRIVE = 0, EV_555 = 1, EV_HOLD = 2;
  const SEGKEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'];

  class Simulator {
    constructor(project) {
      this.project = project;
      this.state = 'stopped';
      this.now = 0;
      this.timeScale = 1;
      this.eventCap = 3000000;
      this.net = null;
      this.insts = null;
      this._listeners = [];
      this._staticDiags = [];
      this._rtDiags = [];
      this._rtKeys = new Set();
      this._ev = 0; this._eps = 0; this._winStart = 0; this._winEv = 0; this._lagging = false;
      this._watch = new Map();
      this.changed = false;
    }

    // ================================================================ lifecycle
    /** Build the netlist, run static checks and power on. Returns false (and stays stopped) on static errors unless force. */
    start(force) {
      if (this.state !== 'stopped') this.stop();
      this.net = Netlist.build(this.project);
      this._staticDiags = this.net.staticErrors.slice();
      const forced = force === true || !!(force && force.force);
      if (!forced && this._staticDiags.some(d => d.level === 'error')) { this.state = 'stopped'; return false; }
      this._init();
      this.state = 'running';
      return true;
    }
    pause() { if (this.state === 'running') this.state = 'paused'; }
    resume() { if (this.state === 'paused') this.state = 'running'; }
    stop() { this.state = 'stopped'; this.insts = null; this.gOfNode = null; this.hn = 0; this._watch.clear(); this.changed = true; this._notify(); }
    /** Power cycle: all registers 0, power-on holds restart. */
    reset() {
      if (this.state === 'stopped') return;
      const st = this.state;
      this._init();
      this.state = st;
    }

    // ================================================================ construction
    _init() {
      const net = this.net, N = net.nodes.length;
      this.N = N;
      this._rtDiags = []; this._rtKeys = new Set();
      this.now = 0; this.seq = 0; this.hn = 0;
      this.ht = []; this.hs = []; this.hk = []; this.ha = []; this.hb = [];
      this.trDirty = false; this._trWarned = false;
      this.pend = []; this.stampN = 1;
      this.gOfNode = null; this.gWatch = null;

      const insts = this.insts = [], byId = this.instById = new Map();
      const pinNode = [], pinInst = [], pinNo = [], pinZ = [];
      const nodeDrv = new Array(N).fill(null), nodeInst = new Array(N).fill(null);
      const listen = (node, idx) => { const l = nodeInst[node] || (nodeInst[node] = []); if (l.indexOf(idx) < 0) l.push(idx); };
      this.contactInsts = []; this.transistors = []; this.psus = []; this.n555 = [];

      for (const info of net.parts) {
        const def = info.def, kind = Models.kindOf(def);
        const inst = { idx: insts.length, id: info.id, part: info.part, def, type: BB.Parts.simType(def), kind, pins: [], powered: false, model: null, vcc: -1, gnd: -1, on: false };
        insts.push(inst); byId.set(inst.id, inst);
        for (const pin of def.pins) {
          const p = pinNode.length, node = net.nodeOfPin.get(inst.id + '.' + pin.n);
          pinNode.push(node); pinInst.push(inst.idx); pinNo.push(pin.n); pinZ.push(def.logic === 'CMOS' ? 2 : 1);
          inst.pins[pin.n] = p;
          if (pin.dir === 'pwr') inst.vcc = p;
          if (pin.dir === 'gnd') inst.gnd = p;
          if (pin.dir === 'out' || kind === 'psu') (nodeDrv[node] || (nodeDrv[node] = [])).push(p);
          if ((kind === 'ic' && (pin.dir === 'in' || pin.dir === 'io' || pin.dir === 'pwr' || pin.dir === 'gnd')) || kind === 'transistor') listen(node, inst.idx);
        }
        if (kind === 'ic') { inst.model = Models.create(inst, this); if (inst.type === 'NE555') this.n555.push(inst); }
        if (kind === 'transistor') this.transistors.push(inst);
        if (kind === 'psu') { this.psus.push(inst); inst.psuOn = true; }
        if (def.contact) this.contactInsts.push(inst);
      }
      // pseudo pins for power-on hold, one per capacitor lead
      for (const cap of net.caps) {
        cap.hold = [];
        for (const node of [cap.a, cap.b]) {
          const p = pinNode.length;
          pinNode.push(node); pinInst.push(-1); pinNo.push(0); pinZ.push(1);
          (nodeDrv[node] || (nodeDrv[node] = [])).push(p);
          cap.hold.push(p);
        }
      }
      const P = pinNode.length;
      this.pinNode = Int32Array.from(pinNode); this.pinInst = Int32Array.from(pinInst);
      this.pinNo = Int32Array.from(pinNo); this.zread = Uint8Array.from(pinZ);
      this.dv = new Uint8Array(P).fill(3); this.ds = new Uint8Array(P); this.dt = new Uint8Array(P).fill(3);
      this.nodeDrv = nodeDrv; this.nodeInst = nodeInst;
      this.stamp = new Int32Array(insts.length);
      this._applyPsu();

      this._regroup(true, true);
    }

    /** Set supply pin drivers from the PSU 'on' property. Returns true if any PSU was switched on just now. */
    _applyPsu() {
      let turnedOn = false;
      for (const inst of this.psus) {
        if (inst.def.source) {                          // ideal one-terminal source: always on
          const p = inst.pins[1]; this.dv[p] = inst.def.source === 'vcc' ? 1 : 0; this.ds[p] = 3; inst.psuOn = true; continue;
        }
        const on = Project.prop(inst.part, 'on') !== false;
        if (on && !inst.psuOn) turnedOn = true;
        inst.psuOn = on;
        const p1 = inst.pins[1], p2 = inst.pins[2];
        this.dv[p1] = on ? 1 : 3; this.ds[p1] = on ? 3 : 0;
        this.dv[p2] = on ? 0 : 3; this.ds[p2] = on ? 3 : 0;
      }
      return turnedOn;
    }

    // ================================================================ grouping
    /** Rebuild dynamic groups (contacts changed) and re-resolve everything; notify inputs whose value changed. */
    _regroup(first, doHolds, fromSettle) {
      const N = this.N, net = this.net, pinNode = this.pinNode;
      let ov = null, os = null;
      if (this.gOfNode && !first) {
        ov = new Uint8Array(N); os = new Uint8Array(N);
        for (let n = 0; n < N; n++) { const g = this.gOfNode[n]; ov[n] = this.gv[g]; os[n] = this.gs[g]; }
      }
      // --- union nodes joined by closed contacts
      const par = new Int32Array(N); for (let i = 0; i < N; i++) par[i] = i;
      const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[b] = a; };
      const nodeOfPin = (inst, n) => pinNode[inst.pins[n]];
      for (const inst of this.contactInsts) {
        const c = inst.def.contact;
        if (c === 'button') { if (Project.prop(inst.part, 'pressed')) join(nodeOfPin(inst, 1), nodeOfPin(inst, 3)); }
        else if (c === 'spdt') join(nodeOfPin(inst, 2), nodeOfPin(inst, Project.prop(inst.part, 'pos') ? 3 : 1));
        else if (c === 'dip') {                         // switch k joins pin k and pin 2n+1-k
          const on = Project.prop(inst.part, 'on') || [], n = inst.def.pins.length / 2;
          for (let k = 1; k <= n; k++) if (on[k - 1]) join(nodeOfPin(inst, k), nodeOfPin(inst, 2 * n + 1 - k));
        } else if (c === 'keypad') {                    // a pressed key joins its row pin (1-4) and column pin (5-8)
          const key = Project.prop(inst.part, 'key'), K = inst.def.keys;
          if (key) for (let r = 0; r < K.length; r++) { const ci = K[r].indexOf(key); if (ci >= 0) join(nodeOfPin(inst, r + 1), nodeOfPin(inst, 5 + ci)); }
        }
      }
      for (const t of this.transistors) if (t.on) join(nodeOfPin(t, t.def.sw.c), nodeOfPin(t, t.def.sw.e));
      // --- compact group ids
      const gOf = new Int32Array(N), rootG = new Int32Array(N).fill(-1);
      let Gn = 0;
      for (let n = 0; n < N; n++) { const r = find(n); if (rootG[r] < 0) rootG[r] = Gn++; gOf[n] = rootG[r]; }
      this.gOfNode = gOf; this.G = Gn;
      this.gv = new Uint8Array(Gn).fill(3); this.gs = new Uint8Array(Gn);
      this.glv = new Uint8Array(Gn).fill(3); this.gls = new Uint8Array(Gn);
      this._mask = new Uint8Array(Gn);
      const gDrv = this.gDrv = new Array(Gn).fill(null), gInst = this.gInst = new Array(Gn).fill(null);
      for (let n = 0; n < N; n++) {
        const g = gOf[n], d = this.nodeDrv[n], li = this.nodeInst[n];
        if (d) { const a = gDrv[g] || (gDrv[g] = []); for (const p of d) a.push(p); }
        if (li) { const a = gInst[g] || (gInst[g] = []); for (const i of li) if (a.indexOf(i) < 0) a.push(i); }
      }
      // --- weak-propagation edges and their components
      const edges = [];
      for (const r of net.resistors) { const a = gOf[r.a], b = gOf[r.b]; if (a !== b) edges.push(a, b, 0, b, a, 0); }
      for (const d of net.diodes) { const a = gOf[d.a], k = gOf[d.k]; if (a !== k) edges.push(a, k, 1, k, a, 2); }
      const cpar = new Int32Array(Gn); for (let i = 0; i < Gn; i++) cpar[i] = i;
      const cfind = (x) => { while (cpar[x] !== x) { cpar[x] = cpar[cpar[x]]; x = cpar[x]; } return x; };
      for (let i = 0; i < edges.length; i += 3) { const a = cfind(edges[i]), b = cfind(edges[i + 1]); if (a !== b) cpar[b] = a; }
      const compOf = this.gComp = new Int32Array(Gn).fill(-1);
      const compId = new Map();
      this.compGroups = []; this.compEdges = [];
      for (let i = 0; i < edges.length; i += 3) {
        const root = cfind(edges[i]);
        let c = compId.get(root);
        if (c === undefined) { c = this.compGroups.length; compId.set(root, c); this.compGroups.push([]); this.compEdges.push([]); }
        this.compEdges[c].push(edges[i], edges[i + 1], edges[i + 2]);
      }
      for (let g = 0; g < Gn; g++) { const c = compId.get(cfind(g)); if (c !== undefined) { compOf[g] = c; this.compGroups[c].push(g); } }
      // --- watchers
      this.gWatch = null;
      if (this._watch.size) {
        this.gWatch = new Array(Gn).fill(null);
        for (const [node, cbs] of this._watch) { const g = gOf[node]; this.gWatch[g] = (this.gWatch[g] || []).concat(cbs); }
      }
      // --- power-on holds (RC debounce networks)
      if (doHolds) this._initHolds();
      // --- resolve
      for (let g = 0; g < Gn; g++) this._local(g);
      for (let g = 0; g < Gn; g++) if (compOf[g] < 0) { this.gv[g] = this.glv[g]; this.gs[g] = this.gls[g]; }
      for (let c = 0; c < this.compGroups.length; c++) this._weak(c, false);
      // --- notify everything that changed
      if (first) { for (const inst of this.insts) if (inst.kind !== 'psu' && inst.kind !== 'passive') this._queue(inst.idx); }
      else {
        for (let n = 0; n < N; n++) {
          const g = gOf[n];
          if ((ov[n] !== this.gv[g] || os[n] !== this.gs[g]) && this.nodeInst[n]) for (const i of this.nodeInst[n]) this._queue(i);
        }
        if (this._watch.size) for (const [node, cbs] of this._watch) {
          const g = gOf[node];
          if (ov[node] !== this.gv[g] || os[node] !== this.gs[g]) for (const cb of cbs) cb(this.now, EXT[this.gv[g]], this.gs[g]);
        }
      }
      this.changed = true;
      this._flush();
      if (!fromSettle) this._settle();
    }

    _queue(i) { if (this.stamp[i] !== this.stampN) { this.stamp[i] = this.stampN; this.pend.push(i); } }
    _flush() {
      const p = this.pend;
      if (!p.length) return;
      for (let i = 0; i < p.length; i++) this._evalInst(p[i]);
      p.length = 0; this.stampN++;
    }

    /** Local resolution of one group from its drivers (supply > strong). */
    _local(g) {
      const L = this.gDrv[g], ds = this.ds, dv = this.dv;
      let v = 3, s = 0, conf = false;
      if (L) for (let i = 0; i < L.length; i++) {
        const p = L[i], ps = ds[p];
        if (ps === 0) continue;
        const pv = dv[p];
        if (ps > s) { s = ps; v = pv; conf = false; }
        else if (ps === s && pv !== v) { if (pv < 2 && v < 2) conf = true; v = 2; }
      }
      this.glv[g] = v; this.gls[g] = s;
      if (conf && s >= 2) this._contention(g, s);
    }

    /** Weak propagation inside a resistor component, then commit (with notification) or store. */
    _weak(c, notify) {
      const gl = this.compGroups[c], ed = this.compEdges[c], mask = this._mask, gls = this.gls, glv = this.glv;
      for (let i = 0; i < gl.length; i++) mask[gl[i]] = 0;
      for (let pass = 0; pass < 8; pass++) {
        let changed = false;
        for (let i = 0; i < ed.length; i += 3) {
          const f = ed[i], t = ed[i + 1], mode = ed[i + 2];
          if (gls[t] !== 0) continue;                       // target has its own drivers
          let m;
          if (gls[f] >= 2) { const v = glv[f]; m = v === 0 ? 1 : v === 1 ? 2 : v === 2 ? 3 : 0; } else m = mask[f];
          if (mode === 1) m &= 2; else if (mode === 2) m &= 1;
          if (m && (mask[t] | m) !== mask[t]) { mask[t] |= m; changed = true; }
        }
        if (!changed) break;
      }
      for (let i = 0; i < gl.length; i++) {
        const g = gl[i];
        let v, s;
        if (gls[g] !== 0) { v = glv[g]; s = gls[g]; }
        else { const m = mask[g]; if (m === 0) { v = 3; s = 0; } else { s = 1; v = m === 1 ? 0 : m === 2 ? 1 : 2; } }
        if (notify) this._commit(g, v, s); else { this.gv[g] = v; this.gs[g] = s; }
      }
    }

    _commit(g, v, s) {
      if (this.gv[g] === v && this.gs[g] === s) return;
      this.gv[g] = v; this.gs[g] = s; this.changed = true;
      if (this.gWatch) { const w = this.gWatch[g]; if (w) for (const cb of w) cb(this.now, EXT[v], s); }
      const li = this.gInst[g];
      if (li) for (let i = 0; i < li.length; i++) this._queue(li[i]);
    }

    /** A driver pin changed value: re-resolve its group (and resistor component) and notify. */
    _pinChanged(pin) {
      const g = this.gOfNode[this.pinNode[pin]];
      this._local(g);
      const c = this.gComp[g];
      if (c < 0) this._commit(g, this.glv[g], this.gls[g]); else this._weak(c, true);
      this._flush();
    }

    // ================================================================ power-on hold (SPEC 3.5)
    _initHolds() {
      const net = this.net, gOf = this.gOfNode, gDrv = this.gDrv, insts = this.insts;
      const hasSupply = (g, val) => { const L = gDrv[g]; if (L) for (const p of L) if (this.pinInst[p] >= 0 && insts[this.pinInst[p]].kind === 'psu' && this.ds[p] === 3 && this.dv[p] === val) return true; return false; };
      for (const cap of net.caps) {
        for (const p of cap.hold) { this.dv[p] = 3; this.ds[p] = 0; }
        const ga = gOf[cap.a], gb = gOf[cap.b];
        let N, hp;
        if (hasSupply(ga, 0) && !hasSupply(gb, 0)) { N = gb; hp = cap.hold[1]; }
        else if (hasSupply(gb, 0) && !hasSupply(ga, 0)) { N = ga; hp = cap.hold[0]; }
        else continue;
        let skip = hasSupply(N, 1);
        const L = gDrv[N];
        if (L) for (const p of L) { const ii = this.pinInst[p]; if (ii >= 0 && insts[ii].kind === 'ic') skip = true; }   // strong driver present
        for (const inst of this.n555) if (gOf[this.pinNode[inst.pins[5]]] === N) skip = true;                             // 555 CTRL pin
        if (skip) continue;
        let cond = 0;
        for (const r of net.resistors) {
          const ra = gOf[r.a], rb = gOf[r.b];
          if ((ra === N && hasSupply(rb, 1)) || (rb === N && hasSupply(ra, 1))) { const o = r.ohms(); cond += 1 / Math.max(o, 1e-3); }
        }
        if (cond <= 0) continue;
        const R = 1 / cond, C = cap.farads();
        if (!(C > 0)) continue;
        this.dv[hp] = 0; this.ds[hp] = 2;
        this._push(this.now + 0.7 * R * C * 1e9, EV_HOLD, hp, 0);
      }
    }

    // ================================================================ instance evaluation
    _evalInst(i) {
      const inst = this.insts[i];
      if (inst.kind === 'transistor') { this.trDirty = true; return; }
      const m = inst.model;
      if (!m) return;
      const gOf = this.gOfNode, pn = this.pinNode, gv = this.gv, gs = this.gs;
      const a = gOf[pn[inst.vcc]], b = gOf[pn[inst.gnd]];
      const pw = gv[a] === 1 && gs[a] === 3 && gv[b] === 0 && gs[b] === 3;
      if (pw !== inst.powered) {
        inst.powered = pw;
        if (pw) m.powerOn(); else m.powerOff();
      } else if (pw) m.evaluate();
    }

    _tOn(t) {
      const gOf = this.gOfNode, pn = this.pinNode, gv = this.gv, gs = this.gs;
      const sw = t.def.sw, gB = gOf[pn[t.pins[sw.b]]], gE = gOf[pn[t.pins[sw.e]]];
      if (sw.pol === 'n') return gv[gB] === 1 && gv[gE] === 0 && gs[gE] >= 2;
      return gv[gE] === 1 && gs[gE] === 3 && gv[gB] === 0;
    }
    /** Transistor settle loop: switch transistors, regroup, repeat (max 4). */
    _settle() {
      let it = 0;
      while (this.trDirty) {
        this.trDirty = false;
        let ch = false;
        for (const t of this.transistors) { const on = this._tOn(t); if (on !== t.on) { t.on = on; ch = true; } }
        if (!ch) break;
        if (++it > 4) {
          if (!this._trWarned) { this._trWarned = true; this.diag('warning', 'TRANSISTOR_UNSTABLE', 'Transistor switching did not settle (feedback through transistors)', {}, 'tr'); }
          break;
        }
        this._regroup(false, false, true);
      }
    }

    // ================================================================ kernel API used by models
    rd(pin) { const v = this.gv[this.gOfNode[this.pinNode[pin]]]; return v === 3 ? this.zread[pin] : v; }
    drive(pin, v, delay) {
      if (this.dt[pin] === v) return;
      this.dt[pin] = v;
      this._push(this.now + delay, EV_DRIVE, pin, v);
    }
    forceZ(pin) { if (this.dt[pin] !== 3) { this.dt[pin] = 3; this._push(this.now, EV_DRIVE, pin, 3); } }
    schedule(t, kind, a, b) { this._push(t, kind, a, b); }
    analyze555(inst) { return Netlist.analyze555(this.net, inst.part); }
    diag(level, code, msg, extra, key) {
      const k = (key || code) + '|' + (key ? '' : msg);
      if (this._rtKeys.has(k) || this._rtDiags.length >= 200) return;
      this._rtKeys.add(k);
      this._rtDiags.push(Object.assign({ level, code, msg, runtime: true }, extra || {}));
    }
    _pinLabel(p) {
      const ii = this.pinInst[p];
      if (ii < 0) return 'capacitor power-on hold';
      const inst = this.insts[ii], pd = inst.def.pins.find(x => x.n === this.pinNo[p]);
      return `${inst.id} pin ${this.pinNo[p]} (${pd ? pd.name : '?'}) = ${EXT[this.dv[p]]}`;
    }
    _contention(g, s) {
      const L = this.gDrv[g], names = [];
      for (const p of L) if (this.ds[p] === s) names.push(this._pinLabel(p));
      names.sort();
      const msg = (s === 3 ? 'SHORT: supply conflict - ' : 'Output contention: ') + names.join(' vs ');
      this.diag(s === 3 ? 'error' : 'warning', s === 3 ? 'SHORT' : 'CONTENTION', msg, {}, names.join('|'));
    }

    // ================================================================ heap
    _push(t, k, a, b) {
      let i = this.hn++;
      const ht = this.ht, hs = this.hs, hk = this.hk, ha = this.ha, hb = this.hb, s = this.seq++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (ht[p] < t || (ht[p] === t && hs[p] < s)) break;
        ht[i] = ht[p]; hs[i] = hs[p]; hk[i] = hk[p]; ha[i] = ha[p]; hb[i] = hb[p]; i = p;
      }
      ht[i] = t; hs[i] = s; hk[i] = k; ha[i] = a; hb[i] = b;
    }
    _popRoot() {
      const ht = this.ht, hs = this.hs, hk = this.hk, ha = this.ha, hb = this.hb;
      const n = --this.hn;
      if (n <= 0) return;
      const t = ht[n], s = hs[n], k = hk[n], a = ha[n], b = hb[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        const r = c + 1;
        if (r < n && (ht[r] < ht[c] || (ht[r] === ht[c] && hs[r] < hs[c]))) c = r;
        if (t < ht[c] || (t === ht[c] && s < hs[c])) break;
        ht[i] = ht[c]; hs[i] = hs[c]; hk[i] = hk[c]; ha[i] = ha[c]; hb[i] = hb[c]; i = c;
      }
      ht[i] = t; hs[i] = s; hk[i] = k; ha[i] = a; hb[i] = b;
    }

    // ================================================================ running
    /** Process all events up to now+dtNs. Capped per call (eventCap); sets lagging when capped. */
    step(dtNs) {
      if (this.state === 'stopped' || !(dtNs > 0)) return;
      const target = this.now + dtNs, cap = this.eventCap;
      const ht = this.ht, hk = this.hk, ha = this.ha, hb = this.hb;
      const wall0 = Date.now();
      let n = 0, lag = false;
      while (this.hn > 0 && ht[0] <= target) {
        if (n >= cap) { lag = true; break; }
        const t = ht[0], k = hk[0], a = ha[0], b = hb[0];
        this._popRoot();
        this.now = t; n++;
        if (k === EV_DRIVE) this._execDrive(a, b);
        else if (k === EV_555) this.insts[a].model.toggle(b);
        else { this.dv[a] = 3; this.ds[a] = 0; this._pinChanged(a); }
        if (this.trDirty) this._settle();
      }
      if (!lag) this.now = target;
      this._lagging = lag; this._ev += n;
      // events/s statistic over ~0.5 s of wall time
      this._winEv += n;
      const w = Date.now();
      if (this._winStart === 0) this._winStart = wall0;
      if (w - this._winStart >= 500) { this._eps = this._winEv / ((w - this._winStart) / 1000); this._winStart = w; this._winEv = 0; }
      this._notify();
    }
    _execDrive(pin, v) {
      const ii = this.pinInst[pin];
      if (ii >= 0 && v !== 3) { const inst = this.insts[ii]; if (inst.kind === 'ic' && !inst.powered) return; }
      if (this.dv[pin] === v) return;
      this.dv[pin] = v; this.ds[pin] = v === 3 ? 0 : 2;
      this._pinChanged(pin);
    }
    advanceRealTime(ms) { if (this.state === 'running') this.step(ms * 1e6 * this.timeScale); }
    _notify() { if (this.changed) { this.changed = false; for (const cb of this._listeners) cb(); } }
    onChange(cb) { this._listeners.push(cb); return () => { const i = this._listeners.indexOf(cb); if (i >= 0) this._listeners.splice(i, 1); }; }
    stats() { return { events: this._ev, eventsPerSec: Math.round(this._eps), lagging: this._lagging }; }

    // ================================================================ interaction
    /** Change a part property while running (button pressed, spdt pos, dip on[], pot pos, psu on ...). */
    setPartProp(partId, key, value) {
      const part = this.project.parts.find(p => p.id === partId);
      if (!part) return false;
      if (!part.props) part.props = {};
      part.props[key] = Array.isArray(value) ? value.slice() : value;
      if (!this.insts || this.state === 'stopped') return true;
      const d = BB.Parts.defs[part.type], t = BB.Parts.simType(d), c = d && d.contact;
      if ((c === 'button' && key === 'pressed') || (c === 'spdt' && key === 'pos') || (c === 'dip' && key === 'on') || (c === 'keypad' && key === 'key')) {
        this._regroup(false, false);
      } else if (key === 'freq' && this.instById.get(partId) && this.instById.get(partId).model && this.instById.get(partId).model.retime) {
        this.instById.get(partId).model.retime();
      } else if (t === 'PSU5V' && key === 'on') {
        const turnedOn = this._applyPsu();
        this._regroup(false, turnedOn);
      } else if (key === 'value' || key === 'pos') {
        for (const inst of this.n555) inst.model.retime();
      }
      this.changed = true; this._notify();
      return true;
    }

    // ================================================================ observation
    _ext(g) { return { v: EXT[this.gv[g]], s: this.gs[g] }; }
    groupValueAtHole(ref) {
      if (!this.gOfNode) return { v: 'Z', s: 0 };
      const node = this.net.nodeOfHole(ref);
      if (node < 0) return { v: 'Z', s: 0 };
      const r = this._ext(this.gOfNode[node]);
      const nm = this.net.nodeNames.get(node);
      if (nm) r.name = nm;
      return r;
    }
    /** Level at a part pin: 0 | 1 | 'X' | 'Z'. */
    pinValue(partId, n) { const s = this.pinState(partId, n); return s.v; }
    /** {v, s} at a part pin. */
    pinState(partId, n) {
      if (!this.gOfNode) return { v: 'Z', s: 0 };
      const node = this.net.nodeOfPin.get(partId + '.' + n);
      if (node === undefined) return { v: 'Z', s: 0 };
      return this._ext(this.gOfNode[node]);
    }
    namedSignals() {
      const out = [];
      for (const l of this.project.labels || []) {
        const st = this.gOfNode ? this.groupValueAtHole(l.hole) : { v: 'Z', s: 0 };
        out.push({ name: l.name, v: st.v, s: st.s });
      }
      return out;
    }
    diagnostics() { return this._staticDiags.concat(this._rtDiags); }

    /** Watch the group of a part pin; cb(timeNs, v, s). Register after start(). Returns an unsubscribe function. */
    watchPin(partId, n, cb) {
      const node = this.net && this.net.nodeOfPin.get(partId + '.' + n);
      return this._addWatch(node, cb);
    }
    watchHole(ref, cb) { return this._addWatch(this.net ? this.net.nodeOfHole(ref) : -1, cb); }
    _addWatch(node, cb) {
      if (node === undefined || node < 0 || !this.gOfNode) return () => { };
      if (!this._watch.has(node)) this._watch.set(node, []);
      this._watch.get(node).push(cb);
      const g = this.gOfNode[node];
      if (!this.gWatch) this.gWatch = new Array(this.G).fill(null);
      this.gWatch[g] = (this.gWatch[g] || []).concat([cb]);
      return () => {
        const l = this._watch.get(node); const i = l ? l.indexOf(cb) : -1;
        if (i >= 0) l.splice(i, 1);
        if (this.gWatch) { const w = this.gWatch[this.gOfNode[node]]; if (w) { const j = w.indexOf(cb); if (j >= 0) w.splice(j, 1); } }
      };
    }

    /** Visual state of a part for the UI. */
    partView(partId) {
      const inst = this.insts && this.instById.get(partId);
      if (!inst) {
        const part = this.project.parts.find(p => p.id === partId);
        if (!part) return {};
        if ((BB.Parts.defs[part.type] || {}).support === 'visual') return {};
        const t = BB.Parts.simType(BB.Parts.defs[part.type]);
        if (t.startsWith('SEG7')) return { lit: {} };
        if (t === 'LED') return { lit: false };
        if (t === 'BUZZER') return { on: false };
        if (t === 'KEYPAD4X4') return { key: Project.prop(part, 'key') || '' };
        if (BB.Parts.defs[part.type] && BB.Models.kindOf(BB.Parts.defs[part.type]) === 'ic') return { powered: false, q: 0 };
        return {};
      }
      const gOf = this.gOfNode, pn = this.pinNode, gv = this.gv, gs = this.gs;
      const gp = (n) => gOf[pn[inst.pins[n]]];
      if (inst.kind === 'transistor') return { on: inst.on };
      switch (inst.type) {
        case 'SEG7_CA': case 'SEG7_CC': {
          const ca = inst.type === 'SEG7_CA';
          const gc = gp(inst.def.com[0]);
          const comOk = gs[gc] >= 2 && gv[gc] === (ca ? 1 : 0);
          const lit = {};
          for (const k of SEGKEYS) lit[k] = comOk && gv[gp(inst.def.seg[k])] === (ca ? 0 : 1);
          return { lit };
        }
        case 'LED': return { lit: gv[gp(1)] === 1 && gv[gp(2)] === 0 };
        case 'BUZZER': { const a = gp(1), k = gp(2); return { on: gv[a] === 1 && gs[a] >= 2 && gv[k] === 0 && gs[k] >= 2 }; }
        case 'BUTTON': return { pressed: !!Project.prop(inst.part, 'pressed') };
        case 'SPDT': return { pos: Project.prop(inst.part, 'pos') ? 1 : 0 };
        case 'NPN': case 'PNP': return { on: inst.on };
        case 'KEYPAD4X4': return { key: Project.prop(inst.part, 'key') || '' };
        case 'PSU5V': return { on: inst.psuOn };
        default:
          if (inst.model) return Object.assign({ powered: inst.powered }, inst.model.view());
          return {};
      }
    }
  }

  BB.Sim = { Simulator };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
