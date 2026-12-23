/* Learn section content: short engineering notes + guided experiments that open example projects. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};

  const A = [];
  const art = (track, id, title, summary, html, example) => A.push({ track, id, title, summary, html, example });

  /* ---------------------------------------------------------------- Fundamentals */
  art('Fundamentals', 'breadboard-basics', 'How a breadboard is connected',
    'Strips, rails and the centre channel of an MB-102 board, and why ICs straddle the gap.', `
<p>A solderless breadboard is a grid of spring contacts on a 2.54 mm (0.1") pitch. The MB-102 used here has <b>830 tie points</b>: 630 in the terminal area and 200 in four power rails.</p>
<h3>Terminal strips</h3>
<p>Each of the 63 columns is split into two strips of five holes: rows <code>a–e</code> above the centre channel and rows <code>f–j</code> below it. All five holes of one strip are connected. The two halves of a column are <b>not</b> connected across the channel.</p>
<h3>Power rails</h3>
<p>The red (+) and blue (−) rows along the top and bottom run the full length of the board. The top and bottom rails are separate: connect them with two jumpers before you start. In the simulator, hover any hole to see its strip in the status bar.</p>
<h3>Why ICs straddle the channel</h3>
<p>A DIP chip is 0.3" wide, the same as the channel. When it straddles the gap, every pin lands in its own strip and keeps four free holes for wires. A chip placed fully on one side would short its opposite pins together. The simulator flags that as an error before it runs.</p>
<div class="note"><b>Habit worth keeping:</b> wire VCC and GND for every chip first, colour-coded red and black, before any signal wire.</div>`, 'led-basics');

  art('Fundamentals', 'ohms-law', 'Ohm\u2019s law and the LED resistor',
    'Choose a current-limiting resistor for an LED from the supply and forward voltage.', `
<p>An LED is a diode. Once its forward voltage <code>V<sub>F</sub></code> is reached, its current rises very steeply. Without a resistor it would draw as much current as the supply allows. A series resistor sets the current instead.</p>
<div class="formula">R = (V<sub>supply</sub> − V<sub>F</sub>) / I<sub>LED</sub></div>
<p>For a red LED (V<sub>F</sub> ≈ 2.0 V) on 5 V with a 330 Ω resistor:</p>
<div class="formula">I = (5 − 2.0) V / 330 Ω ≈ 9 mA</div>
<p>This is comfortably bright and well below a typical 20 mA rating. The resistor dissipates <code>P = I²R ≈ 27 mW</code>, so a ¼ W part is plenty.</p>
<h3>Reading the bands</h3>
<p>330 Ω is <b>orange–orange–brown</b> (3, 3, ×10), usually with a gold 5 % band. Select a resistor in the simulator to see its bands in the Properties panel.</p>
<h3>Polarity</h3>
<p>The anode (long leg, pin 1) goes towards +. The cathode (flat side, pin 2) goes towards GND. A reversed LED simply stays dark.</p>`, 'led-basics');

  art('Fundamentals', 'logic-gates', 'TTL logic levels and gates',
    'What counts as HIGH and LOW for 74LS chips, truth tables, and why unused inputs are tied.', `
<p>74LS (low-power Schottky TTL) chips run from 5 V. Their thresholds are fixed by the datasheet:</p>
<table><tr><th></th><th>LOW</th><th>HIGH</th></tr><tr><th>Input accepts</th><td>≤ 0.8 V</td><td>≥ 2.0 V</td></tr><tr><th>Output guarantees</th><td>≤ 0.5 V</td><td>≥ 2.7 V</td></tr></table>
<p>The gap between output and input levels is the <b>noise margin</b>, which is what keeps digital circuits reliable.</p>
<h3>NAND is universal</h3>
<p>Any logic function can be built from NAND gates alone. Tie both inputs of a NAND together and it becomes an inverter. Feed a NAND output into that inverter and you get AND.</p>
<table><tr><th>A</th><th>B</th><th>NAND</th><th>AND</th></tr><tr><td>0</td><td>0</td><td>1</td><td>0</td></tr><tr><td>0</td><td>1</td><td>1</td><td>0</td></tr><tr><td>1</td><td>0</td><td>1</td><td>0</td></tr><tr><td>1</td><td>1</td><td>0</td><td>1</td></tr></table>
<h3>Floating inputs</h3>
<p>An unconnected TTL input usually reads HIGH, but it picks up noise and is slow. Tie unused inputs to a rail. The simulator flags floating inputs as warnings before it runs.</p>
<div class="note"><b>Real-hardware note:</b> the examples light LEDs from a HIGH output for clarity. A real 74LS output sinks far more current than it sources (I<sub>OL</sub> = 8 mA, I<sub>OH</sub> = 0.4 mA). On a physical board, wire the LED and resistor from +5 V into the output so it lights on LOW, or drive it through a transistor.</div>`, 'logic-gates');

  /* ---------------------------------------------------------------- Timing */
  art('Timing and memory', 'timer-555', 'The 555 timer in astable mode',
    'Charge and discharge of a timing capacitor, and the frequency and duty-cycle formulas.', `
<p>In astable mode the 555 charges a capacitor through R1 + R2 and discharges it through R2 alone. The capacitor voltage swings between ⅓ and ⅔ of V<sub>CC</sub>, and the output toggles at each threshold.</p>
<div class="formula">t<sub>high</sub> = 0.693 · (R1 + R2) · C<br>t<sub>low</sub> = 0.693 · R2 · C<br>f = 1.44 / ((R1 + 2·R2) · C)</div>
<p>With R1 = 10 kΩ, R2 = 47 kΩ, C = 10 µF: t<sub>high</sub> ≈ 0.40 s, t<sub>low</sub> ≈ 0.33 s, f ≈ 1.38 Hz, duty cycle ≈ 55 %.</p>
<h3>Wiring checklist</h3>
<ul><li>Pin 2 (TRIG) and pin 6 (THR) are tied together, to the capacitor.</li><li>Pin 4 (RESET) is tied HIGH. LOW stops the oscillator.</li><li>Pin 5 (CTRL) has a 10 nF capacitor to GND for stability.</li><li>The electrolytic capacitor's + lead goes to THR and its − lead to GND.</li></ul>
<p>The simulator computes the frequency from the R and C actually wired to the chip. Change R2 and the blink rate follows.</p>`, 'blinker-555');

  art('Timing and memory', 'flip-flops', 'Debouncing and the D flip-flop',
    'Why a push button needs filtering, and how a D flip-flop becomes a toggle.', `
<p>A mechanical contact bounces for a few milliseconds when pressed, so a counter fed straight from a button can see several edges per press.</p>
<h3>RC + Schmitt trigger</h3>
<p>A 10 kΩ pull-up and a 10 µF capacitor form an RC filter with τ = R·C = 0.1 s, which smooths the bounce. The 74LS14 Schmitt-trigger inverter has two thresholds (hysteresis), so a slowly changing voltage still produces one clean edge.</p>
<h3>D flip-flop as a toggle</h3>
<p>The 74LS74 copies D to Q on each <b>rising</b> clock edge. Connect Q̅ back to D and every edge stores the opposite of the current state, so the output toggles once per press. This is a divide-by-two, the building block of ripple counters.</p>
<p>PRE and CLR are active-LOW asynchronous inputs: tie them HIGH when they are not used.</p>`, 'toggle-ff');

  /* ---------------------------------------------------------------- Counting and display */
  art('Counting and display', 'counters', 'Synchronous decade counters (74LS192)',
    'Up/down BCD counting, the clock-input rule, clear and load, and cascading digits.', `
<p>The 74LS192 is a synchronous up/down BCD counter: its outputs Q0–Q3 count 0 to 9 in binary.</p>
<ul><li>It counts <b>up</b> on a rising edge at UP (pin 5) while DOWN (pin 4) is HIGH, and <b>down</b> on a rising edge at DOWN while UP is HIGH. The unused clock input must therefore idle HIGH.</li>
<li>MR (pin 14) is an active-HIGH asynchronous clear: tie it LOW for normal counting.</li>
<li>PL (pin 11) is an active-LOW asynchronous load from P0–P3: tie it HIGH when it is not used.</li></ul>
<h3>Cascading</h3>
<p>TCU (pin 12) goes LOW while the counter is at 9 and UP is LOW. Its rising edge as the count wraps to 0 clocks the next digit. Wire TCU to the next stage's UP, and TCD to its DOWN for counting down.</p>
<h3>Other moduli</h3>
<p>For mod-6 (the tens of seconds) detect the count 6 with a gate and drive MR. The counter clears within nanoseconds, so 6 is never seen on the display. The digital clock project uses exactly this technique.</p>`, 'decade-counter');

  art('Counting and display', 'seven-segment', 'Driving a 7-segment display',
    'Common-anode vs common-cathode, active-LOW decoders, and per-segment resistors.', `
<p>A 7-segment display is seven LEDs (a–g) plus a decimal point that share one common pin.</p>
<table><tr><th>Type</th><th>Common pin</th><th>Segment lights when</th><th>Decoder</th></tr><tr><td>Common anode</td><td>+5 V</td><td>pin is pulled LOW</td><td>74LS47</td></tr><tr><td>Common cathode</td><td>GND</td><td>pin is driven HIGH</td><td>74LS48, CD4511</td></tr></table>
<p>The 74LS47 has <b>active-LOW open-collector outputs</b>: an output that should light a segment sinks current to GND.</p>
<h3>One resistor per segment</h3>
<p>Put a 330 Ω resistor in series with every segment, not one in the common line. With a single shared resistor the brightness would change with the number of lit segments: an 8 would look dimmer than a 1.</p>
<h3>Control inputs</h3>
<p>LT (lamp test) and RBI (ripple blanking) are active-LOW: tie them HIGH. BI/RBO can be left open because it has an internal pull-up.</p>`, 'bcd-decoder');

  /* ---------------------------------------------------------------- Using the simulator */
  art('Using the simulator', 'using-simulator', 'Workbench workflow and diagnostics',
    'From a blank project to a validated, running circuit, and what every check and support level means.', `
<h3>Create and lay out</h3>
<ol><li><b>New project</b> always starts blank. Choose one breadboard with an unwired 5 V supply, one breadboard only, or an empty canvas.</li>
<li><b>Add breadboard</b> places another MB-102 in the next free position without overlapping. Drag a board by its edge to move it, or select it and choose Remove board (its parts and wires go with it, and Ctrl+Z brings them back).</li>
<li>Wires can run between boards: carry the supply rails across with two jumpers, exactly as on the bench.</li></ol>
<h3>Build</h3>
<ol><li>Drag a part from the library. Pin 1 snaps to the nearest hole: a green outline means valid, red means blocked. Open the arrow next to a resistor, capacitor or LED to drag a specific value or colour.</li><li>Press <code>W</code> for the wire tool (the Jumper wire entry in the library). Click a hole, click empty space to add bends, then click the target hole.</li><li><code>R</code> rotates, <code>Ctrl+D</code> duplicates, <code>Del</code> deletes, and <code>Ctrl+Z</code> / <code>Ctrl+Y</code> undo and redo. Select a part to edit its value, colour or frequency.</li></ol>
<h3>Support levels</h3>
<p>Every component is marked <b>Simulated</b> (full logic model), <b>Simplified</b> (simulated with a stated limitation, such as the 555 being astable-only or a transistor being an ideal switch) or <b>Visual only</b> (op-amps, regulators, LCDs, crystals, connectors). Visual-only parts are left out of the netlist completely. Diagnostics list them, and warn when one shares strips with the simulated circuit, because that part of the circuit cannot behave as on a real board.</p>
<h3>Run</h3>
<p>Press <b>Start</b>. Editing is locked while the simulation runs, but you can click switches and buttons and turn trimmers. The <b>Speed</b> menu scales simulated time from ×0.1 to ×1000 without changing the circuit.</p>
<h3>Debug</h3>
<ul><li><b>Probe</b> (<code>P</code>): hover any hole to read HIGH, LOW, Z (floating) or X (conflict).</li><li><b>Signals</b>: named nets update live.</li><li><b>Diagnostics</b>: click an entry to highlight its location on the board.</li></ul>
<h3>What the checks catch</h3>
<p>Missing VCC or GND on an IC, an IC inserted backwards, a +5 V to GND short, a DIP that does not straddle the channel, floating inputs, two outputs driving one net (contention), a reversed electrolytic capacitor, and an incorrectly wired 555.</p>
<h3>Model limits</h3>
<p>The simulation works at pin level and is event-driven, with real propagation delays. The 555 is behavioural (astable only), transistors are ideal switches, and there is no analog voltage solving. Treat the results as a logic check, not a SPICE run.</p>`, null);

  art('Using the simulator', 'digital-clock', 'Example case study: the TTL digital clock',
    'How the 7-board CSE236N clock shares six up/down counters between clock and countdown.', `
<p>The full project builds a 24 h / 12 h clock and a countdown stopwatch on seven MB-102 boards, using 37 fixed-function TTL chips and 458 wires.</p>
<h3>Clock source</h3>
<p>Two NE555 oscillators give about 1 Hz (normal) and about 105 Hz (test). An SPDT switch selects which one drives the counters.</p>
<h3>Shared counters</h3>
<p>Six 74LS192s form the HH:MM:SS chain. In clock mode they count up. In stopwatch mode the same chips count down, because only the first stage is steered by MODE.</p>
<ul><li>Seconds tens and minutes tens are mod 6: a NAND detects 6 and clears the digit through MR.</li><li>Hours are mod 24: HT.Q1 · HU.Q2 clears both hour counters.</li><li>In countdown mode, a tens digit that underflows to 9 is reloaded with 5 through PL, giving the 00 → 59 borrow.</li></ul>
<h3>Display</h3>
<p>The counters drive six 74LS47s, then 330 Ω per segment, then six common-anode displays. 74LS157 multiplexers switch the hour digits between the 24 h counters and a separate mod-12 counter.</p>
<div class="note">Open the project, then use <b>Speed ×1000</b> with the FAST switch to watch a full 24-hour rollover in seconds.</div>`, 'clock');

  UI.Content = {
    articles: A,
    tracks: Array.from(new Set(A.map(a => a.track))),
    article(id) { return A.find(a => a.id === id) || null; },
    features: [
      ['layers', 'Real MB-102 geometry, any number of boards', 'Every hole, strip, rail and the centre channel match a physical 830-point board. Add boards as you need them and wire across them.'],
      ['wave', 'Event-driven logic engine', 'Pin-level TTL simulation with real propagation delays, so even the narrow clear pulses inside counters are simulated.'],
      ['shield', 'Pre-flight diagnostics', 'Catches shorts, missing power, reversed chips, floating inputs and output contention before you power anything.'],
      ['probe', 'Probe and live signals', 'Hover any hole to read its logic level, or watch named nets update live in the Signals panel.'],
      ['chip', Object.keys(BB.Parts.defs).length + ' datasheet-accurate parts', '74LS, 74HC and 4000-series logic, counters, shift registers, the NE555, displays, inputs and passives, each with its real pinout and a clear simulation-support label.'],
      ['folder', 'Your workspace', 'Save several projects in the browser, reopen them later, and export or import JSON files to share with classmates.'],
    ],
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
