#!/usr/bin/env node
/* Generator for the complete Digital Clock + Countdown Stopwatch breadboard project.
 * Author: lead engineer. Produces js/circuit/clock_circuit_13boards.js (BB.Circuits.digitalClock).
 *
 * Stage 1  LOGICAL DESIGN  — every IC, passive and gate with its nets (the electrical design).
 * Stage 2  GATE PACKING    — individual gates are packed into 74LS00/02/04/08/10/14/20/25/32 packages;
 *                            unused gate inputs are tied to GND (no floating inputs).
 * Stage 3  PLACEMENT       — parts are inserted into real MB-102 holes, board by board.
 * Stage 4  WIRING          — every net becomes physical jumper wires between free holes of the
 *                            strips its pins occupy; supply pins are wired to the nearest rail.
 * Usage: node tools/gen_circuit.js   (writes js/circuit/clock_circuit_13boards.js and docs/inventory_13boards.json)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'js/core/namespace.js'));
require(path.join(ROOT, 'js/core/geometry.js'));
require(path.join(ROOT, 'js/core/parts.js'));
const G = BB.Geometry, PARTS = BB.Parts;

/* =====================================================================================
 * STAGE 1 — LOGICAL DESIGN
 * Net names: 'VCC', 'GND' are the supply; null = not connected.
 * ===================================================================================== */
const parts = [];          // {id, type, props, label, pins:{n:net}}
const gates = [];          // {fn, out, ins, tag}
const byId = {};
let cnt = {};
function nextId(prefix) { cnt[prefix] = (cnt[prefix] || 0) + 1; return prefix + cnt[prefix]; }
function part(prefix, type, pins, props, label) {
  const id = nextId(prefix);
  if (!label && props && props.label) label = props.label;
  const p = { id, type, pins: {}, props: props || {}, label: label || '' };
  for (const k in pins) p.pins[k] = pins[k];
  parts.push(p); byId[id] = p; return p;
}
function gate(fn, out, ins, tag) { gates.push({ fn, out, ins, tag }); }
const R = (a, b, ohms, label) => part('R', 'RES', { 1: a, 2: b }, { value: ohms }, label);

/* ---- 1. Clock source: two NE555 astables + speed switch ---------------------------- */
// 555 #1 ~1 Hz: R1 = 10k, R2 = trimmer 100k used as rheostat at pos .68 (68k), C = 10 µF -> f = 0.986 Hz
const U555A = part('U', 'NE555', { 1: 'GND', 2: 'THR1', 3: 'OSC1', 4: 'VCC', 5: 'CTL1', 6: 'THR1', 7: 'DIS1', 8: 'VCC' }, {}, '1 Hz');
const R555A1 = R('VCC', 'DIS1', 10e3, 'R1 10k');
const POT1 = part('POT', 'POT', { 1: 'DIS1', 2: 'THR1', 3: 'THR1' }, { value: 100e3, pos: 0.68 }, '1Hz TRIM');
const C555A = part('C', 'CAP_ELEC', { 1: 'THR1', 2: 'GND' }, { value: 10e-6 });
const C555Actl = part('C', 'CAP_CER', { 1: 'CTL1', 2: 'GND' }, { value: 100e-9 });
// 555 #2 ~105 Hz (fast test speed): R1 = 1k, R2 = 68k, C = 0.1 µF
const U555B = part('U', 'NE555', { 1: 'GND', 2: 'THR2', 3: 'OSC2', 4: 'VCC', 5: 'CTL2', 6: 'THR2', 7: 'DIS2', 8: 'VCC' }, {}, 'FAST');
R('VCC', 'DIS2', 1e3, 'R1 1k'); R('DIS2', 'THR2', 68e3, 'R2 68k');
part('C', 'CAP_CER', { 1: 'THR2', 2: 'GND' }, { value: 100e-9 });
part('C', 'CAP_CER', { 1: 'CTL2', 2: 'GND' }, { value: 100e-9 });
// Speed select: pos 0 = NORMAL (1 Hz), pos 1 = FAST
part('SW', 'SPDT', { 1: 'OSC1', 2: 'CLK_SRC', 3: 'OSC2' }, { pos: 0, label: 'SPEED N|F' });
// Level switches: T1 = GND, COM = signal, T2 = VCC  => pos 0 = LOW, pos 1 = HIGH
part('SW', 'SPDT', { 1: 'GND', 2: 'MODE', 3: 'VCC' }, { pos: 0, label: 'CLK|STOPW' });
part('SW', 'SPDT', { 1: 'GND', 2: 'M24', 3: 'VCC' }, { pos: 1, label: '12H|24H' });
part('SW', 'SPDT', { 1: 'GND', 2: 'SET', 3: 'VCC' }, { pos: 0, label: 'RUN|SET' });
part('SW', 'SPDT', { 1: 'GND', 2: 'START', 3: 'VCC' }, { pos: 0, label: 'STOP|START' });
// Power LED
R('VCC', 'LEDP', 1e3, '1k'); part('LED', 'LED', { 1: 'LEDP', 2: 'GND' }, { color: 'green' }, 'PWR');

/* ---- 2. Push buttons with RC debounce + 74LS14 Schmitt inverters -------------------
 * node --10k-- VCC, node --10µF-- GND, button shorts node to GND; Schmitt output = HIGH while pressed.
 * The RC also gives a genuine power-on pulse (all button outputs HIGH for ~0.07 s => power-on RESET). */
const BUTTONS = [['BTN_HR', 'HR_P', 'SET HOUR'], ['BTN_MIN', 'MIN_P', 'SET MIN'], ['BTN_SR', 'SECR', 'SEC RESET'],
  ['BTN_LD', 'LOAD', 'SW LOAD/STOP'], ['BTN_RS', 'RST', 'RESET']];
for (const [node, out, label] of BUTTONS) {
  part('BTN', 'BUTTON', { 1: node, 2: null, 3: 'GND', 4: null }, { pressed: false, label }, label);
  R('VCC', node, 10e3, '10k');
  part('C', 'CAP_ELEC', { 1: node, 2: 'GND' }, { value: 10e-6 });
  gate('SINV', out, [node], 'debounce ' + label);
}
gate('SINV', 'LOADN', ['LOAD'], 'LOAD inverted');

/* ---- 3. Clock counters (24-hour) ---------------------------------------------------
 * 74LS192 pins: P1=1 Q1=2 Q0=3 DOWN=4 UP=5 Q2=6 Q3=7 GND=8 P3=9 P2=10 PL=11 TCU=12 TCD=13 MR=14 P0=15 VCC=16 */
function ctr192(label, o) {
  const q = o.q;   // net prefix for Q0..Q3
  return part('U', '74LS192', {
    1: o.p ? o.p[1] : 'GND', 15: o.p ? o.p[0] : 'GND', 10: o.p ? o.p[2] : 'GND', 9: o.p ? o.p[3] : 'GND',
    3: q + '0', 2: q + '1', 6: q + '2', 7: q + '3',
    4: o.down || 'VCC', 5: o.up || 'VCC', 11: o.pl || 'VCC', 14: o.mr || 'GND',
    12: o.tcu || null, 13: o.tcd || null, 8: 'GND', 16: 'VCC',
  }, {}, label);
}
const SU = ctr192('SEC UNITS', { q: 'SU', up: 'SEC_CLK', mr: 'CLRS', tcu: 'SU_CY' });
const ST = ctr192('SEC TENS', { q: 'ST', up: 'SU_CY', mr: 'ST_MR' });
const MU = ctr192('MIN UNITS', { q: 'MU', up: 'MIN_CLK', mr: 'RST', tcu: 'MU_CY' });
const MT = ctr192('MIN TENS', { q: 'MT', up: 'MU_CY', mr: 'MT_MR' });
const HU = ctr192('HOUR UNITS', { q: 'HU', up: 'HOUR_CLK', mr: 'H_MR', tcu: 'HU_CY' });
const HT = ctr192('HOUR TENS', { q: 'HT', up: 'HU_CY', mr: 'H_MR' });
// mod-6 seconds tens: at 6 (Q1&Q2) async clear; the NAND output's rising edge is the minute carry
gate('NAND', 'N6S', ['ST1', 'ST2'], 'sec tens = 6');
gate('NOT', 'DET6S', ['N6S']);
gate('OR', 'CLRS', ['RST', 'SECR'], 'seconds clear');
gate('OR', 'ST_MR', ['DET6S', 'CLRS']);
gate('NAND', 'N6M', ['MT1', 'MT2'], 'min tens = 6');
gate('NOT', 'DET6M', ['N6M']);
gate('OR', 'MT_MR', ['DET6M', 'RST']);
// mod-24 hours: clear both hour counters at 24 (HT=2 -> Q1, HU=4 -> Q2)
gate('AND', 'DET24', ['HT1', 'HU2'], 'hours = 24');
gate('OR', 'H_MR', ['DET24', 'RST']);
// PM = hour >= 12 :  HT.Q1 + HT.Q0 · (HU.Q1 + HU.Q2 + HU.Q3)
gate('OR', 'PMA', ['HU1', 'HU2'], 'AM/PM'); gate('OR', 'PMB', ['PMA', 'HU3']);
gate('AND', 'PMC', ['HT0', 'PMB']); gate('OR', 'PM', ['HT1', 'PMC']);

// Normal / manual-set pulse selection (74LS157, S = SET): ch1 seconds (frozen while setting),
// ch2 minutes (carry or SET-MIN button), ch3 hours (carry or SET-HOUR button)
const PSEL = part('U', '74LS157', { 1: 'SET', 15: 'GND', 8: 'GND', 16: 'VCC',
  2: 'CLK_SRC', 3: 'VCC', 4: 'SEC_CLK', 5: 'N6S', 6: 'MIN_P', 7: 'MIN_CLK', 11: 'N6M', 10: 'HR_P', 9: 'HOUR_CLK',
  14: 'GND', 13: 'GND', 12: null }, {}, 'PULSE SEL');

/* ---- 4. 12-hour hour counter: mod-12 (00..11) running in parallel; 00 is DISPLAYED as 12 ------
 * Race-free: wrap at 12 and reset both use the async clear (MR); P inputs unused (tied LOW).
 *   24h 00 -> 12h 00 (shown 12 A) ... 24h 12 -> 12h 00 (shown 12 P), 24h 13 -> 12h 01 (01 P).
 * Display mapping: Z12 = (count == 00); tens bit0 = T0 + Z12, units bit1 = U1 + Z12  =>  "12". */
const H12U = ctr192('12H UNITS', { q: 'H12U', up: 'HOUR_CLK', mr: 'H12_MR', tcu: 'H12U_CY' });
const H12T = ctr192('12H TENS', { q: 'H12T', up: 'H12U_CY', mr: 'H12_MR' });
gate('AND', 'DET12', ['H12T0', 'H12U1'], '12h = 12');
gate('OR', 'H12_MR', ['DET12', 'RST']);
gate('NOR4S', 'UZ12', ['VCC', 'H12U0', 'H12U1', 'H12U2', 'H12U3'], '12h units = 0');
gate('NOT', 'UNZ12', ['UZ12']);
gate('NOR4S', 'Z12', ['VCC', 'H12T0', 'UNZ12', 'GND', 'GND'], '12h = 00');
gate('OR', 'H12D_T0', ['H12T0', 'Z12'], 'show 00 as 12');
gate('OR', 'H12D_U1', ['H12U1', 'Z12']);

/* ---- 5. Display multiplexing --------------------------------------------------------
 * 74LS157: S=1 A=2 B=3 1Y=4 2A=5 2B=6 2Y=7 GND=8 3Y=9 3B=10 3A=11 4Y=12 4B=13 4A=14 G=15 VCC=16 */
function mux157(label, s, a, b, y) {   // a,b,y: arrays of 4 nets (bit0..bit3)
  return part('U', '74LS157', { 1: s, 15: 'GND', 8: 'GND', 16: 'VCC',
    2: a[0], 3: b[0], 4: y[0], 5: a[1], 6: b[1], 7: y[1], 11: a[2], 10: b[2], 9: y[2], 14: a[3], 13: b[3], 12: y[3] }, {}, label);
}
const bits = (p) => [p + '0', p + '1', p + '2', p + '3'];
mux157('HR U 12/24', 'M24', ['H12U0', 'H12D_U1', 'H12U2', 'H12U3'], bits('HU'), bits('HDU'));
mux157('HR T 12/24', 'M24', ['H12D_T0', 'H12T1', 'H12T2', 'H12T3'], bits('HT'), bits('HDT'));
const DIGITS = [['HT', 'HDT', 'SWHT'], ['HU', 'HDU', 'SWHU'], ['MT', 'MT', 'SWMT'], ['MU', 'MU', 'SWMU'], ['ST', 'ST', 'SWST'], ['SU', 'SU', 'SWSU']];
for (const [d, clk, sw] of DIGITS) mux157('MODE ' + d, 'MODE', bits(clk), bits(sw), bits('X' + d));

/* ---- 6. Countdown stopwatch ----------------------------------------------------------
 * 6 x 74LS192 counting DOWN, preset from DIP switches (ON = 0, OFF = 1 via 10k pull-ups).
 * Borrow 00 -> 59: tens digits are re-loaded with 5 when they reach 9. Their P inputs come from a
 * 74LS157 that selects the DIP value while stopped/loading (RUN=0) and constant 0101 while running. */
const SWSU = ctr192('SW SEC U', { q: 'SWSU', down: 'SW_CLK', pl: 'LOADN', tcd: 'SWSU_BO', p: bits('DPSU') });
const SWST = ctr192('SW SEC T', { q: 'SWST', down: 'SWSU_BO', pl: 'PL_ST', tcd: 'SWST_BO', p: bits('LST') });
const SWMU = ctr192('SW MIN U', { q: 'SWMU', down: 'SWST_BO', pl: 'LOADN', tcd: 'SWMU_BO', p: bits('DPMU') });
const SWMT = ctr192('SW MIN T', { q: 'SWMT', down: 'SWMU_BO', pl: 'PL_MT', tcd: 'SWMT_BO', p: bits('LMT') });
const SWHU = ctr192('SW HR U', { q: 'SWHU', down: 'SWMT_BO', pl: 'LOADN', tcd: 'SWHU_BO', p: bits('DPHU') });
const SWHT = ctr192('SW HR T', { q: 'SWHT', down: 'SWHU_BO', pl: 'LOADN', p: bits('DPHT') });
const FIVE = ['VCC', 'GND', 'VCC', 'GND'];
mux157('LOAD5 SEC', 'RUN', bits('DPST'), FIVE, bits('LST'));
mux157('LOAD5 MIN', 'RUN', bits('DPMT'), FIVE, bits('LMT'));
gate('AND', 'DET9ST', ['SWST0', 'SWST3'], 'sw sec tens = 9'); gate('NOR', 'PL_ST', ['LOAD', 'DET9ST']);
gate('AND', 'DET9MT', ['SWMT0', 'SWMT3'], 'sw min tens = 9'); gate('NOR', 'PL_MT', ['LOAD', 'DET9MT']);
// Zero detect: one NOR4 per digit, then NAND4 + NAND4 + NOR = AND of all six
for (const d of ['SU', 'ST', 'MU', 'MT', 'HU', 'HT']) gate('NOR4S', 'Z' + d, ['VCC', ...bits('SW' + d)], 'zero ' + d);
gate('NAND4', 'ZN1', ['ZSU', 'ZST', 'ZMU', 'ZMT'], 'zero detect');
gate('NAND4', 'ZN2', ['ZHU', 'ZHT', 'VCC', 'VCC']);
gate('NOR', 'ALLZ', ['ZN1', 'ZN2'], 'all zero');
gate('NOT', 'NZ', ['ALLZ']);
gate('AND', 'RUNA', ['START', 'NZ'], 'run enable'); gate('AND', 'RUN', ['RUNA', 'LOADN']);
gate('AND', 'SW_CLK', ['CLK_SRC', 'RUN'], 'stopwatch clock gate');
// DIP switches: pins 1-4 to GND, switch k connects pin k to pin 9-k: bit0 = pin 8, bit1 = 7, bit2 = 6, bit3 = 5
function dipValue(v) { return [0, 1, 2, 3].map(i => ((v >> i) & 1) === 0); }   // ON = 0
const PRESET = { HT: 0, HU: 0, MT: 0, MU: 0, ST: 1, SU: 5 };                  // default 00:00:15
for (const d of ['HT', 'HU', 'MT', 'MU', 'ST', 'SU']) {
  part('SW', 'DIPSW4', { 1: 'GND', 2: 'GND', 3: 'GND', 4: 'GND', 8: 'DP' + d + '0', 7: 'DP' + d + '1', 6: 'DP' + d + '2', 5: 'DP' + d + '3' },
    { on: dipValue(PRESET[d]) }, 'SET ' + d);
}
const PULLNETS = [];
for (const d of ['SU', 'ST', 'MU', 'MT', 'HU', 'HT']) PULLNETS.push(...bits('DP' + d));
for (let k = 0; k < 3; k++) {
  const pins = { 1: 'VCC' }; for (let i = 0; i < 8; i++) pins[2 + i] = PULLNETS[k * 8 + i];
  part('RN', 'SIP9', pins, { value: 10e3 }, '10k x8');
}

/* ---- 7. Expiry latch, buzzer timeout, buzzer driver ----------------------------------
 * 74LS74 FF1: D = START, CLK = ALLZ (rising when the countdown reaches 00:00:00 while START is ON),
 * CLR = NOR(LOAD, TIMEOUT + RST). 74LS393 counts CLK_SRC while EXP=1; QD (count 8) => TIMEOUT. */
part('U', '74LS74', { 1: 'EXPCLRN', 2: 'START', 3: 'ALLZ', 4: 'VCC', 5: 'EXP', 6: 'EXPN', 7: 'GND',
  8: null, 9: null, 10: 'VCC', 11: 'GND', 12: 'GND', 13: 'VCC', 14: 'VCC' }, {}, 'EXPIRED');
gate('OR', 'TO_RST', ['TIMEOUT', 'RST'], 'buzzer clear');
gate('NOR', 'EXPCLRN', ['LOAD', 'TO_RST']);
part('U', '74LS393', { 1: 'CLK_SRC', 2: 'EXPN', 3: null, 4: null, 5: null, 6: 'TIMEOUT', 7: 'GND',
  8: null, 9: null, 10: null, 11: null, 12: 'VCC', 13: 'GND', 14: 'VCC' }, {}, 'BUZZ TIMER');
R('EXP', 'BZB', 1e3, '1k');
part('Q', 'NPN', { 1: 'BZN', 2: 'BZB', 3: 'GND' }, {}, 'BUZ DRV');
part('BZ', 'BUZZER', { 1: 'VCC', 2: 'BZN' }, {}, 'BUZZER');
R('EXP', 'LEDE', 1e3, '1k'); part('LED', 'LED', { 1: 'LEDE', 2: 'GND' }, { color: 'red' }, 'EXPIRED');
R('MODE', 'LEDM', 1e3, '1k'); part('LED', 'LED', { 1: 'LEDM', 2: 'GND' }, { color: 'yellow' }, 'STOPW');

/* ---- 8. Decoders, segment resistors, displays --------------------------------------- */
const SEGS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const DEC_SEG = { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 };
const DISP_SEG = { a: 7, b: 6, c: 4, d: 2, e: 1, f: 9, g: 10 };
const decoders = [], segRes = [], displays = [];
for (const [d] of DIGITS) {
  const pins = { 7: 'X' + d + '0', 1: 'X' + d + '1', 2: 'X' + d + '2', 6: 'X' + d + '3', 3: 'VCC', 5: 'VCC', 4: null, 8: 'GND', 16: 'VCC' };
  for (const s of SEGS) pins[DEC_SEG[s]] = 'S' + d + s;
  decoders.push(part('U', '74LS47', pins, {}, 'DEC ' + d));
}
for (const [d] of DIGITS) for (const s of SEGS) segRes.push(R('S' + d + s, 'P' + d + s, 330, '330'));
for (const [d] of DIGITS) {
  const pins = { 3: 'VCC', 8: 'VCC', 5: null };
  for (const s of SEGS) pins[DISP_SEG[s]] = 'P' + d + s;
  displays.push(part('DS', 'SEG7_CA', pins, { color: 'red' }, d));
}
// A/P indicator: segments a b e f g always lit (330R to GND), c lit only for AM (330R to PM, LOW = AM).
// COM switched by a PNP: emitter +5V, base 1k to M24 => display OFF in 24-hour mode.
const apPins = { 3: 'APCOM', 8: 'APCOM', 2: null, 5: null };
for (const s of ['a', 'b', 'c', 'e', 'f', 'g']) { apPins[DISP_SEG[s]] = 'AP' + s; segRes.push(R(s === 'c' ? 'PM' : 'GND', 'AP' + s, 330, '330')); }
displays.push(part('DS', 'SEG7_CA', apPins, { color: 'red' }, 'A/P'));
const QAP = part('Q', 'PNP', { 1: 'APCOM', 2: 'APB', 3: 'VCC' }, {}, 'A/P SW');
const RAPB = R('M24', 'APB', 1e3, '1k');

/* =====================================================================================
 * STAGE 2 — GATE PACKING
 * ===================================================================================== */
const FN_CHIP = { NAND: '74LS00', AND: '74LS08', OR: '74LS32', NOR: '74LS02', NOT: '74LS04', SINV: '74LS14', NAND3: '74LS10', NAND4: '74LS20', NOR4S: '74LS25' };
const CHIP_FN = { '74LS00': 'NAND', '74LS08': 'AND', '74LS32': 'OR', '74LS02': 'NOR', '74LS04': 'NOT', '74LS14': 'NOT', '74LS10': 'NAND', '74LS20': 'NAND', '74LS25': 'NOR4S' };
const gateChips = [];
for (const chipType of ['74LS14', '74LS00', '74LS04', '74LS08', '74LS32', '74LS02', '74LS10', '74LS20', '74LS25']) {
  const mine = gates.filter(g => FN_CHIP[g.fn] === chipType);
  if (!mine.length) continue;
  const slots = PARTS.defs[chipType].gates;
  for (let i = 0; i < mine.length; i += slots.length) {
    const group = mine.slice(i, i + slots.length);
    const pins = {}; const d = PARTS.defs[chipType];
    for (const pn of d.pins) pins[pn.n] = pn.dir === 'pwr' ? 'VCC' : pn.dir === 'gnd' ? 'GND' : null;
    slots.forEach((slot, k) => {
      const g = group[k];
      if (!g) { for (const n of slot.ins) pins[n] = 'GND'; return; }     // unused gate: inputs tied LOW
      if (slot.ins.length !== g.ins.length) throw new Error('arity mismatch ' + g.fn);
      slot.ins.forEach((n, j) => { pins[n] = g.ins[j]; });
      pins[slot.out] = g.out;
    });
    const tags = [...new Set(group.map(g => g.tag).filter(Boolean))];
    const p = part('U', chipType, pins, {}, (tags[0] || '').toUpperCase().slice(0, 14));
    gateChips.push(p);
  }
}

/* sanity: every net with an input must have exactly one driver (output / supply / switch / resistor) */
(function checkNets() {
  const drivers = {}, readers = {};
  for (const p of parts) {
    const d = PARTS.defs[p.type];
    for (const n in p.pins) {
      const net = p.pins[n]; if (!net || net === 'VCC' || net === 'GND') continue;
      const pd = d.pins.find(x => x.n === +n);
      if (pd.dir === 'out') (drivers[net] = drivers[net] || []).push(p.id + '.' + n);
      else if (pd.dir === 'in') (readers[net] = readers[net] || []).push(p.id + '.' + n);
      else (drivers[net] = drivers[net] || []).push(p.id + '.' + n + '(pas)');
    }
  }
  const problems = [];
  for (const net in readers) if (!drivers[net]) problems.push('undriven net ' + net + ' read by ' + readers[net].join(','));
  for (const net in drivers) { const outs = drivers[net].filter(x => !x.endsWith('(pas)')); if (outs.length > 1) problems.push('multiple outputs on ' + net + ': ' + outs.join(',')); }
  for (const net in drivers) if (!readers[net] && drivers[net].every(x => !x.endsWith('(pas)')) && drivers[net].length === 1) {
    // output driving nothing: allowed only for documented spare outputs
    problems.push('output not used: ' + net);
  }
  // a digital output must never share a net with a switch contact or pull-up network (would short it)
  for (const p of parts) if (['DIPSW4', 'SIP9', 'BUTTON'].includes(p.type))   // (SPDT may select between outputs: speed switch)
    for (const n in p.pins) {
    const net = p.pins[n]; if (!net || net === 'VCC' || net === 'GND') continue;
    const outs = (drivers[net] || []).filter(x => !x.endsWith('(pas)'));
    if (outs.length) problems.push(`switch/pull-up ${p.id}.${n} on output net ${net} (${outs.join(',')})`);
  }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
})();

/* =====================================================================================
 * STAGE 3 — PLACEMENT on MB-102 boards
 * ===================================================================================== */
const ids = (arr) => arr.map(p => p.id);
const typeIs = (t) => parts.filter(p => p.type === t);
const BOARD_PLAN = [
  { id: 'B1', label: 'CLOCK SOURCE + MODE SWITCHES', gx: 0, gy: 0, items: [U555A.id, R555A1.id, POT1.id, C555A.id, C555Actl.id, U555B.id, ...parts.filter(p => /^R1 1k|R2 68k/.test(p.label)).map(p => p.id), ...parts.filter(p => p.type === 'CAP_CER' && /THR2|CTL2/.test(p.pins[1])).map(p => p.id), ...ids(typeIs('SPDT')), ...parts.filter(p => p.pins[1] === 'LEDP' || p.pins[2] === 'LEDP').map(p => p.id)] },
  { id: 'B2', label: 'PUSH BUTTONS + DEBOUNCE', gx: 1, gy: 0, items: [] },
  { id: 'B3', label: 'STOPWATCH PRESET (DIP)', gx: 2, gy: 0, items: [...ids(typeIs('DIPSW4')), ...ids(typeIs('SIP9'))] },
  { id: 'B4', label: 'CLOCK COUNTERS 24H', gx: 0, gy: 1, items: ids([HT, HU, MT, MU, ST, SU]) },
  { id: 'B5', label: '12H COUNTER + PULSE SELECT', gx: 1, gy: 1, items: ids([H12T, H12U, PSEL]) },
  { id: 'B6', label: 'STOPWATCH COUNTERS', gx: 2, gy: 1, items: ids([SWHT, SWHU, SWMT, SWMU, SWST, SWSU]) },
  { id: 'B7', label: 'CONTROL LOGIC', gx: 0, gy: 2, items: [] },
  { id: 'B8', label: 'CONTROL LOGIC 2', gx: 1, gy: 2, items: [] },
  { id: 'B9', label: 'EXPIRY + BUZZER', gx: 2, gy: 2, items: [] },
  { id: 'B10', label: 'DISPLAY MUX', gx: 0, gy: 3, items: [] },
  { id: 'B11', label: 'DECODERS 74LS47', gx: 1, gy: 3, items: ids(decoders) },
  { id: 'B12', label: 'SEGMENT RESISTORS 330R', gx: 2, gy: 3, items: ids(segRes), dense: true },
  { id: 'B13', label: 'DISPLAYS', gx: 1, gy: 4, items: [...ids(displays), QAP.id, RAPB.id] },
];
const planOf = {}; BOARD_PLAN.forEach(b => b.items.forEach(id => { planOf[id] = b.id; }));
const B = (id) => BOARD_PLAN.find(b => b.id === id);
// B2: buttons with their pull-up and cap, and the 74LS14
for (const p of typeIs('BUTTON')) {
  const node = p.pins[1];
  B('B2').items.push(p.id, ...parts.filter(q => q.type === 'RES' && q.pins[2] === node).map(q => q.id), ...parts.filter(q => q.type === 'CAP_ELEC' && q.pins[1] === node).map(q => q.id));
}
B('B2').items.push(...ids(gateChips.filter(p => p.type === '74LS14')));
// B9: expiry FF, timeout counter, buzzer driver, indicator LEDs
B('B9').items.push(...ids(typeIs('74LS74')), ...ids(typeIs('74LS393')),
  ...parts.filter(p => ['BZB', 'LEDE', 'LEDM'].some(n => Object.values(p.pins).includes(n)) && !planOf[p.id]).map(p => p.id),
  ...ids(typeIs('BUZZER')));
// B10: all 157 display muxes; two LOAD5 muxes go to B8
const muxes = typeIs('74LS157').filter(p => p !== PSEL);
B('B10').items.push(...ids(muxes.filter(p => /^(HR|MODE (HT|HU|MT|MU))/.test(p.label))));
B('B8').items.push(...ids(muxes.filter(p => /^MODE (ST|SU)/.test(p.label))), ...ids(muxes.filter(p => /^LOAD5/.test(p.label))));
// Remaining gate chips fill B5, B7, B8
const remainingGates = gateChips.filter(p => p.type !== '74LS14');
const fillOrder = ['B5', 'B7', 'B8', 'B9'];
for (const p of remainingGates) {
  const tgt = fillOrder.find(bid => B(bid).items.filter(i => byId[i] && PARTS.defs[byId[i].type].render === 'dip').length < 6);
  if (!tgt) throw new Error('no room for ' + p.id);
  B(tgt).items.push(p.id);
}
BOARD_PLAN.forEach(b => b.items.forEach(id => { planOf[id] = b.id; }));
const unplaced = parts.filter(p => !planOf[p.id]);
if (unplaced.length) { console.error('Unplaced parts:', unplaced.map(p => p.id + ' ' + p.type + ' ' + JSON.stringify(p.pins)).join('\n')); process.exit(1); }

// Physical placement: walk columns left→right
const placed = {};          // id -> {board, px, py, rot, props}
const occ = {};             // 'B1.e12' -> 'U1.16' | 'W..'
function occupy(board, px, py, what) {
  const h = G.holeAt(px, py); if (!h) throw new Error(`no hole at ${board} ${px},${py} for ${what}`);
  const r = board + '.' + h; if (occ[r]) throw new Error(`hole ${r} used twice: ${occ[r]} and ${what}`);
  occ[r] = what; return r;
}
const stripUsed = {};       // 'B1:U12' -> net
function claimStrip(board, hole, net, what) {
  const k = board + ':' + G.stripOf(hole);
  if (stripUsed[k] !== undefined && stripUsed[k] !== net) throw new Error(`strip ${k} conflict: ${stripUsed[k]} vs ${net} (${what})`);
  stripUsed[k] = net;
}
function shape(p) {
  const d = PARTS.defs[p.type];
  switch (d.render) {
    case 'dip': case 'dipsw': return { w: d.pins.length / 2, gap: 1, py: 10, rot: 0 };
    case 'seg7': return { w: 5, gap: 2, py: 12, rot: 0 };
    case 'button': return { w: 3, gap: 1, py: 10, rot: 0 };
    case 'resistor': case 'cap_ceramic': case 'cap_elec': case 'led': case 'diode':
      return { w: 1, gap: 1, py: 7, rot: 90, props: { span: 3 } };
    case 'buzzer': return { w: 1, gap: 2, py: 7, rot: 90 };
    case 'spdt': case 'pot': case 'to92': return { w: 3, gap: 1, py: 5, rot: 0 };
    case 'sip': return { w: 9, gap: 1, py: 5, rot: 0 };
  }
  throw new Error('no shape for ' + p.type);
}
for (const b of BOARD_PLAN) {
  let col = 1;   // px of next free column (column number 2)
  for (const id of b.items) {
    const p = byId[id]; const s = shape(p);
    const gap = b.dense && s.w === 1 ? 0 : s.gap;
    // buzzer body is 12 mm: give it room on both sides
    if (p.type === 'BUZZER') col += 2;
    const props = Object.assign({}, p.props, s.props || {});
    const grid = PARTS.pinGrid(p.type, props, col, s.py, s.rot);
    for (const n in grid) {
      const [x, y] = grid[n];
      const r = occupy(b.id, x, y, p.id + '.' + n);
      const net = p.pins[n];
      // strip sharing is only allowed for the same net (e.g. none here); unconnected pins reserve their strip
      claimStrip(b.id, r.split('.')[1], net === null || net === undefined ? '__' + p.id + '.' + n : net, p.id + '.' + n);
    }
    placed[id] = { board: b.id, px: col, py: s.py, rot: s.rot, props };
    col += s.w + gap;
    if (col > 63) throw new Error(`board ${b.id} overflow at ${id} (col ${col})`);
  }
  b.used = col;
}
// Internally-connected button pins (1-2, 3-4) share a node: their second strip must not be reused.
// (claimStrip above already reserved them.)

/* =====================================================================================
 * STAGE 4 — WIRING
 * ===================================================================================== */
const wires = [];
let wn = 0;
const PREF_U = ['a', 'b', 'c', 'd', 'e'], PREF_L = ['j', 'i', 'h', 'g', 'f'];
function freeHoleInStrip(board, hole) {
  const h = G.parseHole(hole);
  const rows = 'abcde'.includes(h.row) ? PREF_U : PREF_L;
  for (const r of rows) { const name = r + h.col; if (!occ[board + '.' + name]) return name; }
  throw new Error('strip full ' + board + '.' + hole);
}
function railHole(board, rail, nearPx) {
  let best = null;
  for (let k = 1; k <= 50; k++) {
    const name = rail + k; if (occ[board + '.' + name]) continue;
    const d = Math.abs(G.railPx(k) - nearPx);
    if (!best || d < best.d) best = { name, d };
  }
  if (!best) throw new Error('rail full ' + board + rail);
  return best.name;
}
const CLOCKY = /^(CLK_SRC|SEC_CLK|MIN_CLK|HOUR_CLK|SW_CLK|OSC\d|N6S|N6M|.*_CY|.*_BO)$/;
const CONTROL = /^(H12.*|UZ12|UNZ12|SET|MODE|M24|RST|RSTN|LOAD|LOADN|START|RUN|RUNA|NZ|ALLZ|EXP|EXPN|EXPCLRN|TIMEOUT|TO_RST|CLRS|SECR|HR_P|MIN_P|.*_MR|PL.*|DET.*|Z.*|ZN\d|PM.*|APB|BZB)$/;
const DATA_COLORS = ['blue', 'orange', 'white', 'purple'];
const SEG_COLORS = { a: 'orange', b: 'white', c: 'blue', d: 'purple', e: 'gray', f: 'brown', g: 'green' };
function colorFor(net) {
  if (net === 'VCC') return 'red'; if (net === 'GND') return 'black';
  if (CLOCKY.test(net)) return 'yellow';
  if (CONTROL.test(net)) return 'green';
  let m = /^[SP]([A-Z]{2})([a-g])$/.exec(net) || /^AP([a-g])$/.exec(net);
  if (m) return SEG_COLORS[m[m.length - 1]];
  m = /(\d)$/.exec(net); if (m) return DATA_COLORS[+m[1] % 4];
  return 'white';
}
function addWire(a, b, color) {
  const id = 'W' + (++wn);
  if (a.hole) { if (occ[a.hole]) throw new Error('wire end on occupied ' + a.hole); occ[a.hole] = id; }
  if (b.hole) { if (occ[b.hole]) throw new Error('wire end on occupied ' + b.hole); occ[b.hole] = id; }
  wires.push({ id, a, b, color });
}
// Collect pin endpoints per net
const endpoints = {};   // net -> [{board, hole, px, py, id}]
const boardIndex = {}; BOARD_PLAN.forEach((b, i) => { boardIndex[b.id] = i; });
for (const p of parts) {
  const pl = placed[p.id]; const grid = PARTS.pinGrid(p.type, pl.props, pl.px, pl.py, pl.rot);
  const seen = new Set();
  for (const n in p.pins) {
    const net = p.pins[n]; if (!net) continue;
    const [x, y] = grid[n];
    // pins internally joined to another pin with the same net (display COM 3/8) still each get wired (harmless)
    const hole = G.holeAt(x, y);
    (endpoints[net] = endpoints[net] || []).push({ board: pl.board, hole, px: x, py: y, pin: p.id + '.' + n });
    seen.add(net);
  }
}
// Supply pins -> nearest rail of the same polarity on the same half
for (const net of ['VCC', 'GND']) {
  for (const e of endpoints[net]) {
    const h = G.parseHole(e.hole);
    let from;
    if (h.rail) continue;                          // (no part pins sit in rails in this layout)
    from = freeHoleInStrip(e.board, e.hole);
    const top = 'abcde'.includes(h.row);
    const rail = net === 'VCC' ? (top ? 'TP' : 'BP') : (top ? 'TN' : 'BN');
    const to = railHole(e.board, rail, h.px);
    addWire({ hole: e.board + '.' + from }, { hole: e.board + '.' + to }, colorFor(net));
  }
}
// Signal nets: chain endpoints ordered by board then column
for (const net in endpoints) {
  if (net === 'VCC' || net === 'GND') continue;
  const eps = endpoints[net].slice().sort((a, b) => (boardIndex[a.board] - boardIndex[b.board]) || (a.px - b.px) || (a.py - b.py));
  // collapse endpoints that are in the same strip (cannot happen by construction, but be safe)
  const uniq = []; const seenStrip = new Set();
  for (const e of eps) { const k = e.board + ':' + G.stripOf(e.hole); if (seenStrip.has(k)) continue; seenStrip.add(k); uniq.push(e); }
  for (let i = 0; i + 1 < uniq.length; i++) {
    const a = uniq[i], b = uniq[i + 1];
    addWire({ hole: a.board + '.' + freeHoleInStrip(a.board, a.hole) }, { hole: b.board + '.' + freeHoleInStrip(b.board, b.hole) }, colorFor(net));
  }
}
// Decoupling capacitor (0.1 µF) across the top rails next to every IC
const decaps = [];
for (const p of parts.filter(p => PARTS.defs[p.type].render === 'dip')) {
  const pl = placed[p.id];
  const n = PARTS.defs[p.type].pins.length / 2;
  for (let dx = 0; dx < n + 4; dx++) {
    const px = pl.px + Math.floor(n / 2) + (dx % 2 ? -1 : 1) * Math.ceil(dx / 2);
    const tp = G.holeAt(px, 0), tn = G.holeAt(px, 1);
    if (!tp || !tn || occ[pl.board + '.' + tp] || occ[pl.board + '.' + tn]) continue;
    const id = nextId('C');
    occ[pl.board + '.' + tp] = id + '.1'; occ[pl.board + '.' + tn] = id + '.2';
    decaps.push({ id, type: 'CAP_CER', board: pl.board, px, py: 0, rot: 90, props: { value: 100e-9, span: 1 }, label: '' });
    break;
  }
}
// Bulk smoothing capacitors (470 µF) across the top rails of the first and last board
for (const bid of ['B1', BOARD_PLAN[BOARD_PLAN.length - 1].id]) {
  for (let k = 50; k >= 1; k--) {
    const px = G.railPx(k), tp = G.holeAt(px, 0), tn = G.holeAt(px, 1);
    if (occ[bid + '.' + tp] || occ[bid + '.' + tn]) continue;
    const id = nextId('C'); occ[bid + '.' + tp] = id + '.1'; occ[bid + '.' + tn] = id + '.2';
    decaps.push({ id, type: 'CAP_ELEC', board: bid, px, py: 0, rot: 90, props: { value: 470e-6, span: 1 } });
    break;
  }
}
// Power distribution: PSU -> B1 rails; on each board + rails joined top/bottom; boards daisy-chained
const PSU = { id: 'PSU1', type: 'PSU5V', x: -95, y: 5, props: { on: true }, label: '5V 2A' };
function railEnd(board, rail, which) {
  const ks = which === 'left' ? [...Array(50).keys()].map(i => i + 1) : [...Array(50).keys()].map(i => 50 - i);
  for (const k of ks) if (!occ[board + '.' + rail + k]) return board + '.' + rail + k;
  throw new Error('rail full');
}
addWire({ part: 'PSU1', pin: 1 }, { hole: railEnd('B1', 'TP', 'left') }, 'red');
addWire({ part: 'PSU1', pin: 2 }, { hole: railEnd('B1', 'TN', 'left') }, 'black');
for (const b of BOARD_PLAN) {
  addWire({ hole: railEnd(b.id, 'TP', 'left') }, { hole: railEnd(b.id, 'BP', 'left') }, 'red');
  addWire({ hole: railEnd(b.id, 'TN', 'left') }, { hole: railEnd(b.id, 'BN', 'left') }, 'black');
}
// chain: B1->B2->B3 (row 0), B1->B4, B4->B5..., i.e. each board connected to the previous one in plan order
for (let i = 1; i < BOARD_PLAN.length; i++) {
  const a = BOARD_PLAN[i - 1].id, b = BOARD_PLAN[i].id;
  const sameRow = BOARD_PLAN[i - 1].gy === BOARD_PLAN[i].gy;
  addWire({ hole: railEnd(a, 'TP', sameRow ? 'right' : 'left') }, { hole: railEnd(b, 'TP', 'left') }, 'red');
  addWire({ hole: railEnd(a, 'TN', sameRow ? 'right' : 'left') }, { hole: railEnd(b, 'TN', 'left') }, 'black');
}

/* =====================================================================================
 * OUTPUT
 * ===================================================================================== */
const SX = G.BOARD_W + 30, SY = G.BOARD_H + 40;
const project = {
  format: 'bbsim-1',
  title: 'Digital Clock (24h/12h) + Countdown Stopwatch — CSE236N',
  boards: BOARD_PLAN.map(b => ({ id: b.id, x: b.gx * SX, y: b.gy * SY, label: b.label })),
  parts: [
    { id: PSU.id, type: PSU.type, x: PSU.x, y: PSU.y, rot: 0, props: PSU.props, label: PSU.label },
    ...parts.map(p => ({ id: p.id, type: p.type, board: placed[p.id].board, px: placed[p.id].px, py: placed[p.id].py, rot: placed[p.id].rot, props: placed[p.id].props, label: p.label })),
    ...decaps.map(c => ({ id: c.id, type: c.type, board: c.board, px: c.px, py: c.py, rot: c.rot, props: c.props, label: '' })),
  ],
  wires,
  labels: [],
  readouts: {
    clock24: ids([HT, HU, MT, MU, ST, SU]), clock12: ids([H12T, H12U]), clock12ZeroIs: 12, ampm: { label: 'PM' },
    countdown: ids([SWHT, SWHU, SWMT, SWMU, SWST, SWSU]), displays: ids(displays),
  },
};
const LABELS = ['CLK_SRC', 'OSC1', 'OSC2', 'SEC_CLK', 'MIN_CLK', 'HOUR_CLK', 'SET', 'MODE', 'M24', 'PM', 'RST', 'SECR', 'HR_P', 'MIN_P',
  'LOAD', 'START', 'RUN', 'SW_CLK', 'ALLZ', 'EXP', 'TIMEOUT', 'N6S', 'N6M', 'DET24', 'H12_MR', 'Z12'];
for (const name of LABELS) {
  const e = endpoints[name]; if (!e) throw new Error('label net missing ' + name);
  project.labels.push({ name, hole: e[0].board + '.' + e[0].hole });
}
// Net map for test/debug: net -> one hole in it
project.netHoles = {};
for (const net in endpoints) project.netHoles[net] = endpoints[net][0].board + '.' + endpoints[net][0].hole;

const out = path.join(ROOT, 'js/circuit/clock_circuit_13boards.js');
fs.writeFileSync(out, `/* AUTO-GENERATED by tools/gen_circuit.js — do not edit by hand.
 * Complete Digital Clock (24h/12h) + Countdown Stopwatch circuit on MB-102 breadboards. */
(function (BB) {
  BB.Circuits = BB.Circuits || {};
  BB.Circuits.digitalClock13 = ${JSON.stringify(project)};
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
`);
// Inventory
const inv = {};
for (const p of project.parts) {
  let key = p.type;
  if (p.type === 'RES') key += ' ' + fmtR(p.props.value);
  if (p.type === 'CAP_CER' || p.type === 'CAP_ELEC') key += ' ' + fmtC(p.props.value);
  if (p.type === 'POT') key += ' ' + fmtR(p.props.value);
  if (p.type === 'SIP9') key += ' ' + fmtR(p.props.value);
  if (p.type === 'LED') key += ' ' + p.props.color;
  inv[key] = (inv[key] || 0) + 1;
}
function fmtR(v) { return v >= 1e3 ? (v / 1e3) + 'k' : v + 'R'; }
function fmtC(v) { return v >= 1e-6 ? Math.round(v * 1e6) + 'uF' : Math.round(v * 1e9) + 'nF'; }
fs.writeFileSync(path.join(ROOT, 'docs/inventory_13boards.json'), JSON.stringify({ boards: BOARD_PLAN.length, wires: wires.length, parts: inv,
  boardUse: BOARD_PLAN.map(b => ({ id: b.id, label: b.label, columnsUsed: b.used, parts: b.items.length })) }, null, 1));
console.log('boards', BOARD_PLAN.length, 'parts', project.parts.length, 'wires', wires.length, 'gates', gates.length, 'gateChips', gateChips.length);
console.log(Object.entries(inv).sort().map(([k, v]) => `${v} x ${k}`).join('\n'));
console.log(BOARD_PLAN.map(b => `${b.id} ${b.label}: cols used ${b.used}`).join('\n'));
