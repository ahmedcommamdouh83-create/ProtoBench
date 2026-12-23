# ProtoBench — Architecture Specification (authoritative)

Author: lead engineer. Implementers must follow this document exactly. Do NOT change
electrical decisions, pinouts, geometry or the project file format. If something in here
looks wrong, STOP and report it rather than "fixing" it.

App: browser-based MB-102 breadboard simulator for a TTL digital clock + countdown
stopwatch (university Digital Logic 2 project). Runs from `file://` with no server.

## 0. Hard technical rules

* Plain classic scripts, NO ES modules, NO build step, NO external libraries, NO CDN.
  Every file is wrapped as
  `(function (BB) { ... BB.X = ...; })(typeof window !== 'undefined' ? window.BB : globalThis.BB);`
  `js/core/namespace.js` creates `BB`. Load order is defined in `index.html`.
* `js/core/*` must have ZERO DOM access so it runs in Node for tests
  (`node tests/run.js`). Only `js/ui/*` touches the DOM.
* Units: workspace/board coordinates in **millimetres**. Sim time in **nanoseconds** (JS number).
* Already written (do not modify; read them first):
  * `js/core/geometry.js` — MB-102 geometry, hole names, strips (`BB.Geometry`).
  * `js/core/parts.js` — every part type, pin numbers/names/directions, footprints, and the
    gate/flip-flop/mux tables the models must use (`BB.Parts`).

## 1. Project file format (JSON) — `BB.Project`

```js
{
  format: 'bbsim-1',
  title: 'string',
  boards: [ { id: 'B1', x: 0, y: 0, label: 'optional' } ],        // x,y = top-left in workspace mm
  parts: [ {
      id: 'U1',                       // unique; prefixes: U (IC) R C D LED SW BTN DS Q BZ RN PSU POT
      type: '74LS192',                // key of BB.Parts.defs
      board: 'B1', px: 4, py: 10,     // grid position of pin 1 (pitch units, see geometry.js); omitted for off-board
      rot: 0,                         // 0/90/180/270
      x: 0, y: 0,                     // workspace mm, ONLY for off-board parts (defs[type].offboard)
      props: { ... },                 // merged over defs[type].props (value, span, pos, on[], pressed, label, color)
      label: 'optional text shown on the part (e.g. "SEC UNITS")'
  } ],
  wires: [ {
      id: 'W1',
      a: { hole: 'B1.e12' } | { part: 'PSU1', pin: 1 },
      b: { hole: 'B2.TP3' } | { part: 'PSU1', pin: 2 },
      color: 'red' | 'black' | 'yellow' | 'green' | 'blue' | 'orange' | 'white' | 'purple' | 'gray' | 'brown',
      points: [ {x, y}, ... ]         // optional intermediate bend points (workspace mm)
  } ],
  labels: [ { name: 'CLK_SRC', hole: 'B1.a5' } ],   // named probe points (net names) for the signal panel
  readouts: {                                      // optional: part ids used by UI readout panels
      clock24: ['U..HT', 'U..HU', 'U..MT', 'U..MU', 'U..ST', 'U..SU'],  // 74LS192 ids, MSD first
      clock12: ['U..', 'U..'], ampm: { label: 'PM' },
      clock12ZeroIs: 12,             // optional: value shown when the 12 h counter reads 00
      countdown: ['U..', ... 6 ids],
      displays: ['DS1', ... 'DS7'] }
}
```

Part pin *holes*: a part with `board` occupies holes
`BB.Geometry.holeAt(...BB.Parts.pinGrid(type, props, px, py, rot)[n])` on that board.

`BB.Project` API (core, no DOM):
* `create()` → empty project with one board B1 at (0,0) and a PSU off-board.
* `normalize(p)` → fills defaults, returns p.
* `partPins(p, part)` → `{ [n]: {hole:'B1.e12'} | null }` (null = pin not on a hole, e.g. off-board)
* `validatePlacement(p, partLike)` → `{ ok, errors[] }`: every pin lands on an existing hole,
  no hole occupied by another part's pin, (wires may share holes only if free holes remain —
  a hole holds exactly ONE lead: a part pin or one wire end).
* `holeOccupant(p)` → Map 'B1.e12' → {part, pin} | {wire, end}
* `toJSON(p)` / `fromJSON(str)` with format check and helpful errors.

## 2. Connectivity & netlist — `BB.Netlist`

Static nodes (union-find):
1. Every hole belongs to its strip: `boardId + ':' + BB.Geometry.stripOf(hole)`.
2. A part pin placed in a hole joins that hole's strip.
3. Off-board part pins are their own node `part:<id>:<n>`.
4. Each wire unions its two endpoints (hole strip or part pin node).
5. Part-internal permanent connections: `BUTTON.internal` pairs; `SEG7_*` COM pins 3 & 8 (joined internally).

Result `BB.Netlist.build(project)` →
```js
{ nodes: [...], nodeOfPin: Map('U1.16' -> nodeIdx), nodeOfHole(ref) -> nodeIdx,
  nodeNames: Map(nodeIdx -> 'CLK_SRC') (from project.labels),
  staticErrors: [ {level:'error'|'warning'|'info', code, msg, part?, pin?, node?} ] }
```
Static checks (all must be implemented, with clear messages naming part ids, pin numbers+names and holes):
* IC with VCC/GND pins not reaching a node fed by the PSU (+5V / GND) → error "U7 (74LS192): VCC pin 16 not connected to +5 V".
  (Trace through nodes only; switches/transistors don't count.)
* IC apparently reversed: VCC pin on GND node and GND pin on +5V node → error "U7 appears to be inserted backwards (pin 1 / notch)".
* Two pins of the same part on the same node when not intended (e.g. DIP not straddling the channel) → error.
* Direct short: PSU +5V and GND in the same static node → error "SHORT: +5 V connected directly to GND".
* Two digital outputs (dir 'out') on the same node → warning "output contention".
* Digital input with no possible driver on its node (no output, no supply, no resistor, no switch) → warning "floating input" (TTL reads HIGH).
* Electrolytic reversed (+ on GND node and − on +5V node) → error. LED pins both on supply rails without resistor → warning.
* 555 not in a recognised astable configuration → warning (see §4).
* Part pins not inserted in any hole (on-board part with pins off-board) → error.

## 3. Simulation engine — `BB.Sim`

Event-driven digital simulation at IC-pin level with a simple strength model for passives.
**The displayed time must only ever come from simulated counter ICs and display segments.**

### 3.1 Groups (dynamic nets)
Groups = union of static nodes plus currently-closed dynamic contacts:
* BUTTON pressed: node(pin1) ∪ node(pin3).
* SPDT: pos 0 → COM∪T1, pos 1 → COM∪T2.
* DIPSW4: switch k on → pin k ∪ pin 9−k.
* NPN ON → C ∪ E; PNP ON → E ∪ C (see 3.4).
Recompute groups whenever a contact changes (cheap union-find); then re-resolve all values and
notify every input whose value changed.

### 3.2 Value resolution per group
Values: 0, 1, 'X' (conflict/unknown), 'Z' (undriven). Strengths:
* 3 SUPPLY: PSU +5V (1) / GND (0) when PSU props.on.
* 2 STRONG: digital outputs of powered ICs (0/1), 555 output, capacitor power-on hold (see 3.5).
  74LS47 outputs are open-collector: drive 0 strong when active, otherwise Z.
  74LS48 / CD4511 outputs: strength 2 for both 0 and 1.
* 1 WEAK: through a resistor (RES, SIP9 element, POT segments) from a neighbouring group whose
  strength ≥ 2 (propagate the neighbour's value). Resistors do not propagate weak→weak except:
  iterate resistor propagation to a fixed point allowing chains, max 8 passes, where a weak value
  may propagate further only into a group that has NO other drivers at all (e.g. VCC—1k—LED anode).
Highest strength wins; equal highest strength with different values → 'X' and, if strength ≥ 2,
a runtime 'short/contention' diagnostic (rate-limited, once per group per run). SUPPLY conflict = short.
No driver → 'Z'.

Input reading: TTL input on 'Z' reads 1 (and the static floating warning applies); CMOS input on 'Z' reads 'X'.
'X' read by a model → treat as 0 for counting purposes but propagate 'X' on combinational outputs.

### 3.3 IC power
An IC operates only if its VCC pin group is (1, strength 3) and GND pin group is (0, strength 3).
Otherwise all its outputs are 'Z' and its internal state is reset to 0 when power returns
(power-on state of all registers = 0; 74LS192 Q=0; 74LS74 Q=0).

### 3.4 Models (use the tables in parts.js: gates, ffs, mux, ctrs, dec)
* Gates: NAND, AND, OR, NOR, NOT, NOR4S (`ins[0]` is strobe G: Y = NOT(G AND (A|B|C|D)) ).
  Output change scheduled at t + tpd. Use transport delay (glitches/narrow pulses MUST propagate:
  the clock relies on short async-clear pulses generating carry edges).
* 74LS74: edges on CLK rising; PRE/CLR async active-LOW, both LOW → Q=Qn=1.
* 74LS157: Y = G ? 0 : (S ? B : A).
* 74LS192: exactly as described in its `desc`. Priority: MR (high) > PL (low, Q follows P continuously while low)
  > counting. Count UP on rising edge of UP while DOWN=1; DOWN on rising edge of DOWN while UP=1.
  Next state: up: q==9 → 0 else (q+1)%16; down: q==0 → 9 else q−1.
  TCU = !(Q==9 && UP==0) ; TCD = !(Q==0 && DOWN==0) (combinational, re-evaluated when Q, UP or DOWN changes).
* 74LS393: falling edge on A increments 4-bit; CLR high async clear.
* 74LS90: standard behaviour (÷2 on CKA falling → QA; ÷5 on CKB falling → QB,QC,QD); R0 both high → 0; R9 both high → 9 (QA,QD).
* 74LS47: decode BCD (A LSB) to active-low segments with the real 74LS47 glyphs (6 WITHOUT tail a = c,d,e,f,g;
  9 with tail d OFF — use datasheet patterns incl. 10–15 symbols, 15 = blank). LT=0 → all on.
  BI/RBO pin treated as input; if Z treat HIGH. RBI=0 and value 0 → blank (ripple blanking).
* 74LS48 / CD4511: active-high; CD4511 blanks for 10–15, LE=1 holds latched value.
* NE555: astable only. Determine R1 = series resistance between VCC group and DIS group, R2 between
  DIS and THR, C between THR(=TRIG) group and GND, using RES / POT segments (a POT whose wiper is tied to
  one end acts as a rheostat). t_high = 0.693·(R1+R2)·C, t_low = 0.693·R2·C. First high period is
  Use t_high for the first period too. RESET low → OUT 0. Unpowered → Z. Unrecognised config → OUT 0 + warning.
  Re-evaluate R/C when POT pos changes (live speed trimming).
* Transistors (after each value resolution pass): NPN ON iff value(B)=1 and value(E)=0 (E group must be
  strength 3 GND or ≥2 low); PNP ON iff value(E)=1 with strength 3 and value(B)=0. Changing state → regroup
  → re-resolve (loop until stable, max 4 iterations; if not stable → warning).
* SEG7_CA: segment lit iff COM group value 1 with strength ≥ 2 AND segment pin group value 0 (any strength).
  SEG7_CC: COM value 0 strength ≥ 2 AND segment value 1.
* LED lit iff value(A)=1 and value(K)=0 (any strength). Reverse biased (A=0,K=1) → not lit.
* BUZZER on iff value(+)=1 and value(−)=0 with both strength ≥ 2.
* DIODE: anode group value 1 propagates WEAK 1 to cathode group if undriven; cathode 0 propagates weak 0 to anode.
* Capacitors: no DC path. See 3.5 for power-on hold.

### 3.5 Power-on hold (models the RC debounce networks → gives a real power-on reset)
At power-on (sim start/reset) for each capacitor (CAP_ELEC or CAP_CER) with one pin in a group that is
GND (supply 0) and the other pin in group N, where N contains a resistor to +5V (pull-up of value R) and
no strong driver: drive N = 0 at strength 2 for t = 0.7·R·C, then release. (CTRL pin of 555 excluded.)

### 3.6 Scheduler and real-time
* Binary-heap event queue keyed by (time ns, seq). Events: pin-driver changes, 555 toggles, hold releases.
* `step(dtNs)` processes all events with time ≤ now+dt and advances `now`. Cap events per call
  (e.g. 3,000,000); report `lagging=true` if capped.
* UI calls `advanceRealTime(dtMs)` each animation frame → `step(dtMs*1e6*timeScale)`.
  `timeScale` ∈ {0.1, 1, 10, 100, 1000}.

### 3.7 Public API (`new BB.Sim.Simulator(project)`)
```js
sim.start()            // build netlist, static checks, power-on; state='running' (refuses to start if
                       // there are 'error' level static diagnostics unless force=true — the UI shows them)
sim.pause(); sim.resume(); sim.stop(); sim.reset()   // reset = power cycle (all registers 0, hold restarts)
sim.state              // 'stopped'|'running'|'paused'
sim.now                // ns
sim.timeScale
sim.advanceRealTime(ms)
sim.step(ns)
sim.setPartProp(partId, key, value)   // button pressed, spdt pos, dip on[], pot pos, psu on → regroup / 555 retime
sim.groupValueAtHole('B1.e12')        // {v:0|1|'X'|'Z', s:0..3, name?}
sim.pinValue(partId, n)
sim.namedSignals()      // [{name, v, s}] from project.labels
sim.partView(partId)    // {lit:{a:true,...}} for SEG7, {lit:true} LED, {on:true} buzzer, {q:7} 74LS192/393,
                        // {powered:bool} for ICs
sim.diagnostics()       // static + runtime list
sim.onChange(cb)        // called (throttled by UI) when visible things change
sim.stats()             // {events, eventsPerSec, lagging}
```
Determinism: no Math.random in core.

## 4. Testing (core)
`tests/run.js` loads core files in Node and runs all `tests/*.test.js` (tiny assert harness, no deps).
Must include unit tests for: geometry (830 holes, strips), netlist (strip/rail/wire connectivity,
channel isolation), every IC model truth table / sequence (esp. 74LS192 up/down/load/clear/TCU/TCD timing,
74LS47 glyphs), 555 frequency within 1 % of formula, power checks, floating input, reversed IC, short.

## 5. UI (js/ui/*) — summary (details in UI agent brief)
SVG workspace (mm units, pan/zoom), realistic MB-102 boards with all 830 holes, realistic parts per
`render` kind, real wires with endpoints in holes/pins, library panel with search + drag-to-place,
rotate/move/delete, properties panel (pinout table + desc), wire tool with color, bend points, delete,
undo/redo, clear, save/load (JSON download/upload + localStorage autosave in try/catch),
simulation controls, diagnostics panel (click → highlight), signal panel (named signals with live 0/1),
probe tool, readouts (clock from `readouts.clock24/clock12/ampm`, countdown from `readouts.countdown`,
and "what the 7-segment displays show" decoded from `sim.partView` of `readouts.displays`), buzzer sound
(WebAudio, try/catch), hit-testing of holes by geometry math (not one DOM listener per hole).
