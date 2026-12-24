# Components: one way to draw each thing

Status: 2026-12-24. The check runs. Step 1 is done where the look stays the same: the missing primitives exist and the hand-made parts that looked like them use them. The three voice parts are approved and being built. The visible changes wait for the owner.

Screens place things; `app/src/design` draws them. A screen that needs a new look gets it as a variant there, after the owner has seen a mockup. This is the "Show" layer of [the architecture](../architecture.md). Colours, type and spacing are in [the design system](design-system.md).

## Today

- 43 primitives. The screens still draw by hand: 60 controls, 17 small svg marks, 5 boxes with a primitive's class, 22 hover styles.
- Built with step 1: `Choice`, `Dialog`, `Dock`, `Empty`, `Field` (text), `Legend`, `Mark`, `Notice`, `PageHead`, `PlayButton`, `Row`, `Tip`; more looks for `Card` and `Collapsible`. `TopBar` and `FileButton` moved in.
- Where the same thing had several looks, the primitive has them all, each with a name (`Choice`: card, tile, preset, row). The visible changes below make them one.
- Not built: `TextLink`, the number `Field`, one `Badge`, `Metric`, `TargetBand`, `Axis`, `Range`, `RangeSlider`, the round `IconButton`.
- `goals.css` is shared by five goal screens.

## Target set

"Takes in" is what goes when the primitive is ready. Every control has rest, hover, press, focus and disabled; a target is at least 44 px high.

### Controls

| Primitive     | Variants and sizes                                                                 | Accessibility                                         | Takes in                                                                    |
| ------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| `Button`      | primary, secondary, tonal, ghost, danger, danger outline; 44 and 56 px; busy, link | Text is the name; busy keeps the focus                | Live's and Reading's start and stop buttons                                 |
| `IconButton`  | plain, boxed, round; link                                                          | `label` is name and tooltip                           | `RoundButton`; the round buttons in History, Voices near you, top bar, Live |
| `PlayButton`  | 44 and 56 px; still, playing, failed                                               | Name says what plays; time left is text               | `ClipButton`, Live's replay                                                 |
| `TextLink`    | plain, back, onward, leaves the app                                                | A link that opens a new tab says so                   | nine hand-made links                                                        |
| `Chip`        | filter (on, off, female, male), opens a panel (fine, note, more)                   | `aria-pressed` or `aria-expanded`                     | `DisclosureChip`, map preset chips, Live's target chip                      |
| `Segmented`   | 2 to 5 options, with or without icons                                              | radio group, arrow keys                               | the goal's and Live's aim buttons                                           |
| `Choice`      | card, row, tile                                                                    | radio group, arrow keys, the whole card is the target | storage, goal start, goal voices, Live's presets, reading texts             |
| `Switch`      | on, off                                                                            | always a visible label                                | none                                                                        |
| `Field`       | text, number with unit; fine, wrong                                                | label, unit and fault are tied to the input           | goal and Live numbers, goal name, "Delete everything" word, file input      |
| `RangeSlider` | one or two thumbs                                                                  | slider with a spoken value                            | goal band, Live's target handles, recording position                        |
| `ActionMenu`  | actions, one of several                                                            | menu, arrow keys                                      | `MicPicker` becomes a use of it                                             |

### Surfaces and text

| Primitive               | Variants and sizes                                                                      | Accessibility                                               | Takes in                                             |
| ----------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------- |
| `Card`                  | plain, section, link, with one action; normal, tight, wide padding                      | a section is named by its head                              | hand-made cards; `CardHead` stays its first row      |
| `Row`                   | plain, link, with an action at the end                                                  | list item; one main target                                  | the ten kinds of list rows                           |
| `MeasureRow`            | closed: name, small `VoiceShapes` and `VoiceRange`; open: the full ones and the numbers | one button at least 52 px high that says whether it is open | the map panel's rows, later the session's voice rows |
| `Collapsible`           | card, plain, in a line of text                                                          | native details                                              | seven hand-made disclosures                          |
| `Dialog`                | confirm, with content                                                                   | alert dialog, focus stays inside                            | `ConfirmDialog`, "Delete everything", import         |
| `Sheet`                 | side, bottom                                                                            | dialog, Escape closes                                       | none                                                 |
| `Toast`                 | message, with an action, failure                                                        | status                                                      | none                                                 |
| `Notice`                | information, note, problem                                                              | icon and words, never colour alone                          | `.notice`, `ErrorMessage`, `Findings`, checks        |
| `Empty`                 | page, card                                                                              | icon is decoration                                          | five empty states, `IconBadge` with fixed sizes      |
| `Badge`                 | neutral, fine, note, problem, accent; 24 and 32 px                                      | icon and word                                               | `ValuePill`, nine hand-made pills                    |
| `Metric`                | label, value, unit, range; 36 and 48 px                                                 | read as one sentence                                        | Latest, session, Live and map numbers                |
| `PageHead`              | title, back link, actions                                                               | one `h1`                                                    | five page heads                                      |
| `Dock`                  | bottom of a focus screen                                                                | reachable at 200 % text                                     | goal, Live and Reading docks                         |
| `FitHeadings`           | wraps a page whose titles hold long words                                               | titles stay whole at 200 % text in a narrow box             | the accuracy pages                                   |
| `AppNav`, `FocusHeader` | as now                                                                                  | landmarks; the current page is marked                       | `TopBar`                                             |
| `LevelMeter`            | input level; amount against a need                                                      | meter                                                       | the bars in Not saved, Live and Sound check          |

### Chart parts

One definition each, as svg and as a legend mark, for the map, the strips, Progress, Live and Heard as.

| Part          | Means                                                                                                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Mark`        | you (diamond; small in text and legends without a halo, large on maps with one), earlier you (hollow), start, this voice, female (circle), male (triangle)                    |
| `VoiceRange`  | one value and its range: a thick middle half, a thin usual range, the value cut out as a hole; two sizes, for this voice and for you. In the map's rows, Heard as and the key |
| `Range`       | your 95 % range on a time chart (bar) and on the map (outline)                                                                                                                |
| `VoiceShapes` | how the female and male voices are spread, with room for `VoiceRange` below; small and full. The strip that `DistStrip` draws can become a third size                         |
| `TargetBand`  | what the goal or Live aims at                                                                                                                                                 |
| `Axis`        | lines, ticks and names, in the 12 px type step                                                                                                                                |
| `Legend`      | `Mark` and a word, one gap                                                                                                                                                    |
| `Tip`         | the box beside a picked point: map and Progress                                                                                                                               |

`VoiceRange`, `VoiceShapes` and `MeasureRow` are approved ([mockup](mockups/map-measures-final.html), build notes under `?view=notes`) and are being built with the map's voice panel. `HeardRange` keeps its scale and words and draws `VoiceRange`; `HeardKey` goes. Other screens take them from there.

The map, the pitch chart, the strips and the calendar stay in `components/` and are made of these.

To go: `RoundButton`, `DisclosureChip`, `ValuePill`, `ConfirmDialog` (into `Dialog`), `MicPicker`, `GroupMark` (into `Mark`), `goals.css`. Gone: `Tooltip` (into `IconButton`), `RangeStrip`, the old token names.

## Rules

`npm run check` in `app/` runs `scripts/check-components.mjs`. It reads the parsed source, not its text, so a comment or a string cannot trip it. `src/componentCheck.test.ts` has good and bad examples of every rule.

For screens (outside `src/design`):

| Rule              | Not allowed                                                                                      | Now   | Zero after |
| ----------------- | ------------------------------------------------------------------------------------------------ | ----- | ---------- |
| `raw-control`     | a button, link, input, details or anything else that takes the focus                             | 60    | 7          |
| `headless-import` | `bits-ui`                                                                                        | 1     | 7          |
| `raw-primitive`   | the class of a primitive on another element (the classes are read from `src/design`)             | 5     | 7          |
| `drawn-mark`      | a small svg of a fixed size                                                                      | 17    | 7          |
| `look`            | any style that does not place something: colour, type, border, shadow, motion, cursor; svg paint | 1,383 | 7          |
| `hover-style`     | `:hover` and `:active`                                                                           | 22    | 7          |
| `css-import`      | a stylesheet                                                                                     | 5     | 2          |
| `leaking-style`   | a selector that matches in other components                                                      | 0     | now        |

For every component and stylesheet:

| Rule               | Not allowed                                                        | Now | Zero after |
| ------------------ | ------------------------------------------------------------------ | --- | ---------- |
| `typed-colour`     | a colour outside `tokens.css`                                      | 12  | 7          |
| `typed-type`       | a size, weight, line height or tracking outside `tokens.css`       | 36  | 7          |
| `typed-radius`     | a corner outside `tokens.css`                                      | 8   | 7          |
| `typed-shadow`     | a shadow outside `tokens.css`                                      | 13  | 7          |
| `typed-motion`     | a duration or curve outside `tokens.css`                           | 4   | 4          |
| `typed-space`      | a margin, padding or gap outside `tokens.css`                      | 61  | 7          |
| `typed-size`       | a size in pixels other than the icon sizes 16, 20 and 24           | 110 | 7          |
| `typed-breakpoint` | a width other than 640, 900 and 1024                               | 7   | 7          |
| `text-switch`      | a layout that a script switches for large text (`data-large-text`) | 25  | 7          |
| `token-name`       | an unknown or old token, or a fallback for a token                 | 0   | now        |
| `unstyled-class`   | a class that no style reaches                                      | 4   | 7          |

Step 7 stands for the last of steps 2 to 7. There are no exceptions. What is not moved yet is counted per file in `scripts/check-components.counts.json`:

- More than counted fails, with the lines. A new file has no count, so it must be clean.
- Fewer than counted fails too, until `npm run check:lower` has lowered the count. The command never raises one.
- Every push compares the totals with the ones before it (`pages.yml`), so a count raised by hand fails too. A new rule starts at zero.
- A style that moves unchanged from a screen into a primitive takes its count along, by hand; the total cannot rise.
- `npm run check:list -- Live.svelte` lists what is left in a file.

The check stays a script because it needs what Svelte knows: which style reaches which element, and which part of a selector is global. Sudsy's patterns see one file and one language at a time.

What the check cannot see is tested in the browser (`e2e/gallery.spec.ts`): nothing that cannot be used answers the pointer, on the gallery and on the screens.

## Text at 200 %

Today a script (`app/src/lib/textSize.ts`) marks the page when text is large, and 16 files style against the mark. That is a second switch beside the width. CSS can do it alone: a container query in `rem` (`@container (max-width: 20rem)`) follows the text size and the room there is. A media query cannot, because its `rem` ignores the size the page has.

Each primitive that needs another arrangement is a container and holds its own query. Each step takes out its share. `reflow.spec.ts` stays as it is and proves it. The script and the mark go in step 8.

## The gallery

`#/gallery` on the development server (`npm run dev`) shows every primitive in every variant and state. It is not in the built app. A new variant that is missing there fails the type check; a missing primitive fails `design/primitives.test.ts`. The e2e test runs axe on it in light and dark, at 320 to 1440 px, at 200 % text, while hovered and pressed, and on everything that opens.

Pictures before and after a change (`e2e/visual.spec.ts`, in `app/`):

```sh
VISUAL_DIR=/tmp/before npx playwright test visual --update-snapshots   # before the change
VISUAL_DIR=/tmp/before npx playwright test visual                      # after it: every changed pixel fails
```

They cover the gallery, 14 screens and 15 states that no address opens (first use, sound check, recording, not saved, Live while it runs, sheets, dialogs, opened details), each at rest, hovered and focused, light and dark, 320 and 1280 px, 100 and 200 % text. The screens come from the built app, because the workers do not run on the development server. Drive is not in them; `drive.spec.ts` covers it. They are made on one machine and never committed.

## Changes to see first

Everything else keeps its pixels. These make several versions equal, so they need the owner's yes before they are built:

1. Pills: one look, 24 px in cards and 32 px beside a heading.
2. Choices: one card, 1 px border, 2 px accent when chosen, 20 px dot.
3. Segmented control: 44 px high everywhere.
4. Text links: one gap, one arrow for back, one for onward.
5. Number fields: 44 px high, 12 px corner.
6. Your mark: one diamond. Small in text and legends, without a halo; large on maps, with one. `VoiceRange` keeps its own point, cut out of the bar.
7. Warnings: 4 px edge, 12 px corner.
8. Icons: only 16, 20 and 24 px, as the design system says.
9. The soft button's word gets darker under the pointer: it is 4.2 : 1 today and needs 4.5 : 1.

## Steps

Each step leaves `main` released, starts and ends with the pictures, and lowers the counts. Step 1 comes first. Steps 2 to 7 share no files and can run side by side. A step that needs a change to a primitive makes it in its own small push.

| Step                    | Files                                                                                                                                                                                                                                   | Findings |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1. Primitives           | `src/design`, `tokens.css`, the gallery. Build the missing ones, merge, name the last sizes. Done where nothing looks different; the rest waits for the changes above and for the map, session and Live files that others are changing. | 64       |
| 2. Goal                 | `Goal*`, `goals.css`                                                                                                                                                                                                                    | 214      |
| 3. Recording            | Reading, sound check, first use, storage choice, not saved, top bar, notices                                                                                                                                                            | 226      |
| 4. Progress and session | `Progress`, `History`, `Session*`, charts, strips, voice quality, recording checks, player                                                                                                                                              | 350      |
| 5. Live                 | `Live*`, `PullBar`                                                                                                                                                                                                                      | 252      |
| 6. Map                  | `Map*`, `VoiceMap`, `NearVoices`, `SessionMapCard`, `Heard*`; what the new voice panel leaves                                                                                                                                           | 312      |
| 7. Home and the rest    | Home, Latest, Settings, "How you may sound", accuracy pages, `App.svelte`                                                                                                                                                               | 355      |
| 8. End                  | Delete `textSize.ts`, the counts file and the code for it: every rule is then simply zero.                                                                                                                                              | 0        |
