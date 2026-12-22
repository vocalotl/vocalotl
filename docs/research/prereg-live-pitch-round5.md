# Pre-registration: live pitch round 5, phrases that start an octave off (2026-12-22)

Written and committed before any audio of this round was read or scored. Results go to `live-pitch-round5-results.md` as they come
out. This file is not edited afterwards; changes are dated sections at the end.

## Why
Round 4's review found that a phrase whose first readings are an octave off starts from the median of its first 8 readings: the wrong octave
is taken as the seed, the right readings among them are drawn there, and the true voice after it is flagged until 8 frames make a leap.
On screen: about 80 ms solid at the wrong octave, then about 80 ms of the true voice as an octave mark. Round 4's "onset octave errors
drawn" rose from 19.0 % to 28.5 %. That measure counts frames whose *raw* reading is wrong and which are drawn solid, at whatever
pitch: it misses right readings that the seed overwrote, and it counts wrong readings that were drawn at the right pitch.

**What the synthetic rehearsal showed (seen before registration).** A 50 ms octave error in the sound reaches the classifier as 5 to 12
wrong readings, because the tracker's window smears it, and is often followed by one unvoiced frame. So most wrong starts are runs in which *all*
8 held readings are an octave off, not runs split between octaves. Looking only at the split runs (taking the seed from the later readings)
moved the wrong frames from 13.7 % to 13.1 %. Telling a wrong start from a real leap needs the pitch before the pause and a little
more time.

## Pipelines
All run in the app's `Classifier` on frames from its `PitchStream`. Every pipeline is written out in full in `eval5.ts`, the cap included.
- **Baseline: the shipped line** (`SHIPPED`): round 4's P10 **with the 1 s cap, `floorWaitS` 1**. The harness checks that the app default
  draws every item identically.
- **Candidates** (`candidates5()`, in tie order): the baseline plus one new setting, `seedCheck {refS, leapRun}`, off in the app until a
  candidate ships. The pitch last shown up to `refS` seconds ago is the reference. A new run whose newest reading is one or two octaves
  (+-1.5 st) from it is held back until `leapRun` readings in a row agree, then drawn from there as a real leap; if the readings come
  back to the reference's octave first, the run starts there. A run split between octaves starts from its newest readings, without a
  reference once 5 in a row agree. No run is held longer than 200 ms. All other runs are drawn as now, frame for frame (unit test).
  1. `refS` 3 s, `leapRun` 12 (120 ms); 2. 3 s, 10; 3. 1 s, 12; 4. 3 s, 15. No other settings are tried.
- **Reported only:** the baseline without the cap (`NO_CAP`, P10 as scored in round 4).

The price, known in advance: a real octave leap at the start of a phrase appears 20-70 ms later than now (its start is still filled in), and
a phrase shorter than `leapRun` an octave from the last one is not drawn.

## Data
- **Speakers, fresh:** `pick_speakers5.py`, round 4's rule (LibriSpeech train-clean-360 and train-other-500, M3 dev folds 0-4, not touched
  or disputed, not named in any JSON file under `bench/` or in `data/validation/exclusions*.json`, 82 files, nor in `lists.py`'s locked
  ids). Eligible 15 F, 26 M; per sex by sha256("20261222:livepitch5:<speaker>"): 5 explore, 10 confirm (`speakers5.json`). After this
  round the rule leaves no fresh women and 11 men. Fewer speakers than round 4, so more speech each: the first 12 utterances of one
  chapter (round 4: 4), joined with 0.6 s silences.
- **Noise:** DEMAND channel 6 (never used), from 200 s; explore OOFFICE, TCAR, SPSQUARE, PRESTO, PCAFETER, TBUS; confirm the other 11 and
  SCAFE. Speech at 30, 20 and 10 dB SNR as round 4.
- **Synthetic:** round 4's steps, glides, steady vowels and syllables with new pitches and seeds (13 explore, 14 confirm; rehearsal 12), and
  phrases of 300-400 ms from the e2e microphone's voice and `synth.ts`'s voice, pauses of 100-350 ms and of 450-700 ms:
  - *onset errors:* the first 30, 50, 70 or 90 ms an octave down or up;
  - *real leaps:* every phrase an octave from the one before; the same with phrases of 150-250 ms; and the same with the first 50 ms still
    at the old pitch (the hardest case: it looks like the old voice, then leaps).
- **Speech already under way:** per session up to 8 cuts of 4 s that start 100 ms into a phrase, clean and at 20 dB SNR.

## Measures
**What is drawn at a phrase start** (`starts`). Over the first 250 ms of each phrase, frames with a true pitch: the share drawn solid one or
two octaves (+-1.5 st) off (**wrong**, the main measure); of these, frames the tracker had read right (**overwritten**); frames read right
but flagged (**lost**); frames drawn within 1.5 st (**right**).

**True pitch.** Synthetic: the generator's. Real speech: offline pYIN of the clean audio, which makes onset octave errors itself. A phrase there
starts after 6 or more unvoiced frames and lasts at least 200 ms; its settled pitch is the median of its frames 10-39; a reference
frame in its first 250 ms that is an octave or two from the settled pitch is moved by whole octaves. Accuracy, jumps and off-reference
episodes use this corrected reference for the baseline and the candidates alike. Reason: against plain pYIN a line that puts an onset
right is charged 1200 cents for each frame pYIN has wrong. The rms against plain pYIN is reported next to it.

**Lag of a real leap at a phrase start:** from the phrase's first frame to the update that puts a right reading on screen (the tracker's
45 ms look-ahead comes on top, now as before).

## Checks (all against the shipped line, fixed now)
| | Limit |
|---|---|
| **T1** synthetic onset errors, wrong frames | <= half of shipped |
| **T2** real speech, clean, 30, 20 and 10 dB pooled, wrong frames | <= 0.75 of shipped |
| **T3** (confirm only) T2's difference, 95 % bootstrap interval over speakers | entirely below 0 |
| **T4** real speech pooled, overwritten + lost frames | not above shipped |
| L1 octave leap inside a voice (round 4's leap lag) | <= 150 ms |
| L2 real leap at a phrase start, median and 90th percentile lag | <= 150 ms |
| L3 real leap at a phrase start | right >= shipped - 5 points, wrong <= shipped + 1 point |
| L4 real leap to a phrase of 150-250 ms | drawn (3 or more right frames) in >= 90 % |
| L5 real leap with an onset error at the old pitch, wrong | <= shipped + 2 points |
| 1 added latency; 2 step and glide lag; 3 jitter | <= 10 ms; <= 150 ms; <= shipped + 0.2 cents |
| 4, 5 on-screen jumps, clean and 20 dB SNR | <= shipped + 0.5 a minute |
| 6 off-reference episodes, clean | <= shipped + 0.5 a minute |
| 7 noise drawn as voice | <= shipped + 0.5 points |
| 8 missed voice | <= shipped + 1 point clean, + 1.5 points at 20 dB SNR |
| **A1** rms error, clean | <= shipped + 3 cents |
| **A2** median absolute error, clean | <= shipped + 1 cent |
| **A3** within 50 cents, clean | >= shipped - 0.5 points |

Margins: rounds 1-4 compared a gated line with an ungated one and asked for "below"; here the line is the same apart from phrase starts, so
the checks ask that nothing gets worse by more than a small stated amount. Round 4 had 13.2 cents rms over the ungated line with a limit
of 15; 3 cents here is what about 6 octave-off frames in 60,000 cost at that level.

**The interval.** Speakers are resampled within sex, 4000 times, baseline and candidate on the same draws, from per-speaker sums. The sums
(squared errors, a histogram of absolute errors, frame counts, start counts, per speaker, condition and pipeline) go to the private
release `livepitch5` of vocalotl-data; the public artifact and the log hold pooled figures and intervals only. Intervals are also given for
rms, median, within 50 cents, missed voice and jumps; they decide nothing.

## The cap, with and without (reported, decides nothing here)
The baseline against `NO_CAP`: (a) speech that starts after a pause: every measure above with intervals, and the number of speech and
noise items drawn identically; (b) speech already under way: share of its voiced frames drawn right, the same in its second second, share
an octave off, and the time until something is drawn. If the cap turns out to do harm, that is reported; changing it is not
part of this round.

## Rule
- **Explore** (once, 10 speakers): among candidates passing every check (T3 is not applied), the lowest T2 share; within 0.2 points of it the
  shorter 90th percentile lag in L2; then the order above. None passes: no confirm, **nothing shipped**, the round ends.
- **Freeze:** `frozen5.json` holds the pick, the sha256 of the files in `eval5.ts` `CODE` (the harness, the workflow, the speaker list, the
  app's `livepitch.ts`, `livetrace.ts`, `dsp.ts`) and the `crates/dsp` tree. Confirm refuses to score if any differs.
- **Confirm** (once, 20 speakers): the frozen pick decides. **Ship** (`SETTINGS.seedCheck` = the pick's) only if it passes every check, T3 included;
  otherwise ship nothing. The other candidates are reported on the same data.
- **Scored once:** `livepitch5.yml` refuses a confirm run when `run_attempt` > 1, when an artifact `livepitch5-confirm` or a private confirm
  file exists, when `results5_confirm.json` is committed, or when the results document holds the line `Round 5 confirm run (scored once):`.

## Predictions
| | Expected |
|---|---|
| Shipped, real speech | wrong frames 0.5-3 % clean, more in noise; overwritten under 0.3 % |
| Candidates, T1 | 3 s / 12: about 0.15 of shipped; 3 s / 10: about 0.5 (may fail); 1 s / 12: as 3 s / 12; 3 s / 15: near 0 |
| Candidates, T2 | 0.5-0.8 of shipped: errors of 100 ms and more stay (**the likeliest failure**) |
| Leaps | L2 lag 100/110 ms at 12, 80/90 at 10, 130/140 at 15 (now 60/70); L4 95-100 %, lowest at 15 |
| Accuracy | A1 0 to 3 cents better than shipped; plain-pYIN rms up to 10 cents worse |
| Missed voice | +0.1 to +0.5 points clean, up to +1 at 20 dB |
| Pick; confirm | 3 s / 12 40 %, 3 s / 15 25 %, another 10 %, none passes 25 %; if there is a pick it passes confirm 60 % |
| The cap | speech after a pause: at least 95 % of items identical, no measure moved by more than its interval; under way: something drawn within 1.1 s in every clean item, right frames in the second second +5 to +25 points; noise drawn +0 to +0.5 points |

**Multiplicity.** Four candidates on explore, one picked, one conjunctive confirm test.

## Limits
Read speech, digital noise mixing, synthetic voices for leaps and onset errors. The settled pitch is defined from later frames of the phrase,
which is also where the candidates look; a phrase that truly starts in creak at half the pitch counts as an octave error. Errors longer than
`leapRun` are not reached by any candidate. With 20 speakers T3 has power only if the fault is common on real voices; if it is rare the
candidate fails and nothing ships, which is the intended outcome.

## Correction, 2026-12-22 (before any run)
Under "Checks", the margin of A1: 3 cents rms at round 4's level (34.3 cents, 60,000 frames) is what about 9 octave-off frames cost, not 6.
No limit changes.
