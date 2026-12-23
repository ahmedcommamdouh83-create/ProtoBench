#!/usr/bin/env node
/* Example-project generator.
 *
 * Builds small, physically realistic breadboard circuits (every part sits on real MB-102 holes,
 * every jumper goes hole-to-hole like on a real board), verifies each one in the simulation engine,
 * and writes js/circuit/examples.js (BB.Circuits.examples).
 *
 *   node tools/gen_examples.js            generate + verify
 *   node tools/gen_examples.js --check    verify only (used by npm test)
 */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
for (const f of ['namespace', 'geometry', 'parts', 'project', 'netlist', 'models', 'sim', 'project_ops']) require(path.join(ROOT, 'js/core', f + '.js'));
const BB = globalThis.BB, G = BB.Geometry, Pt = BB.Parts, Project = BB.Project;

/* ------------------------------------------------------------------ builder */
class Ex {
  constructor(meta, nBoards) {
    this.meta = meta;
    this.p = { format: Project.FORMAT, title: meta.title, boards: [], parts: [], wires: [], labels: [], readouts: {} };
    for (let i = 0; i < (nBoards || 1); i++) this.p.boards.push({ id: 'B' + (i + 1), x: 0, y: i * (G.BOARD_H + BB.ProjectOps.GAP_Y), label: '' });
    this.p.parts.push({ id: 'PSU1', type: 'PSU5V', rot: 0, x: -62, y: 8, props: { on: true }, label: '5V' });
    this.used = new Set(); this.nw = 0;
  }
  part(id, type, board, px, py, rot, props, label) {
    const part = { id, type, board, px, py, rot: rot || 0, props: props || {}, label: label || '' };
    const v = Project.validatePlacement(this.p, part);
    if (!v.ok) throw new Error(this.meta.id + ': cannot place ' + id + ': ' + v.errors.join('; '));
    this.p.parts.push(part);
    const pins = Project.partPins(this.p, part);
    for (const n in pins) this.used.add(pins[n].hole);
    return id;
  }
  pinHole(id, n) {
    const part = this.p.parts.find(x => x.id === id);
    if (!part) throw new Error(this.meta.id + ': no part ' + id);
    const h = Project.partPins(this.p, part)[n];
    if (!h) throw new Error(this.meta.id + ': ' + id + ' pin ' + n + ' not on a hole');
    return h.hole;
  }
  /** Free hole on the same 5-hole strip as `ref` (board.hole), farthest-from-channel first. */
  freeInStrip(ref) {
    const r = G.parseRef(ref), hp = G.parseHole(r.hole);
    const order = G.TERM_ROWS.indexOf(hp.row) < 5 ? ['d', 'c', 'b', 'a', 'e'] : ['g', 'h', 'i', 'j', 'f'];
    for (const row of order) { const cand = r.board + '.' + row + hp.col; if (!this.used.has(cand)) return cand; }
    throw new Error(this.meta.id + ': strip of ' + ref + ' is full');
  }
  /** Free rail hole of `board.rail` closest to grid column px. */
  freeRail(board, rail, px) {
    let best = null;
    for (let k = 1; k <= 50; k++) {
      const cand = board + '.' + rail + k; if (this.used.has(cand)) continue;
      const d = Math.abs(G.railPx(k) - px);
      if (!best || d < best.d) best = { h: cand, d };
    }
    if (!best) throw new Error('rail full'); return best.h;
  }
  /** Resolve a wire end. 'U1.3' = free hole on that pin's strip, 'B1.TP' = rail, 'B1.a12' = exact hole, 'PSU1.1' = terminal. */
  end(ref, nearPx) {
    let m = /^(B\d+)\.(TP|TN|BP|BN)$/.exec(ref);
    if (m) { const h = this.freeRail(m[1], m[2], nearPx == null ? 30 : nearPx); this.used.add(h); return { hole: h }; }
    m = /^(B\d+)\.([a-j]\d+|TP\d+|TN\d+|BP\d+|BN\d+)$/.exec(ref);
    if (m) {
      if (!G.parseHole(m[2])) throw new Error('bad hole ' + ref);
      const h = /^[a-j]/.test(m[2]) && this.used.has(ref) ? this.freeInStrip(ref) : ref;
      if (this.used.has(h)) throw new Error(this.meta.id + ': hole ' + h + ' already used'); this.used.add(h); return { hole: h };
    }
    m = /^([A-Za-z_]\w*)\.(\d+)$/.exec(ref);
    if (!m) throw new Error('bad ref ' + ref);
    const part = this.p.parts.find(x => x.id === m[1]);
    if (!part) throw new Error(this.meta.id + ': no part ' + m[1]);
    if (Pt.defs[part.type].offboard) return { part: part.id, pin: +m[2] };
    const h = this.freeInStrip(this.pinHole(m[1], +m[2])); this.used.add(h); return { hole: h };
  }
  colOf(ref) {
    const m = /^([A-Za-z_]\w*)\.(\d+)$/.exec(ref);
    if (m && this.p.parts.find(x => x.id === m[1] && x.board)) return G.parseHole(G.parseRef(this.pinHole(m[1], +m[2])).hole).px;
    const r = G.parseRef(ref); if (r) { const hp = G.parseHole(r.hole); if (hp) return hp.px; }
    return null;
  }
  w(a, b, color) {
    const railA = /\.(TP|TN|BP|BN)$/.test(a), railB = /\.(TP|TN|BP|BN)$/.test(b);
    let ea, eb;
    if (railA && !railB) { eb = this.end(b); ea = this.end(a, this.holePx(eb)); }
    else { ea = this.end(a); eb = this.end(b, this.holePx(ea)); }
    this.p.wires.push({ id: 'W' + (++this.nw), a: ea, b: eb, color: color || 'green' });
  }
  holePx(e) { if (!e.hole) return 0; return G.parseHole(G.parseRef(e.hole).hole).px; }
  /** VCC/GND of a DIP IC to the top + rail and bottom - rail of its board. */
  power(id) {
    const part = this.p.parts.find(x => x.id === id), d = Pt.defs[part.type];
    for (const pin of d.pins) {
      if (pin.dir === 'pwr') this.w(id + '.' + pin.n, part.board + '.TP', 'red');
      if (pin.dir === 'gnd') this.w(id + '.' + pin.n, part.board + '.BN', 'black');
    }
  }
  /** PSU to B1 top rails; top rails bridged to bottom rails on each board; boards chained. */
  supply() {
    const R = (board, rail, px) => { const h = this.freeRail(board, rail, px); this.used.add(h); return { hole: h }; };
    const W = (a, b, color) => this.p.wires.push({ id: 'W' + (++this.nw), a, b, color });
    W({ part: 'PSU1', pin: 1 }, R('B1', 'TP', 0), 'red'); W({ part: 'PSU1', pin: 2 }, R('B1', 'TN', 0), 'black');
    this.p.boards.forEach((b, i) => {
      W(R(b.id, 'TP', 62), R(b.id, 'BP', 62), 'red'); W(R(b.id, 'TN', 61), R(b.id, 'BN', 61), 'black');   // bridge top and bottom rails
      if (i > 0) { const pv = this.p.boards[i - 1].id; W(R(pv, 'BP', 0), R(b.id, 'TP', 0), 'red'); W(R(pv, 'BN', 0), R(b.id, 'TN', 0), 'black'); }
    });
  }
  label(name, ref) { this.p.labels.push({ name, hole: ref.includes('.') && /^[A-Za-z_]\w*\.\d+$/.test(ref) ? this.pinHole(...ref.split('.').map((x, i) => i ? +x : x)) : ref }); }
}

/* ------------------------------------------------------------- shared blocks */
/** SPDT used as a logic input: pos 0 = LOW (T1 to GND), pos 1 = HIGH (T2 to +5 V). Lower half, rails BN/BP. */
function logicSwitch(ex, id, board, px, label) {
  ex.part(id, 'SPDT', board, px, 13, 0, { pos: 0, label }, label);
  ex.w(id + '.1', board + '.BN', 'black'); ex.w(id + '.3', board + '.BP', 'red');
  return id + '.2';
}
/** NE555 astable at DIP column px (pin 1 = column px+1), output LED on the lower half. */
function astable555(ex, id, board, px, r2, c, ledPx) {
  ex.part(id, 'NE555', board, px, 10, 0, {}, '');
  ex.part('R1', 'RES', board, px + 1, 0, 90, { value: 10e3, span: 3 }, '10k');        // +5 V (TP) -> DIS
  ex.part('R2', 'RES', board, px + 1, 5, 0, { value: r2, span: 1 }, BB_fmt(r2));       // DIS -> THR
  ex.part('C1', 'CAP_ELEC', board, px + 2, 3, 270, { value: c, span: 2 }, '');         // THR -> GND (TN)
  ex.part('C2', 'CAP_CER', board, px + 3, 4, 0, { value: 10e-9, span: 3 }, '10n');     // CTRL -> col+3
  ex.power(id);
  ex.w(id + '.4', board + '.BP', 'red');                                    // RESET high
  ex.w('C2.2', board + '.TN', 'black');
  ex.w(id + '.2', id + '.6', 'yellow');                                     // TRIG = THR
  if (ledPx != null) {
    ex.part('R3', 'RES', board, px + 2, 14, 0, { value: 330, span: ledPx - px - 2 }, '330');
    ex.part('LD1', 'LED', board, ledPx, 11, 0, { color: 'green', span: 1 }, 'OUT');
    ex.w('LD1.2', board + '.BN', 'black');
  }
  ex.label('CLK', id + '.3'); ex.label('THR', id + '.6');
}
function BB_fmt(v) { return v >= 1e6 ? v / 1e6 + 'M' : v >= 1e3 ? v / 1e3 + 'k' : String(v); }

/** 74LS47 at DIP column dpx + common-anode display at column spx (lower pins on row i). Returns decoder input refs. */
function decoderDisplay(ex, board, dpx, spx) {
  ex.part('U9', '74LS47', board, dpx, 10, 0, {}, 'BCD→7SEG');
  ex.power('U9');
  ex.w('U9.3', board + '.BP', 'red');                 // LT inactive
  ex.w('U9.5', board + '.BP', 'red');                 // RBI inactive
  ex.part('DS1', 'SEG7_CA', board, spx, 13, 0, { color: 'red' }, '');
  ex.w('DS1.3', board + '.BP', 'red');                // common anode
  const c = spx + 1;  // column of pin 1
  // segment -> [display pin, resistor px, py, rot]  (resistors fan out from the display pins, 330 Ω, span 3)
  const R = [
    ['g', 10, c - 1, 5, 180], ['f', 9, c, 4, 180], ['a', 7, c + 2, 3, 0], ['b', 6, c + 3, 4, 0],
    ['e', 1, c - 1, 12, 180], ['d', 2, c, 11, 180], ['c', 4, c + 2, 12, 0],
  ];
  const OUT = { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 };
  for (const [seg, pin, rpx, rpy, rot] of R) {
    const rid = 'R' + seg.toUpperCase();
    ex.part(rid, 'RES', board, rpx, rpy, rot, { value: 330, span: 3 }, '');
    ex.w('U9.' + OUT[seg], rid + '.2', seg === 'a' || seg === 'd' || seg === 'g' ? 'orange' : 'yellow');
  }
  ex.p.readouts = { displays: ['DS1'] };
  return { A: 'U9.7', B: 'U9.1', C: 'U9.2', D: 'U9.6' };
}

/* ------------------------------------------------------------------ examples */
const EXAMPLES = [];
function example(meta, build, verify) { EXAMPLES.push({ meta, build, verify }); }

example({
  id: 'led-basics', topic: 'LED circuits', title: 'LED and current-limiting resistor', level: 'Beginner', minutes: 5,
  concepts: ['Power rails', 'Ohm\u2019s law', 'LED polarity'],
  summary: 'A switch feeds +5 V through a 330 \u03a9 resistor into a red LED. The simplest complete circuit on a breadboard.',
  steps: ['Press Start.', 'Click the switch to move it to ON. The LED lights.', 'Select R1 and look at its colour bands (orange-orange-brown = 330 \u03a9).', 'Stop, then try rotating the LED by 180\u00b0. It will not light when reversed.'],
  learn: 'ohms-law',
}, ex => {
  ex.part('SW1', 'SPDT', 'B1', 4, 5, 0, { pos: 0, label: 'OFF|ON' }, 'OFF|ON');
  ex.w('SW1.1', 'B1.TN', 'black'); ex.w('SW1.3', 'B1.TP', 'red');
  ex.part('R1', 'RES', 'B1', 5, 3, 0, { value: 330, span: 4 }, '330');   // a6 (switch COM strip) -> a10
  ex.part('LD1', 'LED', 'B1', 9, 6, 0, { color: 'red', span: 3 }, '');   // anode d10, cathode d13
  ex.w('LD1.2', 'B1.TN', 'black');
}, (s, t) => {
  t.eq(s.partView('LD1').lit, false, 'LED off with switch OFF');
  s.setPartProp('SW1', 'pos', 1); s.step(1e4);
  t.eq(s.partView('LD1').lit, true, 'LED on with switch ON');
});

example({
  id: 'logic-gates', topic: 'Logic gates', title: 'NAND and AND gates (74LS00)', level: 'Beginner', minutes: 10,
  concepts: ['Logic levels', 'Truth tables', 'Gate chaining'],
  summary: 'Two input switches drive one NAND gate. A second NAND, wired as an inverter, turns it into AND. Four LEDs show A, B, NAND and AND.',
  steps: ['Press Start.', 'Flip A and B through 00, 01, 10, 11.', 'Write the truth table from the NAND and AND LEDs.', 'Use the Probe tool (P) on pin 3 and pin 6 of U1 to read the logic levels.'],
  learn: 'logic-gates',
}, ex => {
  ex.part('U1', '74LS00', 'B1', 20, 10, 0, {}, 'NAND');
  ex.power('U1');
  for (const n of [9, 10, 12, 13]) ex.w('U1.' + n, 'B1.TP', 'red');    // unused inputs tied HIGH (good TTL practice)
  const A = logicSwitch(ex, 'SWA', 'B1', 3, 'A'), B = logicSwitch(ex, 'SWB', 'B1', 9, 'B');
  ex.w(A, 'U1.1', 'yellow'); ex.w(B, 'U1.2', 'blue');
  ex.w('U1.3', 'U1.4', 'green'); ex.w('U1.4', 'U1.5', 'green');            // gate 2 = inverter of gate 1
  const leds = [['A', A, 'yellow', 35], ['B', B, 'yellow', 41], ['NAND', 'U1.3', 'red', 47], ['AND', 'U1.6', 'green', 53]];
  leds.forEach(([name, src, col, px], i) => {
    ex.part('R' + (i + 1), 'RES', 'B1', px, 3, 0, { value: 330, span: 3 }, '330');
    ex.part('LD' + (i + 1), 'LED', 'B1', px + 3, 5, 0, { color: col, span: 1 }, name);
    ex.w('LD' + (i + 1) + '.2', 'B1.TN', 'black');
    ex.w(src, 'R' + (i + 1) + '.1', i < 2 ? 'white' : 'purple');
  });
  ex.label('A', A); ex.label('B', B); ex.label('NAND', 'U1.3'); ex.label('AND', 'U1.6');
}, (s, t) => {
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    s.setPartProp('SWA', 'pos', a); s.setPartProp('SWB', 'pos', b); s.step(1e4);
    t.eq([s.partView('LD3').lit, s.partView('LD4').lit], [!(a && b), !!(a && b)], 'A=' + a + ' B=' + b);
  }
});

example({
  id: 'blinker-555', topic: '555 timer', title: '555 astable LED blinker', level: 'Intermediate', minutes: 10,
  concepts: ['RC timing', 'Astable multivibrator', 'Frequency formula'],
  summary: 'An NE555 in astable mode charges and discharges a 10 \u00b5F capacitor through 10 k\u03a9 and 47 k\u03a9, toggling its output about 1.4 times per second.',
  steps: ['Press Start and watch the green LED blink.', 'Check f = 1.44 / ((R1 + 2\u00b7R2)\u00b7C) = 1.44 / (104 k\u03a9 \u00b7 10 \u00b5F) \u2248 1.38 Hz.', 'Stop, select R2 and change it to 22k. Start again: the LED blinks faster.', 'Open the Signals panel to watch CLK and THR.'],
  learn: 'timer-555',
}, ex => {
  astable555(ex, 'U1', 'B1', 10, 47e3, 10e-6, 17);
}, (s, t) => {
  let edges = 0, last = s.partView('LD1').lit;
  for (let i = 0; i < 80; i++) { s.step(50e6); const v = s.partView('LD1').lit; if (v !== last) edges++; last = v; }
  t.assert(edges >= 8 && edges <= 14, 'LED toggles ~11 times in 4 s (got ' + edges + ')');
});

example({
  id: 'bcd-decoder', topic: 'Counters & displays', title: 'BCD to 7-segment decoder (74LS47)', level: 'Intermediate', minutes: 15,
  concepts: ['Binary-coded decimal', 'Active-low outputs', 'Common-anode displays'],
  summary: 'Four switches set a 4-bit BCD value. The 74LS47 decodes it and sinks current through seven 330 \u03a9 resistors to light a common-anode display.',
  steps: ['Press Start. The display shows 0.', 'Set D C B A to 0101: the display shows 5.', 'Try 1010 to 1111 and compare with the 74LS47 datasheet symbols.', 'Use the Probe tool on the decoder outputs: a lit segment reads LOW.'],
  learn: 'seven-segment',
}, ex => {
  const ins = decoderDisplay(ex, 'B1', 28, 52);
  [['D', 1], ['C', 6], ['B', 11], ['A', 16]].forEach(([k, px]) => { const o = logicSwitch(ex, 'SW' + k, 'B1', px, k); ex.w(o, ins[k], 'blue'); });
}, (s, t) => {
  const LS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'];
  for (let v = 0; v < 10; v++) {
    'ABCD'.split('').forEach((k, b) => s.setPartProp('SW' + k, 'pos', (v >> b) & 1)); s.step(1e4);
    const lit = s.partView('DS1').lit; t.eq('abcdefg'.split('').filter(k => lit[k]).join(''), LS[v], 'digit ' + v);
  }
});

example({
  id: 'decade-counter', topic: 'Counters & displays', title: 'Decade counter with 7-segment display', level: 'Intermediate', minutes: 20,
  concepts: ['Clock signals', 'Synchronous counters', 'Decoding'],
  summary: 'A 555 clock steps a 74LS192 BCD counter. The 74LS47 shows the count 0 to 9 on the display, then the counter wraps back to 0.',
  steps: ['Press Start: the display counts 0 to 9 and wraps.', 'Set Speed to \u00d710 to see several wraps quickly.', 'Probe Q0 to Q3 (pins 3, 2, 6, 7 of U2) to see the binary pattern.', 'Find where DOWN, MR and PL are tied and explain why each one needs that level.'],
  learn: 'counters',
}, ex => {
  astable555(ex, 'U1', 'B1', 1, 47e3, 10e-6, 8);
  ex.part('U2', '74LS192', 'B1', 12, 10, 0, {}, 'COUNTER');
  ex.power('U2');
  ex.w('U2.4', 'B1.BP', 'red');                                   // DOWN idle HIGH
  ex.w('U2.14', 'B1.TN', 'black');                                // MR inactive
  ex.w('U2.11', 'B1.TP', 'red');                                  // PL inactive
  for (const n of [15, 1, 10, 9]) ex.w('U2.' + n, n === 15 || n === 10 || n === 9 ? 'B1.TN' : 'B1.BN', 'black');
  ex.w('U1.3', 'U2.5', 'yellow');
  const ins = decoderDisplay(ex, 'B1', 28, 52);
  ex.w('U2.3', ins.A, 'blue'); ex.w('U2.2', ins.B, 'blue'); ex.w('U2.6', ins.C, 'blue'); ex.w('U2.7', ins.D, 'blue');
  ex.label('Q0', 'U2.3'); ex.label('Q3', 'U2.7');
}, (s, t) => {
  const LS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'];
  const seen = new Set(); let prev = null, order = [];
  for (let i = 0; i < 400; i++) {
    s.step(25e6); const lit = s.partView('DS1').lit, str = 'abcdefg'.split('').filter(k => lit[k]).join('');
    const d = LS.indexOf(str); if (d >= 0 && d !== prev) { order.push(d); seen.add(d); prev = d; }
  }
  t.assert(seen.size === 10, 'all ten digits shown: ' + order.join(','));
  t.assert(order.join(',').includes('9,0'), 'wraps 9 -> 0');
});

example({
  id: 'toggle-ff', topic: 'Counters & displays', title: 'Debounced button and toggle flip-flop', level: 'Advanced', minutes: 20,
  concepts: ['Switch bounce', 'Schmitt trigger', 'D flip-flop as T flip-flop'],
  summary: 'A push button with an RC filter and a 74LS14 Schmitt inverter gives one clean edge per press. A 74LS74 with Q\u0305 fed back to D toggles the LED on every press.',
  steps: ['Press Start.', 'Click the button once: the LED turns on. Click again: it turns off.', 'Hold the button and probe U1 pin 1 (the RC node) and pin 2 (clean output).', 'Explain why D is wired to Q\u0305 to turn the D flip-flop into a toggle.'],
  learn: 'flip-flops',
}, ex => {
  ex.part('SB1', 'BUTTON', 'B1', 4, 10, 0, { pressed: false, label: 'PRESS' }, 'PRESS');
  ex.w('SB1.2', 'B1.BN', 'black');
  ex.part('R1', 'RES', 'B1', 4, 0, 90, { value: 10e3, span: 3 }, '10k');          // pull-up to node (U5)
  ex.part('C1', 'CAP_ELEC', 'B1', 6, 3, 270, { value: 10e-6, span: 2 }, '');       // node (U7, pins 3-4 joined) to GND
  ex.part('U1', '74LS14', 'B1', 12, 10, 0, {}, 'SCHMITT');
  ex.power('U1');
  for (const n of [3, 5]) ex.w('U1.' + n, 'B1.BN', 'black');
  for (const n of [9, 11, 13]) ex.w('U1.' + n, 'B1.TN', 'black');
  ex.w('SB1.3', 'U1.1', 'yellow');
  ex.part('U2', '74LS74', 'B1', 24, 10, 0, {}, 'D-FF');
  ex.power('U2');
  ex.w('U2.1', 'B1.BP', 'red'); ex.w('U2.4', 'B1.BP', 'red');       // CLR, PRE inactive
  ex.w('U2.13', 'B1.TP', 'red'); ex.w('U2.10', 'B1.TP', 'red'); ex.w('U2.12', 'B1.TN', 'black'); ex.w('U2.11', 'B1.TN', 'black');
  ex.w('U2.6', 'U2.2', 'green');                                     // D = Qn
  ex.w('U1.2', 'U2.3', 'blue');                                      // clean clock
  ex.part('R2', 'RES', 'B1', 28, 14, 0, { value: 330, span: 5 }, '330');
  ex.part('LD1', 'LED', 'B1', 33, 11, 0, { color: 'red', span: 1 }, 'Q');
  ex.w('LD1.2', 'B1.BN', 'black');
  ex.label('RC', 'SB1.3'); ex.label('CLEAN', 'U1.2'); ex.label('Q', 'U2.5');
}, (s, t) => {
  s.step(2e9);                                                       // let the RC node charge
  const q0 = s.partView('LD1').lit;
  s.setPartProp('SB1', 'pressed', true); s.step(0.4e9); s.setPartProp('SB1', 'pressed', false); s.step(1e9);
  const q1 = s.partView('LD1').lit;
  s.setPartProp('SB1', 'pressed', true); s.step(0.4e9); s.setPartProp('SB1', 'pressed', false); s.step(1e9);
  const q2 = s.partView('LD1').lit;
  t.assert(q1 !== q0 && q2 === q0, 'LED toggles once per press: ' + [q0, q1, q2]);
});

example({
  id: 'half-adder', topic: 'Logic gates', title: 'Half adder (74LS86 + 74LS08)', level: 'Beginner', minutes: 10,
  concepts: ['Binary addition', 'XOR gate', 'Carry'],
  summary: 'Adds two bits: an XOR gate gives the SUM and an AND gate gives the CARRY. It is the first step towards a full adder and an ALU.',
  steps: ['Press Start.', 'Flip A and B through 00, 01, 10 and 11.', 'Check that SUM = A XOR B and CARRY = A AND B (1 + 1 = 10 in binary).', 'Extend it: add a second half adder and an OR gate to build a full adder.'],
  learn: 'logic-gates',
}, ex => {
  ex.part('U1', '74LS86', 'B1', 18, 10, 0, {}, 'XOR'); ex.part('U2', '74LS08', 'B1', 28, 10, 0, {}, 'AND');
  const A = logicSwitch(ex, 'SWA', 'B1', 3, 'A'), B = logicSwitch(ex, 'SWB', 'B1', 9, 'B');
  ex.part('R1', 'RES', 'B1', 41, 3, 0, { value: 330, span: 3 }, '330'); ex.part('LD1', 'LED', 'B1', 44, 5, 0, { color: 'yellow', span: 1 }, 'SUM');
  ex.part('R2', 'RES', 'B1', 49, 3, 0, { value: 330, span: 3 }, '330'); ex.part('LD2', 'LED', 'B1', 52, 5, 0, { color: 'red', span: 1 }, 'CARRY');
  ex.power('U1'); ex.power('U2');
  for (const n of [4, 5, 9, 10, 12, 13]) { ex.w('U1.' + n, 'B1.TP', 'red'); ex.w('U2.' + n, 'B1.TP', 'red'); }
  ex.w(A, 'U1.1', 'yellow'); ex.w(A, 'U2.1', 'yellow'); ex.w(B, 'U1.2', 'blue'); ex.w(B, 'U2.2', 'blue');
  ex.w('U1.3', 'R1.1', 'purple'); ex.w('U2.3', 'R2.1', 'purple');
  ex.w('LD1.2', 'B1.TN', 'black'); ex.w('LD2.2', 'B1.TN', 'black');
  ex.label('SUM', 'U1.3'); ex.label('CARRY', 'U2.3');
}, (s, t) => {
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    s.setPartProp('SWA', 'pos', a); s.setPartProp('SWB', 'pos', b); s.step(1e4);
    t.eq([s.partView('LD1').lit, s.partView('LD2').lit], [!!(a ^ b), !!(a && b)], a + ' + ' + b);
  }
});

example({
  id: 'led-chaser', topic: 'LED circuits', title: 'LED chaser (555 + CD4017)', level: 'Intermediate', minutes: 15,
  concepts: ['Decoded counter', 'CMOS logic', 'Sequencing'],
  summary: 'A 555 clocks a CD4017 decade counter whose ten decoded outputs light ten LEDs one after another, like a running light.',
  steps: ['Press Start and watch the light run from LED 0 to LED 9.', 'Change C1 to 1 \u00b5F to make it ten times faster.', 'Wire RST (pin 15) to Q5 instead of GND: the chaser now counts 0 to 4 only.', 'Probe CO (pin 12): it divides the clock by ten.'],
  learn: 'counters',
}, ex => {
  astable555(ex, 'U1', 'B1', 1, 47e3, 4.7e-6, null);
  ex.part('U2', 'CD4017', 'B1', 13, 10, 0, {}, 'JOHNSON');
  const cols = [];                                                           // grid px with a GND-rail hole underneath, 2 apart
  for (let px = 25; cols.length < 10; px++) if (G.holeAt(px, G.ROW_PY.BN) && (!cols.length || px - cols[cols.length - 1] >= 2)) cols.push(px);
  const colours = ['red', 'red', 'orange', 'orange', 'yellow', 'yellow', 'green', 'green', 'blue', 'blue'];
  cols.forEach((px, i) => {
    ex.part('LD' + i, 'LED', 'B1', px, 7, 90, { color: colours[i], span: 3 }, 'Q' + i);         // anode row e, cathode row f (across the channel)
    ex.part('RL' + i, 'RES', 'B1', px, 12, 90, { value: 470, span: 5 }, '');                     // row h -> bottom GND rail
  });
  ex.power('U2');
  ex.w('U2.13', 'B1.BN', 'black'); ex.w('U2.15', 'B1.BN', 'black');       // CE and RST LOW
  ex.w('U1.3', 'U2.14', 'yellow');
  const Q = [3, 2, 4, 7, 10, 1, 5, 6, 9, 11];
  cols.forEach((px, i) => ex.w('U2.' + Q[i], 'LD' + i + '.1', i % 2 ? 'white' : 'purple'));
  ex.label('CO', 'U2.12');
}, (s, t) => {
  const order = []; let prev = -1, twoOn = 0;
  for (let i = 0; i < 300; i++) {
    s.step(25e6);
    const on = []; for (let k = 0; k < 10; k++) if (s.partView('LD' + k).lit) on.push(k);
    if (on.length > 1) twoOn++;
    if (on.length === 1 && on[0] !== prev) { order.push(on[0]); prev = on[0]; }
  }
  t.assert(twoOn === 0, 'never two LEDs on at once');
  t.assert(order.join(',').includes('0,1,2,3,4,5,6,7,8,9,0'), 'runs 0..9 and wraps: ' + order.join(','));
});

example({
  id: 'countdown-timer', topic: 'Complete projects', title: 'Countdown timer (9 to 0, two boards)', level: 'Advanced', minutes: 30, boards: 2,
  concepts: ['Down counting', 'Parallel load', 'Zero detect', 'Clock gating'],
  summary: 'Press LOAD to preset a 74LS192 to 9. It counts down once per second and stops at 0, when the DONE LED lights. The display and decoder sit on a second breadboard.',
  steps: ['Press Start. Like a real 74LS192, the counter powers up in an undefined state, so it runs down and settles at 0 with DONE lit.', 'Click LOAD: the counter jumps to 9 and counts down to 0, then stops.', 'Follow the zero detector: a 74LS25 NOR4 drives an inverter that blocks the clock through a NAND gate.', 'Change the P inputs (pins 15, 1, 10, 9 of U2) to preset another start value.'],
  learn: 'counters',
}, ex => {
  astable555(ex, 'U1', 'B1', 1, 47e3, 10e-6, null);
  ex.part('U2', '74LS192', 'B1', 12, 10, 0, {}, 'DOWN CTR');
  ex.part('U3', '74LS25', 'B1', 23, 10, 0, {}, 'ZERO');
  ex.part('U4', '74LS04', 'B1', 32, 10, 0, {}, '');
  ex.part('U5', '74LS00', 'B1', 41, 10, 0, {}, 'GATE');
  ex.part('SB1', 'BUTTON', 'B1', 53, 10, 0, { pressed: false, label: 'LOAD' }, 'LOAD');
  ex.part('R4', 'RES', 'B1', 53, 0, 90, { value: 10e3, span: 3 }, '10k');         // LOAD pull-up (TP -> a54 = button node)
  ex.part('R5', 'RES', 'B1', 58, 0, 90, { value: 330, span: 3 }, '330');          // DONE LED: +5 V -> a59
  ex.part('LD1', 'LED', 'B1', 58, 5, 0, { color: 'green', span: 1 }, 'DONE');     // anode c59, cathode c60 -> inverter output (sinks)
  [ex, 'U2', 'U3', 'U4', 'U5'].slice(1).forEach(u => ex.power(u));
  // counter set-up: count down only, preset value 9 (P3..P0 = 1001), async load from the button
  ex.w('U2.5', 'B1.TP', 'red'); ex.w('U2.14', 'B1.TN', 'black');
  ex.w('U2.15', 'B1.TP', 'red'); ex.w('U2.9', 'B1.TP', 'red'); ex.w('U2.1', 'B1.BN', 'black'); ex.w('U2.10', 'B1.TN', 'black');
  ex.w('SB1.2', 'B1.BN', 'black'); ex.w('SB1.3', 'U2.11', 'orange');
  // zero detector: ZERO = NOR(Q0..Q3), strobe G1 HIGH
  ex.w('U3.3', 'B1.BP', 'red');
  ex.w('U2.3', 'U3.1', 'blue'); ex.w('U2.2', 'U3.2', 'blue'); ex.w('U2.6', 'U3.4', 'blue'); ex.w('U2.7', 'U3.5', 'blue');
  ex.w('U3.6', 'U4.1', 'green');                                                   // NOTZ = NOT ZERO
  ex.w('U4.2', 'U5.2', 'green'); ex.w('U1.3', 'U5.1', 'yellow');                   // DOWN = NAND(CLK, NOTZ)
  ex.w('U5.3', 'U2.4', 'yellow');
  ex.w('U4.2', 'LD1.2', 'white');
  // unused gate inputs tied to a rail (good TTL practice: no floating inputs)
  for (const n of [9, 10, 11, 12, 13]) ex.w('U3.' + n, 'B1.TN', 'black');
  for (const n of [3, 5]) ex.w('U4.' + n, 'B1.BN', 'black'); for (const n of [9, 11, 13]) ex.w('U4.' + n, 'B1.TN', 'black');
  for (const n of [4, 5]) ex.w('U5.' + n, 'B1.BN', 'black'); for (const n of [9, 10, 12, 13]) ex.w('U5.' + n, 'B1.TN', 'black');
  const ins = decoderDisplay(ex, 'B2', 28, 52);
  ex.w('U2.3', ins.A, 'blue'); ex.w('U2.2', ins.B, 'blue'); ex.w('U2.6', ins.C, 'blue'); ex.w('U2.7', ins.D, 'blue');
  ex.label('ZERO', 'U3.6'); ex.label('DOWN', 'U2.4'); ex.label('LOAD', 'SB1.3');
}, (s, t) => {
  const LS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'];
  const digit = () => LS.indexOf('abcdefg'.split('').filter(k => s.partView('DS1').lit[k]).join(''));
  s.step(10e9);                                                    // a real 74LS192 powers up in an undefined state: it runs down to 0
  t.eq([digit(), s.partView('LD1').lit], [0, true], 'after power-on it settles at 0 with DONE lit');
  s.setPartProp('SB1', 'pressed', true); s.step(0.05e9); s.setPartProp('SB1', 'pressed', false); s.step(0.02e9);
  t.eq([digit(), s.partView('LD1').lit], [9, false], 'LOAD presets 9');
  const seen = [9];
  for (let i = 0; i < 480; i++) { s.step(25e6); const d = digit(); if (d >= 0 && d !== seen[seen.length - 1]) seen.push(d); }
  t.eq(seen, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0], 'counts 9 down to 0 and stops');
  t.eq(s.partView('LD1').lit, true, 'DONE lit at the end');
});

/* ------------------------------------------------------------------- run */
function run() {
  const out = []; let fail = 0;
  for (const E of EXAMPLES) {
    const ex = new Ex(E.meta, E.meta.boards || 1);
    E.build(ex); ex.supply();                       // supply last: it takes whatever rail holes are left
    const p = Project.fromJSON(Project.toJSON(ex.p));
    const s = new BB.Sim.Simulator(p);
    const ok = s.start();
    const diags = s.diagnostics();
    const errs = diags.filter(d => d.level === 'error'), warns = diags.filter(d => d.level === 'warning');
    const res = [];
    const t = {
      eq(a, b, m) { res.push([JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' (got ' + JSON.stringify(a) + ')')]); },
      assert(c, m) { res.push([!!c, m]); },
    };
    if (ok && !errs.length) { s.step(1e5); try { E.verify(s, t); } catch (e) { res.push([false, 'exception ' + e.stack]); } }
    else res.push([false, 'did not start: ' + errs.map(d => d.msg).join('; ')]);
    if (warns.length) res.push([false, 'warnings: ' + warns.map(d => d.msg).join('; ')]);
    console.log('\n[' + E.meta.id + '] ' + p.parts.length + ' parts, ' + p.wires.length + ' wires');
    for (const [pass, m] of res) { console.log('  ' + (pass ? 'PASS' : 'FAIL') + ' ' + m); if (!pass) fail++; }
    out.push(Object.assign({}, E.meta, { project: ex.p }));
  }
  console.log('\nRESULT: ' + (fail ? fail + ' failed' : 'all examples pass'));
  return { out, fail };
}

if (require.main === module) {
  const { out, fail } = run();
  if (fail) process.exit(1);
  if (!process.argv.includes('--check')) {
    const file = path.join(ROOT, 'js/circuit/examples.js');
    fs.writeFileSync(file, '/* AUTO-GENERATED by tools/gen_examples.js — do not edit by hand. Verified in the simulator on generation. */\n' +
      '(function (BB) {\n  BB.Circuits = BB.Circuits || {};\n  BB.Circuits.examples = ' + JSON.stringify(out) + ';\n})(typeof window !== \'undefined\' ? window.BB : globalThis.BB);\n');
    console.log('wrote', path.relative(ROOT, file));
  }
}
module.exports = { run };
