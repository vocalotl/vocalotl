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

### Confirm (scored once)

Part B confirm runs (scored once): 50946256423

80 fresh Common Voice speakers (40 F, 40 M; 79 with a saved take for the clean criteria), run
[50946256423](https://github.com/vocalotl/vocalotl/actions/runs/50946256423) (commit 5d86034; the frozen trees matched; run attempt 1).
Scorer output sha256 `a410c2ce…` (artifact `live-breath-floor-score-confirm`); per-speaker files in the private release
`cv-livebreath-floor` only.

| B1h 6 s | Clean 1-9 | 30 / 20 / 15 dB (N1-N3) | Noise alone, pooled / worst | Held vowel: frames passing | App reading / Too noisy (3.5 s to end) |
|---|---|---|---|---|---|
| no gate (report) | pass | pass / pass / fail N2 | 34.9 % / 75.8 % | – | – |
| **G15 (shipped)** | **fail 1** (bias +0.70, limit 0.7) | pass / pass / pass | 0.63 % / 2.2 % | 75.5 % | 64.5 % / 35.5 % |
| G15u (report) | fail 1 | pass / pass / pass | 0.90 % / 3.9 % | 85.0 % | 76.1 % / 23.9 % |
| **G15u5 (frozen)** | fail 1 (+0.70) | pass / pass / pass | 1.04 % / 3.9 % | 95.8 % | **96.8 % / 3.2 %** |

Decision by the registered rule: (a) G15u5 passes every criterion G15 passes (both fail clean criterion 1 by the same +0.70) and
A1-A2; (b) noise alone 1.04 % <= 0.63 % + 0.5 points; (c) held vowel, breath 10 dB under: readings in 96.8 % of updates against
64.5 % (+32.3 points), 95.8 % of voiced frames pass. **Ship G15u5.** "Too noisy" threshold: the 20 dB condition's median voice over
noise is 27.8 dB, rounded up 28: **stays 28 dB**.

**Not decided here (for the lead):** on these 80 fresh speakers the shipped breathiness estimator itself (B1h 6 s + G15) fails the
gate study's ship rule: clean bias +0.70 against the limit 0.7 (it passed at +0.68 on the gate study's confirm set; the bootstrap there
gave a 46 % pass rate). The floor rule does not change that figure.

Against the predictions: G15u5 picked (75 %), shipped (70 %); held-vowel readings with G15 64.5 % (predicted 0-25 %: the stitched
vowels' own unvoiced frames, which every rule sees, matter more than predicted); G15u5 96.8 % (predicted 80-100 %); agreement figures
within 0.05 dB of G15 except the 15 dB lower limit (-1.61 against -1.50); noise alone +0.41 points (predicted within +-0.3); the shipped
G15 failed the gate study's rule on the fresh set (predicted pass 45 %); T 28 (predicted 28-29).

### Shipped (part B)
`crates/dsp/src/livebreath.rs` `GATE` = `G15u5` (the floor moves and expires only on unvoiced runs of at least 50 ms); "Too noisy"
stays 28 dB. Test that fails before and passes after: `livebreath::tests::the_app_reads_a_held_vowel_after_a_loud_breath_to_its_end`
(1 s quiet room, a breath 10 dB under the vowel, an 8 s vowel with a 30 ms dropout: with `G15` 269 of 797 vowel frames are read, with
`G15u` 400, with `G15u5` all but the dropout; the app shows a reading to the end). The research test documenting the old rule stays.
Note: while this study ran, the live breathiness session's voice-over-noise figure was changed (separate work, commit 3e8c3a9) to
`checks::check_audio`'s over the last 60 s, which no longer depends on the gate's floor; the "Too noisy" share of the held-vowel
condition above was measured with the earlier floor-based figure (the code frozen for this study). The gate part (readings) is what
the shipped change fixes.

## Part A confirm (scored once)

Part A confirm runs (scored once): 50947336174

24 fresh LibriSpeech speakers (12 F, 12 M), DEMAND channel 8 confirm environments, run
[50947336174](https://github.com/vocalotl/vocalotl/actions/runs/50947336174) (commit ad2f902; frozen code hashes and `crates/dsp` tree
matched; run attempt 1). `results3_confirm.json` sha256 `f7cdc155…` (artifact `livepitch3-confirm`).

| Pipeline | Onset false octave (fake mic, synthetic voice) | Onset errors drawn | Glitches / min clean / 20 dB | Missed % clean / 20 dB | False voiced | Flagged / min clean |
|---|---|---|---|---|---|---|
| Shipped | 8.3 % (3.0, 13.6), 264 onsets | 21.1 % of 876 | 15.15 / **18.45** | 5.2 / 12.2 | 15.2 % | 155.6 |
| Median of 5 (frozen) | **0.4 %** (0.0, 0.8) | 7.5 % | 14.96 / **19.01** | 5.6 / 12.6 | 15.0 % | 171.2 |

Checks: 1-4 and 6-12 pass (jitter 5.4 = 5.4 cents, lag 10 ms, leap 95 ms, off-reference 0.05 = 0.05 a minute); **check 5 fails**
(on-screen jumps at 20 dB SNR 19.01 a minute against 18.45; "not above shipped"). **Decision: not shipped**; the app keeps the last
frame as the octave reference. Against the predictions: fails by a hair on check 4 or 5 was the named likely failure (25 %); the
target effect was as predicted (8.3 % to 0.4 % of onsets; onset errors drawn 21 % to 7.5 %).

**Defect found after the confirm run (not in the scored decision).** Writing the ship test showed a bug in the scored candidate: after
a pause longer than 400 ms (when the reference should be gone) the new phrase's first counted frame joined the old phrase's pitches,
and the old median then flagged the rest of a new phrase an octave away until 8 frames made a leap. N = 1 (shipped) is not affected.
This probably explains part of the higher flagged-frame rate (171 against 156 a minute) and may explain the 20 dB jump excess; that
is not measured. The bug is fixed in the research option (`octRefN`, off; unit test `octRefN: a transient last reading before a
pause does not make the next syllable an octave error`, which fails on the scored version), but nothing is shipped: shipping would
need a new registered round on fresh speakers.
The e2e test `speech-like syllables` (`app/e2e/live.spec.ts:483`) stays flaky under load: before this round, 150 runs at 12 workers
with 4 busy cores: **5 failed** (each a dotted run, `path[data-run=unsure]` count 1).
