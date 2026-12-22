# Optional measurement modules (DRAFT, 2026-12-21)

Each module is **optional** for the participant and for the pilot. A participant can join none, one or all. Raw audio only with consent opt-in A (and B for reuse). Pre-registration drafts: `prereg-pilot.md`.

|                               | Question it answers                                                                                                     | Extra effort                         | Needs audio | Replaces / decides                                                                                                                                                                | Status                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| **a** Multi-day voice quality | How much do weight and breathiness move between days, same device, nothing trained?                                     | check-in (same passage) on 5 days    | no (export) | checks on phones the shipped bands 5.0 dB (weight), 2.6 dB (breathiness) in `voicequality.ts` (no longer provisional; measured on LibriSpeech chapters, `vq-multiday-results.md`) | ready for approval         |
| **b** Four passages           | Can resonance (and pitch) be compared across Rainbow, North Wind, Bakery, Storm? Do the new texts align on real people? | read all 4 on 2 of the days (+3 min) | no (export) | "Not compared · Different text" rule in `change.ts`                                                                                                                               | ready for approval         |
| **c** Held "ee"               | Does live resonance from a held /IY/ ("heed") agree with the check-in?                                                  | 5 x held "ee" (1-2 s) on 2 days      | **yes**     | whether live resonance enters the resonance drill                                                                                                                                 | **pending owner decision** |

## a. Same-device multi-day bands (weight, breathiness)

- Why: the bands come from audiobook readers on home microphones, chapters as days (`docs/research/vq-multiday-results.md`) and are no longer provisional; phones and browsers are not in them, so this checks them there (rule 3 of `prereg-pilot.md` is moot).
- Do: Rainbow check-in on **5 different days** within 14 days; same device, browser, microphone and room; no voice training in the 2 hours before; your everyday speaking voice, the same each day.
- Data: `h1h2StarDb`, `cppsDb`, frame counts, median pitch, setup key, from the export.
- Matches the app: one day compared with the mean of the first 3.

## b. Four passages

- Why: VCTK showed resonance shifts with the text (false claims 5.9-9.4 %, `docs/research/passage-shift-results.md`), but could not separate text from session noise; Bakery, Storm and North Wind have never been read by people in our tests.
- Do: on 2 of the module-a days, after the Rainbow check-in, read North Wind, Bakery, Storm (order rotated per participant). Same voice as the Rainbow reading.
- Data: pitch, resonance, words found, garbage share per passage, from the export.

## c. Held "ee" for live resonance — **pending owner decision**

- Owner has not decided whether to pursue live resonance. Do not run until decided.
- Why: the held /IY/ stand-in nearly passed (`docs/research/live-resonance-results.md`: lower limit −7.4 % vs −7.3 %, coverage 0.86), but on short read vowels, not held ones.
- Do: on 2 days, right after the Rainbow check-in: "heed", then "ee" held 1-2 s at a comfortable pitch, 5 times; also 2 times higher, 2 times lower (F0 check).
- Capture: the app saves no drill audio. Needs either a recorder page outside the public build (as the listening audit) or the phone's recorder app (different processing). Owner decision.
