# Results: live pitch round 6, a voice already sounding at Start (2026-12-22)

Pre-registration: `prereg-live-pitch-round6.md`, with the frozen pick and code hashes (`frozen6.json`), commit 4a8d665.

**Outcome: the pick (`floorWaitS` 0.3 s instead of 1 s) failed one of its 15 scored checks, so by the rule nothing ships.** It draws clearly more of a voice that is
already sounding at Start and stays within the noise limits, but in those recordings it also draws more frames the reference does not count as voice than
the 0.5 points allowed (+1.4 clean, +1.0 at 20 dB SNR). The pitch line and the "No voice" timing are unchanged.

Round 6 confirm run (scored once): [51047585714](https://github.com/vocalotl/vocalotl/actions/runs/51047585714), commit 4a8d665, attempt 1.
Round 5's 20 confirm speakers (10 F, 10 M; 160 cuts that start in a voice, 98 that start 150 ms before a phrase), DEMAND channel 14 (18 environments, 2,533 starts
without OMEETING). `results6_confirm.json` sha256 `a2127d71...`, committed with the printed tables (`bench/livepitch/results/confirm6.txt`): pooled
figures only. Per-speaker sums: private release `livepitch6` of vocalotl-data (sha256 `0e9d9bc2...`). The app default drew every item as the baseline did.

| | Shipped (1 s) | **0.3 s, the pick** | Limit | | 0.2 s (reported) |
|---|---|---|---|---|---|
| **V1** voiced speech drawn, start in a voice, clean | 73.1 % | **80.0 %** (+6.9) | + 3 points | pass | 83.2 % (+10.1) |
| the same, 20 dB SNR | 67.5 % | **73.2 %** (+5.7) | + 3 points | pass | 76.1 % (+8.6) |
| **V2** 95 % interval of the difference, clean; 20 dB | | [5.1, 9.0]; [4.3, 7.3] | above + 1 | pass | [8.1, 12.2]; [7.1, 10.3] |
| **V3** frames without voice drawn, clean | 2.77 % | **4.14 %** (+1.37) | + 0.5 points | **fail** | 4.72 % |
| the same, 20 dB SNR | 2.03 % | **3.04 %** (+1.01) | + 0.5 points | **fail** | 3.44 % |
| V3 an octave off, clean; 20 dB | 0.25; 0.25 % | 0.25; 0.25 % | + 0.5 points | pass | same |
| V3 within 50 cents, clean; 20 dB | 97.8; 97.7 % | 97.8; 97.7 % | - 1 point | pass | same |
| **N1** DEMAND, something drawn in the first second | 1.42 % | **4.42 %** | <= 5 % | pass | 5.68 % |
| **N2** white; pink; brown | 0; 0; 0 % | 0; 0; 0 % | <= 1 % | pass | 0; 0; 0.5 % |
| **N3** 9 s of white, pink, brown, items at 0.8 % or more | 0 of 120 | 0 of 120 | 0 | pass | 0 of 120 |
| **P1** sessions drawn as shipped, clean; noisy | | 20 of 20; 60 of 60 | all; 95 % | pass | same |
| **P2** starts 150 ms before a phrase, as shipped, clean; 20 dB | | 97 of 98; 90 of 98 | 85 % | pass | same |
| P2 voice drawn, clean; 20 dB | 91.7; 83.7 % | 91.9; 84.8 % | - 0.5 points | pass | 92.0; 85.2 % |
| P2 frames without voice drawn, clean; 20 dB | 3.02; 2.22 % | 3.05; 2.53 % | + 0.5 points | pass | 3.05; 2.58 % |
| **S1** held vowels; hum; syllables over hum | all | 10 of 10; 9 of 9; 9 of 9 | all | pass | all |
| **R1-R6** latency, jitter, jumps, noise, missed voice, accuracy | | equal to shipped | | pass | equal, noise + 0.01 |
| Nothing drawn by 1.12 s, clean; 20 dB (reported) | 25.6; 25.6 % | 10.6; 12.5 % | | | 7.5; 8.1 % |
| Synthetic fricative as the first floor, drawn (reported) | 16 of 75 | 16 of 75 | | | 16 of 75 |

The R figures: added latency 0, step, glide and leap lag 10, -1 and 95 ms; jitter 4.64 cents; jumps 2.46 a minute clean, 2.50 at 20 dB; off-reference 1.42 a
minute; noise drawn 2.86 %; missed voice 20.5 % clean, 27.0 % at 20 dB; rms 103.5, median 3.61 cents, 97.6 % within 50. They are equal because every whole
session was drawn as shipped. **E1** (the room-noise e2e, for a ship) was not run.

## Against the predictions
Held: V1 at 20 dB; V2 at 20 dB; N1 (4.4 %, predicted 3.8-5.2; shipped 1.4 %); N2, N3, P1, S1, R; the fricative gap not mended; 0.2 s failing N1. **Wrong:** V3, predicted + 0.1 to + 0.4 points
and not named as a risk (N1 was called the likeliest failure); every check passing (70 %). Better than predicted: V1 clean (+6.9 against
+4 to +6.5), V2's lower end clean (5.1 against 2.5-4.5), P2 clean (99 % against 90-98), and 0.2 s clean (+10.1 against +7 to +9).

## About the failed check (after the run; decides nothing)
- **It is not a near miss.** From the per-speaker sums, with the same resampling, the difference is +1.37 points [0.63, 2.26] clean and +1.01 [0.47, 1.58] at 20 dB. It is spread: 11
  and 10 of 20 speakers are over 0.5 points, 8 have none; the three largest hold 58 % of it.
- **The limit was set too close from too little.** On explore the difference was +0.19 and +0.17 points: 27 and 24 frames. The power check covered V1 and V2 only.
- **In frames:** of what the pick adds on screen in the clean cuts, 2,222 frames are voiced speech and 426 (16 %) are not; at 20 dB 1,820 and 316 (15 %).
- **What they are is not known for these speakers.** The check counts every frame that offline pYIN calls unvoiced, or voiced but under 10 dB over the recording's quiet level. On the explore
  speakers most of the few such frames were quiet frames that pYIN itself calls voiced (16 of 27 clean) or lay within 50 ms of voiced speech (20 of 24 at 20 dB), so not
  noise far from any voice. Whether that holds here would need the confirm audio again; it was not fetched again.

## Decision
Nothing ships. `GATE_FLOOR_WAIT_S` stays 1 s, `NO_VOICE_FIRST_S` 1.12 s, and their tests are as they were. Nothing was tuned on these speakers. **Both gaps stay open:** up to 1 s of a voice
already sounding at Start is not drawn, and a fricative with no pause before it can keep a held voice off the line (no simple rule tried on explore stayed within
the noise limits; `explore6_rules.patch`).

**Speakers.** Round 5's confirm speakers are now spent. No fresh LibriSpeech women are left under our pick rule, so another round needs another dataset (round 5's addendum
suggests MLS English, with checks to do first). A new round would have to say beforehand which undrawn and drawn frames matter to a person watching the line, and size the limit
on frames without voice from more data than explore gave here. Passing V3 by moving its limit now is not an option.
