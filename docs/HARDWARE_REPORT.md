# Hardware inventory: 7-board design

The counts below are the parts that are placed and wired in the simulator. They come from `docs/inventory.json`, which `tools/gen_circuit.js` generates.

## 1. What changed compared with the original shopping list, and why

| # | Change | Why |
|---|---|---|
| 1 | **The clock and the countdown share the same 6 × 74LS192 up/down counters.** Clock mode counts up; stopwatch mode counts down. | This removes 6 × 74LS192, 6 × 74LS157 (display mode muxes), 6 DIP switches and 3 SIP networks, which is about 120 breadboard columns. It is the only way to fit 7 boards. All requirements in the PDF are still met. |
| 2 | **The countdown start value is set with the same SET HOUR / SET MIN / SEC RESET buttons** (RUN\|SET switch = SET). | No DIP switches are needed. |
| 3 | **Borrow 00 → 59:** a tens digit that reaches 9 is reloaded with 5. Its P inputs are hard-wired to 0101. | No load mux is needed. |
| 4 | **The mod-6 detectors are gated with clock mode (+1 × 74LS10).** | The simulation found a real hazard: counting down 4 → 3 (0100 → 0011) can pass through 0110 for a few ns. That glitch would clear the digit and make a false carry. |
| 5 | **The 12h counter is mod 12 and uses only the asynchronous clear. 00 is displayed as 12.** | The earlier 12/01 load had a race. |
| 6 | **AM/PM is combinational:** `PM = hour ≥ 12`. | It stays correct after manual setting, and it saves 2 × 74LS74. |
| 7 | **Placement:** pull-ups, debounce and timing capacitors, 555 R1, LEDs, the buzzer and the A/P segment resistors go directly from the IC pin's strip into the power rail. Segment resistors sit next to the display pins. | Saves board space and wires. |

**Difference in use:** while you are in stopwatch mode the clock does not keep time. To return to clock mode, press RESET and set the time again. The PDF does not require the clock to keep running during stopwatch use.

## 2. Inventory (7-board design)

| Part | 7-board design | Original list | Δ |
|---|---|---|---|
| NE555 | 2 | 2 | 0 |
| 74LS192 | 8 | 14 | **−6** |
| 74LS157 | 3 | 9 | **−6** |
| 74LS47 | 6 | 6 | 0 |
| 74LS74 | 1 | 3 | −2 |
| 74LS393 | 1 | 1 | 0 |
| 74LS14 | 1 | 1 | 0 |
| 74LS25 | 4 | 3 | **+1** |
| 74LS00 | 1 | 3 | −2 |
| 74LS08 | 2 | 2 | 0 |
| 74LS04 | 1 | 1 | 0 |
| 74LS32 | 4 | 1 | **+3** |
| 74LS02 | 1 | 1 | 0 |
| 74LS10 | 1 | 1 | 0 |
| 74LS20 | 1 | 1 | 0 |
| **ICs total** | **37** | ~50 | **−13** |
| 7-segment common-anode display | 7 | 7 | 0 |
| Active buzzer, NPN BC547, PNP BC557 | 1 each | 1 each | 0 |
| LEDs (power, stopwatch mode, expired) | 3 | 3 | 0 |
| SPDT switches (speed, mode, 12/24, run/set, start) | 5 | 5 | 0 |
| Push buttons (set hour, set min, sec reset, buzz stop, reset) | 5 | 5 | 0 |
| 4-position DIP switch | **0** | 6 | **−6** |
| 10 kΩ × 8 SIP network | **0** | 3 | **−3** |
| Resistor 330 Ω | 48 | 49 | −1 |
| Resistor 10 kΩ | 6 | 15 | −9 |
| Resistor 1 kΩ | 6 | 6 | 0 |
| Resistor 68 kΩ | 1 | 1 | 0 |
| Trimmer 100 kΩ | 1 | 1 | 0 |
| Capacitor 10 µF electrolytic | 6 | 6 | 0 |
| Capacitor 0.1 µF ceramic | 40 | 50 | −10 |
| Capacitor 470 µF electrolytic | 2 | 2 | 0 |
| **MB-102 breadboards** | **7** | 8–10 | −1 to −3 |
| Jumper wires | 458 | 1 kit | |

**To buy in addition to the original list:** 3 × 74LS32 and 1 × 74LS25.
**No longer needed:** 6 × 74LS192, 6 × 74LS157, 2 × 74LS74, 2 × 74LS00, 6 DIP switches and 3 SIP networks.

## 3. Board map

| Board | Contents |
|---|---|
| B1 | Both NE555 oscillators with their R/C into the rails, the 1 Hz trimmer, the 5 switches, the power LED and 5 gate chips |
| B2 | 5 push buttons with RC debounce, 74LS14, 74LS74 expiry latch, 74LS393 buzzer timer, buzzer, NPN driver, LEDs and 1 gate chip |
| B3 | The 6 shared 74LS192 up/down counters and 1 gate chip |
| B4 | The 12h counter (2 × 74LS192), 12/24 hour muxes, pulse-select mux and 1 gate chip |
| B5 | The 6 × 74LS47 and 1 gate chip |
| B6 | Control logic gates and the A/P PNP driver |
| B7 | The 7 displays with all segment resistors |

The previous design with separate counters (13 boards, 49 ICs, clock keeps running during stopwatch use) is kept in `tools/gen_circuit_13boards.js`. It is still tested: 34/34 pass.
