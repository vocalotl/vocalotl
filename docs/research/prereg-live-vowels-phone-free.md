# Pre-registration: live resonance on people's own devices and in free speech (2026-12-22)

Written and committed before any Common Voice or EdAcc audio was read for this study and before any scoring. Follows `live-vowels-results.md` (live resonance with live vowel labels passed all nine criteria at a 10 s window on LibriSpeech read speech), which named this check as the step before any screen. No UI in this work.

## Question

Does live resonance, exactly as the app computes it, still agree with the saved-take scale (a) on browser recordings from contributors' own phones and computers and (b) in free conversational speech?

## What is tested: the app path (`APP`, decisional)

Review finding M1: stage B fed the estimator an F0 track computed over the whole stream (offline Viterbi). The app does not: its live pitch worker runs `PitchStream` (`app/src/lib/livepitch.ts`), pYIN on a sliding window (25 frames of overlap, a new track every ≥ 4 frames, 45 ms look-ahead) over the 128-sample blocks of the recorder worklet. Here the decisional row is the app's own path:

- F0: a Rust port of `PitchStream` (`app_f0` in `crates/pipeline/src/bin/livevowel.rs`) on 128-sample quanta. On the app's test fixture it releases the same 4,404 frames with the same values as the TypeScript `PitchStream` (checked 2026-12-22; the port's timing is unit-tested).
- Labels: the frozen labeller (`crates/align/models/livevowel.bin`, sha256 58aef56d…0192, `frozen.json`) in 100 ms blocks, θ = 0.5 (arg-max rule).
- Reading: `vocalotl_dsp::livereso::LiveReso`, the module the app ships (10 s window, frozen calibration −0.0023 ln built in), updated every 100 ms with the F0 frames and labels released so far. Its reading is what the app would show.
- `app/src/lib/livevowel.test.ts` now drives `LiveResonance` from `PitchStream` frames as the worker does (M1).

Secondary rows (decide nothing): `LV_0.5` at 10 s (stage B's research path, whole-stream F0, frozen stage-B constant −0.0023) and `OR` at 10 s (oracle labels from forced alignment, constant 0).

**Nothing is fitted or re-calibrated** on these data.

## Update cost in the browser (M2), measured before registration

Review finding M2: `LiveReso::update` re-derives the chunks over the whole 15 s buffer every 100 ms. Measured with `bench/livevowel/web/bench_reso.mjs` (headless Chromium, 4× CPU throttle, the shipped `dsp.wasm`, 3 runs of 60 s) on a worst-case stream: every frame voiced and labelled a vowel, the vowel changing every 150 ms, so the window holds the most chunks and every update closes one. Per 100 ms push (copying included): mean 13.0–16.0 ms, **p95 22.0–31.9 ms**, worst 35–72 ms (`bench/livevowel/reso_cost_x4.json`). Natively the same stream costs p95 4.3–5.4 ms; of the native time, re-deriving the chunks is 16 %, measuring the new chunks 59 %, the reading 23 % (one profile run).

Against the 300 ms budget: 150 ms (chunk) + 92.5 ms (look-ahead) + 31.9 ms (update, worst p95 at 4×) + 4.0 ms (labeller p95 at 4×) = **278 ms**; with the registered formula (3 × native p95): 150 + 92.5 + 3 × 5.4 + 4.0 = 263 ms. It does not break the budget, so the update is **not** rewritten (an incremental chunker would remove at most the 16 %). Criterion 9 below is computed as registered (native p95 of `APP` on the runner).

## Data

Both arms: speakers in two sets, **explore** (10 F + 10 M) and **confirm** (30 F + 30 M). Nothing is set on explore: it is looked at to find code bugs (a bug may be fixed, the explore run repeated and both reported). After explore, the git trees of the code the runs use are frozen in `bench/livevowel/pf_frozen.json`; a confirm run with other code is refused. Reference *R* = the saved-take fuse of the same take B (same audio, aligned to its text). WORLD copies (`bench/real/m3b_fetch.py`, as stage B): envelope × 0.90, 0.95, 1.05, 1.10 (F0 kept), F0 × 0.70 and × 1.40 (envelope kept).

**Phone arm: Common Voice** (CC0; the private release copies). `bench/livevowel/pf_pick.py` (in workflow `live-reso-gate.yml`, plan job; the list goes only to the private release `cv-livereso-gate`, picked once at the first dispatch and kept): Common Voice 26.0 English dev folds 0–3 of `data/splits/m3_speakers_commonvoice.json`, labelled F or M, not touched or disputed, not excluded or dropped (R3), no 16-hex id in any JSON under `bench/`, not in the locked session list, not in the dev session list, and **not in any earlier live study's list** (`cv-livevq-phone`, `cv-livevq-gate` which the breathiness equivalence study also read, `cv-livebreath-floor`), with a session of at least 20 clips in their own subset; per sex ordered by sha256("20261222:livereso-gate:<speaker>"). Takes (`pf_prep.py cv`): the largest qualifying session, its first 20 clips in clip order, 16 kHz; take A = first 6 clips, take B = the rest (≥ 8, else the speaker is skipped and counted); copies of the first 8 clips of B. Streams join clips with 0.3 s of silence. Per-speaker readings stay in the private release; the results give pooled figures only.

**Free-speech arm: EdAcc**, the Edinburgh International Accents of English Corpus (Sanabria et al., ICASSP 2023): about 40 h of dyadic Zoom conversations with professional transcripts and self-reported gender; **CC BY-SA 4.0** (Hugging Face `edinburghcstr/edacc`, open download, no sign-up). Licence check: evaluation only, nothing is trained or redistributed, so the share-alike term does not reach any project file (the same reasoning as for DEMAND, CC BY-SA, and Speech Accent Archive in `datasets.md`). Never used by this project before. The other candidates: EARS free monologues (CC BY-NC 4.0) are part of a locked whole-dataset test, so not used; Common Voice Spontaneous Speech, Casual Conversations v2 and Fair-Speech need a sign-up or a licence step, so not used. Speakers (`bench/livevowel/pf_free_pick.py` → `bench/livevowel/free_speakers.json`, committed): the 121 speakers with gender female or male (62 F, 59 M; one other), per sex ordered by sha256("20261222:livereso-free:<speaker>"). Takes (`pf_prep.py edacc`): the speaker's segments in recording order, without `IGNORE_TIME_SEGMENT_IN_SCORING` segments and segments under 1 s, joined with 0.2 s of silence into pseudo-utterances of at least 8 s (transcripts joined; unknown words go through the aligner's robust graph as in the app); the first 12: take A = 4, take B = 8 (about 64–100 s); copies of the first 4 of B.

## Criteria (confirm, per arm, `APP` at 10 s; each must hold; ln units, 0.0733 = 7.6 %)

Stage B's nine, unchanged (`prereg-live-vowels.md`), scored by `bench/livevowel/pf_score.py` with the per-speaker quantities of `bench/live/score.py`: 1 |bias| ≤ 0.02; 2 sex difference ≤ 0.03; 3 within-sex r ≥ 0.80; 4 limits of agreement inside ± 0.0733; 5 median repeat SD ≤ 0.03; 6 coverage ≥ 0.90 (updates with a reading / updates whose window holds ≥ 3.33 s of voiced frames of the app's F0); 7 warp slope 0.80–1.20 and ≥ fuse slope − 0.10; 8 F0 copies each ≤ 0.03; 9 native p95 of the update ≤ 15 ms, labeller p95 4.04 ms (frozen), latency 150 + 92.5 + 3 × p95 + 4.04 ≤ 300 ms. A speaker without a saved-take fuse of B is left out and counted; a quantity that cannot be computed fails.

## Decision

- **Gate passes** when `APP` passes all nine on confirm in **both** arms: live resonance (10 s) may go to a mockup round; no screen before the owner approves one.
- **Phone passes, free speech fails:** not shown in free practice. Whether a read-aloud-only live resonance is worth a mockup is an owner decision (reported, not decided here).
- **Phone fails:** live resonance is not shown. The results say which criteria failed, and whether `LV_0.5` (offline F0) or `OR` (oracle labels) pass, to separate the app's pitch path, the labels and the window.

## Predictions (before running)

| | Expected |
|---|---|
| Phone, `APP` 10 s | bias within ±0.015; r 0.80–0.92; limits ±6–9 %; repeat SD 0.02–0.035; coverage 0.85–0.97 (short clips, takes of about 60 s); warp 0.80–0.92. Passes all nine: 45 % (most likely failures: 4, then 6) |
| Free, `APP` 10 s | conversational vowels are shorter and more reduced, accents vary, Zoom coding: kept precision lower, r 0.70–0.88, limits ±7–11 %, bias within ±0.03. Passes all nine: 30 % (most likely failures: 4, 3, then 1) |
| `APP` against `LV_0.5` | mean readings within 0.005 ln of each other (the sliding-window F0 differs from the whole-stream track mostly at window edges) |
| Cost | native p95 of `APP` 3–8 ms on the runner; latency 260–280 ms |
| Gate | passes 20 %; phone only 25 %; fails 55 % |

## Procedure

1. Commit this file, the code and `free_speakers.json`. Rehearsal before registration: synthetic only (two fake speakers cut from the app's fixture, 48 kHz, through `pf_prep.py cv` and `vocalotl-livevowel --gate`; the scorer on its output; unit tests `bench/livevowel/test_pf.py`). Before registration the EdAcc metadata columns (speaker, gender, text) were read to count speakers and words, and 8 segments of one conversation (C06, both of whose speakers are in the lists) were decoded to check the audio format (32 kHz WAV); no measurement was made on any EdAcc or Common Voice audio.
2. `live-reso-gate.yml` `arm=phone split=explore` and `arm=free split=explore`; look at the explore tables (`pf_score.py`); fix code bugs if any (reported).
3. Commit `bench/livevowel/pf_frozen.json` (git trees of the code) before confirm.
4. Once per arm: `split=confirm`. The guard (`pf_guard.py`) refuses a confirm run on a re-run attempt, after an earlier confirm score artifact of the arm, after the results doc records `<arm> arm confirm run (scored once):`, or with a labeller whose sha256 differs from `frozen.json`. Results in `docs/research/live-vowels-phone-free-results.md`, predictions next to outcomes.

## Limits

- Same audio for live and reference: this tests the live estimator against the saved-take method, not take-to-take change.
- Common Voice: short read sentences, each a separate browser recording, MP3-coded; devices and browser processing unknown and mixed. Keen contributors (20 clips in one sitting).
- EdAcc: one mixed recording per conversation side as distributed; segments may hold the other speaker's backchannels and overlaps, which reach live and reference alike. Many speakers are second-language speakers; the frozen vowel norms are from LibriSpeech and VCTK. Transcripts include fillers and disfluencies; the reference uses the aligner's robust graph where words are unknown.
- The app path is emulated natively at 16 kHz; the app's worker runs `PitchStream` at the microphone's rate (often 48 kHz) and resonance needs 16 kHz audio, which the app does not yet resample live (no screen uses it).
- Two arms each decide; the window (10 s) and θ are those that passed stage B, so there is no window or threshold choice here.
