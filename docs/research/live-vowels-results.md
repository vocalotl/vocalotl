# Results: live vowel labels for live resonance (2026-12-22)

Scored once on confirm, as pre-registered in `prereg-live-vowels.md` (registration 9df2066; amendment 1, 18afeff, before any stage-B run: 45 of the 80 stage-B speakers are also in the live weight and breathiness list; kept, reasons there). Frozen before confirm: d058267 (`bench/livevowel/frozen.json`).

| | Run | Artifacts (sha256) |
|---|---|---|
| Labeller training + stage-A explore | train-livevowel 50895443783 | `livevowel.bin` 58aef56d…0192, 496,056 B, 29,722 steps in 150 min |
| Stage-B explore | live-vowels 50934410414 | 9fd81eee…, 507b24e0…, be43b2a7…, 06a9c5e8… |
| Stage-B confirm | live-vowels 50936107099 | 552c7529…, 759f4d6a…, 66dc76fc…, 102e2a8d… |
| Stage-A confirm (frozen model) | train-livevowel 50936110619 | model sha256 as above |

Scorer output: `bench/livevowel/explore.txt`, `bench/livevowel/confirm.txt`; stage A `crates/align/results/livevowel/`; labeller cost `crates/align/results/livevowel_cost_x4.json`.

## Decision: **pass, at a 10 s window**

The stage-A gate holds and LV (θ = 0.5) passes all nine criteria at 10 s. 3 s and 6 s fail. As registered, the model and a worker-side API are committed (no UI); a mockup round, then a phone and free-speech check, come before any screen.

## Stage A: frame labels on 20 held-out speakers (confirm, θ = 0.5)

| | clean | noise 10 dB | phone |
|---|---|---|---|
| 11-class frame accuracy | 0.889 | 0.872 | 0.823 |
| kept precision (gate A1: ≥ 0.70 clean, ≥ 0.60 phone) | **0.787** ✓ | 0.777 | **0.733** ✓ |
| kept frames that are not one of the ten vowels | 0.093 | 0.098 | 0.125 |
| kept frames confused front ↔ back | 0.006 | 0.006 | 0.010 |
| reference vowel frames labelled correctly | 0.737 | 0.687 | 0.499 |
| false vowels in pauses (gate A2: ≤ 0.02 noise and phone) | 0.0001 | **0.0048** ✓ | **0.0002** ✓ |
| offline aligner CNN (0.33 s look-ahead), accuracy / kept precision | 0.895 / 0.800 | 0.879 / 0.791 | 0.824 / 0.742 |

The limited look-ahead costs little: 0.6–1.3 points against the offline aligner. Most label errors are between neighbouring vowels (AH, IH, EH, UH have the lowest recall, 0.57–0.69 clean on explore); front ↔ back confusions, the ones that move resonance most, are under 1 %.

## Stage B: live resonance on 60 confirm speakers (ln units; bound ±0.073 = 7.6 %)

| # | Criterion | LV 3 s | LV 6 s | **LV 10 s** | OR 6 s | OR 10 s |
|---|---|---|---|---|---|---|
| 1 | bias (≤ 0.02) | −0.008 | −0.002 | **−0.006** ✓ | −0.003 | −0.002 |
| 2 | sex difference (≤ 0.03) | −0.013 | −0.009 | **−0.005** ✓ | −0.008 | −0.005 |
| 3 | within-sex r (≥ 0.80) | **0.78** | 0.88 | **0.92** ✓ | 0.93 | 0.94 |
| 4 | limits of agreement | **−0.089, +0.074** | **−0.077**, +0.073 | **−0.066, +0.054** ✓ | −0.070, +0.064 | −0.060, +0.056 |
| 5 | repeat SD (≤ 0.03) | 0.030 | 0.028 | **0.025** ✓ | 0.029 | 0.024 |
| 6 | coverage (≥ 0.90) | **0.14** | **0.65** | **0.94** ✓ | **0.86** | 0.99 |
| 7 | warp slope (≥ fuse − 0.10; fuse 0.92–0.93) | 0.87 | 0.88 | **0.88** ✓ | 0.89 | 0.90 |
| 8 | F0 ×0.7 / ×1.4 vs fuse | ✓ | ✓ | **0.000 / −0.001** ✓ | ✓ | ✓ |
| 9 | estimator p95 / labeller p95 (wasm, 4×) / latency | 2.3 / 4.0 / 254 ms | 2.4 / 4.0 / 254 | **2.5 ms / 4.0 ms / 254 ms** ✓ | — | — |

Bias 95 % interval at 10 s: −0.010, −0.002. Secondary: SD of (mean live − saved take of the other take A) 0.021 at 10 s. OR (oracle labels from forced alignment, not decisional) also passes only at 10 s; the labeller is close to it everywhere, so the window, not the labels, limits 3 s and 6 s (too little vowel material per window: coverage).

Explore (20 speakers) chose θ = 0.5 by the registered rule (criteria 1–8 passed over the three windows: θ 0 → 20, 0.5 → 21, 0.7 → 18). Calibration constants: −0.005, −0.006, −0.002 ln (3, 6, 10 s).

## Predictions against outcomes

| | Predicted | Outcome |
|---|---|---|
| Stage A clean accuracy / kept precision | 0.85–0.92 / 0.70–0.85 | 0.889 / 0.787 ✓ |
| Stage A phone | 0.78–0.88 / 0.60–0.78 | 0.823 / 0.733 ✓ |
| Offline aligner advantage | 2–6 points | 0.1–1.3 (smaller) |
| Pause false vowels | 0.2–2 % | 0.01–0.5 % (better) |
| Labeller cost, 4× wasm | 4–9 ms p95 | 4.0 ms ✓ |
| OR 6 s | r 0.80–0.92, LoA ±6–10 %, coverage 0.85–0.98 | r 0.93, −7.0/+6.4 %, coverage 0.86 (fails coverage) |
| LV 6 s / 10 s limits | ±8–13 % / ±7–11 % | −7.7/+7.3 % / −6.6/+5.4 % (better) |
| LV r, warp slope | 0.70–0.88, 0.70–0.95 | 0.88–0.92, 0.88 |
| Overall | fail 70 %, pass at 10 s 20 % | pass at 10 s |

## Built (no UI)

- `crates/align`: `livevowel.rs` (streaming labeller, CNN3 format, `CausalNorm`), wasm calls `lv_start/lv_push/lv_copy/lv_stop`, `align.js` `liveVowelStart/Push/Stop`; model `models/livevowel.bin` (0.50 MB; the shipped `vocalotl_align.wasm` grows from 75 to 100 KB).
- `crates/dsp`: `livereso.rs` (LV at the frozen setting, constant memory, 15 s kept), wasm `vl_reso_open/push/close`.
- `app/src/lib/livevowel.ts` (`LiveResonance`: labels from group posteriors at θ 0.5, then the dsp reading; scale on the check-in scale) and `dsp.ts` bindings; tests `livevowel.test.ts` (fixture: mean live reading within 7.6 % of the saved take) and Rust tests (streaming equals batch, Python parity, live equals the research run, bounded memory).
- Labeller cost in the browser: 3.3 ms mean, 4.0 ms p95 per 100 ms at 4× throttle; +2.5 MB WebAssembly memory.

## Limits

- LibriSpeech read speech with good microphones. Free conversational speech has more reduced vowels; phones are worse (stage A phone: half the vowel frames are kept). A phone and free-speech check is needed before a screen.
- A reading needs about 10 s of speech and moves slowly (the window); it shows a running level, not a per-vowel response.
- 45 of the 80 stage-B speakers are shared with the live weight and breathiness study (amendment 1).
- One training run, one seed.

## Erratum (2026-12-22, after the review; the results and the decision are unchanged)

- **L1, stage-A row label.** The row "reference vowel frames labelled correctly" shows the share of reference vowel frames labelled as *any* vowel (`kept_share_of_vowel_frames`: 0.737 / 0.687 / 0.499). The registered quantity, the share labelled as the *right* vowel (`vowel_recall_labelled`), is **0.640 clean, 0.592 noise, 0.419 phone** (stage-A confirm, θ = 0.5; `stage_a_confirm_t0.5.json` of run 50936110619).
- **L2, aligner gap and lowest-recall vowels.** Against the offline aligner the live labeller loses **0.1–1.4 points** (accuracy 0.1–0.7, kept precision 0.9–1.4), not 0.6–1.3. The lowest clean recalls on stage-A explore are UH 0.573, EH 0.613, IH 0.619, **AO 0.649, UW 0.667** (then AH 0.689), not "AH, IH, EH, UH, 0.57–0.69".
- **L3, `frozen.json` edited after confirm.** `bench/livevowel/frozen.json` was frozen in d058267 before confirm and edited in 7f89c65 with the results: the explore count for θ = 0.7 in `theta_rule` was corrected from 15 to 18 criteria (the explore table says 18). θ, the constants, the model and the run ids did not change; the guard of the follow-up check compares only the model sha256.
- **L4, three windows.** The decision looked at three windows (3, 6, 10 s) and took the shortest that passed, with no correction for the three looks. 10 s passed with margin on most criteria (limits −0.066 / +0.054 against ±0.073), but the pass is one of three chances.
- **L5, scope of the speaker check.** `bench/livevowel/pick.py` checks the 40 stage-A and 80 stage-B speakers against every JSON under `bench/` and the M3 split; it does not check every train-clean-100 speaker the labeller trained on. train-clean-100 is outside the M3 fit pool by design (the aligner's training subset), so the trained-on speakers are in no locked list, but the prereg's "(`pick.py` checks)" claimed more than the script does.
- **L6, assets.** `livevowel.bin` (496,056 B) and the larger `align.wasm` (99,788 B) are now listed in `docs/assets-inventory.md` and `crates/align/DATA_LICENCES.md`.

Follow-up (review M1, M2): the app path and its browser cost are checked in `prereg-live-vowels-phone-free.md`.
