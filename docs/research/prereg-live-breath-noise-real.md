# Pre-registration: a faster "Too noisy", and the app's breathiness path on real voices (2026-12-22)

Written and committed before the check reads any Common Voice audio. Two items on the same fresh speakers, one explore run and one
confirm run:

- **Item 2.** Live breathiness shows "Too noisy" below 28 dB voice over noise: `checks::check_audio`'s figure (95th percentile of the
  20 ms frame levels minus the median level of the pauses, runs of at least 0.6 s under `p05 + 0.3 (p95 − p05)`) over the last 60 s
  (`V60`). A pause is judged against the quietest 5 % of the minute, so when a room gets louder its pauses are taken for speech until
  the louder room fills most of the minute: "Too noisy" shows about 50 s late and clears about 9 s after the room is quiet again (test
  `too_noisy_sets_and_clears_after_the_room_changes`, synthetic). Wanted: shows within about 5 s and clears within about 5 s, with the
  28 dB threshold keeping its meaning, that is, the figure still agrees with `check_audio` of the speech it is about.
- **Item 3.** The app's path as it now runs (own F0 tracking, runs cut in 150 ms pieces from their start, measuring ahead, fail-closed
  without a noise figure; commit f6f607f) against the study's estimator (`livevq::run_stream`, B1h 6 s + gate G15u5, plus the
  calibration), with the equivalence check's criteria (`prereg-live-breath-equivalence.md`). That check failed clean (−0.087 dB) on
  the gate study's explore speakers; the fix (own tracking) was checked on synthetic audio only, and the run cutting changed since.

Nothing here changes the estimator, gate, window, calibration or the 28 dB threshold.

## Candidates for item 2 (`checks::voice_over_recent_floor`, `livebreath::NOISE_RULES`)

The voice level stays `V60`'s (95th percentile of the last 60 s). The floor: the median level of the pauses (the same rule: runs of at
least 0.6 s under `p05 + 0.3 (p95 − p05)`) among the last **W** seconds, with `p05` of those W seconds; when they hold no such pause,
the same over the last 2W, 4W, ... s, and at last `V60`'s floor. So the floor is of the most recent pauses, judged against the
quietest frames of the last seconds. Digital silence is left out first, as for `V60`. Fail-closed is unchanged: no figure (no speech
in the window, or no pause in 60 s) means no reading.

| rule | W | synthetic room change (−65 → −38 dB room, speech −20 dB, a pause every 2.1 s): shows / clears after |
|---|---|---|
| V60 (now) | 60 s, report only | 50.0 s / 8.8 s |
| R3 | 3 s | 1.6 s / 0.6 s |
| R4 | 4 s | 2.4 s / 0.6 s |
| R6 | 6 s | 4.4 s / 0.6 s |

In steady synthetic rooms (check_audio 20–28 dB) every rule's median figure is within 0.03 dB of `check_audio` of the whole stream
(test `noise_rules_on_synthetic_rooms`).

## Data

- **Speakers**: fresh Common Voice dev speakers (`bench/livebreath/check3_pick.py`): folds 0-3, labelled F or M, not touched,
  disputed, excluded or dropped (R3), no id in any list under `bench/` (the locked lists included), not in the locked session list,
  not in the dev session list, and in none of the earlier live studies' lists: the phone check (`cv-livevq-phone`), the gate study
  (`cv-livevq-gate`; its explore speakers were the equivalence check's), the breathiness floor study (`cv-livebreath-floor`), the
  resonance phone check (`cv-livereso-gate`) and the resonance retraining list (`cv-livereso2`) if it exists. Per sex, ordered by
  sha256("20261222:livebreath-check3:<speaker>"): the first **12 explore**, the next **40 confirm**. The list is picked once and kept
  in the private release `cv-livebreath-check3`.
- **Stream**: take B exactly as the earlier live studies (`phone_prep.py`, clips after the first 6 of the listed session at 16 kHz,
  joined with 0.3 s of silence), clean and with the speaker's DEMAND environment (`noise_of`: one of DKITCHEN, DLIVING, DWASHING,
  OOFFICE, PCAFETER, STRAFFIC, channel 1, 16 kHz) at **30, 20 and 15 dB** (`noisy`).
- **Room change** (item 2, F4): the take B stream repeated to at least 100 s, with the speaker's noise at 30 dB (gain of `noisy` on
  the whole repeated stream) for 0–40 s and from 70 s, and at 15 dB for 40–70 s.
- **App path**: the stream resampled to 48 kHz and fed in 128-sample blocks, measuring ahead, a reading every 200 ms
  (`livebreath::worker_readings_noise`; readings identical to `worker_readings`), with the figure of every rule at each update.
- **Study path**: `run_stream` with `livebreath::spec()` on the offline `f0::track_f0` of the 16 kHz stream, updates every 0.1 s, plus
  the calibration; voice over noise `check_audio` of the whole stream (the figure the threshold was set on).
- Code: `vocalotl-livevq --breath-check3`, workflow `live-breath-check3.yml`, scorer `bench/livebreath/check3_score.py` (pooled
  figures only; per-speaker summaries only in the private release).

## Criteria

Item 2, each rule R against V60 on the same speakers (`check3_score.py`):

- **F1 scale** (30, 20, 15 dB): the median over speakers of R's median figure minus the median over speakers of `check_audio` of the
  whole stream is within **±0.5 dB** (E2's tolerance).
- **F2 agreement** (clean, 30, 20, 15): the mean over speakers of the share of R's figures (updates with a breathiness value and a
  figure) on the same side of 28 dB as `check_audio` of the whole stream is at least **V60's minus 2 points**.
- **F3 coverage** (clean, 30, 20, 15): the mean over speakers of the share of updates with a value that have a figure of R is at least
  **V60's minus 5 points**.
- **F4 speed** (room change; speakers whose repeated stream reads at least 28 dB by `check_audio` with the 30 dB noise throughout and
  under 28 dB with the 15 dB noise): the median over them of the seconds from the rise to R's first figure under 28 dB (none within
  the 30 s counts as 30 s) is at most **5 s**, and of the seconds from the fall to its first figure at or over 28 dB (none to the end
  counts as the time left) at most **5 s**.
- Reported, deciding nothing: the share of updates with a reading shown, changes of side a minute, speakers not set or not cleared,
  speakers "Too noisy" before the rise.

Item 3 (as `prereg-live-breath-equivalence.md`):

- **E1**: the mean over speakers of each speaker's mean paired difference (app minus study, updates read by both) is within
  **±0.05 dB** in each of clean, 30, 20 and 15 dB.
- **E2**: at 30, 20 and 15 dB, the median over speakers of the app's `V60` figure (each speaker's median over its updates) is within
  **±0.5 dB** of the median over speakers of `check_audio` of the whole stream.
- Reported: pooled mean absolute difference, the range of speaker means, updates read by one path only, readings without a noise
  figure.

## Procedure and decisions

1. **Explore** (24 speakers). Item 2: among R3, R4 and R6 passing F1-F4, the highest mean F2 over the four conditions; within 0.5
   point of it, the fastest median set time; then the longest window. None passing: no pick, the app keeps V60, and item 2 is not
   confirmed. Item 3: if E1 or E2 fails, the app's path may be changed to match the study where it differs, re-checked on synthetic
   tests only, before the freeze (the change and its synthetic figures reported); explore is not rerun to tune it.
2. **Freeze**: `bench/livebreath/check3_frozen.json` holds the picked rule (or `none`) and the git trees of `crates/dsp`,
   `crates/pipeline`, `crates/align`, `bench/livevq`, the three `check3_*.py` and the workflow; the confirm run refuses if any differs.
3. **Confirm** (80 speakers), scored once (`check3_guard.py`: no re-run attempt, no earlier confirm score artifact, no record line
   `Confirm run (scored once):` in `live-breath-noise-real-results.md`).
   - Item 2: the frozen rule passes F1-F4 against V60 → the app's "Too noisy" uses it (with a test), the design doc and the limit
     change. Fails → the app keeps V60; reported.
   - Item 3: E1 and E2 pass → the app's path is taken as the scored estimator on real voices. Fail → reported with the figures; the
     path is diagnosed on synthetic audio only; whether breathiness stays on is the owner's decision.

## Predictions

| | Expected |
|---|---|
| F4 set, median (s) | V60 30 (not set within the 30 s for most speakers); R3 4 (3–6); R4 5 (4–7); R6 7 (6–9). A rule sees the louder room once a pause falls in the last W s with no quiet frame from before the rise in them |
| F4 clear, median (s) | under 3 for every R (the first quiet pause) |
| F1 | within ±0.5 dB for every rule (70 %); recent floors of non-stationary DEMAND noise (traffic, cafeteria) vary more than the minute's |
| F2 | V60 about 85–95 % at 30 and 15 dB, 55–75 % at 20 dB (the whole-stream figure sits near 28 there); R6 within 2 points (70 %), R3 (50 %) |
| F3 | every R at least V60's (they fall back to it) |
| Explore pick | R4 35 %, R3 25 %, R6 15 %, none 25 % |
| Item 2 confirm passes, given a pick | 70 % |
| E1 | within ±0.05 dB in all four conditions (60 %); clean the most likely failure (noise-gated clips and digital silence) |
| E2 | within ±0.5 dB at 30, 20 and 15 dB (80 %) |

## Rehearsal (synthetic only)

`bench/livebreath/check3_rehearse.py` makes two fake speakers from the fixture's Rainbow Passage (nine copies each, 0.5 s of −62 dBFS
noise at both ends, the second at half level) and two synthetic noises (white, brown-ish); `vocalotl-livevq --breath-check3 --n-a 6`
and `check3_score.py explore`: item 3 E1 clean +0.024, 30 dB +0.011, 20 dB +0.013, 15 dB +0.040 dB; E2 +0.03, −0.02, −0.21 dB;
pass. Item 2: F1 within 0.21 dB for every rule, F2 99.9–100 %, F3 equal to V60's; F4 fails for every rule (median set 25.6 s): the
synthetic passage is read without a pause of 0.6 s for 29 s, so no rule can see the louder room until the next join. Common Voice
take B streams have a pause at every clip join (about every 4–6 s). Tests: `checks::tests::recent_floor_sees_a_louder_room_that_the_minute_floor_misses`,
`livebreath::tests::noise_rules_on_synthetic_rooms`, the `vocalotl-livevq` tests `room_change_stream_has_the_noise_levels_of_the_prereg`
and `check3_summarises_every_rule_and_the_room_change`, `bench/livebreath/test_check3.py`.

## Limits

- Digitally mixed noise; one input rate (48 kHz upsampled from 16 kHz); readings on the audio's clock.
- Speed depends on how often the person pauses for 0.6 s: a person reading without such a pause keeps the last figure (fail-closed
  only when there was never a pause in the minute).
- The known clean bias of the floor study's part B confirm (+0.70 dB against its 0.70 limit, `live-octave-ref-breath-floor-results.md`)
  is not addressed here (no recalibration; owner decision pending).
