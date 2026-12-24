# Results: Heard as on recordings the page rejects for resonance (2026-12-24)

Which measurements can Heard as use when the microphone cuts off high sounds, when it is noisy, or with few vowels? Registrations: `prereg-band-heard.md` (part 1, Amendment 1) and `prereg-band-heard-2.md` (part 2). Full tables as the scorers wrote them: `bench/bandheard/results/`.

**Answer: by the registered rules, none of the sets is good enough in any of the cases.** One case, a band end from 5 to 8 kHz, is not settled rather than refused.

| Recording                      | Registered outcome                    | Main reason                                                                                                   |
| ------------------------------ | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Band end found under 5 kHz     | no estimate                           | every set fails; feminine voices are pushed far to the masculine side                                         |
| Band end found from 5 to 8 kHz | not settled: leaving out "s", or none | "s" is wrong. Without it all limits hold on all takes, but not on the new speakers alone, as Amendment 1 asks |
| Too noisy, 11 to 20 dB         | no estimate                           | resonance and vowel spread shift; without them too little is left                                             |
| Few vowels, under 20           | no estimate                           | under 10 vowels every set fails; from 10 to 19 vowel spread is off                                            |
| No band end found by the check | all seven, as today                   | but see "What the check misses"                                                                               |

## Part 1: missing high sounds

The unit is the scale of Heard as: -1 typical masculine, +1 typical feminine. Values are median shifts against the same take at full band, long takes; changing side is both groups together.

| Version          | Left out       | Female | Male  | Changes side   |
| ---------------- | -------------- | ------ | ----- | -------------- |
| 3.4 kHz, phone   | nothing        | -1.59  | -0.63 | 36 %           |
| 3.4 kHz, phone   | all but pitch  | -0.53  | -0.35 | 21 %           |
| 3.9 kHz, link    | nothing        | -1.24  | -0.41 | 19 %           |
| 3.9 kHz, link    | "s", resonance | -0.49  | -0.02 | 3 %            |
| 4.7 kHz, steep   | nothing        | -0.47  | -0.11 | 1 to 2 %       |
| 5.5 kHz, steep   | nothing        | -0.12  | -0.01 | 0 to 1 %       |
| 5.5 kHz, steep   | "s"            | -0.05  | 0.00  | 0 to 1 %       |
| 7 kHz, steep     | nothing        | 0.00   | 0.00  | 0 to 1 %       |
| 8 kHz, Bluetooth | nothing        | 0.00   | 0.00  | 0 to 1 %       |

- **Pitch only is no way out.** Even on a good recording it stays inside the shown range for only about 85 % of people, and for only about a third of the mixed voices, whose pitch and vowels point different ways.
- **On a phone band (300 to 3400 Hz) pitch itself is wrong**, above all the upper pitch of low voices: +2.5 noise bands in the male group. The page says "Pitch still counts" there.
- **"s" between 5 and 7.5 kHz is partly the filter's own edge**: at 5.5 kHz it sits 0.8 noise bands too low in the female group. At 7 kHz it is right.
- **The range** needs no widening from 5 to 8 kHz. Under 5 kHz it would have to be 1.4 to 2.2 times as wide, which does not repair the push to one side.

### How the decision for 5 to 8 kHz came about

1. First run, as registered: no set passed in either class, not even all seven at full band. The female group was too small for the limit on changing sides. That was a planning fault, not a finding.
2. Amendment 1, written after these results were seen, added 120 female and 60 male speakers. On all takes together leaving out "s" passes every limit in all 10 cells.
3. The amendment also asked that this set not fail on the new speakers alone. There it does: in 8 of 10 cells on "inside the shown range" in the male group (about 60 people, too few to be sure of 85 %), in one on the push. It fails the same way at full band, so this comes from leaving out "s", not from the missing band. By the amendment's words the case is still **not settled**.

### What the check misses

These figures are what someone would see with the rule in place.

- A **gentle** roll-off at 3.4 or 3.9 kHz is not found in 77 to 85 % of takes. With all seven, female voices then shift by -0.30 and -0.18 (long takes).
- The check needs a pause of 0.6 s. **12 % of long and 19 % of short takes have none** at full band, so nothing is checked. On a 3.9 kHz link the full error then shows: -1.19 in the female group (short takes).

## Part 2: noise and few vowels

Each figure is the worst cell of its row.

| Recording       | All seven: largest median shift | All seven: inside the shown range | Passes the limits on the estimate | Measurements that fail on their own                    |
| --------------- | ------------------------------- | --------------------------------- | --------------------------------- | ------------------------------------------------------ |
| 11 to 15 dB     | +0.10, male, hiss               | 87 %                              | not with hiss                     | resonance, vowel spread, with hiss vowel brightness    |
| 15 to 20 dB     | +0.06, male, hiss               | 94 %                              | yes                               | resonance, vowel spread                                |
| 10 to 19 vowels | -0.01                           | 95 %                              | yes                               | vowel spread                                           |
| under 10 vowels | -0.05, female                   | 91 %                              | no                                | vowel brightness and "s"; vowel spread: too few people |

- Every set without resonance fails somewhere, mostly on "inside the shown range" in the male group: with fewer measurements the estimate wanders more than the shown range says.
- **This is a much smaller error than a narrow band.** With all seven, at most 2 % of people change side in any cell. At 15 to 20 dB and with 10 to 19 vowels all seven meet every limit on the estimate itself. They fail the rule that each measurement used must hold on its own, and they use the resonance the page rejects.
- "s" holds in all this noise.

## What the rule costs

Public takes without any added fault, 559 per length (VCTK and LibriSpeech). These are read recordings from others; how often people using the app meet each case is not known.

| Takes without a Heard as                | Long (34 s) | Short (15 s) |
| --------------------------------------- | ----------- | ------------ |
| too noisy or few vowels                 | 16 %        | 37 %         |
| also when the band could not be checked | 23 %        | 47 %         |

A band end under 8 kHz is found in under 10 of them, and in 5 % of the takes sent through wide-band Bluetooth.

## Predictions

| Predicted                                                        | Came out                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Under 5 kHz no estimate                                          | yes                                                           |
| 5 to 8 kHz passes without "s"                                    | on all takes, not on the new speakers alone                   |
| The check misses gentle roll-offs                                | yes                                                           |
| In noise "s" fails, and the set without "s" and resonance passes | no: "s" holds; that set fails                                 |
| 10 to 19 vowels pass, under 10 fail, together no estimate        | the limits on the estimate pass, vowel spread fails; yes; yes |

## Limits

Filters, codecs and made-up steady noise, not real devices or rooms. Two groups by corpus label, mostly voices typical for it. The model was fitted on these speakers; each take is compared only with the same person's better one. The cases were tested one at a time.

## To repeat

| Part                | Run         | Commit                                   | sha256 of the table                                                |
| ------------------- | ----------- | ---------------------------------------- | ------------------------------------------------------------------ |
| 1, first            | 51461951483 | 4d29157893d6ea23e9bece320cb994a179dc5903 | `61489fd528caafff3d29cc6c64e36c0bf6ad0a211714d96c30f88419636f0fd7` |
| 1, with Amendment 1 | 51472965052 | 5dd0856635d7a567c9975134998d6507c9fa2c04 | `3051ad1967081b3120991343284dfe947eb20f45d2fcc7b7c8c795c931d60aef` |
| 1, new speakers     | 51472965052 | the same                                 | `0770fdf791618a1c2038217bee93ec2713f3bcd427db73cfd085b49d3794926d` |
| 2                   | 51483796126 | 2c7472247a6e2840e415eebf89a322fed0352fcf | `04334c6579241d0a40c6177fedf6ae514fa68571da1311c33a2f96d92e7b6804` |

Between the first run and the second, shared code of the app was rewritten (`data/measures.json`); model, range and measuring code are the same. Per-take lines of the public corpora are artifacts of the runs; those of Common Voice are in the private data repository.

## Notes (2026-12-24, after an independent review)

No outcome changes.

- **Tables.** Anyone can recount the public takes, so an exact pooled share could give away how many private Common Voice people were behind it, even under 10. Where 0 to 9 of them could be meant, the tables and the figures above now give a range that fits all of these numbers (`bench/private_out.py`). Medians, criteria and verdicts are the same. The files in `bench/bandheard/results/` are written by run 51506345806 from the stored takes; in `first.md` "too few" stands where the first scoring said so. The hashes under "To repeat" are those of the tables as first scored. The new ones:

  | Table      | sha256                                                             |
  | ---------- | ------------------------------------------------------------------ |
  | `first.md` | `b94626e034ca780bfcde3ac33bf1fe7c3763861b890036443051e16be6fee5e0` |
  | `all.md`   | `1ac6a46b7c1114646cd9e9be5a28ec5d8ab4288fafbdbc920da71ed1c2952e7d` |
  | `new.md`   | `f5815f99422db61d8e8147e054b3748bb064b5f7472913295c632c99ab9d2605` |
  | `part2.md` | `298e3cdfa05418c20a921472b4d7788202f87d77caa6c19f9390e1afe64cac5c` |

- **Pitch on a phone band.** Over all takes the median pitch of the male group reads 1.6 semitones too high (0.42 noise bands). A figure of 1.8 given in the report to the lead came from the public takes of the first run only.
- **"8 of 10 cells"** under "How the decision came about" counts two cells of wide-band Bluetooth, which is not part of the class from 5 to 8 kHz. Within the class it is 6 of 8. The outcome is the same.
- **What the app does with this** was decided after the results and departs from them in part: `docs/architecture.md`, "Decided".

## Range (2026-12-24): how much wider for a poorer recording

Registration: `prereg-heard-factors.md` with Amendment 1. Runs 51510920310 and 51512534438. Tables: `bench/bandheard/results/factors.md`, `factors2.md`. The factor multiplies the measurement error the range is drawn from; it is the smallest at which women and men together hold 90 %.

| Recording             | Usual voice: factor | Next take: factor | Next take, factor 1: women, men | With the factor: women, men |
| --------------------- | ------------------- | ----------------- | ------------------------------- | --------------------------- |
| good                  | 0.75                | **1.00**          | 93 to 95 %, 88 %                | the same                    |
| 5 to 7 kHz, without s | 0.90                | **1.05**          | 91 to 95 %, 87 %                | 92 to 95 %, 88 %            |
| 15 to 20 dB           | 0.85                | **1.05**          | 93 to 95 %, 87 %                | 93 to 96 %, 89 %            |
| 10 to 19 vowels       | 1.15                | **1.30**          | 86 to 90 %, 80 %                | 91 to 94 %, 88 %            |

- **Two meanings.** Does the range hold the person's usual voice, or their next take, which has an error of its own? The review's 87 to 88 % is what men get for the next take. For the usual voice the range was wide enough all along, except with few vowels.
- **Chosen after the results:** the next take, with the larger factor of the two sets of sessions. It holds the usual voice as well: men in 92 % or more, with few vowels in at least 88 %; women always more.
- **Women hold more than men in every case.** One factor leaves men 1 to 3 points under 90 %.
- **Map voices:** the range is drawn around all their speech and holds a new take in 96 % or more. Nothing changes there.
- **The seven measurements** keep their error as it is (men 91 to 96 %, women 88 % or more), except vowel spread (women 87 %): factor 1.10.
- **Limits:** about 70 women and 240 men have two good sessions, and only of Common Voice, often on one device. Two weak points at once (noise and a narrow band) were not measured.
