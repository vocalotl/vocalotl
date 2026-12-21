# Results: can weight and breathiness be shown live? (2026-12-21)

Scored once on confirm, as pre-registered in `prereg-live-vq.md` (registration commit 409e417, before any LibriSpeech audio was read). Data: workflow run [50893701224](https://github.com/vocalotl/vocalotl/actions/runs/50893701224) (`live-vq.yml`, head b8b008f; nothing under `crates/` or `bench/livevq/` changed between 409e417 and b8b008f). 80 of 80 speakers, every take with 11-12 of 12 utterances usable, every take B shown by the app for both measures; B streams median 103 s (shortest 48 s), copy streams median 51 s. Criteria 7 and 8 use 59 of the 60 confirm speakers: the WORLD `id` copy of speaker 1800 gave no live reading. Take A ceilings: 4500 Hz 12, 5000 Hz 23, 5500 Hz 20, 6000 Hz 13, 6500 Hz 12 speakers.

Artifacts sha256: shards 0-7 `3c000d46…`, `1b878164…`, `9b5f838f…`, `3e84a37b…`, `a8417369…`, `8c0c514f…`, `7732bc4a…`, `d129948d…` (match the job logs); cost `f51576b8…` (`bench/livevq/cost.json`). Scorer output: `bench/livevq/explore.txt`, `bench/livevq/confirm.txt`. Nothing was changed after explore; explore only gave the calibration constants (W1 +0.38/+0.25/+0.37, W1f +0.70/+0.56/+0.53, W2 −2.35/−2.30/−2.36, B1 and B1h −1.42/−1.38/−1.36, B1n +0.69/+0.62/+0.63 dB at 1/3/6 s).

## Decision (registered rule)

| | Outcome | Passing (all 9) |
|---|---|---|
| **Weight** | **show live on the check-in scale**: W1f, 3 s window | W1f 3 s, W1f 6 s, W1 6 s |
| **Breathiness** | **show live on the check-in scale**: B1, 3 s window | B1 3 s, B1 6 s, B1h 3 s, B1h 6 s |

Neither needs vowel labels. Both margins are thin at 3 s (below); 6 s passes with room for both.

**Registered pick: W1f 3 s, B1 3 s. Chosen for the build (post hoc, among settings that passed all nine): W1f 6 s, B1h 3 s.** Weight: the 3 s upper limit (+4.95 of 5.0) is marginal and W1 failed at 3 s, while 6 s passes for W1 and W1f with room. Breathiness: B1h gives B1's numbers to 0.02 dB at half the cost (9.9 against 19.2 ms; B1's latency passes by 1 ms on a runner, not a phone). Because the change was made after seeing the results, the phone check (`prereg-live-vq-phone.md`) registers these two as its only primaries.

## Confirm (60 speakers, dB)

Weight (band 5.0; bias ≤ 1.3, sex ≤ 2.0, r ≥ 0.80, repeat SD ≤ 2.0, F0 ≤ 2.0):

| | W1 1 s | W1 3 s | W1 6 s | W1n 3 s | W1n 6 s | W1f 1 s | **W1f 3 s** | W1f 6 s | W2 3 s | W2 6 s |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 bias | +0.29 | +0.40 | +0.24 | +0.12 | +0.27 | +0.02 | +0.15 | +0.14 | +0.23 | +0.23 |
| 2 sex (F − M) | +0.22 | +0.22 | +0.18 | +0.36 | −0.01 | +0.39 | +0.39 | +0.35 | 0.00 | −0.04 |
| 3 within-sex r | 0.97 | 0.97 | 0.96 | 0.85 | 0.88 | 0.96 | 0.97 | 0.96 | 0.94 | 0.93 |
| 4 limits of agreement (± 5.0) | **−5.51, +6.09** | −4.30, **+5.11** | −3.97, +4.46 | −5.21, +5.45 | −4.47, +5.02 | **−5.86, +5.91** | −4.64, +4.95 | −4.16, +4.44 | **−5.79, +6.25** | **−5.09, +5.55** |
| 5 repeat SD | **2.13** | 1.38 | 1.02 | 1.40 | 1.15 | **2.11** | 1.38 | 1.04 | 1.84 | 1.38 |
| 6 coverage | **0.76** | 0.95 | 1.00 | **0.34** | **0.52** | **0.76** | 0.95 | 1.00 | 0.95 | 1.00 |
| 7 slope on saved | 0.91 | 0.91 | 0.91 | 1.03 | 1.01 | 0.91 | 0.92 | 0.91 | 1.16 | 1.16 |
| 8 F0 ×0.7 / ×1.4 | −0.12 / −0.66 | −0.13 / −0.67 | −0.13 / −0.66 | −0.01 / −0.62 | +0.15 / −0.32 | −0.11 / −0.74 | −0.13 / −0.73 | −0.14 / −0.72 | +0.92 / +1.09 | +0.97 / +1.18 |
| 9 p95 / latency (ms) | 5.6 / 201 | 5.6 / 201 | 5.6 / 201 | 7.8 / 203 | 7.8 / 203 | 8.6 / 204 | 8.6 / 204 | 8.6 / 204 | 3.1 / 198 | 3.1 / 198 |
| fails | 4, 5, 6 | 4 | – | 4, 6 | 4, 6 | 4, 5, 6 | – | – | 4 | 4 |

W1n 1 s and W2 1 s fail 4, 5, 6. Breathiness (band 2.6; bias ≤ 0.7, sex ≤ 1.0, r ≥ 0.80, repeat SD ≤ 1.0, F0 ≤ 1.0):

| | B1 1 s | **B1 3 s** | B1 6 s | B1n 3 s | B1n 6 s | B1h 1 s | B1h 3 s | B1h 6 s |
|---|---|---|---|---|---|---|---|---|
| 1 bias | +0.15 | +0.13 | +0.12 | +0.09 | +0.09 | +0.16 | +0.13 | +0.12 |
| 2 sex (F − M) | −0.26 | −0.30 | −0.32 | −0.76 | −0.76 | −0.28 | −0.30 | −0.32 |
| 3 within-sex r | 0.91 | 0.91 | 0.91 | 0.88 | 0.88 | 0.91 | 0.91 | 0.91 |
| 4 limits of agreement (± 2.6) | **−3.08, +3.38** | −2.21, +2.46 | −1.85, +2.08 | **−2.86, +3.04** | −2.49, **+2.68** | **−3.08, +3.40** | −2.21, +2.47 | −1.85, +2.09 |
| 5 repeat SD | **1.51** | 0.92 | 0.75 | **1.25** | 0.99 | **1.51** | 0.93 | 0.75 |
| 6 coverage | 0.98 | 1.00 | 1.00 | **0.83** | 0.93 | 0.98 | 1.00 | 1.00 |
| 7 slope on saved | 0.90 | 0.90 | 0.90 | 1.12 | 1.12 | 0.91 | 0.91 | 0.91 |
| 8 F0 ×0.7 / ×1.4 | +0.47 / −0.03 | +0.46 / −0.03 | +0.47 / −0.02 | +0.46 / −0.33 | +0.47 / −0.30 | +0.47 / −0.04 | +0.46 / −0.04 | +0.47 / −0.03 |
| 9 p95 / latency (ms) | 19.2 / 249 | 19.2 / 249 | 19.2 / 249 | 17.3 / 247 | 17.3 / 247 | 9.9 / 240 | 9.9 / 240 | 9.9 / 240 |
| fails | 4, 5 | – | – | 4, 5, 6 | 4 | 4, 5 | – | – |

B1n 1 s fails 4, 5, 6. Bias 95 % intervals (speaker bootstrap) of the chosen settings: W1f 3 s [−0.16, +0.46], B1 3 s [−0.03, +0.29] dB.

**Relative-only option** (1.96 × RMS change from the first 20 s; band 5.0 / 2.6 dB): weight W1 and W1f 6 s 4.05/4.04 (pass), 3 s 5.55 (fail), W2 6 s 4.69 (pass); breathiness B1 and B1h 3 s 2.25/2.26, 6 s 1.85/1.86 (pass), 1 s 3.27 (fail). Not needed: both measures pass on the check-in scale.

Cost (criterion 9, headless Chromium, 4x CPU throttle, GitHub runner, fixture reading of 29 s, 291 updates, 3 runs; worst run's p95): W1 5.6, W1n 7.8, W1f 8.6, W2 3.1, B1 19.2, B1n 17.3, B1h 9.9 ms per update (means 1.0-8.7 ms; worst single update 25.6 ms, B1). The tick includes the three windows' readings; F0 tracking (shared with live pitch) is not in it. WebAssembly memory 14.8 MB for the whole bench module.

Secondary: the designed H1 copies moved the saved H1\*-H2\* by 0.81 of the designed change and the live W1/W1f by 0.75 (the correction absorbs part of a change below 1.75 F0). SD over speakers of (mean live − saved take A, the other four utterances): weight 2.6-2.9 dB, breathiness 0.87 dB. The weight figure comes almost entirely from one confirm speaker, 1800 (take A median F0 92 Hz against take B 201 Hz: probably an octave error or a change of reader); without them it is 1.2-1.3 dB. That is take-to-take variation of the measure itself, not of the estimator.

## Predictions against outcomes

| | Predicted | Outcome |
|---|---|---|
| W1 | r 0.80-0.92; LoA 6 s ±4-6, 3 s ±5-7; repeat SD 6 s 1.5-2.5; slope 0.8-1.0; fails 4, 5 at 1 and 3 s, borderline at 6 s | r 0.96-0.97 (higher); LoA 6 s −4.0/+4.5, 3 s −4.3/+5.1 (narrower); repeat SD 6 s 1.02 (lower); slope 0.91; fails 4 at 3 s (+5.11), 4-6 at 1 s, passes at 6 s |
| W1n | coverage fails | coverage 0.34-0.52 at 3-6 s: as predicted |
| W1f | as W1; sex difference up to 1.5; F0 copies may switch the ceiling (8) | sex difference 0.39, F0 within 0.74; **passes** at 3 s (upper limit +4.95 of 5.0) and 6 s |
| W2 | sex difference 2-4 dB; fails 2, 8, 4 | sex difference ≤ 0.04, F0 ≤ 1.18 (both pass); fails 4 only (and 5, 6 at 1 s) |
| B1 | r 0.85-0.95; 3 s LoA ±1.5-2.2; repeat 3 s 0.5-0.9; slope 0.8-1.0; cost 25-35 ms at 4x, fails 9 | r 0.91; 3 s LoA −2.2/+2.5 (slightly wider); repeat 0.92; slope 0.90; cost 19.2 ms, latency 249 ≤ 250: **passes** |
| B1n | coverage at 1 s | fails 6 at 1 and 3 s, 4 at 6 s |
| B1h | as B1, half cost | as B1 to 0.02 dB, cost 9.9 ms: passes at 3 and 6 s |
| Relative | weight 6 s 3.5-5.5; breathiness 3 s 1.2-2.0 | 4.0; 2.25 (higher) |
| Overall | breathiness on the check-in scale 55 %; weight 30 % | both on the check-in scale |

## What it means

- **Breathiness can be shown live**, as a number on the check-in scale, from a 3 s window of free speech, without vowel labels. A 3 s reading stays within ±2.5 dB of the check-in value of the same speech 95 % of the time, and follows a real-speech change at 0.9 of what the check-in shows. Use **B1h** (frames every 4 ms) rather than the registered pick B1: it passes every criterion with the same numbers (to 0.02 dB) at half the cost (9.9 against 19.2 ms; B1's latency passes by 1 ms on a GitHub runner, not a phone). The tie-break registered "narrower limits" and B1's are 0.01 dB narrower.
- **Weight can be shown live** on the check-in scale with the pitch-rule ceiling (W1f, no check-in needed), 3 s window. The 3 s margin is thin (+4.95 against 5.0), and W1 (the check-in's own ceiling) narrowly failed at 3 s, so treat 3 s as marginal; **6 s** passes for both W1 and W1f with room (±4.2-4.5). A practical choice: W1f with a 6 s window, or 3 s with the caveat.
- Smoothing: the pooled sliding window (weight median, breathiness mean over the frames of the last 3-6 s, updated every 100 ms) is the filter. 1 s windows are too jumpy for both measures (repeat SD 2.1 and 1.5 dB) and leave gaps (weight coverage 0.76).
- Live readings agree with the check-in of the same speech; they do not remove the check-in's own variation (weight differs by 1.2-1.3 dB SD between two takes of one session, 2.6-2.9 dB with speaker 1800's octave jump), so a live weight number can differ from yesterday's check-in by more than the take-to-take spread of one session. The live display should say so in one place.
- Background noise lowers CPPS: this was not tested (audiobook recordings). The live front end keeps only voiced frames within 25 dB of the recent peak, so silent gaps do not count, but noise under speech does.

## Next steps (not done here)

1. Mockup round for showing weight and breathiness on the general live screen (owner approval before any UI).
2. A phone check of W1f 6 s and B1h 3 s (Common Voice or the pilot), same criteria, before the build: phones (AGC, noise suppression) are the stated limit.
3. Implementation would port `livevq.rs` (W1f, B1h) into the live worker, apply the calibration constants (W1f 3 s +0.56 dB / 6 s +0.53; B1h 3 s −1.38 / 6 s −1.36), and share the pitch tracker's F0.

## Limits

- LibriSpeech audiobook speech on home microphones; no phones, no background noise.
- Same audio for live and reference; the F0 track is computed over the whole stream.
- The within-speaker changes are WORLD manipulations of real speech, not people changing their voice.
- Multiplicity: 12 settings for weight (4 candidates × 3 windows) and 9 for breathiness (3 × 3), highly correlated with one another. The registered 3 s passes are near their bounds (weight LoA, breathiness latency), so a pass by luck is plausible there; the 6 s passes are clear. The build picks (W1f 6 s, B1h 3 s) were chosen after scoring.
- Cost on a GitHub runner with 4x throttle as the phone proxy, on the synthetic fixture.
