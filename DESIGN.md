# Circuit design: 7-board version (lead engineer)

The design uses only fixed-function 74LS MSI/SSI chips and the NE555. The gate-level source is stage 1 of `tools/gen_circuit.js`.

## Clock source
* **555 #1 (≈ 1 Hz):** R1 = 10 kΩ. R2 is the 100 kΩ trimmer used as a rheostat, set to 68 kΩ. C = 10 µF.
* **555 #2 (≈ 105 Hz, for testing):** R1 = 1 kΩ, R2 = 68 kΩ, C = 0.1 µF.
* The **SPEED** SPDT selects which oscillator drives `CLK_SRC`.

## Shared up/down counters (6 × 74LS192)
The cascades are wired permanently:
* TCU → UP of the next counter (the carry chain)
* TCD → DOWN of the next counter (the borrow chain)

A 74LS192 counts on one clock input only while its other clock input is HIGH. So whichever chain is not being used stays HIGH by itself.

Only the first stage is steered by `MODE`:
* `SU.UP = SEC_CLK + MODE`. In clock mode this is the seconds clock; in stopwatch mode it stays HIGH.
* `SU.DOWN = NAND(RUN, CLK_SRC)`. When the countdown is not running it stays HIGH; while running it counts on every falling edge of CLK_SRC.

### Clock mode (counting up)
* **Seconds tens and minutes tens, mod 6.** `N6 = NAND3(Q1, Q2, NOT MODE)`. At 6 it clears the tens counter through MR. The rising edge of N6 at the end of the clear is the carry to the next digit. The `NOT MODE` input is a guard: it stops count-down glitches (4 → 3 passing through 0110) from clearing the digit.
* **Hours, mod 24.** `DET24 = HT.Q1 · HU.Q2` clears both hour counters.
* **Pulse select (74LS157, S = SET).** The minutes and hours clocks come either from the carries or from the SET MIN / SET HOUR buttons. The button signals idle HIGH, so flipping the SET switch makes no false edge. While SET is on, the seconds clock is held HIGH.

### Stopwatch mode (counting down)
* **Start value.** Press RESET, set RUN|SET to SET, use SET HOUR and SET MIN, then return to RUN.
* **Borrow 00 → 59.** A tens digit that reaches 9 is reloaded with 5: `PL = NAND(Q0, Q3)`, with P0..P3 hard-wired to 0101.
* **Zero detect.** 6 × NOR4 (74LS25), then 2 × NAND4, then NOR, gives `ALLZ`.
* **Run control.** `RUN = MODE · START · NOT SET · NOT ALLZ`. The count stops exactly at 00:00:00.
* **Expiry latch (74LS74).** D = MODE·START·NOT SET, clocked on the rising edge of ALLZ. It is cleared by BUZZ STOP, by RESET, or by TIMEOUT.
* **Buzzer timer (74LS393).** It counts 8 cycles of CLK_SRC, about 8 s at normal speed. The buzzer is driven through a BC547.

## 12-hour display
* A mod-12 counter (2 × 74LS192) counts the same hour pulses. It is cleared at 12 and on RESET. Its value 00 is displayed as **12** by the `Z12` gating.
* 2 × 74LS157 select which hours are shown, with S = `SHOW24 = M24 + MODE`. Stopwatch mode always shows the raw counters.
* `PM = HT.Q1 + HT.Q0 · (HU.Q1 + HU.Q2 + HU.Q3)`.
* The **A/P display**: segments a, b, e, f, g go to GND through 330 Ω; segment c goes to PM through 330 Ω (so it lights for "A" only). Its COM is fed through a BC557 whose base is driven from SHOW24, so the display is off in 24-hour and stopwatch modes.

## Display path
Counters, then the hour muxes (for the two hour digits), then 6 × 74LS47, then 330 Ω per segment, then 6 common-anode displays.

## Inputs and reset
* Each push button has a 10 kΩ pull-up, a 10 µF capacitor and a 74LS14. The output is HIGH while the button is pressed.
* At power-on the RC network makes a real power-on RESET.
