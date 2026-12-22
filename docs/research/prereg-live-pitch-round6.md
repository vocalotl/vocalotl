# Pre-registration: live pitch round 6, a voice already sounding at Start (2026-12-22)

Written and committed before any audio of the confirm speakers or of the confirm noise channel was fetched. Results go to
`live-pitch-round6-results.md` as they come out. This file is not edited afterwards; changes are dated sections at the end.

## Why
The shipped gate draws nothing until it has a noise floor (an unvoiced run of 50 ms), at most 1 s (`floorWaitS`). Round 5's addendum found that a
recording that starts inside a voice therefore loses a median of 0.62 s of voiced speech when nothing is drawn by 1.12 s (22 of 80 cuts).
Two gaps: (a) the wait; (b) on synthetic audio, a fricative with no pause before it can form the first floor, and a held voice after it is not drawn while it lasts.

## What was looked at before this registration (all of it open, none of it evidence)
Synthetic audio; **round 5's 10 explore speakers, already scored twice (round 5 and its addendum)**; DEMAND channel 10 (never used before).
The limits below were set after seeing these figures. Output: `bench/livepitch/results/explore6.txt`. Checks named as below.

| | Shipped | **0.3 s** | 0.2 s | 0.3 s + A | 0.3 s + B | 0.3 s + H 0 dB | 0.3 s + H 5 dB |
|---|---|---|---|---|---|---|---|
| Voiced speech drawn, clean cuts | 75.8 % | **81.1** | 84.1 | 84.4 | 82.0 | 81.3 | 81.2 |
| the same, 20 dB SNR | 66.8 % | **71.9** | 74.6 | 75.6 | 72.8 | 72.2 | 72.0 |
| Noise starts with something drawn in the first second | 1.8 % | **4.4** | 5.4 | 6.5 | 6.5 | 5.6 | 5.0 |
| Starts after a pause drawn as shipped (43 clean, 43 noisy) | | **42, 40** | 42, 40 | 31, 31 | 37, 34 | 31, 24 | 33, 25 |
| Synthetic fricative items drawn (60) | 12 | **12** | 12 | 60 | 60 | 60 | 48 |
| Fails | | **none** | V3, N1 | V3, N1, P2 | V3, N1, P2 | N1, P1, P2 | P2 |

A second set of starts on channel 10, 1 s later: 1.5 % shipped, 4.5 % at 0.3 s, 5.5 % at 0.2 s.

**Rules tried for (b)** (`explore6_rules.patch`; none is in the app): A, the first floor after a voice needs 200 ms (or 300 ms) without voice, not
50; B, the same unless it is 10 dB under that voice; H, while the floor is the first one, a voiced run of 300 ms (or 500 ms) passes at 0, 3 or 5 dB
over it, not 10. **(b) is dropped.** A, B and H (300 ms, 0 dB) mend all the synthetic items, but each draws noise in over 5 % of starts. H with 500 ms mends none
more (0.85-0.89 of the frames after the fricative, 0.9 asked for). H (300 ms) at 5 dB mends
48 of 60 and stays at 5.0 %, with no margin, changes 28 of 86 starts after a pause, and on real cuts adds 0.1 points of voice over 0.3 s alone: the case
is rare in read speech. The gap stays open and documented.

## The pick
One setting: **`floorWaitS` 0.3 s instead of 1 s.** Nothing else changes. Baseline: the shipped line (`SHIPPED` in `eval5.ts`; the harness checks that the
app default draws every item the same). 0.2 s is reported on the same data and decides nothing.

## Data
- **Speakers: round 5's confirm speakers**, named in `speakers5.json`, never fetched or scored by any round: **F** 5005, 7416, 2577, 7687, 1563, 8722, 7250, 1721,
  2975, 3079; **M** 3417, 6236, 1645, 895, 4894, 8262, 807, 3783, 1494, 8531. LibriSpeech (CC BY 4.0), dev folds, on no locked list
  (`bench/real/lists.py`, checked today). This spends the last fresh LibriSpeech women under our pick rule. Sessions as round 5 (12 utterances).
- **Cuts that start in a voice:** as round 5: up to 8 a speaker, 4 s, from 100 ms into a phrase, clean and at 20 dB SNR.
- **Cuts that start after a pause:** the same places, from 150 ms before the phrase, where those 150 ms are unvoiced.
- **Noise:** DEMAND **channel 14**, never used (1, 4, 6, 8, 12, 16 by other rounds and studies, 10 in this round's explore), all 18 environments.
  Noise starts: every 2 s of each recording, from 1 s (explore: from 0 s), at -50, -40 and -30 dBFS in turn: about 149 an environment. The
  mixtures use the same channel, one environment a speaker by hash.
- **OMEETING is reported apart:** it is a recording of a meeting, so a line there is a voice (shipped: 41 % of starts).
- **White, pink, brown noise:** 200 starts and 40 items of 9 s each, new seeds. **Synthetic items:** new pitches and seeds (17).

## Measures
**Voiced speech** in a cut: frames offline pYIN of the clean recording calls voiced and that are at least 10 dB over that recording's quiet level (5th
percentile of its frame levels, digital silence left out); the rest is room tone. **Drawn:** anything but a gap. A start "draws something in the first second" when
a frame is on screen by the 1.00 s update. As shipped: frames, and the update that first drew each, are all equal.

## Checks (all must pass on confirm)
| | Limit |
|---|---|
| **V1** voiced speech drawn, cuts that start in a voice | >= shipped **+ 3 points**, clean and at 20 dB SNR |
| **V2** 95 % interval of that difference (bootstrap) | above **+ 1 point**, clean and at 20 dB |
| **V3** those cuts | an octave off <= shipped + 0.5 points; within 50 cents >= shipped - 1 point; frames without voice drawn <= shipped + 0.5 points |
| **N1** DEMAND without OMEETING | something drawn in the first second in **<= 5 %** of starts |
| **N2** white, pink, brown | the same in <= 1 % of starts, each kind |
| **N3** white, pink, brown, 9 s | under 0.8 % of frames drawn in every one of 120 items |
| **P1** whole sessions (0.6 s before the first phrase) | drawn as shipped: every clean one, >= 95 % at 30, 20 and 10 dB |
| **P2** cuts that start 150 ms before a phrase, clean and 20 dB, each | drawn as shipped in >= 85 %; voice drawn >= shipped - 0.5 points; octave off, and frames without voice drawn, <= shipped + 0.5 points |
| **S1** synthetic: held vowels, hum (100, 120, 180 Hz; -60, -50, -40 dBFS), syllables over hum | from the wait + 0.1 s: 95 % of frames within 1 st in every held and hum item; 90 % of syllables in every item |
| **R1** latency | added <= 10 ms; step, glide and octave leap lag <= 150 ms |
| **R2** jitter | <= shipped + 0.2 cents |
| **R3** jumps; off-reference episodes | <= shipped + 0.5 a minute (jumps clean and at 20 dB; episodes clean) |
| **R4** noise drawn as voice (round 4's items) | <= shipped + 0.5 points |
| **R5** missed voice | <= shipped + 1 point clean, + 1.5 at 20 dB |
| **R6** accuracy, clean | rms <= shipped + 3 cents; median <= + 1 cent; within 50 cents >= - 0.5 points |
| **E1** (after a pass, before the ship) room-noise e2e of `live.spec.ts`, 0.8 % | 40 of 40 a kind, on a fresh server with the built files checked |

Why 5 %: one Start in twenty in a noisy place showing a short stray mark is the most we accept; shipped is at about 2 %. Why 3 points: about 0.1 s more
voice drawn in a 4 s cut; less is not worth more noise.

**Bootstrap:** speakers resampled within sex, 4000 times, shipped and pick on the same draws. Per-speaker sums go to the private release `livepitch6`
of vocalotl-data only; the public artifact and log hold pooled figures.

## Power (checked before spending the speakers)
Simulated from the explore speakers' sums: 10 F and 10 M drawn with replacement, 2000 studies, V1 and V2 in both conditions. If the gain is as on explore (5.3 and 5.1 points): 99.9 %
pass. At 0.8 of it (4.2): 98 %; 0.7 (3.7): 89 %; 0.6 (3.2): 52 %; 0.5 (2.7): 6 %; no gain: 0 %. So the design can detect an improvement worth
having. Women gained less than men on explore (clean 1.7 to 6.2 points against 3.3 to 11.3); the two are reported pooled. The simulation does not cover N1:
it is close to its limit on explore, and the environments, not the speakers, decide it.

## Rule
- **Freeze:** `frozen6.json` holds the pick, the sha256 of the files in `eval6.ts` `CODE` and the `crates/dsp` tree; confirm refuses to score if any differs.
- **Confirm once** (`livepitch6.yml`, set `confirm`). It refuses when `run_attempt` > 1, when an artifact `livepitch6-confirm` or a private confirm file exists,
  when `results6_confirm.json` is committed, or when the results document holds the line `Round 6 confirm run (scored once):`. A run that stops before
  anything is scored (a failed download) may be started again; that is reported.
- **Ship** (`GATE_FLOOR_WAIT_S` 0.3) only if every check passes. Otherwise nothing ships and nothing is tuned on these speakers.
- **If it ships, "No voice":** `NO_VOICE_FIRST_S` becomes the later of `NO_VOICE_S` (1 s) and the end of the first run that can be drawn (0.42 s), so 1 s instead of
  1.12 s: not earlier than any other pause is called "No voice", and no later than now. Its unit and e2e tests are changed to match.

## Predictions
| | Expected |
|---|---|
| V1 | + 4 to + 6.5 points clean, + 3.5 to + 6.5 at 20 dB; V2 lower ends 2.5 to 4.5 |
| V3 | octave off + 0 to + 0.1; frames without voice + 0.1 to + 0.4 |
| N1 | 3.8 to 5.2 %, shipped 1.3 to 2.3 %: **the likeliest failure** (SCAFE is new) |
| N2, N3, S1, P1, R1-R6 | pass; sessions all as shipped; R figures equal to shipped |
| P2 | 90 to 98 % as shipped |
| Fricative items (reported) | about 12 of 60 for both: (b) is not mended |
| 0.2 s (reported) | + 7 to + 9 points; N1 4.8 to 6.2 %, fails it 80 % |
| Every check passes | 70 % |

**Multiplicity.** One pick, one conjunctive test.

## Limits
Read speech with digital silence between utterances; noise mixed digitally. The noise channel is new but the 17 recordings are the same as on explore, from other
microphones of the array and starting 1 s later, so N1 says little about other places. Starts are cut from recordings, without the microphone's own
switch-on. "As shipped" for whole sessions is close to certain by design (a floor forms in the first 0.6 s); P2 is the harder test.
