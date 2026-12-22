# Results: live octave reference, breathiness gate floor, and a calmer pitch line (2026-12-22)

Pre-registration: `prereg-live-octave-ref-breath-floor.md`. Results are added here as they come out.

## Part B: breathiness speech-gate floor

### Explore (24 fresh Common Voice speakers, 12 F + 12 M; run [50943799144](https://github.com/vocalotl/vocalotl/actions/runs/50943799144), commit 22b81be)
Plan counts: fresh pool (not in the dev session list, the phone check's or the gate study's lists) F 565, M 1941; picked 12 + 12
explore, 40 + 40 confirm. B1h 6 s, calibration as the gate study; pooled figures only.

| | Clean (1-9) | 30 / 20 / 15 dB (N1-N3) | Noise alone, pooled / worst env | Held vowel: voiced frames passing | App shows a reading (3.5 s to end) / Too noisy |
|---|---|---|---|---|---|
| B1h, no gate (report) | pass | pass / pass / pass | 34.0 % / 78.5 % | – | – |
| **G15 (shipped)** | fail 4 (+2.62 of 2.6) | pass / pass / fail N2 | 0.54 % / 2.1 % | 77.0 % | 62.9 % / 37.1 % |
| G15u (as asked) | pass | pass / pass / pass | 0.56 % / 2.2 % | 83.6 % | 70.8 % / 29.2 % |
| **G15u5** (picked) | pass | pass / pass / pass | 0.57 % / 2.2 % | 96.4 % | 98.4 % / 1.6 % |

Held vowel with the breath 10 dB under (primary); 20 dB under gave the same figures to the third decimal (the stitched vowel's own
dropouts, not the breath, set the floor once the room frames are 3 s old). The registered rule: G15u fails (c) (+7.9 points of
readings, not +20); G15u5 meets (a)-(c) and is picked. The agreement figures of G15, G15u and G15u5 differ by at most 0.03 dB.
Against the predictions: G15's held-vowel readings were higher than predicted (62.9 %, predicted 0-25 %: the stitched vowels hold a
few unvoiced frames, which keep the floor near the room for some speakers); G15u5 as predicted. On these 24 speakers the shipped G15
itself fails the gate study's rule (clean limit of agreement +2.62 of 2.6) and G15u/G15u5 pass by +0.01 to +0.03 dB; not a decision.

Frozen for confirm: `bench/livebreath/frozen.json` (G15u5; git trees of `crates/dsp`, `crates/pipeline`, `crates/align`, `bench/livevq`,
and the blobs of the three part-B scripts and the workflow; the `bench/livebreath` tree itself would hold the frozen file, so its
files are pinned one by one).

## Part A: the octave reference

### Explore (12 fresh LibriSpeech speakers, 6 F + 6 M; DEMAND channel 8; run [50943795736](https://github.com/vocalotl/vocalotl/actions/runs/50943795736), commit 22b81be)
Onset false octave: share of test syllables (9-10 st from the one before, after a 100-350 ms pause) with an octave flag in their first
150 ms (198 onsets; fake-microphone voice / synthetic voice). Onset errors drawn: share of the frames of a 50 ms onset octave error
drawn as readings (740 frames). Glitches: on-screen jumps per minute, clean / 20 dB SNR.

| Pipeline | Onset false octave | Onset errors drawn | Glitches / min | Missed % clean / 20 dB | False voiced | Leap lag | Checks |
|---|---|---|---|---|---|---|---|
| Shipped (reference = last frame) | 4.0 % (3.0, 5.1) | 14.7 % | 15.82 / 24.78 | 5.0 / 9.7 | 5.8 % | 95 ms | – |
| Median of 3 | 3.0 % (0.0, 6.1) | 8.6 % | 14.76 / 23.46 | 5.0 / 10.0 | 5.8 % | 95 ms | all pass |
| **Median of 5** (chosen) | 0.5 % (0.0, 1.0) | 5.9 % | 14.41 / 23.99 | 5.1 / 10.2 | 5.8 % | 95 ms | all pass |
| Median of 7 | 0.0 % | 5.9 % | 14.59 / 23.55 | 5.1 / 10.2 | 5.8 % | 95 ms | all pass |

Jitter 4.8 cents, step lag 10 ms, off-reference 0.6-0.7 a minute for every pipeline; app default equals the comparator (parity). Rule:
lowest onset false-octave rate, within 1 point the smaller N: median of 5. Against the predictions: shipped 4.0 % (predicted 3-15 %);
N 3 did less than predicted on the synthetic voice (6.1 %); read-speech glitches fell 7-9 % (predicted within +-5 %). The share of
onsets after a syllable whose last counted frame is more than 1 st off reads 100 % for every source: a synthetic syllable always ends
with such a frame, but it lines up as an octave only for some intervals. Frozen: `bench/livepitch/frozen3.json`.
