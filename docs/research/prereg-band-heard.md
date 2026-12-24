# Pre-registration: which measurements Heard as can use on a narrow-band recording (2026-12-23)

Registered and committed before any take of this study was built or measured. Code: `bench/bandheard/` (speakers `speakers.py`, takes `readings.py`, versions `versions.py`, measuring `measure.mjs`, scoring `score.py`, tests `test_score.py`), workflow `.github/workflows/band-heard.yml`: one dispatch builds, measures and scores. Results go to `docs/research/band-heard-results.md`. Scored once.

## Question

A microphone or link that cuts high sounds changes the vowel and "s" measurements, and a voice heard as feminine can come out masculine. Which of the model's seven measurements can Heard as still use on such a recording? "None" is a possible answer: then the app gives no estimate when its check finds a band end under 5 kHz.

## What was seen before

- Two made-up test recordings of the app (`app/tests/fixtures`), used to write the code. With all seven, the phone band moved both from about +1 to -0.9; with pitch only, to about +0.6. Pitch only moved by at most 0.01 under the other filters. **The app's check found nothing under either gentle filter at 3.4 and 3.9 kHz.**
- `docs/research/recording-problems-results.md`: resonance shifts by more than its noise limit with a band end of 4 kHz or less.
- On the pooled values of the map voices, pitch and vowel measurements alone put 17 % of voices at least 0.75 apart; for 68 % of those, pitch only differs from all seven by more than 0.4. So pitch only is expected to fail criterion 4 below. The criterion stays, because it stands for people whose pitch and resonance do not go together, which includes many who train their voice.

## Voices

Development speakers only (folds 0 to 4), none in a locked list (`bench/real/lists.py`), none in `exclusions.json`: VCTK 66 (microphone 1, 48 kHz), LibriSpeech 156 (every such speaker of dev-clean, dev-other, test-clean and test-other by their fold in `data/splits/m3_speakers.json`, and 40 per label of train-clean-360 by seeded hash), Common Voice 26.0 development session speakers (folds 0 to 3; about 500, private). Labels are the corpora's. The model was fitted on these speakers too; that matters little here, since each take is compared with itself.

One **long** take per speaker (at least 34 s, about one reading of an app text; VCTK the six Rainbow sentences) and one **short** take (the first units of the same reading, at least 15 s; VCTK three sentences).

Left out: a speaker's take when the app does not accept its full-band version, when that version is "less certain", or when the check finds a band end under 7.5 kHz in it.

## Versions

| Version       | Made by                                                                       | Stands for                          |
| ------------- | ----------------------------------------------------------------------------- | ----------------------------------- |
| full          | the take at its own rate                                                      |                                     |
| 3.4 phone     | 8 kHz sampling, 300 to 3400 Hz, G.711 coding                                  | a phone call, old headset profile   |
| 3.4 gentle    | 24 dB per octave from 3.4 kHz                                                 | a dull or covered microphone        |
| 3.9 link      | 8 kHz sampling and back                                                       | a narrow-band Bluetooth headset     |
| 3.9 gentle    | 24 dB per octave from 3.9 kHz                                                 |                                     |
| 4.7 steep     | linear-phase low-pass at 4.7 kHz                                              | just under the app's 5 kHz limit    |
| 5.5 steep, 7 steep   | the same at 5.5 and 7 kHz                                              | band ends the app lets pass         |
| 5.5 gentle, 7 gentle | 24 dB per octave from 5.5 and 7 kHz                                    |                                     |
| 8 bluetooth   | 16 kHz sampling, mSBC coding                                                  | a wide-band Bluetooth headset; reported, not used for a decision |

Every version is given to the app at the take's own rate.

## Measuring

The app's own code (`analyzeTake`, `cueVector`, `scoreVector`, `takeHeard`) with its shipped WebAssembly and model file, unchanged. A measurement is left out as the model already treats a missing one. The five sets, most measurements first:

1. all seven (today)
2. without "s"
3. without "s" and resonance
4. without "s", resonance and vowel brightness (pitch and vowel spread are left)
5. pitch only (pitch, upper pitch, pitch variation)

"Also without the other vowel measurements" and "pitch only" are the same set, since the model has three pitch and four vowel measurements.

**Shift** = position on the Heard as scale (-1 typical masculine, +1 typical feminine; held to ±1.5 as drawn) of the version with a set, minus the position of the **same take at full band with all seven**. So the shift holds both what the band did and what leaving out did.

## A set is usable for a version when all of these hold, for long and for short takes

1. **Small shift.** In each label group at least 90 % of the takes stay inside the range the app shows for the full-band take (which is meant to hold 90 % of new takes), and the lower end of the 95 % interval of that share is at least 85 %.
2. **No push.** In each label group the 95 % interval of the median shift lies within ±0.10, half of what the app calls the middle (±0.2).
3. **Few change side.** Changing side = beyond ±0.2 on one side at full band and beyond ±0.2 on the other in the version. At most 2 % of all takes and at most 4 % of each label group.
4. **Voices whose pitch and vowels disagree.** Takes whose full-band position from pitch only and from the four vowel measurements only are at least 0.75 apart, both groups together: at least 80 % stay inside the full-band range. Judged with at least 50 takes. With fewer, only "all seven" can pass.

Criterion 3 is judged only where its limit is at least 10 people, so that a failed criterion never tells of fewer.

**Each measurement on its own** (whether the number may be shown and used): in each label group at least 95 % of its shifts lie within its noise limit in the app (at least 10 people outside are needed to fail), and the 95 % interval of the median shift within a quarter of that limit.

## Decision

For a band end **under 5 kHz** (versions 3.4 to 4.7) and **from 5 to 8 kHz** (5.5 and 7): the first set in the list above that leaves out every measurement that fails on its own in any of the versions, and that is usable in all of them. If there is none: no estimate. Each set is a test against limits fixed here and the order is fixed; no other set is tried for the decision.

Then the rule is applied as the app would, by what its **own check finds** in each version (nothing found, or no pause to check: all seven). Criteria 1 to 3 on that result say whether people are safe end to end. If a version fails there because the check does not find the band end, the result page says so: no set can mend that, the check has to.

## The range

For each class and set: the least factor on the width of the shown range, around the version's position, that holds the full-band position of 90 % of one half of the people; and the share it holds in the other half. If a set is chosen and its factor is above 1, the range is to be drawn that much wider. A factor is trusted if the other half holds at least 85 %.

## Statistics

People are resampled for medians (2,000 draws, seed 20261223); Wilson intervals for shares. Corpora are pooled. Common Voice: takes and per-take values stay private; counts are rounded down to tens; a share is printed only if at least 10 people are in it and at least 10 are not.

## Expected

- Under 5 kHz: resonance, vowel brightness and "s" fail; sets 1 to 4 fail; pitch only passes 2 and 3 and fails 4, and the phone band also fails on pitch. Answer: no estimate (80 %).
- 5 to 8 kHz: "s" fails at 5.5 kHz. Set 2 passes (55 %).
- The check misses the gentle filters on most takes, and Heard as fails end to end there (75 %).

## Limits

Filters and codecs, not real devices; no noise suppression or gain control, which phone links also have. Readers of texts, mostly with typical voices for their label. Two groups by corpus label; nothing here speaks for people outside them. A narrow band together with noise is not tested.

## Amendment 1 (2026-12-24, after the first scoring, before any of the new takes was built)

**What went wrong.** The first run (51461951483, commit of the registration) left about 210 female takes per length. Criterion 3 needs 250 in each label group to be judged (4 % must be at least 10 people). So it could be judged for no set, not even for all seven at full band, and by the rule above nothing passed. That is a fault of the size planned here, not a finding. The first results have been seen:

- Under 5 kHz every set fails criteria 1 or 2 somewhere, by far. Nothing below can change "no estimate" there.
- From 5 to 8 kHz "s" fails on its own at 5.5 kHz, all seven are pushed by -0.12 to -0.14 in the female group, and leaving out "s" was inside every limit that could be judged. This is the one open decision.

**What is added.** The next 120 female and 60 male speakers of LibriSpeech train-clean-360 in the same seeded order (development folds, in no locked list), measured by the same code; `speakers.json` key `more`, workflow input `first_run`. All limits, sets and the decision rule stay as they are. The decision is made on all takes together. Because the first part had been seen, the new speakers are also scored alone (`bandheard_new`), and set 2 is recommended only if it does not fail criterion 1, 2 or 4 there. A set that passes on all takes but fails there is reported as not settled.

**One change in the scoring code**, in how a verdict is named: a set that fails criterion 1 or 2 is now "no" even where criterion 3 cannot be judged; before it was "too few". No set can pass by this.
