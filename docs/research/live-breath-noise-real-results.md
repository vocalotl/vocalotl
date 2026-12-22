# Results: a faster "Too noisy", and the app's breathiness path on real voices (2026-12-22)

Pre-registration: `prereg-live-breath-noise-real.md` (committed before any Common Voice audio was read, f3b7949; the workflow's
exclusion of the resonance retraining's second list added before any run, c97844e). Pooled figures only; per-speaker summaries stay in
the private release `cv-livebreath-check3`.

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
| V60 | 21 of 24 | 30.0 | 21 | 0.2 | 0 | 0 |
| R3 | 21 of 24 | 4.8 | 4 | 0.8 | 0 | 0 |
| R4 | 21 of 24 | 4.8 | 4 | 0.8 | 0 | 0 |
| R6 | 21 of 24 | **5.8** | 4 | 0.8 | 0 | 0 |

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
