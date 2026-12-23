# ProtoBench — virtual electronics lab

**Build, wire and simulate breadboard circuits in your browser.**

ProtoBench is a virtual electronics laboratory for designing and testing circuits before building them on a real
breadboard. Every project starts from an empty MB-102 board: add as many boards as you need, drag components from a
library of 82 parts with their real pinouts, and connect them with jumper wires exactly as you would on the bench.

Before you run anything, ProtoBench checks your circuit for the mistakes students make most often: missing power or
ground, short circuits, chips inserted backwards, floating inputs and LEDs without a resistor. Then the event-driven
simulator brings it to life. Flip switches, press buttons, probe any hole for HIGH or LOW, and watch LEDs and
7-segment displays respond in real time.

Every component is clearly labelled as fully simulated, simplified, or visual only, so the simulator never pretends to
model something it doesn't. Ready-made examples, from a single LED to a complete digital clock, show working circuits
you can open, study and modify, and short lessons explain the theory behind each one.

Free, open source, and it runs entirely in your browser. No server, no install.

![tests](../../actions/workflows/tests.yml/badge.svg)

## Run it

* **Online:** https://ahmedcommamdouh83-create.github.io/ProtoBench/ (GitHub Pages: Settings → Pages → Branch `main`, folder `/ (root)`).
* **Single file:** open `dist/ProtoBench.html` in Chrome, Edge or Firefox. It is self-contained and works offline.
* **Source version:** open `index.html`. It loads the scripts in `js/`.

## Sections

| Section | Route | What it is |
|---|---|---|
| Home | `#/home` | Workflow, features, component groups, examples and learning resources |
| Simulator | `#/simulator` | The workbench: parts library, canvas, properties, readouts, diagnostics, signals |
| Components | `#/components/<type>` | Searchable catalog: pinouts, specifications, values and variants, simulation support, **Place in simulator** |
| Learn | `#/learn/<id>` | Short engineering notes, each with a guided experiment that opens a working circuit |
| Projects | `#/projects` | Example projects by topic (LED circuits, 555 timer, logic gates, counters, complete projects) |
| My Workspace | `#/workspace` | Projects saved in this browser: open, rename, duplicate, export, import, delete |

## Workflow

1. **New project** (toolbar or Home). Name it and choose how it starts: *one breadboard and a 5 V bench supply*,
   *one breadboard only*, or an *empty canvas*. A new project never contains any circuitry.
2. **Add breadboard** as often as needed. New boards go to the next free grid position and never overlap boards or the
   supply. Drag a board by its edge to move it; select it and choose **Remove board** to delete it together with its parts
   and wires (undo with Ctrl+Z). Pan with the mouse, zoom with the wheel, **Fit** (F) shows everything.
3. **Browse the library** (left panel, grouped like the Components page) or the Components page.
4. **Place components**: drag a part onto a board and pin 1 snaps to a hole (green = valid, red = invalid). Open the arrow
   next to resistors, capacitors, LEDs, inductors, potentiometers and oscillators to drag a specific value or colour.
   **R** rotates, **Ctrl+D** duplicates, **Del** deletes.
5. **Connect pins** with jumper wires: **W** (or the *Jumper wire* library entry), click a hole or terminal, click to add
   bends, click the target hole. Wires may connect different boards.
6. **Configure values**: select a part to edit its value, colour, frequency, switch positions or label. The properties
   panel lists every pin by number and name with its live logic level.
7. **Validate**: the Diagnostics panel updates as you edit (see the checks below).
8. **Run the simulation**: **Start**, then click switches, buttons and keypad keys or turn potentiometers. **Probe** (P)
   reads any hole; **Signals** shows named nets; **Speed** scales simulated time ×0.1 … ×1000.
9. **Save** (Ctrl+S) to My Workspace, or **Export** (Ctrl+Shift+S) a `.bbsim.json` file. The session is autosaved.

Breadboard connectivity follows the real MB-102: the 5 holes of each column half (a–e, f–j) are connected, the two
halves are not connected across the channel, and each rail row is continuous.

## Components and simulation support

The catalog (`js/core/parts.js`) has 82 components in seven groups: Power, Passive components, Semiconductors,
Integrated circuits (74LS, 74HC, CD4000, NE555, op-amps/comparators), Input, Output, and Other (timing, connectors).
Every part has its real pin count and numbering, a pinout, a description and a reference designator.

Each part declares how it is simulated, and the UI shows it everywhere (library, Components page, properties panel):

| Level | Meaning | Examples |
|---|---|---|
| **Simulated** | Complete logic-level model (pin states, propagation delay, diagnostics) | 74LS/74HC/CD4000 gates, 74x138, 74LS151, 74LS164, 74HC595, CD4013, CD4017, 74LS192/393/90, decoders, switches, keypad, LEDs, 7-segment displays, clock generator, ±terminals |
| **Simplified** | Simulated, with the simplification stated on the part | NE555 (astable only), transistors and MOSFETs (ideal switches), capacitors (power-on RC hold only), diodes (no forward drop), inductor (DC short), DC motor |
| **Visual only** | Placed, wired and drawn, but **excluded from the netlist** | LM741, LM358, LM393, LM339, 7805, LM317, LCD 16×2, speaker, 9 V battery, LDR, crystal, terminal block, pin header |

Visual-only parts never affect a simulation: their pins are treated as unconnected and diagnostics list them. If one
shares strips with (or is wired to) the simulated circuit, a warning says that this part of the circuit will not behave
as on a real board.

### Checks

Before and while running, the simulator reports: missing VCC/GND on an IC, an IC inserted backwards, +5 V to GND shorts
(including through an inductor), a DIP not straddling the channel, two leads in one hole, wires to nothing, floating
inputs (TTL reads HIGH, CMOS reads unknown), output contention, outputs tied to a rail, a reversed electrolytic
capacitor, an LED without a series resistor, a wrong 555 configuration, and placement-only parts.

## Example projects

Examples are optional starting points that open as their own project (Projects page or the **Examples** button):

* **LED circuits:** LED and current-limiting resistor; LED chaser (555 + CD4017)
* **555 timer:** astable LED blinker
* **Logic gates:** NAND and AND gates; half adder (74LS86 + 74LS08)
* **Counters & displays:** BCD to 7-segment decoder; decade counter with display; debounced button and toggle flip-flop
* **Complete projects:** countdown timer (9 → 0, two boards); Digital Clock + countdown stopwatch (CSE236N, 7 boards)

Every example is generated by `tools/gen_examples.js` on real holes and verified in the simulator (`npm test`).

### Digital Clock example

7 MB-102 boards, 37 TTL chips, 458 wires. The clock and the countdown share the same six 74LS192 up/down counters.

| Control (on the boards) | Where | Function |
|---|---|---|
| `SPEED N\|F` switch | B1 | NORMAL ≈ 1 Hz 555, FAST ≈ 105 Hz 555 (for testing) |
| `CLK\|STOPW` switch | B1 | Clock mode (counters count up) or stopwatch mode (the same counters count down) |
| `12H\|24H` switch | B1 | 12-hour mode turns on the A/P display (clock mode only) |
| `RUN\|SET` switch | B1 | SET freezes the seconds and routes the SET HOUR / SET MIN buttons to the counters |
| `STOP\|START` switch | B1 | Runs or pauses the countdown |
| SET HOUR, SET MIN, SEC RESET buttons | B2 | Manual setting |
| BUZZ STOP button | B2 | Silences the buzzer (it also stops by itself after about 8 s) |
| RESET button | B2 | Clears all counters (also at power-on through the RC network) |
| 100 kΩ trimmer | B1 | Fine-tunes the 1 Hz oscillator while running |

Countdown: set CLK|STOPW to STOPW and press RESET; set RUN|SET to SET, use SET HOUR / SET MIN, return to RUN; set
STOP|START to START. The original 13-board design is kept in `tools/gen_circuit_13boards.js`.

## Project layout

```
index.html, css/app.css
js/core/   geometry.js (MB-102), parts.js (catalog), project.js (file format), netlist.js, models.js, sim.js,
           project_ops.js (blank projects, boards, placement)                      ← no DOM, runs in Node
js/ui/     rendering, wires, editing, panels, simulation controls, shell.js (router), pages.js,
           workspace_store.js (multi-project storage), thumbnail.js, content.js (Learn articles)
js/circuit/examples.js        generated example circuits (run npm run examples)
js/circuit/clock_circuit.js   generated Digital Clock example
tools/gen_examples.js         examples: placement on real holes, wiring, behavioural verification
tools/gen_circuit.js          Digital Clock design (gate level) + placement + wiring generator
tools/test_circuit.js         Digital Clock acceptance test
tools/bundle.js               builds dist/ProtoBench.html
tests/                        Node unit tests (node tests/run.js) + Playwright UI tests (tests/ui_*.py)
docs/                         SPEC.md, ENGINE_NOTES.md, HARDWARE_REPORT.md, TEST_REPORT.md, DESIGN.md
```

### Adding a component

1. Add a `def({...})` to `js/core/parts.js`: pins (`n:name:dir`), footprint, category, description.
2. Choose its support level. Reuse an existing behaviour with `simAs` only when the behaviour is identical; give a
   `support: 'partial'` part a `supportNote` saying what is simplified; anything the engine cannot model honestly is
   `support: 'visual'`.
3. For a new logic model, write a class (see `Base` in `js/core/models.js`) and `BB.Models.register(name, test, Class)`.
   The model reads inputs with `sim.rd(pin)` and drives outputs with `sim.drive(pin, v, delayNs)`.
4. Add a renderer to `js/ui/part_render.js` (or reuse one), add a unit test in `tests/`, and run `npm test`.

## Development

You need Node.js 18 or newer. There are no npm dependencies.

```bash
npm test            # unit tests + Digital Clock acceptance test + example-circuit verification
npm run examples    # regenerate js/circuit/examples.js (fails if any example misbehaves in the simulator)
npm run generate    # regenerate js/circuit/clock_circuit.js from tools/gen_circuit.js
npm run bundle      # rebuild dist/ProtoBench.html
```

The browser tests (`tests/ui_*.py`) need Python with Playwright and Chrome. `tests/ui_workbench_test.py` covers the
blank-project workflow, boards, the catalog and examples; `tests/ui_shell_test.py` covers routing and My Workspace.
GitHub Actions runs the Node tests on every push (`.github/workflows/tests.yml`).

## Simulation model (limitations)

Digital simulation at pin level, event-driven with real propagation delays (7–200 ns), on a single 5 V supply domain.
Passives use a strength model: supply > IC output > through-resistor. There is no analog voltage or current solving,
no Schmitt hysteresis and no setup/hold-time checking. More detail is in `docs/ENGINE_NOTES.md`.

## License

MIT. See `LICENSE`.
