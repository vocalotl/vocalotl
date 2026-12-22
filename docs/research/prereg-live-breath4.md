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
