# Live resonance without averaging: what one vowel at a time looks like (2026-12-22)

**Exploratory. It decides nothing registered**, and no registered result or text changes. The owner decided on 2026-12-22 to show live resonance fast and unsmoothed ("Showing the live unreliable one is fine since the user can see it move and get a sense that it's unreliable"). This study asks what they would then see: a wobble, or something that looks like a real change.

## Short answer

- **In running speech it wobbles.** One vowel scatters by about ±10 % (SD), and neighbouring vowels are nearly independent (correlation 0.02-0.06), so it reads as jitter and not as drift.
- **It misleads in three situations**: a noisy room (looks brighter), repeating words with one vowel (up to about 12 % between "aw" and "oo"), and changing the vowel you hold.
- **Held vowels hardly work** with the shipped labeller: mostly no reading at all.
- **Recommended reading**: one dot per vowel, no average, dropping a vowel whose two halves (formants, harmonics) disagree by more than 15 %, and nothing while the room is too noisy.

## Method

One value per vowel from the shipped labeller and `LiveReso`'s measurement, already corrected for the vowel. Tool: `bench/livevowel/raw/` (`raw_prep.py`, `raw_score.py`, `raw_guard.py`, `test_raw.py`), workflow `live-reso-raw.yml`. Explore speakers only (guard: no confirm or locked speaker): 20 LibriSpeech (clean reading), 20 Common Voice 26.0 (phone reading), 14 EdAcc (free speech in video calls), 40 held-vowel sessions of the Saarbrücken Voice Database, and synthetic sounds. We have no free speech recorded on phones; EdAcc through 16 kbit/s Opus stands in for it (level −0.1 %, all dots kept).

Runs: 51121782285 (first dots), 51126454026 (their score), 51127051100 (second dots; its held arm failed on sessions without a sentence), **51131294216** (held arm again, final score; the figures below). Per-speaker dots stay in the private release `cv-livereso2`.

## Running speech

| | Clean reading | Phone reading | Free speech |
|---|---|---|---|
| Dots per second (per voiced second) | 1.3 (2.1) | 0.8 (1.7) | 0.7 (1.2) |
| Gap between dots, median / p90 | 0.5 / 1.8 s | 0.5 / 3.1 s | 0.8 / 3.2 s |
| Longest gap, median (worst) speaker | 4 (7) s | 6 (not given: one Common Voice speaker's) s | 9 (14) s |
| Start of the vowel to the value, p50 / p95 | 0.24 / 0.32 s | 0.24 / 0.32 s | 0.24 / 0.35 s |
| Scatter of one dot, steady speaker (SD) | 10.1 % | 11.1 % | 10.9 % |
| Dots more than 10 % / 20 % off | 25 / 7 % | 29 / 8 % | 29 / 9 % |
| Median of last 3 / 5 (SD) | 6.1 / 4.7 % | 6.6 / 5.2 % | 6.9 / 5.4 % |
| Last 1 / 3 s (SD) | 7.7 / 5.3 % | 8.9 / 7.2 % | 9.4 / 7.5 % |
| Wrong vowel label | 16 % | 24 % | 38 % |

**A real change shows in the cloud, not in one dot.** A synthetic 10 % shift moves the dots by about 7 % (5 % by 3 %), less than one dot's scatter. But dots above the person's own middle go from half to about 8 in 10 (5 %: 7 in 10). After a step, the first dot comes in 0.2 s; the median of the last 5 is half way after 1 s in reading and 4 s in free speech (p90 6-9 s). Pitch alone (×0.7, ×1.4) moves it by 1 % or less.

**Where the scatter comes from**: 80-87 % is the single short measurement and the neighbouring sounds, 9-15 % the person's own vowels, 0-6 % vowels everyone shares, 0-5 % wrong labels. Perfect labels do not lower the scatter; they give 1.3-1.9 times as many dots.

## Does it mislead?

| Situation | What happens | Fix |
|---|---|---|
| "ee" always bright? | No: −0.7 / +0.1 / +2.1 % | None needed |
| "oo" and "aw" | "oo" +3 to +8 %, "aw" −4 to −11 %; "aw" to "oo" +7 to +12 %. Ordinary text mixes them; a drill on one vowel does not | Dropping both gains little in ordinary speech. Compare the same words |
| Noise, 20 dB below the voice | **+2 to +3 %**: as many dots above the middle as a real 5 % change | "Too noisy". The filter below cuts it to +0.5 to +1.9 % |
| Noise, 10 dB below the voice | **+3 to +6 %** and only 6 in 10 dots left | "Too noisy" (the breathiness gate, 28 dB, already covers both) |
| Silence, white and pink noise, hum, breaths, typing, whistle | No dots on synthetic sounds. Weak evidence for hum: steady synthetic vowels hardly gave any either | |

**The one simple fix worth having**: drop a dot when its formant half and harmonic half differ by more than 15 %. Scatter falls to 7.5-8.0 %, 67-74 % of the dots stay, and real changes still show (a 10 % shift reads 7.4-7.6 %). Label confidence, vowel offsets, leaving out vowels, and clipping values beyond 25 % did less.

## Held vowels

| Shipped labeller | "ah" | "ee" | "oo" |
|---|---|---|---|
| Held on its own: holds with no dot | 26 of 40 | 5 of 40 | 37 of 40 |
| Held after a few sentences: holds with no dot | 11 of 38 | 2 of 38 | 22 of 38 |
| ... share of the hold with a reading | 19 % | 9 % | 3 % |
| Scatter inside a hold, vowel known | 4 % | 4 % | 12 % |
| A 10 % shift reads, vowel known | +9 % | +10 % | −5 % (unusable) |

The labeller compares each sound with a running average, and a held vowel becomes its own average, so the readings stop. Labels hardly ever flip; the reading vanishes, it does not jump. The measurement itself is good for "ah" and "ee". Going from "ah" to "ee" is 0 % on average but ±9 % per person, and to "oo" +21 % (±22), so **changing the held vowel looks like a real change**. Today's code also reports a run only when it ends; a hold needs values from its start.

## Recheck with the next labeller

A labeller that decides once per whole vowel is in training. Interim figures from that study: about twice as many usable vowels on phones, about 0.1 s of lag, and work on held sounds. Recheck with it: dots per second and gaps, wrong labels, everything about held vowels, sounds that are not speech, and the 15 % filter on vowels as short as 30 ms. The scatter of one vowel, the noise effect and the differences between vowels come from the measurement, so they should stay.

Not measured: free speech recorded on phones, cost on a phone, and people changing their resonance on purpose.

Data: LibriSpeech and Saarbrücken Voice Database (CC BY 4.0), Common Voice 26.0 (CC0), EdAcc (CC BY-SA 4.0).
