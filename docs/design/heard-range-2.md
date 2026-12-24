# Heard as: one range on one scale (round 2, 2026-12-22)

Concept A approved by the owner and built (2026-12-22); this replaces the five steps of `map-heard.md`. Owner on round 1: "No. The problem is that the bar approach is not able to clearly represent the range. Redesign it to actually show a range if that's what we want."

Mockup: `mockups/heard-range-2.html` (states in its header comment). Renders: `png/range2-*.png` (`node docs/design/mockups/render.cjs --only range2`). Your ranges are what the app's own `m3.ts` gives for four made-up sets of cues (2,000 draws, 5th to 95th percentile). The ranges of map voices follow a mock rule.

## The scale

**Position between a typical masculine and a typical feminine voice.** It is the model's log-likelihood ratio divided by the ratio a typical voice of that side gets _with the same cues measured_. 0 is where both sides fit equally well, −1 and 1 are typical voices, and the drawn scale runs from −1.5 to 1.5.

Share of the scale the same four recordings cover (`range2-axes`):

| Recording                      | Probability | Log-odds, −14 to 14 | Position |
| ------------------------------ | ----------- | ------------------- | -------- |
| Clear                          | 1 %         | 27 %                | 27 %     |
| Middle                         | 97 %        | 29 %                | 25 %     |
| To one side                    | 68 %        | 28 %                | 28 %     |
| Widest (no pitch or resonance) | 98 %        | 32 %                | 57 %     |

- **Probability** is either a sliver or nearly everything: on the map, 1,493 of 1,965 voices cover under 5 %, and 100 cover over 80 %. Nobody can sit in the middle. It also invites "97 % of people hear me as feminine", which the model does not say.
- **Log-odds** makes missing cues look precise: with less evidence, both the result and its range shrink toward the middle.
- **Position** keeps the middle a real place and gets longer when less was measured.

**What this corrects.** The five steps stretched the middle: the three middle steps together are only about 14 % of this scale. The 76 map voices that lit all five steps cover about 28 % of it (at most 46 %), and voices with one lit step about as much (23 to 26 %). One take is about equally uncertain for everyone; what differs is where the range lies. So **no recording covers nearly everything on an honest scale**. The widest found in 1,151 synthetic recordings covers 57 %, and only with pitch and resonance missing.

**Bands** are gone from the picture. They stay only as a middle mark and in the headline.

**Past the end:** the cap becomes an arrow head. With these ends, 39 % of map voices have an arrow and 1.6 % lie wholly past an end (drawn as a short stub with an arrow).

Map figures use the shipped model on the map's own voices (in sample), as exploration. The build must use the out-of-fold model.

## Concepts

- **A. Span (pick), `range2-concept-a`.** Thin track, one solid bar with end caps, this take as a diamond cut out of the bar. Follows the app's "Now, 95% range" mark: ink is you, with a diamond. It has no soft outlined box (Target) and no dashed line (Start).
- **B. Hill, `range2-concept-b`.** The shape of likely results, as the pitch curves on Home. Shows that the edges are less likely, but its height draws the eye more than its width, and Home uses hills for groups of people.
- **C. 20 takes, `range2-concept-c`.** Twenty equally likely results as dots. Good for explaining chance, but it looks like 20 real recordings, and it blurs at list size.

**A** is the only one whose length is the message, and the only one that still works 8 px high (`range2-glance`).

## The pick

- **Your card** (`range2-card-clear`, `-middle`, `-side`, `-wide`). The headline follows the bar. When cues are missing, the existing "not measured" line explains the long bar.
- **Map panel and phone sheet** (`range2-map`). The voice in teal and you in ink, on one scale.
- **Map list** (`range2-list`). You are the first row, on the same scale as every voice below. No words beside the bars.
- **Less certain** (`range2-card-less`, `range2-map-less`). Icon and words, no scale. Your card is as shipped.
- **Cues and evidence** (`range2-why`). The scale with three short lines.
- **Unchanged from round 1:** Settings (Everywhere / Map only / Hidden), the hide dialog, and no trace on the map when hidden.
- **Changed from round 1:** "One take can't settle it" is dropped, because the bar says it. The diamond stays in a wide range: a small mark inside a long bar no longer reads as the answer. A voice's "All its speech" mark is dropped: it sits near the centre of its bar.

## Exact wording

| Where                                                   | Text                                                                                                                                           |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Under the scale                                         | Masculine, Middle, Feminine (list: the two ends)                                                                                               |
| Half the scale or more                                  | Wide range                                                                                                                                     |
| All past 0.2 on one side                                | May sound feminine / May sound masculine                                                                                                       |
| Two thirds or more one side, none past 0.2 on the other | Middle to feminine / Masculine to middle                                                                                                       |
| Otherwise                                               | Around the middle                                                                                                                              |
| Card key                                                | This take; Possible range                                                                                                                      |
| Panel and sheet key; list                               | One take; You (list: One take)                                                                                                                 |
| Evidence                                                | This take. / 9 in 10 times, your usual result is on the bar. / Near the ends: typical voices the model learned from. Not a share of listeners. |
| Screen reader, card                                     | This take: the feminine side. Possible range: the middle to the feminine side, 28 % of the scale.                                              |
| Screen reader, panel                                    | One take: the feminine side to the feminine end, 32 % of the scale. You: the middle to the feminine side, 28 % of the scale.                   |
| Screen reader, list                                     | Heard as: Middle to feminine. One take: the middle to the feminine end, 31 % of the scale                                                      |

Changed 2026-12-22 (review of the build): "Middle to feminine" and "Masculine to middle" only when the bar does not reach past 0.2 on the other side, else "Around the middle"; exactly 0.2 counts as the middle; a range wholly past an end is read as "past the feminine end" or "past the masculine end", without a share; the take's line under Cues and evidence no longer says the usual result may be anywhere on the bar, which is a 90 % range.

Changed 2026-12-23 (owner): the middle of the scale is worded "Ambiguous" (the label under the scale, the headlines "Ambiguous to feminine", "Masculine to ambiguous" and "Ambiguous", the screen-reader sentences and the chip "Heard as ambiguous"), wherever this page says "middle" for a result.

Changed 2026-12-24 (owner, [map panel](mockups/map-measures-final.html)): the headline names the parts of the scale the range covers (masculine below −0.2, ambiguous from −0.2 to 0.2, feminine above), and replaces the two-thirds rows above. Half the scale or more is still "Wide range". Low and high in one part: "May sound masculine", "Ambiguous" or "May sound feminine". Two parts: "Masculine to ambiguous" or "Ambiguous to feminine". All three: the measured point decides ("Masculine to ambiguous", "Ambiguous", "Ambiguous to feminine"). 20 map voices changed their words.

## What the build needs

- **App:** `takeSpan` keeps the position of each draw instead of its band, and returns two numbers. `bandScorer` already computes the ratio. The divisor (expected ratio of a typical voice for the cues present) is a short closed formula from the model file. No new recording data.
- **Map:** `map_heard.v1.json` holds only band numbers. `map_heard.py` must also write position, low and high per voice (about 20 s to run, out of fold), and `prepare-data.mjs` must pass them on.
- **"Heard in between"** on the plot uses the middle bands (56 voices). It should become "the bar crosses the middle" (184 voices), so the plot and the bars agree.
- **Evidence page:** remove the limit "Make a middle result a sound of its own", which contradicts the scale.

## As built

`HeardRange.svelte` is the one mark (card, list, panel, phone sheet, Cues and evidence); `lib/heard.ts` holds the scale, the headline and the take's range; `bench/mapheard/map_heard.py` exports the map voices' position and range, out of fold.

- Choices the mockup left open:
  - "You" is in the map list only when you have a recording; its heard-as part only with "Everywhere". Without it the two ends are named under the list's key.
  - Cues and evidence shows your bar and its three lines only when you have an estimate of your own.
  - A less certain voice has no scale. If every simulated take of yours is less certain, the bar is a stub at the take.
  - The list's cells and your row start "Heard as: …" for a screen reader, as in the wording above.
- Out of fold, the bar crosses the middle for 177 of 1,965 ranged voices (the mock's in-sample figure was 184), 39 % have an arrow head and 1.7 % lie wholly past an end. Range width as a share of the drawn scale (5th, median, 95th percentile, widest): F 13, 28, 34, 54 %; M 5, 24, 30, 42 %.

## What it still cannot show

- **How people hear it.** The model learned from labelled voices; agreement with listeners is untested. A middle bar means middle cues, and one listener may still hear such a voice clearly one way.
- **How sure the model is of a side.** Near the middle, a small step on the scale changes the model's answer a lot. The middle mark inside the bar is the only sign of that.
- **The exact ends.** The bar covers 9 in 10 simulated takes, using average variation between sessions, not your own.

## Design critique (own output)

| Finding                                                                                        | Result                                                                 |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| The first draft's ink diamond with a white ring cut short bars in two: the mark beat the range | Fixed: thicker bar, diamond cut out of it                              |
| The middle mark beside an end cap looked like a second cap                                     | Fixed on the card: it hangs below the track. Kept in the list, in grey |
| The diamond hid most of a short bar in the list                                                | Fixed: no diamond there; the row says "You"                            |
| An empty scale for "Less certain" looked like a full bar                                       | Fixed: icon and words                                                  |
| At 320 px, list labels, the sheet headline and cue names wrapped                               | Fixed                                                                  |
| Most ranges have a similar length                                                              | Kept: it is true, and the position tells them apart                    |

**Glance test** (`range2-glance`, about 50 px of bar room each side of the middle): in A the widest is twice as long as the others, "clear" stands free of the middle mark, "middle" straddles it and "to one side" starts at it. The last two are the closest pair. This is my own check, not a test with people.

## Accessibility review (WCAG 2.1 AA)

- axe-core (A, AA, best practice): no violations in 84 combinations (14 states, 3 widths, light and dark).
- Contrast, light / dark: your bar on the card 17.8 / 17.8, on the track 9.5 / 8.7. Voice bar on the card 5.4 / 6.7, on the track 2.9 / 3.3, so a 2 px gap separates cap and track. Middle mark 3.8 / 4.5. The track is faint (1.9 / 2.0); the end words carry its extent.
- Colour is never the only cue: you and the voice differ by diamond, lane order and row name. The key repeats the diamond.
- No page overflow, overlapping scale labels or wrapped cue names at 320, 390 and 1280 px (scripted check).
- Each scale is one image with a text label; in the list the bars are hidden and replaced by words. Nothing unclickable reacts to hover.
- Not done: a pass with a real screen reader.

## Questions for the owner

1. A, B or C?
2. Is it right that nearly every range now covers a quarter to a third of the scale, and that position tells them apart?
3. Are "Middle to feminine" and "Around the middle" good headlines for your own voice?
