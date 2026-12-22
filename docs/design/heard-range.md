# Heard as: wide range, wording, Settings (round 1, 2026-12-22)

**Rejected by the owner (2026-12-22): the five steps cannot show a range. See [round 2](heard-range-2.md).**

Mockups only; not approved, nothing built. Follows the independent review of the shipped heard-as range (`map-heard.md`).

Mockup: `mockups/heard-range.html` (states in its header comment). Renders: `png/heard-range-*.png` at 320, 390 and 1280 px, light and dark (`node docs/design/mockups/render.cjs --only heard-range`; where a page is taller than the screen only the `-full` capture is kept). All values, bands and ranges in the mockups are synthetic.

## Facts behind the design

- **A middle result is always a wide one.** On the map, all 56 voices in the three middle bands have a one-take range of 4 or 5 steps, and 149 of 1,976 voices (7.5 %) are wide in all (`data/heard/map_heard.v1.json`). In a simulation with the app's own `m3.ts` and `heard.ts` (true voices at several points between and at the class means, 1,500 takes each), no single take gave a middle band with 3 steps or fewer. So with this state "May lean masculine", "Could be either" and "May lean feminine" no longer headline a card made from one take.
- **More takes help, but not everyone.** Same simulation, voice halfway between the class means, combining takes as a mean with the error divided by their number:

| Takes | All five steps      | Four or more        |
| ----- | ------------------- | ------------------- |
| 1     | 61 % (review: 56 %) | 86 % (review: 84 %) |
| 3     | 9 % (review: 11 %)  | 75 %                |
| 5     | 0 %                 | 38 %                |

At 60 % of the way to the female mean, four or more falls from 82 % to 29 % with 3 takes. It assumes takes that differ as separate sessions do; three takes in a row on one day would help less. The simulation is exploratory and is not in the repository.

## Options (A recommended in each)

**1a. Your card, 4 or 5 steps.** The headline is "One take can’t settle it" at card-title size (18 px, not 28 or 22).

- **A `card-a`:** no solid step, no band named. Key: "Could be any of these". One take cannot support a step, so none is drawn.
- **B `card-b`:** "This take: leans feminine" in small text, solid step kept at normal height. Keeps the detail, but the eye still goes to that step.

No next step is offered today: another recording would not narrow anything, because the app does not combine takes.

**1b. Map voices, 4 or 5 steps.** Same headline in the side panel. The phone sheet and list say "Wide range".

- **A `map-a`, `list-a`:** keeps the solid step, "All its speech: leans feminine" in the panel. That result has more than one take behind it.
- **B `map-b`, `list-b`:** no solid step in a wide range.

When your own range is wide there is no ◆ on the voice's steps; the text says "You: wide range".

**Later (not in the app): combine takes.** `later-1` the offer, `later-3` narrowed, `later-3-wide` still wide. The dashed frame and "LATER" are annotations, not UI. The offer says "May narrow the range", since most voices near the middle stay wide after 3 takes.

**2. Key on your card.** Your range is where your usual result may lie, not where another take lands. On map voices "One take" is right and stays.

- **A `key-a`:** "Could also be". **B `key-b`:** "Usual range" (sounds more certain than it is).
- "Cues and evidence" (`why`): "Pale steps: one take varies, so your usual result may be one of these."

**3. Settings before you have chosen.**

- **A `settings-a`, `-everywhere`, `-hidden`:** the existing segmented control with Everywhere, Map only, Hidden. First visit is "Map only", which is what the app really does. One tap hides all.
- **B `settings-b`, `map-optin`:** nothing on the map until you turn it on. The switch reads "Off" truthfully, but few people would find the map result.

**4. Hide dialog (`dialog`).** One option: the map is named.

**5. Key for the small steps.**

- **A `map-a`, `list-a`:** a pale step and "One take", once: list header, "Heard as" column header, under the row in the phone sheet.
- **B `rowkey-b-sheet`, `rowkey-b-list`:** both "All its speech" and "One take".

## Exact wording

| Where                               | Text                                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Wide, card and panel headline       | One take can’t settle it                                                                                                          |
| Wide, list and sheet                | Wide range                                                                                                                        |
| Wide, card key (A)                  | Could be any of these                                                                                                             |
| Wide, card, screen reader (A)       | Could be anything from masculine to feminine.                                                                                     |
| Wide, card (B)                      | This take: leans feminine. Key: This take / Could also be                                                                         |
| Wide, panel (1b A)                  | All its speech: leans feminine                                                                                                    |
| Wide, panel, screen reader          | One take: masculine to feminine. You: wide range.                                                                                 |
| Wide, list and sheet, screen reader | Heard as: Wide range, one take: masculine to feminine, all its speech: leans feminine                                             |
| Your own wide range on a voice      | You: wide range                                                                                                                   |
| 1 to 3 steps, card key              | Could also be                                                                                                                     |
| 1 to 3 steps, card, screen reader   | Band 5 of 5. Could also be either way or leans feminine. (Names the pale steps only; nothing after the band when there are none.) |
| Cues and evidence                   | Pale steps: one take varies, so your usual result may be one of these.                                                            |
| Settings (A)                        | Show how a recording may sound: Everywhere / Map only / Hidden                                                                    |
| Settings (A), line under it         | Your results and voices on the map / Voices on the map, not your results / Not shown                                              |
| Settings (B), line under it         | Off. Covers your results and the map.                                                                                             |
| Dialog, both places it appears      | It goes from every result and from the map. Turn it back on in Settings.                                                          |
| Later                               | 1 of 3 takes; Add a take; May narrow the range.; 3 takes together; 3 takes can’t settle it                                        |

## Design critique (own output)

First impression: the wide card is calm; the evenly lit steps are the picture and the headline explains them. It uses no amber, warning icon or dashed steps, so it is not mistaken for "Less certain" or a failed recording. The sentence is about the take, not the person.

| Finding                                                                                                    | Severity | Result                                                          |
| ---------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| On phones only the solid step is named, so a wide card had no words under its steps                        | Moderate | Fixed: "Masculine" and "Feminine" at the two ends               |
| ◆ would still give your own wide result one exact step on the map                                          | Moderate | Fixed: no ◆, "You: wide range"                                  |
| The later offer read as a promise                                                                          | Moderate | Fixed: "May narrow the range", and a still-wide state is drawn  |
| "Map only" alone does not say whose voices                                                                 | Minor    | Fixed: the line under the title changes with the choice         |
| 320 px: "Heard as", the sheet's voice name and the list's ear icon wrapped badly; cue names met their bars | Minor    | Fixed                                                           |
| Dialog buttons stacked raggedly at 390 px                                                                  | Minor    | Fixed: full width when stacked                                  |
| List rows took a hover tint although they are not clickable                                                | Minor    | Fixed                                                           |
| "Heard as" and "Perception estimate" name the same thing                                                   | Minor    | Kept: existing wording                                          |
| Inner corners of the two end steps look square, and there is a gap under the solid step's name on phones   | Minor    | Kept: drawn as the shipped component; worth fixing in the build |

## Accessibility review (WCAG 2.1 AA)

- axe-core (A, AA, best practice): no violations in all 118 state, width and theme combinations.
- Contrast: muted text 6.9:1 light, 7.9:1 dark; pale-step border 5.4:1 and 6.7:1 on the card; solid against pale fill 3.1:1 and 3.3:1. The key and the text also say it, so colour is never the only cue.
- Selected Settings segment has a border and heavier text besides its fill. All three segments are 44 px high.
- Reflow: no page overflow at 320 px (equal to 1280 px at 400 % zoom).
- Screen reader: steps are one image with the text above; the small steps are hidden and replaced by words. The line under the Settings title is a status, so a change is announced.
- Keyboard: Settings uses the existing `Segmented` buttons (Tab, then Enter or Space). The dialog is the existing `ConfirmDialog`.
- Kept from the app: chips and the Map/List control are under 44 px with a mouse and grow for touch; the switch in 3B is 44 × 26 px.
- Not done: a pass with a real screen reader. The mockups are static; do it on the build.

## Questions for the owner

1. 1a, 1b, 2, 3 and 5: A or B? 4: is the wording right?
2. Is it fine that the three middle headlines no longer appear for a single take?
3. Combining takes: plan it? If so, up to 3 or up to 5, given that near the middle 3 in 4 voices are still wide after 3?
4. With 3A, should "Never" on the first-result card hide everything, as now, or become "Map only"? The card asks only about your own voice, so "Map only" fits it better.
