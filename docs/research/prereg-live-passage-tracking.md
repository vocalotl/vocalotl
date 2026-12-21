# Pre-registration: live passage tracking (highlight the sentence being read)

Written 2026-12-21, committed before any explore or confirm audio was aligned. Plan item: "Highlighting the sentence being read (needs live alignment)" (`docs/plan.md`, backlog UI). This study decides only whether a tracker is good enough to build on; the highlight itself needs an owner-approved mockup first.

## Question
While a person reads one of the four passages aloud, can the aligner say, in the browser and in real time, which sentence (and which word) they are on, accurately enough and fast enough that a highlight would help rather than distract? The text is known; the reader may pause, skip a line, start a sentence again or go back.

## Candidates
Both use the shipped model (`crates/align/models/align.bin`, retrained 2026-12-18) and the passage word graph unchanged, plus one new decoder option shared by both: **sentence jumps**, an arc from the end of any word (or the silence or garbage after it) to the start of any sentence, forward or back, at cost `J` (the offline robust graph only skips at 16 per word and repeats up to 12 words back, which cannot follow a reader who goes back to the first line). The current position is the best-scoring state of the forward pass at the newest frame (all hypotheses have the same length there, so no end penalty applies). A state's sentence is its word's sentence; the silence or garbage after word i counts as word i (the last word read); before any word, sentence 1.

- **C1 re-run.** Every `R` seconds, the offline pipeline (features normalised over the whole buffer so far, CNN, forward pass with sentence jumps) runs on the whole buffer; the position is read at frame `T - 1 - E` (the newest frames have no right context for the CNN). The display holds between runs.
- **C2 stream.** Incremental: log-mel frames as audio arrives; normalisation (99.9th percentile clamp and band means) from the frames so far, each frame normalised once when it arrives (variant `N`: all frames, or only frames within 30 dB of the loudest frame so far for the band means); the CNN runs layer by layer on new frames only (identical to the batch CNN for the same features; 33 frames, 330 ms, of right context); one forward Viterbi step per frame; the frame decision is the best state's sentence; the displayed sentence changes only after `H` + 1 consecutive frames agree (hysteresis). Audio arrives in 100 ms blocks (one tick per block); nothing is shown before 0.5 s of audio (sentence 1 is shown).

Explore grids (the only things tuned):
- C1: `R` in {1, 2} s; `E` in {0, 33} frames; `J` in {20, 40, 80, off}.
- C2: `N` in {all, loud}; `J` in {20, 40, 80, off}; `H` in {0, 15, 30} frames.

The word shown (secondary question) is the best state's word at the newest decided frame, without hysteresis.

## Data
- **Real readings:** VCTK 0.92 (CC BY 4.0, mic1, `wav48_silence_trimmed`, read from the Hugging Face parquet copy `sanchit-gandhi/vctk` with HTTP ranges, resampled to 16 kHz; no audio in git). In VCTK every speaker reads the Rainbow Passage's first paragraph (files 006-011, one file per sentence: the app's Rainbow text), "Please call Stella" (001-005) and the rest of the Rainbow Passage (012-018). Three texts, 6, 5 and 7 sentences. Rainbow uses the app's graph (`crates/align/data/rainbow.graph`); the other two use a graph of the speaker's own VCTK transcript (as `bench/passages/realalign.py`).
- **Speakers:** `bench/livetrack/speakers.json` (`pick_speakers.py`): the 66 VCTK dev speakers (`data/splits/m3_speakers.json` folds 0-4) that are in no locked list under `bench/real/` (`test_list.json`, `test_list_v2.json`, `m3b_test_list_v3.json`; 40 dev speakers excluded). Per sex, by sha256("20261221:livetrack:<speaker>"): the first 8 **explore** (16: 8 F, 8 M), the other 50 **confirm** (32 F, 18 M), scored once. Earlier use of these speakers (passage shift, the MFA-label gate) chose nothing in this study. A text is used for a speaker only if all its sentence files exist. Before the split was drawn, the fetcher was tried on p228 (now a confirm speaker) to check that each file holds one sentence: only its transcripts were read; its audio was deleted without being aligned or listened to.
- **Takes (synthetic sequences of real sentences):** per speaker and text, five scenarios built by joining that speaker's sentence files (`bench/livetrack/make_takes.py`, seeded by sha256 of speaker, text and scenario):
  1. *faithful*: every sentence in order; 1.0 s lead-in and tail, 0.25-0.8 s between sentences.
  2. *pauses*: as faithful plus two 3-8 s pauses: one between two sentences, one inside a sentence at a word boundary.
  3. *skip*: one sentence (not the first or last) left out.
  4. *false start*: sentence k (k >= 2) read up to a word boundary at 30-70 % of its words, 0.4-1.0 s pause, then sentence k in full, then the rest.
  5. *go back*: after sentence k (k >= 3) the reader goes back to an earlier sentence j <= k - 2 (j = 1 in half the takes) and reads on to the end.
  Gaps hold white noise at -60 dBFS. Each take in two **conditions**: *clean*, and *phone* (band-limited 300-3400 Hz, pink noise at 15 dB SNR against the active-speech level over the whole take).
  Word boundaries for cuts and for the word reference come from the strict alignment of each sentence file to its own sentence (offline pipeline, the shipped model).
- **Synthetic speech (plumbing and passage coverage only):** espeak-ng readings (4 voices, as `bench/passages/aligntest.py`) of all four app passages, faithful scenario only. Used for development before this file was committed and for a sanity row per passage; not used to choose anything after this commit and not part of the ship decision except criterion 8.
- **Why not LibriSpeech:** no LibriSpeech speaker reads any of the passages; VCTK has real readings of the app's Rainbow text and two more read texts, which is what the question needs.

## Ground truth and measures
Time runs in 10 ms frames of audio time. The **truth** at each frame is known by construction: inside a sentence reading, that sentence; in a gap or pause between the reading of sentence a and the next reading b, either a or b counts as right; before the first sentence, the first. For words: inside word w (reference boundaries), w - 1, w or w + 1 counts as right; between words, the neighbours.
The **display** at audio time t is what the tracker emitted at its last tick at or before t (C2: every 100 ms; C1: every R s), so the CNN look-ahead, the block size and the hysteresis all count as delay. Computation time is measured separately (criterion 6) and added to the delay in criterion 2.

1. **Sentence-correct time:** share of frames from the first to the last speech frame where the displayed sentence is right. Pooled per condition over (a) *faithful + pauses* and (b) *skip + false start + go back*. *Amended 2026-12-21, before any VCTK audio was aligned (see below):* during the first 1.0 s of a reading, the sentence read just before it also counts as right (the delay that criterion 2 allows); later, it is wrong.
2. **Delay sound to highlight:** for every reading of a sentence that follows the previous sentence in order (all scenarios), the time from its first speech frame to the first display of that sentence (0 if already shown; if never shown during the reading, its whole duration). 95th percentile, per condition, plus the 95th-percentile computation time per tick from criterion 6.
3. **Recovery:** the same delay for readings that follow a discontinuity (the sentence after a skip; the sentence gone back to), per condition: 95th percentile, and the share recovered before that reading ends.
4. **Spurious highlights:** episodes (maximal runs of frames) with a wrong display, per take, on *faithful + pauses*, per condition. *Amended (as 1):* a frame showing the sentence just read is late, not spurious (criterion 2 measures it), so it does not start an episode.
5. **Agreement with the offline alignment:** the offline app alignment of the finished take (robust decoder, unchanged parameters) gives a sentence per frame; the share of speech frames where the live tracker's decision for that frame (as first emitted) is the same sentence, on *faithful + pauses*, per condition.
6. **Cost:** WebAssembly in headless Chromium (Playwright) with 4x CPU throttling (the phone proxy used in `crates/align/README.md`), a 60 s Rainbow take in 100 ms blocks: computation per tick (C1: per run at the end of the 60 s buffer). Plus the tracker's added memory.
7. **Words (secondary):** share of speech frames with a right word displayed, *faithful + pauses*, per condition.
8. **Passage coverage (sanity):** espeak-ng faithful readings, sentence-correct time per passage.

## Thresholds (registered) and why a reader would accept them
The app's sentences last about 2-10 s (8-47 words; Rainbow median 15 words, about 5 s).
- (1a) **>= 95 %** on faithful and paused readings: a wrong highlight for at most about 1.5 s of a 30 s reading. (1b) **>= 90 %** when the reader skips, restarts or goes back: the tracker must first hear enough of the new place.
- (2) **95th percentile <= 1.0 s**: the highlight moves within the first 2-3 words of a new sentence, while the eye is still at the start of the line; later than that it trails the reader visibly.
- (3) **95th percentile <= 3.0 s and >= 95 % recovered** within the reading: after a jump the reader tolerates a short wrong highlight (about 8 words) but not one that stays wrong.
- (4) **<= 0.2 wrong episodes per take** on faithful and paused readings: a highlight that jumps to a wrong line and back in more than one reading out of five is a distraction the reader notices.
- (5) **>= 97 %** agreement: the live position should rarely disagree with what the app later reports for the same take.
- (6) **95th percentile <= 25 ms per 100 ms tick** (C1: per run <= 25 % of R) at 4x throttle, and <= 8 MB added memory: a quarter of one core on a mid-range phone, leaving room for capture and live pitch.
- (7) Words: **>= 90 %** (both conditions). Decides only whether a word-level highlight could be offered too.
- (8) **>= 90 %** for each of the four passages (espeak-ng): the tracker works on every passage's graph, not only Rainbow.

## Procedure and decision rule
1. Explore: all grid points on the 16 explore speakers. For each candidate, the grid point that passes the most of criteria 1-5 (both conditions) is chosen; ties: higher mean of the four sentence-correct values (1a, 1b x 2 conditions); then lower cost. The chosen settings are committed in `bench/livetrack/frozen.json` before the confirm run.
2. Confirm: each candidate's frozen setting on the 50 confirm speakers, once, on GitHub Actions; criterion 6 measured once on the frozen setting; results reported as they come out in `docs/research/live-passage-tracking-results.md`.
3. **Ship (sentence highlight is feasible)** if a candidate passes every criterion 1-6 and 8 in both conditions on confirm. If both pass, the cheaper one. If none passes: don't ship, and the reading screen keeps the plain passage.
4. Word highlight: only if the shipped candidate also passes 7.
5. If a candidate ships, only a worker-level API is added (no UI); the mockup round decides how the highlight looks.

## Amendment (2026-12-21, before any explore or confirm audio was aligned)
The scorer's first run, on the espeak-ng plumbing takes only, showed that criteria 1 and 4 as first written counted the onset delay a second time: every new sentence starts with a few hundred milliseconds in which the previous sentence is still shown (the CNN alone needs 0.33 s of audio after a frame), so a 6-sentence reading lost about 8 % of its time to the delay that criterion 2 already allows up to 1.0 s, and every sentence change would have been a "wrong episode". The definitions were changed as marked in 1 and 4; no threshold, candidate, grid or data changed. Delay beyond 1.0 s still counts as wrong time.

## Known limits
- Jumps, pauses and restarts are built from joined real sentence recordings, not from people actually losing their place; a restart repeats the same audio. Mid-sentence cuts end at aligned word boundaries.
- VCTK speakers are young adults, mostly British, in a studio; the phone condition is simulated. No openly licensed real recording of the other three passages exists.
- The reference for words is our own aligner (strict, on the single sentence), not hand labels.
