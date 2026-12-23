# Results: a faster "Too noisy", and the app's breathiness path on real voices (2026-12-22)

**Summary.** Item 3 passes on 80 fresh confirm speakers: the app's path as it now runs reads what the study's estimator reads (E1
−0.007 to +0.008 dB in every condition, E2 −0.19 to +0.24 dB). Item 2: no faster rule passed on explore, so none was confirmed; the
app keeps the 60 s rule, and "Too noisy" still shows about 50 s late. The confirm figures of the candidate rules (reported only) fail
as on explore.

Pre-registration: `prereg-live-breath-noise-real.md` (committed before any Common Voice audio was read, f3b7949; the workflow's
exclusion of the resonance retraining's second list added before any run, c97844e). Pooled figures only; per-speaker summaries stay in
the private release `cv-livebreath-check3`.
Counts of speakers in the room changes are rounded down to tens, and a count below 10 is "under 10", so that no small group can be worked out.

## Explore (24 speakers, 12 F + 12 M)

Run: workflow `live-breath-check3.yml`, run 50981399708 at c97844e, all jobs succeeded (an earlier dispatch, 50981305127 at f3b7949,
was cancelled while queued, before any job started). Pick counts: 104 speakers listed (12 + 40 per sex), 6 earlier live lists left
out (2027 ids). Artifact `live-breath-check3-score-explore` (`livebreath_check3_explore.txt`, sha256 9cb2ccb2…5003).

### Item 2: "Too noisy"

| rule | condition | F1 scale (dB) | F2 agreement | F3 coverage | reading shown | flips a minute |
|---|---|---|---|---|---|---|
| V60 | clean | - | 100.0 % | 87.6 % | 87.6 % | 0.00 |
| V60 | 30 | +0.21 | 100.0 % | 98.3 % | 98.3 % | 0.08 |
| V60 | 20 | −0.10 | 84.1 % | 91.3 % | 30.7 % | 1.59 |
| V60 | 15 | +1.24 | 99.6 % | 73.3 % | 6.9 % | 0.46 |
| R3 | clean | - | 100.0 % | 87.6 % | 87.6 % | 0.00 |
| R3 | 30 | +0.09 | 100.0 % | 98.3 % | 98.3 % | 0.08 |
| R3 | 20 | **−1.01** | **77.5 %** | 93.5 % | 26.5 % | 5.58 |
| R3 | 15 | **+0.76** | **95.0 %** | 76.4 % | 9.9 % | 2.51 |
| R4 | clean | - | 100.0 % | 87.6 % | 87.6 % | 0.00 |
| R4 | 30 | +0.21 | 100.0 % | 98.3 % | 98.3 % | 0.23 |
| R4 | 20 | **−0.94** | **78.8 %** | 93.2 % | 26.1 % | 4.89 |
| R4 | 15 | **+0.70** | **94.2 %** | 76.3 % | 10.6 % | 2.62 |
| R6 | clean | - | 100.0 % | 87.6 % | 87.6 % | 0.00 |
| R6 | 30 | +0.12 | 100.0 % | 98.3 % | 98.3 % | 0.15 |
| R6 | 20 | **−0.83** | **78.3 %** | 93.4 % | 27.6 % | 4.03 |
| R6 | 15 | **+0.69** | **94.9 %** | 76.3 % | 9.9 % | 2.12 |

| rule | room change: speakers | median set (s) | not set in 30 s | median clear (s) | not cleared | "Too noisy" before the rise |
|---|---|---|---|---|---|---|
| V60 | 20 of 24 | 30.0 | 20 | 0.2 | under 10 | under 10 |
| R3 | 20 of 24 | 4.8 | under 10 | 0.8 | under 10 | under 10 |
| R4 | 20 of 24 | 4.8 | under 10 | 0.8 | under 10 | under 10 |
| R6 | 20 of 24 | **5.8** | under 10 | 0.8 | under 10 | under 10 |

R3 and R4 fail F1 and F2 at 20 and 15 dB; R6 fails those and F4 (set). **Pick: none; the app keeps V60, and item 2 is not
confirmed** (as registered).

Against the predictions: F4 set R3 4.8 s (predicted 4, 3–6: yes), R4 4.8 (5, 4–7: yes), R6 5.8 (7, 6–9: faster than predicted);
clear under 3 s: yes (0.8). F1 within ±0.5 for every rule (70 %): no, the recent floors read 0.8–1.0 dB low at 20 dB and 0.7 dB high at
15 dB. F2: V60 84 % at 20 dB (predicted 55–75: higher) and 99.6 % at 15 dB (85–95: higher); R6 within 2 points (70 %): no (−5.8 at
20 dB); R3 (50 %): no. F3 at least V60's: yes. Pick none (25 %): yes.

Reading: the faster rules do see a louder room within about 5 s, but in a steady room their floor, taken from the few pauses of the
last seconds, moves with the noise: 4–5.6 changes of side a minute at 20 dB against 1.6 for V60, and 6–7 points fewer updates agree
with the whole stream. A rule that only lets recent pauses raise the floor, or that needs several recent pauses, would be a new
registration on new speakers; none is tried here.

### Item 3: the app's path against the study

| condition | speakers read | E1 mean of speaker means (dB) | speaker means, range | pooled mean abs | updates read by both | read by one only | voice over noise app / study, median | E2 | value without voice over noise |
|---|---|---|---|---|---|---|---|---|---|
| clean | 24 of 24 | −0.002 | −0.078 to +0.027 | 0.049 | 8150 | 0.1 % | 49.26 / 183.64 | - | 11.8 % |
| 30 dB | 24 of 24 | +0.012 | −0.021 to +0.029 | 0.040 | 8145 | 0.0 % | 34.94 / 34.73 | +0.21 | 1.9 % |
| 20 dB | 24 of 24 | +0.002 | −0.054 to +0.033 | 0.040 | 8048 | 0.0 % | 27.34 / 27.44 | −0.10 | 8.2 % |
| 15 dB | 24 of 24 | +0.005 | −0.044 to +0.030 | 0.042 | 7783 | 0.2 % | 22.46 / 21.22 | **+1.24** | 23.5 % |

E1 holds in every condition, clean included (the equivalence check's −0.087 dB clean failure is gone on these speakers). E2 holds at
30 and 20 dB and **fails at 15 dB (+1.24 dB)**. Against the predictions: E1 within ±0.05 (60 %): yes; E2 within ±0.5 (80 %): no.

No change to the app's path before the freeze. The figure the app reads (V60, the last 60 s at each update) is not the whole stream's,
and at 15 dB a quarter of the updates with a value have no figure (no pause found), so the median over the others is not the whole
stream's figure; the equivalence check read −0.39 dB here on other speakers. Making the two agree would mean choosing a window or
pause rule on these speakers, which the registration does not allow. The decision side is not affected at 15 dB: 99.6 % of V60's
figures are under 28 dB, as the whole stream's.

Frozen for confirm: `bench/livebreath/check3_frozen.json` (rule `none`; git trees of the code at c97844e, unchanged at the freeze).

## Confirm (80 speakers, 40 F + 40 M)

Confirm run (scored once): 50984525435 at e2262fd (frozen trees matched; run attempt 1), all jobs succeeded; artifact
`live-breath-check3-score-confirm` (`livebreath_check3_confirm.txt`, sha256 904ce171…8d13); 6 input files, sha256 of their sorted
hashes 60959d74…6be1.

### Item 3: the app's path against the study: **pass**

| condition | speakers read | E1 mean of speaker means (dB) | speaker means, range | pooled mean abs | updates read by both | read by one only | voice over noise app / study, median | E2 | value without voice over noise |
|---|---|---|---|---|---|---|---|---|---|
| clean | 80 of 80 | −0.007 | −0.223 to +0.061 | 0.054 | 27630 | 0.2 % | 54.65 / 170.35 | - | 14.2 % |
| 30 dB | 80 of 80 | +0.008 | −0.016 to +0.044 | 0.039 | 27678 | 0.1 % | 35.52 / 35.71 | −0.19 | 2.6 % |
| 20 dB | 80 of 80 | +0.008 | −0.022 to +0.049 | 0.040 | 27548 | 0.1 % | 27.66 / 27.59 | +0.07 | 6.9 % |
| 15 dB | 80 of 80 | +0.001 | −0.092 to +0.054 | 0.042 | 27071 | 0.2 % | 23.97 / 23.74 | +0.24 | 19.4 % |

E1 within ±0.05 dB in every condition (predicted 60 %: yes) and E2 within ±0.5 dB at 30, 20 and 15 dB (80 %: yes). The explore
speakers' +1.24 dB at 15 dB did not recur (+0.24). Decision, as registered: the app's path (own F0 tracking, runs cut in 150 ms pieces
from their start, measuring ahead, fail-closed) is taken as the scored estimator on real voices.

### Item 2 (reported only: no rule was picked)

| rule | condition | F1 scale (dB) | F2 agreement | F3 coverage | reading shown | flips a minute |
|---|---|---|---|---|---|---|
| V60 | clean | - | 100.0 % | 84.7 % | 81.3 % | 0.14 |
| V60 | 30 | −0.19 | 99.3 % | 97.2 % | 95.8 % | 0.45 |
| V60 | 20 | +0.07 | 84.6 % | 92.6 % | 36.9 % | 2.52 |
| V60 | 15 | +0.24 | 97.4 % | 79.8 % | 7.1 % | 0.32 |
| R3 | clean | - | 100.0 % | 85.1 % | 81.7 % | 0.62 |
| R3 | 30 | −0.57 | 98.3 % | 97.6 % | 95.4 % | 1.33 |
| R3 | 20 | −0.71 | 74.8 % | 93.7 % | 30.0 % | 7.33 |
| R3 | 15 | −1.01 | 96.1 % | 81.7 % | 6.9 % | 2.05 |
| R4 | clean | - | 100.0 % | 85.1 % | 81.5 % | 0.57 |
| R4 | 30 | −0.57 | 98.5 % | 97.8 % | 95.4 % | 1.21 |
| R4 | 20 | −0.73 | 75.0 % | 93.7 % | 29.9 % | 7.35 |
| R4 | 15 | −1.20 | 95.7 % | 81.6 % | 6.8 % | 1.88 |
| R6 | clean | - | 100.0 % | 85.1 % | 81.6 % | 0.37 |
| R6 | 30 | −0.55 | 98.5 % | 97.4 % | 95.5 % | 0.74 |
| R6 | 20 | −0.66 | 75.1 % | 93.5 % | 30.8 % | 5.75 |
| R6 | 15 | −0.99 | 96.1 % | 81.6 % | 7.1 % | 1.68 |

| rule | room change: speakers | median set (s) | not set in 30 s | median clear (s) | not cleared | "Too noisy" before the rise |
|---|---|---|---|---|---|---|
| V60 | 70 of 80 | 30.0 | 70 | 0.2 | under 10 | under 10 |
| R3 | 70 of 80 | 4.8 | under 10 | 1.2 | under 10 | under 10 |
| R4 | 70 of 80 | 5.0 | under 10 | 1.2 | under 10 | under 10 |
| R6 | 70 of 80 | 6.0 | under 10 | 1.2 | under 10 | under 10 |

Every recent-floor rule fails F1 (0.55–1.2 dB under the whole stream's figure at 30, 20 and 15 dB) and F2 at 20 dB (about 10 points
fewer updates on the whole stream's side, with 6–7 changes of side a minute against 2.5), as on explore, while seeing the louder room
in about 5 s. The app keeps V60; the limit in `docs/design/live.md` stands.

## Decisions

- The app's breathiness path is equivalent to the study's estimator on fresh real voices (item 3); nothing changes.
- "Too noisy" keeps the 60 s rule; it shows about 50 s after a room gets louder. A faster rule needs a floor that is steadier than
  the pauses of the last few seconds (for example, recent pauses allowed only to raise the floor, or several recent pauses required);
  that would be a new registration on new speakers.
- The clean bias of the floor study's part B confirm (+0.70 dB against its 0.70 limit) is a known issue, not addressed here (owner
  decision pending).
