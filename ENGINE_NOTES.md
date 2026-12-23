# Simulation engine notes

Files: `js/core/project.js`, `netlist.js`, `models.js`, `sim.js` (+ `tests/`). Run `node tests/run.js`.

## Models (BB.Models, table driven from parts.js)
74LS00/02/04/08/10/14/20/25/32 (3-valued gates, transport delay `tpd`), 74LS74 (rising edge, async PRE/CLR, both low -> Q=Qn=1),
74LS157, 74LS192 (MR > PL > count, TCU/TCD combinational), 74LS393 (falling edge, CLR high), 74LS90 (R9 > R0 > count),
74LS47 (open collector, datasheet glyphs 0-15, LT/BI/RBI), 74LS48 (active high), CD4511 (LE latch, blank 10-15, LT, BL),
NE555 (astable only; R1/R2/C found by `Netlist.analyze555`, series chains and parallel resistors reduced, POT segments
whose ends are in the same node are ignored). Passives, switches, LED, BUZZER, SEG7_*, transistors are handled in sim.js.
Unpowered IC: outputs Z; on re-power registers = 0 (74LS192 Q=0, 74LS74 Q=0, 555 restarts HIGH).
74LS47 9 is drawn without segment d, per SPEC (see "spec remarks").

## Simulation model
* Static nodes (union-find of strips, wires, part-internal joins) from `BB.Netlist.build`; dynamic groups = nodes joined
  by closed contacts (pressed button, SPDT, DIP switch, ON transistor). Values 0/1/X/Z, strengths 0..3.
* Drivers are IC output pins, PSU pins and capacitor "hold" pseudo pins. Equal-strength conflict -> X + contention
  diagnostic (rate limited, once per driver set). Weak values (strength 1) cross resistors/diodes into driver-less groups,
  chains up to 8 passes. Resistor-connected groups form components that are re-resolved together.
* Event queue: binary heap keyed (time ns, seq). Pure transport delay: every output change is scheduled; only repeats of
  the last scheduled value are skipped, so narrow glitch pulses propagate (async-clear carry generation is tested).
* Power: an IC runs only with VCC group (1, strength 3) and GND group (0, strength 3).
* Transistors: ON state evaluated from group values, regroup loop (max 4, else warning TRANSISTOR_UNSTABLE).
* Power-on hold (SPEC 3.5): evaluated on dynamic groups, so rails/wires across boards are fine. A capacitor with one lead in
  a GND group and the other in a group with a direct resistor to +5 V and no IC output, no supply, not a 555 CTRL pin, holds
  that group at strength 2 / value 0 for 0.7*R*C. Restarts on `reset()` and when the PSU is switched on again.
* `step(ns)` runs events up to now+ns, capped by `sim.eventCap` (default 3e6) -> `stats().lagging`, `now` then stops at the last
  processed event. `advanceRealTime(ms)` = step(ms*1e6*timeScale).

## API additions beyond SPEC 3.7
* `start(force)` accepts `true` or `{force:true}`; returns boolean.
* `pinValue(part, n)` returns the scalar 0|1|'X'|'Z'; `pinState(part, n)` returns {v,s}.
* `watchPin(part, n, cb)` / `watchHole(ref, cb)`: cb(timeNs, v, s) on every group value change; call after start(); returns unsubscribe.
* `partView`: SEG7 `{lit:{a..g,dp}}`; LED `{lit}`; BUZZER `{on}`; 74LS192 `{q,powered}`; 74LS393 `{q,q1,q2}`; 74LS74 `{q1,q2,q:[..]}`;
  74LS90 `{q}` (QA + 2*count of QB..QD); decoders `{lit:'abc..'}`; NE555 `{out,running,freq}`; any IC `{powered}`.
* `setPartProp` writes into `project.parts[].props` (so the saved project keeps switch/pot positions).
* Static diagnostics codes: NO_VCC, NO_GND, REVERSED_IC, SHORT, PINS_SHORTED, CONTENTION, OUTPUT_ON_SUPPLY, FLOATING_INPUT,
  UNUSED_GATE_INPUT (info), CAP_REVERSED, LED_NO_RESISTOR, NE555_CONFIG, PIN_NOT_INSERTED, NOT_ON_BOARD, HOLE_CONFLICT, WIRE_END.
  Runtime ones carry `runtime:true` (CONTENTION, SHORT, NE555_CONFIG, TRANSISTOR_UNSTABLE).
* Pin direction 'io' (74LS47/48 BI/RBO) is an input that reads HIGH when open and never gets a floating warning.

## Limitations
* 555: astable only, first HIGH period = t_high, timing network read from static nodes (switches inside it are ignored).
* No analogue behaviour: resistor values only matter for the 555 and the power-on hold; no LED/buzzer current limits, no
  Schmitt hysteresis (74LS14 is a plain inverter), no setup/hold timing checks, unknown (X) counts as 0 in sequential parts.
* Transistors are ideal saturated switches. Diodes only propagate weak levels.
* Power-up races are real: e.g. QA wired to CKB of a 74LS90 ripples one count at power-on (reset it with R0).

## Universal catalog and model registry (v2)

* **Behaviour type.** `BB.Parts.simType(def)` returns `def.simAs || def.type`. The netlist and the kernel branch on
  the behaviour type only, so a new part with identical behaviour (74HC00 vs 74LS00 logic, slide vs toggle switch,
  panel vs trimmer potentiometer) reuses an existing model without new engine code.
* **Support levels.** Every definition has `support: 'full' | 'partial' | 'visual'`; `partial` and `visual` require a
  `supportNote`. `visual` parts are skipped by `Netlist.build` (their holes still count for occupancy). Diagnostics:
  `NOT_SIMULATED` (info), or `NOT_SIMULATED_CONNECTED` (warning) when the part shares strips with, or is wired to,
  simulated parts.
* **Model registry.** `BB.Models.register(name, test(def), Class)`. Models extend `Base`, read with `sim.rd(pin)` and
  drive with `sim.drive(pin, v, delayNs)`; timed models use `sim.schedule(t, 1, inst.idx, gen)` and implement
  `toggle(gen)` (as the NE555 and the clock generator do). Registered: gates (incl. XOR/XNOR), D flip-flops
  (active-LOW 74LS74 and active-HIGH CD4013), 74LS157, 74LS393, BCD-to-7-segment decoders, 74x138, 74LS151, 74LS164,
  74HC595, CD4017, clock generator, 74LS192, 74LS90, NE555.
* **Generic contacts and switches.** `def.contact` (`button` | `spdt` | `dip` | `keypad`) drives contact grouping;
  `def.sw = {c, b, e, pol}` describes an ideal transistor switch (NPN/PNP and MOSFETs with their own pin orders);
  `def.source = 'vcc' | 'gnd'` makes a one-pin ideal supply terminal; `def.internal` joins pins permanently (inductor as a DC short).
* **Workspace operations** live in `js/core/project_ops.js` (blank projects, non-overlapping board placement, removing a
  board with its parts and wires, validated part placement) and are shared by the UI and the Node tests.
