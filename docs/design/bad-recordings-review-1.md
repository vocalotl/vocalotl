# Bad recordings, review 1

Owner, 2026-12-21 (on QA2 O1): "No we should detect bad recordings in general." Rule: `bad-recordings.md`. Design only, no app code. Mockups in `mockups/` (add `?theme=dark` for dark), PNGs in `png/` (rendered with `render.cjs --only badrec`, quantised to 256 colours). Nothing here is approved until the owner answers.

## Mockups

| State | 390 px | 1440 px | Dark |
|---|---|---|---|
| Not counted: didn't match the text (38 / 100 words) | `png/badrec-text-390.png` | `png/badrec-text-1440.png` | `png/badrec-text-dark-*.png` |
| Not counted: too short | `png/badrec-short-390.png` | `png/badrec-short-1440.png` | `png/badrec-short-dark-*.png` |
| Not counted: too quiet | `png/badrec-quiet-390.png` | `png/badrec-quiet-1440.png` | `png/badrec-quiet-dark-*.png` |
| Not counted: too noisy | `png/badrec-noise-390.png` | `png/badrec-noise-1440.png` | `png/badrec-noise-dark-*.png` |
| Caveat on a saved result (too loud) | `png/badrec-caveat-390.png` (`-full`) | `png/badrec-caveat-1440.png` | `png/badrec-caveat-dark-*.png` |

Sources: `mockups/badrec.html` (`?s=text|short|quiet|noise`), `mockups/badrec-caveat.html`.

- **Not counted** (one screen for every fatal reason, from the qa2 no-match card): the reason's icon in an amber circle, the reason as the headline (2–3 words), a "Not counted" tag (save-off icon), one meter (where the take landed against the "Needed" tick; words show "38 / 100", sound meters show no numbers), one fix line, **Retake**. Nothing saved, nothing shown.
- **Caveat**: the normal result, saved, with the amber "7 of 8 fine" checks chip (as shipped), hollow markers and dashed ranges on the values, and the change card saying the limit once: "Not compared · Too loud". On Progress the point is hollow and left out of the trend.

## Questions

**1. Is a wrong or incomplete reading fatal on the mic path too, with no "save as the other text" option?**
Recommendation: yes, as you said. It is the existing passage gate (right text passes 314/314 real takes, wrong text 0/314), so no new limit. Files keep their text detection; the mic path just says "Didn't match the text" and Retake.

**2. Noise: is the take fatal below 15 dB voice-over-noise?**
Recommendation: yes. 15 dB is the bottom of the range the resonance benchmark was validated on; the only evidence below it (a noisy phone channel) has almost three times the error and loses a third of real change. 15–20 dB stays a note. "Too quiet" (below −60 dBFS) is fatal for the same reason: outside every tested level.

**3. Processing signs (sound cut off, noise-reduction fade, browser processing on, clipping): fatal or caveat?**
Recommendation: caveat. We have no measurement of how much they move pitch or resonance, the reading itself is complete, and the sound check before reading already asks to fix them. Voice Isolation is the exception (fatal), because the plan already says to ask for Standard. If you prefer, all of them can be fatal: simpler, but more retakes for problems of unknown size.

**4. Caveat sessions on Progress: hollow point, out of the trend (as mocked), or hidden?**
Recommendation: hollow and out of the trend. The person sees the session happened; no claim rests on it. Hiding it would make a saved session vanish.

## Checks

Words: Not counted: headline 2–3 words, tag 2, one fix line, button 1, meter label 1–3 + "Needed". Caveat: two words added ("Too loud") to the shipped "Not compared" pattern. Only existing tokens, components and Lucide icons (file-text, timer, volume-x, audio-waveform, save-off, triangle-alert); no illustrations.

Accessibility: axe-core 4.x (wcag2a, wcag2aa, wcag21aa, best-practice) through `render.cjs --axe`: 5 states x 2 widths x light and dark = 20 runs, 0 violations. The reason is in words (headline) as well as icon and colour; the meter is `role="img"` with a sentence ("38 of 100 words heard; 80 needed."); a hidden "Nothing from this take was saved." follows the tag; the result card is `aria-live="polite"` and the headline is the page `h1`. Retake is a large button (at least 44 px). Hollow markers on the caveat are decoration; the limit is in the change card text. Not run: real screen readers, keyboard run of a built screen (nothing built).

Self-critique (design-critique checklist): one task per screen, one primary action; the meter shows how far off the take was without numbers a person cannot act on. Risk: "Too short" and "Didn't match the text" share the words meter, told apart only by headline, icon and fix line; that is intended (same measure, different cause). The amber colour of a fatal state matches the warn tone used for checks; red is kept for destructive actions.

Build notes: move focus to the headline when the screen appears; keep the take's audio out of storage on the fatal path (today's "save off" path does this).
