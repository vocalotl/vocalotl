# Live passage tracking: results (highlight the sentence being read)

Pre-registration: `prereg-live-passage-tracking.md` (commit 29a64ef; definitions of criteria 1 and 4 amended in d3d7b2c before any VCTK audio was aligned). Explore: run 50732453801. Settings frozen in `bench/livetrack/frozen.json` (6985e23) before the confirm run. Confirm: run 50736057741, scored once. Scores: `bench/livetrack/results/`; cost: `crates/align/results/live_cost_x4.json`.

## Verdict: don't ship
Neither candidate passes every registered criterion. The streaming tracker (C2) is fast enough and follows the reader well, but it shows a wrong sentence for a moment too often (criterion 4) and agrees with the offline alignment of the same take on only 94-95 % of speech frames (criterion 5). The re-run tracker (C1) also fails these two, plus delay and cost. The reading screen keeps the plain passage; the worker API (step 3) was not added.

## Confirm (50 VCTK speakers drawn, 47 with complete texts, 1190 takes)
Frozen settings: C2 `loud=0 J=40 H=15` (band means over all frames, sentence jump cost 40, 15 frames of hysteresis); C1 `R=1 E=0 J=40` (re-run every 1 s, position at the newest frame).
Each cell: clean / phone. Delay includes the computation per update (C2: 13.7 ms; C1: 3.5 s for one re-run on a 60 s buffer).

| criterion (threshold) | C2 stream | C1 re-run |
|---|---|---|
| 1a sentence-correct time, faithful + pauses (>= 95 %) | **97.9 / 96.7 %** pass | 96.9 / 95.2 % pass |
| 1b same, skip + false start + go back (>= 90 %) | **98.0 / 97.0 %** pass | 96.9 / 95.7 % pass |
| 2 delay sound to highlight, 95th pct (<= 1.0 s) | **0.75 / 0.78 s** pass (median 0.56 / 0.57) | 4.83 / 5.23 s fail (1.30 / 1.70 without the run time) |
| 3 recovery after a skip or going back, 95th pct (<= 3.0 s) | **1.26 / 1.48 s** pass | 1.51 / 1.75 s pass |
| 3 recovered within the reading (>= 95 %) | **98.3 / 95.8 %** pass | 97.5 / 96.2 % pass |
| 4 spurious highlights per take (<= 0.2) | 0.60 / 0.81 **fail** | 0.61 / 0.71 fail |
| 5 agreement with the offline alignment (>= 97 %) | 94.9 / 93.5 % **fail** | 96.8 / 94.9 % fail |
| 6 cost per 100 ms update, 4x CPU throttle, 95th pct (<= 25 ms) / memory (<= 8 MB) | **10.8-13.7 ms / +5.5 MB** pass | 3.4-3.5 s per run on a 60 s buffer (budget 0.25 s) fail |
| 7 words: right word (or a neighbour) shown (>= 90 %) | 51.1 / 49.4 % fail | 40.7 / 38.6 % fail |
| 8 every passage, espeak-ng faithful (>= 90 %) | 99.5 / 100 / 99.6 / 98.8 % (Rainbow, North Wind, Bakery, Storm) pass | 99.0 / 100 / 100 / 96.7 % pass |

Counts: 3145 in-order sentence onsets and 238 onsets after a skip or going back per condition; 238 faithful or paused takes per condition. Per text, C2 sentence-correct on faithful readings: Rainbow (the app's text) 99.2 / 99.1 %, Stella 96.3 / 94.6 %, rest of the Rainbow Passage 98.3 / 96.7 %.

Cost (criterion 6) was measured once on the frozen C2 setting: headless Chromium, 4x CPU throttling, a 70 s Rainbow take in 100 ms blocks, three runs: mean 8.5-9.4 ms, 95th percentile 10.8 / 12.0 / 13.7 ms, worst block 24-57 ms (a few memory growths), WebAssembly memory 6.4 MB before, 11.9 MB after. The wasm grows from 75 KB to 91 KB with the tracker. C1's cost is the offline pipeline itself: 3.4-3.5 s of posteriors for a 60 s buffer at 4x throttle (0.7 s more for the decode), so even a re-run every 2 s is 7 times over budget by the end of a reading.

## Where C2 fails (confirm, descriptive)
- The offline alignment of the same takes puts 99.8 % (clean) and 99.5 % (phone) of speech frames in the right sentence; the gap is in the live decision, not in the model.
- 336 spurious episodes (C2, faithful + pauses, both conditions): 62 % last under 0.5 s, the longest tenth over 2.3 s; 88 % show an **earlier** sentence (the decoder briefly prefers "the reader went back"), 47 % start in a pause. Takes with at least one: Rainbow faithful 19 / 28 % (clean / phone), Rainbow with long pauses 37 / 40 %, the other two texts 48-81 %.
- Criterion 5 is lowered by the hysteresis itself (the shown sentence changes 15 frames after the decision) and by the same back-jumps.
- Words: the CNN needs 0.33 s of audio after a frame and an update comes every 0.1 s, so the word shown is usually one or two words behind; a word highlight is out of reach with this model.

## Explore (16 speakers, 410 takes) and the frozen choice
All 40 grid points were run; none passed every criterion 1-5 on explore. C2's best point passed 10 of 14 (criteria 1-5 x 2 conditions; failing 4 and 5 in both conditions, as on confirm); C1's best passed 7. `loud` made almost no difference. Without sentence jumps (`J=off`) recovery after going back failed (95th percentile 3.3-4.0 s, 76-83 % recovered). Hysteresis trades criterion 4 against 2, 3 and 5: with `J=40`, `H=0` gave the shortest delays (95th percentile 0.53 / 0.63 s) but 1.1 / 2.0 spurious episodes per take; `H=30` the fewest (0.30 / 0.46) but delays over 1 s and agreement 92 / 91 %. No grid point reached 0.2 episodes per take in either condition.
An explore-only check after the confirm run (not a candidate, not scored on confirm): a longer hysteresis for backward changes only (50-200 frames) brings spurious episodes down to 0.23-0.34 per take but then a real go-back is often never shown (66-90 % recovered). In this decoder a brief false back-jump and a real one look alike for the first second or two.

## Deviations from the pre-registration
1. **Criteria 1 and 4 (amended before any VCTK audio was aligned, commit d3d7b2c):** as first written they counted the onset delay twice; the amendment is in the pre-registration. No threshold, candidate, grid or data changed.
2. **Reading spans (fixed after explore, before confirm, commit 6985e23):** the scorer first took a reading to start at the start of its sentence file; VCTK's "silence-trimmed" files keep about 1 s of silence before the first word, so every delay was about 1 s too long. The pre-registration defines onsets by the first speech frame; the scorer now spans a reading from its first word's start to its last word's end. Explore was re-scored with the fix, which changed C2's frozen hysteresis from 0 to 15 frames (C1 unchanged). Confirm was only ever scored with the fixed scorer.
3. **Explore pooling:** the explore run's score job failed (numpy missing in its Python); the four shard artifacts were pooled and scored locally with the same script, and the workflow was fixed before confirm (whose score job ran in CI; the table above is that score plus the computation time added to criterion 2 as registered).
4. **Coverage:** 3 of 50 confirm speakers (p230, p292, p315) and some texts of others lack a sentence file in VCTK and were dropped by the registered rule: 1190 takes instead of 1500; Rainbow from 43 speakers. Explore: 410 of 480 possible takes (p362 has no complete text).

## What a next attempt would need
- A decision layer that tells a real jump from a brief false one without delaying real go-backs, e.g. a fixed-lag traceback (decide frame t at t + 0.5-1 s from the best path) or a sentence posterior from forward-backward over a short window, instead of the best state of the forward pass plus hysteresis.
- Fresh held-out readings: the 66 eligible VCTK dev speakers are now used (16 explore, 50 confirm). Candidates: other corpora with real readings of a fixed paragraph (Speech Accent Archive's "Please call Stella" is CC BY-NC-SA, research use only) or the owner's own test readings of the four passages.
- The word level needs a model with less look-ahead (a causal or 100 ms look-ahead CNN, retrained), which is a separate project.

## Reproduce
`bench/livetrack/`: `pick_speakers.py` (split), `fetch_vctk.py` (VCTK from the Hugging Face parquet copy), `make_takes.py` (takes and truth), `crates/align` `live_eval` (candidates), `score.py`, `select.py`; workflow `.github/workflows/live-track.yml` (`set=explore` or `confirm`). Cost: `crates/align/web/bench_live.mjs CONFIG.json` (Playwright). Code: `crates/align/src/live.rs` (tracker), `CnnStream` in `cnn.rs`, `FeatStream` in `features.rs`, sentence jumps and `Online` in `decode.rs`; C ABI `live_start` / `live_push` in `ffi.rs`, `liveStart` / `livePush` in `web/align.js`.
