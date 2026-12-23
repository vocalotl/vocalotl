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

80 fresh Common Voice speakers (40 F, 40 M; 70 with a saved take for the clean criteria, rounded down to tens so that no small group can be worked out), run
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

## Part C: a calmer pitch line, missed voice accepted (owner decision 2026-12-22)

Part C confirm runs (scored once): 50951517469

Candidate: round 2's stage-A gate, chosen on round 2's explore data by the registered rule. It uses the shipped octave reference because part
A did not ship. Settings: level 10 dB over the noise floor for 80 ms; floor over 1 s from unvoiced runs of at least 50 ms; seeded;
median of 3 and One Euro (0.5 Hz, 0.5); holdOct 8; reference kept 400 ms. Speakers: 24 fresh LibriSpeech speakers (12 F, 12 M), none
in any earlier list. Noise: DEMAND channel 4 environments. Run [50951517469](https://github.com/vocalotl/vocalotl/actions/runs/50951517469)
(commit 0152d40; frozen code hashes and `crates/dsp` tree matched; run attempt 1). `results3_confirmC.json` sha256 `dff3de16…`
(artifact `livepitch3-confirmC`).

| | Shipped | Candidate | Check |
|---|---|---|---|
| 1 added latency | 0 ms | 30 ms | <= 80: pass |
| 2 step / glide lag | 20 ms | 50 ms | <= 150: pass |
| 3 jitter | 5.0 cents | 2.7 | below: pass |
| 4 on-screen jumps, clean | 12.05 a minute | 1.96 | below: pass |
| 5 on-screen jumps, 20 dB SNR | 22.29 | 2.71 | below: pass |
| 6 off-reference, clean | 0.09 a minute | 0.89 | <= shipped + 1: pass |
| 7 noise alone drawn as voice | 15.3 % | 3.5 % | below: pass |
| 10 octave leap lag | 95 ms | 95 ms | <= 150: pass |
| Missed voice, clean (reported) | 5.3 % | 12.6 % | **+7.2 points** |
| Missed voice, 30 dB | 7.1 % | 14.5 % | +7.4 points |
| Missed voice, 20 dB (reported) | 9.9 % | 19.6 % | **+9.7 points** |
| Missed voice, 10 dB | 17.2 % | 35.0 % | +17.7 points |

**Decision: ship.** Every registered check passes. The cost is missed voice, which the owner accepted:
- about 7 points more of the voice is not drawn in a quiet room;
- about 10 points more at 20 dB SNR (one frame in five is not drawn, against one in ten);
- 18 points more at 10 dB.

Also reported:
- Onset octave errors (50 ms at half or double pitch at the start of a phrase) are drawn in 35.6 % of frames, against 24.3 %. The
  gate's median of 3 lets two-frame runs through.
- Onset false-octave flags fell from 7.6 % to 0.0 %.
- A voiced run is drawn once it is 80 ms long; then its start is filled in (the harness's added latency, 30 ms).

Against the predictions:
- Noise false voiced 3.5 % (predicted 1-6 %).
- Clean jumps 1.96 a minute (predicted 1-4).
- Jitter 2.7 cents (predicted 3.2-3.7; lower than predicted).
- Missed voice +7.2 points clean and +9.7 at 20 dB. The prediction was +15 to +25 and +12 to +20, so less voice is lost than predicted.
- Leap lag 95 ms (predicted 100-140).
- Ships (predicted 70 %).

### Part C ship: held for the lead (the room-noise e2e does not hold)
The change is on branch `livepitch-partc-ship` (commit ec0f822): `SETTINGS` set to the gate, round 2's settings kept as `ROUND2`.
Tests:
- Unit test `shipped: room noise alone draws nothing; a voice over it is drawn` (Node, real dsp, fresh white, pink and brown
  noise, 10 s each). It fails on the old settings and passes.
- E2E `room noise alone (<kind>) draws no trace; a voice in that room is drawn` (fake microphone, 4 s looped synthetic noise from
  the moment the microphone opens). It fails on the old build (3 of 3), as required. It also fails on the gated build: 17 of 40 runs
  with white noise at 0.03 RMS. Pink and brown noise at 0.003-0.05 RMS draw brief bursts, 0-6 % of frames over 10 s, recurring
  with the 4 s noise loop, mostly near the tracker floor (61-67 Hz) or around 170 Hz.

The registered rule allowed the ship: noise alone drawn 3.5 % against 15.3 %, so not zero. The requested test, "room noise alone
draws no trace", is not true of the confirmed gate, so it is not landed on main. Whether to ship as is, or to register a follow-up,
is the lead's call.
The e2e `speech-like syllables` (`live.spec.ts:483`), 150 runs at 12 workers under load:
- before this round: 5 failed;
- with the part C build: 6 failed (each a dotted run);
- part C does not make it reliable.

## Addendum, 2026-12-22: part C held after review, and corrections

The sections above are left as written. Where they differ from this one, this one holds.

### Part C is held, not shipped
The "**Decision: ship.**" under "Part C" is the registered rule's outcome. **The ship was held** by the lead: the app's `SETTINGS` on
main are still round 2's. The change stays on branch `livepitch-partc-ship`. Reason: the independent review found a cost that the
table above leaves out.

The missing row (`rmsCents` in artifact `livepitch3-confirmC`; frames both voiced offline and counted):

| rms error against offline pYIN, cents | Shipped | Candidate |
|---|---|---|
| clean | 31.2 | **100.8** |
| 30 dB SNR | 130.7 | 96.7 |
| 20 dB SNR | 194.8 | 97.0 |
| 10 dB SNR | 276.1 | 134.4 |

It was not a registered check. Round 2's explore results (`bench/livepitch/results/results2_explore.json`) already showed about
99-105 cents clean for every gated and smoothed candidate against 21.6 for the pipeline then shipped.

### Where the error comes from (synthetic only; not the confirm speakers)
The artifact holds pooled figures only, so the confirm error itself cannot be broken down. This is the app's test recording (a
synthetic voice reading the Rainbow Passage) through the same code (`bench/livepitch/partc_rms.ts`). On it the shipped pipeline reads
0 cents by construction (the streamed frames equal the offline track), so all of the candidate's error is what the candidate adds.

| Pipeline | rms (cents) | median abs | within 50 cents | jitter, synthetic vowels (cents) | step lag |
|---|---|---|---|---|---|
| shipped | 0 | 0 | 100 % | 4.8 | 20 ms |
| candidate | 86.4 | 36.2 | 60.9 % | 2.5 | 50 ms |
| candidate without One Euro | 59.7 | 14.9 | 87.2 % | 4.7 | 30 ms |
| candidate without the median of 3 | 55.8 | 22.6 | 77.7 % | 2.5 | 40 ms |
| candidate without both | 23.2 | 0 | 99.4 % | 4.8 | 20 ms |

- **It is mostly lag.** Against the reference delayed by 20 ms the candidate's error falls from 86 to 46 cents.
- Of the squared error, about 43 % is One Euro, 49 % the median of 3 (each averaged over removing it first or second), and 7 % is
  what the gate leaves without them (the start of a voiced run, and jumps).
- By where the frame is (share of the candidate's squared error, share of frames): first 100 ms of a voiced run 30 % (24 %);
  a jump of more than 3 st within 50 ms 35 % (6 %); a move of 1-3 st 30 % (29 %); pitch moving 1 st or less 5 % (42 %).
- Octave errors: none on this recording (no frame within 150 cents of one or two octaves off). The harness's octave leap lag is 95 ms
  for both pipelines. So the lag is on ordinary pitch movement, not on octave leaps.

### What would cut it (not changed; needs a new registered round)
One Euro alone is not enough while the median of 3 stays: beta 2, 5, 10 and 50 (now 0.5) give 71, 66, 64 and 61 cents. The minimum
cutoff (0.5-4 Hz) hardly matters. Without the median (`medianN` 1):

| One Euro beta, no median | rms | median abs | within 50 cents | jitter | step lag |
|---|---|---|---|---|---|
| 0.5 | 55.8 | 22.6 | 77.7 % | 2.5 | 40 ms |
| 2 | 35.5 | 10.2 | 92.9 % | 3.5 | 30 ms |
| 5 | 28.9 | 5.3 | 97.1 % | 3.9 | 20 ms |
| 10 | 25.9 | 3.1 | 98.2 % | 4.2 | 20 ms |

A candidate to register: `medianN` 1, One Euro 0.5 Hz with beta 5. With pink noise 20 dB under the same recording it reads 27 cents
with no on-screen jumps (shipped: 71 cents, 3.9 jumps a minute). One synthetic voice and one noise: jumps, noise drawn as voice and
onset errors on real speech are not known for it.

### Room noise: a correction to "Part C ship: held for the lead"
That section's gated-build failures (17 of 40 white, bursts of 0-6 % for pink and brown) match what the **ungated** build does, and do
not reproduce on the gated one. Likely (not proven) a preview server still serving the old build was reused. Measured again with both
builds on their own ports, fake microphone:
- Noise drawn in the first 8 s, gated: 0 % in all 192 runs (3 kinds, 4 levels). Ungated: 0-6.75 %.
- The first e2e ("draws no trace"), 40 runs a kind, 12 workers: gated 117 of 120 pass; ungated 22 of 120 pass.
- The 3 gated failures (1 pink, 2 brown) are one burst from the first frame, 12-14 frames (about 0.13 s): until the first unvoiced run of 50 ms
  there is no noise floor, so whatever the tracker calls voiced is drawn. **Open item for a registered round.** No burst recurring
  with the 4 s noise loop was seen.
- The e2e now on the branch counts frames after the first second and asks for under 0.8 % (noise RMS 0.01): gated 120 of 120 pass;
  ungated fails 40 of 40 pink, 29 of 40 brown, 12 of 40 white.
- The count "6 of 150 failed with the part C build" for `speech-like syllables` may have the same fault; it was not re-measured.

The unit test on the branch was `room noise alone draws nothing` on one seed at one level. It now says what it covers: synthetic
white, pink and brown noise, 3 seeds, RMS 0.003, 0.01 and 0.05, in Node.

### Part B
- The clean bias printed as "+0.70" in the confirm table is **above** the limit 0.70 (the scorer fails it), over 70 speakers (rounded down to tens).
- **The shipped app path is not the one scored.** The confirm run scored the study's offline path, and the held-vowel figures used the
  code frozen for it. Since then the live session's runs, sample rate and voice over noise changed (commit 3e8c3a9) and it tracks F0
  itself at 16 kHz (`live-breath-equivalence-results.md`: that check failed clean, E1 -0.087 dB, and the fix is checked on synthetic
  audio only). The floor rule `G15u5` is as scored; the app's readings with it have not been re-scored.

### Labels
`frozen3.json` called part C's candidate "median of 1": that is the octave reference (`octRefN` 1), not the running median, which
is 3. The label now says so; the artifact of run 50951517469 keeps the old text. No setting in the file changed.

