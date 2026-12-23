# Pre-registration: one correct resonance value for nearly every vowel (2026-12-22)

Written and committed before any confirm audio of this study was read, prepared or scored. Follows `live-vowels-2-results.md`. The owner decided on 2026-12-22 to show live resonance as single vowels without averaging, and asked for far more vowels than today, allowing the value to wait until the vowel has ended. No UI in this work; live resonance stays hidden (`available: false`) whatever the result, and the lead decides after an independent review.

## Questions

1. How many vowels get a right value from the new path (whole-vowel search, new labeller), against today's rule, the recorded path and the known text?
2. Is that true on people's own devices, in noise and in free speech, for both sexes?
3. Do held vowels show a value while they are held?

## What is measured

- **Truth**: Montreal Forced Aligner vowels (ten monophthongs; diphthongs have no norms, so no path gives them a value) and the resonance value the app's own measurement gives with the true vowel and boundaries. Half formants, half harmonics, per vowel, no averaging (`crates/dsp/src/livevowel.rs`; the study's `bench/livevowel/whole` gives the same values, tested).
- **Counted**: true vowels whose own interval can be measured: at least 30 ms of voiced sound within the level gate. The share of vowels that qualifies is printed.
- **right** (the figure that decides): the vowel gets a value, and it is within 0.05 (ln; about 5 %) of its true value. 0.03 and 0.075 are printed too.
- **given**: it gets any value. **dot right**: of the values shown, the share that is right (a value on a consonant or a diphthong is wrong).
- **Bias**: mean over speakers of (median shown value − median true value). By vowel: printed.
- Intervals: 2,000 bootstrap draws over speakers; differences are paired.

## Rows

| Row                              | Labeller                                   | Rule                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TODAY`                          | shipped (`livevowel.bin`)                  | frames of posterior ≥ 0.5; pieces from 50 ms                                                                                                                                 |
| `OLD+`                           | shipped                                    | whole-vowel search (`vowelseg::PhoneSearch`: 40 phones, bigram, at least 3 frames each, decided 10 frames late); pieces from 30 ms                                           |
| `NEW` (decides)                  | new                                        | the same search                                                                                                                                                              |
| `READ`, `READ-JUMPS`, `READ-OFF` | new                                        | the passage's text followed live (30 frames late): read as written; with sentences skipped, repeated and stopped; with a quarter of the words not in the text. Research only |
| `RECORDED`                       | the saved check-in's aligner with the text | ceiling                                                                                                                                                                      |

A vowel of 0.3 s or more comes in pieces of 0.15 s from its start while it lasts (`vowelseg::VowelStream`); a shorter one gives one value when it has ended.

## New labeller

Separable convolutions, 320 channels, 12 blocks, int8, 1.39 MB (`crates/align/train/train_vowel3.py --arch sep:320x12`); look-ahead 29 frames, so a value comes about 0.4 s after the vowel's end (0.3 s of look-ahead and window, 0.1 s of search). Its input normalisation keeps the shape of a held sound (`CausalNorm2`), and training holds some vowels for seconds. Trained in two legs of one run on a CPU runner, seed 0: 256 minutes (run 51132678198, `sep320a`), then 150 minutes with the learning rate falling to its end (run 51203537277, `sep320b`, in progress when this was written). **The frozen labeller is `sep320b`, unless its mean `right` over the phone and free explore arms is below `sep320a`'s; then it is `sep320a`.** A dilated network of 1.63 MB (`dil256a`, run 51150960984) is trained for comparison and is not a candidate.

Training audio and licences (test: may the weights ship publicly with a commercial app?):

| Source                                                                                 | Terms                                                                                                          | Used for        |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------- |
| LibriSpeech train-clean-100 and train-other-500, our MFA labels, rooms, noises, codecs | CC BY 4.0, Apache 2.0 (`crates/align/DATA_LICENCES.md`)                                                        | training        |
| AMI Meeting Corpus, headset microphones, train split (copy `edinburghcstr/ami`)        | "The AMI corpus and its annotations are released under the Creative Commons Attribution 4.0 license agreement" | training        |
| Common Voice 26.0, the training clips of `prereg-live-vowels-2.md`                     | CC0-1.0, read there                                                                                            | training        |
| Montreal Forced Aligner and its English model                                          | MIT, CC BY 4.0                                                                                                 | labels          |
| EdAcc                                                                                  | CC BY-SA 4.0                                                                                                   | evaluation only |
| Saarbrücken Voice Database                                                             | as in `bench/held`                                                                                             | evaluation only |
| HuBERT large (Apache 2.0)                                                              | frozen, a head trained on it once as a ceiling; far too large to ship                                          | explore only    |

## Speakers (`bench/livevowel/w3_pick.py`, `w3_speakers.json`)

| Arm                                                                                                                   | Explore                                               | Confirm (never used before)                                                                    |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| clean: LibriSpeech; quiet, noisy (`noise`) and through a simulated phone (`sim`)                                      | 10 F + 10 M (train-clean-100)                         | 30 F + 30 M (train-clean-360)                                                                  |
| phone: Common Voice, own devices                                                                                      | the 40 `check` speakers of the last study (39 usable) | 30 F + 30 M, drawn from the private table now; in no earlier live study                        |
| free: EdAcc                                                                                                           | the 20 explore speakers of earlier studies            | the 22 F + 19 M never used (all that are left; those with under 30 s are left out and counted) |
| held: Saarbrücken; "ah", "ee", "oo" one after the other, 5 s alone, 5 s after the session's sentence said three times | 10 F + 10 M                                           | 20 F + 20 M                                                                                    |

Every list is checked against `bench/real/lists.py`. No confirm speaker is in any training or explore set. 60 F + 60 M of train-other-500 are kept untouched for later studies (`reserved`).

## Known from explore (nothing here is a result)

Share right (given) on the explore speakers, pieces from 30 ms; `sep320a` is the first training leg. Here `TODAY` also has 30 ms pieces, so on confirm it will be lower. Run 51201689791.

|                                              | clean quiet           | clean noise           | sim                   | phone        | free                  |
| -------------------------------------------- | --------------------- | --------------------- | --------------------- | ------------ | --------------------- |
| shipped labeller, posterior ≥ 0.5            | 0.610 (0.78)          | 0.577 (0.75)          | 0.423 (0.60)          | 0.446 (0.64) | 0.329 (0.53)          |
| `OLD+`                                       | 0.712 (0.91)          | 0.688 (0.89)          | 0.565 (0.83)          | 0.581 (0.84) | 0.484 (0.78)          |
| `NEW` (`sep320a`)                            | 0.735 (0.91)          | 0.718 (0.90)          | 0.583 (0.84)          | 0.628 (0.86) | 0.529 (0.79)          |
| text followed, `sep320a`: read / jumps / off | 0.818 / 0.816 / 0.780 | 0.798 / 0.797 / 0.754 | 0.690 / 0.687 / 0.635 | no text      | 0.674 / 0.666 / 0.597 |
| `RECORDED`                                   | 0.809                 | 0.788                 | 0.708                 | no text      | 0.696                 |

- Held 5 s alone, share of the hold with a value: shipped labeller today 2 / 2 / 1 % ("ah" / "ee" / "oo"), `NEW` 99 / 100 / 98 %; after sentences 14 / 8 / 3 % and 99 / 100 / 98 %. The label is right for 75–86 % ("ah"), 100 % ("ee") and only 5–21 % ("oo") of the hold.
- Vowels of 30–50 ms (a fifth of the dots) scatter by 13 % around the speaker's level, against 12 % for longer ones, and read 1–3 % dark.
- Cost at 4× throttle (run 51201705353): labeller with search p95 4.7–6.9 ms per 100 ms on three runners (shipped 2.2–2.9); measuring the vowels p95 9–15 ms, worst 31 ms.

## Criteria

|     | Criterion                                                                                                                                                                                                     | Where                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| V1  | `NEW` − `TODAY`, right: lower 95 % bound ≥ 0.15 (free ≥ 0.10)                                                                                                                                                 | phone, clean quiet, clean noise, free |
| V2  | `NEW` given ≥ 0.80 (free ≥ 0.75)                                                                                                                                                                              | same                                  |
| V3  | `NEW` − `OLD+`, right: lower 95 % bound > 0                                                                                                                                                                   | phone and free                        |
| V4  | `NEW` dot right ≥ `TODAY`'s − 0.05: more dots must not mean clearly worse dots                                                                                                                                | phone, clean quiet, clean noise, free |
| V5  | bias of `NEW` within ± 0.01, and right within 0.10 between women and men                                                                                                                                      | same                                  |
| V6  | held: "ah" and "ee" show a value for ≥ 0.60 of the hold, in holds alone and after sentences, and at most 10 % of the holds show none ("oo" is reported: its value is unreliable even when the vowel is known) | held                                  |
| V7  | size ≤ 5 MB; labeller with search p95 ≤ 50 ms per 100 ms of sound at 4× CPU throttle on each of three runners (`live-vowel3-train.yml stage=cost`)                                                            | before the freeze                     |

`sim`, the text rows, `RECORDED`, 30–50 ms vowels against longer ones, and the filter on the two halves (dots whose halves differ by more than 15 % dropped) are reported and decide nothing.

| Outcome                                                           | Meaning                                                                                                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1, V2, V4, V5 in phone and clean, V3 in phone, V6, V7            | the new labeller goes into the app behind the existing calls, still hidden, with its search. Free speech is then stated as passed or failed on its own |
| V6 fails, the rest holds                                          | the same, and held vowels are stated as not working                                                                                                    |
| V3 fails in phone, `OLD+` meets V1, V2, V4, V5 there and in clean | the shipped labeller stays; its search is already in the engine                                                                                        |
| anything else                                                     | nothing changes in the app                                                                                                                             |

## Predictions

|                                              | Expected                                           |
| -------------------------------------------- | -------------------------------------------------- |
| `NEW` right: clean quiet / noise / sim       | 0.74 / 0.72 / 0.59 (± 0.03)                        |
| `NEW` right: phone / free                    | 0.63 / 0.53 (± 0.04)                               |
| `NEW` − `OLD+`, phone / free                 | +0.05 / +0.05; V3 holds in phone: 95 %, free: 85 % |
| `RECORDED` right: clean quiet / phone / free | 0.81 / 0.74 / 0.70                                 |
| `READ` − `RECORDED`, clean quiet and phone   | within ± 0.03                                      |
| V1, V2, V4, V5 hold in phone and clean       | 80 %                                               |
| V1, V2, V4, V5 hold in free                  | 65 % (given is close to its bound)                 |
| V6                                           | 85 %; the label of "oo" is mostly wrong            |
| The new labeller goes in                     | 72 %                                               |

## Procedure

1. Commit this file and the code. Then, and only then, draw the phone speakers and prepare the confirm streams (`live-vowel3.yml stage=streams set=confirm`; counts only in the log; Common Voice stays in the private release).
2. Freeze: `bench/livevowel/w3_frozen.json` (labeller sha256, git objects of the code and of this file). The guard (`w3_guard.py`) refuses other code, another labeller, a re-run and a second scoring.
3. `stage=confirm` once per arm. All arms are scored whatever the first ones say.
4. `live-vowels-3-results.md`: predictions next to outcomes; corrections dated, below.

Preparation may be repeated if it breaks before any score exists; that is reported.

## Deviations from habit, stated now

- Files of `crates/align/src` pinned by the frozen records of earlier studies (`rt_frozen.json`, `pf_frozen.json`) were extended (new layer kind, second normalisation, search). The shipped labeller's and aligner's outputs are unchanged (tests, golden files); those records stay as they are.
- The LibriSpeech and phone explore speakers were looked at many times here; everything was tuned on them.

## Limits

- MFA's labels are the truth, and they are not perfect: the recorded path itself reaches only about 0.70–0.81, partly because a value moves when a boundary moves by 10–20 ms.
- Read sentences in the clean and phone arms; the free arm is accented English in video calls, not phones.
- "Phone" means people's own unknown devices. The phone explore arm has no text, so its ceilings are first seen on confirm.
- The held sessions come from a clinical recording set, one long vowel each, the 5 s holds stretched from them.
