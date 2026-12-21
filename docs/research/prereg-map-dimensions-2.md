# Pre-registration: the model's cue space as the map, round 2 (position from several sessions)

Registered 2026-12-21, before any statistic of this round was computed. Round 1: `docs/research/prereg-map-dimensions.md` (+ Amendment 1) and `docs/research/map-dimensions-results.md` (+ erratum). Code: `bench/map_dimensions_2.py` (synthetic tests `bench/test_map_dimensions_2.py`, run in CI), workflow `.github/workflows/map-dimensions-2.yml`.

Owner (2026-12-21): the map should reflect the perception model's view of a voice as physical distance. Round 1 found that one 12-clip session places a person too unreliably in the model's cue space (multivariate reliability R 0.52-0.65 by space), although its neighbours sound more alike than pitch × resonance neighbours (ECAPA +0.020 to +0.025), and that the model's gender direction x alone is stable (ICC 0.87 F, 0.81 M). Users make repeated check-ins, so a position can be the mean of the last 2 or 3 sessions. Spearman-Brown predicts (a3) about 0.76 at 2 sessions and 0.82 at 3; that is derived, not tested.

**Question:** is a position averaged over k = 2 or 3 sessions reliable enough (round 1's criterion) in the model space, and which space would the map use, from how many sessions? This is the same question as round 1 with a new estimator (a mean of k sessions), on the same speakers.

## What is fixed from round 1 (nothing is refitted)

- Model `bench/m3/m3_model.json`, corpus offsets `bench/m3/frozen_params.json`, Σ_e, the y1 direction and the sha256 of the 19 dev session files from `bench/map_dimensions_frozen.json` (round 1 Amendment 1). Whitening, x, y2 and the missing-cue rule as round 1.
- **How Σ_e was estimated (round 1, stated here because round 1 did not):** on the round-1 explore Common Voice speakers only (24 F, 79 M), every session with status ok, complete (12 clips) and all 7 cues observed (raw z, no filling); deviations from the speaker's mean of those sessions; speakers with at least 2 such sessions; the sum of outer products divided by Σ(n_i − 1), both sexes pooled.
- **Reference voices** (long recordings of a known corpus) are placed at z − δ_c, and a missing cue is filled with each class covariance **Σ_c alone (τ² = 0)**, not Σ_c + diag(τ²): τ² is the model's extra variance of a *new* device, and a reference corpus is a known one with a fitted offset. Round 1's code did the same, but round 1's text said Σ_c + diag(τ²) for every line; this registration states the choice explicitly. Common Voice sessions (a user: new device, offset 0) are filled with Σ_c + diag(τ²), as round 1.

## Spaces (fixed now)

Round 1's spaces: **(a)** 7-D, **(a2)** 7-D shrunk, **(a3)** 5-D (no F0 variability, no dispersion), **(c)** pitch × resonance, the drawings **(x, y1)** and **(x, y2)**, and **x** alone.

**The /s/ peak and the corpus shift (decided now).** Round 1's corpus-shift test (offsets removed) failed for the /s/ peak against both reference corpora, with opposite signs in the two sexes (against LibriSpeech F −0.63 [−0.84, −0.42], M +0.26 [0.09, 0.42]; against VCTK F −0.56, M +0.17). The model's corpus term is one offset per corpus for both sexes and was already applied in that test, so applying it does not remove the shift. The /s/ peak is therefore **dropped** from the candidate map spaces: it is blanked before the missing-cue filling (so it does not steer the filling of other cues or P(F) either), and the distance is Mahalanobis in the matching block of Σ_w:
- **(a−s)** 6-D: F0 median, F0 upper range, F0 variability, ln s, normalised F2, vowel dispersion.
- **(a2−s)** (a−s) with measurement shrinkage (below).
- **(a3−s)** 4-D: F0 median, F0 upper range, ln s, normalised F2.

(a), (a2), (a3) are still reported for T1 so that the averaging effect can be compared with round 1, but they cannot supply map voices (the corpus rule fails through the /s/ peak).

**Position from k sessions:** the mean of the sessions' completed z (missing cues filled per session), P(F) averaged; then the space's transform. Linear spaces: equal to the mean of the session positions. **Shrinkage with k sessions** ((a2), (a2−s)): z* = m + Σ_w (Σ_w + Σ_e / k)^(−1) (z̄ − m), m the P(F)-weighted class mean (the matching blocks for (a2−s)); the measurement error of a mean of k sessions is Σ_e / k. References are not shrunk (as round 1).

**x and y2:** x is the 7-D pooled-covariance discriminant (round 1; it uses the /s/ peak but met the corpus rule in round 1). y2 is the whitened ln s direction orthogonal to x. (x, y1) is reported, but y1 already failed round 1's corpus rule (y1 against VCTK F 1.49), so it cannot be the drawing.

## Data (counts known before this registration; no statistic)

- The 19 dev session files of round 1 (release `cv-sessions`, dsp fd837ef, sha256 frozen in round 1 and checked by the script in every phase); Common Voice folds 0-3, labelled F or M; never a `.locked.` file or any other output of the release (the script refuses any other name, and the workflow downloads the 19 files by their frozen names: the cv-sessions `_frames` issue of round 1 cannot recur).
- **Usable session:** status ok, complete (12 clips), a model position with and without the /s/ peak (at least 3 core cues), F0 tracked (2 s rule) and ln s finite. The same sessions serve every space.
- **Counts** (counts runs 50909716307, 50910379099, 50911291771; counts only):

| speakers with at least n usable sessions | n = 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| F, all (round-1 explore + confirm) | 120 | 43 | 19 | 15 | 9 |
| M, all | 388 | 148 | 77 | 48 | 37 |
| F, round-1 confirm only | 96 | 38 | 15 | 11 | 6 |
| M, round-1 confirm only | 310 | 117 | 59 | 38 | 28 |

  Most speakers have only 2 or 3 sessions of 12 clips. A design with two disjoint sets of k sessions each needs 2k sessions: at k = 2 only 19 F and 77 M speakers, at k = 3 only 9 F and 37 M. That is not enough. The primary design is therefore **k sessions against one later session** (needs k + 1).
- **Speakers scored:** every eligible speaker, round-1 explore and confirm together, because nothing of this round is fitted on Common Voice sessions. Exception: the shrunk spaces (a2), (a2−s) use Σ_e, which was estimated on the round-1 explore speakers' sessions, so they are scored on round-1 confirm speakers only.
- **Overlap with round 1, stated plainly:** these are the same speakers and sessions as round 1; their single-session results are known (round 1 confirm and explore). No speaker exists that was not used in round 1: the session pass listed every eligible dev speaker (`cv-session-lists.yml`), and a confirm split unused in round 1 would be the 24 F / 79 M explore speakers, of whom 5 F and 31 M have 3 usable sessions. What is new is the estimator (a k-session mean) and its statistics, which nobody has computed. The threat is that round 1's single-session results suggested this question; the averaging rule is the natural one and is fixed here, before scoring.
- **Reference voices:** the round-1 confirm reference pool (`bench/m3/data.load_rows`, dev folds; LibriSpeech and VCTK folds 0-4, Common Voice folds 0-3; the round-1 hash split), for neighbour stability and T4 (the same pool as round 1's T4, reused). T2's reference side: **all** dev reference speakers of LibriSpeech and VCTK (both round-1 phases), as round 1's code did.
- **Embeddings** (ECAPA, `bench/m3/EMBEDDINGS.md`): Common Voice from private release `emb-v1`, LibriSpeech and VCTK from the public `emb-*` artifacts. The counts run 50911291771 recorded the artifact ids (92) and the sha256 of all 150 embedding files; Amendment 1 freezes them in `bench/map_dimensions_2_frozen.json`. Confirm downloads exactly those artifact ids and refuses any file set whose hashes differ.
- Runs on GitHub Actions; private inputs stay on the runner; aggregates only. No real-data rehearsal: the code is checked on synthetic data (`bench/test_map_dimensions_2.py`, in CI).

## Tests

**T1 (primary) Reliability of a k-session mean, k = 1, 2, 3, within sex.** Per speaker with at least k + 1 usable sessions: the last k + 1 in session (time) order; A = the mean of the first k, B = the last one. Over speakers,
R_k = Σ_d cov_d(A, B) / Σ_d var_d(A)
(sample covariance and variance across speakers, per coordinate d of the space, summed). With independent session errors, cov(A, B) is the between-speaker variance and var(A) is between + within / k, so R_k is the share of a k-mean's spread that is the person: the same quantity as round 1's R, for a mean of k sessions, measured against a disjoint session rather than derived. Speaker bootstrap, 2,000 draws, percentile 95% interval. For x alone, the same with one coordinate.
- Descriptive: on the speakers with at least 4 usable sessions, R_1, R_2, R_3 on the same speakers (B = the 4th of the last 4) next to the Spearman-Brown prediction from R_1.

**T1b (secondary, descriptive) Two disjoint sets of k sessions each** (the last 2k: A = the earlier k, B = the later k): R by round 1's ANOVA formula, displacement ratio. Small samples (counts above); no verdict.

**Neighbour stability (descriptive):** share of the 10 nearest reference voices (round-1 confirm LibriSpeech + VCTK) in common between A and B of T1b, per space and k, with a speaker-bootstrap interval.

**T2 Corpus shift of the drawing coordinates.** x, y1, y2: Common Voice speakers' mean over their usable sessions against all dev reference speakers of LibriSpeech and VCTK, strata sex × F0 tercile, round 1's method and rule (|shift| ≤ 0.5 Common Voice between-speaker SD, interval within ±1.0, both sexes), raw and offsets removed; the rule is applied to the offsets-removed variant. The Common Voice between-speaker SD is the one-way ANOVA between SD over the speakers' usable sessions. The model cues' corpus verdicts are round 1's (T2, offsets removed): F0 median, upper range, ln s, F2, dispersion meet the rule against both corpora; F0 variability fails against VCTK; the /s/ peak fails against both.

**T4 Similarity on reference voices** (k does not apply; round-1 confirm pool, per corpus; LibriSpeech primary). As round 1: 10 nearest other speakers of the same corpus (both sexes), mean ECAPA cosine; paired difference space − (c) with a query-bootstrap interval, for (a), (a3), (a−s), (a3−s), (x, y1), (x, y2). Held-out descriptors (creak share, syllable rate, H1\*-H2\*, CPPS) for (a−s) and (a3−s) against (c).

**Channel control (new).** The model space contains channel-sensitive cues (the /s/ peak, F2), and ECAPA, H1\*-H2\* and CPPS carry channel, so a higher similarity could come from shared recording conditions.
1. **Within recording condition:** the same T4 difference, but each query's 10 neighbours are taken only among voices of its own recording-condition stratum: LibriSpeech subset family (clean / other) × native-rate class (≥ 44.1 kHz or lower) × SNR tercile of the pool (`quality.snr_db`). VCTK (one studio) is a within-condition pool by itself.
2. **Channel descriptors as held-out measures:** mean |difference| to the 10 neighbours, in pool SD units, of SNR, hum level (`dsp.hum.level_db`) and log2 native rate, (a−s) and (a3−s) against (c). If the model space's neighbours are closer on these, part of its similarity advantage is channel.

**T4u (descriptive) Neighbours of a user placed from k sessions.** Common Voice speakers with an embedding and at least k + 1 usable sessions, placed from their last k sessions (A of T1); their 10 nearest round-1 confirm Common Voice reference voices (the speaker itself excluded); mean ECAPA cosine, (a−s), (a2−s), (a3−s), (x, y2) minus (c), per k, with intervals.

**T5 (descriptive) Drawing faithfulness:** 10-NN overlap and Spearman of distances of (x, y1), (x, y2) and (c) against (a−s) and (a3−s), round-1 confirm reference voices, all corpora.

## Criteria (fixed now)

- **A space passes T1 at k** if, in both sexes, R_k ≥ 0.70 and its interval's lower end ≥ 0.60, with at least 60 speakers per sex (round 1's minimum); with fewer it is **not scorable** in that sex and does not pass. Round 1's displacement criterion (≤ 0.55) needs two k-means per speaker and is not applied (T1b reports it descriptively). By the counts, F is not scorable at k = 2 or 3 (43 and 19 speakers), and M is scorable at k = 2 (148; shrunk spaces 117) and k = 3 (77; shrunk spaces 59, not scorable). This is stated before scoring.
- **Corpus rule** for a space: every cue it uses (round 1's per-cue verdicts, offsets removed) or every drawing coordinate (T2 here) meets the rule for that reference corpus in both sexes. Hence (a3−s) may use LibriSpeech and VCTK voices, (a−s) and (a2−s) LibriSpeech only (F0 variability fails against VCTK); (x, y2) as T2 finds.
- **Similarity ("sounds like"):** space − (c) in LibriSpeech with its 95% interval above 0, **and** the within-condition difference (channel control 1) in LibriSpeech with its interval above 0. If only the first holds, the advantage is not separated from channel.

## Decision rule

1. Candidates for the map, in order of preference: (a−s), (a2−s), (a3−s). k* = the smallest k at which any candidate passes T1; the space = the first candidate in order that passes at k*.
2. If one passes: the map may use it once a user has k* sessions (pitch × resonance before that), with the reference corpora that meet its corpus rule. With the similarity criterion met, it may be described as "voices similar to yours"; otherwise only as "closest by the measured cues".
3. **If a candidate passes in M and F is not scorable** at that k: no recommendation to ship. The result is reported as "passes in M; F untested", and the next step is data (at least 60 F speakers with k + 1 usable sessions), not a change to the map.
4. The drawing (x, y2) may be the 2-D plot of a passing space only if (x, y2) itself passes T1 at k* and its coordinates meet the corpus rule; nearest voices still come from the full space as a list (round 1's T5 rule: no 2-D drawing keeps the full-space neighbours).
5. Otherwise the map stays pitch × resonance (round 1).
6. Each space and k is judged on its own; nothing is chosen as best after scoring.

## Predictions

From round 1's single-session R and Spearman-Brown, lowered by up to 0.05 for differences between the speakers with 3+ sessions and the rest:
- k = 1 (this design, speakers with 2+ sessions): close to round 1 (R within ±0.05 of round 1's per space).
- k = 2, M (148; shrunk 117): (a) 0.60-0.72, (a2) 0.62-0.76, (a3) 0.68-0.80, (a−s) 0.57-0.71, (a2−s) 0.60-0.75, (a3−s) 0.67-0.80, (x, y1) 0.60-0.78, (x, y2) 0.68-0.84, (c) 0.80-0.91, x 0.84-0.93. Passes in M: (a3−s), (c), x likely; (a3), (a2), (x, y2) borderline; (a−s), (a) fail.
- k = 3, M (77): (a) 0.68-0.80, (a3) 0.74-0.86, (a−s) 0.66-0.78, (a3−s) 0.74-0.86, (c) 0.85-0.94, x 0.88-0.95. (a3−s) and (a−s) pass in M (a−s borderline on the lower end).
- F at k = 2 and 3: not scorable; point estimates in the same ranges as M ± 0.05, intervals wide.
- **Decision predicted:** no candidate passes in both sexes; (a3−s) passes in M at k = 2 with F not scorable, so rule 3 applies: no change to the map, a data step for F.
- Same-speaker table: observed R_2, R_3 within 0.05 of Spearman-Brown from R_1, slightly below.
- T2: y2 meets the rule against LibriSpeech; against VCTK uncertain (ln s against VCTK in F was 0.37 in round 1).
- T4 (LibriSpeech): (a−s) − (c) +0.015 to +0.025 and (a3−s) − (c) +0.010 to +0.022, both intervals above 0; (x, y2) − (c) between −0.012 and +0.005. Within condition: the differences shrink by 0-40% and stay above 0 in LibriSpeech; VCTK about 0 as in round 1. Channel descriptors: model-space neighbours slightly closer on SNR than (c) neighbours (difference −0.02 to −0.10 SD).
- T4u: (a−s) − (c) +0.005 to +0.020 at every k.
- Neighbour stability (T1b, M): k = 2 (a3−s) 0.20-0.35, (c) 0.12-0.25.
A missed prediction is reported as missed.

## Scored once

Confirm runs once (`map-dimensions-2.yml`, phase confirm). Guards: the workflow refuses if any earlier confirm run of this workflow succeeded or is in progress, or if a `map-dimensions-2-confirm` artifact exists; the script refuses without Amendment 1 and the frozen file, if the embedding hashes differ from the frozen ones, if the session files differ from round 1's, or if `docs/research/map-dimensions-2-results.md` already holds a confirm section. A run that fails on a code error is reported; it is fixed on synthetic tests and rerun.

Erratum 2026-12-21 (after confirm; registration text above unchanged): the script's guard looked for a confirm section heading the results document never had, so it could not fire. The script now refuses if the results document records a confirm run ("Confirm runs (scored once):"), and the workflow refuses re-run attempts. See the erratum in `map-dimensions-2-results.md`.

## Reported

Aggregates only (counts, R with intervals, shifts, similarity differences, overlaps), input sha256 sums and run ids. No speaker id, clip id, per-speaker value or embedding.

## Threats

- Same speakers as round 1; their single-session results were seen (above).
- Few speakers have 3+ sessions; they may differ from the others (more committed contributors, more devices). R_k is measured on them only.
- B is the last session and A the ones before: a voice that drifts over time lowers R_k (conservative). Sessions are not days; devices unknown.
- R_k assumes session errors are independent across sessions; sessions of one speaker on one device share device effects, which would inflate cov(A, B) and R_k. The device-change split was "not tested" in round 1 (too few pairs) and is not repeated.
- The model was fitted on all dev folds, including these speakers' pooled speaker lines (round 1 threat).
- The channel control uses coarse descriptors (subset family, native rate, SNR); it cannot remove channel effects they do not capture.

## Amendment 1 (2026-12-21, before confirm; no statistic of this round has been computed)

- **Frozen** (`bench/map_dimensions_2_frozen.json`): the 92 public embedding artifact ids and the sha256 of all 150 embedding files (92 LibriSpeech and VCTK files, 58 Common Voice files of release `emb-v1`) as recorded by counts run 50911291771. Confirm downloads those artifact ids and the `emb-v1` files and refuses if any hash differs.
- The registration (commit a07bd13) was committed before this amendment and before any confirm run. The registered code is `bench/map_dimensions_2.py` as of a07bd13 (synthetic tests pass). Nothing else changes.
