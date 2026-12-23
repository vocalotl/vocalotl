# Results: live breathiness round 4, a faster "Too noisy" and the clean offset (2026-12-23)

**Summary.** **A fails, B passes.** The faster rule N2 met 31 of its 32 checks on 160 fresh speakers, but in the three new places it put 3.3 points more updates on the wrong side
than the app's rule (upper bound; limit 3). As registered, one failed check is enough: **the app keeps the 60 s rule (V60)**, and "Too noisy" still shows about 55 s after a room gets louder.
The clean offset with +0.71 dB is -0.01 dB (bias bound 0.10, limit 0.35): **the live constant may become +0.71 dB instead of +1.36.**

Pre-registration: `prereg-live-breath4.md` with Amendment 1 and Note 1. Explore, 80 speakers: there and in `bench/livebreath4/results/`. Pooled figures only; per-speaker traces stay in the private release `cv-livebreath4`.
Counts of speakers are rounded down to tens, shares of people are whole percents ("under 5" below 5 %, "over 95" above 95 %), so that no small group can be worked out. The upper bound of a share "under 5" is given as "under 10".

## Confirm (160 speakers, 80 F + 80 M, Common Voice 28.0)

Confirm run (scored once): 51222303584 at 39799c2 (run attempt 1; the guard passed twice; all jobs succeeded; no rerun). Artifact `live-breath4-confirm` (`confirm4.txt`, sha256 a290309f…c29c).
All 160 speakers were scored, and every update's voice-over-noise figure is the app's own (0 differ). V60 is the app's rule, N2 the rule under test (`P3:0.3:4:j6:l6:q12/0.01/3:s1:h2`), both as shown after the app's 1 s hold. "Late" is after 20 s or never.

### A: the rule. **Fail** (31 of 32 checks met)

| | Check | Speakers | Mean | Bound | Limit | |
|---|---|---|---|---|---|---|
| **A1** | Set late, %: rooms | 120 | 19 | 26 | 35 | pass |
| | babble | 160 | 6 | 10 | 15 | pass |
| | hum | 150 | under 5 | under 10 | 15 | pass |
| | tone | 150 | under 5 | under 10 | 15 | pass |
| **A2** | Cleared late, %: rooms | 120 | under 5 | under 10 | 15 | pass |
| | babble | 160 | under 5 | under 10 | 15 | pass |
| | hum | 150 | under 5 | under 10 | 15 | pass |
| | tone | 150 | under 5 | under 10 | 15 | pass |
| **A3** | Changes a minute minus V60: 20 dB | 160 | -0.208 | -0.150 | 0 | pass |
| | 30 dB | 150 | -0.051 | -0.004 | +0.10 | pass |
| | 15 dB | 160 | -0.056 | -0.018 | +0.10 | pass |
| **A4** | Wrong side minus V60, points: 30 dB | 150 | +0.3 | +0.6 | +2 | pass |
| | 20 dB | 160 | +1.4 | +2.0 | +3 | pass |
| | 15 dB | 160 | +0.6 | +0.9 | +2 | pass |
| | rooms at least 3 dB from the line | 160 | +0.1 | +0.1 | +2 | pass |
| **A5** | Noisy share minus V60, points, clean speech | 130 | 0.0 | 0.0 | +2 | pass |
| **A6** | Breaths, noisy share minus V60, points: own pauses, 15; 20 dB | 150; 150 | -0.4; -0.5 | +0.3; +0.4 | +2 | pass; pass |
| | no pauses, silent edges, 15; 20 dB | 160; 160 | +0.1; +0.1 | +0.2; +0.2 | +2 | pass; pass |
| | no pauses, no edges, 15; 20 dB | 160; 160 | +0.4; +1.2 | +0.8; +1.8 | +5 | pass; pass |
| | Breaths, changes a minute minus V60: own pauses, 15; 20 dB | 160; 160 | -0.034; +0.006 | +0.022; +0.029 | +0.25 | pass; pass |
| | no pauses, silent edges, 15; 20 dB | 160; 160 | +0.024; +0.064 | +0.049; +0.119 | +0.25 | pass; pass |
| | no pauses, no edges, 15; 20 dB | 160; 160 | +0.083; +0.361 | +0.142; +0.481 | +1 | pass; pass |
| **A7** | People who rarely pause, noisy share minus V60, points | 30 | 0.0 | 0.0 | +5 | pass |
| **A8** | New places: set late, % | 90 | 20 | 28 | 35 | pass |
| | changes a minute minus V60 | 160 | -0.056 | +0.025 | +0.25 | pass |
| | **wrong side minus V60, points** | 160 | **+2.3** | **+3.3** | **+3** | **FAIL** |

**A4 at 20 dB against 2 points instead of 3: fails** (the bound is 0.020 to three decimals and lies above 0.02). The registered limit is 3.

### B: the clean offset. **Pass**

| | Speakers | Mean, dB | Bias (abs. mean + 1.96 SE) | Limit | |
|---|---|---|---|---|---|
| **B1** clean bias with +0.71 | 150 | -0.007 | 0.105 | 0.35 | pass |

### Set and clear, V60 and N2 side by side

| | Speakers | Set, median s: V60 / N2 | Set late, %: V60 / N2 | Reading still shown from 15 s after the rise, % of shown updates: V60 / N2 | Clear, median s: V60 / N2 | Clear late, %: V60 / N2 |
|---|---|---|---|---|---|---|
| rooms | 120 | 56.6 / **12.8** | over 95 / **19** | 90 / **21** | 5.6 / 5.0 | under 5 / under 5 |
| babble | 160 | 54.6 / **12.8** | over 95 / **6** | 85 / **9** | 7.6 / 7.2 | under 5 / under 5 |
| hum | 150 | 54.0 / **13.0** | over 95 / **under 5** | 76 / **0** | 8.2 / 7.6 | under 5 / under 5 |
| tone | 150 | 54.0 / **13.0** | over 95 / **under 5** | 63 / **0** | 8.4 / 7.8 | under 5 / under 5 |
| new places | 90 | 58.2 / **13.0** | over 95 / **20** | 91 / **32** | 4.6 / 4.6 | under 10 / under 5 |
| room under breaths of 20 dB, silent edges | 130 | 49.8 / **12.0** | over 95 / **7** | 74 / **15** | 17.4 / 16.8 | 39 / 39 |
| room, people who rarely pause | 30 | 55.2 / **17.7** | over 95 / **41** | 71 / **25** | 11.7 / 13.5 | 31 / 38 |

"Too noisy" already shown in the 30 s before the rise: 0.6 to 1.2 % of shown updates with V60, 0.6 to 1.0 % with N2 (people who rarely pause 2.6 and 1.3 %).

### Steady noise, each kind apart (V60 / N2; 140 to 160 speakers a cell)

| | Changes a minute: 30 dB | 20 dB | 15 dB | Wrong side, %: 30 dB | 20 dB | 15 dB |
|---|---|---|---|---|---|---|
| rooms | 1.10 / 1.10 | 2.00 / 1.61 | 1.68 / 1.56 | 1.3 / 1.3 | 12.6 / **17.5** | 6.4 / 8.7 |
| babble | 1.16 / 1.10 | 1.74 / 1.31 | 1.32 / 1.20 | 1.6 / 1.5 | 7.1 / 8.2 | 2.3 / 2.8 |
| hum | 1.22 / 1.22 | 1.03 / 1.03 | 1.35 / 1.35 | 2.1 / 2.7 | 0.1 / 0.2 | 0.0 / 0.0 |
| tone | 1.40 / 1.29 | 1.18 / 1.18 | 2.15 / 2.15 | 2.2 / 2.7 | 0.1 / 0.1 | 0.0 / 0.0 |
| the four kinds together | 1.23 / 1.18 | 1.49 / 1.28 | 1.62 / 1.57 | 1.8 / 2.1 | 4.8 / 6.2 | 1.9 / 2.5 |
| **new places** | 1.15 / 1.13 | 1.73 / 1.62 | 1.78 / 1.74 | 0.9 / 1.0 | 10.0 / **14.3** | 11.0 / **13.7** |

The failed check comes from the new places at 20 dB (+4.3 points) and 15 dB (+2.7). On these speakers the ten other rooms show the same at 20 dB (+4.9) and 15 dB (+2.3). A4 pools them with babble, hum and tone, where N2 differs from V60 by at most 1.1 points, and so stays under its limits.

### Each recording (at least 10 speakers; "-": under 10 speakers in the room change)

| | Set late in tenths of the people (as %): V60 / N2 | Changes to or from "Too noisy" a minute at 20 dB: V60 / N2 |
|---|---|---|
| **New:** field | 100 / 20 | 1.16 / 0.70 |
| **New:** bus | - | 0.35 / **0.89** |
| **New:** car | 100 / 20 | 1.55 / 1.03 |
| Kitchen | 100 / 30 | 1.98 / 0.70 |
| Living room | 100 / under 5 | 1.08 / 1.08 |
| Washing machine | 90 / 30 | 2.38 / 2.12 |
| Office | 100 / 70 | 1.91 / 0.56 |
| Hallway | - | 0.34 / 0.34 |
| Traffic | 90 / 30 | 1.99 / 1.37 |
| Park | 100 / under 5 | 1.40 / 0.72 |
| River | - | 0.27 / 0.83 |
| Square | 100 / 10 | 1.87 / 0.87 |
| Metro | - | 1.95 / 1.81 |
| Meeting | 90 / 20 | 1.77 / 0.81 |
| Cafeteria | 100 / under 5 | 1.38 / 1.12 |
| Restaurant | 100 / under 5 | 0.89 / 0.89 |
| Station | 100 / under 5 | 1.13 / 1.13 |
| Cafe | 100 / 10 | 1.81 / 0.91 |

The office is the worst place: more than two in three late. The new places' "set late" speaks mostly for the field and the car: too few speakers with the bus could be counted.

### Breaths and clean speech: "Too noisy" in a quiet room, % of shown updates / changes to or from it a minute

| | V60 | N2 |
|---|---|---|
| Clean speech (130; 140 speakers) | 0.0 / 0.05 | 0.0 / 0.01 |
| Own pauses, 10; 15; 20; 25 dB under the voice | 1.7 / 0.06; 1.7 / 0.07; 2.1 / 0.03; 1.5 / 0.04 | 1.3 / 0.01; 1.3 / 0.01; 1.6 / 0.01; 1.0 / 0.02 |
| No pauses, silent edges, 10; 15; 20; 25 dB | 0.0 / 0.00; 0.3 / 0.03; 0.6 / 0.08; 0.3 / 0.02 | 0.0 / 0.01; 0.3 / 0.05; 0.6 / 0.14; 0.4 / 0.02 |
| No pauses, no edges, 10; 15; 20; 25 dB | 0.0 / 0.00; 0.3 / 0.03; 1.1 / 0.12; 0.4 / 0.03 | 0.1 / 0.01; 0.8 / 0.11; 2.2 / **0.48**; 0.4 / 0.02 |

People who rarely pause, room at 30 dB: no update called noisy by either rule (30 speakers). Over all 160 speakers both rules show a state in 14 % of the updates of that stream (7 % without noise).

### The offset, reported

| Live minus clean saved, dB (150 speakers) | +1.36 (now) | +0.71 |
|---|---|---|
| Clean: mean (SD between speakers 0.63) | +0.64 | **-0.01** |
| Clean: women; men | +0.54; +0.75 | -0.11; +0.10 |
| Clean, by thirds of the saved value, low to high | +0.82, +0.64, +0.47 | +0.17, -0.01, -0.18 |
| Readings more than 2.6 dB from the saved take | 2.3 % | 1.1 % |
| Rooms, 30; 20; 15 dB | +0.46; +0.31; +0.30 | -0.19; -0.34; -0.35 |
| Babble | +0.31; +0.02; -0.09 | -0.34; -0.63; -0.74 |
| Hum | +0.38; +0.81; +1.23 | -0.27; +0.16; +0.58 |
| Tone | +0.82; +1.54; +1.75 | +0.17; +0.89; +1.10 |
| New places | +0.56; +0.49; +0.57 | -0.09; -0.16; -0.08 |

In babble at 20 and 15 dB and, slightly, in rooms at 20 and 15 dB, +1.36 is nearer; elsewhere +0.71 is. A clear voice still reads a little low and a breathy one a little high against its saved take.
The parts are as on explore: vowels in short pieces -0.26, vowel frames left out +0.72, voiced sounds that are no vowel -1.17, the 6 s window -0.02; sum -0.72.

### Who was left out, and why
- All 160 speakers were scored; none was dropped for the mismatch check.
- Room changes: 30 of 160 in rooms and 60 in the new places, nearly all because their stream stays over 28 dB in the louder part, so there is nothing to set. Babble none; hum and tone fewer than 10 each.
- Under breaths: 20, most for the same reason. People who rarely pause: 120, nearly all because their stream has no pause of 0.6 s; that is what the stream is for.
- Clean speech: 20 without a noise figure or without a surely quiet room. Breaths with own pauses, and the offset: fewer than 10.

## Predictions against outcomes

| | Predicted | Came out | |
|---|---|---|---|
| A1 | rooms 14 to 27 % late, the likeliest failure | 19 %; met | range yes; the failure was elsewhere |
| | others 0 to 7 % | 6 %, under 5, under 5 | yes |
| | median set 12.5 to 14 s | 12.8 to 13.0 s | yes |
| A3 | 20 dB -0.35 to -0.10 | -0.21 | yes |
| A4 | 20 dB 0 to +2 points | +1.4 | yes |
| | 2 points would have passed (55 %) | no | no |
| A5 | -0.2 to +0.5 points | 0.0 | yes |
| A6 | silent edges and own pauses within 0.5 points of V60 | -0.5 to +0.1 | yes |
| | no edges, 20 dB: +0.5 to +3 points | +1.2 | yes |
| A7 | -1 to +3 points; met (85 %) | 0.0; met | yes |
| A8 | 10 to 35 % late | 20 % | yes |
| | met (70 %) | **not met** (wrong side) | **no** |
| B1 | mean -0.15 to +0.10 dB; met (97 %) | -0.01; met | yes |
| Every A | met (60 %) | **not met** | **no** |

The simulation gave every A 0.97 and this check of A8 0.99. It borrowed the ten explore rooms (mean +1.0 points there); the new places read +2.3.

## Decision, as registered
- **A: V60 stays.** "Any A fails: V60 stays. Nothing is tuned on these speakers." "Too noisy" still shows about 55 s after a room gets louder. The confirm speakers are now used; another rule needs a new registration on new speakers,
and should bring new noise recordings.
- **B: the live constant becomes +0.71 dB** (`CALIBRATION_DB` in `crates/dsp/src/livebreath.rs`), in a separate build with its own review. Nothing in the app has changed yet.

## Limits
- B1 says the average is right on clean Common Voice speech. It is unverified on phones; LibriSpeech-like voices would read about 0.5 dB low; in babble 0.71 is worse than 1.36.
- Noise was mixed digitally, breaths are synthetic, and a new place is one recording each. The other 15 recordings are the ones of explore.
- Note 1's two cases, echo that fills the gaps around breaths and noise that comes and goes, were not in the study.
