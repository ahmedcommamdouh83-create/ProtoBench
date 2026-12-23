# Final test report

Every result below was actually run on the delivered code. Raw outputs are in
`docs/test_engine_output.txt` and `docs/test_circuit_output.txt`.

## 1. Engine unit tests — `node tests/run.js` → **43 / 43 pass**

| Area | What is checked |
|---|---|
| MB-102 geometry | 830 holes; strips, rails, the channel isolation |
| Netlist | Strip, rail and wire connectivity; off-board terminals; named nets |
| Gates | Truth tables for 74LS00/02/04/08/10/14/20/25/32 |
| 74LS192 | Up/down counting, carry and borrow (TCU/TCD), parallel load, MR priority, ripple 00→99 |
| Narrow pulses | A mod-6 async clear generates exactly one carry per 6 clocks |
| Other sequential and decoder parts | 74LS74, 74LS157, 74LS393 and 74LS90; 74LS47 → CA display glyphs 0–15; 74LS48 / CD4511 → CC display |
| NE555 | 0.986 Hz and 105 Hz within 1 % of the formula; live retiming from the trimmer |
| Transistors | PNP switches the display COM; NPN drives the buzzer |
| Static errors | Missing VCC/GND, reversed IC, a VCC–GND short (direct and through rails), floating input, DIP not straddling the channel, pin not inserted, contention, reversed electrolytic |
| RC power-on hold | About 70 ms, including through rails and wires across boards |
| Performance | 6-counter chain at 100 kHz for 1 s of simulated time runs in about 0.1 s wall time |

## 2. Full-circuit acceptance — 7-board design: `node tools/test_circuit.js` → **42 / 42 pass**

The complete project (7 boards, 171 parts, 37 ICs, 458 wires) runs headless through the engine.
Every reading comes from the simulated counters and the LED segments.

**Clock mode**

| Area | Result |
|---|---|
| Power-on | 00:00:00, 12h shows 12, AM, A/P display off |
| Counting | Counts from the 1 Hz 555 (98–99 counts in 100 s) |
| Speed | FAST ≈ 105 Hz |
| Rollover | 23:59:59 → 00:00:00 |
| 12h display | Hours and the A/P letter match the 24h counter all day (12 A, 12 P, 01 P) |
| Manual setting | Set hour and set minute work; seconds are frozen; seconds reset works; 23 → 00 wrap |
| Leaving SET | No false minute is added |

**Stopwatch mode (same counters)**

| Area | Result |
|---|---|
| Idle | Counters are frozen while stopped; the A/P display is off |
| Start value | Set with the buttons |
| Borrows | 00:01:00 → 00:00:59, 01:00:00 → 00:59:59, 10:00:00 → 09:59:59 |
| End of count | Stops at 00:00:00 with no wrap to 99 |
| Expiry | The latch sets and the buzzer turns on |
| Buzzer | Turns off by itself after about 8 s; the BUZZ STOP key silences it |
| Pause | STOP pauses the count |

**Back to clock mode**

| Area | Result |
|---|---|
| RESET | Clears to 00:00:00 with 12h = 12 |
| After a stopwatch run | The clock counts up again and the 12h display is correct |

There are zero static errors and zero warnings on the complete circuit.

The **13-board reference design** (separate counters) still passes 34 / 34 (`docs/test_circuit_13boards_output.txt`).

## 3. Browser UI tests (Playwright, Chrome) — **60 checks pass, 0 console errors**

* **`tests/ui_test.py` (20):** place IC, invalid placement refused, wire create, bend and delete, undo/redo, rotate, move, duplicate, board add/remove, save/load roundtrip.
* **`tests/ui_run_test.py` (18):** start / pause / stop / reset, editing lock, switch / button / DIP / pot interaction, probe, diagnostics modal.
* **`tests/ui_test2.py` (22):** properties editing, autosave and restore, zoom and pan, wire end drag, PSU terminal wiring.
* **Lead review (`tests/review/`):** the full circuit loads and runs, and the readouts and displays are consistent. The single-file bundle `dist/…html` was also checked: it loads and runs with no errors.

## 4. Review rounds (issues found and fixed)

0. **7-board design — count-down hazard.** While counting down 4 → 3 (0100 → 0011), the counter can pass through 0110 for a few ns. The mod-6 detector caught this glitch, cleared the digit and gave a false carry (00:00:40 → 00:01:09). Fixed by gating the mod-6 detectors with clock mode (74LS10). The same hazard exists on real hardware.

1. **Generator net-name collision.** The DIP preset nets and the display-mux outputs were both named `DSU0…`, which shorted a 157 output onto the pull-ups. Renamed, and a generator check was added: no output may share a net with a switch contact or pull-up.
2. **12h counter load race.** The P inputs changed about 20 ns before PL was released, so the counter loaded 01 instead of 12. Redesigned as a mod-12 counter using async clear, with 00 displayed as 12.
3. **74LS47 glyph for 6.** The real 74LS47 draws 6 without segment a (the 74LS247 adds the tail). Corrected, and the tests were updated.
4. **74LS47 BI/RBO.** It was reported as a floating input. It is an input with an internal pull-up, so it is now classed `io` with no warning.
5. **UI 12h readout.** It now uses the circuit's 00 → 12 rule (`readouts.clock12ZeroIs`).

## 5. Known limitations

* The pan/zoom frame rate on the full 13-board circuit was measured at about 24 fps in headless software rendering. It should be higher with a GPU, but that was not tested.
* The simulation is digital and behavioural (see README).
* Not exercised by automated tests: wire-tool Backspace, right-click cancel, Ctrl+S.
