# Results: live resonance on real held /i/ ("ee") (2026-12-21)

Scored once on confirm, as pre-registered in `prereg-held-iy.md` (registration commit 1a6a81a, pushed as b6211b5 before the run; nothing changed after it). Data: run 50746588421 (`held-iy.yml`, head b6211b5, success), 200 of 200 speakers, 1400 units (each speaker plus 6 WORLD copies). Artifacts sha256: shard 0 `e65056a2…`, 1 `3bb6ea53…`, 2 `4160f2c7…`, 3 `9816f94c…`. Scorer output: `bench/held/explore.txt`, `bench/held/confirm.txt`. Calibration constants from explore: R −0.009, R_i −0.006 ln. Reference R (held /a/) not computable for 6 of 200 speakers (one at the warp bound), so 155 of 160 confirm speakers are scored against R; all 160 against R_i.

## Decision: **don't ship**

Criteria 1, 3, 4 and 5 fail against R. Repeatability (5) and the limits of agreement (4) also fail against R_i, the offline measurement of the same /i/, so the "not shown" branch does not apply either. Practice stays without live resonance.

## Confirm (ln units; limits of agreement bound ±0.073 = 7.6 %)

| # | Criterion | Against R (held /a/, decisional) | Against R_i (same /i/, outcome rule only) |
|---|---|---|---|
| 1 | bias (≤ 0.02) | **−0.021** (95 % CI −0.034, −0.008) | −0.003 ✓ |
| 2 | sex difference (≤ 0.03) | +0.023 ✓ | −0.021 ✓ |
| 3 | within-sex r (≥ 0.80) | **0.37** (0.23–0.52) | 0.83 ✓ (0.78–0.89) |
| 4 | limits of agreement | **−0.208, +0.167** | **−0.113, +0.108** |
| 5 | repeat SD (≤ 0.03) | **0.033** | **0.033** |
| 6 | coverage (≥ 0.90) | 1.00 ✓ | 1.00 ✓ |
| 7 | warp slope (0.80–1.20, ≥ reference − 0.10) | 0.81 ✓ (R 0.87) | 0.81 ✓ (R_i 0.91) |
| 8 | F0 ×0.7 / ×1.4 vs reference (≤ 0.03) | +0.027 / +0.020 ✓ | +0.006 / +0.006 ✓ |
| 9 | p95 cost / latency | 5.0 ms / 210 ms ✓ | same ✓ |
| | fails | 1, 3, 4, 5 | 4, 5 |

Secondary: i_n alone (one held /i/ at normal pitch) against R: coverage 1.00, bias −0.006, r 0.35, limits −0.182, +0.170. Held /a/ + /u/ (`ref_au`, diagnostic): r 0.20.

## Predictions against outcomes

| Quantity | Predicted | Outcome |
|---|---|---|
| Coverage | 0.95–1.00 | 1.00 ✓ |
| Repeatability | 0.015–0.035 | 0.033 (in range, above the 0.03 bound) |
| Warp slope | 0.85–1.00; R 0.85–1.0 | 0.81 (lower); R 0.87 ✓ |
| F0 copies | pass | pass ✓ |
| r, limits against R | 0.55–0.75; ±0.08–0.12 | 0.37; −0.21, +0.17 (worse) |
| r, limits against R_i | 0.85–0.95; ±0.04–0.07 | 0.83; ±0.11 (worse) |
| Cost | pass | 5.0 ms p95 ✓ |
| Overall | not shown 50 %, don't ship 35 %, ship 15 % | don't ship |

## What it means

- **Real held vowels fixed coverage only.** 1.00 against 0.86 on the M4c stand-in. Agreement got worse, not better.
- **Single 1 s readings are too noisy, even against the same audio.** Against the offline saved-take measurement of the very /i/ it hears, the live reading strays ±11 %, and readings across the three pitches vary by 3.3 % SD. The change threshold is 7.6 %. A live number would often move or disagree by more than a real change.
- **A held /i/ does not rank speakers the way their held /a/ does** (within-sex r 0.37; 0.01 on explore). One held vowel carries its own articulation (tongue, lip spreading), and the saved-take models cannot remove it without other vowels. This is a German /a/ against English norms, so it is not a direct test against a passage check-in (see Limits). Still, it gives no reason to expect a held "ee" to land on the check-in scale.

## Recommendation

1. Don't ship live resonance (registered outcome). Close the held-/IY/ thread for readings on the check-in scale. A PVQD run would test agreement with English sentences, but it cannot rescue criteria 4 and 5, which fail against the same audio.
2. Owner option, not started: **relative-only feedback** in a held-vowel drill, meaning change from the start of the same hold and no number on the check-in scale. It would need its own registration and would be judged on repeatability, warp slope and F0 robustness (here 0.033, 0.81, pass). Repeatability already misses its bound, so expect a longer window or a different design.

## Data and licences (verified at the source, 2026-12-21)

- Used: Saarbrücken Voice Database, Zenodo 16874898, **CC BY 4.0** (Zenodo API), healthy subset `healthy.zip`; metadata `voice_data.csv` from stimmdb.coli.uni-saarland.de (sha256 pinned in `bench/held/svd.py`). Read in place on Actions; no audio in the repository.
- Not used: PVQD (Mendeley 9dz247gnyb v4, **CC BY 4.0**). English /i/ plus CAPE-V sentences, but its demographics spreadsheets sit behind a Cloudflare challenge from this environment, and the plan reserves it as the voice-quality locked test.

## Limits

German speakers and vowels against English norms; clinic microphone, not phones; vowels held on instruction, without a live display; the decisional reference is one held /a/, not a passage.
