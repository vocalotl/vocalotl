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

## Amendment of 2026-12-23, before any confirm score

The text above stays as registered (65862d2). Written after the second training leg and more explore scoring. The confirm streams exist (run 51204222538) and only their speakers, labels and sizes were checked (run 51227594782): no labeller has run on them and nothing was measured. **Where this differs from the text above, this holds.** An independent reviewer reads it before confirm.

### The labeller

By the registered rule the labeller is **`sep320a`** (run 51132678198, sha256 a7bfb3e9…c4dd). The second leg `sep320b` (run 51203537277) has a mean `right` over phone and free of 0.5780 against 0.5784. That is a tie: it is 0.006 better on phone and 0.007 worse in free speech. It is also a little better on clean speech and on the labels of held "ah" (83 against 75 % of a hold alone). The rule was fixed beforehand and is kept. The dilated network (`dil256a`) was no better: 0.624 phone, 0.514 free (run 51215798418).

### Criteria: power, reasons, and three changes

Code: `bench/livevowel/w3_criteria.py`. Power: 1,000 simulated studies of the confirm size (60 speakers; free 34; held 40), drawn by sex from the explore speakers (held: from all 20). "80 % up to" is the worst true value at which a study still passes 80 % of the time. Run 51234933532; the frozen code differs only in drawing 2,000 instead of 1,000 bootstrap samples.

|        | Measure                                                  | Limit              | Explore: phone / clean / noise / free      | Lowest power | 80 % up to                     |
| ------ | -------------------------------------------------------- | ------------------ | ------------------------------------------ | ------------ | ------------------------------ |
| V1     | right over `TODAY`, lower bound                          | ≥ 0.15 (free 0.10) | +0.326 / +0.302 / +0.310 / +0.317          | 1.00         | +0.163 to +0.166 (free +0.118) |
| V2     | given                                                    | ≥ 0.80 (free 0.75) | 0.864 / 0.914 / 0.902 / 0.793              | 1.00         | 0.803 to 0.806 (free 0.756)    |
| V3     | right over `OLD+`, lower bound                           | > 0                | +0.047 / – / – / +0.045                    | 1.00         | +0.015, free +0.018            |
| V4     | dot right over `TODAY`                                   | **≥ −0.08**        | −0.024 / −0.042 / −0.050 / −0.004          | 1.00         | −0.072 to −0.076               |
| V5     | size of the bias                                         | ≤ 0.01             | 0.000 / 0.000 / 0.002 / 0.002              | 1.00         | 0.008 to 0.009                 |
| V5     | women against men, right                                 | ≤ 0.10             | 0.019 / 0.016 / 0.003 / 0.040              | 0.99         | 0.073 to 0.090                 |
| V6     | held "ah", "ee": share of the hold shown                 | ≥ 0.60             | alone 0.99, 1.00; after talking 0.99, 1.00 | 1.00         | 0.602                          |
| V6     | ... holds without a value                                | ≤ 0.10             | none                                       | 1.00         | 0.10                           |
| **V8** | held "ah" / "ee": share of the hold with the right label | ≥ 0.60 / ≥ 0.90    | alone 0.75, 1.00; after talking 0.86, 1.00 | 1.00         | 0.644 / 0.900                  |

1. **V4 was −0.05 and is now −0.08.** At −0.05 its power in noise was 0.54 (run 51227580706): explore itself sits at −0.050. The limit was raised on explore for that reason.
2. **V8 is new**: V6 counted any value, also under a wrong label.
3. The outcome table reads "V6 and V8" where it says V6.

V7 is met already: 1.39 MB; labeller with search p95 4.7–6.9 ms (run 51201705353), and 5.1–11.7 ms for the same network on three other runners (run 51233785472).

**Why a person would notice each limit**

- **V1:** 0.15 is one or two more right dots in every ten vowels. Today's rule gives a right dot for only 2 to 4 of ten; less than this and the row would still look half empty, which is the complaint this study answers.
- **V2:** below 0.80 more than one vowel in five leaves no dot, and a person who says a word and looks for its dot misses it often. Free speech has 0.75 because accents and unclear vowels leave more out.
- **V3:** any sure gain. The new labeller costs 0.9 MB more download and 0.2 s more delay; without a gain those buy nothing.
- **V4:** 0.08 is one more wrong dot in about 12. A dot scatters by 10 to 12 % anyway, so that is hard to see, while the number of right dots rises by more than half.
- **V5:** 0.01 is 1 %, a tenth of one dot's scatter, so nobody sees it. It guards against a shift that would add up over a row of dots. 0.10 between women and men is one vowel in ten: more would make the row plainly worse for one group.
- **V6:** a hold whose value is missing for more than two fifths of the time looks broken. One hold in ten without any dot is the most a person would put down to chance.
- **V8:** with the wrong vowel the dot is off. For "ah" the neighbours read only 1 to 3 % darker, so two fifths of the hold may be wrong; for "ee" there is no excuse.

### Held "oo" does not work: a limit, not a criterion

The new labeller shows a value during 98 % of a held "oo", but with the right vowel for only 21 % of it alone and 5 % after talking. Those values are **off by −0.26 and −0.33 (23 to 28 % too dark)**, far more than a real change of voice. Before, a held "oo" mostly showed nothing, so this is worse for the user. The value of "oo" is unreliable even when the vowel is known (`live-resonance-raw.md`), so a better label alone would not repair it.

- No confirm result can clear held "oo", and passing this study does not mean it may be shown.
- Dropping dots whose two halves differ by more than 15 % hides most of it: 14 % of the hold is left (still off by −0.15 to −0.31), while "ah" and "ee" keep 80 to 86 %. In running speech that filter keeps about 60 % of the dots. Confirm prints both; the lead decides.
- Any screen needs that filter, or a rule or a hint about holding "oo", before held vowels are shown.

### One correction to the code, not the text

The bias in V5 is registered from medians. The code took means until a9a3de6; it now takes medians, and the table above is from the medians.

### Speakers

Phone 30 F + 30 M; clean 30 + 30; free 17 + 17 (seven of the 41 had under 30 s or nothing that aligned); held 20 + 20, of whom 36 have the sentence that "after sentences" needs. Checked against the lists on the stored streams.

### The guard

`bench/livevowel/w3_guard.py`, taken from main, runs at the start of the scoring job and again just before a marker (`w3_confirm_started_ARM.txt`) is written, once, to the private release. The marker comes before anything is judged. The guard refuses when a marker, a score's artifact or a recorded result of the arm exists, on a second attempt, and when the labeller, the code, a confirm stream or `w3_frozen.json` differs from what is frozen. Between the two guard runs, `w3_eval.py check` compares speakers, sexes and conditions with the lists and requires whole streams and finite posteriors. A failure there leaves no marker and may be repaired; it is reported. After the marker nothing is repeated.

`w3_frozen.json` no longer holds this file (it could not name its own hash); this file names it instead:

`w3_frozen.json` sha256: `65dc2b9a9e17a54988be299466c488927878eade8dd988a023bac70a9db876ad`

## Second amendment of 2026-12-23, after independent review, before any confirm score

The text above stays as it was. No confirm figure exists. **Where this differs from anything above, this holds.** All figures here are from the explore speakers (runs 51242633728, 51243934002).

### What is shown

- **Running speech: every vowel, unfiltered.** Missed vowels are what this study is for.
- **Held vowels: a piece is shown only when its two halves are within 15 % and its label is not "aw".** Held means vowels that touch (diphthongs included) and together last 0.3 s, or one vowel of 0.3 s; `vowelseg::Piece::hold` marks it as the pieces come. Before that point a piece counts as running speech.

Four rules were compared, for `NEW`: (a) the halves agree; (b) more than half of the hold's pieces so far agree; (c) both; (d) the halves agree and the label is not "aw", which is what a held "oo" is mostly taken for (69 % of its pieces alone, 88 % after talking). Share of the hold shown, and in brackets the share shown with a value over 5 % off:

| Holds                                             | Vowel | Everything  | (a)         | (b)         | (c)         | **(d)**         |
| ------------------------------------------------- | ----- | ----------- | ----------- | ----------- | ----------- | --------------- |
| 5 s alone                                         | "ah"  | 1.00 (0.19) | 0.81 (0.08) | 0.90 (0.15) | 0.79 (0.08) | **0.81 (0.08)** |
|                                                   | "ee"  | 1.00 (0.00) | 0.86 (0.00) | 0.88 (0.00) | 0.83 (0.00) | **0.86 (0.00)** |
|                                                   | "oo"  | 1.00 (0.78) | 0.14 (0.09) | 0.06 (0.06) | 0.04 (0.04) | **0.06 (0.01)** |
| 5 s after sentences                               | "ah"  | 1.00 (0.12) | 0.87 (0.07) | 0.90 (0.09) | 0.85 (0.06) | **0.87 (0.07)** |
|                                                   | "ee"  | 1.00 (0.00) | 0.86 (0.00) | 0.87 (0.00) | 0.82 (0.00) | **0.86 (0.00)** |
|                                                   | "oo"  | 1.00 (0.94) | 0.15 (0.13) | 0.09 (0.08) | 0.05 (0.05) | **0.03 (0.02)** |
| as recorded, one vowel after another (not judged) | "ah"  | 1.00 (0.28) | 0.77 (0.11) | 0.73 (0.11) | 0.68 (0.08) | **0.77 (0.11)** |
|                                                   | "ee"  | 0.99 (0.00) | 0.83 (0.00) | 0.81 (0.00) | 0.79 (0.00) | **0.83 (0.00)** |
|                                                   | "oo"  | 0.99 (0.48) | 0.20 (0.08) | 0.19 (0.06) | 0.16 (0.05) | **0.16 (0.04)** |

(d) has the least wrong "oo" and keeps at least three quarters of "ah" and "ee" in all three. **Its price:** a real held "aw" is never shown, and our recordings hold no "aw" to measure that on. A held "oo" is mostly blank, not repaired.

V1, V2, V4, V5 and V10 are judged on this display, for `NEW` and `OLD+` alike. The unfiltered (`-ALL`) and fully filtered (`-FILTER`) versions are printed beside it.

### Criteria

Code: `w3_criteria.py`. Power as before: 1,000 studies of the confirm size drawn from the explore speakers. It says what the limits can detect if the confirm speakers are like these. It is not a forecast; the predictions below are.

|         | Measure                                             | Limit                            | Explore: phone / clean / noise / free      | Lowest power | 80 % up to                     |
| ------- | --------------------------------------------------- | -------------------------------- | ------------------------------------------ | ------------ | ------------------------------ |
| V1      | right over `TODAY`, lower bound                     | ≥ 0.15 (free 0.10)               | +0.324 / +0.300 / +0.308 / +0.313          | 1.00         | +0.164 to +0.166 (free +0.118) |
| V2      | given                                               | ≥ 0.80 (free 0.75)               | 0.861 / 0.911 / 0.899 / 0.785              | 1.00         | 0.803 to 0.806 (free 0.757)    |
| V3      | right over `OLD+`, lower bound                      | > 0; decides in phone only       | +0.047 / – / – / +0.043                    | 1.00         | +0.015                         |
| V4      | dot right over `TODAY`                              | ≥ −0.05; **noise only: ≥ −0.08** | −0.023 / −0.041 / −0.049 / −0.002          | 0.97 (clean) | −0.042 to −0.046; noise −0.075 |
| V5      | bias, women                                         | within 0.01                      | +0.002 / +0.001 / −0.002 / −0.001          | 0.96 (free)  | 0.009; free 0.004              |
| V5      | bias, men                                           | within 0.01                      | −0.001 / −0.001 / −0.001 / +0.003          | 1.00         | 0.007 to 0.009                 |
| V5      | bias, women minus men                               | within 0.015                     | +0.003 / +0.002 / −0.002 / −0.004          | 0.99         | 0.010 to 0.014                 |
| V5      | right, women against men                            | within 0.10                      | 0.019 / 0.014 / 0.005 / 0.041              | 0.99         | 0.073 to 0.090                 |
| V6      | held "ah", "ee": share of the hold shown            | ≥ 0.60                           | alone 0.81, 0.86; after talking 0.87, 0.86 | 1.00         | 0.632                          |
| V6      | ... holds without a value                           | ≤ 0.10                           | at most 0.05                               | 0.89         | 0.067                          |
| V8      | held "ah" / "ee": right label, **of what is shown** | **≥ 0.75** / ≥ 0.90              | alone 0.86, 1.00; after talking 0.90, 1.00 | 0.98         | 0.784 / 0.900                  |
| **V9**  | held "oo": share of the hold shown                  | ≤ 0.20                           | alone 0.06; after talking 0.03             | 1.00         | 0.185                          |
| **V10** | dot right                                           | ≥ 0.60 (free 0.50)               | 0.655 / 0.751 / 0.732 / 0.534              | 0.99 (free)  | 0.604 to 0.613 (free 0.509)    |

- **V4** is back at the registered −0.05, except in noise, where explore itself is at −0.049.
- **V5, by sex:** one figure over everybody can hide two opposite shifts. 0.01 is a tenth of one dot's scatter. The difference may be 0.015, since two errors add up in it. Explore bias by sex is in the table.
- **V8** was the share of the hold with the right label; with pieces hidden that would mix "hidden" with "wrong", so it is now the share of what is shown. "ah" goes up from 0.60 to 0.75: three of four pieces.
- **V9:** at most a fifth of the hold. More than that and a person sees a row of mostly wrong dots.
- **V10:** most dots must be right, not only as many as today. With **no vowel label at all** (the mean over the ten) 0.35 / 0.39 / 0.38 / 0.34 of the same dots count as right, and 0.41 / 0.44 / 0.44 / 0.42 of the true vowels with their true boundaries. So "right" starts near 0.4, not at zero. Free speech gets 0.50, every second dot; its ceiling (`RECORDED`) is 0.69.

**More right dots also means more wrong dots.** Same explore recordings, today and `NEW`:

|              | Vowels | Right dots    | Wrong dots  |
| ------------ | ------ | ------------- | ----------- |
| phone        | 5,983  | 1,582 → 3,261 | 753 → 1,718 |
| clean, quiet | 5,999  | 2,357 → 3,978 | 621 → 1,322 |
| clean, noise | 5,999  | 2,084 → 3,649 | 586 → 1,337 |
| free         | 3,190  | 564 → 1,410   | 489 → 1,231 |

**By vowel** (`NEW`, explore; mean error, share over 5 % too dark, too bright). Most have about as many too dark as too bright. The uneven ones: "uh" (book) phone −0.024, 30 %, 15 %, free −0.042, 47 %, 14 %; "oo" phone −0.016, 23 %, 12 %, free −0.025, 29 %, 9 %; "aw" phone −0.025, 22 %, 5 %; "ah" free +0.033, 9 %, 30 %. Confirm prints all ten; cells under ten are left out.

**Noise.** "Right" compares a dot with the true vowel's value in the _same noisy recording_. Against the quiet recording of the same speech (new reported row, `against quiet`), 0.574 instead of 0.716 of the vowels are right, and the dots read 1.5 % too bright (women 0.6 %, men 2.3 %). This is why Live hides the dots while the room is "Too noisy".

### Outcomes, all of them (`w3_criteria.py outcome`)

"Core" is V1, V2, V4, V5 and V10. A lost arm (the run broke and no second one is allowed) counts as not passed. V3 in free speech is reported only.

| Result                                                                     | What follows                                                                           |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `NEW` meets the core in phone and clean (quiet and noise), V3 in phone, V7 | the new labeller goes in behind the existing calls, still hidden                       |
| otherwise, `OLD+` meets the core in phone and clean                        | the shipped labeller stays and its search is used (before: only if V3 was what failed) |
| neither                                                                    | nothing changes                                                                        |
| phone and clean pass, free fails or is lost                                | goes in for reading aloud; free speech is stated as not good enough                    |
| free passes, phone or clean fails or is lost                               | nothing goes in: phones are the main use                                               |
| held: V6, V8 or V9 fails for the labeller that goes in, or the arm is lost | held pieces are not shown at all; dots in running speech can still ship                |

On explore `OLD+` fails V4 in all four arms (−0.076 / −0.070 / −0.087 / −0.064), V10 in free speech and V6, so the second row is unlikely.

**V1 credits mostly the search, V3 the labeller.** In phone, +0.277 of the +0.324 over today comes from the search and shorter pieces, which the shipped labeller has too (`OLD+`), and +0.047 from the new labeller.

### Predictions

They replace those above only where given here. `NEW` right and given: unchanged. Dot right: phone 0.65, clean 0.75, noise 0.73, free 0.53 (± 0.03). Held "oo" shown: 0.03 to 0.12.

| Event                                     | Chance                                       |
| ----------------------------------------- | -------------------------------------------- |
| core holds in phone and clean             | 75 % (V4 in clean speech is the closest one) |
| core holds in free                        | 65 % (V2 and V10 are close)                  |
| V3 in phone                               | 95 %                                         |
| V6, V8 and V9                             | 75 %                                         |
| the new labeller goes in                  | 70 %                                         |
| the shipped labeller with its search does | 2 %                                          |

### Procedure

- **Before the marker** every row, the text rows too, is decoded and measured once on the arm's streams. Only counts are printed.
- **After it** the figures go to a file, the file is uploaded, and only then printed. The text rows and `RECORDED` come after that, in an artifact of their own, so a fault there cannot cost the score.
- **If a run breaks after the marker** and no confirm figure became visible to anyone, the same frozen judge may run once more on the same streams, on the lead's word; the lead removes the marker, and all of it is reported. If any figure was visible, there is no second run and the arm is lost.
- Cells under ten are not printed.

### Same voice under two ids

Run 51241658372, counts only (`w3_groups.py`): the 60 phone confirm speakers were compared by voice (`data/validation/groups_commonvoice.json`, cosine ≥ 0.758) with the 1,180 training and the 40 explore speakers, and with those scored in the last study. **No match, so nobody is dropped.** The survey is not sensitive: one speaker's own clips agree at 0.75 on average, so it would miss about half of such pairs.

Free speech: 9 of the 41 listed confirm speakers talked with an explore speaker (EdAcc records pairs, one microphone each). The explore speakers trained nothing; settings were chosen on them. A faint voice of the partner may be heard on a confirm recording, which cannot teach the labeller anything. Confirm prints the free result without these speakers too.

### Corrections to the text above

- "No labeller has run on them and nothing was measured" is wrong. Preparing the streams ran the **recorded path** (the saved check-in's aligner) on them and stored its segments. They were not scored or looked at.
- "Never used before" is wrong for the clean arm: **59 of its 60 confirm speakers were in the multi-day voice-quality study** (`bench/vq_multiday/speakers.json`). None was in a live-vowel study, in the training of a live labeller, or in anything tuned here.
- **V2's reason:** the share is of vowels that can be measured (87 % on explore phones), and diphthongs never give a dot. So at 0.80 a person sees a dot for clearly fewer than four of five vowels they say.
- **V8's reason** ("the neighbours read only 1 to 3 % darker") does not hold for single pieces: 24 % of a held "ah" alone had a wrong label and 19 % was over 5 % off. A wrong label usually is a wrong dot.
- **Files changed since the older freezes** (`rt_frozen.json`, `pf_frozen.json`, `bench/livebreath*/`), by this study: in `crates/align` `src/{cnn,decode,features,ffi,lib,live,livevowel,vowelseg}.rs`, `src/bin/livevowel_cli.rs`, `models/{phone_bigram.bin,vocalotl_align.wasm}`, `web/`, `train/`, `tests/`; in `crates/dsp` `src/{ffi,lib,livereso,livevowel}.rs`. Other work changed `crates/dsp/src/livebreath.rs` and, since `pf_frozen.json`, more. `align.bin` and `livevowel.bin` are the same files, and `shipped_models_are_unchanged` (`crates/align/tests/livevowel.rs`) now holds their output to what commit 7295175 gave.

### More limits

- "Right" is agreement with **our own measurement** given the true vowel. It does not say the value is a person's real resonance.
- The labels come from one aligner (MFA), and the new labeller was trained on that aligner's labels. It can agree with its mistakes; `TODAY` and `OLD+` were trained on them as well.
- 34 speakers of free speech with many accents support no claim about any one accent.
- The held voices are German speakers in a clinic; the 5 s holds are stretched from shorter ones.
- The delay (about 0.4 s after a vowel) follows from the design. It was not measured in the app.
- The display rule for held vowels was chosen on 20 explore speakers.

### Freeze

The labeller and the confirm streams are the same as before; the code is new, `w3_groups.py` included.

`w3_frozen.json` sha256: `2e6e2a59f34477fdd04d755e22c7cd18b0676bcf609715949d3463c0475d3884`

## Note of 2026-12-23, after the second review, before any confirm score

The review's verdict: run as registered. Nothing above, no limit and no frozen file is changed. This note says what a pass does not cover.

1. **Noise: a pass covers the labelling only.** The criteria compare a noisy dot with the same noisy recording. Against the quiet recording, `NEW` would fail V5 on explore: men read 2.3 % too bright (limit 1 %) and the gap between the sexes is 1.7 points (limit 1.5). `live-resonance-raw.md` saw +2 to +3 % already with noise 20 dB below the voice. **So dots must not be shown without a "Too noisy" gate that works and is fast enough, and the app has none yet:** its rule takes about 55 s to notice a louder room, and the faster one failed its confirm (`live-breath4-results.md`).
2. **A held piece in which either half has no value is not shown.** The scoring does this already (`w3_eval.py`, `halves`). The engine gives such a piece out with `formants: null`, so the app has to apply the rule.
3. **The display rule also hides a few dots in running speech,** where touching vowels last 0.3 s: on explore 0.6 % (phone), 0.5 % (clean, quiet and noise) and 2.5 % (free). About half of them were right.
4. **Pieces before the 0.3 s point, and those after a break in a hold, count as running speech and are shown unfiltered.** V9 also leaves out the first and last 0.1 s of a hold. A held "oo" can therefore still show a wrong dot or two at its start.
