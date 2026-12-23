# Pre-registration: live breathiness round 4, a faster "Too noisy" and the clean offset (2026-12-22)

Written and committed after explore and before any confirm audio was decoded for analysis, plotted or scored. The confirm clips have only been
cut out of the archive and compared by speaker embedding (4 clips a speaker). Results go to `live-breath4-results.md`. This file is not edited
afterwards; changes are dated sections at the end. An independent reviewer reads it before the confirm run.

## Why
1. **"Too noisy" comes late.** The app's rule (**V60**: voice over noise of the last 60 s, too noisy under 28 dB) shows a louder room after 53 to 57 s
   (median, below); until then the person reads a value that noise has moved. Last round's faster rules flickered in steady rooms
   (`live-breath-noise-real-results.md`).
2. **The clean offset.** On clean Common Voice speech the live reading is higher than the saved take: **+0.68 dB** (0.6839, `live-vq-gate-results.md`, 80
   speakers), **+0.70** (just over its 0.70 limit, 79 speakers, `live-octave-ref-breath-floor-results.md`), +0.49 for the 3 s form in the phone check.
   The live row compares with the person's saved recordings, so this moves everybody the same way by a quarter of the 2.6 dB band.

## The picks
**Rule N** (`bench/livebreath4/src/room.rs`; name in the code `P2:0.3:4:j6:l6:s1:h2`). It takes the levels of the 20 ms frames and nothing else, so any
live measure can use it. Every 0.2 s:
- The minute's figure as V60: loud level (95th percentile of the frame levels of the last 60 s, digital silence left out) minus the floor (median level of
  the pauses of at least 0.6 s, a pause being frames under p05 + 0.3 (loud level - p05)). No such pause: no figure, and nothing is shown, as now.
- **Recent pauses:** runs of at least **0.3 s** under the same kind of threshold, with p05 taken over the last **4 s** only; each has its median level and is
  forgotten after 60 s. If each of the last **2** is more than **6 dB** louder than the minute's floor, the floor is the quieter of the two. If each is more
  than **6 dB** quieter, the floor is the louder of the two. Otherwise the minute's floor stands.
- **State:** too noisy when the figure falls below **27 dB**; no longer when it reaches **29 dB**.

So one loud pause (a cough, a door) changes nothing; when the room goes quiet, two quiet pauses clear it.
**Constant K:** the live calibration is **+0.71 dB** instead of +1.36.
**Baseline:** V60 (one threshold, 28 dB) and +1.36 dB, as the app ships.

## Data
- **Speakers:** Common Voice 28.0 (`datasets.md`), in none of the nine 26.0 subsets by id or clip, on no committed list; the same F or M label on every
  validated clip; a session of at least 20 validated clips. Drawn by `bench/livebreath4/draw28.py`, order `sha256("20261222:livebreath4:<hashed id>")`.
  Explore 80 (40 F, 40 M), **confirm 160 (80 F, 80 M)**. Run [51174516005](https://github.com/vocalotl/vocalotl/actions/runs/51174516005).
- **One person, several ids:** 676 speakers (new and those of the four earlier breathiness studies) compared by ECAPA embedding, cosine 0.758 as in
  `cv_validate.py`: no pair with a new speaker, none dropped. Locked list: private, `locked.tsv`, printed sha256 `5a5c0033…`.
- **Streams per speaker:** clips 7-20 joined with 0.3 s of digital silence (clips 1-6 are left out, the earlier studies' other take); the saved-take value is of
  the same clips, clean. Clean; four kinds of noise at 30,
  20 and 15 dB under the voice; four **room changes** (60 s at 30 dB, 60 s at 15 dB, 60 s at 30 dB). Also a stream without pauses between clips.
- **Noise:** *room*, DEMAND channel 1 (kitchen, living room, washing, office, traffic, hallway, park, river, square, metro); *babble* (meeting, cafeteria,
  restaurant, station, cafe); *hum* (50 or 60 Hz with harmonics to the 12th); *tone* (120 to 960 Hz, three partials). One recording and start a speaker by hash.
- A steady stream's true side of 28 dB is `check_audio` of the whole stream. A room change counts for speakers whose stream reads at least 28 dB with the
  quiet noise throughout and less with the louder one.

## Explore (80 speakers; open, not evidence)
The first two grids used 5 rooms and 3 babble recordings and picked the rule; then 5 more rooms and 2 more babble recordings were added with the rule fixed.
Runs 51185771617, 51190273634, 51195970467, 51196641042 (power); traces 51182933784, 51186602775, 51191490637. Output: `bench/livebreath4/results/`.
Final noise set (all recordings; "late" = after 15 s or never; changes = changes of state a minute in steady rooms):

| Rule | Set, median s: room / babble / hum / tone | Set late: room / babble | Clear, median s: room / babble / hum | Changes: 30 / 20 / 15 dB | Wrong side: 30 / 20 / 15 dB |
|---|---|---|---|---|---|
| **V60** (app) | 55.8 / 53.0 / 52.9 / 53.2 | 95 % / 96 % | 3.8 / 7.4 / 7.4 | 0.74 / 1.02 / 0.24 | 2.2 / 7.1 / 1.5 % |
| V60, 27 and 29 dB | 56.6 / 53.8 / 52.9 / 53.2 | 98 / 98 | 4.0 / 7.7 / 7.5 | 0.39 / 0.33 / 0.08 | 2.0 / 8.0 / 1.9 |
| **N** | **5.2 / 4.0 / 4.5 / 4.7** | **5 / 0** | 3.8 / 4.3 / 5.4 | **0.43 / 0.52 / 0.10** | 2.1 / 8.2 / 1.8 |
| N, never lowering the floor | 5.2 / 4.0 / 4.5 / 4.7 | 5 / 0 | 4.0 / 7.7 / 7.5 | 0.43 / 0.51 / 0.10 | 2.2 / 8.3 / 1.8 |
| N, jump 3 dB, 28 and 29 dB | 5.0 / 4.0 / 4.5 / 4.7 | 5 / 0 | 4.0 / 7.7 / 7.5 | 0.75 / 0.87 / 0.13 | 3.7 / 10.6 / 1.6 |
| N with 3 pauses | 7.7 / 5.9 / 7.4 / 7.6 | 15 / 4 | 4.0 / 6.6 / 6.8 | 0.42 / 0.40 / 0.08 | 2.1 / 8.0 / 1.8 |
| Quietest 5 % of the last 6 s, jump 6 dB | 6.0 / 5.6 / 5.4 / 5.4 | 13 / 3 | 4.0 / 7.7 / 7.5 | 0.49 / 0.40 / 0.13 | 2.3 / 8.1 / 1.9 |
| 1 pause of 0.6 s, no jump, one threshold | 5.2 / 4.0 / 3.8 / 3.8 | 16 / 3 | 3.8 / 7.4 / 7.5 | 0.92 / 1.63 / 0.31 | 2.9 / 10.8 / 2.1 |

- Two loud pauses, a jump of 6 dB and two thresholds each remove changes; together they halve V60's while a louder room shows in about 5 s.
- N was taken over the 3-pause form for speed and fewer late cases, at 0.1 change a minute more at 20 dB. The lowering clears up to 3 s sooner and costs nothing.
- **People who hardly pause** (stream without gaps): V60 and N judge only 12 to 18 % of updates, and show nothing in the rest, as now. Where judged, N calls a
  30 dB room noisy in 2.9 % against 1.0 % (22 speakers) and sees a change in 8 s against 50 s (17 speakers). Too few for a criterion; reported.

### The offset: what it is
Live minus saved with no constant, mean over speakers (80 Common Voice explore; 20 LibriSpeech explore speakers the +1.36 was read on):

| Part (dB) | Common Voice | LibriSpeech |
|---|---|---|
| Vowel frames measured in short pieces | -0.23 | -0.35 |
| Vowel frames the live path leaves out | +0.69 | +0.94 |
| Voiced sounds that are no vowel token (63 and 61 % of its frames; 1.92 and 2.44 dB under the vowels) | **-1.23** | **-1.52** |
| The 6 s window | -0.03 | -0.00 |
| **Sum** (SD between speakers) | **-0.79** (0.71) | **-0.93** (0.86) |

- **Cause.** The saved take averages vowels; the live row cannot know them and averages every voiced sound, which reads lower. The constant stands for that gap.
  It is not an error in the app: its readings equal the study's (`live-breath-noise-real-results.md`).
- **Why +1.36 is too much here.** It is the **median** of 20 LibriSpeech speakers without the gate. Their mean is 1.05: 0.32 dB of the offset. On Common Voice the
  same figure is 0.81: 0.24 dB. The gate: 0.02 dB. Together 0.57 dB, the offset on these speakers. With 20 speakers the constant is only known to about
  0.4 dB, so chance and a real difference between the corpora cannot be told apart: LibriSpeech's own confirm read +0.12 dB with +1.36.
- **The new constant:** the mean of three sets of Common Voice speakers, 0.676 (80), 0.66 (79) and 0.786 (80), weighted: 0.708, so **0.71**. A slope is not needed:
  saved on live has slope 1.00 here. Readings more than 2.6 dB from the saved take: 3.7 % now, 2.0 % with 0.71.
- **Cost:** on LibriSpeech's confirm speakers 0.71 would read about 0.5 dB low. Common Voice (people's own microphones at home) is nearer to the app's use.

## Criteria (primary; one set; `bench/livebreath4/criteria4.py`)
Bound: mean over speakers + 1.645 SE. Bias: |mean| + 1.96 SE. Every criterion needs at least 60 speakers, or it is not met.
Power: 4000 simulated studies of 160 speakers drawn by sex from the 80 explore speakers. The last column is the worst true value a study of this size still
passes 80 % of the time.

| | Measure | Limit | Explore mean (SD) | Power | 80 % up to |
|---|---|---|---|---|---|
| **A1** | N sets later than 15 s after the rise, or never: share of speakers, each of room, babble, hum, tone | <= 15 % | 4.8, 0, 0, 0 % | 1.00 each | 12.5 % |
| **A2** | N clears later than 15 s after the fall, or never: the same four | <= 15 % | 3.2, 3.7, 2.5, 2.5 % | 1.00 each | 12.5 % |
| **A3** | Changes a minute, N minus V60, steady 20 dB (the four kinds together): bound | <= 0 | -0.50 (0.99) | 1.00 | -0.19 |
| | the same at 30 dB; at 15 dB | <= +0.25 each | -0.31 (1.22); -0.14 (0.51) | 1.00; 1.00 | +0.01; +0.15 |
| **A4** | Share of updates on the wrong side, N minus V60, steady 30 dB; 15 dB: bound | <= +2 points each | -0.1 (2.1); +0.3 (3.8) | 1.00; 1.00 | +1.6; +1.3 |
| | the same at 20 dB | <= +3 points | +1.1 (5.6) | 0.99 | +1.9 |
| **A5** | Share of updates called noisy, N minus V60, clean speech: bound | <= +2 points | +0.1 (1.8) | 1.00 | +1.6 |
| **B1** | Clean bias, live minus saved with +0.71: bias | <= 0.35 dB | -0.08 (0.71) | 1.00 | ±0.19 |

Every A together 0.99; all 0.99. No limit is used that is not in this table.

**Why these limits**
- **A1, A2:** a notice within two or three sentences (15 s) still lets a person act on it, or trust the reading again. One speaker in seven late is the most we
  accept; now nearly all are.
- **A3:** a pill that changes back and forth is not believed. The new rule must flicker less than today at the level nearest the threshold, and elsewhere by
  no more than one change in 4 minutes.
- **A4, A5:** 2 points is 1.2 s a minute of a value hidden or shown wrongly, which a person will not notice next to the 50 s a room change costs now. At 20 dB the
  threshold runs through the rooms (median voice over noise about 28 dB), where either state is defensible, so 3 points. **That limit was 2 points until
  its power came out at 0.64; it was raised then, on explore, before any confirm audio was scored.**
- **B1:** 0.35 dB is half the limit of the earlier studies and a seventh of the band; a shift of that size rarely changes the word shown.

**Reported, no limit:** median set and clear times, share of the louder minute not yet called noisy, each kind apart, the stream without gaps, B1 by sex.

## What ships
- **Every A passes:** N replaces V60 for breathiness, as one unit in `crates/dsp` with the state read from it by the app. Resonance may reuse the unit; its
  own noise limit still needs its own check.
- **Any A fails:** V60 stays. Nothing is tuned on these speakers.
- **B1 passes:** the constant becomes +0.71 dB. **B1 fails:** +1.36 stays and the offset stays documented.
- A and B are decided separately: neither uses the other. Shipping is a later stage with its own review.

## Predictions

| | Expected |
|---|---|
| A1 | room 3 to 9 %, others 0 to 3 % late; median set 4 to 6 s (V60 50 to 58 s) |
| A2 | 1 to 6 % late; median clear 3.5 to 6 s |
| A3 | 20 dB -0.7 to -0.3; 30 dB -0.5 to -0.1; 15 dB -0.25 to 0 |
| A4 | 20 dB +0.3 to +2.0 points: **the likeliest failure**; 30 and 15 dB -0.4 to +1.0 |
| A5 | -0.2 to +0.5 points |
| B1 | mean -0.15 to +0.10 dB |
| Every A; B1; both | 93 %; 97 %; 90 % (lower than the simulation: the rule was picked on the same speakers) |

## Rule for the confirm run
- `live-breath4.yml`, stage `confirm`, once. `guard4.py` refuses a second attempt, a run after a confirm artifact exists or after the results document holds the line
  `Confirm run (scored once):`, and any change to a file in `bench/livebreath4/frozen4.json`. If main has moved on in a frozen path, run it from a branch at the frozen commit.
- A run that stops before the `confirm` job has scored anything (a failed download) may be started again as a new run; that is reported.
- Per-speaker figures stay in the private release `cv-livebreath4`. No cell under 10 speakers is printed.

## Limits
- Read sentences joined with digital silence, noise mixed digitally, room changes that happen at once. Phones' own noise suppression is not tested.
- The confirm noise is the same 15 recordings as on explore, at other places by the speaker's hash, so it says little about other rooms; the five rooms and two
  babble recordings added after the pick are the only check of that.
- Explore power assumes confirm speakers like the explore ones; the "80 % up to" column shows the room left if they are not.
- "New" means a new id, no shared clip and no matching voice at the embedding threshold; someone could still be in twice.

# Amendment 1 (2026-12-23), after an independent review, before any confirm audio was scored

The text above is unchanged. Where this section differs, this section holds. The review asked for a fix before the confirm run; all of the work
below used the explore speakers and synthetic input. The confirm speakers' clips have still only been cut out and compared by embedding.
Output: `bench/livebreath4/results/explore_d` to `explore_g`, `power_amended.txt`. Traces: run 51208244636. Scores: 51213457762, 51214088310, 51215304521, 51216363289.

## What was wrong, and what changed
1. **Rule N took loud breaths for a louder room.** Its 0.3 s pauses can be in-breaths. On synthetic levels (phrases without any closure, a breath 15 or 20 dB under the
   voice after each, a real pause every 4 or 8 phrases) it called a quiet room noisy 46 to 62 % of the time; V60 never. On real explore speech with breaths put in: up to 12.8 %,
   and 2.1 changes a minute against 0.16. **N is withdrawn and replaced by N2.**
2. **Changes were counted before the app's own 1 s hold.** Everything is now read on what the app shows: nothing, "Too noisy" or a reading, each once it has held for 1 s
   (`Settle` in `Live.svelte`). The gain in steadiness claimed above ("halve V60's") mostly disappears: the hold already removes it.
3. **The once-only guard could be stepped around.** See "Confirm run".

## The new pick: N2
Name in the code `P3:0.3:4:j6:l6:q12/0.01/3:s1:h2` (`room::N`). As N, except:
- The floor is raised only when each of the last **3** pauses (not 2) is more than 6 dB louder than the minute's floor, **and all but the quietest 1 % of the frames of the last 12 s are
  more than 3 dB louder than it.** A louder room lifts every frame. A breath lifts only its own: the silent edges around it and the closures inside words still fall to the room.
- The floor is lowered when each of the last 3 pauses is more than 6 dB quieter. 27 and 29 dB stay.

The price is time: "Too noisy" shows after about 13 s, not 5 s.

## Breaths in the study
- **Levels.** Measured in-breaths are, against the 2 s of speech on each side, 28 to 29 dB softer on average in two corpora of read speech, 28 and 16 (SD 8) in two of spontaneous
  speech; 0.29 to 0.44 s long, with silent edges of 23 to 96 ms on average, sometimes missing (Trouvain, Werner, Moebius, "An acoustic analysis of inbreath noises in read and spontaneous
  speech", Speech Prosody 2020, 20 speakers, tables 2 and 3). So 25 dB is loud for reading, 15 to 20 dB is what the loudest corpus shows, 10 dB is a stress. We found no measurement on phones held close.
- **Noise:** noise through resonances near a schwa's (600, 1600, 2700 Hz), a half-sine rise and fall, 0.3 to 0.6 s, one level per stream (10, 15, 20, 25 dB under the voice). Synthetic, not recorded breaths.
- **Streams**, in a room 40 dB under the voice, 2 minutes: *own pauses* (clips as recorded, a breath after each); *no pauses, silent edges* (clips cut to their speech, a breath with 50 ms of silence on each side, every fifth
  join a 0.8 s pause); *no pauses, no edges* (the same without the silence: harsher than measured). Also a room change (30, 15, 30 dB) under breaths of 20 dB with edges.

| Shown "Too noisy" in the quiet room, % of shown updates / changes to or from it a minute | V60 | N | **N2** |
|---|---|---|---|
| Own pauses, 15 dB; 20 dB | 1.7 / 0.03; 1.9 / 0.05 | 2.1 / 0.06; 2.2 / 0.07 | 1.8 / 0.04; 1.7 / 0.07 |
| No pauses, silent edges, 15 dB; 20 dB | 0.0 / 0.01; 0.6 / 0.11 | 2.3 / 0.35; 5.6 / 0.89 | **0.1 / 0.03; 0.8 / 0.14** |
| No pauses, no edges, 15 dB; 20 dB | 0.0 / 0.01; 1.4 / 0.16 | 3.6 / 0.53; **12.8 / 2.05** | 0.9 / 0.17; **3.1 / 0.63** |

Breaths of 10 dB are too loud to pass for a pause, and those of 25 dB too soft to read as a noisy room (N2 under 0.2 % without pauses): reported, no criterion.
**What stays open:** with neither edges nor closures (the synthetic case) N2 is still fooled for much of the time. A rule that only sees levels cannot tell that case from a noisy room.

## Explore on shown states (80 speakers, 15 recordings; "late" now means after **20 s** or never)

| | V60 | N | **N2** |
|---|---|---|---|
| Set, median s: room / babble / hum / tone | 56.8 / 54.0 / 54.0 / 54.2 | 6.2 / 5.0 / 5.5 / 5.7 | **13.0 / 12.6 / 13.0 / 13.0** |
| Set late, % | 95 / 96 / 96 / 96 | 5 / 1 / 0 / 0 | **19 / 4 / 1 / 3** |
| Missed: a reading still shown from 15 s after the rise on, % of shown updates | 91 / 85 / 76 / 64 | 7 / 3 / 0 / 0 | **28 / 5 / 0 / 0** |
| Clear, median s | 4.9 / 8.4 / 8.5 / 8.6 | 4.8 / 6.2 / 6.6 / 6.6 | 5.0 / 7.6 / 8.0 / 8.0 |
| Clear late, % | 2 / 1 / 3 / 1 | 3 / 3 / 4 / 3 | 3 / 3 / 4 / 3 |
| Room change under breaths: set median; late; missed | 50.0 s; 100; 75 % | 5.0 s; 3; 7 % | **12.2 s; 6; 17 %** |
| All changes a minute, steady 30 / 20 / 15 dB | 1.36 / 1.50 / 1.55 | 1.34 / 1.41 / 1.51 | 1.33 / 1.29 / 1.50 |
| Wrong side, steady 30 / 20 / 15 dB, % | 2.0 / 7.0 / 1.5 | 2.0 / 8.1 / 1.8 | 1.9 / 8.0 / 2.0 |

Changes a minute (room / babble / hum / tone), V60 then N2: 30 dB 1.21, 1.25, 1.41, 1.59 then 1.16, 1.23, 1.42, 1.53; 20 dB 2.19, 1.69, 0.98, 1.17 then 1.70, 1.27, 1.00, 1.20; 15 dB 1.61, 1.19, 1.24, 2.18 then 1.49, 1.11, 1.24, 2.18.
About one a minute is the start of each one-minute stream and gaps without a value, the same for every rule.

- **Real rooms are the weak place:** 19 % late (washing machine 38 %, a meeting 18 %, the four other places full of voices 0 %; recordings with at least 10 speakers).
- **How many rules were compared:** 181 settings in all rounds of explore, all on these 80 speakers. Explore figures and power are therefore on the good side.
- Other ways tried: pauses of 0.6 s (32 % late in rooms), 5 pauses (24 %; hum and tone 19 and 24 %), level pauses, pauses that agree, a quiet tail of 4 to 15 s, 0 to 5 %. A shorter tail (8 s) sets in 10 s
  but gives 4.3 % in the hardest breath stream; 14 s gives 2.5 % and 24 % late in rooms.

## Criteria (these replace the table above; `criteria4.py`)
Bound as before. **Shares (A1, A2, A8) are now the upper end of the one-sided 95 % Wilson interval,** not the point estimate. A criterion with fewer speakers than its floor is not met; the run prints how many
were left out and why. Any update whose figure differs from the app's own, or fewer than 160 speakers, fails the whole run.

| | Measure (N2; shown states) | Limit | Fewest speakers | Explore mean (SD) | Power | 80 % up to |
|---|---|---|---|---|---|---|
| **A1** | Set later than 20 s, or never: rooms | <= 35 % | 90 | 19.4 % | 0.99 | 24.5 % |
| | babble; hum; tone | <= 15 % each | 120 | 3.7; 1.3; 2.5 % | 1.00 each | 8.4 % |
| **A2** | Cleared later than 20 s, or never: rooms; babble; hum; tone | <= 15 % each | 90; 120 | 3.2; 2.5; 3.7; 2.5 % | 1.00 each | 8.0; 8.4 % |
| **A3** | All changes a minute minus V60, steady 20 dB | <= 0 | 120 | -0.21 (0.37) | 1.00 | -0.07 |
| | 30 dB; 15 dB | <= +0.10 each | 120 | -0.03 (0.36); -0.05 (0.18) | 1.00; 1.00 | +0.03; +0.07 |
| **A4** | Wrong side minus V60, points: 30 dB; 15 dB | <= +2 each | 120 | -0.2 (1.4); +0.6 (2.2) | 1.00; 1.00 | +1.7; +1.6 |
| | 20 dB | <= +3 | 120 | +1.0 (5.3) | 1.00 | +2.0 |
| | all levels, rooms at least 3 dB from the line | <= +2 | 120 | +0.1 (0.3) | 1.00 | +1.9 |
| **A5** | Noisy share minus V60, clean speech | <= +2 points | 100 | 0.0 (0.0) | 1.00 | +2.0 |
| **A6** | Breaths of 15 and 20 dB, own pauses and silent edges: noisy share minus V60 | <= +2 points each | 120 | -0.2 to +0.1 (0.4 to 2.0) | 1.00 each | +1.6 to +1.9 |
| | the same: changes a minute minus V60 | <= +0.25 each | 120 | +0.01 to +0.04 (0.11 to 0.51) | 1.00 each | +0.15 to +0.23 |
| | without edges, 15; 20 dB: noisy share minus V60 | <= +5 points each | 120 | +0.8 (3.5); +1.7 (5.0) | 1.00 each | +4.3; +4.0 |
| | the same: changes a minute minus V60 | <= +1 each | 120 | +0.16 (0.55); +0.48 (1.06) | 1.00 each | +0.89; +0.79 |
| **A7** | People who rarely pause, room 30 dB: noisy share minus V60 | <= +5 points | 25 | 0.0 (0.0), 18 speakers | 0.99 | see below |
| **A8** | New places: set later than 20 s, or never | <= 35 % | 90 | rooms stand in: 19.4 % | 0.99 | 24.5 % |
| | changes a minute; wrong side, minus V60, the three levels together | <= +0.25; <= +3 points | 120 | -0.21 (0.40); +1.0 (6.7) | 1.00; 0.99 | +0.17; +1.7 |
| **B1** | Clean bias with +0.71 | <= 0.35 dB | 120 | -0.08 (0.71) | 1.00 | ±0.19 |

Every A together 0.97; all 0.96 (4000 simulated studies, floors included).

**Why these limits, where new or changed**
- **20 s, not 15 s:** N2 needs 12 s of evidence, so 15 s left no room. It is about four read sentences; today it is about 55 s. **Changed on explore, after seeing the times.**
- **A1 rooms 35 %:** a sound that comes and goes (a washing machine) keeps falling quiet. At worst one person in three is served late, no worse than nearly everyone today. Also set after seeing 19 %.
- **A3:** at 30 and 15 dB one more change in 10 minutes is the most allowed; +0.25 had no reason behind it.
- **A4 at 20 dB stays 3 points.** The reason given above (1.2 s a minute) supports 2, not 3; what supports 3 is only that either state is defensible at the line. The run also prints whether 2 would have passed.
  The new limit of 2 on rooms at least 3 dB from the line covers the cases where there is a right answer.
- **A6:** 2 points as A5: a quiet room must not be called noisy because someone breathes. Without edges, a case harsher than measured, 5 points is 3 s a minute, and one more change a minute at most.
- **A7 is the stop for people who rarely pause.** If it is not met, or fewer than 25 such speakers have a surely quiet room, N2 does not ship without a further check. All 18 explore speakers showed no difference, so its
  power cannot be judged well: with the spread N had (14 points) it would pass 80 % of the time only for a true difference near -1 point.

## The new places (A8)
Three DEMAND recordings that explore never used, channel 1, same CC BY 4.0 terms: a field, a bus, a car. They have only been downloaded and hashed; nothing was mixed, played or measured. One per speaker by hash, at 30, 20 and 15 dB and as a
room change. Their power is a guess from the ten rooms.
The other 15 recordings are the ones used on explore, shared between speakers. A pass there holds **for new speakers in these 15 recordings; it is not evidence about other rooms.** A8 is a small piece of such evidence: three places.
Results per recording are printed only with at least 10 speakers. All 18 files are checked against `noise.sha256`.

## The clean offset: corrections
- **The corpora do differ.** LibriSpeech's 60 confirm speakers need about +1.24 dB, the three Common Voice sets 0.71, four to five standard errors apart. The sentence that chance and a real difference "cannot be told apart" is withdrawn.
  Of the 0.57 dB on these speakers, the median-for-mean part (0.32) is chance of that small sample; the rest is mostly the corpus.
- **0.71 is a choice of corpus.** It is made because Common Voice speakers use their own microphones, as the app's users do. It is unverified on phones. LibriSpeech-like voices would read about 0.5 dB low.
- **"A slope is not needed" was wrong as put.** The error depends on the person's level. Live minus saved, by thirds of the saved value from low to high: -0.41, -0.82, -1.13 dB; with +0.71: **+0.30, -0.11, -0.42**. So a clear voice still reads
  low and a breathy one high. (Part of this is the saved value's own error, which appears on both sides.) No slope is proposed: it would need its own check. The thirds are reported on confirm.
- **In rooms**, 30 dB, against the clean saved take: with +0.71 room -0.26, babble -0.45, hum -0.35, tone +0.17 dB, -0.22 together; with +1.36 +0.39, +0.20, +0.30, +0.82, +0.43 together. So +0.71 is nearer overall, but not in babble. Reported on confirm, no limit.

## Small corrections to the text above
- "53 to 57 s": V60's medians there are 52.9 to 55.8 s before the hold, 54.0 to 56.8 s as shown.
- "12 to 18 % of updates" for people who hardly pause: a state is shown in 11 % of the updates without noise and 16 % in a 30 dB room.

## Confirm run (replaces "Rule for the confirm run" where it differs)
- The guard runs before anything is prepared and **again as the first step of the job that scores**, so "Re-run failed jobs" meets it. A second attempt is always refused.
- Before anything is judged, a marker is written to the private release (a second write fails) and an artifact `live-breath4-confirm-started` is made. Either one stops every later run. Figures go to a file and are printed only after it is uploaded.
- Confirm runs share one concurrency group: a second dispatch waits, then is refused.
- The guard's code, `frozen4.json`, this registration and the results document are read from main, not from the branch that is run. If anything cannot be read, it refuses.
- A run that stops before the marker may be started again as a new run, and that is reported. After it, never.
- `guardtest` (a stage that reads no audio) puts each reason into the real state and must see it refused.
- Build with `--locked`. The rule, limits and code are frozen by this hash:

`frozen4.json` sha256: `cb67e8c53f548711f4e45d9653a077450648e1ca69e7982149ee1dd50227f0e1`

## What ships
As above with N2 for N: every A including A6, A7 and A8, or V60 stays. B1 alone decides the constant. Nothing is tuned on the confirm speakers.

## Predictions
| | Expected |
|---|---|
| A1 | rooms 14 to 27 % late, the likeliest failure; the others 0 to 7 %; median set 12.5 to 14 s |
| A3 | 20 dB -0.35 to -0.10 |
| A4 | 20 dB 0 to +2 points; 2 would have passed: 55 % |
| A6 | silent edges and own pauses within 0.5 points of V60; no edges, 20 dB: +0.5 to +3 points |
| A7 | -1 to +3 points; met: 85 % |
| A8 | 10 to 35 % late; met: 70 % |
| B1 | mean -0.15 to +0.10 dB; met: 97 % |
| Every A | 60 % |

# Note 1 (2026-12-23), after the second independent review, before the confirm run

The review's verdict: run as registered. The text above, the rule, the limits, the code and `frozen4.json` are unchanged. This note adds a recovery rule and limits that the text above understates.

## If the run breaks after the start marker
If the start marker exists but no confirm figure ever became visible to anyone (for example a speaker-count or mismatch check fails, or the upload fails), the same frozen judge may be run once more on the same stored traces, and that is reported.
If any figure was visible, there is no second run. The guard refuses every later run by itself, so such a rerun is a separate, reported step that needs the coordinator's word first.

## "No edges" is not harsher than what happens
The text calls the breath stream without silent edges "harsher than measured". It is plausible in an echoing room with loud breaths: echo fills the silent edges and the closures inside words that N2 relies on. The sentence under "What stays open" therefore reads:
with neither edges nor closures, **or where echo fills them,** N2 is still fooled for much of the time.

| Synthetic levels, quiet room, % of shown updates "Too noisy" | V60 | N | N2 |
|---|---|---|---|
| The reviewer's levels: breaths 20 dB under the voice, echo of 0.2 to 0.3 s | 0 to 37 | | **33 to 46** |
| The reviewer's levels: breaths 28 dB under the voice, the same echo | 0 to 10 | | 0 |
| Ours: breaths 15 or 20 dB under, neither edges nor closures, no echo; a real pause every 4; every 8 phrases | 0; 0 | 49; 72 | **20; 57** |
| Ours: the same with edges, closures or both, no echo | 0; 0 | 5 to 50; 28 to 73 | 0; 0 |
| Ours: the same with edges, closures or both, echo of 0.2 or 0.3 s | 0; 0 | 49 to 50; 72 to 73 | **21 to 22; 57 to 58** |
| Ours: breaths 28 dB under, any of these | 0; 0 | 0; 0 | 0; 0 |

"Ours" are the levels of the unit test `breather`, mean of 4 seeds, 60 phrases each, with the app's 1 s hold, echo as an exponential decay (time to fall 60 dB); run once for this note, not part of the study. The amendment's 46 to 62 % for N is one draw of the same case.
The study's streams have no added echo, so A6 does not cover this.

## Another limit: noise that comes and goes
One loud background talker or a TV can switch N2 on and off. The reviewer's synthetic case: noisy 26 % of the time, 1.0 change a minute, V60 never. Ours, a sound 15 to 25 or 20 to 30 dB under the voice, on and off for 15 or 20 s each: N2 15 to 33 % and 2.7 to 3.8 changes a minute, V60 2 to 8 % and 0.1 to 0.3;
on and off for 10 s or less, N2 as V60. While the sound is on the room is noisy, so part of that share is right; the switching is the cost. **No criterion covers it.**

## What B1 shows and does not
B1 shows only that the average is nearer on clean Common Voice speech. Live minus clean saved, dB, from `explore_g_amended_rule.txt`:

| | room 30 | room 20 | babble 30 | babble 20 | highest third of saved, clean |
|---|---|---|---|---|---|
| +1.36 (now) | +0.39 | +0.26 | +0.20 | -0.09 | +0.23 |
| +0.71 | -0.26 | -0.39 | -0.45 | -0.74 | **-0.42** |

So 0.71 is worse in babble and in rooms at 20 dB, a little better in rooms at 30 dB, and the highest third gets worse in size. In hum and tone 0.71 is nearer at 30 dB.

## Disclosures
- A7's floor went from 30 to 25 speakers after a scoring on explore (its power was 0.90 with 30, 0.99 with 25).
- A 15 % limit for rooms in A1 had power 0.007 for the candidate before N2 (17.7 % late). It was then raised to 35 %. N2, 19.4 % late on explore, would not have met 15 % either.
- "Every A 0.97" is the power if the confirm speakers are like the explore speakers the rule was chosen on. It is not a forecast. The forecast is 60 %.
- Failed runs of this round, none on confirm speakers: trace 51203319592 (new noise files not yet pinned), scores 51208306066 (`power` on traces without the breath streams) and 51214634363 (a missing value in the table by recording), guard test 51216914636 (the freeze was not renewed yet).
