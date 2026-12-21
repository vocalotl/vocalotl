# Bad recordings: which takes count (design rule, 2026-12-21)

Owner, 2026-12-21, on QA round 2 item O1 (`docs/qa/release-1-internal-qa-round-2.md`: Rainbow read on the Storm tile was saved as a normal Storm result, 38 of 100 words found): "No we should detect bad recordings in general." This replaces the "Sounds like Rainbow / Save as Rainbow" flow proposed in `qa2-review-1.md` (O1). Design and rule only: no app code. Nothing here is approved until the owner answers `bad-recordings-review-1.md`. No locked set was scored for this document; every number below is quoted from an existing, already-scored result.

## Three outcomes

| Outcome | What happens | Screen |
|---|---|---|
| **Fatal** | The measures cannot be trusted. Nothing is saved (not in history, Progress, Home, the map or the export), the user is asked to retake. | "Not counted" (`mockups/badrec.html`) |
| **Caveat** | Saved and shown, with hollow markers. Not used for any change claim, trend, baseline or goal progress (the same exclusion as "Not compared · Different mic"); a hollow point on Progress charts. Scope can be one measure. | Saved result, "Not compared · reason" (`mockups/badrec-caveat.html`) |
| **Note** | Information only, in the Recording checks list. Counts normally. | existing checks chip |

A take with several failures shows the first fatal reason in this order: Too quiet, Too noisy, Voice Isolation, Didn't match the text, Too short, Not enough speech. Audio causes come first because they also make the words go missing, and their fix is different.

## The rule, check by check

"Provisional" = no evidence measures the effect on our numbers; the rule was picked to protect the change claims and should be re-derived when evidence exists (plan, "M0 results": thresholds derived from how much each problem shifts the measures).

### Passage match (crates/align gate, `passesGate`, `detectPassage`)

| Check (code) | Rule | Outcome | Evidence |
|---|---|---|---|
| Words found < 80% of the script, or unmatched audio (garbage) > 25% of the take (`incomplete-read`, `unmatched-speech`) | the existing gate, unchanged | **Fatal**: "Didn't match the text" if garbage > 25%, else "Too short" | Validated and pre-registered (`docs/research/mfa-labels-results.md` B, `passage-shift-results.md`, `extra-passages.md`): right text passes 104/104, 105/105, 105/105 real VCTK takes (words found min 88.0%, garbage max 4.6%) and 40/40 synthetic; wrong text passes 0/314 real (words 40–48% median, garbage max 53%) and 0/168 synthetic. QA O1 (38/100 words) fails it. Not tested: humans stopping part-way, or reading in noise; a good reading that fails is asked to retake, the safe direction. |
| Too short for the script (`too-short`), no alignment (`no-alignment`), no vowels or fuse fallback (`no-vowels`) | as shipped | **Fatal** (already not saved): "Too short" / "Not enough speech" | `too-short` is a physical floor (minimum phone durations). The resonance change threshold (7.6%, `change.ts`) is validated only on sessions where fuse ran without fallback (`docs/research/pitch-sdc-dev-results.md`). |
| Vowels used < 20 (`few-vowels`) | as shipped | **Caveat, resonance only**. Provisional | The 20 is hand-picked (`quality.ts`). The reading's own interval enters the change rule, but its 1.95 inflation was fitted on dev readings with many vowels (plan, M1 estimator result), not on thin ones. Rare once the gate passes. |
| Mean vowel confidence < 0.5 (`unsure-alignment`) | demote | **Note**. Provisional | No validation of 0.5. Real crowd recordings average 0.52 word confidence (FLEURS, `crates/align/README.md`), so a caveat could exclude about half of normal takes. Vowel midpoints stay 94–98% right in every tested condition (same README). To do: its distribution on dev takes (no locked data). |

### Audio checks (`crates/dsp/src/checks.rs`, `quality.ts`)

| Check (code, result label) | Rule | Outcome | Evidence |
|---|---|---|---|
| Voice over noise: SNR from the aligner's silence and speech (`passage.snrDb`, power ratio) | < 15 dB | **Fatal**: "Too noisy". Provisional at the edge | The resonance benchmark's clean arm spans 15–40 dB SNR (white noise, power ratio, `bench/vtlgen/gen.py`), where fuse scores RMSE 0.0158, slope 0.899. Below 15 dB the only evidence is the stress arm (10–20 dB plus a 300–3400 Hz phone channel): RMSE 0.0425, slope 0.661 (`bench/RESULTS_v3.md`), almost three times the error and a third of real change lost. The aligner itself holds up (vowel midpoint 97.8% at 20 dB, 97.2% at 10 dB). Same SNR definition as the benchmark, so no margin is added. |
| Same, 15–20 dB, or the check's SNR (`noise`, voice p95 minus pause floor) < 20 dB | as shipped | **Note** | Inside the validated range above. |
| No SNR at all (no 0.1 s aligned silence and no 0.6 s pause: `pause` inconclusive) | new | **Caveat, all measures**. Provisional | Noise unknown. Rare in a read passage. |
| Level (`level`, "Volume"): loud frames (p95 of 20 ms RMS) | < −60 dBFS | **Fatal**: "Too quiet". Provisional | Outside every tested level: the aligner was tested at LibriSpeech attenuated by 40 dB (98.0% vowel midpoint, `crates/align/README.md`), the quietest real device seen was raw iPhone at about −41 dBFS peak (plan, M0 results). The effect on formants below that is unmeasured; the fix (move closer) is cheap. |
| Clipping (`clipping`, "Too loud") | > 0.05% of samples at full scale | **Caveat, all measures**. Provisional | The limit is hand-picked (checks.rs). The aligner survives hard clipping at 25% of peak (97.5% vowel midpoint); the effect on formants and pitch is unmeasured. |
| Voice Isolation signature (`voice-isolation`, "Isolation"): digital zero in the pause spectrum | physical bound (−190 dB) | **Fatal**: "Voice Isolation on". Effect size provisional | Detector is a physical bound, tested on the stored real-device spectra (checks.rs tests). Owner-era plan rule: "The app must detect it and ask for Standard" (plan, M0 results). The filter processes the voice; how much it moves our numbers is unmeasured. |
| Gate in pauses (`gate`, "Sound cut off"): > 50% of pause frames below −90 dBFS | as shipped | **Caveat, all measures**. Provisional | −90 dBFS is near digital silence (physical), the 50% is hand-picked. Signals device noise reduction; effect on measures unmeasured. |
| Noise-reduction fade (`nr-hangover`): floor falls > 12 dB in a pause | as shipped | **Caveat, all measures**. Provisional | Spike-level limit (synthetic margins only, `spikes/raw-audio/README.md`). |
| Browser ignored "no processing" (`settings-ignored`) | as shipped | **Caveat, all measures**. Provisional | Browser defaults low-pass at about 12 kHz, suppress noise and change gain (plan, M0 results); effect on measures unmeasured. |
| Automatic gain (`agc-release`, "Auto volume"): floor rises > 3 dB in a pause | as shipped | **Caveat, weight and breathiness only**; note for pitch and resonance. Provisional | Spike margin thin (3.8 dB against 3 dB). Pitch and resonance are level-free by method (F0 period, LPC shape); weight and breathiness are dB levels. |
| Band limit (`bandlimit`, "High sounds"): edge below 8 kHz, or a native rate under 16 kHz | new split on the reported edge | **Caveat, resonance, weight and breathiness**; pitch counts | The analysis runs at 16 kHz (8 kHz band), so an edge above 8 kHz (Chrome's 12 kHz default) cannot touch it: **note** there. A 3.4 kHz phone band (with 10–20 dB noise) cut the fuse slope to 0.661 (`bench/RESULTS_v3.md`); 4–8 kHz has no evidence (provisional). |
| Mains hum (`hum`) | as shipped | **Note** | Removed from the pitch track: median shift ≤ 0.05 st up to −30 dBFS hum (`docs/research/f0-gating-hum.md`). Leaving hum-flagged speakers out does not change the cross-session SDCs (pitch 3.32 vs 3.32 st, resonance 6.70 vs 6.88%, `pitch-sdc-dev-results.md`). 86 of 117 dev speakers have hum. |
| Creaky voice (`creaky`) | as shipped | **Note** | Creaky frames are already left out of the pitch (f0 floor censoring). |
| Steady voice < 2 s (`voice` inconclusive, `MIN_F0_VOICED_S`) | as shipped | Pitch blank (no pitch number, no pitch claim); resonance counts | The corpus and SDC rule (`pitch-sdc-dev-results.md`). |

The sound check before the reading keeps blocking on its own set (`BLOCKING`): unchanged.

## What changes in the app (for the build, after approval)

1. After analysis, compute the outcome from the flags (one pure function next to `assessPassage`; the limits stay in `PASSAGE_LIMITS` and checks.rs).
2. Fatal: the Not counted screen; the take and its numbers are dropped (the "Save this session" path that saves nothing already exists). Same on the mic and file paths; file text detection (`detectPassage`) stays, the mic path gets no text switching.
3. Caveat: stored with the session (`caveat: {reason, measures}`); `reliableChange`, the Progress trend, Home "since your start", goal progress and the weight and breathiness baseline skip the excluded measures, as they skip a different setup today. Progress draws the point hollow.
4. The checks chip and list stay as shipped, with the new labels of outcome.
5. No migration (no real users).

## Not done

- No new measurement: every number is quoted. The provisional rules need a registered study of each problem's effect on pitch and resonance (synthetic degradation of dev takes, then a locked score), which the plan already asks for.
- Real speech in noise below 15 dB, early stops and Voice Isolation were not measured against the gate or the measures.
