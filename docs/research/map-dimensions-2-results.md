# Map dimensions round 2: results (position from several sessions)

Registration: `docs/research/prereg-map-dimensions-2.md` (committed a07bd13 before any statistic of this round; Amendment 1, b1ff3b4, froze the embedding inputs). Code: `bench/map_dimensions_2.py` (synthetic tests `bench/test_map_dimensions_2.py`, in CI), workflow `.github/workflows/map-dimensions-2.yml`. Common Voice dev speakers of folds 0-3; no locked list, fold 4 or test fold was read. Aggregates only. Counts of Common Voice speakers and speaker pairs are rounded down to tens ("under 10" below that, then with no figure of their own), so that no small group can be worked out.

## Answer

- **No model space passes in both sexes at any k, because women cannot be scored at k = 2 or 3**: only 40 women have 3 usable sessions and 10 have 4 (60 needed). This was known from the counts before scoring and is the main limit of this round.
- **Men: averaging helps, but more slowly than Spearman-Brown predicted.** The 4-cue model space without the /s/ peak, (a3−s), reaches R 0.74 [0.62, 0.84] from 3 sessions (passes in M) but only 0.67 [0.57, 0.77] from 2 (fails). The 6-cue space (a−s) is at 0.69 [0.59, 0.79] from 3 sessions: just short. ~~Shrinkage did not help (0.55-0.59).~~ Retracted: the shrunk-space numbers are an estimator artefact (Erratum 2026-12-21).
- **Decision (registered rule 3): no change to the map.** (a3−s) passes in M at k = 3 with F untested, so the result is "passes in M; F untested". Pitch × resonance stays; the next step is data: at least 60 women with 4 usable 12-clip sessions (there are 10).
- **The similarity advantage of the model space is partly channel, but not only.** With neighbours restricted to the same recording condition (subset, native rate, SNR tercile), the advantage over pitch × resonance in LibriSpeech drops by about 60-70% but stays above 0: (a−s) +0.0165 → +0.0051 [0.0028, 0.0075], (a3−s) +0.0130 → +0.0055 [0.0034, 0.0076]. Model-space neighbours are also slightly closer on SNR and hum level. VCTK (one studio, 84 speakers) still shows no difference. The registered "sounds like" criterion is met for both spaces, with that caveat on its size.
- **The (x, y2) drawing cannot be the plot:** y2 fails the corpus-shift rule against VCTK (F 0.74 [0.36, 1.13]), and (x, y1) fails against both corpora (as in round 1).
- Pitch × resonance (R 0.87 F, 0.73 M from one session in this design) and x alone (0.90 / 0.76) pass from one session, as in round 1.

## Runs and inputs

| run | phase | code | status |
|---|---|---|---|
| 50909716307 | counts | 4b3f47c | valid (counts for the 2k design: too few speakers, which led to the k + 1 design) |
| 50910379099 | counts | 31ead59 | valid (counts by number of sessions) |
| 50911291771 | counts | c3f677f | valid; recorded the 92 embedding artifact ids and 150 embedding sha256 frozen in Amendment 1 |
| 50913511932 | **confirm (scored once)** | 1f78bcb (script and registration as b1ff3b4) | valid |

Confirm runs (scored once): 50913511932

Counts runs compute no statistic (speaker counts and input hashes only). There was no real-data explore run. Inputs: the 19 dev session files of round 1 (sha256 checked by the script); `data/cues/{librispeech,vctk,commonvoice}.speakers.v3*.jsonl` (0a4e989a…, ee6fcd7a…, f1fb60b6…), `bench/m3/m3_model.json` a4d1d73d…, `bench/m3/frozen_params.json` 97977296…, `bench/map_dimensions_frozen.json` c0b9e203…; embeddings as frozen in `bench/map_dimensions_2_frozen.json` (checked). Confirm artifact `map-dimensions-2-confirm`: `map_dimensions_2_confirm.md` sha256 505dbbd5…, `.json` 6b27f3ef….

Counts: speakers with at least 2 / 3 / 4 usable sessions: F 120 / 40 / 10, M 380 / 140 / 70 (round-1 confirm only, used for the shrunk spaces: F 90 / 30 / 10, M 310 / 110 / 50). Reference voices (round-1 confirm pool): LibriSpeech 1,497, VCTK 84, Common Voice 3,521; 5,102 with an embedding. All 510 session speakers have a Common Voice embedding.

## T1 (primary) Reliability of a k-session mean against one later session

R_k = Σ cov(A, B) / Σ var(A) across speakers within sex (A = the mean of k sessions, B = the next session); n; R_k [95%]; verdict. Criterion: R_k ≥ 0.70, lower end ≥ 0.60, at least 60 speakers, in both sexes. The ratio estimator can exceed 1 in small samples (upper ends above 1 at F k = 3).

| space | k=1 F | k=1 M | k=2 F | k=2 M | k=3 F | k=3 M |
|---|---|---|---|---|---|---|
| (a) 7-D | 120; 0.58 [0.50, 0.65]; fail | 380; 0.49 [0.43, 0.55]; fail | 40; 0.72 [0.58, 0.85]; n.s. | 140; 0.64 [0.55, 0.72]; fail | 10; 0.68 [0.45, 1.00]; n.s. | 70; 0.70 [0.60, 0.79]; fail |
| (a2) 7-D shrunk | 90; 0.69 [0.60, 0.78]; fail | 310; 0.53 [0.45, 0.60]; fail | 30; 0.71 [0.57, 0.83]; n.s. | 110; 0.55 [0.47, 0.63]; fail | 10; 0.52 [0.33, 0.83]; n.s. | 50; 0.58 [0.50, 0.66]; n.s. |
| (a3) 5-D | 120; 0.71 [0.62, 0.79]; pass | 380; 0.55 [0.48, 0.62]; fail | 40; 0.85 [0.69, 1.00]; n.s. | 140; 0.67 [0.58, 0.75]; fail | 10; 0.71 [0.45, 1.19]; n.s. | 70; 0.74 [0.64, 0.83]; pass |
| **(a−s)** 6-D | 120; 0.55 [0.47, 0.63]; fail | 380; 0.45 [0.39, 0.52]; fail | 40; 0.68 [0.53, 0.83]; n.s. | 140; 0.63 [0.54, 0.72]; fail | 10; 0.67 [0.44, 1.03]; n.s. | 70; 0.69 [0.59, 0.79]; fail |
| **(a2−s)** 6-D shrunk | 90; 0.67 [0.57, 0.76]; fail | 310; 0.49 [0.42, 0.58]; fail | 30; 0.68 [0.52, 0.82]; n.s. | 110; 0.55 [0.46, 0.64]; fail | 10; 0.52 [0.31, 0.88]; n.s. | 50; 0.59 [0.50, 0.67]; n.s. |
| **(a3−s)** 4-D | 120; 0.69 [0.59, 0.80]; fail | 380; 0.52 [0.44, 0.60]; fail | 40; 0.81 [0.63, 1.00]; n.s. | 140; 0.67 [0.57, 0.77]; fail | 10; 0.69 [0.44, 1.26]; n.s. | 70; **0.74 [0.62, 0.84]; pass** |
| (x, y1) | 120; 0.78 [0.67, 0.89]; pass | 380; 0.44 [0.34, 0.59]; fail | 40; 0.91 [0.80, 1.01]; n.s. | 140; 0.56 [0.42, 0.73]; fail | 10; 0.86 [0.68, 1.03]; n.s. | 70; 0.65 [0.49, 0.80]; fail |
| (x, y2) | 120; 0.74 [0.63, 0.86]; pass | 380; 0.62 [0.55, 0.69]; fail | 40; 0.81 [0.63, 1.00]; n.s. | 140; 0.66 [0.55, 0.79]; fail | 10; 0.58 [0.34, 1.12]; n.s. | 70; 0.80 [0.70, 0.90]; pass |
| (c) pitch × resonance | 120; 0.87 [0.77, 0.97]; pass | 380; 0.73 [0.66, 0.80]; pass | 40; 0.94 [0.81, 1.05]; n.s. | 140; 0.75 [0.61, 0.89]; pass | 10; 0.88 [0.65, 1.20]; n.s. | 70; 0.92 [0.82, 1.00]; pass |
| x alone | 120; 0.90 [0.80, 0.99]; pass | 380; 0.76 [0.66, 0.87]; pass | 40; 0.96 [0.83, 1.06]; n.s. | 140; 0.70 [0.53, 0.90]; fail | 10; 0.92 [0.70, 1.13]; n.s. | 70; 0.89 [0.80, 0.97]; pass |

n.s. = not scorable (fewer than 60 speakers). Both sexes pass: (c) and x at k = 1 only. M passes with F not scorable: (a3) k = 3, (a3−s) k = 3, (x, y2) k = 3, (c) k = 2 and 3, x k = 3.

Same speakers at every k (4+ usable sessions; B = the last; A = the 1, 2, 3 sessions before), observed R_k (Spearman-Brown from R_1):

| space | F (n 10; shrunk 10): k = 1, 2, 3 | M (n 70; shrunk 50): k = 1, 2, 3 |
|---|---|---|
| (a) | 0.62, 0.67 (0.77), 0.68 (0.83) | 0.51, 0.61 (0.68), 0.70 (0.76) |
| (a2) | 0.67, 0.60 (0.80), 0.52 (0.86) | 0.56, 0.54 (0.72), 0.58 (0.80) |
| (a3) | 0.67, 0.73 (0.80), 0.71 (0.86) | 0.57, 0.67 (0.73), 0.74 (0.80) |
| (a−s) | 0.62, 0.64 (0.77), 0.67 (0.83) | 0.50, 0.60 (0.66), 0.69 (0.75) |
| (a2−s) | 0.69, 0.59 (0.82), 0.52 (0.87) | 0.56, 0.53 (0.71), 0.59 (0.79) |
| (a3−s) | 0.67, 0.71 (0.80), 0.69 (0.86) | 0.56, 0.68 (0.72), 0.74 (0.79) |
| (x, y1) | 0.80, 0.86 (0.89), 0.86 (0.93) | 0.44, 0.56 (0.61), 0.65 (0.70) |
| (x, y2) | 0.60, 0.65 (0.75), 0.58 (0.82) | 0.74, 0.74 (0.85), 0.80 (0.89) |
| (c) | 0.70, 0.86 (0.82), 0.88 (0.87) | 0.81, 0.85 (0.90), 0.92 (0.93) |
| x | 0.86, 0.89 (0.93), 0.92 (0.95) | 0.85, 0.84 (0.92), 0.89 (0.95) |

In M the observed R_3 is 0.01-0.09 below Spearman-Brown for the unshrunk spaces (the shrunk-space rows, (a2) and (a2−s), are an estimator artefact: see the Erratum); session errors of one speaker are not independent and equal. Hypothesis, not tested: sessions earlier in time differ more from the last one. The F column has 10 speakers and is noise-dominated.

## T1b (secondary, descriptive) Two disjoint sets of k sessions each

R by round 1's ANOVA formula [95%]; displacement ratio. k = 3 in F: under 10 speakers (not computed).

| space | k=1 F | k=1 M | k=2 F (10) | k=2 M (70) | k=3 M (30) |
|---|---|---|---|---|---|
| (a) | 0.54 [0.47, 0.61]; 0.67 | 0.50 [0.45, 0.55]; 0.59 | 0.50 [0.26, 0.65]; 0.72 | 0.71 [0.65, 0.76]; 0.45 | 0.78 [0.70, 0.84]; 0.42 |
| (a2) | 0.60 [0.49, 0.69]; 0.62 | 0.54 [0.49, 0.60]; 0.56 | 0.52 [0.29, 0.66]; 0.70 | 0.72 [0.65, 0.78]; 0.46 | 0.75 [0.65, 0.81]; 0.50 |
| (a3) | 0.64 [0.53, 0.72]; 0.50 | 0.58 [0.52, 0.64]; 0.50 | 0.59 [0.32, 0.74]; 0.61 | 0.74 [0.66, 0.81]; 0.35 | 0.81 [0.70, 0.87]; 0.38 |
| (a−s) | 0.51 [0.43, 0.58]; 0.66 | 0.47 [0.42, 0.53]; 0.60 | 0.50 [0.24, 0.65]; 0.69 | 0.70 [0.63, 0.77]; 0.46 | 0.80 [0.72, 0.85]; 0.40 |
| (a2−s) | 0.58 [0.46, 0.69]; 0.59 | 0.51 [0.45, 0.58]; 0.58 | 0.52 [0.27, 0.67]; 0.67 | 0.72 [0.63, 0.79]; 0.47 | 0.79 [0.72, 0.83]; 0.44 |
| (a3−s) | 0.62 [0.51, 0.71]; 0.52 | 0.55 [0.48, 0.62]; 0.51 | 0.59 [0.32, 0.75]; 0.43 | 0.73 [0.63, 0.82]; 0.36 | 0.84 [0.74, 0.89]; 0.38 |
| (x, y2) | 0.69 [0.59, 0.76]; 0.48 | 0.63 [0.57, 0.69]; 0.51 | 0.57 [0.25, 0.76]; 0.47 | 0.79 [0.71, 0.85]; 0.38 | 0.81 [0.72, 0.87]; 0.42 |
| (c) | 0.79 [0.70, 0.85]; 0.40 | 0.76 [0.71, 0.79]; 0.42 | 0.86 [0.73, 0.92]; 0.38 | 0.91 [0.87, 0.94]; 0.27 | 0.92 [0.86, 0.96]; 0.28 |
| x | 0.86 [0.78, 0.91] | 0.80 [0.74, 0.85] | 0.84 [0.57, 0.93] | 0.92 [0.87, 0.94] | 0.93 [0.87, 0.96] |

In the 70 men with 4 sessions, two 2-session means agree well in every model space (R 0.70-0.74), and in the 30 with 6 sessions two 3-session means do (0.75-0.84). These are the most consistent contributors; the primary design, on all men with k + 1 sessions, gives lower values.

**Neighbour stability** (share of the 10 nearest LibriSpeech + VCTK reference voices in common between the two sets; M): k = 1 / 2 / 3: (a−s) 0.15 / 0.25 / 0.31, (a3−s) 0.16 / 0.24 / 0.27, (a2−s) 0.19 / 0.25 / 0.31, (c) 0.10 / 0.23 / 0.22, (x, y2) 0.08 / 0.14 / 0.11. Even from 3 sessions, 7 of a man's 10 "closest voices" change between two sets of sessions in every space. F: similar at k = 1 (0.09-0.22), wide intervals above.

## T2 Corpus shift of the drawing coordinates (offsets removed; CV between-speaker SD units)

| coordinate | reference | F [95%] | M [95%] | rule (both sexes) |
|---|---|---|---|---|
| x | LibriSpeech | −0.23 [−0.35, −0.05] | 0.09 [−0.01, 0.20] | met |
| x | VCTK | 0.09 [−0.19, 0.30] | 0.17 [−0.14, 0.43] | met |
| y1 | LibriSpeech | −0.65 [−0.92, −0.42] | −0.63 [−0.77, −0.49] | not met |
| y1 | VCTK | 1.34 [0.93, 1.68] | 1.07 [0.73, 1.25] | not met |
| y2 | LibriSpeech | 0.41 [0.19, 0.73] | 0.17 [0.01, 0.34] | met |
| y2 | VCTK | 0.74 [0.36, 1.13] | 0.31 [−0.51, 0.79] | not met |

Raw values in the artifact (same verdicts). x differs slightly from round 1 (−0.17 then) because all speakers and all usable sessions are used here.

## T4 Similarity on reference voices: ECAPA cosine of the 10 nearest, space − (c) [95%]

| pool (n) | (a) | (a3) | (a−s) | (a3−s) | (x, y1) | (x, y2) |
|---|---|---|---|---|---|---|
| LibriSpeech (1,484) | +0.0248 [0.0220, 0.0277] | +0.0240 [0.0213, 0.0266] | +0.0165 [0.0139, 0.0191] | +0.0130 [0.0107, 0.0154] | −0.0098 [−0.0127, −0.0069] | −0.0043 [−0.0068, −0.0018] |
| VCTK (84) | −0.0004 [−0.0081, 0.0070] | −0.0003 [−0.0076, 0.0068] | −0.0058 [−0.0126, 0.0011] | −0.0020 [−0.0083, 0.0042] | −0.0170 [−0.0246, −0.0091] | −0.0060 [−0.0136, 0.0016] |
| Common Voice (3,430) | +0.0198 [0.0180, 0.0216] | +0.0194 [0.0176, 0.0212] | +0.0140 [0.0123, 0.0158] | +0.0125 [0.0107, 0.0141] | −0.0134 [−0.0152, −0.0116] | −0.0125 [−0.0142, −0.0108] |

(c) itself: 0.173 LibriSpeech (random 0.106, ceiling 0.438). Dropping the /s/ peak costs about a third of the advantage in LibriSpeech ((a) +0.025 → (a−s) +0.017).

**Channel control 1, same recording condition only** (subset family × native-rate class × SNR tercile):

| pool | (a) | (a3) | (a−s) | (a3−s) | (x, y1) | (x, y2) |
|---|---|---|---|---|---|---|
| LibriSpeech (1,483) | +0.0114 [0.0087, 0.0137] | +0.0125 [0.0103, 0.0148] | +0.0051 [0.0028, 0.0075] | +0.0055 [0.0034, 0.0076] | −0.0089 [−0.0114, −0.0064] | −0.0069 [−0.0092, −0.0046] |
| VCTK (84) | −0.0018 [−0.0064, 0.0024] | −0.0019 [−0.0050, 0.0010] | −0.0023 [−0.0061, 0.0013] | −0.0013 [−0.0037, 0.0011] | +0.0003 [−0.0032, 0.0039] | −0.0026 [−0.0059, 0.0005] |
| Common Voice (3,430) | +0.0126 [0.0109, 0.0143] | +0.0140 [0.0125, 0.0157] | +0.0094 [0.0077, 0.0111] | +0.0093 [0.0078, 0.0108] | −0.0124 [−0.0140, −0.0106] | −0.0113 [−0.0129, −0.0097] |

**Channel control 2 and held-out descriptors** (mean |difference| to the 10 neighbours in pool SD units, space − (c); negative = closer):

| pool | descriptor | (a−s) − (c) | (a3−s) − (c) |
|---|---|---|---|
| LibriSpeech | SNR | −0.052 [−0.069, −0.034] | −0.040 [−0.056, −0.025] |
| LibriSpeech | hum level | −0.031 [−0.051, −0.011] | −0.019 [−0.037, −0.001] |
| LibriSpeech | creak share | −0.098 [−0.120, −0.079] | −0.010 [−0.028, 0.009] |
| LibriSpeech | syllable rate | −0.029 [−0.046, −0.012] | −0.010 [−0.026, 0.005] |
| LibriSpeech | H1\*-H2\* | −0.106 [−0.124, −0.089] | −0.029 [−0.043, −0.013] |
| LibriSpeech | CPPS (vowels) | −0.044 [−0.059, −0.030] | −0.019 [−0.032, −0.006] |
| VCTK | SNR | −0.009 [−0.063, 0.046] | +0.046 [0.003, 0.094] |
| VCTK | syllable rate | −0.086 [−0.126, −0.045] | −0.075 [−0.117, −0.037] |
| Common Voice | SNR | −0.004 [−0.015, 0.007] | −0.009 [−0.019, 0.002] |
| Common Voice | native rate | −0.005 [−0.019, 0.009] | −0.011 [−0.024, 0.003] |
| Common Voice | H1\*-H2\* | −0.074 [−0.085, −0.064] | −0.038 [−0.048, −0.028] |
| Common Voice | CPPS (vowels) | −0.034 [−0.044, −0.023] | −0.025 [−0.035, −0.015] |

(Remaining rows in the artifact; LibriSpeech native rate is constant.) In LibriSpeech, model-space neighbours share recording conditions slightly more often (SNR, hum), and restricting to the same condition removes most of the ECAPA advantage; what remains is above 0. In Common Voice the channel descriptors do not differ between the spaces, and the within-condition advantage is about two thirds of the plain one. The descriptors are coarse; channel effects they miss are not controlled.

## T4u (descriptive) Neighbours of a user placed from k sessions

ECAPA cosine of a Common Voice speaker to the 10 nearest Common Voice reference voices, space − (c):

| k | n | (c) | (a−s) − (c) | (a2−s) − (c) | (a3−s) − (c) | (x, y2) − (c) |
|---|---|---|---|---|---|---|
| 1 | 500 | 0.202 | +0.0127 [0.0075, 0.0175] | +0.0094 [0.0051, 0.0141] | +0.0112 [0.0068, 0.0156] | −0.0099 [−0.0141, −0.0056] |
| 2 | 190 | 0.213 | +0.0062 [−0.0020, 0.0144] | +0.0015 [−0.0057, 0.0096] | +0.0099 [0.0026, 0.0169] | −0.0092 [−0.0172, −0.0016] |
| 3 | 90 | 0.207 | +0.0135 [0.0018, 0.0251] | +0.0094 [−0.0022, 0.0209] | +0.0188 [0.0078, 0.0296] | −0.0081 [−0.0169, 0.0011] |

Even placed from one session, a user's model-space neighbours are a little more like them than pitch × resonance neighbours (both corpus Common Voice, so not separated from channel).

## T5 (descriptive) Drawing faithfulness

10-NN overlap / Spearman of distances against the full space (round-1 confirm reference voices, all corpora): against (a−s): (x, y1) 0.04 / 0.83, (x, y2) 0.05 / 0.82, (c) 0.06 / 0.82; against (a3−s): 0.06 / 0.88, 0.09 / 0.88, 0.12 / 0.87. No 2-D drawing keeps the full-space neighbours (as round 1).

## Verdicts by the registered rules

| | T1 (both sexes) | corpus rule | similarity ("sounds like") |
|---|---|---|---|
| (a−s) | fail at k = 1, 2; k = 3: M 0.69 fail, F n.s. | LibriSpeech only | met (LibriSpeech +0.017; within condition +0.005, interval above 0) |
| (a2−s) | fail at k = 1, 2; k = 3 n.s. in both sexes (50 M) | LibriSpeech only | as (a−s) on references |
| (a3−s) | fail at k = 1, 2; **k = 3: M pass 0.74 [0.62, 0.84], F n.s.** | LibriSpeech and VCTK | met (+0.013; within condition +0.006) |
| (x, y2) drawing | k = 3: M pass 0.80, F n.s. | **fails VCTK (y2)** | worse than (c) |
| (x, y1) drawing | fail | fails both | worse than (c) |
| (c) | pass at k = 1; k = 2, 3: M pass, F n.s. | met (round 1) | baseline |
| x alone | pass at k = 1 | met | — |

## Decision (registered rule)

- Rule 1-2: no candidate passes T1 in both sexes at any k ≤ 3, so k* does not exist.
- **Rule 3 applies:** (a3−s) passes in M at k = 3 while F is not scorable. Result: "(a3−s) from 3 sessions passes in M; F untested." No recommendation to ship; **the map stays pitch × resonance**.
- Next step (data, not code): at least 60 women, and enough men for k = 3 in the shrunk spaces, with 4 usable 12-clip sessions each. Common Voice dev has 10 such women. Options for the lead: a new draw of Common Voice speakers with many sessions (outside every locked list), or the app's own repeat check-ins once there are users.
- If the data step confirms (a3−s) at k = 3 in women, the recommendation would be: (a3−s) as the distance for "closest voices" (a list, LibriSpeech and VCTK references) once a user has 3 sessions, pitch × resonance before; the plot stays pitch × resonance (no 2-D drawing keeps the neighbours, and y2 fails the corpus rule). Its "sounds like" advantage is real but small and partly channel (+0.006 cosine within recording condition in LibriSpeech, on a scale where random is 0.106 and the embedding's own nearest are 0.438).
- Even then, neighbour lists change a lot between session sets (about 3 of 10 kept at k = 3 in men): any "closest voices" list should be shown as a set that moves, not a fixed answer.

## Predictions next to outcomes

| Prediction | Outcome | Met |
|---|---|---|
| k = 1 within ±0.05 of round 1 per space | (c), x, (a) M, (a2) M, (x, y1) F within; (a) F 0.58 (round 1 0.52), (a2) F 0.69 (0.61), (a3) F 0.71 / M 0.55 (0.65 / 0.61), (x, y1) M 0.44 (0.56) outside | partly (different speakers: all, not confirm only; different sessions: last two, not largest) |
| k = 2 M: (a) 0.60-0.72, (a2) 0.62-0.76, (a3) 0.68-0.80, (a−s) 0.57-0.71, (a2−s) 0.60-0.75, (a3−s) 0.67-0.80, (x, y1) 0.60-0.78, (x, y2) 0.68-0.84, (c) 0.80-0.91, x 0.84-0.93 | 0.64, 0.55, 0.67, 0.63, 0.55, 0.67, 0.56, 0.66, 0.75, 0.70 | (a), (a−s), (a3−s) yes; the other 7 below their ranges. The (a2) and (a2−s) misses are an estimator artefact (Erratum), not findings |
| k = 2 M passes: (a3−s), (c), x likely | (c) passes; (a3−s) 0.67 and x 0.70 (lower end 0.53) fail | partly |
| k = 3 M: (a) 0.68-0.80, (a3) 0.74-0.86, (a−s) 0.66-0.78, (a3−s) 0.74-0.86, (c) 0.85-0.94, x 0.88-0.95 | 0.70, 0.74, 0.69, 0.74, 0.92, 0.89 | yes (all at the low end) |
| k = 3 M: (a3−s) and (a−s) pass (a−s borderline) | (a3−s) passes; (a−s) 0.69 fails | partly |
| F not scorable at k = 2, 3; F estimates within M ± 0.05 | not scorable; F mostly higher than M by more than 0.05 at k = 2 | first yes, second no |
| Decision: no candidate passes both sexes; (a3−s) passes M at k = 2, rule 3 | no candidate passes both; (a3−s) passes M at k = **3**; rule 3 | rule outcome yes, k no |
| Same speakers: R_2, R_3 within 0.05 of Spearman-Brown, slightly below | M at k = 3: (a3−s), (c), (x, y1) within 0.05; (a), (a3), (a−s), x 0.06 below; (x, y2) 0.09; F up to 0.35 below (n 10); the shrunk spaces' 0.20-0.22 is an artefact (Erratum) | partly |
| y2 meets the rule against LibriSpeech; VCTK uncertain | LibriSpeech met; VCTK not met | yes (uncertain call resolved: fails) |
| T4 LibriSpeech (a−s) +0.015 to +0.025, (a3−s) +0.010 to +0.022, both above 0; (x, y2) −0.012 to +0.005 | +0.0165, +0.0130, −0.0043 | yes |
| Within condition: shrink by 0-40%, stay above 0; VCTK about 0 | shrink 69% and 58%; above 0; VCTK about 0 | shrink size no; rest yes |
| Channel: model neighbours closer on SNR by 0.02-0.10 SD | −0.052, −0.040 | yes |
| T4u (a−s) − (c) +0.005 to +0.020 at every k | +0.013, +0.006 (interval includes 0), +0.014 | yes (point estimates) |
| Neighbour stability M k = 2: (a3−s) 0.20-0.35, (c) 0.12-0.25 | 0.24, 0.23 | yes |

## Threats

- The same speakers and sessions as round 1, whose single-session results were known; the estimator is new.
- Only speakers with 3+ sessions inform k ≥ 2; they may differ from typical contributors (and from app users).
- R_k assumes independent session errors; same-device sessions share device effects (devices are unknown), which would inflate R_k. Drift over time lowers it (B is the latest session).
- The channel control uses coarse descriptors; for VCTK it split the pool into SNR terciles, although the registration said VCTK is one within-condition pool (a deviation; VCTK shows no difference either way). For LibriSpeech, clean/other is a speaker property, not only a channel one, so conditioning on it removes some real voice similarity: the 58-69 % drop is an upper bound on the channel share of the advantage.
- The channel control uses coarse descriptors; ECAPA remains a proxy for "sounds alike".
- The model was fitted on all dev folds, including these speakers' pooled lines (round 1).

## Erratum 2026-12-21: T1 for the shrunk spaces (a2), (a2−s)

An independent review found that T1's R_k is wrong for the shrunk spaces. A, the k-session mean, was shrunk with Σ_e / k, but B, one session, was shrunk as a single session (Σ_e / 1). The two sides then went through different linear maps, and R_k reduces to roughly a one-session reliability, flat in k. Simulated with the real model and frozen Σ_e, men: (a−s) 0.62 / 0.77 / 0.83 at k = 1 / 2 / 3 (correct, unshrunk) against (a2−s) 0.68 / 0.67 / 0.66 (flat). Unshrunk spaces, T1b, T4 and the rest are unaffected: B was never shrunk there.

- **Retracted:** "Shrinkage did not help (0.55-0.59)"; "shrunk spaces 0.20-0.22 below Spearman-Brown … did not gain at all", with its explanation. The (a2) and (a2−s) k = 2 misses in the predictions table are not findings. No statement about shrinkage and T1 follows from this run; T1 values for (a2), (a2−s) in the tables above are not valid.
- **Decision unchanged (no re-scoring; run 50913511932 stands).** (a2−s) at k = 3 in men has 50 speakers, below 60, so it is not scorable whatever its value; at k = 2 the corrected value is not expected to reach the criterion (the unshrunk (a−s) is 0.63 there, the corrected shrunk value is expected near that or a little above, not 0.70 with lower end 0.60); women are not scorable at k = 2 or 3. Rule 3 outcome and the lead decision stand: (a3−s) passes in M at k = 3 and the map stays pitch × resonance.
- **Code fix** (`bench/map_dimensions_2.py`, `t1_pair`): A and B go through the same linear map (B shrunk with the same k). Test `test_shrunk_space_reliability_matches_analytic_value_and_grows_with_k` compares a shrunk space with the analytic R and fails on the old code.
- The registration's "R_k … the same quantity as round 1's R" holds only for unshrunk spaces; for a shrunk space R_k is the reliability of the shrunk coordinates, with A and B in the same map.

Also fixed for any future use (no effect on the scored run): the scored-once guard looked for a "## Confirm" heading that this document does not have, so it could never fire. It now refuses when the line "Confirm runs (scored once):" is present (above, with run 50913511932), and the workflow refuses that case and any re-run attempt (`run_attempt` > 1), which the earlier prior-run check excluded for the run's own id. Tests: `test_confirm_guards`, `test_confirm_marker_is_in_the_real_results_document_and_workflow_guards_reruns`.

## Note (2026-12-23): the public Common Voice table changed after this study

The table read here, `data/cues/commonvoice.speakers.v3.public.jsonl` with sha256 f1fb60b6…, is the one at commit 0f19a83. On 2026-12-23 its speaker ids were replaced, its accents removed and its lines reordered (`data/cues/README.md`); no measurement changed. The workflow now restores the original ids and line order on the runner, which gives the script the same reference rows. The results above stand; nothing was scored again.

Since 2026-12-24 that table is kept privately (`data/private_files.json`); the workflow fetches it from there.
