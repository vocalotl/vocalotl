# Live passage tracking, round 2: results (highlight the sentence being read)

Pre-registration: `prereg-live-tracking-round2.md` (commit f3a99e9, before the explore run and before any confirm audio was fetched). Explore: run 50747913109. Settings frozen in `bench/livetrack/frozen2.json` (commit 1db4f33) before the confirm run. Confirm: run 50750605438, scored once. Scores: `bench/livetrack/results/*2*.json`; cost: `crates/align/results/live_cost_round2_x4.json`. Round 1: `live-passage-tracking-results.md`.

## Verdict: don't ship (one criterion fails)
The new decision layer fixes both round-1 failures: wrong highlights drop from 0.60-0.81 to 0.11-0.13 per take (limit 0.2), and agreement with the offline alignment rises from 93.5-94.9 % to 99.1-99.5 % (limit 97 %). It fails one criterion: after the reader goes back, the highlight reaches the sentence before that reading ends in 92.9 % (clean) and 85.8 % (phone) of cases (limit 95 %). Almost all misses are go-backs to "Please call Stella." (about 1 s long): the highlight arrives, but after the sentence is already over. The reading screen keeps the plain passage; no worker API was added.

## Confirm (decision set: 82 LibriTTS texts of 46 speakers, 66 SAA English-L1 readers; 1480 takes)
Frozen C3: `J=40 L=50 M=30 B=next` (sentence jump cost 40; a move to the next sentence is shown at once; any other move only when the best path traced back 0.5 s is already in that sentence and the best state leads every other sentence by 30). Reference: round-1 C2 (`J=40 H=15`), same takes, not a candidate.
Each cell: clean / phone. Delay includes the measured computation per update (10.7 ms), added to both rows.

| criterion (threshold) | C3 (frozen) | C2 round 1 (reference) |
|---|---|---|
| 1a sentence-correct time, faithful + pauses (>= 95 %) | **99.8 / 99.6 %** pass | 98.4 / 96.6 % |
| 1b same, skip + false start + go back (>= 90 %) | **99.3 / 98.6 %** pass | 98.5 / 96.5 % |
| 2 delay sound to highlight, 95th pct (<= 1.0 s) | **0.48 / 0.58 s** pass (median 0.40 / 0.41) | 0.74 / 0.82 s |
| 3 recovery after a skip or going back, 95th pct (<= 3.0 s) | **1.44 / 1.83 s** pass | 1.26 / 1.53 s |
| 3 recovered within the reading (>= 95 %) | 92.9 / 85.8 % **fail** | 95.6 / 91.9 % |
| 4 wrong highlights per take (<= 0.2) | **0.11 / 0.13** pass | 0.36 / 0.67 |
| 5 agreement with the offline alignment (>= 97 %) | **99.5 / 99.1 %** pass | 95.7 / 93.6 % |
| 6 cost per 100 ms update, 4x CPU throttle, 95th pct (<= 25 ms) / memory (<= 8 MB) | **10.2-10.7 ms / +5.8 MB** pass | (round 1: 10.8-13.7 ms / +5.5 MB) |
| 7 words: right word (or a neighbour) shown (>= 90 %) | 56.6 / 54.0 % fail | 56.6 / 54.0 % |
| 8 every app passage, espeak-ng faithful (>= 90 %) | 99.8 / 100 / 100 / 100 % (Rainbow, North Wind, Bakery, Storm) pass | 99.5 / 100 / 99.6 / 98.8 % |

Counts per condition: 3492 in-order sentence onsets, 296 readings after a skip or going back, 296 faithful or paused takes.

Per source (descriptive; C3 clean / phone; delay without the computation time):

| source | 1a | 2 p95 | 3 recovered | 4 per take | 5 |
|---|---|---|---|---|---|
| LibriTTS (82 texts, 820 takes) | 100 / 99.5 % | 0.46 / 0.53 s | 98.2 / 95.7 % | 0.05 / 0.15 | 99.8 / 99.1 % |
| SAA English L1 (66 readers, 660 takes) | 99.5 / 99.7 % | 0.58 / 0.59 s | 86.4 / 73.5 % | 0.18 / 0.11 | 98.9 / 99.1 % |
| SAA other L1 (13 readers, 130 takes; not in the decision) | 98.9 / 99.2 % | 0.85 / 0.76 s | 80.8 / 61.5 % | 0.27 / 0.12 | 97.9 / 98.1 % |

Cost (criterion 6), measured once on the frozen setting: headless Chromium, 4x CPU throttling, a 71 s Rainbow take (a round-1 VCTK explore reading) in 100 ms blocks, three runs: mean 8.1-8.7 ms, 95th percentile 10.2 / 10.5 / 10.7 ms, worst block 25-47 ms; WebAssembly memory 6.4 MB before, 12.3 MB after (+5.8 MB; the 0.5 s traceback ring is about 0.4 MB of it). Criterion 8 ran on the 16 espeak-ng readings of round 1.

## Where C3 fails (confirm, descriptive)
- Recovered within the reading, by the length of the reading gone to (decision set): readings of 1.5 s or more: 100 % (clean) and 97.9 % (phone) of 240; readings under 1.5 s: 62 % and 34 % of 56. The short ones are SAA go-backs to "Please call Stella." (the scenario goes back to the first sentence in half the takes, and in every take with k = 2). The CNN needs 0.33 s of audio after a frame, and C3 then waits for a 30-point lead, so a 1 s sentence is usually over before the highlight moves. LibriTTS has no first sentence that short and passes the criterion (98.2 / 95.7 %).
- The remaining 71 wrong episodes (592 faithful or paused takes, both conditions; round-1 C2 on the same takes: 304): median 0.4 s, 55 % under 0.5 s, 34 % show an earlier sentence (C2: 87 %), 25 % start in a pause (C2: 47 %).
- SAA: the clean-reading filter kept 66 of 80 English-L1 and 13 of 40 other-L1 readers (39 readings moved backwards or missed over 10 % of the words, 2 had too much garbage). The other-L1 row is small and filtered towards fluent readers.
- Words: unchanged from round 1 (the word shown is still the best state's word, one or two words behind); a word highlight needs a model with less look-ahead.

## Explore (66 round-1 VCTK speakers, 8 LibriTTS speakers with 14 texts, 17 SAA readers; 1910 takes) and the frozen choice
No grid point passed all 14 (criteria 1-5 x 2 conditions). The frozen point passed 13, failing recovered share in the phone condition (95.3 / 90.1 %); by source, VCTK 96.6 / 90.9 %, LibriTTS 100 / 100 %, SAA 79.4 / 73.5 % (34 readings). The trade-off is the same as in round 1, moved: of the 144 points, the 44 with at most 0.2 wrong episodes per take in both conditions recover at most 97.4 / 92.7 %; the 28 that recover 95 % in both show at least 0.33 / 0.53 wrong episodes per take. The lag check (L) added little beyond the margin (M); `B=next` (only the next sentence is fast) stopped false forward jumps at the start of a reading. Round-1 C2 on the explore takes: 0.52 / 0.79 episodes per take, 95.1 / 93.4 % agreement.

## Deviations from the pre-registration
None in the procedure. Two notes: (1) the frozen configuration runs without the explore-only `W=0` flag, which only drops the word timeline from the output (`frozen2.json` records both strings); (2) criterion 2 adds the measured 95th-percentile computation (10.7 ms) to the delay, as registered; the CI score table (`table_confirm2_run.txt`) is the same score without it.

## What a next attempt would need (owner decisions marked)
- **Owner decision:** whether "recovered within the reading" should stay strict for very short sentences. As registered, a reader who goes back to a 1-second sentence must see it highlighted within that second; the delay criterion (2) allows 1.0 s for an ordinary new sentence. A rule such as "the highlight reaches the sentence read, or the one after it, within 3 s" would follow the intent ("a wrong highlight that does not stay wrong"), but it is a new criterion and needs fresh held-out readings: the SAA and LibriTTS readers of this round are now seen.
- A lower-latency model (a causal CNN or about 100 ms of look-ahead, retrained) would shorten every delay, help short go-backs, and is also what a word highlight needs.
- Real readings of the app's own passages (the owner's or testers') would replace the synthetic jumps.
- Fresh held-out readers: the remaining SAA readers (about 550 English-L1 adults not drawn here) and LibriSpeech speakers in no locked list are still unused.

## Reproduce
`bench/livetrack/`: `pick_round2.py` (readers and texts, `round2.json`), `fetch2.py` (LibriTTS from the Hugging Face parquet copy, SAA from OSF), `fetch_vctk.py`, `make_takes.py round2` (SAA cutting and filter), `crates/align` `live_eval` (`C3` configurations), `pool2.py`, `score.py`, `select.py ... C3`; workflow `.github/workflows/live-track2.yml` (`set=explore` or `confirm`). Cost: `crates/align/web/bench_live.mjs CONFIG.json` with `live: {loud: 0, jump: 40, lag: 50, margin: 30, fwdHyst: 0, nextOnly: true}`. Code: `LagRule`, `Decider`, `LagRing`, `sentence_margin` in `crates/align/src/live.rs`; `Online::step_bp` in `decode.rs`; `live_start` (lag, margin, fwd_hyst, next_only) in `ffi.rs`.
