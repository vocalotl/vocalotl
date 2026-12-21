# Pre-registration: a speech gate for live weight and breathiness (2026-12-22)

Written and committed before any Common Voice audio was read for this study and before any scoring. Follows `prereg-live-vq-phone.md` (results `live-vq-phone-results.md`): weight W1f 6 s passed on people's own devices and in noise ("Too noisy" below 23 dB voice over noise); breathiness B1h 3 s failed at 20 dB added noise; and on **noise alone** live readings appeared in 18 % of weight and 34 % of breathiness updates (living room 50 % / 75 %), because the 25 dB level gate is relative to the loudest recent sound. That blocks any build.

## Question

1. Does the voicing gate of the app's live pitch (`app/src/lib/livepitch.ts`, `Classifier`: the tracker calls the frame voiced, its level is some dB above an adaptive noise floor, and it is part of a long enough voiced run) stop readings on noise alone, while weight W1f 6 s still passes on speech, clean and in noise?
2. With that gate, does breathiness B1h pass in noise at a 6 s window (and at 3 s)?

## The gate (`crates/dsp/src/livevq.rs`, `SpeechGate`, `speech_frames`)

A port of the live pitch `Classifier` gate, frame by frame (10 ms) on the same F0 track the estimator already uses (`f0::track_f0`, pYIN; the app runs the same tracker live as `vl_f0_track_vp`): a frame passes when the tracker calls it voiced, pYIN's voicing probability is at least θ (θ = 0: round 1 of the live pitch study found pYIN's probability too low on real speech to use), and its level (25 ms window, as the app) is at least *margin* dB above the **noise floor**, the quietest frame the tracker calls unvoiced among the last 3 s; passing frames are used only in runs of at least *run* frames (a gap of up to 3 frames after a used frame does not restart the count; the start of a run is filled in once the run is long enough). One addition: frames whose level window is more than 5 % exact zeros do not set the floor. Only the 0.3 s digital-silence joins of the test streams have them; without it the clean streams would have no floor at all. On top of this the estimator keeps its own rules unchanged (25 dB below the recent loudest frame, creak floor, 0.05-0.15 s chunks, frames needed per window).

Four gates, nothing else varied:

| Gate | margin (dB) | shortest run | |
|---|---|---|---|
| G6 | 6 | 60 ms | lighter |
| G10 | 10 | 80 ms | the live pitch round-1 candidate (`CANDIDATE`) |
| G10L | 10 | 150 ms | longer runs |
| G15 | 15 | 80 ms | stricter level |

The live pitch round 2 (`prereg-live-pitch-smoothing-2.md`, run separately on LibriSpeech) tunes the pitch display's gate; this study does not tune that gate, it asks which of these four is enough for weight and breathiness. If the app ships a different pitch gate, its settings would need the same check here before weight and breathiness use it.

## Primaries (fixed), each with the gate chosen on explore

- **Weight: W1f, 6 s** (as in the phone check, gated).
- **Breathiness: B1h, 3 s and 6 s** (gated). Breathiness ships with the **shortest** of the two windows that passes everything.

Calibration constants are **fixed** from the first study (`bench/livevq/phone_score.py` K: W1f 6 s +0.53, B1h 3 s −1.38, B1h 6 s −1.36 dB); a gated estimator takes its ungated constant. Nothing is fitted. Secondary (decide nothing): the ungated W1f and B1h, W1f 3 s, and the gates not chosen.

## Data

- **Speakers** (`bench/livevq/gate_pick.py`, run in workflow `live-vq-gate.yml`, plan job; the list goes only to the private release `cv-livevq-gate` of `vocalotl/vocalotl-data`): eligibility exactly as the phone check (Common Voice 26.0 English subsets, dev folds 0-3, F or M, not touched or disputed, not excluded or in the R3 drop list, no id in any list under `bench/real/`, not in the locked session list, a session of at least 20 clips in the own subset), and further **not in the dev session list** (no earlier Common Voice session study read them) and **not in the phone check's list**. Per sex, ordered by sha256("20261222:livevq-gate:<speaker>"): the first 12 **explore**, the next 40 **confirm**.
- **Counts (plan-only run [50910482027](https://github.com/vocalotl/vocalotl/actions/runs/50910482027), commit c24adfe; no audio read):** eligible fresh speakers F 617, M 1993 (after removing the phone check's 40 + 40); picked **12 F + 12 M explore, 40 F + 40 M confirm**, 104 in all, none in an earlier study.
- **Takes, copies, stream, noise mixing**: exactly as the phone check (`phone_prep.py`, take A 6 clips, take B 14, WORLD copies of the first 8 clips of B, B joined with 0.3 s silence; DEMAND channel 1, six environments, one per speaker by hash, added at **30, 20 and 15 dB**; the app's voice over noise of every stream).
- **Noise alone, changed**: every speaker gets **all six** environments, 20 s each from a start fixed by the speaker and environment (FNV-1a), at the gain that puts it 20 dB below the speech power of the speaker's clean stream. Confirm: 80 × 20 s = 1600 s = 16 000 updates per environment and window.

## Criteria (confirm; each must hold for the primary)

- **Clean stream: criteria 1-9 of the phone check, same bounds** (weight band 5.0, breathiness 2.6 dB; coverage ≥ 0.90; criterion 9 carried over from `bench/livevq/cost.json`: the gate adds a level and a running minimum per 10 ms frame, which the app's live pitch already computes).
- **Noise, per SNR: N1 and N2 as the phone check; N3 coverage ≥ 0.80** (was 0.90: the gate drops the frames that do not stand out from the noise, by design).
- **Noise alone: A1 readings in ≤ 5 % of all updates (pooled over the six environments); A2 ≤ 10 % in the worst environment.**

## Gate choice (explore, 24 speakers; may be rerun; the gate is then fixed for confirm)

Among the four gates whose noise-alone share is at most **3 % pooled and 7 % in the worst environment** for every primary (W1f 6 s, B1h 3 s, B1h 6 s), the one with the highest mean N3 coverage at 15 dB over the three primaries. If none qualifies, the one with the lowest worst-environment share (the larger over the primaries). The stricter explore bounds leave room for the confirm data. Only this choice is made on explore; the explore tables are reported.

## Decision rule (confirm, per measure)

- **Ship live on the check-in scale with the chosen gate** when the primary passes clean 1-9, N1-N3 at 30 and 20 dB, and A1-A2. **"Too noisy" threshold** T: the lowest SNR among 20 and 15 dB at which N1-N3 pass, T = the median app voice over noise at that SNR, rounded up. Breathiness: the shortest passing window (3 s before 6 s).
- **Not shipped** otherwise. If the primary passes clean, 30 dB and A1-A2 but not 20 dB, a quiet-room-only display is an owner decision (reported, not decided). If A1-A2 fail, nothing ships live, whatever the other criteria say: readings on noise alone are the blocker this study is for.
- Weight's earlier result (W1f 6 s ungated, T = 23 dB) is not a fallback: without a speech gate it reads noise.

## Predictions (before running)

| | Expected |
|---|---|
| Gate chosen | G10 or G10L (60 %); G15 (25 %); G6 (15 %) |
| Noise alone, chosen gate, confirm | W1f 6 s 1-6 % pooled, B1h 3 s 2-8 %; worst environment living room or kitchen 4-20 %; A1-A2 pass for W1f 6 s 50 %, for B1h 3 s 40 % (voiced noise such as voices or music in a recording cannot be told from the user) |
| W1f 6 s gated, clean | as the phone check: bias within ±0.8, LoA about ±4.5, coverage ≥ 0.97; passes 1-9 80 % |
| W1f 6 s gated, noise | N3 coverage 0.95 / 0.90 / 0.82 at 30 / 20 / 15 dB; N1-N3 pass at 30 and 20 dB 75 %, at 15 dB 45 %; T 23-27 dB |
| B1h gated, noise | the gate removes the lowest-SNR frames, so the noise shift shrinks (20 dB: −0.4 to −0.7 dB); B1h 6 s passes at 20 dB 55 %, B1h 3 s 30 % |
| Decision | weight ships 40 % (most likely failure: A2 in one environment); breathiness ships 25 % (B1h 6 s more likely than 3 s) |

## Rehearsal before registration (synthetic only)

`vocalotl-livevq --noise --gate-study` and `gate_score.py` were run on two fake speakers cut from the synthetic app fixture (`app/tests/fixtures/fixture.wav`) with six synthetic noises (white, pink, a modulated hum, babble made of the fixture's own reading, bursts, the reading alone); no Common Voice or DEMAND audio was read. It checked that the code runs end to end and the scorer reads it. On it, stationary white, pink and burst noise gave no readings with or without a gate; the hum, babble and speech noises gave readings in 63-96 % of updates with or without a gate (they are voiced and stand out from their own floor). Unit tests: `livevq::tests::speech_gate_needs_the_level_over_the_noise_floor_and_a_long_enough_run`, `speech_gate_ignores_digital_silence_for_the_floor`, `gated_estimator_gives_no_reading_on_voiced_noise_and_the_same_on_clean_speech`; `vocalotl-livevq` `gate_study_runs_w1f_and_b1h_with_and_without_each_gate`; `bench/livevq/test_gate.py`.

## Procedure

1. Commit this file. Dispatch `live-vq-gate.yml` with split `explore`; the score job prints the explore tables and the chosen gate (artifact `live-vq-gate-score-explore`). A code bug found on explore is fixed, committed and reported, and explore is rerun.
2. Dispatch with split `confirm` and `gate` = the chosen gate, once. The score job prints the registered decision (artifact `live-vq-gate-score-confirm`). A code bug found before the confirm score is read is fixed and the run repeated; only the repeat is scored.
3. Results in `docs/research/live-vq-gate-results.md`: predictions next to outcomes, run ids, hashes, pooled figures only.

## Limits

- As the phone check: short read browser clips, MP3, mixed unknown devices; digitally mixed noise (no Lombard effect, no device noise suppression); the "Too noisy" threshold uses the whole stream's voice over noise.
- The noise floor here never sees a long quiet room before the noise starts; a noise that starts suddenly is held back only by the voicing test and the run length until the floor catches up (up to 3 s). A noise the tracker calls voiced in every frame (a steady hum) leaves no unvoiced frame to set a floor, and then the level test passes everything (as in the app's live pitch).
- Other voices, TV and music are voiced and stand out from the floor: no level or voicing gate tells them from the user. If DEMAND's recordings contain such sounds, they count against the gate here.
- The same DEMAND recordings serve explore and confirm (different speakers, different starts).
