# Pre-registration: live breathiness round 5, a faster "Too noisy" (2026-12-23)

Written and committed after explore. No confirm audio has been processed beyond cutting the clips out of the archive and the voice-match check, and none
of the confirm noise recordings has been opened. Results go to `live-breath5-results.md`. This file is not edited afterwards; changes are dated sections at
the end. An independent reviewer reads it before the confirm run. All explore figures: run
[51264366091](https://github.com/vocalotl/vocalotl/actions/runs/51264366091) unless another is named.

## Round 4 failed, and these criteria were chosen after seeing it
- Round 4's rule **N2** failed one of 32 checks (`live-breath4-results.md`): in new places, updates on the wrong side of 28 dB exceeded today's rule **V60**
  by 2.3 points (bound 3.3, limit 3). V60 stayed.
- The rule and the measures below were made on those same speakers and recordings. **By round 4's measure the new rule is no better than N2 and would fail
  again** (last table). What changed is what we call an error; the reasons are given, and a reader may disagree with them.

## Why N2 had more errors (run [51247925386](https://github.com/vocalotl/vocalotl/actions/runs/51247925386), 240 round 4 speakers)
Share of shown updates, V60 → N2: a reading though the stream is under 28 dB / "Too noisy" though it is not.

| | rooms 20 dB | rooms 15 dB | new places 20 dB | new places 15 dB |
|---|---|---|---|---|
| reading, stream under 28 | 6.1 → 9.2 % | 1.8 → 2.5 % | 2.2 → 3.0 % | 4.5 → 4.1 % |
| noisy, stream not | 8.8 → 9.5 % | 4.2 → 5.9 % | 7.9 → 11.2 % | 6.6 → 9.6 % |

- **In rooms, the band.** N2 sets at 27 and clears at 29 dB. V60 with only that band added has the same extra readings (9.2 %), N2 without it has not (6.1 %).
  They sit at 26 to 28 dB, next to the line.
- **In new places, the floor raises.** These noises swell and fade. N2 follows a swell; the measure compared it with one figure for the whole stream, so
  being right at that moment counted as an error.
- The lowering rule and slow recovery did not matter (without lowering: no change).

## What an error costs, and the measures that follow
**The truth is now local.** Voice and noise are mixed here, so both are known apart. The *local voice over noise* of an update is the voice's loud level of the
last minute (95th percentile) minus the median level of the noise alone over the last 6 s, the audio a reading is averaged from.

How far a live breathiness reading is from the same speaker's clean one at the same time (320 speakers, four kinds of noise), and how far live resonance moves
(80 speakers, below):

| Local voice over noise | 20-22 | 22-24 | 24-26 | 26-28 | 28-30 | 30-32 | 32-35 dB |
|---|---|---|---|---|---|---|---|
| Breathiness more than 1.3 dB off (half the band) | 15.9 % | 12.3 % | 10.9 % | 4.9 % | 3.2 % | 1.9 % | 0.9 % |
| Resonance, voices in the background | +1.6 % | +1.6 % | +1.6 % | +1.1 % | +1.1 % | +0.5 % | +0.6 % |
| Resonance, rooms | +1.7 % | +1.1 % | +0.9 % | +1.0 % | +0.6 % | +0.7 % | +0.4 % |

(Resonance in the last column: 32-34 dB.) So a wrong state between 26 and 30 dB costs little either way. Hence:
- **Clearly loud: under 24 dB.** One breathiness reading in eight or more is badly off, and resonance is 1 % or more too bright. A reading here is an error.
- **Clearly quiet: 32 dB or more.** One in a hundred is badly off. "Too noisy" here is an error.
- **Between them either state is defensible** and is not counted. The changes a minute, which a person sees, count everywhere.
- A person or stream counts only with at least 5 s of such updates.
- **Everything is read as the app shows it:** a state only after it has held for 1 s.

## The rule
**R** = `N2:r12/0.01/6` in `bench/livebreath5/src/room.rs`. It is N2 (`prereg-live-breath4.md`) with one test changed. In words, every 0.2 s:
- Figure: loud level of the last 60 s minus the floor (the median level of the pauses of at least 0.6 s), as the app does now.
- **The floor goes up** when each of the last 3 pauses of at least 0.3 s is more than 6 dB louder than it, **and** the quietest 1 % of the frames of the last
  12 s are more than **6 dB** louder than **the quietest 1 % of the whole minute**. (N2: more than 3 dB over the minute's floor. In a noise that swells, the
  quietest frames lie well under the floor, so N2 waited too long.) A breath lifts its own frames only, so the test still tells a breath from a room.
- **The floor goes down** when each of the last 3 pauses is more than 6 dB quieter than it.
- "Too noisy" under 27 dB; a reading again from 29 dB.

**Tried and not taken** (runs [51251929004](https://github.com/vocalotl/vocalotl/actions/runs/51251929004), [51259796058](https://github.com/vocalotl/vocalotl/actions/runs/51259796058), on the 240 speakers; 24 variants): a state that
flips after 10 or 20 s next to the line (repairs under a point of round 4's measure, nothing else); "Too noisy" kept for 4 to 20 s more (hides up to 6 % of
clearly quiet time in steady noise, 14 % between spells); a window of 30 or 45 s (clears sooner, more changes); 8 s instead of 12 (sets after 9 s, but more breaths called noise: 3.8 against
2.8 %); two pauses instead of three (same cost, 4.3 %).

## Explore: today's rule, N2 and R (320 speakers: round 4's 80 explore and 160 confirm speakers, now development data, and 80 new ones)
R was picked on the 240 and then run on the 80 new speakers, in the same recordings: rooms set late 16.7 % (N2 20.0 %, V60 98.3 %), the rest much as below.

| | V60 | N2 | **R** |
|---|---|---|---|
| Seconds to "Too noisy" after a rise of 15 dB, median: rooms; voices; hum; tone | 57; 54; 54; 54 | 13; 13; 13; 13 | **13; 12; 13; 13** |
| Later than 20 s or never | 98; 97; 98; 97 % | 17; 4; 1; 2 % | **11; 2; 1; 2 %** |
| A reading in clearly loud noise, from 15 s after the rise on | 91; 85; 77; 65 % | 25; 6; 0; 0 % | **17; 5; 0; 0 %** |
| Readings more than 1.3 dB off, whole room change | 2.4; 7.9; 3.5; 7.1 % | 1.4; 3.7; 0.8; 2.7 % | **1.4; 3.7; 0.8; 2.7 %** |
| Steady noise: a reading in clearly loud noise | 24; 3; 0; 0 % | 22; 3; 0; 0 % | **19; 3; 0; 0 %** |
| Steady noise: "Too noisy" when clearly quiet | 1.6; 1.3; 1.3; 1.5 % | 1.8; 1.4; 1.0; 1.2 % | **1.8; 1.4; 1.0; 1.2 %** |
| Steady noise: changes a minute | 0.8; 0.9; 1.0; 1.3 | 0.7; 0.7; 0.8; 1.1 | **0.7; 0.7; 0.8; 1.1** |
| Quiet room, breaths 20 dB under the voice, no silence around them; with echo: "Too noisy" | 1.2; 1.2 % | 2.9; 3.5 % | **3.1; 3.6 %** |

**Late rooms.** Round 4's "69 % late" in the office counted by the whole stream and at 28 dB. Of those whose room was clearly loud, N2 is late for 13 %, R for 7 %;
the washing machine goes from 52 to 12 %. Bus 33 % and metro 27 % stay late, probably because the noise falls back within the minute.

**Noise that comes and goes** (15 dB louder for 8 to 20 s at a time, about four changes a minute). V60 never notices: a reading in 98 % of the clearly loud
time and 0.1 changes a minute. R: 74 % in rooms and 69 % with voices, 1.8 and 2.5 changes a minute, with "Too noisy" in
2.5 % of the clearly quiet time. So it switches with the noise and misses most of it: a spell is hardly longer than the 12 s of evidence the rule needs.

**One other talker, 15 dB under the voice** (a person, or a TV with one voice): no rule sees it. The talker's own pauses are quiet, so the floor is.
15 % of the breathiness readings are then more than 1.3 dB off. This is a limit of every rule of this family, V60 included.

**People who rarely pause:** a quieter or louder room is mostly not noticed (88 % late, V60 99.5 %), and mostly nothing is shown.

## Resonance: 30 dB, on the same rule (reported, no criterion)
Same vowels with and without noise, 80 speakers (run [51261652489](https://github.com/vocalotl/vocalotl/actions/runs/51261652489)); mean and 95 % interval, percent brighter:

| Local level | voices | of these men | rooms |
|---|---|---|---|
| 24-26 | +1.6 ± 0.6 | +2.1 ± 0.6 | +0.9 ± 0.5 |
| 26-28 | +1.1 ± 0.5 | +1.4 ± 0.6 | +1.0 ± 0.5 |
| 28-30 | **+1.1 ± 0.5** | **+1.4 ± 0.6** | +0.6 ± 0.3 |
| 30-32 | +0.5 ± 0.3 | +0.8 ± 0.5 | +0.7 ± 0.4 |
| 32-34 | +0.6 ± 0.4 | +0.4 ± 0.7 | +0.4 ± 0.3 |
| 37-40 | +0.3 ± 0.3 | +0.3 ± 0.5 | +0.1 ± 0.2 |

Hum moves it by at most 0.2 %, a tone by -0.6 to 0 %. **The shift passes 1 % just under 30 dB, so 28 dB suits breathiness and resonance needs its own number,
30 dB, on the same rule** (`N2:r12/0.01/6:c30`: sets under 29, clears from 31). It is never quite zero under 37 dB. The cost of 30: "Too noisy" in 2.6 to
4.5 % of clearly quiet time instead of 1.0 to 1.8 %, and 6 % for people who rarely pause. The confirm run prints this rule's rows too. No criterion: 1 % is
our own line, the intervals reach over it on both sides, and no confirm speakers' resonance is measured.

## Data
- **Speakers:** Common Voice 28.0, drawn by `bench/livebreath5/draw5.py` as in round 4 (same label on every clip, a session of at least 20 clips, clips 7 to 20
  used), seed `20261223:livebreath5`, without every speaker of an earlier live study, round 4's candidates included. Explore 80 (40 F, 40 M), **confirm 240
  (120 F, 120 M)**. Run [51247713543](https://github.com/vocalotl/vocalotl/actions/runs/51247713543); private `locked.tsv`, sha256 `43ec530c715e258625f52ce30ecaaf398c72ef7f60fbbd059a3c4144537b24fe`. One person with several ids:
  voice embeddings as in round 4.
- **Confirm places: all new.** ARTE database (Weisser et al. 2019, Zenodo 2261633, CC BY 4.0), never used here. One recording each, left ear, 16 kHz
  (`arte.py`; archives pinned in `arte.sha256`, hashed and their file names listed, nothing more; the script was tried on the database's synthetic diffuse noise, which is not used).
  By its descriptions, *rooms*: library, open plan office, church before a service, **living room with a loud television**, balcony over a busy road;
  *voices*: second church, two cafes, dinner party, station, two food courts. Hum and tone are synthetic, as in round 4. Every DEMAND recording has been used.
- **Streams** (`src/study.rs`): four kinds at 30, 25, 20, 15 dB under the voice; room changes of 60 s at 30, 60 s at 15, 60 s at 30 dB; the same with breaths and
  without pauses; noise in spells; breaths in a quiet room with pauses, silent edges, no edges, echo; another talker.

## Criteria (`bench/livebreath5/criteria5.py`; one set, all must pass)
`share`: upper end of the one-sided 95 % Wilson interval. `bound`: mean over speakers + 1.645 SE. **Each kind of noise is judged by itself.** Too few speakers
is a fail. Power: 4000 simulated studies of 240 speakers drawn from the 320.

| | Measure (R) | Limit | Fewest | Explore mean | 80 % power up to |
|---|---|---|---|---|---|
| **A1** | Set later than 20 s or never (clearly loud only): rooms | share ≤ 25 % | 90 | 11.2 % | 17.2 % |
| | voices; hum; tone | ≤ 10 % each | 150 | 2.0; 0.6; 1.9 % | 5.4; 5.6; 5.6 % |
| | rooms, with breaths | ≤ 25 % | 90 | 8.6 % | 16.6 % |
| **A2** | A reading in clearly loud noise from 15 s after the rise on, minus V60, each kind | bound ≤ -50 points | 90; 150 | -74; -80; -77; -65 | -55; -53; -53; -53 |
| **A3** | Readings more than 1.3 dB off in a room change, minus V60, each kind | ≤ 0 | 150 | -1.0; -4.3; -2.7; -4.4 | -0.4; -0.9; -0.6; -0.8 |
| **A4** | Cleared later than 20 s or never, each kind | share ≤ 10 % | 150 | 2.5 to 2.8 % | 5.6 % |
| **B1** | Steady: a reading in clearly loud noise, minus V60, each kind | ≤ +2 points | 120 | -5.0; +0.3; 0; 0 | -1.1; +1.2; +2; +2 |
| **B2** | Steady: "Too noisy" when clearly quiet, minus V60, each kind | ≤ +2 points | 150 | -0.3 to +0.2 | +1.2 to +1.7 |
| **B3** | Steady: changes a minute, minus V60, each kind | ≤ +0.10 | 150 | -0.14; -0.24; -0.24; -0.26 | +0.02 to +0.03 |
| **C1** | "Too noisy", clean, minus V60 | ≤ +2 points | 120 | -0.1 | +1.6 |
| **C2** | Breaths 15 and 20 dB under, own pauses; silent edges: "Too noisy", minus V60 | ≤ +2 points each | 150 | -0.2 to +0.4 | +1.2 to +1.7 |
| | the same: changes a minute | ≤ +0.25 each | 150 | -0.03 to +0.10 | +0.17 to +0.22 |
| | no edges; echo: "Too noisy" | ≤ +5 points each | 150 | +0.6 to +2.5 | +4.1 to +4.5 |
| | the same: changes a minute | ≤ +1 each | 150 | +0.11 to +0.56 | +0.84 to +0.92 |
| **C3** | People who rarely pause, room 30 dB: "Too noisy", minus V60 | ≤ +5 points | 25 | +0.2 | +3.9 |
| **D1** | Noise in spells: "Too noisy" when clearly quiet, minus V60, rooms; voices | ≤ +5 points each | 150 | +1.1; +1.1 | +4.4 |
| **D2** | the same: changes a minute | ≤ 3 each | 150 | 1.8; 2.5 | 2.8; 2.9 |

**Why these limits**
- **A1:** three or four sentences in a louder room is the time in which a notice still helps. Today nearly everyone waits longer; one in four in rooms, one in ten
  elsewhere, is the most we accept. The wider limit for rooms was set knowing explore's 11 %, because places like the bus stay late.
- **A2:** the share of clearly loud time that shows a reading must fall by at least 50 points; less would not be worth a new rule. **The first draft asked for a share
  of at most 25 % in rooms and 10 % elsewhere. It was changed on explore, after a first version of the forecast with new places gave it 0.73 and
  all criteria 0.46:** a place where the
  noise keeps falling back would have failed a rule far better than today's. The run prints whether the first draft would have passed.
- **A3:** the harm itself. A faster rule that does not cut badly wrong readings has no point.
- **B1, B2, C1, C2 (2 points):** 1.2 s a minute. **B3:** one more change in 10 minutes. **C2 (5 points, 1 change), C3, C2's 0.25:** round 4's limits.
- **D2:** the noise itself changes four times a minute; more than one change shown every 20 s reads as broken.

## Predictions
- **Power is 0.98 for all criteria, if people and places are like explore's.** That is not the forecast: the confirm places are 12 single recordings nobody here
  has heard. Drawing the places as well gives **0.66**, a little dark because few people share a place.
- **Our forecast: 65 % that all pass.** Most likely to fail: extra changes with breaths (C2; passes 0.90), late rooms (A1, 0.91), clearing in rooms (A4, 0.94),
  B1 and B3 in rooms (0.94 each).
- Expected: rooms set late 8 to 20 %, voices 1 to 5 %, hum and tone under 3 %; the television in the living room and the office talk are the hard places.
- **Reported, expected over the old limit:** round 4's wrong side of 28 dB minus V60, below.

| Round 4's measure and limits | 30 dB (≤ +2) | 20 dB (≤ +3) | 15 dB (≤ +2) |
|---|---|---|---|
| rooms, explore mean (bound) | +0.1 (0.3) | **+4.3 (5.7)** | **+4.8 (6.1)** |
| voices | 0.0 (0.2) | +1.4 (2.6) | +0.4 (0.9) |

## What ships
- **All pass:** R replaces V60 for live breathiness at 28 dB, in a separate build with its own review. The same rule with 30 dB is then the proposal for live
  resonance; showing the dots is its own decision.
- **Any fails:** V60 stays. Nothing is tuned on these speakers.

## The confirm run
- `live-breath5.yml`, stage `confirm`, once, by hand, after the review, at a commit whose frozen paths are those of `frozen5.json`. **Never from an edited
  workflow.** If `crates/` has moved on by then, from a branch at this registration's commit.
- `guard5.py` runs from main at the start and again right before scoring. It refuses a second attempt, a run that has started or finished, a recorded result, another
  `frozen5.json` and any changed path. Its test on the real state is stage `guardtest`.
- **Before the start marker**, without reading a figure: 16 files of traces, at least 231 speakers with the same streams and rules, and every figure
  equal to the app's own. A run that stops before the marker may be started again as a new run, and that is reported.
- Then the marker is written, the criteria are judged into a file, the file is uploaded, and only then printed. If judging breaks, nothing is uploaded.
- **Recovery rule:** if the marker exists but no confirm figure ever became visible to anyone, stage `recover` judges the same stored traces once more with the
  same frozen code. It writes a second marker; after that, never. That is reported.
- No cell and no count of people left out under 10 is printed.

## Limits
- Noise is mixed digitally: nobody speaks up over it, and no phone suppresses it. Breaths and echo are synthetic.
- The clear bounds, 24 and 32 dB, were set from tables that include the speakers above.
- One recording a place. The bounds treat speakers as independent, but about 48 share a room and 34 a place with voices, so they are too narrow for "any place".
- One analysis run failed on a printing bug and was repeated (51258809477). The voice-match log prints two counts under 10, as round 4's did.
- Resonance was measured in DEMAND noise only, and not with another talker.

`frozen5.json` sha256: `bc4bfded4b6aec672da82a59683a2bb79d87b42712775b7cfbd0be5b3f741c4f`

## Note of 2026-12-23, before any review: run numbers
Three analysis runs named above or used for it (51251929004, 51259796058, and 51260893773 on the 80 new speakers) and two of resonance (51254153823, 51254901422)
printed, by a cell's size, how many people were missing from it, at times under 10. The printing was fixed and the runs repeated:
[51266178802](https://github.com/vocalotl/vocalotl/actions/runs/51266178802) and [51266215769](https://github.com/vocalotl/vocalotl/actions/runs/51266215769)
(variants, 240 speakers), [51266252664](https://github.com/vocalotl/vocalotl/actions/runs/51266252664) (80 new speakers); resonance is the run named above. The last two gave the same
figures; the first had been read on earlier streams and measures, and its rows now differ by up to a few points, no conclusion with them. The logs and files of the five were then deleted.
Nothing else is changed.
One figure above is too kind to a rule not taken: "Too noisy" kept for 10 or 20 s more hides 25 % (rooms) to 38 % (voices) of the clearly quiet time between spells; the 14 % is for 4 s.

## Amendment of 2026-12-23, after the independent review and before any confirm run
Nothing of the confirm speakers or places has been opened since. The text above stays as it was. **Where this differs from it, this holds.** All new figures: 320 speakers, run
[51278669875](https://github.com/vocalotl/vocalotl/actions/runs/51278669875), unless another is named.

### 1. The judging step could have passed on a crash
- bash ignores `set -e` inside a group followed by `||`. A crash inside the group would have ended with exit 0, a partial file uploaded and the set used up. The reviewer found it.
- Judging is now `bench/livebreath5/judge5.sh`, plain commands only. It makes its file only when every step ended well and both verdict lines and the last line are there; the workflow
  checks these again before the upload. `recover` runs the same steps. No other stage had the pattern.
- `test_confirm5.py` (in ci) runs the workflow's own shell block on made-up speakers: good input exits 0; a missing field, or a crash of any one command, exits non-zero and leaves
  nothing to upload. Put back, the old block fails this test.

### 2. Before the start marker
- The review advised a silent rehearsal on the real confirm traces. **Not done: a locked set is never scored as a rehearsal, seen or not.**
- Instead the whole judging runs on made-up traces of the same form and number (`synth5.py`, 240 speakers). The real traces are checked for their form only (`schema5.py`): every
  speaker once, every stream and field, types, lengths, finite numbers.
- So the check that every figure equals the app's own, and running the rules, move to **after** the marker. If a figure differs, both verdicts fail.

### 3. A2, the first draft's limit back for voices, hum and tone
The drop of at least 50 points against V60 stays for all four kinds. **New, and also required: a reading in at most 10 % of clearly loud time from 15 s after the rise on, for voices, hum
and tone** (`bound`, at least 150 speakers). Explore: 4.7, 0.1 and 0.1 % (bounds 5.7, 0.1, 0.2). Rooms keep only the 50 points.

### 4. Power and forecast, breathiness
| Drawn from | all pass, places as in explore | places drawn too |
|---|---|---|
| 320 speakers | 0.98 | 0.57 (0.66 before the new limits) |
| the 240 R was picked on (run [51278652873](https://github.com/vocalotl/vocalotl/actions/runs/51278652873)) | 0.97 | 0.58 (0.70 before) |
| **the 80 R was not picked on** (run [51278636081](https://github.com/vocalotl/vocalotl/actions/runs/51278636081); before, 51266252664) | **0.59** | **0.19** (0.21 before) |

- On those 80, extra changes with breaths (C2, power 0.71) and late rooms (A1, 0.86) are the weak points.
- **Our forecast falls from 65 to 45 %.** The 80 are the only speakers that say how R does on people it was not picked on, and we had put the pooled figure first. We do not go down to
  0.19: 80 speakers are few, a place has only about 6 of them (16 with voices), and drawing from so few adds chance of its own. The 0.57 leans the other way: three quarters of it are
  speakers R was picked on.
- The first draft's 0.73 (A2) and 0.46 (all) above are from run [51262925172](https://github.com/vocalotl/vocalotl/actions/runs/51262925172).

### 5. What a pass will show, and what not
- **It shows a gain for noise that rises and stays:** "Too noisy" after about 13 s instead of nearly a minute, and fewer badly wrong readings in that minute.
- **It shows practically no gain for noise that comes and goes.** Readings more than 1.3 dB off, R against V60: 3.7 against 3.8 % in rooms, 12.1 against 12.7 % with voices, for 15 to 20
  times more switching (1.8 and 2.5 changes a minute against 0.1).
- **Part of a pass is the new definition of an error.** N2, which failed round 4, would probably pass these criteria too. By round 4's measure R is no better than N2.
- **Correction: "either state is defensible" is wrong for 24 to 26 dB.** 10.9 % of the readings there are more than 1.3 dB off, nearly as many as at 22 to 24 (12.3 %). A reading there
  has a real cost that no criterion counts, except A3 in the room changes. It is fair from 26 dB (4.9 %) on. The bounds are not moved, as they were set on these speakers.

### 6. Resonance, a verdict of its own
**The resonance figures above are not of what the app shows.** They used the older labeller (`livevowel.bin`), its frame labels joined into runs, and no display rule. Explore was redone
with what the app does now (`src/dots.rs`): the served labeller `livevowel3.bin` (`sep320a`) with its phone search, one value per whole vowel or piece of a held one, the pitch frames as
the app gets them, and `isShown` of `app/src/lib/livevowel.ts`. A dot is shown if the rule's state, as displayed at that moment, is not "Too noisy". New traces: runs
[51272316247](https://github.com/vocalotl/vocalotl/actions/runs/51272316247) and [51272334426](https://github.com/vocalotl/vocalotl/actions/runs/51272334426).

**Can the confirm audio carry this? Yes.** Same speakers and streams; the speakers whose Common Voice clips trained the labeller were left out of the draw, and its training noise holds neither
DEMAND nor ARTE.

The rule is R at 30 dB (`N2:r12/0.01/6:c30`). **The run prints two verdicts, breathiness and resonance. Neither changes the other.**

| | Measure | Limit | Fewest |
|---|---|---|---|
| **R1** | Shift of the shown dots, each kind of noise; everyone, women, men | \|mean\| + 1.96 SE ≤ 1 % | 120; 60; 60 |
| **R2** | "Too noisy" in clearly quiet time, minus V60 at 30 dB, each kind | `bound` ≤ +2 points | 150 |

- **Shift** of a speaker: mean value of the dots shown in noise minus the mean of the dots of the same voice without noise at the times the rule was open. So a vowel taken for another
  counts too. At least 20 dots on each side.
- It is taken over the steady streams at 25, 20 and 15 dB and the louder minute of the room change. The 30 dB stream and the quiet minutes are left out, as they would thin the shift out;
  they are printed apart. This was fixed before the new figures were seen, and the 1 % before that.
- **R2, set after seeing explore:** 2 points are 1.2 s more a minute without dots in a quiet place. Dots come a few a second and are read as a cloud, so nobody would miss that; much more would
  look broken to someone who did nothing wrong. It is B2's limit.
- By place, and what the dots would do without a rule: printed only.

| Explore, R at 30 dB, percent brighter, mean ± 95 % | everyone | women | men | power: everyone; women; men |
|---|---|---|---|---|
| rooms | +0.81 ± 0.18 | +0.83 ± 0.26 | +0.79 ± 0.24 | 0.47; 0.27; 0.36 |
| **voices** | **+1.37 ± 0.29** | **+1.06 ± 0.44** | **+1.72 ± 0.35** | **0.00; 0.03; 0.00** |
| hum | -0.03 ± 0.16 | -0.08 ± 0.22 | +0.04 ± 0.23 | 1.00; 1.00; 1.00 |
| tone | +0.21 ± 0.27 | -0.19 ± 0.36 | +0.65 ± 0.40 | 1.00; 0.95; 0.35 |
| R2, points | rooms +1.0 | voices +0.4 | hum +0.4; tone +0.1 | 0.97; 1.00; 0.95; 1.00 |

- **We expect the resonance verdict to fail: power for all of it is 0.00, and our forecast is under 2 %.** With voices in the background even the mean is over 1 %. The limit stays.
- Why: most of it is the louder minute (voices +2.2 %, men +3.0 %), in the seconds before the rule notices and wherever it lets a loud place through. In steady noise 30 dB under the voice the shift
  is small (voices +0.45 %, rooms +0.27 %).
- Taken over everything, the quiet streams included, the shift is +0.61 ± 0.14 % for voices and +0.44 ± 0.10 % for rooms, and would be under 1 %. **That is not the criterion**, and if the run
  prints it under 1 % it opens nothing.
- V60 at 30 dB does worse: voices +1.68, rooms +0.97 %.

### 7. What ships, changed
- **Breathiness:** as above, on its own verdict.
- **Resonance:** a pass makes R at 30 dB the gate proposed for the live dots; a fail means this run opens no gate for them. This replaces "The same rule with 30 dB is then the proposal".

### 8. Runs and freeze
- Run 51275667582 stopped at the new form check (a stream may end between two updates; the check now allows it). Run 51277982342 printed a table from which a count under 10 could be worked
  out by subtraction; the tables were fixed, the run repeated (51278636081) and its file deleted.
- `frozen5.json` now also holds `dots5.py`, `schema5.py`, `synth5.py` and `judge5.sh`. The last hash named is the one that counts:

`frozen5.json` sha256: `8591921ae4387d45fde9802cf563ff86abfb7f11e7529f9d7c5ae98cf0fc6301`

## Second amendment of 2026-12-23, after a second review and before any confirm run
Nothing of the confirm speakers or places has been opened. The text above stays as it was; **where this differs from it, this holds.** The rule, the criteria, their limits and the
forecasts are unchanged.

### 1. Small groups could be worked out from the tables
- Exact counts by place, by sex and in total, and the tables of 240, 80 and 320 speakers side by side, gave away groups under 10 by subtraction. A share such as "late", printed to a
  tenth of a percent, can give the exact number of people as well.
- **Taken down:** the files and logs of runs 51278636081, 51278652873, 51278669875, 51266252664, 51266215769, 51266178802, 51264366091, 51262925172 and 51261614279, and the log of
  51277982342. Links to them above lead to a run without figures.
- **From now on**, in every table of this round: counts are rounded down to tens, rows by place have none, shares of people are whole percents (tenths of the people by place), and
  neither sex is shown where one is under 10. `test_counts5.py` (in ci) attacks all printed tables together and fails if it can work out one such group.
- **The explore figures again, to be cited from here on:** [51291104816](https://github.com/vocalotl/vocalotl/actions/runs/51291104816) (the 80 new speakers),
  [51291123664](https://github.com/vocalotl/vocalotl/actions/runs/51291123664) (the 240), [51291143464](https://github.com/vocalotl/vocalotl/actions/runs/51291143464) (all 320). The attack finds nothing in them.
  Every mean, bound, power and forecast is the same. Only "80 % power up to" moves, by at most 0.2 points on the 320, as it now uses the rounded count.

### 2. Breathiness first, resonance after it and apart
- Breathiness is judged by its own command into its own file, with its verdict and all its tables, uploaded and shown. It never reads a resonance dot. **If it breaks, nothing is published.**
- Then resonance, from its own lines into its own file. If it breaks or takes over 40 minutes, its file says "VERDICT resonance: NOT JUDGED" and breathiness stands.
- By then figures are visible, so the recovery rule no longer applies: a resonance verdict not judged stays so.
- `test_confirm5.py` breaks each command of both.

### 3. Before the start marker, more is refused
- **Any update whose voice over noise is not the app's own** (`mismatch` over 0, any speaker, any stream). The program counted these when it wrote the traces. This is a check that the
  program works. It says nothing about any criterion, and only "pass" or "fail" is printed. The first amendment had moved it behind the marker; it is now on both sides.
- **A three minute stream that is not whole** (900 updates).

### 4. The forecast with places drawn
Part of the fall from 0.66 to 0.57 comes from now drawing half of each sex at every place as well, and not only from the new limits of A2.

### 5. Freeze
The last hash named is the one that counts:

`frozen5.json` sha256: `7656b9d7363c80b8f4c55a84ba656f6548091eff6982909029018b5b4e7fefc1`
