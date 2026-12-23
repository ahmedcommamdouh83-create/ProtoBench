'use strict';
const { Circuit, set, pulse } = require('./helpers');
const BB = globalThis.BB;
const find = (s, code) => s.diagnostics().filter(d => d.code === code);

test('static: missing VCC / GND refuses to start unless forced', () => {
  const c = new Circuit(); c.add('74LS192', 'U7'); c.lo('U7.8');
  const s = c.sim();
  eq(s.ok, false); eq(s.state, 'stopped');
  const d = find(s, 'NO_VCC'); eq(d.length, 1);
  assert(/U7 \(74LS192\): VCC pin 16 not connected to \+5 V/.test(d[0].msg), d[0].msg);
  eq(d[0].part, 'U7'); eq(d[0].pin, 16);
  assert(/hole B1\.e1\]|hole B1\.[a-j]\d+\]/.test(d[0].msg), 'names hole: ' + d[0].msg);
  const f = c.sim(true); eq(f.state, 'running');
});

test('static: reversed IC, VCC-GND short, floating input, DIP not straddling, not inserted', () => {
  let c = new Circuit(); c.add('74LS04', 'U1'); c.lo('U1.14'); c.hi('U1.7');
  let s = c.sim(); eq(find(s, 'REVERSED_IC').length, 1);
  assert(/U1 appears to be inserted backwards \(pin 1 \/ notch\)/.test(find(s, 'REVERSED_IC')[0].msg));
  eq(find(s, 'NO_VCC').length, 0);

  c = new Circuit(); c.w('+5', 'GND'); s = c.sim(); eq(find(s, 'SHORT').length, 1); eq(s.ok, false);
  assert(/SHORT: \+5 V connected directly to GND/.test(find(s, 'SHORT')[0].msg));
  c = new Circuit(); c.hi('B1.TP1'); c.lo('B1.TN1'); c.w('B1.TP2', 'B1.TN2'); c.w('+5', 'B1.TP3'); c.w('GND', 'B1.TN3');
  eq(find(c.sim(), 'SHORT').length, 1, 'short through rails');

  c = new Circuit(); c.ic('74LS04', 'U1'); c.ic('74LS04', 'U2'); c.w('U1.2', 'U2.1');
  s = c.sim(); const fl = find(s, 'FLOATING_INPUT').filter(d => d.part === 'U1');
  eq(fl.length, 1); eq(fl[0].pin, 1); eq(fl[0].level, 'warning');
  assert(/pin 1 \(1A\)/.test(fl[0].msg) && /floating/.test(fl[0].msg), fl[0].msg);
 s.step(1000);
  eq(s.pinValue('U1', 2), 0, 'floating TTL input reads HIGH -> inverter output LOW');

  c = new Circuit(); c.ic('74LS00', 'U1'); c.p.parts.find(p => p.id === 'U1').py = 7;
  s = c.sim(); const sh = find(s, 'PINS_SHORTED'); assert(sh.length > 0); eq(sh[0].level, 'error');
  assert(/straddle/.test(sh[0].msg), sh[0].msg); eq(s.ok, false);

  c = new Circuit(); c.ic('74LS192', 'U1'); const u = c.p.parts.find(p => p.id === 'U1'); u.px = 58;
  s = c.sim(); assert(find(s, 'PIN_NOT_INSERTED').length > 0); eq(s.ok, false);
});

test('static: contention, reversed electrolytic, LED without resistor, 555 config', () => {
  let c = new Circuit(); c.ic('74LS04', 'U1'); c.w('U1.2', 'U1.4'); c.hi('U1.1'); c.lo('U1.3');
  let s = c.sim(); eq(find(s, 'CONTENTION').length, 1);
  s.step(1000);
  eq(s.pinValue('U1', 2), 'X'); assert(find(s, 'CONTENTION').filter(d => d.runtime).length === 1, 'runtime contention reported once');
  s.step(1e6); eq(find(s, 'CONTENTION').filter(d => d.runtime).length, 1, 'rate limited');

  c = new Circuit(); c.add('CAP_ELEC', 'C1'); c.lo('C1.1'); c.hi('C1.2'); eq(find(c.sim(), 'CAP_REVERSED').length, 1);
  c = new Circuit(); c.add('LED', 'D1'); c.hi('D1.1'); c.lo('D1.2'); eq(find(c.sim(), 'LED_NO_RESISTOR').length, 1);
  c = new Circuit(); c.ic('NE555', 'U1'); eq(find(c.sim(), 'NE555_CONFIG').filter(d => !d.runtime).length, 1);
});

test('power: PSU off -> outputs Z, power back -> registers reset to 0', () => {
  const c = new Circuit(); c.ic('74LS192', 'U1');
  const clk = c.sw('U1.5', 0); c.hi('U1.4'); c.lo('U1.14'); c.hi('U1.11');
  const s = c.sim(); s.step(1000);
  for (let i = 0; i < 5; i++) pulse(s, clk);
  eq(s.partView('U1').q, 5); eq(s.partView('U1').powered, true);
  s.setPartProp('PSU1', 'on', false); s.step(1000);
  eq(s.partView('U1').powered, false); eq(s.pinValue('U1', 3), 'Z');
  s.setPartProp('PSU1', 'on', true); s.step(1000);
  eq(s.partView('U1').q, 0); eq(s.pinValue('U1', 3), 0);
  s.reset(); s.step(1000); eq(s.now, 1000); eq(s.partView('U1').q, 0);
});

test('API: namedSignals, groupValueAtHole, stats, onChange, real-time stepping', () => {
  const c = new Circuit(); c.ic('74LS04', 'U1'); c.hi('U1.1');
  c.p.labels.push({ name: 'OUT1', hole: 'B1.TN10' }); c.w('U1.2', 'B1.TN10');
  c.p.wires.push({ id: 'WX', a: { hole: 'B1.TP11' }, b: { part: 'PSU1', pin: 1 }, color: 'red' });
  const s = c.sim(); let n = 0; s.onChange(() => n++);
  s.timeScale = 10; s.advanceRealTime(1); eq(s.now, 1e7);
  eq(s.namedSignals(), [{ name: 'OUT1', v: 0, s: 2 }]);
  eq(s.groupValueAtHole('B1.TP50').v, 1); eq(s.groupValueAtHole('B1.TP50').s, 3);
  eq(s.groupValueAtHole('B1.BN1').v, 'Z');
  assert(n > 0); assert(s.stats().events > 0); eq(s.stats().lagging, false);
  s.pause(); s.advanceRealTime(1); eq(s.now, 1e7); s.resume(); s.stop(); eq(s.state, 'stopped');
});

test('event cap reports lagging', () => {
  const c = new Circuit(); c.ic('NE555', 'U1'); c.hi('U1.4'); c.w('U1.2', 'U1.6');
  c.res('R1', '+5', 'U1.7', 100); c.res('R2', 'U1.7', 'U1.6', 100); c.add('CAP_CER', 'C1', { value: 1e-9 }); c.w('C1.1', 'U1.6'); c.lo('C1.2');
  const s = c.sim(); s.eventCap = 100; s.step(1e9); eq(s.stats().lagging, true); assert(s.now < 1e9);
});
