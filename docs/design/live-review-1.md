# Live redesign: independent review 1 (2026-12-21)

Scope: `mockups/live.html` (every `m`, `s`, `aim`), `live-target.html` (`s=custom`), `live.md`, plan M4c. I rendered them myself with Playwright at 390×844 and 1440×900, light and dark, deviceScaleFactor 1, and ran axe-core (WCAG 2.0/2.1 A+AA) at 390 on every state. I also simulated deuteranopia and protanopia and recomputed the preset ranges from `data/cues/*.speakers.v3.jsonl`. Method: design-critique and accessibility-review checklists.

**Verdict:** the direction is right. One screen, preset bands, a smoothed trace and position-coded bands all match what the owner asked for. Fix 1–6 before owner review. The rest can wait for the build.

## Ranked findings

| # | Sev | Finding | Recommendation |
|---|---|---|---|
| 1 | High | **The meter is pushed below the controls.** At 390 the Target picker and Try rows take the first 375 px, so the pitch card starts halfway down. With `m=all`, resonance, weight and breathiness sit entirely below the dock, and you can't scroll while you speak. The previous approved live-pitch mockup put the meter first. | Meter first. Collapse Target to one chip in the header or the pitch card ("Feminine ▾"). It opens the picker sheet, which already exists as `live-target`, so drop the second, inline picker. With `m=all`, shorten the trace (about 160 px) so all four rows fit above the dock at 390. |
| 2 | High | **Layout shift on every pause.** In `silent` and `noise`, a banner ("Say “aaah”" or "Background noise, not voice") is inserted above the card and pushes the meter down about 60 px. It comes back after every natural pause, which is the "glitches and realigns" feel the owner complained about. | No banner. Show the state only in the trace overlay and the pill slot, which keep their size. Nothing above the meter changes size while Live runs. |
| 3 | High | **The same state is said three times.** Noise appears as a banner, a pill and a trace overlay; No voice the same way. With "Voice" next to "In range", there are two green pills for one fact. This breaks the "say a limit once" rule. | Keep one cue: the hatched overlay on the trace, labelled Noise or No voice. Drop the Voice pill: the trace drawing is the voice indicator, and the header keeps only the status pill. |
| 4 | High | **The Live preset disagrees with the goal.** In `goals.js`, "A mix of both" targets 165–185 Hz and resonance 102–108. Live maps it to Androgynous 145–170 Hz and 98–103. "Higher and brighter" is a direction (raise), but Live turns it into a fixed 170–230 range, so a user at 150 Hz who is raising sees "Below" all the time. | If the user has a goal, Live's default target is that goal's own range ("Your goal"), and the presets are alternatives. Only a user with no goal defaults to a preset. See open question 2. |
| 5 | High | **Resonance presets are finer than the reading can resolve.** Live resonance error is ±11–12 % (`live-resonance-results.md`, `held-iy-results.md`). Masc, Andro and Fem together span only 87–115, so one reading's error covers all three presets. Widening Andro to 95–106 does not fix this. The pill would flip between In range and Below on noise alone. | See open question 1. Draw no resonance pill until live vowel labels pass a pre-registered agreement check. When they pass, draw the marker with its error whisker and give status only when the whisker clears a band edge. Set the band widths from the measured error. |
| 6 | Med | **There is no "uncertain reading" state.** Plan M4c requires "uncertain readings flagged", and the old mockup had them as open circles. Smoothing can hide an octave error or draw a wrong value confidently. | Keep one cue: while the tracker is unsure, the trace is dotted or thinner. No words. |
| 7 | Med | **Contrast of the selected band's label fails (1.4.3).** These are 12 px semibold labels on the selected band. Fem `--female-text` on `--female-band-core`: 3.5:1 light, 3.7:1 dark. Masc on `--male-band-core`: 4.1:1. Axe misses SVG text on SVG fills. | Put a halo or plate behind the label, or use `--text` for the label on the selected band and keep the hue in the fill. |
| 8 | Med | **Status pills are announced at frame rate.** `aria-live="polite"` wraps the pill, which can flip several times a second near a band edge. | Announce only a status that has held for at least 1.5 s, and at most one announcement every 3 s. Same rule for No voice and Noise. Keep the Hz value out of the live region. The trace `role=img` label carries the current value for on-demand reading. |
| 9 | Med | **Weight and breathiness "Higher" use the warning colour.** Higher than your usual is not a fault, and these measures have no target. | Use neutral pills (surface-2 background, arrow icon) for vs-you measures. Keep ok/warn colours for target status only. |
| 10 | Med | **"Hear it" is hidden before Start.** In the ready state the Try row is gone, yet the natural order is to hear the target, then try. | Put "Hear it" as an icon button in the pitch card header, available in every state. |
| 11 | Med | **The Try prompts don't do anything visible.** Glide up, Hold "ee" and Read aloud are radio chips, but picking one changes nothing on the meter, so they are words without a cue. | Either draw the prompt as a ghost guide on the trace (a rising line for Glide, a flat line at the band centre for Hold) or drop the prompts. Don't ship radio chips that only change their own state. |
| 12 | Med | **Touch targets are below the project's 44 px.** The mic chip, Hear it and the three prompt chips are 36 px tall. They pass WCAG 2.5.8 (24 px), but `live.md` claims 44 px and the plan requires it. | Make them 44 px, or remove them per findings 10–11. |
| 13 | Med | **Replay has no size limit.** Live runs until Stop, and all of its audio is kept in memory, so a 20-minute session is large. | Keep the last 60 s of audio, or a 16 kHz 16-bit ring buffer. "In range %" counts voiced time only. Write both down in `live.md`. |
| 14 | Low | **The 74 % bar has no label in the Done state.** It shows a target icon and "74%" with nothing saying what it measures. | Add "In range" (2 words). |
| 15 | Low | **The picker sheet repeats strips.** Each preset card draws two full Masc/A/Fem strips, 8 strips in all. The sheet also has no "No target" option, which the inline picker does have. | One strip per measure, with the three bands as the selectable items. Add No target. |
| 16 | Low | **1440 doesn't use the width.** It shows a 590 px single column with the measures below the fold. | At ≥1024 px, put Target and Hear in a left column and the meter on the right with full height. |
| 17 | Low | **Reduced motion is not handled.** The scrolling trace has no `prefers-reduced-motion` rule. Pause, Stop, Hide (2.2.2) is met by Stop and the content is essential. | Under reduced motion, redraw the trace at ≤4 Hz with no easing and no halo animation. |
| 18 | Low | **Plan text vs tokens.** Plan §design says "no pink/blue gender coding", but the approved tokens already use rose and cobalt for F and M with shapes. Live adds hatching, position (Fem always on top) and text labels, so it is not colour alone. In the deuteranopia and protanopia simulations, Fem turns grey but stays distinct from the hatched Andro band. | Fine as drawn. Update the plan line to "never colour alone" so the two don't contradict. |

**Word count** (visible text at 390): pitch live 39; all measures 62; ready 32; silent 42; noise 55; hear 44; done 33; picker 45; custom 65. Most of it is labels, so the screens are lean. The only real excess is the triple noise / no-voice wording (finding 3) and the repeated strip labels in the picker (finding 15).

**Axe:** 0 violations on all 11 states, light and dark. Finding 7 is outside what axe checks.

## Preset numbers

Recomputed from `data/cues/{librispeech,vctk}.speakers.v3.jsonl`, using the dev folds of `m3_speakers.json` with exclusions and R-7 quantiles as in `bands.ts`. There are 960 F and 1,016 M speakers. 10th–90th percentile: pitch M 96.4–144.6 Hz, F 172.1–230.4 Hz; scale M 0.874–0.980, F 1.028–1.146. These match `live.md`.

One error in `live.md`: it says "rounded to 1 Hz", but pitch uses 95 (from 96.4) and 170 (from 172.1), which are rounded outward to 5 Hz. Either say so, or use 96–145 / 145–172 / 172–230. I prefer saying so, because round numbers are easier to read.

## Dropped drill features

Safe to drop: the Practice index, the 3-step how-to, heed/who'd with the drift rule (it measured no resonance), the timed attempt, the unsure count and the median, the next-step card, and "slowly".

Not safe as drawn:
- **Independent aims per measure.** Plan M4c says each measure can be raised, lowered, kept or explored on its own, for example steady pitch while exploring resonance. The presets tie pitch and resonance together. Custom must allow "off" per measure, and the plan bullet needs updating.
- **"Keep near my usual"** for pitch is lost. Custom covers it if it can start from the user's own level.
- **Uncertain flags** (finding 6).

Try layer: Hear it earns its place. The prompts add clutter unless they draw a guide on the trace (finding 11).

## Masculine / Androgynous / Feminine wording

The plan's qualitative rule governs the *perception estimate*: no androgyny threshold, and a posterior near 0.5 is not an androgynous percept. Preset names are targets the user picks, not a reading of them. They fit the rule if:
- (a) status words never name a gender. The mockup already holds to this: In range, Above, Below.
- (b) "How ranges are set" says they are measures of reference voices.

The pitch Andro band has some perceptual support (Gelfer & Bennett's ambiguous 145–165 Hz zone). The resonance Andro band has none, and it is narrower than the reading error (finding 5). The result screen calls the same 10–90 % bands "Female range / Between groups / Male range". That is acceptable, since one names descriptions and the other names targets, but the owner should know the same numbers will carry two names.

## Recommended answers to the open questions

1. **Resonance Andro band:** neither option. Don't draw a resonance status at all until live vowel labels pass a pre-registered check. Then size the bands from the measured error, with the whisker rule in finding 5.
2. **One target or Live-only:** one target. Live opens on the goal's own range ("Your goal"). Presets are offered when there is no goal, or as a temporary choice that doesn't change the goal.
3. **Rename Practice → Live:** yes, with the same icon spot. Change the icon from a dumbbell to `audio-lines`.
4. **Weight and breathiness vs own usual:** show them, but only once their live readings are tested. Use neutral colours (finding 9) and keep the "vs you" tag. Until then, hide them; don't show greyed-out rows.
5. **No target and the prompts:** keep No target. Keep the prompts only as trace guides (finding 11), otherwise drop them.
6. **M/A/F wording:** acceptable under the conditions above.
7. **Resonance "Waiting" between vowels:** yes, but hold the last reading dimmed for about 2 s before showing Waiting, so the row doesn't flicker during speech.
