# Pre-registration: the map as the core model's cue space

Registered 2026-12-21, before anything was run. No session value of any new map coordinate, and no neighbour or embedding comparison of this study, existed when this was written. Template: `docs/research/prereg-voice-quality-comparison.md` (same data, same split practice, same ICC criterion). Plan: section 3 "Map and reference voices", M4b, M1b "Comparison with other voices".

Owner (2026-12-21): "Why don't we show any info outside of pitch/resonance on the map? This limits how useful this feature is, and it's currently one of our most useful ones, since nearby voices don't actually sound the same." And: "I want the map to be able to show how close voices are to yours with all the gender info we can get. We have a system that gives a measured gender based on all these inputs, the map should essentially be a reflection of that as physical distance."

Question: can the space of the shipped core model (`bench/m3/m3_model.json`: F0 median, F0 upper range, F0 variability, ln s, normalised F2, ln /s/ peak, vowel dispersion) be used to place a user among the reference voices, so that distance on the map is distance in that space? Is a person's position stable across sessions and devices, are reference corpora placed apart for corpus reasons, what happens with missing cues, and do neighbours in that space sound more alike than pitch × resonance neighbours? Secondary: other speaker-level measures outside the model.

Out of scope: weight and breathiness (H1\*-H2\*, H2\*-H4\*, H1\*-A3\*, CPPS) are owned by a separate study on cross-device compensation. They appear here only as held-out descriptors of neighbour similarity, never as map coordinates. Perception rules hold: the map shows position and distance only; no percentage, verdict or gender word is derived from anything here.

## Spaces (fixed now)

All in the model's standardised units, z = (cue - centre) / scale (`standardisation` of `m3_model.json`). Σ_F, Σ_M, μ_F, μ_M are the model's class covariances and means; δ_c are the frozen corpus offsets (`bench/m3/frozen_params.json`, `fit.delta`, non-zero on F0 SD, ln /s/ peak and dispersion only); τ² the new-device variance (`new_device_extra_var`).
- **Pooled within-gender covariance** Σ_w = (Σ_F + Σ_M) / 2; whitening W = Σ_w^(-1/2) (symmetric root).
- **Corpus handling (as the model does):** a reference speaker of a known corpus c is placed at z - δ_c. A user, and every Common Voice session in the stability test, is a new device: offset 0.
- **Missing cues:** a missing cue (F0 cues under 2 s of voicing; the /s/ peak of band-limited speakers; any non-finite value) is filled by its conditional mean given the observed cues, mixed over the two classes by the model's posterior on the observed cues, each class with covariance Σ_c + diag(τ²); its conditional variance (law of total variance over the mixture) is the position uncertainty. At least 3 observed core cues (the model's `min_core_cues`), else no position.
- **(a) Model space, 7-D.** u = W z. Distance = Euclidean in u = Mahalanobis in Σ_w.
- **(a2) Model space with measurement shrinkage, 7-D.** A session position is shrunk toward its posterior-weighted class mean m: z* = m + Σ_w (Σ_w + Σ_e)^(-1) (z - m); u = W z*. Σ_e is the cross-session within-speaker covariance of z (session deviations from the speaker's session mean, pooled over speakers, divided by Σ(n_i - 1)), estimated on the explore speakers only and frozen by amendment before confirm. Reference speakers (long recordings) are not shrunk. On reference-only tests (a2) = (a).
- **(b) 2-D drawing of (a).** x = projection of u on the unit vector of W (μ_F - μ_M) (the pooled-covariance discriminant), positive toward the F mean. y is one of two candidates, chosen on explore (rule below): **y1** = first principal component of the part of u orthogonal to x, over the explore reference speakers (sign: positive loading on ln s); **y2** = the whitened ln s direction made orthogonal to x (resonance beyond the gender direction), unit length. Drawn distance = Euclidean in (x, y).
- **(c) Baseline: pitch × resonance.** (f0_med, ln_s) whitened by the 2 × 2 block of Σ_w (the current map's axes with model scaling).

## Data and split
- **Stability, corpus shift, missing cues:** the 19 dev session files of release `cv-sessions` (dsp build fd837ef, the VQ comparison's inputs, session_set=dev, names with a subset; never a `.locked.` file), Common Voice folds 0-3 only. Eligible speakers as in the VQ comparison: labelled F or M, sessions with status ok and complete; per speaker the up to 3 largest sessions (ties to the earlier); speakers with fewer than 2 sessions with a position drop out.
- **Reference voices:** dev-fold speakers of the v3 cue tables via `bench/m3/data.load_rows` (split files, exclusions, cue blanks; fold "test" and "excluded" never read): LibriSpeech and VCTK folds 0-4, Common Voice folds 0-3 (the public v3 table). Fold 4 of Common Voice and every locked list stay untouched.
- **Embeddings (similarity proxy):** the frozen ECAPA speaker embeddings of `bench/m3/EMBEDDINGS.md` (speechbrain/spkrec-ecapa-voxceleb at the pinned revision; LibriSpeech and VCTK from the public `emb-*` artifacts, Common Voice from private release `emb-v1`), joined by (corpus, speaker) to the allowed rows only.
- **Split:** within each sex (and, for reference voices, each corpus), order speakers by sha256("20261221:mapdims:<corpus>:<speaker>"); first 20% **explore**, rest **confirm**. Explore may be run repeatedly; confirm is scored once with code frozen by commit; a code failure is fixed on explore, the run repeated and the failure reported. Nothing is tuned after confirm.
- These Common Voice dev speakers were used by the pitch SDC work (median F0 and resonance SDC) and the VQ comparison (weight, CPPS); nothing of this study's coordinates, distances or neighbour sets was computed on them. The model itself was fitted on all dev folds, including these speakers' pooled speaker lines (threat below).
- Runs on GitHub Actions (`.github/workflows/map-dimensions.yml`); private inputs stay on the runner; only aggregates are published.

## Tests and statistics (F and M separately where marked)

**T1 Stability across sessions (Common Voice dev, within sex).**
- Per coordinate (each of the 7 standardised cues; x; y1; y2; the two coordinates of (c)): one-way ICC(1,1) for unbalanced groups, speaker bootstrap 2,000 draws, percentile 95% interval; SDC = 1.96 SD(d) of the two largest sessions, and SDC / between-speaker 10th-90th range; device-change split by native sample rate (as the VQ comparison).
- Per space ((a), (a2), (b) with the chosen y, (c)): **multivariate reliability** R = Σ_d σ²_between,d / Σ_d (σ²_between,d + σ²_within,d) over the space's coordinates (ANOVA components per coordinate, as the ICC), speaker-bootstrap interval; **displacement ratio** = median over speakers of the cross-session distance of the two largest sessions / median distance between first sessions of two different speakers of the same sex (all pairs). Under isotropic Gaussians the ratio is sqrt(1 - R), 0.55 at R = 0.70.
- **Neighbour stability** (descriptive): for each speaker, the 10 nearest reference voices (confirm-phase reference pool, LibriSpeech + VCTK, offsets removed) from each of the two largest sessions; share of the 10 in common, mean with speaker-bootstrap interval, per space.

**T2 Corpus shift.** Per coordinate and reference corpus (LibriSpeech, VCTK): Common Voice session means of the phase's speakers against the dev reference speakers, strata sex × tercile of median F0, shift = stratum-size-weighted difference of medians in Common Voice between-speaker SD units, bootstrap interval (as the VQ comparison). Reported twice: raw z, and with the model's offsets removed from both sides (Common Voice sessions at z - δ_commonvoice for this test only; references at z - δ_c). Also, descriptive, the length of the stratified mean shift vector in (a), in units of the root mean between-speaker variance per dimension.

**T3 Missing cues.** On confirm Common Voice sessions with an observed /s/ peak: blank it, fill it by the rule above. Report the coverage of the true value by the 95% conditional interval, the ratio of conditional SD to the class SD of that cue, and the median position displacement in (a) relative to the median cross-session displacement of T1. Same for the three F0 cues blanked together (a no-pitch session), descriptive. Count of sessions and reference speakers with a blank cue.

**T4 Similarity (reference voices, confirm phase, per corpus pool; LibriSpeech is primary).** Speakers with all 7 cues observed and an embedding. For each query speaker, its 10 nearest other speakers of the same corpus (both sexes) in each space; outcome = mean cosine similarity of the query's embedding to its neighbours'. Paired differences (a) - (c) and (b) - (c), mean over queries with a query-bootstrap 95% interval (2,000 draws). Scale: random neighbours (mean over all pairs) and the embedding's own 10 nearest (the ceiling); share of the gap closed = (sim - random) / (ceiling - random). Held-out descriptors (not in any space): creak share (`f0g_creak_frac`), syllable rate (`quality.n_vowel_intervals` / `quality.speech_s`), H1\*-H2\* and CPPS (vowels): mean absolute difference to the neighbours in pool-SD units, (a) against (c), with intervals. Descriptive: mean embedding cosine by decile of (a) distance (LibriSpeech), to say what a distance means.

**T5 Drawing faithfulness (confirm reference speakers, all three corpora pooled, offsets removed).** For (b) and (c) against (a): share of each speaker's 10 nearest in 2-D that are among its 10 nearest in (a) (neighbour overlap), Spearman correlation of pairwise distances (all pairs, or 200,000 random pairs if more), trustworthiness at k = 10.

**Secondary measures (outside the model).** Syllable rate (as above), creak share, ln /s/ centre of gravity (`s_cog_hz_median`, blanked like the /s/ peak), ln vowel hull area: T1 per-coordinate statistics and T2 raw shift. For any that passes T1 and T2, descriptive: T4 with the measure added to (a) as an eighth coordinate (scaled by its pooled within-sex SD among reference speakers). Pause pattern cannot be tested: Common Voice sessions are single prompts joined with 0.5 s artificial gaps.

## Criteria (fixed now)
- **Coordinate passes T1** (as the VQ comparison): in both sexes on confirm, ICC ≥ 0.70, interval lower end ≥ 0.60, SDC ≤ 0.70 × 10th-90th range; at least 60 speakers per sex with 2 positions, else not scorable; device-change ICC ≥ 0.50 if at least 60 device-change pairs, else "not tested".
- **Space passes T1:** in both sexes, R ≥ 0.70, its lower end ≥ 0.60, displacement ratio ≤ 0.55.
- **Reference corpus may supply map voices** for a space if, for every coordinate of the space, the offset-removed shift is |shift| ≤ 0.5 with interval within ±1.0 in both sexes (VQ rule).
- **Similarity:** the space "places like-sounding voices closer than pitch × resonance" if the (a) - (c) difference in LibriSpeech has a 95% interval above 0. The same for (b) - (c).
- **Drawing faithful:** neighbour overlap ≥ 0.5 and Spearman ≥ 0.8. Otherwise the drawing is a projection: nearest voices must come from the full space (list), not be read off the plot.
- **Missing cues handled honestly:** coverage of the 95% interval between 0.90 and 0.99.
- **Choice of y (explore only):** the candidate with the higher neighbour overlap with (a) (T5) on explore reference speakers; ties (within 0.01) go to y1. Frozen in the amendment.

## Decision rule
- The map may place a user among reference voices in a space that passes T1, using the reference corpora that pass T2; with (a) preferred over (a2) if both pass, (a2) over (c) if (a) fails. If neither model space passes, the map stays pitch × resonance (if (c) passes) and the model space is not shown as distance.
- A passing model space that also passes the similarity criterion is recommended for "voices similar to yours"; a passing space that does not is recommended only as "closest by the measured cues", not as "sounds like".
- A secondary measure may become a map coordinate or a "voices similar" factor only if it passes T1 and T2 and a later registration adds it to the model or the map.
- Each space and coordinate is judged on its own; nothing is chosen as best after confirm.

## Predictions (priors; amended from explore before confirm)
- Per-cue within-sex ICC: F0 median 0.75-0.92; F0 upper range 0.65-0.85; F0 variability 0.35-0.65; ln s 0.65-0.85; normalised F2 0.45-0.75; ln /s/ peak 0.40-0.75; vowel dispersion 0.15-0.50.
- (a) R 0.40-0.62 in both sexes: **fails**, because whitening by Σ_w gives F0 variability and dispersion as much weight as F0 median. (a2) R 0.60-0.80, may pass. (c) R 0.70-0.88, passes in M, F uncertain. x ICC 0.60-0.85; y1 and y2 0.30-0.65.
- Displacement ratio: (a) 0.65-0.80, (c) 0.35-0.55.
- Neighbour stability (10 of 10 in common): (c) 0.20-0.40, (a) 0.05-0.20, (a2) 0.10-0.30.
- T2: raw shift outside the rule for F0 variability and dispersion against VCTK; with offsets removed within the rule against LibriSpeech for all 7 cues in M; F0 upper range and variability of 60 s sessions differ from long speaker-level values by up to 0.5 SD.
- T3: coverage 0.90-0.97; filled /s/ peak moves the position by less than a third of the cross-session displacement.
- T4 (LibriSpeech): (a) - (c) positive with interval above 0, share of gap closed (a) 0.25-0.45, (c) 0.10-0.30. (b) - (c) between -0.01 and +0.02, interval may include 0.
- T5: (b) neighbour overlap 0.10-0.30, Spearman 0.55-0.80: not faithful. (c) overlap 0.05-0.20.
- Secondary: syllable rate ICC 0.45-0.75; creak share 0.30-0.60; /s/ centre of gravity 0.40-0.75; hull area 0.15-0.50. Most likely none passes in both sexes.
A missed prediction is reported as missed.

## Reported
Aggregates only (counts, ICC, R, ratios, shifts, overlaps, similarity differences, all with intervals), the frozen Σ_e and the choice of y, input sha256 sums and run ids. No speaker id, clip id, per-speaker value or embedding.

## Threats
- The model was fitted on all dev folds, so Σ_w and the class means saw the pooled speaker lines of these speakers and of the reference speakers; T1 is about sessions (not fitted), T4 uses embeddings (not fitted), but neither is fully independent of the fit.
- Sessions are not days and devices are unknown; sentences differ between sessions and 12 clips are pooled (the app reads one passage): within-speaker spread is larger than in the app. This is conservative for T1.
- 60 s sessions against long reference speaker lines: some cues (upper range, variability, dispersion) depend on the amount of speech; T2 shows that directly.
- ECAPA embeddings are a proxy for "sounds alike"; they are trained to separate speakers, also encode channel and accent, and encode pitch and formants partly. T4 is within-corpus to limit channel effects.
- The 2-D drawing is linear; a non-linear layout might draw neighbours better but would make axes meaningless.
- Only about 120 F speakers: F intervals are wide.

## Amendment 1 (2026-12-21, end of the explore phase, before confirm is scored)

Owner direction received after registration and before any scoring (2026-12-21, via the lead): the map should reflect the core model's cue space as physical distance; weight and breathiness alternatives are dropped from this study (owned elsewhere). The registration above already follows this; nothing of it is relaxed.

Explore runs (20% of speakers; workflow `map-dimensions.yml`, phase explore):
- run 50902500549 (code 2f8a90b): valid; inputs the 19 dev session files.
- run 50903470017 (code add66f7): **invalid, discarded.** New `sessions_dev_*_frames.jsonl` assets appeared in release `cv-sessions` (uploaded by another study between the runs), the download pattern matched them, and their lines overwrote session lines. Fixed in e1a1aa3: the script refuses any input that is not named `sessions_dev_<subset>_<k>of<n>.jsonl`, the workflow deletes other files, and confirm checks the 19 files' sha256 against the frozen list.
- run 50904491071 (code e1a1aa3): valid; the reference explore result. Point estimates equal run 50902500549's (bootstrap intervals differ in the second decimal because the random stream moved).
Counts on explore: 24 F and 79 M Common Voice speakers (2 sessions without a position; /s/ peak missing in 18 sessions, F0 in 6); reference voices LibriSpeech 374, VCTK 21, Common Voice 880; 1,275 with an embedding.

Explore result (aggregates; nothing of confirm was read): (a) R 0.50 F / 0.53 M, (a2) 0.60 / 0.61, (c) 0.80 / 0.77; x ICC 0.93 F / 0.80 M; F0 variability ICC 0.37 / 0.47 and dispersion 0.33 / 0.35 are the least stable cues. Embedding neighbours (LibriSpeech): (a) - (c) +0.014 [0.009, 0.019], (b) - (c) -0.009 [-0.014, -0.004]. Drawing: 10-NN overlap with (a) 0.09 for (b) and (c). Missing /s/ peak: coverage 0.94.

Changes:
1. **Frozen** (`bench/map_dimensions_frozen.json`): Σ_e of explore; y = **y1** (overlap 0.092 against 0.100 for y2, within the 0.01 tie margin, so y1 by the rule); the y1 direction; the sha256 of the 19 session files.
2. **New candidate (a3), explore-derived and labelled so:** the model space without F0 variability and dispersion (5-D: F0 median, upper range, ln s, normalised F2, ln /s/ peak), Mahalanobis in the 5 × 5 block of Σ_w, same missing-cue filling. Reason: the two dropped cues have the lowest cross-session ICC on explore. It is judged by the same T1 criterion and reported in T4 ((a3) - (c)) and neighbour stability. Explore: R 0.66 F / 0.59 M; (a3) - (c) +0.015 [0.011, 0.020] in LibriSpeech. Decision rule order: (a), then (a2), then (a3), then (c).
3. **T2 for a space:** the reference-corpus rule for a space is applied to the cues it uses (offsets removed); the shift-vector length in (a) stays descriptive.
4. **Final predictions for confirm** (replace the priors for scoring):
   - T1: (a), (a2) and (a3) fail (R 0.45-0.68 in each sex); (b) fails in M (R 0.50-0.72); (c) passes in M (R 0.70-0.85) and F is uncertain (0.65-0.85).
   - x passes the coordinate criterion in both sexes (ICC 0.72-0.92; SDC/range under 0.60); device-change pairs fewer than 60, so "not tested". F0 median passes in both sexes; ln s passes in at most one sex; the other five cues, y1 and y2 fail.
   - T2 (offsets removed): x within the rule against LibriSpeech and VCTK in both sexes; F0 variability outside against both; at least one model cue outside against VCTK, so the full model space fails the corpus rule for VCTK; against LibriSpeech, F upper range, F2 and /s/ peak are near the limit (outcome uncertain).
   - T3: coverage of the filled /s/ peak 0.92-0.96; displacement 0.2-0.4 of the cross-session displacement.
   - T4 (LibriSpeech): (a) - (c) between +0.008 and +0.020 with interval above 0; (a3) - (c) above 0; (b) - (c) negative (interval below 0). Common Voice pool the same directions. VCTK (about 85 speakers): wide, direction as LibriSpeech.
   - T5: 10-NN overlap 0.06-0.14 for (b) and (c), Spearman 0.75-0.85: both "projection".
   - Neighbour stability: (b) 0.32-0.45, (a2) 0.30-0.42, (a) 0.22-0.34, (c) 0.25-0.38.
   - Secondary: none passes T1 in both sexes (syllable rate 0.60-0.75, /s/ centre of gravity 0.60-0.75, creak share and hull area under 0.55); syllable rate and hull area fail T2.
Nothing else in the registration changes.
