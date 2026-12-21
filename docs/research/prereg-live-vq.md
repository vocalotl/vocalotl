# Pre-registration: can weight and breathiness be shown live? (2026-12-21)

Written and committed before any candidate was run on the data below. Owner decision 2026-12-21: live practice becomes one live screen that shows every measure that can be shown live, not just pitch. Pitch is live already; resonance is being worked on separately (live vowel labels). This study asks the same question for weight (H1\*-H2\*) and breathiness (CPPS). Template: `prereg-live-resonance.md`.

## What the saved take measures, and what a live estimator lacks

- **Weight** (`voice.weight.h1h2Star`): median over the frames of the aligned vowel tokens (middle 70 % of each token, 10 ms frames) of H1\*-H2\*, the Iseli-Alwan correction using F1-F3 tracked by DAP at the formant ceiling the scale estimate chose (`weight::token_weight`, `analysis.rs`). Shown when at least 150 corrected frames and a pitch.
- **Breathiness** (`voice.cpps.vowels`): mean Praat CPPS (100 ms window, 2 ms step, 20 ms time smoothing, robust trend) of the frames centred in the vowel tokens (`cpps::cpps_within`). Shown when at least 1000 frames (2 s).
- Live speech has no transcript, so no vowel tokens and no vowel-based ceiling choice. Neither measure needs the **identity** of a vowel (unlike resonance), only **where** vowels are and, for weight, a formant ceiling. So the candidates below need **no vowel labels**. If they fail on agreement, frames restricted by the live vowel labels another agent is building could be a follow-up; this study does not test that.
- The check-in compares a recording with the person's own baseline; the bands are 5.0 dB (weight) and 2.6 dB (breathiness) (`vq-multiday-results.md`).

## Candidates (`crates/dsp/src/livevq.rs`, nothing wired into the app)

Front end as the live resonance research (`live::voiced_chunks_gate`): frames voiced by the same F0 tracker (above the creak floor) and within a level gate of the loudest frame of the last 3 s, cut into chunks of 0.05-0.15 s, each measured once when it closes. A reading pools the frame values of the chunks that ended in the last *W* s (weight: **median**, breathiness: **mean**, each as the saved take), every 0.1 s, for *W* = **1, 3 and 6 s**. This sliding pool is the smoothing (each frame enters and leaves once; the median resists outlier frames); there is no further filter. A reading needs 0.1 + 0.1 *W* s of frames (at most 0.6 s) and 2 chunks (*W* = 1) or 3.

| | Measure | Gate | Detail |
|---|---|---|---|
| W1 | H1\*-H2\* | 25 dB | ceiling of the person's last check-in (here: take A's chosen ceiling; the app stores it as `formantCeilingHz`); F0 rule if missing |
| W1n | H1\*-H2\* | 10 dB ("nucleus") | as W1 |
| W1f | H1\*-H2\* | 25 dB | ceiling by Praat's convention from the running median pitch of the last 3 s: 5000 Hz below 165 Hz, else 5500 Hz (no check-in needed) |
| W2 | H1-H2 uncorrected | 25 dB | no formants (cheapest) |
| B1 | CPPS, 2 ms step | 25 dB | Praat settings as the saved take; each chunk padded by 80 ms for the window and smoothing |
| B1n | CPPS, 2 ms step | 10 dB | as B1 |
| B1h | CPPS, 4 ms step | 25 dB | as B1 at half the cost (smoothing still 20 ms) |

Latency from sound to reading: at most 150 ms (chunk) + 45 ms (F0 look-ahead; CPPS: 80 ms padding) + the update cost. Response to a change: the window.

## Data (development only, fresh; no locked set)

- LibriSpeech train-clean-360 (CC BY 4.0), M3 dev folds 0-4, not touched or disputed, and in **no list** under `bench/real/` (the M3b fit and every locked test list), `bench/live/speakers.json`, `bench/vq_multiday/speakers.json`, `bench/m3/test4_base_voices.json` or `data/validation/exclusions.json`. Per sex ordered by sha256("20261221:livevq:<speaker>"): first 10 **explore**, next 30 **confirm**. List: `bench/livevq/speakers.json` (`bench/livevq/pick_speakers.py`).
- Per speaker one chapter, 12 utterances (`bench/livevq/fetch.py`, Hugging Face parquet copy, as the live resonance run): take **A** = first 4 (the earlier check-in, gives W1's ceiling), take **B** = other 8 (the live session).
- WORLD copies of B's first 4 utterances (`bench/livevq/copies.py`; one analysis, then one synthesis each): `id` (unchanged resynthesis, the reference of every response); `h1m6`, `h1m3`, `h1p3`, `h1p6`: the envelope gains -6, -3, +3, +6 dB at and below 1.25 F0, none from 1.75 F0 (the first harmonic moves against the second: a weight change); `apm6`, `app6`, `app12`: D4C aperiodicity moved by -6, +6, +12 dB, capped at 0 dB (less or more breath noise); `f0x0.70`, `f0x1.40`: pitch scaled, envelope and aperiodicity kept.
- Workflow `.github/workflows/live-vq.yml` (8 shards; binary `vocalotl-livevq`). VCTK is not used: one corpus of home microphones is enough to decide; phones are a stated limit.
- Rehearsal before registration: only the synthetic app fixture (`app/tests/fixtures/fixture.wav`, Piper LJ Speech voice) to check that the code runs and the copies move the measures (on it, saved H1\*-H2\* moved -5.7/-3.0/+2.1/+4.8 dB for the four H1 copies, saved CPPS +0.8/-1.6/-3.1 dB for the three aperiodicity copies). No LibriSpeech audio was read.

## Reference and calibration

- Reference *R* = the saved-take value of take B (same audio, same speaker, same session; `process_speaker`, as the app), only when the app would show it (frames and pitch as above). Weight candidates (W2 included) are compared with saved H1\*-H2\*.
- Calibration constant per candidate and window = median over explore speakers of (mean live reading − *R*), subtracted on confirm. Nothing else is set on explore.

## Criteria (confirm, 60 speakers; dB; each must hold)

Bounds scale the resonance bounds by the band (resonance: bias 27 %, sex 41 %, repeat 41 %, F0 41 % of its 7.6 % threshold).

| # | Quantity | Weight | Breathiness |
|---|---|---|---|
| 1 | Bias: mean over speakers of (mean live − *R*) | ≤ 1.3 in size | ≤ 0.7 |
| 2 | Sex difference of that bias (F − M) | ≤ 2.0 in size | ≤ 1.0 |
| 3 | Within-sex correlation of mean live with *R* (deviations from sex means, pooled) | r ≥ 0.80 | r ≥ 0.80 |
| 4 | Limits of agreement of single readings, speakers equally weighted: bias ± 1.96 √(between-speaker var + mean within-speaker var) | inside ± 5.0 | inside ± 2.6 |
| 5 | Repeatability: SD of non-overlapping readings within a speaker (≥ 3 readings), median over speakers | ≤ 2.0 | ≤ 1.0 |
| 6 | Coverage: updates with a reading / updates whose window holds ≥ *W*/3 s of voiced frames | ≥ 0.90 | ≥ 0.90 |
| 7 | Slope on a within-speaker change: through-origin slope of the live response (mean reading on a copy − on `id`) on the saved-take response (same), pooled over speakers and copies (weight: the 4 H1 copies; breathiness: the 3 aperiodicity copies) | 0.80-1.20 | 0.80-1.20 |
| 8 | F0 robustness: copies × 0.70 and × 1.40, mean over speakers of (live response − saved response) | each ≤ 2.0 in size | each ≤ 1.0 |
| 9 | Cost in WebAssembly, headless Chromium, 4x CPU throttle, the fixture's 29 s reading in 100 ms updates, 3 runs: worst run's 95th percentile per update; latency 150 + 45 (CPPS 80) + that | p95 ≤ 25 ms and latency ≤ 250 ms | same |

Criterion 9's update includes the readings of all three windows (conservative); the F0 track and the chunk gate are computed before the timed loop (live, the pitch tracker already runs and the gate is a running maximum). Bias intervals (speaker bootstrap) and the slopes against the designed change are reported; decisions use point values. A quantity that cannot be computed fails.

**Relative-only option** (change from the start of the session, no number on the check-in scale; no calibration): start reference = mean of the readings in the first 20 s of take B's stream; then every non-overlapping reading from 20 s + *W* on. **R**: 1.96 × the root mean square over speakers of (reading − start reference) ≤ the band (5.0 / 2.6 dB): a session without change rarely shows a change as large as the check-in's. Passes with R, 6, 7 and 9.

## Decision (per measure)

- **Show live on the check-in scale:** some candidate passes 1-9 at some window. The shortest passing window, then the narrower limits.
- **Show live as change from the start only:** none does, and some candidate passes the relative option. Shortest window, then the smallest noise.
- **Don't show live:** otherwise.
- Any of these is followed by a mockup round (no UI here) and a phone check (Common Voice or pilot) before the build. A candidate that fails only 9 is reported as "passes all but cost": it does not pass.

## Predictions (before running)

| | Expected | Most likely failing |
|---|---|---|
| W1 | r 0.80-0.92; 6 s LoA ± 4-6 dB, 3 s ± 5-7; repeat SD 6 s 1.5-2.5; slope 0.8-1.0; cost passes (about 3 ms unthrottled in WASM on the fixture) | 4, 5 at 1 and 3 s; borderline at 6 s |
| W1n | as W1 but few frames | 6 (coverage) |
| W1f | as W1, sex difference up to 1.5 dB; F0 copies can switch the ceiling | 4, 5, maybe 8 |
| W2 | sex difference 2-4 dB (H2 lifted by F1 at high pitch); F0 copies differ from the corrected saved value | 2, 8, 4 |
| B1 | r 0.85-0.95; 3 s LoA ± 1.5-2.2; repeat SD 3 s 0.5-0.9; slope 0.8-1.0; cost about 7 ms unthrottled, so 25-35 ms at 4x | 9 (cost); 4 and 5 at 1 s |
| B1n | as B1, coverage lower at 1 s | 9, 6 at 1 s |
| B1h | as B1 (same smoothing), cost about half | 4, 5 at 1 s |
| Relative | weight 6 s noise band 3.5-5.5 dB; breathiness 3 s 1.2-2.0 dB | weight R at 1-3 s |

Overall: breathiness shown live on the check-in scale (B1h at 3 or 6 s) 55 %, relative only 20 %, not at all 25 %. Weight on the check-in scale (W1 at 6 s) 30 %, relative only 30 %, not at all 40 %.

## Procedure

1. Commit this file, the code, the speaker list and the workflow. Run the workflow once.
2. `python3 -I bench/livevq/score.py bench/livevq/speakers.json explore cost.json live-vq-*.jsonl.gz`: the calibration constants and an explore table (may be rerun; a code bug found here is fixed, committed and reported).
3. The same with `confirm` once. Results in `docs/research/live-vq-results.md`, predictions next to outcomes, artifact hashes and run ids.

## Limits

- LibriSpeech is read audiobook speech on home microphones, often edited; phones (AGC, noise suppression) are worse, and background noise lowers CPPS. A pass needs a phone check before the build.
- The F0 track is computed over the whole stream with the same tracker (live pitch runs it on sliding windows), as in the resonance study.
- Same audio for live and reference (take B): this tests the estimator, not day-to-day change (the bands cover that); take A is reported.
- The within-speaker changes are WORLD manipulations of real speech (a raised or lowered first harmonic, more or less aperiodicity), not people changing their voice; real changes also move other harmonics, formants and pitch.
- Several candidates and windows are tried per measure; the explore split only sets one constant each, but the chance that one passes by luck is higher than for a single candidate.
