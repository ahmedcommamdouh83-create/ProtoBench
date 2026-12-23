'use strict';
const { Circuit, set } = require('./helpers');

function debounce(c, prefix, vcc, gnd, gnd2) {
  // 10k pull-up from vcc, 10 uF from node to gnd, button node->gnd; node = BTN pins 1/2
  c.add('BUTTON', prefix + 'BTN'); c.add('RES', prefix + 'R', { value: 10e3 }); c.add('CAP_ELEC', prefix + 'C', { value: 10e-6 });
  c.w(prefix + 'R.1', vcc); c.w(prefix + 'R.2', prefix + 'BTN.1');
  c.w(prefix + 'C.1', prefix + 'BTN.1'); c.w(prefix + 'C.2', gnd); c.w(prefix + 'BTN.3', gnd2 || gnd);
}

test('button + 10k pull-up + 10 uF: power-on LOW hold ~0.07 s then HIGH; pressing gives LOW', () => {
  const c = new Circuit(); debounce(c, 'K', '+5', 'GND');
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error')));
  let tUp = -1; s.watchPin('KBTN', 1, (t, v) => { if (v === 1 && tUp < 0) tUp = t; });
  s.step(50e6); eq(s.pinValue('KBTN', 1), 0, 'held LOW at 50 ms');
  s.step(40e6); eq(s.pinValue('KBTN', 1), 1, 'HIGH at 90 ms');
  near(tUp, 0.07e9, 0.01, 'release time');
  s.setPartProp('KBTN', 'pressed', true); s.step(1000); eq(s.pinValue('KBTN', 1), 0); eq(s.pinState('KBTN', 1).s, 3);
  s.setPartProp('KBTN', 'pressed', false); s.step(1000); eq(s.pinValue('KBTN', 1), 1);
  s.reset(); s.step(10e6); eq(s.pinValue('KBTN', 1), 0, 'reset restarts the hold');
});

test('power-on hold works through rails and wires across boards, drives 74LS14 (power-on reset)', () => {
  const c = new Circuit(); c.ic('74LS14', 'U1');
  // supplies reach the RC network through rails of two different boards
  c.p.boards.push({ id: 'B9', x: 600, y: 0 });
  c.hi('B1.TP1'); c.lo('B1.TN1');
  c.w('B1.TP2', 'B9.TP3'); c.w('B1.TN2', 'B9.TN3');
  debounce(c, 'K', 'B9.TP20', 'B9.TN20', 'B9.TN21');
  c.w('KBTN.1', 'U1.1');
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error')));
  s.step(30e6); eq(s.pinValue('KBTN', 1), 0); eq(s.pinValue('U1', 2), 1, '74LS14 output HIGH during hold');
  s.step(60e6); eq(s.pinValue('KBTN', 1), 1); eq(s.pinValue('U1', 2), 0, 'output LOW after hold');
  s.setPartProp('KBTN', 'pressed', true); s.step(1000); eq(s.pinValue('U1', 2), 1);
});

test('no hold for decoupling caps, 555 timing caps or nodes with strong drivers', () => {
  const c = new Circuit(); c.ic('74LS04', 'U1');
  c.add('CAP_CER', 'C1', { value: 100e-9 }); c.hi('C1.1'); c.lo('C1.2');            // decoupling
  c.add('CAP_ELEC', 'C2', { value: 10e-6 }); c.w('C2.1', 'U1.2'); c.lo('C2.2'); c.res('R1', '+5', 'U1.2', 10e3); c.hi('U1.1'); // node with strong driver
  const s = c.sim(); s.step(10e6);
  eq(s.pinValue('U1', 2), 0, 'inverter drives LOW normally'); eq(s.pinValue('C1', 1), 1);
  assert(!s.diagnostics().some(d => d.code === 'CONTENTION'));
});
