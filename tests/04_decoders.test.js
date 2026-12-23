'use strict';
const { Circuit, set } = require('./helpers');

const OUT = { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 };
const SEG = { a: 7, b: 6, c: 4, d: 2, e: 1, f: 9, g: 10 };
// expected lit segments (independent copy of the 74LS47/48 datasheet patterns)
const LS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg', 'deg', 'cdg', 'bfg', 'adfg', 'defg', ''];
const CD = LS.slice(); CD[6] = 'acdefg'; CD[9] = 'abcdfg'; for (let i = 10; i < 16; i++) CD[i] = '';

function litString(view) { return 'abcdefg'.split('').filter(k => view.lit[k]).join(''); }

function build(dec, disp, ctl) {
  const c = new Circuit(); c.ic(dec, 'U1'); c.add(disp, 'DS1');
  const cc = disp === 'SEG7_CC';
  for (const k in OUT) c.res('R' + k, 'U1.' + OUT[k], 'DS1.' + SEG[k], 330);
  if (cc) c.lo('DS1.3'); else c.hi('DS1.3');
  const sw = {};
  const ins = dec === 'CD4511' ? { A: 7, B: 1, C: 2, D: 6 } : { A: 7, B: 1, C: 2, D: 6 };
  for (const k in ins) sw[k] = c.sw('U1.' + ins[k], 0);
  for (const [n, v] of Object.entries(ctl)) sw[n] = c.sw('U1.' + n, v);
  return { c, sw };
}
function setBCD(s, sw, v) { for (let b = 0; b < 4; b++) s.setPartProp(sw['ABCD'[b]], 'pos', (v >> b) & 1); s.step(2000); }

test('74LS47 -> 330 ohm -> SEG7_CA shows digits 0-15 correctly', () => {
  const { c, sw } = build('74LS47', 'SEG7_CA', { 3: 1, 5: 1 });      // LT=1, RBI=1, BI/RBO open (internal pull-up)
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error'))); s.step(2000);
  for (let v = 0; v < 16; v++) { setBCD(s, sw, v); eq(litString(s.partView('DS1')), LS[v], 'digit ' + v); }
  eq(s.diagnostics().filter(d => d.code === 'FLOATING_INPUT' && /BI/.test(d.msg)).length, 0, 'no floating warning for BI/RBO');
  // lamp test and ripple blanking
  setBCD(s, sw, 0); set(s, sw[3], 0); eq(litString(s.partView('DS1')), 'abcdefg', 'LT low: all on');
  set(s, sw[3], 1); set(s, sw[5], 0); eq(litString(s.partView('DS1')), '', 'RBI low and 0: blank');
  setBCD(s, sw, 5); eq(litString(s.partView('DS1')), 'acdfg', 'RBI only blanks zero');
});

test('74LS47 BI/RBO pulled low blanks display', () => {
  const { c, sw } = build('74LS47', 'SEG7_CA', { 3: 1, 5: 1, 4: 1 });
  const s = c.sim(); s.step(2000); setBCD(s, sw, 8); eq(litString(s.partView('DS1')), 'abcdefg');
  set(s, sw[4], 0); eq(litString(s.partView('DS1')), '');
});

test('74LS48 -> SEG7_CC shows digits', () => {
  const { c, sw } = build('74LS48', 'SEG7_CC', { 3: 1, 5: 1 });
  const s = c.sim(); assert(s.ok); s.step(2000);
  for (let v = 0; v < 16; v++) { setBCD(s, sw, v); eq(litString(s.partView('DS1')), LS[v], 'digit ' + v); }
});

test('CD4511 -> SEG7_CC: blank >9, LE latch, LT, BL', () => {
  const { c, sw } = build('CD4511', 'SEG7_CC', { 3: 1, 4: 1, 5: 0 });
  const s = c.sim(); assert(s.ok, JSON.stringify(s.diagnostics().filter(d => d.level === 'error'))); s.step(2000);
  for (let v = 0; v < 16; v++) { setBCD(s, sw, v); eq(litString(s.partView('DS1')), CD[v], 'digit ' + v); }
  setBCD(s, sw, 7); set(s, sw[5], 1); setBCD(s, sw, 2); eq(litString(s.partView('DS1')), CD[7], 'latched');
  set(s, sw[5], 0); eq(litString(s.partView('DS1')), CD[2]);
  set(s, sw[4], 0); eq(litString(s.partView('DS1')), '', 'BL low blanks');
  set(s, sw[3], 0); eq(litString(s.partView('DS1')), 'abcdefg', 'LT low lights all');
});
