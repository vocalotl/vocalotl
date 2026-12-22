# Heard-as on map voices (round 1, 2026-12-22)

The five steps, their short words and the data below were replaced by one range on one scale (`heard-range-2.md`, 2026-12-22).

Owner: "If we are putting those measurements on the user's result with a single recording we should be able to do the same for the examples. Same with the gender result."

Scope: the perception model's heard-as result on each comparison voice. Weight and breathiness are out of scope: yours are shown only as change from your own baseline, so there is no absolute value to mirror.

Mockup: `mockups/map-heard.html` (`?v=list`, `?v=plot`, `?s=less`, `?you=0`; `&theme=dark`). Renders: `png/map-heard*.png` (1280 and 390 px, light and dark). Bands of the voices in the mockup are illustrative, not model output.

## Data (checked, nothing shipped changed)

- The map table (`app/scripts/prepare-data.mjs`) is LibriSpeech and VCTK dev-fold speakers only: **1,976 voices** (1,871 LibriSpeech, 105 VCTK). Their source lines (`data/cues/*.speakers.v3.jsonl`) hold all 7 model cues (`f0g_*`, `scale` and `scale_ci95`, `f2_norm_median`, `s_peak_hz_median`, `vowel_dispersion`). No cue is missing for any of them; every voice is scorable. No extraction job is needed.
- Scored exactly as a user's recording (the app's `m3_model.json`, unknown device: offset 0 plus tau², missing-cue and less-certain rules as `m3.ts`; the port matches the app's parity fixture on all 208 scorable cases). Script: kept outside the repo (aggregates only).
  - F (960): Feminine 932, Leans feminine 15, Either way 7, Leans masculine 5, Masculine 1; 7 less certain.
  - M (1,016): Masculine 983, Leans masculine 22, Either way 7, Leans feminine 3, Feminine 1; 4 less certain.
  - With the known corpus offsets instead: same band for 99.6 % F, 98.7 % M.
- **Range ("one take").** A voice's cues are pooled over about 20 minutes; a user's are one passage. The range simulates one take: pooled cues plus one session's cross-session error (Σ_e, frozen in `bench/map_dimensions_frozen.json`, Common Voice 12-clip sessions), 400 draws (2,000 for your own recording, since 2026-12-22), 5th to 95th percentile band. One band only: 702 / 960 F, 892 / 1,016 M. 380 voices' range touches a middle band.
- **In-sample:** the shipped model was fitted on these speakers. Out-of-fold scores (5 refits, `../research/map-heard-oof.md`) keep the same band for 99.4 % of voices and are in `data/heard/map_heard.v1.json`; build from that file.
- **Licence / privacy:** LibriSpeech and VCTK (CC BY 4.0) qualify: their per-speaker derived values are already public in `reference.json`. Common Voice does not (not on the map, no per-speaker values in public files). EARS: only after its test is scored.

## Design

- **Inspector:** a "Heard as" section after "Compared with you": the result card's headline, five steps and Experimental badge. Solid step = from all its speech; pale steps with a 2 px border = where one take of this voice lands; ◆ above a step = your latest result (only when your estimate is on). Key: three 1-2-word items.
- **Less certain:** amber icon, "Less certain", dashed empty steps, one short line.
- **Phone sheet:** one row: ear icon, mini steps, short band word, "you: …".
- **List:** a "Heard as" column (mini steps over the word) in the table; one row with the ear icon in phone rows. Screen readers get the band and the one-take span as text.
- **Plot (optional):** with labels off, a chip "Heard in between" draws voices in the three middle bands as ink rings over grey dots. Not a 5-colour scale: a 5-step diverging palette fails the colour checks on small dots (validator: grey midpoint and pale steps under the separation floors), and 97 % of voices sit in the end band of their label, so colouring every dot by heard-as would mostly repeat the label colour.

## Critique and accessibility (folded in)

- Heard-as moved below "Compared with you": pitch and resonance are what the map is about; the experimental estimate comes second.
- Range steps were barely different from empty ones (pale fill alone, 1.75:1): now a 2 px accent border (5.4:1 light, 6.7:1 dark) plus fill; the current step stays taller.
- ◆ for "you" enlarged to 15 px; the redundant "← masculine / feminine →" row removed.
- Plot highlight changed from teal (clashed with the teal "You" halo) to ink rings with a surface fill.
- Steps are one `role="img"` with a full text label (band, one-take span, yours) instead of a list read item by item; mini steps are hidden from screen readers with a text equivalent. axe: no violations in any render.
- Nothing non-interactive has a hover state.

## Decisions for the owner

1. Show heard-as on comparison voices at all? It is an estimate about real, identifiable-by-voice speakers, next to their self-reported label.
2. Range: show the one-take span (as mocked), or only the band from all speech?
3. Your own result card: give it the same one-take span (from your cues plus Σ_e) so both read the same way?
4. The ◆ "you" marker on the voice's steps: keep, or keep the two results apart?
5. Plot: the "Heard in between" chip, or no heard-as on the plot.
6. In-sample model: accept with a line in "How this is measured", or run out-of-fold scores first (Actions job)?
7. Hidden estimate: when you have hidden the estimate for good, it goes from the map too (assumed).

## Owner decisions and build (2026-12-22)

Approved: heard-as on comparison voices, with the one-take span (1, 2); your own result card shows the same kind of span (3); the ◆ marker (4); the "Heard in between" chip on the plot (5); a hidden estimate hides heard-as everywhere on the map (7). The corpus labels are called "Label", not "Self-reported". Built from `data/heard/map_heard.v1.json` (out of fold, so question 6 is closed).

Choices made in the build where the mockup and the decisions did not settle it:

- "Hidden" is the setting "off". Before you have chosen, the voices show heard-as, without ◆.
- "Heard in between" starts off and appears with "Gender labels" off, on the plot only.
- Your card's span uses a seeded draw (`lib/heard.ts`), so one recording always shows the same span; its only key item is "One-take range".
- The steps' screen-reader label does not repeat the headline next to it.
