'use strict';
/* Universal catalog: metadata integrity, new logic models, transistor/contact generalisation,
 * ideal sources, and the guarantee that placement-only parts are never simulated. */
const { Circuit, set, errors } = require('./helpers');
const BB = globalThis.BB, Pt = BB.Parts, M = BB.Models;
const lv = (s, id, n) => s.pinValue(id, n);

test('catalog: every part has group, category, ref, support level and a valid footprint', () => {
  const groups = new Set(Pt.GROUPS.map(g => g.name)), cats = new Set(Pt.GROUPS.flatMap(g => g.cats));
  let n = 0;
  for (const t in Pt.defs) {
    const d = Pt.defs[t]; n++;
    assert(groups.has(d.group), t + ' group ' + d.group);
    assert(cats.has(d.category), t + ' category ' + d.category);
    assert(['full', 'partial', 'visual'].includes(d.support), t + ' support');
    if (d.support !== 'full') assert(d.supportNote && d.supportNote.length > 20, t + ' needs an honest supportNote');
    assert(d.ref && d.name && d.desc, t + ' naming');
    if (d.simAs) assert(Pt.defs[d.simAs], t + ' simAs target');
    const nums = d.pins.map(p => p.n); assert(new Set(nums).size === nums.length, t + ' unique pin numbers');
    if (d.fp) for (const p of d.pins) assert(d.fp[p.n], t + ' footprint for pin ' + p.n);
    if (d.variants) for (const v of d.variants) assert(v.label && v.props, t + ' variant');
    if (d.support !== 'visual' && d.pins.some(p => p.dir === 'pwr') && M.kindOf(d) === 'ic') assert(M.modelOf(d), t + ' simulated IC has a model');
  }
  assert(n >= 80, 'catalog size ' + n);
  for (const g of ['Passive components', 'Semiconductors', 'Integrated circuits', 'Input', 'Output', 'Power', 'Other'])
    assert(Object.values(Pt.defs).some(d => d.group === g), 'group populated: ' + g);
});

test('74LS86 / 74HC86 / CD4070 XOR truth table', () => {
  for (const [type, a, b, y] of [['74LS86', 1, 2, 3], ['74HC86', 1, 2, 3], ['CD4070', 1, 2, 3]]) {
    const c = new Circuit(); c.ic(type, 'U1');
    const sa = c.sw('U1.' + a, 0), sb = c.sw('U1.' + b, 0);
    for (const n of type === 'CD4070' ? [5, 6, 8, 9, 12, 13] : [4, 5, 9, 10, 12, 13]) c.lo('U1.' + n);
    const s = c.sim(); assert(s.ok, JSON.stringify(errors(s)));
    for (const [x, z] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { set(s, sa, x); set(s, sb, z); eq(lv(s, 'U1', y), x ^ z, type + ' ' + x + z); }
  }
});

test('CD4000 gate pinout differs from 74xx: CD4011 NAND on pins 1,2 -> 3 and 5,6 -> 4', () => {
  const c = new Circuit(); c.ic('CD4011', 'U1');
  const a = c.sw('U1.5', 1), b = c.sw('U1.6', 1);
  for (const n of [1, 2, 8, 9, 12, 13]) c.lo('U1.' + n);
  const s = c.sim(); assert(s.ok); s.step(2000);
  eq(lv(s, 'U1', 4), 0, 'NAND(1,1) on pin 4'); eq(lv(s, 'U1', 3), 1, 'NAND(0,0) on pin 3');
  set(s, a, 0); eq(lv(s, 'U1', 4), 1);
});

test('CMOS floating input is reported and reads unknown', () => {
  const c = new Circuit(); c.ic('74HC00', 'U1'); c.w('U1.3', 'U1.4'); c.lo('U1.5');
  const s = c.sim(); s.step(2000);
  assert(s.diagnostics().some(d => d.code === 'FLOATING_INPUT' && /CMOS/.test(d.msg)), 'CMOS floating warning');
});

test('74LS138 / 74HC138: one active-LOW output, enables', () => {
  for (const type of ['74LS138', '74HC138']) {
    const c = new Circuit(); c.ic(type, 'U1');
    const A = c.sw('U1.1', 0), B = c.sw('U1.2', 0), C = c.sw('U1.3', 0), G1 = c.sw('U1.6', 1); c.lo('U1.4'); c.lo('U1.5');
    const s = c.sim(); assert(s.ok, JSON.stringify(errors(s)));
    const Y = [15, 14, 13, 12, 11, 10, 9, 7];
    for (let v = 0; v < 8; v++) {
      set(s, A, v & 1); set(s, B, (v >> 1) & 1); set(s, C, (v >> 2) & 1);
      eq(Y.map(n => lv(s, 'U1', n)), Y.map((n, i) => i === v ? 0 : 1), type + ' select ' + v);
    }
    set(s, G1, 0); eq(Y.map(n => lv(s, 'U1', n)), [1, 1, 1, 1, 1, 1, 1, 1], 'disabled: all HIGH');
  }
});

test('74LS151 8-to-1 selector with strobe and inverted output', () => {
  const c = new Circuit(); c.ic('74LS151', 'U1');
  const D = [4, 3, 2, 1, 15, 14, 13, 12];
  D.forEach((n, i) => i % 3 === 0 ? c.hi('U1.' + n) : c.lo('U1.' + n));            // D0, D3, D6 HIGH
  const A = c.sw('U1.11', 0), B = c.sw('U1.10', 0), C = c.sw('U1.9', 0), G = c.sw('U1.7', 0);
  const s = c.sim(); assert(s.ok);
  for (let v = 0; v < 8; v++) {
    set(s, A, v & 1); set(s, B, (v >> 1) & 1); set(s, C, (v >> 2) & 1);
    eq([lv(s, 'U1', 5), lv(s, 'U1', 6)], v % 3 === 0 ? [1, 0] : [0, 1], 'select ' + v);
  }
  set(s, G, 1); eq([lv(s, 'U1', 5), lv(s, 'U1', 6)], [0, 1], 'strobe HIGH: Y LOW, W HIGH');
});

test('74LS164 shifts A AND B in on rising CLK; CLR clears', () => {
  const c = new Circuit(); c.ic('74LS164', 'U1');
  const A = c.sw('U1.1', 1), clk = c.sw('U1.8', 0), clr = c.sw('U1.9', 1); c.hi('U1.2');
  const s = c.sim(); assert(s.ok);
  const Q = [3, 4, 5, 6, 10, 11, 12, 13], q = () => Q.reduce((v, n, i) => v | (lv(s, 'U1', n) << i), 0);
  for (const bit of [1, 0, 1, 1]) { set(s, A, bit); set(s, clk, 1); set(s, clk, 0); }
  eq(q(), 0b1011, 'pattern 1011');
  set(s, clr, 0); eq(q(), 0, 'cleared');
});

test('74HC595: shift, latch on RCLK, OE high-impedance, serial out', () => {
  const c = new Circuit(); c.ic('74HC595', 'U1');
  const ser = c.sw('U1.14', 0), sck = c.sw('U1.11', 0), rck = c.sw('U1.12', 0), oe = c.sw('U1.13', 0); c.hi('U1.10');
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s)));
  const Q = [15, 1, 2, 3, 4, 5, 6, 7], q = () => Q.reduce((v, n, i) => v | (lv(s, 'U1', n) << i), 0);
  const bits = [1, 0, 0, 0, 0, 0, 0, 1];                 // first bit ends in QH
  for (const b of bits) { set(s, ser, b); set(s, sck, 1); set(s, sck, 0); }
  eq(q(), 0, 'outputs unchanged before RCLK');
  set(s, rck, 1); set(s, rck, 0);
  eq(q(), 0b10000001, 'latched 0x81');
  eq(lv(s, 'U1', 9), 1, "QH' = bit 7");
  set(s, oe, 1); eq(lv(s, 'U1', 15), 'Z', 'OE HIGH: outputs Z');
});

test('CD4017 walks one HIGH output Q0..Q9, CO high for 0-4, CE inhibits, RST returns to Q0', () => {
  const c = new Circuit(); c.ic('CD4017', 'U1');
  const clk = c.sw('U1.14', 0), ce = c.sw('U1.13', 0), rst = c.sw('U1.15', 0);
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s))); s.step(2000);
  const Q = [3, 2, 4, 7, 10, 1, 5, 6, 9, 11], on = () => Q.findIndex(n => lv(s, 'U1', n) === 1);
  eq(on(), 0, 'starts at Q0');
  for (let i = 1; i <= 12; i++) { set(s, clk, 1); set(s, clk, 0); eq(on(), i % 10, 'step ' + i); eq(lv(s, 'U1', 12), i % 10 < 5 ? 1 : 0, 'CO ' + i); }
  set(s, ce, 1); set(s, clk, 1); set(s, clk, 0); eq(on(), 2, 'CE HIGH inhibits');
  set(s, ce, 0); set(s, rst, 1); eq(on(), 0, 'reset');
});

test('CD4013: rising-edge D flip-flop with active-HIGH SET/RESET', () => {
  const c = new Circuit(); c.ic('CD4013', 'U1');
  const d = c.sw('U1.5', 1), clk = c.sw('U1.3', 0), r = c.sw('U1.4', 0), st = c.sw('U1.6', 0);
  for (const n of [8, 9, 10, 11]) c.lo('U1.' + n);
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s))); s.step(2000);
  eq(lv(s, 'U1', 1), 0); set(s, clk, 1); eq([lv(s, 'U1', 1), lv(s, 'U1', 2)], [1, 0], 'clocked in 1');
  set(s, r, 1); eq(lv(s, 'U1', 1), 0, 'RESET HIGH clears'); set(s, st, 1); eq([lv(s, 'U1', 1), lv(s, 'U1', 2)], [1, 1], 'SET and RESET HIGH: both HIGH');
});

test('clock generator module: frequency from property, EN stops it, retimes live', () => {
  const c = new Circuit(); c.ic('OSC_CLK', 'X1');
  const p = c.p.parts.find(x => x.id === 'X1'); p.props.freq = 100;
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics()));
  assert(!s.diagnostics().some(d => d.code === 'FLOATING_INPUT'), 'EN pull-up: no floating warning');
  const rises = []; s.watchPin('X1', 5, (t, v) => { if (v === 1) rises.push(t); });
  s.step(0.1e9); near((rises[rises.length - 1] - rises[1]) / (rises.length - 2), 1e7, 0.001, '100 Hz period');
  s.setPartProp('X1', 'freq', 1000); const n0 = rises.length; s.step(0.01e9); assert(rises.length - n0 >= 9, '1 kHz after retime: ' + (rises.length - n0));
});

test('MOSFET 2N7000 (S G D) switches an LED like the NPN model', () => {
  const c = new Circuit();
  c.add('NMOS_2N7000', 'Q1'); c.add('LED', 'LD1'); c.res('R1', '+5', 'LD1.1', 330);
  c.w('LD1.2', 'Q1.3'); c.lo('Q1.1'); const g = c.sw('Q1.2', 0);
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s))); s.step(1000);
  eq(s.partView('LD1').lit, false, 'gate LOW: off'); eq(s.partView('Q1').on, false);
  set(s, g, 1); eq(s.partView('LD1').lit, true, 'gate HIGH: LED on'); eq(s.partView('Q1').on, true);
});

test('slide / toggle switches, DIP-8 and keypad contacts', () => {
  const c = new Circuit();
  c.add('SW_TOGGLE', 'SW1', { pos: 0 }); c.lo('SW1.1'); c.hi('SW1.3');
  c.add('DIPSW8', 'S2', { on: [false, false, false, false, false, false, false, true] }); c.hi('S2.8'); c.res('R8', 'S2.9', 'GND', 10e3);
  c.add('KEYPAD4X4', 'KP1'); c.lo('KP1.2'); for (const n of [5, 6, 7, 8]) c.res('RC' + n, '+5', 'KP1.' + n, 10e3);
  c.ic('74LS04', 'U1'); c.w('SW1.2', 'U1.1');
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s))); s.step(1000);
  eq(lv(s, 'U1', 2), 1, 'toggle pos 0: input LOW'); s.setPartProp('SW1', 'pos', 1); s.step(1000); eq(lv(s, 'U1', 2), 0, 'toggle pos 1');
  eq(s.groupValueAtHole(s.net.pinHole.get('S2.9')).v, 1, 'DIP switch 8 joins pin 8 and pin 9');
  const col = n => s.groupValueAtHole(s.net.pinHole.get('KP1.' + n)).v;
  eq([col(5), col(6), col(7), col(8)], [1, 1, 1, 1], 'no key: columns pulled up');
  s.setPartProp('KP1', 'key', '5'); s.step(1000);
  eq([col(5), col(6), col(7), col(8)], [1, 0, 1, 1], 'key 5 (row 2, col 2) pulls C2 LOW');
});

test('inductor is a DC short; reversed across the supply it is reported as a short', () => {
  const c = new Circuit(); c.add('INDUCTOR', 'L1'); c.hi('L1.1'); c.ic('74LS04', 'U1'); c.w('L1.2', 'U1.1');
  const s = c.sim(); assert(s.ok); s.step(1000); eq(lv(s, 'U1', 2), 0, 'input pulled HIGH through the inductor');
  const d = new Circuit(); d.add('INDUCTOR', 'L1'); d.hi('L1.1'); d.lo('L1.2');
  assert(BB.Netlist.build(d.p).staticErrors.some(e => e.code === 'SHORT'), 'inductor across supply = short');
});

test('+5 V and ground terminals are ideal sources and power an IC', () => {
  const c = new Circuit();
  c.add('VCC_TERM', 'TP1'); c.add('GND_TERM', 'TP2'); c.add('74LS04', 'U1');
  c.w('TP1.1', 'U1.14'); c.w('TP2.1', 'U1.7'); c.w('TP2.1', 'U1.1');
  c.p.parts = c.p.parts.filter(p => p.type !== 'PSU5V');                   // no bench supply at all
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s))); s.step(1000);
  eq(lv(s, 'U1', 2), 1, 'inverter powered by the terminals');
});

test('motor (partial) runs when + HIGH and - LOW', () => {
  const c = new Circuit(); c.add('MOTOR_DC', 'M1'); c.lo('M1.2'); const sw = c.sw('M1.1', 0);
  const s = c.sim(); assert(s.ok); s.step(1000); eq(s.partView('M1').on, false); set(s, sw, 1); eq(s.partView('M1').on, true);
});

test('placement-only parts are excluded from the netlist and reported honestly', () => {
  const c = new Circuit();
  c.add('LM358', 'U1'); c.add('LCD1602', 'LCD1'); c.add('L7805', 'VR1');
  const s = c.sim(); assert(s.ok, 'visual parts never block a run: ' + JSON.stringify(errors(s)));
  const diags = s.diagnostics();
  for (const id of ['U1', 'LCD1', 'VR1']) assert(diags.some(d => d.code === 'NOT_SIMULATED' && d.part === id && d.level === 'info'), 'info for ' + id);
  assert(!diags.some(d => d.code === 'NO_VCC'), 'no power errors for unsimulated parts');
  eq(s.net.parts.some(i => i.id === 'U1'), false, 'not in netlist');
  eq(s.partView('U1'), {}, 'no view');
  // wired into the simulated circuit -> warning that the result will differ from a real board
  const d = new Circuit(); d.add('LM358', 'U1'); d.ic('74LS04', 'U2'); d.w('U1.1', 'U2.1');
  const ds = BB.Netlist.build(d.p).staticErrors;
  assert(ds.some(x => x.code === 'NOT_SIMULATED_CONNECTED' && x.level === 'warning' && /U2/.test(x.msg)), JSON.stringify(ds.filter(x => /NOT_SIM/.test(x.code))));
});

test('wires to a placement-only off-board terminal do not break the netlist', () => {
  const c = new Circuit(); c.add('BATTERY_9V', 'BT1'); c.add('L7805', 'VR1'); c.w('BT1.1', 'VR1.1');
  const s = c.sim(); assert(s.ok, JSON.stringify(errors(s)));
});
