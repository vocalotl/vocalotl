# Results: live pitch round 5, phrases that start an octave off (2026-12-22)

Pre-registration: `prereg-live-pitch-round5.md` (commit 683f65c; an explanatory figure corrected in e642e14, before the run).

**Outcome: no candidate passed explore, so by the rule there was no confirm run and nothing ships.** The pitch line is unchanged. All four
candidates removed most of the fault on synthetic phrases, and none of them reduced it on real voices.

## Explore (scored once)
10 fresh LibriSpeech speakers (5 F, 5 M; 12 utterances each), DEMAND channel 6, run
[51011199102](https://github.com/vocalotl/vocalotl/actions/runs/51011199102) (commit e642e14, attempt 1). `results5_explore.json`
sha256 `b4eef5f9...` (artifact `livepitch5-explore`, pooled figures only; the printed tables are in `bench/livepitch/results/explore5.txt`).
The per-speaker sums are in the private release `livepitch5` of vocalotl-data. The app default drew every item as the baseline did.

| | Shipped | 3 s / 12 | 3 s / 10 | 1 s / 12 | 3 s / 15 | Limit |
|---|---|---|---|---|---|---|
| **T1** synthetic onset errors, wrong frames | 12.8 % | 1.5 % | 6.3 % | 1.5 % | 0.0 % | <= 6.4 % |
| **T2** real speech pooled, wrong frames | 0.61 % | **0.60 %** | **0.62 %** | **0.60 %** | **0.60 %** | <= 0.46 % |
| difference and 95 % interval (points) | | -0.01 [-0.05, 0.02] | 0.01 [-0.01, 0.02] | -0.01 [-0.05, 0.02] | -0.01 [-0.05, 0.02] | (T3, confirm only) |
| **T4** overwritten + flagged right frames, real | 0.178 % | 0.176 % | **0.183 %** | 0.176 % | 0.176 % | <= 0.178 % |
| L1 leap lag inside a voice | 105 ms | 105 | 105 | 105 | 105 | <= 150 |
| L2 real leap at a phrase start, median / p90 | 60 / 70 ms | 100 / 110 | 80 / 90 | 100 / 110 | 130 / 140 | <= 150 |
| L3 real leap at a start, right / wrong | 100 / 0 % | 100 / 0 | 100 / 0 | 100 / 0 | 100 / 0 | >= 95 / <= 1 |
| L4 real leap to a short phrase, drawn | 100 % | 100 | 100 | 100 | 100 | >= 90 |
| L5 leap with an error at the old pitch, wrong | 6.4 % | 5.7 | 5.7 | 5.7 | 5.7 | <= 8.4 |
| 1-3 added; lag; jitter | 0; 10 / -1 ms; 4.33 | same | same | same | same | |
| 4, 5 jumps a minute, clean / 20 dB | 1.92 / 2.80 | 1.84 / 2.47 | 1.88 / 2.58 | 1.88 / 2.47 | 1.84 / 2.47 | + 0.5 |
| 6 off-reference a minute, clean | 0.92 | 0.96 | 0.99 | 0.92 | 0.96 | + 0.5 |
| 7 noise drawn as voice | 1.1 % | 1.1 | 1.1 | 1.1 | 1.1 | + 0.5 |
| 8 missed voice, clean / 20 dB | 12.7 / 21.8 % | 13.0 / 22.0 | 12.8 / 21.9 | 12.9 / 22.0 | 13.1 / 22.1 | + 1 / + 1.5 |
| A1 rms, clean, corrected reference | 94.4 cents | 94.2 | 95.3 | 94.1 | 94.3 | + 3 |
| rms against plain pYIN (reported) | 41.4 | 43.2 | 43.3 | 43.0 | 43.3 | |
| A2 median; A3 within 50 cents | 3.6; 97.5 % | 3.6; 97.4 | 3.7; 97.4 | 3.6; 97.4 | 3.7; 97.4 | + 1; - 0.5 |
| **Checks** | | fails T2 | fails T2, T4 | fails T2 | fails T2 | |

## What it says
- **The fault as described is rare on real read speech.** Of 147,644 start frames (6,204 phrase starts, each phrase counted in four noise
  conditions) 907 were drawn an octave off, 0.61 % [0.40, 0.86]; 1.8 % of the starts had three or more such frames. Only **7** frames were
  right readings overwritten by a wrong seed.
- **The candidates do not reach the wrong starts that real voices do have.** They move 0.61 % to 0.60 %. The data kept from the run do
  not say why (errors longer than `leapRun`, a wrong reference, or a voice that really starts in creak); that was not looked into.
- **The two references disagree at starts:** the shipped line is 41.4 cents rms from plain offline pYIN and 94.4 from the reference whose
  onsets were moved to the settled octave. So many of the frames counted wrong here are ones where offline pYIN reads the same octave as the line.
  Changing the start rule moved the line further from plain pYIN (+1.7 to +1.9 cents, intervals above 0).
- **Round 4's 28.5 %** was measured on synthetic phrases built to start with an error. It gives how such a phrase is drawn, not how often
  a real one occurs. It also counts wrong readings drawn at the right pitch (24.5 % here for candidates that draw 1.5 % of frames wrong).

## The cap (`floorWaitS` 1 s), first comparison on real voices (reported, decides nothing)
- **Speech after a pause and noise alone:** identical with and without the cap, frame for frame, in 40 of 40 speech items and 18 of 18
  noise items.
- **Speech already under way** (80 cuts of 4 s):

| | Clean, cap | Clean, no cap | 20 dB SNR, cap | 20 dB SNR, no cap |
|---|---|---|---|---|
| Voiced frames drawn right | 70.8 % | 70.5 % | 63.0 % | 62.7 % |
| the same in the second second | 87.8 % | 86.5 % | 77.4 % | 76.2 % |
| Drawn an octave off | 0.44 % | 0.44 % | 0.50 % | 0.50 % |
| First thing drawn, median / p90 / longest | 0.72 / 1.51 / 3.60 s | 0.72 / 1.57 / 3.60 s | 0.85 / 1.66 / 3.60 s | 0.85 / 1.71 / 3.60 s |

No harm was seen, and in running speech little gain: a pause of 50 ms usually comes within the first second. The cap matters for held or
sung notes and hum, which this read speech does not contain. In some cuts nothing is drawn for well over a second with or without
the cap; the cause was not looked into.

## Against the predictions
Held: shipped wrong frames (predicted 0.5-3 % clean: 0.67 %), overwritten under 0.3 % (0.005 %), T1 ratios (0.12, 0.49, 0.12, 0.00), leap
lags, missed voice (+0.1 to +0.4 points clean), items identical with the cap. **Wrong:** T2 (predicted 0.5-0.8 of shipped: 0.98-1.01), the pick
(none passes was given 25 %), under way with the cap something drawn within 1.1 s in every clean item (longest 3.6 s) and +5 to +25 points in the
second second (+1.3).

## Decision
Nothing ships; `SETTINGS` is unchanged. `Settings.seedCheck` stays in `livepitch.ts`, off, for the harness. The 10 F and 10 M confirm speakers of
`speakers5.json` and the confirm environments were never fetched or scored; a later round may use them if it says so (the pick rule would
otherwise leave them out, and few others are left).

## Also in this round: the "No voice" flash (app fix, not part of the study)
With a voice sounding from the start, "No voice" flashed at the 1 s mark, just before the first run is drawn. Before any voice the screen now
counts the audio the engine has answered for and waits 1.12 s (`NO_VOICE_FIRST_S`: the gate's 1 s, its 80 ms run and one update). E2e, fresh
servers with the build checked: `... never flashes "No voice"` failed 5 of 5 on the old build and passed 10 of 10 on the new one. Without
a voice "No voice" came 1124-1158 ms after Listening (10 runs) against 985-1001 ms (5 runs) before. Commit ffbac9e.

## Addendum, 2026-12-22 (after the round): why some cuts drew nothing for seconds
A diagnosis of the shipped line on the 10 explore speakers already scored above (none of the 20 confirm speakers was fetched). It
decides nothing. `bench/livepitch/late_start.ts` rebuilds the 80 cuts, clean and at 20 dB SNR (the medians, 90th percentiles and maxima
above come out the same), names the rule that withheld each frame, and reproduces each cause on synthetic audio; output in
`bench/livepitch/results/late5.txt`.

**It is the registered design, not a bug.** A voice that sounds on is on screen by 1.12 s. Later than that: 22 of 80 cuts clean (8 over
1.5 s, 4 over 2 s; median of the late ones 1.32 s), 26 of 80 at 20 dB SNR (12, 5; 1.38 s).
- **The usual cause (21 of 22 clean, 22 of 26 at 20 dB): the phrase ends before or just after the 1 s wait for the noise floor, and a
  pause follows.** The wait withholds the phrase; the pause after it is rightly empty; the first thing drawn is the next phrase.
- **Others:** a floor formed from speech (in 1 clean cut it was what mainly held back a run of 80 ms or more after the wait): the first unvoiced run
  of 50 ms is a fricative, 10 dB is then more than the voice has over it, and the floor stays until a quieter unvoiced run. At 20 dB SNR
  (4 cuts): weak voice the tracker does not read, or less than 10 dB over the noise, or in runs under 80 ms. Octave flags play no part
  (a flagged frame counts as drawn), nor does the voicing probability (its threshold is 0).
- **The longest, 3.60 s, is mostly right:** its first 1.2 s hold little voice, then come about 2 s of pause with 60 Hz room tone at -50 dBFS, which
  the offline reference calls voiced and the gate leaves out. Such frames (within 10 dB of the recording's quiet level) are counted as room tone here.
  In the table of speech already under way they count as voice not drawn, 4 % of the reference's voiced frames.

| Frames | Late cuts, before the first drawing: clean | 20 dB SNR | All 80 cuts, whole: clean | 20 dB SNR |
|---|---|---|---|---|
| No voice (pause, unvoiced sound, room tone): rightly undrawn, share of time | 61 % | 61 % | 45 % | 45 % |
| **Voiced speech** (frames) | 1,359 | 1,644 | 17,493 | 17,493 |
| drawn | 11.2 % | 10.9 % | 75.8 % | 67.5 % |
| withheld: the wait for a floor | **73.7 %** | **64.4 %** | **17.0 %** | **16.1 %** |
| floor formed from speech | 7.8 % | 4.1 % | 3.4 % | 1.9 % |
| under 10 dB over a true floor | 0.4 % | 4.4 % | 0.8 % | 5.9 % |
| run under 80 ms | 5.9 % | 6.0 % | 2.0 % | 2.7 % |
| not tracked | 1.0 % | 10.2 % | 1.0 % | 5.8 % |

So in a late cut a median of 0.62 s of voiced speech (at most 1.04 s) is withheld, not the whole delay. In the app this needs a voice already
sounding when the microphone opens; speech after a pause is not affected by the wait.

**A gap in the 1 s cap, found on synthetic audio.** The cap only covers the time without a floor. If a fricative gives the first floor (120 ms,
6 dB under the voice, no pause before it) and a held voice follows, nothing is drawn while the voice lasts (4 s item: never). With a 100 ms
pause before the fricative it is drawn at once. As registered ("once a floor exists the gate is as registered"), so not changed here.

**The smallest candidate, not made: `floorWaitS` 1 to 0.2 or 0.3 s.** One setting; `NO_VOICE_FIRST_S` follows it. On these cuts, already
looked at, so an idea and not evidence: at 0.3 s late cuts fall to 10 (13 at 20 dB) and voice drawn rises from 75.8 to 81.1 % (67.5 to
72.4 %); at 0.2 s 5 (9) and 84.1 % (75.1 %). The price is a room's noise at the start: in an uncommitted check on 160 noise starts of 3 s
(this round's explore noise, white, brown) 1 drew something in the first second at 1 s, 3 at 0.3 s, 7 at 0.2 s. It does not mend the
fricative floor; that needs a new rule for the first floor (for example, distrust one that forms while voice is under 10 dB over it), which must
be told apart from noise the tracker calls voiced, so it is a second, larger candidate.

A registered round would need: `floorWaitS` 0.3 and 0.2 against 1 (no other change); fresh speakers, cuts that start in a phrase, clean and at 20
dB SNR, with real room tone in the pauses (here the pauses between utterances are digital silence); main measure the share of voiced speech drawn (room tone left
out of the reference by a rule fixed beforehand), and late cuts; limits on noise drawn in the first second (many noise starts, fresh DEMAND
channel, and the room-noise e2e), wrong-octave frames, and speech after a pause identical frame for frame; explore, one pick, one confirm.

**Speakers.** Unspent: this round's 10 F and 10 M confirm speakers, if the round says so. Beyond them LibriSpeech has no fresh women. VCTK has none
either (all 60 dev women are named in a list under `bench/`). Suggested: **MLS English** (LibriVox, CC BY 4.0, sex label per speaker). `datasets.md`
set it aside because its readers may be LibriSpeech's under other ids. Its `metainfo.txt` suggests the ids are the same LibriVox reader
ids: 1,502 of the 2,233 LibriSpeech ids in `m3_speakers.json` occur in it, 94.2 % with the same sex label (about 50 % if unrelated). Then readers can be
excluded by id; taking only ids above LibriSpeech's highest in that file (9026) leaves 970 women and 983 men with 10 minutes or more. Left to check
first: one reader with two ids (a speaker-embedding check), and that the lead accepts it for pitch only, not for the gender tests.

## `Settings.seedCheck` removed from the app (2026-12-22)
This replaces the sentence under "Decision" that it stays. The option, its two constants and its tests are gone from `livepitch.ts`. **To rerun the
study, check out commit `8e38ce7`** (the run itself used `e642e14`; `livepitch.ts` differs between the two in comments only). On later commits
`eval5.ts` and so `livepitch5.yml` stop with a message that says so, since every candidate would otherwise draw as the baseline.
The drawn output is identical before and after: every update (new and revised frames) and the noise floor, for `fixture.wav` and `mic.wav`
(whole, with noise, and 10 cuts each that start mid-recording) and 148 synthetic steps, glides and onset errors, 172 items and 94,544 frames,
with the shipped, `CANDIDATE` and `ROUND2` settings: 0 differ (sha256 of all output `5b88f0e587aef172...` both times).
