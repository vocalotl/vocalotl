# Results: live resonance with a retrained labeller and longer windows (2026-12-22)

Pre-registered in `prereg-live-vowels-2.md` (89e80b0, corrected in d474a10 before anything ran under it). Frozen after explore in `bench/livevowel/rt_frozen.json` (d22bbf8): window 20 s, constants, labeller sha256 73e161a1…bbf3, git objects of the code.

phone arm confirm run (scored once): 51037059480

clean arm confirm run (scored once): 51037114996

Counts of speakers are rounded down to tens ("under 10" below that), so that no small group can be worked out.

## Decision under the registered rule

| Arm | Explore | Confirm at 20 s | Result |
|---|---|---|---|
| Phone (Common Voice) | passes at 20 and 30 s, fails at 10 s | 50 speakers: all nine criteria | **pass** |
| Clean (LibriSpeech) | passes at 10, 20 and 30 s | 60 speakers: all nine criteria | **pass** |
| Free (EdAcc) | passes at no window | none registered | **fail** |

L1 (browser latency) holds: 276 ms. This is the registered case "pass, pass, explore fails": live resonance **may go to a mockup round for reading aloud only, at 20 s; not in free practice**. It stays hidden until the lead decides after an independent review. Nothing in the app was changed.

**The longer window did this, not the retraining.** The shipped labeller (`OLD`) also passes all nine at 20 s in both confirm arms, with slightly narrower limits on phones (−0.060, +0.054 against −0.063, +0.061). `OLD` was registered as a row that decides nothing, so this is an observation, not a registered result; but nothing here is a reason to replace the shipped labeller.

## Confirm (ln units; limits bound ±0.0733 = 7.6 %)

| # | Criterion | Phone `APP` 20 s | Clean `APP` 20 s | Phone `OLD` 20 s | Clean `OLD` 20 s | Phone `APPOR` 20 s |
|---|---|---|---|---|---|---|
| 1 | bias (≤ 0.02) | −0.001 ✓ | −0.004 ✓ | −0.003 | −0.003 | −0.002 |
| 2 | bias F / M (difference ≤ 0.03) | −0.003 / +0.001 ✓ | −0.009 / +0.001 ✓ | −0.004 / −0.002 | −0.008 / +0.001 | −0.002 / −0.001 |
| 3 | within-sex r (≥ 0.80) | 0.95 ✓ | 0.95 ✓ | 0.95 | 0.95 | 0.96 |
| 4 | limits of agreement | −0.063, +0.061 ✓ | −0.049, +0.040 ✓ | −0.060, +0.054 | −0.049, +0.042 | −0.057, +0.054 |
| 5 | repeat SD (≤ 0.03) | 0.025 ✓ | 0.017 ✓ | 0.024 | 0.018 | 0.024 |
| 6 | coverage (≥ 0.90) | 0.96 ✓ | 1.00 ✓ | 0.97 | 1.00 | 1.00 |
| 7 | warp slope (fuse) | 0.84 (0.92) ✓ | 0.87 (0.92) ✓ | 0.84 (0.91) | 0.88 (0.92) | 0.87 (0.92) |
| 8 | F0 ×0.7 / ×1.4 | −0.006 / −0.002 ✓ | −0.001 / −0.001 ✓ | −0.003 / −0.003 | −0.001 / −0.001 | +0.001 / −0.001 |
| 9 | native p95 / latency | 2.3 ms / 254 ms ✓ | 2.5 ms / 254 ms ✓ | 2.6 / 255 | 2.6 / 255 | 3.5 / 257 |

Other windows on confirm, for information (`APP`; they decide nothing):

| | Phone 10 s | Phone 30 s | Clean 10 s | Clean 30 s |
|---|---|---|---|---|
| limits | −0.078, +0.079 ✗ | −0.057, +0.054 | −0.058, +0.053 | −0.045, +0.036 |
| repeat SD | 0.032 ✗ | 0.021 | 0.023 | 0.016 |
| coverage | 0.68 ✗ | 1.00 | 0.95 | 1.00 |

At 10 s on phones `OLD` misses repeatability and coverage only (−0.072, +0.070; 0.032; 0.72), and oracle labels miss repeatability (0.032).

Speakers: phone 50 of 60 (20 F, 20 M; under 10 sessions had under 120 s for take B), clean 60 of 60. Limits over the eligible updates only differ by at most 0.003 at 20 s.

## Explore (run 51032626975; 20 phone, 20 clean, 14 free speakers)

| `APP` | Limits | Repeat SD | Coverage | Warp (fuse) | Fails |
|---|---|---|---|---|---|
| Phone 10 / 20 / 30 s | −0.069, +0.061 / −0.059, +0.051 / −0.053, +0.044 | 0.030 / 0.026 / 0.022 | 0.74 / 0.98 / 1.00 | 0.89 (0.94) at each | coverage / – / – |
| Clean 10 / 20 / 30 s | −0.054, +0.056 / −0.044, +0.042 / −0.041, +0.038 | 0.024 / 0.019 / 0.015 | 0.93 / 1.00 / 1.00 | 0.86 / 0.88 / 0.85 | – |
| Free 10 / 20 / 30 s | −0.069, +0.093 / −0.065, +0.078 / −0.050, +0.061 | 0.035 / 0.034 / 0.024 | 0.53 / 0.91 / 0.98 | 0.71 / 0.78 / 0.79 (0.92) | four / limits, repeat, warp / **warp only** |

- Free speech: 6 of the 20 old explore speakers had under 120 s for take B, so this arm rests on 14 people (8 F, 6 M) who were also looked at in the last study.
- At 30 s free speech misses only the warp slope: 0.79 against at least 0.82 (fuse 0.92 − 0.10) and at least 0.80. A real change of resonance would be under-read by about a fifth.
- Oracle labels pass free speech at 20 and 30 s (warp 0.87 and 0.86). So with a long enough window, what is left to fix in free speech looks like the labels. With 14 speakers this is a lead, not a finding. It narrows the last study's reading, which held for a 10 s window.

## Labeller

Run 50981564693: one run, seed 0, 240 minutes, 32,394 steps, 496,056 bytes. Training audio: LibriSpeech train-clean-100 (40 stage-A speakers held out) and Common Voice packs from run 50979142235: 1,220 speakers listed (480 F and 700 M to train, 40 to check), 14,789 clips kept, 20.8 h.

| Label checks (θ = 0.5) | Retrained | Shipped | Gate |
|---|---|---|---|
| Held-out Common Voice speakers: right-vowel recall | 0.471 | 0.465 | higher than shipped ✓ (by 0.006) |
| kept precision there | 0.722 | 0.672 | – |
| Stage-A explore, clean: kept precision | 0.790 | 0.779 | ≥ 0.70 ✓ |
| Stage-A explore, phone: kept precision | 0.735 | 0.719 | ≥ 0.60 ✓ |
| False vowels in pauses, noise / phone | 0.012 / 0.002 | 0.013 / 0.002 | ≤ 0.02 ✓ |

The recall gate was met by a margin too small to mean anything; it had no minimum gain. The new model is a little more precise and keeps fewer vowels (stage-A phone: 0.48 of vowel frames against 0.54). θ was not retuned.

Licences: as registered. LibriSpeech, RIRS_NOISES and the MFA model as for the shipped labeller; Common Voice Scripted Speech 26.0 is CC0-1.0, and neither its dataset pages nor the Mozilla Data Collective terms limit models trained on it. EdAcc (CC BY-SA 4.0) was left out of training. The model is only an artifact of the training run (`livevowel2-model`, kept until 2027-03-22); if it is ever shipped, `crates/align/DATA_LICENCES.md` needs the Common Voice row.

## Browser cost (4× CPU throttle, three unloaded runners)

Run 51031253443 with the retrained labeller (`bench/livevowel/reso_cost2_new_x4.json`); p95, worst of three 90 s runs per host.

| ms | Host 1 | Host 2 | Host 3 |
|---|---|---|---|
| resonance update, 10 s | 19.8 | 21.2 | 21.9 |
| 20 s | 20.6 | 16.7 | 20.9 |
| 30 s | 21.4 | 17.0 | 21.1 |
| labeller | 4.2 | 3.2 | 3.8 |
| pitch update | 7.8 | 8.8 | 8.1 |
| breathiness reading (its new code, f6f607f) | 15.8 | 12.9 | 16.2 |

- **L1:** 150 + 92.5 + 20.9 + 4.2 + 8.8 = **276 ms** at 20 s (bound 300): holds, with 24 ms to spare.
- **L2**, if breathiness shared the worker: 293 ms. It was about 370 ms with the old breathiness code.
- Single updates took up to 42 ms at 20 s (65 ms at 30 s). The wait for the next 100 ms block and drawing are not counted, and a throttled server core is not a phone: the measurement on real phones is still open.

## Predictions against outcomes

| | Predicted | Outcome |
|---|---|---|
| Recall on `check` speakers | shipped 0.40–0.55, retrained 0.55–0.68 | 0.465 ✓, **0.471 ✗** (training on device audio barely helped) |
| Stage-A clean kept precision | within 0.02 | +0.011 ✓ |
| Phone 10 s | coverage 0.80–0.95; limits ±8–10 %; fails limits | 0.68 (lower); −7.5 / +8.2 %; fails limits ✓ |
| Phone 20 s | coverage ≥ 0.92; limits ±7–9 %; repeat 0.015–0.025 | 0.96 ✓; −6.1 / +6.3 % (narrower); 0.025 ✓ |
| Clean 20 / 30 s | passes, 80 % | passes ✓ |
| Free 30 s | coverage ≥ 0.90; limits ±8–10 %; passes 15 % | 0.98 ✓; −4.9 / +6.3 % (narrower); fails on warp |
| A W_read exists | 50 % | yes |
| Phone confirm passes | 50 % | yes |
| `OLD` 30 s fails on phones | 80 % | **✗: it passes, also at 20 s** |

## What this does and does not show

- **Not directly comparable with the last phone study.** There the shipped labeller at 10 s had limits −0.100, +0.081; here, at the same 10 s, −0.072, +0.070. People here recorded at least 40 clips in one session, and the reference take is about twice as long, so it is steadier. Part of the improvement is that, not the window. Within this study the windows are compared on the same audio.
- The live reading and the reference use the same recording; this is not take-to-take change. The reference is over two minutes of clips, longer than a check-in.
- 20 s means a change of resonance shows slowly: the reading averages the last 20 s.
- One training run, one seed.
- Phone limits have 0.010 to spare on each side, repeatability 0.005.

## Open, for the lead

1. **Which labeller**, if the 20 s window is taken up: the registered pass belongs to the retrained one; the shipped one does as well here and needs no new weights or licence row, but its rows were informational.
2. **Free speech:** the confirm question does not arise, as explore failed. A next study could use the AMI Meeting Corpus (CC BY 4.0, 189 participants; free registration on its site) with a labeller trained for conversation; EdAcc has only 41 unused speakers.
3. **Update cost on real phones.**
4. The first, mistaken `stage=pack` left a speaker list (`livereso2_speakers.txt`) in the private release `cv-livereso2`. Nothing uses it; this session was not allowed to delete it.

## Independent review (2026-12-22; the text above is unchanged)

The registered pass stands: order, hashes, speakers and pooled figures check out. What it shows is narrow.

- **Agreement, not accuracy.** The live reading and the reference come from the same audio. Against separate clips of the same session (post hoc, itself noisy), the phone limits are -0.076, +0.079 for the retrained labeller and -0.074, +0.072 for the shipped one, against 0.0733; clean passes. The phone warp slope, 0.84, is 0.02 above its floor.
- **Slow.** On one synthetic voice stepped by 10 %, the 20 s reading shows about 23 % of the change after 5 s, half after 11 s and 90 % after 17-18 s. A value can stay up to 20 s after speech stops.
- **Early readings are not good enough.** The app code would show a value from 3 chunks. In the first 5 s of readings the shipped labeller's phone limits are -0.083, +0.060. Waiting for about 6.7 s of voiced speech puts the first phone reading at a median of about 15 s.
- **276 ms is a sum of separately timed p95s, not a worst case.** A chunk is measured only when its vowel ends, 2-3 pitch updates can fall in a block, and nothing was timed on a phone or in a worker.
- **The phone speakers are favourable.** Only about 36 % of the pool had a session of 40 clips. At the same 10 s with the shipped labeller, the limits were -0.100, +0.081 in the last study and -0.072, +0.070 here.
- **Labeller.** Nothing favours the retrained one; the review recommends the shipped one, as a decision on rows registered as informational.
- **Free talking** would give normal-looking but worse readings, and nothing tested here detects it.
- **Omitted above.** Pack run 50979142235 is marked failed: three subsets had no listed speaker and hit an exit-code fault; the six real packs were complete. `f0.rs`, `live.rs` and `resample.rs` changed on main between registration and explore, in a refactor meant to keep results; explore and confirm ran on the same frozen code.
