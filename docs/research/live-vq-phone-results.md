# Results: live weight and breathiness on people's own devices and in noise (2026-12-21)

Scored once, as pre-registered in `prereg-live-vq-phone.md` (registration commit b59ca4c, before any Common Voice or DEMAND audio was read). Data: workflow run [50901957719](https://github.com/vocalotl/vocalotl/actions/runs/50901957719) (`live-vq-phone.yml`, head bda1e81; between b59ca4c and bda1e81 only the noise job's package install changed). An earlier dispatch, [50901396858](https://github.com/vocalotl/vocalotl/actions/runs/50901396858), failed in that noise job before any audio was read. After scoring, `phone_prep.py` moved one import into `main` and was reformatted (commit 0a8b72a, for CI); the scorer gives the same output before and after on the synthetic rehearsal.

Counts of speakers are rounded down to tens ("under 10" below that), so that no small group can be worked out.

**Data.** 80 of 80 picked speakers (40 F, 40 M; all fresh, none in an earlier Common Voice session study), from five of the nine subsets (American 20 + 20, British 10, Australian under 10, South Asian under 10; the other four had none on the list). Every speaker had 20 clips of one session: take A 6 clips, take B 14. B streams median 68 s (shortest 34 s). The app would show the saved weight of take B for **60** speakers (10 had too few corrected frames in 14 short clips) and the saved breathiness for **70**. Noise environments: living room 20, cafeteria 10, washing machine 10, kitchen 10, office 10, street 10 speakers.

Hashes (sha256): private per-speaker files in release `cv-livevq-phone` (named `livevq_phone_<subset>.r50901957719.jsonl.gz`): britis `2b5b892e…`, americ-34c3 `4e5a20bf…`, americ-079c `a9694619…`, austra `2fbe7f4e…`, south `8aeb9e9d…` (as the job logs print them); scorer output `livevq_phone.txt` (artifact `live-vq-phone-score`) `e2ef4c23…`. Only pooled figures are published.

## Decision (registered rule, primaries only)

| | Clean, criteria 1-9 | Added noise 30 / 20 / 15 dB (N1-N3) | Outcome |
|---|---|---|---|
| **Weight, W1f 6 s** | **pass** | pass / pass / pass | **Ship live on the check-in scale. "Too noisy" below 23 dB voice over noise** (the app's figure; median at 15 dB added noise, 22.3, rounded up) |
| **Breathiness, B1h 3 s** | **pass** | pass / **fail** (LoA −2.70 of −2.6) / fail | **Not shipped on the check-in scale.** It passes in quiet (30 dB added noise, median voice over noise 35 dB): whether to show it only in quiet rooms is an owner decision |

## Clean streams (criteria 1-9; constants fixed from the first study)

| | W1f 6 s (primary) | B1h 3 s (primary) |
|---|---|---|
| speakers | 60 | 70 |
| 1 bias (≤ 1.3 / 0.7) | +0.58 (95 % CI +0.32, +0.83) | +0.49 (+0.37, +0.62) |
| 2 sex F − M (≤ 2.0 / 1.0) | +0.31 | −0.05 |
| 3 within-sex r (≥ 0.80) | 0.96 | 0.94 |
| 4 limits of agreement (± 5.0 / 2.6) | −3.10, +4.27 | −1.60, +2.58 |
| 5 repeat SD (≤ 2.0 / 1.0) | 1.21 | 0.91 |
| 6 coverage (≥ 0.90) | 0.99 | 0.99 |
| 7 slope on saved (0.80-1.20) | 0.89 (296 pairs) | 0.95 (237 pairs) |
| 8 F0 × 0.7 / × 1.4 (≤ 2.0 / 1.0) | −0.32 / −0.61 (70/70 speakers) | +0.56 / −0.10 (70/70) |
| 9 p95 / latency (carried over) | 8.6 ms / 204 ms | 9.9 ms / 240 ms |

Both pass, B1h with little room on the upper limit (+2.58 of 2.6) and on bias (+0.49 of 0.7: Common Voice reads about 0.5 dB higher than the LibriSpeech-calibrated constant). Relative-only option: W1f 6 s 4.12, B1h 3 s 1.96 (pass). SD of (mean live − saved take A): weight 1.42, breathiness 0.78 dB.

Secondary (decide nothing): weight W1f 3 s fails 4 (+5.42) and 6 (0.86); W1 6 s passes all; W1n fails coverage; W2 fails 4. Breathiness B1 3 s and 6 s, B1h 6 s and B1n 6 s pass all; 1 s windows fail 4 and 5.

## Noise (against the saved take of the clean take B)

| | 30 dB | 20 dB | 15 dB |
|---|---|---|---|
| app voice over noise, median (10th pct) | 35.0 (32.7) | 26.9 (24.5) | 22.3 (19.9) |
| **W1f 6 s** bias / LoA / coverage | +0.57 / −3.07, +4.21 / 0.99 | +0.66 / −3.12, +4.45 / 0.99 | +0.79 / −3.39, +4.97 / 0.99 |
| W1f 6 s shift (noisy − clean live) | −0.02 | +0.10 | +0.23 |
| **B1h 3 s** bias / LoA / coverage | +0.29 / −1.84, +2.43 / 0.99 | −0.22 / **−2.70**, +2.27 / 0.99 | −0.64 / **−3.40**, +2.12 / 1.00 |
| B1h 3 s shift | −0.20 | −0.70 | −1.12 |

Noise lowers CPPS as expected; the living room, cafeteria and street lower it most (−1.2 dB of bias at 15 dB), the washing machine and office least. Weight barely moves (largest environment bias +1.4 dB at 15 dB, living room). Secondary: B1h 6 s passes N1-N3 at 20 dB (LoA −2.37, +1.93) and fails at 15 dB; W1f 3 s fails N2 and N3 at every level, as it fails clean.

**Noise alone** (20 s of the noise, no speech): live readings appeared in **18 %** of W1f 6 s updates and **34 %** of B1h 3 s updates (living room 50 % / 75 %, kitchen 24 % / 52 %, cafeteria and street 4-25 %, washing machine 0-3 %, office 0 %). The level gate is relative to the loudest recent frame, so with nobody speaking the noise itself is "the loudest" and any frame the pitch tracker calls voiced passes. This is the owner's "detects a bunch of background noise", for weight and breathiness too.

The voice-over-noise figure of the clean streams (median 179 dB) is meaningless: the 0.3 s digital-silence gaps between clips sit in the pause floor. On real live audio it will not be.

## Predictions against outcomes

| | Predicted | Outcome |
|---|---|---|
| W1f 6 s clean | bias ±0.8; r 0.85-0.95; LoA ±4.5-5.5; repeat 1.0-1.6; slope 0.85-0.95; passes 55 % | +0.58; 0.96; −3.1/+4.3 (narrower); 1.21; 0.89; **passes** |
| B1h 3 s clean | bias ±0.5; r 0.85-0.93; LoA ±2.2-2.8; repeat 0.8-1.1; passes 50 % | +0.49; 0.94; −1.6/+2.6; 0.91; **passes** (just) |
| B1h shift 30/20/15 | −0.3 / −1.0 / −1.7; pass 85 / 45 / 15 % | −0.2 / −0.7 / −1.1; pass / fail / fail |
| W1f shift | within ±0.5 / ±1.2 / ±2.0; pass 80 / 45 / 20 % | −0.0 / +0.1 / +0.2; pass at all three |
| Noise alone | under 5 % except cafeteria 5-30 % | **missed**: 18 % (W1f) and 34 % (B1h) overall, living room 50-75 % |
| Voice over noise | 3-6 dB above the added SNR | 5.0 / 6.9 / 7.3 dB above (slightly more) |
| Decision | weight ships 30 %, breathiness 25 %; T 24-28 dB | weight ships with T = 23 dB; breathiness does not ship |

## What it means

- **Weight (W1f, 6 s window) works live on people's own devices** and is robust to background noise down to 15 dB added noise (22 dB as the app measures it). Hide it ("Too noisy") when the app's voice over noise is below 23 dB.
- **Breathiness (B1h, 3 s) works live in quiet rooms but not in moderate noise**: at 20 dB added noise a single 3 s reading falls up to 2.7 dB below the quiet check-in value (band 2.6). A 6 s window would pass at 20 dB, but it was not the registered primary, so it cannot be adopted from this run. Options for the owner: show live breathiness only above a quiet threshold (the 30 dB condition, about 33-35 dB voice over noise), or register B1h 6 s for a fresh check.
- **Both need a speech gate before any build.** Readings appear on noise alone in up to three quarters of updates (living room). The relative 25 dB gate does not tell speech from noise. The live screen needs an absolute or noise-floor-relative voice check (for example: no reading unless the frame level is some dB above the running pause floor) before it shows weight or breathiness. That gate is a change to the estimator and needs its own registered check.
- The constants calibrated on LibriSpeech leave a +0.5 dB bias on Common Voice for both measures (inside the limits).

## Limits

- Common Voice clips are short read sentences recorded one by one in browsers, MP3-coded; devices and browser processing are unknown and mixed. Over ten speakers' weight could not be compared (too few frames in 14 short clips).
- Noise was mixed digitally (no Lombard effect, no device noise suppression acting on it); the "Too noisy" threshold uses the whole stream's voice over noise, where the app would use a running window.
- Same audio for live and reference; the F0 track is computed over the whole stream.
- Criterion 9 is the first study's bench (same code), not re-run.

**Note (2026-12-24):** the job logs named above are now kept privately (`vocalotl/vocalotl-data`, `study-logs/`), because they showed counts of under 10 Common Voice speakers. So is the scorer output (`study-scores/`).
