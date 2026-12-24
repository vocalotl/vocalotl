# Plan: a narrower band check, one test on new people

2026-12-24. Written before any take of these people was built.

**Open about its origin.** The first test (`band-check-results.md`) refused both candidates. This rule was **picked after seeing that test**, on some of its speakers. So the numbers it reached there prove nothing, and none of those speakers is used here.

**Question.** Does a check that speaks only about sudden ends and clearly missing low sounds let fewer shifted takes through than today's, without refusing good takes or taking a voice for a bad microphone?

## The rule

`bench/bandcheck/rule2.py`, frozen with this plan:

- **High sounds are cut:** as `rule.py` (both limits at 6 to 8 kHz), and only with a sudden end, a fall of 20 dB from one band to the next. It is placed under or over 5 kHz. A gradual end says nothing.
- **Low sounds are cut:** 100 to 250 Hz is 12 dB under 300 to 500 Hz.

## People

Development speakers with a label, in no locked list, not excluded, used neither to choose a band rule nor in the first test. Drawn by `bench/bandcheck/speakers2.py` in a fixed random order.

|                                                                       | Women left | Men left | Drawn       |
| --------------------------------------------------------------------- | ---------- | -------- | ----------- |
| LibriSpeech, train-other-500                                          | 460        | 510      | 250 and 250 |
| Common Voice, folds 0 to 3, one sitting of 12 clips or more (private) | 850        | 2,740    | 250 and 250 |

Every person gives one long and one short take, and each of the four altered voices. So each group has about 480 takes per length. For an upper end of 3 %, 280 are needed if 1 % are truly refused; for 5 %, 200 if 2 % are.

Many of these people helped to fit the Heard as model or were in other studies. None was looked at for a band check.

## Versions

Those of the first test, unchanged, all **simulated**. New, reported by sex and not part of any criterion: **AMR** at 12.2 kbit/s (ordinary phone calls) and **AMR wideband** at 12.65 kbit/s ("HD voice"). The Bluetooth link with hiss (3.9 kHz, hiss added after it) is among the versions as before, and is reported by sex.

## Criteria

Per sex and length. Words, intervals and "shifted" as in `prereg-band-check.md`. A cell needs 50 takes.

|     | Criterion                                                               | Limit                                                                                                      | Against the first test         |
| --- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------ |
| A   | sudden ends under 5 kHz (3.4 phone, 3.9 link, 4.7 steep, GSM) not found | at most 5 %, upper end at most 10 %                                                                        | same                           |
| B   | shifted takes that slip through, all cuts of the first test             | at most 60 %, at least 5 points fewer than today, and the interval of the difference below 0               | **looser**: 45 % and 15 points |
| C   | good takes refused                                                      | at most 3 % **with the upper end**; women and men at most 2 points apart; at most 3 % in each corpus alone | **stricter**                   |
| D   | each altered voice (soft, lisped, few "s", dull) taken for a microphone | at most 5 % **with the upper end**; women and men at most 3 points apart                                   | **stricter**                   |
| E   | noise taken for a cut                                                   | at most 5 %                                                                                                | same                           |
| F   | missing low end (3.4 phone, 300 Hz steep) not found                     | at most 5 %, upper end at most 10 %                                                                        | same                           |
| G   | sudden ends, when found, on the wrong side of 5 kHz                     | at most 5 %                                                                                                | same                           |

B is looser because this check leaves gradual cuts alone on purpose. It **holds** only if all seven hold. If one fails, that is the result, and no number is changed afterwards.

**Also reported:** the new check or today's together, as the app could use them; how often the pitch is truly wrong when it says that low sounds are cut; and how often a wrong pitch is not told. The first plan's limit for that last one was 10 %. This rule is expected to miss it (4 to 17 % in the public takes), so it must not be read as "pitch is fine" when it is silent.

If it holds: the rule in Rust in `crates/dsp`, with the same answers as `rule2.py`, not used by the app.

## Privacy

As in the first plan. The Common Voice list, takes and rows stay in private jobs and a private release.

## Expected

A, F and G hold (90 %). C (80 %): Common Voice has poor microphones nobody labelled. D (85 %). E (90 %). B (70 %): narrowest for men. All seven: 50 %. AMR is found nearly always, AMR wideband hardly ever. The link with hiss is missed nearly always, for both sexes.
