# QA round 2, review 1 (owner decisions O1, O3, O5, A1)

Source: `docs/qa/release-1-internal-qa-round-2.md` (open items). Design only, no app code. Mockups in `mockups/` (`qa2-*.html`, add `?theme=dark` for dark), PNGs in `png/` (rendered with `render.cjs --only qa2`). Nothing here is approved until the owner answers.

## O1. Mic reading of a different text than the one picked

Picked Storm, read Rainbow. On the mic path, run the same passage detection as for files.

| State                                            | 390 px                        | 1440 px                        |
| ------------------------------------------------ | ----------------------------- | ------------------------------ |
| Another text clearly matches: one line, two taps | `png/qa2-mic-390.png`         | `png/qa2-mic-1440.png`         |
| No text matches: not saved, Retake               | `png/qa2-mic-nomatch-390.png` | `png/qa2-mic-nomatch-1440.png` |

Source: `mockups/qa2-mic.html` (`?s=match`, `?s=nomatch`).

- Match: the two marks with ≠ and one-word captions (Picked, Heard), "Sounds like Rainbow", **Save as Rainbow** (primary), **Retake**. Nothing is saved or shown in Progress until a tap.
- No match: "Didn't match the text", a "Not saved" tag, **Retake**. No numbers, nothing enters Progress.
- A good reading of the picked text shows neither screen.

**Question:** Detect on the mic path too, with these two states?
**Recommendation:** Yes. It reuses the file detector, so no new wording beyond these lines.

## O5. Text control on Progress with four texts (390 px)

| Option                            | 390 px                                 |
| --------------------------------- | -------------------------------------- |
| A. 2 x 2 grid, all four visible   | `png/qa2-progress-text-390.png`        |
| B. Chip row that scrolls sideways | `png/qa2-progress-text-scroll-390.png` |
| C. Menu (one button, list opens)  | `png/qa2-progress-text-menu-390.png`   |

Source: `mockups/qa2-progress-text.html` (`?v=grid|scroll|menu`).

**Question:** Which control for four texts?
**Recommendation:** A. All four, with their counts, are visible in one look and one tap; the set is fixed at four, so it does not grow. B hides the fourth text off-screen; C adds a tap and hides the counts. A costs one extra row (about 50 px).

## O3. Skip to content

| State                      | 390 px                       | 1440 px                       |
| -------------------------- | ---------------------------- | ----------------------------- |
| Hidden (normal)            | `png/qa2-skip-390.png`       | `png/qa2-skip-1440.png`       |
| Keyboard focus (first Tab) | `png/qa2-skip-focus-390.png` | `png/qa2-skip-focus-1440.png` |

Source: `mockups/qa2-skip.html` (`?s=focus`).

A button-sized link, first in the tab order, off-screen until focused; then it sits top left over the bar with the focus ring. It moves focus to the main content. Mouse and touch users never see it.

**Question:** Add it?
**Recommendation:** Yes. It saves 7 tab stops on desktop (2 on a phone) on every page, at no cost to anyone else.

## A1. Progress calendar cells

| Option                                                        | 390 px                        |
| ------------------------------------------------------------- | ----------------------------- |
| 24 px cells (8 weeks fit at 390 px, 12 on desktop)            | `png/qa2-calendar-24-390.png` |
| 14 px cells (12 weeks), Sessions list below as the equivalent | `png/qa2-calendar-390.png`    |

Source: `mockups/qa2-calendar.html` (`?v=24|14`).

**Question:** Make the cells 24 px, or keep 14 px?
**Recommendation:** Keep 14 px. Every session is also a row in the Sessions list on the same page, so WCAG 2.2 SC 2.5.8 is met by its equivalent-control exception (WCAG 2.1 AA has no target-size rule). 24 px cuts the calendar from 12 to 8 weeks on a phone.

## Checks

Mockups use only existing tokens, components and Lucide icons; no illustrations. Words: O1 four phrases plus the captions Picked and Heard, O5 and A1 none new, O3 three words. `charts.js` `calendar()` got an optional cell size (default 14, other pages unchanged).

## Review (independent, before the owner)

Checked: the four mockups against `guidelines.md` (words and visuals) and the shipped components (`Progress.svelte` text filter and calendar, `CalendarStrip.svelte`, `App.svelte` landmarks and tab order); axe-core 4.14.1 (wcag2a, wcag2aa, wcag21a, wcag21aa, best-practice) on 9 states (mic match and no match, text control grid, scroll and menu, skip hidden and focused, calendar 14 and 24 px) x light and dark x 390 and 1440 px = 36 runs. Before: 32 clean, 4 with one violation (`aria-allowed-attr`, 4 nodes: `aria-pressed` on the menu's `menuitemradio` rows, option C). After: 0 violations in all 36. Contrast: tokens documented at 5.4:1 or better for text; calendar cell vs empty cell about 3.2:1 light (non-text 3:1, SVG fills are not checked by axe, computed by hand). Targets: text options and menu rows 44 px; Save and Retake large buttons; calendar 14 px is the A1 case above. Focus order: skip link first, then logo, then the page. O1: the mismatch is stated in words ("Sounds like Rainbow", "Didn't match the text", "Not saved") as well as by the ≠ and x icons, so not by icon or colour alone.

Changed:

- O1 match: the two marks had no text (screen readers heard only the new text, sighted users had to know the cloud and rainbow marks). Added captions "Picked" and "Heard" and a hidden "Picked Storm, heard Rainbow." The visible line is now the page `h1` (it was a paragraph under a hidden `h1` with other wording, so it was read twice). Result area is `aria-live="polite"`.
- O5: the mockup showed "Bakery 0", but the shipped filter lists only texts with at least one session. Counts now 7, 2, 1, 1 (all four present). Menu option C: removed `aria-pressed` from `menuitemradio` (the axe violation), selection styled from `aria-checked`.
- A1: heading now "Recording dates" as shipped; the note badge was a sentence that ran out of the card at 390 px and repeated the Sessions list caveat; now "14 px · 12 weeks" / "24 px · 8 weeks".
- O3 text: 7 tab stops is the desktop side nav; on a phone only the logo and Settings precede the content (the tab bar follows `main`).
- PNGs re-rendered (`render.cjs --only qa2`) and quantised to 256 colours; the skip PNGs are unchanged.

Not changed, for the owner or the build:

- O5 A differs from the shipped control: the shipped filter is one grey segmented track that already wraps at four texts; A is separate chips in a grid. Both are one look, one tap; A is a restyle.
- A1 recommendation rests on the Sessions list being an equivalent; the shipped list is `History` on the same page, and the calendar day buttons keep their "Open session, date" names.
- Build notes: move focus to the result heading when it appears; the skip link target `main` needs `tabindex="-1"` as in the mockup.
- Not run: real screen readers, keyboard run of the built app (nothing built).

## Owner answers (2026-12-21)

- O5 text control on Progress: "2×2 grid" — approved (option A).
- O3 skip link: "No". Not built.
- A1 calendar: "Keep 14 px". No change.
- O1 wrong text on the mic: the owner asked "Why would this even happen". Still open; not built.

Built: O5 option A in `app/src/components/Progress.svelte` (2-column grid of chips: mark, name, count; one row of four from 640 px). Tests: `app/e2e/qa2.spec.ts` (2, 3 and 4 texts at 360, 390 and 412 px, no overflow) and `app/e2e/passages.spec.ts`.
