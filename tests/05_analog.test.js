'use strict';
const { Circuit, set } = require('./helpers');

/** Build an NE555 astable. Returns circuit. */
function astable(r1, r2, cval, pot) {
  const c = new Circuit(); c.ic('NE555', 'U1');
  c.hi('U1.4'); c.w('U1.2', 'U1.6');
  c.res('R1', '+5', 'U1.7', r1);
  if (pot) {
    c.add('POT', 'RV1', { value: 100e3, pos: pot });
    c.w('RV1.1', 'U1.7'); c.w('RV1.2', 'U1.6'); c.w('RV1.3', 'U1.6');       // wiper and pin 3 tied: rheostat pin1 -> wiper
  } else c.res('R2', 'U1.7', 'U1.6', r2);
  if (cval >= 1e-6) { c.add('CAP_ELEC', 'C1', { value: cval }); c.w('C1.1', 'U1.6'); c.lo('C1.2'); }
  else { c.add('CAP_CER', 'C1', { value: cval }); c.w('C1.1', 'U1.6'); c.lo('C1.2'); }
  c.add('CAP_CER', 'C2', { value: 10e-9 }); c.w('C2.1', 'U1.5'); c.lo('C2.2');
  return c;
}
function measure(s, ns) {
  const rises = [];
  s.watchPin('U1', 3, (t, v) => { if (v === 1) rises.push(t); });
  s.step(ns);
  const n = rises.length;
  return { n, period: (rises[n - 1] - rises[1]) / (n - 2) , rises };
}

test('NE555 astable ~1 Hz (10k, 100k POT pos .68 as rheostat, 10 uF) within 1 % of formula', () => {
  const c = astable(10e3, 0, 10e-6, 0.68);
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error')));
  const m = measure(s, 8e9);
  const f = 1e9 / m.period, expect = 1.44 / ((10e3 + 2 * 68e3) * 10e-6);
  assert(m.n >= 6, 'edges ' + m.n);
  near(f, expect, 0.01, 'frequency ' + f);
  assert(!s.diagnostics().some(d => d.code === 'NE555_CONFIG'));
});

test('NE555 live retime when POT moves', () => {
  const c = astable(10e3, 0, 10e-6, 0.68);
  const s = c.sim(); s.step(3e9);
  s.setPartProp('RV1', 'pos', 0.3);
  const m = measure(s, 8e9);
  near(1e9 / m.period, 1.44 / ((10e3 + 2 * 30e3) * 10e-6), 0.01);
});

test('NE555 astable ~105 Hz (1k, 68k, 0.1 uF) within 1 %', () => {
  const c = astable(1e3, 68e3, 0.1e-6);
  const s = c.sim(); assert(s.ok);
  const m = measure(s, 0.3e9);
  assert(m.n > 20);
  near(1e9 / m.period, 1.44 / ((1e3 + 2 * 68e3) * 0.1e-6), 0.01);
});

test('NE555 series resistor chain, RESET low stops output, unrecognised config -> OUT low + warning', () => {
  const c = new Circuit(); c.ic('NE555', 'U1'); const rst = c.sw('U1.4', 1); c.w('U1.2', 'U1.6');
  c.res('R1', '+5', 'U1.7', 500); c.res('R1b', '+5', 'U1.7', 500);        // two parallel 500 = 250
  c.res('Ra', 'U1.7', 'B1.TN5', 33e3); c.res('Rb', 'B1.TN6', 'U1.6', 33e3);   // series 66k via an intermediate node
  c.add('CAP_CER', 'C1', { value: 0.1e-6 }); c.w('C1.1', 'U1.6'); c.lo('C1.2');
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d=>d.level==='error')));
  const m = measure(s, 0.2e9);
  near(1e9 / m.period, 1.44 / ((250 + 2 * 66e3) * 0.1e-6), 0.01);
  set(s, rst, 0, 1e6); eq(s.pinValue('U1', 3), 0); s.step(50e6); eq(s.pinValue('U1', 3), 0, 'stays low in reset');
  set(s, rst, 1, 1e3); s.step(1e6); eq(s.pinValue('U1', 3), 1, 'restarts HIGH');

  const bad = new Circuit(); bad.ic('NE555', 'U1'); bad.hi('U1.4');
  assert(bad.sim().diagnostics().some(d => d.code === 'NE555_CONFIG' && d.level === 'warning'));
  const sb = bad.sim(); sb.step(1e6); eq(sb.pinValue('U1', 3), 0);
});

test('PNP switches display COM; NPN drives buzzer', () => {
  const c = new Circuit(); c.add('SEG7_CA', 'DS1'); c.add('PNP', 'Q1');
  c.hi('Q1.3'); c.w('Q1.1', 'DS1.3'); c.add('RES', 'R1', { value: 1e3 }); c.w('R1.1', 'Q1.2'); c.sw('R1.2', 0, 'SW1');
  c.res('Ra', 'DS1.7', 'GND', 330);
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error'))); s.step(1000);
  // sw: SW1 with COM -> R1.2 ... (driven low at start)
  eq(s.partView('DS1').lit.a, true, 'base low -> PNP on -> segment a lit');
  set(s, 'SW1', 1); eq(s.partView('DS1').lit.a, false, 'base high -> PNP off');
  set(s, 'SW1', 0); eq(s.partView('DS1').lit.a, true);

  const d = new Circuit(); d.add('BUZZER', 'BZ1'); d.add('NPN', 'Q1');
  d.hi('BZ1.1'); d.w('BZ1.2', 'Q1.1'); d.lo('Q1.3');
  d.add('RES', 'R1', { value: 1000 }); d.w('R1.1', 'Q1.2'); const sw = d.sw('R1.2', 0, 'SWB');
  const s2 = d.sim(); assert(s2.ok); s2.step(1000);
  eq(s2.partView('BZ1').on, false);
  set(s2, sw, 1); eq(s2.partView('BZ1').on, true, 'base high -> buzzer on');
  set(s2, sw, 0); eq(s2.partView('BZ1').on, false);
});

test('LED with resistor, reverse LED, diode weak propagation', () => {
  const c = new Circuit(); c.add('LED', 'D1'); c.add('LED', 'D2'); c.add('DIODE', 'D3'); c.add('LED', 'D4');
  c.res('R1', '+5', 'D1.1', 330); c.lo('D1.2');
  c.res('R2', '+5', 'D2.2', 330); c.lo('D2.1');             // reversed
  c.w('D3.1', '+5'); c.res('R3', 'D3.2', 'D4.1', 330); c.lo('D4.2');   // via diode then resistor chain
  const s = c.sim(); s.step(1000);
  eq(s.partView('D1').lit, true); eq(s.partView('D2').lit, false); eq(s.partView('D4').lit, true);
});
