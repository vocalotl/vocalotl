# Results: does the app's live breathiness compute what the gate study scored? (2026-12-22)

Pre-registration: `prereg-live-breath-equivalence.md` (committed before the run). Run: workflow `live-breath-equiv.yml`, run 50947524258 at 34391f3, all jobs succeeded; 24 explore speakers; artifact `live-breath-equiv-score` (`live_breath_equiv.txt`, sha256 50536cb5…7a0). Pooled figures only; per-speaker summaries stay in the private release `cv-live-breath-equiv`.

## Result: fail (E1, clean)

| condition | speakers read | E1: mean of speaker means (dB) | speaker means, range | pooled mean | pooled mean abs | updates read by both | read by one only (app / study) | voice over noise, app / study median | E2 | reading without voice over noise |
|---|---|---|---|---|---|---|---|---|---|---|
| clean | 24 of 24 | **−0.087** | −1.022 to +0.098 | −0.083 | 0.162 | 8944 | 0.84 % (61 / 15) | 53.34 / 177.59 | (not a criterion) | 11.8 % |
| 30 dB | 24 of 24 | +0.024 | −0.060 to +0.090 | +0.027 | 0.067 | 8993 | 0.31 % (7 / 21) | 34.57 / 34.91 | −0.35 | 1.2 % |
| 20 dB | 24 of 24 | +0.007 | −0.103 to +0.069 | +0.009 | 0.081 | 8947 | 0.37 % (17 / 16) | 26.73 / 26.78 | −0.05 | 8.8 % |
| 15 dB | 24 of 24 | +0.012 | −0.079 to +0.126 | +0.015 | 0.075 | 8708 | 0.72 % (18 / 45) | 22.60 / 22.99 | −0.39 | 22.7 % |

- E1 held in the noisy conditions and failed clean (−0.087 against ±0.05 dB). The clean speaker means range down to −1.0 dB: the clean streams hold digital silence (Common Voice clips are often noise-gated, and the joins are exact zeros), where the paths differ most.
- E2 held at 30, 20 and 15 dB (−0.35, −0.05, −0.39 dB against ±0.5). Clean, the study's figure is meaningless (its pauses are digital silence: 178 dB); the app leaves digital silence out.
- Predictions: E1 within ±0.02 everywhere (70 %): no; failure most likely at 15 dB: no, it was clean. Read by one path only under 2 % / 5 %: yes. E2 within ±0.3 (65 %): no at 30 and 15 dB, within ±0.5. Pass (65 %): no.

## What was changed (as registered: the app's path made to match the study; synthetic re-check only, these speakers not rerun)

Diagnosis, synthetic only: the fixture's passage at 48 kHz with a noise gate (20 ms blocks under −50 dBFS set to exact zero) and digital silence between three copies. The app's path read −0.074 dB against the study; the same session fed the study's offline frames −0.004 dB; the frames from the 16 kHz audio with the pitch display's windowing −0.022 dB. The difference is in the frames (b in the pre-registration): the live pitch display re-tracks 40 ms windows at the microphone rate, and its decisions at a window's end (where the tracker sees least of what follows) differ from the offline track (61 of about 6 240 voiced frames decided otherwise than the offline track at 48 kHz; on the 16 kHz version re-tracked every 200 ms, 4).

Change: the breathiness session no longer takes the pitch display's frames. It tracks F0 itself with the study's tracker (`f0::track_f0`) on its own 16 kHz audio, from 25 frames before the next frame to the end, keeping the frames 80 ms behind the audio (the estimator's delay, which a chunk waits for anyway), once per update (about every 200 ms). The worker sends audio only (`breathPush(pcm)`; `vl_breath_push` with no frames).

Synthetic re-check (`crates/dsp/src/livebreath.rs` tests):

| | before | after |
|---|---|---|
| fixture at 48 kHz, worker path against the study, mean | +0.055 dB | +0.002 dB (median abs 0.001, p90 0.076) |
| noise-gated 48 kHz voice with digital silence, mean | −0.074 dB | −0.007 dB |

Tests: `worker_path_against_the_study_on_the_fixture` (|mean| < 0.01), `worker_path_against_the_study_on_a_noise_gated_48k_voice` (|mean| < 0.02; fails with the pitch display's frames).

## Limits

- The fix is checked on synthetic audio only, as registered; whether it closes the clean-condition gap on Common Voice is not measured. A check on fresh speakers (not these 24, not a locked set) would need a new pre-registration.
- Voice over noise held E2 within 0.4 dB; the app reads slightly under the study at 30 and 15 dB.
- A steady hum the tracker calls voiced throughout skips the "Too noisy" check (no pause): a limit of the study's gate, kept.

## Erratum (2026-12-22)

The −0.074 → −0.007 dB of the noise-gated 48 kHz voice in the tables above was measured with the gate G15. With the gate the app now runs (G15u5) the same synthetic test reads −0.0347 dB with the pitch display's frames and −0.0080 dB with the session's own tracking (451 updates read by both). The fixture's +0.055 → +0.002 dB is unchanged.
