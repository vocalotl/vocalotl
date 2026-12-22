# Results: live pitch smoothing, voicing gate and octave handling, round 2

Pre-registration: `prereg-live-pitch-smoothing-2.md` (with amendment 1; both committed before any scoring). Harness `bench/livepitch/eval2.ts` (the app's own `PitchStream`, `Classifier`, and the Live trace's `tracePoints` and `runs`), audio `bench/livepitch/fetch2.py`, workflow `.github/workflows/livepitch2.yml`, frozen choice and code hashes `bench/livepitch/frozen2.json`, tables `bench/livepitch/results/` (`explore2.txt`, `confirm2.txt`, `results2_*.json`). Explore: run 50913619094 (commit d73c6a8). Confirm: run 50918434404 (commit 75ca5a3), scored once; its guard checked the frozen code hashes and the `crates/dsp` tree. Dev data only: 36 fresh LibriSpeech speakers (train-other-500 and train-clean-360, in no JSON file under `bench/`), 6 F + 6 M explore, 12 F + 12 M confirm; DEMAND channel 16 (new split, new segments, SCAFE new in confirm); new synthetic pitches and seeds.

**Outcome.** No gate or smoother candidate passed, again: every one missed too much voice (explore: 13-21 points more than the shipped pipeline on clean speech, limit 3; 9-18 points at 20 dB, limit 5). The octave variant chosen in stage B (octave reference kept across pauses up to 400 ms, 8 octave-like frames make a leap) **passed all its confirm checks and is shipped**. It lowers on-screen jumps on read speech by about a fifth; it does not make the line smoother on steady voice and does not hide room noise.

## Explore (stage A: 8 gate, floor and start-of-run candidates; stage B: 4 octave variants of the shipped pipeline)
Jitter: frames / drawn points (cents, steady synthetic vowels). Lag: step / glide, and octave leap (ms). False voiced: noise only, mean of steady and sudden onset (each in brackets). Glitches: on-screen jumps per minute, clean / 20 dB SNR. RMS: error against offline pYIN on clean speech (cents).

| Pipeline | Jitter | Lag (ms) | Added | False voiced % | Missed % clean / 20 dB | Glitches / min | Off-ref / min | RMS |
|---|---|---|---|---|---|---|---|---|
| Shipped | 5.4 / 4.8 | 10/-3, leap 50 | 0 | 6.6 (6.5, 6.6) | 6.6 / 15.2 | 15.6 / 25.6 | 0.0 | 20 |
| Earlier classifier (report) | 5.4 / 4.8 | 10/-3, leap 20 | 0 | 6.3 | 8.0 / 16.4 | 195.7 / 199.8 | 0.1 | 22 |
| 10 dB/80 ms, 3 s floor, plain (round 1) | 3.5 / 3.5 | 40/19, leap 50 | 30 | 1.9 (1.5, 2.3) | 20.8 / 26.8 | 2.0 / 3.2 | 0.3 | 105 |
| 10 dB/80 ms, 3 s floor, seeded | 3.5 / 3.5 | 40/19, leap 50 | 30 | 1.9 | 20.8 / 26.8 | 1.8 / 2.9 | 0.4 | 106 |
| 10 dB/80 ms, 1 s floor, plain | 3.5 / 3.5 | 40/19, leap 50 | 30 | 0.9 (1.1, 0.7) | 28.0 / 32.8 | 1.3 / 1.7 | 0.3 | 99 |
| 10 dB/80 ms, 1 s floor, seeded | 3.5 / 3.5 | 40/19, leap 50 | 30 | 0.9 | 28.0 / 32.8 | 1.1 / 1.4 | 0.4 | 100 |
| 6 dB/60 ms, 3 s floor, plain | 3.5 / 3.5 | 40/19, leap 50 | 30 | 3.1 (3.0, 3.2) | 19.7 / 24.2 | 2.7 / 5.7 | 0.3 | 105 |
| 6 dB/60 ms, 3 s floor, seeded | 3.5 / 3.5 | 40/19, leap 50 | 30 | 3.1 | 19.7 / 24.1 | 2.5 / 5.2 | 0.3 | 105 |
| 6 dB/60 ms, 1 s floor, plain | 3.5 / 3.5 | 40/19, leap 50 | 30 | 2.5 (2.5, 2.4) | 25.4 / 28.3 | 2.0 / 3.5 | 0.3 | 101 |
| 6 dB/60 ms, 1 s floor, seeded | 3.5 / 3.5 | 40/19, leap 50 | 30 | 2.5 | 25.4 / 28.3 | 1.8 / 3.3 | 0.3 | 101 |
| Octave: hold 8 | 5.4 / 4.8 | 10/-3, leap 100 | 0 | 6.6 | 6.9 / 15.4 | 15.1 / 25.1 | 0.0 | 21 |
| Octave: reference kept 400 ms | 5.4 / 4.8 | 10/-3, leap 50 | 0 | 6.6 | 6.8 / 15.4 | 14.0 / 24.3 | 0.0 | 20 |
| **Octave: kept 400 ms + hold 8** (chosen) | 5.4 / 4.8 | 10/-3, leap 100 | 0 | 6.5 | 7.3 / 16.0 | 12.6 / 22.3 | 0.0 | 22 |

Every stage-A candidate failed checks 8 and 9 (missed voice) and passed the rest; no stage-A pick, so stage B ran on the shipped pipeline. All three octave variants passed; the rule took the lowest clean glitch rate.

## Confirm (scored once)

| Pipeline | Jitter | Lag (ms) | Added | False voiced % | Missed % clean / 30 / 20 / 10 dB | Glitches / min | Off-ref / min | RMS |
|---|---|---|---|---|---|---|---|---|
| Shipped before this round | 4.7 / 4.2 | 10/-2, leap 60 | 0 | 14.4 (15.8, 13.0) | 5.7 / 9.3 / 12.3 / 20.8 | 13.7 / 22.7 | 0.3 | 48 |
| **Frozen: octave kept 400 ms + hold 8** | 4.7 / 4.2 | 10/-3, leap 110 | 0 | 13.9 (15.4, 12.5) | 6.6 / 10.3 / 13.3 / 21.9 | **11.2 / 19.5** | 0.3 | 47 |
| Round 1 candidate, floors corrected (report) | 3.3 / 3.4 | 45/20, leap 60 | 30 | 4.7 (2.8, 6.5) | 9.6 / 13.3 / 19.5 / 36.8 | 2.5 / 2.8 | 0.6 | 110 |
| Earlier classifier (report) | 4.7 / 4.2 | 10/-2, leap 30 | 0 | 13.5 | 7.1 / 10.4 / 13.4 / 22.1 | 190.2 / 208.8 | 0.3 | 46 |

Checks for the frozen candidate (octave-only rules of amendment 1): added latency 0 <= 80 ms, pass; glide lag 10 <= 150, pass; jitter not above shipped (4.7 = 4.7), pass; clean glitches below shipped (11.2 < 13.7), pass; 20 dB glitches not above (19.5 <= 22.7), pass; off-reference episodes 0.3 <= 0.3 + 1, pass; noise false voice not above (13.9 <= 14.4), pass; missed at 20 dB within 5 points (+1.0), pass; octave leap lag 110 <= 150 ms, pass. **Shipped** (`SETTINGS`: `holdOct` 8, `octRefS` 0.4 s).

Against the predictions: the shipped pipeline's on-screen glitch rate was far above the predicted 0.5-3 a minute (13.7 clean; not broken down by cause in this run); `holdOct` 8 cut glitches by 3 % alone (predicted 0-20 %), the kept reference by 11 %, both 18 %. The gate predictions were wrong in the other direction: on this speech even the 6 dB gate lost 13-19 points of clean voice (predicted +1 to +5 at 20 dB). Expected pick (6 dB, 1 s floor, seeded) did not pass.

## What this means
- **Smoothness and noise were not fixed this round.** A level gate cuts noise-only false voice from 14 % to about 5 % and on-screen jumps from 14 to about 2.5 a minute, but on read speech it drops 4-19 points of voice that offline pYIN hears, more than the registered limits. The level test is the likely cause (a margin over the quietest unvoiced frame misses quieter syllables; not broken down in this run); the 1 s floor lost 5-7 points more than the 3 s floor (probably because it rises to the level of consonants within a phrase; not measured). A next round would need a different voicing test (for example a periodicity measure the tracker does not yet expose), not another margin.
- The smoother's RMS error against offline pYIN is 100-110 cents on read speech (shipped 20-48): it follows intonation late. The drawn points (100 ms medians) already halve the frame jitter of the shipped pipeline (4.2 vs 4.7 cents), so the smoother adds less on screen than its frame numbers suggest.
- **Octave handling.** An octave error that the tracker reports for up to about 70 ms (a 50 ms real error, smeared by the tracker's window) is now flagged throughout instead of being drawn after 3 frames; one reported for longer is taken as a real leap (octave leaps are now followed in 110 ms instead of 60). An octave error at the start of a phrase after a pause up to 400 ms is flagged when the last frame before the pause was clean. Limit seen in the e2e trials: when the phrase before the pause ends with a transient reading (the tracker reports 205-215 Hz on the last frame of a 190 Hz voice that stops, in about a quarter of trials), that reading becomes the reference, an onset octave error is drawn, and the true voice after it is flagged for 80 ms (8 frames, longer than the 30 ms before this change). The confirm numbers include such cases. Using the median of the last few counted frames as the reference would avoid it; that needs its own registered round.
- Missed voice rose 0.9-1.1 points with the octave change (frames flagged instead of counted), within the limit.

## Fixes made in this round, and their tests (each fails before and passes after)
- Octave handling shipped: unit `a 70 ms octave error inside a steady voice is flagged throughout and never counted`, `an octave error at the start of a phrase after a short pause is flagged, and the true voice is counted`, `holdOct sets how many octave-like frames in a row make a real leap`; e2e `a 50 ms octave error inside a steady voice is flagged throughout and never drawn as a reading` (before: 3 flagged frames, then drawn at 95 Hz). The onset-after-pause case has no e2e test: with the fake microphone it depends on the offset transient above and would be flaky.
- Live trace slices fixed to absolute frames (the whole line moved slightly at every update while scrolling): unit `trace points do not change as the window scrolls`, e2e `the drawn line keeps its shape while it scrolls`.
- Noise floor (gate code, not shipped): moves only on unvoiced frames, so a held note longer than the window keeps it: unit `keeps the noise floor through a held note longer than its window, even after a loud breath onset`; options `floorS`, `floorRun`, `seed` with unit tests (kept for research; off).
- Not shipped, so not added: e2e tests for "room noise shows no trace" and "a wobbling voice is smooth" (they test the gate and smoother, which failed).
