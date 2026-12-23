/* Test helpers: build small circuits programmatically as project JSON.
 * Parts are placed on boards in disjoint columns; wiring uses part-pin wire ends ('U1.5', '+5', 'GND')
 * or hole refs ('B1.e12') - this is the same JSON the UI produces.
 */
'use strict';
const BB = globalThis.BB;
const { Project, Parts, Sim } = BB;

const WIDTH = { dip: 0, other: 4 };

class Circuit {
  constructor() {
    this.p = Project.create();
    this.px = 0; this.board = 'B1'; this.nb = 1; this.nw = 0; this.nsw = 0;
  }
  _alloc(w) {
    if (this.px + w > 62) { this.nb++; this.board = 'B' + this.nb; this.p.boards.push({ id: this.board, x: (this.nb - 1) * 200, y: 0 }); this.px = 0; }
    const px = this.px; this.px += w + 1; return px;
  }
  /** Place a part; returns its id. */
  add(type, id, props) {
    const d = Parts.defs[type];
    const fp = Parts.footprint(type, props || {});
    let maxdx = 0; for (const n in fp) maxdx = Math.max(maxdx, fp[n][0]);
    const part = { id, type, rot: 0, props: props || {} };
    if (d.offboard) { part.x = 0; part.y = 0; this.p.parts.push(part); return id; }
    let py = 3, minDy = 0;
    for (const n in fp) minDy = Math.min(minDy, fp[n][1]);
    if (d.render === 'dip' || d.render === 'dipsw' || minDy <= -3) py = 10;
    else if (d.render === 'seg7') py = 13;
    else if (d.render === 'button') py = 10;
    part.board = null; part.px = this._alloc(maxdx + 1); part.board = this.board; part.py = py;
    this.p.parts.push(part);
    return id;
  }
  /** Reference -> wire end. '+5', 'GND', 'U1.5' (part pin) or 'B1.e12' (hole). */
  ref(r) {
    if (r === '+5') return { part: 'PSU1', pin: 1 };
    if (r === 'GND') return { part: 'PSU1', pin: 2 };
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\.(\d+)$/.exec(r);
    if (m) return { part: m[1], pin: +m[2] };
    return { hole: r };
  }
  w(a, b, color) { this.p.wires.push({ id: 'W' + (++this.nw), a: this.ref(a), b: this.ref(b), color: color || 'green' }); }
  hi(r) { this.w(r, '+5'); }
  lo(r) { this.w(r, 'GND'); }
  /** Wire supply pins of an IC. */
  power(id) {
    const d = Parts.defs[this.p.parts.find(x => x.id === id).type];
    for (const pin of d.pins) { if (pin.dir === 'pwr') this.hi(id + '.' + pin.n); if (pin.dir === 'gnd') this.lo(id + '.' + pin.n); }
  }
  /** IC with power wired. */
  ic(type, id) { this.add(type, id); this.power(id); return id; }
  /** SPDT switch (pos0 = LOW, pos1 = HIGH) driving the given pin ref. Returns the switch id. */
  sw(ref, pos, id) {
    id = id || 'SW' + (++this.nsw);
    this.add('SPDT', id, { pos: pos ? 1 : 0 });
    this.lo(id + '.1'); this.hi(id + '.3'); this.w(id + '.2', ref);
    return id;
  }
  res(id, a, b, ohms) { this.add('RES', id, { value: ohms }); this.w(id + '.1', a); this.w(id + '.2', b); return id; }
  sim(force) { const s = new Sim.Simulator(this.p); const ok = s.start(force); s.ok = ok; return s; }
}

/** read pin value of part */
function pv(sim, id, n) { return sim.pinValue(id, n); }
function run(sim, ns) { sim.step(ns); }
/** set switch and let things settle */
function set(sim, swId, v, ns) { sim.setPartProp(swId, 'pos', v ? 1 : 0); sim.step(ns || 1000); }
/** one clock pulse 0->1->0 via switch */
function pulse(sim, swId) { set(sim, swId, 1); set(sim, swId, 0); }
function errors(sim) { return sim.diagnostics().filter(d => d.level === 'error'); }

module.exports = { Circuit, pv, run, set, pulse, errors, BB };
