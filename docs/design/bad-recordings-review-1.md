# Bad recordings, review 1

Owner, 2026-12-21 (on QA2 O1): "No we should detect bad recordings in general." Rule: `bad-recordings.md`. Design only, no app code. Mockups in `mockups/` (add `?theme=dark` for dark), PNGs in `png/` (rendered with `render.cjs --only badrec`, quantised to 256 colours). Nothing here is approved until the owner answers.

## Mockups

| State                                               | 390 px                                | 1440 px                      | Dark                           |
| --------------------------------------------------- | ------------------------------------- | ---------------------------- | ------------------------------ |
| Not counted: didn't match the text (38 / 100 words) | `png/badrec-text-390.png`             | `png/badrec-text-1440.png`   | `png/badrec-text-dark-*.png`   |
| Not counted: too short                              | `png/badrec-short-390.png`            | `png/badrec-short-1440.png`  | `png/badrec-short-dark-*.png`  |
| Not counted: too quiet                              | `png/badrec-quiet-390.png`            | `png/badrec-quiet-1440.png`  | `png/badrec-quiet-dark-*.png`  |
| Not counted: too noisy                              | `png/badrec-noise-390.png`            | `png/badrec-noise-1440.png`  | `png/badrec-noise-dark-*.png`  |
| Caveat on a saved result (too loud)                 | `png/badrec-caveat-390.png` (`-full`) | `png/badrec-caveat-1440.png` | `png/badrec-caveat-dark-*.png` |

The rows below say "Not counted", the tag as first drawn; the owner renamed it "Not saved" (Owner answers) and `badrec.html` and the PNGs now show the new tag.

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

## Owner answers (2026-12-21)

The owner answered this review and the mockups `mockups/badrec.html` and `mockups/badrec-caveat.html`:

1. **Build the fatal state** ("Build it"): a take that fails a hard check shows the mockup card and Retake, and is **not saved** (no history, no Progress).
2. **Tag text: "Not saved"** replaces "Not counted" everywhere in the design ("Not compared" stays for saved takes).
3. **Saved takes with a softer problem:** on Progress a **hollow point labelled with the reason**, left out of the trend and of progress claims.

Earlier answers the build relies on: "No we should detect bad recordings in general" (the "save as the other text" flow is dropped; wrong text on the mic path is simply fatal). Which problem is fatal, which leaves one measure out and which is a note was decided by the lead from the recording-problems study (`bad-recordings.md`, "Revision after the recording-problems study"); the owner did not choose individual thresholds.

## Review (independent, 2026-12-21)

Reviewer did not author the rule or mockups. Checked against `guidelines.md`, the shipped result screens, `qa2-mic.html`, and every cited document.

**Evidence check.** Confirmed from the cited files: passage gate 104/104, 105/105, 105/105, 0/314, 24/24 + 16/16 and 0/120 + 0/48 (`mfa-labels-results.md` B), words found min 88.0% and garbage max 4.6% (`passage-shift-results.md`), RMSE 0.0158 / slope 0.899 clean and 0.0425 / 0.661 stress (`bench/RESULTS_v3.md`), clean arm SNR 15–40 dB white noise (`gen.py`), aligner 97.8 / 97.2 / 98.0 / 97.5% (`crates/align/README.md`; clipping is 25% of peak, `evalsets.py`), hum 3.32 vs 3.32 st, 6.70 vs 6.88% and 86 of 117 (`pitch-sdc-dev-results.md`, `f0-gating-hum.md`), 7.6% (`change.ts`), 3.8 vs 3 dB AGC. Problems found and fixed in `bad-recordings.md`:

- The "Too noisy" evidence blames noise for the stress-arm loss, but that arm also has a phone channel, µ-law, glottis and nasality changes, and is synthetic; the same arm is quoted again for the band limit. Now stated as confounded; the rule is provisional below 15 dB.
- "Too quiet": the doc said "peak −41 dBFS" against a p95 RMS limit. It is the same statistic (`peakDb` = p95 of 20 ms RMS); the iPhone margin to −60 is about 19 dB. Now stated with the device numbers.
- `unsure-alignment`: the 0.52 is word confidence; the check uses vowel confidence. Wording corrected, no figure claimed for vowels.
- Hum: shift ≤ 0.05 st is with removal on injected hum (20 speakers); said so. Wrong-text word median 40–48% predates the relabel (38% after); synthetic totals now show their parts. "Owner-era" wording removed.
- Every unvalidated rule was already marked provisional; none is cited without a source.

**Critique.** Words: the Not counted card meets the rule (headline 2–3 words, 1 tag, one fix line, "Needed"). Fixes: (1) the caveat said the limit three times (amber chip, amber triangle in the card, hollow markers). The card icon is now neutral (volume), like the shipped "Not compared · Different mic". (2) Voice Isolation and Not enough speech were in the rule but not mocked; added (`?s=isolation`, `?s=speech`, no meter). (3) "On Progress the point is hollow" was not mocked; added `badrec-caveat.html?s=progress`, with a direct label "Too loud" so the hollow point is not explained by shape alone. Still open for the owner: "Not counted" (nothing saved) and "Not compared" (saved) differ by one word. If that reads as confusing, "Not saved" is the alternative for the fatal tag. A one-measure caveat is not mocked.

**Accessibility.** axe-core 4.14 (wcag2a/aa, 21a/21aa, best-practice; then also 22aa) on 8 mockup states (6 fatal, caveat, Progress) x 1440 and 390 x light and dark: 0 violations. Also 0 violations and no horizontal scroll at 320 px for the original 5 states. axe "incomplete": the stepper tick glyph, a shipped component. Hand-computed contrast (WCAG relative luminance), light / dark: meter fill on track 4.93 / 9.57; tick on track 15.6 / 13.7; icon on its circle 5.0 / 9.3; badge text 5.0 / 9.3; dashed range border on track 3.31 / 4.05; hollow marker stroke on card 6.9 / 8.0 and on track 6.0 / 7.1; Progress solid point on card 3.68 / 6.73, axis 3.78 / 4.51. One failure: the empty meter track on the card is 1.14 / 1.11, so the ends of the scale (where "how far" is judged, with no numbers on the sound meters) were not perceivable. Fixed: 1 px outline in the strong border colour (3.6 / 4.5). Meaning is not by colour alone: reason in the headline and icon, "Not counted" with an icon, the meter is shape and position with a text alternative, the hollow marker differs from solid by fill and carries a label. Retake is 137 x 56 px, Close 44 x 44. Not run: real screen readers, keyboard on a built screen, forced-colours mode.

Files: `mockups/badrec.html`, `mockups/badrec-caveat.html`, `mockups/render.cjs` (new states), `png/badrec-*` (re-rendered, 256 colours), `bad-recordings.md`.
