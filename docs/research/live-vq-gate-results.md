# Results: a speech gate for live weight and breathiness (2026-12-22)

Scored once on confirm, as pre-registered in `prereg-live-vq-gate.md` (registration commit 7e3f7a8, before any Common Voice audio was read; code c24adfe). Runs: explore [50910912016](https://github.com/vocalotl/vocalotl/actions/runs/50910912016) (head 7e3f7a8), confirm [50915250007](https://github.com/vocalotl/vocalotl/actions/runs/50915250007) (head 510c26a; nothing under `crates/`, `bench/livevq/` or the workflow changed since 7e3f7a8). One run each; no code was changed after the explore run.

Confirm runs (scored once): 50915250007

Counts of speakers are rounded down to tens ("under 10" below that), so that no small group can be worked out.

**Data.** 104 fresh Common Voice dev speakers, none in an earlier study (not in the dev session list, not in the phone check's list, in no locked list). Explore 24 (12 F, 12 M), confirm 80 (40 F, 40 M), every one with 20 clips of one session (take A 6, take B 14); none skipped. Confirm subsets: American 20 + 20, British 20, South Asian under 10, other under 10. Confirm B streams median 73 s (shortest 26 s). The app would show the saved weight of take B for **60** of 80 confirm speakers and the saved breathiness for **80**. Noise of the noisy streams: kitchen 10, living room 10, washing machine 10, office 10, cafeteria 10, street 10 speakers. Noise alone: every speaker in all six environments, 20 s each (16 000 updates per environment and window on confirm).

Hashes (sha256): scorer output explore `b9844e07…` (artifact `live-vq-gate-score-explore`), confirm `e9c0e049…` (artifact `live-vq-gate-score-confirm`); private per-speaker files in release `cv-livevq-gate` (`livevq_gate_<split>_<subset>.r<run>.jsonl.gz`), confirm: americ-34c3 `3cb1b61a…`, americ-079c `351d3290…`, britis `8c0f23ba…`, south `13f20210…` (as the job logs print them; the file of the "other" speakers is not listed). Only pooled figures are published.

## Decision (registered rule, gate G15 chosen on explore)

| | Clean 1-9 | Noise 30 / 20 / 15 dB (N1-N3) | Noise alone (A1 ≤ 5 %, A2 ≤ 10 %) | Outcome |
|---|---|---|---|---|
| **Weight, W1f 6 s + G15** | **fail** (4: upper limit +5.49 of 5.0) | fail / fail / fail (N2) | **pass**: 0.1 % pooled, 0.6 % worst (living room) | **Not shipped** |
| **Breathiness, B1h 3 s + G15** | **fail** (4: upper limit +2.80 of 2.6) | fail / fail / fail (N2) | pass: 0.6 %, 1.8 % | not shipped (the 6 s window is used) |
| **Breathiness, B1h 6 s + G15** | **pass** | pass / pass / pass | **pass**: 0.8 %, 2.5 % (kitchen) | **Ship live on the check-in scale: B1h, 6 s window, gate G15; "Too noisy" below 24 dB voice over noise** |

- **The gate works.** On noise alone, readings fall from 17 % (weight) and 30-34 % (breathiness) of updates without a gate to **0.1-0.8 %** with G15, and from up to 78 % to at most 2.5 % in the worst environment. Weight's gate result passes too.
- **Weight fails on agreement, and not because of the gate.** The ungated W1f 6 s fails criterion 4 the same way on these speakers (upper limit +5.51; gated +5.49). In the phone check it passed (+4.27) on 68 other speakers. With the gate, weight would pass the noise-alone criteria and its N3 coverage (0.98 / 0.94 / 0.83). It fails N2 only because the clean limits are already too wide.
- **Breathiness ships at 6 s, not 3 s.** The 3 s window fails clean on the limit (+2.80) and in noise (N2). Margins at 6 s are thin in two places: clean bias +0.68 of 0.7, and the upper limit at 15 dB added noise +2.59 of 2.6. The registered threshold uses the 15 dB condition: T = 23.7 rounded up to 24 dB. If 15 dB is counted as not passing, the 20 dB condition gives 28 dB (median 27.6, rounded up), which is the cautious choice.

## Gate choice (explore, 24 speakers)

Rule: among gates with noise alone ≤ 3 % pooled and ≤ 7 % in the worst environment for W1f 6 s, B1h 3 s and B1h 6 s, take the one with the highest mean N3 coverage at 15 dB.

| Gate | Worst environment, noise alone (max over the three primaries) | Within the choice bounds | Mean N3 coverage at 15 dB |
|---|---|---|---|
| G6 (6 dB, 60 ms) | 54.9 % (kitchen, B1h 6 s) | no | 0.988 |
| G10 (10 dB, 80 ms) | 14.2 % (kitchen) | no | 0.972 |
| G10L (10 dB, 150 ms) | 8.2 % (street) | no | 0.912 |
| **G15 (15 dB, 80 ms)** | **3.4 %** | **yes** | 0.899 |

Explore preview with G15 (decides nothing): weight W1f 6 s failed 4 already ungated (+6.40) and gated (+6.67); B1h 6 s gated failed 4 (+2.80) and N2 at both 20 and 15 dB. On explore B1h failed, on confirm it passed: the 80-speaker confirm set is the registered test.

## Confirm tables (80 speakers; constants fixed from the first study)

Clean streams, criteria 1-9 (weight band 5.0 dB, breathiness 2.6 dB):

| | W1f 6 s | **W1f 6 s + G15** | B1h 3 s + G15 | B1h 6 s | **B1h 6 s + G15** |
|---|---|---|---|---|---|
| speakers | 60 | 60 | 80 | 80 | 80 |
| 1 bias (≤ 1.3 / 0.7) | +0.79 | +0.80 | +0.68 | +0.63 | +0.68 |
| 2 sex F − M (≤ 2.0 / 1.0) | −0.36 | −0.33 | −0.44 | −0.46 | −0.45 |
| 3 within-sex r (≥ 0.80) | 0.94 | 0.94 | 0.94 | 0.95 | 0.95 |
| 4 limits of agreement (± 5.0 / 2.6) | −3.93, **+5.51** | −3.88, **+5.49** | −1.43, **+2.80** | −1.09, +2.35 | −1.02, +2.39 |
| 5 repeat SD (≤ 2.0 / 1.0) | 1.48 | 1.48 | 0.94 | 0.71 | 0.68 |
| 6 coverage (≥ 0.90) | 0.99 | 0.98 | 0.99 | 1.00 | 1.00 |
| 7 slope on saved (0.80-1.20) | 0.89 | 0.89 | 0.96 | 0.95 | 0.96 |
| 8 F0 × 0.7 / × 1.4 (≤ 2.0 / 1.0) | −0.09 / −0.44 | −0.09 / −0.46 | +0.44 / −0.04 | +0.43 / −0.06 | +0.43 / −0.07 |
| 9 p95 / latency (carried over) | 8.6 / 204 ms | 8.6 / 204 ms | 9.9 / 240 ms | 9.9 / 240 ms | 9.9 / 240 ms |
| fails | 4 | 4 | 4 | – | – |

Noise, against the saved take of the clean take B (bias / limits of agreement / coverage):

| | 30 dB | 20 dB | 15 dB |
|---|---|---|---|
| app voice over noise, median (10th pct) | 35.4 (32.8) | 27.6 (24.3) | 23.7 (19.9) |
| W1f 6 s + G15 | +0.78 / −3.86, **+5.42** / 0.98 | +0.70 / −4.03, **+5.43** / 0.94 | +0.65 / −4.16, **+5.46** / 0.83 |
| B1h 6 s + G15 | +0.51 / −1.22, +2.25 / 1.00 | +0.43 / −1.46, +2.33 / 0.99 | +0.46 / −1.67, +2.59 / 0.98 |
| B1h 6 s, no gate (phone check's form) | +0.43 / −1.35, +2.22 / 1.00 | −0.02 / −2.11, +2.07 / 1.00 | −0.36 / **−2.76**, +2.03 / 1.00 |

The gate also takes most of the noise out of breathiness: without it, B1h 6 s falls by 0.20 / 0.66 / 1.00 dB at 30 / 20 / 15 dB (noise lowers CPPS); with G15, by 0.17 / 0.25 / 0.22 dB, because the frames that barely stand out from the noise no longer count. That is why B1h 6 s + G15 passes at 15 dB and the ungated one does not. Weight barely moves with noise either way (shift within ±0.04 dB gated).

Noise alone, share of updates with a reading (pooled; per environment):

| | Pooled | Kitchen | Living room | Washing | Office | Cafeteria | Street |
|---|---|---|---|---|---|---|---|
| W1f 6 s, no gate | 16.9 % | 31.8 | 49.6 | 0.0 | 0.0 | 4.7 | 15.4 |
| W1f 6 s + G10 | 1.1 % | 2.1 | 0.6 | 0.0 | 0.0 | 0.0 | 3.8 |
| **W1f 6 s + G15** | **0.1 %** | 0.0 | 0.6 | 0.0 | 0.0 | 0.0 | 0.0 |
| B1h 6 s, no gate | 34.1 % | 60.0 | 77.6 | 0.2 | 1.0 | 30.8 | 34.7 |
| B1h 6 s + G10 | 4.1 % | 11.2 | 0.8 | 0.0 | 0.5 | 0.0 | 12.3 |
| **B1h 6 s + G15** | **0.8 %** | 2.5 | 0.8 | 0.0 | 0.0 | 0.0 | 1.3 |

Secondary (decide nothing): on confirm G10 would have passed noise alone for weight (1.1 %, worst 3.8 %) and for B1h 3 s (3.2 %, 8.9 %) but not for B1h 6 s (worst 12.3 %, street); with G10, B1h 6 s passes 1-9 and N1-N3 at all three levels. G6 is not enough (B1h 6 s 19.7 %, kitchen 50 %). G10L raises breathiness bias (fails 1).

## Predictions against outcomes

| | Predicted | Outcome |
|---|---|---|
| Gate chosen | G10 or G10L 60 %, G15 25 %, G6 15 % | **G15** (G10 and G10L missed the explore bounds in the kitchen and street) |
| Noise alone, chosen gate | W1f 6 s 1-6 %, B1h 3 s 2-8 %, worst 4-20 %; pass W1f 50 %, B1h 3 s 40 % | W1f 6 s 0.1 %, B1h 3 s 0.6 %, worst 2.5 %: lower than predicted; **pass** for all three |
| W1f 6 s gated, clean | as the phone check, LoA about ±4.5, passes 80 % | bias +0.80, LoA −3.9 / **+5.5**: **fails 4** (as does the ungated one on these speakers) |
| W1f 6 s gated, noise | N3 0.95 / 0.90 / 0.82; pass at 30 and 20 dB 75 % | N3 0.98 / 0.94 / 0.83 (as predicted); fails N2 at every level (the clean limit) |
| B1h gated, noise | 20 dB shift −0.4 to −0.7; B1h 6 s passes at 20 dB 55 %, 3 s 30 % | shift −0.25 (smaller than predicted); 6 s **passes at all three**, 3 s fails |
| Decision | weight ships 40 %, breathiness 25 % (6 s more likely than 3 s) | weight not shipped; **breathiness ships, B1h 6 s + G15, T 24 dB** |

## What it means

- **Breathiness: ship B1h with a 6 s window and gate G15** (frames used only when the live pitch tracker calls them voiced, they are at least 15 dB above the noise floor, the quietest unvoiced frame of the last 3 s, and they come in runs of at least 80 ms; digital silence does not set the floor). Calibration −1.36 dB. Hide it ("Too noisy") below **24 dB** voice over noise (the app's `checks::check_audio` figure); 28 dB if the owner wants room on the thin 15 dB margin. This replaces the phone check's B1h 3 s, which fails here too.
- **Weight: not shipped.** The gate solves weight's noise problem (0.1 % of updates on noise alone), but W1f 6 s fails agreement on these 60 speakers, gated or not (upper limit +5.5 against 5.0). With the phone check's pass (+4.3 on 60 speakers), this says the 6 s window is near the limit on Common Voice, not safely inside it. The phone check's "ship weight with T = 23 dB" no longer stands: without a gate it reads noise, and with one it fails here. Options for the owner (each needs its own registered check): a longer window (the first study's 6 s was the longest tried), or showing weight as change from the start of the session (the relative option, not part of this rule).
- The gate for weight and breathiness (G15) is stricter than any gate the live pitch display has tried (round 1: 10 dB). For the pitch line that would cost voice in noise; for weight and breathiness it costs little coverage (breathiness 0.98 at 15 dB) and removes the noise readings. The two displays need not share a gate setting, but they can share the code: the gate runs on the pitch tracker's frames.

## Limits

- As the phone check: short read browser clips, MP3, mixed unknown devices; noise mixed digitally (no Lombard effect, no device noise suppression); the threshold uses the whole stream's voice over noise, where the app would use a running window.
- Noise alone starts with the noise (no quiet room before it), and the floor here never has to catch up with a noise that starts suddenly (up to 3 s). A noise the tracker calls voiced in every frame (a steady hum) leaves no floor, and the gate then passes it (as in the app's live pitch). Other voices, TV and music cannot be told from the user.
- The gate was chosen on 24 explore speakers whose noise-alone segments come from the same DEMAND recordings as confirm (different starts).
- Thin margins for the shipped setting: clean bias +0.68 of 0.7 and the upper limit at 15 dB added noise +2.59 of 2.6.
- Criterion 9 is the first study's bench and its latency excludes the gate's 80 ms run fill look-ahead (a frame counts only after 80 ms of voiced, loud-enough frames); the gate adds a level and a running minimum per 10 ms frame (the app's live pitch already computes the level), not timed here.

## Review 2026-12-21

An independent review of the confirm result. No re-scoring: run 50915250007 stands, and the figures above are unchanged. These are added figures and corrections.

**The B1h 6 s + G15 pass is fragile.** A bootstrap over the 80 confirm speakers (600 resamples) passed every criterion in **46 %** of resamples. Failures by criterion: clean bias (limit 0.7; observed 0.6839) 41 %, upper limit of agreement at 15 dB added noise (limit 2.6; observed 2.5903) 44 %; at 20 dB the criteria passed in 98 %. The decision is a pass by the registered rule, close to the line on two criteria.

**Other speakers do not confirm it.** On the 24 explore speakers B1h 6 s + G15 failed criterion 4 (+2.80) and N2 at 20 and 15 dB. The 104 speakers pooled (explore and confirm; not a registered analysis) fail at 15 dB (upper limit +2.71 of 2.6).

**Multiplicity not disclosed above.** The result comes from several choices: 4 gates (guarded by choosing on explore), 2 breathiness windows with the shortest passing one taken, and a threshold from the 20 dB or the 15 dB condition. The registered rule allows each, but they raise the chance of a pass by luck, and the 46 % above is the honest view of it.

**Lead decision: ship breathiness with the cautious threshold, 28 dB, not 24 dB.** 28 dB is the 20 dB condition's median voice over noise (27.566) rounded up. The registered 24 dB came from the 15 dB condition, the one that passes on +2.5903 of 2.6. The +0.68 clean bias comes from the earlier calibration constant (first study); a recalibration would need its own registered check (open item, not done).

**The app's gate differs from the tested one in a second way.** The tested gate (Rust, `crates/dsp/src/livevq.rs:114`) drops floor entries older than 3 s every frame; the app's live pitch (TS, `livepitch.ts:181`) does it only on unvoiced frames. The noise-alone figures above describe the Rust behaviour. The app integration will match Rust.

**Corrections to the text above:** the explore preview failed N2 at both 20 and 15 dB (line fixed above); per-environment cells and subset counts under 5 speakers are pooled as "other" (privacy). Artifacts already published stay.
