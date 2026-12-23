'use strict';
const { Circuit } = require('./helpers');

test('performance: 6-counter ripple chain at ~100 kHz, 1 s of sim time in < 3 s wall', () => {
  const c = new Circuit(); c.ic('NE555', 'U0'); c.hi('U0.4'); c.w('U0.2', 'U0.6');
  c.res('R1', '+5', 'U0.7', 470); c.res('R2', 'U0.7', 'U0.6', 470);
  c.add('CAP_CER', 'C1', { value: 10e-9 }); c.w('C1.1', 'U0.6'); c.lo('C1.2');
  const ids = [];
  for (let i = 1; i <= 6; i++) {
    const id = 'U' + i; ids.push(id); c.ic('74LS192', id);
    c.hi(id + '.4'); c.lo(id + '.14'); c.hi(id + '.11');
    if (i === 1) c.w('U0.3', id + '.5'); else c.w('U' + (i - 1) + '.12', id + '.5');
  }
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error')));
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) s.step(50e6);
  const wall = Date.now() - t0;
  const st = s.stats();
  console.log(`       ${st.events} events in ${wall} ms (${Math.round(st.events / wall * 1000)} ev/s), counter1 q=${s.partView('U1').q}`);
  eq(s.now, 1e9); eq(st.lagging, false);
  assert(wall < 3000, 'took ' + wall + ' ms');
  // sanity: 555 period ~9.77 us -> ~102.4k clocks; counters form a decimal number
  let total = 0, mul = 1; for (const id of ids) { total += s.partView(id).q * mul; mul *= 10; }
  near(total, 102400 % 1e6, 0.05, 'chain value ' + total);
});
