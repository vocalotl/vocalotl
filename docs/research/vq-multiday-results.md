# Results: multi-day noise bands for weight and breathiness (2026-12-21)

Registration: `docs/research/prereg-vq-multiday.md` (commit cf81575, before any value was measured). Measured and scored once by workflow run [50745802209](https://github.com/vocalotl/vocalotl/actions/runs/50745802209) (`vq-multiday.yml`, head 49df9d2; no file under `crates/` or `bench/` changed between cf81575 and 49df9d2): 14 cue jobs, then the `bands` job (`bench/vq_multiday/bands.py`). Output `bands.json` sha256 `d6005f543228d6d5b154f7a53245e8a1b2cedff036a34f2ffc6f0762dd82bc86`; cue files' hashes are in the job log.

Data: LibriSpeech train-clean-360 and train-other-500, 1,229 fresh dev-fold speakers in no list; one take of at least 34 s per chapter, chapters as days. Takes: 3,317 of 3,324 chapters (7 too short, none missing). Speakers with 4+ chapters: 154 (F 72, M 82).

Statistic, as the app: e = reading 4 minus the mean of readings 1-3 (usable readings only; e dropped when reading 4 is more than 3.8 st from the baseline pitch). band = 1.96·SD(e), 95% speaker bootstrap. "abs e above current band": share above the bands before this study (10.9 / 2.74 dB).

## Decision (registered rule)

| | weight (H1\*-H2\*) | breathiness (CPPS) |
|---|---|---|
| rule 1: all-speaker cell scorable (30+ values of e) | yes, 91 | yes, 146 |
| rule 2: multi-day pair SDC above same-day, F / M | 5.04 > 2.73 / 6.17 > 2.28: yes | 2.51 > 1.63 / 2.73 > 2.21: yes |
| rule 3: B = largest upper 95% end (all 4.42, F 4.36, M 4.94 / all 2.39, F 2.40, M 2.56), rounded up | **5.0 dB** (was 10.9) | **2.6 dB** (was 2.74) |
| rule 4: F and M scorable; clean vs other pair SDC within 1.5x, F / M | 50, 41; 4.14 vs 5.60 (1.35x) / 5.41 vs 6.76 (1.25x): yes | 68, 78; 2.53 vs 2.50 (1.01x) / 2.59 vs 2.82 (1.09x): yes |
| provisional | **dropped** | **dropped** |

## H1\*-H2\* (dB)

| cell | speakers | 4+ usable | pitch-gated | e: n | band = 1.96 SD(e) [95% CI] | robust | mean e [95% CI] | 95th pct of abs e | abs e above current band |
|---|---|---|---|---|---|---|---|---|---|
| all | 1229 | 94 | 3 | 91 | 3.82 [3.21, 4.42] | 4.04 | 0.10 [-0.30, 0.49] | 3.42 | 0% |
| F | 581 | 51 | 1 | 50 | 3.77 [3.10, 4.36] | 4.18 | 0.24 [-0.28, 0.78] | 3.29 | 0% |
| M | 648 | 43 | 2 | 41 | 3.90 [2.80, 4.94] | 3.47 | -0.07 [-0.68, 0.54] | 3.41 | 0% |
| train-clean-360 F | 234 | 11 | 0 | 11 (not scorable) | 3.74 [1.78, 4.83] | 3.37 | 0.18 [-0.84, 1.29] | 3.44 | 0% |
| train-clean-360 M | 269 | 10 | 1 | 9 (not scorable) | 5.30 [2.33, 7.31] | 4.16 | -1.15 [-2.77, 0.35] | 5.11 | 0% |
| train-other-500 F | 347 | 40 | 1 | 39 | 3.83 [3.07, 4.47] | 4.36 | 0.25 [-0.35, 0.85] | 3.11 | 0% |
| train-other-500 M | 379 | 33 | 1 | 32 | 3.27 [2.43, 3.91] | 3.00 | 0.23 [-0.35, 0.81] | 3.19 | 0% |

| cell (secondary) | n | statistic [95% CI] | robust | mean [95% CI] | 95th pct of abs | above current band | pair SDC x sqrt(2/3) |
|---|---|---|---|---|---|---|---|
| all pair (reading 2 - 1) | 934 | 5.63 [5.17, 6.14] | 4.16 | 0.03 [-0.16, 0.22] | 6.28 | 1% | 4.59 |
| all day 5 - baseline | 12 (not scorable) | 3.54 [1.77, 4.49] | 3.24 | 0.68 [-0.20, 1.73] | 3.67 | 0% | - |
| all e, one project | 30 | 3.57 [2.44, 4.43] | 3.68 | 0.18 [-0.49, 0.83] | 3.59 | 0% | - |
| all e, mixed projects | 61 | 3.96 [3.23, 4.78] | 4.47 | 0.05 [-0.46, 0.55] | 3.13 | 0% | - |
| F pair (reading 2 - 1) | 471 | 5.04 [4.36, 5.75] | 3.95 | 0.03 [-0.20, 0.26] | 4.84 | 1% | 4.12 |
| F day 5 - baseline | 8 (not scorable) | 3.35 [0.86, 4.30] | 1.22 | 1.12 [0.13, 2.29] | 3.92 | 0% | - |
| F e, one project | 17 (not scorable) | 3.78 [2.19, 5.18] | 3.56 | 0.36 [-0.55, 1.23] | 3.91 | 0% | - |
| F e, mixed projects | 33 | 3.82 [3.14, 4.33] | 4.81 | 0.17 [-0.46, 0.85] | 3.10 | 0% | - |
| M pair (reading 2 - 1) | 463 | 6.17 [5.53, 6.80] | 4.31 | 0.03 [-0.25, 0.31] | 6.67 | 1% | 5.04 |
| M day 5 - baseline | 4 (not scorable) | 3.72 [0.22, 4.49] | 1.14 | -0.20 [-1.35, 1.65] | 2.44 | 0% | - |
| M e, one project | 13 (not scorable) | 3.37 [1.77, 4.22] | 3.35 | -0.04 [-0.98, 0.79] | 3.13 | 0% | - |
| M e, mixed projects | 28 (not scorable) | 4.17 [2.75, 5.52] | 3.50 | -0.09 [-0.84, 0.67] | 3.40 | 0% | - |
| train-clean-360 F pair (reading 2 - 1) | 197 | 4.14 [3.51, 4.73] | 3.34 | 0.17 [-0.13, 0.46] | 4.41 | 0% | 3.38 |
| train-clean-360 F day 5 - baseline | 0 (not scorable) | n/a [n/a, n/a] | n/a | n/a [n/a, n/a] | n/a | - | - |
| train-clean-360 F e, one project | 6 (not scorable) | 3.79 [1.26, 5.04] | 3.68 | 0.38 [-0.90, 1.89] | 3.19 | 0% | - |
| train-clean-360 F e, mixed projects | 5 (not scorable) | 4.07 [0.94, 5.60] | 2.57 | -0.06 [-1.54, 1.68] | 3.01 | 0% | - |
| train-clean-360 M pair (reading 2 - 1) | 214 | 5.41 [4.55, 6.20] | 3.99 | -0.07 [-0.44, 0.30] | 6.38 | 0% | 4.42 |
| train-clean-360 M day 5 - baseline | 2 (not scorable) | 0.31 [0.00, 0.31] | 0.33 | -1.35 [-1.47, -1.24] | 1.46 | 0% | - |
| train-clean-360 M e, one project | 0 (not scorable) | n/a [n/a, n/a] | n/a | n/a [n/a, n/a] | n/a | - | - |
| train-clean-360 M e, mixed projects | 9 (not scorable) | 5.30 [2.26, 7.22] | 4.16 | -1.15 [-3.01, 0.45] | 5.11 | 0% | - |
| train-other-500 F pair (reading 2 - 1) | 274 | 5.60 [4.61, 6.73] | 4.17 | -0.07 [-0.39, 0.27] | 5.03 | 1% | 4.57 |
| train-other-500 F day 5 - baseline | 8 (not scorable) | 3.35 [0.89, 4.31] | 1.22 | 1.12 [0.11, 2.27] | 3.92 | 0% | - |
| train-other-500 F e, one project | 11 (not scorable) | 3.97 [1.76, 5.61] | 3.17 | 0.35 [-0.88, 1.37] | 3.76 | 0% | - |
| train-other-500 F e, mixed projects | 28 (not scorable) | 3.85 [3.07, 4.37] | 4.86 | 0.21 [-0.50, 0.92] | 3.06 | 0% | - |
| train-other-500 M pair (reading 2 - 1) | 249 | 6.76 [5.83, 7.69] | 4.91 | 0.11 [-0.33, 0.52] | 7.01 | 1% | 5.52 |
| train-other-500 M day 5 - baseline | 2 (not scorable) | 4.56 [0.00, 4.56] | 4.78 | 0.96 [-0.68, 2.61] | 2.51 | 0% | - |
| train-other-500 M e, one project | 13 (not scorable) | 3.37 [1.78, 4.22] | 3.35 | -0.04 [-0.96, 0.78] | 3.13 | 0% | - |
| train-other-500 M e, mixed projects | 19 (not scorable) | 3.23 [2.21, 3.96] | 3.11 | 0.42 [-0.31, 1.18] | 3.07 | 0% | - |

## CPPS, vowels (dB)

| cell | speakers | 4+ usable | pitch-gated | e: n | band = 1.96 SD(e) [95% CI] | robust | mean e [95% CI] | 95th pct of abs e | abs e above current band |
|---|---|---|---|---|---|---|---|---|---|
| all | 1229 | 149 | 3 | 146 | 2.15 [1.90, 2.39] | 1.69 | 0.03 [-0.15, 0.22] | 2.22 | 1% |
| F | 581 | 69 | 1 | 68 | 2.02 [1.61, 2.40] | 1.25 | 0.08 [-0.16, 0.32] | 2.23 | 1% |
| M | 648 | 80 | 2 | 78 | 2.27 [1.94, 2.56] | 2.16 | -0.01 [-0.25, 0.25] | 2.13 | 1% |
| train-clean-360 F | 234 | 16 | 0 | 16 (not scorable) | 2.18 [1.22, 2.70] | 1.60 | 0.60 [0.12, 1.15] | 2.41 | 6% |
| train-clean-360 M | 269 | 26 | 1 | 25 (not scorable) | 2.35 [1.76, 2.77] | 2.80 | 0.59 [0.16, 1.04] | 2.11 | 4% |
| train-other-500 F | 347 | 53 | 1 | 52 | 1.88 [1.42, 2.28] | 1.23 | -0.09 [-0.34, 0.17] | 2.19 | 0% |
| train-other-500 M | 379 | 54 | 1 | 53 | 2.03 [1.64, 2.35] | 1.57 | -0.29 [-0.56, -0.01] | 2.12 | 0% |

| cell (secondary) | n | statistic [95% CI] | robust | mean [95% CI] | 95th pct of abs | above current band | pair SDC x sqrt(2/3) |
|---|---|---|---|---|---|---|---|
| all pair (reading 2 - 1) | 1192 | 2.63 [2.50, 2.74] | 2.39 | 0.10 [0.03, 0.18] | 2.71 | 5% | 2.14 |
| all day 5 - baseline | 15 (not scorable) | 2.41 [0.98, 3.01] | 1.30 | 0.45 [-0.11, 1.12] | 2.83 | 7% | - |
| all e, one project | 46 | 2.01 [1.55, 2.39] | 1.24 | -0.13 [-0.42, 0.17] | 2.09 | 0% | - |
| all e, mixed projects | 100 | 2.21 [1.89, 2.51] | 1.90 | 0.11 [-0.11, 0.33] | 2.26 | 2% | - |
| F pair (reading 2 - 1) | 574 | 2.51 [2.34, 2.70] | 2.30 | 0.03 [-0.08, 0.14] | 2.51 | 4% | 2.05 |
| F day 5 - baseline | 9 (not scorable) | 2.48 [0.69, 3.19] | 1.30 | 0.52 [-0.18, 1.37] | 2.71 | 11% | - |
| F e, one project | 21 (not scorable) | 1.82 [1.09, 2.35] | 1.11 | 0.05 [-0.32, 0.45] | 1.85 | 0% | - |
| F e, mixed projects | 47 | 2.13 [1.54, 2.58] | 1.51 | 0.09 [-0.21, 0.38] | 2.30 | 2% | - |
| M pair (reading 2 - 1) | 618 | 2.73 [2.55, 2.89] | 2.46 | 0.17 [0.06, 0.28] | 2.85 | 6% | 2.23 |
| M day 5 - baseline | 6 (not scorable) | 2.52 [0.72, 3.41] | 1.41 | 0.35 [-0.44, 1.40] | 2.26 | 0% | - |
| M e, one project | 25 (not scorable) | 2.15 [1.56, 2.63] | 1.67 | -0.29 [-0.73, 0.11] | 2.17 | 0% | - |
| M e, mixed projects | 53 | 2.30 [1.90, 2.63] | 2.65 | 0.12 [-0.19, 0.43] | 2.10 | 2% | - |
| train-clean-360 F pair (reading 2 - 1) | 233 | 2.53 [2.28, 2.76] | 2.28 | -0.00 [-0.17, 0.16] | 2.57 | 4% | 2.07 |
| train-clean-360 F day 5 - baseline | 0 (not scorable) | n/a [n/a, n/a] | n/a | n/a [n/a, n/a] | n/a | - | - |
| train-clean-360 F e, one project | 7 (not scorable) | 1.65 [0.44, 2.27] | 1.17 | 0.12 [-0.35, 0.76] | 1.49 | 0% | - |
| train-clean-360 F e, mixed projects | 9 (not scorable) | 2.33 [1.01, 2.89] | 1.71 | 0.98 [0.31, 1.73] | 2.72 | 11% | - |
| train-clean-360 M pair (reading 2 - 1) | 263 | 2.59 [2.32, 2.85] | 2.29 | 0.21 [0.04, 0.37] | 2.50 | 5% | 2.12 |
| train-clean-360 M day 5 - baseline | 3 (not scorable) | 3.53 [0.00, 4.03] | 3.82 | 0.80 [-0.82, 2.73] | 2.54 | 0% | - |
| train-clean-360 M e, one project | 5 (not scorable) | 2.68 [0.89, 3.36] | 3.08 | 0.47 [-0.57, 1.52] | 1.76 | 0% | - |
| train-clean-360 M e, mixed projects | 20 (not scorable) | 2.34 [1.63, 2.81] | 2.05 | 0.62 [0.11, 1.13] | 2.14 | 5% | - |
| train-other-500 F pair (reading 2 - 1) | 341 | 2.50 [2.24, 2.75] | 2.33 | 0.05 [-0.09, 0.18] | 2.40 | 4% | 2.04 |
| train-other-500 F day 5 - baseline | 9 (not scorable) | 2.48 [0.66, 3.19] | 1.30 | 0.52 [-0.18, 1.41] | 2.71 | 11% | - |
| train-other-500 F e, one project | 14 (not scorable) | 1.96 [1.03, 2.59] | 1.14 | 0.02 [-0.46, 0.53] | 1.86 | 0% | - |
| train-other-500 F e, mixed projects | 38 | 1.88 [1.33, 2.38] | 1.37 | -0.12 [-0.42, 0.17] | 2.26 | 0% | - |
| train-other-500 M pair (reading 2 - 1) | 355 | 2.82 [2.58, 3.03] | 2.59 | 0.14 [-0.01, 0.30] | 2.97 | 6% | 2.30 |
| train-other-500 M day 5 - baseline | 3 (not scorable) | 1.03 [0.00, 1.09] | 0.37 | -0.11 [-0.47, 0.50] | 0.49 | 0% | - |
| train-other-500 M e, one project | 20 (not scorable) | 1.90 [1.27, 2.36] | 1.20 | -0.48 [-0.91, -0.06] | 2.23 | 0% | - |
| train-other-500 M e, mixed projects | 33 | 2.10 [1.63, 2.52] | 2.02 | -0.18 [-0.53, 0.18] | 1.97 | 0% | - |

## Pitch and resonance (report only; `change.ts` unchanged)

pitch (median F0) (st)

| cell | speakers | 4+ usable | pitch-gated | e: n | band = 1.96 SD(e) [95% CI] | robust | mean e [95% CI] | 95th pct of abs e | abs e above current band |
|---|---|---|---|---|---|---|---|---|---|
| all | 1229 | 151 | - | 151 | 2.87 [2.28, 3.49] | 2.17 | 0.16 [-0.08, 0.39] | 2.68 | - |
| F | 581 | 70 | - | 70 | 2.66 [2.04, 3.22] | 2.05 | 0.12 [-0.20, 0.43] | 2.68 | - |
| M | 648 | 81 | - | 81 | 3.06 [2.14, 4.00] | 2.06 | 0.19 [-0.12, 0.53] | 2.62 | - |

resonance (ln scale x 100) (%)

| cell | speakers | 4+ usable | pitch-gated | e: n | band = 1.96 SD(e) [95% CI] | robust | mean e [95% CI] | 95th pct of abs e | abs e above current band |
|---|---|---|---|---|---|---|---|---|---|
| all | 1229 | 151 | - | 151 | 6.22 [4.86, 7.58] | 4.33 | -0.03 [-0.55, 0.46] | 6.68 | - |
| F | 581 | 70 | - | 70 | 6.51 [4.18, 8.89] | 4.52 | -0.29 [-1.12, 0.46] | 6.69 | - |
| M | 648 | 81 | - | 81 | 5.96 [4.38, 7.28] | 4.31 | 0.20 [-0.45, 0.90] | 6.42 | - |

Multi-day pitch 2.87 st against the 3.8 st threshold; resonance 6.2% against 7.6%.

## Predictions next to outcomes

| Prediction | Outcome | Met |
|---|---|---|
| weight takes suppressed 10-25%, CPPS under 3% | not computed by the registered script; of 154 four-chapter speakers, 94 kept 4 usable weight readings, 149 kept 4 CPPS readings | not checked |
| e values: weight 70-120, breathiness 120-150 | 91, 146 | yes |
| pitch-gated under 5% | weight 3 of 94, breathiness 3 of 149 | yes |
| weight pair SDC 3-5 dB, above same-day in both sexes | F 5.04, M 6.17 (all 5.63); above same-day in both | above: yes; range: no (larger) |
| weight band 2.5-4.5 dB; B 3.0-5.0 dB | 3.82 (F 3.77, M 3.90); B 5.0 | yes; yes (at the edge) |
| breathiness pair SDC 1.8-3.0; band 1.5-2.5; B 1.9-3.0 dB | 2.63; 2.15; 2.6 | yes |
| rule 2 passes (weight 70%, breathiness 55%) | passes for both | yes |
| rule 4 (provisional dropped): 40% per measure | dropped for both | outcome the less likely one |
| train-other-500 noisier than train-clean-360 | pair SDC weight F 5.60 vs 4.14, M 6.76 vs 5.41; CPPS F 2.50 vs 2.53, M 2.82 vs 2.59 | weight yes; CPPS 1 of 2 |
| one-project band smaller than mixed-project | weight 3.57 vs 3.96; CPPS 2.01 vs 2.21 | yes |
| mean e within ±0.5 dB | weight 0.10, CPPS 0.03 (all) | yes |
| pitch band 1.5-3 st; resonance 3.5-6% | 2.87 st; 6.22% | pitch yes; resonance no (slightly above) |

## What changed in the app
`app/src/lib/voicequality.ts`: `VQ_BAND_DB` weight 10.9 → **5.0 dB**, breathiness 2.74 → **2.6 dB**; `VQ_BAND_PROVISIONAL` both false, so the "How this is measured" text no longer says "The sizes are provisional." Card design, states, baseline of 3 and pitch gate unchanged. With 5.0 dB, more weight changes read Higher or Lower, and the weight chart's scale narrows (span 10 dB for small changes, was 25).

## Limits
- Home audiobook microphones, often edited; no phone and no browser. Phone processing (AGC, noise suppression) may add day-to-day noise. Pilot module (a) would check that on phones; if it runs, its registered result replaces this one.
- Chapters stand in for days; recording dates are unknown. Multi-day pair SDCs are about 2x the same-day ones (rule 2), so chapters do carry more than one sitting's variation.
- Different text every chapter (the app reads one passage), and a reader may change microphone between chapters (mixed-project band slightly larger than one-project): both widen the band.
- The pair SDC converted to a baseline of 3 (weight 4.59 dB) is wider than the measured e band (3.82): the pairs include the 1,075 speakers with 2-3 chapters and have heavier tails (robust 4.16 dB); the registered band is e.
- Narrators are practised readers, not trainees.
