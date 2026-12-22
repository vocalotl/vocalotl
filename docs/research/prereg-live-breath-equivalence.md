# Pre-registration: does the app's live breathiness compute what the gate study scored? (2026-12-22)

Written and committed before the check reads any Common Voice audio. Follows the independent review of live breathiness (2026-12-22), which found that the app's path differs from the estimator scored in `live-vq-gate-results.md` (B1h, 6 s window, gate G15, calibration +1.36 dB, "Too noisy" below 28 dB): (a) runs still open were cut in 150 ms pieces from their start and kept that way, (b) the frames come from the live windowed tracker (`PitchStream`, 25-frame overlap) and the levels were taken at the microphone rate, not from the offline `track_f0` at 16 kHz, (c) "voice over noise" used a new formula (90th percentile of the gated speech frames minus the lowest unvoiced frame of 3 s), not `checks::check_audio`'s, on which the 28 dB threshold was set.

This is an implementation check, not a new study: no estimator, gate, window, calibration or threshold is chosen or changed by it.

## The app's path as registered (`crates/dsp/src/livebreath.rs`)

Changed before registration, on synthetic data only (the fixture `app/tests/fixtures/fixture.wav` and the rehearsal below):

1. **Runs (a).** The gate and the runs are computed on the stream's own frame numbers (`live::voiced_runs_mask`), and a closed run is cut exactly as the study cuts it (`live::cut_run`, shared with `voiced_chunks_mask`) and measured on the stream's own sample positions (`livevq::cpps_chunk_values`, shared with `chunk_values`). A run still open is read in 150 ms pieces from its start (so a held vowel is read while it goes on); when it closes, those pieces are dropped and the run is measured again as the study cuts it. The old code also measured the chunks after the first 12 s at times shifted by float rounding of the trimmed buffer's offset (a persistent −0.03 to −0.15 dB on the fixture); gone. Fixture, session fed the offline track, every update against `run_stream`: 193 updates read by both, 122 identical, mean difference −0.0016 dB, worst 0.357 dB (all at updates where a run is open), one update read by the study only (test `every_update_matches_the_study_estimator_on_the_fixture`).
2. **Rate (b, levels).** The session resamples the microphone to 16 kHz (`resample::StreamResampler`, the same output as `resample_to`) before the gate, the levels, CPPS and voice over noise. The study's streams were 16 kHz; at 48 kHz white noise spreads over three times the band and `check_audio` reads its floor about 4.8 dB higher (test `voice_over_noise_is_check_audios`).
3. **Voice over noise (c).** `checks::check_audio`'s definition (`checks::voice_over_floor`, now shared by `check_audio`): the 95th percentile 20 ms frame level minus the median level of the frames in pauses of at least 0.6 s, over the **last 60 s** of audio, with frames of digital silence (below −90 dBFS) left out first (a microphone's first blocks can be exact zeros); none while the window holds no speech frame or no such pause. On the synthetic rehearsal a 12 s window read 1.8 dB and a 6 s window 3 dB under the whole stream's figure; 30 s and 60 s matched it.

The windowed tracker (b, frames) is not changed: it is the live pitch tracker, and the session takes its frames as the worker gives them.

## Method

- **Data**: the **24 explore speakers** of the gate study (12 F, 12 M; list in the private release `cv-livevq-gate`, column 6 `explore`). Not a locked set and not the confirm speakers. Take B stream exactly as the gate study (`phone_prep.py`, clips 7-20 of the session at 16 kHz, joined with 0.3 s of silence), clean and with the speaker's DEMAND environment (`noise_of`) at **30, 20 and 15 dB** (`noisy`).
- **Study path**: `livevq::run_stream` with `livebreath::spec()` (B1h 6 s + G15) on the offline `f0::track_f0` of the stream, updates every 0.1 s, plus the calibration; its voice over noise is `check_audio` of the whole stream (the figure the threshold came from).
- **App path**: `livebreath::worker_readings` on the stream resampled to 48 kHz: 128-sample blocks (the AudioWorklet), `PitchStream`'s windowed tracking emulated as `livepitch.ts` does it (25-frame overlap, 4 new frames, 45 ms look-ahead, `vl_f0_track_vp` = `track_f0` at the microphone rate), a reading whenever 200 ms of audio have passed since the last, exactly as `livepitch.worker.ts`.
- Updates are paired by time (the app's update times are multiples of 0.2 s, on the study's 0.1 s grid). Code: `vocalotl-livevq --breath-equiv`, workflow `live-breath-equiv.yml`, scorer `bench/livevq/equiv_score.py` (pooled figures only; per-speaker summaries only in the private release `cv-live-breath-equiv`).

## Criteria (each condition; all must hold)

- **E1 (readings)**: the mean over speakers of each speaker's mean paired difference (app minus study, over updates read by both) is within **±0.05 dB**, in each of clean, 30, 20 and 15 dB.
- **E2 (voice over noise)**: at 30, 20 and 15 dB, the median over speakers of the app's voice over noise (each speaker's median over its updates with one) is within **±0.5 dB** of the median over speakers of the study's.

Reported, deciding nothing: pooled mean and mean absolute difference over updates, the range of speaker means, the share of updates read by one path only, the clean condition's voice over noise (its joins are digital silence, which the app leaves out), the share of updates with a reading but no voice over noise.

## Decision

- Pass: the app's path is taken as the scored estimator; nothing changes.
- Fail: the app's path is changed to match the study where it differs (for example the frames or the voice-over-noise window), re-checked on synthetic tests only, and reported. The check is not rerun on these speakers to tune it.

## Predictions

| | Expected |
|---|---|
| E1 | within ±0.02 dB in every condition (70 %); a failure most likely at 15 dB, where the gate's decisions sit closest to the noise |
| Updates read by one path only | under 2 % at 30 and 20 dB, under 5 % at 15 dB |
| E2 | within ±0.3 dB (65 %); the app's figure a little higher than the study's, because the windows early in a stream have less speech, or lower when a 60 s window holds fewer pauses |
| Decision | pass 65 % |

## Rehearsal (synthetic only)

`vocalotl-livevq --breath-equiv` and `equiv_score.py` on two fake speakers cut from the fixture's Rainbow Passage (four copies each, 0.5 s of −62 dB noise at both ends, the second at half level; take A one copy, B three; about 88 s) with a white and a brown-ish synthetic noise; no Common Voice or DEMAND audio read. E1: clean +0.019, 30 dB +0.011, 20 dB +0.000, 15 dB −0.005 dB; E2: +0.15, +0.14, +0.14 dB; read by one path only 0 to 2.4 %; pass. Before the 60 s window (the audio kept, 12 s) E2 was −1.3 to −1.6 dB. Tests: `livebreath::tests::*`, `resample::stream_tests::*`, `bench/livevq/test_equiv.py`.

## Limits

- The 48 kHz input is the 16 kHz stream upsampled: it has nothing above 8 kHz, as a real microphone would; the session resamples to 16 kHz first, so only the windowed tracker sees the difference.
- Digitally mixed noise; one rate (48 kHz; 44.1 kHz devices go through the same resampler).
- The worker reads on the clock; here on the audio's time (blocks arrive at the audio rate).
