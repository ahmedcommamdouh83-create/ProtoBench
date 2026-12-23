'use strict';
const { Circuit, set, pulse } = require('./helpers');
const BB = globalThis.BB, defs = BB.Parts.defs;

function ref(f, v) {
  const and = v.every(x => x), or = v.some(x => x);
  switch (f) {
    case 'NAND': return and ? 0 : 1; case 'AND': return and ? 1 : 0;
    case 'OR': return or ? 1 : 0; case 'NOR': return or ? 0 : 1; case 'NOT': return v[0] ? 0 : 1;
    case 'NOR4S': return (v[0] && (v[1] || v[2] || v[3] || v[4])) ? 0 : 1;
  }
}

for (const type of ['74LS00', '74LS02', '74LS04', '74LS08', '74LS10', '74LS14', '74LS20', '74LS25', '74LS32']) {
  test('gates: ' + type + ' truth tables', () => {
    const c = new Circuit(); c.ic(type, 'U1');
    const gates = defs[type].gates, sws = [];
    gates.forEach(g => sws.push(g.ins.map(n => c.sw('U1.' + n, 0))));
    const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics()));
    s.step(1000);
    gates.forEach((g, gi) => {
      const k = g.ins.length;
      for (let m = 0; m < (1 << k); m++) {
        const vals = [];
        for (let i = 0; i < k; i++) { vals.push((m >> i) & 1); s.setPartProp(sws[gi][i], 'pos', (m >> i) & 1); }
        s.step(500);
        eq(s.pinValue('U1', g.out), ref(g.f, vals), `${type} gate ${gi} ${g.f} inputs ${vals}`);
      }
    });
  });
}

test('gates: propagation delay and unpowered outputs are Z', () => {
  const c = new Circuit(); c.add('74LS04', 'U1'); c.hi('U1.1');
  let s = c.sim(true);
  s.step(1000); eq(s.pinValue('U1', 2), 'Z');
  const c2 = new Circuit(); c2.ic('74LS04', 'U1'); const sw = c2.sw('U1.1', 0);
  s = c2.sim(); s.step(500);
  eq(s.pinValue('U1', 2), 1);
  s.setPartProp(sw, 'pos', 1);
  s.step(5); eq(s.pinValue('U1', 2), 1, 'still old value before tpd (10 ns)');
  s.step(10); eq(s.pinValue('U1', 2), 0);
});

test('74LS74: edge, async preset/clear, both low', () => {
  const c = new Circuit(); c.ic('74LS74', 'U1');
  const d = c.sw('U1.2', 1), clk = c.sw('U1.3', 0), pre = c.sw('U1.4', 1), clr = c.sw('U1.1', 1);
  const s = c.sim(); s.step(1000);
  eq(s.pinValue('U1', 5), 0); eq(s.pinValue('U1', 6), 1);
  set(s, clk, 1); eq(s.pinValue('U1', 5), 1); eq(s.pinValue('U1', 6), 0);
  set(s, d, 0); eq(s.pinValue('U1', 5), 1, 'no change without edge');
  set(s, clk, 0); eq(s.pinValue('U1', 5), 1);
  set(s, clk, 1); eq(s.pinValue('U1', 5), 0);
  set(s, pre, 0); eq(s.pinValue('U1', 5), 1); eq(s.pinValue('U1', 6), 0);
  set(s, clr, 0); eq(s.pinValue('U1', 5), 1); eq(s.pinValue('U1', 6), 1, 'PRE=CLR=LOW -> Q=Qn=1');
  set(s, pre, 1); eq(s.pinValue('U1', 5), 0); eq(s.pinValue('U1', 6), 1);
  set(s, clr, 1);
  set(s, d, 1); set(s, clk, 0); set(s, clk, 1); eq(s.pinValue('U1', 5), 1);
  eq(s.partView('U1').q1, 1);
});

test('74LS157 mux', () => {
  const c = new Circuit(); c.ic('74LS157', 'U1');
  const S = c.sw('U1.1', 0), Gs = c.sw('U1.15', 0);
  const A = [2, 5, 11, 14], B = [3, 6, 10, 13], Y = [4, 7, 9, 12];
  A.map(n => c.sw('U1.' + n, 1)); const b = B.map(n => c.sw('U1.' + n, 0));
  const s = c.sim(); s.step(1000);
  for (let i = 0; i < 4; i++) eq(s.pinValue('U1', Y[i]), 1, 'S=0 selects A');
  set(s, S, 1); for (let i = 0; i < 4; i++) eq(s.pinValue('U1', Y[i]), 0, 'S=1 selects B');
  set(s, b[2], 1); eq(s.pinValue('U1', Y[2]), 1);
  set(s, Gs, 1); for (let i = 0; i < 4; i++) eq(s.pinValue('U1', Y[i]), 0, 'G=1 forces low');
});

test('74LS393: falling edge, clear, both counters', () => {
  const c = new Circuit(); c.ic('74LS393', 'U1');
  const clk = c.sw('U1.1', 0), clr = c.sw('U1.2', 0), clk2 = c.sw('U1.13', 0); c.lo('U1.12');
  const s = c.sim(); s.step(1000);
  const q = () => s.partView('U1').q1;
  for (let i = 1; i <= 20; i++) {
    set(s, clk, 1); eq(q(), (i - 1) & 15, 'no count on rising'); set(s, clk, 0); eq(q(), i & 15);
    eq([3, 4, 5, 6].map(n => s.pinValue('U1', n)), [0, 1, 2, 3].map(b => (i >> b) & 1));
  }
  set(s, clr, 1); eq(q(), 0); set(s, clk, 1); set(s, clk, 0); eq(q(), 0, 'held in clear');
  set(s, clr, 0);
  for (let i = 0; i < 3; i++) pulse(s, clk2);
  eq(s.partView('U1').q2, 3);
  eq([11, 10, 9, 8].map(n => s.pinValue('U1', n)), [1, 1, 0, 0]);
});

test('74LS90: BCD count, resets', () => {
  const c = new Circuit(); c.ic('74LS90', 'U1');
  c.w('U1.12', 'U1.1');
  const clk = c.sw('U1.14', 0), r01 = c.sw('U1.2', 0), r02 = c.sw('U1.3', 0), r91 = c.sw('U1.6', 0), r92 = c.sw('U1.7', 0);
  const s = c.sim(); s.step(1000);
  const dec = () => [12, 9, 8, 11].reduce((a, n, i) => a + (s.pinValue('U1', n) << i), 0);
  set(s, r01, 1); set(s, r02, 1); eq(dec(), 0); set(s, r01, 0); set(s, r02, 0);   // reset after power-up (QA->CKB wiring glitch at power-on)
  for (let i = 1; i <= 23; i++) { pulse(s, clk); eq(dec(), i % 10, 'count ' + i); }
  set(s, r01, 1); eq(dec() > 0, true, 'only one R0 high: no reset');
  set(s, r02, 1); eq(dec(), 0);
  set(s, r91, 1); set(s, r92, 1); eq(dec(), 9);
  set(s, r01, 0); set(s, r02, 0); set(s, r91, 0); set(s, r92, 0);
  pulse(s, clk); eq(dec(), 0, '9 -> 0');
});
