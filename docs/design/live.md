# Live (M4c redesign, 2026-12-21)

Phase 1, no app code. Sources `mockups/live.html`, `mockups/live-target.html` (`?theme=dark`; states below). PNGs in `png/live-*`. Tests: `mockups/live.test.cjs` (layout, contrast, targets, hover, reduced motion, axe; run command in its header). Round 2 applies `live-review-1.md`. Approved by the owner on 2026-12-21 (see "Owner approval"); building.

## Owner approval (2026-12-21)

Round 2 of the Live screen is approved, with the recommendations under "Open questions": the Practice tab is renamed Live (`audio-lines` icon); weight and breathiness ship only after their live test passes; a direction goal shows as "Above start" / "Below start"; Masculine / Androgynous / Feminine are the target names, and the result screen keeps its wording. Choosing a preset does not change the saved goal: a target is a choice for Live only, "Your goal" stays one tap away. Build order: pitch only; resonance, weight and breathiness rows are built behind a per-measure availability flag, off until their checks pass.

## Decisions (owner, 2026-12-21)

1. **One Live screen.** "Live pitch" becomes Live: every measure we can show live, drawn only when available. Practice, Live pitch and the three drills collapse into it.
2. **Measures appear as they become available.** Pitch ships first. Resonance (live vowel labels, in research), weight and breathiness (being tested) are added as rows below it; no layout change.
3. **Target = a range.** Masculine, Androgynous, Feminine are the default; Custom and No target are secondary.
4. **Smoothed trace** (smoothing built separately) and a clear **No voice / Noise** state.
5. **Drills go.** Anything useful becomes an optional "Try" layer on the same meter (list below).

## Round 2 changes (from `live-review-1.md`)

| #   | Change                                                                                                                                                                                                                               | Test (`live.test.cjs`)                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 1   | Meter first. Target is one chip (opens the sheet); no inline picker. At 390×844 every row of `m=all` sits above the dock                                                                                                             | "last measure row above the dock", "no inline target picker"                                      |
| 2   | No banner, no layout shift. Noise / No voice only as the trace overlay; the pill slot keeps its size and goes blank                                                                                                                  | "layout identical in live, silent and noise"                                                      |
| 3   | One status pill; no Voice pill                                                                                                                                                                                                       | "one status pill", "no Voice pill"                                                                |
| 4   | Default target is the goal's own range (goals.js). Directions stay directions: a start line and a shaded side, not a band. Presets are alternatives; one target everywhere. No goal opens on Feminine                                | "target chip shows the goal", "direction goal drawn from the start", "no goal: opens on a preset" |
| 5   | Resonance: no bands, no status now (marker with ±12% whisker). `m=later` mocks the state after the vowel-label check: three placeholder zones (80–97 / 97–106 / 106–122 %), ±5% whisker, status only when the whisker clears an edge | "resonance has no bands and no status", "three zones and one status"                              |
| 6   | Uncertain readings are a dotted trace                                                                                                                                                                                                | "uncertain readings are dotted"                                                                   |
| 7   | Labels use `--text` on the bands (hatched Andro gets a halo); worst case ≥4.5:1 light and dark                                                                                                                                       | "worst contrast ≥ 4.5"                                                                            |
| 8   | Status announced from one visually hidden `role=status` text; build rule: only after the status held 1.5 s, at most every 3 s; value never live                                                                                      | "one status region"                                                                               |
| 9   | Weight and breathiness pills are neutral (arrow, no ok/warn colour)                                                                                                                                                                  | "pills are neutral"                                                                               |
| 10  | Hear it is an icon button beside the target, available before Start                                                                                                                                                                  | `s=ready` render                                                                                  |
| 11  | Prompts become a guide on the trace: Glide up = rising dotted line, Hold = flat line at the target centre. "Read aloud" dropped (no shape to draw)                                                                                   | "glide guide drawn"                                                                               |
| 12  | All controls ≥44 px                                                                                                                                                                                                                  | "all controls ≥ 44 px" (390 and 1440)                                                             |
| 13  | Replay keeps the last 60 s of audio (16 kHz, 16-bit, ring buffer); the bar counts voiced time only. Both are labelled                                                                                                                | "replay says its cap; bar labelled"                                                               |
| 14  | At ≥1024 px controls sit left (with words) and the meter right                                                                                                                                                                       | "controls left, meter right"                                                                      |
| 15  | Reduced motion: nothing animates; the build redraws the trace at ≤4 Hz with no easing                                                                                                                                                | "nothing animates"                                                                                |
| 16  | Hover only on clickable things (cards, rows, bars and the trace do not react)                                                                                                                                                        | "no hover response on …"                                                                          |
| 17  | Weight and breathiness are mocked but marked: they ship only if their live test passes                                                                                                                                               | mock note in `m=all`                                                                              |
| 18  | Sheet: one strip per measure, No target and Custom added. Custom keeps per-measure aims (Raise, Lower, Keep, Range, Off); Keep on pitch means "near my usual" (start level ±1 semitone). Resonance shows "Not live yet"              | `live-target-custom` render                                                                       |

Names: Live names targets Masculine / Androgynous / Feminine; the result screen keeps its descriptions "Female range / Between groups / Male range". Same numbers, two names: a target is chosen, a description is read. The plan line "no pink/blue gender coding" now reads "never colour alone" (hatching, position and labels carry it too).

Spacing fixes: pill slot and measure-row header have a fixed height (a blank pill was 6 px taller than a filled one and shifted the rows); the number and its unit share a baseline.

## Screens

| State                                            | File                                            |
| ------------------------------------------------ | ----------------------------------------------- |
| (a) Pitch only, ships first                      | `live.html`                                     |
| (b) + resonance (no status), weight, breathiness | `live.html?m=all`                               |
| Resonance after its check passes                 | `?m=later&aim=fem`                              |
| Goal: direction (default) / range / none         | `?goal=higher` / `mix` / `none`                 |
| Preset instead of the goal                       | `&aim=masc` `andro` `fem` `none`                |
| Not started                                      | `?s=ready`                                      |
| No voice / noise                                 | `?s=silent`, `?s=noise`                         |
| Hear it open                                     | `?s=hear`                                       |
| Guide                                            | `?g=glide`, `?g=hold`                           |
| After Stop: replay                               | `?s=done`                                       |
| Target sheet                                     | `live-target.html`, `?aim=custom`, `?goal=none` |

Visual language: three faint bands always behind the trace (Fem on top, hatched Andro, Masc below); a chosen preset is solid with dashed edges; a goal direction is a dashed start line with the target side shaded. Status is one pill with icon and word (In range, Above, Below, Above start), never colour alone and never "you sound X".

## Preset ranges

Source: the 1,976 dev-fold reference speakers behind the map (960 labelled F, 1,016 M; LibriSpeech and VCTK; `data/cues/*.speakers.v3.jsonl`, folds of `data/splits/m3_speakers.json`, exclusions applied; the locked test fold is not used). Rule: the same "typical range" as the map and result verdicts (`verdict()` in `sessionview.ts`): the middle 80% (10th to 90th percentile) of each group. Androgynous is the space between the two typical ranges. Resonance rounded to whole points. The pitch presets were set from the older, ungated pitch (M 96.4–144.6, F 172.1–230.4, to the nearest 5 Hz but for 172.1→170). The computed column is now the speech-gated pitch the map shows; the presets have not been changed.

| Measure                          | Masculine | Androgynous | Feminine | Computed                                          |
| -------------------------------- | --------- | ----------- | -------- | ------------------------------------------------- |
| Pitch, median (Hz)               | 95–145    | 145–170     | 170–230  | M 96.2–145.1; F 173.1–230.8                       |
| Resonance (% of reference voice) | 87–98     | 98–103      | 103–115  | M 87.4–98.0; F 102.8–114.6                        |
| Weight                           | none      | none        | none     | no norms (plan: never compared with other voices) |
| Breathiness                      | none      | none        | none     | same                                              |

- Pitch Androgynous contains the 145–165 Hz ambiguous zone of Gelfer & Bennett 2013 (plan, M3). Corpus labels barely overlap (M p95 151 Hz, F p5 166 Hz) because annotator labels truncate the overlap (`docs/research/datasets.md`), so the gap rule stands in for it.
- Weight and breathiness rows show **your usual** (your own baseline, noise bands 5.0 dB and 2.6 dB) with Lower / Usual / Higher; the presets do not apply. Tag "vs you".
- The ranges describe measures of reference voices, not how you sound. One line behind "How ranges are set"; the picker does not repeat it.
- Limits: adult read speech, mostly English; trans and non-binary voices are not in the reference. A preset is a starting range, and Custom exists for this.
- Default target is the goal itself (see round 2, row 4), not a preset.

## Drills: keep or drop

| Drill item                                                          | Decision                                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Practice index with 3 drill cards                                   | Drop. The Practice tab opens Live.                                                               |
| "What to aim for" (Raise, Lower, Keep, Explore + range sliders)     | Keep inside the target sheet's Custom (per measure), not on the Live screen.                     |
| Hear the target tone                                                | Keep: Hear it > Tone (generated, middle of the chosen pitch band).                               |
| Hear a comparison voice (and brighter/darker pair)                  | Keep: "Hear it" > Voice, by the chosen preset (existing clips, rule in `practice.ts pickVoice`). |
| "Hear it again, slowly"                                             | Drop (never built; needs new audio).                                                             |
| 3-step "How to do it"                                               | Drop; becomes a guide on the trace (Glide up, Hold).                                             |
| Words heed / who'd, neutral-small-large steps, drift set-aside rule | Drop. It measured no resonance and was the hard-to-use part.                                     |
| Timed 10 s attempt, steps bar                                       | Drop. Live runs until Stop.                                                                      |
| Replay your attempt (audio + trace)                                 | Keep after Stop; memory only, released on leave.                                                 |
| Compare by ear (you, then example)                                  | Keep: You and Example buttons beside the replay.                                                 |
| "What happened" facts                                               | Keep one: share of time in range (labelled bar). Drop unsure count and median.                   |
| Next-step card                                                      | Drop (next-step suggestions are post-release, opt-in, M5).                                       |
| "Not saved" notes                                                   | One line in the dock: "Nothing is saved."                                                        |

Superseded mockups: `practice`, `practice-live`, `drill`. Left in place for history.

## Open questions for the owner (only you can answer)

1. **Rename the Practice tab to Live**, with the `audio-lines` icon? Recommend yes.
2. **Ship weight and breathiness only after their live test passes?** Recommend yes; until then Live is pitch only.
3. **Is a direction goal ("Higher and brighter") enough for Live,** shown as "Above start", or do you want users to see a fixed target band even then? Recommend direction only; presets are a click away.
4. **Masculine / Androgynous / Feminine as target names** next to the result screen's "Female range / Between groups / Male range" (same numbers). Recommend keep both, as written above.
5. **Resonance Androgynous band:** nothing is drawn until the vowel-label check passes; widths are set from the measured error then. Recommend wait; no owner action now.

## Axis and lifetime (review fixes, 2026-12-21)

- The pitch axis is set before Start from the target, the start pitch and the person's own range (their saved sessions), with a two-semitone margin, never narrower than 85 to 250 Hz. It is held while listening; a reading outside it is drawn at the edge with a chevron.
- The window is anchored at the newest reading, so the dot is at "now" from the first second.
- The microphone is closed when Live is left (also while it is still opening), when the page is hidden (listening resumes only on a tap) and when the input goes away (a message says so).
- The replay is resampled once, with a low-pass, from the microphone's rate to 16 kHz.

## Breathiness is on (2026-12-22)

The breathiness row under pitch is live: B1h, 6 s window, speech gate G15u5 (G15 of `docs/research/live-vq-gate-results.md` with the noise floor moved only by unvoiced runs of 50 ms: `live-octave-ref-breath-floor-results.md` part B), run by `crates/dsp/src/livebreath.rs` in the live worker on its own 16 kHz audio and F0 track (the study's tracker), so the tested gate (noise floor, run length, digital silence) is the one in the app. Calibration +0.71 dB (`docs/research/live-breath4-results.md`, part B). The row is read against your usual (the baseline of your first 3 recordings, band 2.6 dB): Lower / Usual / Higher, a neutral pill. States: reading; "Too noisy" by the rule below, around 28 dB voice over noise (the cautious threshold; the registered 24 dB sat on a margin of 2.5903 of 2.6); no reading (no pill, no marker: no speech, or no pause of 0.6 s in the last 60 s, without which the noise cannot be judged); "Needs 3 takes" without a baseline (the strip's screen-reader label says the same; the pill itself is hidden from screen readers, so the verdict is read once). Weight stays off (it fails agreement on fresh speakers, gated or not).

Review fixes (2026-12-22): the audio is measured at 16 kHz, as the study's streams, and F0 is tracked on it with the study's tracker, 80 ms behind the audio, once per update (with the pitch display's frames the app's whole path read −0.087 dB off the study on clean Common Voice speech; that the frames are the cause is a synthetic diagnosis: `docs/research/live-breath-equivalence-results.md`); a voiced run is read in 150 ms pieces from its start, open or closed (see Cost below; until 2026-12-22 a closed run was measured again in the study's equal pieces); voice over noise is `checks::check_audio`'s figure (95th percentile 20 ms level minus the median of pauses of at least 0.6 s) over the last 60 s, the figure the 28 dB was set on (`prereg-live-breath-equivalence.md`). The strip is drawn at its own width, 36 px tall with a 24 px bar, as the mockup, at any card width; at 320 px the header stays one line ("vs you" is left to its icon). Starting without a baseline shows "Needs 3 takes" at once. A steady hum the tracker calls voiced in every frame gives the gate no floor and the voice over noise no pause; with no noise figure the row shows no reading.

Cost (2026-12-22): breathiness runs in its own worker (`app/src/lib/livebreath.worker.ts`, `breathfeed.ts`), so a reading never delays a pitch update; the pitch worker's feed does no breathiness work (test in `livefeed.test.ts`). A voiced run is now cut in 150 ms pieces from its start whether open or closed, and a piece measured while the run was open is kept (the study cuts a closed run into equal pieces: the same frames cut at other places; fixture against the study −0.0075 dB mean, median |d| 0.035, worst 0.63; whether real voices agree is item 3 of `docs/research/prereg-live-breath-noise-real.md`); the session keeps the tracker's observations and the frame levels of audio already in (the same values as from scratch, asserted at every update in the tests) and measures the next piece of an open run between readings. Headless Chromium, 4× CPU throttle, GitHub runner, 3 runs of 60 s (`live-breath-bench.yml`, run 50978142370): a reading p95 129–136 ms (max 146–154) before, in the pitch worker, and 14.8–17.0 ms (max 20–33) after, in its own worker; pitch update p95 8.6–9.7 → 8.5–8.8 ms; breathiness 0.19 → 0.10 of a core. On 80 fresh Common Voice speakers the app's path, as it now runs, reads what the study's estimator reads (within 0.01 dB in every condition; voice over noise within 0.24 dB): `docs/research/live-breath-noise-real-results.md`, registered, scored once.

"Too noisy" (2026-12-23): the rule that passed round 5 (`docs/research/live-breath5-results.md`), in `crates/dsp/src/roomnoise.rs`. Every 0.2 s: voice over noise is the loud level of the last 60 s minus the median level of its pauses of 0.6 s. When each of the last 3 pauses of 0.3 s is more than 6 dB louder than that floor, and the quietest 1 % of the last 12 s are more than 6 dB louder than the quietest 1 % of the minute, the floor goes up to those pauses; when all 3 are more than 6 dB quieter, it goes down. The state is set under 27 dB and goes from 29 dB on; the screen shows it after its 1 s hold, as in the study. A test (`bench/livenoisy`) holds the app to the study's own code, update by update.

- **Better:** a room that gets louder and stays so shows after about 13 s (before: 54 s).
- **Not better:** noise that comes and goes in spells of 8 to 20 s switches the row 2.3 to 2.6 times a minute; people who rarely pause still see it late (78 %); another talker 15 dB under the voice is not seen.
- **Cost:** 1 to 3 points more "Too noisy" in a quiet room for people with audible breaths and no silence around them, or an echo.
- Resonance has no gate: the rule failed for it.

Long held notes (2026-12-22): only the last 12 s of audio are kept, and a run longer than that keeps its start and its pieces when the older frames are dropped (before, it was taken for a new run about once a second and measured again in full). Its readings differ from the earlier ones only past the first trim (about 13 s into the note), where the pieces now stay on the grid of the run's start: on synthetic held vowels of 30 and 60 s, by at most 0.031 dB (mean −0.006); the fixture's readings are bit for bit the same.

Failures (2026-12-22): Start waits for the pitch worker only. A breathiness worker that fails gives no reading and is made anew at the next Start; a pitch worker that fails, or does not answer in 20 s, ends Start with the microphone closed and the "could not start" message. Each session has an id, so nothing of an earlier one is taken. A breathiness worker more than 1 s behind shows no reading; 3 s behind, its stream is dropped and started again, so the queue is bounded and audio is never left out of the middle of a stream.
