# Pre-registration: a band check that uses the speech itself (2026-12-24)

Written and committed before any take was built or any feature was looked at, apart from one 15 s test clip of `crates/dsp` used to see that the code runs. Code: `bench/bandcheck/`, takes and measuring from `bench/bandheard/`. Workflow: `.github/workflows/band-check-speech.yml`. Results: `docs/research/band-check-results.md`.

## Why

A microphone that cuts high sounds pushes Heard as to the masculine side (`band-heard-results.md`). Today's check needs a pause of 0.6 s, which 12 % of long and 19 % of short takes lack, and it misses gentle roll-offs in most takes. Nothing tells the user when the low end is missing, and pitch is then wrong for low voices.

## The new check

It looks at levels in 23 bands, in short frames of the 16 kHz signal (`features.py`). It needs no text, no word times and no pause. It says one or both of: **high sounds are cut**, **low sounds are cut**. It must be a plain rule on a few levels, with **at most two numbers for the high end and one for the low end**. No trained model: if that is not enough, the study stops and says so. Today's finding of an end under 5 kHz may stay as a second way to say "high sounds are cut".

What it can use: a microphone changes every sound of a take in the same way. A voice with a soft "s" changes only the s-like sounds, and a dull voice only the others.

**Choosing.** The rule and its numbers are chosen on the explore speakers only, with room to spare against the limits below. They are then committed as `bench/bandcheck/rule.py`, and only then is the confirm set built and scored, once.

## Speakers

Development speakers only, none in a locked list. Each person gives one long (34 s) and one short (15 s) take, as in `prereg-band-heard.md`.

- **Explore:** LibriSpeech train-clean-360, keys `librispeech` and `more` of `bench/bandheard/speakers.json`: 160 female, 100 male.
- **Confirm:** VCTK (66), LibriSpeech dev and test sets (76) and `part2` (192 female), Common Voice development session speakers (about 500, private).
- **Real devices, in confirm:** DAPS, 20 readers in the studio and the same readings on an iPhone and an iPad in real rooms, played through a loudspeaker. Reported, not a criterion: few people, and far from how the app is used.

These speakers were used in earlier studies; none was looked at for these features. Everything with a cut in it is **simulated**: we hold no real recording from a narrow Bluetooth or phone link. Common Voice comes from people's own microphones, but nobody knows which ones are poor.

## Versions of each take

| Kind                  | Versions                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High end cut, steep   | phone band 300 to 3400 Hz, link to 3.9 kHz, 4.7, 5.5 kHz                                                                                                              |
| High end cut, gentle  | 24 dB per octave at 3.4, 3.9, 4.7, 5.5 kHz; 12 dB per octave at 3 and 4.5 kHz; 3.9 kHz with hiss added after it (25 dB under the voice)                               |
| Low end cut           | 300 Hz steep; 300 and 200 Hz with 24 dB per octave                                                                                                                    |
| Other voices          | "soft s": s-like sounds 12 dB softer; "lisp": s-like sounds without their part above 4 kHz (-15 dB); "few s": s-like sounds cut out; "dull voice": all other sounds fall 6 dB per octave more above 1.5 kHz |
| Noise                 | pink noise 18 dB under the voice                                                                                                                                      |

## Words

- **Shifted:** Heard as with all seven measurements differs by at least 0.2 from the same take without the change (0.2 is where the ambiguous middle ends). Only takes for which the app gives an estimate count.
- **Wrong pitch:** the median pitch differs by at least 1 semitone.
- **Good take:** the take as it is, left out where today's check finds an end under 7.5 kHz, as before.
- **Told:** the check says either thing. **Told today:** today's check finds an end under 5 kHz.

## Criteria, on confirm

Per label group and length, unless said otherwise. Intervals: 95 %, people drawn 2,000 times.

1. **Shifted takes that slip through:** at most 10 %, upper end at most 15 %, and at most half of today's share. All cut versions together.
2. **Good takes refused:** at most 3 %, and female and male at most 2 points apart.
3. **A voice taken for a microphone:** each of the four voices at most 5 %, female and male at most 3 points apart.
4. **Wrong pitch, not told that low sounds are cut:** at most 10 %, upper end at most 15 %, in each group with at least 50 such takes.
5. **Noise taken for a cut:** at most 5 %.

A cell needs 50 takes to be judged. The check **wins** if all five hold. If one fails, that is the result; no number is changed on confirm. Also reported: each version alone, each corpus alone, the four voices under today's check, DAPS.

Only if it wins: the rule in Rust in `crates/dsp` as a function of its own, not used by the app, giving the same answers as `rule.py` on the same takes, and its time in WebAssembly. `checks.rs` stays as it is. The studies that pinned `crates/dsp` by its git tree are finished and pinned older trees; no file they pin by hash is edited.

## Privacy

Counts of people rounded down to tens; a share with under 10 takes on one side is given as a bound ("under 5 %"). Common Voice takes, features and rows stay in the private job and release.

## Expected

- Steep cuts and 24 dB per octave at 3.4 and 3.9 kHz are found in over 90 % (80 %).
- Hardest: 12 dB per octave, and the hiss after the cut. Criterion 1 holds (60 %).
- "Dull voice" is the voice most often taken for a microphone. Criterion 3 holds (55 %).
- Low end: criterion 4 holds (85 %).
- All five: 40 %.

## Amendment 1 (2026-12-24, before any feature or result was looked at)

The first explore run (51503928673) was stopped before it ended; nothing of it was read. An independent review of `band-heard-results.md` asked for harder cases. They are added to both sets; the rest above stands.

**More versions with the high end cut** (criterion 1, counted where the estimate is truly shifted, as all others):

- 6 and 6.5 kHz, steep.
- The 3.9 kHz link with hiss added after it, 25 dB under the voice. Noise after a cut can hide it.
- Two low-bitrate phone codecs: GSM full rate (8 kHz) and Opus at 12 kbit/s. Opus keeps most of the band; whether it shifts the estimate is not known.
- 3.9 kHz gentle on a take with noise (18 dB), followed by noise suppression (up to 20 dB per band), or by automatic gain (up to 20 dB, within about a second). Phones and browsers do both.

**Criterion 5 also covers** the noisy take with noise suppression, and with automatic gain, and no cut. Each of the three is judged alone, on takes whose estimate is not truly shifted: at most 5 % are told of a cut.

**Known about today's check:** on 16 kHz audio it cannot report an end above 5.0 kHz (none of 540 LibriSpeech takes with a true cut at 7 kHz).

**Simulated as well:** the suppression and the gain are filters of ffmpeg (`afftdn`, `dynaudnorm`), not those of a phone. AMR, the codec of older mobile calls, is not covered: our tools cannot encode it.

**Privacy**, instead of the paragraph above: shares and numbers are written by `bench/private_out.py`, which gives a range where under 10 private people could be meant. A rate over several versions per person is rounded to 5 % in that case. DAPS is public and is given in counts.

**Expected:** hiss after the link is missed most (criterion 1 now 45 %), and noise suppression is the noise case most often taken for a cut (criterion 5: 60 %). All five: 25 %.
