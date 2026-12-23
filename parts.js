/* Part library definitions (authoritative pinouts; designed and verified by lead engineer).
 *
 * Each definition:
 *   type      unique id used in project files
 *   name      display name, category, desc (spec text shown in UI)
 *   render    renderer kind: 'dip' | 'seg7' | 'resistor' | 'cap_ceramic' | 'cap_elec' | 'led' | 'diode'
 *             | 'button' | 'dipsw' | 'spdt' | 'pot' | 'to92' | 'buzzer' | 'sip' | 'psu'
 *   pins      [{n, name, dir}]  dir: 'in' | 'out' | 'pwr' (VCC) | 'gnd' | 'pas' (passive/analog) | 'nc'
 *             Pins are always referenced by their NUMBER n (as a string key in project/netlist).
 *   fp        footprint: {n: [dx, dy]} offsets in pitch units relative to pin 1 at rotation 0
 *             (x right, y down). Off-board parts (PSU) have fp = null.
 *   props     default properties (values in SI units: ohm, farad; states for switches)
 *   tpd       propagation delay in ns (digital ICs)
 *   logic     'TTL' (floating input reads HIGH, with warning) or 'CMOS' (floating input = X)
 * Rotation r in {0,90,180,270} clockwise about pin 1: (dx,dy) -> r90:(-dy,dx), r180:(-dx,-dy), r270:(dy,-dx).
 */
(function (BB) {
  /** 0.3" DIP: pin 1 at (0,0) (lower row, row f when straddling), pins run right;
   *  upper row (row e, 3 pitches up) runs right-to-left. Notch is on the LEFT at rotation 0. */
  function dipFp(n) {
    const fp = {}, h = n / 2;
    for (let k = 1; k <= h; k++) fp[k] = [k - 1, 0];
    for (let k = h + 1; k <= n; k++) fp[k] = [n - k, -3];
    return fp;
  }
  function rowFp(n, step) { const fp = {}; for (let k = 1; k <= n; k++) fp[k] = [(k - 1) * (step || 1), 0]; return fp; }
  function P(list) { // "1:1A:in 2:1B:in ..." -> pin objects
    return list.trim().split(/\s+/).map(t => { const [n, name, dir] = t.split(':'); return { n: +n, name, dir }; });
  }
  const defs = {};
  function def(d) { defs[d.type] = d; }

  const QUAD2 = (desc) => P(`1:1A:in 2:1B:in 3:1Y:out 4:2A:in 5:2B:in 6:2Y:out 7:GND:gnd 8:3Y:out 9:3A:in 10:3B:in 11:4Y:out 12:4A:in 13:4B:in 14:VCC:pwr`);
  const HEX = () => P(`1:1A:in 2:1Y:out 3:2A:in 4:2Y:out 5:3A:in 6:3Y:out 7:GND:gnd 8:4Y:out 9:4A:in 10:5Y:out 11:5A:in 12:6Y:out 13:6A:in 14:VCC:pwr`);

  /* ---------------- 74LS gates ---------------- */
  def({ type: '74LS00', name: '74LS00', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 10,
    desc: 'Quad 2-input NAND gate. Y = NOT(A AND B).', pins: QUAD2(), fp: dipFp(14),
    gates: [{ f: 'NAND', ins: [1, 2], out: 3 }, { f: 'NAND', ins: [4, 5], out: 6 }, { f: 'NAND', ins: [9, 10], out: 8 }, { f: 'NAND', ins: [12, 13], out: 11 }] });
  def({ type: '74LS08', name: '74LS08', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 12,
    desc: 'Quad 2-input AND gate. Y = A AND B.', pins: QUAD2(), fp: dipFp(14),
    gates: [{ f: 'AND', ins: [1, 2], out: 3 }, { f: 'AND', ins: [4, 5], out: 6 }, { f: 'AND', ins: [9, 10], out: 8 }, { f: 'AND', ins: [12, 13], out: 11 }] });
  def({ type: '74LS32', name: '74LS32', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 12,
    desc: 'Quad 2-input OR gate. Y = A OR B.', pins: QUAD2(), fp: dipFp(14),
    gates: [{ f: 'OR', ins: [1, 2], out: 3 }, { f: 'OR', ins: [4, 5], out: 6 }, { f: 'OR', ins: [9, 10], out: 8 }, { f: 'OR', ins: [12, 13], out: 11 }] });
  def({ type: '74LS02', name: '74LS02', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 10,
    desc: 'Quad 2-input NOR gate. Y = NOT(A OR B). Note: outputs are on pins 1,4,10,13.',
    pins: P(`1:1Y:out 2:1A:in 3:1B:in 4:2Y:out 5:2A:in 6:2B:in 7:GND:gnd 8:3A:in 9:3B:in 10:3Y:out 11:4A:in 12:4B:in 13:4Y:out 14:VCC:pwr`), fp: dipFp(14),
    gates: [{ f: 'NOR', ins: [2, 3], out: 1 }, { f: 'NOR', ins: [5, 6], out: 4 }, { f: 'NOR', ins: [8, 9], out: 10 }, { f: 'NOR', ins: [11, 12], out: 13 }] });
  def({ type: '74LS04', name: '74LS04', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 10,
    desc: 'Hex inverter. Y = NOT A.', pins: HEX(), fp: dipFp(14),
    gates: [{ f: 'NOT', ins: [1], out: 2 }, { f: 'NOT', ins: [3], out: 4 }, { f: 'NOT', ins: [5], out: 6 }, { f: 'NOT', ins: [9], out: 8 }, { f: 'NOT', ins: [11], out: 10 }, { f: 'NOT', ins: [13], out: 12 }] });
  def({ type: '74LS14', name: '74LS14', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 15,
    desc: 'Hex Schmitt-trigger inverter (hysteresis 0.8 V). Used for push-button debouncing with RC.', pins: HEX(), fp: dipFp(14),
    gates: [{ f: 'NOT', ins: [1], out: 2 }, { f: 'NOT', ins: [3], out: 4 }, { f: 'NOT', ins: [5], out: 6 }, { f: 'NOT', ins: [9], out: 8 }, { f: 'NOT', ins: [11], out: 10 }, { f: 'NOT', ins: [13], out: 12 }] });
  def({ type: '74LS10', name: '74LS10', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 10,
    desc: 'Triple 3-input NAND gate.',
    pins: P(`1:1A:in 2:1B:in 3:2A:in 4:2B:in 5:2C:in 6:2Y:out 7:GND:gnd 8:3Y:out 9:3A:in 10:3B:in 11:3C:in 12:1Y:out 13:1C:in 14:VCC:pwr`), fp: dipFp(14),
    gates: [{ f: 'NAND', ins: [1, 2, 13], out: 12 }, { f: 'NAND', ins: [3, 4, 5], out: 6 }, { f: 'NAND', ins: [9, 10, 11], out: 8 }] });
  def({ type: '74LS20', name: '74LS20', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 10,
    desc: 'Dual 4-input NAND gate. Pins 3 and 11 are not connected.',
    pins: P(`1:1A:in 2:1B:in 3:NC:nc 4:1C:in 5:1D:in 6:1Y:out 7:GND:gnd 8:2Y:out 9:2A:in 10:2B:in 11:NC:nc 12:2C:in 13:2D:in 14:VCC:pwr`), fp: dipFp(14),
    gates: [{ f: 'NAND', ins: [1, 2, 4, 5], out: 6 }, { f: 'NAND', ins: [9, 10, 12, 13], out: 8 }] });
  def({ type: '74LS25', name: '74LS25', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 12,
    desc: 'Dual 4-input NOR gate with strobe. Y = NOT(G AND (A OR B OR C OR D)). Tie G HIGH for a plain NOR4.',
    pins: P(`1:1A:in 2:1B:in 3:1G:in 4:1C:in 5:1D:in 6:1Y:out 7:GND:gnd 8:2Y:out 9:2A:in 10:2B:in 11:2G:in 12:2C:in 13:2D:in 14:VCC:pwr`), fp: dipFp(14),
    gates: [{ f: 'NOR4S', ins: [3, 1, 2, 4, 5], out: 6 }, { f: 'NOR4S', ins: [11, 9, 10, 12, 13], out: 8 }] });

  /* ---------------- 74LS MSI ---------------- */
  def({ type: '74LS74', name: '74LS74', category: 'IC - Flip-flop', render: 'dip', logic: 'TTL', tpd: 20,
    desc: 'Dual D flip-flop, positive-edge triggered, active-LOW async preset (PRE) and clear (CLR). PRE=CLR=LOW gives Q=Q̅=HIGH.',
    pins: P(`1:1CLR:in 2:1D:in 3:1CLK:in 4:1PRE:in 5:1Q:out 6:1Qn:out 7:GND:gnd 8:2Qn:out 9:2Q:out 10:2PRE:in 11:2CLK:in 12:2D:in 13:2CLR:in 14:VCC:pwr`), fp: dipFp(14),
    ffs: [{ clr: 1, d: 2, clk: 3, pre: 4, q: 5, qn: 6 }, { clr: 13, d: 12, clk: 11, pre: 10, q: 9, qn: 8 }] });
  def({ type: '74LS157', name: '74LS157', category: 'IC - Multiplexer', render: 'dip', logic: 'TTL', tpd: 14,
    desc: 'Quad 2-to-1 multiplexer. S=LOW selects A inputs, S=HIGH selects B inputs. G (pin 15) active-LOW enable; G=HIGH forces all Y LOW.',
    pins: P(`1:S:in 2:1A:in 3:1B:in 4:1Y:out 5:2A:in 6:2B:in 7:2Y:out 8:GND:gnd 9:3Y:out 10:3B:in 11:3A:in 12:4Y:out 13:4B:in 14:4A:in 15:G:in 16:VCC:pwr`), fp: dipFp(16),
    mux: { s: 1, g: 15, ch: [{ a: 2, b: 3, y: 4 }, { a: 5, b: 6, y: 7 }, { a: 11, b: 10, y: 9 }, { a: 14, b: 13, y: 12 }] } });
  def({ type: '74LS192', name: '74LS192', category: 'IC - Counter', render: 'dip', logic: 'TTL', tpd: 25,
    desc: 'Synchronous up/down BCD decade counter. Counts UP on rising edge of UP (pin 5) while DOWN (pin 4) is HIGH; counts DOWN on rising edge of DOWN while UP is HIGH. MR (pin 14) active-HIGH async clear (dominant). PL (pin 11) active-LOW async parallel load from P0..P3. TCU (pin 12) = LOW when Q=9 AND UP=LOW. TCD (pin 13) = LOW when Q=0 AND DOWN=LOW. Data pins: P0=15, P1=1, P2=10, P3=9. Outputs: Q0=3, Q1=2, Q2=6, Q3=7.',
    pins: P(`1:P1:in 2:Q1:out 3:Q0:out 4:DOWN:in 5:UP:in 6:Q2:out 7:Q3:out 8:GND:gnd 9:P3:in 10:P2:in 11:PL:in 12:TCU:out 13:TCD:out 14:MR:in 15:P0:in 16:VCC:pwr`), fp: dipFp(16) });
  def({ type: '74LS393', name: '74LS393', category: 'IC - Counter', render: 'dip', logic: 'TTL', tpd: 20,
    desc: 'Dual 4-bit binary ripple counter. Each counter increments on the FALLING edge of its clock A; CLR is active-HIGH async.',
    pins: P(`1:1A:in 2:1CLR:in 3:1QA:out 4:1QB:out 5:1QC:out 6:1QD:out 7:GND:gnd 8:2QD:out 9:2QC:out 10:2QB:out 11:2QA:out 12:2CLR:in 13:2A:in 14:VCC:pwr`), fp: dipFp(14),
    ctrs: [{ clk: 1, clr: 2, q: [3, 4, 5, 6] }, { clk: 13, clr: 12, q: [11, 10, 9, 8] }] });
  def({ type: '74LS90', name: '74LS90', category: 'IC - Counter', render: 'dip', logic: 'TTL', tpd: 20,
    desc: 'Decade counter (÷2 and ÷5 sections, falling-edge clocks). For BCD, connect QA (pin 12) to CKB (pin 1) and clock CKA (pin 14). R0(1)&R0(2) HIGH resets to 0; R9(1)&R9(2) HIGH sets to 9. NOTE: VCC is pin 5 and GND is pin 10.',
    pins: P(`1:CKB:in 2:R01:in 3:R02:in 4:NC:nc 5:VCC:pwr 6:R91:in 7:R92:in 8:QC:out 9:QB:out 10:GND:gnd 11:QD:out 12:QA:out 13:NC:nc 14:CKA:in`), fp: dipFp(14) });
  def({ type: '74LS47', name: '74LS47', category: 'IC - Decoder', render: 'dip', logic: 'TTL', tpd: 50,
    desc: 'BCD to 7-segment decoder/driver, ACTIVE-LOW open-collector outputs — for COMMON-ANODE displays (with series resistors). LT (pin 3) active-LOW lamp test, RBI (pin 5), BI/RBO (pin 4). Inputs A=7(LSB), B=1, C=2, D=6.',
    pins: P(`1:B:in 2:C:in 3:LT:in 4:BI/RBO:io 5:RBI:in 6:D:in 7:A:in 8:GND:gnd 9:e:out 10:d:out 11:c:out 12:b:out 13:a:out 14:g:out 15:f:out 16:VCC:pwr`), fp: dipFp(16),
    dec: { a: 7, b: 1, c: 2, d: 6, lt: 3, bi: 4, rbi: 5, seg: { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 }, activeLow: true } });
  def({ type: '74LS48', name: '74LS48', category: 'IC - Decoder', render: 'dip', logic: 'TTL', tpd: 50,
    desc: 'BCD to 7-segment decoder, ACTIVE-HIGH outputs with internal 2k pull-ups — for COMMON-CATHODE displays. Same pinout as 74LS47.',
    pins: P(`1:B:in 2:C:in 3:LT:in 4:BI/RBO:io 5:RBI:in 6:D:in 7:A:in 8:GND:gnd 9:e:out 10:d:out 11:c:out 12:b:out 13:a:out 14:g:out 15:f:out 16:VCC:pwr`), fp: dipFp(16),
    dec: { a: 7, b: 1, c: 2, d: 6, lt: 3, bi: 4, rbi: 5, seg: { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 }, activeLow: false } });
  def({ type: 'CD4511', name: 'CD4511', category: 'IC - Decoder', render: 'dip', logic: 'CMOS', tpd: 200,
    desc: 'CMOS BCD to 7-segment latch/decoder/driver, ACTIVE-HIGH outputs — for COMMON-CATHODE displays only (NOT interchangeable with 74LS47). LT (3) and BL (4) active-LOW, LE (5) latch enable HIGH = hold. Shows blank for inputs 10-15. VDD=16, VSS=8.',
    pins: P(`1:B:in 2:C:in 3:LT:in 4:BL:in 5:LE:in 6:D:in 7:A:in 8:VSS:gnd 9:e:out 10:d:out 11:c:out 12:b:out 13:a:out 14:g:out 15:f:out 16:VDD:pwr`), fp: dipFp(16),
    dec: { a: 7, b: 1, c: 2, d: 6, lt: 3, bl: 4, le: 5, seg: { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 }, activeLow: false } });
  def({ type: 'NE555', name: 'NE555', category: 'IC - Timer', render: 'dip', logic: 'TTL', tpd: 100,
    desc: 'Timer. Astable: R1 from VCC to DIS (7), R2 from DIS (7) to THR (6) with TRIG (2) tied to THR, C from THR to GND. f = 1.44 / ((R1 + 2·R2)·C). RESET (4) must be HIGH. CTRL (5) normally 10 nF to GND.',
    pins: P(`1:GND:gnd 2:TRIG:pas 3:OUT:out 4:RESET:in 5:CTRL:pas 6:THR:pas 7:DIS:pas 8:VCC:pwr`), fp: dipFp(8) });

  /* ---------------- Displays & outputs ---------------- */
  // 0.56" single-digit display, 10 pins, rows 0.6" apart (6 pitches). Pins 1-5 lower row L->R, 6-10 upper row R->L.
  const SEG7_PINS = (com) => P(`1:e:pas 2:d:pas 3:${com}:pas 4:c:pas 5:DP:pas 6:b:pas 7:a:pas 8:${com}:pas 9:f:pas 10:g:pas`);
  const SEG7_FP = { 1: [0, 0], 2: [1, 0], 3: [2, 0], 4: [3, 0], 5: [4, 0], 6: [4, -6], 7: [3, -6], 8: [2, -6], 9: [1, -6], 10: [0, -6] };
  const SEGMAP = { a: 7, b: 6, c: 4, d: 2, e: 1, f: 9, g: 10, dp: 5 };
  def({ type: 'SEG7_CA', name: '7-Segment (Common Anode)', category: 'Display', render: 'seg7', pins: SEG7_PINS('COM+'), fp: SEG7_FP,
    seg: SEGMAP, com: [3, 8], common: 'anode', props: { color: 'red' },
    desc: '0.56" common-anode display (5161AS type). COM (pins 3,8) to +5V; a segment lights when its pin is pulled LOW through a ~330 Ω resistor. Pair with 74LS47.' });
  def({ type: 'SEG7_CC', name: '7-Segment (Common Cathode)', category: 'Display', render: 'seg7', pins: SEG7_PINS('COM-'), fp: SEG7_FP,
    seg: SEGMAP, com: [3, 8], common: 'cathode', props: { color: 'red' },
    desc: '0.56" common-cathode display (5161AS-K type). COM to GND; a segment lights when driven HIGH through a resistor. Pair with 74LS48 / CD4511.' });
  def({ type: 'LED', spanProp: true, name: 'LED 5 mm', category: 'Output', render: 'led', pins: P(`1:A:pas 2:K:pas`), fp: rowFp(2), props: { color: 'red' },
    desc: 'Light-emitting diode. Pin 1 = anode (long leg), pin 2 = cathode (flat side). Needs a series resistor.' });
  def({ type: 'BUZZER', name: 'Active buzzer 5 V', category: 'Output', render: 'buzzer', pins: P(`1:+:pas 2:-:pas`), fp: rowFp(2, 3),
    desc: 'Active buzzer (built-in oscillator). Sounds when + is at +5 V and - is pulled to GND (e.g. through an NPN transistor).' });

  /* ---------------- Passives ---------------- */
  def({ type: 'RES', name: 'Resistor', category: 'Passive', render: 'resistor', pins: P(`1:1:pas 2:2:pas`), fp: rowFp(2, 3), props: { value: 330 }, spanProp: true,
    desc: '1/4 W carbon-film resistor. Lead span set by the "span" property (default 3 pitches; 3 = bridges the central channel vertically when rotated 90°).' });
  def({ type: 'CAP_CER', spanProp: true, name: 'Ceramic capacitor', category: 'Passive', render: 'cap_ceramic', pins: P(`1:1:pas 2:2:pas`), fp: rowFp(2), props: { value: 100e-9 },
    desc: 'Non-polarized ceramic capacitor (e.g. 0.1 µF decoupling).' });
  def({ type: 'CAP_ELEC', spanProp: true, name: 'Electrolytic capacitor', category: 'Passive', render: 'cap_elec', pins: P(`1:+:pas 2:-:pas`), fp: rowFp(2), props: { value: 10e-6 },
    desc: 'Polarized electrolytic capacitor. Pin 1 = + (long leg), pin 2 = − (stripe). Reverse polarity is reported as an error.' });
  def({ type: 'DIODE', spanProp: true, name: 'Diode 1N4148', category: 'Passive', render: 'diode', pins: P(`1:A:pas 2:K:pas`), fp: rowFp(2, 4),
    desc: 'Small-signal diode. Pin 1 = anode, pin 2 = cathode (band).' });
  def({ type: 'POT', name: 'Trimmer potentiometer', category: 'Passive', render: 'pot', pins: P(`1:1:pas 2:W:pas 3:3:pas`), fp: rowFp(3), props: { value: 100e3, pos: 0.68 },
    desc: 'Trimmer potentiometer. Resistance pin1→wiper = pos·R, wiper→pin3 = (1−pos)·R. Adjustable while simulating.' });
  def({ type: 'SIP9', name: 'SIP resistor network 9-pin', category: 'Passive', render: 'sip', pins: P(`1:COM:pas 2:R1:pas 3:R2:pas 4:R3:pas 5:R4:pas 6:R5:pas 7:R6:pas 8:R7:pas 9:R8:pas`), fp: rowFp(9),
    props: { value: 10e3 }, desc: 'Bussed resistor network: 8 resistors from common pin 1 (dot) to pins 2..9. Typical use: pull-ups, pin 1 to +5V.' });

  /* ---------------- Switches ---------------- */
  // 6 mm tactile: pins 1,2 (lower) internally connected; 3,4 (upper) internally connected; pressing joins lower pair to upper pair.
  def({ type: 'BUTTON', name: 'Push button (tactile)', category: 'Input', render: 'button', pins: P(`1:1:pas 2:2:pas 3:3:pas 4:4:pas`),
    fp: { 1: [0, 0], 2: [2, 0], 3: [0, -3], 4: [2, -3] }, props: { pressed: false, label: '' },
    internal: [[1, 2], [3, 4]], desc: '6 mm momentary tactile switch straddling the channel. Pins 1-2 always connected, pins 3-4 always connected; pressing connects 1/2 to 3/4.' });
  def({ type: 'DIPSW4', name: 'DIP switch 4-position', category: 'Input', render: 'dipsw', pins: P(`1:1:pas 2:2:pas 3:3:pas 4:4:pas 5:5:pas 6:6:pas 7:7:pas 8:8:pas`),
    fp: dipFp(8), props: { on: [false, false, false, false] },
    desc: 'DIP switch, 4 positions. Switch k (1..4) connects pin k to pin 9−k when ON.' });
  def({ type: 'SPDT', name: 'SPDT switch (generic)', category: 'Input', render: 'spdt', pins: P(`1:T1:pas 2:COM:pas 3:T2:pas`), fp: rowFp(3),
    props: { pos: 0, label: '' }, desc: 'Single-pole double-throw switch. pos 0: COM (pin 2) connects to pin 1; pos 1: COM connects to pin 3.' });

  /* ---------------- Semiconductors ---------------- */
  def({ type: 'NPN', name: 'NPN BC547', category: 'Transistor', render: 'to92', pins: P(`1:C:pas 2:B:pas 3:E:pas`), fp: rowFp(3), props: { polarity: 'npn' },
    desc: 'NPN transistor (BC547, TO-92, flat face front: C B E). Saturated switch model: C-E conducts when base is HIGH (through a base resistor) and emitter is at GND.' });
  def({ type: 'PNP', name: 'PNP BC557', category: 'Transistor', render: 'to92', pins: P(`1:C:pas 2:B:pas 3:E:pas`), fp: rowFp(3), props: { polarity: 'pnp' },
    desc: 'PNP transistor (BC557, TO-92: C B E). Saturated switch model: E-C conducts when emitter is at +5V and base is pulled LOW.' });

  /* ---------------- Power ---------------- */
  def({ type: 'PSU5V', name: '5 V DC supply (2 A)', category: 'Power', render: 'psu', pins: P(`1:+5V:pwr 2:GND:gnd`), fp: null, offboard: true,
    props: { on: true }, desc: 'Regulated 5 V / 2 A bench supply. Its terminals are wired to the breadboard power rails.' });


  /* =====================================================================================
   * Catalog v2 (universal workbench). Every definition also carries:
   *   group / category   where it is listed (GROUPS below gives the order)
   *   family             '74LS' | '74HC' | 'CD4000' | 'Analog' | ...  (searchable)
   *   ref                reference-designator prefix (R, C, U, Q ...)
   *   support            'full'    complete logic-level model
   *                      'partial' simulated with a stated simplification (supportNote says what)
   *                      'visual'  placement only: excluded from the netlist, never simulated
   *   simAs              simulate with the behaviour of another type (identical behaviour only)
   *   contact            'button' | 'spdt' | 'dip' | 'keypad'   (user-operated contacts)
   *   sw                 {c, b, e, pol:'n'|'p'}  pins of an ideal transistor switch
   *   source             'vcc' | 'gnd'  ideal supply terminal
   *   variants           [{label, props}]  common values offered by the library
   * ===================================================================================== */
  const QUADX = (f, ins) => ins.map(([a, b, o]) => ({ f, ins: [a, b], out: o }));
  const Q74 = [[1, 2, 3], [4, 5, 6], [9, 10, 8], [12, 13, 11]];
  const Q4000 = [[1, 2, 3], [5, 6, 4], [8, 9, 10], [12, 13, 11]];
  const HEXG = () => [[1, 2], [3, 4], [5, 6], [9, 8], [11, 10], [13, 12]].map(([a, y]) => ({ f: 'NOT', ins: [a], out: y }));
  const P4000 = () => P(`1:A:in 2:B:in 3:J:out 4:K:out 5:C:in 6:D:in 7:VSS:gnd 8:E:in 9:F:in 10:L:out 11:M:out 12:G:in 13:H:in 14:VDD:pwr`);
  const DEC138_PINS = () => P(`1:A:in 2:B:in 3:C:in 4:G2A:in 5:G2B:in 6:G1:in 7:Y7:out 8:GND:gnd 9:Y6:out 10:Y5:out 11:Y4:out 12:Y3:out 13:Y2:out 14:Y1:out 15:Y0:out 16:VCC:pwr`);
  const DEC138 = { a: 1, b: 2, c: 3, g2a: 4, g2b: 5, g1: 6, y: [15, 14, 13, 12, 11, 10, 9, 7] };

  /* ---- 74LS additions ---- */
  def({ type: '74LS86', name: '74LS86', category: 'IC - Logic', render: 'dip', logic: 'TTL', tpd: 15,
    desc: 'Quad 2-input exclusive-OR gate. Y = A XOR B. Same pinout as the 74LS00.', pins: QUAD2(), fp: dipFp(14), gates: QUADX('XOR', Q74) });
  def({ type: '74LS138', name: '74LS138', category: 'IC - Decoder', render: 'dip', logic: 'TTL', tpd: 22,
    desc: '3-to-8 line decoder/demultiplexer with active-LOW outputs. Enabled when G1 = HIGH and G2A = G2B = LOW; the output selected by C B A goes LOW, all others stay HIGH.',
    pins: DEC138_PINS(), fp: dipFp(16), dec138: DEC138 });
  def({ type: '74LS151', name: '74LS151', category: 'IC - Multiplexer', render: 'dip', logic: 'TTL', tpd: 25,
    desc: '8-to-1 data selector. With the strobe G (pin 7) LOW, Y = D[CBA] and W = NOT Y. G HIGH forces Y LOW and W HIGH.',
    pins: P(`1:D3:in 2:D2:in 3:D1:in 4:D0:in 5:Y:out 6:W:out 7:G:in 8:GND:gnd 9:C:in 10:B:in 11:A:in 12:D7:in 13:D6:in 14:D5:in 15:D4:in 16:VCC:pwr`), fp: dipFp(16),
    mux151: { d: [4, 3, 2, 1, 15, 14, 13, 12], a: 11, b: 10, c: 9, g: 7, y: 5, w: 6 } });
  def({ type: '74LS164', name: '74LS164', category: 'IC - Shift register', render: 'dip', logic: 'TTL', tpd: 25,
    desc: '8-bit serial-in, parallel-out shift register. On each rising CLK edge the data (A AND B) enters QA and every bit moves one place towards QH. CLR (pin 9) is active-LOW and asynchronous.',
    pins: P(`1:A:in 2:B:in 3:QA:out 4:QB:out 5:QC:out 6:QD:out 7:GND:gnd 8:CLK:in 9:CLR:in 10:QE:out 11:QF:out 12:QG:out 13:QH:out 14:VCC:pwr`), fp: dipFp(14),
    sr164: { a: 1, b: 2, clk: 8, clr: 9, q: [3, 4, 5, 6, 10, 11, 12, 13] } });

  /* ---- 74HC (high-speed CMOS, 5 V). Pinouts are identical to the 74LS parts; CMOS inputs must never float. ---- */
  const HC = (t, src, tpd, extra) => {
    const s = defs[src];
    def(Object.assign({ type: t, name: t, category: s.category, render: 'dip', logic: 'CMOS', tpd, family: '74HC', pins: s.pins.map(p => Object.assign({}, p)), fp: s.fp,
      desc: s.desc.replace(/^/, 'High-speed CMOS version. ').replace('Same pinout as the 74LS00.', 'Same pinout as the 74HC00.'),
      gates: s.gates, dec138: s.dec138 }, extra || {}));
  };
  HC('74HC00', '74LS00', 9); HC('74HC02', '74LS02', 9); HC('74HC04', '74LS04', 8); HC('74HC08', '74LS08', 7);
  HC('74HC14', '74LS14', 11); HC('74HC32', '74LS32', 8); HC('74HC86', '74LS86', 11); HC('74HC138', '74LS138', 12);
  def({ type: '74HC595', name: '74HC595', category: 'IC - Shift register', render: 'dip', logic: 'CMOS', tpd: 16, family: '74HC',
    desc: '8-bit shift register with output latch. SER is shifted in on each rising SRCLK edge; a rising RCLK edge copies the shift register to QA..QH. OE (pin 13) LOW enables the outputs (HIGH = high impedance). SRCLR (pin 10) LOW clears the shift register. QH\u2032 (pin 9) is the serial output for chaining.',
    pins: P(`1:QB:out 2:QC:out 3:QD:out 4:QE:out 5:QF:out 6:QG:out 7:QH:out 8:GND:gnd 9:QH':out 10:SRCLR:in 11:SRCLK:in 12:RCLK:in 13:OE:in 14:SER:in 15:QA:out 16:VCC:pwr`), fp: dipFp(16),
    sr595: { ser: 14, srclk: 11, rclk: 12, srclr: 10, oe: 13, q: [15, 1, 2, 3, 4, 5, 6, 7], qs: 9 } });

  /* ---- CD4000 series (CMOS, run here at 5 V) ---- */
  const C4 = (t, f, desc) => def({ type: t, name: t, category: 'IC - Logic', render: 'dip', logic: 'CMOS', tpd: 90, family: 'CD4000', desc, pins: P4000(), fp: dipFp(14), gates: QUADX(f, Q4000) });
  C4('CD4001', 'NOR', 'Quad 2-input NOR gate (4000-series CMOS). Note the 4000-series pinout: outputs on pins 3, 4, 10, 11 - not the 74xx pinout.');
  C4('CD4011', 'NAND', 'Quad 2-input NAND gate (4000-series CMOS). Outputs on pins 3, 4, 10, 11 - not pin-compatible with the 74LS00.');
  C4('CD4070', 'XOR', 'Quad 2-input exclusive-OR gate (4000-series CMOS). Outputs on pins 3, 4, 10, 11.');
  C4('CD4071', 'OR', 'Quad 2-input OR gate (4000-series CMOS). Outputs on pins 3, 4, 10, 11.');
  C4('CD4081', 'AND', 'Quad 2-input AND gate (4000-series CMOS). Outputs on pins 3, 4, 10, 11.');
  def({ type: 'CD4069', name: 'CD4069', category: 'IC - Logic', render: 'dip', logic: 'CMOS', tpd: 60, family: 'CD4000',
    desc: 'Hex inverter (4000-series CMOS). Same pin arrangement as the 74LS04; VDD pin 14, VSS pin 7.',
    pins: P(`1:A1:in 2:Y1:out 3:A2:in 4:Y2:out 5:A3:in 6:Y3:out 7:VSS:gnd 8:Y4:out 9:A4:in 10:Y5:out 11:A5:in 12:Y6:out 13:A6:in 14:VDD:pwr`), fp: dipFp(14), gates: HEXG() });
  def({ type: 'CD4013', name: 'CD4013', category: 'IC - Flip-flop', render: 'dip', logic: 'CMOS', tpd: 150, family: 'CD4000',
    desc: 'Dual D flip-flop, rising-edge triggered, with ACTIVE-HIGH asynchronous SET and RESET (unlike the 74LS74). SET = RESET = HIGH gives Q = Q\u0305 = HIGH. Tie unused SET/RESET LOW.',
    pins: P(`1:Q1:out 2:Qn1:out 3:CLK1:in 4:R1:in 5:D1:in 6:S1:in 7:VSS:gnd 8:S2:in 9:D2:in 10:R2:in 11:CLK2:in 12:Qn2:out 13:Q2:out 14:VDD:pwr`), fp: dipFp(14),
    ffs: [{ clr: 4, d: 5, clk: 3, pre: 6, q: 1, qn: 2, ah: true }, { clr: 10, d: 9, clk: 11, pre: 8, q: 13, qn: 12, ah: true }] });
  def({ type: 'CD4017', name: 'CD4017', category: 'IC - Counter', render: 'dip', logic: 'CMOS', tpd: 200, family: 'CD4000',
    desc: 'Decade counter with 10 decoded outputs (Johnson counter). Each rising CLK edge, while CE (pin 13) is LOW, moves the single HIGH output from Q0 to Q9 and back. RST (pin 15) HIGH returns to Q0. CO (pin 12) is HIGH for counts 0-4.',
    pins: P(`1:Q5:out 2:Q1:out 3:Q0:out 4:Q2:out 5:Q6:out 6:Q7:out 7:Q3:out 8:VSS:gnd 9:Q8:out 10:Q4:out 11:Q9:out 12:CO:out 13:CE:in 14:CLK:in 15:RST:in 16:VDD:pwr`), fp: dipFp(16),
    j4017: { clk: 14, ce: 13, rst: 15, co: 12, q: [3, 2, 4, 7, 10, 1, 5, 6, 9, 11] } });

  /* ---- Analog ICs: placement only (the engine is a logic simulator; it does not solve voltages) ---- */
  const ANA = 'Analog device: the simulator is a digital logic simulator and does not solve voltages, so this part is placement and wiring only.';
  def({ type: 'LM741', name: 'LM741', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'General-purpose single operational amplifier. Supply \u00b15 V to \u00b118 V (V+ pin 7, V\u2212 pin 4). Offset-null pins 1 and 5.',
    pins: P(`1:OFFSET_N1:pas 2:IN-:in 3:IN+:in 4:V-:gnd 5:OFFSET_N2:pas 6:OUT:out 7:V+:pwr 8:NC:nc`), fp: dipFp(8) });
  def({ type: 'LM358', name: 'LM358', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'Dual low-power operational amplifier, single-supply capable (3 V to 32 V). Inputs and output can reach the negative rail.',
    pins: P(`1:OUT_A:out 2:IN-_A:in 3:IN+_A:in 4:GND:gnd 5:IN+_B:in 6:IN-_B:in 7:OUT_B:out 8:V+:pwr`), fp: dipFp(8) });
  const TLDESC = ' JFET-input, low noise, \u00b15 V to \u00b118 V supply (or 10-36 V single supply); a classic for audio pre-amplifiers, active filters and tone controls.';
  def({ type: 'TL071', name: 'TL071CP', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'Single JFET-input operational amplifier, DIP-8. Pin 7 VCC+, pin 4 VCC\u2212; offset-null pins 1 and 5 (same pinout as the LM741).' + TLDESC,
    pins: P(`1:OFFSET_N1:pas 2:IN-:in 3:IN+:in 4:VCC-:gnd 5:OFFSET_N2:pas 6:OUT:out 7:VCC+:pwr 8:NC:nc`), fp: dipFp(8) });
  def({ type: 'TL072', name: 'TL072CP', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'Dual JFET-input operational amplifier, DIP-8. Pin 8 VCC+, pin 4 VCC\u2212 (standard dual op-amp pinout, same as the LM358).' + TLDESC,
    pins: P(`1:OUT_A:out 2:IN-_A:in 3:IN+_A:in 4:VCC-:gnd 5:IN+_B:in 6:IN-_B:in 7:OUT_B:out 8:VCC+:pwr`), fp: dipFp(8) });
  def({ type: 'TL074', name: 'TL074CN', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'Quad JFET-input operational amplifier, DIP-14. Pin 4 VCC+, pin 11 VCC\u2212 (standard quad op-amp pinout).' + TLDESC,
    pins: P(`1:OUT1:out 2:IN1-:in 3:IN1+:in 4:VCC+:pwr 5:IN2+:in 6:IN2-:in 7:OUT2:out 8:OUT3:out 9:IN3-:in 10:IN3+:in 11:VCC-:gnd 12:IN4+:in 13:IN4-:in 14:OUT4:out`), fp: dipFp(14) });
  def({ type: 'LM393', name: 'LM393', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'Dual voltage comparator with open-collector outputs (needs a pull-up resistor). Same pinout as the LM358.',
    pins: P(`1:OUT_A:out 2:IN-_A:in 3:IN+_A:in 4:GND:gnd 5:IN+_B:in 6:IN-_B:in 7:OUT_B:out 8:V+:pwr`), fp: dipFp(8) });
  def({ type: 'LM339', name: 'LM339', category: 'IC - Op-amp / comparator', render: 'dip', support: 'visual', supportNote: ANA, family: 'Analog',
    desc: 'Quad voltage comparator with open-collector outputs. Note: VCC is pin 3 and GND is pin 12.',
    pins: P(`1:OUT2:out 2:OUT1:out 3:VCC:pwr 4:IN1-:in 5:IN1+:in 6:IN2-:in 7:IN2+:in 8:IN3-:in 9:IN3+:in 10:IN4-:in 11:IN4+:in 12:GND:gnd 13:OUT4:out 14:OUT3:out`), fp: dipFp(14) });

  /* ---- Semiconductors ---- */
  const TO220_FP = rowFp(3);
  def({ type: 'L7805', name: '7805 regulator', category: 'Voltage regulator', render: 'to220', support: 'visual', family: 'Analog', ref: 'VR',
    supportNote: 'The simulator has a single 5 V logic supply and does not model input voltages, dropout or current, so regulators are placement only.',
    desc: 'Fixed +5 V linear regulator, 1.5 A, TO-220. Pin 1 IN (7-35 V), pin 2 GND (tab), pin 3 OUT. Needs 0.33 \u00b5F on the input and 0.1 \u00b5F on the output.',
    pins: P(`1:IN:pas 2:GND:pas 3:OUT:pas`), fp: TO220_FP, label: '7805' });
  def({ type: 'LM317', name: 'LM317 regulator', category: 'Voltage regulator', render: 'to220', support: 'visual', family: 'Analog', ref: 'VR',
    supportNote: 'Adjustable regulators need analog voltage solving, which the logic simulator does not do. Placement only.',
    desc: 'Adjustable positive regulator 1.25-37 V, 1.5 A, TO-220. Pin 1 ADJ, pin 2 OUT (tab), pin 3 IN. Vout = 1.25 V \u00b7 (1 + R2/R1).',
    pins: P(`1:ADJ:pas 2:OUT:pas 3:IN:pas`), fp: TO220_FP, label: 'LM317' });
  def({ type: 'ZENER', spanProp: true, name: 'Zener diode 1N4733A (5.1 V)', category: 'Diode', render: 'diode', simAs: 'DIODE', support: 'partial', ref: 'D', look: 'zener',
    supportNote: 'Simulated as an ordinary one-way diode. Reverse breakdown at 5.1 V is not modelled; with the 5 V logic supply it would not conduct anyway.',
    desc: '1 W zener diode, Vz = 5.1 V. Pin 1 = anode, pin 2 = cathode (band). Used reverse-biased as a voltage reference with a series resistor.',
    pins: P(`1:A:pas 2:K:pas`), fp: rowFp(2, 4) });
  def({ type: 'DIODE_1N4007', spanProp: true, name: 'Rectifier diode 1N4007', category: 'Diode', render: 'diode', simAs: 'DIODE', ref: 'D', look: 'rectifier',
    desc: '1 A, 1000 V general-purpose rectifier. Pin 1 = anode, pin 2 = cathode (silver band). Typical use: reverse-polarity protection, flyback diode across relays and motors.',
    pins: P(`1:A:pas 2:K:pas`), fp: rowFp(2, 4) });
  const MOS_NOTE = 'Ideal switch model: drain-source conducts when the gate is at logic HIGH and the source at GND. Threshold voltage, on-resistance and current limits are not modelled.';
  def({ type: 'NMOS_2N7000', name: 'N-MOSFET 2N7000', category: 'Transistor', render: 'to92', support: 'partial', supportNote: MOS_NOTE, ref: 'Q', sw: { c: 3, b: 2, e: 1, pol: 'n' },
    desc: 'Small-signal N-channel enhancement MOSFET, 60 V / 200 mA, TO-92 (flat face front: S G D). Logic-level friendly gate (Vgs(th) 0.8-3 V).',
    pins: P(`1:S:pas 2:G:pas 3:D:pas`), fp: rowFp(3) });
  def({ type: 'NMOS_IRF520', name: 'N-MOSFET IRF520', category: 'Transistor', render: 'to220', support: 'partial', supportNote: MOS_NOTE + ' The IRF520 is not fully on at a 5 V gate in reality; use a logic-level MOSFET on a real board.', ref: 'Q',
    sw: { c: 2, b: 1, e: 3, pol: 'n' }, label: 'IRF520',
    desc: 'Power N-channel MOSFET, 100 V / 9.2 A, TO-220: pin 1 G, pin 2 D (tab), pin 3 S. Standard (not logic-level) gate: needs about 10 V to turn fully on.',
    pins: P(`1:G:pas 2:D:pas 3:S:pas`), fp: TO220_FP });

  /* ---- Passives ---- */
  def({ type: 'INDUCTOR', spanProp: true, name: 'Inductor (axial)', category: 'Passive', render: 'inductor', support: 'partial', ref: 'L', props: { value: 100e-6 }, internal: [[1, 2]],
    supportNote: 'DC model: an ideal inductor is a short circuit at DC, so its two leads are joined. Inductance, reactance and transients are not simulated.',
    desc: 'Axial (colour-coded) RF choke / inductor. Non-polarised. Typical values 10 \u00b5H - 10 mH.', pins: P(`1:1:pas 2:2:pas`), fp: rowFp(2, 4),
    variants: [10e-6, 47e-6, 100e-6, 470e-6, 1e-3].map(v => ({ label: v * 1e6 >= 1000 ? v * 1e3 + ' mH' : Math.round(v * 1e6) + ' \u00b5H', props: { value: v } })) });
  def({ type: 'POT_PANEL', name: 'Potentiometer 16 mm (panel)', category: 'Passive', render: 'potpanel', simAs: 'POT', ref: 'RV', props: { value: 10e3, pos: 0.5 },
    desc: '16 mm rotary potentiometer with three legs on a 5 mm pitch. Pin 2 is the wiper; pins 1 and 3 are the ends of the track. Turn the shaft while simulating.',
    pins: P(`1:1:pas 2:W:pas 3:3:pas`), fp: rowFp(3, 2), variants: [1e3, 10e3, 50e3, 100e3].map(v => ({ label: (v >= 1e3 ? v / 1e3 + 'k' : v) + ' \u03a9 linear', props: { value: v } })) });

  /* ---- Inputs ---- */
  def({ type: 'SW_SLIDE', name: 'Slide switch SPDT', category: 'Input', render: 'spdt', simAs: 'SPDT', contact: 'spdt', ref: 'SW', props: { pos: 0, label: '' },
    desc: 'Miniature slide switch (SS12D00 type), 3 legs on a 2.54 mm pitch. pos 0: COM (pin 2) to pin 1; pos 1: COM to pin 3. Click it while simulating.',
    pins: P(`1:T1:pas 2:COM:pas 3:T2:pas`), fp: rowFp(3) });
  def({ type: 'SW_TOGGLE', name: 'Toggle switch SPDT', category: 'Input', render: 'toggle', simAs: 'SPDT', contact: 'spdt', ref: 'SW', props: { pos: 0, label: '' },
    desc: 'Miniature bat-handle toggle switch (MTS-102 type), ON-ON. pos 0: COM (pin 2) to pin 1; pos 1: COM to pin 3. Click it while simulating.',
    pins: P(`1:T1:pas 2:COM:pas 3:T2:pas`), fp: rowFp(3, 2) });
  def({ type: 'DIPSW8', name: 'DIP switch 8-position', category: 'Input', render: 'dipsw', contact: 'dip', ref: 'SW', props: { on: [false, false, false, false, false, false, false, false] },
    desc: 'DIP switch, 8 positions, straddles the channel like a DIP-16. Switch k (1..8) connects pin k to pin 17\u2212k when ON. Click a lever while simulating.',
    pins: P(`1:1:pas 2:2:pas 3:3:pas 4:4:pas 5:5:pas 6:6:pas 7:7:pas 8:8:pas 9:9:pas 10:10:pas 11:11:pas 12:12:pas 13:13:pas 14:14:pas 15:15:pas 16:16:pas`), fp: dipFp(16) });
  def({ type: 'KEYPAD4X4', name: 'Keypad 4\u00d74 matrix', category: 'Input', render: 'keypad', contact: 'keypad', ref: 'KP', props: { key: '' },
    desc: '16-key matrix keypad on an 8-pin header: pins 1-4 are rows R1-R4, pins 5-8 are columns C1-C4. Pressing a key connects its row to its column. Scan it by driving rows and reading pulled-up columns. Click a key while simulating (shift-click latches).',
    pins: P(`1:R1:pas 2:R2:pas 3:R3:pas 4:R4:pas 5:C1:pas 6:C2:pas 7:C3:pas 8:C4:pas`), fp: rowFp(8),
    keys: [['1', '2', '3', 'A'], ['4', '5', '6', 'B'], ['7', '8', '9', 'C'], ['*', '0', '#', 'D']] });
  def({ type: 'LDR', spanProp: true, name: 'Light sensor (LDR)', category: 'Sensor', render: 'ldr', support: 'visual', ref: 'LDR',
    supportNote: 'Its resistance depends on light level and is used in analog divider circuits, which the logic simulator does not solve. Placement only.',
    desc: 'Light-dependent resistor (GL5528 type): about 10 k\u03a9 in room light, over 1 M\u03a9 in the dark. Non-polarised.', pins: P(`1:1:pas 2:2:pas`), fp: rowFp(2, 2) });

  /* ---- Outputs ---- */
  def({ type: 'LCD1602', name: 'LCD 16\u00d72 (HD44780)', category: 'Display', render: 'lcd', support: 'visual', ref: 'LCD',
    supportNote: 'The HD44780 controller (commands, character RAM, timing) is not modelled. Placement and wiring only.',
    desc: 'Character LCD, 2 lines of 16 characters, HD44780 controller, 16-pin header: 1 VSS, 2 VDD, 3 V0 (contrast), 4 RS, 5 RW, 6 E, 7-14 D0-D7, 15 A (backlight +), 16 K (backlight \u2212).',
    pins: P(`1:VSS:gnd 2:VDD:pwr 3:V0:pas 4:RS:in 5:RW:in 6:E:in 7:D0:io 8:D1:io 9:D2:io 10:D3:io 11:D4:io 12:D5:io 13:D6:io 14:D7:io 15:A:pas 16:K:pas`), fp: rowFp(16) });
  def({ type: 'SPEAKER', name: 'Speaker 8 \u03a9 (28 mm)', category: 'Output', render: 'speaker', support: 'visual', ref: 'LS',
    supportNote: 'A speaker needs an AC audio signal and current, which the logic simulator does not model. Use the active buzzer for an audible logic output.',
    desc: 'Miniature 8 \u03a9, 0.5 W speaker. Drive it through a transistor or an audio amplifier, never straight from a logic output.', pins: P(`1:+:pas 2:-:pas`), fp: rowFp(2, 4) });
  def({ type: 'MOTOR_DC', name: 'DC motor (small, 3-6 V)', category: 'Output', render: 'motor', simAs: 'BUZZER', support: 'partial', ref: 'M',
    supportNote: 'Logic-level model: shown spinning while + is driven HIGH and \u2212 LOW (e.g. through a transistor). Speed, current and back-EMF are not modelled. On a real board a motor needs a driver transistor and a flyback diode.',
    desc: '130-size brushed DC motor. Reversing the polarity reverses the direction.', pins: P(`1:+:pas 2:-:pas`), fp: rowFp(2, 4) });

  /* ---- Power ---- */
  def({ type: 'BATTERY_9V', name: '9 V battery', category: 'Power', render: 'battery', offboard: true, support: 'visual', ref: 'BT',
    supportNote: 'The simulator has a single 5 V logic supply. A 9 V battery would normally feed a 7805 regulator, which is not simulated either. Placement only: use the 5 V bench supply to power a simulated circuit.',
    desc: 'PP3 9 V battery with snap connector. Terminal 1 = + (red lead), terminal 2 = \u2212 (black lead).', pins: P(`1:+9V:pas 2:-:pas`), fp: null });
  def({ type: 'VCC_TERM', name: '+5 V terminal', category: 'Power', render: 'term1', source: 'vcc', ref: 'TP',
    desc: 'Ideal +5 V source on one hole (a binding-post style power tap). Everything connected to its strip is held at +5 V. Equivalent to wiring that strip to the bench supply +5 V.', pins: P(`1:+5V:pwr`), fp: rowFp(1) });
  def({ type: 'GND_TERM', name: 'Ground terminal (0 V)', category: 'Power', render: 'term1', source: 'gnd', ref: 'TP',
    desc: 'Ground reference on one hole. Everything connected to its strip is held at 0 V. Equivalent to wiring that strip to the bench supply GND.', pins: P(`1:GND:gnd`), fp: rowFp(1) });

  /* ---- Other ---- */
  def({ type: 'XTAL', name: 'Quartz crystal (HC-49)', category: 'Timing', render: 'xtal', support: 'visual', ref: 'Y', props: { freq: 16e6 },
    supportNote: 'A crystal only oscillates inside an analog oscillator circuit, which the logic simulator does not model. For a working clock use the clock generator module.',
    desc: 'HC-49/S quartz crystal, non-polarised. Used with two 22 pF capacitors in a Pierce oscillator (microcontrollers, the CD4060).', pins: P(`1:1:pas 2:2:pas`), fp: rowFp(2, 2),
    variants: [32768, 4e6, 8e6, 16e6].map(f => ({ label: f < 1e6 ? '32.768 kHz' : f / 1e6 + ' MHz', props: { freq: f } })) });
  def({ type: 'OSC_CLK', name: 'Clock generator module', category: 'Timing', render: 'osc', logic: 'TTL', tpd: 10, ref: 'X', props: { freq: 1 },
    desc: 'Ideal square-wave clock source in a full-size DIP-8 oscillator can: pin 1 EN (internal pull-up, LOW stops the output), pin 4 GND, pin 5 OUT, pin 8 VCC. Frequency is a property (1 Hz - 100 kHz), so it also works as a slow lab clock.',
    pins: P(`1:EN:in 4:GND:gnd 5:OUT:out 8:VCC:pwr`), fp: { 1: [0, 0], 4: [3, 0], 5: [3, -3], 8: [0, -3] }, osc: { en: 1, out: 5 },
    variants: [1, 2, 10, 100, 1000, 10000, 100000].map(f => ({ label: (f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz'), props: { freq: f } })) });
  def({ type: 'TERMBLOCK2', name: 'Screw terminal block 2-pin', category: 'Connector', render: 'termblock', support: 'visual', ref: 'J',
    supportNote: 'A connector for off-board wiring. It is drawn and occupies holes, but it is not part of the simulated netlist: connect the circuit with jumper wires instead.',
    desc: '2-way PCB screw terminal, 5.08 mm pitch, 300 V / 10 A. Brings power or signals in from external wires.', pins: P(`1:1:pas 2:2:pas`), fp: rowFp(2, 2) });
  def({ type: 'HEADER8', name: 'Pin header 1\u00d78 (male)', category: 'Connector', render: 'header', support: 'visual', ref: 'J',
    supportNote: 'A connector for modules and Dupont leads. Drawn and occupying holes, but not part of the simulated netlist.',
    desc: 'Single-row 2.54 mm male header, 8 pins. Plugs into the breadboard to connect modules or Dupont jumper leads.',
    pins: P(`1:1:pas 2:2:pas 3:3:pas 4:4:pas 5:5:pas 6:6:pas 7:7:pas 8:8:pas`), fp: rowFp(8) });

  defs.OSC_CLK.pins[0].pullup = true;   // EN has an internal pull-up: leaving it open is correct use

  /* ---------------------------------------------------------------- metadata for every part */
  const GROUP_OF = {
    'Passive': 'Passive components',
    'Diode': 'Semiconductors', 'Transistor': 'Semiconductors', 'Voltage regulator': 'Semiconductors',
    'IC - Logic': 'Integrated circuits', 'IC - Flip-flop': 'Integrated circuits', 'IC - Counter': 'Integrated circuits', 'IC - Decoder': 'Integrated circuits',
    'IC - Multiplexer': 'Integrated circuits', 'IC - Shift register': 'Integrated circuits', 'IC - Timer': 'Integrated circuits', 'IC - Op-amp / comparator': 'Integrated circuits',
    'Input': 'Input', 'Sensor': 'Input',
    'Display': 'Output', 'Output': 'Output', 'LED': 'Output',
    'Power': 'Power',
    'Timing': 'Other', 'Connector': 'Other',
  };
  const GROUPS = [
    { name: 'Power', cats: ['Power'] },
    { name: 'Passive components', cats: ['Passive'] },
    { name: 'Semiconductors', cats: ['LED', 'Diode', 'Transistor', 'Voltage regulator'] },
    { name: 'Integrated circuits', cats: ['IC - Logic', 'IC - Flip-flop', 'IC - Counter', 'IC - Decoder', 'IC - Multiplexer', 'IC - Shift register', 'IC - Timer', 'IC - Op-amp / comparator'] },
    { name: 'Input', cats: ['Input', 'Sensor'] },
    { name: 'Output', cats: ['Display', 'Output'] },
    { name: 'Other', cats: ['Timing', 'Connector'] },
  ];
  // re-file existing parts into the new structure (category names only; types and behaviour unchanged)
  defs.DIODE.category = 'Diode'; defs.LED.category = 'LED';
  const NOTE = {
    NE555: ['partial', 'Astable (free-running) mode only, with the frequency computed from the wired R and C. Monostable and other configurations are flagged, and the output is held LOW.'],
    NPN: ['partial', 'Ideal saturated switch: collector-emitter conducts when the base is driven HIGH (through a resistor) and the emitter is at GND. Gain and current are not modelled.'],
    PNP: ['partial', 'Ideal saturated switch: emitter-collector conducts when the emitter is at +5 V and the base is pulled LOW. Gain and current are not modelled.'],
    CAP_CER: ['partial', 'Only the RC power-on delay (e.g. reset and debounce networks) is modelled. AC coupling and filtering are not simulated.'],
    CAP_ELEC: ['partial', 'Only the RC power-on delay (e.g. reset and debounce networks) is modelled. Reversed polarity is reported as an error.'],
    DIODE: ['partial', 'Ideal one-way logic propagation (anode HIGH pulls the cathode up; cathode LOW pulls the anode down). Forward-voltage drop is not modelled.'],
    BUZZER: ['full', ''], LED: ['full', ''],
  };
  const REF = { RES: 'R', CAP_CER: 'C', CAP_ELEC: 'C', DIODE: 'D', LED: 'LED', BUTTON: 'BTN', DIPSW4: 'SW', SPDT: 'SW', NPN: 'Q', PNP: 'Q', BUZZER: 'BZ', SIP9: 'RN', PSU5V: 'PSU', POT: 'POT' };
  const CONTACT = { BUTTON: 'button', SPDT: 'spdt', DIPSW4: 'dip' };
  defs.NPN.sw = { c: 1, b: 2, e: 3, pol: 'n' }; defs.PNP.sw = { c: 1, b: 2, e: 3, pol: 'p' };
  defs.RES.variants = [100, 220, 330, 470, 1e3, 2.2e3, 4.7e3, 10e3, 47e3, 100e3, 1e6].map(v => ({ label: (v >= 1e6 ? v / 1e6 + 'M' : v >= 1e3 ? v / 1e3 + 'k' : v) + ' \u03a9', props: { value: v } }));
  defs.CAP_CER.variants = [22e-12, 100e-12, 1e-9, 10e-9, 100e-9].map(v => ({ label: v >= 1e-9 ? v * 1e9 + ' nF' : v * 1e12 + ' pF', props: { value: v } }));
  defs.CAP_ELEC.variants = [1e-6, 4.7e-6, 10e-6, 47e-6, 100e-6, 470e-6].map(v => ({ label: +(v * 1e6).toPrecision(3) + ' \u00b5F', props: { value: v } }));
  defs.LED.variants = ['red', 'green', 'yellow', 'blue', 'white', 'orange'].map(c => ({ label: c[0].toUpperCase() + c.slice(1), props: { color: c } }));
  defs.POT.variants = [1e3, 10e3, 100e3].map(v => ({ label: v / 1e3 + 'k \u03a9 trimmer', props: { value: v, pos: 0.5 } }));
  defs.SEG7_CA.variants = defs.SEG7_CC.variants = ['red', 'green', 'blue'].map(c => ({ label: c[0].toUpperCase() + c.slice(1), props: { color: c } }));
  for (const t in defs) {
    const d = defs[t];
    if (!d.group) d.group = GROUP_OF[d.category] || 'Other';
    if (!d.family) d.family = /^74LS/.test(t) ? '74LS' : /^CD4/.test(t) ? 'CD4000' : t === 'NE555' ? 'Timer' : '';
    if (!d.ref) d.ref = REF[t] || (d.category.indexOf('IC') === 0 ? 'U' : d.render === 'seg7' ? 'DS' : 'X');
    if (!d.contact && CONTACT[t]) d.contact = CONTACT[t];
    if (!d.support) { const n = NOTE[t]; d.support = n ? n[0] : 'full'; if (n && n[1]) d.supportNote = n[1]; }
    if (d.support !== 'full' && !d.supportNote) throw new Error('part ' + t + ' needs a supportNote');
  }
  /** Behaviour type used by the engine (identical behaviour reuses an existing model). */
  function simType(d) { return (d && (d.simAs || d.type)) || ''; }
  const SUPPORT = {
    full: { label: 'Simulated', long: 'Full logic model' },
    partial: { label: 'Simplified', long: 'Simulated with a simplified model' },
    visual: { label: 'Visual only', long: 'Placement only (not simulated)' },
  };

  /** Absolute grid positions of all pins of a part instance at (px,py) with rotation rot. */
  function rotate(dx, dy, rot) {
    switch (((rot % 360) + 360) % 360) {
      case 90: return [-dy, dx]; case 180: return [-dx, -dy]; case 270: return [dy, -dx]; default: return [dx, dy];
    }
  }
  /** footprint of an instance. Two-lead parts with spanProp (RES, CAP_*, LED, DIODE) accept props.span
   *  (lead spacing in pitches, leads bent as on a real breadboard). */
  function footprint(type, props) {
    const d = defs[type]; if (!d || !d.fp) return null;
    if (d.spanProp && props && Number.isInteger(props.span) && props.span >= 1) return { 1: [0, 0], 2: [props.span, 0] };
    return d.fp;
  }
  function pinGrid(type, props, px, py, rot) {
    const fp = footprint(type, props); if (!fp) return null;
    const out = {};
    for (const n in fp) { const [dx, dy] = rotate(fp[n][0], fp[n][1], rot || 0); out[n] = [px + dx, py + dy]; }
    return out;
  }

  BB.Parts = { defs, dipFp, rotate, footprint, pinGrid, simType, GROUPS, SUPPORT };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
