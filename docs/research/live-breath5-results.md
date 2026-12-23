Confirm run (scored once): [51295821494](https://github.com/vocalotl/vocalotl/actions/runs/51295821494) at 4ecce34, attempt 1, 2026-12-23. No rerun, no recovery.

# Results: live breathiness round 5, a faster "Too noisy" (2026-12-23)

**Breathiness: ALL PASS.** The new rule R replaces the old rule V60 in the app. When a room gets louder and stays so, "Too noisy" shows after about 13 s instead of 54.
**Resonance: NOT ALL PASS.** The gate stays shut and the live resonance dots stay hidden.

Read this with it:
- **We changed what counts as an error after round 4 had failed.** By round 4's old limits, one of its six checks would still be over: rooms at 20 dB, +2.6 points, bound +3.9
  against 3.
- **N2, the rule that failed round 4, was not judged here, but its pooled figures are close to R's** (below). So much of this pass is the new definition of an error, not the new rule.
- **The gain is for noise that rises and stays.** With noise in spells of 8 to 20 s, "Too noisy" comes and goes 2.3 to 2.6 times a minute (V60 0.1 to 0.2), and badly wrong readings fall by under 2 points.
- **For people who rarely pause it is still late in 78 %** (V60 over 95 %).
- **"Too noisy" also goes away late for many:** with audible breaths for about half of the people, and for about three quarters of those who rarely pause, much as with V60.
- **Audible breaths cost 1 to 3 points more "Too noisy"** in a quiet room, for people who breathe without silence around it or in a room with echo.

Pre-registration: `prereg-live-breath5.md` with its two amendments (`frozen5.json` sha256 `7656b9d7…efc1`). 240 fresh speakers (120 F, 120 M, Common Voice 28.0) and 12 new places (ARTE), one
recording each. Files of the run: `live-breath5-confirm` and `live-breath5-confirm-resonance`. Every update's voice over noise is the app's own (0 differ). Counts are
rounded down to tens. Shares of people late to set or clear are printed as "under 5" below 5 %, their bound then as "under 10", and as "over 95" above 95 %, so that no small group can be worked out.

## Breathiness: every criterion
R = `N2:r12/0.01/6`. "Minus V60" is in points. `Bound` is the upper end of a one-sided 95 % interval. Each kind of noise is judged by itself.

| | | Kind | Speakers | Mean | Bound | Limit | |
|---|---|---|---|---|---|---|---|
| **A1** | Set later than 20 s or never, % | rooms | 220 | 7 | 11 | 25 | pass |
| | | voices | 240 | under 5 | under 10 | 10 | pass |
| | | hum | 240 | under 5 | under 10 | 10 | pass |
| | | tone | 240 | under 5 | under 10 | 10 | pass |
| | | rooms, with breaths | 210 | under 5 | under 10 | 25 | pass |
| **A2** | A reading in clearly loud noise from 15 s after the rise on, minus V60 | rooms | 220 | -67.5 | -65.0 | -50 | pass |
| | | voices | 240 | -76.5 | -74.5 | -50 | pass |
| | | hum | 230 | -73.2 | -70.9 | -50 | pass |
| | | tone | 230 | -61.0 | -58.4 | -50 | pass |
| | The same itself, % | voices | 240 | 4.3 | 5.3 | 10 | pass |
| | | hum | 240 | 0.2 | 0.3 | 10 | pass |
| | | tone | 240 | 0.3 | 0.7 | 10 | pass |
| **A3** | Readings over 1.3 dB off in a room change, minus V60 | rooms | 230 | -6.2 | -5.5 | 0 | pass |
| | | voices | 230 | -7.8 | -7.0 | 0 | pass |
| | | hum | 230 | -2.6 | -2.1 | 0 | pass |
| | | tone | 230 | -4.0 | -3.6 | 0 | pass |
| **A4** | Cleared later than 20 s or never, % | rooms | 240 | 6 | 9 | 10 | pass |
| | | voices | 240 | under 5 | under 10 | 10 | pass |
| | | hum | 230 | under 5 | under 10 | 10 | pass |
| | | tone | 230 | under 5 | under 10 | 10 | pass |
| **B1** | Steady: a reading in clearly loud noise, minus V60 | rooms | 230 | +0.7 | +1.6 | +2 | pass |
| | | voices | 240 | +0.1 | +0.2 | +2 | pass |
| | | hum; tone | 240; 240 | 0.0; 0.0 | 0.0; 0.0 | +2 | pass; pass |
| **B2** | Steady: "Too noisy" when clearly quiet, minus V60 | rooms | 230 | +0.4 | +0.9 | +2 | pass |
| | | voices | 230 | 0.0 | +0.3 | +2 | pass |
| | | hum | 230 | +0.3 | +0.7 | +2 | pass |
| | | tone | 230 | +0.2 | +0.4 | +2 | pass |
| **B3** | Steady: changes a minute, minus V60 | rooms | 240 | -0.23 | -0.18 | +0.10 | pass |
| | | voices | 240 | -0.14 | -0.11 | +0.10 | pass |
| | | hum | 240 | -0.20 | -0.16 | +0.10 | pass |
| | | tone | 240 | -0.18 | -0.14 | +0.10 | pass |
| **C1** | "Too noisy", clean, minus V60 | | 220 | -0.1 | +0.4 | +2 | pass |
| **C2** | Breaths 15; 20 dB under the voice: "Too noisy", minus V60 | own pauses | 230; 230 | +0.2; +0.3 | +0.5; +0.5 | +2 | pass; pass |
| | | silent edges | 240; 240 | +0.4; +0.4 | +0.7; +0.8 | +2 | pass; pass |
| | | no edges | 240; 240 | +1.4; +2.7 | +1.9; +3.4 | +5 | pass; pass |
| | | echo | 240; 240 | +1.9; +3.2 | +2.6; +3.8 | +5 | pass; pass |
| | The same: changes a minute, minus V60 | own pauses | 240; 240 | -0.02; -0.02 | +0.02; +0.02 | +0.25 | pass; pass |
| | | silent edges | 240; 240 | +0.11; +0.12 | +0.16; +0.19 | +0.25 | pass; pass |
| | | no edges | 240; 240 | +0.25; +0.59 | +0.34; +0.72 | +1 | pass; pass |
| | | echo | 240; 240 | +0.31; +0.68 | +0.40; +0.81 | +1 | pass; pass |
| **C3** | People who rarely pause, room 30 dB: "Too noisy", minus V60 | | 70 | -1.2 | +0.15 | +5 | pass |
| **D1** | Noise in spells: "Too noisy" when clearly quiet, minus V60 | rooms; voices | 240; 240 | +0.8; +0.7 | +1.1; +0.9 | +5 | pass; pass |
| **D2** | The same: changes a minute | rooms; voices | 240; 240 | 2.34; 2.55 | 2.42; 2.64 | 3 | pass; pass |

Closest to their limits: A4 in rooms (9 of 10 %), D2 with voices (2.64 of 3), B1 in rooms (+1.6 of +2).

**Reported, not judged.** The first draft's limit for A2 in rooms (a reading in at most 25 % of the loud time): 13.6 %, bound 15.7, inside. Round 4's measure, wrong side of 28 dB minus V60 in points:

| | 30 dB (limit +2) | 20 dB (limit +3) | 15 dB (limit +2) |
|---|---|---|---|
| rooms, mean (bound) | +0.3 (0.7) | **+2.6 (3.9), over** | +0.8 (1.8) |
| voices | +0.1 (0.3) | +0.8 (1.5) | 0.0 (0.0) |

## V60, N2 and R side by side

| | V60 | N2 | R |
|---|---|---|---|
| Seconds to "Too noisy" after a rise, median: rooms; voices; hum; tone | 54.2; 54.0; 54.0; 54.0 | 12.8; 12.4; 12.8; 12.8 | 12.6; 12.0; 12.8; 12.8 |
| Later than 20 s or never, % | over 95; over 95; over 95; over 95 | 10; under 5; under 5; under 5 | 7; under 5; under 5; under 5 |
| Seconds until it clears again, median | 7.6; 8.2; 8.4; 8.6 | 7.6; 7.8; 8.0; 8.2 | 7.6; 7.8; 8.0; 8.2 |
| Readings over 1.3 dB off, whole room change, % | 14.2; 14.9; 3.6; 7.1 | 8.4; 7.2; 1.0; 3.1 | 8.0; 7.1; 1.0; 3.1 |
| The same in steady noise, % | 7.7; 5.3; 0.3; 4.4 | 7.8; 5.6; 0.3; 4.4 | 7.8; 5.6; 0.3; 4.4 |
| Steady noise: "Too noisy" when clearly quiet, % | 4.6; 2.9; 1.9; 2.2 | 5.0; 3.0; 2.2; 2.4 | 5.0; 3.0; 2.2; 2.4 |
| Steady noise: changes a minute | 0.96; 0.85; 0.98; 1.19 | 0.73; 0.72; 0.78; 1.01 | 0.74; 0.72; 0.78; 1.01 |
| People who rarely pause: late, % | over 95 | 78 | 78 |
| Noise in spells, rooms; voices: changes a minute | 0.15; 0.14 | 2.15; 2.45 | 2.34; 2.55 |
| the same: a reading when clearly loud, % | 96.5; 96.1 | 71.0; 69.6 | 66.1; 67.3 |
| the same: readings over 1.3 dB off, % | 22.8; 23.3 | 21.5; 21.9 | 21.2; 21.7 |
| Quiet room, breaths 20 dB under, no edges; echo: "Too noisy", % | 2.8; 2.6 | 5.3; 5.8 | 5.5; 5.8 |

- Against N2, R is better mostly in rooms: late 7 instead of 10 %, a reading in the loud time 13.6 instead of 15.9 %.
- One other talker, 15 dB under the voice: no rule sees it. 18 % of the readings are more than 1.3 dB off with all three.

## By place
Set late in tenths of the people (as %), median seconds to "Too noisy". No counts.

| | V60 | N2 | R |
|---|---|---|---|
| **Rooms:** balcony over a road | 90; 52.0 | 10; 12.7 | under 5; 12.4 |
| church before a service | 100; 53.8 | 10; 12.4 | 10; 11.6 |
| library | 100; 54.0 | under 5; 13.0 | under 5; 12.8 |
| **living room, loud television** | 90; 56.6 | 20; 13.6 | **20; 13.0** |
| open plan office | 100; 54.3 | under 5; 12.6 | under 5; 12.1 |
| **Voices:** cafe 1 | 90; 53.2 | under 5; 12.0 | under 5; 11.2 |
| cafe 2 | 100; 54.0 | under 5; 12.6 | under 5; 12.6 |
| second church | 100; 53.9 | 10; 12.6 | 10; 11.9 |
| dinner party | 100; 55.1 | under 5; 12.3 | under 5; 11.7 |
| food court 1 | 100; 54.4 | under 5; 12.8 | under 5; 12.2 |
| food court 2 | 90; 53.0 | under 5; 12.4 | under 5; 12.2 |
| station | 100; 54.0 | under 5; 12.7 | under 5; 12.6 |

The living room with a television is the hard place, as expected: in steady noise R still shows a reading in 16 % of its clearly loud time (V60 13 %).

## Resonance, R at 30 dB: every criterion
Shift of the shown dots, percent brighter for the noise. `Size` is |mean| + 1.96 SE.

| | Kind | Who | Speakers | Mean | Size | Limit | |
|---|---|---|---|---|---|---|---|
| **R1** | rooms | everyone | 220 | +1.39 | 1.76 | 1 | **FAIL** |
| | | women | 110 | +0.73 | 1.20 | 1 | **FAIL** |
| | | men | 110 | +2.04 | 2.60 | 1 | **FAIL** |
| | voices | everyone | 190 | +1.31 | 1.70 | 1 | **FAIL** |
| | | women | 90 | +0.71 | 1.18 | 1 | **FAIL** |
| | | men | 90 | +1.92 | 2.52 | 1 | **FAIL** |
| | hum | everyone; women; men | 160; 80; 80 | -0.05; +0.18; -0.28 | 0.27; 0.46; 0.60 | 1 | pass; pass; pass |
| | tone | everyone; women; men | 180; 90; 90 | +0.23; -0.08; +0.54 | 0.51; 0.47; 0.93 | 1 | pass; pass; pass |

| | "Too noisy" in clearly quiet time, minus V60 at 30 dB, points | Speakers | Mean | Bound | Limit | |
|---|---|---|---|---|---|---|
| **R2** | rooms | 230 | +1.1 | +1.7 | +2 | pass |
| | voices | 230 | +0.8 | +1.6 | +2 | pass |
| | hum | 230 | +0.7 | +1.6 | +2 | pass |
| | tone | 230 | +0.3 | +1.0 | +2 | pass |

- V60 at 30 dB is no better: rooms +1.8 %, voices +1.6 %.
- By place, percent ± 95 % (no counts): balcony -0.7 ± 0.4, church +1.2 ± 0.5, library +2.0 ± 0.7, living room +2.1 ± 1.3, office +2.4 ± 0.8; cafe 1 +2.1 ± 1.1, cafe 2 +1.7 ± 1.2, second church
  +1.0 ± 0.9, dinner +1.4 ± 1.7, food court 1 +0.8 ± 0.9, food court 2 +1.5 ± 0.9, station +0.9 ± 0.7.
- This run opens no gate for the dots, and no new limit follows from these figures.

## Forecast against outcome

| | Forecast | Came out |
|---|---|---|
| Breathiness, all criteria | 45 % | **passed** |
| Resonance, all criteria | under 2 % | **failed** |
| Rooms set late | 8 to 20 % | 7 %, just better |
| Voices; hum and tone set late | 1 to 5 %; under 3 % | all under 5 % |
| Hard places | television, office talk | television yes, office no |
| Over round 4's old limits | rooms at 20 and 15 dB | rooms at 20 dB only |

## Decision, as registered
- **Breathiness:** R replaces V60 at 28 dB, in a separate build with its own review. It is in the app since 2026-12-23 (`crates/dsp/src/roomnoise.rs`).
- **Resonance:** no gate. The dots stay hidden.
- The 240 speakers and the 12 places are used now. Nothing is tuned on them.

## Limits
- Noise is mixed digitally: nobody speaks up over it, and no phone suppresses it. Breaths and echo are synthetic.
- One recording a place, so the bounds are too narrow for "any place".
- A reading between 24 and 26 dB has a real cost that only A3 counts.
- "Late" and "wrong" are as the app shows them, after its 1 s hold, with an update every 0.2 s of audio.

Explore figures: runs [51291104816](https://github.com/vocalotl/vocalotl/actions/runs/51291104816), [51291123664](https://github.com/vocalotl/vocalotl/actions/runs/51291123664) and
[51291143464](https://github.com/vocalotl/vocalotl/actions/runs/51291143464).
