# Live with resonance (mockup, 2026-12-22)

Waits for the owner's approval; no app code. Source `mockups/live-reso.html` (states and options in its header), drawing in `mockups/assets/live-reso.js`, checks in `mockups/live-reso.test.cjs`, PNGs `png/live-reso-*`. Voices are synthetic, with the scatter, delay and response measured in `docs/research/live-resonance-raw.md`. The dot rate is the one expected from the next labeller, about twice today's on phones (`?r=now` shows today's).

## Picked: a dot per vowel, under the pitch line

- Each vowel is one dot on the pitch line's own time axis. Higher is brighter. Old dots get smaller and paler.
- **The spread is the reliability.** No average, no line through the dots, no number, no status pill: one dot is off by about 8 %, so each of those would look surer than it is.
- Your start is a dashed line with the target side shaded, as on pitch. A preset shows its band instead.
- A value off the scale is an open arrow at the edge.

| State                      | Shown                                                                |
| -------------------------- | -------------------------------------------------------------------- |
| Before Start               | "Each vowel is a dot"                                                |
| Steady                     | Dots on both sides of the start line                                 |
| Voice changing             | Most dots on one side                                                |
| Few vowels, silence        | Few or no dots, hatched while silent                                 |
| Held vowel                 | A tight row of dots, with gaps                                       |
| Held "oo" or "aw"          | Few or no dots: "oo" is mostly taken for "aw" and reads far too dark |
| Held vowel, first labeller | "Needs words" (that labeller is no longer in the app)                |
| Too noisy                  | Hatched, no dots, "Too noisy" (noise reads as brighter)              |
| No start value             | No start line; the preset's band                                     |

## Not picked: a strip without time

`?c=strip`: the same dots on one darker-to-brighter strip, like breathiness. It is about 50 px shorter, but dots cover each other, a change is hard to see because old and new dots mix, and "brighter" points right while pitch points up.

## Critique and accessibility

| Found or foreseen                                    | Answer                                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Dots merged where vowels follow fast                 | Thin ring in the card colour                                                                                        |
| Palest dots fell under 3:1 when fading to nothing    | Fade stops at half strength (3.2:1 at worst), size carries age too                                                  |
| At 1280×800 the card ran under the dock              | Shorter pitch chart on low windows                                                                                  |
| "vs you" icon had a label without a role             | `role="img"`                                                                                                        |
| Start line and preset band together crowded the lane | Only one of them                                                                                                    |
| Dots could flood a screen reader                     | Dots are never announced. The lane is one image with a short summary; only "too noisy" and "needs words" are spoken |

Checked at 320, 390 and 1280 px, light and dark, every state: axe (WCAG 2.1 A and AA) clean, no overlap or wrapping in the lane, the card keeps its height, targets at least 44 px, nothing animates or reacts to hover. Not tested with a real screen reader.

Left as is: at 320×640 breathiness is below the fold; pitch and resonance fit. The pitch line can cross its own labels; that is the shipped chart.

## Needed to build

1. `livereso.rs`: give out one value per vowel (time, vowel, both halves), not only the 10 s reading; report a long vowel in 150 ms pieces from its start.
2. Running speech: show every vowel, unfiltered. Held vowels (vowels that touch, 0.3 s or more; `hold` in `LiveVowel`): show a piece only (`isShown` in `app/src/lib/livevowel.ts`) when both halves have a value (`formants` is not null), they are within 15 %, and it is not labelled "aw". Pieces before the 0.3 s point count as running speech. The confirm passed (`live-vowels-3-results.md`).
3. Run the labeller in the Live worker (`LiveVowels`) and add its 1.39 MB to the idle preload (`app/src/lib/preload.ts`), or Live needs the network. Its cost on a phone is not measured yet.
4. A "Too noisy" gate that is fast enough. **No dots before it exists:** noise reads up to 2 to 3 % too bright. The breathiness gate lags by about 55 s when a room gets louder, and its faster rule failed (`live-breath4-results.md`). Round 5's rule passed for breathiness, but at 30 dB it failed for resonance: dots 1.3 to 1.4 % too bright in rooms and voices, 2 % for men (`live-breath5-results.md`).
5. Start line from the saved resonance, preset bands from the target.
6. Done: the labeller for held vowels is in the app, hidden. "Needs words" is no longer needed for "ah" and "ee"; a held "oo" or "aw" still shows nothing and may need a hint.
7. Redraw at 4 Hz or less with reduced motion.
