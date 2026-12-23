#!/usr/bin/env node
/* Lead-engineer acceptance test: runs the COMPLETE generated breadboard project through the
 * simulation engine and checks every university requirement. Everything is read back from the
 * simulated ICs / display segments — nothing is computed outside the circuit.
 * Usage: node tools/test_circuit.js
 */
'use strict';
const path = require('path');
const ROOT = path.join(__dirname, '..');
for (const f of ['namespace', 'geometry', 'parts', 'project', 'netlist', 'models', 'sim']) require(path.join(ROOT, 'js/core', f + '.js'));
require(path.join(ROOT, 'js/circuit/clock_circuit.js'));

const S = 1e9;               // ns per second
const project = JSON.parse(JSON.stringify(BB.Circuits.digitalClock));
const RO = project.readouts;
const partByLabel = (lbl, type) => project.parts.find(p => p.label === lbl && (!type || p.type === type));
const SW = (lbl) => partByLabel(lbl, 'SPDT').id;
const BTN = (lbl) => partByLabel(lbl, 'BUTTON').id;

let pass = 0, fail = 0; const failures = [];
function check(name, cond, info) {
  if (cond) { pass++; console.log('  PASS', name); }
  else { fail++; failures.push(name); console.log('  FAIL', name, info !== undefined ? '→ ' + JSON.stringify(info) : ''); }
}
const sim = new BB.Sim.Simulator(project);
const t0 = Date.now();
sim.start(true);
const diags = sim.diagnostics();
const errors = diags.filter(d => d.level === 'error');
const warns = diags.filter(d => d.level === 'warning');
console.log('static diagnostics: errors', errors.length, 'warnings', warns.length);
errors.slice(0, 20).forEach(d => console.log('   E', d.msg));
warns.slice(0, 20).forEach(d => console.log('   W', d.msg));

const q = (id) => sim.partView(id).q;
const two = (a, b) => `${q(a)}${q(b)}`;
const clock24 = () => { const r = RO.clock24; return `${two(r[0], r[1])}:${two(r[2], r[3])}:${two(r[4], r[5])}`; };
const clock12 = () => { const v = two(RO.clock12[0], RO.clock12[1]); return v === '00' ? '12' : v; };  // mod-12 counter: 00 is displayed as 12
const countdown = () => { const r = RO.countdown; return `${two(r[0], r[1])}:${two(r[2], r[3])}:${two(r[4], r[5])}`; };
const net = (n) => sim.groupValueAtHole(project.netHoles[n]).v;
// decode a 7-seg display from lit segments
const GLYPH = { abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', abc: '7', abcdefg: '8', abcdfg: '9', abcfg: '9', abcefg: 'A', abefg: 'P', '': ' ', cdefg: '6' };
function disp(id) {
  const lit = sim.partView(id).lit || {};
  const k = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].filter(s => lit[s]).join('');
  return GLYPH[k] !== undefined ? GLYPH[k] : '?' + k;
}
const displays = () => RO.displays.slice(0, 6).map(disp).join('') + '|' + disp(RO.displays[6]);
const run = (sec) => sim.step(sec * S);
function press(lbl, holdSec = 0.3) { const id = BTN(lbl); sim.setPartProp(id, 'pressed', true); run(holdSec); sim.setPartProp(id, 'pressed', false); run(0.3); }
function sw(lbl, pos) { sim.setPartProp(SW(lbl), 'pos', pos); run(0.01); }

console.log('\n[1] Power-on reset');
run(0.5);
check('clock reads 00:00:00 after power-on reset', clock24() === '00:00:00', clock24());
check('12h counter cleared at reset (00 = shown as 12)', clock12() === '12', clock12());
check('PM = 0 (AM) at midnight', net('PM') === 0, net('PM'));
check('displays show 000000, A/P off in 24h mode', displays() === '000000| ', displays());

console.log('\n[2] 24-hour counting at 1 Hz (555 + 74LS192 chain)');
const secs = () => { const c = clock24(); return +c.slice(0, 2) * 3600 + +c.slice(3, 5) * 60 + +c.slice(6, 8); };
run(3661);
check('after 3661 s the clock shows ≈ 3661 × 0.988 s (1.4 % slow 555, trim with the pot) → 01:00:1x', Math.abs(secs() - 3661 * 0.988) <= 3, clock24());
const a555 = secs(); run(100); const f555 = secs() - a555;
check('1 Hz oscillator: 98–99 counts in 100 s (f = 0.988 Hz)', f555 >= 97 && f555 <= 100, f555);

console.log('\n[3] Fast speed (second 555) for testing');
sw('SPEED N|F', 1);
const before = sim.now;
const s0 = q(RO.clock24[5]) + 10 * q(RO.clock24[4]) + 60 * (q(RO.clock24[3]) + 10 * q(RO.clock24[2]));
run(5);
const s1 = q(RO.clock24[5]) + 10 * q(RO.clock24[4]) + 60 * (q(RO.clock24[3]) + 10 * q(RO.clock24[2]));
const rate = ((s1 - s0 + 3600) % 3600) / 5;
check('fast clock ≈ 105 Hz', rate > 95 && rate < 115, rate);

console.log('\n[4] Rollover 23:59:59 → 00:00:00 and 12h/AM-PM tracking (fast clock)');
let sawPM12 = false, saw1pm = false, sawMidnight = false, lastH = null, apOK = true, bad = [];
sw('12H|24H', 0);     // 12-hour mode
for (let i = 0; i < 1000 && !sawMidnight; i++) {
  run(10);
  const h24 = +clock24().slice(0, 2), h12 = clock12(), pm = net('PM'), d = displays();
  const exp12 = (h24 % 12 === 0 ? 12 : h24 % 12).toString().padStart(2, '0');
  if (h12 !== exp12) bad.push(`24h ${h24} -> 12h ${h12}`);
  if (pm !== (h24 >= 12 ? 1 : 0)) bad.push(`PM wrong at ${h24}`);
  if (d.slice(0, 2) !== exp12 || d.slice(-1) !== (h24 >= 12 ? 'P' : 'A')) apOK = false, bad.push(`display ${d} at ${clock24()}`);
  if (h24 === 12) sawPM12 = true; if (h24 === 13) saw1pm = true;
  if (lastH === 23 && h24 === 0) sawMidnight = true;
  lastH = h24;
}
check('reached 12:xx (12 PM shown as 12 P)', sawPM12);
check('reached 13:xx (shown as 01 P)', saw1pm);
check('rolled over 23:59:59 → 00:00:00', sawMidnight, clock24());
check('12h value + A/P letter always consistent with 24h counter', bad.length === 0, bad.slice(0, 5));
sw('12H|24H', 1);
check('A/P display OFF again in 24-hour mode', displays().endsWith('| '), displays());

console.log('\n[5] Manual time setting');
sw('SPEED N|F', 0);
sw('RUN|SET', 1);
const hBefore = +clock24().slice(0, 2), mBefore = +clock24().slice(3, 5), secBefore = clock24().slice(6);
press('SET HOUR'); press('SET HOUR'); press('SET MIN');
run(3);
check('SET HOUR pressed twice → hours +2', +clock24().slice(0, 2) === (hBefore + 2) % 24, [hBefore, clock24()]);
check('SET MIN pressed once → minutes +1', +clock24().slice(3, 5) === (mBefore + 1) % 60, [mBefore, clock24()]);
check('seconds frozen while in SET mode', clock24().slice(6) === secBefore, [secBefore, clock24()]);
press('SEC RESET');
check('SEC RESET clears seconds', clock24().slice(6) === '00', clock24());
// set to 23:58 and check hour wrap from buttons
for (let i = 0; i < 30 && clock24().slice(0, 2) !== '23'; i++) press('SET HOUR', 0.2);
check('hour can be set to 23 with the button', clock24().slice(0, 2) === '23', clock24());
press('SET HOUR', 0.2);
check('hour button wraps 23 → 00', clock24().slice(0, 2) === '00', clock24());
const mBeforeLeave = clock24().slice(3, 5);
sw('RUN|SET', 0);
check('leaving SET mode adds no false minute', clock24().slice(3, 5) === mBeforeLeave, [mBeforeLeave, clock24()]);
const tset = clock24(); run(5);
check('clock runs again after leaving SET mode', clock24() !== tset, [tset, clock24()]);

console.log('\n[6] Countdown stopwatch (same six counters, counting DOWN)');
sw('CLK|STOPW', 1);
const frozen = clock24(); run(3);
check('stopwatch mode, START off: counters frozen', clock24() === frozen, [frozen, clock24()]);
check('stopwatch mode: A/P display off, hours shown raw', displays().endsWith('| '), displays());
press('RESET');
check('RESET clears counters to 00:00:00', countdown() === '00:00:00', countdown());
sw('RUN|SET', 1); press('SET MIN'); sw('RUN|SET', 0);
check('start value set with SET MIN button → 00:01:00', countdown() === '00:01:00', countdown());
check('displays show the countdown value 000100', displays().startsWith('000100'), displays());
sw('STOP|START', 1);
run(1.6);
check('borrow 00:01:00 → 00:00:59 (seconds tens reloaded with 5)', ['00:00:59', '00:00:58'].includes(countdown()), countdown());
run(5);
check('counting down (~00:00:53)', ['00:00:54', '00:00:53', '00:00:52'].includes(countdown()), countdown());
run(60);
check('stops at 00:00:00', countdown() === '00:00:00', countdown());
check('EXP latch set', net('EXP') === 1, net('EXP'));
const bz = project.parts.find(p => p.type === 'BUZZER').id;
check('buzzer ON at expiry', sim.partView(bz).on === true, sim.partView(bz));
run(3);
check('still 00:00:00 (no wrap to 99)', countdown() === '00:00:00', countdown());
run(8);
check('buzzer auto-off after predefined time (~8 s, 74LS393)', sim.partView(bz).on === false, sim.partView(bz));
sw('STOP|START', 0);
sw('RUN|SET', 1); press('SET HOUR'); sw('RUN|SET', 0);
check('hours set with SET HOUR → 01:00:00', countdown() === '01:00:00', countdown());
sw('STOP|START', 1); run(1.6);
check('borrow across hours 01:00:00 → 00:59:59', ['00:59:59', '00:59:58'].includes(countdown()), countdown());
sw('STOP|START', 0);
const paused = countdown(); run(3);
check('STOP pauses the countdown', countdown() === paused, [paused, countdown()]);
// 10:00:00 -> 09:59:59 (hour tens borrow)
press('RESET'); sw('RUN|SET', 1); for (let i = 0; i < 10; i++) press('SET HOUR', 0.2); sw('RUN|SET', 0);
check('set 10:00:00', countdown() === '10:00:00', countdown());
sw('STOP|START', 1); run(1.6); sw('STOP|START', 0);
check('borrow 10:00:00 → 09:59:59', ['09:59:59', '09:59:58'].includes(countdown()), countdown());
// buzzer stop key, using the fast clock
press('RESET'); sw('RUN|SET', 1); press('SET MIN'); sw('RUN|SET', 0); sw('SPEED N|F', 1);
sw('STOP|START', 1); run(0.5); sw('SPEED N|F', 0); run(10);   // fast for 0.5 s, then normal (timeout counts CLK_SRC)
check('expired again → buzzer on', sim.partView(bz).on === true, countdown());
press('BUZZ STOP', 0.05);
check('BUZZ STOP key silences the buzzer', sim.partView(bz).on === false);
sw('SPEED N|F', 0); sw('STOP|START', 0);

console.log('\n[7] Back to clock mode');
sw('CLK|STOPW', 0);
press('RESET');
check('RESET → clock 00:00:00 and 12h = 12', clock24().slice(0, 5) === '00:00' && clock12() === '12', [clock24(), clock12()]);
run(5);
check('clock counts up again', ['00:00:04', '00:00:05', '00:00:06'].includes(clock24()), clock24());
sw('12H|24H', 0);
check('12h mode after stopwatch use: 12 A shown', displays().startsWith('12') && displays().endsWith('A'), displays());
sw('12H|24H', 1);

const st = sim.stats ? sim.stats() : {};
console.log(`\nSimulated ${(sim.now / S).toFixed(1)} s in ${((Date.now() - t0) / 1000).toFixed(1)} s wall; events ${st.events}`);
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
if (fail) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
