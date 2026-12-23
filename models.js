/* BB.Models - behavioural models of every IC type (SPEC section 3.4).
 *
 * A model is created per IC instance by BB.Models.create(inst, sim) and exposes:
 *   reset()      power-on state (registers = 0) and snapshot of the current inputs
 *   evaluate()   re-evaluate after any input / supply change (edge detection via remembered inputs)
 *   powerOn() / powerOff()
 *   view()       data for sim.partView
 * Models talk to the kernel only through
 *   sim.rd(pinIdx)            input level 0 | 1 | 2(X)   (TTL Z reads 1, CMOS Z reads X)
 *   sim.drive(pinIdx, v, ns)  schedule output v (0 | 1 | 2(X) | 3(Z)) after a transport delay
 *   sim.forceZ(pinIdx), sim.now, sim.schedule(absNs, kind, a, b), sim.analyze555(inst), sim.diag(...)
 */
(function (BB) {
  'use strict';
  const defs = BB.Parts.defs;
  const X = 2, Z = 3;

  // ---------------------------------------------------------------- seven-segment glyphs
  // Lit segments for BCD 0..15 (74LS47/48 datasheet patterns; 15 blank).
  const GLYPH_LS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg', 'deg', 'cdg', 'bfg', 'adfg', 'defg', ''];
  // CD4511: 6 and 9 with tails, blank for 10..15.
  const GLYPH_4511 = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg', '', '', '', '', '', ''];
  const SEGS = 'abcdefg';

  // ---------------------------------------------------------------- base class
  class Base {
    constructor(inst, sim) {
      this.inst = inst; this.sim = sim;
      this.tpd = inst.def.tpd || 10;
      this.outs = [];
      for (const p of inst.def.pins) if (p.dir === 'out') this.outs.push(inst.pins[p.n]);
    }
    reset() { }
    evaluate() { }
    powerOn() { this.reset(); this.evaluate(); }
    powerOff() { for (const o of this.outs) this.sim.forceZ(o); }
    view() { return {}; }
  }

  // ---------------------------------------------------------------- gates (3-valued logic)
  function gateCalc(sim, g) {
    const ins = g.ins;
    switch (g.f) {
      case 'NOT': { const a = sim.rd(ins[0]); return a === X ? X : 1 - a; }
      case 'AND': case 'NAND': {
        let x = 1;
        for (let i = 0; i < ins.length; i++) { const v = sim.rd(ins[i]); if (v === 0) { x = 0; break; } if (v === X) x = X; }
        return g.f === 'AND' || x === X ? x : 1 - x;
      }
      case 'OR': case 'NOR': {
        let x = 0;
        for (let i = 0; i < ins.length; i++) { const v = sim.rd(ins[i]); if (v === 1) { x = 1; break; } if (v === X) x = X; }
        return g.f === 'OR' || x === X ? x : 1 - x;
      }
      case 'XOR': case 'XNOR': {
        const a = sim.rd(ins[0]), b = sim.rd(ins[1]);
        if (a === X || b === X) return X;
        return g.f === 'XOR' ? a ^ b : 1 - (a ^ b);
      }
      case 'NOR4S': {          // Y = NOT(G AND (A|B|C|D)), ins[0] = G
        const gg = sim.rd(ins[0]);
        let o = 0;
        for (let i = 1; i < ins.length; i++) { const v = sim.rd(ins[i]); if (v === 1) { o = 1; break; } if (v === X) o = X; }
        let a;
        if (gg === 0 || o === 0) a = 0; else if (gg === X || o === X) a = X; else a = 1;
        return a === X ? X : 1 - a;
      }
      default: return X;
    }
  }

  class GateModel extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      this.gates = inst.def.gates.map(g => ({ f: g.f, ins: g.ins.map(n => inst.pins[n]), out: inst.pins[g.out] }));
    }
    evaluate() {
      const sim = this.sim, gs = this.gates;
      for (let i = 0; i < gs.length; i++) sim.drive(gs[i].out, gateCalc(sim, gs[i]), this.tpd);
    }
    view() { return { powered: this.inst.powered }; }
  }

  // ---------------------------------------------------------------- 74LS74
  class FF74 extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      this.ffs = inst.def.ffs.map(f => ({ clr: inst.pins[f.clr], d: inst.pins[f.d], clk: inst.pins[f.clk], pre: inst.pins[f.pre], q: inst.pins[f.q], qn: inst.pins[f.qn] }));
      this.q = [0, 0]; this.pc = [1, 1]; this.ah = inst.def.ffs.map(f => !!f.ah);
    }
    reset() {
      this.q = [0, 0];
      this.pc = this.ffs.map(f => this.sim.rd(f.clk));
    }
    evaluate() {
      const sim = this.sim;
      for (let i = 0; i < this.ffs.length; i++) {
        const f = this.ffs[i];
        const ah = this.ah[i], act = ah ? 1 : 0;             // 74LS74: PRE/CLR active LOW; CD4013: SET/RESET active HIGH
        const clr = sim.rd(f.clr) === act ? 0 : 1, pre = sim.rd(f.pre) === act ? 0 : 1, clk = sim.rd(f.clk), d = sim.rd(f.d);
        const prev = this.pc[i]; this.pc[i] = clk;
        let both = false;
        if (pre === 0 && clr === 0) { this.q[i] = 1; both = true; }
        else if (pre === 0) this.q[i] = 1;
        else if (clr === 0) this.q[i] = 0;
        else if (prev === 0 && clk === 1) this.q[i] = d === 1 ? 1 : 0;
        sim.drive(f.q, this.q[i], this.tpd);
        sim.drive(f.qn, both ? 1 : 1 - this.q[i], this.tpd);
      }
    }
    view() { return { powered: this.inst.powered, q1: this.q[0], q2: this.q[1], q: [this.q[0], this.q[1]] }; }
  }

  // ---------------------------------------------------------------- 74LS157
  class Mux157 extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      const m = inst.def.mux;
      this.s = inst.pins[m.s]; this.g = inst.pins[m.g];
      this.ch = m.ch.map(c => ({ a: inst.pins[c.a], b: inst.pins[c.b], y: inst.pins[c.y] }));
    }
    evaluate() {
      const sim = this.sim, s = sim.rd(this.s), g = sim.rd(this.g);
      for (const c of this.ch) {
        let y;
        if (g === 1) y = 0;
        else if (g === X) y = X;
        else {
          const a = sim.rd(c.a), b = sim.rd(c.b);
          y = s === 0 ? a : s === 1 ? b : (a === b ? a : X);
        }
        sim.drive(c.y, y, this.tpd);
      }
    }
    view() { return { powered: this.inst.powered }; }
  }

  // ---------------------------------------------------------------- 74LS192
  class Ctr192 extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      const p = inst.pins;
      this.UP = p[5]; this.DN = p[4]; this.MR = p[14]; this.PL = p[11];
      this.P = [p[15], p[1], p[10], p[9]]; this.Q = [p[3], p[2], p[6], p[7]];
      this.TCU = p[12]; this.TCD = p[13];
      this.q = 0; this.pu = 1; this.pd = 1;
    }
    reset() { this.q = 0; this.pu = this.sim.rd(this.UP); this.pd = this.sim.rd(this.DN); }
    evaluate() {
      const sim = this.sim;
      const up = sim.rd(this.UP), dn = sim.rd(this.DN), mr = sim.rd(this.MR), pl = sim.rd(this.PL);
      let q = this.q;
      if (mr === 1) q = 0;
      else if (pl === 0) {
        q = 0;
        for (let i = 0; i < 4; i++) if (sim.rd(this.P[i]) === 1) q |= 1 << i;
      } else if (up === 1 && this.pu !== 1 && dn === 1) q = q === 9 ? 0 : (q + 1) & 15;
      else if (dn === 1 && this.pd !== 1 && up === 1) q = q === 0 ? 9 : q - 1;
      this.pu = up; this.pd = dn; this.q = q;
      const t = this.tpd;
      for (let i = 0; i < 4; i++) sim.drive(this.Q[i], (q >> i) & 1, t);
      sim.drive(this.TCU, (q === 9 && up === 0) ? 0 : 1, t);
      sim.drive(this.TCD, (q === 0 && dn === 0) ? 0 : 1, t);
    }
    view() { return { powered: this.inst.powered, q: this.q }; }
  }

  // ---------------------------------------------------------------- 74LS393
  class Ctr393 extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      this.cs = inst.def.ctrs.map(c => ({ clk: inst.pins[c.clk], clr: inst.pins[c.clr], q: c.q.map(n => inst.pins[n]) }));
      this.q = [0, 0]; this.pc = [1, 1];
    }
    reset() { this.q = [0, 0]; this.pc = this.cs.map(c => this.sim.rd(c.clk)); }
    evaluate() {
      const sim = this.sim;
      for (let i = 0; i < this.cs.length; i++) {
        const c = this.cs[i];
        const clk = sim.rd(c.clk), clr = sim.rd(c.clr);
        const prev = this.pc[i]; this.pc[i] = clk;
        if (clr === 1) this.q[i] = 0;
        else if (prev === 1 && clk === 0) this.q[i] = (this.q[i] + 1) & 15;
        for (let b = 0; b < 4; b++) sim.drive(c.q[b], (this.q[i] >> b) & 1, this.tpd);
      }
    }
    view() { return { powered: this.inst.powered, q: this.q[0], q1: this.q[0], q2: this.q[1] }; }
  }

  // ---------------------------------------------------------------- 74LS90
  class Ctr90 extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      const p = inst.pins;
      this.CKA = p[14]; this.CKB = p[1]; this.R0 = [p[2], p[3]]; this.R9 = [p[6], p[7]];
      this.QA = p[12]; this.QB = p[9]; this.QC = p[8]; this.QD = p[11];
      this.a = 0; this.b = 0; this.pa = 1; this.pb = 1;
    }
    reset() { this.a = 0; this.b = 0; this.pa = this.sim.rd(this.CKA); this.pb = this.sim.rd(this.CKB); }
    evaluate() {
      const sim = this.sim;
      const ka = sim.rd(this.CKA), kb = sim.rd(this.CKB);
      const r0 = sim.rd(this.R0[0]) === 1 && sim.rd(this.R0[1]) === 1;
      const r9 = sim.rd(this.R9[0]) === 1 && sim.rd(this.R9[1]) === 1;
      if (r9) { this.a = 1; this.b = 4; }
      else if (r0) { this.a = 0; this.b = 0; }
      else {
        if (this.pa === 1 && ka === 0) this.a ^= 1;
        if (this.pb === 1 && kb === 0) this.b = this.b === 4 ? 0 : this.b + 1;
      }
      this.pa = ka; this.pb = kb;
      const t = this.tpd;
      sim.drive(this.QA, this.a, t);
      sim.drive(this.QB, this.b & 1, t); sim.drive(this.QC, (this.b >> 1) & 1, t); sim.drive(this.QD, (this.b >> 2) & 1, t);
    }
    view() { return { powered: this.inst.powered, q: this.a + 2 * (this.b >= 0 ? this.b : 0), qa: this.a, qbcd: this.b }; }
  }

  // ---------------------------------------------------------------- 7-segment decoders
  class Decoder extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      const d = inst.def.dec;
      this.d = d; this.cmos = inst.def.logic === 'CMOS';
      this.A = inst.pins[d.a]; this.B = inst.pins[d.b]; this.C = inst.pins[d.c]; this.D = inst.pins[d.d];
      this.LT = inst.pins[d.lt]; this.BI = d.bi ? inst.pins[d.bi] : (d.bl ? inst.pins[d.bl] : -1);
      this.RBI = d.rbi ? inst.pins[d.rbi] : -1; this.LE = d.le ? inst.pins[d.le] : -1;
      this.seg = {}; for (const k of SEGS) this.seg[k] = inst.pins[d.seg[k]];
      this.latch = 0;
      this.lit = '';
    }
    reset() { this.latch = 0; this.lit = ''; }
    evaluate() {
      const sim = this.sim;
      const bit = (p) => sim.rd(p) === 1 ? 1 : 0;       // X treated as 0
      const val = bit(this.A) | (bit(this.B) << 1) | (bit(this.C) << 2) | (bit(this.D) << 3);
      const lt = sim.rd(this.LT), bi = sim.rd(this.BI);
      let lit;
      if (this.cmos) {
        if (this.LE >= 0 && sim.rd(this.LE) !== 1) this.latch = val;       // transparent while LE low
        if (lt === 0) lit = SEGS;
        else if (bi === 0) lit = '';
        else lit = GLYPH_4511[this.latch];
      } else if (bi === 0) lit = '';
      else if (lt === 0) lit = SEGS;
      else if (val === 0 && sim.rd(this.RBI) === 0) lit = '';
      else lit = GLYPH_LS[val];
      this.lit = lit;
      const on = this.d.activeLow ? 0 : 1, off = this.d.activeLow ? Z : 0;   // 74LS47 is open collector
      for (const k of SEGS) sim.drive(this.seg[k], lit.indexOf(k) >= 0 ? on : off, this.tpd);
    }
    view() { return { powered: this.inst.powered, lit: this.lit }; }
  }

  // ---------------------------------------------------------------- NE555 (astable only)
  class NE555 extends Base {
    constructor(inst, sim) {
      super(inst, sim);
      const p = inst.pins;
      this.OUT = p[3]; this.RESET = p[4];
      this.cfg = null; this.out = 0; this.running = false; this.gen = 0;
      this.phaseStart = 0; this.phaseLen = 0; this.warned = false;
    }
    reset() { this.gen++; this.running = false; this.out = 0; this.cfg = null; }
    powerOff() { this.gen++; this.running = false; this.out = 0; super.powerOff(); }
    evaluate() {
      if (!this.cfg) this.cfg = this.sim.analyze555(this.inst);
      this._sync();
    }
    /** Called when R / C values changed (POT moved ...). */
    retime() {
      if (!this.inst.powered) return;
      const old = this.cfg;
      this.cfg = this.sim.analyze555(this.inst);
      if (old && this.running && this.cfg.ok) {
        const len = this.out ? this.cfg.tHighNs : this.cfg.tLowNs;
        this.phaseLen = len;
        this.gen++;
        this.sim.schedule(Math.max(this.sim.now, this.phaseStart + len), 1, this.inst.idx, this.gen);
      } else this._sync();
    }
    _sync() {
      const sim = this.sim, cfg = this.cfg;
      const rst = sim.rd(this.RESET);
      if (!cfg.ok) {
        this.running = false; this.gen++; this.out = 0;
        sim.drive(this.OUT, 0, this.tpd);
        if (!this.warned) { this.warned = true; sim.diag('warning', 'NE555_CONFIG', `${this.inst.id} (NE555): not in a recognised astable configuration (${cfg.reason}); OUT held LOW`, { part: this.inst.id }, 'ne555:' + this.inst.id); }
        return;
      }
      this.warned = false;
      if (rst === 0) {                       // RESET low: output low, timer stopped
        this.running = false; this.gen++; this.out = 0;
        sim.drive(this.OUT, 0, this.tpd);
        return;
      }
      if (!this.running) {                   // start: first high period equals t_high
        this.running = true; this.out = 1;
        this.phaseStart = sim.now; this.phaseLen = cfg.tHighNs;
        this.gen++;
        sim.drive(this.OUT, 1, this.tpd);
        sim.schedule(sim.now + this.phaseLen, 1, this.inst.idx, this.gen);
      }
    }
    /** Timer event: end of the current phase. */
    toggle(gen) {
      if (gen !== this.gen || !this.running || !this.inst.powered) return;
      const sim = this.sim;
      this.phaseStart = this.phaseStart + this.phaseLen;
      if (this.phaseStart < sim.now - 1) this.phaseStart = sim.now;
      this.out ^= 1;
      this.phaseLen = this.out ? this.cfg.tHighNs : this.cfg.tLowNs;
      sim.drive(this.OUT, this.out, this.tpd);
      sim.schedule(this.phaseStart + this.phaseLen, 1, this.inst.idx, this.gen);
    }
    view() { return { powered: this.inst.powered, out: this.out, running: this.running, freq: this.cfg && this.cfg.ok ? this.cfg.freq : 0 }; }
  }

  // ---------------------------------------------------------------- 74x138 3-to-8 decoder
  class Dec138 extends Base {
    constructor(inst, sim) { super(inst, sim); const m = inst.def.dec138, p = inst.pins; this.m = m; this.ab = [p[m.a], p[m.b], p[m.c]]; this.g = [p[m.g1], p[m.g2a], p[m.g2b]]; this.y = m.y.map(n => p[n]); this.sel = -1; }
    evaluate() {
      const sim = this.sim, g1 = sim.rd(this.g[0]), g2a = sim.rd(this.g[1]), g2b = sim.rd(this.g[2]);
      const v = this.ab.map(p => sim.rd(p));
      const off = g1 === 0 || g2a === 1 || g2b === 1, unk = !off && (g1 === X || g2a === X || g2b === X || v.indexOf(X) >= 0);
      const sel = off ? -1 : v[0] | (v[1] << 1) | (v[2] << 2); this.sel = unk ? -1 : sel;
      for (let i = 0; i < 8; i++) sim.drive(this.y[i], unk ? X : (i === sel ? 0 : 1), this.tpd);
    }
    view() { return { powered: this.inst.powered, sel: this.sel }; }
  }
  // ---------------------------------------------------------------- 74LS151 8-to-1 selector
  class Mux151 extends Base {
    constructor(inst, sim) { super(inst, sim); const m = inst.def.mux151, p = inst.pins; this.d = m.d.map(n => p[n]); this.s = [p[m.a], p[m.b], p[m.c]]; this.g = p[m.g]; this.y = p[m.y]; this.w = p[m.w]; }
    evaluate() {
      const sim = this.sim, g = sim.rd(this.g), s = this.s.map(p => sim.rd(p));
      let y;
      if (g === 1) y = 0; else if (g === X || s.indexOf(X) >= 0) y = X; else y = sim.rd(this.d[s[0] | (s[1] << 1) | (s[2] << 2)]);
      sim.drive(this.y, y, this.tpd); sim.drive(this.w, y === X ? X : 1 - y, this.tpd);
    }
  }
  // ---------------------------------------------------------------- 74LS164 SIPO shift register
  class SR164 extends Base {
    constructor(inst, sim) { super(inst, sim); const m = inst.def.sr164, p = inst.pins; this.A = p[m.a]; this.B = p[m.b]; this.CLK = p[m.clk]; this.CLR = p[m.clr]; this.Q = m.q.map(n => p[n]); this.v = 0; this.pc = 1; }
    reset() { this.v = 0; this.pc = this.sim.rd(this.CLK); }
    evaluate() {
      const sim = this.sim, clk = sim.rd(this.CLK), clr = sim.rd(this.CLR);
      if (clr === 0) this.v = 0;
      else if (this.pc === 0 && clk === 1) this.v = ((this.v << 1) | (sim.rd(this.A) === 1 && sim.rd(this.B) === 1 ? 1 : 0)) & 255;
      this.pc = clk;
      for (let i = 0; i < 8; i++) sim.drive(this.Q[i], (this.v >> i) & 1, this.tpd);
    }
    view() { return { powered: this.inst.powered, q: this.v }; }
  }
  // ---------------------------------------------------------------- 74HC595 shift register + output latch
  class SR595 extends Base {
    constructor(inst, sim) { super(inst, sim); const m = inst.def.sr595, p = inst.pins; this.SER = p[m.ser]; this.SCK = p[m.srclk]; this.RCK = p[m.rclk]; this.CLR = p[m.srclr]; this.OE = p[m.oe]; this.Q = m.q.map(n => p[n]); this.QS = p[m.qs]; this.sr = 0; this.lat = 0; this.ps = 1; this.pr = 1; }
    reset() { this.sr = 0; this.lat = 0; this.ps = this.sim.rd(this.SCK); this.pr = this.sim.rd(this.RCK); }
    evaluate() {
      const sim = this.sim, sck = sim.rd(this.SCK), rck = sim.rd(this.RCK), clr = sim.rd(this.CLR), oe = sim.rd(this.OE);
      const shiftEdge = this.ps === 0 && sck === 1, latchEdge = this.pr === 0 && rck === 1;
      const before = this.sr;
      if (clr === 0) this.sr = 0;
      else if (shiftEdge) this.sr = ((this.sr << 1) | (sim.rd(this.SER) === 1 ? 1 : 0)) & 255;
      if (latchEdge) this.lat = shiftEdge ? before : this.sr;        // both edges together: the latch takes the value before the shift
      this.ps = sck; this.pr = rck;
      for (let i = 0; i < 8; i++) sim.drive(this.Q[i], oe === 0 ? (this.lat >> i) & 1 : oe === 1 ? Z : X, this.tpd);
      sim.drive(this.QS, (this.sr >> 7) & 1, this.tpd);
    }
    view() { return { powered: this.inst.powered, q: this.lat, sr: this.sr }; }
  }
  // ---------------------------------------------------------------- CD4017 decade counter / divider
  class J4017 extends Base {
    constructor(inst, sim) { super(inst, sim); const m = inst.def.j4017, p = inst.pins; this.CLK = p[m.clk]; this.CE = p[m.ce]; this.RST = p[m.rst]; this.CO = p[m.co]; this.Q = m.q.map(n => p[n]); this.n = 0; this.pc = 1; }
    reset() { this.n = 0; this.pc = this.sim.rd(this.CLK); }
    evaluate() {
      const sim = this.sim, clk = sim.rd(this.CLK), ce = sim.rd(this.CE), rst = sim.rd(this.RST);
      if (rst === 1) this.n = 0;
      else if (this.pc === 0 && clk === 1 && ce === 0) this.n = (this.n + 1) % 10;
      this.pc = clk;
      for (let i = 0; i < 10; i++) sim.drive(this.Q[i], i === this.n ? 1 : 0, this.tpd);
      sim.drive(this.CO, this.n < 5 ? 1 : 0, this.tpd);
    }
    view() { return { powered: this.inst.powered, q: this.n }; }
  }
  // ---------------------------------------------------------------- ideal clock generator module
  class ClockOsc extends Base {
    constructor(inst, sim) { super(inst, sim); this.OUT = inst.pins[inst.def.osc.out]; this.EN = inst.pins[inst.def.osc.en]; this.gen = 0; this.out = 0; this.running = false; }
    halfNs() { const f = Math.max(0.01, Math.min(1e6, +BB.Project.prop(this.inst.part, 'freq') || 1)); return 0.5e9 / f; }
    reset() { this.gen++; this.running = false; this.out = 0; }
    powerOff() { this.gen++; this.running = false; this.out = 0; super.powerOff(); }
    evaluate() {
      const sim = this.sim, en = sim.rd(this.EN) !== 0;              // EN has an internal pull-up
      if (!en) { if (this.running || this.out) { this.gen++; this.running = false; this.out = 0; } sim.drive(this.OUT, 0, this.tpd); return; }
      if (!this.running) { this.running = true; this.out = 0; this.gen++; sim.drive(this.OUT, 0, this.tpd); sim.schedule(sim.now + this.halfNs(), 1, this.inst.idx, this.gen); }
    }
    retime() { if (this.running) { this.gen++; this.sim.schedule(this.sim.now + this.halfNs(), 1, this.inst.idx, this.gen); } }
    toggle(gen) {
      if (gen !== this.gen || !this.running || !this.inst.powered) return;
      this.out ^= 1; this.sim.drive(this.OUT, this.out, this.tpd);
      this.sim.schedule(this.sim.now + this.halfNs(), 1, this.inst.idx, this.gen);
    }
    view() { return { powered: this.inst.powered, out: this.out, running: this.running, freq: +BB.Project.prop(this.inst.part, 'freq') || 1 }; }
  }

  // ---------------------------------------------------------------- model registry
  /* Each entry: [test(def) -> bool, ModelClass]. Models are matched in order; add new ones with BB.Models.register().
   * A part type gets a model only if it is a powered IC (see kindOf) and a test matches. */
  const registry = [];
  function register(name, test, Cls) { registry.push({ name, test, Cls }); }
  register('gates', d => !!d.gates, GateModel);
  register('dff', d => !!d.ffs, FF74);
  register('mux2', d => !!d.mux, Mux157);
  register('ripple', d => !!d.ctrs, Ctr393);
  register('seg-decoder', d => !!d.dec, Decoder);
  register('dec138', d => !!d.dec138, Dec138);
  register('mux8', d => !!d.mux151, Mux151);
  register('sr164', d => !!d.sr164, SR164);
  register('sr595', d => !!d.sr595, SR595);
  register('johnson4017', d => !!d.j4017, J4017);
  register('clock-osc', d => !!d.osc, ClockOsc);
  register('ctr192', d => BB.Parts.simType(d) === '74LS192', Ctr192);
  register('ctr90', d => BB.Parts.simType(d) === '74LS90', Ctr90);
  register('ne555', d => BB.Parts.simType(d) === 'NE555', NE555);
  function create(inst, sim) {
    const d = inst.def;
    if (d.support === 'visual') return null;
    for (const r of registry) if (r.test(d)) return new r.Cls(inst, sim);
    return null;
  }
  /** Name of the model a part type uses (null = no behavioural model). */
  function modelOf(def) { const r = registry.find(x => x.test(def)); return r ? r.name : null; }

  /** What role a part type plays in the simulator. */
  function kindOf(def) {
    const t = BB.Parts.simType(def);
    if (t === 'PSU5V' || def.source) return 'psu';
    if (def.sw) return 'transistor';
    if (def.pins.some(p => p.dir === 'pwr')) return 'ic';
    return 'passive';
  }

  BB.Models = { create, kindOf, register, modelOf, Base, GLYPH_LS, GLYPH_4511, SEGS, X, Z };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
