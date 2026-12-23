'use strict';
const { Circuit, set, pulse } = require('./helpers');

const q = (s, id) => s.partView(id).q;
const pins = (s, id) => [3, 2, 6, 7].map(n => s.pinValue(id, n));

test('74LS192 chain counts 00..99 with UP clocking and wraps', () => {
  const c = new Circuit(); c.ic('74LS192', 'U1'); c.ic('74LS192', 'U2');
  const clk = c.sw('U1.5', 0);
  c.w('U1.12', 'U2.5');                 // TCU -> UP of next
  for (const u of ['U1', 'U2']) { c.hi(u + '.4'); c.lo(u + '.14'); c.hi(u + '.11'); }
  const s = c.sim(); assert(s.ok); s.step(1000);
  eq([q(s, 'U2'), q(s, 'U1')], [0, 0]);
  for (let i = 1; i <= 205; i++) {
    pulse(s, clk);
    const n = i % 100;
    eq([q(s, 'U2'), q(s, 'U1')], [Math.floor(n / 10), n % 10], 'after clock ' + i);
    eq(pins(s, 'U1'), [0, 1, 2, 3].map(b => ((n % 10) >> b) & 1), 'Q pins');
  }
});

test('74LS192 mod-6 via async clear: NAND output clocks next counter once per 6 clocks', () => {
  const c = new Circuit(); c.ic('74LS192', 'U1'); c.ic('74LS192', 'U2'); c.ic('74LS00', 'U3'); c.ic('74LS04', 'U4');
  const clk = c.sw('U1.5', 0), mr2 = c.sw('U2.14', 1);
  c.hi('U1.4'); c.hi('U1.11'); c.hi('U2.4'); c.hi('U2.11');
  c.w('U3.1', 'U1.2'); c.w('U3.2', 'U1.6');      // NAND(Q1,Q2)
  c.w('U3.3', 'U4.1'); c.w('U4.2', 'U1.14');     // NOT -> MR of counter 1
  c.w('U3.3', 'U2.5');                           // NAND output also clocks counter 2 (UP)
  const s = c.sim(); assert(s.ok); s.step(2000);
  set(s, mr2, 0);
  eq([q(s, 'U1'), q(s, 'U2')], [0, 0]);
  for (let i = 1; i <= 60; i++) {
    pulse(s, clk);
    eq(q(s, 'U1'), i % 6, 'mod-6 digit after ' + i);
    eq(q(s, 'U2'), Math.floor(i / 6) % 10, 'carry count after ' + i);
  }
});

test('74LS192 count-down with borrow (TCD), 00 -> 99', () => {
  const c = new Circuit(); c.ic('74LS192', 'U1'); c.ic('74LS192', 'U2');
  const clk = c.sw('U1.4', 1);
  c.w('U1.13', 'U2.4');
  for (const u of ['U1', 'U2']) { c.hi(u + '.5'); c.lo(u + '.14'); c.hi(u + '.11'); }
  const s = c.sim(); assert(s.ok); s.step(1000);
  for (let i = 1; i <= 105; i++) {
    set(s, clk, 0); set(s, clk, 1);          // count on rising edge of DOWN
    const n = ((100 - (i % 100)) % 100);
    eq([q(s, 'U2'), q(s, 'U1')], [Math.floor(n / 10), n % 10], 'after down clock ' + i);
  }
});

test('74LS192 TCU/TCD timing, parallel load, clear priority', () => {
  const c = new Circuit(); c.ic('74LS192', 'U1');
  const up = c.sw('U1.5', 1), dn = c.sw('U1.4', 1), mr = c.sw('U1.14', 0), pl = c.sw('U1.11', 1);
  const P = [15, 1, 10, 9].map(n => c.sw('U1.' + n, 0));
  const s = c.sim(); s.step(1000);
  const tcu = () => s.pinValue('U1', 12), tcd = () => s.pinValue('U1', 13);
  eq([tcu(), tcd()], [1, 1]);
  set(s, dn, 0); eq(tcd(), 0, 'TCD low at Q=0 while DOWN low'); set(s, dn, 1); eq(tcd(), 1); eq(q(s, 'U1'), 9, 'down from 0 -> 9');
  // reach 9 on the up side: now q=9 already; UP is high
  eq(tcu(), 1); set(s, up, 0); eq(tcu(), 0, 'TCU low at Q=9 while UP low'); set(s, up, 1);
  eq(q(s, 'U1'), 0, '9 -> 0'); eq(tcu(), 1);
  // parallel load 0b0111 = 7 while PL low, Q follows P
  set(s, P[0], 1); set(s, P[1], 1); set(s, P[2], 1);
  set(s, pl, 0); eq(q(s, 'U1'), 7); eq(pins(s, 'U1'), [1, 1, 1, 0]);
  set(s, P[3], 1); eq(q(s, 'U1'), 15, 'Q follows P continuously while PL low');
  set(s, P[3], 0);
  set(s, up, 0); set(s, up, 1); eq(q(s, 'U1'), 7, 'no counting while PL low');
  set(s, pl, 1); set(s, up, 0); set(s, up, 1); eq(q(s, 'U1'), 8);
  set(s, mr, 1); eq(q(s, 'U1'), 0, 'MR clears'); set(s, pl, 0); eq(q(s, 'U1'), 0, 'MR dominates PL');
  set(s, mr, 0); eq(q(s, 'U1'), 7);
});
