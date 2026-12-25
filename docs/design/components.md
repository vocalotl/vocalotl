# Components: one way to draw each thing

Screens place things; `app/src/design` draws them. A screen that needs a new look gets it as a variant there, after the owner has seen a mockup. This is the "Show" layer of [the architecture](../architecture.md). Colours, type and spacing are in [the design system](design-system.md).

## Components

Every file in `app/src/design` is in one of these tables; `design/primitives.test.ts` fails when the two differ. Every control has rest, hover, press, focus and disabled; a target is at least 44 px high. The map, the pitch chart, the strips and the calendar are in `app/src/components` and are made of these.

### Controls

| Primitive     | Draws, and its variants                                                                           | Accessibility                                   |
| ------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `Button`      | primary, secondary, tonal, ghost, danger, danger-outline, option, stop, record; 44 or 56 px; busy | The text is the name; busy keeps the focus      |
| `IconButton`  | plain, boxed, round; with words from 1024 px; a link with `href`                                  | `label` is the name and the tooltip             |
| `PlayButton`  | still, playing, failed                                                                            | The name says what plays; the time left is text |
| `TextLink`    | plain, back, onward, away (new tab), inline                                                       | A link that opens a new tab says so             |
| `FileButton`  | `link` beside the record button, `button` in a row                                                | Opens the file chooser                          |
| `Chip`        | filter, opens a panel (`ok`, `warn`, `more`), `pick`                                              | `aria-pressed` or `aria-expanded`               |
| `Segmented`   | 2 to 5 options, with or without icons; `fill`, `edged`                                            | Buttons, or a radio group with arrow keys       |
| `Choice`      | card, tile, preset, row                                                                           | Radio group; the whole card is the target       |
| `Switch`      | on, off                                                                                           | Always a visible label                          |
| `Field`       | one line of text under its name; `code`                                                           | The name is tied to the input                   |
| `NumberField` | a number with its unit in a line of words                                                         | Named for a screen reader                       |
| `RangeSlider` | one or two thumbs: thumb, knob, line                                                              | Slider with a spoken value                      |
| `ActionMenu`  | actions, or one of several                                                                        | Menu with arrow keys                            |
| `MicPicker`   | the microphone in use and the others                                                              | An `ActionMenu`                                 |

### Surfaces and layout

| Primitive       | Draws, and its variants                                                     | Accessibility                             |
| --------------- | --------------------------------------------------------------------------- | ----------------------------------------- |
| `Card`          | plain, section, link, with a cover link; paddings; float, inset, tint, edge | A section is named by its head            |
| `CardHead`      | icon, title, what belongs to it, what stands at the end                     | Title level 2, 3 or none                  |
| `Cover`         | a picture that is one link                                                  | Named by its label                        |
| `Row`           | plain, link, whole row in a list, with a control at the end                 | One main target                           |
| `Divided`       | things with a hairline between them                                         | Takes the list element it is given        |
| `Collapsible`   | box, text, line, more; `near` keeps the arrow by the title                  | Native details                            |
| `Dialog`        | a question with its answers, side by side or stacked                        | Alert dialog; focus stays inside          |
| `ConfirmDialog` | yes or no                                                                   | Both buttons name the action              |
| `Sheet`         | bottom sheet on a phone, side panel above                                   | Dialog; Escape closes                     |
| `SidePanel`     | a panel the page is used beside                                             | A landmark, not a dialog                  |
| `Dock`          | the bar at the bottom of a focus screen                                     | Reachable at 200 % text                   |
| `PageHead`      | way back, title, a pill or line, actions; compact                           | One `h1`                                  |
| `Title`         | hero, page, card, section                                                   | Can take the focus                        |
| `Heading`       | card, sub, item, minor, group                                               | The level is the page’s                   |
| `FitHeadings`   | headings small enough that no word is cut                                   | —                                         |
| `Hero`          | the first screen: pills, title, one line, two actions, an example           | —                                         |
| `AppNav`        | sidebar, rail, tab bar                                                      | Landmarks; the current page is marked     |
| `TopBar`        | the phone’s top bar                                                         | Links are named                           |
| `FocusHeader`   | close or back, stepper or title, microphone                                 | The current step is marked                |
| `Toast`         | message, with an action, failure                                            | Status; waits while pointed at or focused |

### Words

| Primitive      | Draws, and its variants                                             | Accessibility                                 |
| -------------- | ------------------------------------------------------------------- | --------------------------------------------- |
| `Badge`        | ok, warn, accent, neutral, muted, record; 24 or 32 px; plain, quiet | Icon or word, never colour alone              |
| `Notice`       | warn, info, idle                                                    | Words or icon, never colour alone             |
| `Note`         | a quiet line with an icon                                           | The icon is decoration                        |
| `Line`         | an icon and words; `warn`                                           | The words say what the icon does              |
| `IconText`     | an icon beside words over several lines; three icon sizes           | The icon is decoration                        |
| `Facts`        | short facts under their names                                       | Terms and their values                        |
| `Passage`      | a text to read aloud                                                | —                                             |
| `PassageMark`  | the mark of a text, small or large                                  | Named when the name is not beside it          |
| `Empty`        | a card with nothing in it yet                                       | The icon is decoration                        |
| `IconBadge`    | an icon in a circle or a square                                     | Decoration                                    |
| `StartPicture` | what a starting point changes                                       | Decoration                                    |
| `Tip`          | the box beside a picked point                                       | Takes the pointer only when it holds controls |

### Results and measures

| Primitive     | Draws, and its variants                                   | Accessibility                           |
| ------------- | --------------------------------------------------------- | --------------------------------------- |
| `Metric`      | name, number, unit, range; `lg`, `md`, `live`             | Read as one sentence                    |
| `Answer`      | what a card concludes; `sm`, `lg`                         | Text                                    |
| `VerdictMark` | the icon of a verdict                                     | The shape says it                       |
| `ChangeRow`   | one measure of your change                                | Words beside the picture                |
| `Compare`     | two takes side by side                                    | —                                       |
| `CompareRow`  | one part of a comparison                                  | Mark, words and numbers                 |
| `CheckTiles`  | one tile for each thing checked                           | Name and finding in words               |
| `Checks`      | what was checked and how it went                          | An icon and a value                     |
| `MeasureRow`  | one measurement, closed or open                           | One button that says whether it is open |
| `DataTable`   | a table of values                                         | Table headers                           |
| `FirstNext`   | after one recording: the first and the next               | Words under the marks                   |
| `ProgressBar` | how much of a task is done                                | Progress bar                            |
| `Phases`      | the steps of something timed                              | Each step is named                      |
| `Timer`       | the time of a take and what is left                       | Not read aloud                          |
| `LevelMeter`  | input level; amount against a need; which way a cue pulls | Meter, or a picture in words            |
| `LikelyRange` | a cue’s likely range with this recording on it            | A sentence                              |
| `NoiseBar`    | your value against what chance covers                     | Words                                   |
| `BarList`     | labelled bars on one scale                                | The figure is beside the bar            |
| `ChanceRuler` | a span around zero                                        | The ends are printed                    |
| `DotCount`    | `on` of `n`                                               | The text beside it says it              |
| `DayGrid`     | days as cells, some of them buttons                       | Tips name the days                      |
| `Peaks`       | a take as bars                                            | Decoration                              |
| `Wave`        | a recording as bars, the played ones coloured             | Goes in a `RangeSlider`                 |

### Charts and marks

| Primitive     | Draws, and its variants                                                                      | Accessibility                         |
| ------------- | -------------------------------------------------------------------------------------------- | ------------------------------------- |
| `Mark`        | you, earlier you, start, session, female, male and the other marks of the charts and legends | Shape as well as colour               |
| `Legend`      | marks and their words                                                                        | A list                                |
| `VoiceRange`  | one value and its range; small, large                                                        | A hole for a voice, a diamond for you |
| `VoiceShapes` | how the female and male voices are spread                                                    | Names over the shapes                 |
| `ShapeNames`  | the names of `VoiceShapes`                                                                   | Hidden from a screen reader           |
| `VoiceKey`    | which mark is whose                                                                          | Hidden from a screen reader           |
| `HeardRange`  | voices from masculine to feminine                                                            | One labelled image                    |
| `VoiceStrip`  | one measure against two groups of voices                                                     | Names on the ridges and a sentence    |
| `Plot`        | a chart you move in                                                                          | One tab stop, arrow keys              |
| `PlotSurface` | the map’s svg                                                                                | The caller gives role and name        |
| `PlotPart`    | the parts of the map and its overview                                                        | —                                     |
| `Axis`        | gridlines, ticks and names                                                                   | Text in the chart                     |
| `Trace`       | the parts of a running chart                                                                 | —                                     |
| `Trend`       | the lines of a chart over time                                                               | —                                     |
| `Range`       | ranges in a chart over time                                                                  | —                                     |
| `TargetBand`  | what a goal or Live aims at                                                                  | Edges as well as a tint               |
| `BandDefs`    | the hatches of a chart                                                                       | A pattern, not only a colour          |

## Rules

`npm run check` in `app/` runs `scripts/check-components.mjs`, and every finding fails. It reads the parsed source, not its text, so a comment or a string cannot trip it. `src/componentCheck.test.ts` has good and bad examples of every rule.

For screens (outside `src/design`):

| Rule              | Not allowed                                                                   |
| ----------------- | ----------------------------------------------------------------------------- |
| `raw-control`     | a button, link, input, details or anything else that takes the focus          |
| `headless-import` | `bits-ui`                                                                     |
| `raw-primitive`   | the class of a primitive on another element                                   |
| `drawn-mark`      | a small svg of a fixed size                                                   |
| `look`            | any style that does not place something: colour, type, border, shadow, motion |
| `hover-style`     | `:hover` and `:active`                                                        |
| `css-import`      | a stylesheet                                                                  |
| `leaking-style`   | a selector that matches in other components                                   |

For every component and stylesheet:

| Rule               | Not allowed                                                  |
| ------------------ | ------------------------------------------------------------ |
| `typed-colour`     | a colour outside `tokens.css`                                |
| `typed-type`       | a size, weight, line height or tracking outside `tokens.css` |
| `typed-radius`     | a corner outside `tokens.css`                                |
| `typed-shadow`     | a shadow outside `tokens.css`                                |
| `typed-motion`     | a duration or curve outside `tokens.css`                     |
| `typed-space`      | a margin, padding or gap outside `tokens.css`                |
| `typed-size`       | a size in pixels other than the icon sizes 16, 20 and 24     |
| `typed-breakpoint` | a width other than 640, 900 and 1024                         |
| `text-switch`      | a layout that a script switches for large text               |
| `token-name`       | an unknown or old token, or a fallback for a token           |
| `unstyled-class`   | a class that no style reaches                                |

What the check cannot see is tested in the browser (`e2e/gallery.spec.ts`): nothing that cannot be used answers the pointer, on the gallery and on the screens.

## Text at 200 %

No script watches the text size. A layout that needs another arrangement is a container and holds its own query in `rem` (`@container (max-width: 18rem)`), which follows both the text size and the room there is; a row that can wrap just wraps. A media query cannot do this, because its `rem` ignores the size the page has. `e2e/reflow.spec.ts` proves it.

## The gallery

`#/gallery` on the development server (`npm run dev`) shows the primitives in their variants and states. It is not in the built app. A new variant that is missing there fails the type check; a missing primitive fails `design/primitives.test.ts`. The e2e test runs axe on it in light and dark, at 320 to 1440 px, at 200 % text, while hovered and pressed, and on everything that opens.

Pictures before and after a change (`e2e/visual.spec.ts`, in `app/`):

```sh
VISUAL_DIR=/tmp/before npx playwright test visual --update-snapshots   # before the change
VISUAL_DIR=/tmp/before npx playwright test visual                      # after it: every changed pixel fails
```

They cover the gallery, 14 screens and 15 states that no address opens (first use, sound check, recording, not saved, Live while it runs, sheets, dialogs, opened details), each at rest, hovered and focused, light and dark, 320 and 1280 px, 100 and 200 % text. The screens come from the built app, because the workers do not run on the development server. Drive is not in them; `drive.spec.ts` covers it. They are made on one machine and never committed.

## What each thing looks like

Approved by the owner on 2026-12-24.

1. Pills: one look, 24 px in cards and 32 px beside a heading. Each keeps its own icon.
2. Choices: one card, 1 px border, 2 px accent when chosen, 20 px dot.
3. Segmented control: 44 px high everywhere.
4. Text links: one gap, one arrow for back, one for onward.
5. Number fields: 44 px high, 12 px corner.
6. Your mark: one diamond. Small in text and legends, without a halo; large on maps, with one. `VoiceRange` keeps its own point, cut out of the bar.
7. Warnings: 4 px edge, 12 px corner.
8. Icons: only 16, 20 and 24 px. The large ones of `IconBadge` are pictures, not icons.
9. The soft button's word gets darker under the pointer.
