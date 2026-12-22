# Results: live pitch round 5, phrases that start an octave off (2026-12-22)

Pre-registration: `prereg-live-pitch-round5.md` (commit 683f65c; an explanatory figure corrected in e642e14, before the run).

**Outcome: no candidate passed explore, so by the rule there was no confirm run and nothing ships.** The pitch line is unchanged. All four
candidates removed most of the fault on synthetic phrases, and none of them reduced it on real voices.

## Explore (scored once)
10 fresh LibriSpeech speakers (5 F, 5 M; 12 utterances each), DEMAND channel 6, run
[51011199102](https://github.com/vocalotl/vocalotl/actions/runs/51011199102) (commit e642e14, attempt 1). `results5_explore.json`
sha256 `b4eef5f9...` (artifact `livepitch5-explore`, pooled figures only; the printed tables are in `bench/livepitch/results/explore5.txt`).
The per-speaker sums are in the private release `livepitch5` of vocalotl-data. The app default drew every item as the baseline did.

| | Shipped | 3 s / 12 | 3 s / 10 | 1 s / 12 | 3 s / 15 | Limit |
|---|---|---|---|---|---|---|
| **T1** synthetic onset errors, wrong frames | 12.8 % | 1.5 % | 6.3 % | 1.5 % | 0.0 % | <= 6.4 % |
| **T2** real speech pooled, wrong frames | 0.61 % | **0.60 %** | **0.62 %** | **0.60 %** | **0.60 %** | <= 0.46 % |
| difference and 95 % interval (points) | | -0.01 [-0.05, 0.02] | 0.01 [-0.01, 0.02] | -0.01 [-0.05, 0.02] | -0.01 [-0.05, 0.02] | (T3, confirm only) |
| **T4** overwritten + flagged right frames, real | 0.178 % | 0.176 % | **0.183 %** | 0.176 % | 0.176 % | <= 0.178 % |
| L1 leap lag inside a voice | 105 ms | 105 | 105 | 105 | 105 | <= 150 |
| L2 real leap at a phrase start, median / p90 | 60 / 70 ms | 100 / 110 | 80 / 90 | 100 / 110 | 130 / 140 | <= 150 |
| L3 real leap at a start, right / wrong | 100 / 0 % | 100 / 0 | 100 / 0 | 100 / 0 | 100 / 0 | >= 95 / <= 1 |
| L4 real leap to a short phrase, drawn | 100 % | 100 | 100 | 100 | 100 | >= 90 |
| L5 leap with an error at the old pitch, wrong | 6.4 % | 5.7 | 5.7 | 5.7 | 5.7 | <= 8.4 |
| 1-3 added; lag; jitter | 0; 10 / -1 ms; 4.33 | same | same | same | same | |
| 4, 5 jumps a minute, clean / 20 dB | 1.92 / 2.80 | 1.84 / 2.47 | 1.88 / 2.58 | 1.88 / 2.47 | 1.84 / 2.47 | + 0.5 |
| 6 off-reference a minute, clean | 0.92 | 0.96 | 0.99 | 0.92 | 0.96 | + 0.5 |
| 7 noise drawn as voice | 1.1 % | 1.1 | 1.1 | 1.1 | 1.1 | + 0.5 |
| 8 missed voice, clean / 20 dB | 12.7 / 21.8 % | 13.0 / 22.0 | 12.8 / 21.9 | 12.9 / 22.0 | 13.1 / 22.1 | + 1 / + 1.5 |
| A1 rms, clean, corrected reference | 94.4 cents | 94.2 | 95.3 | 94.1 | 94.3 | + 3 |
| rms against plain pYIN (reported) | 41.4 | 43.2 | 43.3 | 43.0 | 43.3 | |
| A2 median; A3 within 50 cents | 3.6; 97.5 % | 3.6; 97.4 | 3.7; 97.4 | 3.6; 97.4 | 3.7; 97.4 | + 1; - 0.5 |
| **Checks** | | fails T2 | fails T2, T4 | fails T2 | fails T2 | |

## What it says
- **The fault as described is rare on real read speech.** Of 147,644 start frames (6,204 phrase starts, each phrase counted in four noise
  conditions) 907 were drawn an octave off, 0.61 % [0.40, 0.86]; 1.8 % of the starts had three or more such frames. Only **7** frames were
  right readings overwritten by a wrong seed.
- **The candidates do not reach the wrong starts that real voices do have.** They move 0.61 % to 0.60 %. The data kept from the run do
  not say why (errors longer than `leapRun`, a wrong reference, or a voice that really starts in creak); that was not looked into.
- **The two references disagree at starts:** the shipped line is 41.4 cents rms from plain offline pYIN and 94.4 from the reference whose
  onsets were moved to the settled octave. So many of the frames counted wrong here are ones where offline pYIN reads the same octave as the line.
  Changing the start rule moved the line further from plain pYIN (+1.7 to +1.9 cents, intervals above 0).
- **Round 4's 28.5 %** was measured on synthetic phrases built to start with an error. It gives how such a phrase is drawn, not how often
  a real one occurs. It also counts wrong readings drawn at the right pitch (24.5 % here for candidates that draw 1.5 % of frames wrong).

## The cap (`floorWaitS` 1 s), first comparison on real voices (reported, decides nothing)
- **Speech after a pause and noise alone:** identical with and without the cap, frame for frame, in 40 of 40 speech items and 18 of 18
  noise items.
- **Speech already under way** (80 cuts of 4 s):

| | Clean, cap | Clean, no cap | 20 dB SNR, cap | 20 dB SNR, no cap |
|---|---|---|---|---|
| Voiced frames drawn right | 70.8 % | 70.5 % | 63.0 % | 62.7 % |
| the same in the second second | 87.8 % | 86.5 % | 77.4 % | 76.2 % |
| Drawn an octave off | 0.44 % | 0.44 % | 0.50 % | 0.50 % |
| First thing drawn, median / p90 / longest | 0.72 / 1.51 / 3.60 s | 0.72 / 1.57 / 3.60 s | 0.85 / 1.66 / 3.60 s | 0.85 / 1.71 / 3.60 s |

No harm was seen, and in running speech little gain: a pause of 50 ms usually comes within the first second. The cap matters for held or
sung notes and hum, which this read speech does not contain. In some cuts nothing is drawn for well over a second with or without
the cap; the cause was not looked into.

## Against the predictions
Held: shipped wrong frames (predicted 0.5-3 % clean: 0.67 %), overwritten under 0.3 % (0.005 %), T1 ratios (0.12, 0.49, 0.12, 0.00), leap
lags, missed voice (+0.1 to +0.4 points clean), items identical with the cap. **Wrong:** T2 (predicted 0.5-0.8 of shipped: 0.98-1.01), the pick
(none passes was given 25 %), under way with the cap something drawn within 1.1 s in every clean item (longest 3.6 s) and +5 to +25 points in the
second second (+1.3).

## Decision
Nothing ships; `SETTINGS` is unchanged. `Settings.seedCheck` stays in `livepitch.ts`, off, for the harness. The 10 F and 10 M confirm speakers of
`speakers5.json` and the confirm environments were never fetched or scored; a later round may use them if it says so (the pick rule would
otherwise leave them out, and few others are left).

## Also in this round: the "No voice" flash (app fix, not part of the study)
With a voice sounding from the start, "No voice" flashed at the 1 s mark, just before the first run is drawn. Before any voice the screen now
counts the audio the engine has answered for and waits 1.12 s (`NO_VOICE_FIRST_S`: the gate's 1 s, its 80 ms run and one update). E2e, fresh
servers with the build checked: `... never flashes "No voice"` failed 5 of 5 on the old build and passed 10 of 10 on the new one. Without
a voice "No voice" came 1124-1158 ms after Listening (10 runs) against 985-1001 ms (5 runs) before. Commit ffbac9e.
