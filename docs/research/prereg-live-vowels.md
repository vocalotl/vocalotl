# Pre-registration: live vowel labels for live resonance (2026-12-21)

Written and committed before any scoring (no model has been trained yet). Owner decision 2026-12-21: live vowel labels are the route to live resonance; fund that work. Why: the check-in's resonance (`fuse`) compares each vowel token with that vowel's norm and template, and knows the vowel from passage alignment. Live practice is free speech with no known text, so it needs a causal frame-level vowel labeller. Earlier designs without vowel identity failed (`live-resonance-results.md`: running speech L1/L2; `held-iy-results.md`: held /i/). No UI in this work.

## Design

**Labeller** (`crates/align`: `train/train_live.py`, `src/livevowel.rs`, model format CNN3 in `src/cnn.rs`).
- Same front end as the aligner: 40 log-mel bands, 25 ms window, 10 ms hop (`features.rs`). Normalisation is causal instead of whole-recording (`CausalNorm`, mirrored in `train/feats.py`): clamp at a decaying peak (2 dB/s) minus 80 dB; band means over loud frames (within 30 dB of a decaying level peak), a running mean over the first 10 s of loud frames and then an exponential mean with a 10 s time constant. Constant memory.
- Network: the aligner's dilated residual CNN with limited look-ahead. Input convolution k = 3 (look-ahead 1 frame), residual layers with dilation 1, 2, 4 centred (look-ahead 7 frames), and 8, 16, 32 causal (taps t − 2d, t − d, t). Width 160, int8 weights, 40 phone classes (sil + 39 ARPAbet, as the aligner). Look-ahead 8 frames = **92.5 ms** of audio after the frame centre (≤ 100 ms). Past context 1.2 s. Size about 0.50 MB (`livevowel.bin`; the aligner's `align.bin` is 1.06 MB).
- Classes used live (`livevowel::label`): the ten monophthongs of the resonance models (AA AE AH AO EH ER IH IY UH UW) and "other" (consonants, diphthongs, silence, noise). A frame is labelled vowel V when the arg-max of the 40 posteriors is V and its posterior is ≥ θ (θ ∈ {0, 0.5, 0.7}, chosen on stage-B explore, below).
- Training (`train-livevowel.yml`, GitHub Actions, CPU only, 150 minutes, seed 0, one run): LibriSpeech train-clean-100 with our MFA labels (release `mfa-labels-v1`, CC BY 4.0) minus the 40 stage-A speakers; the aligner's augmentation (EQ and band limits, rooms, noise 0–30 dB, gain, clipping, speed 0.85–1.2, pre-rendered codecs); 8 s crops normalised causally from the crop start; with probability 0.3 a 0.3–1.5 s stretch of the crop is replaced by silence before augmentation, so added noise appears alone (labelled other). train-clean-100 speakers are in no list under `bench/` and not in `data/splits/m3_speakers.json` (`bench/livevowel/pick.py` checks).

**Live resonance candidate LV** (`crates/dsp/src/live.rs`, `Kind::Labelled`; `crates/pipeline/src/bin/livevowel.rs`).
- Chunks: frames voiced by the F0 tracker and within 25 dB of the loudest frame of the last 3 s (as M4c), whose labeller label is a vowel; runs of one vowel split into pieces of at most 0.15 s, pieces under 0.05 s dropped. A chunk enters the estimator 92.5 ms after it ends (the labeller's look-ahead; longer than the F0 tracker's 45 ms).
- Reading over the chunks of the last *W* s: ½ `m0avg` (each chunk a token of its vowel, against that vowel's frozen norm) + ½ HSTW (each chunk's frames against its vowel's frozen template), i.e. M4c's L3 with every vowel. At least 20 frames and 3 chunks. Frozen saved-take fuse models (`data/m3b/models_real_dev.json`); nothing is fitted except one calibration constant per θ and window.
- Windows *W* = 3, 6 and 10 s; readings every 0.1 s.
- **OR (oracle, not decisional):** the same estimator with labels from the forced alignment of the same audio against its text. It shows how much of any failure is the labeller and how much the window.

## Speakers (`bench/livevowel/pick.py` → `bench/livevowel/speakers.json`)

Every id in any JSON under `bench/` (all locked lists under `bench/real/`, the M3b fit, M4c live, held-vowel and live-tracking lists) is excluded.
- **Stage A:** 40 train-clean-100 speakers held out from training, per sex ordered by sha256("20261221:livevowel:A:<speaker>"): 10 + 10 **explore**, 10 + 10 **confirm**.
- **Stage B:** LibriSpeech train-clean-360, M3 dev folds 0–4, not touched or disputed, per sex ordered by sha256("20261221:livevowel:B:<speaker>"): 10 + 10 **explore**, 30 + 30 **confirm** (none of the 80 M4c speakers).

### Amendment 1 (2026-12-21, before any stage-B run; only the training and stage-A explore run had started)

The sentence "Every id in any JSON under `bench/` … is excluded" was false for one list. `pick.py` ran on a clone made before `bench/livevq/speakers.json` (live weight and breathiness pre-registration, commit 409e417, 20:37) reached main, so **45 of the 80 stage-B speakers are also in that list: 9 explore and 36 confirm.** No other list under `bench/` overlaps (checked against main at this amendment).

Kept as registered, because:
- Re-picking under the same rule leaves only 50 fresh speakers in the pool (12 F + 18 M for confirm instead of 30 + 30): `bench/vq_multiday/speakers.json` (06:47) now takes 538 of the 758 eligible speakers. Halving the confirm set costs more than the overlap.
- The overlap cannot bias stage B. Both studies use these speakers as development data; neither fits a model on them. Here only the calibration constants and θ are set, on this study's own explore speakers; the labeller is trained on train-clean-100 only and the resonance models are frozen. The live weight and breathiness study measures other quantities. No result of that study is read before this study's confirm scoring.
- The registered list is `bench/livevowel/speakers.json` as committed in 9df2066. `pick.py` reproduces it only against the `bench/` files of that commit; run today it would also exclude the live weight and breathiness speakers.

Stage A is unaffected (its speakers are train-clean-100, in no list).

## Stage A: frame vowel labels (`crates/align/train/stage_a.py`)

Per stage-A speaker: utterances (sha256 order) until 90 s, joined with 1 s pauses, under three conditions with kinds no training step saw (`evalsets.conditions('test')`): **clean**, **noise** (DEMAND at 10 dB SNR), **phone** (EQ, unseen room, DEMAND 10–25 dB, unseen codec). Reference: our MFA labels at each frame centre (pauses inside utterances count as other; the inserted 1 s pauses are scored only for false vowels). The labeller runs in 100 ms blocks exactly as live. Reference model, not decisional: the offline aligner CNN (0.33 s look-ahead, whole-recording normalisation) on the same streams.

Quantities per condition (at the chosen θ where a label is used): 11-class frame accuracy; recall and precision per vowel; **kept precision** (frames labelled vowel V whose reference is V); kept frames that are not one of the ten vowels; kept frames confused front ↔ back (IY IH EH AE against UW UH AO AA); share of reference vowel frames labelled correctly; **pause false vowels** (frames inside the inserted pauses labelled a vowel; in the noise conditions this is noise alone).

**Gate (confirm, all must hold):** A1 kept precision ≥ 0.70 (clean) and ≥ 0.60 (phone); A2 pause false vowels ≤ 0.02 in noise and in phone.

## Stage B: live per-vowel resonance against the saved take

Data and protocol as M4c (`prereg-live-resonance.md`), unchanged: per speaker one chapter, 12 utterances; take A = first 4, take B = other 8 (the live session, joined with 0.3 s of silence, free speech for the estimator: it never sees the text); WORLD copies of B's first 4 utterances (envelope × 0.90, 0.95, 1.05, 1.10; F0 × 0.70, × 1.40). Reference R = saved-take fuse of take B. Run: `live-vowels.yml` (`set=explore`, then `set=confirm`), scorer `bench/livevowel/score.py`, which uses M4c's `bench/live/score.py` quantities unchanged.

**Explore (20 speakers):** calibration constant per θ and window = median over explore speakers of (mean live − R), subtracted on confirm; θ = the value whose LV windows pass the most criteria 1–8 in total over 3, 6 and 10 s (ties: narrower mean limits of agreement; then lower θ). Nothing else is set on explore. Stage-A explore is looked at only (a code bug found there may be fixed and the run repeated, and reported).

**Criteria (confirm, 60 speakers; each must hold; ln units, 0.0733 = 7.6 %)** — M4c's nine, criterion 9 adapted to the labeller:

| # | Quantity | Pass |
|---|---|---|
| 1 | Bias: mean over speakers of (mean live − R) | \|bias\| ≤ 0.02 |
| 2 | Sex difference of that bias (F − M) | ≤ 0.03 in size |
| 3 | Within-sex correlation of mean live with R | r ≥ 0.80 |
| 4 | Limits of agreement of single readings (speakers equally weighted) | both inside ± 0.0733 |
| 5 | Repeatability: SD of non-overlapping readings within a speaker (≥ 3), median | ≤ 0.03 |
| 6 | Coverage: updates with a reading / updates whose window holds ≥ *W*/3 s of voiced frames | ≥ 0.90 |
| 7 | Warp slope (copy − original on ln α, through 0) | 0.80–1.20 and ≥ fuse slope − 0.10 |
| 8 | F0 copies × 0.70, × 1.40: mean (live response − fuse response) | each ≤ 0.03 in size |
| 9 | Cost: estimator p95 native update ≤ 15 ms; labeller p95 per 100 ms block in WebAssembly, headless Chromium at 4× CPU throttle ≤ 10 ms (`crates/align/web/bench_livevowel.mjs`, 3 runs, 60 s of the app's test fixture); latency 150 + 92.5 + 3 × estimator p95 + labeller p95 | latency ≤ 300 ms |

Criterion 9 changes from M4c: the latency bound is 300 ms instead of 250 ms because the owner allowed up to 100 ms of labeller look-ahead (M4c's estimators waited 45 ms); the labeller's own budget is the owner's (≤ 10 ms per 100 ms at 4× throttle). Bias intervals (speaker bootstrap) are reported; decisions use point values. A quantity that cannot be computed fails.

## Decision

- **Pass:** stage-A gate holds and LV at the chosen θ passes all nine at 3, 6 or 10 s. The shortest passing window is the one to use. Then the model and a worker-side API (`app/src/lib/livevowel.ts`, no UI) are committed with tests, and a mockup round follows before any screen.
- **Fail:** otherwise. Live practice stays without live resonance. The results say which criteria failed for LV and OR.

## Predictions (before training)

| | Expected |
|---|---|
| Stage A, clean | 11-class accuracy 0.85–0.92; kept precision (θ = 0.5) 0.70–0.85; front ↔ back 1–4 % of kept frames; offline aligner 2–6 points more accurate |
| Stage A, phone | 11-class accuracy 0.78–0.88; kept precision 0.60–0.78 |
| Stage A, pauses | false vowels 0.2–2 % in noise and phone |
| Labeller cost | 4–9 ms p95 per 100 ms at 4× throttle |
| OR (oracle) | 6 s: r 0.80–0.92, limits ± 6–10 %, repeat SD 0.02–0.035, coverage 0.85–0.98, warp 0.85–1.0; 10 s better; 3 s fails coverage or limits |
| LV | worse than OR: 6 s limits ± 8–13 %, 10 s ± 7–11 %; r 0.70–0.88; warp slope 0.70–0.95 (a warped voice can shift the labels and absorb part of the shift); F0 copies pass |
| Overall | fail 70 %; pass at 10 s 20 %; pass at 6 s or 3 s 10 % |

## Procedure

1. Commit this file, the code and the speaker list.
2. `train-livevowel.yml` (`stage_a=explore`): train once, score stage-A explore.
3. Labeller cost in Chromium on the trained model (criterion 9).
4. `live-vowels.yml set=explore` with that model: calibration constants and θ (`score.py ... explore`). Commit the frozen values (`bench/livevowel/frozen.json`: model sha256, run ids, θ, constants).
5. Once each: `train-livevowel.yml` with `model_run` and `stage_a=confirm`; `live-vowels.yml set=confirm`; `score.py ... confirm`. Results in `docs/research/live-vowels-results.md`, predictions next to outcomes.

## Limits

- LibriSpeech is read audiobook speech from mostly good microphones; free conversational speech has more reduced vowels and phones are worse. Stage A's phone condition covers channel robustness of the labels, not of stage B. A pass needs a phone and free-speech check before a build.
- The labeller is trained on MFA labels, which are themselves an aligner (`mfa-labels-results.md`: vowel midpoint in the right slot 95 % against hand labels).
- R is computed on the same audio (take B) with known text; this tests the live estimator, not take-to-take change (take A is reported).
