#!/usr/bin/env node
/* Generator — 7-BOARD version of the Digital Clock + Countdown Stopwatch (lead engineer).
 * Produces js/circuit/clock_circuit.js (BB.Circuits.digitalClock) and docs/inventory.json.
 *
 * Key design decision (approved by the user): the clock and the countdown SHARE the same six
 * 74LS192 up/down counters. Clock mode counts UP, stopwatch mode counts DOWN; the TCU->UP and
 * TCD->DOWN cascades are wired permanently (a 74LS192 idles its unused clock HIGH, so the other
 * cascade stays inactive automatically). The countdown start value is set with the same
 * SET HOUR / SET MIN / SEC RESET buttons. The clock does not keep time while in stopwatch mode.
 * (The previous 13-board design with separate counters is kept in tools/gen_circuit_13boards.js.)
 *
 * Stage 1 LOGICAL DESIGN · Stage 2 GATE PACKING · Stage 3 PLACEMENT · Stage 4 WIRING
 * Placement tricks used to fit 7 MB-102 boards (all are normal breadboard practice):
 *  - two-lead parts with one end on +5V/GND go straight from the pin's strip into the power rail
 *    (pull-ups, debounce and timing capacitors, 555 R1, LEDs, buzzer, A/P segment resistors);
 *  - segment resistors sit on the display board, one leg in the display-pin strip;
 *  - 3-pin parts (switches, transistors, trimmer) are stacked in the upper and lower halves.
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
 * ===================================================================================== */
const parts = [], gates = [], byId = {}, cnt = {};
function nextId(prefix) { cnt[prefix] = (cnt[prefix] || 0) + 1; return prefix + cnt[prefix]; }
function part(prefix, type, pins, props, label) {
  const id = nextId(prefix);
  if (!label && props && props.label) label = props.label;
  const p = { id, type, pins: Object.assign({}, pins), props: props || {}, label: label || '' };
  parts.push(p); byId[id] = p; return p;
}
function gate(fn, out, ins, tag) { gates.push({ fn, out, ins, tag }); }
const R = (a, b, ohms, label) => part('R', 'RES', { 1: a, 2: b }, { value: ohms }, label);
const bits = (p) => [p + '0', p + '1', p + '2', p + '3'];

/* ---- 1. Clock source ------------------------------------------------------------- */
const U555A = part('U', 'NE555', { 1: 'GND', 2: 'THR1', 3: 'OSC1', 4: 'VCC', 5: 'CTL1', 6: 'THR1', 7: 'DIS1', 8: 'VCC' }, {}, '1 Hz');
const A_R1 = R('VCC', 'DIS1', 10e3, '10k');
const A_POT = part('POT', 'POT', { 1: 'DIS1', 2: 'THR1', 3: null }, { value: 100e3, pos: 0.68 }, '1Hz TRIM');   // rheostat 68k
const A_C = part('C', 'CAP_ELEC', { 1: 'THR1', 2: 'GND' }, { value: 10e-6 });
const A_CC = part('C', 'CAP_CER', { 1: 'CTL1', 2: 'GND' }, { value: 100e-9 });
const U555B = part('U', 'NE555', { 1: 'GND', 2: 'THR2', 3: 'OSC2', 4: 'VCC', 5: 'CTL2', 6: 'THR2', 7: 'DIS2', 8: 'VCC' }, {}, 'FAST');
const B_R1 = R('VCC', 'DIS2', 1e3, '1k');
const B_R2 = R('DIS2', 'THR2', 68e3, '68k');
const B_C = part('C', 'CAP_CER', { 1: 'THR2', 2: 'GND' }, { value: 100e-9 });
const B_CC = part('C', 'CAP_CER', { 1: 'CTL2', 2: 'GND' }, { value: 100e-9 });
const SW_SPEED = part('SW', 'SPDT', { 1: 'OSC1', 2: 'CLK_SRC', 3: 'OSC2' }, { pos: 0, label: 'SPEED N|F' });
const SW_MODE = part('SW', 'SPDT', { 1: 'GND', 2: 'MODE', 3: 'VCC' }, { pos: 0, label: 'CLK|STOPW' });
const SW_24 = part('SW', 'SPDT', { 1: 'GND', 2: 'M24', 3: 'VCC' }, { pos: 1, label: '12H|24H' });
const SW_SET = part('SW', 'SPDT', { 1: 'GND', 2: 'SET', 3: 'VCC' }, { pos: 0, label: 'RUN|SET' });
const SW_START = part('SW', 'SPDT', { 1: 'GND', 2: 'START', 3: 'VCC' }, { pos: 0, label: 'STOP|START' });
const PWR_R = R('VCC', 'LEDP', 1e3, '1k');
const PWR_LED = part('LED', 'LED', { 1: 'LEDP', 2: 'GND' }, { color: 'green' }, 'PWR');

/* ---- 2. Buttons: 10k pull-up + 10µF to GND + 74LS14 (output HIGH while pressed) ---- */
const BUTTONS = [['NHR', 'HR_P', 'SET HOUR'], ['NMIN', 'MIN_P', 'SET MIN'], ['NSR', 'SECR', 'SEC RESET'],
  ['NBS', 'BSTOP', 'BUZZ STOP'], ['NRS', 'RST', 'RESET']];
const btnGroups = [];
for (const [node, out, label] of BUTTONS) {
  const b = part('BTN', 'BUTTON', { 1: node, 2: node, 3: 'GND', 4: 'GND' }, { pressed: false, label }, label);
  const r = R('VCC', node, 10e3, '10k');
  const c = part('C', 'CAP_ELEC', { 1: node, 2: 'GND' }, { value: 10e-6 });
  btnGroups.push({ b, r, c });
  gate('SINV', out, [node], 'debounce');
}
gate('SINV', 'SETN', ['SET'], 'SET inverted');
gate('NOT', 'MIN_PN', ['MIN_P'], 'buttons idle-high');     // idle HIGH: no false edge when SET switches the mux
gate('NOT', 'HR_PN', ['HR_P']);

/* ---- 3. Six shared up/down counters (74LS192) ---------------------------------------
 * pins: P1=1 Q1=2 Q0=3 DOWN=4 UP=5 Q2=6 Q3=7 GND=8 P3=9 P2=10 PL=11 TCU=12 TCD=13 MR=14 P0=15 VCC=16 */
function ctr192(label, o) {
  const p = o.p || ['GND', 'GND', 'GND', 'GND'];
  return part('U', '74LS192', { 15: p[0], 1: p[1], 10: p[2], 9: p[3], 3: o.q + '0', 2: o.q + '1', 6: o.q + '2', 7: o.q + '3',
    4: o.down || 'VCC', 5: o.up || 'VCC', 11: o.pl || 'VCC', 14: o.mr || 'GND', 12: o.tcu || null, 13: o.tcd || null, 8: 'GND', 16: 'VCC' }, {}, label);
}
const FIVE = ['VCC', 'GND', 'VCC', 'GND'];        // tens digits reload 5 (0101) on borrow 0 -> 9
const SU = ctr192('SEC UNITS', { q: 'SU', up: 'SU_UPIN', down: 'SU_DNIN', mr: 'CLRS', tcu: 'SU_CY', tcd: 'SU_BO' });
const ST = ctr192('SEC TENS', { q: 'ST', up: 'SU_CY', down: 'SU_BO', mr: 'ST_MR', pl: 'PL_ST', p: FIVE, tcd: 'ST_BO' });
const MU = ctr192('MIN UNITS', { q: 'MU', up: 'MIN_CLK', down: 'ST_BO', mr: 'RST', tcu: 'MU_CY', tcd: 'MU_BO' });
const MT = ctr192('MIN TENS', { q: 'MT', up: 'MU_CY', down: 'MU_BO', mr: 'MT_MR', pl: 'PL_MT', p: FIVE, tcd: 'MT_BO' });
const HU = ctr192('HOUR UNITS', { q: 'HU', up: 'HOUR_CLK', down: 'MT_BO', mr: 'H_MR', tcu: 'HU_CY', tcd: 'HU_BO' });
const HT = ctr192('HOUR TENS', { q: 'HT', up: 'HU_CY', down: 'HU_BO', mr: 'H_MR' });
// First stage: clock mode -> UP gets the seconds clock, DOWN idles HIGH; stopwatch -> UP idles HIGH, DOWN gets the gated clock
gate('OR', 'SU_UPIN', ['SEC_CLK', 'MODE'], 'up/down steering');
gate('NAND', 'SU_DNIN', ['RUN', 'CLK_SRC']);                    // HIGH when not running; counts on falling CLK_SRC
// Clock (count-up) rules: mod-6 tens via async clear, carry = rising edge of the NAND when the clear completes
// gated with clock mode: counting DOWN 4 -> 3 (0100 -> 0011) can pass through 0110 for a few ns,
// which must not clear the digit or produce a false carry in stopwatch mode (hazard found in simulation)
gate('NAND', 'MODEN', ['MODE', 'MODE'], 'mode inverted');
gate('NAND3', 'N6S', ['ST1', 'ST2', 'MODEN'], 'tens = 6 (clock)'); gate('NOT', 'DET6S', ['N6S']);
gate('OR', 'CLRS', ['RST', 'SECR'], 'seconds clear'); gate('OR', 'ST_MR', ['DET6S', 'CLRS']);
gate('NAND3', 'N6M', ['MT1', 'MT2', 'MODEN']); gate('NOT', 'DET6M', ['N6M']); gate('OR', 'MT_MR', ['DET6M', 'RST']);
gate('AND', 'DET24', ['HT1', 'HU2'], 'hours = 24'); gate('OR', 'H_MR', ['DET24', 'RST']);
// Countdown (count-down) rule: tens digit reaching 9 is re-loaded with 5 (P inputs hard-wired 0101)
gate('NAND', 'PL_ST', ['ST0', 'ST3'], 'sec tens = 9'); gate('NAND', 'PL_MT', ['MT0', 'MT3'], 'min tens = 9');
// Normal / manual pulse select (74LS157, S = SET)
const PSEL = part('U', '74LS157', { 1: 'SET', 15: 'GND', 8: 'GND', 16: 'VCC',
  2: 'CLK_SRC', 3: 'VCC', 4: 'SEC_CLK', 5: 'N6S', 6: 'MIN_PN', 7: 'MIN_CLK', 11: 'N6M', 10: 'HR_PN', 9: 'HOUR_CLK',
  14: 'GND', 13: 'GND', 12: null }, {}, 'PULSE SEL');
// AM/PM: PM = hour >= 12
gate('OR', 'PMA', ['HU1', 'HU2'], 'AM/PM'); gate('OR', 'PMB', ['PMA', 'HU3']); gate('AND', 'PMC', ['HT0', 'PMB']); gate('OR', 'PM', ['HT1', 'PMC']);

/* ---- 4. 12-hour counter: mod-12, cleared at 12 and on RESET, 00 is displayed as 12 ---- */
const H12U = ctr192('12H UNITS', { q: 'H12U', up: 'HOUR_CLK', mr: 'H12_MR', tcu: 'H12U_CY' });
const H12T = ctr192('12H TENS', { q: 'H12T', up: 'H12U_CY', mr: 'H12_MR' });
gate('AND', 'DET12', ['H12T0', 'H12U1'], '12h = 12'); gate('OR', 'H12_MR', ['DET12', 'RST']);
gate('NOR4S', 'UZ12', ['VCC', ...bits('H12U')], '12h = 00'); gate('NOT', 'UNZ12', ['UZ12']); gate('NOR', 'Z12', ['H12T0', 'UNZ12']);
gate('OR', 'H12D_T0', ['H12T0', 'Z12'], 'show 00 as 12'); gate('OR', 'H12D_U1', ['H12U1', 'Z12']);
// hours shown from the 24h counter in 24h mode AND in stopwatch mode
gate('OR', 'SHOW24', ['M24', 'MODE'], 'hour display select');
function mux157(label, s, a, b, y) {
  return part('U', '74LS157', { 1: s, 15: 'GND', 8: 'GND', 16: 'VCC',
    2: a[0], 3: b[0], 4: y[0], 5: a[1], 6: b[1], 7: y[1], 11: a[2], 10: b[2], 9: y[2], 14: a[3], 13: b[3], 12: y[3] }, {}, label);
}
const HMU = mux157('HR U 12/24', 'SHOW24', ['H12U0', 'H12D_U1', 'H12U2', 'H12U3'], bits('HU'), bits('HDU'));
const HMT = mux157('HR T 12/24', 'SHOW24', ['H12D_T0', 'H12T1', 'H12T2', 'H12T3'], bits('HT'), bits('HDT'));

/* ---- 5. Countdown control, expiry latch, buzzer ------------------------------------- */
for (const d of ['SU', 'ST', 'MU', 'MT', 'HU', 'HT']) gate('NOR4S', 'Z' + d, ['VCC', ...bits(d)], 'zero detect');
gate('NAND4', 'ZN1', ['ZSU', 'ZST', 'ZMU', 'ZMT'], 'zero detect'); gate('NAND4', 'ZN2', ['ZHU', 'ZHT', 'VCC', 'VCC']);
gate('NOR', 'ALLZ', ['ZN1', 'ZN2'], 'all zero'); gate('NOT', 'NZ', ['ALLZ']);
gate('AND', 'RP1', ['MODE', 'START'], 'run enable'); gate('AND', 'RUNPRE', ['RP1', 'SETN']); gate('AND', 'RUN', ['RUNPRE', 'NZ']);
const U74 = part('U', '74LS74', { 1: 'EXPCLRN', 2: 'RUNPRE', 3: 'ALLZ', 4: 'VCC', 5: 'EXP', 6: 'EXPN', 7: 'GND',
  8: null, 9: null, 10: 'VCC', 11: 'GND', 12: 'GND', 13: 'VCC', 14: 'VCC' }, {}, 'EXPIRED');
gate('OR', 'TO_RST', ['TIMEOUT', 'RST'], 'buzzer clear'); gate('NOR', 'EXPCLRN', ['BSTOP', 'TO_RST']);
const U393 = part('U', '74LS393', { 1: 'CLK_SRC', 2: 'EXPN', 3: null, 4: null, 5: null, 6: 'TIMEOUT', 7: 'GND',
  8: null, 9: null, 10: null, 11: null, 12: 'VCC', 13: 'GND', 14: 'VCC' }, {}, 'BUZZ TIMER');
const BZ_R = R('EXP', 'BZB', 1e3, '1k');
const QBZ = part('Q', 'NPN', { 1: 'BZN', 2: 'BZB', 3: 'GND' }, {}, 'BUZ DRV');
const BZ = part('BZ', 'BUZZER', { 1: 'VCC', 2: 'BZN' }, {}, 'BUZZER');
const EXP_R = R('EXP', 'LEDE', 1e3, '1k'); const EXP_LED = part('LED', 'LED', { 1: 'LEDE', 2: 'GND' }, { color: 'red' }, 'EXPIRED');
const MOD_R = R('MODE', 'LEDM', 1e3, '1k'); const MOD_LED = part('LED', 'LED', { 1: 'LEDM', 2: 'GND' }, { color: 'yellow' }, 'STOPW');
const QAP = part('Q', 'PNP', { 1: 'APCOM', 2: 'APB', 3: 'VCC' }, {}, 'A/P SW');
const AP_R = R('SHOW24', 'APB', 1e3, '1k');

/* ---- 6. Decoders, displays, segment resistors ---------------------------------------- */
const DIGITS = [['HT', 'HDT'], ['HU', 'HDU'], ['MT', 'MT'], ['MU', 'MU'], ['ST', 'ST'], ['SU', 'SU']];
const SEGS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const DEC_SEG = { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 };
const DISP_SEG = { a: 7, b: 6, c: 4, d: 2, e: 1, f: 9, g: 10 };
const decoders = [], displays = [], segR = {};
for (const [d, src] of DIGITS) {
  const pins = { 7: src + '0', 1: src + '1', 2: src + '2', 6: src + '3', 3: 'VCC', 5: 'VCC', 4: null, 8: 'GND', 16: 'VCC' };
  for (const s of SEGS) pins[DEC_SEG[s]] = 'S' + d + s;
  decoders.push(part('U', '74LS47', pins, {}, 'DEC ' + d));
}
for (const [d] of DIGITS) {
  const pins = { 3: 'VCC', 8: 'VCC', 5: null };
  for (const s of SEGS) pins[DISP_SEG[s]] = 'P' + d + s;
  const ds = part('DS', 'SEG7_CA', pins, { color: 'red' }, d);
  displays.push(ds);
  segR[ds.id] = {};
  for (const s of SEGS) segR[ds.id][s] = R('S' + d + s, 'P' + d + s, 330, '330');
}
const apPins = { 3: 'APCOM', 8: 'APCOM', 2: null, 5: null };
for (const s of ['a', 'b', 'c', 'e', 'f', 'g']) apPins[DISP_SEG[s]] = 'AP' + s;
const DSAP = part('DS', 'SEG7_CA', apPins, { color: 'red' }, 'A/P');
displays.push(DSAP);
segR[DSAP.id] = {};
for (const s of ['a', 'b', 'e', 'f', 'g']) segR[DSAP.id][s] = R('AP' + s, 'GND', 330, '330');
segR[DSAP.id].c = R('PM', 'APc', 330, '330');

/* =====================================================================================
 * STAGE 2 — GATE PACKING
 * ===================================================================================== */
const FN_CHIP = { NAND: '74LS00', AND: '74LS08', OR: '74LS32', NOR: '74LS02', NOT: '74LS04', SINV: '74LS14', NAND3: '74LS10', NAND4: '74LS20', NOR4S: '74LS25' };
const gateChips = [];
for (const chipType of ['74LS14', '74LS00', '74LS04', '74LS08', '74LS32', '74LS02', '74LS10', '74LS20', '74LS25']) {
  const mine = gates.filter(g => FN_CHIP[g.fn] === chipType);
  const slots = PARTS.defs[chipType].gates;
  for (let i = 0; i < mine.length; i += slots.length) {
    const group = mine.slice(i, i + slots.length);
    const pins = {};
    for (const pn of PARTS.defs[chipType].pins) pins[pn.n] = pn.dir === 'pwr' ? 'VCC' : pn.dir === 'gnd' ? 'GND' : null;
    slots.forEach((slot, k) => {
      const g = group[k];
      if (!g) { for (const n of slot.ins) pins[n] = 'GND'; return; }
      if (slot.ins.length !== g.ins.length) throw new Error('arity ' + g.fn);
      slot.ins.forEach((n, j) => { pins[n] = g.ins[j]; }); pins[slot.out] = g.out;
    });
    const tag = (group.map(g => g.tag).filter(Boolean)[0] || '').toUpperCase().slice(0, 14);
    gateChips.push(part('U', chipType, pins, {}, tag));
  }
}

/* sanity checks on the logical netlist */
(function checkNets() {
  const drivers = {}, readers = {}, problems = [];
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
  for (const net in readers) if (!drivers[net]) problems.push('undriven net ' + net + ' read by ' + readers[net].join(','));
  for (const net in drivers) { const o = drivers[net].filter(x => !x.endsWith('(pas)')); if (o.length > 1) problems.push('multiple outputs on ' + net + ': ' + o.join(',')); }
  for (const net in drivers) if (!readers[net] && drivers[net].length === 1 && !drivers[net][0].endsWith('(pas)')) problems.push('output not used: ' + net);
  for (const p of parts) if (['DIPSW4', 'SIP9', 'BUTTON'].includes(p.type)) for (const n in p.pins) {
    const net = p.pins[n]; if (!net || net === 'VCC' || net === 'GND') continue;
    const o = (drivers[net] || []).filter(x => !x.endsWith('(pas)'));
    if (o.length) problems.push(`switch ${p.id}.${n} on output net ${net}`);
  }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
})();

/* =====================================================================================
 * STAGE 3 — PLACEMENT
 * ===================================================================================== */
const placed = {};                 // id -> {board, px, py, rot, props}
const occ = {};                    // 'B1.e12' -> what
const stripNet = {};               // 'B1:U12' -> net
const isRailCol = (px) => !!G.holeAt(px, 0);
function put(p, board, px, py, rot, extraProps) {
  const props = Object.assign({}, p.props, extraProps || {});
  const grid = PARTS.pinGrid(p.type, props, px, py, rot);
  for (const n in grid) {
    const [x, y] = grid[n]; const h = G.holeAt(x, y);
    if (!h) throw new Error(`${p.id}.${n}: no hole at ${board} (${x},${y})`);
    const ref = board + '.' + h;
    if (occ[ref]) throw new Error(`${p.id}.${n}: hole ${ref} already used by ${occ[ref]}`);
    occ[ref] = p.id + '.' + n;
    const net = p.pins[n];
    if (!G.parseHole(h).rail) {
      const k = board + ':' + G.stripOf(h);
      const v = net ? net : '__' + p.id + '.' + n;
      if (stripNet[k] !== undefined && stripNet[k] !== v) throw new Error(`strip ${k}: ${stripNet[k]} vs ${v} (${p.id}.${n})`);
      stripNet[k] = v;
    } else if (net !== 'VCC' && net !== 'GND') throw new Error(`${p.id}.${n} net ${net} placed in rail ${ref}`);
    else if ((net === 'VCC') !== (G.RAIL_INFO[G.parseHole(h).row].polarity === '+')) throw new Error(`${p.id}.${n} ${net} in wrong rail ${ref}`);
  }
  placed[p.id] = { board, px, py, rot, props };
}
/** Place a 2-lead part vertically from the strip at column px (upper or lower half) straight into the rail
 *  of the right polarity. The rail-side pin is whichever pin is on VCC/GND. */
function railTie(p, board, px, upper) {
  const railPin = (p.pins[1] === 'VCC' || p.pins[1] === 'GND') ? 1 : 2;
  const net = p.pins[railPin];
  const rail = net === 'VCC' ? (upper ? 'TP' : 'BP') : (upper ? 'TN' : 'BN');
  const r = G.ROW_PY[rail], s = upper ? G.ROW_PY.a : G.ROW_PY.j;
  if (!isRailCol(px)) throw new Error(`${p.id}: column ${px + 1} has no rail hole`);
  const span = Math.abs(r - s);
  const fixedSpan = p.type === 'BUZZER' ? 3 : null;
  if (fixedSpan && fixedSpan !== span) throw new Error('buzzer span');
  const extra = fixedSpan ? {} : { span };
  // pin1 position / rotation
  if (railPin === 2) put(p, board, px, s, r > s ? 90 : 270, extra);
  else put(p, board, px, r, s > r ? 90 : 270, extra);
}
function pinXY(p, n) { const pl = placed[p.id]; return PARTS.pinGrid(p.type, pl.props, pl.px, pl.py, pl.rot)[n]; }

/* Board item builders: each returns {w, place(board, col)} and optional rail-column constraint. */
const W = (p) => PARTS.defs[p.type].pins.length / 2;
const dipItem = (p, after) => ({ id: p.id, w: W(p), dip: true, ok: () => true, place(b, c) { put(p, b, c, 10, 0); if (after) after(b, c); } });
const items = {};
// 555 A: R1 (DIS col), C timing (THR col), C ctrl (CTRL col) into the top rails. Pot stacked separately.
items.u555A = { id: U555A.id, w: 4, dip: true, ok: (c) => [1, 2, 3].every(d => isRailCol(c + d)),
  place(b, c) { put(U555A, b, c, 10, 0); railTie(A_R1, b, c + 1, true); railTie(A_C, b, c + 2, true); railTie(A_CC, b, c + 3, true); } };
items.u555B = { id: U555B.id, w: 4, dip: true, ok: (c) => [1, 2, 3].every(d => isRailCol(c + d)),
  place(b, c) { put(U555B, b, c, 10, 0); railTie(B_R1, b, c + 1, true); railTie(B_C, b, c + 2, true); railTie(B_CC, b, c + 3, true);
    put(B_R2, b, c + 1, G.ROW_PY.b, 0, { span: 1 }); } };                   // 68k hairpin DIS(7)->THR(6), adjacent strips
// Buttons: pull-up into + rail from pin-1 strip, capacitor into - rail from pin-2 strip (same node, internally joined)
const btnItem = (g) => ({ id: g.b.id, w: 3, ok: (c) => isRailCol(c) && isRailCol(c + 2),
  place(b, c) { put(g.b, b, c, 10, 0); railTie(g.r, b, c, false); railTie(g.c, b, c + 2, false); } });
// LED with series resistor: R bridges the channel (top = signal, bottom = anode), LED into the lower - rail
const ledItem = (r, led) => ({ id: led.id, w: 1, ok: (c) => isRailCol(c),
  place(b, c) { put(r, b, c, G.ROW_PY.e, 90, { span: 3 }); railTie(led, b, c, false); } });
const bridgeItem = (r) => ({ id: r.id, w: 1, ok: () => true, place(b, c) { put(r, b, c, G.ROW_PY.e, 90, { span: 3 }); } });
const buzzerItem = { id: BZ.id, w: 1, gapBefore: 2, gapAfter: 2, ok: (c) => isRailCol(c), place(b, c) { railTie(BZ, b, c, true); } };
// 3-pin parts stacked: first one in the upper half (row c), the next one under it in the lower half (row h)
function threePair(a, bpart) {
  return { id: a.id, w: 3, ok: () => true, place(b, c) { put(a, b, c, G.ROW_PY.c, 0); if (bpart) put(bpart, b, c, G.ROW_PY.h, 0); } };
}

// Board plan (7 boards). Gate chips are distributed afterwards.
const PLAN = [
  { id: 'B1', label: 'CLOCK SOURCE + SWITCHES', gx: 0, gy: 0, items: [items.u555A, threePair(A_POT, SW_SPEED), items.u555B,
    threePair(SW_MODE, SW_24), threePair(SW_SET, SW_START), ledItem(PWR_R, PWR_LED)] },
  { id: 'B2', label: 'BUTTONS + BUZZER', gx: 1, gy: 0, items: [...btnGroups.map(btnItem), dipItem(U74), dipItem(U393),
    threePair(QBZ), bridgeItem(BZ_R), buzzerItem, ledItem(EXP_R, EXP_LED), ledItem(MOD_R, MOD_LED)] },
  { id: 'B3', label: 'UP/DOWN COUNTERS', gx: 2, gy: 0, items: [HT, HU, MT, MU, ST, SU].map(p => dipItem(p)) },
  { id: 'B4', label: '12H COUNTER + HOUR MUX', gx: 0, gy: 1, items: [H12T, H12U, HMT, HMU, PSEL].map(p => dipItem(p)) },
  { id: 'B5', label: 'DECODERS 74LS47', gx: 1, gy: 1, items: decoders.map(p => dipItem(p)) },
  { id: 'B6', label: 'CONTROL LOGIC + A/P DRIVER', gx: 2, gy: 1, items: [threePair(QAP), bridgeItem(AP_R)] },
  { id: 'B7', label: 'DISPLAYS + SEGMENT RESISTORS', gx: 1, gy: 2, display: true, items: [] },
];
const gateFill = ['B6', 'B3', 'B5', 'B4', 'B1', 'B2'];
function fitsWithGap(b, gap) {          // dry run of layoutBoard (column constraints included)
  let col = 1;
  for (const it of b.items) { col += it.gapBefore || 0; let c = col; while (!it.ok(c) && c < 63) c++; if (c + it.w > 62) return false; col = c + it.w + (it.gapAfter || 0) + gap; }
  return true;
}
for (const p of gateChips.filter(p => p.type !== '74LS14')) {
  const it = dipItem(p);
  const tryOn = (id, gap) => { const b = PLAN.find(x => x.id === id); b.items.push(it); if (fitsWithGap(b, gap)) return true; b.items.pop(); return false; };
  if (!gateFill.some(id => tryOn(id, 1)) && !gateFill.some(id => tryOn(id, 0))) throw new Error('no room for gate chip ' + p.id);
}
PLAN[1].items.splice(5, 0, dipItem(gateChips.find(p => p.type === '74LS14')));

function layoutBoard(b) {
  // try gap 1 between items; fall back to gap 0 if the board is too full
  for (const gap of [2, 1, 0]) {
    let col = 1, ok = true;
    const trial = [];
    for (const it of b.items) {
      col += it.gapBefore || 0;
      let c = col; while (!it.ok(c) && c < 63) c++;
      if (c + it.w > 62) { ok = false; if (process.env.DBG) console.log('overflow', b.id, 'gap', gap, it.id, c); break; }
      trial.push([it, c]); col = c + it.w + (it.gapAfter || 0) + gap;
    }
    if (ok) { for (const [it, c] of trial) it.place(b.id, c); b.used = col; b.gap = gap; return; }
  }
  throw new Error('board ' + b.id + ' overflows');
}
for (const b of PLAN) if (!b.display) layoutBoard(b);

/* Display board: 6 digit blocks of 9 columns [2 free][display][2 free] + A/P block [display][1 free].
 * Upper segments g,f,a,b and lower e,d,c get a 330R from their display strip to a free strip
 * (span 1-3, rows a/b and j/i); the decoder wire lands in that free strip. */
(function displayBoard() {
  const b = 'B7';
  let b0 = 1;
  const DX = { g: 0, f: 1, a: 3, b: 4, e: 0, d: 1, c: 3 };          // display column offset of each segment pin
  const PLANR = { g: [-1, 'a'], f: [-3, 'b'], a: [2, 'a'], b: [2, 'b'], e: [-1, 'j'], d: [-3, 'i'], c: [2, 'j'] };   // [free col rel. to pin, row]
  for (let i = 0; i < 6; i++) {
    const ds = displays[i]; const dc = b0 + 2;
    put(ds, b, dc, G.ROW_PY.h, 0);
    for (const s of SEGS) {
      const r = segR[ds.id][s]; const pc = dc + DX[s]; const [rel, row] = PLANR[s]; const fc = pc + rel;
      // resistor pins: pin1 at the left end. Net order: 'S..' = decoder side (free strip), 'P..' = display strip.
      const left = Math.min(pc, fc), span = Math.abs(fc - pc);
      const decNet = r.pins[1], dispNet = r.pins[2];
      r.pins = left === fc ? { 1: decNet, 2: dispNet } : { 1: dispNet, 2: decNet };
      put(r, b, left, G.ROW_PY[row], 0, { span });
    }
    b0 += 9;
  }
  // A/P display: a,b,f,g into the top - rail, e into the bottom - rail, c through 330R to a free strip (PM wire)
  let c = b0; while (![0, 1, 3, 4].every(d => isRailCol(c + d))) c++;
  put(DSAP, b, c, G.ROW_PY.h, 0);
  for (const s of ['a', 'b', 'f', 'g']) railTie(segR[DSAP.id][s], b, c + DX[s], true);
  railTie(segR[DSAP.id].e, b, c + DX.e, false);
  const rc = segR[DSAP.id].c; rc.pins = { 1: 'APc', 2: 'PM' };
  put(rc, b, c + 3, G.ROW_PY.j, 0, { span: 2 });
  PLAN[6].used = c + 6;
})();
const unplaced = parts.filter(p => !placed[p.id]);
if (unplaced.length) { console.error('Unplaced:', unplaced.map(p => p.id + ' ' + p.type).join(', ')); process.exit(1); }

/* =====================================================================================
 * STAGE 4 — WIRING
 * ===================================================================================== */
const wires = []; let wn = 0;
// strips joined inside a part (button pins 1-2 / 3-4, display COM 3-8) count as one group
const stripGroup = {};
const sk = (board, hole) => board + ':' + G.stripOf(hole);
function joinStrips(a, b) { const ga = stripGroup[a] || a, gb = stripGroup[b] || b; for (const k in stripGroup) if (stripGroup[k] === gb) stripGroup[k] = ga; stripGroup[a] = ga; stripGroup[b] = ga; }
const holeOfPin = (p, n) => { const [x, y] = pinXY(p, n); return G.holeAt(x, y); };
for (const p of parts) {
  const pl = placed[p.id];
  const pairs = p.type === 'BUTTON' ? [[1, 2], [3, 4]] : p.type === 'SEG7_CA' ? [[3, 8]] : [];
  for (const [a, b] of pairs) joinStrips(sk(pl.board, holeOfPin(p, a)), sk(pl.board, holeOfPin(p, b)));
}
const grp = (board, hole) => stripGroup[sk(board, hole)] || sk(board, hole);
const PREF_U = ['a', 'b', 'c', 'd', 'e'], PREF_L = ['j', 'i', 'h', 'g', 'f'];
function freeHole(board, hole) {
  const h = G.parseHole(hole); const rows = 'abcde'.includes(h.row) ? PREF_U : PREF_L;
  for (const r of rows) if (!occ[board + '.' + r + h.col]) return r + h.col;
  throw new Error('strip full ' + board + '.' + hole);
}
function railHole(board, rail, nearPx) {
  let best = null;
  for (let k = 1; k <= 50; k++) { const n = rail + k; if (occ[board + '.' + n]) continue; const d = Math.abs(G.railPx(k) - nearPx); if (!best || d < best.d) best = { n, d }; }
  if (!best) throw new Error('rail full ' + board + rail); return best.n;
}
const CLOCKY = /^(CLK_SRC|SEC_CLK|MIN_CLK|HOUR_CLK|SU_UPIN|SU_DNIN|OSC\d|N6S|N6M|.*_CY|.*_BO)$/;
const CONTROL = /^(MODEN|H12.*|UZ12|UNZ12|Z12|SET|SETN|MODE|M24|SHOW24|RST|BSTOP|START|RUN|RUNPRE|RP1|NZ|ALLZ|EXP|EXPN|EXPCLRN|TIMEOUT|TO_RST|CLRS|SECR|HR_P|MIN_P|HR_PN|MIN_PN|.*_MR|PL_.*|DET.*|Z[SMH][UT]|ZN\d|PM.*|APB|APCOM|BZB|BZN|LED.)$/;
const DATA_COLORS = ['blue', 'orange', 'white', 'purple'];
const SEG_COLORS = { a: 'orange', b: 'white', c: 'blue', d: 'purple', e: 'gray', f: 'brown', g: 'green' };
function colorFor(net) {
  if (net === 'VCC') return 'red'; if (net === 'GND') return 'black';
  if (CLOCKY.test(net)) return 'yellow'; if (CONTROL.test(net)) return 'green';
  let m = /^[SP]([A-Z]{2})([a-g])$/.exec(net) || /^AP([a-g])$/.exec(net); if (m) return SEG_COLORS[m[m.length - 1]];
  m = /(\d)$/.exec(net); if (m) return DATA_COLORS[+m[1] % 4];
  return 'white';
}
function addWire(a, b, color) {
  const id = 'W' + (++wn);
  for (const e of [a, b]) if (e.hole) { if (occ[e.hole]) throw new Error('wire end on used hole ' + e.hole); occ[e.hole] = id; }
  wires.push({ id, a, b, color });
}
const BI = {}; PLAN.forEach((b, i) => { BI[b.id] = i; });
const endpoints = {};
for (const p of parts) {
  const pl = placed[p.id];
  for (const n in p.pins) {
    const net = p.pins[n]; if (!net) continue;
    const hole = holeOfPin(p, n);
    (endpoints[net] = endpoints[net] || []).push({ board: pl.board, hole, px: pinXY(p, n)[0], pin: p.id + '.' + n });
  }
}
// supply pins: one rail wire per strip group (pins already in a rail need nothing)
for (const net of ['VCC', 'GND']) {
  const done = new Set();
  for (const e of endpoints[net]) {
    const h = G.parseHole(e.hole); if (h.rail) continue;
    const g = grp(e.board, e.hole); if (done.has(g)) continue; done.add(g);
    const top = 'abcde'.includes(h.row);
    const rail = net === 'VCC' ? (top ? 'TP' : 'BP') : (top ? 'TN' : 'BN');
    addWire({ hole: e.board + '.' + freeHole(e.board, e.hole) }, { hole: e.board + '.' + railHole(e.board, rail, h.px) }, colorFor(net));
  }
}
// signal nets: chain strip groups ordered by board then column
for (const net in endpoints) {
  if (net === 'VCC' || net === 'GND') continue;
  const eps = endpoints[net].slice().sort((a, b) => (BI[a.board] - BI[b.board]) || (a.px - b.px));
  const uniq = [], seen = new Set();
  for (const e of eps) { const g = grp(e.board, e.hole); if (seen.has(g)) continue; seen.add(g); uniq.push(e); }
  for (let i = 0; i + 1 < uniq.length; i++) {
    const a = uniq[i], b = uniq[i + 1];
    addWire({ hole: a.board + '.' + freeHole(a.board, a.hole) }, { hole: b.board + '.' + freeHole(b.board, b.hole) }, colorFor(net));
  }
}
// decoupling 0.1 µF across the top rails next to every IC, bulk 470 µF on B1 and B7
const extra = [];
function railCap(board, nearPx, value, type) {
  for (let d = 0; d < 40; d++) for (const px of [nearPx + d, nearPx - d]) {
    const tp = G.holeAt(px, 0), tn = G.holeAt(px, 1);
    if (!tp || !tn || occ[board + '.' + tp] || occ[board + '.' + tn]) continue;
    const id = nextId('C'); occ[board + '.' + tp] = id + '.1'; occ[board + '.' + tn] = id + '.2';
    extra.push({ id, type, board, px, py: 0, rot: 90, props: { value, span: 1 }, label: '' }); return;
  }
  throw new Error('no room for rail cap on ' + board);
}
for (const p of parts.filter(p => PARTS.defs[p.type].render === 'dip')) { const pl = placed[p.id]; railCap(pl.board, pl.px + Math.floor(W(p) / 2), 100e-9, 'CAP_CER'); }
railCap('B1', 58, 470e-6, 'CAP_ELEC'); railCap('B7', 58, 470e-6, 'CAP_ELEC');
// power distribution
function railEnd(board, rail, which) {
  const ks = [...Array(50).keys()].map(i => which === 'left' ? i + 1 : 50 - i);
  for (const k of ks) if (!occ[board + '.' + rail + k]) return board + '.' + rail + k;
  throw new Error('rail full ' + board + rail);
}
addWire({ part: 'PSU1', pin: 1 }, { hole: railEnd('B1', 'TP', 'left') }, 'red');
addWire({ part: 'PSU1', pin: 2 }, { hole: railEnd('B1', 'TN', 'left') }, 'black');
for (const b of PLAN) {
  addWire({ hole: railEnd(b.id, 'TP', 'left') }, { hole: railEnd(b.id, 'BP', 'left') }, 'red');
  addWire({ hole: railEnd(b.id, 'TN', 'left') }, { hole: railEnd(b.id, 'BN', 'left') }, 'black');
}
for (let i = 1; i < PLAN.length; i++) {
  const a = PLAN[i - 1], b = PLAN[i]; const same = a.gy === b.gy;
  addWire({ hole: railEnd(a.id, 'TP', same ? 'right' : 'left') }, { hole: railEnd(b.id, 'TP', 'left') }, 'red');
  addWire({ hole: railEnd(a.id, 'TN', same ? 'right' : 'left') }, { hole: railEnd(b.id, 'TN', 'left') }, 'black');
}

/* =====================================================================================
 * OUTPUT
 * ===================================================================================== */
const SX = G.BOARD_W + 30, SY = G.BOARD_H + 45;
const ids = (a) => a.map(p => p.id);
const project = {
  format: 'bbsim-1',
  title: 'Digital Clock (24h/12h) + Countdown Stopwatch — CSE236N (7 boards)',
  boards: PLAN.map(b => ({ id: b.id, x: b.gx * SX, y: b.gy * SY, label: b.label })),
  parts: [
    { id: 'PSU1', type: 'PSU5V', x: -95, y: 5, rot: 0, props: { on: true }, label: '5V 2A' },
    ...parts.map(p => ({ id: p.id, type: p.type, board: placed[p.id].board, px: placed[p.id].px, py: placed[p.id].py, rot: placed[p.id].rot, props: placed[p.id].props, label: p.label })),
    ...extra.map(c => ({ id: c.id, type: c.type, board: c.board, px: c.px, py: c.py, rot: c.rot, props: c.props, label: '' })),
  ],
  wires, labels: [],
  readouts: {
    clock24: ids([HT, HU, MT, MU, ST, SU]), clock12: ids([H12T, H12U]), clock12ZeroIs: 12, ampm: { label: 'PM' },
    countdown: ids([HT, HU, MT, MU, ST, SU]), shared: { label: 'MODE' }, displays: ids(displays),
  },
};
for (const name of ['CLK_SRC', 'OSC1', 'OSC2', 'SEC_CLK', 'MIN_CLK', 'HOUR_CLK', 'SU_UPIN', 'SU_DNIN', 'SET', 'MODE', 'M24', 'SHOW24', 'PM',
  'RST', 'SECR', 'HR_P', 'MIN_P', 'BSTOP', 'START', 'RUN', 'ALLZ', 'EXP', 'TIMEOUT', 'N6S', 'N6M', 'DET24', 'H12_MR', 'Z12']) {
  const e = endpoints[name]; if (!e) throw new Error('label net missing ' + name);
  project.labels.push({ name, hole: e[0].board + '.' + e[0].hole });
}
project.netHoles = {};
for (const net in endpoints) project.netHoles[net] = endpoints[net][0].board + '.' + endpoints[net][0].hole;
fs.writeFileSync(path.join(ROOT, 'js/circuit/clock_circuit.js'), `/* AUTO-GENERATED by tools/gen_circuit.js — do not edit by hand.
 * Digital Clock (24h/12h) + Countdown Stopwatch on 7 MB-102 breadboards (shared up/down counters). */
(function (BB) {
  BB.Circuits = BB.Circuits || {};
  BB.Circuits.digitalClock = ${JSON.stringify(project)};
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
`);
const inv = {};
const fmtR = (v) => v >= 1e3 ? (v / 1e3) + 'k' : v + 'R';
const fmtC = (v) => v >= 1e-6 ? Math.round(v * 1e6) + 'uF' : Math.round(v * 1e9) + 'nF';
for (const p of project.parts) {
  let k = p.type;
  if (['RES', 'POT', 'SIP9'].includes(p.type)) k += ' ' + fmtR(p.props.value);
  if (p.type.startsWith('CAP')) k += ' ' + fmtC(p.props.value);
  if (p.type === 'LED') k += ' ' + p.props.color;
  inv[k] = (inv[k] || 0) + 1;
}
fs.writeFileSync(path.join(ROOT, 'docs/inventory.json'), JSON.stringify({ boards: PLAN.length, wires: wires.length, parts: inv,
  boardUse: PLAN.map(b => ({ id: b.id, label: b.label, lastColumn: b.used, gap: b.gap })) }, null, 1));
const ics = project.parts.filter(p => PARTS.defs[p.type].render === 'dip').length;
console.log('boards', PLAN.length, 'parts', project.parts.length, 'ICs', ics, 'wires', wires.length, 'gates', gates.length, 'gateChips', gateChips.length);
console.log(Object.entries(inv).sort().map(([k, v]) => `${v} x ${k}`).join('\n'));
console.log(PLAN.map(b => `${b.id} ${b.label}: last col ${b.used} gap ${b.gap}`).join('\n'));
