# QA round 2, review 1 (owner decisions O1, O3, O5, A1)

Source: `docs/qa/release-1-internal-qa-round-2.md` (open items). Design only, no app code. Mockups in `mockups/` (`qa2-*.html`, add `?theme=dark` for dark), PNGs in `png/` (rendered with `render.cjs --only qa2`). Nothing here is approved until the owner answers.

## O1. Mic reading of a different text than the one picked

Picked Storm, read Rainbow. On the mic path, run the same passage detection as for files.

| State | 390 px | 1440 px |
|---|---|---|
| Another text clearly matches: one line, two taps | `png/qa2-mic-390.png` | `png/qa2-mic-1440.png` |
| No text matches: not saved, Retake | `png/qa2-mic-nomatch-390.png` | `png/qa2-mic-nomatch-1440.png` |

Source: `mockups/qa2-mic.html` (`?s=match`, `?s=nomatch`).

- Match: the two marks with ≠, "Sounds like Rainbow", **Save as Rainbow** (primary), **Retake**. Nothing is saved or shown in Progress until a tap.
- No match: "Didn't match the text", a "Not saved" tag, **Retake**. No numbers, nothing enters Progress.
- A good reading of the picked text shows neither screen.

**Question:** Detect on the mic path too, with these two states?
**Recommendation:** Yes. It reuses the file detector, so no new wording beyond these lines.

## O5. Text control on Progress with four texts (390 px)

| Option | 390 px |
|---|---|
| A. 2 x 2 grid, all four visible | `png/qa2-progress-text-390.png` |
| B. Chip row that scrolls sideways | `png/qa2-progress-text-scroll-390.png` |
| C. Menu (one button, list opens) | `png/qa2-progress-text-menu-390.png` |

Source: `mockups/qa2-progress-text.html` (`?v=grid|scroll|menu`).

**Question:** Which control for four texts?
**Recommendation:** A. All four, with their counts, are visible in one look and one tap; the set is fixed at four, so it does not grow. B hides the fourth text off-screen; C adds a tap and hides the counts. A costs one extra row (about 50 px).

## O3. Skip to content

| State | 390 px | 1440 px |
|---|---|---|
| Hidden (normal) | `png/qa2-skip-390.png` | `png/qa2-skip-1440.png` |
| Keyboard focus (first Tab) | `png/qa2-skip-focus-390.png` | `png/qa2-skip-focus-1440.png` |

Source: `mockups/qa2-skip.html` (`?s=focus`).

A button-sized link, first in the tab order, off-screen until focused; then it sits top left over the bar with the focus ring. It moves focus to the main content. Mouse and touch users never see it.

**Question:** Add it?
**Recommendation:** Yes. It saves 7 tab stops on every page, at no cost to anyone else.

## A1. Progress calendar cells

| Option | 390 px |
|---|---|
| 24 px cells (8 weeks fit at 390 px, 12 on desktop) | `png/qa2-calendar-24-390.png` |
| 14 px cells (12 weeks), Sessions list below as the equivalent | `png/qa2-calendar-390.png` |

Source: `mockups/qa2-calendar.html` (`?v=24|14`).

**Question:** Make the cells 24 px, or keep 14 px?
**Recommendation:** Keep 14 px. Every session is also a row in the Sessions list on the same page, so WCAG 2.2 SC 2.5.8 is met by its equivalent-control exception (WCAG 2.1 AA has no target-size rule). 24 px cuts the calendar from 12 to 8 weeks on a phone.

## Checks

Mockups use only existing tokens, components and Lucide icons; no illustrations. Words: O1 four phrases, O5 and A1 none new, O3 three words. `charts.js` `calendar()` got an optional cell size (default 14, other pages unchanged).
