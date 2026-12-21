# Pre-registration: live weight and breathiness on people's own devices and in noise (2026-12-21)

Written and committed before any Common Voice audio was read for this study and before any scoring. Follows `prereg-live-vq.md` (the first study, LibriSpeech home microphones; results `live-vq-results.md`), which named this phone check as the step before a build.

## Question

Do the two settings chosen for the build still pass the first study's criteria on browser recordings made on contributors' own phones and computers, and how much background noise can they take before the live screen must hide them ("Too noisy")?

## Primaries (two, fixed)

- **Weight: W1f, 6 s window** (H1\*-H2\*, pitch-rule formant ceiling, 25 dB level gate, median of the frames of the last 6 s).
- **Breathiness: B1h, 3 s window** (Praat CPPS, frames every 4 ms, 25 dB gate, mean of the frames of the last 3 s).

These were chosen after the first study was scored, among the settings that passed all nine criteria there (the registered picks were W1f 3 s and B1 3 s). To avoid repeating that study's multiplicity, only these two decide anything here. Every other candidate and window of `crates/dsp/src/livevq.rs` (W1, W1n, W2, B1, B1n; 1, 3 and 6 s) is computed and reported as **secondary** and decides nothing.

**Calibration constants are fixed** from the first study's explore split (`bench/livevq/explore.txt`): W1f 6 s **+0.53 dB**, B1h 3 s **−1.38 dB** (the others as listed in `bench/livevq/phone_score.py`). Nothing is fitted or re-calibrated on these data, so there is no explore split: every speaker is scored once.

## Data

- **Speakers** (`bench/livevq/phone_pick.py`, run in workflow `live-vq-phone.yml`, plan job; the list goes only to the private release `cv-livevq-phone` of `vocalotl/vocalotl-data`): Common Voice 26.0 English subsets (CC0; the private release copies), dev folds 0-3 of `data/splits/m3_speakers_commonvoice.json`, labelled F or M, not touched or disputed, not in `data/validation/exclusions_commonvoice.json` or the R3 drop list, no id in any list under `bench/real/`, not in the locked session list, with a session (clip-number gap rule, `crates/pipeline/adapters/sessions.py`) of at least 20 clips in their own subset. Pool 1 = those **not** in the dev session list (`sessions_speakers_dev.txt`, the 518 speakers whose sessions the voice-quality, pitch, rejection-rate and band-limit studies read); pool 2 = those in it. Per sex, ordered by sha256("20261221:livevq-phone:<speaker>"), pool 1 first, the first 40.
- **Counts (plan-only run [50900921502](https://github.com/vocalotl/vocalotl/actions/runs/50900921502), commit 16424f5; no audio read):** eligible pool 1 F 657, M 2033; pool 2 F 116, M 377; dropped for no session of 20 clips F 272, M 946. **Picked 40 F and 40 M, all from pool 1: no overlap with the earlier Common Voice session studies.** Honest overlap: these speakers are dev-fold speakers, so their clips may have fed the resonance model's cue extraction (M3/M3b fit); that model plays no part in weight or breathiness, and nothing here is fitted. They are disjoint from the first study (a different corpus).
- **Takes** (`bench/livevq/phone_prep.py`): one session per speaker, the largest qualifying one (ties to the earlier), its first 20 clips in clip-number order, resampled to 16 kHz. Take **A** = the first 6 clips (the check-in stand-in), take **B** = the other 14 (the live session; at least 8, else the speaker is skipped and counted). One Common Voice client id is one browser profile on one device, and a session is one sitting, so A and B share the device. Clips are MP3 from the contributors' own phones and computers; device, browser processing (AGC, noise suppression) and room are unknown and mixed.
- **WORLD copies** of the first 8 clips of B (`bench/livevq/copies.py`, unchanged): `id`, `h1m6`, `h1m3`, `h1p3`, `h1p6`, `apm6`, `app6`, `app12`, `f0x0.70`, `f0x1.40`, as in the first study.
- **Stream**: the usable clips of B (or of a copy unit) joined with 0.3 s of silence, as in the first study (`vocalotl-livevq --n-a 6 --n-world 8`).

## Noise conditions (`vocalotl-livevq --noise`)

- **Noise**: DEMAND (Thiemann, Ito & Vincent 2013; CC BY-SA 3.0; Zenodo record 1227121), channel 1 of six environments a person might practise in: DKITCHEN, DLIVING, DWASHING, OOFFICE, PCAFETER (cafeteria babble), STRAFFIC (street). Not used to tune anything in this project (the aligner uses DEMAND only as a held-out test condition). Each speaker gets one environment and start, fixed by the FNV-1a hash of the hashed speaker id (environment = hash mod 6, start = (hash >> 16) mod length, wrapping).
- **Mixing**: the noise is added to the whole B stream (gaps included) at **30, 20 and 15 dB**, SNR = speech power over mean noise power, speech power = mean power of the stream's 20 ms frames within 20 dB of its 95th-percentile frame (the voiced-frame rule of `checks::check_audio`). The clips' own background noise is already in the stream, so the effective SNR is a little lower than the added one.
- **The app's own figure**: the voice-over-noise value of `checks::check_audio` (95th-percentile frame level minus the median level of pauses ≥ 0.6 s) on every version of the stream, so a threshold can be stated in what the app measures. Streams where it cannot be computed (no pause) are left out of its median.
- **Noise alone**: the speaker's 20 s noise segment at the gain of the 20 dB condition, no speech: how often a live reading appears with nobody speaking.
- Only W1f and B1h (windows 1, 3 and 6 s) are run on the noisy streams.

## Criteria

**Clean stream, criteria 1-9 of `prereg-live-vq.md`, unchanged bounds**, reference *R* = the saved take of the clean take B when the app would show it (weight band 5.0 dB, breathiness 2.6 dB):

| # | Quantity | Weight | Breathiness |
|---|---|---|---|
| 1 | Bias (mean over speakers of mean live − *R*) | ≤ 1.3 in size | ≤ 0.7 |
| 2 | Sex difference of the bias (F − M) | ≤ 2.0 | ≤ 1.0 |
| 3 | Within-sex correlation of mean live with *R* | r ≥ 0.80 | r ≥ 0.80 |
| 4 | Limits of agreement of single readings | inside ± 5.0 | inside ± 2.6 |
| 5 | Repeatability (median within-speaker SD of non-overlapping readings) | ≤ 2.0 | ≤ 1.0 |
| 6 | Coverage | ≥ 0.90 | ≥ 0.90 |
| 7 | Slope of live on saved-take response to the WORLD copies | 0.80-1.20 | 0.80-1.20 |
| 8 | F0 robustness (copies × 0.70 and × 1.40) | each ≤ 2.0 | each ≤ 1.0 |
| 9 | Cost | p95 ≤ 25 ms, latency ≤ 250 ms | same |

All nine can be computed. **Criterion 9 is carried over** from the first study's bench (`bench/livevq/cost.json`, the same code on the same synthetic fixture: W1f p95 8.6 ms, latency 204 ms; B1h 9.9 ms, 240 ms); cost does not depend on the recordings. The relative-only option of the first study is computed as before.

**Noise conditions, per SNR** (*R* = the saved take of the **clean** take B, i.e. what a check-in in a quiet room says; the calibration constant applied):

| # | Quantity | Weight | Breathiness |
|---|---|---|---|
| N1 | Bias: mean over speakers of (mean noisy live − *R*) | ≤ 2.5 in size (half the band) | ≤ 1.3 |
| N2 | Limits of agreement of single noisy readings against *R* (as criterion 4) | inside ± 5.0 | inside ± 2.6 |
| N3 | Coverage: updates with a reading / updates eligible on the clean stream | ≥ 0.90 | ≥ 0.90 |

Reported, not criteria: the shift (mean noisy − mean clean live), the bias per environment, the noise-alone reading rate per environment, the app's voice over noise (median and 10th percentile) per condition, bias intervals (speaker bootstrap) of the primaries, the SD of (mean live − saved take A).

## Decision rule (per measure, primary only)

- **Ship live on the check-in scale** when the primary passes criteria 1-9 on the clean stream **and** N1-N3 at 30 and 20 dB. Its **"Too noisy" threshold** T: the lowest SNR among 20 and 15 dB at which N1-N3 pass (15 dB counts only if 20 and 30 pass); T = the median app voice-over-noise of the streams at that SNR, rounded up to the whole dB. Live weight or breathiness is hidden ("Too noisy") when the app's voice over noise of the live audio is below T.
- **Not shipped on the check-in scale** when it passes clean but fails at 20 dB; if it passes at 30 dB, whether to show it only in quiet rooms is an owner decision (reported, not decided here).
- **Change from the start only** when it fails clean 1-9 but passes the relative option (R, 6, 7, 9).
- **Don't show live** otherwise.
- Secondary settings may be described but cannot change this decision.

## Predictions (before running)

| | Expected |
|---|---|
| W1f 6 s clean | bias within ±0.8; sex difference ≤ 1.0; r 0.85-0.95; LoA about ±4.5-5.5 (shorter, noisier clips than LibriSpeech); repeat SD 1.0-1.6; coverage ≥ 0.95; slope 0.85-0.95; F0 within 1.0. Passes 1-9: 55 % (most likely failure: 4) |
| B1h 3 s clean | bias within ±0.5; r 0.85-0.93; LoA about ±2.2-2.8; repeat SD 0.8-1.1; slope 0.85-0.95. Passes 1-9: 50 % (most likely failure: 4, then 5) |
| Noise shift, B1h 3 s | −0.3 / −1.0 / −1.7 dB at 30 / 20 / 15 dB (noise lowers CPPS); N1-N3 pass at 30: 85 %, at 20: 45 %, at 15: 15 % (failing on 2 or 1) |
| Noise shift, W1f 6 s | within ±0.5 / ±1.2 / ±2.0 dB; N1-N3 pass at 30: 80 %, at 20: 45 %, at 15: 20 % (failing on N2) |
| Noise alone | readings in under 5 % of updates for kitchen, living room, washing machine, office and street; 5-30 % for the cafeteria (babble is voiced) |
| Voice over noise | the app measures about 3-6 dB more than the added SNR |
| Decision | weight ships on the check-in scale 30 %; breathiness 25 %; where one ships, T is 24-28 dB voice over noise |

The rehearsal (below) already showed breathiness falling by about 2 dB in white noise at 20 dB; DEMAND noise is mostly low-frequency, so a smaller fall is expected.

## Rehearsal before registration (synthetic only)

`vocalotl-livevq --noise` and the three scripts were run locally on two fake speakers cut from the synthetic app fixture (`app/tests/fixtures/fixture.wav`, Piper LJ Speech voice, at 48 kHz as fake clips), with synthetic white and pink noise in place of DEMAND. No Common Voice or DEMAND audio was read. It checked that the code runs end to end, that the noise is mixed at the asked SNR (unit test in `crates/pipeline/src/bin/livevq.rs`), and that the scorer reads the output. On it, W1f 6 s moved −0.3/−0.8/−1.2 dB and B1h 3 s −0.6/−2.0/−2.9 dB at 30/20/15 dB of white noise; the app measured 34.0/24.5/19.6 dB voice over noise; noise alone gave no reading. The plan-only run above read the session table (counts) but no audio.

## Procedure

1. Commit this file. Run `live-vq-phone.yml` once (all nine datasets; per-speaker readings only in the private release `cv-livevq-phone`, named with the run id; the logs carry counts and hashes only).
2. The score job runs `python3 -I bench/livevq/phone_score.py bench/livevq/cost.json livevq_phone_*.jsonl.gz` once and uploads the pooled table (artifact `live-vq-phone-score`). A code bug found before scoring is fixed, committed and reported; the run is then repeated and only the repeat is scored.
3. Results in `docs/research/live-vq-phone-results.md`: predictions next to outcomes, run id, hashes, pooled figures only.

## Limits

- Common Voice clips are short read sentences, each a separate browser recording (level and lead-in change from clip to clip), MP3-coded; devices and browser processing are unknown and mixed, so this tests "people's own devices" as a population, not any single phone.
- Same audio for live and reference; the F0 track is computed over the whole stream.
- Added noise is stationary-ish recorded noise mixed digitally, not a person speaking in a noisy room (no Lombard effect, no device noise suppression acting on it).
- The "Too noisy" threshold is set on the whole stream's voice over noise; live, the app would compute it over a running window.
- Contributors who record 20 clips in one sitting are keen contributors, not a random sample.
