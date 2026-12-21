# Live (M4c redesign, 2026-12-21)

Phase 1, no app code. Sources `mockups/live.html`, `mockups/live-target.html` (`?theme=dark`; states below). PNGs in `png/live-*`. axe-core: no violations on every state, light and dark, at 390 and 1440 px. Not yet reviewed by the owner.

## Decisions (owner, 2026-12-21)
1. **One Live screen.** "Live pitch" becomes Live: every measure we can show live, drawn only when available. Practice, Live pitch and the three drills collapse into it.
2. **Measures appear as they become available.** Pitch ships first. Resonance (live vowel labels, in research), weight and breathiness (being tested) are added as rows below it; no layout change.
3. **Target = a range.** Masculine, Androgynous, Feminine are the default; Custom and No target are secondary.
4. **Smoothed trace** (smoothing built separately) and a clear **No voice / Noise** state.
5. **Drills go.** Anything useful becomes an optional "Try" layer on the same meter (list below).

## Screens
| State | File |
|---|---|
| (a) Pitch only, ships first | `live.html` |
| (b) Pitch + resonance + weight + breathiness | `live.html?m=all` |
| Other targets | `&aim=masc` `andro` `none` |
| Not started | `?s=ready` |
| No voice / background noise | `?s=silent`, `?s=noise` (with `m=all` the other rows go quiet) |
| Hear it open | `?s=hear` |
| After Stop: replay | `?s=done` |
| Target picker, Custom | `live-target.html`, `?s=custom` |

Visual language: three bands always drawn (pink Fem, hatched Andro, blue Masc); the chosen one is solid with dashed edges; your marker sits on them. Status is a pill with icon and word (In range, Above, Below), never colour alone and never "you sound X". Targets 44 px; strips and traces have screen-reader text.

## Preset ranges
Source: the 1,976 dev-fold reference speakers behind the map (960 labelled F, 1,016 M; LibriSpeech and VCTK; `data/cues/*.speakers.v3.jsonl`, folds of `data/splits/m3_speakers.json`, exclusions applied; the locked test fold is not used). Rule: the same "typical range" as the map and result verdicts (`verdict()` in `sessionview.ts`): the middle 80% (10th to 90th percentile) of each group. Androgynous is the space between the two typical ranges. Rounded to 1 Hz / 1 point.

| Measure | Masculine | Androgynous | Feminine | Computed |
|---|---|---|---|---|
| Pitch, median (Hz) | 95–145 | 145–170 | 170–230 | M 96.4–144.6; F 172.1–230.4 |
| Resonance (% of reference voice) | 87–98 | 98–103 | 103–115 | M 87.4–98.0; F 102.8–114.6 |
| Weight | none | none | none | no norms (plan: never compared with other voices) |
| Breathiness | none | none | none | same |

- Pitch Androgynous contains the 145–165 Hz ambiguous zone of Gelfer & Bennett 2013 (plan, M3). Corpus labels barely overlap (M p95 151 Hz, F p5 164 Hz) because annotator labels truncate the overlap (`docs/research/datasets.md`), so the gap rule stands in for it.
- Weight and breathiness rows show **your usual** (your own baseline, noise bands 5.0 dB and 2.6 dB) with Lower / Usual / Higher; the presets do not apply. Tag "vs you".
- The ranges describe measures of reference voices, not how you sound. One line behind "How ranges are set"; the picker does not repeat it.
- Limits: adult read speech, mostly English; trans and non-binary voices are not in the reference. A preset is a starting range, and Custom exists for this.
- Default target comes from the goal: "Higher and brighter" selects Feminine, "Lower and darker" Masculine, "A mix of both" Androgynous, Explore No target.

## Drills: keep or drop
| Drill item | Decision |
|---|---|
| Practice index with 3 drill cards | Drop. The Practice tab opens Live. |
| "What to aim for" (Raise, Lower, Keep, Explore + range sliders) | Drop; replaced by the target picker. Custom keeps sliders. |
| Hear the target tone | Keep: "Hear it" > Tone (generated, middle of the chosen pitch band). |
| Hear a comparison voice (and brighter/darker pair) | Keep: "Hear it" > Voice, by the chosen preset (existing clips, rule in `practice.ts pickVoice`). |
| "Hear it again, slowly" | Drop (never built; needs new audio). |
| 3-step "How to do it" | Drop; becomes one-tap prompts: Glide up, Hold "ee", Read aloud. |
| Words heed / who'd, neutral-small-large steps, drift set-aside rule | Drop. It measured no resonance and was the hard-to-use part. |
| Timed 10 s attempt, steps bar | Drop. Live runs until Stop. |
| Replay your attempt (audio + trace) | Keep after Stop; memory only, released on leave. |
| Compare by ear (you, then example) | Keep: You and Example buttons beside the replay. |
| "What happened" facts | Keep one: share of time in range (bar). Drop unsure count and median. |
| Next-step card | Drop (next-step suggestions are post-release, opt-in, M5). |
| "Not saved" notes | One line in the dock: "Nothing is saved." |

Superseded mockups: `practice`, `practice-live`, `drill`. Left in place for history.

## Open questions for the owner
1. Resonance Androgynous is 5 points wide, below live reading error (limits ±12% on 6 s, `live-resonance-results.md`). Widen it (for example 95–106) or draw resonance in three coarse zones only?
2. Is the preset the same target as the goal (one target everywhere), or a Live-only choice? The mockup assumes one shared target.
3. Rename the Practice tab to "Live"?
4. Is "own usual" enough for weight and breathiness, or hide them until norms exist?
5. Keep "No target", and the three prompts (Glide up, Hold "ee", Read aloud)?
6. Labels "Masculine / Androgynous / Feminine" on measure ranges: acceptable wording next to the plan's qualitative-perception rule?
7. Resonance has no reading between vowels; the row shows "Waiting". Fine?
